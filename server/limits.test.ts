import assert from 'node:assert/strict';
import test from 'node:test';
import { allowance } from './limits.ts';

test('one visitor cannot use up the allowance for everyone', () => {
  const count = allowance(3, 2);
  count('a')();
  count('a')();
  assert.throws(count('a'), /your share/);
  count('b')();
  assert.throws(count('c'), /daily AI limit/);
});
