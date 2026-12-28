/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-deburr.js — MW.1783: Deburr. Every sharp outer edge of the part is found and broken by a chamfer mill or a ball cutter.
 * DOM-free; the moves are written into the Path cam-paths.js gives each operation. Nothing needs to be picked.
 *
 *   findDeburr(model, {limit, holes, leave, cutter}) → {edges, skipped, left}   the edges that get a break, and why others do not
 *   chainEdges(edges, tol)            edges joined end to end into chains (closed where they close)
 *   opDeburr(op, ctx, P)              the passes (registered in cam-paths.js); ctx.breaks tells the simulation the intended cut
 *
 * Method.
 *   Angle. At points along each edge the outward normals of its two faces are read (flat faces and cylinders exactly, others from
 *   the mesh) and the way from the edge into each face from the face's triangles. The edge is outer when the material angle is
 *   under 180 degrees; it is kept when the faces turn by at least `limit` degrees.
 *   Chamfer mill (half angle β). The break is a flat face: its normal n stands at β above level and is square to the edge's
 *   direction t; its distance below the edge is w·(−n·u), u = into the more level face, so the width on that face is w. The tool
 *   tip is T = E + a·m + c·z (m = n's level direction, a = tip radius + tipOffset·tan β, c from the plane), which on a level edge
 *   is exactly the Chamfer operation's place. An edge with no such n (too steep, or faces too close to level for this β) is skipped.
 *   Ball (radius R). The centre sits on the edge's bisector b, E + h·b, with h = −w·sin(θ/2) + √(R² − w²·cos²(θ/2)) (θ = the turn
 *   between the faces), so the ball meets each face w from the edge.
 *   Trimming. Points are sampled over the whole part's surface; those within a break of a kept edge are the intended cut. A tool
 *   position that would cut any other sample more than 0.02 mm deep is dropped, the chain split there with a lift, and pieces
 *   shorter than the tool radius are left out.
 */
import { t } from './i18n.js';
import { profile } from './cam-tools.js';
import { partTop } from './cam-holder.js';

const DEG = Math.PI / 180, TAU = 2 * Math.PI;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (v) => String(+Number(v).toFixed(3));

/** How much deeper than the break the tool may touch the part anywhere else (mm). */
const EXTRA = 0.02;
export const DEBURR_MAX = { points: 200000, samples: 600000 };

// ---------------------------------------------------------------- the part's edges and faces

/** The edge's own shape in machine coordinates, points no more than `step` apart and arcs within `tol` of the circle. */
export function edgeLine(model, k, { step = 0.25, tol = 0.01 } = {}) {
  const e = model.edges[k];
  let pts = model.edgePath(k);
  // a circle: the record's centre and axis are in part coordinates, so the arc is rebuilt from three points the model turned
  const circle = e.type === 'circle' && pts && pts.length > 2 ? circleThrough(pts[0], pts[Math.floor(pts.length / 3)], pts[Math.floor((2 * pts.length) / 3)]) : null;
  if (circle) {
    const { c, r, n } = circle, va = sub(pts[0], c), closed = len(sub(pts[0], pts[pts.length - 1])) <= 1e-6 * Math.max(1, r);
    const angleOf = (p) => { const v = sub(p, c), a = Math.atan2(dot(cross(va, v), n), dot(va, v)); return a < -1e-9 ? a + TAU : a; };
    const sweep = closed ? TAU : angleOf(pts[pts.length - 1]);
    const da = Math.min(r > tol ? 2 * Math.acos(Math.max(-1, 1 - tol / r)) : Math.PI / 4, step / r);
    const count = Math.max(2, Math.ceil(Math.abs(sweep) / da));
    const w = cross(n, va);
    pts = Array.from({ length: count + 1 }, (_, i) => { const a = (sweep * i) / count; return add(c, add(mul(va, Math.cos(a)), mul(w, Math.sin(a)))); });
    return pts;
  }
  if (!pts) pts = [e.a, e.b];
  const out = [pts[0].slice()];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(len(sub(b, a)) / step - 1e-9));
    for (let j = 1; j <= n; j++) out.push(add(a, mul(sub(b, a), j / n)));
  }
  return out;
}
/** Circle through three points in space → {c, r, n (axis, turning from a through b to d)} or null. */
function circleThrough(a, b, d) {
  const u = sub(b, a), v = sub(d, a), w = cross(u, v), w2 = dot(w, w);
  if (w2 < 1e-18) return null;
  const c = add(a, mul(add(mul(cross(v, w), dot(u, u)), mul(cross(w, u), dot(v, v))), 1 / (2 * w2)));
  return { c, r: len(sub(a, c)), n: unit(w) };
}

