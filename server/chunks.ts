import type { RepoFile } from '../shared/types.ts';

export const MAX_INDEXED_FILES = Number(process.env.MAX_INDEXED_FILES) || 150;
const CHUNK_LINES = 80;
const CHUNKS_PER_FILE = 3;
const CHUNK_CHARS = 4000;
const WORTH_READING = /\.(jsx?|tsx?|mjs|cjs|py|rb|go|rs|java|kt|swift|c|h|cc|cpp|hpp|cs|php|sh|sql|vue|svelte|md)$/i;
const SECONDARY = /(^|\/)(tests?|__tests__|examples?|fixtures|docs?)\/|\.(test|spec)\.|\.md$/i;

/** The files worth teaching the AI: real source first, then tests, examples and docs. */
export function pickFiles(files: RepoFile[], limit = MAX_INDEXED_FILES): RepoFile[] {
  return files
    .filter((f) => f.lines > 0 && WORTH_READING.test(f.path))
    .sort((a, b) => Number(SECONDARY.test(a.path)) - Number(SECONDARY.test(b.path)) || a.path.localeCompare(b.path))
    .slice(0, limit);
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
