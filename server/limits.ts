import type { Request } from 'express';
import { RepoError } from './repo.ts';

/** Who is asking. On Render, requests arrive through Cloudflare, which passes the real address along. */
export function visitor(req: Request): string {
  return (process.env.RENDER ? req.get('cf-connecting-ip') : undefined) || req.ip || 'unknown';
}

/** Daily allowances: one for everybody together and a smaller one for each visitor. Kept in memory only. */
export function allowance(total: number, each: number) {
  let day = '';
  let used = 0;
  const byVisitor = new Map<string, number>();
  return (who: string) => () => {
    const today = new Date().toISOString().slice(0, 10);
    if (day !== today) { day = today; used = 0; byVisitor.clear(); }
    const mine = byVisitor.get(who) ?? 0;
    if (mine >= each) throw new RepoError('You have used your share of today’s AI limit. Try again tomorrow.', 429);
    if (used >= total) throw new RepoError('This demo has reached its daily AI limit. Try again tomorrow.', 429);
    used++;
    byVisitor.set(who, mine + 1);
  };
}
