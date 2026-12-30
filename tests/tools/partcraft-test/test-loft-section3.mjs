#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-loft-section3.mjs — MW.1716: a flat closed loop of a 3D sketch as a loft section: the helper (loft-section3.js), the
 * reader, the file version and the built solid on the Exact Solids engine.
 *   node tools/partcraft-test/test-loft-section3.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;

await import('./fixtures.mjs');
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const S3 = await import(DEV + 'sketch3d.js'), L = await import(DEV + 'loft-section3.js'), V = await import(DEV + 'vec.js');
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); await e.ready(); return e; } };

let pass = 0, failed = 0;
const ok = (c, m) => { if (c) pass++; else { failed++; console.log('FAIL ' + m); } };
const PI = Math.PI;

// ---------------------------------------------------------------- 3D sketches
const pts = (sk, list) => list.map((p) => S3.addPoint(sk, p));
function square(sk, a, z, lift = 0) {
  const p = pts(sk, [[-a / 2, -a / 2, z], [a / 2, -a / 2, z], [a / 2, a / 2, z + lift], [-a / 2, a / 2, z]]);
  return [0, 1, 2, 3].map((i) => S3.addLine(sk, p[i], p[(i + 1) % 4]));
}
const tilt = 15 * PI / 180;
function tiltedCircle(sk, r, z) { const [c] = pts(sk, [[0, 0, z]]); return S3.addCircle(sk, c, r, [Math.sin(tilt), 0, Math.cos(tilt)]); }
function middle(sk, z) { const [a, b] = pts(sk, [[0, 0, 0], [0, 0, z]]); return S3.addLine(sk, a, b); }
/** A square with rounded corners: four lines and four quarter arcs; side a, corner radius r, at height z. */
function rounded(sk, a, r, z) {
  const h = a / 2, k = h - r;
  const p = pts(sk, [[-k, -h, z], [k, -h, z], [h, -k, z], [h, k, z], [k, h, z], [-k, h, z], [-h, k, z], [-h, -k, z]]);
  const c = pts(sk, [[k, -k, z], [k, k, z], [-k, k, z], [-k, -k, z]]);
  const lines = [0, 2, 4, 6].map((i) => S3.addLine(sk, p[i], p[i + 1]));
  const arcs = [[0, 1, 2], [1, 3, 4], [2, 5, 6], [3, 7, 0]].map(([ci, i, j]) => S3.addArc(sk, c[ci], p[i], p[j], [0, 0, 1]));
  return [...lines, ...arcs];
}
function blob(sk, r, z) { return S3.addSpline(sk, pts(sk, [0, 1, 2, 3, 4, 5].map((i) => [r * Math.cos(i * PI / 3), r * Math.sin(i * PI / 3), z])), { closed: true }); }

