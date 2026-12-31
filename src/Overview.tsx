import { useEffect, useState } from 'react';
import { aiFetch, errorFrom } from './api.ts';

interface Result {
  summary: string;
  features: string[];
  stack: { name: string; use: string }[];
  folders: { path: string; role: string }[];
  flow: string[];
  start: { path: string; why: string }[];
  run: string[];
}

/** The overview as Markdown, ready to paste into a README. */
function asText(r: Result) {
  const list = (title: string, rows: string[]) => (rows.length ? `\n\n## ${title}\n\n${rows.map((row) => `- ${row}`).join('\n')}` : '');
  return `## What it is\n\n${r.summary}`
    + list('What you can do with it', r.features)
    + list('What it is built with', r.stack.map((s) => `${s.name}: ${s.use}`))
    + list('Main folders', r.folders.map((f) => `${f.path}: ${f.role}`))
    + list('How it works', r.flow)
    + list('Where to start reading', r.start.map((s) => `${s.path}: ${s.why}`))
    + list('How to run it', r.run)
    + '\n';
}

/** A detailed explanation of the whole project. */
export default function Overview({ repo, onPick }: { repo: string; onPick: (path: string) => void }) {
  const [result, setResult] = useState<Result | null>(null);
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!busy) return;
    setSeconds(0);
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [busy]);

  async function load() {
    setBusy(true);
    setError('');
    try {
      const res = await aiFetch('/overview', { url: repo });
      if (!res.ok) throw new Error(await errorFrom(res));
      setResult(await res.json());
      setOpen(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="explain overview">
      <button onClick={result ? () => setOpen(!open) : load} disabled={busy}>
        {busy ? 'Studying the project…' : !result ? 'Explain this project' : open ? 'Hide the overview' : 'Show the overview'}
      </button>
      {busy && (
        <div className="waiting">
          <progress aria-label="Studying the project" />
          <p className="muted">This can take up to a minute or two. {seconds}s so far.</p>
        </div>
      )}
      <p role="alert" className="error">{error}</p>
      {result && open && (
        <div aria-live="polite">
          <button className="quiet" onClick={() => navigator.clipboard.writeText(asText(result)).then(() => setCopied(true), () => setError('Could not copy.'))}>
            {copied ? 'Copied ✓' : 'Copy the overview'}
          </button>
          <h3>What it is</h3>
          <p>{result.summary}</p>
          {result.features.length > 0 && (<><h3>What you can do with it</h3><ul>{result.features.map((f, i) => <li key={i}>{f}</li>)}</ul></>)}
          {result.stack.length > 0 && (<><h3>What it’s built with</h3><ul>{result.stack.map((s, i) => <li key={i}><b>{s.name}:</b> {s.use}</li>)}</ul></>)}
          {result.folders.length > 0 && (<><h3>Main folders</h3><ul>{result.folders.map((f, i) => <li key={i}><b>{f.path}:</b> {f.role}</li>)}</ul></>)}
          {result.flow.length > 0 && (<><h3>How it works, step by step</h3><ol>{result.flow.map((f, i) => <li key={i}>{f}</li>)}</ol></>)}
          {result.start.length > 0 && (
            <>
              <h3>Where to start reading</h3>
              <ol>{result.start.map((s) => <li key={s.path}><button className="link" onClick={() => onPick(s.path)}>{s.path}</button><p>{s.why}</p></li>)}</ol>
            </>
          )}
          {result.run.length > 0 && (<><h3>How to run it</h3><ol>{result.run.map((r, i) => <li key={i}>{r}</li>)}</ol></>)}
          <p className="muted">Written by AI, so check it against the code.</p>
        </div>
      )}
    </div>
  );
}
