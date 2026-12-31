import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import type { Repo } from '../shared/types.ts';
import AccountCard, { useAccount } from './Account.tsx';
import AiPanel from './AiPanel.tsx';
import AllowAi from './AllowAi.tsx';
import { aiFetch, errorFrom, onFolderGone } from './api.ts';
import { pickFolder, toSend, type LocalProject } from './local.ts';
import City from './City.tsx';
import FileDetails from './FileDetails.tsx';
import FileTree from './FileTree.tsx';
import type { Road } from './Roads.tsx';
import Resizer, { usePanelWidth } from './Resizer.tsx';
import Privacy from './Privacy.tsx';
import Settings from './Settings.tsx';
import Skyline from './Skyline.tsx';
import { shareSearch } from './share.ts';
import TourCaption, { type Tour } from './TourCaption.tsx';
import { layoutCity, legendFor, tidy, type Building } from './layout.ts';

const SAMPLE = 'expressjs/express';

export default function App() {
  const [url, setUrl] = useState('');
  const [repo, setRepo] = useState<Repo | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const account = useAccount();
  const [local, setLocal] = useState<LocalProject | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [selected, setSelected] = useState<Building | null>(null);
  const [search, setSearch] = useState('');
  const [hideClutter, setHideClutter] = useState(() => localStorage.getItem('codebase-city:tidy') === '1');
  useEffect(() => localStorage.setItem('codebase-city:tidy', hideClutter ? '1' : '0'), [hideClutter]);
  // What is on show: the whole project, or only its code and documents.
  const view = useMemo(() => repo && (hideClutter ? tidy(repo) : repo), [repo, hideClutter]);
  const city = useMemo(() => view && layoutCity(view.files), [view]);
  const roads = useMemo<Road[]>(() => {
    if (!view || !city) return [];
    const byPath = new Map(city.buildings.map((b) => [b.path, b]));
    return view.imports.map(([from, to]) => [byPath.get(view.files[from].path)!, byPath.get(view.files[to].path)!]);
  }, [view, city]);
  const [showRoads, setShowRoads] = useState(false);
  const [panelWidth, setPanelWidth] = usePanelWidth();
  const [lively, setLively] = useState(() => localStorage.getItem('codebase-city:lively') === '1');
  useEffect(() => localStorage.setItem('codebase-city:lively', lively ? '1' : '0'), [lively]);
  const [tab, setTab] = useState<'files' | 'ai'>('files');
  // On phones the panel is a sheet that stays down until a tab is tapped.
  const [sheet, setSheet] = useState(false);
  const [tour, setTour] = useState<Tour | null>(null);
  const [step, setStep] = useState(0);
  const route = useMemo(
    () => (tour?.stops ?? []).flatMap((s) => city?.buildings.find((b) => b.path === s.path) ?? []),
    [tour, city],
  );

  useEffect(() => {
    if (selected || tour) setSheet(false);
  }, [selected, tour]);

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
    if (!city) return;
    // A rebuilt city has new buildings, so the selection is found again by name.
    if (!wantedFile.current) return setSelected((now) => now && (city.buildings.find((b) => b.path === now.path) ?? null));
    setSelected(city.buildings.find((b) => b.path === wantedFile.current) ?? null);
    wantedFile.current = null;
  }, [city]);

  // Esc closes the tour or the file details, unless a popup or a text box has it first.
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (document.querySelector('dialog[open], .settings .choices')) return;
      if (tour) setTour(null);
      else setSelected(null);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [tour]);

  // Keep the address bar matching what is on screen.
  useEffect(() => {
    setCopied(false);
    // A folder from your PC has no link to share.
    if (!repo || local || wantedFile.current) return;
    history.replaceState(null, '', location.pathname + shareSearch(`${repo.owner}/${repo.name}`, selected?.path ?? null));
  }, [repo, selected]);

  function show(next: Repo, folder: LocalProject | null) {
    setRepo(next);
    setLocal(folder);
    setAllowed(false);
    onFolderGone(null);
    setSummaries({});
    setTour(null);
    setSelected(null);
    setSearch('');
  }

  async function openFolder() {
    setBusy(true);
    setError('');
    try {
      const folder = await pickFolder();
      if (!folder) return;
      history.replaceState(null, '', location.pathname);
      show(folder.repo, folder);
    } catch (e) {
      setError((e as Error).message || 'That folder could not be read.');
    } finally {
      setBusy(false);
    }
  }

  async function allow() {
    const folder = local!;
    const send = async () => {
      const res = await fetch('/api/ai/local', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: folder.key, name: folder.repo.name, files: toSend(folder).files }) });
      if (!res.ok) throw new Error(await errorFrom(res));
    };
    await send();
    onFolderGone(send);
    setAllowed(true);
  }

  async function deleteData() {
    if (!confirm('Delete everything the AI saved about this folder? This removes it from the app’s database, not from Google.')) return;
    const res = await aiFetch('/local', { url: local!.key }, 'DELETE');
    if (!res.ok) return alert(await errorFrom(res));
    onFolderGone(null);
    setAllowed(false);
    setSummaries({});
    setTour(null);
    setSelected(null);
  }

  async function load(input: string) {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/repo?url=${encodeURIComponent(input)}`);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) throw new Error(body?.error ?? 'The server is not responding.');
      show(body, null);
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

  if (!repo || !view || !city) {
    return (
      <main className="landing">
        <Skyline />
        <div className="hero">
          <h1>Codebase City</h1>
          <p className="tagline">Turn your code into a city you can explore.</p>
          <div className="card">
            <form onSubmit={submit}>
              <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="github.com/owner/repo" aria-label="GitHub repository link" required />
              <button disabled={busy}>{busy ? 'Building…' : 'Build my city'}</button>
            </form>
            <p className="or">or</p>
            <button className="folder-button" disabled={busy} onClick={openFolder}>Open a folder from your PC</button>
            <p className="hint">Your browser reads it here. Nothing is sent unless you turn on AI. If the browser says “upload”, the files still stay on your PC.</p>
            <p role="alert" className="error">{error}</p>
          </div>
          <button className="sample" disabled={busy} onClick={() => load(SAMPLE)}>Explore a sample city →</button>
          <AccountCard account={account} onOpen={load} />
          <Privacy />
          {new URLSearchParams(location.search).get('signin') === 'failed' && <p className="error">Sign-in did not work. Please try again.</p>}
        </div>
      </main>
    );
  }

  const matches = city.buildings.filter((b) => b.path.toLowerCase().includes(search.toLowerCase()));
  return (
    <main className="explore" style={{ '--panel': `${panelWidth}px` } as CSSProperties}>
      <div className="stage">
        <City city={city} selected={selected} onSelect={setSelected} roads={roads} showRoads={showRoads} route={tour ? route.slice(0, step) : null} lively={lively} name={repo.name} />
      </div>
      <p className="title-chip">{repo.name}</p>
      <aside className={sheet ? 'panel files open' : 'panel files'}>
        <header>
          <div className="row">
            <button className="quiet" onClick={() => { setRepo(null); history.replaceState(null, '', location.pathname); }}>← New city</button>
            {!local && (
              <button className="quiet" onClick={() => navigator.clipboard.writeText(location.href).then(() => setCopied(true), () => {})}>
                {copied ? 'Copied ✓' : 'Copy link'}
              </button>
            )}
          </div>
          {!local && account.user && (
            <button className="quiet save" disabled={account.cities.includes(`${repo.owner}/${repo.name}`)} onClick={() => account.save(`${repo.owner}/${repo.name}`)}>
              {account.cities.includes(`${repo.owner}/${repo.name}`) ? '★ Saved' : '☆ Save city'}
            </button>
          )}
          <h2>{repo.name}</h2>
          <p className="muted">{repo.owner} · {view.files.length} files{view.files.length < repo.files.length && `, ${repo.files.length - view.files.length} hidden`}{repo.truncated && ' (showing part of a large repo)'}</p>
          {!!repo.stack?.length && <ul className="stack" aria-label="Built with">{repo.stack.map((name) => <li key={name}>{name}</li>)}</ul>}
          <ul className="key" aria-label="Colours">
            {legendFor(view.files.map((f) => f.path)).map((l) => <li key={l.label}><span style={{ background: l.color }} />{l.label}</li>)}
          </ul>
        </header>
        <nav className="tabs" aria-label="Panel">
          {(['files', 'ai'] as const).map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => { setTab(t); setSheet(true); }}>{t === 'files' ? 'Files' : 'Ask AI'}</button>
          ))}
          <button className="sheet-close" aria-label="Close panel" onClick={() => setSheet(false)}>▾</button>
        </nav>
        <div className="tab" hidden={tab !== 'files'}>
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a file…" aria-label="Find a file" />
          <label className="toggle">
            <input type="checkbox" role="switch" checked={showRoads} onChange={(e) => setShowRoads(e.target.checked)} />
            Show all import roads ({roads.length})
          </label>
          <label className="toggle">
            <input type="checkbox" role="switch" checked={hideClutter} onChange={(e) => setHideClutter(e.target.checked)} />
            Hide dot files and settings
          </label>
          {search ? (
            <ul className="list">
              {matches.slice(0, 100).map((b) => (
                <li key={b.path}>
                  <button aria-pressed={b === selected} onClick={() => setSelected(b)}>
                    <span style={{ background: b.color }} className="swatch" />
                    <b>{b.path.slice(b.path.lastIndexOf('/') + 1)}</b>
                    <small>{b.path.slice(0, Math.max(0, b.path.lastIndexOf('/'))) || 'top level'}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <FileTree key={`${repo.owner}/${repo.name}`} files={city.buildings} selected={selected} onSelect={setSelected} />
          )}
          {search && matches.length > 100 && <p className="muted">Showing 100 of {matches.length}. Type more to narrow down.</p>}
          {matches.length === 0 && <p className="muted">No file matches that.</p>}
        </div>
        {/* Kept mounted while hidden, so a reading in progress carries on. */}
        <div className="tab" hidden={tab !== 'ai'}>
          {local && !allowed ? (
            <AllowAi held={toSend(local).held} onAllow={allow} />
          ) : (
            <>
              <AiPanel
                key={local ? local.key : `${repo.owner}/${repo.name}`}
                repo={local ? local.key : `${repo.owner}/${repo.name}`}
                onSummaries={setSummaries}
                onPick={(path) => setSelected(city.buildings.find((b) => b.path === path) ?? null)}
                onTour={(next) => { setTour(next); setStep(0); setSelected(null); }}
              />
              {local && <button className="quiet" onClick={deleteData}>Delete this folder’s AI data</button>}
            </>
          )}
        </div>
      </aside>
      <Resizer width={panelWidth} onResize={setPanelWidth} />
      <Settings lively={lively} onChange={setLively} />
      {tour && <TourCaption tour={tour} step={step} onStep={goTo} onClose={() => setTour(null)} />}
      {selected && !tour && <FileDetails key={selected.path} repo={repo} local={local} allowed={allowed} onAllow={allow} file={selected} all={city.buildings} summary={summaries[selected.path]} roads={roads} onSelect={setSelected} onClose={() => setSelected(null)} />}
      <ul className="panel legend">
        {legendFor(view.files.map((f) => f.path)).map((l) => (
          <li key={l.label}><span style={{ background: l.color }} />{l.label}</li>
        ))}
      </ul>
    </main>
  );
}
