/** `npm run db:check`: writes a throwaway project, searches it by vector, then removes it. */
import { createDb } from './db.ts';

const db = createDb();
const owner = `check-${Date.now()}`;
try {
  const project = await db.project.create({
    data: { owner, name: 'demo', files: { create: { path: 'a.ts', lines: 1, hash: 'x' } } },
    include: { files: true },
  });
  const vector = JSON.stringify(Array.from({ length: 768 }, (_, i) => (i === 0 ? 1 : 0)));
  await db.$executeRaw`INSERT INTO "Chunk" ("fileId", "startLine", "content", "embedding") VALUES (${project.files[0].id}, 1, 'const a = 1', ${vector}::vector)`;
  const [hit] = await db.$queryRaw<{ distance: number }[]>`SELECT embedding <=> ${vector}::vector AS distance FROM "Chunk" WHERE "fileId" = ${project.files[0].id}`;
  if (hit?.distance !== 0) throw new Error('Vector search returned the wrong result.');
  console.log('Database OK: write, read and vector search work.');
} finally {
  await db.project.deleteMany({ where: { owner } });
  console.log(`Cleaned up. Projects left from this check: ${await db.project.count({ where: { owner } })}`);
  await db.$disconnect();
}
