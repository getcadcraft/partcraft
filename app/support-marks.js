/* SPDX-License-Identifier: Apache-2.0 */
/**
 * support-marks.js — MW.1359: faces and sketch areas of a part marked "support here" or "no support here". DOM-free; Node-tested.
 *
 * In the part file (top level `supportMarks`, no file version: an older PartCraft opens the file and ignores the key):
 *   supportMarks = [{ id, mode: 'enforce' | 'block', hidden?, on: { kind: 'face', ref: { name, at } } | { kind: 'sketch', sketch, region, body? } }]
 * A face mark follows its face by name, the face nearest `at` when several share it (the rule of face-colors.js). A mark that
 * finds no face stays in the list and is flagged. A later mark wins over an earlier one on the same triangle.
 *
 *   cleanSupportMarks(raw) → list                               the only way marks from a file get in (untrusted)
 *   addFaceMarks(list, faces, indexes, mode) → new list         one mark per face; a face already marked takes the new mode
 *   addSketchMark(list, sketch, region, body, mode) → new list
 *   regionsOf(sketch) → [{ region, outer, holes, area }]        the closed areas of a sketch (outer loop with its direct holes)
 *   findMarkFace(faces, ref) → index | -1
 *   markedMesh(list, { mesh, faces, faceBody, sketchOf }) → { mesh, support, missing }
 *       sketchOf(id) → { sketch, frame: { o, x, y, n } } | null
 *       mesh: the same mesh, or (with sketch areas) a new indexed one cut along the outlines, still closed, with triFace kept
 *       support: per triangle 'enforce' | 'block' | null, or null when no mark shows · missing: ids of marks that found nothing
 */
import * as S from './sketch.js';
import { weld } from './print3d.js';
import { pointInRing } from './geom2d.js';

export const LIMIT = 500;
export const MODES = Object.freeze(['enforce', 'block']);
const EPS = 8e-3;   // mm: a corner this close to a cut line is on it
const MERGE = 4e-3;   // mm: points of a cut mesh this close are one (no triangle too thin for a writer to keep)

const fin3 = (a) => Array.isArray(a) && a.length === 3 && a.every((v) => Number.isFinite(v));
const word = (s, n = 400) => typeof s === 'string' && s.length > 0 && s.length <= n;

export function cleanSupportMarks(raw) {
  const out = [], seen = new Set();
  if (!Array.isArray(raw)) return out;
  for (const e of raw.slice(0, LIMIT)) {
    if (!e || !MODES.includes(e.mode) || !e.on) continue;
    let on = null;
    if (e.on.kind === 'face' && e.on.ref && word(e.on.ref.name)) on = { kind: 'face', ref: { name: e.on.ref.name, ...(fin3(e.on.ref.at) ? { at: e.on.ref.at.map(Number) } : {}) } };
    else if (e.on.kind === 'sketch' && word(e.on.sketch, 60) && Number.isInteger(e.on.region) && e.on.region >= 0 && e.on.region < 10000) on = { kind: 'sketch', sketch: e.on.sketch, region: e.on.region, ...(word(e.on.body, 60) ? { body: e.on.body } : {}) };
    if (!on) continue;
    let id = typeof e.id === 'string' && /^s\d{1,6}$/.test(e.id) && !seen.has(e.id) ? e.id : null;
    if (!id) { let n = 1; while (seen.has('s' + n)) n++; id = 's' + n; }
    seen.add(id);
    out.push({ id, mode: e.mode, ...(e.hidden === true ? { hidden: true } : {}), on });
  }
  return out;
}

const nextId = (list) => 's' + (list.reduce((a, m) => Math.max(a, Number(m.id.slice(1)) || 0), 0) + 1);

