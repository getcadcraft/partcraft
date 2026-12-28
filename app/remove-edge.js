/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: words go through t(); the rest are identifiers. */
/**
 * remove-edge.js — 0.16 MW.1393: Remove edge. A seam (an edge whose two faces lie on one surface) is taken out by ONE Merge faces
 * step on those faces (all: false; mergeStep is not changed). An edge between two different surfaces is a corner and stays.
 * planRemoveEdge is DOM-free (Node tests read it); mountRemoveEdge is the command: with edges picked it runs at once, with none
 * the next edge clicked goes (Esc stops).
 */
import * as V from './vec.js';
import * as P from './part.js';
import { faceRef } from './brep.js';
import { sameSurface, surfOfFace } from './directface-mesh.js';
import { MERGE_TYPES, MAX_DIRECT_FACES } from './directface.js';
import { t } from './i18n.js';

/** The two faces each edge of a built part lies between: Map(edge → [face, face]), read from the triangles under its first piece. */
export function facesOfEdges(regen, edgeIds) {
  const { positions: Pp, indices: I, triFace, edgeSegs: E, segEdge: S } = regen.mesh;
  const ids = new Map(), key = (A, o) => Math.fround(A[o]) + ',' + Math.fround(A[o + 1]) + ',' + Math.fround(A[o + 2]);
  const id = (k) => { let i = ids.get(k); if (i === undefined) ids.set(k, (i = ids.size)); return i; };
  const want = new Set(edgeIds), segs = new Map();   // mesh edge "u:v" → edges of the part that run along it
  for (let s = 0; s < S.length; s++) {
    if (!want.has(S[s])) continue;
    const u = id(key(E, s * 6)), v = id(key(E, s * 6 + 3)), k = u < v ? u + ':' + v : v + ':' + u;
    if (!segs.has(k)) segs.set(k, []);
    segs.get(k).push(S[s]);
  }
  const vid = new Array(Pp.length / 3);
  for (let i = 0; i < vid.length; i++) vid[i] = ids.get(key(Pp, i * 3));
  const found = new Map();
  for (let ti = 0; ti < I.length / 3; ti++) for (let k = 0; k < 3; k++) {
    const u = vid[I[ti * 3 + k]], v = vid[I[ti * 3 + (k + 1) % 3]];
    if (u === undefined || v === undefined) continue;
    for (const e of segs.get(u < v ? u + ':' + v : v + ':' + u) || []) {
      if (!found.has(e)) found.set(e, []);
      const l = found.get(e);
      if (triFace[ti] >= 0 && l.length < 2 && !l.includes(triFace[ti])) l.push(triFace[ti]);
    }
  }
  for (const [e, l] of found) if (l.length < 2) found.delete(e);
  return found;
}

/**
 * What removing the edges `picked` (indices of regen.edges) takes. fileTol: the accuracy an opened file states for itself (0: none).
 * → { faces: [FaceRef], removed: edges that go (every seam between the merged faces), corners: picked edges refused because
 *     their faces are on different surfaces, kinds: picked edges refused because a face is free-form or a thread }
 */
