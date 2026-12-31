import { useState } from 'react';
import { aiFetch } from './api.ts';

interface Explanation {
  purpose: string;
  steps: { from: number; to: number; title: string; text: string }[];
  connections: string;
  words: { term: string; meaning: string }[];
  readLines?: number;
}

/** The "Explain this file" button and the walk-through it fetches. Each step can show its own lines. */
export default function Explain({ repo, path, code, onOpen }: { repo: string; path: string; code: string[]; onOpen: () => void }) {
  const [result, setResult] = useState<Explanation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    setBusy(true);
    setError('');
    try {
      const res = await aiFetch('/explain', { url: repo, path });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json) throw new Error(json?.error ?? 'The server is not responding.');
      setResult(json);
      onOpen();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!result) {
    return (
      <div className="explain">
        <button onClick={load} disabled={busy}>{busy ? 'Reading the file…' : 'Explain this file'}</button>
        <p role="alert" className="error">{error}</p>
      </div>
    );
  }
  return (
    <div className="explain" aria-live="polite">
      <h3>What it’s for</h3>
      <p>{result.purpose}</p>
      <h3>How it works</h3>
      <ol>
        {result.steps.map((s, i) => (
          <li key={i}>
            <b>{s.title}</b>
            <p>{s.text}</p>
            {code.length > 0 && (
              <details>
                <summary>{s.from === s.to ? `Line ${s.from}` : `Lines ${s.from}–${s.to}`}</summary>
                <pre tabIndex={0}>{code.slice(s.from - 1, s.to).map((line, n) => `${String(s.from + n).padStart(4)}  ${line}`).join('\n')}</pre>
              </details>
            )}
          </li>
        ))}
      </ol>
      {result.connections && (<><h3>How it connects</h3><p>{result.connections}</p></>)}
      {result.words.length > 0 && (
        <>
          <h3>Words to know</h3>
          <dl>{result.words.map((w) => (<div key={w.term}><dt>{w.term}</dt><dd>{w.meaning}</dd></div>))}</dl>
        </>
      )}
      <p className="muted">{result.readLines ? `Only the first ${result.readLines} lines were read. ` : ''}Written by AI, so check it against the code.</p>
    </div>
  );
}
