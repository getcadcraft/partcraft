#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: light
// time-limit: 300
/**
 * test-partcraft-draft-under.mjs — row MW.1737 (release 0.16, app PartCraft): Draft, Fill under round sides (draft-under.js), built
 * by the mesh kernel. Widths and volumes against values worked out by hand, no triangle left above the neutral plane that leans
 * less than the angle, the faces' names, the refusals in words, the file.
 *   node bin/test-partcraft-draft-under.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m, more) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (more === undefined ? '' : ' → ' + JSON.stringify(more))); } };
const section = (t) => console.log('\n== ' + t);
const load = (p) => import(pathToFileURL(p).href);
const I18N = await load(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const S = await load(DEV + 'sketch.js'), K = await load(DEV + 'kernel.js'), P = await load(DEV + 'part.js'), FA = await load(DEV + 'faces.js');
const { default: Module } = await load(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const build = (part) => K.regenerate(part, M);
const rel = (a, b, tol) => Math.abs(a - b) <= tol * Math.abs(b);
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const TOP = { kind: 'base', name: 'top' }, FRONT = { kind: 'base', name: 'front' };
const a = 5 * Math.PI / 180, s = Math.sin(a), c = Math.cos(a);

/** A part of one sketch and one feature made from it. */
function made(sketch, type = 'extrude', inputs = {}, plane = FRONT) {
  const part = P.newPart('Under');
  const s1 = P.addFeature(part, 'sketch', { plane, sketch });
  const f = P.addFeature(part, type, { sketch: s1.id, ...inputs });
  return { part, f };
}
const circle = (x, y, r) => { const sk = S.newSketch(); S.addCircle(sk, [x, y], r); return sk; };
/** A cylinder lying on its side along Z, radius 10, 40 long, its axis y above the Top plane. */
const lying = (y) => made(circle(0, y, 10), 'extrude', { depth: 40 });
/** A half circle revolved about the upright axis: a sphere of radius 10 with its centre y above the Top plane. */
function ball(y) {
  const sk = S.newSketch();
  S.addLine(sk, [0, -40], [0, 40], { construction: true });
  S.addArc(sk, [0, y], [0, y - 10], [0, y + 10]);
  S.addLine(sk, [0, y + 10], [0, y - 10]);
  return made(sk, 'revolve');
}
/** A circle of radius 5 revolved 20 from an axis: a ring, about the upright Y axis or about the X axis. */
function ring(upright) {
  const sk = S.newSketch();
  S.addLine(sk, [0, 0], upright ? [0, 10] : [10, 0], { construction: true });
  S.addCircle(sk, upright ? [20, 15] : [15, 20], 5);
  return made(sk, 'revolve');
}

/** Add a Draft of type under on the face the picker finds, and build. */
function under(o, pick, extra = {}) {
  const before = build(o.part);
  const face = before.faces.find(pick);
  const d = P.addFeature(o.part, 'draft', { faces: [{ name: face.name, at: face.at }], neutral: TOP, pull: null, angle: 5, kind: 'under', ...extra });
  const r = build(o.part);
  return { d, r, before, state: r.results.get(d.id) };
}
const round = (q) => q.type === 'cylinder' || q.type === 'cone' || q.type === 'sphere' || q.type === 'torus';
/** Triangles above the neutral plane (y = 0) that lean less than the angle: their outward normal's share along +Y is under sin a. */
function leaning(r, skip = () => false) {
  const { positions: q, indices: I } = r.mesh;
  let bad = 0;
  for (let i = 0; i < I.length / 3; i++) {
    const tri = FA.triNormal(q, I, i);
    const y = (q[I[3 * i] * 3 + 1] + q[I[3 * i + 1] * 3 + 1] + q[I[3 * i + 2] * 3 + 1]) / 3;
    if (tri.area2 > 1e-4 && y > 1e-3 && tri.n[1] < s - 2e-3 && !skip(tri.n)) bad++;
  }
  return bad;
}
const walls = (r, d) => r.faces.filter((q) => (q.name || '').startsWith(d.id + '.draft:'));
const unnamed = (r) => r.mesh.triFace.includes(-1);
/** The volume of a build that lies inside a box. */
function inBox(r, lo, hi) {
  const mesh = new M.Mesh({ numProp: 3, vertProperties: new Float32Array(r.mesh.positions), triVerts: new Uint32Array(r.mesh.indices) });
  mesh.merge();
  return new M.Manifold(mesh).intersect(M.Manifold.cube(hi.map((v, k) => v - lo[k])).translate(lo)).volume();
}
/** The flat faces that hold a triangle off their plane. */
function astray(r) {
  const { positions: q, indices: I, triFace } = r.mesh, bad = new Set();
  for (let i = 0; i < triFace.length; i++) {
    const f = r.faces[triFace[i]];
    if (f?.type !== 'plane') continue;
    for (const v of [I[3 * i], I[3 * i + 1], I[3 * i + 2]]) if (Math.abs([0, 1, 2].reduce((sum, k) => sum + (q[v * 3 + k] - f.o[k]) * f.n[k], 0)) > 1e-3) bad.add(f.name);
  }
  return [...bad];
}
/** Cut a sketch on a fixed plane out of the part. */
function cut(o, plane, draw, inputs, type = 'extrude') {
  const sk = S.newSketch();
  draw(sk);
  const s2 = P.addFeature(o.part, 'sketch', { plane, sketch: sk });
  P.addFeature(o.part, type, { sketch: s2.id, op: 'cut', ...inputs });
  return o;
}

