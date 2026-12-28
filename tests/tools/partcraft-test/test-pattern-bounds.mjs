#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-pattern-bounds.mjs — MW.1242: a pattern kept inside a sketched outline, and the size step (pattern-bounds.js), in Node with
 * manifold-3d (the mesh kernel). The spacing step is in test-pattern-extent.mjs; the exact kernel is checked in the page
 * (browser-pattern-bounds.mjs).
 *   node tools/partcraft-test/test-pattern-bounds.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = (t) => console.log('\n== ' + t);
const near = (a, b, t = 1e-9) => Math.abs(a - b) <= t * Math.max(1, Math.abs(b));

const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
const P = await import(DEV + 'part.js');
const S = await import(DEV + 'sketch.js');
const K = await import(DEV + 'kernel.js');
const B = await import(DEV + 'pattern-bounds.js');
const SK = await import(DEV + 'pattern-skip.js');
const V = await import(DEV + 'vec.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const front = { kind: 'base', name: 'front' };
function build(part) {
  const r = K.regenerate(part, M, {});
  const bad = [...r.results].filter(([, x]) => x.status === 'error').map(([, x]) => x.message);
  return { bad, v: r.stats?.volume, r };
}
/** A plate w x h x 5 from the origin and one hole near its corner; `props` = the pattern. `outline(sk)` draws the boundary sketch. */
function plate(props, { d = 6, type = 'lpattern', outline = null, at = [10, 10] } = {}) {
  const part = P.newPart('t');
  const a = S.newSketch(); S.addRect(a, [0, 0], [200, 120]);
  const s1 = P.addFeature(part, 'sketch', { plane: front, sketch: a });
  const body = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 5 });
  const b = S.newSketch(); S.addCircle(b, at, d / 2);
  const s2 = P.addFeature(part, 'sketch', { plane: front, sketch: b });
  const e = P.addFeature(part, 'extrude', { sketch: s2.id, depth: 12, op: 'cut', reverse: true });
  let s3 = null;
  if (outline) { const c = S.newSketch(); outline(c); s3 = P.addFeature(part, 'sketch', { plane: front, sketch: c }); }
  const base = type === 'lpattern' ? { dir: { kind: 'world', axis: 'x' }, count: 12, spacing: 15, dir2: { kind: 'world', axis: 'y' }, count2: 8, spacing2: 15 } : { axis: { kind: 'world', axis: 'z' }, count: 8, angle: 360 };
  const p = P.addFeature(part, type, { seeds: [e.id], ...base, ...props });
  return { part, p, e, s3, body };
}
const HOLE = Math.PI * 9 * 5, PLATE = 200 * 120 * 5;
const cut = (v, d = 6) => (PLATE - v) / (Math.PI * d * d / 4 * 5);
const holes = (v) => Math.round(cut(v));   // the facets of a circle hold a little less than the true circle
const rect = (x0, y0, x1, y1) => (sk) => S.addRect(sk, [x0, y0], [x1, y1]);
const grid = (n1 = 12, n2 = 8) => Array.from({ length: n1 * n2 }, (_, k) => [10 + 15 * (k % n1), 10 + 15 * Math.floor(k / n1)]);

section('insideList');
{
  const sq = [[[0, 0], [10, 0], [10, 10], [0, 10]]];
  ok(B.insideList([[99, 99], [5, 5], [11, 5], [10, 5]], sq, 0).join() === '2', 'outside is listed, on the outline is inside, the original never is');
  ok(B.insideList([[0, 0], [5, 5], [2, 5], [3, 5]], sq, 3).join() === '2', 'margin 3: 2 from the edge is out, 3 is in');
  const ring = [...sq, [[4, 4], [6, 4], [6, 6], [4, 6]]];
  ok(B.insideList([[0, 0], [5, 5], [2, 2]], ring, 0).join() === '1', 'a hole in the outline counts as outside');
}

