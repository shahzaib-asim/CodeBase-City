import express, { type Response } from 'express';
import { createDb } from './db.ts';
import { explain } from './explain.ts';
import { forget, indexRepo, projectKey, search, summaries } from './indexer.ts';
import { LOCAL_KEY } from '../shared/files.ts';
import { forgetFolder, loadSource, RepoError, saveFolder } from './repo.ts';
import { ask } from './tour.ts';

let db: ReturnType<typeof createDb> | undefined;
const database = () => {
  if (!process.env.DATABASE_URL) throw new RepoError('The AI is not set up: DATABASE_URL is missing.', 503);
  return (db ??= createDb());
};

/** A simple daily allowance, so one visitor cannot use up the free AI quota. */
function allowance(limit: number) {
  let day = '';
  let used = 0;
  return () => {
    const today = new Date().toISOString().slice(0, 10);
    if (day !== today) [day, used] = [today, 0];
    if (++used > limit) throw new RepoError('This demo has reached its daily AI limit. Try again tomorrow.', 429);
  };
}
const countIndex = allowance(10);
const countSearch = allowance(200);
const countAsk = allowance(50);
const countExplain = allowance(100);
const countFolder = allowance(30);
let indexing = false;

const fail = (res: Response, error: unknown) => {
  if (!(error instanceof RepoError)) console.error(error);
  const message = error instanceof RepoError ? error.message : 'Something went wrong with the AI.';
  if (res.headersSent) res.end(`data: ${JSON.stringify({ error: message })}\n\n`);
  else res.status(error instanceof RepoError ? error.status : 500).json({ error: message });
};

export const ai = express.Router();
// Folders are much bigger than other requests, so only this route accepts a large body.
ai.post('/local', express.json({ limit: '12mb' }), (req, res) => {
  try {
    countFolder();
    saveFolder(String(req.body?.url ?? ''), String(req.body?.name ?? '').slice(0, 100), req.body?.files);
    res.json({});
  } catch (error) {
    fail(res, error);
  }
});

ai.use(express.json({ limit: '4kb' }));

ai.delete('/local', async (req, res) => {
  try {
    const url = String(req.body?.url ?? '');
    if (!LOCAL_KEY.test(url)) throw new RepoError('Only your own folders can be deleted.', 403);
    if (indexing) throw new RepoError('The AI is still reading. Try again shortly.', 429);
    forgetFolder(url);
    await forget(database(), url);
    res.json({});
  } catch (error) {
    fail(res, error);
  }
});

ai.get('/summaries', async (req, res) => {
  try {
    res.json(await summaries(database(), String(req.query.url ?? '')));
  } catch (error) {
    fail(res, error);
  }
});

// Progress is streamed as server-sent events. POST needs a JSON body, so other websites cannot trigger it.
ai.post('/index', async (req, res) => {
  try {
    const url = String(req.body?.url ?? '');
    projectKey(url);
    const client = database();
    // Said before streaming starts, so the browser can send the folder again.
    if (LOCAL_KEY.test(url)) await loadSource(url);
    if (indexing) throw new RepoError('The AI is already reading a project. Try again shortly.', 429);
    countIndex();
    indexing = true;
    try {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      await indexRepo(client, url, (done, total) => res.write(`data: ${JSON.stringify({ done, total })}\n\n`));
      res.end();
    } finally {
      indexing = false;
    }
  } catch (error) {
    fail(res, error);
  }
});

ai.post('/ask', async (req, res) => {
  try {
    const question = String(req.body?.question ?? '').trim().slice(0, 300);
    if (!question) throw new RepoError('Type a question first.');
    res.json(await ask(database(), String(req.body?.url ?? ''), question, countAsk));
  } catch (error) {
    fail(res, error);
  }
});

ai.post('/explain', async (req, res) => {
  try {
    res.json(await explain(database(), String(req.body?.url ?? ''), String(req.body?.path ?? ''), countExplain));
  } catch (error) {
    fail(res, error);
  }
});

ai.post('/search', async (req, res) => {
  try {
    const question = String(req.body?.question ?? '').trim().slice(0, 300);
    if (!question) throw new RepoError('Type a question first.');
    const client = database();
    countSearch();
    const files = await search(client, String(req.body?.url ?? ''), question);
    res.json(files.map(({ content, ...file }) => file));
  } catch (error) {
    fail(res, error);
  }
});
