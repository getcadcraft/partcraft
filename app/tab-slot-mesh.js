/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tab-slot-mesh.js — 0.15 MW.753: the Tab and slot feature on the mesh kernel. Our own design.
 * The default kernel keeps one solid, so two plates that touch are already one. The joint is therefore read from the body as it stands:
 *   1. plate B is the flat face picked second; plate A stands on it, square to it;
 *   2. the joint is plate A's cross-section just above that face, under the face picked first: a rectangle, as long as the joint and
 *      as thick as plate A. Where walls meet and the section is not one rectangle, the picked face's own lower edge is used;
 *   3. plate B's thickness is measured straight down under the tabs;
 *   4. slots are cut through B (the gap wider on every side), tabs as long as B is thick are added to A, and round corner reliefs
 *      (optional) are cut at the slot corners and at the tab roots. Faces: `<id>.tip`, `<id>.tab:<i>:<end>`, `<id>.slot:<i>:<end>`.
 * Style 'finger' (MW.857, fingerJoint below): two plates meeting at a corner. Overlapped or butted, the solid is the same L, so the
 *   joint is read from it: each picked face is a large face of its plate, the thickness is measured behind it, and an arm of each
 *   plate must leave the corner on one side only (both sides = a T). The corner is split along the joint into equal fingers that
 *   go to A and B in turn; only cuts are made. Each finger is the gap narrower than its place and each notch the gap wider and
 *   deeper, so the gap stands between every pair of facing sides. Faces: `<id>.side:<i>:<end>`, `<id>.seat:<a|b>`.
 * tabSlotPlates() takes the finished body apart again into the two plates (for one flat drawing each).
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { tabSlotProblem, tabLayout, fingerLayout, isFinger } from './tab-slot.js';
import { t } from './i18n.js';

const LIFT = 0.01;     // the section of plate A is taken this far above plate B's face
const TOUCH = 0.01;    // mm: plate A this close to plate B's face stands on it
const OVER = 0.01;     // a slot cut goes this far past plate B's back
const SKIN = 0.002;    // ... and this far up into plate A, which is put back with the tabs, so no skin is left
const R = (v) => +Number(v).toFixed(3);

const area2 = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
function inside(p, loop) {
  let odd = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i], b = loop[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (p[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1])) odd = !odd;
  }
  return odd;
}

/** The loop's corners only: points on top of each other or on a straight run are dropped. */
function corners(loop) {
  let q = loop.filter((p, i) => { const r = loop[(i + 1) % loop.length]; return Math.hypot(p[0] - r[0], p[1] - r[1]) > 1e-4; });
  for (let again = true; again && q.length > 3;) {
    again = false;
    for (let i = 0; i < q.length; i++) {
      const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length];
      const ac = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      if (Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / ac < 1e-4) { q.splice(i, 1); again = true; break; }
    }
  }
  return q;
}

/** A four-cornered square loop → { mid: [x, y], u: [x, y] (along the long side), L, th }, else null. */
export function rectangleOf(loop) {
  const q = corners(loop);
  if (q.length !== 4) return null;
  const e = q.map((p, i) => { const r = q[(i + 1) % 4]; return [r[0] - p[0], r[1] - p[1]]; });
  const l = e.map((x) => Math.hypot(...x));
  for (let i = 0; i < 4; i++) { const a = e[i], b = e[(i + 1) % 4]; if (Math.abs(a[0] * b[0] + a[1] * b[1]) > 1e-4 * l[i] * l[(i + 1) % 4]) return null; }
  const long = l[0] + l[2] >= l[1] + l[3] ? 0 : 1;
  return { mid: [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2], u: [e[long][0] / l[long], e[long][1] / l[long]], L: (l[long] + l[long + 2]) / 2, th: (l[1 - long] + l[3 - long]) / 2 };
}

