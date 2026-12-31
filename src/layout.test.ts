import { tidy } from './layout.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { heightFor, layoutCity } from './layout.ts';

const paths = ['README.md', 'src/a.ts', 'src/b.tsx', 'src/deep/c.py', 'server/d.sql', ...Array.from({ length: 200 }, (_, i) => `lib/f${i}.js`)];

test('every file gets one building and none overlap', () => {
  const { buildings, size } = layoutCity(paths.map((path) => ({ path, lines: 10 })));
  assert.equal(buildings.length, paths.length);
  for (const [i, a] of buildings.entries()) {
    assert.ok(Math.abs(a.x) <= size / 2 && Math.abs(a.z) <= size / 2);
    for (const b of buildings.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) > 1.5 || Math.abs(a.z - b.z) > 1.5, `${a.path} ${b.path}`);
  }
});

test('height grows with lines and is capped', () => {
  assert.ok(heightFor(100) > heightFor(10));
  assert.equal(heightFor(1e6), 11);
});

test('hiding clutter keeps code and renumbers the imports', () => {
  const repo = { files: ['.gitignore', 'a.js', 'package.json', 'b.js', 'README.md', '.github/x.js'].map((path) => ({ path, lines: 1 })), imports: [[1, 3], [2, 3]] as [number, number][] };
  const shown = tidy(repo);
  assert.deepEqual(shown.files.map((f) => f.path), ['a.js', 'b.js', 'README.md']);
  assert.deepEqual(shown.imports, [[0, 1]]);
});
