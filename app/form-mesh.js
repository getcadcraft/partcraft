/* SPDX-License-Identifier: Apache-2.0 */
/**
 * form-mesh.js — MW.1688: a finished Form (form.js cage) on the default mesh kernel. DOM-free.
 *
 * The smooth surface is the limit mesh the Form workspace draws (Catmull–Clark, the same creases, corners and weights).
 * A closed cage becomes a solid; an open cage becomes a surface body (`ctx.sheets`, shown by view.setSheets), which
 * Thicken turns into a solid. Thicken and Shell move every mesh point along the surface's own normal (a miter where
 * sharp edges meet), close an open rim with side walls, and refuse a wall the surface's bend cannot take.
 * Each cage face is one named face: `<form>.face:<id>`; the offset copy is `<that>~<step>`, side walls `<step>.side:<n>`.
 */
import * as V from './vec.js';
import * as FM from './form.js';
import * as MF from './meshfaces.js';
import { triTri } from './print3d.js';
import { fm } from './form-mesh-words.js';

/** The refinement level of a form step: its own setting, else what the Form workspace draws with. */
export const formLevel = (cage, level = null) => Math.max(1, level ?? (cage.faces.length <= 60 ? 3 : cage.faces.length <= 500 ? 2 : 1));

/**
 * Cage face ids after an edit: a face with the same corner points as before keeps its id (deleting another face
 * renumbers nothing), else one with the same point numbers (points moved), else it gets a new id.
 */
export function carryFaceIds(oldCage, oldIds, newCage) {
  const idOf = (i) => oldIds?.[i] ?? i;
  const where = (c, f) => f.map((v) => c.verts[v].map((x) => x.toFixed(6)).join(' ')).sort().join(';');
  const nums = (f) => [...f].sort((a, b) => a - b).join(',');
  const byPlace = new Map(oldCage.faces.map((f, i) => [where(oldCage, f), idOf(i)]));
  const byNums = new Map(oldCage.faces.map((f, i) => [nums(f), idOf(i)]));
  const out = new Array(newCage.faces.length).fill(null), used = new Set();
  const give = (i, id) => { if (id !== undefined && out[i] === null && !used.has(id)) { out[i] = id; used.add(id); } };
  newCage.faces.forEach((f, i) => give(i, byPlace.get(where(newCage, f))));
  newCage.faces.forEach((f, i) => give(i, byNums.get(nums(f))));
  let next = oldCage.faces.reduce((m, _, i) => Math.max(m, idOf(i)), -1) + 1;
  for (let i = 0; i < out.length; i++) if (out[i] === null) out[i] = next++;
  return out;
}

const signedVolume = (P, I) => {
  let v = 0;
  for (let k = 0; k < I.length; k += 3) {
    const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
    v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
  }
  return v / 6;
};
const at = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
const ekey = (a, b) => (a < b ? a * 4194304 + b : b * 4194304 + a);