/** First triangle from p along dir: { d, n } (distance, the triangle's outward normal) or null. */
function ray(mesh, p, dir) {
  const P = mesh.positions, I = mesh.indices;
  let best = null;
  for (let k = 0; k < I.length; k += 3) {
    const i = I[k] * 3, j = I[k + 1] * 3, m = I[k + 2] * 3;
    const e1 = [P[j] - P[i], P[j + 1] - P[i + 1], P[j + 2] - P[i + 2]], e2 = [P[m] - P[i], P[m + 1] - P[i + 1], P[m + 2] - P[i + 2]];
    const h = V.cross(dir, e2), det = V.dot(e1, h);
    if (Math.abs(det) < 1e-12) continue;
    const s = [p[0] - P[i], p[1] - P[i + 1], p[2] - P[i + 2]], u = V.dot(s, h) / det;
    if (u < -1e-9 || u > 1 + 1e-9) continue;
    const q = V.cross(s, e1), v = V.dot(dir, q) / det;
    if (v < -1e-9 || u + v > 1 + 1e-9) continue;
    const d = V.dot(e2, q) / det;
    if (d > 1e-9 && (!best || d < best.d)) best = { d, n: V.norm(V.cross(e1, e2)) };
  }
  return best;
}

/** World → frame coordinates, as a matrix for Manifold.transform. */
const toLocal = (F) => [F.x[0], F.y[0], F.n[0], 0, F.x[1], F.y[1], F.n[1], 0, F.x[2], F.y[2], F.n[2], 0, -V.dot(F.o, F.x), -V.dot(F.o, F.y), -V.dot(F.o, F.n), 1];
const box = (M, T, lo, hi) => T(T(M.Manifold.cube([hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], false)).translate(lo));
const unionOf = (M, T, list) => (list.length === 1 ? list[0] : T(M.Manifold.union(list)));

const INSET = 0.005;   // mm: how far off a face a finger joint looks for material

/** Is point p inside the closed mesh? The first triangle along a slanting ray looks out of the solid. */
function solidAt(mesh, p) {
  const dir = [0.5377, 0.6203, 0.5708], d = V.norm(dir), hit = ray(mesh, p, d);
  return !!hit && V.dot(hit.n, d) > 0;
}

/** The thickness behind the flat face `tris` (its triangles' corners), outward normal n: null when it cannot be measured. */
function thickness(mesh, tris, n) {
  const back = V.mul(n, -1), found = new Map();
  let samples = 0;
  const step = Math.max(1, Math.floor(tris.length / 200));
  for (let k = 0; k < tris.length; k += step) {
    const c = tris[k];
    for (const w of [[0.34, 0.33, 0.33], [0.82, 0.09, 0.09], [0.09, 0.82, 0.09], [0.09, 0.09, 0.82]]) {
      const p = [0, 1, 2].map((q) => w[0] * c[0][q] + w[1] * c[1][q] + w[2] * c[2][q]);
      const hit = ray(mesh, V.add(p, V.mul(back, 1e-4)), back);
      if (!hit || V.dot(hit.n, back) < 0.999999) continue;
      const d = +(hit.d + 1e-4).toFixed(3);
      found.set(d, (found.get(d) || 0) + 1);
      samples++;
    }
  }
  const list = [...found].sort((a, b) => a[0] - b[0]);
  return (list.find(([, c]) => c >= Math.max(2, samples / 10)) || list[0])?.[0] ?? null;
}

/** Fingers [s0, s1] along the joint, from its middle; the first is plate A's. */
const fingers = (L, n) => Array.from({ length: n }, (_, i) => ({ i, a: i % 2 === 0, s0: -L / 2 + (L * i) / n, s1: -L / 2 + (L * (i + 1)) / n }));

/** A box in the joint's frame: s along the joint, p through plate A from its outer face, q through plate B from its outer face. */
const pbox = (M, T, py, s, p, q) => box(M, T, [s[0], Math.min(py * p[0], py * p[1]), q[0]], [s[1], Math.max(py * p[0], py * p[1]), q[1]]);

