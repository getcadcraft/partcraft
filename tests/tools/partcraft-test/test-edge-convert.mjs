#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-edge-convert.mjs — Change to chamfer / Change to fillet (0.16 MW.1232, edge-convert.js): every mapping, the refusals,
 * the result through the file reader, there and back, the equations that drive a size, the default name, and real rebuilds
 * (mesh kernel, plus brep.js for two radii).
 *   node tools/partcraft-test/test-edge-convert.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (process.argv.includes('--verbose')) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = (s) => console.log('\n== ' + s);

const I18N = await import(DEV + 'i18n.js');
const strings = JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8'));
I18N.init({ locale: 'en', strings });
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), K = await import(DEV + 'kernel.js');
const PP = await import(DEV + 'params-part.js'), PR = await import(DEV + 'params.js'), C = await import(DEV + 'edge-convert.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const near = (a, b, t = 1e-9) => Math.abs(a - b) <= t;
const same = (a, b) => JSON.stringify(a, Object.keys(a).sort()) === JSON.stringify(b, Object.keys(b).sort());

/** A 40 × 30 × 20 box; refs to its upright edges. */
function box() {
  const part = P.newPart('Box'), sk = S.newSketch();
  const ids = [[0, 0], [40, 0], [40, 30], [0, 30]].map(([x, y]) => S.addPoint(sk, x, y));
  ids.forEach((id, i) => S.addLine(sk, id, ids[(i + 1) % 4]));
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth: 20 });
  const r = K.regenerate(part, M);
  const edges = r.edges.filter((e) => e.type === 'line' && near(Math.abs(e.b[1] - e.a[1]), 20, 1e-6)).map((e) => ({ faces: [...e.faces], at: [...e.at] }));
  return { part, edges };
}
/** The feature as the file reader gives it back. */
const reread = (part, id) => P.readPart(P.toJSON(part)).features.find((f) => f.id === id);
const volume = (part) => K.regenerate(part, M).stats.volume;
/** The volume with a feature of these inputs made by hand on two edges of a fresh box. */
const byHand = (type, props) => { const b = box(); P.addFeature(b.part, type, { edges: b.edges.slice(0, 2), ...props }); return volume(b.part); };

section('fillet to chamfer');
{
  const b = box();
  const f = P.addFeature(b.part, 'fillet', { edges: b.edges.slice(0, 2), r: 3, keep: true, edgeRule: 'edges where length > 1', buildWhen: '1', suppressed: true });
  const id = f.id, before = structuredClone(f);
  const made = C.convertEdgeBreak(f);
  ok(same(f, before), 'convertEdgeBreak leaves the feature it is given alone');
  ok(made.type === 'chamfer' && made.d === 3 && !('r' in made) && !('keep' in made) && !('mode' in made), 'radius 3 → distance 3; keep dropped');
  ok(made.id === id && JSON.stringify(made.edges) === JSON.stringify(before.edges) && made.edgeRule === before.edgeRule && made.run === true && made.suppressed === true && made.buildWhen === '1', 'id, edges, rule, Whole edge, suppression and Build when are kept');
  const at = b.part.features.indexOf(f);
  const res = C.applyEdgeConvert(b.part, f);
  ok(res.droppedAngle === null && f.name === 'Chamfer1' && b.part.features.indexOf(f) === at && f.id === id, 'same entry, same place, default name Chamfer1');
  const g = reread(b.part, id);
  ok(g.type === 'chamfer' && g.d === 3 && g.edgeRule === before.edgeRule && g.suppressed === true && g.buildWhen === '1' && !('r' in g), 'the file reader takes it');
  C.applyEdgeConvert(b.part, f);
  const { keep, ...back } = before;
  ok(same(f, back), 'there and back gives the first fillet again (except keep): ' + JSON.stringify(f));
}
{
  const b = box();
  const f = P.addFeature(b.part, 'fillet', { edges: b.edges.slice(0, 2), r: 2, r2: 4, flip: true });
  C.applyEdgeConvert(b.part, f);
  const g = reread(b.part, f.id);
  ok(g.type === 'chamfer' && g.mode === 'two' && g.d === 2 && g.d2 === 4 && g.flip === true, 'two radii → two distances, flip kept');
  C.applyEdgeConvert(b.part, f);
  ok(f.type === 'fillet' && f.r === 2 && f.r2 === 4 && f.flip === true && !('mode' in f) && !('d2' in f) && !('angle' in f), 'and back to radii 2 and 4');
}

