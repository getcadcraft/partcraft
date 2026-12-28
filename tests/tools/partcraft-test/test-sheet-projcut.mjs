#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sheet-projcut.mjs — 0.16 MW.1801: Projected cut (sheet-projcut.js): a sketch outline projected onto the walls, cut square
 * to the sheet and drawn exactly in the flat. Mesh kernel; sizes are checked against closed forms.
 *   node tools/partcraft-test/test-sheet-projcut.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const PI = Math.PI;
let pass = 0, fail = 0;
const ok = (c, name, extra = '') => { if (c) pass++; else { fail++; console.log('FAIL', name, extra); } };
const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;

const S = await import(DEV + 'sketch.js');
const P = await import(DEV + 'part.js');
const K = await import(DEV + 'kernel.js');
const B = await import(DEV + 'brep.js');
const U = await import(DEV + 'sheet-unfold.js');
const V = await import(DEV + 'vec.js');
const X = await import(DEV + 'export.js');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const front = { kind: 'base', name: 'front' }, top = { kind: 'base', name: 'top' };
const build = (part) => K.regenerate(part, M, { checkpoints: false });
const why = (r) => [...r.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => `${k}: ${x.message}`).join('; ');
const sketch = (part, draw, plane = front) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }); };
const flat = (part) => { const r = build(part); if (why(r)) throw new Error(why(r)); return { r, fl: U.flatFromRegen(part, r), st: U.sheetState(part, r).state }; };
const vol = (r) => r.stats.volume;
const msg = (r, f) => r.results.get(f.id)?.message || '';

/** A U channel: a web 40 wide with two 90° flanges, t = 2, r = 2, extruded 100. */
function channel() {
  const part = P.newPart('Channel');
  const s = sketch(part, (sk) => { S.addLine(sk, [-20, -30], [-20, 0]); S.addLine(sk, [-20, 0], [20, 0]); S.addLine(sk, [20, 0], [20, -30]); });
  P.addFeature(part, 'sheetbase', { sketch: s.id, t: 2, r: 2, k: 0.44, depth: 100 });
  const r = build(part);
  if (why(r)) throw new Error(why(r));
  return { part, s, r };
}
/** The plane above the channel (offset from Top). */
function above(part, y = 40) { return P.addFeature(part, 'plane', { method: 'offset', refs: [top], d: y, flip: false }); }
const planeOf = (pl) => ({ kind: 'ref', feature: pl.id });

const BA = (PI / 2) * (2 + 0.44 * 2);
/** A circle in a sketch on a plane above (at height y), at world (x, z). Top-plane coordinates are found from its frame. */
function circleAbove(part, x, z, r, y = 40) {
  const pl = above(part, y);
  const s = sketch(part, (sk) => S.addCircle(sk, [0, 0], 1), planeOf(pl));
  const fr = build(part).frames.get(s.id);
  const at = V.sub([x, fr.o[1], z], fr.o);
  const sk = S.newSketch(); S.addCircle(sk, [V.dot(at, fr.x), V.dot(at, fr.y)], r); s.sketch = sk;
  return { s, fr };
}
const projcut = (part, s, extra = {}) => P.addFeature(part, 'sheetprojcut', { sketch: s.id, through: 'all', flip: false, tol: 0.005, ...extra });
const segPoints = (g) => (g.type === 'line' ? [g.a, [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2], g.b] : g.type === 'poly' ? g.pts : g.type === 'circle' ? [0, 1, 2, 3].map((k) => [g.c[0] + g.r * Math.cos(k * PI / 2), g.c[1] + g.r * Math.sin(k * PI / 2)])
  : [0, 0.25, 0.5, 0.75, 1].map((k) => { const a = (g.a0 + (((g.a1 - g.a0) % 360 + 360) % 360) * k) * PI / 180; return [g.c[0] + g.r * Math.cos(a), g.c[1] + g.r * Math.sin(a)]; }));
