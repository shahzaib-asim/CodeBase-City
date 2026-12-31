import { languageOf, type Group } from '../shared/languages.ts';
import type { RepoFile } from '../shared/types.ts';

export interface Building extends RepoFile { x: number; z: number; h: number; color: string }
export interface District { name: string; x: number; z: number; w: number; d: number; depth: number; tone: number }

const CELL = 1.7;
const PAD = 0.7;
const STREET = 0.5;

const COLORS: Record<Group, [string, string]> = {
  components: ['#a64dff', 'Components'],
  js: ['#ffd23f', 'JavaScript'],
  ts: ['#00d9ff', 'TypeScript'],
  python: ['#3d6bff', 'Python'],
  c: ['#9aa7c7', 'C'],
  cpp: ['#ff2e63', 'C++'],
  csharp: ['#0f9d8a', 'C#'],
  java: ['#a8561f', 'Java / Kotlin'],
  mobile: ['#ff8fd8', 'Dart / Swift'],
  code: ['#8b2f5c', 'Other code'],
  markup: ['#ff8a00', 'Markup and styles'],
  database: ['#2ee65c', 'Database'],
  other: ['#f4f4f4', 'Docs and config'],
};
/** The colour key, listing only what this project contains. */
export function legendFor(paths: string[]) {
  const used = new Set(paths.map((path) => languageOf(path)?.group ?? 'other'));
  return Object.entries(COLORS).filter(([group]) => used.has(group as Group)).map(([, [color, label]]) => ({ color, label }));
}
const match = (path: string) => COLORS[languageOf(path)?.group ?? 'other'];
export const colorFor = (path: string) => match(path)[0];
export const kindFor = (path: string) => match(path)[1];
/** Dot files and settings files: real, but rarely what you came to read. */
const isClutter = (path: string) => {
  const language = languageOf(path);
  return /(^|\/)\./.test(path) || !language || (language.group === 'other' && !/\.mdx?$/i.test(path));
};

/** The project without its clutter, with the import positions renumbered to match. */
export function tidy<T extends { files: RepoFile[]; imports: [number, number][] }>(repo: T): T {
  const moved = new Map<number, number>();
  const files = repo.files.filter((file, i) => !isClutter(file.path) && moved.set(i, moved.size));
  if (!files.length) return repo;
  const imports = repo.imports.flatMap(([a, b]) => (moved.has(a) && moved.has(b) ? [[moved.get(a)!, moved.get(b)!] as [number, number]] : []));
  return { ...repo, files, imports };
}

export const heightFor = (lines: number) => Math.min(11, 0.9 + Math.sqrt(lines) * 0.22);

interface Folder { name: string; folders: Map<string, Folder>; files: RepoFile[] }
/** `place` puts the box at (x, z); it may be given more room than it needs, to close gaps. */
interface Box { w: number; d: number; place: (x: number, z: number, w: number, d: number, tone: number) => void }
interface Spot { box: Box; x: number; z: number; w: number; d: number }

/** Lays boxes in rows. Tries several row widths and keeps the squarest, tightest result. */
function shelve(boxes: Box[]) {
  const sorted = [...boxes].sort((a, b) => b.d - a.d || b.w - a.w);
  const widest = Math.max(...sorted.map((b) => b.w));
  const area = sorted.reduce((sum, b) => sum + b.w * b.d, 0);
  let best: { spots: Spot[]; w: number; d: number; score: number } | undefined;

  for (const factor of [0.8, 0.95, 1.1, 1.25, 1.45, 1.7]) {
    const limit = Math.max(widest, Math.sqrt(area) * factor);
    const rows: Box[][] = [[]];
    let x = 0;
    for (const box of sorted) {
      if (x > 0 && x + box.w > limit + 0.001) {
        rows.push([]);
        x = 0;
      }
      rows[rows.length - 1].push(box);
      x += box.w;
    }
    const w = Math.max(...rows.map((row) => row.reduce((sum, b) => sum + b.w, 0)));
    const spots: Spot[] = [];
    let z = 0;
    for (const row of rows) {
      const depth = Math.max(...row.map((b) => b.d));
      // Share spare width out, so every row ends flush.
      const spare = (w - row.reduce((sum, b) => sum + b.w, 0)) / row.length;
      let left = 0;
      for (const box of row) {
        spots.push({ box, x: left, z, w: box.w + spare, d: depth });
        left += box.w + spare;
      }
      z += depth;
    }
    const score = Math.max(w, z) ** 2;
    if (!best || score < best.score) best = { spots, w, d: z, score };
  }
  return best!;
}

/** The files of one folder as a neat grid, tallest at the back so none hide the others. */
function grid(files: RepoFile[], buildings: Building[]): Box {
  const columns = Math.ceil(Math.sqrt(files.length));
  const w = columns * CELL;
  const d = Math.ceil(files.length / columns) * CELL;
  return {
    w,
    d,
    place: (left, top, roomW, roomD) =>
      [...files]
        .sort((a, b) => b.lines - a.lines || a.path.localeCompare(b.path))
        .forEach((file, i) =>
          buildings.push({
            ...file,
            x: left + (roomW - w) / 2 + (i % columns) * CELL + CELL / 2,
            z: top + (roomD - d) / 2 + Math.floor(i / columns) * CELL + CELL / 2,
            h: heightFor(file.lines),
            color: colorFor(file.path),
          }),
        ),
  };
}

/** Folders become districts, set out as city blocks with streets between them. */
export function layoutCity(files: RepoFile[]) {
  const root: Folder = { name: '', folders: new Map(), files: [] };
  for (const file of files) {
    let folder = root;
    for (const part of file.path.split('/').slice(0, -1)) {
      let next = folder.folders.get(part);
      if (!next) folder.folders.set(part, (next = { name: part, folders: new Map(), files: [] }));
      folder = next;
    }
    folder.files.push(file);
  }

  const buildings: Building[] = [];
  const districts: District[] = [];

  function pack(folder: Folder, depth: number): Box {
    const items: Box[] = [...folder.folders.values()].map((child) => pack(child, depth + 1));
    if (folder.files.length) items.push(grid(folder.files, buildings));
    const inner = shelve(items);
    const edge = PAD * 2 + STREET;
    return {
      w: inner.w + edge,
      d: inner.d + edge,
      place: (left, top, w, d, tone) => {
        districts.push({ name: folder.name, x: left + w / 2, z: top + d / 2, w: w - STREET, d: d - STREET, depth, tone });
        const scaleX = (w - edge) / inner.w;
        const scaleZ = (d - edge) / inner.d;
        inner.spots.forEach((spot, i) =>
          spot.box.place(
            left + edge / 2 + spot.x * scaleX,
            top + edge / 2 + spot.z * scaleZ,
            spot.w * scaleX,
            spot.d * scaleZ,
            depth === 0 ? i : tone,
          ),
        );
      },
    };
  }

  const city = pack(root, 0);
  city.place(-city.w / 2, -city.d / 2, city.w, city.d, 0);
  return { buildings, districts, size: Math.max(city.w, city.d) };
}