section('chamfer to fillet');
{
  const b = box();
  const f = P.addFeature(b.part, 'chamfer', { edges: b.edges.slice(0, 2), d: 2, mode: 'angle', angle: 30, d2: 2, flip: false });
  f.name = 'Soft edge';
  const res = C.applyEdgeConvert(b.part, f);
  const g = reread(b.part, f.id);
  ok(res.droppedAngle === 30 && g.type === 'fillet' && g.r === 2 && !('angle' in f) && !('mode' in f) && !('d' in f) && !('r2' in f) && !('flip' in f), 'distance and angle → radius 2, the angle dropped and reported');
  ok(f.name === 'Soft edge', 'a typed name stays');
  const t = box(), h = P.addFeature(t.part, 'chamfer', { edges: t.edges.slice(0, 2), d: 2, mode: 'two', d2: 4, angle: 45, flip: false });
  C.applyEdgeConvert(t.part, h);
  const g2 = reread(t.part, h.id);
  ok(g2.r === 2 && g2.r2 === 4 && g2.flip === false, 'distances 2 and 4 → radii 2 and 4');
  const n = box();
  P.addFeature(n.part, 'fillet', { edges: [n.edges[2]], r: 1 });
  const c = P.addFeature(n.part, 'chamfer', { edges: [n.edges[0]], d: 1 });
  C.applyEdgeConvert(n.part, c);
  ok(c.name === 'Fillet2', 'the default name takes the next free number: ' + c.name);
}

{
  const n = box();
  const c = P.addFeature(n.part, 'chamfer', { edges: n.edges.slice(0, 3), d: 1, cornerCut: 'flat' });
  C.applyEdgeConvert(n.part, c);
  ok(c.type === 'fillet' && !('cornerCut' in c), 'the corner choice goes with the chamfer');
}

section('refusals');
for (const [f, why] of [
  [{ type: 'fillet', full: [], edges: [], r: 2 }, 'edgeconvert.why_full'],
  [{ type: 'fillet', by: 'width', w: 3, r: 2, edges: [] }, 'edgeconvert.why_width'],
  [{ type: 'chamfer', mode: 'corner', d: 1, edges: [], corners: [] }, 'edgeconvert.why_corner'],
  [{ type: 'shell', t: 1 }, 'edgeconvert.why_kind'],
]) {
  const c = C.canConvert(f);
  let threw = false;
  try { C.convertEdgeBreak(f); } catch { threw = true; }
  ok(!c.ok && c.why === why && !!strings[why] && threw, why);
}

section('rebuilds, mesh kernel');
{
  const b = box();
  const f = P.addFeature(b.part, 'fillet', { edges: b.edges.slice(0, 2), r: 3 });
  const sk = S.newSketch(); S.addPoint(sk, 20, 15);
  const s = P.addFeature(b.part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(b.part, 'hole', { sketch: s.id, d: 6, through: true, reverse: true });
  const v0 = volume(b.part);
  C.applyEdgeConvert(b.part, f);
  const r = K.regenerate(b.part, M);
  const hand = box();
  P.addFeature(hand.part, 'chamfer', { edges: hand.edges.slice(0, 2), d: 3 });
  const s2 = P.addFeature(hand.part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: structuredClone(sk) });
  P.addFeature(hand.part, 'hole', { sketch: s2.id, d: 6, through: true, reverse: true });
  ok([...r.results.values()].every((x) => x.status === 'ok') && near(r.stats.volume, volume(hand.part), 1e-6) && r.stats.volume < v0, `box, fillet 3, hole → chamfer: ${r.stats.volume.toFixed(4)} mm³, as a chamfer made by hand`);
  C.applyEdgeConvert(b.part, f);
  ok(near(volume(b.part), v0, 1e-9), 'and back: the filleted volume again');
  ok(near(byHand('chamfer', { d: 3 }), 24000 - 2 * 4.5 * 20, 1e-6), 'hand check: 24000 − 2·(3²/2)·20');
}

