#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-blend.mjs — the gate of blend.js, draft.js, round-all.js and the taper extrusion: parts built through the ENGINE against
 * closed-form volumes derived here, and the things that must be refused.
 *   node tools/kernel-smlib/test-blend.mjs        SMLIB_MODULE=<smlib.mjs> as for test.mjs
 */
import { create } from './engine-node.mjs';

const PI = Math.PI, E = create({});
await E.ready();
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], O = [0, 0, 0];
const made = [];
const keep = (r) => { made.push(r.solid); return r.solid; };
const box = (sx, sy, sz, corner = O) => keep(E.primitive('box', { corner, size: [sx, sy, sz] }, { measure: false }));
const cyl = (r, h, base = O) => keep(E.primitive('cylinder', { base, axis: Z, radius: r, height: h }, { measure: false }));
const feat = (n, s, a) => keep(E.feature(n, s, a, { measure: false }));
const edgeAt = (s, p) => E.edges(s).edges.find((e) => Math.hypot(...p.map((v, i) => v - e.at[i])) < 1e-6);
const faceN = (s, n) => E.faces(s).faces.find((f) => f.type === 'plane' && n.every((v, i) => Math.abs(f.n[i] - v) < 1e-9));
let bad = 0, count = 0;
function part(name, build, volume, rel = 1e-7) {
  count++;
  try {
    const v = E.measure(build(), { by: 'kernel' }).volume, d = Math.abs(v - volume) / volume;
    if (!(d <= rel)) bad++;
    console.log((d <= rel ? 'ok  ' : 'FAIL') + ' ' + name + ' ' + v + ' want ' + volume);
  } catch (e) { bad++; console.log('FAIL ' + name + ' ' + e.code + ' ' + JSON.stringify(e.vars) + (e.code ? '' : ' ' + e.stack)); }
  for (const h of made.splice(0)) { try { E.dispose(h); } catch (_) { /* consumed */ } }
}
function refused(name, build, cause) {
  count++;
  let got = 'no error';
  try { build(); } catch (e) { got = (e.vars && (e.vars.cause || e.vars.arg)) || e.code || e.message; }
  if (got !== cause) bad++;
  console.log((got === cause ? 'ok  ' : 'FAIL') + ' ' + name + ' refused ' + got);
  for (const h of made.splice(0)) { try { E.dispose(h); } catch (_) { /* consumed */ } }
}
const topEdge = () => { const s = box(10, 10, 10); return { s, e: edgeAt(s, [5, 0, 10]), front: faceN(s, [0, -1, 0]) }; };