function closestOnTri(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, mul(ab, d1 / (d1 - d3)));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, mul(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, mul(sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
  const den = 1 / (va + vb + vc);
  return add(a, add(mul(ab, vb * den), mul(ac, vc * den)));
}

function faceReader(model) {
  const { positions: P, indices: I, triFace } = model.mesh;
  const byFace = new Map();
  for (let k = 0; k < I.length / 3; k++) { let l = byFace.get(triFace[k]); if (!l) byFace.set(triFace[k], (l = [])); l.push(k); }
  const vert = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const tri = (k) => [vert(I[k * 3]), vert(I[k * 3 + 1]), vert(I[k * 3 + 2])];
  /** The triangles of face i nearest to p (all that touch it equally). */
  function nearest(i, p) {
    let bd = Infinity, out = [];
    for (const k of byFace.get(i) || []) {
      const v = tri(k), d = len(sub(p, closestOnTri(p, v[0], v[1], v[2])));
      if (d < bd - 1e-6) { bd = d; out = [v]; } else if (d <= bd + 1e-6) out.push(v);
    }
    return out;
  }
  const triNormal = (v) => unit(cross(sub(v[1], v[0]), sub(v[2], v[0])));
  return { byFace, tri, nearest, triNormal };
}

/** The outward normal of face i as a function of a point on it. `stations` = points of the edge for faces with no exact form. */
function normalOn(model, rd, i, stations) {
  const f = model.faces[i];
  if (f.type === 'plane' && f.n) { const n = unit(f.n); return () => n; }
  const meshAt = (p) => { let s = [0, 0, 0]; for (const v of rd.nearest(i, p)) s = add(s, rd.triNormal(v)); return unit(s); };
  if (f.type === 'cylinder' && f.axis) {
    const o = f.axis.o, d = unit(f.axis.d);
    const radial = (p) => { const v = sub(p, o); return unit(sub(v, mul(d, dot(v, d)))); };
    const p0 = stations[Math.floor(stations.length / 2)];
    const sign = dot(radial(p0), meshAt(p0)) < 0 ? -1 : 1;
    return Object.assign((p) => mul(radial(p), sign), { bore: sign < 0 });
  }
  const known = stations.map((p) => [p, meshAt(p)]);
  return (p) => {
    let a = 0, b = 1, da = Infinity, db = Infinity;
    known.forEach(([q], k) => { const d = len(sub(p, q)); if (d < da) { b = a; db = da; a = k; da = d; } else if (d < db) { b = k; db = d; } });
    if (!(db < Infinity)) return known[a][1];
    const w = da + db > 0 ? db / (da + db) : 1;
    return unit(add(mul(known[a][1], w), mul(known[b][1], 1 - w)));
  };
}

/** +1 or −1: which of ±(n × tan) leads from the edge at p into face i. 0 when it cannot be told. */
function intoSign(rd, i, p, tan, n) {
  const u = cross(n, tan);
  let best = 0;
  for (const v of rd.nearest(i, p)) {
    const c = mul(add(add(v[0], v[1]), v[2]), 1 / 3), d = dot(sub(c, p), u);
    if (Math.abs(d) > Math.abs(best)) best = d;
  }
  return Math.sign(best);
}

const tangentAt = (pts, k) => unit(sub(pts[Math.min(pts.length - 1, k + 1)], pts[Math.max(0, k - 1)]));

/**
 * Where the cutter stands to break the edge at E (tangent t; face normals n1, n2; ways into the faces u1, u2).
 * cutter = {kind: 'chamfer', beta, rt, tipOffset} | {kind: 'ball', R}. → {T, L (how far from the edge the cut reaches), depth}
 * or {why: 'vertical' | 'under' | 'shallow'}.
 */
export function placeAt(E, tan, n1, n2, u1, u2, width, cutter) {
  const flat = Math.hypot(tan[0], tan[1]);
  if (flat < 0.1) return { why: 'vertical' };
  const b = unit(add(n1, n2));
  if (b[2] < -1e-6) return { why: 'under' };
  if (cutter.kind === 'ball') {
    const R = cutter.R, turn = Math.acos(clamp(dot(n1, n2), -1, 1)), c = Math.cos(turn / 2), s = Math.sin(turn / 2);
    const root = R * R - width * width * c * c;
    if (!(root > 0)) return { why: 'shallow' };
    const h = -width * s + Math.sqrt(root), C = add(E, mul(b, h)), T = [C[0], C[1], C[2] - R];
    const rho = Math.hypot(E[0] - T[0], E[1] - T[1]);
    const depth = rho < R ? E[2] - (C[2] - Math.sqrt(R * R - rho * rho)) : 0;
    return { T, L: width, depth: Math.max(0, depth) };
  }
  const { beta, rt, tipOffset } = cutter, cb = Math.cos(beta), sb = Math.sin(beta);
  const k = (-(sb / cb) * tan[2]) / flat;
  if (Math.abs(k) > 1) return { why: 'shallow' };
  const psi = Math.atan2(tan[1], tan[0]), dphi = Math.acos(clamp(k, -1, 1));
  let n = null;
  for (const phi of [psi + dphi, psi - dphi]) {
    const q = [cb * Math.cos(phi), cb * Math.sin(phi), sb];
    if (!n || dot(q, b) > dot(n, b)) n = q;
  }
  // the break must leave both faces: its normal lies between theirs
  const e1 = -dot(n, u1), e2 = -dot(n, u2);
  if (e1 < 0.05 || e2 < 0.05) return { why: 'shallow' };
  const delta = width * (n1[2] >= n2[2] ? e1 : e2);
  const reach = delta / Math.min(e1, e2);
  if (reach > 4 * width + 1e-9) return { why: 'shallow' };
  const a = rt + tipOffset * (sb / cb), m = [n[0] / cb, n[1] / cb];
  const c = (rt * cb - delta - a * cb) / sb;
  const T = [E[0] + a * m[0], E[1] + a * m[1], E[2] + c];
  const rho = Math.hypot(E[0] - T[0], E[1] - T[1]);
  const depth = E[2] - T[2] - (rho > rt ? (rho - rt) * (cb / sb) : 0);
  return { T, L: reach, depth: Math.max(0, depth) };
}

/**
 * The part's edges that get a break. model = cam.js machineModel; limit = degrees; holes = also the edges of holes;
 * leave = Set of edge indices not to touch; cutter as in placeAt.
 * → {edges: [{i, line [points], at [placeAt result | null], angle}], skipped: {vertical, under, shallow, over}, left}
 */
export function findDeburr(model, { limit = 30, holes = true, leave = new Set(), cutter, width = 0.2, step = 0.25, tol = 0.01 }) {
  const rd = faceReader(model);
  const index = new Map(model.faces.map((f, i) => [f.name, i]));
  const out = [], skipped = { vertical: 0, under: 0, shallow: 0, over: 0 };
  let left = 0, points = 0;
  model.edges.forEach((e, k) => {
    const [A, B] = e.faces || [];
    if (A === undefined || B === undefined || A === B) return;   // a seam joins a face to itself
    const ia = index.get(A), ib = index.get(B);
    if (ia === undefined || ib === undefined) return;
    const line = edgeLine(model, k, { step, tol });
    if (line.length < 2) return;
    let total = 0;
    for (let j = 1; j < line.length; j++) total += len(sub(line[j], line[j - 1]));
    if (!(total > 1e-6)) return;
    const n = line.length - 1;
    const at5 = [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => clamp(Math.round(f * n), 0, n));
    // a two-point line (never, with step) aside, the five stations lie inside the edge, away from its corners
    const stations = at5.map((j) => (n < 2 ? mul(add(line[0], line[1]), 0.5) : line[clamp(j, 1, n - 1)]));
    const tans = at5.map((j) => tangentAt(line, n < 2 ? j : clamp(j, 1, n - 1)));
    const fa = normalOn(model, rd, ia, stations), fb = normalOn(model, rd, ib, stations);
    const signA = intoSign(rd, ia, stations[2], tans[2], fa(stations[2])), signB = intoSign(rd, ib, stations[2], tans[2], fb(stations[2]));
    if (!signA || !signB) return;
    const turns = stations.map((p, s) => {
      const na = fa(p), nb = fb(p);
      const angle = Math.acos(clamp(dot(na, nb), -1, 1)) / DEG;
      const ua = mul(unit(cross(na, tans[s])), signA);
      return { angle, outer: dot(nb, ua) < 0 };
    });
    const sorted = turns.map((x) => x.angle).sort((x, y) => x - y), angle = sorted[2];
    if (turns.filter((x) => x.outer).length < 3 || angle < limit - 1e-6) return;   // inside corners and smooth joins: not deburred
    const hole = (fa.bore || fb.bore) && e.type === 'circle';
    if (!holes && (hole || innerRim(model, ia, ib, line))) return;
    if (leave.has(k)) { left++; return; }
    const at = [], whys = {};
    for (let j = 0; j < line.length; j++) {
      const p = line[j], tan = tangentAt(line, j), na = fa(p), nb = fb(p);
      const r = placeAt(p, tan, na, nb, mul(unit(cross(na, tan)), signA), mul(unit(cross(nb, tan)), signB), width, cutter);
      if (r.why) { whys[r.why] = (whys[r.why] || 0) + 1; at.push(null); } else at.push(r);
    }
    points += line.length;
    if (points > DEBURR_MAX.points) throw new Error(t('mfg.deburr.too_long'));
    if (at.filter(Boolean).length * 2 < at.length) {
      const why = Object.keys(whys).sort((x, y) => whys[y] - whys[x])[0];
      skipped[why]++;
      return;
    }
    // an edge under an overhang: nothing of it can be reached from above
    const covered = stations.every((p) => {
      const b = unit(add(fa(p), fb(p))), m = Math.hypot(b[0], b[1]) || 1;
      return partTop(model.mesh, p[0] + (0.02 * b[0]) / m, p[1] + (0.02 * b[1]) / m, 0.005, p[2] + 0.1) > p[2] + 0.1;
    });
    if (covered) { skipped.over++; return; }
    out.push({ i: k, line, at, angle });
  });
  return { edges: out, skipped, left };
}

/** Is the edge part of an inner outline (a window or pocket mouth) of one of its flat faces? Only used with holes switched off. */
function innerRim(model, ia, ib, line) {
  const p = line[Math.floor(line.length / 2)];
  for (const i of [ia, ib]) {
    const f = model.faces[i];
    if (!f.n || Math.abs(f.n[2]) < 1 - 1e-9) continue;
    const { loops } = model.faceLoops(i);
    let best = null, bd = Infinity;
    loops.forEach((lp) => {
      for (const q of lp) for (let s = 0; s <= 16; s++) {
        const a = pointOnPrim(q, s / 16), d = Math.hypot(a[0] - p[0], a[1] - p[1]);
        if (d < bd) { bd = d; best = lp; }
      }
    });
    if (best && loopArea(best) < 0) return true;
  }
  return false;
}
function pointOnPrim(q, u) {
  if (q.k === 'L') return [q.s[0] + (q.e[0] - q.s[0]) * u, q.s[1] + (q.e[1] - q.s[1]) * u];
  const a = q.a0 + q.sw * u;
  return [q.c[0] + q.r * Math.cos(a), q.c[1] + q.r * Math.sin(a)];
}
function loopArea(lp) {
  const pts = lp.flatMap((q) => Array.from({ length: 8 }, (_, s) => pointOnPrim(q, s / 8)));
  return pts.reduce((s, p, k) => { const q = pts[(k + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
}

// ---------------------------------------------------------------- chains

/** Edges [{i, line, at}] → chains [{closed, parts: [{i, line, at}]}]: joined end to end, going straight on where edges branch. */
export function chainEdges(edges, tol) {
  const same = (a, b) => len(sub(a, b)) <= tol;
  const ends = edges.map((e) => [e.line[0], e.line[e.line.length - 1]]);
  const used = new Array(edges.length).fill(false);
  const turned = (e, rev) => (rev ? { ...e, line: [...e.line].reverse(), at: [...e.at].reverse() } : e);
  const meets = (p, skip) => edges.reduce((n, _, k) => n + (k === skip ? 0 : (same(ends[k][0], p) ? 1 : 0) + (same(ends[k][1], p) ? 1 : 0)), 0);
  const out = [];
  const walk = (start, rev) => {
    const parts = [turned(edges[start], rev)];
    used[start] = true;
    const first = parts[0].line[0];
    for (;;) {
      const cur = parts[parts.length - 1].line, end = cur[cur.length - 1];
      if (same(end, first)) return { closed: true, parts };
      const dir = unit(sub(end, cur[cur.length - 2]));
      let best = -1, bestRev = false, bs = -Infinity;
      edges.forEach((e, k) => {
        if (used[k]) return;
        for (const r of [false, true]) {
          if (!same(ends[k][r ? 1 : 0], end)) continue;
          const n = e.line.length, s = dot(dir, unit(sub(e.line[r ? n - 2 : 1], e.line[r ? n - 1 : 0])));
          if (s > bs) { bs = s; best = k; bestRev = r; }
        }
      });
      if (best < 0) return { closed: false, parts };
      used[best] = true;
      parts.push(turned(edges[best], bestRev));
    }
  };
  // open ends first, then what is left (loops)
  edges.forEach((_, k) => {
    if (used[k]) return;
    if (meets(ends[k][0], k) === 0 && !same(ends[k][0], ends[k][1])) out.push(walk(k, false));
    else if (meets(ends[k][1], k) === 0 && !same(ends[k][0], ends[k][1])) out.push(walk(k, true));
  });
  edges.forEach((_, k) => { if (!used[k]) out.push(walk(k, false)); });
  return out;
}

/** The tool positions along one chain (null where the edge cannot be reached), corners joined round or trimmed to their crossing. */
function chainPath(chain) {
  const runs = [];
  chain.parts.forEach((p) => runs.push({ pts: p.at.map((r) => (r ? r.T.slice() : null)), line: p.line }));
  const join = (a, b) => {
    const A = a.pts, B = b.pts, Ta = A[A.length - 1], Tb = B[0];
    if (!Ta || !Tb) return;
    const V = b.line[0];
    if (len(sub(Ta, Tb)) < 1e-6) { B.shift(); b.line = b.line.slice(1); return; }
    // inside corner: the two offset lines cross; cut both there
    const reach = 2 * (Math.hypot(Ta[0] - V[0], Ta[1] - V[1]) + Math.hypot(Tb[0] - V[0], Tb[1] - V[1])) + 1;
    for (let i = A.length - 1; i > 0 && A[i] && A[i - 1] && Math.hypot(A[i][0] - V[0], A[i][1] - V[1]) <= reach; i--) {
      for (let j = 1; j < B.length && B[j] && B[j - 1] && Math.hypot(B[j - 1][0] - V[0], B[j - 1][1] - V[1]) <= reach; j++) {
        const x = crossing(A[i - 1], A[i], B[j - 1], B[j]);
        if (!x) continue;
        A.splice(i, A.length - i, x);
        B.splice(0, j);
        return;
      }
    }
    // outside corner: round the vertex
    const ra = Math.hypot(Ta[0] - V[0], Ta[1] - V[1]), rb = Math.hypot(Tb[0] - V[0], Tb[1] - V[1]);
    if (ra < 1e-6 || rb < 1e-6) return;
    const aa = Math.atan2(Ta[1] - V[1], Ta[0] - V[0]);
    let d = Math.atan2(Tb[1] - V[1], Tb[0] - V[0]) - aa;
    d -= TAU * Math.round(d / TAU);
    const count = Math.max(1, Math.ceil(Math.abs(d) / Math.min(0.2, 2 * Math.acos(Math.max(-1, 1 - 0.005 / Math.max(ra, rb))))));
    for (let s = 1; s < count; s++) {
      const u = s / count, r = ra + (rb - ra) * u;
      A.push([V[0] + r * Math.cos(aa + d * u), V[1] + r * Math.sin(aa + d * u), Ta[2] + (Tb[2] - Ta[2]) * u]);
    }
  };
  for (let k = 1; k < runs.length; k++) join(runs[k - 1], runs[k]);
  if (chain.closed && runs.length > 1) join(runs[runs.length - 1], runs[0]);
  else if (chain.closed) join(runs[0], runs[0]);
  return runs.flatMap((r) => r.pts);
}
function crossing(a, b, c, d) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-14) return null;
  const u = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, v = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
  if (u < -1e-9 || u > 1 + 1e-9 || v < -1e-9 || v > 1 + 1e-9) return null;
  return [a[0] + rx * u, a[1] + ry * u, (a[2] + (b[2] - a[2]) * u + c[2] + (d[2] - c[2]) * v) / 2];
}

// ---------------------------------------------------------------- trimming against the rest of the part

function segDistance(p, a, b) {
  const ab = sub(b, a), l2 = dot(ab, ab), u = l2 > 0 ? clamp(dot(sub(p, a), ab) / l2, 0, 1) : 0;
  return len(sub(p, add(a, mul(ab, u))));
}

/**
 * Sample points of the part's surface the tool must not cut: all but those within a break of a kept edge.
 * zones = [{a, b, L}]; `near(x, y)` limits the work to where the tool will be. → {hits(T, h, R) → boolean}
 */
export function surfaceGuard(model, zones, R, near) {
  const { positions: P, indices: I } = model.mesh;
  let area = 0;
  const tris = [];
  for (let k = 0; k < I.length / 3; k++) {
    const a = I[k * 3] * 3, b = I[k * 3 + 1] * 3, c = I[k * 3 + 2] * 3;
    const v = [[P[a], P[a + 1], P[a + 2]], [P[b], P[b + 1], P[b + 2]], [P[c], P[c + 1], P[c + 2]]];
    if (!near(Math.min(v[0][0], v[1][0], v[2][0]), Math.min(v[0][1], v[1][1], v[2][1]), Math.max(v[0][0], v[1][0], v[2][0]), Math.max(v[0][1], v[1][1], v[2][1]))) continue;
    area += len(cross(sub(v[1], v[0]), sub(v[2], v[0]))) / 2;
    tris.push(v);
  }
  const s = Math.max(0.15, Math.sqrt((2 * area) / DEBURR_MAX.samples));
  const cell = Math.max(0.5, R / 2);
  const Lmax = zones.reduce((m, z) => Math.max(m, z.L), 0) + 0.03;
  const zc = Math.max(1, 2 * Lmax);
  const zgrid = new Map();
  const key = (i, j) => i * 100003 + j;
  for (const z of zones) {
    const i0 = Math.floor((Math.min(z.a[0], z.b[0]) - z.L - 0.03) / zc), i1 = Math.floor((Math.max(z.a[0], z.b[0]) + z.L + 0.03) / zc);
    const j0 = Math.floor((Math.min(z.a[1], z.b[1]) - z.L - 0.03) / zc), j1 = Math.floor((Math.max(z.a[1], z.b[1]) + z.L + 0.03) / zc);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j); let l = zgrid.get(k); if (!l) zgrid.set(k, (l = [])); l.push(z); }
  }
  const intended = (p) => (zgrid.get(key(Math.floor(p[0] / zc), Math.floor(p[1] / zc))) || []).some((z) => segDistance(p, z.a, z.b) <= z.L + 0.03);
  const grid = new Map();
  const put = (p) => {
    if (!near(p[0], p[1], p[0], p[1]) || intended(p)) return;
    const k = key(Math.floor(p[0] / cell), Math.floor(p[1] / cell));
    let c = grid.get(k);
    if (!c) grid.set(k, (c = { top: -Infinity, pts: [] }));
    if (p[2] > c.top) c.top = p[2];
    c.pts.push(p[0], p[1], p[2]);
  };
  for (const [a, b, c] of tris) {
    const longest = Math.max(len(sub(b, a)), len(sub(c, a)), len(sub(c, b)));
    const n = Math.max(1, Math.ceil(longest / s));
    // a long thin triangle needs fewer rows one way than the other
    const nu = Math.max(1, Math.ceil(len(sub(b, a)) / s)), nv = Math.max(1, Math.ceil(len(sub(c, a)) / s));
    if (nu * nv > 4 * n) for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) put(add(a, add(mul(sub(b, a), i / n), mul(sub(c, a), j / n))));
    else for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv; if (u + v <= 1 + 1e-9) put(add(a, add(mul(sub(b, a), u), mul(sub(c, a), v)))); }
    if (nu * nv <= 4 * n) for (let i = 0; i <= n; i++) put(add(b, mul(sub(c, b), i / n)));
  }
  return {
    hits(T, h) {
      const i0 = Math.floor((T[0] - R) / cell), i1 = Math.floor((T[0] + R) / cell), j0 = Math.floor((T[1] - R) / cell), j1 = Math.floor((T[1] + R) / cell);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const c = grid.get(key(i, j));
        if (!c || c.top - T[2] <= EXTRA) continue;
        const p = c.pts;
        for (let k = 0; k < p.length; k += 3) {
          if (p[k + 2] - T[2] <= EXTRA) continue;
          const rho = Math.hypot(p[k] - T[0], p[k + 1] - T[1]);
          if (rho < R && p[k + 2] - T[2] - h(rho) > EXTRA) return true;
        }
      }
      return false;
    },
  };
}