section('equations');
{
  const b = box();
  const f = P.addFeature(b.part, 'fillet', { edges: b.edges.slice(0, 2), r: 2, r2: 4 });
  b.part.params = PR.emptyParams();
  ok(PR.setVar(b.part.params, 'size', '3').ok && PR.setLink(b.part.params, PP.partAdapter, b.part, f.id + '.r', 'size').ok && PR.setLink(b.part.params, PP.partAdapter, b.part, f.id + '.r2', 'size * 2').ok, 'r and r2 driven');
  PP.applyPartParams(b.part);
  C.applyEdgeConvert(b.part, f);
  const links = () => [...b.part.params.links].sort((x, y) => (x.target < y.target ? -1 : 1)).map((l) => `${l.target}=${l.expr}`).join('; ');
  ok(links() === `${f.id}.d=size; ${f.id}.d2=size * 2`, 'they drive d and d2: ' + links());
  PR.setVar(b.part.params, 'size', '1.5');
  PP.applyPartParams(b.part);
  ok(f.d === 1.5 && f.d2 === 3, 'and still drive them');
  ok(!!reread(b.part, f.id), 'the file reader takes the equations');
  C.applyEdgeConvert(b.part, f);
  ok(links() === `${f.id}.r=size; ${f.id}.r2=size * 2`, 'and back: ' + links());
  const a = box(), c = P.addFeature(a.part, 'chamfer', { edges: a.edges.slice(0, 1), d: 2, mode: 'angle', angle: 30, d2: 2, flip: false });
  a.part.params = PR.emptyParams();
  PR.setVar(a.part.params, 'slope', '30');
  ok(PR.setLink(a.part.params, PP.partAdapter, a.part, c.id + '.angle', 'slope').ok, 'angle driven');
  C.applyEdgeConvert(a.part, c);
  ok(a.part.params.links.length === 0 && !!reread(a.part, c.id), 'the equation on the dropped angle goes with it');
}

section('brep.js: two radii after the change');
{
  const { default: occtInit } = await import(path.join(REPO, 'public_html/assets/vendor/replicad-opencascadejs/current/replicad_single.js'));
  const oc = await occtInit({ print: () => {}, printErr: () => {} });
  const B = await import(DEV + 'brep.js');
  const b = box();
  const x0 = B.regenerateBrep(b.part, oc);
  const refs = x0.edges.filter((e) => e.type === 'line' && near(Math.abs(e.b[1] - e.a[1]), 20, 1e-6)).slice(0, 2).map((e) => B.edgeRef(e));
  const f = P.addFeature(b.part, 'chamfer', { edges: refs, d: 2, mode: 'two', d2: 4, angle: 45, flip: false });
  ok(B.regenerateBrep(b.part, oc).results.get(f.id).status === 'ok', 'the two-distance chamfer builds');
  C.applyEdgeConvert(b.part, f);
  const r = B.regenerateBrep(b.part, oc);
  ok(r.results.get(f.id).status === 'ok', 'the fillet with radii 2 and 4 builds: ' + (r.results.get(f.id).message || ''));

  // MW.1660: the developer's OpenCascade path: a conic round with two distances as one exact face; edges that meet are refused
  const c = box();
  const c0 = B.regenerateBrep(c.part, oc);
  const lines = c0.edges.filter((e) => e.type === 'line' && near(Math.abs(e.b[1] - e.a[1]), 20, 1e-6));
  const g = P.addFeature(c.part, 'fillet', { edges: [B.edgeRef(lines[0])], r: 5, d2: 2, section: 'conic', rho: 0.5 });
  const c1 = B.regenerateBrep(c.part, oc), took = c0.stats.volume - c1.stats.volume;
  ok(c1.results.get(g.id).status === 'ok' && near(took, 5 * 2 / 6 * 20, 0.05) && c1.faces.filter((x) => x.name === `${g.id}.blend:0`).length === 1, `conic 5 / 2 on brep.js: one face, ${took.toFixed(3)} mm³ (33.333) ${c1.results.get(g.id).message || ''}`);
  const all = c0.edges.filter((e) => e.type === 'line');
  g.edges = [B.edgeRef(all[0]), B.edgeRef(all.find((e) => e !== all[0] && [e.a, e.b].some((p) => [all[0].a, all[0].b].some((q) => p.every((v, i) => near(v, q[i], 1e-9))))))];
  ok(/meet/.test(B.regenerateBrep(c.part, oc).results.get(g.id).message || ''), 'brep.js: edges that meet are refused in words');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