// ---------------------------------------------------------------- the helper
{
  const sk = S3.newSketch3d(), sq = square(sk, 40, 0), ci = tiltedCircle(sk, 10, 40), ln = middle(sk, 40);
  const a = L.sectionOf3(sk, sq);
  ok(a.frame && a.flatness === 0 && a.sk.entities.filter((e) => e.type === 'line').length === 4, 'square: a flat frame with four lines ' + JSON.stringify(a.refusal));
  ok(Math.abs(Math.abs(a.frame.n[2]) - 1) < 1e-12 && a.frame.n[2] > 0, 'normal +Z');
  const b = L.sectionOf3(sk, [ci]);
  ok(b.frame && Math.abs(V.dot(b.frame.n, [Math.sin(tilt), 0, Math.cos(tilt)])) > 1 - 1e-12 && b.sk.entities.some((e) => e.type === 'circle' && e.r === 10), 'tilted circle');
  ok(L.sectionOf3(sk, [ci], { toward: [0, 0, -1] }).frame.n[2] < 0, 'the normal follows the neighbor');
  ok(L.sectionOf3(sk).refusal?.code === 'loops' || L.sectionOf3(sk).refusal?.code === 'open', 'the whole sketch is not one loop ' + JSON.stringify(L.sectionOf3(sk).refusal));
  ok(L.sectionOf3(sk, [ln]).refusal?.code === 'open', 'a line is open');
  const gap = L.sectionOf3(sk, sq.slice(0, 3)).refusal;
  ok(gap?.code === 'open' && gap.vars.a.includes('-20') && gap.vars.b.includes('-20'), 'open loop names the two loose ends ' + JSON.stringify(gap));
  ok(L.sectionOf3(sk, ['L99']).refusal?.code === 'gone', 'gone curve');
  ok(L.loopAround(sk, sq[2]).length === 4 && L.loopAround(sk, ci).length === 1 && L.loopAround(sk, ln) === null, 'loop around a picked curve');
  ok(L.flatLoop(sk) === null, 'flatLoop: not one loop');
}
{
  const sk = S3.newSketch3d(), sq = square(sk, 40, 0, 2), r = L.sectionOf3(sk, sq).refusal;
  ok(r?.code === 'flat' && r.vars.d === 2, 'a corner lifted by 2 says 2 ' + JSON.stringify(r));
}
{
  const sk = S3.newSketch3d(), p = pts(sk, [[0, 0, 0], [10, 10, 0], [10, 0, 0], [0, 10, 0]]);
  [0, 1, 2, 3].forEach((i) => S3.addLine(sk, p[i], p[(i + 1) % 4]));
  ok(L.sectionOf3(sk).refusal?.code === 'cross', 'a bow tie crosses itself ' + JSON.stringify(L.sectionOf3(sk).refusal));
}
{
  const sk = S3.newSketch3d();
  square(sk, 10, 0); const [a] = pts(sk, [[30, 0, 0]]); S3.addLine(sk, sk.points[1].id, a);
  ok(L.sectionOf3(sk).refusal?.code === 'branch', 'branch ' + JSON.stringify(L.sectionOf3(sk).refusal));
}
{
  // round trip: the plane sketch holds the same curves in space
  const sk = S3.newSketch3d(), ids = rounded(sk, 30, 5, 7), r = L.sectionOf3(sk);
  ok(!r.refusal && r.ids.length === 8, 'rounded square ' + JSON.stringify(r.refusal));
  const back = (id) => { const p = S.pointXY(r.sk, id); return V.toWorld(r.frame, p[0], p[1]); };
  let worst = 0;
  for (const e of r.sk.entities.filter((x) => x.type === 'arc')) {
    const a3 = sk.arcs.find((x) => x.id === e.id), at = (id) => S3.xyz(S3.byId(sk, id));
    worst = Math.max(worst, V.len(V.sub(back(e.c), at(a3.c))));
    const ends = [at(a3.a), at(a3.b)];
    for (const q of [back(e.s), back(e.e)]) worst = Math.max(worst, Math.min(...ends.map((x) => V.len(V.sub(q, x)))));
    const g = S.arcAngles(r.sk, e);
    ok(Math.abs(g.r - 5) < 1e-12 && Math.abs(g.sweep - PI / 2) < 1e-9, `arc ${e.id} radius ${g.r} sweep ${g.sweep}`);
  }
  ok(worst < 1e-9, 'arc centers and ends ' + worst);
  const b = S3.newSketch3d(), s = blob(b, 12, 3), q = L.sectionOf3(b);
  ok(!q.refusal && q.ids[0] === s && q.sk.entities.some((e) => e.type === 'spline' && e.closed && e.kind === 'control'), 'closed spline ' + JSON.stringify(q.refusal));
  const flat = S.splineCurve(q.sk, q.sk.entities.find((e) => e.type === 'spline')), c3 = S3.splineCurve(b, b.splines[0]);
  const onFlat = V.toWorld(q.frame, ...flat.poles[0]);
  ok(V.len(V.sub(onFlat, S3.xyz(b.points[0]))) < 1e-9 && c3.cvs.length >= 6, 'the control points come back');
}

