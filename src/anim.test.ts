import assert from 'node:assert/strict';
import test from 'node:test';
import { popScale, riseScale } from './anim.ts';

test('buildings start flat and finish at full height', () => {
  assert.ok(Math.abs(riseScale(0, 0.5)) < 1e-9);
  assert.equal(riseScale(10, 0.5), 1);
});

test('pop starts and ends at normal size', () => {
  assert.equal(popScale(0), 1);
  assert.ok(Math.abs(popScale(10) - 1) < 1e-9);
});
