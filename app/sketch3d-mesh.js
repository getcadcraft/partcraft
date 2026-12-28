/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch3d-mesh.js — Sweep and Pipe along a 3D sketch on the mesh engine (MW.1492). The exact engines sweep the true curves; here
 * the path (lines and splines joined end to end, running smoothly into each other) is cut into short pieces, the profile's
 * outline is extruded with one layer to a piece, and every layer is then set on the path, turning as little as the path asks
 * (rotation-minimizing frames). Twist, scale, taper, guides, closed paths and sharp corners need Exact Solids.
 */
import { placedFrame } from './sweep-place.js';   // MW.1662
import { curveThrough } from './part-free.js';
import { t } from './i18n.js';
import * as V from './vec.js';
import * as CRV from './nurbs/curve.js';
import * as MF from './meshfaces.js';
import { pathSegments, curvePoints } from './sketch3d.js';
import { crossCheck } from './pipe-path3.js';
import { profile } from './sketch.js';

const SMOOTH = 1e-5;   // rad: two pieces that turn more than this at their joint make a corner
const PER_SPAN = 64;   // pieces to a span of a spline: the chord is within 1/10000 of the span of the curve

const sketch3dOf = (ctx, it) => {
  const g = typeof it.sketch === 'string' ? ctx.part.features.find((x) => x.id === it.sketch) : null;
  return g?.type === 'sketch3d' ? ctx.results.get(g.id)?.sketch3d || g.sketch3d : null;
};
/** Is this a Sweep or a Pipe this engine builds: its whole path is 3D sketches, and it asks for nothing only the exact engine does? */
export function meshPathFeature(f, part) {
  if (f.type !== 'sweep' && f.type !== 'pipe') return false;
  // 0.16 MW.1508: or along linked curves of a reference body
  if (!f.path?.length || !f.path.every((it) => (it.edge ? part.features.some((g) => g.lref && it.edge.faces.every((n) => String(n).startsWith(g.id + '.'))) : part.features.some((g) => g.id === it.sketch && g.type === 'sketch3d')))) return false;
  if (f.type === 'pipe') return !f.bend;
  return !f.helix && !f.twist && (f.scale ?? 1) === 1 && !f.taper && f.orient !== 'guide' && f.orient !== 'fixed' && f.orient !== 'binormal';
}

/** A linked curve (an edge of a reference body) as a segment of a path. */
function linkedSegment(e) {
  if (e.type === 'line') return { a: [...e.a], b: [...e.b] };
  const closed = V.len(V.sub(e.a, e.b)) < 1e-6;
  const x = e.circ ? CRV.arcOnCircle(e.circ, e.a, e.at, e.b, closed) : null;
  const t = x ? null : curveThrough(e.pts);
  const curve = x || { deg: t.deg, knots: t.k, cvs: Array.from({ length: t.P.length / 3 }, (_, i) => t.P.slice(3 * i, 3 * i + 3)), w: null };
  return { a: [...e.a], b: [...e.b], curve, ...(closed ? { closed: true } : {}) };
}

/** The picked segments as one open chain → { segs (in order, turned the right way), stations: [{ p, t }] }. */
export function chainOf(ctx, f, fail) {
  const raw = f.path.flatMap((it) => (it.edge ? [linkedSegment(ctx.linkedEdge(it.edge))] : pathSegments(sketch3dOf(ctx, it), it.entities || null)));
  if (!raw.length) fail(t('model.brep_design.path_none', { name: f.name }));
  if (raw.some((s) => s.closed)) fail(t('s3d.sweep.closed'));
  const sc = Math.max(1, ...raw.flatMap((s) => [V.len(s.a), V.len(s.b)])), same = (p, q) => V.len(V.sub(p, q)) <= 1e-6 * sc;
  const degree = (p) => raw.reduce((k, s) => k + (same(s.a, p) ? 1 : 0) + (same(s.b, p) ? 1 : 0), 0);
  for (const s of raw) for (const p of [s.a, s.b]) if (degree(p) > 2) fail(t('model.brep_design.path_branches', { at: p.map((v) => +v.toFixed(3)).join(', ') }));
  const flip = (s) => ({ ...s, a: s.b, b: s.a, ...(s.curve ? { curve: CRV.reverse(s.curve) } : {}) });
  const open = raw.findIndex((s) => degree(s.a) === 1 || degree(s.b) === 1);
  if (open < 0) fail(t('s3d.sweep.closed'));
  const order = [degree(raw[open].a) === 1 ? raw[open] : flip(raw[open])], used = new Set([open]);
  while (order.length < raw.length) {
    const tip = order.at(-1).b, k = raw.findIndex((s, i) => !used.has(i) && (same(s.a, tip) || same(s.b, tip)));
    if (k < 0) fail(t('model.brep_design.path_gap', { n: raw.length - order.length }));
    used.add(k); order.push(same(raw[k].a, tip) ? raw[k] : flip(raw[k]));
  }
  return order;
}

