/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-reattach.js (0.14 FX.1030): what to do with dimensions left "(?)" after a feature is replaced. DOM-free.
 * A replaced feature is a new thing with new face names, so every dimension on the old one waits flagged (drawing-follow.js). Two
 * one-click answers:
 *   reattachLost(drawing, data, model, maps)  look for the corner, edge, circle or axis of the part that sits where the old one was
 *                                             (same kind, same place within `tol` mm, same size) and take the dimension there
 *   removeLost(drawing, data, model, maps)    delete what is still lost
 * A match is taken only when the thing it names resolves again; anything not found stays "(?)" for the person to attach by hand.
 * Both → counts ({ attached, left } / { removed }) and change the drawing in place (run them inside a drawing edit, so it is one undo step).
 */
import * as A from './drawing-anchors.js';
import * as V from './vec.js';
import { resolveRefs, measureDim } from './drawing-dims.js';
import { dropFramesOf } from './drawing-dim-store.js';   // MW.1755

const dist = (a, b) => V.len(V.sub(a, b));
const parallel = (u, v) => Math.abs(V.dot(V.norm(u), V.norm(v))) > 0.9999;
const best = (list, score, tol) => { let b = null, s = tol; for (const x of list) { const d = score(x); if (d <= s) { s = d; b = x; } } return b; };

/** The anchor of the part as it is now that stands where stored anchor `a` stood, or null. tol in mm. */
export function findAnchor(ix, a, tol = 0.1, viewDir = null) {
  let c = null;
  if (a.k === 'uv' || a.k === 'sk') return null;   // MW.1057: nothing of the part stands where a drawn shape's point stood
  if (a.k === 'ring') {
    const holes = a.holes.map((h) => findAnchor(ix, h, tol, viewDir));
    return holes.every(Boolean) ? { k: 'ring', holes, o: a.o, n: a.n, r: a.r } : null;
  }
  const lines = ix.edges.filter((e) => e.type === 'line' && !e.faces.includes('?'));
  const rounds = ix.edges.filter((e) => !e.faces.includes('?') && A.circOf(e));
  if (a.k === 'v') { const v = best(ix.verts, (q) => dist(q.p, a.p), tol); c = v && { k: 'v', faces: v.faces, p: v.p }; }
  else if (a.k === 'm') { const e = best([...lines, ...rounds], (q) => dist(q.at, a.p), tol); c = e && { k: 'm', faces: e.faces, p: e.at }; }
  else if (a.k === 'l') {
    const e = best(lines, (q) => Math.min(dist(q.a, a.a) + dist(q.b, a.b), dist(q.a, a.b) + dist(q.b, a.a)) / 2, tol);
    c = e && { k: 'l', faces: e.faces, p: e.at, a: e.a, b: e.b };
  } else if (a.k === 'c' || a.k === 'q') {
    const e = best(rounds, (q) => { const k = A.circOf(q); return parallel(k.n, a.n) && Math.abs(k.r - a.r) <= tol ? dist(k.c, a.o) : Infinity; }, tol);
    if (e) { const k = A.circOf(e); c = { ...a, faces: e.faces, p: e.at, o: k.c, n: k.n, r: k.r }; }
  } else if (a.k === 'on' && a.ang === undefined && a.last) {
    const e = best(lines, (q) => { const d = V.sub(q.b, q.a), L = V.dot(d, d) || 1, t = Math.max(0, Math.min(1, V.dot(V.sub(a.last, q.a), d) / L)); return dist(a.last, V.add(q.a, V.mul(d, t))); }, tol);
    if (e) c = { k: 'on', faces: e.faces, p: e.at, f: a.f, last: a.last };
  } else if (a.k === 'axis') {
    const f = best(ix.faces.filter((q) => q.name && q.axis && (q.type === 'cylinder' || q.type === 'cone')), (q) => (parallel(q.axis.d, a.d) && Math.abs((q.r ?? a.r) - a.r) <= tol ? dist(q.axis.o, V.add(a.o, V.mul(V.norm(a.d), V.dot(V.sub(q.axis.o, a.o), V.norm(a.d))))) : Infinity), tol);
    c = f && { k: 'axis', face: f.name, p: f.at, o: f.axis.o, d: f.axis.d, r: f.r ?? a.r };
  }
  if (!c) return null;
  const r = A.resolveAnchor(ix, c, viewDir);
  return r ? A.stored(r) : null;
}

