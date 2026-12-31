import { useEffect, useState } from 'react';
import type { Repo } from '../shared/types.ts';
import { kindFor, type Building } from './layout.ts';
import { IN_COLOR, OUT_COLOR, type Road } from './Roads.tsx';

const PREVIEW_LINES = 40;

interface Props { repo: Repo; file: Building; all: Building[]; summary?: string; roads: Road[]; onSelect: (file: Building) => void; onClose: () => void }

export default function FileDetails({ repo, file, all, summary, roads, onSelect, onClose }: Props) {
  const [preview, setPreview] = useState('Loading…');
  const encoded = file.path.split('/').map(encodeURIComponent).join('/');

  useEffect(() => {
    const abort = new AbortController();
    setPreview('Loading…');
    fetch(`https://raw.githubusercontent.com/${repo.owner}/${repo.name}/HEAD/${encoded}`, { signal: abort.signal })
      .then((res) => (res.ok ? res.text() : Promise.reject()))
      .then((text) => setPreview(text.split('\n').slice(0, PREVIEW_LINES).join('\n') || '(empty file)'))
      .catch(() => { if (!abort.signal.aborted) setPreview('Preview not available.'); });
    return () => abort.abort();
  }, [repo, encoded]);

  const slash = file.path.lastIndexOf('/');
  const rank = 1 + all.filter((b) => b.lines > file.lines).length;
  const links = [
    { title: 'Imports', color: OUT_COLOR, files: roads.filter(([a]) => a === file).map(([, b]) => b) },
    { title: 'Used by', color: IN_COLOR, files: roads.filter(([, b]) => b === file).map(([a]) => a) },
  ];
  return (
    <section className="panel detail" aria-label="File details">
      <button className="close" onClick={onClose} aria-label="Close file details">✕</button>
      <strong aria-live="polite">{file.path.slice(slash + 1)}</strong>
      {summary && <p>{summary}</p>}
      <dl>
        <dt>Folder</dt><dd>{file.path.slice(0, slash) || '(top level)'}</dd>
        <dt>Type</dt><dd>{kindFor(file.path)}</dd>
        <dt>Lines</dt><dd>{file.lines.toLocaleString()}</dd>
        <dt>Size rank</dt><dd>#{rank} of {all.length}</dd>
      </dl>
      {links.filter((l) => l.files.length).map((l) => (
        <div key={l.title} className="links" style={{ borderColor: l.color }}>
          <b>{l.title} ({l.files.length})</b>
          {l.files.map((f) => (
            <button key={f.path} className="link" onClick={() => onSelect(f)}>{f.path}</button>
          ))}
        </div>
      ))}
      <pre tabIndex={0} aria-label="Start of the file">{preview}</pre>
      <a href={`https://github.com/${repo.owner}/${repo.name}/blob/HEAD/${encoded}`} target="_blank" rel="noreferrer">
        Open on GitHub
      </a>
    </section>
  );
}
