#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// part-tabs-test.mjs: MW.1209, the list of tabs (part-tabs.js): parking keeps the same stacks and camera, pristine, order after a move, close rules.
//   node tools/partcraft-test/part-tabs-test.mjs
import { TabList, park, pristine, MAX_TABS } from '../../public_html/assets/apps/partcraft/dev/part-tabs.js';
import * as P from '../../public_html/assets/apps/partcraft/dev/part.js';
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('  FAIL ' + m); } };

// parking and bringing back a part: the same file text, the same stacks (the history object itself), the same camera
const part = P.newPart(); part.name = 'A';
const hist = new P.History();
hist.push(part, 'Rename'); part.name = 'A2';
hist.push(part, 'Rename again'); part.name = 'A3';
hist.undo(part);
const before = { text: P.toJSON(part), undo: hist.undoStack.length, redo: hist.redoStack.length, h: hist.h };
const cam = { eye: [1, 2, 3], target: [0, 0, 0], up: [0, 1, 0], half: 55.5, lens: 'parallel' };
const rec = park({ kind: 'part', obj: part, history: hist.h, cam, dirty: true, saveTarget: { name: 'a.partcraft.json' }, name: 'A2' });
cam.eye[0] = 99;   // the camera in the record is a copy
ok(rec.cam.eye[0] === 1, 'camera copied');
const back = new P.History(); back.h = rec.history;
ok(P.toJSON(rec.obj) === before.text, 'same file text');
ok(back.undoStack.length === before.undo && back.redoStack.length === before.redo, 'same undo and redo stacks');
ok(back.h === before.h, 'the history itself comes back');
ok(rec.dirty === true && rec.saveTarget.name === 'a.partcraft.json', 'mark and file kept');
back.redo(part);
ok(part.name === 'A3', 'redo in the parked part redoes its own step');

// pristine
const fresh = { kind: 'part', dirty: false, saveTarget: null, docFile: null, vaultRef: null, features: 0, undoSteps: 0 };
ok(pristine(fresh), 'an untouched new part is pristine');
for (const [k, v] of [['dirty', true], ['saveTarget', {}], ['docFile', {}], ['features', 2], ['undoSteps', 1], ['kind', 'assembly'], ['vaultRef', 'x']]) ok(!pristine({ ...fresh, [k]: v }), 'not pristine: ' + k);
ok(pristine({ ...fresh, dirty: true, fresh: true }), 'a new part the shell marked changed (its details start today) is still untouched');
ok(!pristine({ ...fresh, dirty: true, fresh: true, features: 1 }) && !pristine({ ...fresh, dirty: true, fresh: true, undoSteps: 1 }), 'but not once something was drawn in it');