export function installTabSlotMesh(FEATURES, { fail, bodyFaces, findFace }) {
  /** Style 'finger': the picked faces fa (plate A) and fb (plate B) are large faces of two plates that meet at a corner. */
  const fingerJoint = (f, ctx, B, ia, ib) => {
    const M = ctx.M, T = ctx.T;
    const fa = B.faces[ia], fb = B.faces[ib];
    const na = V.norm(fa.n), nb = V.norm(fb.n);
    if (Math.abs(V.dot(na, nb)) > 1e-4) fail(t('tabslot.err.finger_square'));
    const P = B.mesh.positions, I = B.mesh.indices;
    const trisOf = (face) => {
      const out = [];
      for (let ti = 0; ti < I.length / 3; ti++) if (B.triFace[ti] === face) out.push([0, 1, 2].map((k) => { const v = I[ti * 3 + k] * 3; return [P[v], P[v + 1], P[v + 2]]; }));
      return out;
    };
    const ta = trisOf(ia), tb = trisOf(ib);
    if (!ta.length) fail(t('tabslot.err.face_gone', { face: f.faces[0].name }));
    if (!tb.length) fail(t('tabslot.err.face_gone', { face: f.faces[1].name }));
    let u = V.norm(V.cross(na, nb));
    const big = [0, 1, 2].reduce((k, i) => (Math.abs(u[i]) > Math.abs(u[k]) + 1e-9 ? i : k), 0);
    if (u[big] < 0) u = V.mul(u, -1);
    const along = (tris, d) => tris.flatMap((c) => c.map((p) => V.dot(p, d)));
    const mean = (list) => list.reduce((s, x) => s + x, 0) / list.length;
    const range = (list) => list.reduce((r, x) => [Math.min(r[0], x), Math.max(r[1], x)], [Infinity, -Infinity]);
    const facea = mean(along(ta, na)), faceb = mean(along(tb, nb));
    const tA = thickness(B.mesh, ta, na), tB = thickness(B.mesh, tb, nb);
    if (tA === null || tB === null) fail(t('tabslot.err.finger_plate'));
    const ra = range(along(ta, u)), rb = range(along(tb, u));
    const lo = Math.max(ra[0], rb[0]), hi = Math.min(ra[1], rb[1]);
    if (!(hi - lo > 0.01)) fail(t('tabslot.err.finger_corner'));
    if (Math.abs(ra[0] - rb[0]) > 0.01 || Math.abs(ra[1] - rb[1]) > 0.01) fail(t('tabslot.err.finger_ends', { a: R(ra[1] - ra[0]), b: R(rb[1] - rb[0]) }));
    const L = +(hi - lo).toFixed(5);

    // which way each arm leaves the corner: looked for at nine places along the joint, so a hole does not decide it
    const some = (p, q) => {
      let n = 0;
      for (let k = 0; k < 9; k++) if (solidAt(B.mesh, V.add(V.add(V.mul(na, p), V.mul(nb, q)), V.mul(u, lo + (L * (k + 0.5137)) / 9)))) n++;
      return n >= 5;
    };
    const ma = facea - tA / 2, mb = faceb - tB / 2;
    const aUp = some(ma, faceb + INSET), aDown = some(ma, faceb - tB - INSET);
    const bUp = some(facea + INSET, mb), bDown = some(facea - tA - INSET, mb);
    if (aUp && aDown) fail(t('tabslot.err.finger_middle_b'));   // plate A goes on past both faces of B
    if (bUp && bDown) fail(t('tabslot.err.finger_middle_a'));
    if (!(aUp || aDown) || !(bUp || bDown)) fail(t('tabslot.err.finger_corner'));
    const cx = Math.min(0.02, tA / 10), cy = Math.min(0.02, tB / 10);
    for (const p of [facea - cx, ma, facea - tA + cx]) for (const q of [faceb - cy, mb, faceb - tB + cy]) if (!some(p, q)) fail(t('tabslot.err.finger_flush'));

    const lay = fingerLayout(f, L, Math.min(tA, tB));
    if (lay.err) fail(t(lay.err[0], lay.err[1]));
    const n = lay.n, len = lay.len, gap = f.gap, r = f.relief / 2, h = gap / 2;

    // the joint's frame: x along the joint, z from plate B's outer face into the corner; p runs from plate A's outer face, along y or against it
    const dp = bUp ? na : V.mul(na, -1), dq = aUp ? nb : V.mul(nb, -1);
    const pOut = bUp ? facea - tA : facea, qOut = aUp ? faceb - tB : faceb;
    const o = V.add(V.add(V.mul(u, lo + L / 2), V.mul(na, pOut)), V.mul(nb, qOut));
    const J = { o, x: u, y: V.norm(V.cross(dq, u)), n: dq };
    const py = V.dot(J.y, dp) > 0 ? 1 : -1;
    const at = (s, p, q) => V.add(J.o, V.add(V.add(V.mul(J.x, s), V.mul(J.y, py * p)), V.mul(J.n, q)));
    const jm = V.frameMatrix(J);
    const place = (m) => T(m.transform(jm));
    const res = Math.max(16, Math.min(720, Math.round(ctx.part.resolution || 64)));
    const plane = (name, nn, p) => ({ ...MF.plane(name, nn, p), noSpread: true });
    const cuts = [], surfs = [], reliefs = [], reliefSurfs = [];
    const list = fingers(L, n);
    const ends = (s0, s1) => [s0 <= -L / 2 + 1e-9 ? -L / 2 - OVER : s0, s1 >= L / 2 - 1e-9 ? L / 2 + OVER : s1];
    for (const g of list) {
      // where this finger's plate goes to the corner, the other plate's notch bottoms out the gap beyond it
      if (gap > 0) {
        const s = ends(g.s0 - h, g.s1 + h);
        cuts.push(place(g.a ? pbox(M, T, py, s, [tA, tA + gap], [-OVER, tB + SKIN]) : pbox(M, T, py, s, [-OVER, tA + SKIN], [tB, tB + gap])));
        if (g.i > 0) {
          cuts.push(place(pbox(M, T, py, [g.s0 - h, g.s0 + h], [-OVER, tA], [-OVER, tB])));
          surfs.push(plane(`${f.id}.side:${g.i - 1}:1`, J.x, at(g.s0 - h, 0, 0)));              // i18n-ignore: face names (identifiers)
          surfs.push(plane(`${f.id}.side:${g.i}:0`, V.mul(J.x, -1), at(g.s0 + h, 0, 0)));       // i18n-ignore: face names (identifiers)
        }
      }
    }
    if (gap > 0) {
      const ep = V.mul(J.y, py);
      surfs.push(plane(`${f.id}.seat:b`, V.mul(ep, -1), at(0, tA + gap, 0)), plane(`${f.id}.seat:a`, V.mul(J.n, -1), at(0, 0, tB + gap)));   // i18n-ignore: face names (identifiers)
      surfs.push(plane(`${f.id}.face:a`, ep, at(0, tA, 0)), plane(`${f.id}.face:b`, J.n, at(0, 0, tB)));                                  // i18n-ignore: face names (identifiers)
    }
    if (r > 0) {
      const k = Math.SQRT1_2 * r, far = L + tA + tB + 2 * r + 10;
      for (const g of list) {
        // the notch for this finger is in the other plate; its two inside corners (none where the joint ends) get a round cutter's circle
        for (const [e, corner, into] of [[0, g.s0 - h, 1], [1, g.s1 + h, -1]]) {
          if (Math.abs(e ? g.s1 : g.s0) > L / 2 - 1e-6) continue;
          const s = corner + into * k;
          const mine = [g.s0 + h, g.s1 - h];   // the finger itself keeps its material
          let cyl, keep, surf;
          if (g.a) {   // in plate B: a cylinder through plate B
            const p = tA + gap - k;
            cyl = T(T(M.Manifold.cylinder(tB + OVER + SKIN, r, r, res, false)).translate([s, py * p, -OVER]));
            keep = pbox(M, T, py, mine, [-far, tA], [-far, far]);
            surf = MF.cylinder(`${f.id}.relief:${g.i}:${e}`, at(s, p, 0), J.n, r);   // i18n-ignore: face names (identifiers)
          } else {     // in plate A: a cylinder through plate A
            const q = tB + gap - k, long = tA + OVER + SKIN;
            const c = T(T(M.Manifold.cylinder(long, r, r, res, false)).rotate([-90, 0, 0]));
            cyl = T(c.translate([s, py > 0 ? -OVER : -long + OVER, q]));
            keep = pbox(M, T, py, mine, [-far, far], [-far, tB]);
            surf = MF.cylinder(`${f.id}.relief:${g.i}:${e}`, at(s, 0, q), J.y, r);   // i18n-ignore: face names (identifiers)
          }
          reliefs.push(place(T(cyl.subtract(keep))));
          reliefSurfs.push(surf);
        }
      }
    }
    const tools = [];
    if (cuts.length) tools.push({ m: unionOf(M, T, cuts), op: 'cut', surfs });
    if (reliefs.length) tools.push({ m: unionOf(M, T, reliefs), op: 'cut', surfs: reliefSurfs });
    for (const tl of tools) if (tl.m.status() !== 'NoError' || tl.m.isEmpty()) fail(t('tabslot.err.not_solid'));
    return { info: { style: 'finger', count: n, len, gap, tA, tB, L, joint: J, py }, tools };
  };

  FEATURES.tabslot = (f, ctx) => {
    const prob = tabSlotProblem(f);
    if (prob) fail(t(prob[0], prob[1] || {}));
    if (!ctx.body) fail(t('tabslot.err.no_body'));
    if (f.faces.length !== 2) fail(t('tabslot.err.two_faces'));
    const M = ctx.M, T = ctx.T;
    const res = Math.max(16, Math.min(720, Math.round(ctx.part.resolution || 64)));
    const B = bodyFaces(ctx);
    const [ia, ib] = f.faces.map((ref) => {
      const i = findFace(B.faces, ref);
      if (i < 0) fail(t('tabslot.err.face_gone', { face: ref.name }));
      return i;
    });
    if (ia === ib) fail(t('tabslot.err.two_faces'));
    const fa = B.faces[ia], fb = B.faces[ib];
    if (isFinger(f)) {
      if (fb.type !== 'plane') fail(t('tabslot.err.b_not_flat'));
      if (fa.type !== 'plane') fail(t('tabslot.err.a_not_flat'));
      return fingerJoint(f, ctx, B, ia, ib);
    }
    if (fb.type !== 'plane') fail(t('tabslot.err.b_not_flat'));
    if (fa.type !== 'plane') fail(t('tabslot.err.a_not_flat'));
    const nb = V.norm(fb.n), na = V.norm(fa.n), lean = V.dot(na, nb);
    const side = Math.abs(lean) < 1e-4;
    if (!side && Math.abs(lean) < 1 - 1e-6) fail(t('tabslot.err.not_square'));

    // the frame of plate B's face, and plate A's face in it
    const G = V.frameFor(nb, fb.o);
    const local = (p) => { const d = V.sub(p, G.o); return [V.dot(d, G.x), V.dot(d, G.y), V.dot(d, nb)]; };
    const P = B.mesh.positions, I = B.mesh.indices, tris = [], pts = [];
    for (let ti = 0; ti < I.length / 3; ti++) {
      if (B.triFace[ti] !== ia) continue;
      const c = [0, 1, 2].map((k) => { const v = I[ti * 3 + k] * 3; return local([P[v], P[v + 1], P[v + 2]]); });
      pts.push(...c);
      tris.push([(c[0][0] + c[1][0] + c[2][0]) / 3, (c[0][1] + c[1][1] + c[2][1]) / 3]);
    }
    if (!pts.length) fail(t('tabslot.err.face_gone', { face: f.faces[0].name }));
    const minH = Math.min(...pts.map((p) => p[2])), maxH = Math.max(...pts.map((p) => p[2]));
    if (side && minH > TOUCH) fail(t('tabslot.err.apart', { d: R(minH) }));
    if (side && maxH < TOUCH) fail(t('tabslot.err.apart_plain'));

    // the section of the body just above plate B's face, and the piece of it under plate A's face
    const down = side ? [-V.dot(na, G.x), -V.dot(na, G.y)] : [0, 0];
    const section = T(T(ctx.body.transform(toLocal({ ...G, n: nb }))).slice(LIFT)).toPolygons().map((l) => l.map((p) => [p[0], p[1]]));
    let loop = null;
    for (const c of tris) {
      const p = [c[0] + down[0] * 0.05, c[1] + down[1] * 0.05];
      const outer = section.filter((l) => area2(l) > 0 && inside(p, l)).sort((a, b) => area2(a) - area2(b))[0];
      if (outer && !section.some((h) => area2(h) < 0 && inside(p, h))) { loop = outer; break; }
    }
    if (!loop) fail(t('tabslot.err.apart_plain'));
    const holed = section.some((h) => area2(h) < 0 && h.every((p) => inside(p, loop)));
    let joint = holed ? null : rectangleOf(loop);
    if (!joint && side) {
      // walls that meet: the picked face's own lower edge, as long as it is, and plate A's thickness behind it
      const u = V.norm(V.cross(nb, na)), u2 = [V.dot(u, G.x), V.dot(u, G.y)];
      const low = pts.filter((p) => p[2] < 2 * TOUCH);
      const along = low.map((p) => p[0] * u2[0] + p[1] * u2[1]);
      if (low.length > 1) {
        const lo = Math.min(...along), hi = Math.max(...along), a = (lo + hi) / 2, c = low[0][0] * down[0] + low[0][1] * down[1];
        const at = [a * u2[0] + c * down[0], a * u2[1] + c * down[1]];
        const from = V.add(V.add(G.o, V.add(V.mul(G.x, at[0] + down[0] * 1e-4), V.mul(G.y, at[1] + down[1] * 1e-4))), V.mul(nb, Math.min(0.2, maxH / 2)));
        const hit = ray(B.mesh, from, V.mul(na, -1));
        if (hit && hi - lo > hit.d) {
          const th = hit.d + 1e-4;
          joint = { mid: [at[0] + down[0] * th / 2, at[1] + down[1] * th / 2], u: u2, L: hi - lo, th };
        }
      }
    }
    if (!joint) fail(t('tabslot.err.a_not_strip'));
    const tA = joint.th, L = joint.L;

    // the joint's own frame: x along it (from the end with the smaller coordinate), z away from plate B, origin in its middle
    let ux = V.add(V.mul(G.x, joint.u[0]), V.mul(G.y, joint.u[1]));
    const big = [0, 1, 2].reduce((k, i) => (Math.abs(ux[i]) > Math.abs(ux[k]) + 1e-9 ? i : k), 0);
    if (ux[big] < 0) ux = V.mul(ux, -1);
    ux = V.norm(ux);
    const J = { o: V.add(G.o, V.add(V.mul(G.x, joint.mid[0]), V.mul(G.y, joint.mid[1]))), x: ux, y: V.norm(V.cross(nb, ux)), n: nb };
    const at = (s, v, n) => V.add(J.o, V.add(V.add(V.mul(J.x, s), V.mul(J.y, v)), V.mul(J.n, n)));

    const lay = tabLayout(f, L);
    if (lay.err) fail(t(lay.err[0], lay.err[1]));
    const len = lay.len, centers = lay.centers.map((c) => c - L / 2), gap = f.gap, r = f.relief / 2;

    // plate B's thickness, straight down under each tab
    const depths = [], bare = [];
    let slanted = 0;
    centers.forEach((c, i) => {
      let has = false;
      for (const ds of [-0.443, 0.0137, 0.437]) for (const dv of [-0.213, 0.271]) {
        const hit = ray(B.mesh, at(c + ds * len, dv * tA, -0.001), V.mul(nb, -1));
        if (!hit) continue;
        const k = V.dot(hit.n, nb);
        if (k < -0.999999) { depths.push(hit.d + 0.001); has = true; } else if (k < 0.999999) slanted++;
      }
      if (!has) bare.push(i + 1);
    });
    if (slanted > depths.length) fail(t('tabslot.err.b_uneven'));
    if (!depths.length) fail(t('tabslot.err.no_b'));
    depths.sort((a, b) => a - b);
    const tB = +depths[depths.length >> 1].toFixed(5);   // the mesh holds positions in 32 bits: the last digits are not the part's
    const warn = [];
    if (bare.length) warn.push(t('tabslot.warn.bare', { tabs: bare.join(', ') }));
    if (depths.some((d) => Math.abs(d - tB) > 0.01)) warn.push(t('tabslot.warn.thickness', { t: R(tB) }));

    // the tools, in the joint's frame
    const jm = V.frameMatrix(J);
    const place = (m) => T(m.transform(jm));
    const k = Math.SQRT1_2 * r;
    const cuts = [], adds = [], roots = [], cutSurfs = [], addSurfs = [], rootSurfs = [];
    const plane = (name, n, p) => ({ ...MF.plane(name, n, p), noSpread: true });
    for (const [s, what] of [[-1, 1], [1, 2]]) {
      cutSurfs.push(plane(`${f.id}.slotside:${what}`, V.mul(J.y, -s), at(0, s * (tA / 2 + gap), 0)));   // i18n-ignore: face names (identifiers)
      addSurfs.push(plane(`${f.id}.tabside:${what}`, V.mul(J.y, s), at(0, s * tA / 2, 0)));             // i18n-ignore: face names (identifiers)
    }
    addSurfs.push(plane(`${f.id}.tip`, V.mul(nb, -1), at(0, 0, -tB)));
    centers.forEach((c, i) => {
      const s0 = c - len / 2, s1 = c + len / 2, hw = tA / 2 + gap;
      cuts.push(place(box(M, T, [s0 - gap, -hw, -tB - OVER], [s1 + gap, hw, SKIN])));
      adds.push(place(box(M, T, [s0, -tA / 2, -tB], [s1, tA / 2, 2 * SKIN])));
      const r0 = Math.max(-L / 2, s0 - gap - r), r1 = Math.min(L / 2, s1 + gap + r);
      adds.push(place(box(M, T, [r0, -tA / 2, 0], [r1, tA / 2, 2 * SKIN])));   // plate A, put back where the slot cut reached into it
      for (const [e, sgn] of [[0, -1], [1, 1]]) {
        cutSurfs.push(plane(`${f.id}.slot:${i}:${e}`, V.mul(J.x, -sgn), at(sgn < 0 ? s0 - gap : s1 + gap, 0, 0)));   // i18n-ignore: face names (identifiers)
        addSurfs.push(plane(`${f.id}.tab:${i}:${e}`, V.mul(J.x, sgn), at(sgn < 0 ? s0 : s1, 0, 0)));                 // i18n-ignore: face names (identifiers)
      }
      if (r > 0) {
        for (const [es, sx] of [[0, -1], [1, 1]]) {
          for (const [ev, sy] of [[0, -1], [1, 1]]) {
            const cx = (sx < 0 ? s0 - gap : s1 + gap) - sx * k, cy = sy * hw - sy * k;
            cuts.push(place(T(T(M.Manifold.cylinder(tB + OVER + SKIN, r, r, res, false)).translate([cx, cy, -tB - OVER]))));
            cutSurfs.push(MF.cylinder(`${f.id}.relief:${i}:${es}${ev}`, at(cx, cy, 0), nb, r));   // i18n-ignore: face names (identifiers)
          }
          // the inside corner where a tab leaves plate A: the circle's centre lies beyond the corner, outside plate A
          const corner = sx < 0 ? s0 : s1;
          if (Math.abs(corner) > L / 2 - 1e-3) continue;
          const cx = corner + sx * k, wide = tA + 2 * OVER;
          const cyl = T(T(T(M.Manifold.cylinder(wide, r, r, res, false)).rotate([-90, 0, 0])).translate([cx, -wide / 2, -k]));
          const above = T(cyl.intersect(box(M, T, [cx - r - 1, -wide, 0], [cx + r + 1, wide, r + 1])));
          const intoTab = T(cyl.intersect(box(M, T, [s0, -wide, -Math.min(tB, 2 * r)], [s1, wide, 0])));
          roots.push(place(T(above.add(intoTab))));
          rootSurfs.push(MF.cylinder(`${f.id}.root:${i}:${es}`, at(cx, 0, -k), J.y, r));   // i18n-ignore: face names (identifiers)
        }
      }
    });
    const tools = [{ m: unionOf(M, T, cuts), op: 'cut', surfs: cutSurfs }, { m: unionOf(M, T, adds), op: 'add', surfs: addSurfs }];
    if (roots.length) tools.push({ m: unionOf(M, T, roots), op: 'cut', surfs: rootSurfs });
    for (const tl of tools) if (tl.m.status() !== 'NoError' || tl.m.isEmpty()) fail(t('tabslot.err.not_solid'));

    const info = { count: centers.length, len, gap, tA, tB, L, joint: J, centers };
    return { info, ...(warn.length ? { warning: warn.join(' ') } : {}), tools };
  };
}

