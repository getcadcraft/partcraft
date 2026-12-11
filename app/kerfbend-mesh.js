/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kerfbend-mesh.js — 0.14 MW.184: the Kerf bend feature on the mesh kernel.
 *   1. the picked flat face gives the axes: u along the zone (a picked straight edge, else the face's longest one; `across` turns it a
 *      quarter turn), n out of the face, v = n × u across the board; `start` is measured from the face's end (the other end: `flip`);
 *   2. the board's thickness is measured under the face (rays from the middles of its biggest triangles);
 *   3. saw: n slots across the whole width, square to u, cut from the face to depth thickness − skin;
 *      slots: rows of through slots (kerfbend.js slotLayout), kept `gap` away from the face's own edges and holes;
 *   4. one subtraction. A cut that would part the board is refused.
 * Walls are named `<id>.kerf:<k>:<a|b>`, a saw cut's bottom `<id>.kerffloor` (too many walls and they are left unnamed).
 * info.bend is what the bent picture needs (kerfbend.js bentTriangles); the part built here is always flat.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { kerfbendProblem, sawNumbers, sawCenters, slotLayout, MAX_SLOTS } from './kerfbend.js';
import { outlineOf } from './cellgrid-mesh.js';
import { t } from './i18n.js';

const NAME_CAP = 600;
const del = (o) => { try { o?.delete?.(); } catch { /* already gone */ } };
const fix = (v) => +Number(v).toPrecision(12);

/** A direction with its largest part positive, so "from the start end" means the same after every rebuild. */
const forward = (d) => { let k = 0; for (let i = 1; i < 3; i++) if (Math.abs(d[i]) > Math.abs(d[k]) + 1e-9) k = i; return d[k] < 0 ? V.mul(d, -1) : d; };