section('linear pattern inside an outline (mesh kernel)');
{
  const poly = rect(0, 0, 100, 60);
  const { part, p, s3 } = plate({}, { outline: poly });
  let r = build(part);
  ok(!r.bad.length && holes(r.v) === 96, 'no boundary: 96 holes (' + cut(r.v) + ') ' + r.bad);
  p.bounds = { sketch: s3.id, margin: 0 };
  r = build(part);
  const inside = grid().filter(([x, y], k) => k && x <= 100 && y <= 60).length;
  const info = r.r.results.get(p.id).pattern.bounds;
  ok(!r.bad.length && info.inside === inside && info.copies === 95 && holes(r.v) === inside + 1, `inside ${info.inside} of ${info.copies}, ${cut(r.v)} holes, expected ${inside} + 1 ` + r.bad);
  p.bounds.margin = 12; r = build(part);
  const m = grid().filter(([x, y], k) => k && x >= 12 && y >= 12 && x <= 88 && y <= 48).length;
  ok(r.r.results.get(p.id).pattern.bounds.inside === m && holes(r.v) === m + 1, 'margin 12: ' + m + ' copies');
  p.bounds.margin = 0; p.skip = [1, 95]; r = build(part);
  ok(holes(r.v) === inside, 'skip one inside (and one outside): one hole less');
  const names = new Set((r.r.mesh?.faces || r.r.faces || []).map((f) => f.name).filter((n) => n && n.includes('@' + p.id + '#')).map((n) => SK.copyOfName(n, p.id)));
  ok(!names.size || (!names.has(1) && names.has(2) && names.has(13) && !names.has(95)), 'copies keep their numbers: ' + [...names].slice(0, 8));
  delete p.skip; p.layers = 2; p.layerSpacing = 0.5; r = build(part);
  ok(!r.bad.length && r.r.results.get(p.id).pattern.bounds.copies === 191, 'layers: 191 copies looked at ' + r.bad);
  delete p.layers; delete p.layerSpacing;
  p.both = true; p.countBack = 2; r = build(part);
  ok(!r.bad.length && r.r.results.get(p.id).pattern.bounds.inside === inside, 'both sides: the copies behind are off the plate and outside');
  delete p.both; delete p.countBack;
  p.bounds.margin = 1000; r = build(part);
  ok(!r.bad.length && holes(r.v) === 1 && /No copy is inside/.test(r.r.results.get(p.id).warning || ''), 'no copy left: the original only, and says so');
  p.bounds.margin = 0;
  const open = part.features.find((f) => f.id === s3.id);
  const good = open.sketch; open.sketch = S.newSketch(); S.addCircle(open.sketch, [30, 30], 80); r = build(part);
  ok(!r.bad.length && r.r.results.get(p.id).pattern.bounds.inside > inside - 20, 'the outline is edited: the pattern follows');
  open.sketch = S.newSketch(); r = build(part);
  ok(r.bad.some((x) => /closed outline|outline/.test(x)), 'an empty sketch is refused in words: ' + r.bad);
  open.sketch = good;
  ok(P.dependsOn(p).includes(s3.id), 'the sketch is a parent of the pattern');
  ok(!P.canMove(part, s3.id, part.features.length - 1).ok, 'and cannot be moved after it');
}

section('circular pattern with rings inside an outline');
{
  const { part, p, s3 } = plate({ count: 8, rings: 3, ringSpacing: 15 }, { type: 'cpattern', at: [100, 80], outline: rect(40, 30, 160, 120) });
  p.axis = { kind: 'fixed', o: [100, 60, 0], d: [0, 0, 1] };
  let r = build(part);
  const all = cut(r.v);
  p.bounds = { sketch: s3.id, margin: 0 }; r = build(part);
  const info = r.r.results.get(p.id).pattern.bounds;
  ok(!r.bad.length && info.copies === 23 && info.inside < 23 && info.inside > 0 && holes(r.v) === info.inside + 1, `rings: ${info.inside} of ${info.copies} (all ${all}), ${cut(r.v)} ` + r.bad);
}

