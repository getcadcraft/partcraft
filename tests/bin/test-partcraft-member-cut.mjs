#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-member-cut.mjs — a Structural member used as a hole: Operation Cut (MW.1819; weldment.js, part.js version 282).
 * A block 200 × 200 × 40 (z -20..20) and a member along a line that runs right through it:
 *   - an angle, a channel, a wide flange and a slotted profile take their outline's area × 40 out of the block, turned and moved
 *     on the line as when they add; a tube takes its outside shape, so no core is left standing in the hole;
 *   - what stands round a member (end caps, end plates, gussets, joint plates, connectors) is not cut, and is kept for Boss;
 *   - it is no piece: not in the cut list, the drawing's cut table or Check this frame;
 *   - nothing to cut, and a cut that misses, are said; a pattern of the hole cuts too;
 *   - the file (version 282, read back, a wrong operation refused; a member that adds keeps its version) and the panel.
 *   node bin/test-partcraft-member-cut.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const load = (p) => import(pathToFileURL(p).href);   // a bare path is not an import on Windows
let pass = 0, fail = 0;
const ok = (c, n, d = '') => { if (c) pass++; else { fail++; console.log('  FAIL ' + n + (d ? ' - ' + d : '')); } };
const I18N = await load(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await load(DEV + 'kernel.js'), P = await load(DEV + 'part.js'), S = await load(DEV + 'sketch.js'), W = await load(DEV + 'weldment.js');
const { cutRows } = await load(DEV + 'drawing-cut-table.js'), { collectMembers } = await load(DEV + 'frame-ui.js');
const { outline, findSection } = await load(DEV + 'shapes/sections.js'), { slotOutline, findSlot } = await load(DEV + 'slotted.js');
const { default: Module } = await load(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const near = (a, b, tol) => Math.abs(a - b) <= tol;
const areaOf = (loop) => Math.abs(loop.reduce((s, [x, y], i) => { const [u, v] = loop[(i + 1) % loop.length]; return s + (x * v - u * y) / 2; }, 0));
const BLOCK = 200 * 200 * 40;
/** A block (unless block is false) and a member along lines [x0, y0, x1, y1] of the top plane, whose second axis is the world's z. */
function piece(lines, props = {}, { block = true } = {}) {
  const part = P.newPart('Hole');
  if (block) {
    const sk = S.newSketch();
    const c = [[-100, -100], [100, -100], [100, 100], [-100, 100]];
    c.forEach((p, i) => S.addLine(sk, p, c[(i + 1) % 4]));
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', end: 'mid', depth: 40 });
  }
  const sk = S.newSketch(), ids = lines.map(([a, b, c, d]) => S.addLine(sk, [a, b], [c, d]).id);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  const m = P.addFeature(part, 'member', { segs: ids.map((line) => ({ sketch: s.id, line })), section: 'L3X3X1/4', ...props });
  return { part, m };
}
const build = (f) => { const g = K.regenerate(f.part, M); return { g, r: g.results.get(f.m.id), info: g.results.get(f.m.id).info, volume: g.stats?.volume ?? 0 }; };
const THROUGH = [[0, -50, 0, 50]];
const cutOf = (props, lines = THROUGH) => build(piece(lines, { op: 'cut', ...props }));

// each section takes its outline out of the block
for (const [section, loops] of [['L3X3X1/4', outline(findSection('L3X3X1/4'), 4)], ['C4X5.4', outline(findSection('C4X5.4'), 4)], ['W4X13', outline(findSection('W4X13'), 4)], ['HSS2X2X1/4', outline(findSection('HSS2X2X1/4'), 4)], ['SL20X40', slotOutline(findSlot('SL20X40'), 4, false)]]) {
  const c = cutOf({ section }), want = areaOf(loops[0]) * 40;
  ok(c.r.status === 'ok' && near(BLOCK - c.volume, want, 1e-4 * want), `${section}: the hole is its outside shape through the block, ${want.toFixed(0)} mm³`, `${c.r.status} ${c.r.message || ''} ${(BLOCK - c.volume).toFixed(0)}`);
  ok(c.g.stats?.bodies === 1, `${section}: no core is left in the hole`, String(c.g.stats?.bodies));
}
{
  const c = cutOf({ rotate: 30, anchor: 'bl' }), a = areaOf(outline(findSection('L3X3X1/4'), 4)[0]) * 40;
  ok(near(BLOCK - c.volume, a, 1e-4 * a) && c.g.faces.some((x) => x.name?.startsWith('f4.m0.side')), 'turned and held at a corner: the same hole, its walls have the member\'s names', (BLOCK - c.volume).toFixed(0));
}

// what stands round a member is not part of the hole, and is kept
const EXTRAS = { caps: { t: 5 }, plates: { t: 10, over: 30, where: 'free', holes: null }, gussets: { size: 20, t: 6 }, jointPlates: { t: 8, reach: 30, margin: 5, radius: 0, side: 'mid', all: true, over: {} } };
{
  const lines = [[0, -50, 0, 0], [0, 0, 50, 0]];   // a corner inside the block
  const bare = cutOf({}, lines), f = piece(lines, { op: 'cut', ...EXTRAS }), full = build(f);
  ok(full.r.status === 'ok' && bare.volume < BLOCK - 1000 && near(full.volume, bare.volume, 1e-6 * BLOCK), 'caps, end plates, gussets and joint plates are not cut', `${full.volume} ${bare.volume}`);
  ok(!!f.m.caps && !!f.m.plates && !!f.m.gussets && !!f.m.jointPlates, 'and stay in the step for when it adds again');
  const sl = { section: 'SL30X30', corner: 'butt' };
  ok(near(cutOf({ ...sl, conn: { all: 'bracket', over: {}, show: true } }, lines).volume, cutOf(sl, lines).volume, 1e-6 * BLOCK), 'nor the connectors of a slotted profile');
}

// it is a hole, not a piece
{
  const f = piece(THROUGH, { op: 'cut' }), c = build(f), a = piece(THROUGH), add = build(a);
  ok(W.cutList(add.info).length === 1 && cutRows(a.part, add.g).length === 1 && collectMembers(a.part, add.g.results).length === 1, 'a member that adds is in the lists');
  ok(W.cutList(c.info).length === 0 && cutRows(f.part, c.g).length === 0, 'one that cuts is not in the cut list or the drawing\'s cut table', JSON.stringify(W.cutList(c.info)));
  ok(collectMembers(f.part, c.g.results).length === 0, 'nor in Check this frame');
}

// nothing to cut, a miss, a pattern of the hole
ok(/nothing to cut/i.test(build(piece(THROUGH, { op: 'cut' }, { block: false })).r.message || ''), 'without a body before it: nothing to cut');
ok(cutOf({}, [[500, -50, 500, 50]]).r.warning === I18N.t('model.kernel.cut_missed'), 'a cut beside the part is said');
{
  const f = piece([[-60, -50, -60, 50]], { op: 'cut', section: 'HSS2X2X1/4' }), one = BLOCK - build(f).volume;
  const p = P.addFeature(f.part, 'lpattern', { seeds: [f.m.id], dir: { kind: 'world', axis: 'x' }, count: 2, spacing: 100 });
  const g = K.regenerate(f.part, M);
  ok(g.results.get(p.id).status === 'ok' && near(BLOCK - g.stats.volume, 2 * one, 1e-6 * BLOCK), 'a pattern of the hole makes a second hole', `${BLOCK - g.stats.volume} ${2 * one}`);
}

// the file
{
  const f = piece(THROUGH, { op: 'cut' }), text = P.toJSON(f.part), member = (j) => j.features.find((x) => x.type === 'member');
  ok(JSON.parse(text).version === 282 && P.VERSION >= 282, 'saves as version 282, so an older PartCraft refuses it instead of adding the bar', String(JSON.parse(text).version));
  ok(member(P.readPart(text)).op === 'cut', 'and is read back as a cut');
  const wrong = JSON.parse(text); member(wrong).op = 'melt';
  let why = ''; try { P.readPart(JSON.stringify(wrong)); } catch (e) { why = e.message; }
  ok(/operation is bad/.test(why), 'a wrong operation is refused', why);
  const add = JSON.parse(P.toJSON(piece(THROUGH).part));
  ok(add.version < 282 && !('op' in member(add)) && !('op' in member(P.readPart(JSON.stringify(add)))), 'a member that adds keeps its file as it was', String(add.version));
}

// the panel: Operation, and only the settings a hole has
{
  const WUI = await load(DEV + 'weld-ui.js');
  const f = piece(THROUGH, { section: 'SL30X30' }), stub = () => ({ dataset: {}, classList: { add() {} }, append() {} });
  const show = () => {
    const seen = { selects: [], checks: [] };
    WUI.installWeldUI({ el: stub, check: (label) => { seen.checks.push(label); return stub(); }, field: (label) => [label], numInput: stub, selectInput: (options, value, onchange) => { seen.selects.push({ options, value, onchange }); return stub(); }, btn: stub, status: () => {},
      setFeature: (id, label, fn) => fn(f.m), fmt: String, len: String, download: () => {}, part: f.part, regen: K.regenerate(f.part, M), sel: null, pick: null }).panel(f.m, [], []);
    return { ...seen, op: seen.selects.find((x) => x.options.length === 2 && x.options[1][0] === 'cut') };
  };
  const extras = ['weld.ui.caps', 'weld.ui.gussets', 'weld.ui.joint_plates', 'weld.ui.conn_show'].map((k) => I18N.t(k));
  const before = show();
  ok(before.op?.value === 'add' && extras.every((x) => before.checks.includes(x)), 'the panel starts at Boss, with every setting', JSON.stringify(before.checks));
  before.op?.onchange('cut');
  const after = show();
  ok(f.m.op === 'cut' && after.op?.value === 'cut' && !extras.some((x) => after.checks.includes(x)), 'Cut hides what a hole does not have', JSON.stringify(after.checks));
  after.op?.onchange('add');
  ok(!('op' in f.m), 'and Boss puts the step back as it was');
}

K.clearCheckpoints();
console.log(`\ntest-partcraft-member-cut: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
