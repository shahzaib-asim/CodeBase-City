import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanTour } from './tour.ts';

test('invented and repeated files are dropped from a tour', () => {
  const tour = cleanTour(
    { answer: 'Here.', stops: [{ path: 'a.js', note: '1' }, { path: 'made-up.js', note: '2' }, { path: 'a.js', note: '3' }] },
    new Set(['a.js']),
  );
  assert.deepEqual(tour.stops, [{ path: 'a.js', note: '1' }]);
  assert.throws(() => cleanTour({ stops: [] }, new Set()));
});
