/* SPDX-License-Identifier: Apache-2.0 */
/**
 * surface-face.js — 0.15 MW.755: one face of the part taken as a cc-nurbs surface, so a curve can be drawn on it. Flat, round (cylinder,
 * cone, ball, ring), swept and free-form faces; the surface's front is the face's outside. null when the face has no exact form here.
 *
 *   faceSurface(N, regen, fi, at) → { surface, trim } | null      at = the point clicked: a seam or a pole is put away from it
 */

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => mul(a, 1 / (len(a) || 1));
const perp = (d) => norm(cross(d, Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
const TAU = 2 * Math.PI;

/** The face's triangles as points. */
function triangles(mesh, fi) {
  const out = [], P = mesh.positions, I = mesh.indices;
  for (let t = 0; t < mesh.triFace.length; t++) {
    if (mesh.triFace[t] !== fi) continue;
    out.push([0, 1, 2].map((k) => { const v = I[t * 3 + k] * 3; return [P[v], P[v + 1], P[v + 2]]; }));
  }
  return out;
}

/** The angles about the axis (o, d) that the face covers: { a0, span, x, y }. A face that goes all the way round gets its seam opposite `at`. */
function sweep(o, d, pts, at) {
  let x = perp(d);
  const radial = (p) => { const q = sub(p, o); return sub(q, mul(d, dot(q, d))); };
  if (at && len(radial(at)) > 1e-9) x = norm(radial(at));
  const y = cross(d, x);
  const ang = pts.map((p) => { const q = radial(p); return len(q) > 1e-9 ? Math.atan2(dot(q, y), dot(q, x)) : null; }).filter((a) => a !== null).sort((a, b) => a - b);
  let gap = 0, from = 0;
  for (let i = 0; i < ang.length; i++) { const g = (i + 1 < ang.length ? ang[i + 1] : ang[0] + TAU) - ang[i]; if (g > gap) { gap = g; from = i + 1 < ang.length ? ang[i + 1] : ang[0]; } }
  const full = gap < 0.35;   // tessellation steps are smaller than this; a real opening is wider
  return full ? { a0: -Math.PI, span: TAU, x, y } : { a0: from, span: TAU - gap, x, y };
}
const dirAt = (sw, a) => add(mul(sw.x, Math.cos(a)), mul(sw.y, Math.sin(a)));

/** The profile curve (in the half plane at angle a0) turned through the sweep. */
const turn = (N, curve, o, d, sw) => N.construct.revolve(curve, o, d, sw.span).surface;

function exactCurve(N, c, t0, t1) {
  if (c.kind === 'line') return N.curve.line(add(c.o, mul(c.d, t0)), add(c.o, mul(c.d, t1)));
  if (c.kind === 'circle') return N.curve.arc(c.c, c.x, c.y, c.r, t0, t1);
  if (c.kind !== 'nurbs') return null;
  const full = N.curve.cleanCurve({ deg: c.deg, knots: c.k, cvs: Array.from({ length: c.P.length / 3 }, (_, i) => c.P.slice(3 * i, 3 * i + 3)), w: c.W || null });
  return full;
}

function build(N, f, pts, at) {
  if (f.type === 'plane') {
    const n = norm(f.n), e1 = perp(n), e2 = cross(n, e1), o = pts[0];
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of pts) { const q = sub(p, o), a = dot(q, e1), b = dot(q, e2); u0 = Math.min(u0, a); u1 = Math.max(u1, a); v0 = Math.min(v0, b); v1 = Math.max(v1, b); }
    const m = 0.02 * Math.max(u1 - u0, v1 - v0);
    u0 -= m; u1 += m; v0 -= m; v1 += m;
    const P = (a, b) => add(o, add(mul(e1, a), mul(e2, b)));
    return { degU: 1, degV: 1, knotsU: [0, 0, u1 - u0, u1 - u0], knotsV: [0, 0, v1 - v0, v1 - v0], cvs: [[P(u0, v0), P(u0, v1)], [P(u1, v0), P(u1, v1)]], w: null };
  }
  if (f.type === 'cylinder') {
    const d = norm(f.axis.d), o = f.axis.o, sw = sweep(o, d, pts, at);
    const h = pts.map((p) => dot(sub(p, o), d)), h0 = Math.min(...h), h1 = Math.max(...h);
    const e = mul(dirAt(sw, sw.a0), f.r);
    return turn(N, N.curve.line(add(add(o, mul(d, h0)), e), add(add(o, mul(d, h1)), e)), o, d, sw);
  }
  const s = f.surf;
  if (!s) return null;
  if (s.type === 'cone') {
    const d = norm(s.d), sw = sweep(s.o, d, pts, at);
    const h = pts.map((p) => dot(sub(p, s.o), d)), h0 = Math.min(...h), h1 = Math.max(...h), e = dirAt(sw, sw.a0);
    const P = (t) => add(add(s.o, mul(d, t)), mul(e, s.r0 + s.k * t));
    return turn(N, N.curve.line(P(h0), P(h1)), s.o, d, sw);
  }
  if (s.type === 'sphere') {
    const k = at ? norm(sub(at, s.c)) : [1, 0, 0], d = perp(k), sw = sweep(s.c, d, pts, at), e = dirAt(sw, sw.a0);
    return turn(N, N.curve.arc(s.c, mul(d, -1), e, s.r, 0, Math.PI), s.c, d, sw);
  }
  if (s.type === 'torus') {
    const d = norm(s.d), sw = sweep(s.c, d, pts, at), e = dirAt(sw, sw.a0), c = add(s.c, mul(e, s.R));
    return turn(N, N.curve.arc(c, e, d, s.r, -Math.PI, Math.PI), s.c, d, sw);
  }
  if (s.type === 'extrusion') {
    const curve = exactCurve(N, s.curve, s.range[0], s.range[1]);
    if (!curve) return null;
    const moved = N.curve.transform(curve, [1, 0, 0, s.d[0] * s.range[2], 0, 1, 0, s.d[1] * s.range[2], 0, 0, 1, s.d[2] * s.range[2], 0, 0, 0, 1]);
    return N.construct.extrude(moved, mul(s.d, s.range[3] - s.range[2])).surface;
  }
  if (s.type === 'revolution') {
    const curve = exactCurve(N, s.curve, s.range[2], s.range[3]);
    if (!curve) return null;
    const d = norm(s.d), sw = sweep(s.o, d, pts, at);
    // the profile is turned from where the record puts it to where the face begins
    const c = Math.cos, sn = Math.sin, p0 = N.curve.point(curve, curve.knots[curve.deg]);
    const radial = (p) => { const q = sub(p, s.o); return sub(q, mul(d, dot(q, d))); };
    const r = radial(p0), a = len(r) > 1e-9 ? sw.a0 - Math.atan2(dot(r, sw.y), dot(r, sw.x)) : 0;
    const R = (i, j) => c(a) * (i === j ? 1 : 0) + (1 - c(a)) * d[i] * d[j] + sn(a) * [[0, -d[2], d[1]], [d[2], 0, -d[0]], [-d[1], d[0], 0]][i][j];
    const m = [0, 1, 2].flatMap((i) => [R(i, 0), R(i, 1), R(i, 2), s.o[i] - (R(i, 0) * s.o[0] + R(i, 1) * s.o[1] + R(i, 2) * s.o[2])]);
    return turn(N, N.curve.transform(curve, [...m, 0, 0, 0, 1]), s.o, d, sw);
  }
  if (s.type === 'bspline') {
    const P = (i, j) => { const k = 3 * (i * s.nv + j); return [s.P[k], s.P[k + 1], s.P[k + 2]]; };
    return { degU: s.ud, degV: s.vd, knotsU: s.uk, knotsV: s.vk, cvs: Array.from({ length: s.nu }, (_, i) => Array.from({ length: s.nv }, (_, j) => P(i, j))),
      w: s.W ? Array.from({ length: s.nu }, (_, i) => s.W.slice(i * s.nv, (i + 1) * s.nv)) : null };
  }
  return null;
}

/** A flat face's outline and holes in the patch's (u, v), from the edges its triangles do not share. */
function outline(N, surface, tris) {
  const [o, , p10] = [surface.cvs[0][0], surface.cvs[0][1], surface.cvs[1][0]];
  const eu = norm(sub(p10, o)), ev = norm(sub(surface.cvs[0][1], o));
  const key = (p) => p.map((v) => Math.round(v * 1e5)).join(',');
  const edges = new Map(), where = new Map();
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const a = key(t[k]), b = key(t[(k + 1) % 3]);
    where.set(a, t[k]);
    if (edges.has(b + '|' + a)) edges.delete(b + '|' + a); else edges.set(a + '|' + b, [a, b]);
  }
  const next = new Map();
  for (const [a, b] of edges.values()) next.set(a, b);
  const loops = [];
  while (next.size) {
    const start = next.keys().next().value, loop = [];
    for (let k = start; next.has(k);) { const to = next.get(k); next.delete(k); const q = sub(where.get(k), o); loop.push([dot(q, eu), dot(q, ev)]); k = to; }
    if (loop.length >= 3) loops.push(loop);
  }
  const area = (L) => L.reduce((s, p, i) => { const q = L[(i + 1) % L.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  loops.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  if (!loops.length) return null;
  let trim = N.trim.addLoop(surface, null, loops[0], { hole: false });
  for (const h of loops.slice(1)) trim = N.trim.addLoop(surface, trim, h, { hole: true });
  return trim;
}

export function faceSurface(N, regen, fi, at = null) {
  const f = regen?.faces?.[fi], mesh = regen?.mesh;
  if (!f || !mesh?.triFace) return null;
  const tris = triangles(mesh, fi);
  if (!tris.length) return null;
  const pts = tris.flat();
  try {
    let surface = build(N, f, pts, at);
    if (!surface) return null;
    surface = N.surface.cleanSurface(surface);
    // checked against the face as drawn: its corners lie on the surface (the mesh's own corners are exact points of the face)
    const size = N.surface.size(surface);
    for (let i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 24))) if (!(N.surface.closestPoint(surface, pts[i]).d <= Math.max(0.02, 2e-4 * size))) return null;
    // front = outside: compare with the biggest triangle's own normal
    let best = null, area = 0;
    for (const t of tris) { const n = cross(sub(t[1], t[0]), sub(t[2], t[0])), a = len(n); if (a > area) { area = a; best = { n, c: mul(add(add(t[0], t[1]), t[2]), 1 / 3) }; } }
    if (best) {
      const uv = N.surface.closestPoint(surface, best.c);
      if (dot(N.surface.normal(surface, uv.u, uv.v), best.n) < 0) surface = N.surface.reverse(surface, 'u');
    }
    let trim = null;
    if (f.type === 'plane') { try { trim = outline(N, surface, tris); } catch { trim = null; } }
    return { surface, trim };
  } catch { return null; }
}
