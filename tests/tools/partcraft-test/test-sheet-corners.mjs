#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1578: sheetCorners (face-edges.js) on the mesh kernel and, where the sheet builds there, the exact kernel.
 *   node tools/partcraft-test/test-sheet-corners.mjs [--no-exact] */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };

const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), K = await import(DEV + 'kernel.js');
const U = await import(DEV + 'sheet-unfold.js'), E = await import(DEV + 'face-edges.js'), B = await import(DEV + 'brep.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const front = { kind: 'base', name: 'front' };
/** 100 × 60 plate t 2. opts: flange (on the y = 60 side), notch (15 × 15 in the middle of the y = 0 side), hole, offsets, sheet. */
function make({ flange = false, notch = false, hole = false, offsets = null, sheet = true } = {}) {
  const part = P.newPart('C'), sk = S.newSketch();
  const pts = notch ? [[0, 0], [42.5, 0], [42.5, 15], [57.5, 15], [57.5, 0], [100, 0], [100, 60], [0, 60]] : [[0, 0], [100, 0], [100, 60], [0, 60]];
  let prev = S.addLine(sk, pts[0], pts[1]); const first = prev; let top = null;
  for (let i = 2; i < pts.length; i++) { prev = S.addLine(sk, prev.p2, pts[i]); if (pts[i][1] === 60 && pts[i - 1][1] === 60) top = prev.line?.id ?? prev.id; }
  S.addLine(sk, prev.p2, first.p1);
  if (hole) S.addCircle(sk, [20, 30], 5);
  const lines = sk.entities.filter((e) => e.type === 'line'), pt = (id) => sk.entities.find((e) => e.id === id);
  top = lines.find((l) => pt(l.p1).y === 60 && pt(l.p2).y === 60).id;
  const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  const base = sheet ? P.addFeature(part, 'sheetbase', { sketch: s.id, t: 2, r: 2, k: 0.44 }) : P.addFeature(part, 'extrude', { sketch: s.id, depth: 2, op: 'add' });
  if (flange) P.addFeature(part, 'sheetflange', { edge: { faces: [`${base.id}.end`, `${base.id}.side:${top}`], at: [50, 60, 2] }, angle: 90, length: 20, ...(offsets ? { offsets, relief: 'rect', reliefWidth: 2 } : {}) });
  return { part, base };
}
const why = (r) => [...r.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => `${k}: ${x.message}`).join('; ');
const names = (r, fi) => fi;
/** The flat face at the given normal that holds the point. */
function faceAt(r, n, pred) {
  return r.faces.findIndex((f) => f.type === 'plane' && f.n && Math.abs(f.n[0] - n[0]) + Math.abs(f.n[1] - n[1]) + Math.abs(f.n[2] - n[2]) < 1e-6 && pred(f));
}
const where = (r, res) => res.edges.map((i) => { const e = r.edges[i]; return `${+e.at[0].toFixed(2)},${+e.at[1].toFixed(2)},${+e.at[2].toFixed(2)}`; }).sort();

function run(label, build) {
  console.log('--- ' + label);
  const go = (o) => { const x = make(o), r = build(x.part); if (why(r)) throw new Error(why(r)); return { ...x, r, st: E.sheetOfBuild(x.part, r) }; };
  const corners = (g, fi, inside = false) => E.sheetCorners(g.r, fi, { state: g.st, inside });
  const plateFace = (g, up) => faceAt(g.r, [0, 0, up ? 1 : -1], (f) => Math.abs(f.at[2] - (up ? 2 : 0)) < 1e-6 && f.at[1] < 61);

  let g = go({});
  let top = plateFace(g, true), bot = plateFace(g, false);
  ok(corners(g, top)?.edges.length === 4, `panel alone: 4 corners (${corners(g, top)?.edges.length})`);
  ok(corners(g, top, true)?.edges.length === 4, 'panel alone, inside too: 4');
  ok(String(where(g.r, corners(g, top))) === String(where(g.r, corners(g, bot))), 'face B gives the same edges');
  const side = faceAt(g.r, [1, 0, 0], () => true);
  ok(corners(g, side) === null, 'a side face is not a panel face');

  g = go({ flange: true });
  top = plateFace(g, true);
  let c = corners(g, top);
  ok(c?.edges.length === 2 && where(g.r, c).every((s) => +s.split(',')[1] === 0), `with a flange: the 2 far corners (${c && where(g.r, c).join(' | ')})`);
  const leg = g.r.faces.findIndex((f) => f.type === 'plane' && f.n && Math.abs(Math.abs(f.n[1]) - 1) < 1e-6 && f.at[2] > 8);
  c = corners(g, leg);
  ok(c?.edges.length === 2 && where(g.r, c).every((s) => +s.split(',')[2] > 23), `the flange's face: its 2 free corners (${c && where(g.r, c).join(' | ')})`);

  g = go({ flange: true, notch: true, hole: true });
  top = plateFace(g, true); bot = plateFace(g, false);
  c = corners(g, top);
  ok(c?.edges.length === 4, `flange, hole, notch: outside = 2 panel corners + 2 notch mouth corners (${c && where(g.r, c).join(' | ')})`);
  const ci = corners(g, top, true);
  ok(ci?.edges.length === 6 && ci.edges.filter((i) => Math.abs(g.r.edges[i].at[1] - 15) < 1e-6).length === 2, `inside too: the notch's 2 bottom corners more (${ci?.edges.length})`);
  ok(String(where(g.r, corners(g, bot, true))) === String(where(g.r, ci)), 'face B, notched: the same edges');

  g = go({ flange: true, offsets: [10, 10] });
  top = plateFace(g, true);
  c = corners(g, top, true);
  ok(c?.edges.length === 2 && where(g.r, c).every((s) => +s.split(',')[1] === 0), `flange with offsets and reliefs: no relief or bend-side corner (${c && where(g.r, c).join(' | ')})`);

  g = go({ sheet: false });
  ok(E.sheetOfBuild(g.part, g.r) === null && corners(g, plateFace(g, true)) === null, 'a thick plate that is not sheet metal: null');
}

run('mesh kernel', (p) => K.regenerate(p, M, { checkpoints: false }));
if (!process.argv.includes('--no-exact')) {
  const { default: occtInit } = await import(path.join(REPO, 'public_html/assets/vendor/replicad-opencascadejs/current/replicad_single.js'));
  const oc = await occtInit({ print: () => {}, printErr: () => {} });
  run('exact kernel', (p) => B.regenerateBrep(p, oc));
}
// the assistant's feature_add: fillet and chamfer with sheetCornersOf
{
  console.log('--- assistant');
  const FE = await import(DEV + 'feature-edit.js');
  const x = make({ flange: true, notch: true, hole: true });
  let part = x.part, regen = K.regenerate(part, M, { checkpoints: false });
  const ctx = { part: () => part, regen: () => regen, prefix: '', check() {}, built: async () => {}, commit: (l, fn) => { fn(); regen = K.regenerate(part, M, { checkpoints: false }); }, revert: async () => {} };
  const add = FE.TOOL_DEFS.find((d) => d.name === 'feature_add');
  const top = 'F' + faceAt(regen, [0, 0, 1], (f) => Math.abs(f.at[2] - 2) < 1e-6 && f.at[1] < 61);
  const r = await add.exec(ctx, { kind: 'fillet', inputs: { sheetCornersOf: top, r: 3 } });
  const f = P.featureById(part, r.feature.id);
  ok(f.edges.length === 4 && f.sheetCornersOf === undefined && !r.failing.length, `fillet by sheetCornersOf: 4 corners, builds (${f.edges.length}, ${JSON.stringify(r.failing)})`);
  part = make({ flange: true, notch: true, hole: true }).part; regen = K.regenerate(part, M, { checkpoints: false });
  const top2 = 'F' + faceAt(regen, [0, 0, 1], (f) => Math.abs(f.at[2] - 2) < 1e-6 && f.at[1] < 61);
  const c = await add.exec(ctx, { kind: 'chamfer', inputs: { sheetCornersOf: top2, inside: true, d: 3 } });
  ok(P.featureById(part, c.feature.id).edges.length === 6 && !c.failing.length, `chamfer with inside: 6 corners, builds (${P.featureById(part, c.feature.id).edges.length})`);
  const side = 'F' + faceAt(regen, [1, 0, 0], () => true);
  let said = ''; try { await add.exec(ctx, { kind: 'fillet', inputs: { sheetCornersOf: side, r: 1 } }); } catch (e) { said = e.message; }
  ok(/not face A or B/.test(said), `a side face is refused in words (${said})`);
}

// rounded corners still unfold, take a later flange on a free side, and a radius too large is refused
{
  console.log('--- unfold and flange after');
  for (const [type, arg] of [['fillet', { r: 5 }], ['chamfer', { d: 3 }]]) {
    const x = make({ flange: true, notch: true, hole: true }), part = x.part;
    let r = K.regenerate(part, M, { checkpoints: false });
    const top = faceAt(r, [0, 0, 1], (f) => Math.abs(f.at[2] - 2) < 1e-6 && f.at[1] < 61);
    const c = E.sheetCorners(r, top, { state: E.sheetOfBuild(part, r) });
    P.addFeature(part, type, { edges: c.edges.map((i) => B.edgeRef(r.edges[i])), ...arg });
    r = K.regenerate(part, M, { checkpoints: false });
    ok(!why(r), `${type} of the four outside corners builds ${why(r)}`);
    const fl = U.flatFromRegen(part, r);
    const arcs = fl.segs.filter((s) => s.type === 'arc'), circ = fl.segs.filter((s) => s.type === 'circle');
    if (type === 'fillet') ok(arcs.length === 4 && arcs.every((a) => Math.abs(a.r - 5) < 0.01) && circ.length === 1, `flat: 4 round corners of R5 and the hole (${arcs.map((a) => +a.r.toFixed(3))}; ${circ.length})`);
    else ok(!arcs.length && fl.segs.some((s) => s.type === 'line' && Math.abs(Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) - 3 * Math.SQRT2) < 0.01), 'flat: chamfered corners, lines 3√2 long');
    // a later flange on the free left side (x = 0), now shorter by the corner
    const e = r.edges.findIndex((g) => g.type === 'line' && g.a && Math.abs(g.a[0]) < 1e-6 && Math.abs(g.b[0]) < 1e-6 && Math.abs(g.a[2] - 2) < 1e-6 && Math.abs(g.b[2] - 2) < 1e-6 && g.len > 40);
    P.addFeature(part, 'sheetflange', { edge: B.edgeRef(r.edges[e]), angle: 90, length: 10 });
    r = K.regenerate(part, M, { checkpoints: false });
    ok(!why(r) && U.flatFromRegen(part, r).bends.length === 2, `a flange on the free side after ${type} ${why(r)}`);
  }
  const x = make({}), part = x.part; let r = K.regenerate(part, M, { checkpoints: false });
  const top = faceAt(r, [0, 0, 1], () => true), c = E.sheetCorners(r, top, { state: E.sheetOfBuild(part, r) });
  P.addFeature(part, 'fillet', { edges: c.edges.map((i) => B.edgeRef(r.edges[i])), r: 40 });
  r = K.regenerate(part, M, { checkpoints: false });
  console.log('  radius 40 on a 60 wide panel: ' + (why(r) || 'builds'));
}