/** Positions with null or cut-too-deep places taken out: the pieces that remain. Short bits left by a cut are dropped. */
export function splitPath(pts, closed, bad, minLen) {
  const ok = pts.map((p) => !!p && !bad(p));
  if (ok.every(Boolean)) return { pieces: [{ pts: closed ? [...pts, pts[0]] : pts, closed }], cut: false };
  const n = pts.length, pieces = [];
  let start = 0;
  if (closed) start = ok.indexOf(false) + 1;
  let cur = [];
  for (let s = 0; s < n; s++) {
    const k = (start + s) % n;
    if (ok[k]) cur.push(pts[k]);
    else { if (cur.length) pieces.push(cur); cur = []; }
  }
  if (cur.length) pieces.push(cur);
  const long = (p) => { let l = 0; for (let k = 1; k < p.length; k++) l += len(sub(p[k], p[k - 1])); return l >= minLen; };
  return { pieces: pieces.filter(long).map((p) => ({ pts: p, closed: false })), cut: true };
}

/** Fewer points within tol of the same line in space. */
function thin(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let worst = -1, wd = tol;
    for (let k = a + 1; k < b; k++) { const d = segDistance(pts[k], pts[a], pts[b]); if (d > wd) { wd = d; worst = k; } }
    if (worst >= 0) { keep[worst] = 1; stack.push([a, worst], [worst, b]); }
  }
  return pts.filter((_, k) => keep[k]);
}