/** A point where the mesh passes through itself (triangles that share no corner), or null. A uniform grid finds the pairs. */
export function crossingPoint(P, I) {
  const nt = I.length / 3;
  if (nt < 2) return null;
  const box = new Float64Array(nt * 6), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let ext = 0;
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = P[I[t * 3] * 3 + k], b = P[I[t * 3 + 1] * 3 + k], c = P[I[t * 3 + 2] * 3 + k];
    box[t * 6 + k] = Math.min(a, b, c); box[t * 6 + 3 + k] = Math.max(a, b, c);
    ext += box[t * 6 + 3 + k] - box[t * 6 + k];
    lo[k] = Math.min(lo[k], box[t * 6 + k]); hi[k] = Math.max(hi[k], box[t * 6 + 3 + k]);
  }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, eps = diag * 1e-7;
  const cs = Math.max(2 * ext / (3 * nt), diag / 100);
  const cell = (v, k) => Math.floor((v - lo[k]) / cs);
  const grid = new Map();
  for (let t = 0; t < nt; t++) {
    for (let x = cell(box[t * 6], 0); x <= cell(box[t * 6 + 3], 0); x++)
      for (let y = cell(box[t * 6 + 1], 1); y <= cell(box[t * 6 + 4], 1); y++)
        for (let z = cell(box[t * 6 + 2], 2); z <= cell(box[t * 6 + 5], 2); z++) {
          const key = (x * 1009 + y) * 1009 + z;
          let l = grid.get(key);
          if (!l) grid.set(key, l = []);
          for (const u of l) {
            if (box[u * 6] > box[t * 6 + 3] || box[t * 6] > box[u * 6 + 3] || box[u * 6 + 1] > box[t * 6 + 4] || box[t * 6 + 1] > box[u * 6 + 4] || box[u * 6 + 2] > box[t * 6 + 5] || box[t * 6 + 2] > box[u * 6 + 5]) continue;
            // each pair once: in the cell that holds the low corner of the two boxes' overlap
            if (cell(Math.max(box[t * 6], box[u * 6]), 0) !== x || cell(Math.max(box[t * 6 + 1], box[u * 6 + 1]), 1) !== y || cell(Math.max(box[t * 6 + 2], box[u * 6 + 2]), 2) !== z) continue;
            let shared = false;
            for (let i = 0; i < 3 && !shared; i++) {
              const p = at(P, I[t * 3 + i]);
              for (let j = 0; j < 3; j++) { const q = at(P, I[u * 3 + j]); if (Math.abs(p[0] - q[0]) <= eps && Math.abs(p[1] - q[1]) <= eps && Math.abs(p[2] - q[2]) <= eps) { shared = true; break; } }
            }
            if (shared) continue;
            if (triTri(at(P, I[t * 3]), at(P, I[t * 3 + 1]), at(P, I[t * 3 + 2]), at(P, I[u * 3]), at(P, I[u * 3 + 1]), at(P, I[u * 3 + 2]), eps)) return at(P, I[t * 3]);
          }
          l.push(t);
        }
  }
  return null;
}

/** 3×3 solve of (Σ n nᵀ + εI) u = Σ n: the smallest displacement that lies 1 mm from every plane with a normal in `ns`. */
function miter(ns) {
  if (ns.length === 1) return ns[0];
  const A = [[1e-9, 0, 0], [0, 1e-9, 0], [0, 0, 1e-9]], b = [0, 0, 0];
  for (const n of ns) for (let i = 0; i < 3; i++) { b[i] += n[i]; for (let j = 0; j < 3; j++) A[i][j] += n[i] * n[j]; }
  const det = (m) => V.dot(m[0], V.cross(m[1], m[2]));
  const d = det(A);
  return [0, 1, 2].map((c) => det(A.map((row, i) => row.map((x, j) => (j === c ? b[i] : x)))) / d);
}

/**
 * The smooth surface of a cage as triangles: { P (Float64Array), I, triFace (cage face), closed, level,
 * u (per point: the displacement that moves the surface 1 mm outward), normals (per point: its sector normals) }.
 * A closed surface is turned outward.
 */
