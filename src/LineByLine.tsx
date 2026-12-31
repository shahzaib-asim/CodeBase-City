import { useState } from 'react';
import { aiFetch, errorFrom } from './api.ts';

interface Part { from: number; to: number; notes: { line: number; text: string }[] }

/** Explains a file line by line, a stretch at a time, so long files can be read all the way through. */
export default function LineByLine({ repo, path, code, onOpen }: { repo: string; path: string; code: string[]; onOpen: () => void }) {
  const [parts, setParts] = useState<Part[]>([]);
  const [next, setNext] = useState<number | null>(1);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function more() {
    setBusy(true);
    setError('');
    try {
      const res = await aiFetch('/lines', { url: repo, path, from: next });
      if (!res.ok) throw new Error(await errorFrom(res));
      const json = await res.json();
      setParts((before) => [...before, json]);
      setNext(json.next);
      setTotal(json.total);
      onOpen();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="explain lines" aria-live="polite">
      {parts.length > 0 && (
        <>
          <h3>Line by line</h3>
          {parts.map((p) => {
            const notes = new Map(p.notes.map((n) => [n.line, n.text]));
            return (
              <ol key={p.from} className="notes">
                {Array.from({ length: p.to - p.from + 1 }, (_, i) => p.from + i)
                  .filter((line) => notes.has(line) || code[line - 1]?.trim())
                  .map((line) => (
                    <li key={line}>
                      <pre tabIndex={0}>{String(line).padStart(4)}  {code[line - 1]}</pre>
                      {notes.has(line) && <p>{notes.get(line)}</p>}
                    </li>
                  ))}
              </ol>
            );
          })}
        </>
      )}
      {next !== null && (
        <button onClick={more} disabled={busy}>
          {busy ? 'Reading the lines…' : parts.length ? `Explain the next lines (${next} of ${total})` : 'Explain line by line'}
        </button>
      )}
      {parts.length > 0 && next === null && <p className="muted">That is the whole file. Written by AI, so check it against the code.</p>}
      <p role="alert" className="error">{error}</p>
    </div>
  );
}
