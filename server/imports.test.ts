import assert from 'node:assert/strict';
import test from 'node:test';
import { findImports, resolve, specifiers } from './imports.ts';

test('finds every kind of import', () => {
  const code = `import a from './a'; export * from './b'; const c = require('./c'); const d = () => import('./d'); import type { E } from './e';`;
  assert.deepEqual(specifiers(code, 'x.ts').sort(), ['./a', './b', './c', './d', './e']);
});

test('resolves relative paths and ignores packages', () => {
  const paths = new Map(['index.js', 'lib/a.ts', 'lib/util/index.js'].map((p, i) => [p, i]));
  assert.equal(resolve('lib/b.ts', './a.js', paths), 1);
  assert.equal(resolve('lib/b.ts', './util', paths), 2);
  assert.equal(resolve('lib/util/x.js', '../../', paths), 0);
  assert.equal(resolve('lib/b.ts', 'express', paths), undefined);
  assert.equal(resolve('index.js', '../outside', paths), undefined);
});

test('builds edges once each and survives broken files', () => {
  const files: Record<string, string> = { 'a.js': "require('./b'); require('./b')", 'b.js': '{{{ not code' };
  assert.deepEqual(findImports(Object.keys(files), (p) => new TextEncoder().encode(files[p])), [[0, 1]]);
});
