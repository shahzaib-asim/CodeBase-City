import assert from 'node:assert/strict';
import test from 'node:test';
import { fingerprint, readCookie } from './accounts.ts';

test('cookies are read by exact name, and only a fingerprint is stored', () => {
  assert.equal(readCookie('a=1; session=abc; oauth_state=x', 'session'), 'abc');
  assert.equal(readCookie('notsession=abc', 'session'), undefined);
  assert.equal(readCookie(undefined, 'session'), undefined);
  assert.equal(fingerprint('abc').length, 64);
  assert.notEqual(fingerprint('abc'), 'abc');
});
