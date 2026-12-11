/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-mirror.js — mirrored components in an assembly (0.14 MW.232; DOM-free; Node-tested in test-asm-mirror.mjs).
 *
 *   asm.mirrors = [{ id: 'm<n>', source: instance id, copy: instance id (marked `mir`), plane, mode: 'same' | 'hand',
 *                    sym?: { o, n } (mode 'same': the part's own mirror plane, part coordinates) }]
 *   plane = { kind: 'base', axis: 'x' | 'y' | 'z' (the plane's normal: an assembly plane through the origin, moved `offset` mm) }
 *         | { kind: 'face', inst, plane: PlaneRef (a flat face of a part) }
 *   mode 'hand': the copy is an instance of a part of its own, asm.parts[pid] = { name, part: { …source, mirrored: true },
 *                handedOf: source part id }, remade whenever the source part changes (syncMirrors).
 *
 * The copy's place is R · W · S: S the part's own mirror (mode 'same': its symmetry plane; mode 'hand': x → −x, which the
 * part's mirrored geometry already carries), W where the source sits, R the reflection in the chosen plane. Two reflections:
 * the matrix is always a turn and a move (determinant +1). A copy follows its source and the plane, cannot be moved or mated,
 * and goes with its source; Break makes it a plain part. A file with a mirror is assembly file version 12.
 *
 * A sub-assembly can be mirrored whole (0.14 MW.557, addMirrorSub): every part of it, those of the sub-assemblies inside it too, gets
 * a mirror record of its own with the same plane, marked `set: 'ms<n>'` and `sub: <sub-assembly id>`. Each part is mirrored as the
 * same part when the mode asked for is 'auto' and the part has a mirror plane of its own, else as an opposite-hand part (the rule of
 * a single part). The records are ordinary mirrors, so the copies follow their sources, the plane and a changed part; Break and
 * Delete of one copy act on the whole set (breakMirrorSet / deleteMirrorSet). A file with a set is assembly file version 16.
 *
 *   symmetryPlane(build) → { o, n } | null      the part's own mirror plane, within SYM_TOL × the part's size
 *   addMirror(asm, sourceId, { plane, mode, sym }) → mirror      breakMirror(asm, id) → instance      deleteMirror(asm, id)
 *   placeMirrors(asm, world, builds, problems)      syncMirrors(asm) → true when a part was remade
 *   mirrorDrop(asm, instId) → [instance ids to remove too]      mirrorOf(asm, instId)      readMirrors(raw, asm, take, notes)
 */
import * as V from './vec.js';
import { t } from './i18n.js';
import { planeFrame } from './kernel.js';
import { readPlane } from './part.js';
import { BoxTree } from './bvh.js';
import { removeInstance, insertPart } from './assembly.js';
import { subById, subMembers } from './asm-sub-read.js';   // 0.14 MW.557

export const MAX_MIRRORS = 500;
export const SYM_TOL = 1e-3;          // of the part's box diagonal (at least 0.001 mm)
const SYM_SAMPLES = 4000;
export const FLIP_X = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const byId = (asm, id) => asm.instances.find((i) => i.id === id) || null;

export const mirrorOf = (asm, instId) => (asm.mirrors || []).find((m) => m.copy === instId) || null;
export const det3 = (m) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);

// ---------------------------------------------------------------- has the part a mirror plane of its own?

/** Squared distance from p to the triangle (a, b, c) (Ericson, Real-Time Collision Detection 5.1.5). */
function distTri(p, a, b, c) {
  const ab = V.sub(b, a), ac = V.sub(c, a), ap = V.sub(p, a);
  const d1 = V.dot(ab, ap), d2 = V.dot(ac, ap);
  const to = (q) => { const w = V.sub(p, q); return V.dot(w, w); };
  if (d1 <= 0 && d2 <= 0) return to(a);
  const bp = V.sub(p, b), d3 = V.dot(ab, bp), d4 = V.dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return to(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return to(V.add(a, V.mul(ab, d1 / (d1 - d3))));
  const cp = V.sub(p, c), d5 = V.dot(ab, cp), d6 = V.dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return to(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return to(V.add(a, V.mul(ac, d2 / (d2 - d6))));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return to(V.add(b, V.mul(V.sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6))));
  const den = 1 / (va + vb + vc);
  return to(V.add(a, V.add(V.mul(ab, vb * den), V.mul(ac, vc * den))));
}

/** Eigenvectors of a symmetric 3×3 (Jacobi turns). */
function eigen(m) {
  const A = m.map((r) => [...r]), E = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 30; sweep++) {
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(A[p][q]) < 1e-300) continue;
      const th = 0.5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]), c = Math.cos(th), s = Math.sin(th);
      for (let k = 0; k < 3; k++) { const x = A[k][p], y = A[k][q]; A[k][p] = c * x - s * y; A[k][q] = s * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = A[p][k], y = A[q][k]; A[p][k] = c * x - s * y; A[q][k] = s * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = E[k][p], y = E[k][q]; E[k][p] = c * x - s * y; E[k][q] = s * x + c * y; }
    }
  }
  return [0, 1, 2].map((j) => [E[0][j], E[1][j], E[2][j]]);
}

const symCache = new WeakMap();
export function symmetryPlane(build) {
  if (!build?.mesh?.indices?.length) return null;
  if (symCache.has(build.mesh)) return symCache.get(build.mesh);
  const P = build.mesh.positions, I = build.mesh.indices, nt = I.length / 3;
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const boxes = new Float64Array(nt * 6), tris = new Array(nt), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let area = 0;
  const c = [0, 0, 0];
  for (let k = 0; k < nt; k++) {
    const v = [pt(I[k * 3]), pt(I[k * 3 + 1]), pt(I[k * 3 + 2])];
    const n = V.cross(V.sub(v[1], v[0]), V.sub(v[2], v[0])), a = V.len(n) / 2;
    const cen = V.mul(V.add(V.add(v[0], v[1]), v[2]), 1 / 3);
    tris[k] = { v, n: V.norm(n), a, cen };
    area += a;
    for (let j = 0; j < 3; j++) {
      c[j] += cen[j] * a;
      const mn = Math.min(v[0][j], v[1][j], v[2][j]), mx = Math.max(v[0][j], v[1][j], v[2][j]);
      boxes[k * 6 + j] = mn; boxes[k * 6 + 3 + j] = mx; lo[j] = Math.min(lo[j], mn); hi[j] = Math.max(hi[j], mx);
    }
  }
  const o = V.mul(c, 1 / area);
  const tol = Math.max(1e-3, SYM_TOL * V.len(V.sub(hi, lo)));
  // the second moments of the surface about its centre: a mirror plane's normal is one of their axes
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const q of tris) {
    const w = [q.v[0], q.v[1], q.v[2]].map((p) => V.sub(p, o)), sum = V.add(V.add(w[0], w[1]), w[2]);
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) S[a][b] += q.a / 12 * (sum[a] * sum[b] + w[0][a] * w[0][b] + w[1][a] * w[1][b] + w[2][a] * w[2][b]);
  }
  const cands = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const offer = (n) => { if (V.len(n) > 0.5 && cands.length < 40 && !cands.some((m) => Math.abs(V.dot(m, n)) > 1 - 1e-8)) cands.push(V.norm(n)); };
  for (const e of eigen(S)) offer(e);
  for (const f of build.faces || []) { if (f.type === 'plane' && f.n) offer(f.n); if (f.axis) offer(f.axis.d); }
  const tree = new BoxTree(boxes);
  const step = Math.max(1, Math.floor(nt / SYM_SAMPLES));
  /** Is there surface at p (facing nd, when given)? */
  const on = (p, nd) => {
    let found = false;
    tree.box([p[0] - tol, p[1] - tol, p[2] - tol], [p[0] + tol, p[1] + tol, p[2] + tol], (k) => {
      const q = tris[k];
      if ((nd && V.dot(q.n, nd) < 0.7) || distTri(p, q.v[0], q.v[1], q.v[2]) > tol * tol) return false;
      return (found = true);
    });
    return found;
  };
  let out = null;
  for (const n of cands) {
    const R = (p) => V.sub(p, V.mul(n, 2 * V.dot(V.sub(p, o), n)));
    let ok = true;
    for (let k = 0; ok && k < nt; k += step) {
      const q = tris[k];
      if (!(q.a > 1e-12)) continue;
      ok = on(R(q.cen), V.sub(q.n, V.mul(n, 2 * V.dot(q.n, n)))) && on(R(q.v[0])) && on(R(q.v[1])) && on(R(q.v[2]));
    }
    if (ok) { out = { o: o.map((x) => (Math.abs(x) < 1e-9 ? 0 : x)), n: n.map((x) => (Math.abs(x) < 1e-12 ? 0 : x)) }; break; }
  }
  symCache.set(build.mesh, out);
  return out;
}

