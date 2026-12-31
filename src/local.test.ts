import assert from 'node:assert/strict';
import test from 'node:test';
import { readProject, toSend } from './local.ts';

test('a folder is read without secrets or dependencies, and risky files are not sent', async () => {
  const made = (path: string, text: string) => ({ path, file: async () => new File([text], path) });
  const project = await readProject('demo', [
    made('src/a.js', "import './b.js';\n"),
    made('src/b.js', 'export const b = 1;\n'),
    made('src/db.js', "connect('postgres://me:hunter2@host/db');\n"),
    made('.env', 'KEY=1'),
    made('config/secrets.json', '{}'),
    made('node_modules/x/index.js', 'x'),
  ]);
  assert.deepEqual(project.repo.files.map((f) => f.path), ['src/a.js', 'src/b.js', 'src/db.js']);
  assert.deepEqual(project.repo.imports, [[0, 1]]);
  const { files, held } = toSend(project);
  assert.deepEqual(files.map((f) => f.path), ['src/a.js', 'src/b.js']);
  assert.equal(held, 1);
});
