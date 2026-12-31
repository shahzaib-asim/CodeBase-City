import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanExplanation } from './explain.ts';

test('line ranges stay inside the file and empty entries are dropped', () => {
  const result = cleanExplanation({
    purpose: 'Does a thing.',
    steps: [{ from: -3, to: 999, title: 'All', text: 'Everything.' }, { from: 8, to: 2, text: 'Backwards.' }, { from: 1, to: 2 }],
    words: [{ term: 'API', meaning: '' }],
  }, 10);
  assert.deepEqual(result.steps.map((s) => [s.from, s.to]), [[1, 10], [8, 8]]);
  assert.deepEqual(result.words, []);
  assert.throws(() => cleanExplanation({}, 10));
});