// ---------------------------------------------------------------- the opposite-hand part

const bare = (part) => { const { mirrored, name, ...rest } = part; return JSON.stringify(rest); };
const handName = (src) => t('mw232.mirror.name', { name: src.name }).slice(0, 120);
function handPart(src) {
  const part = { ...JSON.parse(JSON.stringify(src.part)), name: handName(src), mirrored: true };
  delete part.mate;
  return part;
}

/** The opposite-hand part of a source part: the one the assembly has already, else a new one with no instance yet. */
function handPid(asm, srcPid) {
  const had = Object.keys(asm.parts).find((k) => asm.parts[k].handedOf === srcPid);
  if (had) return had;
  const src = asm.parts[srcPid], pid = 'p' + asm.seq++;
  asm.parts[pid] = { name: handName(src), part: handPart(src), handedOf: srcPid, ...(src.material ? { material: { ...src.material } } : {}) };
  return pid;
}

export function syncMirrors(asm) {
  let changed = false;
  for (const m of asm.mirrors || []) {
    if (m.mode !== 'hand') continue;
    const source = byId(asm, m.source), copy = byId(asm, m.copy);
    if (!source || !copy) continue;
    if (asm.parts[copy.part]?.handedOf !== source.part) {   // the source was replaced by another part
      const was = copy.part;
      copy.part = handPid(asm, source.part);
      if (!asm.instances.some((i) => i.part === was)) delete asm.parts[was];
      changed = true;
    }
  }
  for (const rec of Object.values(asm.parts)) {
    const src = rec.handedOf && asm.parts[rec.handedOf];
    if (!src) continue;
    const material = JSON.stringify(src.material || null);
    if (material !== JSON.stringify(rec.material || null)) { if (src.material) rec.material = { ...src.material }; else delete rec.material; changed = true; }
    const { mate, ...plain } = src.part;
    if (bare(rec.part) !== bare(plain) || rec.part.name !== handName(src)) { rec.part = handPart(src); rec.name = rec.part.name; changed = true; }
  }
  return changed;
}