/** The segments of the flat that are not on the outline of the uncut flat: the cut's. */
function added(before, after) {
  const xs = [before.box.x0, before.box.x1], ys = [before.box.y0, before.box.y1];
  return after.segs.filter((g) => segPoints(g).every((p) => p[0] > xs[0] + 0.5 && p[0] < xs[1] - 0.5 && p[1] > ys[0] + 0.5 && p[1] < ys[1] - 0.5));
}
/** The flat points of the cut mapped back onto the folded bend at x = ±16: their distance from the sketch circle, seen from above. */
function foldBack(st, segs, cx, cz, r, faceR) {
  const bends = st.pieces.filter((p) => p.k === 'bend');
  const pc = bends.reduce((a, b) => (Math.abs(b.sec.o[0] - cx) < Math.abs(a.sec.o[0] - cx) ? b : a));
  let worst = 0;
  for (const g of segs) for (const p of segPoints(g)) {
    const q = V.sub([p[0], p[1], 0], [pc.fm.fo[0], pc.fm.fo[1], 0]);
    const along = q[0] * pc.fm.fs[0] + q[1] * pc.fm.fs[1], d = q[0] * pc.fm.fd[0] + q[1] * pc.fm.fd[1];
    const psi = d / pc.ba * pc.theta, u = d < 0 ? d : faceR * Math.sin(psi);
    const w = V.add(V.add(pc.sec.o, V.mul(pc.sec.e, along)), V.mul(pc.sec.u, u));
    worst = Math.max(worst, Math.abs(Math.hypot(w[0] - cx, w[2] - cz) - r));
  }
  return { worst, pc };
}
/** The walls of a cut: the largest |cos| between a wall triangle's normal and the sheet's normal there (web or bend). */
function squareness(r, id, axisX) {
  const P3 = r.mesh.positions, I = r.mesh.indices;
  let worst = 0, n = 0;
  for (let q = 0; q < I.length / 3; q++) {
    const face = r.faces[r.mesh.triFace[q]];
    if (!face || !String(face.name).startsWith(id + '.cut')) continue;
    const [a, b, c] = [0, 1, 2].map((k) => { const i = I[q * 3 + k] * 3; return [P3[i], P3[i + 1], P3[i + 2]]; });
    const cr = V.cross(V.sub(b, a), V.sub(c, a));
    if (V.len(cr) < 1e-3) continue;
    const m = V.mul(V.add(V.add(a, b), c), 1 / 3);
    const sn = m[0] > axisX ? V.norm([m[0] - axisX, m[1] + 4, 0]) : [0, 1, 0];
    worst = Math.max(worst, Math.abs(V.dot(V.norm(cr), sn))); n++;
  }
  return { worst, n };
}