section('size step');
{
  const one = { count: 5, count2: undefined, dir2: undefined, spacing2: undefined, spacing: 30 };
  const { part, p } = plate({ ...one, sizeStep: 15 }, { d: 4, at: [20, 60] });
  delete p.count2; delete p.dir2; delete p.spacing2;
  let r = build(part);
  const want = [0, 1, 2, 3, 4].reduce((a, i) => a + (1.15 ** i) ** 2, 0);
  ok(!r.bad.length && near(cut(r.v, 4), want, 2e-3), `15 %: holes of 4, 4.6, 5.29 ... (${cut(r.v, 4)} = ${want}) ` + r.bad);
  const sizes = r.r.results.get(p.id).pattern.sizes;
  ok(sizes.min.k === 0 && sizes.max.k === 4 && near(sizes.max.s, 1.15 ** 4), 'the smallest and largest copy are named');
  const radii = (r.r.mesh?.faces || r.r.faces || []).filter((f) => f.type === 'cylinder').map((f) => +f.r.toFixed(4)).sort((a, b) => a - b);
  ok(!radii.length || (near(radii[0], 2) && near(radii.at(-1), +(2 * 1.15 ** 4).toFixed(4), 1e-4)), 'face radii follow the size: ' + radii);
  p.sizeStep = -10; r = build(part);
  ok(near(cut(r.v, 4), [0, 1, 2, 3, 4].reduce((a, i) => a + (0.9 ** i) ** 2, 0), 2e-3), '-10 %: smaller holes still through ' + cut(r.v, 4));
  p.sizeStep = -50; p.count = 9; r = build(part);
  ok(r.bad.some((x) => /hundredth/.test(x)), 'smaller than 0.01 of the original is refused: ' + r.bad);
  p.sizeStep = 100; r = build(part);
  ok(r.bad.some((x) => /100 times/.test(x)), 'larger than 100 times is refused');
  ok(near(B.sizeFactor({ type: 'lpattern', count: 3, count2: 3, sizeStep: 10, sizeStep2: 20 }, 5), 1.1 ** 2 * 1.2), 'two directions multiply');
  ok(near(B.sizeFactor({ type: 'lpattern', count: 3, both: true, sizeStep: 10 }, 3), 1.1), 'the copy behind is sized like the one ahead');
  ok(near(B.sizeFactor({ type: 'cpattern', count: 4, rings: 2, sizeStep: 10 }, 6, [4, 4]), 1.21), 'rings: the place in its own ring');
}

section('file');
{
  const { part, p, s3 } = plate({}, { outline: rect(0, 0, 100, 60) });
  const plain = P.toJSON(part);
  ok(!/bounds|Step/.test(plain) && JSON.parse(plain).version < 162, 'a part without them writes none of the new keys and keeps its version ' + JSON.parse(plain).version);
  Object.assign(p, { bounds: { sketch: s3.id, margin: 2 }, sizeStep: 1, sizeStep2: 2, spacingStep: 3, spacingStep2: -4 });
  const text = P.toJSON(part), back = P.readPart(text).features.at(-1);
  ok(JSON.parse(text).version === 162 && back.bounds.sketch === s3.id && back.bounds.margin === 2 && back.sizeStep === 1 && back.sizeStep2 === 2 && back.spacingStep === 3 && back.spacingStep2 === -4, 'saved as version 162 and read back');
  const refused = (props) => { const x = JSON.parse(text); Object.assign(x.features.at(-1), props); try { P.readPart(JSON.stringify(x)); return false; } catch (e) { return true; } };
  ok(refused({ sizeStep: 101 }) && refused({ spacingStep: -51 }) && refused({ bounds: { sketch: 'f999' } }) && refused({ bounds: { sketch: s3.id, margin: -1 } }), 'damaged values are refused');
  delete p.bounds; delete p.sizeStep; delete p.sizeStep2; delete p.spacingStep; delete p.spacingStep2;
  ok(P.toJSON(part) === plain, 'taken off again: the file is byte for byte as before');
}

