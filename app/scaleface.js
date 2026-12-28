/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * scaleface.js — 0.14 MW.400: the Scale face feature's data and checks (DOM-free; Node tests read it too).
 *   scaleface { faces: [FaceRef] (exactly one: a flat face of the body so far; a list so that picking, renaming and dependencies work as for every face step), mode: 'uniform' | 'one',
 *               factor (> 0: the new size over the old, along the face), factor2 (> 0, mode 'one' only: across the direction, 1 = unchanged),
 *               dir: 'x' | 'y' | 'z' | [x, y, z] (mode 'one': the direction the factor works along; its part in the face's plane is used),
 *               about?: [x, y, z] (the fixed point; default the middle of the face, the centre of area of its outline) }
 * The points of the face move in its plane toward or away from the fixed point; the walls beside it share those points and follow.
 * 0.16 MW.1331: the face may also be a full round wall (a cylinder or cone; scaleround-mesh.js), and then
 *               end?: 'lo' | 'hi' (only that rim is scaled: the wall becomes a cone; see endSign), factor / factor2 are about the axis,
 *               dir may be { edge: EdgeRef } (along a picked straight edge, for flat faces too).
 *             On a flat ring (the end of a tube): inner?: the factor of the inner circle, when it has its own (factor is the outer's).
 * Built by the mesh kernel (scaleface-mesh.js).
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

export const SCALEFACE_MODES = ['uniform', 'one'];
export const SCALEFACE_AXES = ['x', 'y', 'z'];
export const SCALEFACE_LABELS = { get scaleface() { return t('model.feature.scaleface'); } };
export const SCALEFACE_BASE = { scaleface: 'ScaleFace' };
export const SCALEFACE_DEFAULTS = { scaleface: () => ({ faces: [], mode: 'uniform', factor: 0.5, factor2: 1, dir: 'x' }) };
const label = (key) => ({ get label() { return t('scaleface.field.' + key); } });
registerParamField('scaleface', 'factor', { ...label('factor'), kind: 'number', min: 1e-6, max: 1e4 });
registerParamField('scaleface', 'inner', { ...label('inner'), kind: 'number', min: 1e-6, max: 1e4, when: (f) => f.inner !== undefined });
registerParamField('scaleface', 'factor2', { ...label('factor2'), kind: 'number', min: 1e-6, max: 1e4, when: (f) => f.mode === 'one' });

const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const vec3 = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e9);

/** 0.16 MW.1331: which way 'lo' → 'hi' runs along an axis: its first non-zero part counts positive, whichever way the face records it. */
export const endSign = (d) => ((d.find((x) => Math.abs(x) > 1e-6) ?? 1) > 0 ? 1 : -1);
export const SCALEFACE_ENDS = ['lo', 'hi'];
const edgeDir = (d) => !!d && typeof d === 'object' && !Array.isArray(d) && !!d.edge && Array.isArray(d.edge.faces) && d.edge.faces.length === 2 && d.edge.faces.every((n) => typeof n === 'string' && !!n) && (d.edge.at === undefined || vec3(d.edge.at));

/** 0.16 MW.1331: a circle edge as a rim: → { face (the round wall beside it), end: 'lo' | 'hi' } | null. */
export function rimOfEdge(edge, faces) {
  if (edge?.type !== 'circle' || !edge.circ) return null;
  const face = (faces || []).find((q) => edge.faces.includes(q.name) && (q.type === 'cylinder' || q.type === 'cone') && (q.axis || q.surf?.axis));
  if (!face) return null;
  const ax = face.axis || face.surf.axis, d = ax.d, h = (p) => endSign(d) * ((p[0] - ax.o[0]) * d[0] + (p[1] - ax.o[1]) * d[1] + (p[2] - ax.o[2]) * d[2]);
  return { face, end: h(edge.circ.c) > h(face.at) ? 'hi' : 'lo' };
}

/** The direction of a one-direction step: a model axis, a vector, or a picked straight edge of the body so far (`B` = bodyFaces). */
export function scaleDirection(f, B, { fail, findEdge }) {
  if (Array.isArray(f.dir)) return f.dir;
  if (typeof f.dir === 'string') return { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[f.dir];
  const i = findEdge(B.edges, f.dir.edge), e = i < 0 ? null : B.edges[i];
  if (!e) fail(t('scaleface.err.edge_gone'));
  if (e.type !== 'line') fail(t('scaleface.err.edge_round'));
  return [e.b[0] - e.a[0], e.b[1] - e.a[1], e.b[2] - e.a[2]];
}

/** The one thing wrong with the numbers, as a language key, or null. */
export function scalefaceProblem(f) {
  if (!SCALEFACE_MODES.includes(f.mode)) return 'scaleface.err.mode';
  if (!fin(f.factor, 0, 1e4) || !(f.factor > 0)) return 'scaleface.err.factor';
  if (f.mode === 'one') {
    const f2 = f.factor2 ?? 1;
    if (!fin(f2, 0, 1e4) || !(f2 > 0)) return 'scaleface.err.factor';
    if (!(SCALEFACE_AXES.includes(f.dir) || (vec3(f.dir) && Math.hypot(...f.dir) > 0) || edgeDir(f.dir))) return 'scaleface.err.dir';
  }
  if (f.end !== undefined && f.end !== null && !SCALEFACE_ENDS.includes(f.end)) return 'scaleface.err.end';
  if (f.inner !== undefined && f.inner !== null && !(fin(f.inner, 0, 1e4) && f.inner > 0)) return 'scaleface.err.factor';
  if (f.about !== undefined && f.about !== null && !vec3(f.about)) return 'scaleface.err.about';
  return null;
}

export function readScaleface(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.faces) && f.faces.length <= 1, 'model.file.bad.its_face_list');
  g.faces = f.faces.map((r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || vec3(r.at), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  });
  if (edgeDir(f.dir)) need(f.dir.edge.faces.every((n) => c.goodName(n) && c.nameFeatures(n).every((x) => c.ids.has(x))), 'model.file.bad.a_face_reference');
  Object.assign(g, { mode: f.mode, factor: f.factor, factor2: f.factor2 ?? 1, dir: Array.isArray(f.dir) ? [...f.dir] : edgeDir(f.dir) ? { edge: { faces: [...f.dir.edge.faces], ...(f.dir.edge.at ? { at: [...f.dir.edge.at] } : {}) } } : f.dir ?? 'x' });
  if (f.end) g.end = f.end; else delete g.end;
  if (f.inner !== undefined && f.inner !== null) g.inner = f.inner; else delete g.inner;
  if (f.about) g.about = [...f.about]; else delete g.about;
  need(scalefaceProblem(g) === null, 'scaleface.file.bad.size');
}
export const usesScaleface = (part) => part.features.some((f) => f.type === 'scaleface');
/** 0.16 MW.1331: what only a newer file version may hold: one rim, an inner factor or a picked edge as the direction. */
export const usesScaleRound = (part) => part.features.some((f) => f.type === 'scaleface' && (!!f.end || f.inner !== undefined || edgeDir(f.dir)));