section('a cylinder on its side');
{
  const o = lying(15);
  const { d, r, before, state } = under(o, round);
  ok(leaning(before) > 0, 'without the draft the cylinder is undercut');
  ok(state.status === 'ok', 'the draft builds', state);
  // across the axis: the trapezoid from the neutral plane to the touch lines, and the part of the circle above them
  const top = 15 + 10 * s, half = (10 + 15 * s) / c;
  const area = (half + 10 * c) * top + 100 * (Math.PI / 2 - a - s * c);
  ok(rel(r.stats.volume, area * 40, 5e-3), `volume ${area.toFixed(2)} × 40 (ends flush with the cylinder's)`, [r.stats.volume, area * 40]);
  const bb = r.stats.bbox;
  ok(near(bb.max[0], half, 5e-3) && near(bb.min[0], -half, 5e-3), 'width on the neutral plane: (10 + 15·sin 5°) ÷ cos 5° each way', bb);
  ok(near(bb.min[1], 0, 1e-5) && near(bb.max[1], 25, 1e-4) && near(bb.min[2], 0, 1e-5) && near(bb.max[2], 40, 1e-5), 'from the neutral plane to the top of the cylinder, no longer than it', bb);
  ok(r.stats.genus === 0 && !unnamed(r), 'one closed body, every triangle on a face');
  ok(leaning(r, (n) => Math.abs(n[2]) > 0.999) === 0, 'nothing but the two flat ends leans less than 5°');
  const flat = walls(r, d).filter((q) => q.type === 'plane' && q.n[1] > 0.01);
  ok(flat.length === 2 && flat.every((q) => near(q.n[1], s, 1e-4) && near(Math.abs(q.n[0]), c, 1e-4)), 'two flat walls at the draft angle', flat.map((q) => q.n));
  const ends = r.faces.filter((q) => q.type === 'plane' && Math.abs(q.n[2]) > 0.999);
  ok(ends.length === 2 && ends.every((q) => rel(q.area, area, 1e-2)), 'each flat end is one face, the fill with it', ends.map((q) => [q.name, q.area]));
}

section('a sphere');
{
  const o = ball(15);
  const { d, r, state } = under(o, round);
  ok(state.status === 'ok', 'the draft builds', state);
  const top = 15 + 10 * s, R0 = (10 + 15 * s) / c, r1 = 10 * c;
  const vol = Math.PI * top * (R0 * R0 + R0 * r1 + r1 * r1) / 3 + Math.PI * 1000 * (1 - s) ** 2 * (2 + s) / 3;
  ok(rel(r.stats.volume, vol, 1e-2), 'a cone frustum to the touch circle and the cap above it', [r.stats.volume, vol]);
  ok(near(r.stats.bbox.max[0], R0, 3e-2) && near(r.stats.bbox.min[1], 0, 1e-5) && r.stats.genus === 0 && !unnamed(r), 'to the neutral plane, one closed body', r.stats.bbox);
  ok(leaning(r) === 0, 'nothing leans less than 5°');
  const cone = walls(r, d).filter((q) => q.type === 'cone');
  ok(cone.length === 1, 'the wall is one cone face', walls(r, d).map((q) => [q.name, q.type]));
}

