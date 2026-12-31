import { unzipSync } from 'fflate';
import type { Repo, RepoFile } from '../shared/types.ts';
import { countLines, isBinary, LIMITS, LOCAL_KEY, wanted } from '../shared/files.ts';
import { detectStack } from '../shared/stack.ts';
import { findImports } from './imports.ts';

export { LIMITS };

export class RepoError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Accepts "owner/name" or a github.com URL. Nothing else, so we only ever call GitHub. */
export function parseRepo(input: string): { owner: string; name: string } {
  const match = input.trim().match(/^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([\w-]+)\/([\w.-]+?)(?:\.git)?\/?$/i);
  if (!match || /^\.+$/.test(match[2])) throw new RepoError('Paste a link like github.com/owner/repo');
  return { owner: match[1], name: match[2] };
}

export function readZip(zip: Uint8Array): Pick<Repo, 'files' | 'imports' | 'stack' | 'truncated'> & { contents: Map<string, Uint8Array> } {
  let total = 0;
  let count = 0;
  let truncated = false;
  // GitHub puts everything under one "name-sha/" folder.
  const strip = (name: string) => name.slice(name.indexOf('/') + 1);
  const entries = unzipSync(zip, {
    filter: ({ name, originalSize }) => {
      const path = strip(name);
      if (!wanted(path)) return false;
      if (originalSize > LIMITS.fileBytes) return false;
      if (count >= LIMITS.files || total + originalSize > LIMITS.totalBytes) {
        truncated = true;
        return false;
      }
      count++;
      total += originalSize;
      return true;
    },
  });
  for (const [name, bytes] of Object.entries(entries)) if (isBinary(bytes)) delete entries[name];
  const files = Object.entries(entries)
    .map(([name, bytes]) => {
      let lines = bytes.length && bytes[bytes.length - 1] !== 10 ? 1 : 0;
      for (const byte of bytes) if (byte === 10) lines++;
      return { path: strip(name), lines };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
  const contents = new Map(Object.entries(entries).map(([name, bytes]) => [strip(name), bytes]));
  const imports = findImports(files.map((f) => f.path), (path) => contents.get(path)!);
  const stack = detectStack(files.map((f) => f.path), (path) => new TextDecoder().decode(contents.get(path)!));
  return { files, imports, stack, truncated, contents };
}

async function download(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (res.status === 404) throw new RepoError('Repository not found. Is it public?', 404);
  if (!res.ok || !res.body) throw new RepoError('GitHub did not respond. Try again.', 502);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > LIMITS.zipBytes) throw new RepoError('That repository is too large for this version (30 MB limit).', 413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

type Source = Repo & { contents: Map<string, Uint8Array> };

// Folders sent from someone's PC: held in memory only, a few at a time, for half an hour.
const folders = new Map<string, { at: number; source: Source }>();
const FOLDER_TTL = 30 * 60_000;

export function saveFolder(key: string, name: string, sent: unknown) {
  const id = LOCAL_KEY.exec(key)?.[1];
  if (!id || !Array.isArray(sent)) throw new RepoError('That folder could not be read.');
  // Checked again here: the server does not trust what it is sent.
  const contents = new Map<string, Uint8Array>();
  const encoder = new TextEncoder();
  for (const file of sent.slice(0, LIMITS.files)) {
    const { path, content } = file ?? {};
    if (typeof path !== 'string' || typeof content !== 'string' || path.length > 300 || !wanted(path) || isBinary(content)) continue;
    const bytes = encoder.encode(content);
    if (bytes.length <= LIMITS.fileBytes) contents.set(path, bytes);
  }
  if (!contents.size) throw new RepoError('No code files to read in that folder.', 422);
  const paths = [...contents.keys()].sort((a, b) => a.localeCompare(b));
  const source: Source = {
    owner: '~local',
    name,
    files: paths.map((path) => ({ path, lines: countLines(new TextDecoder().decode(contents.get(path)!)) })),
    imports: findImports(paths, (path) => contents.get(path)!),
    stack: detectStack(paths, (path) => new TextDecoder().decode(contents.get(path)!)),
    truncated: false,
    contents,
  };
  folders.delete(id);
  folders.set(id, { at: Date.now(), source });
  if (folders.size > 3) folders.delete(folders.keys().next().value!);
}

export const forgetFolder = (key: string) => folders.delete(LOCAL_KEY.exec(key)?.[1] ?? '');

/** The repo plus the contents of its files. */
export async function loadSource(input: string): Promise<Source> {
  const id = LOCAL_KEY.exec(input)?.[1];
  if (id) {
    const kept = folders.get(id);
    if (!kept || Date.now() - kept.at > FOLDER_TTL) throw new RepoError('Open the folder again to use the AI.', 410);
    return kept.source;
  }
  const { owner, name } = parseRepo(input);
  const zip = await download(`https://codeload.github.com/${owner}/${name}/zip/HEAD`);
  const { files, imports, stack, truncated, contents } = readZip(zip);
  if (!files.length) throw new RepoError('No code files found in that repository.', 422);
  return { owner, name, files, imports, stack, truncated, contents };
}

export async function loadRepo(input: string): Promise<Repo> {
  const { contents, ...repo } = await loadSource(input);
  return repo;
}