section('angle step (MW.1306): the angles');
{
  const E = await import(DEV + 'pattern-extent.js');
  const list = (props, c = 6) => E.ringAngles({ type: 'cpattern', count: c, angle: 100, ...props }, c);
  const g = (props, c) => list(props, c).gaps.map((x) => +x.toFixed(4)).join();
  ok(g({ angleStep: 20 }) === '20,24,28.8,34.56,41.472', '+20 %: ' + g({ angleStep: 20 }));
  ok(g({ angleStep: -20 }) === '20,16,12.8,10.24,8.192', '-20 %: ' + g({ angleStep: -20 }));
  ok(g({}) === '20,20,20,20,20' && g({ angleStep: 0 }) === g({}), '0: even');
  const full = list({ angle: 360, angleStep: 20 });
  ok(full.gaps.length === 6 && near(full.gaps.reduce((a, b) => a + b, 0), 360) && full.gaps.every((x, i) => !i || near(x / full.gaps[i - 1], 1.2)) && full.at.at(-1) < 360 - 1, 'full circle: scaled to fill 360, the last copy off the original: ' + full.at.map((x) => x.toFixed(2)));
  ok(/full turn/.test(list({ angle: 300, angleStep: 20 }).error || ''), 'past a full turn is refused in words');
  ok(/apart/.test(list({ angle: 90, angleStep: -50 }, 30).error || ''), 'copies on each other are refused in words');
}

section('angle step on a plate (mesh kernel)');
{
  const E = await import(DEV + 'pattern-extent.js');
  const sq = rect(-200, -200, 200, 200);
  const { part, p, e, s3 } = plate({ count: 6, angle: 100 }, { d: 4, type: 'cpattern', at: [130, 60], outline: sq });
  p.axis = { kind: 'fixed', o: [100, 60, 0], d: [0, 0, 1] };
  const plain = P.toJSON(part), v0 = JSON.parse(plain).version;
  const angles = () => E.ringCopies(p, [100, 60, 0], [0, 0, 1], () => []);
  const where = (ks) => ks.map((k) => { const q = V.applyMat(angles().at(k), [130, 60, 0]); return +(Math.atan2(q[1] - 60, q[0] - 100) * 180 / Math.PI).toFixed(3); }).join();
  p.angleStep = 20;
  ok(where([1, 2, 3, 4, 5]) === '20,44,72.8,107.36,148.832', 'copies stand at ' + where([1, 2, 3, 4, 5]));
  let r = build(part);
  ok(!r.bad.length && near(cut(r.v, 4), 6, 2e-3), '6 holes ' + cut(r.v, 4) + r.bad);
  const text = P.toJSON(part), back = P.readPart(text).features.at(-1);
  ok(JSON.parse(text).version === 192 && back.angleStep === 20 && JSON.parse(text).version > v0, 'the file says the newer version and reads back');
  p.sizeStep = 10; p.bounds = { sketch: s3.id, margin: 0 }; p.skip = [2];
  r = build(part);
  const want = [0, 1, 3, 4, 5].reduce((a, i) => a + 1.1 ** (2 * i), 0);
  ok(!r.bad.length && r.r.results.get(p.id).pattern.bounds.inside === 5 && near(cut(r.v, 4), want, 2e-3), 'with a size step, a boundary and a skip: ' + cut(r.v, 4) + ' = ' + want + ' ' + r.bad);
  p.angleStep = 101; let refused = false; try { P.readPart(P.toJSON(part)); } catch { refused = true; }
  ok(refused, 'a damaged step is refused');
  delete p.angleStep; delete p.sizeStep; delete p.bounds; delete p.skip;
  ok(P.toJSON(part) === plain, 'back to 0: byte for byte as before');
}