/** Of the pieces of one plate, the one that reaches the joint (the largest, when more than one does), as a mesh. */
function pickPlate(live, m, L, reach) {
  let best = null, size = 0;
  for (const p of m.decompose()) {
    live.push(p);
    const q = p.boundingBox();
    const touches = q.min[0] < L / 2 && q.max[0] > -L / 2 && q.min[1] < reach && q.max[1] > -reach;
    if (touches && p.volume() > size) { best = p; size = p.volume(); }
  }
  if (!best) return null;
  const out = best.getMesh(), np = out.numProp, nv = out.vertProperties.length / np, positions = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) for (let j = 0; j < 3; j++) positions[i * 3 + j] = out.vertProperties[i * np + j];
  return { positions, indices: new Uint32Array(out.triVerts) };
}

/** A finger joint taken apart: each plate is its own arm of the L, with its own fingers of the corner. */
function fingerPlates(M, T, body, info, live) {
  const { tA, tB, L, count, py } = info;
  const bb = body.boundingBox();
  const far = Math.max(...bb.min.map(Math.abs), ...bb.max.map(Math.abs)) + L + 10;
  const EPS = 1e-4;
  const own = (a) => fingers(L, count).filter((g) => g.a === a).map((g) => [g.s0 <= -L / 2 + 1e-9 ? g.s0 - EPS : g.s0, g.s1 >= L / 2 - 1e-9 ? g.s1 + EPS : g.s1]);
  const armA = pbox(M, T, py, [-far, far], [-EPS, tA + EPS], [tB, far]);
  const armB = pbox(M, T, py, [-far, far], [tA, far], [-EPS, tB + EPS]);
  const a = T(body.intersect(unionOf(M, T, [armA, ...own(true).map((s) => pbox(M, T, py, s, [-EPS, tA], [-EPS, tB + EPS]))])));
  const b = T(body.intersect(unionOf(M, T, [armB, ...own(false).map((s) => pbox(M, T, py, s, [-EPS, tA + EPS], [-EPS, tB]))])));
  return { a: pickPlate(live, a, L, tA + 0.5), b: pickPlate(live, b, L, tA + info.gap + 0.5) };
}

