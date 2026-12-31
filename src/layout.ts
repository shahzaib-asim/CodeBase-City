import type { RepoFile } from '../shared/types.ts';

export interface Building extends RepoFile { x: number; z: number; h: number; color: string }
export interface District { name: string; x: number; z: number; w: number; d: number; depth: number }

const CELL = 1.6;
const PAD = 0.8;

const COLORS: [RegExp, string, string][] = [
  [/\.(tsx|jsx|vue|svelte)$/i, '#8f7cf0', 'Components'],
  [/\.(ts|js|mjs|cjs)$/i, '#27d3e0', 'JavaScript / TypeScript'],
  [/\.(py|rb|go|rs|java|kt|swift|c|h|cc|cpp|hpp|cs|php|sh)$/i, '#ff6f91', 'Other code'],
  [/\.(html|css|scss)$/i, '#ffb03a', 'Markup and styles'],
  [/\.sql$/i, '#5fd17a', 'Database'],
  [/./, '#c9c4e0', 'Docs and config'],
];
export const LEGEND = COLORS.map(([, color, label]) => ({ color, label }));
const match = (path: string) => COLORS.find(([test]) => test.test(path))!;
export const colorFor = (path: string) => match(path)[1];
export const kindFor = (path: string) => match(path)[2];
export const heightFor = (lines: number) => Math.min(20, 0.8 + Math.sqrt(lines) * 0.35);

interface Folder { name: string; folders: Map<string, Folder>; files: RepoFile[] }
interface Box { w: number; d: number; place: (x: number, z: number) => void }

/** Folders become districts, packed in rows with streets between them. */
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
    for (const file of folder.files) {
      items.push({
        w: CELL,
        d: CELL,
        place: (x, z) =>
          buildings.push({ ...file, x: x + CELL / 2, z: z + CELL / 2, h: heightFor(file.lines), color: colorFor(file.path) }),
      });
    }
    items.sort((a, b) => b.d - a.d);
    const rowWidth = Math.max(...items.map((i) => i.w), Math.sqrt(items.reduce((sum, i) => sum + i.w * i.d, 0)) * 1.1);
    const spots: [Box, number, number][] = [];
    let x = 0, z = 0, rowDepth = 0, width = 0;
    for (const item of items) {
      if (x > 0 && x + item.w > rowWidth + 0.001) {
        z += rowDepth;
        x = 0;
        rowDepth = 0;
      }
      spots.push([item, x, z]);
      x += item.w;
      rowDepth = Math.max(rowDepth, item.d);
      width = Math.max(width, x);
    }
    const w = width + PAD * 2;
    const d = z + rowDepth + PAD * 2;
    return {
      w,
      d,
      place: (left, top) => {
        districts.push({ name: folder.name, x: left + w / 2, z: top + d / 2, w: w - 0.4, d: d - 0.4, depth });
        for (const [item, ix, iz] of spots) item.place(left + PAD + ix, top + PAD + iz);
      },
    };
  }

  const city = pack(root, 0);
  city.place(-city.w / 2, -city.d / 2);
  return { buildings, districts, size: Math.max(city.w, city.d) };
}