// the list
const t = new TabList();
ok(!t.shown, 'no strip with no tab');
const a = t.add('part', 'A'); ok(!t.shown && t.active === a.id, 'one tab: no strip');
const b = t.add('part', 'B'); ok(t.shown && t.active === b.id && t.list[1] === b, 'second tab shown, in front, after A');
const c = t.add('assembly', 'C');
ok(t.list.map((e) => e.name).join('') === 'ABC', 'order ABC');
ok(t.move(c.id, 0) && t.list.map((e) => e.name).join('') === 'CAB', 'move C to the start');
ok(!t.move(c.id, 0), 'move to the same place: nothing');
ok(t.move(c.id, 99) && t.list.map((e) => e.name).join('') === 'ABC', 'move past the end clamps');
t.active = a.id;
ok(t.step(1) === b.id && t.step(-1) === c.id, 'Ctrl+Tab goes round: next, and back from the first to the last');
t.active = c.id; ok(t.step(1) === a.id, 'from the last to the first');
// close: the one to the right comes forward, else the one to the left
t.active = b.id;
ok(t.remove(b.id) === c && t.active === c.id, 'close middle: right neighbor in front');
ok(t.remove(c.id) === a && t.active === a.id, 'close last: left neighbor in front');
t.active = a.id; t.add('part', 'D'); t.active = a.id;
ok(t.remove(t.list.at(-1).id) === a && t.active === a.id, 'closing a tab that is not in front leaves the front');
ok(t.remove(a.id) === null && t.active === null && t.count === 0, 'closing the last tab leaves none');
// the limit
const m = new TabList();
for (let i = 0; i < MAX_TABS; i++) ok(m.add('part', 'p' + i), 'add ' + i);
ok(m.full && m.add('part', 'x') === null && m.count === MAX_TABS, 'the 13th tab is refused');
// parked changes
m.list[0].parked = { dirty: true }; m.active = m.list[1].id;
ok(m.anyParkedDirty(), 'a parked tab with changes is seen'); m.active = m.list[0].id; ok(!m.anyParkedDirty(), 'the front one is not counted');
// MW.1556: several files opened at once (open-list.js): order, limit, already open, a failing file, no tabs
{
  const { runOpenList, openListLines } = await import('../../public_html/assets/apps/partcraft/dev/open-list.js');
  const stub = ({ open = {}, room = 99, tabs = true } = {}) => {
    const log = [], at = new Map(Object.entries(open));
    let id = 0, running = 0;
    return { log, at, d: {
      tabs: () => tabs, find: async (f) => at.get(f.path) || null, room: () => room > 0,
      open: async (f) => { if (running++) log.push('OVERLAP'); await new Promise((r) => setTimeout(r, f.slow || 0)); running--; if (f.bad) return { ok: false, why: 'broken' }; if (f.boom) throw new Error('boom'); room--; const t = 'n' + (++id); at.set(f.path, t); log.push('open ' + f.name); return { ok: true, id: t }; },
      show: async (t) => log.push('show ' + t),
    } };
  };
  const F = (name, more = {}) => ({ name, path: '/' + name, ...more });
  let s = stub(), r = await runOpenList([F('a', { slow: 15 }), F('b'), F('c')], s.d);
  ok(s.log.join() === 'open a,open b,open c,show n1', 'list: one after another in the order given, the first in front: ' + s.log);
  s = stub(); r = await runOpenList([F('a'), F('x', { bad: true }), F('y', { boom: true }), F('b')], s.d);
  ok(r.opened.join() === 'a,b' && r.failed.map((f) => f.name + ':' + f.why).join() === 'x:broken,y:boom', 'list: a failing file is named with its reason, the others open');
  s = stub({ open: { '/old': 't0' } }); r = await runOpenList([F('old'), F('new'), F('new')], s.d);
  ok(r.opened.join() === 'new' && r.already.join() === 'old,new' && s.log.join() === 'open new,show n1', 'list: a file already open is not doubled: ' + s.log);
  s = stub({ open: { '/old': 't0' } }); await runOpenList([F('old')], s.d);
  ok(s.log.join() === 'show t0', 'list: only already open files: that tab comes to the front');
  s = stub({ room: 2, open: { '/old': 't0' } }); r = await runOpenList([F('a'), F('b'), F('c'), F('old'), F('d')], s.d);
  ok(r.opened.join() === 'a,b' && r.full.join() === 'c,d' && r.already.join() === 'old', 'list: what does not fit is named; an open one is still found');
  s = stub({ tabs: false }); r = await runOpenList([F('a'), F('b'), F('c')], s.d);
  ok(r.opened.join() === 'a' && r.left.join() === 'b,c' && s.log.join() === 'open a', 'list: with no tabs only the first opens');
  const t = (k, v) => k + JSON.stringify(v || {});
  ok(openListLines({ opened: ['a', 'b'], already: [], failed: [], full: [], left: [] }, t, 12).plain, 'report: only opened is one status line');
  const l = openListLines({ opened: ['a'], already: ['o'], failed: [{ name: 'x', why: 'w' }, { name: 'y', why: '' }], full: ['c'], left: [] }, t, 12);
  ok(!l.plain && l.lines.length === 5 && l.lines[2].startsWith('openlist.failed') && l.lines[3].startsWith('openlist.not_opened') && l.lines[4].includes('"n":12'), 'report: a list with each thing said: ' + l.lines.length);
  ok(!openListLines({ opened: [], already: ['o'], failed: [], full: [], left: [] }, t, 12).plain, 'report: nothing opened is not the plain line');
}
// MW.1406: parts_open and expect_part
await (await import('./parts-open-cases.mjs')).partsOpenCases(ok);
console.log(`part-tabs-test: ${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