export function installKerfbendMesh(FEATURES, { fail, bodyFaces, findFace, findEdge }) {
  /** The distance from p (on the face) straight into the body to where it comes out again, or 0. */
  function depthUnder(B, p, n) {
    const P = B.mesh.positions, I = B.mesh.indices, d = V.mul(n, -1);
    const at = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
    let best = Infinity;
    for (let i = 0; i < I.length; i += 3) {
      const a = at(I[i]), e1 = V.sub(at(I[i + 1]), a), e2 = V.sub(at(I[i + 2]), a);
      const h = V.cross(d, e2), det = V.dot(e1, h);
      if (Math.abs(det) < 1e-12) continue;
      const s = V.sub(p, a), x = V.dot(s, h) / det;
      if (x < -1e-9 || x > 1 + 1e-9) continue;
      const q = V.cross(s, e1), y = V.dot(d, q) / det;
      if (y < -1e-9 || x + y > 1 + 1e-9) continue;
      const dist = V.dot(e2, q) / det;
      if (dist > 1e-4 && dist < best) best = dist;
    }
    return best === Infinity ? 0 : best;
  }

  function faceOf(f, ctx) {
    const B = bodyFaces(ctx), ref = f.faces[0];
    const fi = ref ? findFace(B.faces, ref) : -1;
    if (fi < 0) fail(t('kerfbend.err.face_gone', { face: ref?.name || '' }));
    const fc = B.faces[fi];
    if (fc.type !== 'plane') fail(t('kerfbend.err.face_flat'));
    const mine = new Set();
    B.faces.forEach((q, i) => { if (q.name === fc.name && q.type === 'plane' && q.n && V.dot(q.n, fc.n) > 0.9999 && Math.abs(V.dot(V.sub(q.o, fc.o), fc.n)) < 1e-4) mine.add(i); });
    const O = outlineOf(B, mine, fc.o);
    if (!O.real.length) fail(t('kerfbend.err.face_gone', { face: ref.name }));
    return { B, mine, o: [...fc.o], ...O };
  }

  /** The zone's direction in 3D: the picked edge, else the longest straight edge of the face's outer outline. */
  function direction(f, F) {
    let u = null;
    if (f.edge) {
      const ei = findEdge(F.B.edges, f.edge);
      if (ei < 0) fail(t('kerfbend.err.edge_gone'));
      const e = F.B.edges[ei];
      const d = V.sub(e.b, e.a), flat = V.sub(d, V.mul(F.n, V.dot(d, F.n)));
      if (e.type !== 'line' || V.len(flat) < 1e-6 || Math.abs(V.dot(d, F.n)) > 1e-4 * V.len(d)) fail(t('kerfbend.err.edge_straight'));
      u = V.norm(flat);
    } else {
      let best = 0;
      for (const l of F.real) for (let i = 0; i < l.length; i++) {
        const p = l[i], q = l[(i + 1) % l.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (len > best * (1 + 1e-6)) { best = len; u = V.norm(V.add(V.mul(F.X, q[0] - p[0]), V.mul(F.Y, q[1] - p[1]))); }
      }
    }
    u = forward(u);
    return f.across ? forward(V.norm(V.cross(F.n, u))) : u;
  }

  FEATURES.kerfbend = (f, ctx) => {
    const prob = kerfbendProblem(f);
    if (prob) fail(t(prob[0], prob[1] || {}));
    if (!ctx.body) fail(t('kerfbend.err.no_body'));
    if (!(Array.isArray(f.faces) && f.faces.length === 1)) fail(t('kerfbend.err.no_face'));
    const M = ctx.M, T = ctx.T;
    const F = faceOf(f, ctx);
    const n = F.n, u = direction(f, F), v = V.cross(n, u);

    // the face's outline in (s, w) axes, s from the face's start end (flip: from the other end, s still growing away from it)
    const dirU = f.flip ? V.mul(u, -1) : u, dirV = V.cross(n, dirU);
    const pts = F.real.map((l) => l.map(([a, b]) => { const q = V.add(V.mul(F.X, a), V.mul(F.Y, b)); return [V.dot(q, dirU), V.dot(q, dirV)]; }));
    let s0 = Infinity, s1 = -Infinity, w0 = Infinity, w1 = -Infinity;
    for (const l of pts) for (const [a, b] of l) { s0 = Math.min(s0, a); s1 = Math.max(s1, a); w0 = Math.min(w0, b); w1 = Math.max(w1, b); }
    const faceLength = s1 - s0;
    const loops = pts.map((l) => l.map(([a, b]) => [a - s0, b]));

    // thickness under the face
    const P = F.B.mesh.positions, I = F.B.mesh.indices, tris = [];
    const at = (k) => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]];
    for (let ti = 0; ti < I.length / 3; ti++) {
      if (!F.mine.has(F.B.triFace[ti])) continue;
      const a = at(I[ti * 3]), b = at(I[ti * 3 + 1]), c = at(I[ti * 3 + 2]);
      tris.push([V.len(V.cross(V.sub(b, a), V.sub(c, a))), V.add(V.add(V.mul(a, 0.5), V.mul(b, 0.3)), V.mul(c, 0.2))]);
    }
    tris.sort((p, q) => q[0] - p[0]);
    const thickness = fix(Math.max(0, ...tris.slice(0, 8).map(([, p]) => depthUnder(F.B, p, n))));
    // (the mesh is 32-bit: a thickness within a millionth of a round number is that number)
    const T0 = Math.abs(thickness - Math.round(thickness * 1000) / 1000) < 2e-6 * Math.max(1, thickness) ? Math.round(thickness * 1000) / 1000 : thickness;
    if (!(T0 > 0)) fail(t('kerfbend.err.no_thickness'));

    let nums = null, length;
    if (f.kind === 'saw') {
      nums = sawNumbers(f, T0);
      if (nums.error) fail(t(nums.error[0], nums.error[1] || {}));
      length = nums.length;
    } else length = f.length;
    const room = faceLength - length;
    const start = f.start === null ? room / 2 : f.start;
    const tol = 1e-5 * Math.max(1, faceLength);
    if (start < -tol || start > room + tol) fail(t('kerfbend.err.off_face', { start: +start.toFixed(2), len: +length.toFixed(2), face: +faceLength.toFixed(2) }));

    // the cuts, drawn in (s, w) on the face and pushed straight in
    const e = 1e-3;
    const bb = ctx.body.boundingBox();
    let b0 = Infinity, b1 = -Infinity;
    for (const x of [bb.min[0], bb.max[0]]) for (const y of [bb.min[1], bb.max[1]]) for (const z of [bb.min[2], bb.max[2]]) {
      const w = V.dot(V.sub([x, y, z], F.o), dirV); b0 = Math.min(b0, w); b1 = Math.max(b1, w);
    }
    const rects = [];   // { s0, s1, w0, w1 }
    let counted = null, cross, deep, area = 0;
    if (f.kind === 'saw') {
      for (const c of sawCenters(nums)) rects.push({ s0: start + c - f.kerf / 2, s1: start + c + f.kerf / 2, w0: b0 - 1, w1: b1 + 1 });
      deep = nums.depth;
      cross = T(new M.CrossSection(rects.map((r) => [[r.s0, r.w0], [r.s1, r.w0], [r.s1, r.w1], [r.s0, r.w1]]), 'Positive'));
    } else {
      const L = slotLayout(f, w0, w1);
      if (L.tooMany) fail(t('kerfbend.err.too_many_slots', { max: MAX_SLOTS }));
      const outline = T(new M.CrossSection(loops, 'EvenOdd'));
      // the margin is kept to the face's own edges and holes
      const inset = T(outline.offset(-f.gap, 'Miter', 2, 16));
      const polys = [];
      for (const [, s, a, b] of L.slots) {
        const r = { s0: start + s - f.slotKerf / 2, s1: start + s + f.slotKerf / 2, w0: a, w1: b };
        const one = new M.CrossSection([[[r.s0, r.w0], [r.s1, r.w0], [r.s1, r.w1], [r.s0, r.w1]]], 'Positive');
        const got = one.intersect(inset);
        if (!got.isEmpty() && got.area() >= f.slotKerf * f.slotKerf * 0.5) { polys.push(...got.toPolygons()); area += got.area(); rects.push(r); }
        del(got); del(one);
      }
      if (!polys.length) fail(t('kerfbend.err.no_slots'));
      deep = T0 + e;
      cross = T(new M.CrossSection(polys, 'Positive'));
      counted = { rows: new Set(rects.map((r) => r.s0)).size, slots: rects.length, open: fix(100 * area / (length * (w1 - w0))) };
    }
    // the frame: x = along the zone (0 at the face's start end), y = across (as the outline's w), z = out of the face
    const origin = V.add(F.o, V.mul(dirU, s0));
    const frame = { x: dirU, y: dirV, n, o: origin };
    const prism = T(T(T(cross.extrude(deep + e)).translate([0, 0, -deep])).transform(V.frameMatrix(frame)));
    if (prism.status() !== 'NoError' || prism.isEmpty()) fail(t('kerfbend.err.not_solid'));
    const bp = ctx.body.decompose(), before = bp.length;
    bp.forEach(del);
    const cut = T(ctx.body.subtract(prism));
    const parts = cut.isEmpty() ? [] : cut.decompose();
    const after = parts.length;
    parts.forEach(del);
    if (after !== before) fail(t('kerfbend.err.splits'));

    const at3 = (s, w) => V.add(V.add(origin, V.mul(dirU, s)), V.mul(dirV, w));
    const surfs = [];
    if (rects.length * 2 <= NAME_CAP) {
      rects.forEach((r, k) => {
        for (const [side, s] of [['a', r.s0], ['b', r.s1]]) surfs.push(MF.span(MF.plane(`${f.id}.kerf:${k}:${side}`, dirU, at3(s, r.w0)), at3(s, r.w0), at3(s, r.w1)));   // i18n-ignore: face names (identifiers)
      });
    }
    if (f.kind === 'saw') surfs.push(MF.plane(`${f.id}.kerffloor`, n, V.sub(origin, V.mul(n, deep))));   // i18n-ignore: a face name (identifier)

    const angle = f.bendAngle * Math.PI / 180;
    const radius = f.kind === 'saw' ? nums.radius : Math.max(0, length / angle - T0 / 2);
    const info = {
      kind: f.kind, thickness: T0, start: fix(start), length: fix(length), faceLength: fix(faceLength),
      ...(f.kind === 'saw' ? { cuts: nums.cuts, spacing: nums.spacing, perCut: nums.perCut, depth: nums.depth, radius: nums.radius, minRadius: nums.minRadius } : counted),
      // the bent picture: the zone wrapped toward the cut face (radius to that face; for slots it only follows from the zone and angle)
      bend: { o: at3(start, 0), u: dirU, n, length, angle, radius },
    };
    const warning = f.kind === 'saw' && nums.thin ? t('kerfbend.warn.thin', { land: +nums.land.toFixed(2) }) : undefined;
    return { info, warning, tools: [{ m: prism, op: 'cut', surfs }] };
  };
}