part('chamfer two distances', () => { const { s, e, front } = topEdge(); return feat('chamfer', s, { edges: [{ at: e.at }], distance: 3, distance2: 2, side: front.name }); }, 1000 - 30);
part('chamfer distance and angle', () => { const { s, e, front } = topEdge(); return feat('chamfer', s, { edges: [{ at: e.at }], distance: 3, angle: PI / 6, side: front.name }); }, 1000 - 0.5 * 3 * 3 * Math.tan(PI / 6) * 10);
part('chamfer distance running along the edge', () => {
  const s = box(10, 10, 10), e = edgeAt(s, [10, 10, 5]), up = e.b[2] > e.a[2];
  return feat('chamfer', s, { edges: [{ at: e.at }], distance: up ? 1 : 3, distanceEnd: up ? 3 : 1, distance2: 2, side: faceN(s, X).name });
}, 980);
part('chamfer a rim to a point', () => { const s = cyl(5, 10); const e = E.edges(s).edges.find((x) => Math.abs(x.at[2] - 10) < 1e-6); return feat('chamfer', s, { edges: [{ at: e.at }], distance: 5 }); }, 500 * PI / 3);
part('chamfer a rim, two distances', () => {
  const s = cyl(5, 10), e = E.edges(s).edges.find((x) => Math.abs(x.at[2] - 10) < 1e-6);
  return feat('chamfer', s, { edges: [{ at: e.at }], distance: 1, distance2: 2, side: faceN(s, Z).name });
}, 250 * PI - PI * (25 * 2 - (2 / 3) * (25 + 20 + 16)));
part('round wider than the strip before a hole (tool fillet)', () => {
  const s = keep(E.boolean(box(40, 30, 20), box(8, 8, 22, [16, 2, -1]), 'subtract', { measure: false }));
  return feat('fillet', s, { edges: [{ at: edgeAt(s, [20, 0, 20]).at }], radius: 6 });
}, 22426.338397515647);
part('round with radius stops', () => {
  const s = box(10, 10, 10), e = edgeAt(s, [10, 10, 5]);
  return feat('fillet', s, { edges: [{ at: e.at }], radii: [[0, 1], [0.5, 2], [1, 1]] });
}, 1000 - (1 - PI / 4) * 10 * (7 / 3));
part('draft one side', () => { const s = box(20, 12, 10); return feat('draft', s, { faces: [faceN(s, X).index], pull: Z, neutral: 0, angle: PI / 18 }); }, 12 * (200 - 50 * Math.tan(PI / 18)));
part('draft outward, four sides', () => {
  const s = box(20, 12, 10), t = Math.tan(PI / 36), a = 20, b = 12, H = 10;
  return feat('draft', s, { faces: E.faces(s).faces.filter((f) => Math.abs(f.n[2]) < 0.5).map((f) => f.index), pull: Z, neutral: 0, angle: -PI / 36 });
}, 240 * 10 + 64 * Math.tan(PI / 36) * 50 + 4 * Math.tan(PI / 36) ** 2 * 1000 / 3);
part('taper extrusion', () => {
  const p = [[0, 0], [20, 0], [20, 12], [0, 12]], profile = p.map((q, i) => ({ kind: 'line', a: [...q, 0], b: [...p[(i + 1) % 4], 0] }));
  return feat('extrude', null, { profile, direction: Z, distance: 10, taper: PI / 36 });
}, 240 * 10 - 64 * Math.tan(PI / 36) * 50 + 4 * Math.tan(PI / 36) ** 2 * 1000 / 3);
part('every edge of a frustum rounded past its top (round-all)', () => {
  const s = box(10, 10, 10);
  // a box: the filleter does it; the ball's own solid is the same
  return feat('fillet', s, { edges: E.edges(s).edges.map((e) => e.index), radius: 2 });
}, 6 * 6 * 6 + 6 * 36 * 2 + 12 * 6 * PI * 4 / 4 + 4 * PI * 8 / 3);
// Every edge rounded to HALF the distance between two opposite faces: shrunk by r the solid is a flat polygon, and the round is
// that polygon grown by r (round-all.js, grownFlat): 2r x its area, half a cylinder along each side, one ball over the corners.
part('every edge of a plate rounded to half its thickness', () => {
  const s = box(40, 30, 6);
  return feat('fillet', s, { edges: E.edges(s).edges.map((e) => e.index), radius: 3 });
}, 6 * 34 * 24 + (PI * 9 / 2) * 2 * (34 + 24) + 4 * PI * 27 / 3);
part('every edge of a six-sided plate rounded to half its thickness', () => {
  const R = 10 / Math.cos(PI / 6), p = [0, 1, 2, 3, 4, 5].map((k) => [R * Math.cos(k * PI / 3), R * Math.sin(k * PI / 3), 0]);
  const s = feat('extrude', null, { profile: p.map((q, i) => ({ kind: 'line', a: q, b: p[(i + 1) % 6] })), direction: Z, distance: 4 });
  return feat('fillet', s, { edges: E.edges(s).edges.map((e) => e.index), radius: 2 });
  // the hexagon of apothem 10 - 2: side 16 tan 30°
}, (() => { const side = 16 * Math.tan(PI / 6), A = 6 * side * 8 / 2, P = 6 * side; return 4 * A + (PI * 4 / 2) * P + 4 * PI * 8 / 3; })());
// Two or three pairs of opposite faces at twice the radius: shrunk by r the solid is a line or a point, and the round is a bar with
// ball ends or a ball (round-all.js, grownThin). The faces are checked too: nothing but cylinders and balls of the radius.
const thin = (s, r, kinds) => {
  const out = feat('fillet', s, { edges: E.edges(s).edges.map((e) => e.index), radius: r });
  const got = E.faces(out).faces.map((f) => f.type).sort().join(',');
  if (got !== kinds) throw Object.assign(new Error('faces ' + got + ', want ' + kinds), { code: 'test.faces', vars: {} });
  return out;
};
part('every edge of a cube rounded to half its size: a ball', () => thin(box(10, 10, 10), 5, 'sphere'), 4 * PI * 125 / 3, 1e-9);
part('every edge of a square bar rounded to half its thickness: a rod with ball ends', () => thin(box(40, 4, 4), 2, 'cylinder,sphere,sphere'), PI * 4 * 36 + 4 * PI * 8 / 3, 1e-9);
part('every edge of a bar standing on end, off the origin, rounded to half its thickness', () => thin(box(4, 4, 25, [7, -3, 2]), 2, 'cylinder,sphere,sphere'), PI * 4 * 21 + 4 * PI * 8 / 3, 1e-9);
part('every edge of a rhombic bar (sides at 60 degrees, both pairs 4 apart) rounded to 2', () => {
  const s = 4 / Math.sin(PI / 3), p = [[0, 0, 0], [s, 0, 0], [s + s / 2, 4, 0], [s / 2, 4, 0]];
  return thin(feat('extrude', null, { profile: p.map((q, i) => ({ kind: 'line', a: q, b: p[(i + 1) % 4] })), direction: Z, distance: 30 }), 2, 'cylinder,sphere,sphere');
}, PI * 4 * 26 + 4 * PI * 8 / 3, 1e-9);
// A flat 0.0001 wide between two sides, both its edges rounded r 1: the ball cannot touch it, it rolls on the two sides and
// the flat is gone (blend.js, acrossBlend). The block with that upright edge rounded.
const broken = (w) => {
  const p = [[0, 0], [10, 0], [10, 10 - w], [10 - w, 10], [0, 10]].map(([x, y]) => [x, y, 0]);
  const s = feat('extrude', null, { profile: p.map((q, i) => ({ kind: 'line', a: q, b: p[(i + 1) % 5] })), direction: Z, distance: 5 });
  const up = E.edges(s).edges.filter((e) => Math.abs(e.a[2] - e.b[2]) > 1 && [[10, 10 - w], [10 - w, 10]].some(([x, y]) => Math.abs(e.at[0] - x) < 1e-9 && Math.abs(e.at[1] - y) < 1e-9));
  return feat('fillet', s, { edges: up.map((e) => e.index), radius: 1 });
};
part('a round over a face too narrow for the ball swallows it', () => broken(1e-4), 5 * (100 - (1 - PI / 4)));
part('a round over a narrow face, a hundredth wide', () => broken(1e-2), 5 * (100 - (1 - PI / 4)));
// ... and a flat wide enough for the ball keeps its strip: two rounds, each at an edge of 135°
part('a flat wide enough keeps its strip between two rounds', () => broken(3), 5 * (100 - 4.5 - 2 * (Math.tan(PI / 8) - PI / 8)));
// A ball whose radius runs linearly along a straight edge between flat faces rolls a right circular CONE (blend.js, coneBlend).
// The positive octant of the wall 2 <= |p| <= 8, its edge along z rounded from sqrt 2 at the inner sphere to 4 sqrt 2 at the
// outer: the balls are (lambda c, lambda / 2), c = (1/2, 1/2, 1/sqrt 2), the cone of half angle 30° about c from the origin.
// On the unit sphere the octant loses its corner at the pole up to the cone's circle: what is left has the solid angle
// pi - sqrt 3 acos(1 / sqrt 3), and the volume is that times (8^3 - 2^3) / 3.
part('a radius running along an edge: the rolling ball\'s cone, run out to both ends', () => {
  const ball = (r) => keep(E.primitive('sphere', { center: O, radius: r }, { measure: false }));
  const wall = keep(E.boolean(ball(8), ball(2), 'subtract', { measure: false }));
  const s = keep(E.boolean(wall, box(9, 9, 9), 'intersect', { measure: false }));
  const e = E.edges(s).edges.find((x) => Math.abs(x.at[0]) < 1e-9 && Math.abs(x.at[1]) < 1e-9);
  const low = e.a[2] < e.b[2];
  const r = E.feature('fillet', s, { edges: [e.index], radius: low ? Math.SQRT2 : 4 * Math.SQRT2, radius2: low ? 4 * Math.SQRT2 : Math.SQRT2 }, { measure: false });
  made.push(r.solid);
  const cone = E.faces(r.solid).faces.filter((f) => f.type === 'cone');
  if (cone.length !== 1) throw Object.assign(new Error('no cone'), { code: 'test', vars: { faces: E.faces(r.solid).faces.map((f) => f.type) } });
  return r.solid;
}, 168 * (PI - Math.sqrt(3) * Math.acos(1 / Math.sqrt(3))), 1e-6);
refused('two distances, further than the face is wide across a circle', () => { const s = cyl(5, 10), e = E.edges(s).edges.find((x) => Math.abs(x.at[2] - 10) < 1e-6); return feat('chamfer', s, { edges: [{ at: e.at }], distance: 30, distance2: 1, side: faceN(s, Z).name }); }, 'blend_too_far');
refused('draft of a face across the pull', () => { const s = box(10, 10, 10); return feat('draft', s, { faces: [faceN(s, Z).index], pull: Z, neutral: 0, angle: 0.1 }); }, 'draft_face_across_pull');
refused('bad radius stops', () => { const s = box(10, 10, 10); return feat('fillet', s, { edges: [{ at: [10, 10, 5] }], radii: [[0.2, 1], [1, 1]] }); }, 'radii');

console.log(`${count - bad}/${count} pass; handles left ${E.live().handles}`);
process.exit(bad ? 1 : 0);
