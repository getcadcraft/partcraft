#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// module: node test, no browser
/** test-sketch-steps.mjs — 0.16 MW.1449: the steps of the open sketch (sketch-steps.js), against the app's own undo history (part.js). */
import { createSteps, touchedIds } from '../../public_html/assets/apps/partcraft/dev/sketch-steps.js';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const show = (s) => s.list().map((x) => x.label + (x.at === 'ahead' ? '*' : '')).join(' ') + ' @' + s.here;

// a fake history: entries are the keys, as the app's undo and redo stacks
function rig(before = 3, limit = Infinity) {
  const undo = Array.from({ length: before }, (_, i) => ({ label: 'old' + i })), redo = [];
  const s = createSteps();
  const alive = (e) => undo.includes(e) || redo.includes(e);
  return {
    s, undo, redo,
    open: () => s.open(undo.length),
    push(label) { const e = { label }; undo.push(e); redo.length = 0; while (undo.length > limit) undo.shift(); s.prune(alive); s.pushed(label, undo.length, e); return e; },
    undoIt() { if (!undo.length) return; redo.push(undo.pop()); s.undone(undo.length); },
    redoIt() { if (!redo.length) return; undo.push(redo.pop()); s.redone(undo.length); },
    fail() { undo.pop(); s.prune(alive); },
    jump(i) { const m = s.jump(i); if (!m) return null; for (let k = 0; k < (m.undo ?? m.redo); k++) (m.undo ? this.undoIt() : this.redoIt()); return m; },
  };
}
{ const r = rig(); r.open(); ok(show(r.s) === ' @0', 'empty at opening');
  r.push('Line'); r.push('Line2'); r.push('Circle'); r.push('Dim'); ok(show(r.s) === 'Line Line2 Circle Dim @4', 'four steps ' + show(r.s));
  ok(r.s.list().map((x) => x.n).join() === '1,2,3,4', 'numbered');
  ok(r.jump(1)?.undo === 2 && show(r.s) === 'Line Line2 Circle* Dim* @2', 'back to two ' + show(r.s));
  ok(r.jump(3)?.redo === 2 && show(r.s) === 'Line Line2 Circle Dim @4', 'forward to four ' + show(r.s));
  ok(r.s.jump(3) === null && r.s.jump(9) === null && r.s.jump(-1) === null, 'no move for the current or a missing step');
  r.undoIt(); ok(show(r.s) === 'Line Line2 Circle Dim* @3', 'undo moves the mark ' + show(r.s));
  r.redoIt(); ok(r.s.here === 4, 'redo');
  r.jump(1); r.push('Rect'); ok(show(r.s) === 'Line Line2 Rect @3', 'a new step drops the ones ahead ' + show(r.s));
  // a squashed edit pushes nothing: nothing is called, the count stays
  ok(r.s.here === 3, 'squash');
  }
{ const r = rig(); r.open(); r.push('A'); r.push('B'); r.fail(); ok(show(r.s) === 'A @1', 'a failed edit leaves no step ' + show(r.s)); r.push('C'); ok(show(r.s) === 'A C @2', 'next step follows'); }
{ const r = rig(2); r.open(); r.push('A'); r.undoIt(); ok(show(r.s) === 'A* @0', 'all gone back, still listed'); r.undoIt(); ok(show(r.s) === ' @0', 'past the opening empties'); r.redoIt(); ok(show(r.s) === ' @0', 'redo into the unknown lists nothing'); r.push('N'); ok(show(r.s) === 'N @1', 'counts from there ' + show(r.s)); r.undoIt(); ok(r.s.here === 0, 'and undoes'); }
{ const r = rig(3, 4); r.open(); r.push('A'); r.push('B'); r.push('C'); r.push('D'); r.push('E'); ok(show(r.s) === 'B C D E @4', 'history limit drops the oldest ' + show(r.s)); r.jump(1); ok(show(r.s) === 'B C D* E* @2', 'jump after trim ' + show(r.s)); }
{ const r = rig(); r.open(); r.push('A'); r.s.close(); r.push('B'); ok(show(r.s) === ' @0', 'closed: nothing is kept'); r.open(); ok(show(r.s) === ' @0', 'reopened: empty'); }
// with the app's own history
{ const P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
  const part = { features: [{ id: 'f1', type: 'sketch', sketch: { entities: [{ id: 'O', type: 'point', x: 0, y: 0 }], constraints: [] } }] };
  const hist = new P.History(), s = createSteps(), sk = () => part.features[0].sketch;
  s.open(hist.undoStack.length);
  const edit = (label, fn) => { hist.push(part, label); s.pushed(label, hist.undoStack.length, hist.undoStack.at(-1)); fn(); };
  edit('Line', () => sk().entities.push({ id: 'p1', type: 'point', x: 1, y: 1 }, { id: 'l1', type: 'line', p1: 'O', p2: 'p1' }));
  edit('Dim', () => { sk().constraints.push({ id: 'c1', type: 'distance', refs: ['l1'], value: 5 }); sk().entities[1].x = 5; });
  hist.settle(part);
  const ids = (e) => [...touchedIds(e.undo.get('e:features:f1') && JSON.parse(e.undo.get('e:features:f1')).sketch, JSON.parse(e.redo.get('e:features:f1')).sketch)].sort().join();
  ok(ids(s.list()[0].key) === 'l1,p1', 'the line step lights its items: ' + ids(s.list()[0].key));
  ok(ids(s.list()[1].key) === 'c1,l1', 'the dimension step lights it and its line: ' + ids(s.list()[1].key));
  hist.undo(part); s.undone(hist.undoStack.length); ok(sk().constraints.length === 0 && s.here === 1, 'undone in the part and the list');
  hist.redo(part); s.redone(hist.undoStack.length); ok(sk().constraints.length === 1 && s.here === 2, 'redone'); }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