export function findMarkFace(faces, ref) {
  let best = -1, bd = Infinity;
  (faces || []).forEach((f, i) => {
    if (f.name !== ref.name) return;
    const d = ref.at && f.at ? Math.hypot(f.at[0] - ref.at[0], f.at[1] - ref.at[1], f.at[2] - ref.at[2]) : 0;
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

export function addFaceMarks(list, faces, indexes, mode) {
  const picked = [...new Set(indexes)].filter((i) => faces[i]?.name);
  if (!MODES.includes(mode) || !picked.length) return list || [];
  const out = (list || []).filter((m) => !(m.on.kind === 'face' && picked.includes(findMarkFace(faces, m.on.ref))));
  for (const i of picked) out.push({ id: nextId(out), mode, on: { kind: 'face', ref: { name: faces[i].name, ...(faces[i].at ? { at: faces[i].at.map((v) => +v.toFixed(6)) } : {}) } } });
  return out.slice(0, LIMIT);
}

export function addSketchMark(list, sketch, region, body, mode) {
  if (!MODES.includes(mode)) return list || [];
  const out = (list || []).filter((m) => !(m.on.kind === 'sketch' && m.on.sketch === sketch && m.on.region === region && (m.on.body || null) === (body || null)));
  out.push({ id: nextId(out), mode, on: { kind: 'sketch', sketch, region, ...(body ? { body } : {}) } });
  return out.slice(0, LIMIT);
}

const ringArea = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a / 2); };

export function regionsOf(sketch) {
  if (!sketch || !Array.isArray(sketch.entities)) return [];
  let p;
  try { p = S.profile(sketch, 96); } catch { return []; }
  if (p.error || !p.loops?.length) return [];
  const loops = p.loops, inside = (a, b) => a !== b && pointInRing(loops[a][0][0], loops[a][0][1], loops[b]);
  const depth = loops.map((_, i) => loops.reduce((n, __, j) => n + (inside(i, j) ? 1 : 0), 0));
  const out = [];
  loops.forEach((l, i) => {
    if (depth[i] % 2) return;
    const holes = loops.filter((h, j) => depth[j] === depth[i] + 1 && inside(j, i));
    out.push({ region: out.length, outer: l, holes, area: ringArea(l) - holes.reduce((a, h) => a + ringArea(h), 0) });
  });
  return out;
}

const inRegion = (p, r) => pointInRing(p[0], p[1], r.outer) && !r.holes.some((h) => pointInRing(p[0], p[1], h));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Does triangle (three points) face the sketch plane: it looks towards the plane, or lies in it. */
function facing(a, b, c, frame) {
  const nn = cross(sub(b, a), sub(c, a)), l = Math.hypot(...nn);
  if (!l) return false;
  const d = dot(nn, frame.n) / l;
  const s = dot(sub([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3], frame.o), frame.n);
  if (Math.abs(s) < 0.01) return Math.abs(d) > 0.05;
  return -Math.sign(s) * d > 0.05;
}

/** Points within MERGE made one; a triangle that loses a corner that way goes (its neighbors now share an edge), so the mesh stays closed. */
function merge(positions, tris) {
  const cell = new Map(), to = new Int32Array(positions.length / 3), out = [];
  for (let i = 0; i < to.length; i++) {
    const x = positions[3 * i], y = positions[3 * i + 1], z = positions[3 * i + 2], c = [x, y, z].map((v) => Math.floor(v / MERGE));
    let found = -1;
    for (let dx = -1; dx <= 1 && found < 0; dx++) for (let dy = -1; dy <= 1 && found < 0; dy++) for (let dz = -1; dz <= 1 && found < 0; dz++) {
      for (const j of cell.get((c[0] + dx) + ',' + (c[1] + dy) + ',' + (c[2] + dz)) || []) {
        if (Math.hypot(out[3 * j] - x, out[3 * j + 1] - y, out[3 * j + 2] - z) <= MERGE) { found = j; break; }
      }
    }
    if (found < 0) {
      found = out.length / 3; out.push(x, y, z);
      const k = c.join(','); (cell.get(k) || cell.set(k, []).get(k)).push(found);
    }
    to[i] = found;
  }
  return { positions: out, tris: unflat(out, tris.map((t) => ({ ...t, v: t.v.map((i) => to[i]) })).filter((t) => t.v[0] !== t.v[1] && t.v[1] !== t.v[2] && t.v[2] !== t.v[0])) };
}

/** A triangle with no area (its three corners on one line) goes: its long side's neighbor is split at the middle corner instead. */
function unflat(P, tris) {
  const flat = (v) => {
    const [a, b, c] = v.map((i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]]), n = cross(sub(b, a), sub(c, a));
    const long = Math.max(Math.hypot(...sub(b, a)), Math.hypot(...sub(c, b)), Math.hypot(...sub(a, c)));
    return Math.hypot(...n) < long * 1e-5;
  };
  for (let round = 0; round < 40; round++) {
    const edge = new Map();
    tris.forEach((t, n) => { for (let k = 0; k < 3; k++) edge.set(t.v[k] + ',' + t.v[(k + 1) % 3], n); });
    const gone = new Set(), used = new Set(), add = [];
    tris.forEach((t, n) => {
      if (used.has(n) || !flat(t.v)) return;
      // the longest side u → v, the corner m between them
      const len = [0, 1, 2].map((k) => Math.hypot(...[0, 1, 2].map((c) => P[3 * t.v[(k + 1) % 3] + c] - P[3 * t.v[k] + c])));
      const k = len.indexOf(Math.max(...len)), u = t.v[k], v = t.v[(k + 1) % 3], m = t.v[(k + 2) % 3], o = edge.get(v + ',' + u);
      if (o === undefined || used.has(o)) return;
      const q = tris[o], w = q.v.find((i) => i !== u && i !== v);
      used.add(n); used.add(o); gone.add(n); gone.add(o);
      add.push({ ...q, v: [v, m, w] }, { ...q, v: [m, u, w] });
    });
    if (!gone.size) break;
    tris = [...tris.filter((_, n) => !gone.has(n)), ...add];
  }
  return tris;
}

