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
const PR = await load(DEV + 'params.js'), PP = await load(DEV + 'params-part.js'), V = await load(DEV + 'vec.js');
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
const full = (r, lo, hi) => rel(inBox(r, lo, hi), hi.reduce((v, x, k) => v * (x - lo[k]), 1), 1e-4);
const empty = (r, lo, hi) => inBox(r, lo, hi) < 1e-6;
const added = (x) => x.r.stats.volume - x.before.stats.volume;
/** The closed surfaces of a build: one more for every cavity or loose piece. */
function shells(r) {
  const mesh = new M.Mesh({ numProp: 3, vertProperties: new Float32Array(r.mesh.positions), triVerts: new Uint32Array(r.mesh.indices) });
  mesh.merge();
  return new M.Manifold(mesh).decompose().length;
}
/** Triangles above the neutral plane that face down: an undercut. */
function down(r) {
  const { positions: q, indices: I } = r.mesh;
  let bad = 0;
  for (let i = 0; i < I.length / 3; i++) {
    const tri = FA.triNormal(q, I, i);
    if (tri.area2 > 1e-4 && (q[I[3 * i] * 3 + 1] + q[I[3 * i + 1] * 3 + 1] + q[I[3 * i + 2] * 3 + 1]) / 3 > 1e-3 && tri.n[1] < -1e-3) bad++;
  }
  return bad;
}
const G = await load(DEV + 'geom-check.js');
/** No warning from the app's own geometry check after a rebuild: a triangle of no size reads there as a loose piece. */
const sound = (r) => !G.checkBody(r.mesh, { quick: true }).faults.some((f) => f.kind === 'loose' || f.kind === 'open' || f.kind === 'nonmanifold');
/** Add another feature on a sketch of its own. */
function grow(o, plane, sketch, inputs, type = 'extrude') {
  const s2 = P.addFeature(o.part, 'sketch', { plane, sketch });
  P.addFeature(o.part, type, { sketch: s2.id, ...inputs });
  return o;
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
  // the faces that trim the fill at a ring's ends must pass all of it, however small the side is and however high it stands
  for (const [what, R, r, y, sweep, block] of [['a short arc of a wide ring, a block standing by', 200, 5, 15, 10, true], ['an arc standing high over the neutral plane', 60, 3, 500, 90, false]]) {
    const arc = (turn) => {
      const sk = S.newSketch(); S.addLine(sk, [0, 0], [0, 10], { construction: true }); S.addCircle(sk, [R, y], r);
      const o = made(sk, 'revolve'), by = S.newSketch(); S.addRect(by, [-40, -40], [-30, -30]);
      if (turn < 360) o.f.angle = turn;
      return block ? grow(o, TOP, by, { depth: 10 }) : o;
    };
    const all = under(arc(360), round), some = under(arc(sweep), round);
    ok(all.state.status === 'ok' && some.state.status === 'ok' && rel(added(some), added(all) * sweep / 360, 1e-2), `${what}: that share of the whole ring's fill`, [some.state, added(some), added(all) * sweep / 360]);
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
  const t = 40 * Math.PI / 180, n = [Math.sin(t), Math.cos(t), 0];   // a hole slanting through the cylinder's axis
  const slant = cut(lying(15), { kind: 'fixed', n, o: [25 * n[0], 15 + 25 * n[1], 20] }, (sk) => S.addCircle(sk, [-20, 15 * Math.sin(t)], 3), { depth: 60 });   // the sketch starts at the world origin, projected
  ok(build(slant.part).stats.genus === 1, 'the slanting hole goes through', build(slant.part).stats);
  refused(slant, round, /would be closed by the fill/, 'a slanting hole whose lower mouth the fill would cover');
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

section('holes stay open');
{
  const above = { kind: 'fixed', n: [0, 1, 0], o: [0, 40, 0] };   // sketch (u, v) → world (u, 40, −v)
  const side = cut(lying(15), { kind: 'fixed', n: [1, 0, 0], o: [30, 0, 0] }, (k) => S.addCircle(k, [-20, 15], 4), { depth: 60 });
  const h = under(side, round);
  ok(h.state.status === 'ok' && h.r.stats.genus === 1 && h.r.stats.bodies === 1 && empty(h.r, [-30, 13, 18], [30, 17, 22]), 'a hole through the widest of the side goes on through the fill', [h.state, h.r.stats]);
  const low = under(cut(lying(15), { kind: 'fixed', n: [1, 0, 0], o: [30, 0, 0] }, (k) => S.addCircle(k, [-20, 10], 2), { depth: 60 }), round);
  ok(low.state.status === 'error' && /would be closed by the fill/.test(low.state.message), 'a hole drilled through the side lower down is refused', low.state);
  for (const [x, what] of [[0, 'in the middle'], [8, 'breaking out of the side']]) {
    const v = under(cut(lying(15), above, (k) => S.addCircle(k, [x, -20], 3), { depth: 60 }), round);
    ok(v.state.status === 'ok' && v.r.stats.genus === v.before.stats.genus && v.r.stats.bodies === 1 && empty(v.r, [x - 2, 0.01, 18], [x + 2, 30, 22]), `a hole along the pull, ${what}: on down to the plane`, [v.state, v.r.stats, inBox(v.r, [x - 2, 0.01, 18], [x + 2, 30, 22])]);
    ok(full(v.r, [x + 0.5, 1, 15.5], [x + 1.5, 8, 16]) && full(v.r, [x + 0.5, 1, 24], [x + 1.5, 8, 24.5]), `… and the fill beside it stays`, [inBox(v.r, [x + 0.5, 1, 15.5], [x + 1.5, 8, 16])]);
  }
  const plain = added(under(lying(15), round));
  for (const [y, what] of [[20, 'above the touch line'], [17, 'that dips just under it']]) {   // drilled across: nothing to fill or to close
    const x = under(cut(lying(15), { kind: 'fixed', n: [1, 0, 0], o: [30, 0, 0] }, (c) => S.addCircle(c, [-20, y], 2), { depth: 60 }), round);
    ok(x.state.status === 'ok' && near(added(x), plain, 0.5) && x.r.stats.bodies === 1 && sound(x.r) && empty(x.r, [-30, y - 1, 19], [30, y + 1, 21]), `a hole drilled across ${what}: the fill as without it`, [x.state, x.state.status === 'ok' && added(x), plain]);
  }
  // drilled across with its lower edge on the touch line: refused or whole, never a torn mesh
  const edge = under(cut(lying(15), { kind: 'fixed', n: [1, 0, 0], o: [30, 0, 0] }, (c) => S.addCircle(c, [-20, 16 + 10 * Math.SQRT1_2], 1), { depth: 60 }), round, { angle: 45 });
  ok(edge.state.status === 'error' || (edge.r.stats.genus === edge.before.stats.genus && shells(edge.r) === 1), 'a hole whose edge lies on the touch line', edge.state.status === 'ok' && edge.r.stats);
  const notch = under(cut(lying(15), { kind: 'fixed', n: [1, 0, 0], o: [30, 0, 0] }, (c) => S.addCircle(c, [-40, 15], 4), { depth: 60 }), round, { angle: 45 });
  ok(notch.state.status === 'ok' && sound(notch.r), 'a notch across a flat end: nothing for the geometry check to warn of', notch.state);
  const block = S.newSketch(); S.addRect(block, [200, 200], [210, 210]);
  const apart = under(grow(cut(lying(15), { kind: 'fixed', n: [1, 0, 0], o: [30, 0, 0] }, (c) => S.addCircle(c, [-40, 15], 4), { depth: 60 }), TOP, block, { depth: 10 }), round, { angle: 45 });
  ok(apart.state.status === 'ok' && rel(added(apart), added(notch), 1e-3), 'the same beside a block that stands far off', [apart.state, added(apart), added(notch)]);
  // drilled across a cylinder turned in plan: the mouths face slantwise, and are cleared that way
  const th = Math.PI / 6, axis = [Math.sin(th), 0, Math.cos(th)], across = [Math.cos(th), 0, -Math.sin(th)];
  const disc = S.newSketch(); S.addCircle(disc, [0, 15], 10);
  const turned = made(disc, 'extrude', { depth: 40 }, { kind: 'fixed', n: axis, o: axis.map((v) => -20 * v) });
  const skew = under(cut(turned, { kind: 'fixed', n: across, o: across.map((v) => 30 * v) }, (c) => S.addCircle(c, [0, 15], 4), { depth: 60 }), round);
  const sideDown = (r) => {   // area of the round side itself that still faces down
    const { positions: q, indices: I } = r.mesh, off = (p) => { const d = [p[0], p[1] - 15, p[2]], a = d[0] * axis[0] + d[2] * axis[2]; return Math.hypot(d[0] - a * axis[0], d[1], d[2] - a * axis[2]) - 10; };
    let area = 0;
    for (let i = 0; i < I.length / 3; i++) {
      const tri = FA.triNormal(q, I, i);
      const v = [0, 1, 2].map((j) => [0, 1, 2].map((k) => q[I[3 * i + j] * 3 + k]));
      if (tri.n[1] < -0.06 && v.every((p) => Math.abs(off(p)) < 0.02) && off([0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3)) > -0.1) area += tri.area2 / 2;
    }
    return area;
  };
  ok(skew.state.status === 'ok' && skew.r.stats.bodies === 1 && sideDown(skew.r) < 3, 'a hole across a turned cylinder leaves no undercut beside its mouths', [skew.state, skew.state.status === 'ok' && sideDown(skew.r)]);
  const keyed = cut(lying(15), { kind: 'fixed', n: [0, 0, 1], o: [0, 0, 50] }, (k) => S.addRect(k, [-2, 0], [2, 8]), { depth: 80 });
  const k = under(cut(keyed, above, (c) => S.addCircle(c, [0, -20], 3), { depth: 60 }), round);
  ok(k.state.status === 'ok' && k.r.stats.bodies === 1 && empty(k.r, [-2, 0.01, 18], [2, 30, 22]) && full(k.r, [-1, 1, 2], [1, 7, 10]), 'a hole over a keyway: the keyway filled, the hole right through', [k.state, k.r.stats]);
  // its floor below the touch line, and near it; the cylinder about its middle, where a sliver of fill was once left inside
  for (const depth of [32, 28]) {
    const p = under(cut(made(circle(0, 15, 10), 'extrude', { depth: 40 }, { kind: 'fixed', n: [0, 0, 1], o: [0, 0, -20] }), above, (k) => S.addCircle(k, [0, 0], 3), { depth }), round);
    ok(p.state.status === 'ok' && p.r.stats.genus === 0 && empty(p.r, [-2, 41 - depth, -2], [2, 24, 2]) && shells(p.r) === 1 && down(p.r) === 0, `a pocket from above ${depth} deep stays open, no fill left in it`, [p.state, p.r.stats, down(p.r)]);
  }
  const boss = cut(made(circle(0, 0, 10), 'extrude', { depth: 20 }, TOP), { kind: 'fixed', n: [0, 1, 0], o: [0, 20, 0] }, (k) => S.addCircle(k, [0, 0], 4), { depth: 10 });
  const q = under(boss, (x) => x.type === 'cylinder' && Math.abs(x.r - 10) < 1e-6);
  ok(q.state.status === 'ok' && empty(q.r, [-2, 11, -2], [2, 19.99, 2]) && shells(q.r) === 1, 'no skin of fill over the pocket of an upright boss', [q.state, shells(q.r)]);
  const tube = (y) => { const sk = S.newSketch(); S.addCircle(sk, [0, y], 10); S.addCircle(sk, [0, y], 6); return sk; };
  const two = grow(made(tube(15), 'extrude', { depth: 40 }), FRONT, tube(40), { depth: 40 });
  const outer = build(two.part).faces.filter((x) => x.type === 'cylinder' && Math.abs(x.r - 10) < 1e-6);
  const w = under(two, round, { faces: outer.map((x) => ({ name: x.name, at: x.at })) });
  ok(outer.length === 2 && w.state.status === 'ok' && empty(w.r, [-3, 12, 1], [3, 18, 39]) && empty(w.r, [-3, 37, 1], [3, 43, 39]), 'two tubes picked at once: both bores stay empty', [w.state, inBox(w.r, [-3, 12, 1], [3, 18, 39])]);
  const pipe = (() => { const sk = S.newSketch(); S.addCircle(sk, [0, 15], 10); S.addCircle(sk, [0, 15], 8); return under(made(sk, 'extrude', { depth: 600 }), (x) => x.type === 'cylinder' && Math.abs(x.r - 10) < 1e-6); })();
  ok(pipe.state.status === 'ok' && pipe.r.stats.genus === 1 && empty(pipe.r, [-3, 12, 1], [3, 18, 599]), 'a long pipe with a thin wall: its bore is not taken to be covered', pipe.state);
}

section('cuts in the underside are filled');
{
  for (const [what, plane, draw, lo, hi] of [
    ['a keyway the whole length', { kind: 'fixed', n: [0, 0, 1], o: [0, 0, 50] }, (k) => S.addRect(k, [-2, 0], [2, 8]), [-1.5, 1, 2], [1.5, 7.9, 38]],
    ['a flat over the last 10', { kind: 'fixed', n: [1, 0, 0], o: [40, 0, 0] }, (k) => S.addRect(k, [-50, 0], [-30, 7]), [-2, 5.2, 31], [2, 6.8, 39]],
  ]) {
    const u = under(cut(lying(15), plane, draw, { depth: 80 }), round);
    ok(u.state.status === 'ok' && u.r.stats.bodies === 1 && u.r.stats.genus === 0 && down(u.r) === 0 && full(u.r, lo, hi), `${what}: filled, nothing faces down`, [u.state, down(u.r), inBox(u.r, lo, hi)]);
  }
}

section('leaning bosses, rounded ends, flat ends, a tip, far from the origin');
{
  for (const tilt of [30, 60]) {
    const t = tilt * Math.PI / 180, plate = S.newSketch(); S.addRect(plate, [-60, -40], [60, 40]);
    const o = grow(made(plate, 'extrude', { depth: 10 }, { kind: 'fixed', n: [0, 1, 0], o: [0, -10, 0] }), { kind: 'fixed', n: [Math.sin(t), Math.cos(t), 0], o: [0, -3, 0] }, circle(0, 0, 8), { depth: 30 });
    const u = under(o, round);
    ok(u.state.status === 'ok' && u.r.stats.bodies === 1 && u.r.stats.genus === 0 && down(u.r) === 0, `a boss leaning ${tilt}° out of a plate: one body`, [u.state, u.r.stats.bodies, down(u.r)]);
  }
  /** Round the edge of the round face that the picker finds. */
  const blend = (o, kind, pick) => {
    const b = build(o.part), face = b.faces.find((q) => q.type === 'cylinder'), edge = b.edges.find((e) => e.faces.includes(face.name) && pick(e.at));
    P.addFeature(o.part, kind, { edges: [{ faces: edge.faces, at: edge.at }], ...(kind === 'fillet' ? { r: 3 } : { d: 3 }) });
    return o;
  };
  for (const kind of ['fillet', 'chamfer']) {
    const wall = S.newSketch(); S.addRect(wall, [-25, 0], [25, 35]);
    const o = grow(made(wall, 'extrude', { depth: 5 }, { kind: 'fixed', n: [0, 0, 1], o: [0, 0, -5] }), FRONT, circle(0, 15, 8), { depth: 30 });
    const u = under(blend(o, kind, (at) => Math.abs(at[2]) < 0.5), (q) => q.type === 'cylinder');
    ok(u.state.status === 'ok' && u.r.stats.bodies === 1 && down(u.r) === 0 && u.r.faces.every((q) => q.area > 1e-6) && full(u.r, [-2, 1, 0.2], [2, 6, 2.8]), `a boss with a ${kind} at its root: filled to the wall`, [u.state, down(u.r), inBox(u.r, [-2, 1, 0.2], [2, 6, 2.8])]);
    const n = [0, 0.5, Math.sqrt(3) / 2], tilted = made(circle(0, 0, 8), 'extrude', { depth: 30 }, { kind: 'fixed', n, o: [0, 40, 0] });
    const v = under(blend(tilted, kind, (at) => (at[1] - 40) * n[1] + at[2] * n[2] < 15), (q) => q.type === 'cylinder');
    ok(v.state.status === 'ok' && v.r.stats.bodies === 1 && down(v.r) === 0 && v.r.faces.every((q) => q.area > 1e-6) && sound(v.r), `a tilted cylinder with a ${kind} on its lower end: nothing faces down, no face of no area`, [v.state, down(v.r)]);
  }
  const flat = cut(ring(true), { kind: 'fixed', n: [0, 1, 0], o: [0, 40, 0] }, (k) => S.addRect(k, [10, -40], [40, 40]), { depth: 80 });
  const f = under(flat, round);
  ok(f.state.status === 'ok' && f.r.stats.bbox.max[0] < 10.01 && down(f.r) === 0, 'a ring cut off flat: the fill does not run past the flat', [f.state, f.r.stats.bbox.max[0]]);
  const sk = S.newSketch(); S.addLine(sk, [-40, 40], [60, 40], { construction: true }); S.addLine(sk, [0, 40], [30, 40]); S.addLine(sk, [30, 40], [30, 48]); S.addLine(sk, [30, 48], [0, 40]);
  const cone = under(made(sk, 'revolve', {}, { kind: 'fixed', n: [1, 0, 0], o: [0, 0, 0] }), (q) => q.type === 'cone');
  const stands = cone.state.status === 'ok' ? walls(cone.r, cone.d).filter((q) => q.type === 'plane' && q.n[2] > 0.99 && q.area > 1) : null;
  ok(stands && !stands.length, 'a pointed cone: no upright face under its tip', [cone.state, stands?.map((q) => [q.n, q.area])]);
  const here = under(lying(15), round), far = under(made(circle(2000, 15, 10), 'extrude', { depth: 40 }), round);
  ok(far.state.status === 'ok' && rel(added(far), added(here), 1e-3) && full(far.r, [1999, 1, 2], [2001, 3, 38]), 'at x = 2000 the same fill', [far.state, added(far), added(here)]);
}

section('a ring with a piece cut off its top');
{
  const notch = (o) => cut(o, FRONT, (k) => { S.addLine(k, [0, 0], [0, 10], { construction: true }); S.addRect(k, [12, 17], [28, 25]); }, { angle: 30 }, 'revolve');
  for (const sweep of [360, 90]) {
    const turned = () => { const o = ring(true); if (sweep < 360) o.f.angle = sweep; return o; };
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

{
  const sk = S.newSketch(), at = (w) => [10 * Math.cos(w * Math.PI / 180), 15 + 10 * Math.sin(w * Math.PI / 180)];
  S.addArc(sk, [0, 15], at(240), at(300)); S.addLine(sk, at(300), at(240));
  const v = under(made(sk, 'extrude', { depth: 40 }), round);
  ok(v.state.status === 'ok' && v.r.stats.genus === 0 && !unnamed(v.r) && added(v) > 2000, 'a thin section flat on top is filled, not taken to hold a room', [v.state, added(v)]);
}

{
  const sk = S.newSketch();
  S.addLine(sk, [0, 0], [0, 10], { construction: true });
  S.addCircle(sk, [20, 15], 5); S.addCircle(sk, [20, 15], 2);
  const tube = under(made(sk, 'revolve'), (q) => q.type === 'torus' && q.area > 3000);
  ok(tube.state.status === 'ok' && tube.r.stats.genus === 1 && empty(tube.r, [19.3, 14.3, -0.7], [20.7, 15.7, 0.7]), 'a ring of tube stays hollow', [tube.state, tube.r.stats]);
}

{
  // a pipe elbow: the bore stays open from end to end, and no skin of no thickness is left on a flat end
  const sk = S.newSketch();
  S.addLine(sk, [0, 0], [0, 10], { construction: true });
  S.addCircle(sk, [20, 15], 5); S.addCircle(sk, [20, 15], 2);
  const bend = under(made(sk, 'revolve', { angle: 90 }), (q) => q.type === 'torus' && q.area > 700);
  const { positions: q, indices: I, triFace } = bend.r.mesh;
  let back = 0;   // the area of the flat faces that faces the wrong way
  for (let i = 0; i < triFace.length; i++) {
    const f = bend.r.faces[triFace[i]], tri = FA.triNormal(q, I, i);
    if (f?.type === 'plane' && tri.n.reduce((sum, x, k) => sum + x * f.n[k], 0) < 0) back += tri.area2 / 2;
  }
  ok(bend.state.status === 'ok' && bend.r.stats.genus === 1 && empty(bend.r, [13.5, 14.3, -14.8], [14.8, 15.7, -13.5]) && back < 0.5, 'a pipe elbow is filled, its bore open and its ends clean', [bend.state, bend.r.stats, back]);
}

{   // a boss drooping out of a leaning wall, its root rounded and dipping under the neutral plane: nothing is added below it
  const t = Math.PI / 6, n = [0, -Math.sin(t), Math.cos(t)], at = (d) => ({ kind: 'fixed', n, o: n.map((x) => x * d) });
  const sk = S.newSketch(); S.addRect(sk, [-25, -8], [25, 40]);
  const o = grow(made(sk, 'extrude', { depth: 5 }, at(-5)), at(-3), circle(0, 8, 6), { depth: 43 });
  const b = build(o.part), face = b.faces.find((x) => x.type === 'cylinder');
  const root = b.edges.find((e) => e.faces.includes(face.name) && Math.abs(e.at[1] * n[1] + e.at[2] * n[2]) < 0.5);
  P.addFeature(o.part, 'fillet', { edges: [{ faces: root.faces, at: root.at }], r: 3 });
  const x = under(o, (q) => q.type === 'cylinder'), lo = [-40, -40, -20], hi = [40, -0.01, 60];
  ok(x.state.status === 'ok' && added(x) > 1 && inBox(x.r, lo, hi) - inBox(x.before, lo, hi) < 1e-3, 'nothing is added below the neutral plane', [x.state, inBox(x.r, lo, hi) - inBox(x.before, lo, hi)]);
}

section('a flat face that faces down, with nothing but its edge over the neutral plane');
{
  // the fill under such a face is hulled from the face's own edge: its top lay on that face, and a slit of no width stayed between
  // the two, or whole faces were folded over when it was tidied away
  const fixed = (n, o = [0, 0, 0]) => ({ kind: 'fixed', n, o });
  const seen = (r, n, at, height) => {   // the area of the face on the plane n · p = at that is still there above the neutral plane, either way round
    const { positions: q, indices: I } = r.mesh;
    let area = 0;
    for (let i = 0; i < I.length / 3; i++) {
      const p = [0, 1, 2].map((k) => [0, 1, 2].map((e) => q[I[3 * i + k] * 3 + e]));
      if (p.every((v) => near(V.dot(v, n), at, 1e-3)) && p.reduce((sum, v) => sum + height(v) / 3, 0) > 1e-3) area += FA.triNormal(q, I, i).area2 / 2;
    }
    return area;
  };
  const closed = (x, n, at, what, height = (p) => p[1]) => {
    const was = seen(x.before, n, at, height), left = seen(x.r, n, at, height);
    ok(x.state.status === 'ok' && was > 10 && left < 1e-3 && sound(x.r) && !unnamed(x.r) && shells(x.r) === 1, `${what}: joined to the part all over, no slit`, [x.state, was, left, G.checkBody(x.r.mesh, { quick: true }).faults.map((q) => [q.kind, q.count])]);
  };
  /** The fill under a whole round side that the neutral plane cuts through, worked out another way: one hull of the part over the plane and its corners' circles. */
  const filled = (x, tan) => {
    const { positions: q, indices: I } = x.before.mesh, mesh = new M.Mesh({ numProp: 3, vertProperties: new Float32Array(q), triVerts: new Uint32Array(I) });
    mesh.merge();
    const part = new M.Manifold(mesh), over = part.trimByPlane([0, 1, 0], 0).getMesh(), points = [];
    for (let i = 0; i < over.vertProperties.length; i += over.numProp) {
      const [px, py, pz] = over.vertProperties.slice(i, i + 3), out = Math.max(0, py) * tan;
      points.push([px, py, pz], ...Array.from({ length: 128 }, (_, k) => [px + out * Math.cos(k * Math.PI / 64), 0, pz + out * Math.sin(k * Math.PI / 64)]));
    }
    return part.add(M.Manifold.hull(points)).volume();
  };
  // the part of a random trial that was filled with a slit in it and came out short
  const n = [0.4597877519679109, 0.631551047574129, 0.6242903951273916], o = [156.2595784664154, 216.13203924922536, -235.61196327209473];
  const far = under(made(circle(25.60966968536377, -80.22340536117554, 44.275383681058884), 'extrude', { depth: 194.20441150665283 }, fixed(n, o)), round, { angle: 8.012021720409393 });
  closed(far, n, V.dot(n, o), 'a cylinder tilted in every direction, 270 from the origin');
  ok(rel(far.r.stats.volume, 1601617.27, 1e-7) && rel(filled(far, Math.tan(8.012021720409393 * Math.PI / 180)), far.r.stats.volume, 1e-3), 'its volume, as worked out another way', [far.r.stats.volume, filled(far, Math.tan(8.012021720409393 * Math.PI / 180))]);
  for (const [v, r, y, depth] of [[[0, 0.8, 0.6], 50, -10, 120], [[2 / 7, 3 / 7, 6 / 7], 50, -10, 120], [[1 / 3, 2 / 3, 2 / 3], 30, -10, 40]]) {
    const x = under(made(circle(0, y, r), 'extrude', { depth }, fixed(v)), round);
    closed(x, v, 0, `a cylinder of radius ${r} tilted along ${v.map((q) => +q.toFixed(2))}, its lower end through the neutral plane`);
    ok(rel(x.r.stats.volume, filled(x, Math.tan(a)), 1e-3), 'its volume, as worked out another way', [x.r.stats.volume, filled(x, Math.tan(a))]);
  }
  // corners on one line, some of them on one spot: made one the wrong way, these left a loose piece or a face folded over
  const lined = under(made(circle(0, 20, 40), 'extrude', { depth: 60 }, fixed([2 / 7, 3 / 7, 6 / 7])), round, { angle: 10 });
  ok(lined.state.status === 'ok' && sound(lined.r), 'a tilted cylinder clear of the neutral plane: no loose piece', G.checkBody(lined.r.mesh, { quick: true }).faults.map((q) => [q.kind, q.count]));
}

section('a half round on its tilted flat, sunk through the neutral plane');
{
  // the flat's high edge stays over the plane, its low edge goes from just over it to just under it: the fill changes by a hair, not from
  // all the room under the flat to a sliver along the high edge
  const lean = 20 * Math.PI / 180, r = 30, half = r * Math.sin(lean), u = [Math.cos(lean), Math.sin(lean), 0];
  const sunk = (y) => {
    const pl = { kind: 'fixed', n: [0, 0, 1], o: [0, y, 0] }, sk = S.newSketch(), p = (k) => V.toPlane(V.fixedFrame(pl), V.add(pl.o, V.mul(u, k)));
    S.addArc(sk, p(0), p(r), p(-r)); S.addLine(sk, p(-r), p(r));
    return under(made(sk, 'extrude', { depth: 80 }, pl), round, { angle: 5 });
  };
  const over = sunk(half + 0.01), below = sunk(half - 0.01), deep = sunk(half - 5);
  const room = (y) => (y + half) ** 2 / Math.tan(lean) / 2 * 80;   // between the flat and the neutral plane, its low edge under that plane
  ok([over, below, deep].every((x) => x.state.status === 'ok' && sound(x.r) && !unnamed(x.r) && shells(x.r) === 1), 'one sound piece at each height', [over, below, deep].map((x) => [x.state, G.checkBody(x.r.mesh, { quick: true }).faults.map((q) => [q.kind, q.count])]));
  ok(rel(added(below), added(over), 0.01), 'the low edge a hundredth over and a hundredth under the neutral plane: nearly the same fill', [added(over), added(below)]);
  ok(added(deep) > room(half - 5) && added(deep) < 1.1 * room(half - 5), 'the low edge well under it: all the room under the flat is filled', [added(deep), room(half - 5)]);
}

section('a round side that starts on a flat face that faces down');
{
  /** Part of a round bar lying along Z, radius 30 about (0, y), from one angle to another; solid to its axis, or with a bore of radius 20. */
  const slice = (y, from, to, bore) => {
    const sk = S.newSketch(), p = (r, deg) => [r * Math.cos(deg * Math.PI / 180), y + r * Math.sin(deg * Math.PI / 180)];
    S.addArc(sk, [0, y], p(30, from), p(30, to));
    if (bore) { S.addLine(sk, p(30, to), p(20, to)); S.addArc(sk, [0, y], p(20, from), p(20, to)); S.addLine(sk, p(20, from), p(30, from)); }
    else { S.addLine(sk, p(30, to), [0, y]); S.addLine(sk, [0, y], p(30, from)); }
    return under(made(sk, 'extrude', { depth: 40 }), round);
  };
  // the side leans enough all over, so the fill had the flat's edge alone to hold on to: a wall as high as that edge, held on by a hundredth
  const alone = slice(30, 25, 90, false), arch = slice(12, 25, 205, true), lower = slice(30, -20, 90, false);
  ok(alone.state.status === 'error' && /along one edge only/.test(alone.state.message), 'a quarter round that starts above the angle: refused in words, no loose wall', alone.state);
  ok(arch.state.status === 'error' && /in pieces/.test(arch.state.message), 'an arch that leans, one foot high up: refused in words', arch.state);
  ok(lower.state.status === 'ok' && sound(lower.r) && shells(lower.r) === 1 && added(lower) > 1000, 'the same quarter round, its side carried on below the angle: filled', [lower.state, added(lower)]);
  // the room under an arch that leans is filled straight down from its top: under the higher foot that stood out beside the side
  for (const lean of [2, 10]) {
    const x = slice(40, lean, 180 + lean, true);
    const lo = [26, 56, 1], hi = [29.5, 60, 39];
    ok(x.state.status === 'ok' && sound(x.r) && inBox(x.r, lo, hi) < 1e-6 && inBox(x.r, [-hi[0], lo[1], 1], [-lo[0], hi[1], 39]) < 1e-6, `an arch that leans ${lean}°: nothing is added beside its round side`, [x.state, inBox(x.r, lo, hi), inBox(x.r, [-hi[0], lo[1], 1], [-lo[0], hi[1], 39])]);
  }
}

section('every flat face holds only its own triangles');
{
  const q = 0.3 * Math.PI / 180;
  const lean = under(made(circle(0, 0, 10), 'extrude', { depth: 100 }, { kind: 'fixed', n: [Math.sin(q), Math.cos(q), 0], o: [0, 10, 0] }), round);
  ok(lean.state.status === 'ok' && astray(lean.r).length === 0, 'a cylinder 0.3° off upright', [lean.state, astray(lean.r)]);
  const sk = S.newSketch(); S.addArc(sk, [0, 0], [0, -10], [0, 10]); S.addLine(sk, [0, 10], [0, -10]);
  const flat = under(made(sk, 'extrude', { depth: 20 }, { kind: 'fixed', n: [0, 1, 0], o: [0, 5, 0] }), round);
  ok(flat.state.status === 'ok' && astray(flat.r).length === 0 && !unnamed(flat.r) && sound(flat.r), 'an upright side with a flat on it', [flat.state, astray(flat.r)]);
}

section('the file');
{
  const o = lying(15);
  const { d, r } = under(o, round);
  ok(P.fileVersion(o.part) === 279 && P.VERSION >= 279, 'a part with such a draft says file version 279', P.fileVersion(o.part));
  const back = P.readPart(P.toJSON(o.part));
  ok(back.features.at(-1).kind === 'under' && rel(build(back).stats.volume, r.stats.volume, 1e-9), 'the type is saved and builds the same');
  const bad = JSON.parse(P.toJSON(o.part));
  bad.features.at(-1).kind = 'sideways';
  let said = '';
  try { P.readPart(bad); } catch (e) { said = e.message; }
  ok(/draft type is bad/.test(said), 'an unknown type is refused', said);
  delete d.kind;
  ok(P.fileVersion(o.part) < 161 && !('kind' in JSON.parse(P.toJSON(o.part)).features.at(-1)), 'the Neutral plane type writes no field and keeps its version');
  d.kind = null;   // what an edit by a script that empties the type leaves in the file
  let empty = null;
  try { empty = P.readPart(P.toJSON(o.part)).features.at(-1); } catch (e) { empty = e.message; }
  ok(empty?.type === 'draft' && !('kind' in empty), 'a file with an empty type opens as Neutral plane', empty);
}

section('a step that had another type');
{
  // the panel clears the fields of the old type; an edit by a script changes only the fields it names
  const o = lying(15), wide = under(lying(15), round).r.stats.volume;
  const { d, r } = under(o, round, { all: true });
  const back = P.readPart(P.toJSON(o.part));
  ok(rel(r.stats.volume, wide, 1e-9) && rel(build(back).stats.volume, wide, 1e-9), 'from Every wall from the parting plane: filled, in the open part as in the file', [r.stats.volume, build(back).stats.volume, wide]);
  delete d.all;
  Object.assign(d, { kind: 'parting', angle2: 3, edges: [], sides: 'both' });
  o.part.params = PR.emptyParams();
  ok(PR.setLink(o.part.params, PP.partAdapter, o.part, d.id + '.angle2', '2 + 1').ok, 'an equation drives the second angle of a Parting line draft');
  d.kind = 'under';
  let again = null, said = '';
  try { again = P.readPart(P.toJSON(o.part)); } catch (e) { said = e.message; }
  ok(again?.params?.links.length === 1 && rel(build(again).stats.volume, wide, 1e-9), 'from Parting line, its second angle driven by an equation: the file opens and is filled', said);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
