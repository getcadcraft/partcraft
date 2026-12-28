#!/usr/bin/env node
/* MW.1593: the fullness, colour and step list data of the usage meter (usage-meter.js), and several steps back with the real History. */
import assert from 'node:assert/strict';
const D = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url);
const U = await import(new URL('usage-meter.js', D));
const { ChunkHistory } = await import(new URL('history/history.js', D));

let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok ' + name); };

test('colour bounds', () => {
  assert.deepEqual([0, 0.599, 0.6, 0.85, 0.8501, 1].map(U.level), ['green', 'green', 'yellow', 'yellow', 'red', 'red']);
});
test('undo fullness is the fuller of steps and bytes, clamped', () => {
  assert.equal(U.undoFull(100, 0, 200, 96e6), 0.5);
  assert.equal(U.undoFull(10, 72e6, 200, 96e6), 0.75);
  assert.equal(U.undoFull(20, 200e6, 200, 96e6), 1);
  assert.equal(U.undoFull(0, 0, 200, 96e6), 0);
});
test('storage fullness, null when not reported', () => {
  assert.equal(U.storageFull(210e6, 4.2e9), 0.05);
  assert.equal(U.storageFull(undefined, 4e9), null);
  assert.equal(U.storageFull(1, 0), null);
});
test('sizes in decimal units', () => {
  const s = (b) => U.sizeText(b, (v, d) => String(Math.round(v * 10 ** d) / 10 ** d));
  assert.deepEqual([0, 999, 1000, 12345, 96e6, 12.4e6, 4.1e9, 999999].map(s), ['0 B', '999 B', '1 KB', '12 KB', '96 MB', '12.4 MB', '4.1 GB', '1 MB']);
});
test('step list: newest first, redo above, times, three largest, total', () => {
  const st = (label, bytes) => ({ label, bytes });
  const l = U.stepList([st('a', 5), st('b', 50), st('c', 10), st('d', 40), st('e', 1)], [st('g', 7), st('f', 3)]);
  assert.deepEqual(l.rows.map((r) => r.label), ['g', 'f', 'e', 'd', 'c', 'b', 'a']);
  assert.deepEqual(l.rows.map((r) => r.times), [2, 1, 0, 1, 2, 3, 4]);
  assert.deepEqual(l.rows.filter((r) => r.big).map((r) => r.label).sort(), ['b', 'c', 'd']);
  assert.equal(l.rows.find((r) => r.current).label, 'e');
  assert.equal(l.total, 106);
  assert.equal(l.count, 5);
});
test('never more than 200 rows', () => {
  const many = (k) => Array.from({ length: k }, (_, i) => ({ label: String(i), bytes: i }));
  assert.equal(U.stepList(many(150), many(150)).rows.length, 200);
  assert.equal(U.stepList([], []).rows.length, 0);
});
test('with the real history: N undos from the list reach that step, the rest is redo', () => {
  const h = new ChunkHistory({ spec: { arrays: { items: 'id' } } });
  const doc = { items: [] };
  h.reset(doc);
  for (let i = 1; i <= 6; i++) { doc.items.push({ id: 'i' + i, v: 'x'.repeat(i * 100) }); h.commit(doc, 'add ' + i); }
  const l = U.stepList(h.undoStack, h.redoStack);
  assert.equal(l.total, h.bytes);
  const pick = l.rows[3];
  assert.equal(pick.label, 'add 3');
  for (let i = 0; i < pick.times; i++) h.undo(doc);
  assert.equal(doc.items.length, 3);
  const after = U.stepList(h.undoStack, h.redoStack);
  assert.deepEqual(after.rows.map((r) => r.kind + ' ' + r.label), ['redo add 6', 'redo add 5', 'redo add 4', 'undo add 3', 'undo add 2', 'undo add 1']);
  for (let i = 0; i < after.rows[0].times; i++) h.redo(doc);
  assert.equal(doc.items.length, 6);
});
console.log(n + ' passed');