export function formSurface(cage, level = null, adjust = null) {   // adjust(P, I): MW.1689 brings the rim onto a body's edges
  const lv = formLevel(cage, level);
  const m = FM.refine(cage, lv, { track: true }), topo = FM.topo(m);
  const map = new Int32Array(m.P.length).fill(-1), pts = [], back = [];
  for (let v = 0; v < m.P.length; v++) if (topo.ve[v].length) { map[v] = back.length; back.push(v); pts.push(...FM.limitPoint(m, topo, v)); }
  const P = Float64Array.from(pts), I = new Uint32Array(m.F.length * 6), triFace = new Int32Array(m.F.length * 2);
  m.F.forEach((f, fi) => {
    I.set([f[0], f[1], f[2], f[0], f[2], f[3]].map((v) => map[v]), fi * 6);
    triFace[fi * 2] = triFace[fi * 2 + 1] = m.track[fi].root;
  });
  adjust?.(P, I);
  let closed = true;
  const sharp = new Set();
  for (const e of topo.E.values()) {
    if (e.f.length !== 2) closed = false;
    if (e.w > 0) sharp.add(ekey(map[e.a], map[e.b]));
  }
  let flipped = false;
  if (closed && signedVolume(P, I) < 0) { for (let k = 0; k < I.length; k += 3) { const x = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = x; } flipped = true; }
  // triangles round each point, with their normals weighted by the angle at it
  const n = back.length, round = Array.from({ length: n }, () => []);
  for (let t = 0; t < I.length / 3; t++) {
    const q = [at(P, I[t * 3]), at(P, I[t * 3 + 1]), at(P, I[t * 3 + 2])];
    const nn = V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0])), l = V.len(nn);
    for (let k = 0; k < 3; k++) {
      const a = V.sub(q[(k + 1) % 3], q[k]), b = V.sub(q[(k + 2) % 3], q[k]), la = V.len(a) * V.len(b);
      const ang = la > 0 ? Math.acos(Math.max(-1, Math.min(1, V.dot(a, b) / la))) : 0;
      if (l > 0 && ang > 0) round[I[t * 3 + k]].push({ a: I[t * 3 + (k + 1) % 3], b: I[t * 3 + (k + 2) % 3], n: V.mul(nn, ang / l) });
    }
  }
  const u = new Float64Array(n * 3), normals = new Array(n);
  for (let v = 0; v < n; v++) {
    // sectors: triangles joined across the edges at v that are not sharp
    const L = round[v], root = L.map((_, i) => i);
    const find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
    const seen = new Map();
    L.forEach((tr, i) => { for (const w of [tr.a, tr.b]) { if (sharp.has(ekey(v, w))) continue; if (seen.has(w)) root[find(i)] = find(seen.get(w)); else seen.set(w, i); } });
    const sum = new Map();
    L.forEach((tr, i) => { const r = find(i); sum.set(r, V.add(sum.get(r) || [0, 0, 0], tr.n)); });
    let ns = [];
    for (const s of sum.values()) { const l = V.len(s); if (l > 0) { const x = V.mul(s, 1 / l); if (!ns.some((o) => V.dot(o, x) > 0.9999)) ns.push(x); } }
    // a smooth point: the limit surface's own normal
    if (sum.size === 1 && ns.length === 1) {
      let tn = FM.tangentNormal(m, topo, back[v]);
      if (tn) { if (V.dot(tn, ns[0]) < 0) tn = V.mul(tn, -1); if (V.dot(tn, ns[0]) > 0.7) ns = [tn]; }
    }
    if (!ns.length) ns = [[0, 0, 1]];
    normals[v] = ns;
    u.set(miter(ns), v * 3);
  }
  return { P, I, triFace, closed, level: lv, u, normals, flipped };
}

/** Why a wall is refused: { key, vars, spot }. Thrown, so the kernel words it on the step. */
export class WallRefused extends Error {
  constructor(key, vars, spot) { super(fm(key, vars)); this.spot = spot; this.info = { spot }; }
}
const xyz = (p) => ({ x: +p[0].toFixed(2), y: +p[1].toFixed(2), z: +p[2].toFixed(2) });

/** The points of the surface moved by h along the normals; folds at a sharp edge are trimmed to the miter. */
function moved(S, tris, h, wall, faceIds) {
  const Q = Float64Array.from(S.P);
  if (h === 0) return Q;
  const { P, I, u, normals } = S;
  for (let i = 0; i < Q.length; i++) Q[i] += h * u[i];
  const edges = new Map();
  for (const t of tris) for (let k = 0; k < 3; k++) { const a = I[t * 3 + k], b = I[t * 3 + (k + 1) % 3]; edges.set(ekey(a, b), [a, b, S.triFace[t]]); }
  const rank = Uint8Array.from(normals, (n) => Math.min(3, n.length)), of = normals.slice();
  for (let pass = 0; pass < 64; pass++) {
    let changed = false;
    for (const [a, b, face] of edges.values()) {
      const e = V.sub(at(P, b), at(P, a)), q = V.sub(at(Q, b), at(Q, a));
      const l2 = V.dot(e, e);
      if (!(l2 > 0) || (q[0] === 0 && q[1] === 0 && q[2] === 0)) continue;
      const along = V.dot(q, e) / l2;
      if (along > 1e-6) continue;
      const hi = rank[a] >= rank[b] ? a : b, lo = hi === a ? b : a;
      // a fold beside a sharp edge: the flat side runs into the miter line
      if (rank[hi] > rank[lo] && normals[lo].every((x) => of[hi].some((n) => V.dot(n, x) > 0.9))) {
        Q.set(at(Q, hi), lo * 3); rank[lo] = rank[hi]; of[lo] = of[hi]; changed = true;
        continue;
      }
      const p = V.mul(V.add(at(P, a), at(P, b)), 0.5);
      throw new WallRefused('form.wall.curvature', { t: +wall.toFixed(3), r: +(Math.abs(h) / (1 - along)).toPrecision(3), face: (faceIds?.[face] ?? face) + 1, ...xyz(p) }, p);
    }
    if (!changed) break;
  }
  return Q;
}