try {
  // ---- across the bend line of a U channel: the web's tangent line is x = 16
  const { part, r: r0 } = channel();
  const plain = U.flatFromRegen(part, r0);
  const { s } = circleAbove(part, 16, 50, 3);
  const f = projcut(part, s);
  const { r, fl, st } = flat(part);
  ok(vol(r0) - vol(r) > 40 && vol(r0) - vol(r) < 75, 'an opening is cut', vol(r0) - vol(r));
  const sq = squareness(r, f.id, 16);
  ok(sq.n > 20 && sq.worst < 0.09, 'the walls are square to the sheet (within a facet of the bend)', JSON.stringify(sq));
  const segs = added(plain, fl);
  const pts = segs.flatMap(segPoints);
  const { worst, pc } = foldBack(st, segs, 16, 50, 3, 4);
  ok(pts.length > 6 && worst <= 0.01, 'flat outline folds back onto the circle within 0.01 mm', worst);
  const across = pts.map((p) => (p[0] - pc.fm.fo[0]) * pc.fm.fd[0] + (p[1] - pc.fm.fo[1]) * pc.fm.fd[1]);
  const want = 3 + BA * Math.asin(3 / 4) / (PI / 2);
  ok(near(Math.max(...across) - Math.min(...across), want, 0.01), 'size across the bend follows the allowance', `${Math.max(...across) - Math.min(...across)} ${want}`);
  const info = r.results.get(f.id).info.projcut;
  ok(info.loops === 1, 'one closed outline', JSON.stringify(info.outline.map((l) => l.length)));
  ok(segs.length < 40 && segs.some((g) => g.type === 'arc'), 'the flat keeps arcs and lines, not triangle edges', segs.map((g) => g.type).join());
  const dxf = X.dxfFlat(fl).text.replace(/\r/g, '');
  ok(/\nARC\n/.test(dxf), 'DXF has arcs');
  ok(P.fileVersion(part) >= 274 && P.fileVersion(part) <= P.VERSION, 'the file says the new version', P.fileVersion(part));
  // save, reopen
  const back = P.readPart(JSON.parse(P.toJSON(part)));
  const b2 = flat(back.part || back);
  ok(near(vol(b2.r), vol(r), 1e-3) && b2.fl.segs.length === fl.segs.length, 'reopened and rebuilt the same', `${vol(b2.r)} ${vol(r)}`);
  // edit the sketch: the cut follows
  const circle = s.sketch.entities.find((e) => e.type === 'circle');
  circle.r = 2;
  const e2 = flat(part);
  const again = foldBack(e2.st, added(plain, e2.fl), 16, 50, 2, 4);
  ok(vol(e2.r) > vol(r) + 10 && again.worst <= 0.01, 'the cut follows the edited sketch', `${again.worst}`);
  // script words
  const Sc = await import(DEV + 'script.js');
  const text = Sc.partToScript(part).text, bp = Sc.scriptToPart(text), b3 = flat(bp.part || bp);
  ok(/sheetprojcut/.test(text) && near(vol(b3.r), vol(e2.r), 1e-3), 'script round trip', text);
  // the other way meets nothing
  f.flip = true;
  ok(/nothing is cut/.test(msg(build(part), f)), 'the other direction meets nothing', msg(build(part), f));
} catch (e) { ok(false, 'bend circle', e.stack); }

try {
  // ---- seen from below, the outline is taken on the inner face (radius 2): longer in the flat than on the sketch
  const { part, r: r0 } = channel();
  const plain = U.flatFromRegen(part, r0);
  const { s } = circleAbove(part, 16, 50, 1.9, -15);
  projcut(part, s, { flip: true });
  const { fl, st } = flat(part);
  const segs = added(plain, fl), { worst, pc } = foldBack(st, segs, 16, 50, 1.9, 2);
  const across = segs.flatMap(segPoints).map((p) => (p[0] - pc.fm.fo[0]) * pc.fm.fd[0] + (p[1] - pc.fm.fo[1]) * pc.fm.fd[1]);
  const want = 1.9 + BA * Math.asin(1.9 / 2) / (PI / 2);
  ok(worst <= 0.01 && near(Math.max(...across) - Math.min(...across), want, 0.01) && want > 3.8, 'inner face: longer than the diameter by the map', `${worst} ${Math.max(...across) - Math.min(...across)} ${want}`);
} catch (e) { ok(false, 'below', e.stack); }

try {
  // ---- a circle reaching past the outer face of the side flange: refused in words
  const { part } = channel();
  const { s } = circleAbove(part, 16, 50, 6);
  const f = projcut(part, s);
  ok(/runs along the projection/.test(msg(build(part), f)), 'edge-on wall refused', msg(build(part), f));
  f.flip = true;
  ok(/nothing is cut/.test(msg(build(part), f)), 'walls behind the sketch are not looked at', msg(build(part), f));
  // wholly on the web: a true circle stays a circle
  const { part: p2, r: r0 } = channel();
  const c = circleAbove(p2, 0, 50, 5);
  projcut(p2, c.s);
  const { r, fl } = flat(p2);
  ok(near(vol(r0) - vol(r), PI * 25 * 2, 0.05) && fl.segs.some((g) => g.type === 'circle' && near(g.r, 5, 1e-6)), 'a circle on the web is a circle', `${vol(r0) - vol(r)} ${fl.segs.map((g) => g.type)}`);
  // a slot right across: parts the channel
  const { part: p3 } = channel();
  const pl = above(p3);
  const sl = sketch(p3, (sk) => S.addRect(sk, [-100, -200], [100, 200]), planeOf(pl));
  const fr = build(p3).frames.get(sl.id), mid = V.dot(V.sub([0, fr.o[1], 50], fr.o), fr.y);
  const sk = S.newSketch(); S.addRect(sk, [-19, mid - 2], [19, mid + 2]); sl.sketch = sk;
  projcut(p3, sl);
  const r3 = build(p3);
  ok(why(r3) === '', 'a 38 wide slot over both bends builds', why(r3));
} catch (e) { ok(false, 'refusals', e.stack); }

