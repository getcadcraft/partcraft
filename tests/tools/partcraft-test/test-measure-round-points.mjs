#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-measure-round-points.mjs — MW.1252: nearest, center and farthest of two round things (measure.js roundPair) and how
 * far points lie inside or outside a body (measure-points.js). Every number is worked out by hand. Mesh kernel and
 * OpenCascade in Node.
 *   node tools/partcraft-test/test-measure-round-points.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, t = 1e-9) => Math.abs(a - b) <= t;

const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), B = await import(DEV + 'brep.js'), K = await import(DEV + 'kernel.js');
const I = await import(DEV + 'i18n.js');
I.init({ strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const ME = await import(DEV + 'measure.js'), MP = await import(DEV + 'measure-points.js'), PM = await import(DEV + 'params-measure.js'), PR = await import(DEV + 'params.js');
const BS = await import(DEV + 'body-shells.js');
await import(DEV + 'shape.js');
const { default: occtInit } = await import(path.join(REPO, 'public_html/assets/vendor/replicad-opencascadejs/current/replicad_single.js'));
const oc = await occtInit({ print: () => {}, printErr: () => {} });
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const top = { kind: 'base', name: 'top' };
const make = (depth, draw, plane = top) => {
  const part = P.newPart('T'), sk = S.newSketch(); draw(sk);
  const s = P.addFeature(part, 'sketch', { plane, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth });
  return part;
};
const both = (part) => [['exact', B.regenerateBrep(part, oc)], ['mesh', K.regenerate(part, M)]];

// ---------------------------------------------------------------- the five cases, on made-up facts
const wall = (x, z, r, p) => ({ kind: 'face', r, axisLine: { o: [x, 0, z], d: [0, 1, 0] }, p: p || [x + r, 2, z] });
const res = (a, b) => ME.roundPair(a, b);
const three = (r) => [r.round.nearest, r.round.centre, r.round.farthest];
const is = (got, want, msg) => ok(got.every((v, i) => near(v, want[i], 1e-9)), `${msg}: ${got.join(', ')} (${want.join(', ')})`);
is(three(res(wall(0, 0, 5), wall(40, 0, 5))), [30, 40, 50], 'apart');
is(three(res(wall(0, 0, 5), wall(8, 0, 3))), [0, 8, 16], 'touching from outside');
is(three(res(wall(0, 0, 5), wall(6, 0, 3))), [0, 6, 14], 'crossing');
is(three(res(wall(0, 0, 10), wall(3, 0, 2))), [5, 3, 15], 'the second inside the first');
is(three(res(wall(3, 0, 2), wall(0, 0, 10))), [5, 3, 15], 'the first inside the second');
is(three(res(wall(0, 0, 10), wall(8, 0, 2))), [0, 8, 20], 'touching from inside');
is(three(res(wall(0, 0, 10), wall(0, 0, 4))), [6, 0, 14], 'one center');
for (const [a, b] of [[wall(0, 0, 10), wall(3, 0, 2)], [wall(3, 0, 2), wall(0, 0, 10)], [wall(0, 0, 10), wall(0, 0, 4)], [wall(0, 0, 5), wall(6, 0, 3)], [wall(0, 0, 5), wall(40, 0, 7)]]) {
  const r = res(a, b).round;
  for (const k of ME.MAINS) {
    const [p, q] = r.p[k];
    ok(near(Math.hypot(...p.map((v, i) => v - q[i])), r[k], 1e-9), `the line of ${k} is as long as its figure (${r[k]})`);
  }
  ok(r.p.nearest.every((p, n) => near(Math.hypot(p[0] - [a, b][n].axisLine.o[0], p[2]), [a, b][n].r, 1e-9)), 'the nearest points lie on the circles');
  ok(r.p.centre.every((p) => near(p[1], a.p[1])), 'drawn at the height clicked first');
}
ok(res(wall(0, 0, 5), { r: 5, axisLine: { o: [20, 0, 0], d: [1, 0, 0] }, p: [20, 0, 5] }).skew === true, 'axes that are not parallel');
ok(res(wall(0, 0, 5), { kind: 'face', type: 'plane', n: [0, 1, 0] }) === null, 'a flat face is not round');
// two cylinders seen from the side: axes along X, offset in Y and Z
const side = (y, z, r) => ({ r, axisLine: { o: [7, y, z], d: [1, 0, 0] }, p: [9, y + r, z] });
is(three(res(side(0, 0, 4), { r: 6, axisLine: { o: [-30, 30, 40], d: [-1, 0, 0] }, p: [0, 0, 0] })), [40, 50, 60], 'parallel cylinders from the side (opposite axis directions)');

// ---------------------------------------------------------------- a plate with two holes of 10, centers 40 apart, on both kernels
const plate = make(5, (sk) => { S.addRect(sk, [0, 0], [80, 30]); S.addCircle(sk, [20, 15], 5); S.addCircle(sk, [60, 15], 5); });
const walls = (r) => r.faces.map((f, i) => ({ f, i })).filter((x) => x.f.type === 'cylinder').map((x) => x.i);
const pickWall = (r, i) => ({ kind: 'face', index: i, matrix: null, local: r.faces[i].at, target: { build: r } });
for (const [name, r] of both(plate)) {
  const [a, b] = walls(r).map((i) => pickWall(r, i));
  const out = ME.pair({ ...a, geometry: ME.geometryOf(r, a) }, { ...b, geometry: ME.geometryOf(r, b) }, ME.info(r, a), ME.info(r, b));
  ok(out.round, `${name}: two hole walls are round`);
  is(three(out), [30, 40, 50], `${name}: walls`);
  const rows = ME.pairRows(out, null).map((x) => x.join(' '));
  const at = (w) => rows.findIndex((x) => x.startsWith(w));
  ok(rows.includes('Nearest 30 mm') && rows.includes('Center to center 40 mm') && rows.includes('Farthest 50 mm') && rows.includes('Axis to axis 40 mm') && at('Nearest') < at('Center to') && at('Axis to') < at('Farthest'), `${name}: rows ${rows.join(' | ')}`);
  const spot = (pk) => ({ kind: 'point', spot: true, index: pk.index, p: pk.local, matrix: null, local: pk.local, target: pk.target });
  const clicked = ME.pair(spot(a), spot(b), ME.info(r, spot(a)), ME.info(r, spot(b))), said = ME.pairRows(clicked, null).map((x) => x[0]);
  ok(clicked.round && said.includes('Between the picked spots') && !said.includes('Minimum distance'), `${name}: two clicked walls name the spot row (${said.join(' | ')})`);
  const inch = ME.pairRows(out, { unit: 'in' }).map((x) => x.join(' '));
  ok(inch.includes('Nearest 1.1811 in') && inch.includes('Farthest 1.9685 in'), `${name}: inches ${inch.join(' | ')}`);
  ok(ME.mainOf(out, 'centre').distance === 40 || near(ME.mainOf(out, 'centre').distance, 40), `${name}: main center`);
  // an assembly: the second wall of a part placed 10 further along X
  const M10 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 0, 0, 1];
  const b2 = { ...b, matrix: M10 };
  const moved = ME.roundPair(ME.info(r, a), ME.info(r, b2));
  ok(near(moved.round.centre, Math.abs(ME.info(r, b2).axisLine.o[0] - ME.info(r, a).axisLine.o[0])), `${name}: a placed part is measured where it stands (${moved.round.centre})`);
  // keeping: no main = as before; center and farthest are kept and follow the part
  const plain = await PM.offers(r, [a, b]);
  ok(plain.list[0].kind === 'distance' && !('main' in plain.list[0]) && near(plain.list[0].value, 30, 0.05), `${name}: kept without a main reads ${plain.list[0].value}`);
  for (const [main, want] of [['centre', 40], ['farthest', 50]]) {
    const o = await PM.offers(r, [a, b], null, main), m = o.list[0];
    ok(m.main === main && near(m.value, want, 1e-6), `${name}: keep ${main} = ${m.value}`);
    const clean = PR.cleanMeasure(m);
    ok(clean.main === main && near(await PM.valueOf(r, clean), want, 1e-6), `${name}: ${main} survives the file and measures again`);
    const wider = make(5, (sk) => { S.addRect(sk, [0, 0], [80, 30]); S.addCircle(sk, [20, 15], 5); S.addCircle(sk, [65, 15], 5); });
    const r2 = name === 'exact' ? B.regenerateBrep(wider, oc) : K.regenerate(wider, M);
    ok(near(await PM.valueOf(r2, clean), want + 5, 1e-6), `${name}: ${main} follows the part`);
  }
  const old = PR.cleanMeasure({ kind: 'distance', a: plain.list[0].a, b: plain.list[0].b });
  ok(!('main' in old) && near(await PM.valueOf(r, old), plain.list[0].value), `${name}: an old kept measurement keeps its value`);
  ok(!('main' in PR.cleanMeasure({ ...old, main: 'bogus' })), 'a bad main is dropped');
  const part = JSON.parse(P.toJSON(Object.assign(make(5, (sk) => S.addRect(sk, [0, 0], [5, 5])), { params: { vars: [{ name: 'd', expr: '40', from: { kind: 'measured' }, measure: { ...old, main: 'centre' } }], links: [] } })));
  ok(part.version === 167 && part.params.vars[0].measure.main === 'centre', `the file says version ${part.version}`);
}
// rim circles picked as edges (exact only)
{
  const r = B.regenerateBrep(plate, oc), y = r.stats.bbox.max[1];
  const rims = r.edges.map((e, i) => ({ e, i })).filter((x) => x.e.type === 'circle' && near(x.e.at[1], y, 1e-6));
  const picks = rims.map((x) => ({ kind: 'edge', index: x.i, matrix: null, at: x.e.at, local: x.e.at, target: { build: r } }));
  const out = ME.pair({ ...picks[0], geometry: ME.geometryOf(r, picks[0]) }, { ...picks[1], geometry: ME.geometryOf(r, picks[1]) }, ME.info(r, picks[0]), ME.info(r, picks[1]));
  is(three(out), [30, 40, 50], 'rim circles');
  ok(ME.pairRows(out).filter((x) => x[0] === 'Center to center').length === 1, 'one center to center row');
}

// ---------------------------------------------------------------- points against a body: a 40 × 30 × 20 block
const block = make(20, (sk) => S.addRect(sk, [0, -15], [40, 15]));
for (const [name, r] of both(block)) {
  const lo = r.stats.bbox.min, hi = r.stats.bbox.max;
  const mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const pts = [[mid[0], hi[1] - 8, mid[2]], [hi[0] + 12.5, mid[1], mid[2]], [hi[0], mid[1], mid[2]], [hi[0] + 3, hi[1] + 4, mid[2]]];
  const got = MP.signedDistances(r, pts);
  ok(got.map((x) => x.d.toFixed(3)).join() === '-8.000,12.500,0.000,5.000', `${name}: block ${got.map((x) => x.d.toFixed(3))}`);
  ok(got[0].inside && !got[1].inside && !got[2].inside && got.every((x) => !x.approximate), `${name}: sides, not approximate`);
  ok(near(got[0].near[1], hi[1], 1e-4) && near(got[3].near[0], hi[0], 1e-4) && near(got[3].near[1], hi[1], 1e-4), `${name}: nearest points`);
  ok(MP.signedDistances(r, [mid], { matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 100, 0, 0, 1] })[0].d > 0, `${name}: a placed block`);
  // thousands of points, counted against the box by hand
  const many = Array.from({ length: 5000 }, (_, i) => [lo[0] - 5 + ((i * 37) % 101) / 101 * 50, lo[1] - 5 + ((i * 53) % 97) / 97 * 30, lo[2] - 5 + ((i * 71) % 89) / 89 * 40]);
  const t0 = Date.now(), all = MP.signedDistances(r, many), ms = Date.now() - t0;
  const want = (p) => { const inside = p.every((v, a) => v > lo[a] && v < hi[a]); return inside ? -Math.min(...p.map((v, a) => Math.min(v - lo[a], hi[a] - v))) : Math.hypot(...p.map((v, a) => Math.max(0, lo[a] - v, v - hi[a]))); };
  const bad = all.filter((x, i) => !near(x.d, want(many[i]), 1e-4)).length;
  ok(bad === 0, `${name}: 5,000 points agree with the box (${bad} differ, ${ms} ms)`);
  let code = '';
  try { MP.signedDistances(r, [...many, mid]); } catch (e) { code = e.code; }
  ok(code === 'many', `${name}: 5,001 points are refused`);
  // an open body: the same triangles without one side
  try { code = ''; MP.signedDistances(r, [mid], { tris: Array.from({ length: r.mesh.indices.length / 3 - 1 }, (_, t) => t) }); } catch (e) { code = e.code; ok(/not closed/.test(e.message), 'the refusal says why: ' + e.message); }
  ok(code === 'open', `${name}: an open body is refused`);
}
// a ball: approximate on facets; an exact distance replaces them and keeps the sign, next to the surface too
{
  const part = P.newPart('T');
  P.addFeature(part, 'shape', { kind: 'sphere', diameter: 20 });
  for (const [name, r] of [['mesh', K.regenerate(part, M)]]) {
    const c = [0, 1, 2].map((a) => (r.stats.bbox.min[a] + r.stats.bbox.max[a]) / 2);
    const got = MP.signedDistances(r, [c, [c[0] + 25, c[1], c[2]]]);
    ok(near(got[0].d, -10, 0.1) && near(got[1].d, 15, 0.1) && got.every((x) => x.approximate), `${name}: ball ${got.map((x) => x.d.toFixed(3))}, approximate`);
    const u = [0.6, 0.48, 0.64];
    for (const off of [-0.001, 0.001]) {
      const p = c.map((v, a) => v + u[a] * (10 + off));
      const x = MP.signedDistances(r, [p], { exact: [{ distance: Math.abs(off), p: c.map((v, a) => v + u[a] * 10) }] })[0];
      ok(near(x.d, off, 1e-9) && !x.approximate, `${name}: 0.001 ${off < 0 ? 'inside' : 'outside'} the ball keeps its side (${x.d})`);
    }
  }
}
// a block with a hole through it: a point in the hole is outside
for (const [name, r] of both(make(20, (sk) => { S.addRect(sk, [0, 0], [40, 30]); S.addCircle(sk, [20, 15], 5); }))) {
  const lo = r.stats.bbox.min, hi = r.stats.bbox.max;
  const c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const got = MP.signedDistances(r, [c, [c[0] + 8, c[1], c[2]]]);
  ok(!got[0].inside && near(got[0].d, 5, 0.05) && got[1].inside && near(got[1].d, -3, 0.05), `${name}: in the hole outside (${got.map((x) => x.d.toFixed(3))})`);
  ok(BS.listBodies(make(20, () => {}), r).length === 1, `${name}: one body listed`);
}
// ---------------------------------------------------------------- the exact worker's op (OpenCascade)
{
  const MB = await import(DEV + 'measure-brep.js');
  const part = make(20, (sk) => { S.addRect(sk, [0, 0], [40, 30]); S.addCircle(sk, [20, 15], 5); }), r = B.regenerateBrep(part, oc);
  const lo = r.stats.bbox.min, hi = r.stats.bbox.max, c = [0, 1, 2].map((a) => (lo[a] + hi[a]) / 2);
  const pts = [c, [c[0] + 8, c[1], c[2]], [hi[0] + 12.5, c[1], c[2]]];
  const exact = MB.pointDistances(oc, { part, faces: MP.facesOf(r, null), points: pts });
  ok(exact.map((x) => x.distance.toFixed(6)).join() === '5.000000,3.000000,12.500000', 'exact distances to the surface, also from inside: ' + exact.map((x) => x.distance));
  const got = MP.signedDistances(r, pts, { exact });
  ok(got.map((x) => x.d.toFixed(6)).join() === '5.000000,-3.000000,12.500000' && got.every((x) => !x.approximate), 'signed by the mesh: ' + got.map((x) => x.d));
  MB.clearCache();
}

// ---------------------------------------------------------------- the assistant's measure tool
{
  const LOOK = await import(DEV + 'look-tools.js'), def = LOOK.LOOK_TOOL_DEFS.find((d) => d.name === 'measure');
  const part = make(20, (sk) => S.addRect(sk, [0, -15], [40, 15])), r = K.regenerate(part, M);
  const ctx = { regen: () => r, part: () => part, built: async () => {} };
  const out = await def.exec(ctx, { points: [[20, 12, 0], [52.5, 10, 0], [40, 5, 0]] });
  ok(out.points.map((p) => p.distance + ' ' + p.where).join() === '-8 inside,12.5 outside,0 surface' && out.body.id, 'measure with points: ' + JSON.stringify(out));
  let said = '';
  try { await def.exec(ctx, { points: [[0, 0, 0]], body: 'nothing' }); } catch (e) { said = e.message; }
  ok(/body: give one of/.test(said), 'an unknown body is refused: ' + said);
  try { said = ''; await def.exec(ctx, {}); } catch (e) { said = e.message; }
  ok(/Give a/.test(said), 'neither a nor points is refused');
}
console.log(`test-measure-round-points: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
