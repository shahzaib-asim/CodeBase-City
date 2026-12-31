import express from 'express';
import { existsSync } from 'node:fs';
import type { Repo } from '../shared/types.ts';
import { accounts } from './accounts.ts';
import { ai } from './ai.ts';
import { loadRepo, parseRepo, RepoError } from './repo.ts';

const app = express();
const cache = new Map<string, { at: number; repo: Repo }>();
const TTL = 10 * 60_000;
// Reading a repo takes memory and time, so only a few at once.
const MAX_LOADING = 2;
let loading = 0;

// A host puts one proxy in front of the app.
if (process.env.RENDER) app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((_req, res, next) => {
  // Stops other sites framing the app, and the browser guessing file types.
  res.set({ 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin' });
  next();
});
// Lets the host check the app is up without waking the database.
app.get('/api/health', (_req, res) => void res.json({ ok: true }));

app.use('/api/ai', ai);

app.get('/api/repo', async (req, res) => {
  try {
    const input = String(req.query.url ?? '');
    const { owner, name } = parseRepo(input);
    const key = `${owner}/${name}`.toLowerCase();
    let hit = cache.get(key);
    if (!hit || Date.now() - hit.at > TTL) {
      if (loading >= MAX_LOADING) throw new RepoError('Busy building other cities. Try again in a moment.', 429);
      loading++;
      try {
        hit = { at: Date.now(), repo: await loadRepo(input) };
      } finally {
        loading--;
      }
      cache.delete(key);
      cache.set(key, hit);
      if (cache.size > 20) cache.delete(cache.keys().next().value!);
    }
    res.json(hit.repo);
  } catch (error) {
    if (error instanceof RepoError) return void res.status(error.status).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Could not read that repository.' });
  }
});

app.use('/api', accounts);

if (existsSync('dist')) app.use(express.static('dist'));

// PORT belongs to hosting platforms; in development the preview gives it to Vite, so ignore it there.
const port = Number(process.env.npm_lifecycle_event === 'dev' ? 0 : process.env.PORT) || 3001;
app.listen(port, () => console.log(`API on http://localhost:${port}`));