/** Cut triangles along the segments of the outline. An edge that is split is split for both its triangles, so the mesh stays closed. */
function cutAlong(mesh, frame, segments, wanted) {
  const pos = Array.from(mesh.positions), uv = [];
  const uvOf = (i) => uv[i] || (uv[i] = (() => { const q = sub([pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]], frame.o); return [dot(q, frame.x), dot(q, frame.y)]; })());
  let tris = [];
  for (let t = 0; t < mesh.indices.length / 3; t++) tris.push({ v: [mesh.indices[3 * t], mesh.indices[3 * t + 1], mesh.indices[3 * t + 2]], src: t, on: wanted(t) });
  for (const [p, q] of segments) {
    const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy);
    if (len < EPS) continue;
    const side = (i) => { const a = uvOf(i), d = (dx * (a[1] - p[1]) - dy * (a[0] - p[0])) / len; return Math.abs(d) < EPS ? 0 : d; };
    const along = (a) => ((a[0] - p[0]) * dx + (a[1] - p[1]) * dy) / len;
    const split = new Map(), key = (a, b) => (a < b ? a + ',' + b : b + ',' + a);
    for (const tr of tris) {
      if (!tr.on) continue;
      const s = tr.v.map(side);
      if (!(s.some((x) => x > 0) && s.some((x) => x < 0))) continue;
      // where the line crosses the triangle, as distances along the segment: it must overlap the segment itself
      const cut = [];
      for (let k = 0; k < 3; k++) {
        if (s[k] === 0) cut.push(along(uvOf(tr.v[k])));
        const j = (k + 1) % 3;
        if (s[k] * s[j] < 0) { const a = uvOf(tr.v[k]), b = uvOf(tr.v[j]), f = s[k] / (s[k] - s[j]); cut.push(along([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])); }
      }
      if (Math.max(...cut) <= EPS || Math.min(...cut) >= len - EPS) continue;
      for (let k = 0; k < 3; k++) {
        const j = (k + 1) % 3;
        if (s[k] * s[j] >= 0) continue;
        const a = tr.v[k], b = tr.v[j], e = key(a, b);
        if (split.has(e)) continue;
        const lo = Math.min(a, b), hi = Math.max(a, b), sl = side(lo), sh = side(hi), f = sl / (sl - sh), n = pos.length / 3;
        for (let c = 0; c < 3; c++) pos.push(pos[3 * lo + c] + (pos[3 * hi + c] - pos[3 * lo + c]) * f);
        split.set(e, n);
      }
    }
    if (!split.size) continue;
    const next = [];
    for (const tr of tris) {
      const [a, b, c] = tr.v, m = [split.get(key(a, b)), split.get(key(b, c)), split.get(key(c, a))];
      const n = m.filter((x) => x !== undefined).length;
      if (!n) { next.push(tr); continue; }
      const add = (x, y, z) => next.push({ v: [x, y, z], src: tr.src, on: tr.on });
      // turn the triangle so the split edges are the first ones
      let v = [a, b, c], e = m;
      const rot = () => { v = [v[1], v[2], v[0]]; e = [e[1], e[2], e[0]]; };
      if (n === 1) { while (e[0] === undefined) rot(); add(v[0], e[0], v[2]); add(e[0], v[1], v[2]); }
      else if (n === 2) { while (!(e[0] !== undefined && e[1] !== undefined)) rot(); add(e[0], v[1], e[1]); add(v[0], e[0], e[1]); add(v[0], e[1], v[2]); }
      else { add(v[0], e[0], e[2]); add(e[0], v[1], e[1]); add(e[2], e[1], v[2]); add(e[0], e[1], e[2]); }
    }
    tris = next;
    if (tris.length > 200000) break;
  }
  return { positions: pos, tris };
}