section('a ring round the pull direction');
{
  const o = ring(true);
  const { d, r, state } = under(o, round);
  ok(state.status === 'ok', 'the draft builds', state);
  const top = 15 + 5 * s, half = (5 + 15 * s) / c;
  const area = (half + 5 * c) * top + 25 * (Math.PI / 2 - a - s * c);
  ok(rel(r.stats.volume, area * 2 * Math.PI * 20, 1e-2), 'its cross-section swept round the ring', [r.stats.volume, area * 2 * Math.PI * 20]);
  ok(r.stats.genus === 1 && !unnamed(r), 'still a ring: the hole is not filled');
  ok(near(r.stats.bbox.max[0], 20 + half, 3e-2), 'the outer wall on the neutral plane', r.stats.bbox);
  const q = r.mesh.positions;
  let inner = Infinity;
  for (let i = 0; i < q.length; i += 3) inner = Math.min(inner, Math.hypot(q[i], q[i + 2]));
  ok(near(inner, 20 - half, 5e-2), 'the inner wall on the neutral plane', [inner, 20 - half]);
  ok(leaning(r) === 0, 'nothing leans less than 5°');
  ok(walls(r, d).filter((w) => w.type === 'cone').length === 2, 'two cone faces: the outer and the inner wall', walls(r, d).map((w) => [w.name, w.type]));
}

section('part of a ring');
{
  const top = 15 + 5 * s, half = (5 + 15 * s) / c;
  const full = ((half + 5 * c) * top + 25 * (Math.PI / 2 - a - s * c)) * 2 * Math.PI * 20;
  for (const sweep of [90, 270]) {
    const o = ring(true);
    o.f.angle = sweep;
    const { r, state } = under(o, round);
    ok(state.status === 'ok' && rel(r.stats.volume, full * sweep / 360, 1e-2), `${sweep}°: that share of the whole ring's fill, no more past the flat ends`, [state, r.stats.volume, full * sweep / 360]);
    ok(r.stats.genus === 0 && !unnamed(r) && r.faces.filter((q) => q.type === 'plane' && Math.abs(q.n[1]) < 1e-6).length === 2, `${sweep}°: two flat ends, one face each`, r.faces.map((q) => [q.name, q.type]));
    if (sweep === 90) ok(near(r.stats.bbox.min[0], 0, 1e-4) && near(r.stats.bbox.max[2], 0, 1e-4), '90°: nothing outside the quarter', r.stats.bbox);
  }
  const uneven = ring(true);
  uneven.f.angle = 100;
  uneven.part.resolution = 18;
  const u = under(uneven, round);
  ok(u.state.status === 'ok' && u.r.stats.genus === 0 && u.r.stats.bodies === 1 && u.r.stats.bbox.max[2] < 1e-4 && astray(u.r).length === 0, '100° in 18 facets: nothing past the flat end, no sheet left there', [u.state, u.r.stats.bbox, astray(u.r)]);
}

section('a cylinder tilted 30°, and one standing over the neutral plane');
{
  const n = [0, 0.5, Math.sqrt(3) / 2];
  const o = made(circle(0, 0, 8), 'extrude', { depth: 30 }, { kind: 'fixed', n, o: [0, 40, 0] });
  const { d, r, before, state } = under(o, round);
  ok(before.stats.bbox.min[1] > 3 && state.status === 'ok', 'the draft builds on a cylinder above the neutral plane', state);
  ok(r.stats.volume > before.stats.volume && near(r.stats.bbox.min[1], 0, 1e-5) && r.stats.genus === 0 && !unnamed(r), 'filled to the neutral plane, one closed body', r.stats);
  ok(leaning(before) > 0 && leaning(r) === 0, 'nothing leans less than 5°: under the lower end too');
  ok(r.faces.every((q) => q.area > 1e-3), 'no face of no area', r.faces.filter((q) => !(q.area > 1e-3)).map((q) => q.name));
  const flat = walls(r, d).filter((q) => q.type === 'plane' && q.n[1] > 0.01);
  ok(flat.length === 2 && flat.every((q) => near(q.n[1], s, 1e-4)), 'two flat walls at the draft angle', walls(r, d).map((q) => [q.type, q.n]));
  ok(walls(r, d).some((q) => q.type === 'other'), 'the fill under the lower end is one curved face');

  const up = made(circle(0, 0, 5), 'extrude', { depth: 20 }, { kind: 'fixed', n: [0, 1, 0], o: [0, 10, 0] });
  const v = under(up, round);
  ok(v.state.status === 'ok', 'an upright side fills from its top rim', v.state);
  const R = 5 + 30 * Math.tan(a), vol = Math.PI * 30 * (R * R + R * 5 + 25) / 3;
  ok(rel(v.r.stats.volume, vol, 5e-3) && leaning(v.r) === 0, 'a cone frustum, 30 high', [v.r.stats.volume, vol]);
}

