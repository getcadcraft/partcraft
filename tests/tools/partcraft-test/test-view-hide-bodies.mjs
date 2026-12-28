#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-view-hide-bodies.mjs — 0.16 MW.1580: a drawing view leaves bodies out by itself. The stored list and its reader, viewHide with
 * saved views, the standard views, a view made from another, the detail's own list, the rebuild key, what sits on a hidden body, the
 * file version.
 *   node tools/partcraft-test/test-view-hide-bodies.mjs [--verbose]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { threeBodies } from './three-bodies.mjs';
import { exactBuilder } from './mw1272-bodies.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
await import('./fixtures.mjs');   // the English words
const [P, S, D, DM, B, DIM] = await Promise.all(['part.js', 'sketch.js', 'drawing.js', 'drawing-model.js', 'bodies.js', 'drawing-dims.js'].map((f) => import(DEV + f)));
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (process.argv.includes('--verbose')) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };

const part = threeBodies(P, S);
const regen = await (await exactBuilder())(part), mesh = B.exportBodies(part, regen, { hidden: false }).mesh;
const ids = regen.bodies.map((b) => b.id);
ok(ids.length === 3, 'three bodies: ' + ids.join());
const [plate, block, pin] = ids;
const fresh = () => ({ section: { of: 'front', at: -25 }, detail: null, notes: [] });
const views = (d) => D.meshViews(mesh, { M, section: d.section, drawing: d, faces: regen.faces, faceBody: regen.faceBody });
const n = (v) => v.visible.length + v.hidden.length + (v.cut?.length || 0);
const counts = (data) => Object.fromEntries(Object.entries(data.views).map(([k, v]) => [k, n(v)]));

// ---- the stored list
const d = fresh();
ok(D.viewHide(d, 'front').size === 0, 'nothing hidden to start with');
DM.setHideBodies(d, 'front', [block, block, 'gone', 7, '']);
ok(d.layout.front.hideBodies.join() === [block, 'gone'].join(), 'duplicates and junk dropped, unknown ids kept');
ok([...D.viewHide(d, 'front')].join() === block + ',gone' && D.viewHide(d, 'top').size === 0, 'the list is that view\'s alone');
const read = {}; DM.readViewSet(JSON.parse(JSON.stringify(d)), read);
ok(read.layout.front.hideBodies.join() === d.layout.front.hideBodies.join(), 'the reader keeps it');
const bad = {}; DM.readViewSet({ layout: { front: { hideBodies: 'x', scale: 1 } } }, bad);
ok(!bad.layout.front.hideBodies, 'the reader drops what is not a list');

// ---- a saved view's list is joined, and children inherit it from the saved view as before
const sv = fresh();
const v1 = DM.addView(sv, { type: 'standard', std: 'back' });
DM.setLayout(sv, v1, { saved: { id: 'v1', follow: true, hide: { bodies: [plate] } } });
DM.setHideBodies(sv, v1, [pin]);
ok([...D.viewHide(sv, v1)].sort().join() === [plate, pin].sort().join(), 'saved view and own list together');

// ---- the standard views and sheet 1's section
const plain = views(fresh());
const d1 = fresh(); DM.setHideBodies(d1, 'front', [block]);
const got = views(d1), a = counts(plain), b = counts(got);
ok(b.front < a.front, `front loses lines (${a.front} → ${b.front})`);
ok(['top', 'right', 'iso', 'section'].every((k) => a[k] === b[k]), 'top, right, iso and the section are unchanged: ' + JSON.stringify(b));
ok(got.views.front.box.u0 > plain.views.front.box.u0 - 1e-9, 'front box');
const d2 = fresh(); DM.setHideBodies(d2, 'section', [pin]);
const s2 = views(d2);
ok((s2.views.section.cut || []).length < (plain.views.section.cut || []).length && counts(s2).front === a.front, `no hatch of the pin in the section (${plain.views.section.cut.length} → ${s2.views.section.cut.length})`);

