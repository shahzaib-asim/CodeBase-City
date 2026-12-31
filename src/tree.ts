export interface Folder<T> { path: string; name: string; folders: Folder<T>[]; files: T[]; count: number }

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** Groups files by folder, each level sorted by name. */
export function buildTree<T extends { path: string }>(files: T[]): Folder<T> {
  const root: Folder<T> = { path: '', name: '', folders: [], files: [], count: 0 };
  const known = new Map<string, Folder<T>>([['', root]]);
  for (const file of files) {
    let folder = root;
    root.count++;
    for (const name of file.path.split('/').slice(0, -1)) {
      const path = folder.path ? `${folder.path}/${name}` : name;
      let next = known.get(path);
      if (!next) {
        next = { path, name, folders: [], files: [], count: 0 };
        known.set(path, next);
        folder.folders.push(next);
      }
      next.count++;
      folder = next;
    }
    folder.files.push(file);
  }
  for (const folder of known.values()) {
    folder.folders.sort((a, b) => byName(a.name, b.name));
    folder.files.sort((a, b) => byName(a.path, b.path));
  }
  return root;
}
