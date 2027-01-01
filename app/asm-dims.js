/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here. */
/**
 * asm-dims.js (MW.1433): what the dimensions of an assembly drawing hold on to. DOM-free.
 * A dimension's anchor (drawing-anchors.js) on an assembly names a placed part as well: { …anchor, inst: 'i3', w: [16 numbers] }.
 * Its faces and numbers are the part's own, in the part's own axes, so it is found again after the part is edited and goes
 * along when the part is moved. `w` is where the part stood when the anchor was taken: it is only used to draw a dimension
 * whose part is gone. Every figure is measured between the parts as they stand now.
 *
 *   asmDims(scene, drawing)   → the model drawing-dims.js asks (what dimModel is for a part), from the placed parts (asm-sheet.js)
 *   frozenDims(kept, drawing) → the same from a drawing file's snapshot (drawing-file.js), when its assembly is not read
 *     resolve(anchor, viewDir) → the anchor as the parts are now, in assembly space; null when what it held is gone
 *     place(anchor)            → its stored numbers carried to where the part is (or last was)
 *     keep(anchor)             → an anchor picked in a view, as the file keeps it      instOf(anchor) → the placed part's id
 *     ix                       → all that can be held, in assembly space (face names there are '<placed part>/<name>')
 *     candidates(basis, limit) → viewCandidates of it      kept(data) → what a snapshot needs (asmDims only)
 */
import * as V from './vec.js';
import * as A from './drawing-anchors.js';
import { rigidInverse } from './assembly.js';
import { parentOf } from './drawing-model.js';
import { VIEWS } from './drawing.js';

const nameIn = (inst) => (f) => (f === '?' ? f : inst + '/' + f);   // '?' is a face without a name
const bare = (f) => f.slice(f.indexOf('/') + 1);

/** An anchor, an edge, a face or a corner carried by a rigid placement, its faces renamed. */
function carried(q, M, rename) {
  const out = { ...q }, at = (p) => V.applyMat(M, p), dir = (d) => V.applyDir(M, d);
  for (const k of ['p', 'o', 'a', 'b', 'at', 'pt', 'last']) if (q[k]) out[k] = at(q[k]);
  for (const k of ['n', 'd', 'side']) if (q[k]) out[k] = dir(q[k]);
  if (q.ends) out.ends = q.ends.map(at);
  if (q.circ) out.circ = { ...q.circ, c: at(q.circ.c), n: dir(q.circ.n) };
  if (q.axis) out.axis = { ...q.axis, o: at(q.axis.o), d: dir(q.axis.d) };
  if (q.faces) out.faces = q.faces.map(rename);
  if (q.face) out.face = rename(q.face);
  if (q.name) out.name = rename(q.name);
  return out;
}

/** Is a point a corner of this mesh? Asked when a part is not drawn as it was built (an assembly cut, a reference body). */
function cornerTest(mesh) {
  const P = mesh.positions, STEP = 0.01, TOL = 2e-3, cells = new Map(), cell = (p) => p.map((v) => Math.floor(v / STEP));
  for (const i of new Set(mesh.indices)) {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], key = cell(p).join();
    if (cells.has(key)) cells.get(key).push(p); else cells.set(key, [p]);
  }
  return (p) => {
    const c = cell(p);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) if (cells.get([c[0] + i, c[1] + j, c[2] + k].join())?.some((q) => V.len(V.sub(q, p)) <= TOL)) return true;
    return false;
  };
}
const indexes = new WeakMap();   // the mesh a part is drawn from → what can be held on it, in the part's own axes
function indexFor(build, mesh) {
  let ix = indexes.get(mesh);
  if (!ix) {
    let edges = build.edges || [];
    if (mesh !== build.mesh) { const corner = cornerTest(mesh); edges = edges.filter((e) => corner(e.a) && corner(e.b)); }   // an edge cut away is not there to be held
    indexes.set(mesh, ix = A.anchorIndex({ edges, faces: build.faces || [] }));
  }
  return ix;
}

/** placeOf(inst) → matrix or null; find(anchor, viewDir in the part's axes) → the anchor in the part's own axes, or null. */
function dimsOf(drawing, placeOf, find) {
  const world = (a, M) => { const { inst, w, ...q } = a; return carried(q, M, nameIn(inst)); };
  const instOf = (a) => a.inst ?? (a.faces?.find((f) => f !== '?') ?? a.face ?? '').split('/')[0];
  return {
    part: { drawing, features: [] }, regen: null, results: null, frames: new Map(), holes: [], named: true,
    ix: A.anchorIndex(null), instOf,
    place(a) { const M = a.inst === undefined ? null : placeOf(a.inst) || a.w; return M ? world(a, M) : a; },
    resolve(a, dir = null) {
      const M = placeOf(a.inst), q = M && find(a, dir && V.applyDir(rigidInverse(M), dir));
      return q ? world({ ...q, inst: a.inst }, M) : null;
    },
    keep(a) {
      const inst = instOf(a), M = a.inst === undefined && placeOf(inst);
      return M ? A.stored({ ...carried(a, rigidInverse(M), bare), inst, w: Array.from(M, (v) => Math.round(v * 1e9) / 1e9) }) : a;
    },
  };
}