// ---- a view made from another starts with its list, and is its own
const c = fresh(); DM.setHideBodies(c, 'front', [block]);
const pj = DM.addView(c, { type: 'proj', of: 'front', side: 'left' });
ok(c.layout[pj].hideBodies.join() === block, 'projected: a copy of the parent\'s list');
DM.setHideBodies(c, pj, []);
ok(D.viewHide(c, 'front').has(block) && D.viewHide(c, pj).size === 0, 'opening its eye leaves the parent as it was');
DM.setHideBodies(c, 'front', [block, pin]);
ok(D.viewHide(c, pj).size === 0, 'it does not follow the parent later');
const sc = DM.addView(c, { type: 'section', look: 'front' });
ok(D.viewHide(c, sc).size === 2, 'a section of a standard view starts with its list');
ok(DM.copyView(c, 'front') && D.viewHide(c, c.views.at(-1).id).size === 2, 'a copy of a view keeps the list');

// ---- detail: parent lines unless its own list differs
const dt = fresh(); dt.detail = { of: 'front', at: [18, 12], r: 10, scale: 2 };
DM.setHideBodies(dt, 'front', [block]); DM.setHideBodies(dt, 'detail', [block]);
ok(!views(dt).detailViews, 'the same list: the detail shows its parent\'s lines');
DM.setHideBodies(dt, 'detail', []);
const dv = views(dt);
ok(dv.detailViews?.detail && n(dv.detailViews.detail) === a.front, 'its own list: the parent view made with it');

// ---- the key and the exact path's list
ok(DM.geometryKey(d1) !== DM.geometryKey(fresh()), 'the key holds the list');
const e = fresh(); DM.setHideBodies(e, 'top', []);
ok(DM.geometryKey(e) === DM.geometryKey(fresh()), 'an empty list changes nothing');
ok(D.viewsByBody(d1).join() === 'front', 'only that view asks body by body');

// ---- what sits on a hidden body
const edges = regen.edges.filter((x) => x.type === 'line');
const fb = new Map(regen.faces.map((f, i) => [f.name, regen.faceBody[i]]));
const along = (body) => edges.find((x) => x.faces.every((f) => fb.get(f) === body) && Math.abs(x.a[0] - x.b[0]) > 5 && Math.abs(x.a[1] - x.b[1]) < 1e-6 && Math.abs(x.a[2] - x.b[2]) < 1e-6);
const eb = along(block);
ok(!!eb, 'a level edge of the block');
const dd = fresh(); dd.section = null;
dd.dims = [{ id: 'm1', view: 'front', type: 'aligned', off: [0, 10], refs: [{ k: 'l', faces: eb.faces, p: eb.at, a: eb.a, b: eb.b }] }];
dd.notes = [];
const sheet = (x) => D.composeSheet(views(x), { name: 'T', date: new Date('2026-12-24T00:00:00Z'), drawing: x, model: DIM.dimModel(part, regen) });
const open = sheet(dd);
ok(open.dims.length === 1 && !open.dims[0].lost && !open.bodyHidden.length, 'the dimension is drawn: ' + open.dims[0]?.text);
DM.setHideBodies(dd, 'front', [block]);
const shut = sheet(dd);
ok(shut.dims.length === 0 && shut.bodyHidden.length === 1 && shut.bodyHidden[0].kind === 'dim' && shut.bodyHidden[0].text === open.dims[0].text, 'hidden: listed, not drawn, not lost');
DM.setHideBodies(dd, 'front', []);
ok(sheet(dd).dims[0].text === open.dims[0].text && JSON.stringify(sheet(dd).dims[0].box) === JSON.stringify(open.dims[0].box), 'shown again: same place and value');