section('refused in words');
{
  const refused = (o, pick, re, what, extra) => {
    const { r, state } = under(o, pick, extra);
    ok(state.status === 'error' && re.test(state.message) && r.stats, what, state);
  };
  const block = () => { const sk = S.newSketch(); S.addRect(sk, [-20, 0], [20, 30]); return made(sk, 'extrude', { depth: 10 }); };
  refused(block(), (q) => q.type === 'plane', /is flat/, 'a flat face');
  const bored = () => { const sk = S.newSketch(); S.addRect(sk, [-20, 0], [20, 30]); S.addCircle(sk, [0, 15], 5); return made(sk, 'extrude', { depth: 10 }); };
  refused(bored(), round, /inside of a hole/, 'the inside of a hole');
  refused(ring(false), round, /cannot be filled under/, 'a ring whose axis is not along the pull direction');
  refused(ball(-5), round, /Nothing under .* needs filling/, 'a side that already reaches the angle above the neutral plane');
  refused(lying(15), round, /square to the neutral plane/, 'a pull direction that is not square to the neutral plane', { pull: { kind: 'world', axis: 'z' } });
  refused(lying(15), round, /angle above zero/, 'a negative angle', { angle: -5 });
  refused(lying(15), round, /must not be zero/, 'no angle', { angle: 0 });
  const holed = cut(lying(15), { kind: 'fixed', n: [1, 0, 0], o: [30, 0, 0] }, (sk) => S.addCircle(sk, [-20, 15], 4), { depth: 60 });
  refused(holed, round, /would leave the fill in pieces/, 'a hole through the side below the line');
}

section('what the side goes round stays open');
{
  const sk = S.newSketch(); S.addCircle(sk, [0, 0], 10); S.addCircle(sk, [0, 0], 5);
  const o = made(sk, 'extrude', { depth: 20 }, { kind: 'fixed', n: [0, 1, 0], o: [0, 10, 0] });
  const size = (q) => (x) => x.type === 'cylinder' && Math.abs(x.r - q) < 1e-6;
  const { r, before, state } = under(o, size(10));
  ok(state.status === 'ok' && inBox(r, [-3, 11, -3], [3, 29, 3]) < 1e-6, 'a tube: nothing in its bore', state);
  const was = before.faces.find(size(5)), is = r.faces.find(size(5));
  ok(is?.name === was.name && rel(is.area, was.area, 1e-2), 'the bore keeps its name and its size', [was, is]);

  const slot = cut(lying(15), { kind: 'fixed', n: [0, 0, 1], o: [0, 0, 17] }, (k) => S.addRect(k, [-20, 8], [20, 40]), { depth: 6, reverse: true });
  const v = under(slot, round);
  ok(v.state.status === 'ok' && inBox(v.r, [-2, 9, 18], [2, 15, 22]) < 1e-6 && v.r.stats.genus === 0 && astray(v.r).length === 0, 'a slot cut into the side stays a slot', [v.state, astray(v.r)]);
}

section('a ring with a piece cut off its top');
{
  const notch = (o) => cut(o, FRONT, (k) => { S.addLine(k, [0, 0], [0, 10], { construction: true }); S.addRect(k, [12, 17], [28, 25]); }, { angle: 30 }, 'revolve');
  for (const sweep of [360, 90]) {
    const turned = () => { const o = ring(true); if (sweep < 360) o.f.angle = sweep; return o; };
    const added = (x) => x.r.stats.volume - x.before.stats.volume;
    const whole = under(turned(), round), part = under(notch(turned()), round);
    ok(part.state.status === 'ok' && rel(added(part), added(whole), 1e-3), `${sweep}°: the same fill as under the whole ring`, [part.state, added(part), added(whole)]);
    ok(part.r.faces.every((q) => q.area > 1e-2) && !unnamed(part.r) && astray(part.r).length === 0, `${sweep}°: no sliver faces`, part.r.faces.filter((q) => !(q.area > 1e-2)));
    if (sweep === 360) {
      const { positions: q, indices: I } = part.r.mesh;
      let low = 0;
      for (let i = 0; i < I.length / 3; i++) {
        const tri = FA.triNormal(q, I, i), y = (q[I[3 * i] * 3 + 1] + q[I[3 * i + 1] * 3 + 1] + q[I[3 * i + 2] * 3 + 1]) / 3;
        if (tri.area2 > 1e-4 && y > 1e-3 && y < 16.9 && tri.n[1] < s - 2e-3) low++;
      }
      ok(low === 0, 'nothing below the cut leans less than 5°', low);
    }
  }
}