try {
  // ---- First wall: a channel lying on its side has two flanges under each other
  const part = P.newPart('Side');
  const s = sketch(part, (sk) => { S.addLine(sk, [20, 0], [-20, 0]); S.addLine(sk, [-20, 0], [-20, -30]); S.addLine(sk, [-20, -30], [20, -30]); });
  P.addFeature(part, 'sheetbase', { sketch: s.id, t: 2, r: 2, k: 0.44, depth: 100 });
  const v0 = vol(build(part));
  const c = circleAbove(part, 0, 50, 5);
  const f = projcut(part, c.s);
  const all = v0 - vol(flat(part).r);
  f.through = 'first';
  const got = flat(part);
  ok(near(all, 2 * PI * 25 * 2, 0.1) && near(v0 - vol(got.r), PI * 25 * 2, 0.05), 'all cuts both flanges, first only the top one', `${all} ${v0 - vol(got.r)}`);
  ok(got.fl.segs.filter((g) => g.type === 'circle').length === 1, 'one circle in the flat');
} catch (e) { ok(false, 'first wall', e.stack); }

try {
  // ---- a rolled tube takes a slot
  const part = P.newPart('Tube');
  const s = sketch(part, (sk) => { S.addCircle(sk, [0, 0], 50); S.addCircle(sk, [0, 0], 48); });
  P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', depth: 150 });
  const r = build(part);
  const outer = r.faces.filter((f) => f.type === 'cylinder').sort((a, b) => b.r - a.r)[0];
  P.addFeature(part, 'sheetconvert', { face: B.faceRef(outer), r: 2, k: 0.44 });
  const v0 = vol(build(part));
  const c = circleAbove(part, 0, 75, 10, 80);
  const f = projcut(part, c.s, { through: 'first' });
  const one = flat(part);
  const d1 = v0 - vol(one.r);
  f.through = 'all';
  const two = flat(part);
  ok(d1 > PI * 100 * 2 * 0.95 && d1 < PI * 100 * 2 * 1.05 && near((v0 - vol(two.r)) / d1, 2, 0.05), 'tube: first wall one hole, all two', `${d1} ${v0 - vol(two.r)}`);
  ok(one.r.results.get(f.id).info.projcut && two.st.flatCuts.at(-1).loops.length === 2, 'two outlines in the flat', two.st.flatCuts.at(-1).loops.length);
  // folded back: the outline on the outer wall lands on the circle
  const pc = two.st.pieces[0], R = await import(DEV + 'sheet-roll.js'), F = await import(DEV + 'sheet-flatcut.js');
  let worst = 0;
  f.through = 'first';
  for (const l of flat(part).st.flatCuts.at(-1).loops) for (const p of l) { const [phi, y] = R.rollUnflat(pc, p); const w = F.wallPoint(pc, 2, phi, y, w0(pc, F)); worst = Math.max(worst, Math.abs(Math.hypot(w[0], w[2] - 75) - 10)); }
  ok(worst <= 0.01, 'tube outline folds back within 0.01 mm', worst);
  const dxf = X.dxfFlat(two.fl).text.replace(/\r/g, '');
  ok(/\nARC\n|POLYLINE/.test(dxf), 'tube DXF keeps curves');
} catch (e) { ok(false, 'tube', e.stack); }
/** The depth of a roll's outer face. */
function w0(pc, F) { const a = F.wallPoint(pc, 2, 0, 75, 0), b = F.wallPoint(pc, 2, 0, 75, 2); return Math.hypot(a[0], a[1]) > Math.hypot(b[0], b[1]) ? 0 : 2; }