// ---- balloons, leaders, symbols and center marks on a hidden body
const ref = { k: 'l', faces: eb.faces, p: eb.at, a: eb.a, b: eb.b };
const it = fresh(); it.section = null;
it.items = [{ id: 'a1', kind: 'balloon', view: 'front', body: block, p: eb.at, at: [18, 20], off: [10, 10] }, { id: 'a2', kind: 'leader', view: 'front', at: [18, 20], off: [10, 10], s: 'here', h: 3.5, ref }];
it.notes = [{ id: 'g1', kind: 'finish', view: 'front', at: [18, 20], off: [12, 12], ref }];
const circle = regen.edges.find((x) => x.type === 'circle' && x.faces.every((f) => fb.get(f) === pin));
const AN = await import(DEV + 'drawing-anchors.js'), cc = AN.circOf(circle);
it.marks = [{ id: 'm9', view: 'top', kind: 'center', refs: [{ k: 'c', faces: circle.faces, p: circle.at, o: cc.c, n: cc.n, r: cc.r }] }];
const drawn = (x) => D.composeSheet(views(x), { name: 'T', date: new Date('2026-12-24T00:00:00Z'), drawing: x, model: DIM.dimModel(part, regen), annotate: (n, at) => ({ strokes: [], fills: [], texts: [], box: [at[0], at[1], at[0] + 1, at[1] + 1] }) });
const i0 = drawn(it);
ok(i0.items.length === 2 && i0.notes.length === 1 && !i0.bodyHidden.length, 'all drawn while shown');
DM.setHideBodies(it, 'front', [block]); DM.setHideBodies(it, 'top', [pin]);
const i1 = drawn(it);
ok(!i1.items.length && !i1.notes.length && !i1.marks.length && i1.bodyHidden.map((q) => q.kind).sort().join() === 'balloon,leader,mark,symbol', 'hidden: ' + i1.bodyHidden.map((q) => q.kind).join());
ok(it.items.length === 2 && it.notes.length === 1, 'the drawing keeps them');

// ---- the file version
const plainPart = threeBodies(P, S); plainPart.drawing = { section: null, detail: null, notes: [] };
const was = P.fileVersion(plainPart);
const hidPart = JSON.parse(JSON.stringify(plainPart)); DM.setHideBodies(hidPart.drawing, 'front', [block]);
ok(P.fileVersion(hidPart) === 223 && was < 223, `version ${was} stays; 223 only with a hidden body`);
const round = P.readPart(P.toJSON(hidPart));
ok(round.drawing.layout.front.hideBodies.join() === block, 'saved and opened again');
DM.setHideBodies(hidPart.drawing, 'front', []);
ok(P.fileVersion(hidPart) === was, 'all shown: the old version again');

// ---- the assistant's drawing tools
const DT = await import(DEV + 'drawing-tools.js');
const tp = threeBodies(P, S); tp.drawing = { section: null, detail: null, notes: [] };
const ctx = { prefix: '', part: () => tp, regen: () => regen, built: async () => {}, change: (label, fn) => fn() };
const call = (name, args) => DT.DRAWING_TOOL_DEFS.find((q) => q.name === name).exec(ctx, args);
const said = await call('drawing_describe', {});
ok(said.views[0].bodies.length === 3 && said.views[0].bodies.every((q) => q.shown), 'describe: each view\'s bodies, all shown');
const names = said.views[0].bodies.map((q) => q.name);
const edited = await call('drawing_view_edit', { view: 'front', hideBodies: [names[1]] });
ok(tp.drawing.layout.front.hideBodies.join() === block && edited.bodies.filter((q) => !q.shown).length === 1, 'edit: a body by name');
const added = await call('drawing_view_add', { kind: 'standard', std: 'back', hideBodies: [pin] });
ok(tp.drawing.layout[added.view.id].hideBodies.join() === pin, 'add: a body by id');
const refused = async (args, re) => { try { await call('drawing_view_edit', args); return false; } catch (e) { return re.test(e.message); } };
ok(await refused({ view: 'front', hideBodies: [plate, block, pin] }, /needs one body/), 'not every body');
ok(await refused({ view: 'front', hideBodies: ['nope'] }, /not a body/), 'an unknown name is said');
await call('drawing_view_edit', { view: 'front', hideBodies: [] });
ok(!tp.drawing.layout?.front?.hideBodies, '[] shows all');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