/**
 * The solid between the surface moved by `lo` and moved by `hi` (mm, along the outward normal; lo < hi), over the cage
 * faces not in `open`. → { P, I, faceID, names(k) } with faceID: the cage face (outer skin, inner skin) or a side wall.
 */
export function wallSolid(S, lo, hi, { open = null, ids = null, formId, stepId, wall = hi - lo } = {}) {
  const nt = S.I.length / 3, tris = [];
  for (let t = 0; t < nt; t++) if (!open?.has(S.triFace[t])) tris.push(t);
  if (!tris.length) throw new WallRefused('form.shell.all_open', {}, null);
  const Qlo = moved(S, tris, lo, wall, ids), Qhi = moved(S, tris, hi, wall, ids);
  // where an opening leaves two fans meeting at one point, each fan gets its own copy of the point
  const around = new Map();
  for (const t of tris) for (let k = 0; k < 3; k++) { const v = S.I[t * 3 + k]; if (!around.has(v)) around.set(v, []); around.get(v).push(t); }
  const corner = new Map(), src = [];
  for (const [v, list] of around) {
    const root = list.map((_, i) => i);
    const find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
    const seen = new Map();
    list.forEach((t, i) => { for (let k = 0; k < 3; k++) { const w = S.I[t * 3 + k]; if (w === v) continue; if (seen.has(w)) root[find(i)] = find(seen.get(w)); else seen.set(w, i); } });
    const made = new Map();
    list.forEach((t, i) => { const r = find(i); if (!made.has(r)) { made.set(r, src.length); src.push(v); } corner.set(t * 4194304 + v, made.get(r)); });
  }
  const n = src.length, P = new Float64Array(n * 6);
  src.forEach((v, i) => { P.set(at(Qhi, v), i * 3); P.set(at(Qlo, v), (n + i) * 3); });
  const I = [], faceID = [], names = [], nameAt = new Map();
  const nameFor = (key, name) => { let k = nameAt.get(key); if (k === undefined) { k = names.length; nameAt.set(key, k); names.push(name); } return k; };
  const faceName = (c) => `${formId}.face:${ids?.[c] ?? c}`;   // i18n-ignore: a face name (identifier)
  const dir = new Map();
  for (const t of tris) {
    const q = [0, 1, 2].map((k) => corner.get(t * 4194304 + S.I[t * 3 + k])), c = S.triFace[t];
    // the skin that stays on the form's own surface keeps the form's face names; a moved one is a copy of them
    const outer = hi === 0 ? faceName(c) : `${faceName(c)}~${stepId}`, inner = lo === 0 ? faceName(c) : `${faceName(c)}~${stepId}`;   // i18n-ignore
    I.push(q[0], q[1], q[2]); faceID.push(nameFor('o' + c, outer));
    I.push(q[0] + n, q[2] + n, q[1] + n); faceID.push(nameFor('i' + c, hi !== 0 && lo !== 0 ? `${inner}#m` : inner));   // i18n-ignore
    for (let k = 0; k < 3; k++) dir.set(q[k] * 4194304 + q[(k + 1) % 3], c);
  }
  // side walls along the rim: the edges one triangle uses and no other uses the other way round
  for (const [key, c] of dir) {
    const a = Math.floor(key / 4194304), b = key % 4194304;
    if (dir.has(b * 4194304 + a)) continue;
    const k = nameFor('w' + c, `${stepId}.side:${ids?.[c] ?? c}`);   // i18n-ignore: one wall name for each cage face on the rim
    I.push(a, a + n, b + n); faceID.push(k);
    I.push(a, b + n, b); faceID.push(k);
  }
  const Ia = Uint32Array.from(I);
  // the two skins must still face opposite ways (a wall thicker than the body turns the inner skin inside out), and nothing may cross
  const cross = crossingPoint(P, Ia);
  if (cross) throw new WallRefused('form.wall.crosses', { t: +wall.toFixed(3), ...xyz(cross) }, cross);
  if (S.closed && !open?.size) {
    const skin = (from) => { const out = []; for (let k = 0; k < Ia.length; k += 3) if (Ia[k] >= from && Ia[k] < from + n && Ia[k + 1] >= from && Ia[k + 1] < from + n && Ia[k + 2] >= from && Ia[k + 2] < from + n) out.push(Ia[k], Ia[k + 1], Ia[k + 2]); return out; };
    const vo = signedVolume(P, skin(0)), vi = -signedVolume(P, skin(n));
    if (!(vo > vi && vi > 0)) throw new WallRefused('form.wall.crosses', { t: +wall.toFixed(3), ...xyz(at(P, 0)) }, at(P, 0));
  }
  return { P, I: Ia, faceID: Uint32Array.from(faceID), names };
}