/**
 * Every anchor-holding thing of a drawing that can be lost: [{ id, kind, item, refs(): anchors, set(i, anchor, at?), view }].
 * `all` also lists symbols and leaders that hold nothing yet (they gain an anchor by hand); the sheet-wide edge symbol never holds one.
 */
function holders(drawing, all = false) {
  const out = [];
  // MW.1253: the edge of an 'along' dimension is one more thing it holds, after its points (a dimension whose edge was never read has none to search for)
  for (const item of drawing.dims || []) out.push({ id: item.id, item, list: 'dims', view: item.view, model: item.type === 'model', get: () => (item.type === 'along' && item.dir.ref ? [...item.refs, item.dir.ref] : item.refs), set: (i, a) => { if (i < item.refs.length) item.refs[i] = a; else item.dir.ref = a; } });
  for (const item of drawing.marks || []) out.push({ id: item.id, item, list: 'marks', view: item.view, get: () => item.refs, set: (i, a) => { item.refs[i] = a; } });
  for (const s of drawing.ordinates || []) out.push({ id: s.id, item: s, list: 'ordinates', view: s.view, get: () => [s.origin, ...s.points], set: (i, a) => { if (i === 0) s.origin = a; else s.points[i - 1] = a; } });
  for (const n of drawing.notes || []) if (n.ref || (all && n.view && !(n.kind === 'edge' && n.general))) out.push({ id: n.id, item: n, list: 'notes', view: n.view, get: () => [n.ref], set: (i, a, at) => { n.ref = a; if (at) n.at = at; else delete n.at; } });
  for (const n of (drawing.items || []).filter((q) => q.kind === 'leader' && (q.ref || (all && q.view)))) out.push({ id: n.id, item: n, list: 'items', view: n.view, get: () => [n.ref], set: (i, a, at) => { n.ref = a; if (at) n.at = at; } });
  return out;
}
/** The holder with this id (a dimension, center mark, ordinate series, symbol or leader note) or null. */
export function holderById(drawing, id) { return holders(drawing, true).find((q) => q.id === id) || null; }
const lostOf = (hd, model, map, data) => {
  if (hd.model) { const g = measureDim(hd.item, model, map, data); return !g || g.lost ? [0] : []; }
  const refs = hd.get();
  return resolveRefs({ view: hd.view, refs }, model, map, data).lost;
};

export function reattachLost(drawing, data, model, maps, tol = 0.1) {
  let attached = 0, left = 0;
  for (const hd of holders(drawing)) {
    const map = maps[hd.view];
    if (!map || hd.model) continue;
    const lost = lostOf(hd, model, map, data);
    if (!lost.length) continue;
    const refs = hd.get();
    let got = 0;
    for (const i of lost) {
      const a = findAnchor(model.ix, refs[i], tol, map.basis?.dir || null);
      if (a) { hd.set(i, a); got++; }
    }
    if (got === lost.length) { attached++; delete hd.item.last; } else left++;
  }
  return { attached, left };
}

export function removeLost(drawing, data, model, maps) {
  const gone = { dims: new Set(), marks: new Set(), ordinates: new Set(), notes: new Set(), items: new Set() };
  for (const hd of holders(drawing)) {
    const map = maps[hd.view];
    if (!map) continue;
    if (lostOf(hd, model, map, data).length) gone[hd.list].add(hd.item);
  }
  let removed = 0;
  for (const [k, set] of Object.entries(gone)) if (set.size && drawing[k]) { drawing[k] = drawing[k].filter((q) => !set.has(q)); if (!drawing[k].length) delete drawing[k]; removed += set.size; }
  dropFramesOf(drawing);   // MW.1755: the frames on the dimensions just removed
  return { removed };
}