try {
  // ---- a flange on a curved edge: refused in words
  const part = P.newPart('Round');
  const s = sketch(part, (sk) => S.addCircle(sk, [0, 0], 30), top);
  P.addFeature(part, 'sheetbase', { sketch: s.id, t: 1, r: 1, k: 0.44 });
  const r = build(part);
  const edge = r.edges.filter((e) => e.circ).sort((a, b) => b.at[1] - a.at[1])[0];
  P.addFeature(part, 'sheetflange', { edge: B.edgeRef(edge), angle: 90, length: 10 });
  const r1 = build(part);
  if (why(r1)) throw new Error(why(r1));
  const c = circleAbove(part, 30, 0, 3);
  const f = projcut(part, c.s);
  ok(/curved edge/.test(msg(build(part), f)), 'curved-edge flange refused', msg(build(part), f));
} catch (e) { ok(false, 'curved', e.stack); }

try {
  // ---- a jog is two straight bends: a round hole over both
  const part = P.newPart('Jogged');
  const s = sketch(part, (sk) => S.addRect(sk, [0, 0], [100, 60]));
  P.addFeature(part, 'sheetbase', { sketch: s.id, t: 1, r: 2, k: 0.44 });
  const ln = sketch(part, (sk) => S.addLine(sk, [50, -5], [50, 65]));
  P.addFeature(part, 'sheetjog', { sketch: ln.id, offset: 6, angle: 45, r: null, flip: true, swap: false });
  const r0 = build(part);
  if (why(r0)) throw new Error(why(r0));
  const st0 = U.sheetState(part, r0).state, bends = st0.pieces.filter((p) => p.k === 'bend');
  const mid = (bends[0].sec.o[0] + bends[1].sec.o[0]) / 2;
  const plain = U.flatFromRegen(part, r0);
  const cs = sketch(part, (sk) => S.addCircle(sk, [mid, 30], 10));
  projcut(part, cs, { flip: true });
  const { r, fl, st } = flat(part);
  const loops = st.flatCuts.at(-1).loops;
  ok(bends.length === 2 && loops.length === 1 && vol(r0) - vol(r) > PI * 100 * 0.95 && vol(r0) - vol(r) < PI * 100 * 1.25, 'jog: one opening over both bends', `${bends.length} ${loops.length} ${vol(r0) - vol(r)}`);
  ok(fl.area < plain.area - PI * 100, 'jog: the flat loses at least the circle', `${plain.area - fl.area}`);
} catch (e) { ok(false, 'jog', e.stack); }

try {
  // ---- a closed hem, a formed shape and a cut that parts the sheet: refused in words
  const part = P.newPart('Hemmed');
  const s = sketch(part, (sk) => S.addRect(sk, [0, 0], [100, 60]), top);
  P.addFeature(part, 'sheetbase', { sketch: s.id, t: 1, r: 1, k: 0.44 });
  const r = build(part);
  const edge = r.edges.filter((e) => !e.circ && e.a && Math.abs(e.a[0] - 100) < 1e-6 && Math.abs(e.b[0] - 100) < 1e-6).sort((a, b) => b.a[1] - a.a[1])[0];
  P.addFeature(part, 'sheethem', { edge: B.edgeRef(edge), hem: 'closed', length: 10, offsets: [0, 0] });
  const r1 = build(part);
  if (why(r1)) throw new Error(why(r1));
  const bb = r1.stats.bbox;
  const c = circleAbove(part, bb.max[0] - 0.5, (bb.min[2] + bb.max[2]) / 2, 4, 40);
  const f = projcut(part, c.s);
  ok(/closed hem|runs along/.test(msg(build(part), f)), 'closed hem refused', msg(build(part), f));
  const c2 = circleAbove(part, 30, (bb.min[2] + bb.max[2]) / 2, 1, 40);
  const sk = c2.s.sketch, at = sk.entities.find((e) => e.type === 'circle'), ctr = sk.entities.find((e) => e.id === at.c);
  const cut2 = S.newSketch(); S.addRect(cut2, [ctr.x - 1, ctr.y - 200], [ctr.x + 1, ctr.y + 200]); c2.s.sketch = cut2;
  f.sketch = c2.s.id; f.id && part.features.splice(part.features.indexOf(f), 1); part.features.push(f);
  ok(/separate pieces/.test(msg(build(part), f)), 'a cut that parts the sheet is refused', msg(build(part), f));
} catch (e) { ok(false, 'hem', e.stack); }