/**
 * The two plates of one built joint, out of the finished body (so later holes and cuts are in them): { a: mesh, b: mesh } in the
 * joint's own coordinates, a plate that cannot be found being null. `mesh` = regen.mesh, `info` = the feature's regen info.
 */
export function tabSlotPlates(M, mesh, info) {
  const live = [], T = (m) => { live.push(m); return m; };
  try {
    const gm = new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(mesh.positions), triVerts: Uint32Array.from(mesh.indices) });
    gm.merge();
    const body = T(T(new M.Manifold(gm)).transform(toLocal(info.joint)));
    if (info.style === 'finger') return fingerPlates(M, T, body, info, live);
    const { tA, tB, L, len, gap, centers } = info;
    const bb = body.boundingBox();
    const far = Math.max(...bb.min.map(Math.abs), ...bb.max.map(Math.abs)) + L + 10;
    const EPS = 1e-4;
    const tabs = unionOf(M, T, centers.map((c) => box(M, T, [c - len / 2 - EPS, -tA / 2 - EPS, -tB - 2 * OVER], [c + len / 2 + EPS, tA / 2 + EPS, 0])));
    const slots = unionOf(M, T, centers.map((c) => box(M, T, [c - len / 2 - gap, -tA / 2 - gap, -tB - 1], [c + len / 2 + gap, tA / 2 + gap, 1])));
    const wall = T(body.intersect(box(M, T, [-far, -tA / 2 - EPS, 0], [far, tA / 2 + EPS, far])));
    const a = T(wall.add(T(body.intersect(tabs))));
    const b = T(T(body.intersect(box(M, T, [-far, -far, -tB - EPS], [far, far, 0]))).subtract(slots));
    return { a: pickPlate(live, a, L, tA), b: pickPlate(live, b, L, tA + gap + 0.5) };
  } finally {
    for (const m of live) { try { m.delete(); } catch { /* already gone */ } }
  }
}