// Exact Solids: the flat pattern of a panel with its corners rounded or chamfered
if (!process.argv.includes('--no-exact')) {
  console.log('--- exact kernel flat');
  const FL = await import(DEV + 'sheet-flat.js');
  const { default: occtInit } = await import(path.join(REPO, 'public_html/assets/vendor/replicad-opencascadejs/current/replicad_single.js'));
  const oc = await occtInit({ print: () => {}, printErr: () => {} });
  for (const [type, arg] of [['fillet', { r: 5 }], ['chamfer', { d: 3 }]]) {
    const x = make({ flange: true, notch: true, hole: true }), part = x.part;
    let r = B.regenerateBrep(part, oc);
    const top = faceAt(r, [0, 0, 1], (f) => Math.abs(f.at[2] - 2) < 1e-6 && f.at[1] < 61);
    const c = E.sheetCorners(r, top, { state: E.sheetOfBuild(part, r) });
    P.addFeature(part, type, { edges: c.edges.map((i) => B.edgeRef(r.edges[i])), ...arg });
    r = B.regenerateBrep(part, oc);
    ok(!why(r), `exact ${type} builds ${why(r)}`);
    const fl = FL.sheetFlat(part, oc), arcs = fl.segs.filter((s) => s.type === 'arc');
    if (type === 'fillet') ok(arcs.length === 4 && arcs.every((a) => Math.abs(a.r - 5) < 0.01), `exact flat: 4 round corners of R5 (${arcs.map((a) => +a.r.toFixed(3))})`);
    else ok(!arcs.length && fl.segs.filter((s) => s.type === 'line' && Math.abs(Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) - 3 * Math.SQRT2) < 0.01).length === 4, 'exact flat: 4 chamfer lines');
  }
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
