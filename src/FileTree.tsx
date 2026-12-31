import { useEffect, useMemo, useState } from 'react';
import type { Building } from './layout.ts';
import { buildTree, type Folder } from './tree.ts';

interface Props { files: Building[]; selected: Building | null; onSelect: (file: Building) => void }

/** Folders first, closed until you open them. The selected file's folders open by themselves. */
export default function FileTree({ files, selected, onSelect }: Props) {
  const tree = useMemo(() => buildTree(files), [files]);
  const [open, setOpen] = useState(new Set<string>());

  useEffect(() => {
    if (!selected) return;
    const parts = selected.path.split('/').slice(0, -1);
    setOpen((now) => new Set([...now, ...parts.map((_, i) => parts.slice(0, i + 1).join('/'))]));
  }, [selected]);

  const toggle = (path: string) =>
    setOpen((now) => {
      const next = new Set(now);
      if (!next.delete(path)) next.add(path);
      return next;
    });

  const level = (folder: Folder<Building>) => (
    <>
      {folder.folders.map((child) => (
        <li key={child.path}>
          <button className="folder" aria-expanded={open.has(child.path)} onClick={() => toggle(child.path)}>
            <span className="arrow" aria-hidden="true">▸</span>
            <b>{child.name}</b>
            <span className="count">{child.count}</span>
          </button>
          {open.has(child.path) && <ul>{level(child)}</ul>}
        </li>
      ))}
      {folder.files.map((file) => (
        <li key={file.path}>
          <button aria-pressed={file === selected} onClick={() => onSelect(file)}>
            <span className="dot" style={{ background: file.color }} aria-hidden="true" />
            <span>{file.path.slice(file.path.lastIndexOf('/') + 1)}</span>
          </button>
        </li>
      ))}
    </>
  );

  return <ul className="list tree" aria-label="Files by folder">{level(tree)}</ul>;
}
