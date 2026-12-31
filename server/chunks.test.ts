import assert from 'node:assert/strict';
import test from 'node:test';
import { chunkFile, pickFiles } from './chunks.ts';

test('every file is read, source before settings, tests and docs', () => {
  const files = ['README.md', 'test/a.js', 'src/z.ts', 'data.json', 'src/b.ts'].map((path) => ({ path, lines: 3 }));
  assert.deepEqual(pickFiles(files).map((f) => f.path), ['src/b.ts', 'src/z.ts', 'data.json', 'README.md', 'test/a.js']);
  assert.equal(pickFiles(files, 1).length, 1);
  assert.equal(pickFiles([{ path: 'app/__init__.py', lines: 0 }]).length, 1);
});

test('long files are cut into numbered pieces, with a cap', () => {
  const chunks = chunkFile(Array.from({ length: 500 }, (_, i) => `line ${i}`).join('\n'));
  assert.deepEqual(chunks.map((c) => c.startLine), [1, 81, 161]);
  assert.deepEqual(chunkFile('\n\n'), []);
});
