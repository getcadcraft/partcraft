/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-refs.js — faces, edges and curves picked in another part file, linked as ONE reference body of faces and curves
 * (0.16 MW.1508; DOM-free). The faces are not closed, so the body has no volume and is left out of exports, mass and the
 * parts list as every reference body is.
 *
 * The step is an `import` with `fixed: true` and
 *   lref     { faces: [{ n, label, s: surface record | null, mesh }], curves: [{ n, of?, label, type, a, b, at, circ?, pts }], nn }
 *   partLink { file, hash, at, size, picks: [pick], skip: [] }     Break link takes only this away
 * A pick is found again by what it is, never by a build index:
 *   { k: 'face', n, body, name, at, line? }   { k: 'edge', n, faces, at, lines? }
 *   { k: 'sketch', n, sketch, ent }           { k: 'curve', n, item }     (a curve of the Surfaces workspace)
 * Names in this part: faces f7.flat:<n> / f7.surf:<n>, curves f7.curve:<n>, the outline of a face f7.loop<n>:<face beyond>_<k>.
 *
 *   itemsOf(part, regen, sketchPts) → { faces, edges, curves, byKey, raw }     what can be picked in the built other part
 *   pickOf(items, key) → pick (no n)          keyOfPick(items, pick) → key | null
 *   capture(items, picks) → { faces, curves, lost: [label], kept: [pick] }
 *   refStep(part, src, items, keys, name) → step | null
 *   planRefs(part, stepId, items) → plan      applyRefs(part, stepId, plan, src)
 *   (the saved form is read by part-refs-read.js)
 *   appendRefs(model, steps) → model          the built part with the reference bodies' faces and curves beside it
 */
import { addFeature } from './part.js';
import { encodeMesh, decodeMesh } from './meshimport.js';
import { exactSurfaceOf } from './fixedbody.js';
import { listBodies } from './body-shells.js';
import { findFace, findEdge } from './brep.js';
import { recordOfFace, fits, FREE_TYPES } from './part-free.js';
import { pointXY, splineCurve } from './sketch.js';
import * as SP from './sketch-spline.js';
import { tessellate } from './nurbs/curve.js';
import { setBodyName, setBodyReference } from './bodies.js';
import { solidId } from './refimport.js';
import { srcOf } from './part-links-read.js';
import { MAX_FACES, MAX_CURVES, MAX_PTS } from './part-refs-read.js';
import * as V from './vec.js';

const thin = (pts) => (pts.length <= MAX_PTS ? pts : Array.from({ length: MAX_PTS }, (_, i) => pts[Math.round(i * (pts.length - 1) / (MAX_PTS - 1))]));
const r6 = (p) => p.map((v) => +v.toFixed(6) || 0);
const vertex = (m, v) => [m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]];
const polyLength = (pts) => pts.reduce((s, p, i) => (i ? s + V.len(V.sub(p, pts[i - 1])) : 0), 0);
const halfWay = (pts) => {
  let left = polyLength(pts) / 2;
  for (let i = 1; i < pts.length; i++) {
    const d = V.len(V.sub(pts[i], pts[i - 1]));
    if (d >= left && d > 0) return V.add(pts[i - 1], V.mul(V.sub(pts[i], pts[i - 1]), left / d));
    left -= d;
  }
  return pts[pts.length - 1];
};