/** Stations along the chain: a point and a unit tangent each; a sharp joint is refused. */
export function stationsOf(order, fail) {
  const out = [];
  order.forEach((s, i) => {
    let list;
    if (!s.curve) { const u = V.norm(V.sub(s.b, s.a)); list = [{ p: s.a, t: u }, { p: s.b, t: u }]; } else {
      const [lo, hi] = CRV.domain(s.curve), ks = [...new Set(s.curve.knots.filter((k) => k >= lo && k <= hi))];
      list = [];
      for (let q = 0; q + 1 < ks.length; q++) for (let j = q ? 1 : 0; j <= PER_SPAN; j++) {
        const [p, d] = CRV.derivs(s.curve, ks[q] + (ks[q + 1] - ks[q]) * j / PER_SPAN, 1);
        list.push({ p, t: V.norm(d) });
      }
    }
    if (i) {
      const a = out.at(-1).t, b = list[0].t;
      if (Math.atan2(V.len(V.cross(a, b)), V.dot(a, b)) > SMOOTH) fail(t('model.pipe.arc_corner', { n: i, m: i + 1 }));
      list.shift();
    }
    out.push(...list);
  });
  return out;
}

/**
 * The outline `loops` (2D: coordinates along N0 and T0 x N0 at the first station) carried along the stations [{ p, t }], turning as little as the path asks
 * (rotation-minimizing frames). `lift(a, b)` moves a point of the first layer along the path. A bend tighter than the outline is refused.
 * → { m, oid }; the faceIDs are 0 the sides, 1 the start, 2 the end. 0.16 MW.1629: shared with the cable channel.
 */
export function carrySolid({ M, T: keep, fail }, st, loops, N0, lift = () => 0) {
  const n = st.length;
  // rotation-minimizing frames: the smallest turn from one tangent to the next
  const frames = [N0];
  for (let i = 1; i < n; i++) {
    const a = st[i - 1].t, b = st[i].t, axis = V.cross(a, b), s = V.len(axis), c = V.dot(a, b), v = frames[i - 1];
    let w = v;
    if (s > 1e-12) { const u = V.mul(axis, 1 / s), ang = Math.atan2(s, c); w = V.add(V.add(V.mul(v, Math.cos(ang)), V.mul(V.cross(u, v), Math.sin(ang))), V.mul(u, V.dot(u, v) * (1 - Math.cos(ang)))); }
    frames.push(V.norm(V.sub(w, V.mul(b, V.dot(w, b)))));
  }
  const cs = keep(new M.CrossSection(loops, 'EvenOdd'));
  const prism = keep(cs.extrude(n - 1, n - 2)), mesh = prism.getMesh();
  const np = mesh.numProp, P = mesh.vertProperties, I = mesh.triVerts, count = P.length / np;
  const pos = new Float32Array(count * 3), layer = new Int32Array(count);
  for (let v = 0; v < count; v++) {
    const a = P[v * np], b = P[v * np + 1], i = Math.round(P[v * np + 2]), T = st[i].t, N = frames[i], B = V.cross(T, N), c = i === 0 ? lift(a, b) : 0;
    layer[v] = i;
    const q = V.add(V.add(st[i].p, V.mul(N, a)), V.add(V.mul(B, b), V.mul(T, c)));
    pos.set(q, v * 3);
  }
  const faceID = new Uint32Array(I.length / 3);
  for (let k = 0; k < faceID.length; k++) {
    const v = [I[k * 3], I[k * 3 + 1], I[k * 3 + 2]];
    faceID[k] = v.every((x) => layer[x] === 0) ? 1 : v.every((x) => layer[x] === n - 1) ? 2 : 0;
    // a side triangle that runs backwards means the path turns tighter than the outline is wide
    if (faceID[k] === 0) for (const x of v) {
      const i = layer[x];
      for (const y of v) if (layer[y] === i + 1 && V.dot(V.sub([pos[y * 3], pos[y * 3 + 1], pos[y * 3 + 2]], [pos[x * 3], pos[x * 3 + 1], pos[x * 3 + 2]]), st[i].t) < -1e-6 * V.len(V.sub(st[i + 1].p, st[i].p))
        && Math.abs(P[x * np] - P[y * np]) + Math.abs(P[x * np + 1] - P[y * np + 1]) < 1e-9) fail(t('s3d.sweep.tight'));
    }
  }
  const oid = M.Manifold.reserveIDs(1);
  let m;
  try {
    m = keep(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: pos, triVerts: Uint32Array.from(I), faceID, runIndex: new Uint32Array([0, I.length]), runOriginalID: new Uint32Array([oid]) })));
  } catch { fail(t('sweep.helix.err.not_solid')); }
  if (m.status() !== 'NoError' || m.isEmpty()) fail(t('sweep.helix.err.not_solid'));
  return { m, oid };
}

