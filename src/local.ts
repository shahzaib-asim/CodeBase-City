import type { Repo } from '../shared/types.ts';
import { countLines, hasSecret, isBinary, LIMITS, SKIP_DIRS, UPLOAD_BYTES, wanted } from '../shared/files.ts';
import { detectStack } from '../shared/stack.ts';

export interface LocalProject {
  repo: Repo;
  contents: Map<string, string>;
  /** What the server calls this folder, if AI is allowed. */
  key: string;
}
export interface Entry { path: string; file: () => Promise<File> }

/** Reads a chosen folder in the browser. Nothing is sent anywhere. */
export async function readProject(name: string, entries: Entry[]): Promise<LocalProject> {
  const contents = new Map<string, string>();
  let total = 0;
  let truncated = false;
  for (const entry of [...entries].sort((a, b) => a.path.localeCompare(b.path))) {
    if (!wanted(entry.path)) continue;
    const file = await entry.file();
    if (file.size > LIMITS.fileBytes) continue;
    if (contents.size >= LIMITS.files || total + file.size > LIMITS.totalBytes) {
      truncated = true;
      break;
    }
    const text = await file.text();
    if (isBinary(text)) continue;
    total += file.size;
    contents.set(entry.path, text);
  }
  if (!contents.size) throw new Error('No code files found in that folder.');

  // Loaded only when needed, because the code parser is large.
  const { findImports } = await import('../server/imports.ts');
  const paths = [...contents.keys()];
  const encoder = new TextEncoder();
  const repo: Repo = {
    owner: 'Your PC',
    name,
    files: paths.map((path) => ({ path, lines: countLines(contents.get(path)!) })),
    imports: findImports(paths, (path) => encoder.encode(contents.get(path)!)),
    stack: detectStack(paths, (path) => contents.get(path)!),
    truncated,
  };
  return { repo, contents, key: `~local/${idFor(name)}` };
}

// The same folder name gets the same id on this computer, so the AI's earlier work is found again.
function idFor(name: string): string {
  const slot = `codebase-city:folder:${name}`;
  try {
    const saved = localStorage.getItem(slot) ?? crypto.randomUUID();
    localStorage.setItem(slot, saved);
    return saved;
  } catch {
    return crypto.randomUUID();
  }
}

/** Opens the folder picker. Returns null if it was closed. */
export async function pickFolder(): Promise<LocalProject | null> {
  const picker = (window as any).showDirectoryPicker;
  if (picker) {
    let root: any;
    try {
      root = await picker.call(window);
    } catch (error) {
      if ((error as Error).name === 'AbortError') return null;
      throw error;
    }
    const entries: Entry[] = [];
    const walk = async (folder: any, prefix: string) => {
      for await (const handle of folder.values()) {
        if (entries.length > 20_000) return;
        const path = prefix + handle.name;
        if (handle.kind === 'file') {
          if (wanted(path)) entries.push({ path, file: () => handle.getFile() });
        } else if (!SKIP_DIRS.test(`${path}/`)) await walk(handle, `${path}/`);
      }
    };
    await walk(root, '');
    return readProject(root.name, entries);
  }

  // Browsers without the newer picker.
  const files = await new Promise<File[]>((done) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.webkitdirectory = true;
    input.onchange = () => done([...(input.files ?? [])]);
    input.oncancel = () => done([]);
    input.click();
  });
  if (!files.length) return null;
  const name = files[0].webkitRelativePath.split('/')[0] || 'folder';
  return readProject(name, files.map((file) => ({ path: file.webkitRelativePath.split('/').slice(1).join('/'), file: async () => file })));
}

/** The files safe enough to send to the AI, and how many were held back. */
export function toSend({ contents }: LocalProject) {
  const files: { path: string; content: string }[] = [];
  let held = 0;
  let size = 0;
  for (const [path, content] of contents) {
    if (hasSecret(content)) held++;
    else if ((size += content.length) <= UPLOAD_BYTES) files.push({ path, content });
  }
  return { files, held };
}
