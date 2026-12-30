/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * plain-thread.js — 0.16 MW.1427: "Make plain", the step that turns one modelled thread of an opened body into a plain
 * cylinder (or cone), so that an ordinary cosmetic Thread can go on it. DOM-free.
 *
 *   plainthread { side: 'outside'|'inside', o: [3] (on the axis, where the thread starts), d: [3] (along the axis into the run),
 *                 len: mm, r: the plain wall's radius at o, k: its change per mm along d (0 = a cylinder), core: mm, reach: mm }
 *   outside: a ring core..r is added (the grooves are filled) and what stands proud, r..reach, is taken off.
 *   inside:  a ring r..reach is added (the grooves are filled) and the hole of radius r is cut through it.
 * The body as opened is not changed: the step is in the history, so it can be suppressed, edited or undone.
 *
 *   plainFromRow(row) → the step's values for a thread found by thread-find.js
 *   noteFromRow(row, plainId) → the values of the Thread step that goes on the new face (or null: no size fits)
 */
import { registerParamField } from './params-part.js';
import * as V from './vec.js';
import { threadDims, taperOf } from './threads.js';
import { checkSize, adoptPartSizes, allSizes } from './thread-sizes.js';
import { holeThread } from './design-features.js';
import * as MF from './meshfaces.js';
import { t } from './i18n.js';

export const PLAINTHREAD_LABELS = { get plainthread() { return t('model.feature.plainthread'); } };
export const PLAINTHREAD_BASE = { plainthread: 'MakePlain' };
export const PLAINTHREAD_DEFAULTS = { plainthread: () => ({ side: 'outside', o: [0, 0, 0], d: [0, 1, 0], len: 1, r: 1, k: 0, core: 0.5, reach: 1.1 }) };
registerParamField('plainthread', 'len', { get label() { return t('plainthread.field.len'); }, kind: 'length', min: 1e-3, max: 1e5 });
registerParamField('plainthread', 'r', { get label() { return t('plainthread.field.r'); }, kind: 'length', min: 1e-3, max: 1e5 });

/** The language key of what is wrong with the values, or null. */
export function plainProblem(f) {
  const num = (x, lo, hi) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
  const vec = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => num(x, -1e9, 1e9));
  if ((f.side !== 'outside' && f.side !== 'inside') || !vec(f.o) || !vec(f.d) || !(Math.hypot(...f.d) > 0.5)) return 'plainthread.err.values';
  if (!num(f.len, 1e-6, 1e5) || !num(f.r, 1e-6, 1e5) || !num(f.k, -1, 1) || !num(f.core, 0, 1e5) || !num(f.reach, 1e-6, 1e5)) return 'plainthread.err.values';
  const end = f.r + f.k * f.len;
  if (!(end > 1e-6)) return 'plainthread.err.values';
  if (f.side === 'outside' ? !(f.core < f.r && f.reach > f.r) : !(f.reach > f.r)) return 'plainthread.err.radii';
  return null;
}

export function readPlainthread(f, g) {
  Object.assign(g, { side: f.side, o: Array.isArray(f.o) ? [...f.o] : f.o, d: Array.isArray(f.d) ? [...f.d] : f.d, len: f.len, r: f.r, k: f.k ?? 0, core: f.core ?? 0, reach: f.reach });
  if (plainProblem(g)) throw new Error(t('plainthread.file.bad', { name: g.name }));
}
export const usesPlainthread = (part) => part.features.some((f) => f.type === 'plainthread');

const round = (x) => +x.toFixed(6);

/** Where the thread starts (a tapered one: a shaft's small end, a bore's large end) and the way it runs from there. */
function startOf(row) {
  const { o, d } = row.axis;
  const forward = row.taper === 0 || (row.kind === 'outside') === (row.taper > 0);
  return { o: V.add(o, V.mul(d, forward ? row.from : row.to)), d: forward ? d : V.mul(d, -1) };
}

/** The named size's radii, or the measured ones: the wall that is left. */
function wallRadius(row) {
  const outside = row.kind === 'outside';
  const g = row.size ? threadDims(row.form, row.size, outside) : null;
  if (outside) return g ? g.d / 2 : row.startMajor / 2;
  const tap = row.size && row.form === 'iso' ? holeThread(row.size)?.[2] : null;
  return (tap || (g ? g.d1 : row.startMajor - (row.major - row.minor))) / 2;
}