/** A sketch entity as a curve in space: { type, a, b, at, circ?, pts }, or null. */
function sketchGeometry(sk, e, frame) {
  const W = (p) => V.toWorld(frame, p[0], p[1]), P = (id) => pointXY(sk, id);
  if (e.type === 'line') { const a = P(e.p1), b = P(e.p2); return a && b ? { type: 'line', a: W(a), b: W(b), at: V.mul(V.add(W(a), W(b)), 0.5), pts: [W(a), W(b)] } : null; }
  const arc = (c, r, a0, sweep, closed) => {
    const on = (a) => W([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
    const n = Math.max(8, Math.ceil(64 * sweep / (2 * Math.PI))), pts = Array.from({ length: n + 1 }, (_, i) => on(a0 + sweep * i / n));
    return { type: 'circle', a: pts[0], b: closed ? pts[0] : pts[n], at: on(a0 + (closed ? Math.PI : sweep / 2)), circ: { c: W(c), n: V.norm(V.cross(frame.x, frame.y)), r }, pts };
  };
  if (e.type === 'circle') { const c = P(e.c); return c && e.r > 0 ? arc(c, e.r, 0, 2 * Math.PI, true) : null; }
  if (e.type === 'arc') {
    const c = P(e.c), a = P(e.s), b = P(e.e);
    if (!c || !a || !b) return null;
    const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
    let a1 = Math.atan2(b[1] - c[1], b[0] - c[0]);
    if (a1 <= a0) a1 += 2 * Math.PI;
    return arc(c, Math.hypot(a[0] - c[0], a[1] - c[1]), a0, a1 - a0, false);
  }
  if (e.type !== 'spline' && e.type !== 'ellipse' && e.type !== 'conic') return null;
  const bs = splineCurve(sk, e), [lo, hi] = SP.domain(bs);
  const pts = Array.from({ length: 121 }, (_, i) => W(SP.pointAt(bs, lo + (hi - lo) * i / 120)));
  return { type: 'curve', a: pts[0], b: pts[120], at: halfWay(pts), pts };
}

/** What can be picked in the built other part. `raw` keeps the build for finding picks again. */
export function itemsOf(part, regen) {
  const m = regen?.mesh, faces = [], edges = [], curves = [];
  const bodyOf = new Map(), seen = new Map();
  if (m?.triFace) {
    for (const b of listBodies(part, regen)) {
      const n = (seen.get(b.name) || 0) + 1;
      seen.set(b.name, n);
      for (const t of b.tris) if (!bodyOf.has(m.triFace[t])) bodyOf.set(m.triFace[t], n > 1 ? `${b.name}#${n}` : b.name);
    }
    const tris = new Map();
    for (let t = 0; t < m.triFace.length; t++) { const f = m.triFace[t]; if (f >= 0) { let l = tris.get(f); if (!l) tris.set(f, (l = [])); l.push(t); } }
    (regen.faces || []).forEach((f, i) => {
      const list = tris.get(i);
      if (!list || !f.name) return;
      let rec = exactSurfaceOf(f);
      if (!rec) {
        const corners = list.flatMap((t) => [0, 1, 2].map((k) => vertex(m, m.indices[t * 3 + k])));
        const free = recordOfFace(f, corners);
        const box = [0, 1, 2].map((k) => Math.max(...corners.map((p) => p[k])) - Math.min(...corners.map((p) => p[k])));
        if (free && fits(free, corners, Math.hypot(...box), part.resolution)) rec = free;
      }
      faces.push({ key: 'F' + i, index: i, body: bodyOf.get(i) || '', name: f.name, type: f.type, area: f.area, at: f.at, rec, tris: list });
    });
    const chain = new Map();
    if (m.edgeSegs && m.segEdge) for (let s = 0; s < m.segEdge.length; s++) {
      let l = chain.get(m.segEdge[s]);
      const a = Array.from(m.edgeSegs.subarray(s * 6, s * 6 + 3)), b = Array.from(m.edgeSegs.subarray(s * 6 + 3, s * 6 + 6));
      if (!l) chain.set(m.segEdge[s], (l = [a]));
      l.push(b);
    }
    (regen.edges || []).forEach((e, i) => {
      edges.push({ key: 'E' + i, index: i, faces: e.faces, type: e.circ && e.type === 'circle' ? 'circle' : e.type === 'line' ? 'line' : 'curve', a: e.a, b: e.b, at: e.at, len: e.len, ...(e.circ ? { circ: e.circ } : {}), pts: chain.get(i) || [e.a, e.at, e.b] });
    });
  }
  for (const f of part.features) {
    const frame = f.type === 'sketch' && f.sketch && !f.suppressed ? regen?.frames?.get(f.id) : null;
    if (!frame) continue;
    const count = {};
    for (const e of f.sketch.entities) {
      if (e.type === 'point' || e.construction) continue;
      let g = null;
      try { g = sketchGeometry(f.sketch, e, frame); } catch { g = null; }
      if (!g) continue;
      count[e.type] = (count[e.type] || 0) + 1;
      curves.push({ key: `S${f.id}/${e.id}`, sketch: f.id, ent: e.id, group: f.name, kind: e.type, no: count[e.type], ...g });
    }
  }
  for (const it of part.studies?.nurbs?.items || []) {
    if (it.kind !== 'curve' || !it.curve) continue;
    let pts = null;
    try { pts = tessellate(it.curve, { tol: 0.01, maxSegs: 1024 }).points; } catch { pts = null; }
    if (!pts || pts.length < 2) continue;
    curves.push({ key: 'C' + it.id, item: String(it.id), group: it.name || String(it.id), kind: 'surfaces', type: 'curve', a: pts[0], b: pts[pts.length - 1], at: halfWay(pts), pts });
  }
  const byKey = new Map([...faces, ...edges, ...curves].map((x) => [x.key, x]));
  return { faces, edges, curves, byKey, regen };
}

export function pickOf(items, key) {
  const x = items.byKey.get(key);
  if (!x) return null;
  if (key[0] === 'F') { const f = items.regen.faces[x.index]; return { k: 'face', body: x.body, name: f.name, at: r6(f.at), ...(f.line ? { line: f.line } : {}) }; }
  if (key[0] === 'E') { const e = items.regen.edges[x.index]; return { k: 'edge', faces: [...e.faces], at: r6(e.at), ...(e.lines ? { lines: [...e.lines] } : {}) }; }
  return key[0] === 'S' ? { k: 'sketch', sketch: x.sketch, ent: x.ent } : { k: 'curve', item: x.item };
}
export function keyOfPick(items, p) {
  if (p.k === 'face') { const i = findFace(items.regen.faces || [], p); return i >= 0 && items.byKey.has('F' + i) ? 'F' + i : null; }
  if (p.k === 'edge') { const i = findEdge(items.regen.edges || [], p); return i >= 0 ? 'E' + i : null; }
  const key = p.k === 'sketch' ? `S${p.sketch}/${p.ent}` : 'C' + p.item;
  return items.byKey.has(key) ? key : null;
}
/** What a lost pick is called: the face's name, the edge's two faces, the sketch curve or the Surfaces curve. */
export const pickName = (p) => p.label || (p.k === 'face' ? p.name : p.k === 'edge' ? p.faces.join(' / ') : p.k === 'sketch' ? `${p.sketch}/${p.ent}` : p.item);

/** The edges round a face: those named for it whose points are mostly corners of its own triangles. */
export function outlineOf(items, face) {
  const m = items.regen.mesh, key = (p) => p.map((v) => Math.round(v * 1e4)).join(',');
  const have = new Set(face.tris.flatMap((t) => [0, 1, 2].map((k) => key(vertex(m, m.indices[t * 3 + k])))));
  return items.edges.filter((e) => e.faces.includes(face.name) && e.pts.filter((p) => have.has(key(p))).length * 2 > e.pts.length);
}

const curveRecord = (x, n, label, of = null) => ({
  n, ...(of === null ? {} : { of }), label: String(label).slice(0, 200), type: x.type, a: r6(x.a), b: r6(x.b), at: r6(x.at),
  ...(x.type === 'circle' && x.circ ? { circ: { c: r6(x.circ.c), n: [...x.circ.n], r: x.circ.r } } : {}), pts: thin(x.pts).map(r6),
});

function faceMesh(m, tris) {
  const at = new Map(), positions = [], indices = [];
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const v = m.indices[t * 3 + k];
    let n = at.get(v);
    if (n === undefined) { n = positions.length / 3; at.set(v, n); positions.push(...vertex(m, v)); }
    indices.push(n);
  }
  return encodeMesh({ positions, indices });
}

/** The picked things as the step keeps them. A pick that is not there is named in `lost` and left out. */
export function capture(items, picks) {
  const faces = [], curves = [], lost = [], kept = [];
  const taken = new Set(picks.filter((p) => p.k === 'face').map((p) => keyOfPick(items, p)).filter(Boolean).flatMap((k) => outlineOf(items, items.byKey.get(k)).map((e) => e.key)));
  for (const p of picks) {
    const key = keyOfPick(items, p);
    if (!key) { lost.push(pickName(p)); continue; }
    const x = items.byKey.get(key);
    const label = p.label || (p.k === 'face' ? p.name : p.k === 'edge' ? p.faces.join(' / ') : `${x.group} ${x.kind}${x.no ? ' ' + x.no : ''}`);
    if (p.k === 'face') {
      if (faces.length >= MAX_FACES) continue;
      faces.push({ n: p.n, label, s: x.rec ? structuredClone(x.rec) : null, mesh: faceMesh(items.regen.mesh, x.tris) });
      // an outline edge is named after the face beyond it, so a sketch that converted it still finds it after an Update
      const beyond = new Map();
      for (const e of outlineOf(items, x).slice(0, 500)) {
        const other = String(e.faces.find((n) => n !== x.name) || x.name).replace(/[^A-Za-z0-9]+/g, '_').slice(0, 80);
        const no = (beyond.get(other) || 0) + 1;
        beyond.set(other, no);
        curves.push({ ...curveRecord(e, p.n, label, p.n), tag: `${other}_${no}` });
      }
      kept.push({ ...pickOf(items, key), n: p.n, label });
    } else {
      // an edge of a picked face is there already, with the face
      if (!(p.k === 'edge' && taken.has(key))) curves.push(curveRecord(x, p.n, label));
      kept.push({ ...pickOf(items, key), n: p.n, label });
    }
  }
  return { faces, curves: curves.slice(0, MAX_CURVES), lost, kept };
}

const baseName = (file) => String(file || '').split(/[\\/]/).pop().replace(/(\.partcraft)?\.json$/i, '');

export function refStep(part, src, items, keys, name = null) {
  let n = 0;
  const picks = [...keys].map((k) => pickOf(items, k)).filter(Boolean).map((p) => ({ ...p, n: n++ }));
  const got = capture(items, picks);
  if (!got.faces.length && !got.curves.length) return null;
  const taken = new Set(part.features.map((f) => f.name));
  const stem = (name || baseName(src.file)).slice(0, 56);
  let label = stem;
  for (let i = 2; taken.has(label); i++) label = `${stem} ${i}`;
  const f = addFeature(part, 'import', {
    name: label, file: String(src.file).slice(0, 200), fixed: true, units: 'mm', up: 'y', op: 'add',
    lref: { faces: got.faces, curves: got.curves, nn: n }, partLink: srcOf(src, got.kept, []),
  });
  setBodyName(part, solidId(f, 0), label);
  setBodyReference(part, [solidId(f, 0)], true);
  return f;
}

/** What an Update or a Relink would do. With nothing left, the step keeps its last shape (`empty`). */
export function planRefs(part, stepId, items) {
  const f = part.features.find((x) => x.id === stepId && x.lref && x.partLink);
  if (!f) return null;
  const got = capture(items, f.partLink.picks);
  return { stepId, got, replaced: got.kept.map((p) => p.label), added: [], gone: got.lost, refused: [], empty: !got.kept.length };
}
export function applyRefs(part, stepId, plan, src) {
  const f = part.features.find((x) => x.id === stepId);
  if (!f?.lref) return false;
  if (plan.empty) { f.lref = { ...f.lref, lost: plan.gone.slice(0, 50) }; return true; }   // the last shape stays; the step says so
  f.file = String(src.file).slice(0, 200);
  f.lref = { faces: plan.got.faces, curves: plan.got.curves, nn: f.lref.nn, ...(plan.gone.length ? { lost: plan.gone.slice(0, 50) } : {}) };
  f.partLink = srcOf({ ...src, place: f.partLink.place, set: f.partLink.set }, plan.got.kept, []);
  return true;
}

// ---------------------------------------------------------------- the built part

export const flatName = (id, n) => `${id}.flat:${n}`;
const faceName = (id, f) => (f.s?.type === 'plane' ? flatName(id, f.n) : `${id}.surf:${f.n}`);

/** A face of a reference body as a face record of a build. */
function faceRecordOf(id, f, mesh) {
  let area = 0, at = [0, 0, 0], n = [0, 0, 0];
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => vertex(mesh, mesh.indices[t + k]));
    const x = V.cross(V.sub(b, a), V.sub(c, a)), s = V.len(x) / 2;
    area += s; n = V.add(n, x);
    at = V.add(at, V.mul(V.add(V.add(a, b), c), s / 3));
  }
  at = area > 0 ? V.mul(at, 1 / area) : vertex(mesh, 0);
  const s = f.s, rec = { name: faceName(id, f), type: !s ? 'other' : FREE_TYPES.includes(s.type) ? 'other' : s.type, area, at, linkedOpen: true };
  if (!s) return rec;
  if (s.type === 'plane') { rec.n = V.mul(s.n, V.dot(n, s.n) < 0 ? -1 : 1); rec.o = [...s.o]; }
  else if (s.type === 'cylinder') { rec.axis = { o: [...s.o], d: [...s.d] }; rec.r = s.r; }
  else if (s.type === 'cone') { rec.axis = { o: [...s.o], d: [...s.d] }; rec.surf = { type: 'cone', o: [...s.o], d: [...s.d], r0: 0, k: s.k }; }
  else { if (s.d && !FREE_TYPES.includes(s.type)) rec.axis = { o: [...s.c], d: [...s.d] }; rec.surf = s; }
  return rec;
}