const placed = new WeakMap();   // scene → its parts' edges, faces and corners in assembly space
function placedParts(scene, indexOf) {
  let parts = placed.get(scene);
  if (!parts) {
    placed.set(scene, parts = scene.instances.map(({ id }) => {   // part by part: where two touch, each keeps its own corners
      const own = indexOf(id), M = scene.world.get(id), put = (q) => { const c = carried(q, M, nameIn(id)); if (c.faces) c.key = [...c.faces].sort().join('|'); return c; };
      const edges = own.edges.map(put), byKey = new Map();
      for (const e of edges) { const l = byKey.get(e.key); if (l) l.push(e); else byKey.set(e.key, [e]); }
      return { edges, faces: own.faces.map(put), byKey, verts: own.verts.map(put) };
    }));
  }
  return parts;
}

export function asmDims(scene, drawing = {}) {
  const insts = new Map(scene.instances.map((i) => [i.id, i])), placeOf = (id) => (insts.has(id) ? scene.world.get(id) : null);
  const own = new Map(), indexOf = (id) => {
    if (!own.has(id)) { const i = insts.get(id), mesh = scene.drawn.get(i.part).mesh; own.set(id, indexFor(scene.builds.get(i.part), scene.cut ? scene.cut(i, mesh) : mesh)); }
    return own.get(id);
  };
  const find = (a, dir) => A.resolveAnchor(indexOf(a.inst), a, dir), dims = dimsOf(drawing, placeOf, find);
  let ix = null;
  const all = () => (ix ||= ((parts) => ({ edges: parts.flatMap((p) => p.edges), faces: parts.flatMap((p) => p.faces), verts: parts.flatMap((p) => p.verts), byKey: new Map(parts.flatMap((p) => [...p.byKey])) }))(placedParts(scene, indexOf)));
  Object.defineProperty(dims, 'ix', { get: all });   // worked out when a tool asks: drawing a sheet does not need it
  dims.candidates = (basis, limit) => {
    const out = { points: [], curves: [], axes: [], dir: basis.dir };
    for (const p of placedParts(scene, indexOf)) { const c = A.viewCandidates(p, basis, limit); for (const k of ['points', 'curves', 'axes']) for (const q of c[k]) out[k].push(q); }
    return out;
  };
  /** The direction a view looks in (a detail: its parent's); null for a view without one. */
  const dirOf = (data, id) => { for (let k = id, n = 0; k && n < 50; k = parentOf(drawing, k), n++) { const b = data.views[k]?.basis || VIEWS[k]; if (b) return b.dir; } return null; };
  dims.kept = (data) => Object.fromEntries((drawing.dims || []).map((m) => [m.id, (m.refs || []).map((a) => {
    const M = a.inst !== undefined && placeOf(a.inst), dir = dirOf(data, m.view), q = M && find(a, dir && V.applyDir(rigidInverse(M), dir));
    return q ? A.stored(q) : null;
  })]));
  return dims;
}

/** kept = a snapshot's { inst: [{ id, w }], dims }; the drawing may have changed since (a figure moved, a dimension deleted). */
export function frozenDims(kept, drawing) {
  const places = new Map(kept.inst.map((i) => [i.id, i.w])), now = new Map(), held = (a) => JSON.stringify([a.inst, a.k, a.faces || a.face]);
  for (const m of drawing.dims || []) (m.refs || []).forEach((a, i) => { const q = kept.dims?.[m.id]?.[i]; if (q && held(q) === held(a)) now.set(JSON.stringify(a), q); });
  const find = (a, dir) => { const q = now.get(JSON.stringify(a)); return q ? { ...q, pt: A.storedPoint(q, dir) } : null; };
  return dimsOf(drawing, (id) => places.get(id) || null, find);
}
/** The dimensions' part of a snapshot from an untrusted file. */
export function readKept(raw) {
  const out = {};
  for (const [id, list] of Object.entries(raw && typeof raw === 'object' ? raw : {})) if (/^m[1-9]\d{0,8}$/.test(id) && Array.isArray(list)) out[id] = list.slice(0, 3).map((a) => (a ? A.readAnchor(a) : null));
  return out;
}