export function plainFromRow(row) {
  const at = startOf(row), outside = row.kind === 'outside';
  const k = row.taper === 0 ? 0 : row.size ? taperOf(row.form, outside) : (outside ? 1 : -1) * Math.abs(row.taper);
  const r = wallRadius(row), major = row.startMajor / 2, minor = major - (row.major - row.minor) / 2;
  const slack = Math.max(0.02, 0.03 * row.pitch);
  return {
    side: row.kind, o: at.o.map(round), d: at.d.map(round), len: round(row.length), r: round(r), k: round(k),
    core: round(outside ? Math.max(0, Math.min(minor - slack, r - slack)) : 0),
    reach: round(Math.max(major, r) + slack),
  };
}

/** The cosmetic Thread step on the new face. form and size: the row's own, or those of a size added for an unnamed thread. */
export function noteFromRow(row, plainId, named = null) {
  const form = named?.form ?? row.form, size = named?.size ?? row.size;
  if (!form || !size) return null;
  return { faces: [{ name: plainId + '.plain' }], form, size, length: round(row.length), flip: false, modelled: false, hand: row.hand, ...(row.starts > 1 ? { starts: row.starts } : {}) };
}

/** An unnamed thread as a size of the part's own, so that its note says diameter and pitch; null when the form cannot. */
export function ownSize(row) {
  if (row.taper !== 0) return null;
  const d = +(row.kind === 'outside' ? row.major : row.major).toFixed(2), pitch = +row.pitch.toFixed(3), form = row.flank < 21 ? 'tr' : 'iso';
  return { name: `D${d} x ${pitch}`, form, d, pitch, unit: 'mm', starts: row.starts, note: '' };   // i18n-ignore: a thread designation
}

/** The size an unnamed thread's note uses, added to the part's sizes; null when the lists cannot hold it. */
function addOwn(row) {
  const s = ownSize(row);
  if (!s) return null;
  const have = allSizes().find((e) => e.name === s.name);
  if (have) return { form: have.form, size: have.name };
  const c = checkSize(s);
  if (c.error) return null;
  adoptPartSizes([c.entry]);
  return { form: c.entry.form, size: c.entry.name };
}

/** One thread made plain in `part` (the caller's undo step): the Make plain step, then an ordinary cosmetic Thread on the new face. */
export function plainInto(part, row, addFeature) {   // addFeature: part.js imports this file, so it is handed in
  const plain = addFeature(part, 'plainthread', plainFromRow(row));
  const note = noteFromRow(row, plain.id, row.size ? null : addOwn(row));
  return { plain, thread: note ? addFeature(part, 'thread', note) : null };
}

/** The rings of a step, as profiles in (radius, height): [{ op, pts: [[r, z]] × 4, wall: the side that becomes the new face }] */
export function plainRings(f, eps = 0.002) {
  const at = (r, z) => Math.max(0, r + f.k * z), L = f.len;
  const ring = (op, rin, rout, z0, z1, wall) => ({ op, wall, pts: [[at(rin, z0), z0], [at(rout, z0), z0], [at(rout, z1), z1], [at(rin, z1), z1]] });
  // The teeth are taken off first, to a radius the filler covers again: the finished wall is then the filler's own, one clean face
  // (two coincident walls cross their triangles and leave slivers that show as stray lines on the drawing). Within eps of either
  // end the cut reaches the plain wall itself, so nothing stands proud there.
  if (f.side === 'outside') {
    const mid = (f.core + f.r) / 2;
    const proud = [[mid, 0], [f.r, 0], [f.r, -eps], [f.reach, -eps], [f.reach, L + eps], [f.r, L + eps], [f.r, L], [mid, L]];
    return [{ op: 'cut', wall: null, pts: proud.map(([r, z]) => [at(r, z), z]) }, ring('add', f.core, f.r, 0, L, 'outer')];
  }
  const mid = (f.r + f.reach) / 2;
  const bore = [[0, -eps], [f.r, -eps], [f.r, 0], [mid, 0], [mid, L], [f.r, L], [f.r, L + eps], [0, L + eps]];
  return [{ op: 'cut', wall: null, pts: bore.map(([r, z]) => [r ? at(r, z) : 0, z]) }, ring('add', f.r, f.reach, 0, L, 'inner')];
}

/** The new face for the name table: the cylinder, or the cone with its apex. */
export function plainSurface(f, name) {
  const d = V.norm(f.d);
  if (!f.k) return MF.cylinder(name, f.o, d, f.r);
  const apex = V.add(f.o, V.mul(d, -f.r / f.k));
  return MF.cone(name, apex, f.k > 0 ? d : V.mul(d, -1), Math.abs(f.k));
}