try {
  // ---- a cone shell: seen along its axis' normal, and folded back
  const part = P.newPart('Cone');
  const off = 1.5 * Math.hypot(1, 30 / 80);
  const s = sketch(part, (sk) => { const pts = [[60, 0], [30, 80], [30 - off, 80], [60 - off, 0]]; pts.forEach((p, i) => S.addLine(sk, p, pts[(i + 1) % 4])); S.addLine(sk, [0, 0], [0, 80]); sk.entities[sk.entities.length - 1].construction = true; });
  P.addFeature(part, 'revolve', { sketch: s.id, op: 'add', angle: 359, axis: s.sketch.entities.find((e) => e.construction).id });
  const r = build(part);
  const big = r.faces.filter((f) => f.type === 'cone').sort((a, b) => Math.hypot(b.at[0], b.at[2]) - Math.hypot(a.at[0], a.at[2]))[0];
  P.addFeature(part, 'sheetconvert', { face: B.faceRef(big), r: 2, k: 0.44 });
  const v0 = vol(build(part));
  const cs = sketch(part, (sk) => S.addCircle(sk, [0, 40], 8));
  const R = await import(DEV + 'sheet-roll.js'), F = await import(DEV + 'sheet-flatcut.js');
  const f = projcut(part, cs, { through: 'first' });
  let got = build(part);
  if (why(got)) { f.flip = true; got = build(part); }
  const g = flat(part), pc = g.st.pieces[0], d = v0 - vol(g.r);
  ok(d > PI * 64 * 1.5 * 0.9 && d < PI * 64 * 1.5 * 1.4, 'cone: an opening', d);
  const outer = (() => { const a = F.wallPoint(pc, 1.5, 0, 40, 0), b = F.wallPoint(pc, 1.5, 0, 40, 1.5); return Math.hypot(a[0], a[2]) < Math.hypot(b[0], b[2]) ? 0 : 1.5; })();   // the sketch plane runs through the axis: the inner face comes first
  let worst = 0;
  for (const l of g.st.flatCuts.at(-1).loops) for (const p of l) { const [phi, y] = R.rollUnflat(pc, p); const w = F.wallPoint(pc, 1.5, phi, y, outer); worst = Math.max(worst, Math.abs(Math.hypot(w[0], w[1] - 40) - 8)); }
  ok(worst <= 0.01, 'cone outline folds back within 0.01 mm', worst);
} catch (e) { ok(false, 'cone', e.stack); }

try {
  // ---- a contour roll whose section is a line and an arc
  const part = P.newPart('Curved roll');
  const s = sketch(part, (sk) => { S.addLine(sk, [0, 0], [0, 10], { construction: true }); const l = S.addLine(sk, [50, 0], [50, 60]); S.addArc(sk, [35, 60], l.p2, [35, 75]); });
  P.addFeature(part, 'sheetroll', { sketch: s.id, t: 1, r: 2, k: 0.44, angle: 180 });
  const r = build(part);
  if (why(r)) throw new Error(why(r));
  const v0 = vol(r), bb = r.stats.bbox;
  const cs = sketch(part, (sk) => S.addCircle(sk, [10, 62], 7));
  const f = projcut(part, cs, { through: 'first' });
  let got = build(part);
  if (why(got)) { f.flip = true; got = build(part); }
  const g = flat(part), d = v0 - vol(g.r);
  ok(d > PI * 49 * 0.9 && d < PI * 49 * 2 && g.st.flatCuts.at(-1).loops.length === 1, 'curved roll section: one opening', `${d} ${JSON.stringify(bb)} ${g.st.flatCuts.at(-1).loops.length}`);
} catch (e) { ok(false, 'arc roll', e.stack); }

console.log(`sheet projected cut: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
