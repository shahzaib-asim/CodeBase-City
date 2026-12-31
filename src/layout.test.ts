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