section('ends and sizes');
{
  const o = lying(15);
  const e = build(o.part).edges.find((q) => q.faces.some((n) => n.endsWith('.end')));
  P.addFeature(o.part, 'fillet', { edges: [{ faces: e.faces, at: e.at }], r: 1 });
  const { r, state } = under(o, round);
  ok(state.status === 'ok' && near(r.stats.bbox.max[2], 40, 1e-3) && !unnamed(r) && r.stats.genus === 0, 'the fill under a rounded end runs to the flat end, no further', [state, r.stats.bbox]);

  const coarse = lying(15);
  coarse.part.resolution = 8;
  const c8 = under(coarse, round);
  ok(c8.state.status === 'ok' && !unnamed(c8.r) && near(c8.r.stats.bbox.min[2], 0, 1e-5) && near(c8.r.stats.bbox.max[2], 40, 1e-5), 'eight facets round: every triangle on a face, flush ends', [c8.state, c8.r.stats.bbox]);

  const plate = S.newSketch(); S.addRect(plate, [-250, -250], [250, 250]);
  const big = made(plate, 'extrude', { depth: 5 }, TOP);
  const pin = S.newSketch(); S.addCircle(pin, [0, 5.5], 0.5);
  const s2 = P.addFeature(big.part, 'sketch', { plane: FRONT, sketch: pin });
  P.addFeature(big.part, 'extrude', { sketch: s2.id, depth: 1 });
  const tiny = under(big, round);
  ok(tiny.state.status === 'ok' && tiny.r.stats.volume > tiny.before.stats.volume, 'a pin of 1 on a plate of 500 is filled under', tiny.state);
}

section('every flat face holds only its own triangles');
{
  const q = 0.3 * Math.PI / 180;
  const lean = under(made(circle(0, 0, 10), 'extrude', { depth: 100 }, { kind: 'fixed', n: [Math.sin(q), Math.cos(q), 0], o: [0, 10, 0] }), round);
  ok(lean.state.status === 'ok' && astray(lean.r).length === 0, 'a cylinder 0.3° off upright', [lean.state, astray(lean.r)]);
  const sk = S.newSketch(); S.addArc(sk, [0, 0], [0, -10], [0, 10]); S.addLine(sk, [0, 10], [0, -10]);
  const flat = under(made(sk, 'extrude', { depth: 20 }, { kind: 'fixed', n: [0, 1, 0], o: [0, 5, 0] }), round);
  ok(flat.state.status === 'ok' && astray(flat.r).length === 0 && !unnamed(flat.r), 'an upright side with a flat on it', [flat.state, astray(flat.r)]);
}

section('the file');
{
  const o = lying(15);
  const { d, r } = under(o, round);
  ok(P.fileVersion(o.part) === 159 && P.VERSION >= 159, 'a part with such a draft says file version 159', P.fileVersion(o.part));
  const back = P.readPart(P.toJSON(o.part));
  ok(back.features.at(-1).kind === 'under' && rel(build(back).stats.volume, r.stats.volume, 1e-9), 'the type is saved and builds the same');
  const bad = JSON.parse(P.toJSON(o.part));
  bad.features.at(-1).kind = 'sideways';
  let said = '';
  try { P.readPart(bad); } catch (e) { said = e.message; }
  ok(/draft type is bad/.test(said), 'an unknown type is refused', said);
  delete d.kind;
  ok(P.fileVersion(o.part) < 159 && !('kind' in JSON.parse(P.toJSON(o.part)).features.at(-1)), 'the Neutral plane type writes no field and keeps its version');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
