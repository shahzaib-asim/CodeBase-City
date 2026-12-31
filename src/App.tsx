import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Repo } from '../shared/types.ts';
import AiPanel from './AiPanel.tsx';
import City from './City.tsx';
import FileDetails from './FileDetails.tsx';
import type { Road } from './Roads.tsx';
import { shareSearch } from './share.ts';
import TourCaption, { type Tour } from './TourCaption.tsx';
import { layoutCity, LEGEND, type Building } from './layout.ts';

const SAMPLE = 'expressjs/express';

export default function App() {
  const [url, setUrl] = useState('');
  const [repo, setRepo] = useState<Repo | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Building | null>(null);
  const [search, setSearch] = useState('');
  const city = useMemo(() => repo && layoutCity(repo.files), [repo]);
  const roads = useMemo<Road[]>(() => {
    if (!repo || !city) return [];
    const byPath = new Map(city.buildings.map((b) => [b.path, b]));
    return repo.imports.map(([from, to]) => [byPath.get(repo.files[from].path)!, byPath.get(repo.files[to].path)!]);
  }, [repo, city]);
  const [showRoads, setShowRoads] = useState(false);
  const [tour, setTour] = useState<Tour | null>(null);
  const [step, setStep] = useState(0);
  const route = useMemo(
    () => (tour?.stops ?? []).flatMap((s) => city?.buildings.find((b) => b.path === s.path) ?? []),
    [tour, city],
  );

  function goTo(next: number) {
    setStep(next);
    setSelected(route[next - 1] ?? null);
  }
  const [summaries, setSummaries] = useState<Record<string, string>>({});

  const [copied, setCopied] = useState(false);
  const wantedFile = useRef<string | null>(null);

  // A shared link opens its city straight away.
  const openedLink = useRef(false);
  useEffect(() => {
    // Development mode runs effects twice; a second load would clear the selected file.
    if (openedLink.current) return;
    openedLink.current = true;
    const params = new URLSearchParams(location.search);
    const shared = params.get('repo');
    if (!shared) return;
    wantedFile.current = params.get('file');
    load(shared);
  }, []);

  // Once the city is laid out, select the file named in the link.
  useEffect(() => {
    if (!city || !wantedFile.current) return;
    setSelected(city.buildings.find((b) => b.path === wantedFile.current) ?? null);
    wantedFile.current = null;
  }, [city]);

  // Keep the address bar matching what is on screen.
  useEffect(() => {
    setCopied(false);
    if (!repo || wantedFile.current) return;
    history.replaceState(null, '', location.pathname + shareSearch(`${repo.owner}/${repo.name}`, selected?.path ?? null));
  }, [repo, selected]);

  async function load(input: string) {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/repo?url=${encodeURIComponent(input)}`);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) throw new Error(body?.error ?? 'The server is not responding.');
      setRepo(body);
      setSummaries({});
      setTour(null);
      setSelected(null);
      setSearch('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    load(url);
  }

  if (!repo || !city) {
    return (
      <main className="landing">
        <h1>Codebase City</h1>
        <p>Walk through any public GitHub project.</p>
        <form onSubmit={submit}>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="github.com/owner/repo" aria-label="GitHub repository link" required />
          <button disabled={busy}>{busy ? 'Building…' : 'Build my city'}</button>
        </form>
        <button className="link" disabled={busy} onClick={() => load(SAMPLE)}>or explore a sample city</button>
        <p role="alert" className="error">{error}</p>
      </main>
    );
  }

  const matches = city.buildings.filter((b) => b.path.toLowerCase().includes(search.toLowerCase()));
  return (
    <main className="explore">
      <div className="stage">
        <City city={city} selected={selected} onSelect={setSelected} roads={roads} showRoads={showRoads} route={tour ? route.slice(0, step) : null} />
      </div>
      <aside className="panel files">
        <button onClick={() => { setRepo(null); history.replaceState(null, '', location.pathname); }}>← New city</button>
        <button className="link" onClick={() => navigator.clipboard.writeText(location.href).then(() => setCopied(true), () => {})}>
          {copied ? 'Link copied' : 'Copy link to this view'}
        </button>
        <h2>{repo.owner}/{repo.name}</h2>
        <p>{repo.files.length} files{repo.truncated && ' (large repo, showing part of it)'}</p>
        <label className="toggle">
          <input type="checkbox" checked={showRoads} onChange={(e) => setShowRoads(e.target.checked)} />
          Show all import roads ({roads.length})
        </label>
        <AiPanel
          key={`${repo.owner}/${repo.name}`}
          repo={`${repo.owner}/${repo.name}`}
          onSummaries={setSummaries}
          onPick={(path) => setSelected(city.buildings.find((b) => b.path === path) ?? null)}
          onTour={(next) => { setTour(next); setStep(0); setSelected(null); }}
        />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a file" aria-label="Find a file" />
        <ul>
          {matches.slice(0, 100).map((b) => (
            <li key={b.path}>
              <button className="link" aria-pressed={b === selected} onClick={() => setSelected(b)}>{b.path}</button>
            </li>
          ))}
        </ul>
        {matches.length > 100 && <p>Type to narrow down {matches.length} files.</p>}
      </aside>
      {tour && <TourCaption tour={tour} step={step} onStep={goTo} onClose={() => setTour(null)} />}
      {selected && !tour && <FileDetails repo={repo} file={selected} all={city.buildings} summary={summaries[selected.path]} roads={roads} onSelect={setSelected} onClose={() => setSelected(null)} />}
      <ul className="panel legend">
        {LEGEND.map((l) => (
          <li key={l.label}><span style={{ background: l.color }} />{l.label}</li>
        ))}
      </ul>
    </main>
  );
}
