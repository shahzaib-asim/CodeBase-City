import { unzipSync } from 'fflate';
import type { Repo, RepoFile } from '../shared/types.ts';
import { findImports } from './imports.ts';

export const LIMITS = { zipBytes: 30e6, fileBytes: 500e3, totalBytes: 60e6, files: 1500 };

const SKIP_DIRS = /(^|\/)(node_modules|vendor|dist|build|out|coverage|\.git|\.next)\//;
const CODE = /\.(jsx?|tsx?|mjs|cjs|py|rb|go|rs|java|kt|swift|c|h|cc|cpp|hpp|cs|php|sh|sql|html|css|scss|vue|svelte|json|ya?ml|toml|md)$/i;
const LOCKFILE = /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/;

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

export function readZip(zip: Uint8Array): Pick<Repo, 'files' | 'imports' | 'truncated'> & { contents: Map<string, Uint8Array> } {
  let total = 0;
  let count = 0;
  let truncated = false;
  // GitHub puts everything under one "name-sha/" folder.
  const strip = (name: string) => name.slice(name.indexOf('/') + 1);
  const entries = unzipSync(zip, {
    filter: ({ name, originalSize }) => {
      const path = strip(name);
      if (!CODE.test(path) || SKIP_DIRS.test(path) || LOCKFILE.test(path)) return false;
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
  const files = Object.entries(entries)
    .map(([name, bytes]) => {
      let lines = bytes.length && bytes[bytes.length - 1] !== 10 ? 1 : 0;
      for (const byte of bytes) if (byte === 10) lines++;
      return { path: strip(name), lines };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
  const contents = new Map(Object.entries(entries).map(([name, bytes]) => [strip(name), bytes]));
  const imports = findImports(files.map((f) => f.path), (path) => contents.get(path)!);
  return { files, imports, truncated, contents };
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

/** The repo plus the contents of its files. */
export async function loadSource(input: string): Promise<Repo & { contents: Map<string, Uint8Array> }> {
  const { owner, name } = parseRepo(input);
  const zip = await download(`https://codeload.github.com/${owner}/${name}/zip/HEAD`);
  const { files, imports, truncated, contents } = readZip(zip);
  if (!files.length) throw new RepoError('No code files found in that repository.', 422);
  return { owner, name, files, imports, truncated, contents };
}

export async function loadRepo(input: string): Promise<Repo> {
  const { contents, ...repo } = await loadSource(input);
  return repo;
}