/**
 * The built part with the faces and curves of the reference bodies added: → the same shape of model ({ mesh, faces, edges,
 * faceBody, bodies }). `model.mesh` may be null (a part with nothing but a reference body). Nothing given is changed.
 */
export function appendRefs(model, steps) {
  const was = model.mesh;
  const positions = was ? Array.from(was.positions) : [], indices = was ? Array.from(was.indices) : [];
  const triFace = was?.triFace ? Array.from(was.triFace) : new Array(indices.length / 3).fill(-1);
  const triFeature = was?.triFeature ? Array.from(was.triFeature) : new Array(indices.length / 3).fill(-1);
  const featIds = [...(was?.featIds || [])];
  const faces = [...(model.faces || [])], edges = [...(model.edges || [])];
  const faceBody = model.faceBody ? [...model.faceBody] : new Array(faces.length).fill(null);
  const bodies = [...(model.bodies || [])];
  const segs = was?.edgeSegs ? Array.from(was.edgeSegs) : [], segEdge = was?.segEdge ? Array.from(was.segEdge) : [];
  const addEdge = (c, names) => {
    const sorted = [...names].sort();
    const i = edges.length;
    edges.push({ faces: sorted, key: sorted.join('|'), at: [...c.at], a: [...c.a], b: [...c.b], len: polyLength(c.pts), type: c.type, ...(c.circ ? { circ: structuredClone(c.circ) } : {}), ...(c.type === 'curve' ? { pts: c.pts.map((p) => [...p]) } : {}), linkedOpen: true });
    for (let k = 1; k < c.pts.length; k++) { segs.push(...c.pts[k - 1], ...c.pts[k]); segEdge.push(i); }
  };
  for (const f of steps) {
    const body = solidId(f, 0), k = featIds.push(f.id) - 1;
    const names = new Map();
    for (const face of f.lref.faces) {
      const m = decodeMesh(face.mesh), v0 = positions.length / 3, fi = faces.length;
      for (const v of m.positions) positions.push(v);
      for (const v of m.indices) indices.push(v + v0);
      for (let t = 0; t < m.indices.length / 3; t++) { triFace.push(fi); triFeature.push(k); }
      faces.push(faceRecordOf(f.id, face, m));
      faceBody.push(body);
      names.set(face.n, faces[fi].name);
    }
    for (const c of f.lref.curves) {
      const own = c.of === undefined ? `${f.id}.curve:${c.n}` : null;
      addEdge(c, own ? [own, own] : [names.get(c.of), `${f.id}.loop${c.of}:${c.tag}`]);
    }
    bodies.push({ id: body, volume: 0, colour: null });
  }
  const mesh = {
    ...(was || {}), positions: Float32Array.from(positions), indices: Uint32Array.from(indices), triFace: Int32Array.from(triFace),
    triFeature: Int32Array.from(triFeature), featIds, edgeSegs: Float32Array.from(segs), segEdge: Int32Array.from(segEdge),
  };
  if (was?.triStyle) mesh.triStyle = Int32Array.from({ length: indices.length / 3 }, (_, t) => (t < was.triStyle.length ? was.triStyle[t] : -1));
  return { mesh, faces, edges, faceBody, bodies };
}
