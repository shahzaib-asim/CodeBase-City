import { createHash, randomBytes } from 'node:crypto';
import express, { type Request, type Response } from 'express';
import { database } from './database.ts';
import { parseRepo, RepoError } from './repo.ts';

const SESSION_DAYS = 30;
const MAX_SAVED = 50;

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const at = part.indexOf('=');
    if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim() || undefined;
  }
}

export const fingerprint = (token: string) => createHash('sha256').update(token).digest('hex');

const appUrl = () => (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173').replace(/\/$/, '');
const configured = () => Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET && process.env.DATABASE_URL);
// HttpOnly: page scripts cannot read it. SameSite=Lax: other sites cannot post with it.
const cookie = () => ({ httpOnly: true, sameSite: 'lax' as const, secure: appUrl().startsWith('https:'), path: '/' });

async function userOf(req: Request) {
  const token = readCookie(req.headers.cookie, 'session');
  if (!token) return null;
  const session = await database().session.findUnique({ where: { id: fingerprint(token) }, include: { user: true } });
  return session && session.expiresAt > new Date() ? session.user : null;
}

async function signedIn(req: Request) {
  const user = await userOf(req);
  if (!user) throw new RepoError('Sign in first.', 401);
  return user;
}

const handle = (work: (req: Request, res: Response) => Promise<unknown>) => async (req: Request, res: Response) => {
  try {
    await work(req, res);
  } catch (error) {
    if (!(error instanceof RepoError)) console.error(error);
    res.status(error instanceof RepoError ? error.status : 500).json({ error: error instanceof RepoError ? error.message : 'Something went wrong.' });
  }
};

export const accounts = express.Router();
const json = express.json({ limit: '2kb' });

accounts.get('/auth/github', (req, res) => {
  if (!configured()) return void res.status(503).send('Sign-in is not set up.');
  // A one-off value GitHub must hand back, so nobody else can start a sign-in for you.
  const state = randomBytes(24).toString('hex');
  res.cookie('oauth_state', state, { ...cookie(), maxAge: 600_000 });
  const query = new URLSearchParams({ client_id: process.env.GITHUB_CLIENT_ID!, redirect_uri: `${appUrl()}/api/auth/callback`, state });
  res.redirect(`https://github.com/login/oauth/authorize?${query}`);
});

accounts.get('/auth/callback', async (req, res) => {
  try {
    const { code, state } = req.query;
    res.clearCookie('oauth_state', cookie());
    if (typeof code !== 'string' || !state || state !== readCookie(req.headers.cookie, 'oauth_state')) throw new Error('bad state');
    const exchange = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ client_id: process.env.GITHUB_CLIENT_ID, client_secret: process.env.GITHUB_CLIENT_SECRET, code, redirect_uri: `${appUrl()}/api/auth/callback` }),
      signal: AbortSignal.timeout(15_000),
    });
    const { access_token } = (await exchange.json()) as { access_token?: string };
    if (!access_token) throw new Error('no token');
    const profile = await fetch('https://api.github.com/user', {
      headers: { authorization: `Bearer ${access_token}`, 'user-agent': 'codebase-city' },
      signal: AbortSignal.timeout(15_000),
    });
    const { id, login } = (await profile.json()) as { id?: number; login?: string };
    if (!id || !login) throw new Error('no profile');

    const db = database();
    const user = await db.user.upsert({ where: { githubId: id }, create: { githubId: id, login }, update: { login } });
    const token = randomBytes(32).toString('hex');
    const maxAge = SESSION_DAYS * 86_400_000;
    await db.session.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } });
    await db.session.create({ data: { id: fingerprint(token), userId: user.id, expiresAt: new Date(Date.now() + maxAge) } });
    res.cookie('session', token, { ...cookie(), maxAge });
    res.redirect(`${appUrl()}/`);
  } catch (error) {
    console.error('Sign-in failed:', (error as Error).message);
    res.redirect(`${appUrl()}/?signin=failed`);
  }
});

accounts.get('/me', handle(async (req, res) => {
  const user = configured() ? await userOf(req) : null;
  if (!user) return res.json({ enabled: configured(), user: null, cities: [] });
  const cities = await database().savedCity.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, select: { repo: true } });
  res.json({ enabled: true, user: { login: user.login }, cities: cities.map((c) => c.repo) });
}));

accounts.post('/cities', json, handle(async (req, res) => {
  const user = await signedIn(req);
  const { owner, name } = parseRepo(String(req.body?.repo ?? ''));
  const repo = `${owner}/${name}`;
  const db = database();
  if ((await db.savedCity.count({ where: { userId: user.id } })) >= MAX_SAVED) throw new RepoError(`You can save up to ${MAX_SAVED} cities.`, 409);
  await db.savedCity.upsert({ where: { userId_repo: { userId: user.id, repo } }, create: { userId: user.id, repo }, update: {} });
  res.json({});
}));

accounts.delete('/cities', json, handle(async (req, res) => {
  const user = await signedIn(req);
  await database().savedCity.deleteMany({ where: { userId: user.id, repo: String(req.body?.repo ?? '') } });
  res.json({});
}));

accounts.post('/logout', json, handle(async (req, res) => {
  const token = readCookie(req.headers.cookie, 'session');
  // A JSON body is required, so another website cannot sign you out.
  if (!req.is('application/json')) throw new RepoError('Bad request.');
  if (token) await database().session.deleteMany({ where: { id: fingerprint(token) } });
  res.clearCookie('session', cookie());
  res.json({});
}));

accounts.delete('/account', json, handle(async (req, res) => {
  const user = await signedIn(req);
  // Saved cities and sessions go with it.
  await database().user.delete({ where: { id: user.id } });
  res.clearCookie('session', cookie());
  res.json({});
}));
