import { useEffect, useState } from 'react';
import { aiFetch, errorFrom } from './api.ts';
import Overview from './Overview.tsx';
import type { Tour } from './TourCaption.tsx';

interface Result { path: string; summary: string | null; startLine: number }

interface Props {
  repo: string;
  onSummaries: (summaries: Record<string, string>) => void;
  onPick: (path: string) => void;
  onTour: (tour: Tour) => void;
}

export default function AiPanel({ repo, onSummaries, onPick, onTour }: Props) {
  const [known, setKnown] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [question, setQuestion] = useState('');
  const [results, setResults] = useState<Result[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function refresh() {
    const res = await aiFetch(`/summaries?url=${encodeURIComponent(repo)}`);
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
      const res = await aiFetch('/index', { url: repo });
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

  const find = () =>
    run(async () => {
      const res = await aiFetch('/search', { url: repo, question });
      if (!res.ok) throw new Error(await errorFrom(res));
      setResults(await res.json());
    });

  const tour = () =>
    run(async () => {
      const res = await aiFetch('/ask', { url: repo, question });
      if (!res.ok) throw new Error(await errorFrom(res));
      setResults(null);
      onTour({ question, ...(await res.json()) });
    });

  return (
    <div className="ai">
      <Overview repo={repo} onPick={onPick} />
      {known > 0 && (
        <form onSubmit={(e) => { e.preventDefault(); tour(); }}>
          <label htmlFor="question">Ask about this project</label>
          <textarea
            id="question" rows={3} value={question} maxLength={300} required
            placeholder="Where does login happen?"
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (question.trim() && !busy) tour(); } }}
          />
          <div className="row">
            <button disabled={busy}>{busy && !progress ? 'Thinking…' : 'Ask & tour'}</button>
            <button type="button" className="quiet" disabled={busy || !question.trim()} onClick={find}>Find files</button>
          </div>
        </form>
      )}
      <p role="alert" className="error">{error}</p>
      {results && (
        <>
          <ul className="list" aria-label="Search results">
            {results.map((r) => (
              <li key={r.path}>
                <button onClick={() => onPick(r.path)}>
                  <b>{r.path}</b>
                  <small>{r.summary}</small>
                </button>
              </li>
            ))}
          </ul>
          <button className="quiet" onClick={() => setResults(null)}>Clear results</button>
        </>
      )}
      <div className="learn">
        <p className="muted">{known ? `The AI has read ${known} files.` : 'First, let the AI read the project so it can answer questions.'}</p>
        <button className={known ? 'quiet' : ''} onClick={learn} disabled={busy}>
          {progress ? `Reading ${progress.done} of ${progress.total || '…'}` : known ? 'Update' : 'Teach the AI this project'}
        </button>
        {progress && progress.total > 0 && <progress value={progress.done} max={progress.total} aria-label="Files read" />}
      </div>
    </div>
  );
}
