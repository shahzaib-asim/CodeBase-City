import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanOverview, cleanNotes } from './deep.ts';

test('each line gets its own note, and lines not reached are asked for again', () => {
  const shown = ['a', '', 'b', 'c', ''];
  const all = cleanNotes({ notes: [{ line: 10, text: 'x' }, { line: 11, text: 'blank' }, { line: 12, text: 'y' }, { line: 13, text: 'z' }, { line: 99, text: 'no' }] }, 10, shown);
  assert.deepEqual([all.notes.map((n) => n.line), all.to], [[10, 12, 13], 14]);
  assert.equal(cleanNotes({ notes: [{ line: 10, text: 'x' }] }, 10, shown).to, 10);
  assert.throws(() => cleanNotes({ notes: [] }, 10, shown));
  assert.equal(cleanNotes({}, 1, ['', '']).to, 2);
});

test('the overview only points at real files', () => {
  const result = cleanOverview({ summary: 's', start: [{ path: 'a.py', why: 'w' }, { path: 'made-up.py', why: 'w' }] }, new Set(['a.py']));
  assert.deepEqual(result.start.map((s) => s.path), ['a.py']);
  assert.deepEqual(result.features, []);
});
