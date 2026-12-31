import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTree } from './tree.ts';

test('files are grouped into sorted folders with totals', () => {
  const tree = buildTree(['b.js', 'src/z.js', 'src/lib/a.js', 'docs/x.md', 'a.js'].map((path) => ({ path })));
  assert.deepEqual(tree.folders.map((f) => [f.name, f.count]), [['docs', 1], ['src', 2]]);
  assert.deepEqual(tree.files.map((f) => f.path), ['a.js', 'b.js']);
  assert.equal(tree.folders[1].folders[0].path, 'src/lib');
  assert.equal(tree.count, 5);
});
