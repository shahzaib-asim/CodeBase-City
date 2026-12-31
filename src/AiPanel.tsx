import { useEffect, useState, type FormEvent } from 'react';
import type { Tour } from './TourCaption.tsx';

interface Result { path: string; summary: string | null; startLine: number }

interface Props {
  repo: string;
  onSummaries: (summaries: Record<string, string>) => void;
  onPick: (path: string) => void;
  onTour: (tour: Tour) => void;
}

async function errorFrom(res: Response) {
  return (await res.json().catch(() => null))?.error ?? 'The server is not responding.';
}

const post = (path: string, body: object) =>
  fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export default function AiPanel({ repo, onSummaries, onPick, onTour }: Props) {
  const [known, setKnown] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [question, setQuestion] = useState('');
  const [results, setResults] = useState<Result[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function refresh() {
    const res = await fetch(`/api/ai/summaries?url=${encodeURIComponent(repo)}`);
    if (!res.ok) throw new Error(await errorFrom(res));
    const summaries: Record<string, string> = await res.json();
    setKnown(Object.keys(summaries).length);
    onSummaries(summaries);
  }

  useEffect(() => {
    refresh().catch((e) => setError(e.message));
  }, [repo]);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  const learn = () =>
    run(async () => {
      setProgress({ done: 0, total: 0 });
      const res = await post('/api/ai/index', { url: repo });
      if (!res.ok || !res.body) throw new Error(await errorFrom(res));
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          const events = (buffer + value).split('\n\n');
          buffer = events.pop()!;
          for (const event of events) {
            const data = JSON.parse(event.replace(/^data: /, ''));
            if (data.error) throw new Error(data.error);
            setProgress(data);
          }
        }
      } finally {
        await refresh(); // Finished batches are saved even when a run stops early.
      }
    });

  function find(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      const res = await post('/api/ai/search', { url: repo, question });
      if (!res.ok) throw new Error(await errorFrom(res));
      setResults(await res.json());
    });
  }

  const tour = () =>
    run(async () => {
      const res = await post('/api/ai/ask', { url: repo, question });
      if (!res.ok) throw new Error(await errorFrom(res));
      setResults(null);
      onTour({ question, ...(await res.json()) });
    });

  return (
    <div className="ai">
      <button onClick={learn} disabled={busy}>
        {progress ? `Reading ${progress.done}/${progress.total || '…'}` : known ? `AI knows ${known} files · update` : 'Teach the AI this project'}
      </button>
      {known > 0 && (
        <form onSubmit={find}>
          <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Where does login happen?" aria-label="Ask about this project" maxLength={300} required />
          <button disabled={busy}>Find</button>
          <button type="button" disabled={busy || !question.trim()} onClick={tour}>Ask</button>
        </form>
      )}
      <p role="alert" className="error">{error}</p>
      {results && (
        <ul aria-label="Search results">
          {results.map((r) => (
            <li key={r.path}>
              <button className="link" onClick={() => onPick(r.path)}>{r.path}</button>
              <span>{r.summary}</span>
            </li>
          ))}
          <li><button className="link" onClick={() => setResults(null)}>Clear results</button></li>
        </ul>
      )}
    </div>
  );
}