export function installSketch3dMesh(FEATURES, { fail, sketchOf, resolution }) {
  /** The carried outline as a tool of feature `f`, its faces named. */
  function carry(f, ctx, st, loops, N0, lift) {
    const { m, oid } = carrySolid({ M: ctx.M, T: ctx.T, fail }, st, loops, N0, lift);
    const end = st[st.length - 1];
    const surfs = [MF.other(`${f.id}.side`), MF.plane(`${f.id}.start`, V.mul(st[0].t, -1), st[0].p), MF.plane(`${f.id}.end`, end.t, end.p)];   // i18n-ignore: face names (identifiers)
    return { m, op: f.op, surfs, oid, faceHint: surfs.length };
  }
  const lengthOf = (order) => order.reduce((x, s) => x + (s.curve ? CRV.arcLength(s.curve) : V.len(V.sub(s.b, s.a))), 0);
  const square = (T) => V.norm(V.cross(T, Math.abs(T[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));

  const helixSweep = FEATURES.sweep, pipeElse = FEATURES.pipe;
  FEATURES.sweep = (f, ctx) => {
    if (!meshPathFeature(f, ctx.part)) return helixSweep(f, ctx);
    let { sk, frame } = sketchOf(ctx, f.sketch);
    const pr = profile(sk, resolution(ctx));
    if (pr.error) fail(pr.error);
    if (!pr.loops.length) fail(t('model.brep_design.sweep_no_loop'));
    let order = chainOf(ctx, f, fail);
    let st = stationsOf(order, fail);
    const sc = Math.max(1, lengthOf(order)), off = (p) => Math.abs(V.dot(V.sub(p, frame.o), frame.n));
    if (f.profileAt === 'start') frame = placedFrame(frame, st[0].p, st[0].t, f.profileTurn);   // MW.1662
    if (off(st[0].p) > 1e-6 * sc) {   // the path starts where the profile is drawn
      if (off(st.at(-1).p) > 1e-6 * sc) fail(t('model.brep_design.sweep_profile_at_end'));
      st = st.reverse().map((s) => ({ p: s.p, t: V.mul(s.t, -1) }));
    }
    const P0 = st[0].p, T0 = st[0].t, N0 = square(T0), B0 = V.cross(T0, N0), along = V.dot(frame.n, T0);
    if (Math.abs(along) < 0.1) fail(t('model.brep_design.sweep_profile_along'));
    const loops = pr.loops.map((l) => l.map(([u, v]) => { const d = V.sub(V.toWorld(frame, u, v), P0); return [V.dot(d, N0), V.dot(d, B0)]; }));
    const na = V.dot(frame.n, N0), nb = V.dot(frame.n, B0);
    return { tools: [carry(f, ctx, st, loops, N0, (a, b) => -(a * na + b * nb) / along)], info: { length: lengthOf(order) } };
  };
  FEATURES.pipe = (f, ctx) => {
    if (!meshPathFeature(f, ctx.part)) return pipeElse(f, ctx);
    const R = f.d / 2, wall = f.wall || 0, mm = (x) => V.fmt(x, 3);
    if (wall > 0 && !(R - wall > 1e-9 * f.d)) fail(t('model.pipe.wall_thick', { wall: mm(wall), max: mm(R) }));
    if (wall > 0 && f.capped) fail(t('kernel.feature.needs_exact_solids', { label: t('model.feature.pipe') }));
    const order = chainOf(ctx, f, fail), st = stationsOf(order, fail);
    const hit = crossCheck(order.map((s) => (s.curve ? { kind: 'curve3', a: s.a, b: s.b, curve: s.curve } : { kind: 'line', a: s.a, b: s.b })), f.d, false);
    if (hit) fail(t('model.pipe.crosses', { a: mm(hit.at[0]), b: mm(hit.at[1]) }));
    const n = Math.max(16, Math.min(128, resolution(ctx)));
    const ring = (r, back) => Array.from({ length: n }, (_, i) => { const a = (back ? -i : i) * 2 * Math.PI / n; return [r * Math.cos(a), r * Math.sin(a)]; });
    const tool = carry(f, ctx, st, wall > 0 ? [ring(R, false), ring(R - wall, true)] : [ring(R, false)], square(st[0].t), () => 0);
    const length = lengthOf(order);
    return { tools: [tool], info: { length }, pipe: { length, bends: [] } };
  };
}
