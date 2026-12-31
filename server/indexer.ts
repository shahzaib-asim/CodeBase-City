import { createHash } from 'node:crypto';
import { chunkFile, pickFiles } from './chunks.ts';
import type { createDb } from './db.ts';
import { embed, summarise } from './gemini.ts';
import { loadSource, parseRepo } from './repo.ts';
import { LOCAL_KEY } from '../shared/files.ts';

type Db = ReturnType<typeof createDb>;
const BATCH = 10;

export const projectKey = (input: string) => {
  const local = LOCAL_KEY.exec(input);
  if (local) return { owner: '~local', name: local[1] };
  const { owner, name } = parseRepo(input);
  return { owner: owner.toLowerCase(), name: name.toLowerCase() };
};

/** Summarises and embeds a repo. Each batch is saved, so a stopped run carries on later. */
export async function indexRepo(db: Db, input: string, progress: (done: number, total: number) => void) {
  const source = await loadSource(input);
  const key = projectKey(input);
  const project = await db.project.upsert({ where: { owner_name: key }, create: key, update: {} });

  const decoder = new TextDecoder();
  const picked = pickFiles(source.files).map((file) => {
    const code = decoder.decode(source.contents.get(file.path)!);
    return { ...file, code, hash: createHash('sha256').update(code).digest('hex') };
  });
  await db.file.deleteMany({ where: { projectId: project.id, path: { notIn: picked.map((f) => f.path) } } });
  const saved = new Map((await db.file.findMany({ where: { projectId: project.id } })).map((f) => [f.path, f.hash]));
  const todo = picked.filter((f) => saved.get(f.path) !== f.hash);

  let done = picked.length - todo.length;
  // Saved answers may describe old code.
  if (todo.length) await db.tour.deleteMany({ where: { projectId: project.id } });
  progress(done, picked.length);
  for (let i = 0; i < todo.length; i += BATCH) {
    const batch = todo.slice(i, i + BATCH);
    // Empty files are counted without asking the AI about them.
    const filled = batch.filter((f) => f.code.trim());
    const summaries = filled.length
      ? await summarise(filled.map((f) => ({ path: f.path, code: f.code.slice(0, 3000) })))
      : new Map<string, string>();
    for (const f of batch) if (!f.code.trim()) summaries.set(f.path, 'This file is empty.');
    const pieces = batch.flatMap((f) => chunkFile(f.code).map((c) => ({ ...c, path: f.path })));
    const vectors = pieces.length
      ? await embed(pieces.map((p) => `${p.path}\n${summaries.get(p.path) ?? ''}\n${p.content}`), 'RETRIEVAL_DOCUMENT')
      : [];

    await db.$transaction(async (tx) => {
      for (const f of batch) {
        await tx.file.deleteMany({ where: { projectId: project.id, path: f.path } });
        const row = await tx.file.create({
          data: { projectId: project.id, path: f.path, lines: f.lines, hash: f.hash, summary: summaries.get(f.path) ?? null },
        });
        for (const [n, piece] of pieces.entries()) {
          if (piece.path !== f.path) continue;
          await tx.$executeRaw`INSERT INTO "Chunk" ("fileId", "startLine", "content", "embedding")
            VALUES (${row.id}, ${piece.startLine}, ${piece.content}, ${JSON.stringify(vectors[n])}::vector)`;
        }
      }
    }, { timeout: 60_000 });

    done += batch.length;
    progress(done, picked.length);
  }
}

/** Removes everything saved about a project. Explanations are stored by name, so they go too. */
export async function forget(db: Db, input: string) {
  const { owner, name } = projectKey(input);
  await db.project.deleteMany({ where: { owner, name } });
  await db.explanation.deleteMany({ where: { key: { startsWith: `${owner}/${name}/` } } });
}

export async function summaries(db: Db, input: string): Promise<Record<string, string>> {
  const files = await db.file.findMany({ where: { project: projectKey(input) }, select: { path: true, summary: true } });
  return Object.fromEntries(files.map((f) => [f.path, f.summary ?? '']));
}

/** The files whose code is closest in meaning to the question. */
export async function search(db: Db, input: string, question: string) {
  const { owner, name } = projectKey(input);
  const [vector] = await embed([question], 'CODE_RETRIEVAL_QUERY');
  const value = JSON.stringify(vector);
  return db.$queryRaw<{ path: string; summary: string | null; startLine: number; content: string }[]>`
    SELECT path, summary, "startLine", content FROM (
      SELECT DISTINCT ON (f.id) f.path, f.summary, c."startLine", c.content, c.embedding <=> ${value}::vector AS distance
      FROM "Chunk" c JOIN "File" f ON f.id = c."fileId" JOIN "Project" p ON p.id = f."projectId"
      WHERE p.owner = ${owner} AND p.name = ${name}
      ORDER BY f.id, distance
    ) best ORDER BY distance LIMIT 8`;
}
