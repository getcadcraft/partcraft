/* SPDX-License-Identifier: Apache-2.0 */
/**
 * flush-faces.js — faces of two bodies that lie on each other (no DOM, no three.js).
 *   bodyOrder / depthSteps: which of two faces in one plane is drawn (the body later in the list).
 *   meshBodies / sharedAreas: where flat faces of two bodies, looking the same way, share an area of one plane.
 */
export const FLUSH_MODES = ['hatch', 'calm', 'flicker'];
export const cleanMode = (v) => (FLUSH_MODES.includes(v) ? v : 'hatch');

export const MAX_RANKS = 8;            // bodies past the eighth draw at the eighth's depth
export const MAX_FACES = 1500;         // flat faces looked at per body
export const MAX_BODIES = 100;
export const MAX_TRI_PAIRS = 400000;   // triangle against triangle clips in one look

/** bodies: the body list ([{ id }] or ids) → Map id → rank 0…MAX_RANKS-1 in list order. */
export function bodyOrder(bodies) {
  const m = new Map();
  (bodies || []).forEach((b, i) => m.set(typeof b === 'object' && b ? b.id : b, Math.min(i, MAX_RANKS - 1)));
  return m;
}

/** Per triangle corner: how many steps behind the usual face depth it is drawn (0 = the body that wins). null when nothing differs. */
export function depthSteps(mesh, faceBody, bodies) {
  if (!mesh?.triFace || !faceBody || !(bodies?.length > 1)) return null;
  const rank = bodyOrder(bodies), top = Math.min(bodies.length, MAX_RANKS) - 1;
  const nt = mesh.indices.length / 3, out = new Float32Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const r = rank.get(faceBody[mesh.triFace[t]]);
    const v = r === undefined ? 0 : top - r;
    out[3 * t] = out[3 * t + 1] = out[3 * t + 2] = v;
  }
  return out;
}

/** The display mesh by body and face: [{ id, faces: [{ face, tris: [[p, q, r], …] }] }] in body-list order. */
export function meshBodies(mesh, faceBody, ids) {
  if (!mesh?.triFace || !faceBody) return [];
  const by = new Map((ids || []).map((id) => [id, new Map()]));
  const P = mesh.positions, I = mesh.indices;
  const pt = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  for (let t = 0; t < I.length / 3; t++) {
    const f = mesh.triFace[t], faces = by.get(faceBody[f]);
    if (!faces) continue;
    let list = faces.get(f);
    if (!list) faces.set(f, (list = []));
    list.push([pt(I[3 * t]), pt(I[3 * t + 1]), pt(I[3 * t + 2])]);
  }
  return [...by].map(([id, faces]) => ({ id, faces: [...faces].map(([face, tris]) => ({ face, tris })) }));
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : null; };

/** A flat face → { face, tris, n, d, min, max }, or null when it is curved or empty. */
function flatFace(f, tol) {
  const s = [0, 0, 0];
  for (const [a, b, c] of f.tris) { const k = cross(sub(b, a), sub(c, a)); s[0] += k[0]; s[1] += k[1]; s[2] += k[2]; }
  const n = unit(s);
  if (!n) return null;
  let d = 0, count = 0;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const t of f.tris) for (const p of t) {
    d += dot(n, p); count++;
    for (let k = 0; k < 3; k++) { if (p[k] < min[k]) min[k] = p[k]; if (p[k] > max[k]) max[k] = p[k]; }
  }
  d /= count;
  for (const t of f.tris) for (const p of t) if (Math.abs(dot(n, p) - d) > tol) return null;
  return { face: f.face, tris: f.tris, n, d, min, max };
}