// ---------------------------------------------------------------- the history steps (kernel.js calls these)

const surfaceCache = new Map();
function surfaceOf(f) {
  const key = JSON.stringify([f.cage, f.level ?? null]);
  let S = surfaceCache.get(key);
  if (!S) {
    S = formSurface(f.cage, f.level ?? null);
    const E = new Map();   // each edge once each way, or the cage is not one clean surface
    for (let k = 0; k < S.I.length; k += 3) for (let j = 0; j < 3; j++) { const e = S.I[k + j] * 4194304 + S.I[k + (j + 1) % 3]; E.set(e, (E.get(e) || 0) + 1); }
    for (const c of E.values()) if (c > 1) { S.bad = true; break; }
    S.cross = S.bad ? null : crossingPoint(S.P, S.I);
    surfaceCache.set(key, S);
    if (surfaceCache.size > 6) surfaceCache.delete(surfaceCache.keys().next().value);
  }
  return S;
}

/** A closed triangle mesh as a tool of the kernel, each triangle knowing its named face. null when the engine refuses it. */
function toTool(ctx, P, I, faceID, names) {
  const oid = ctx.M.Manifold.reserveIDs(1);
  let m;
  try {
    m = ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp: 3, vertProperties: Float32Array.from(P), triVerts: Uint32Array.from(I), faceID: Uint32Array.from(faceID), runIndex: new Uint32Array([0, I.length]), runOriginalID: new Uint32Array([oid]) })));
  } catch { return null; }
  if (m.status() !== 'NoError' || m.isEmpty()) return null;
  return { m, oid, surfs: names.map((nm) => ({ ...MF.other(nm), noSpread: true })), faceHint: names.length };
}

/** The Form step: a closed cage → a solid tool; an open one → a surface body in ctx.sheets. */
export function formStep(f, ctx, fail) {
  const S = surfaceOf(f);
  if (S.bad) fail(fm('form.body.not_solid'));
  if (S.cross) { const e = new WallRefused('form.body.crosses', xyz(S.cross), S.cross); fail(e.message, e.info); }
  const tris = S.I.length / 3;
  const rec = { f, S, ids: f.fids || null };
  if (!S.closed) {
    ctx.sheets.set(f.id, rec);
    return { formMesh: { tris, closed: false, level: S.level } };
  }
  const names = f.cage.faces.map((_, c) => `${f.id}.face:${f.fids?.[c] ?? c}`);   // i18n-ignore: a face name (identifier)
  const tool = toTool(ctx, S.P, S.I, S.triFace, names);
  if (!tool) fail(fm('form.body.not_solid'));
  const op = f.op === 'cut' || f.op === 'intersect' ? f.op : 'add';
  if (op === 'add') ctx.formBodies.set(f.id, { ...rec, oid: tool.oid, volume: tool.m.volume() });
  return { formMesh: { tris, closed: true, level: S.level }, tools: [{ ...tool, op }] };
}

/** The form whose body is in the part, and whether it is still the form's body alone: { id, rec, pure } | null. */
function formInBody(ctx) {
  if (!ctx.formBodies.size || !ctx.hasBody()) return null;
  const b = ctx.body, gm = b.getMesh(), runs = gm.runIndex, ids = gm.runOriginalID;
  for (const [id, rec] of ctx.formBodies) {
    let own = 0, rest = 0;
    for (let r = 0; r + 1 < runs.length; r++) { if (runs[r + 1] === runs[r]) continue; if (ids[r] === rec.oid) own++; else rest++; }
    if (own) return { id, rec, pure: !rest && Math.abs(b.volume() - rec.volume) <= 1e-6 * rec.volume };
  }
  return null;
}