// ---------------------------------------------------------------- the operation

/** The cutter as placeAt wants it, checked against the width asked for. */
export function deburrCutter(tool, p) {
  if (tool.kind === 'ball') {
    if (p.breakWidth > 0.7 * (tool.d / 2)) throw new Error(t('mfg.deburr.ball_small', { width: fmt(p.breakWidth), d: fmt(tool.d) }));
    return { kind: 'ball', R: tool.d / 2 };
  }
  if (tool.kind !== 'chamfer') throw new Error(t('mfg.deburr.tool'));
  const beta = (tool.angle / 2) * DEG, rt = tool.tipD / 2;
  if (rt + p.breakWidth + p.tipOffset * Math.tan(beta) > tool.d / 2 + 1e-9) throw new Error(t('mfg.chamfer.small', { width: fmt(p.breakWidth), tip: fmt(p.tipOffset), d: fmt(tool.d) }));
  return { kind: 'chamfer', beta, rt, tipOffset: p.tipOffset };
}

/** Edge indices of the references in the "Leave out" list that are still on the part. */
export function leftOut(model, refs) {
  return new Set((refs || []).map((r) => model.edgeIndex(r)).filter((k) => k >= 0));
}

/** The chain of kept edges that edge `k` belongs to (for the view's click) → edge indices; [] when the edge gets no break anyway. */
export function chainOfEdge(model, tool, params, k) {
  const found = findDeburr(model, { limit: params.sharp, holes: params.holes, cutter: deburrCutter(tool, params), width: params.breakWidth, step: 1, tol: 0.05 });
  const chain = chainEdges(found.edges, joinTol(model)).find((c) => c.parts.some((p) => p.i === k));
  return chain ? chain.parts.map((p) => p.i) : [];
}
const joinTol = (model) => Math.max(1e-3, 10 * model.tol);

