import { languageOf } from '../shared/languages.ts';
import type { RepoFile } from '../shared/types.ts';

export const MAX_INDEXED_FILES = Number(process.env.MAX_INDEXED_FILES) || 500;
const CHUNK_LINES = 80;
const CHUNKS_PER_FILE = 3;
const CHUNK_CHARS = 4000;
const SECONDARY = /(^|\/)(tests?|__tests__|examples?|fixtures|docs?)\/|\.(test|spec)\.|_test\.dart$|\.(g|freezed)\.dart$|(^|\/)migrations\/|\.md$/i;

/** Every file in the city is taught to the AI: source first, then settings and page markup, then tests, examples and docs. */
export function pickFiles(files: RepoFile[], limit = MAX_INDEXED_FILES): RepoFile[] {
  const rank = (path: string) => {
    if (SECONDARY.test(path)) return 2;
    const group = languageOf(path)?.group;
    return group === 'markup' || group === 'other' ? 1 : 0;
  };
  return [...files].sort((a, b) => rank(a.path) - rank(b.path) || a.path.localeCompare(b.path)).slice(0, limit);
}

/** The first few windows of a file. */
export function chunkFile(code: string): { startLine: number; content: string }[] {
  const lines = code.split('\n');
  const chunks = [];
  for (let start = 0; start < lines.length && chunks.length < CHUNKS_PER_FILE; start += CHUNK_LINES) {
    const content = lines.slice(start, start + CHUNK_LINES).join('\n').replaceAll('\0', '').slice(0, CHUNK_CHARS).trim();
    if (content) chunks.push({ startLine: start + 1, content });
  }
  return chunks;
}
