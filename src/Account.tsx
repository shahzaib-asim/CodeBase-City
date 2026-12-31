import { useEffect, useState } from 'react';

export interface Account {
  enabled: boolean;
  user: { login: string } | null;
  cities: string[];
}
const NOBODY: Account = { enabled: false, user: null, cities: [] };

async function send(path: string, method: string, body: object = {}) {
  const res = await fetch(`/api${path}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'The server is not responding.');
}

export function useAccount() {
  const [account, setAccount] = useState<Account>(NOBODY);
  const refresh = () =>
    fetch('/api/me').then((res) => (res.ok ? res.json() : NOBODY)).then(setAccount, () => setAccount(NOBODY));
  useEffect(() => { void refresh(); }, []);
  const change = (path: string, method: string, body?: object) => send(path, method, body).then(refresh, (e) => alert(e.message));

  return {
    ...account,
    save: (repo: string) => change('/cities', 'POST', { repo }),
    remove: (repo: string) => change('/cities', 'DELETE', { repo }),
    signOut: () => change('/logout', 'POST'),
    deleteAccount: () => {
      if (confirm('Delete your account and saved cities? This cannot be undone.')) void change('/account', 'DELETE');
    },
  };
}

/** On the start page: sign in, or your saved cities. */
export default function AccountCard({ account, onOpen }: { account: ReturnType<typeof useAccount>; onOpen: (repo: string) => void }) {
  if (!account.enabled) return null;
  if (!account.user) return <a className="signin" href="/api/auth/github">Sign in with GitHub to save cities</a>;
  return (
    <div className="card saved">
      <h2>My cities</h2>
      <p className="muted">Signed in as {account.user.login}</p>
      {account.cities.length === 0 && <p className="muted">Open a GitHub project and press “Save city”.</p>}
      <ul>
        {account.cities.map((repo) => (
          <li key={repo}>
            <button className="quiet" onClick={() => onOpen(repo)}>{repo}</button>
            <button className="quiet" aria-label={`Remove ${repo}`} onClick={() => account.remove(repo)}>✕</button>
          </li>
        ))}
      </ul>
      <p>
        <button className="link" onClick={account.signOut}>Sign out</button>
        {' · '}
        <button className="link" onClick={account.deleteAccount}>Delete my account</button>
      </p>
    </div>
  );
}