const area2 = (poly) => { let s = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/** Triangle `subject` cut by the sides of the counter-clockwise triangle `clip` (2D): the shared polygon. */
function clipTri(subject, clip) {
  let poly = subject;
  for (let i = 0; i < 3 && poly.length; i++) {
    const a = clip[i], b = clip[(i + 1) % 3];
    const side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const out = [];
    for (let j = 0; j < poly.length; j++) {
      const p = poly[j], q = poly[(j + 1) % poly.length], sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const k = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
    }
    poly = out;
  }
  return poly;
}

/** Two axes of the plane with normal n, with u × v = n. */
export function planeAxes(n) {
  const k = Math.abs(n[0]) <= Math.abs(n[1]) && Math.abs(n[0]) <= Math.abs(n[2]) ? [1, 0, 0] : Math.abs(n[1]) <= Math.abs(n[2]) ? [0, 1, 0] : [0, 0, 1];
  const u = unit(cross(k, n));
  return [u, cross(n, u)];
}

/**
 * bodies: [{ id, faces: [{ face, tris }] }]. → { areas: [{ a: { body, face }, b: { body, face }, normal, tris, area }], skipped }.
 * Two faces count when they are flat, lie in one plane within `tol`, look the SAME way and share more than a sliver.
 * `only` (ids): at least one body of the pair is among them. `skipped`: faces or face pairs left out by the caps.
 */
export function sharedAreas(bodies, { tol = 1e-3, only = null, maxFaces = MAX_FACES, maxBodies = MAX_BODIES, maxPairs = MAX_TRI_PAIRS } = {}) {
  const want = only ? new Set(only) : null;
  const areas = [];
  let skipped = 0, budget = maxPairs;
  // by id, so the answer does not depend on the order the bodies are handed over in
  const list = [...(bodies || [])].sort((x, y) => (String(x.id) < String(y.id) ? -1 : 1));
  if (want && !list.some((b) => want.has(b.id))) return { areas, skipped };
  for (const b of list.slice(maxBodies)) skipped += b.faces.length;
  const flats = list.slice(0, maxBodies).map((b) => {
    const out = [];
    for (const f of b.faces) {
      const x = flatFace(f, tol);
      if (!x) continue;
      if (out.length >= maxFaces) skipped++; else out.push(x);
    }
    return { id: b.id, faces: out };
  });
  for (let i = 0; i < flats.length; i++) {
    for (let j = i + 1; j < flats.length; j++) {
      const A = flats[i], B = flats[j];
      if (want && !want.has(A.id) && !want.has(B.id)) continue;
      for (const fa of A.faces) {
        for (const fb of B.faces) {
          if (dot(fa.n, fb.n) < 0.99999) continue;
          if ([0, 1, 2].some((k) => fa.min[k] > fb.max[k] + tol || fb.min[k] > fa.max[k] + tol)) continue;
          if (fb.tris.some((t) => t.some((p) => Math.abs(dot(fa.n, p) - fa.d) > tol))) continue;
          if (budget < fa.tris.length * fb.tris.length) { skipped++; continue; }
          budget -= fa.tris.length * fb.tris.length;
          const hit = overlap(fa, fb);
          if (hit) areas.push({ a: { body: A.id, face: fa.face }, b: { body: B.id, face: fb.face }, normal: fa.n, ...hit });
        }
      }
    }
  }
  return { areas, skipped };
}

function overlap(fa, fb) {
  const [u, v] = planeAxes(fa.n);
  const flat = (t) => { const p = t.map((q) => [dot(q, u), dot(q, v)]); if (area2(p) < 0) p.reverse(); return p; };
  const as = fa.tris.map(flat), bs = fb.tris.map(flat);
  const back = (p) => [0, 1, 2].map((k) => u[k] * p[0] + v[k] * p[1] + fa.n[k] * fa.d);
  const tris = [];
  let area = 0;
  for (const a of as) {
    if (area2(a) <= 0) continue;
    for (const b of bs) {
      const poly = clipTri(b, a);
      if (poly.length < 3) continue;
      const s = area2(poly);
      let round = 0;
      for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; round += Math.hypot(q[0] - p[0], q[1] - p[1]); }
      if (!(s > 0) || (2 * s) / round < 1e-3) continue;   // a line's worth of rounding, not a shared area
      area += s;
      for (let i = 1; i + 1 < poly.length; i++) tris.push([back(poly[0]), back(poly[i]), back(poly[i + 1])]);
    }
  }
  return area > 0.01 ? { tris, area } : null;
}