section('size step on bodies (MW.1306), both exact kernels');
{
  const BR = await import(DEV + 'brep.js');
  const { default: occtInit } = await import(path.join(REPO, 'public_html/assets/vendor/replicad-opencascadejs/current/replicad_single.js'));
  const oc = await occtInit({ print: () => {}, printErr: () => {} });
  await import('./fixtures.mjs');
  const N = await import(DEV + 'nurbs/index.js');
  const KRN = await import(DEV + 'kernel/index.js');
  const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
  const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
  const { buildExact, freeBuild } = await import(DEV + 'krn-build.js');
  const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
  const { modulePath } = await import(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs'));
  const Kr = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import("file://" + modulePath).then((m) => m.default()) })); if (!e.loaded) await e.ready(); return e; } };
  const exact = async (kernel, part) => {
    const r = kernel === 'occt' ? BR.regenerateBrep(part, oc) : await buildExact(part, Kr, { checkpoints: false });
    const out = { bad: [...r.results.values()].filter((x) => x.status !== 'ok').map((x) => x.message), bodies: r.bodies.map((b) => ({ id: b.id, v: b.volume, c: [0, 1, 2].map((k) => (b.bbox.min[k] + b.bbox.max[k]) / 2) })), res: r.results };
    if (kernel !== 'occt') freeBuild(Kr, r);
    return out;
  };
  const two = (type, props) => {
    const part = P.newPart('b');
    const sk = (draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane: front, sketch: s }); };
    P.addFeature(part, 'extrude', { sketch: sk((s) => S.addRect(s, [-10, -10], [10, 10])).id, depth: 3 });
    const small = P.addFeature(part, 'extrude', { sketch: sk((s) => S.addRect(s, [30, -2], [34, 2])).id, depth: 5, op: 'new' });
    const p = P.addFeature(part, type, { seeds: [], bodies: [small.id], ...props });
    return { part, p, small };
  };
  const V0 = 4 * 4 * 5;
  for (const kernel of ['occt', 'krn']) {
    for (const [type, props] of [['lpattern', { dir: { kind: 'world', axis: 'x' }, count: 5, spacing: 20 }], ['cpattern', { axis: { kind: 'world', axis: 'z' }, count: 5, angle: 360 }]]) {
      const { part, p, small } = two(type, props);
      const plain = P.toJSON(part);
      const a = await exact(kernel, part);
      ok(!a.bad.length && a.bodies.length === 6, `${kernel} ${type}: 6 bodies ${a.bad}`);
      p.sizeStep = 10;
      const b = await exact(kernel, part);
      const copies = b.bodies.filter((x) => x.id.startsWith(small.id + '@'));
      ok(!b.bad.length && copies.length === 4 && copies.every((x) => near(x.v, V0 * 1.331 ** +x.id.split('#')[1], 1e-6)), `${kernel} ${type}: volumes ${copies.map((x) => x.v.toFixed(3))} ${b.bad}`);
      const same = copies.every((x) => { const o = a.bodies.find((y) => y.id === x.id); return o && o.c.every((v, k) => Math.abs(v - x.c[k]) < 1e-3); });
      ok(same, `${kernel} ${type}: each copy keeps its own box middle`);
      ok(JSON.parse(P.toJSON(part)).version === 192 && P.readPart(P.toJSON(part)).features.at(-1).sizeStep === 10, `${kernel} ${type}: saved with the newer version`);
      p.skip = [2];
      const seq = part.seq;
      const co = P.addFeature(part, 'combine', { op: 'join', target: `${small.id}@${p.id}#1`, tools: [`${small.id}@${p.id}#3`] });
      const c = await exact(kernel, part);
      const joined = c.bodies.find((x) => x.id === `${small.id}@${p.id}#1`);
      ok(!c.bad.length && c.bodies.length === 4 && joined && near(joined.v, V0 * (1.331 + 1.331 ** 3), 1e-6), `${kernel} ${type}: skip, then Combine joins two scaled copies: ${c.bodies.map((x) => x.id + ' ' + x.v.toFixed(2))} ${c.bad}`);
      part.features.splice(part.features.indexOf(co), 1); part.seq = seq;
      delete p.skip; p.sizeStep = -50; p.count = 9;
      const d = await exact(kernel, part);
      ok(d.bad.some((x) => /hundredth/.test(x)), `${kernel} ${type}: too small is said on the step: ${d.bad}`);
      delete p.sizeStep; p.count = 5;
      ok(P.toJSON(part) === plain, `${kernel} ${type}: at 0 byte for byte as before`);
    }
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