// ---------------------------------------------------------------- records

function checkPlane(asm, plane, copy = null) {
  if (plane?.kind === 'base') {
    if (!['x', 'y', 'z'].includes(plane.axis) || !(Number.isFinite(plane.offset) && Math.abs(plane.offset) < 1e9)) throw new Error(t('mw232.mirror.err_plane'));
  } else if (plane?.kind === 'face') {
    const on = byId(asm, plane.inst);
    if (!on || !plane.plane || on.mir || plane.inst === copy) throw new Error(t('mw232.mirror.err_plane'));
  } else throw new Error(t('mw232.mirror.err_plane'));
}

export function addMirror(asm, sourceId, { plane, mode = 'hand', sym = null, set = null }) {
  const source = byId(asm, sourceId);
  if (!source) throw new Error(t('mw9.err_source'));
  if (source.pat || source.mir || source.hs) throw new Error(t('mw232.mirror.err_source_derived', { name: source.name }));
  if (source.sub && !set) throw new Error(t('mw232.mirror.err_source_sub', { name: source.name }));
  if (asm.parts[source.part].part.mirrored) throw new Error(t('mw232.mirror.err_source_mirrored', { name: source.name }));
  if ((asm.mirrors?.length || 0) >= MAX_MIRRORS) throw new Error(t('mw232.mirror.err_too_many', { max: MAX_MIRRORS }));
  if (mode !== 'same' && mode !== 'hand') throw new Error(t('mw232.mirror.err_mode'));
  if (mode === 'same' && !sym) throw new Error(t('mw232.mirror.err_not_symmetric', { name: source.name }));
  checkPlane(asm, plane);
  const pid = mode === 'hand' ? handPid(asm, source.part) : source.part;
  const copy = insertPart(asm, null, { pid, place: source.place });
  const id = 'm' + asm.seq++;
  copy.mir = id;
  if (source.color) copy.color = source.color;
  const m = { id, source: sourceId, copy: copy.id, plane: JSON.parse(JSON.stringify(plane)), mode, ...(mode === 'same' ? { sym: { o: [...sym.o], n: [...sym.n] } } : {}), ...(set ? { set: set.id, sub: set.sub } : {}) };
  (asm.mirrors ||= []).push(m);
  return m;
}

