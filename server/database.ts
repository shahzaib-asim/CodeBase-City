import { createDb } from './db.ts';
import { RepoError } from './repo.ts';

let db: ReturnType<typeof createDb> | undefined;

/** One shared connection, made the first time it is needed. */
export function database() {
  if (!process.env.DATABASE_URL) throw new RepoError('The database is not set up: DATABASE_URL is missing.', 503);
  return (db ??= createDb());
}