export function markedMesh(list, { mesh, faces = [], faceBody = null, sketchOf = null } = {}) {
  const missing = [];
  if (!list?.length || !mesh?.indices?.length) return { mesh, support: null, missing };
  const faceMarks = new Map(), areas = [];
  list.forEach((m, order) => {
    if (m.on.kind === 'face') {
      const i = mesh.triFace ? findMarkFace(faces, m.on.ref) : -1;
      if (i < 0) missing.push(m.id); else faceMarks.set(i, { mode: m.mode, order });
    } else {
      const got = sketchOf?.(m.on.sketch), reg = got?.frame ? regionsOf(got.sketch)[m.on.region] : null;
      if (!reg) missing.push(m.id); else areas.push({ ...m, order, frame: got.frame, reg });
    }
  });
  let out = mesh, src = null;
  if (areas.length) {
    // one indexed mesh first: a cut edge must be the same edge for both its triangles
    const w = weld(mesh, 1e-4, { from: true });
    const tf = mesh.triFace ? Int32Array.from(w.from, (t) => mesh.triFace[t]) : null;
    let cur = { positions: w.positions, indices: w.indices };
    src = Array.from({ length: w.indices.length / 3 }, (_, t) => t);
    for (const a of areas) {
      const P = cur.positions, I = cur.indices, pt = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
      const wanted = (t) => (!a.on.body || !faceBody || !tf || faceBody[tf[src[t]]] === a.on.body) && facing(pt(I[3 * t]), pt(I[3 * t + 1]), pt(I[3 * t + 2]), a.frame);
      const segs = [];
      for (const ring of [a.reg.outer, ...a.reg.holes]) ring.forEach((p, k) => segs.push([p, ring[(k + 1) % ring.length]]));
      const raw = cutAlong(cur, a.frame, segs, wanted), cut = merge(raw.positions, raw.tris);
      cur = { positions: cut.positions, indices: cut.tris.flatMap((x) => x.v) };
      src = cut.tris.map((x) => src[x.src]);
    }
    out = { positions: Float64Array.from(cur.positions), indices: Uint32Array.from(cur.indices), ...(tf ? { triFace: Int32Array.from(src, (t) => tf[t]) } : {}) };
    if (mesh.triStyle) { out.triStyle = Int32Array.from(src, (t) => mesh.triStyle[w.from[t]]); out.styles = mesh.styles; }
  }
  const nt = out.indices.length / 3, support = new Array(nt).fill(null), P = out.positions, I = out.indices;
  const pt = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  const rank = new Int32Array(nt).fill(-1);
  if (out.triFace) for (let t = 0; t < nt; t++) { const f = faceMarks.get(out.triFace[t]); if (f) { support[t] = f.mode; rank[t] = f.order; } }
  for (const a of areas) {
    let hit = 0;
    for (let t = 0; t < nt; t++) {
      if (rank[t] > a.order) continue;
      if (a.on.body && faceBody && out.triFace && faceBody[out.triFace[t]] !== a.on.body) continue;
      const A = pt(I[3 * t]), B = pt(I[3 * t + 1]), C = pt(I[3 * t + 2]);
      if (!facing(A, B, C, a.frame)) continue;
      const q = sub([(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3], a.frame.o);
      if (!inRegion([dot(q, a.frame.x), dot(q, a.frame.y)], a.reg)) continue;
      support[t] = a.mode; rank[t] = a.order; hit++;
    }
    if (!hit) missing.push(a.id);
  }
  return { mesh: out, support: support.some(Boolean) ? support : null, missing };
}

/** Per-triangle support → the writers' lists for one object: [{ object, mode, tris: Uint32Array }]. */
export function supportLists(support, object = 0) {
  if (!support) return [];
  return MODES.map((mode) => ({ object, mode, tris: Uint32Array.from(support.flatMap((s, t) => (s === mode ? [t] : []))) })).filter((x) => x.tris.length);
}