export const mirrorSetOf = (asm, setId) => (asm.mirrors || []).filter((m) => m.set === setId);

/** Mirror a whole sub-assembly. opts: { plane, mode: 'hand' | 'auto', builds: Map part id → build (for the part's own mirror plane) }.
 *  → { id, mirrors: [mirror records], left: [names of parts left out] }. Parts that are patterns' copies, mirrors, hole-set parts,
 *  already mirrored parts or already the source of a mirror are left out and named. Nothing is made when no part can be mirrored. */
export function addMirrorSub(asm, subId, { plane, mode = 'hand', builds = null }) {
  const sub = subById(asm, subId);
  if (!sub) throw new Error(t('mw557.mirror.err_sub'));
  if (mode !== 'hand' && mode !== 'auto') throw new Error(t('mw232.mirror.err_mode'));
  checkPlane(asm, plane);
  const members = subMembers(asm, subId), left = [];
  const todo = members.filter((i) => {
    const bad = i.pat || i.mir || i.hs || asm.parts[i.part].part.mirrored || (asm.mirrors || []).some((m) => m.source === i.id);
    if (bad) left.push(i.name);
    return !bad;
  });
  if (!todo.length) throw new Error(t('mw557.mirror.err_none', { name: sub.name }));
  if ((asm.mirrors?.length || 0) + todo.length > MAX_MIRRORS) throw new Error(t('mw232.mirror.err_too_many', { max: MAX_MIRRORS }));
  const set = { id: 'ms' + asm.seq++, sub: subId };
  const mirrors = todo.map((i) => {
    const sym = mode === 'auto' && builds?.get(i.part) ? symmetryPlane(builds.get(i.part)) : null;
    return addMirror(asm, i.id, { plane, mode: sym ? 'same' : 'hand', sym, set });
  });
  return { id: set.id, mirrors, left };
}

/** Break every mirror of a set: the copies stay as plain parts. → [copy instances] */
export function breakMirrorSet(asm, setId) {
  const ms = mirrorSetOf(asm, setId);
  if (!ms.length) throw new Error(t('mw232.mirror.err_missing'));
  return ms.map((m) => breakMirror(asm, m.id));
}

/** Delete every mirror of a set with its copies. */
export function deleteMirrorSet(asm, setId) {
  const ms = mirrorSetOf(asm, setId);
  if (!ms.length) throw new Error(t('mw232.mirror.err_missing'));
  for (const m of ms) deleteMirror(asm, m.id);
}

function forget(asm, m) {
  asm.mirrors = asm.mirrors.filter((x) => x !== m);
  if (!asm.mirrors.length) delete asm.mirrors;
  const copy = byId(asm, m.copy);
  if (copy) delete copy.mir;
}

export function breakMirror(asm, id) {
  const m = (asm.mirrors || []).find((x) => x.id === id);
  if (!m) throw new Error(t('mw232.mirror.err_missing'));
  const copy = byId(asm, m.copy);
  forget(asm, m);
  // the part stops following its source once no mirror makes a copy of it
  if (copy && !(asm.mirrors || []).some((x) => byId(asm, x.copy)?.part === copy.part)) delete asm.parts[copy.part]?.handedOf;
  return copy;
}

export function deleteMirror(asm, id) {
  const m = (asm.mirrors || []).find((x) => x.id === id);
  if (!m) throw new Error(t('mw232.mirror.err_missing'));
  const copy = m.copy;
  forget(asm, m);
  removeInstance(asm, copy);
}

/** removeInstance: the source takes its mirrored copy with it; a face that held a plane being removed freezes the copy. */
export function mirrorDrop(asm, instId) {
  const out = [];
  for (const m of [...(asm.mirrors || [])]) {
    if (m.copy === instId) forget(asm, m);
    else if (m.source === instId) { const c = m.copy; forget(asm, m); out.push(c); }
    else if (m.plane.kind === 'face' && m.plane.inst === instId) forget(asm, m);   // its plane is going: the copy stays, as a plain part
  }
  return out;
}

