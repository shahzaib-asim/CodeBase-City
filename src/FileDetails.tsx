import { useEffect, useState } from 'react';
import type { Repo } from '../shared/types.ts';
import AllowAi from './AllowAi.tsx';
import Explain from './Explain.tsx';
import LineByLine from './LineByLine.tsx';
import { toSend, type LocalProject } from './local.ts';
import { hasSecret } from '../shared/files.ts';
import { languageOf } from '../shared/languages.ts';
import { kindFor, type Building } from './layout.ts';
import { IN_COLOR, OUT_COLOR, type Road } from './Roads.tsx';

const PREVIEW_LINES = 40;

interface Props { repo: Repo; local: LocalProject | null; allowed: boolean; onAllow: () => Promise<void>; file: Building; all: Building[]; summary?: string; roads: Road[]; onSelect: (file: Building) => void; onClose: () => void }

export default function FileDetails({ repo, local, allowed, onAllow, file, all, summary, roads, onSelect, onClose }: Props) {
  const [preview, setPreview] = useState('Loading…');
  const [code, setCode] = useState<string[]>([]);
  const [wide, setWide] = useState(false);
  const encoded = file.path.split('/').map(encodeURIComponent).join('/');

  const [asking, setAsking] = useState(false);
  const text = local?.contents.get(file.path);

  useEffect(() => {
    const show = (all: string) => {
      const lines = all.split('\n');
      setCode(lines);
      setPreview(lines.slice(0, PREVIEW_LINES).join('\n') || '(empty file)');
    };
    if (text !== undefined) return show(text);
    const abort = new AbortController();
    setPreview('Loading…');
    fetch(`https://raw.githubusercontent.com/${repo.owner}/${repo.name}/HEAD/${encoded}`, { signal: abort.signal })
      .then((res) => (res.ok ? res.text() : Promise.reject()))
      .then(show)
      .catch(() => { if (!abort.signal.aborted) setPreview('Preview not available.'); });
    return () => abort.abort();
  }, [repo, encoded, text]);

  const slash = file.path.lastIndexOf('/');
  const rank = 1 + all.filter((b) => b.lines > file.lines).length;
  const links = [
    { title: 'Imports', color: OUT_COLOR, files: roads.filter(([a]) => a === file).map(([, b]) => b) },
    { title: 'Used by', color: IN_COLOR, files: roads.filter(([, b]) => b === file).map(([a]) => a) },
  ];
  return (
    <section className={wide ? 'panel detail wide' : 'panel detail'} aria-label="File details">
      <header className="detail-head">
        <button className="close" onClick={onClose} aria-label="Close file details">✕</button>
        <strong aria-live="polite">{file.path.slice(slash + 1)}</strong>
      </header>
      {summary && !wide && <p>{summary}</p>}
      {local && text !== undefined && hasSecret(text) ? (
        <p className="muted">This file looks like it holds a password or key, so it is never sent to the AI.</p>
      ) : local && !allowed ? (
        asking ? <AllowAi held={toSend(local).held} onAllow={onAllow} /> : <div className="explain"><button onClick={() => { setAsking(true); setWide(true); }}>Explain this file</button></div>
      ) : (
        <>
          <Explain repo={local ? local.key : `${repo.owner}/${repo.name}`} path={file.path} code={code} onOpen={() => setWide(true)} />
          {file.lines > 0 && <LineByLine repo={local ? local.key : `${repo.owner}/${repo.name}`} path={file.path} code={code} onOpen={() => setWide(true)} />}
        </>
      )}
      <dl>
        <dt>Folder</dt><dd>{file.path.slice(0, slash) || '(top level)'}</dd>
        <dt>Language</dt><dd>{languageOf(file.path)?.name ?? 'Other'}</dd>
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
      {!wide && <pre tabIndex={0} aria-label="Start of the file">{preview}</pre>}
      {!local && (
        <a href={`https://github.com/${repo.owner}/${repo.name}/blob/HEAD/${encoded}`} target="_blank" rel="noreferrer">
          Open on GitHub
        </a>
      )}
    </section>
  );
}