export function planRemoveEdge(regen, picked, fileTol = 0) {
  const B = regen.faces, Pp = regen.mesh.positions;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < Pp.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], Pp[i + k]); hi[k] = Math.max(hi[k], Pp[i + k]); }
  const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const tol = Math.max(1e-6 * size, Math.min(fileTol, 1e-3 * size));   // as Merge faces: the file's own, never over a thousandth of the part
  const oneFace = (a, b) => {
    const x = B[a], y = B[b];
    if (x.type === 'plane' && y.type === 'plane') return V.dot(x.n, y.n) > 1 - 1e-9 && Math.abs(V.dot(V.sub(y.at, x.at), x.n)) <= tol * 4;
    return MERGE_TYPES.has(x.type) && x.type !== 'plane' && sameSurface(surfOfFace(x), surfOfFace(y), tol, size);
  };
  const beside = facesOfEdges(regen, regen.edges.map((_, i) => i));
  const faces = new Set();
  let corners = 0, kinds = 0;
  for (const e of new Set(picked)) {
    const f = beside.get(e);
    if (f && oneFace(f[0], f[1])) { faces.add(f[0]); faces.add(f[1]); }
    else if (f && (!MERGE_TYPES.has(B[f[0]].type) || !MERGE_TYPES.has(B[f[1]].type))) kinds++;
    else corners++;
  }
  // the faces that become one (Merge faces joins every touching pair among those it is given): each edge between two of them goes
  const root = new Map([...faces].map((j) => [j, j])), find = (x) => { while (root.get(x) !== x) x = root.get(x); return x; };
  for (const [, [a, b]] of beside) if (faces.has(a) && faces.has(b) && oneFace(a, b)) root.set(find(a), find(b));
  let removed = 0;
  for (const [, [a, b]] of beside) if (faces.has(a) && faces.has(b) && find(a) === find(b)) removed++;
  return { faces: [...faces].map((j) => faceRef(B[j])), removed, corners, kinds };
}

export function mountRemoveEdge({ ST, status, named, commit, built, renderAll }) {
  let armed = null;   // the part the command waits for a click on
  const disarm = () => { armed = null; };
  const edgePicks = () => (ST.multi.length ? ST.multi : ST.pick ? [ST.pick] : []).filter((m) => m.kind === 'edge' && m.edge !== undefined).map((m) => m.edge);

  /** Remove the given edges of the built part. */
  function remove(ids) {
    disarm();
    if (!named() || !ST.regen?.mesh?.edgeSegs || !ST.regen.mesh.triFace) { status(t('removeedge.err.build'), true); return; }
    const fileTol = Math.max(0, ...ST.part.features.map((f) => (f.type === 'import' && f.mesh?.t) || 0));
    const plan = planRemoveEdge({ faces: ST.regen.faces, edges: ST.regen.edges, mesh: ST.regen.mesh }, ids, fileTol);
    if (!plan.faces.length) { status(t(plan.kinds && !plan.corners ? 'removeedge.err.kind' : 'removeedge.err.corner'), true); return; }
    if (plan.faces.length > MAX_DIRECT_FACES) { status(t('removeedge.err.many', { n: MAX_DIRECT_FACES }), true); return; }
    const label = t('removeedge.menu');
    const f = commit(label, () => P.addFeature(ST.part, 'mergefaces', { faces: plan.faces, all: false }));
    ST.multi = []; ST.pick = null; ST.view.setHighlight(null);
    if (!f || !P.featureById(ST.part, f.id)) return;   // refused by a shape lock (commit has said so)
    ST.sel = { kind: 'feature', id: f.id };
    renderAll();
    built().then(() => {
      const r = ST.regen.results.get(f.id);
      if (!r) return;
      const refused = plan.corners + plan.kinds;
      status(r.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : refused ? t('removeedge.done_some', { n: plan.removed, m: refused }) : t('removeedge.done', { n: plan.removed }), r.status === 'error' || refused > 0);
    });
  }

  /** The command: the picked edges now, else the next edge clicked. */
  function run() {
    if (ST.mode !== 'model') return;
    const ids = edgePicks();
    if (ids.length) { remove(ids); return; }
    if (!named() || !ST.regen?.mesh) { status(t('removeedge.err.build'), true); return; }
    armed = ST.part;
    status(t('removeedge.pick'), true);
  }

  /** A click in the view while the command waits. → true when the click was taken. */
  function onPick(h, e) {
    if (!armed) return false;
    if (armed !== ST.part || ST.mode !== 'model' || !h) { disarm(); status(''); return false; }
    if (e?.shiftKey || e?.ctrlKey || e?.metaKey) { disarm(); return false; }   // collecting several: run the command again on them
    if (h.kind !== 'edge' || h.edge === undefined) { status(t('removeedge.pick'), true); return true; }
    remove([h.edge]);
    return true;
  }

  const escape = () => { if (!armed) return false; disarm(); status(''); return true; };
  return { run, remove, onPick, escape, edgePicks, get waiting() { return !!armed; } };
}
