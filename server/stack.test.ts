import assert from 'node:assert/strict';
import test from 'node:test';
import { detectStack } from '../shared/stack.ts';

const read = (files: Record<string, string>) => detectStack(Object.keys(files), (path) => files[path]);

test('recognises MERN, Django and Flutter', () => {
  assert.equal(read({
    'client/package.json': '{"dependencies":{"react":"19"}}',
    'server/package.json': '{"dependencies":{"express":"5","mongoose":"8"}}',
  })[0], 'MERN stack');
  assert.deepEqual(read({ 'requirements.txt': 'Django==5.0\n' }), ['Django']);
  assert.deepEqual(read({ 'pubspec.yaml': 'dependencies:\n  flutter:\n    sdk: flutter\n' }), ['Flutter']);
  assert.deepEqual(read({ 'package.json': 'not json' }), []);
});