/** The chosen plane in assembly coordinates → { o, n } | null. */
export function worldPlane(asm, plane, world, builds) {
  if (plane.kind === 'base') { const n = [plane.axis === 'x' ? 1 : 0, plane.axis === 'y' ? 1 : 0, plane.axis === 'z' ? 1 : 0]; return { o: V.mul(n, plane.offset), n }; }
  const on = byId(asm, plane.inst), build = on && builds?.get(on.part), W = on && (world.get(on.id) || on.place);
  const f = build && planeFrame(plane.plane, build, asm.parts[on.part].part);
  return f ? { o: V.applyMat(W, f.o), n: V.norm(V.applyDir(W, f.n)) } : null;
}

/** The copy's world matrix: R · W · S. */
export function mirrorPlace(m, W, pl) {
  const S = m.mode === 'same' ? V.reflection(m.sym.o, m.sym.n) : FLIP_X;
  return V.matMul(V.reflection(pl.o, pl.n), V.matMul(W, S));
}

export function placeMirrors(asm, world, builds, problems = null) {
  for (const m of asm.mirrors || []) {
    const source = byId(asm, m.source), copy = byId(asm, m.copy);
    if (!source || !copy) continue;
    const pl = worldPlane(asm, m.plane, world, builds);
    if (!pl) { world.set(copy.id, [...copy.place]); problems?.push({ inst: copy.id, message: t('mw232.mirror.plane_gone', { name: copy.name }) }); continue; }
    if (m.mode === 'same' && builds?.get(source.part)?.mesh) {
      const sym = symmetryPlane(builds.get(source.part));
      if (sym) m.sym = { o: sym.o, n: sym.n };
      else problems?.push({ inst: copy.id, message: t('mw232.mirror.lost_symmetry', { name: source.name }) });
    }
    const w = mirrorPlace(m, world.get(source.id) || source.place, pl);
    world.set(copy.id, w);
    copy.place = [...w];
  }
}

/** The mirrors of an untrusted file; marks the copies (`mir`). A record that cannot be read is left out (its copy is a plain part). */
export function readMirrors(raw, asm, take, notes = null) {
  if (!Array.isArray(raw)) return [];
  const index = new Map(asm.instances.map((i) => [i.id, i]));
  const num3 = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x) && Math.abs(x) < 1e9);
  const out = [], used = new Set();
  for (const r of raw.slice(0, MAX_MIRRORS)) {
    try {
      const source = index.get(r.source), copy = index.get(r.copy);
      if (!source || !copy || source === copy || source.pat || copy.pat || used.has(r.copy) || used.has(r.source)) throw new Error('bad');
      if (r.mode !== 'same' && r.mode !== 'hand') throw new Error('bad');
      let plane;
      if (r.plane?.kind === 'base') plane = { kind: 'base', axis: r.plane.axis, offset: r.plane.offset };
      else if (r.plane?.kind === 'face') plane = { kind: 'face', inst: r.plane.inst, plane: readPlane(r.plane.plane, { has: (id) => typeof id === 'string' && /^f\d{1,16}$/.test(id) }) };
      checkPlane(asm, plane, r.copy);
      if (r.mode === 'same' && !(r.sym && num3(r.sym.o) && num3(r.sym.n) && V.len(r.sym.n) > 0.5)) throw new Error('bad');
      if (r.mode === 'same' ? copy.part !== source.part : !asm.parts[copy.part].part.mirrored) throw new Error('bad');
      const inSet = typeof r.set === 'string' && /^ms\d{1,9}$/.test(r.set) && typeof r.sub === 'string' && /^g\d{1,9}$/.test(r.sub);   // 0.14 MW.557
      const m = { id: take(r.id, /^m\d{1,9}$/), source: r.source, copy: r.copy, plane, mode: r.mode, ...(r.mode === 'same' ? { sym: { o: [...r.sym.o], n: V.norm(r.sym.n) } } : {}), ...(inSet ? { set: r.set, sub: r.sub } : {}) };
      copy.mir = m.id;
      used.add(r.copy);
      out.push(m);
    } catch { if (notes) notes.dropped++; }
  }
  return out;
}
