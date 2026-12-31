import assert from 'node:assert/strict';
import test from 'node:test';
import { shareSearch } from './share.ts';

test('a shared link reads back as the same repo and file', () => {
  const search = shareSearch('a/b', 'src/x y&z#.ts');
  const params = new URLSearchParams(search);
  assert.equal(params.get('repo'), 'a/b');
  assert.equal(params.get('file'), 'src/x y&z#.ts');
  assert.equal(shareSearch(null, null), '');
});