// ---------------------------------------------------------------- built parts
const sk3Feature = (part, sk) => P.addFeature(part, 'sketch3d', { sketch3d: sk }).id;
async function run(label, make) {
  const part = P.newPart('Section3');
  const more = make(part);
  const f = P.addFeature(part, 'loft', { ruled: false, op: 'add', ...more });
  let r;
  try { r = await buildExact(part, K, { checkpoints: false }); }
  catch (e) { console.log(label, 'threw', e.stack); failed++; return null; }
  const res = r.results.get(f.id);
  console.log(label, res?.status, res?.message || '', 'V=', r.stats?.volume, 'faces', r.faces?.length);
  return { r, f, res, part, V: r.stats?.volume };
}
const main = (p, lift = 0) => { const sk = S3.newSketch3d(); const sq = square(sk, 40, 0, lift), ci = tiltedCircle(sk, 10, 40), ln = middle(sk, 40); return { id: sk3Feature(p, sk), sq, ci, ln }; };
let x = await run('square to tilted circle', (p) => { const m = main(p); return { sections: [{ sketch: m.id, entities: m.sq }, { sketch: m.id, entities: [m.ci] }] }; });
ok(x?.res.status === 'ok' && x.V > PI * 100 * 40 && x.V < 1600 * 40, 'volume between the two prisms ' + x?.V);
ok(x && P.fileVersion(x.part) === 249 || x && P.fileVersion(x.part) > 248, 'version ' + (x && P.fileVersion(x.part)));
if (x) {
  const back = P.readPart(JSON.parse(JSON.stringify(P.toJSON(x.part))));
  const loft = (back.part || back).features.find((f) => f.type === 'loft');
  ok(loft.sections[0].entities.length === 4 && loft.sections[1].entities[0] === 'O1', 'reader keeps the curve ids ' + JSON.stringify(loft.sections));
}
let y = await run('with the centerline from the same sketch', (p) => { const m = main(p); return { sections: [{ sketch: m.id, entities: m.sq }, { sketch: m.id, entities: [m.ci] }], centerline: [{ sketch: m.id, entities: [m.ln] }] }; });
ok(y?.res.status === 'ok' && y.V > PI * 100 * 40 && y.V < 1600 * 40, 'centerline builds ' + y?.V);
let z = await run('a curve as section and centerline', (p) => { const m = main(p); return { sections: [{ sketch: m.id, entities: m.sq }, { sketch: m.id, entities: [m.ci] }], centerline: [{ sketch: m.id }] }; });
ok(z?.res.status !== 'ok' && /both a section/.test(z?.res.message), 'overlap refused');
let w = await run('out of flat', (p) => { const m = main(p, 2); return { sections: [{ sketch: m.id, entities: m.sq }, { sketch: m.id, entities: [m.ci] }] }; });
ok(w?.res.status !== 'ok' && /not flat.*2 mm/.test(w?.res.message), 'says 2 mm: ' + w?.res.message);
let o = await run('open', (p) => { const m = main(p); return { sections: [{ sketch: m.id, entities: m.sq.slice(0, 3) }, { sketch: m.id, entities: [m.ci] }] }; });
ok(o?.res.status !== 'ok' && /open between/.test(o?.res.message), 'open refused: ' + o?.res.message);
let two = await run('rounded square to closed spline, whole sketches', (p) => {
  const a = S3.newSketch3d(); rounded(a, 30, 5, 0); const b = S3.newSketch3d(); blob(b, 8, 25);
  return { sections: [{ sketch: sk3Feature(p, a) }, { sketch: sk3Feature(p, b) }] };
});
ok(two?.res.status === 'ok' && two.V > 0, 'arcs and a closed spline build ' + two?.res.message);
let two2 = await run('closed spline first, then rounded square', (p) => {
  const a = S3.newSketch3d(); rounded(a, 30, 5, 25); const b = S3.newSketch3d(); blob(b, 8, 0);
  return { sections: [{ sketch: sk3Feature(p, b) }, { sketch: sk3Feature(p, a) }] };
});
ok(two2?.res.status === 'ok' && two && Math.abs(two2.V - two.V) < 0.05 * two.V, 'the other way up, the same volume ' + two2?.V);
let mix = await run('a drawn sketch, a 3D loop and a point', (p) => {
  const s = S.newSketch(); S.addRect(s, [-10, -10], [10, 10]);
  const base = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }).id;
  const a = S3.newSketch3d(); square(a, 30, 20);
  const id = sk3Feature(p, a);
  const q = P.addFeature(p, 'point', { mode: 'xyz', p: [0, 0, 45] });
  return { sections: [{ sketch: base }, { sketch: id }, { point: q ? { kind: 'ref', feature: q.id } : null }] };
});
ok(mix?.res.status === 'ok' && mix.V > 0, 'mixed sections ' + mix?.res.message);
const rails = await run('a loop with tangent start', (p) => { const m = main(p); return { sections: [{ sketch: m.id, entities: m.sq }, { sketch: m.id, entities: [m.ci] }], startCond: { kind: 'square', strength: 1 } }; });
ok(rails?.res.status === 'ok', 'end condition ' + rails?.res.message);
let ring = await run('a spline with an end condition', (p) => {
  const a = S3.newSketch3d(); blob(a, 12, 0); const b = S3.newSketch3d(); blob(b, 8, 25);
  return { sections: [{ sketch: sk3Feature(p, a) }, { sketch: sk3Feature(p, b) }], startCond: { kind: 'square', strength: 1 } };
});
ok(ring?.res.status === 'ok' && ring.V > 0, 'spline loft, square start ' + ring?.res.message);
// arcs stay exact: two congruent rounded squares make a prism of exactly area × height (30² − (4 − π)·5², times 20)
let prism = await run('rounded prism', (p) => {
  const a = S3.newSketch3d(); rounded(a, 30, 5, 0); const b = S3.newSketch3d(); rounded(b, 30, 5, 20);
  return { ruled: true, sections: [{ sketch: sk3Feature(p, a) }, { sketch: sk3Feature(p, b) }] };
});
const want = (900 - (4 - PI) * 25) * 20;
ok(prism?.res.status === 'ok' && Math.abs(prism.V - want) < 1e-7 * want, `prism volume ${prism?.V} wanted ${want}`);
// guide rails in the same 3D sketch as the sections: two squares and a bowed spline through one corner of each
let railed = await run('a guide rail from the same sketch', (p) => {
  const sk = S3.newSketch3d(), a = square(sk, 40, 0), b = square(sk, 20, 30);
  const s = S3.addSpline(sk, pts(sk, [[20, 20, 0], [20, 20, 15], [10, 10, 30]]));
  const id = sk3Feature(p, sk);
  return { sections: [{ sketch: id, entities: a }, { sketch: id, entities: b }], rails: [{ sketch: id }] };
});
ok(railed?.res.status === 'ok' && railed.V > 28000 * 0.9, 'rail builds ' + railed?.res.message + ' ' + railed?.V);
let straightV = await run('the same without the rail', (p) => { const sk = S3.newSketch3d(), a = square(sk, 40, 0), b = square(sk, 20, 30), id = sk3Feature(p, sk); return { sections: [{ sketch: id, entities: a }, { sketch: id, entities: b }] }; });
ok(straightV && railed && Math.abs(straightV.V - railed.V) > 100, 'the rail bows the side ' + straightV?.V);
// a part with no such section keeps its version
{
  const part = P.newPart('plain'), s = S.newSketch(); S.addCircle(s, [0, 0], 5);
  P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s });
  ok(P.fileVersion(part) === 2, 'plain part version ' + P.fileVersion(part));
}

// MW.1770: a matching point on a 3D sketch's loop
{
  const m1 = await run('square to circle with a line', (p) => { const m = main(p); return { sections: [{ sketch: m.id, entities: m.sq }, { sketch: m.id, entities: [m.ci] }], match: [[{ corner: 1 }, { side: 0, t: 0.3 }]] }; });
  ok(m1?.res.status === 'ok' && m1.V > PI * 100 * 40 && m1.V < 1600 * 40, 'MW.1770 3D sections with a line: ' + m1?.res.message + ' ' + m1?.V);
}
console.log(`${pass} ok, ${failed} failed`);
process.exit(failed ? 1 : 0);