export function installPlainThreadMesh(FEATURES, { fail }) {
  FEATURES.plainthread = (f, ctx) => {
    if (!ctx.body) fail(t('plainthread.err.no_body'));
    const bad = plainProblem(f);
    if (bad) fail(t(bad));
    const before = ctx.body.getMesh().triVerts.length / 3;
    const d = V.norm(f.d), fr = V.frameFor(d, f.o), n = Math.max(64, ctx.part.resolution || 64);
    const x = fr.x, y = V.cross(d, x);
    // a solid of revolution of a four-sided profile, built point by point so that both rings share their facets
    const revolve = (pts) => {
      const verts = [], tris = [], idx = [];
      for (const [r, z] of pts) {
        const row = [];
        if (r <= 1e-9) { verts.push(...V.add(f.o, V.mul(d, z))); row.length = n; row.fill(verts.length / 3 - 1); } else {
          for (let i = 0; i < n; i++) {
            const a = 2 * Math.PI * i / n;
            row.push(verts.length / 3);
            verts.push(...V.add(f.o, V.add(V.mul(d, z), V.add(V.mul(x, r * Math.cos(a)), V.mul(y, r * Math.sin(a))))));
          }
        }
        idx.push(row);
      }
      for (let s = 0; s < idx.length; s++) {
        const A = idx[s], B = idx[(s + 1) % idx.length];
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          if (A[i] !== A[j]) tris.push(A[i], A[j], B[j]);
          if (B[i] !== B[j]) tris.push(A[i], B[j], B[i]);
        }
      }
      let flip = false, vol = 0;
      for (let t0 = 0; t0 < tris.length; t0 += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => verts.slice(tris[t0 + k] * 3, tris[t0 + k] * 3 + 3));
        vol += V.dot(V.sub(a, f.o), V.cross(V.sub(b, f.o), V.sub(c, f.o))) / 6;
      }
      flip = vol < 0;
      if (flip) for (let t0 = 0; t0 < tris.length; t0 += 3) [tris[t0 + 1], tris[t0 + 2]] = [tris[t0 + 2], tris[t0 + 1]];
      return ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp: 3, vertProperties: Float32Array.from(verts), triVerts: Uint32Array.from(tris) })));
    };
    const tools = plainRings(f).map((ring, i) => ({ m: revolve(ring.pts), op: ring.op, surfs: ring.wall ? [plainSurface(f, `${f.id}.plain`)] : [MF.plane(`${f.id}.end${i}`, d, f.o)] }));
    return { tools, info: { plainThread: { before } } };
  };
}

/** The same on the exact kernel: each profile revolved into a solid. */
export function installPlainThreadExact(FEATURES, { fail, SMap }) {
  FEATURES.plainthread = (f, ctx) => {
    const { oc, T, H } = ctx;
    if (!ctx.body) fail(t('plainthread.err.no_body'));
    const bad = plainProblem(f);
    if (bad) fail(t(bad));
    const d = V.norm(f.d), x = V.frameFor(d, f.o).x;
    const tools = plainRings(f).map((ring) => {
      const W = ([r, z]) => V.add(f.o, V.add(V.mul(x, r), V.mul(d, z)));
      const vs = ring.pts.map((p) => T(T(new oc.BRepBuilderAPI_MakeVertex(H.pnt(W(p)))).Vertex()));
      const mw = T(new oc.BRepBuilderAPI_MakeWire());
      const edges = vs.map((v, i) => T(T(new oc.BRepBuilderAPI_MakeEdge(v, vs[(i + 1) % vs.length])).Edge()));
      for (const e of edges) mw.Add(e);
      if (!mw.IsDone()) fail(t('plainthread.err.exact'));
      const mf = T(new oc.BRepBuilderAPI_MakeFace(T(mw.Wire()), true));
      if (!mf.IsDone()) fail(t('plainthread.err.exact'));
      const mk = T(new oc.BRepPrimAPI_MakeRevol(T(mf.Face()), T(new oc.gp_Ax1(H.pnt(f.o), H.dir(d))), true));
      if (!mk.IsDone()) fail(t('plainthread.err.exact'));
      const names = new SMap(H.hash);
      // the profile's sides: 1 = the outer one (point 1 to 2), 3 = the inner one (point 3 to 0)
      const wall = ring.wall === 'outer' ? edges[1] : ring.wall === 'inner' ? edges[3] : null;
      if (wall) for (const g of H.list(mk.Generated(wall))) if (g.ShapeType() === H.ENUM.TopAbs_FACE) names.set(g, `${f.id}.plain`);
      return { shape: T(mk.Shape()), op: ring.op, names };
    });
    return { tools };
  };
}