export function opDeburr(op, ctx, P) {
  const { model, tool, sp } = ctx;
  const p = op.params;
  const cutter = deburrCutter(tool, p);
  const found = findDeburr(model, {
    limit: p.sharp, holes: p.holes, leave: leftOut(model, op.geo.edges), cutter, width: p.breakWidth,
    step: Math.min(0.25, Math.max(0.05, tool.d / 16)), tol: p.tolerance,
  });
  const chains = chainEdges(found.edges, joinTol(model));
  if (!chains.length) throw new Error(t(found.left ? 'mfg.deburr.all_left' : 'mfg.deburr.none'));
  // the intended cut: round every kept edge, as far as its break reaches
  const zones = [];
  for (const e of found.edges) {
    let last = null;
    for (let k = 1; k < e.line.length; k++) {
      const a = e.at[k - 1] || last, b = e.at[k] || a;
      if (!a) continue;
      last = b;
      zones.push({ a: e.line[k - 1], b: e.line[k], L: Math.max(a.L, b.L), depth: Math.max(a.depth, b.depth) });
    }
  }
  const R = tool.d / 2;
  const prof = profile(tool);
  const paths = chains.map((c) => ({ chain: c, pts: chainPath(c) }));
  const boxes = paths.map(({ pts }) => {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const q of pts) if (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }
    return b;
  });
  const near = (x0, y0, x1, y1) => boxes.some((b) => x1 >= b[0] - R && x0 <= b[2] + R && y1 >= b[1] - R && y0 <= b[3] + R);
  const guard = surfaceGuard(model, zones, R, near);
  const bad = (q) => guard.hits(q, prof.h);
  let trimmed = 0, total = 0;
  const pieces = [];
  for (const { chain, pts } of paths) {
    // where the edge itself cannot be reached the chain is split too
    const s = splitPath(pts, chain.closed, bad, R);
    if (s.cut) trimmed++;
    for (const piece of s.pieces) if (piece.pts.length > 1) pieces.push({ pts: thin(piece.pts, p.tolerance / 2), closed: piece.closed });
  }
  if (!pieces.length) throw new Error(t('mfg.deburr.all_trimmed'));
  // order: the nearest start comes next (an open piece from either end, a closed one from any point)
  const st = ctx.model.stock.max[2];
  const lift = (z) => (ctx.clampZ === undefined ? z : Math.max(z, ctx.clampZ));
  const clearance = lift(st + p.clearance), retract = lift(Math.min(st + p.clearance, st + p.retract));
  const rest = pieces.slice();
  while (rest.length) {
    const from = P.pos || [0, 0];
    let bi = 0, br = 0, bd = Infinity;
    rest.forEach((piece, i) => {
      const n = piece.pts.length;
      const starts = piece.closed ? piece.pts.map((_, k) => k) : [0, n - 1];
      for (const k of starts) { const d = Math.hypot(piece.pts[k][0] - from[0], piece.pts[k][1] - from[1]); if (d < bd - 1e-9) { bd = d; bi = i; br = k; } }
    });
    const piece = rest.splice(bi, 1)[0];
    let pts = piece.pts;
    if (piece.closed) { const loop = pts.slice(0, -1); const k = br % loop.length; pts = [...loop.slice(k), ...loop.slice(0, k), loop[k]]; }
    else if (br) pts = [...pts].reverse();
    const s = pts[0];
    if (!P.pos) P.rapid(s[0], s[1], clearance);
    P.rapidZ(retract);
    P.rapid(s[0], s[1], retract);
    P.rapidZ(Math.min(retract, Math.max(s[2], ctx.stockAt(s[0], s[1], R)) + p.feedHeight));   // fast only above what stock is still there
    P.feedZ(s[2], sp.plunge);
    for (let k = 1; k < pts.length; k++) { P.feed(pts[k][0], pts[k][1], pts[k][2], sp.feed); total += len(sub(pts[k], pts[k - 1])); }
    P.rapidZ(retract);
  }
  P.rapidZ(clearance);
  ctx.breaks = zones;
  ctx.info.deburr = { chains: chains.length, edges: found.edges.length, trimmed, skipped: found.skipped, left: found.left, length: +total.toFixed(3), edgeIds: found.edges.map((e) => e.i) };
}