/** The wall as the part's new body, its faces named (replaces the form's solid). */
function asBody(ctx, stepId, solid, fail) {
  const tool = toTool(ctx, solid.P, solid.I, solid.faceID, solid.names);
  if (!tool) fail(fm('form.body.not_solid'));
  ctx.origin.set(tool.oid, stepId);
  ctx.toolSurfs.set(tool.oid, tool.surfs);
  ctx.faceHints.set(tool.oid, tool.faceHint);
  ctx.body = tool.m;
  return tool;
}

const refused = (fail, fn) => { try { return fn(); } catch (e) { if (e instanceof WallRefused) fail(e.message, e.info); throw e; } };
const nameOfStep = (ctx, id) => ctx.part.features.find((g) => g.id === id)?.name || id;

/** The Thicken step on a form: an open surface → a new solid; a closed one → its body becomes a wall. */
export function thickenStep(f, ctx, fail) {
  if (!(f.t > 0)) fail(fm('form.wall.positive'));
  const [lo, hi] = f.side === 'in' ? [-f.t, 0] : f.side === 'both' ? [-f.t / 2, f.t / 2] : [0, f.t];
  const sheet = ctx.sheets.get(f.sheet), solid = ctx.formBodies.get(f.sheet);
  if (!sheet && !solid) fail(fm('form.thicken.gone'));
  if (solid) {
    const cur = formInBody(ctx);
    if (!cur || cur.id !== f.sheet || !cur.pure) fail(fm('form.wall.changed', { name: nameOfStep(ctx, f.sheet) }));
  }
  const rec = sheet || solid;
  const wall = refused(fail, () => wallSolid(rec.S, lo, hi, { ids: rec.ids, formId: f.sheet, stepId: f.id, wall: f.t }));
  if (solid) {
    ctx.formBodies.delete(f.sheet);
    asBody(ctx, f.id, wall, fail);
    return {};
  }
  const tool = toTool(ctx, wall.P, wall.I, wall.faceID, wall.names);
  if (!tool) fail(fm('form.body.not_solid'));
  ctx.sheets.delete(f.sheet);
  return { tools: [{ ...tool, op: f.op === 'cut' || f.op === 'intersect' ? f.op : 'add' }] };
}

/**
 * Shell of a form's body (kernel.js shellTools asks first): the wall along the surface's normals, the picked cage faces
 * open. → the step's result, or null when the body has nothing of a form (the flat-faced way then).
 */
export function formShell(f, ctx, fail) {
  if (!ctx.hasBody() && ctx.sheets.size) fail(fm('form.shell.sheet', { name: nameOfStep(ctx, [...ctx.sheets.keys()][0]) }));
  const cur = formInBody(ctx);
  if (!cur) return null;
  if (!(f.t > 0)) fail(fm('form.wall.positive'));
  if (!cur.pure) fail(fm('form.wall.changed', { name: nameOfStep(ctx, cur.id) }));
  if (f.walls?.length) fail(fm('form.shell.walls'));
  const { rec, id } = cur, open = new Set();
  for (const ref of f.faces) {
    const m = /^(f\d+)\.face:(\d+)$/.exec(ref.name);
    const c = m && m[1] === id ? rec.f.cage.faces.findIndex((_, i) => (rec.ids?.[i] ?? i) === Number(m[2])) : -1;
    if (c < 0) fail(fm('form.shell.face_gone', { face: ref.name }));
    open.add(c);
  }
  const wall = refused(fail, () => wallSolid(rec.S, f.outward ? 0 : -f.t, f.outward ? f.t : 0, { open, ids: rec.ids, formId: id, stepId: f.id, wall: f.t }));
  ctx.formBodies.delete(id);
  asBody(ctx, f.id, wall, fail);
  return {};
}

/** The surface bodies of a build, for the view and the panels: [{ feature, positions, indices }]. */
export const sheetList = (ctx) => [...ctx.sheets].map(([feature, r]) => ({ feature, positions: Float32Array.from(r.S.P), indices: Uint32Array.from(r.S.I) }));
