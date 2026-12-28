/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * moveface.js — 0.15 MW.790: the Move face feature's data and checks (DOM-free; Node tests read it too).
 *   moveface { faces: [FaceRef …] (1 to 64 flat faces of any bodies so far; 0.17 MW.1494: several),
 *              dir: 'normal' (the face's own outward normal) | 'x' | 'y' | 'z' | { edge: EdgeRef } (along a picked straight edge),
 *              distance: mm; a negative one goes the other way }
 *              0.16 MW.1672: dir may be { v: [x, y, z] } (mm in the part's axes: the move itself, no distance); with it, or with an
 *              axis or an edge, a face of any kind moves (curved ones are warped; a whole hole, pocket or boss is taken out and made again)
 *              turn?: { axis: 'x' | 'y' | 'z' | { edge: EdgeRef }, through?: PointRef, angle: degrees, -60 to 60 } (0.17 MW.1494: in place of
 *              dir and distance, every picked face is tilted about one axis, through the point or the middle of the first face) }
 *   moveface { faces (any kind: the wall and floor of a hole, pocket or boss), copy: true, x, y, z (mm in the part's axes), angle (degrees),
 *              axis: 'x' | 'y' | 'z' | 'face' (the normal of the flat face the shape sits on) }  (0.16 MW.1583: a second one of the picked
 *              shape, turned about its center and moved; copy-faces.js; the original stays)
 * Every point of a face moves by the same vector; the walls beside it share those points and follow. Built by the mesh kernel (moveface-mesh.js).
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';
import * as V from './vec.js';
import { copyWords } from './copy-faces-words.js';
import { vecWords } from './moveface-words.js';
import { makeReaders } from './design-features.js';

export const MOVEFACE_DIRS = ['normal', 'x', 'y', 'z'];
export const COPY_AXES = ['x', 'y', 'z', 'face'];
export const COPY_SHIFTS = ['x', 'y', 'z'];
export const MOVEFACE_AXES = ['x', 'y', 'z'];
export const MAX_MOVE_FACES = 64;
export const MAX_TURN = 60;
export const MOVEFACE_LABELS = { get moveface() { return t('model.feature.moveface'); } };
export const MOVEFACE_BASE = { moveface: 'MoveFace' };
export const MOVEFACE_DEFAULTS = { moveface: () => ({ faces: [], dir: 'normal', distance: 5 }) };
registerParamField('moveface', 'distance', { get label() { return t('moveface.field.distance'); }, kind: 'length', min: -1e5, max: 1e5 });

/** 0.16 MW.1672: the three numbers of a By X, Y, Z move, as parameter fields (params-part.js reads them from dir.v). */
export const VEC_KEYS = ['vx', 'vy', 'vz'];
for (const [k, key] of VEC_KEYS.entries()) registerParamField('moveface', key, { get label() { return vecWords('moveface.vec.field.' + 'xyz'[k]); }, kind: 'length', min: -1e5, max: 1e5, when: (f) => !!f.dir?.v });
for (const k of COPY_SHIFTS) registerParamField('moveface', k, { get label() { return copyWords('moveface.copy.field.' + k); }, kind: 'length', min: -1e5, max: 1e5, when: (f) => f.copy === true });
registerParamField('moveface', 'angle', { get label() { return copyWords('moveface.copy.field.angle'); }, kind: 'angle', min: -3600, max: 3600, when: (f) => f.copy === true });

/** MW.1583: the one matrix of a copy: turned about the line through `center` along `axisDir`, then moved by x, y, z. */
export function copyMatrix(f, center, axisDir) {
  const M4 = f.angle && axisDir ? V.rotationAbout(center, axisDir, f.angle) : V.translation([0, 0, 0]);
  M4[12] += f.x || 0; M4[13] += f.y || 0; M4[14] += f.z || 0;
  return M4;
}
/** The direction the turn goes about, from the axis choice and the normal of the face the shape sits on (null: none). */
export const copyAxis = (f, sit) => (f.axis === 'x' ? [1, 0, 0] : f.axis === 'y' ? [0, 1, 0] : f.axis === 'z' ? [0, 0, 1] : sit || null);

const vec3 = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e9);
const edgeOk = (e, goodName) => !!e && Array.isArray(e.faces) && e.faces.length === 2 && e.faces.every(goodName) && (e.at === undefined || vec3(e.at));
const dirOk = (d, goodName = (n) => typeof n === 'string' && !!n) => MOVEFACE_DIRS.includes(d) || (!!d && typeof d === 'object' && edgeOk(d.edge, goodName));

export const isVec = (d) => !!d && typeof d === 'object' && Array.isArray(d.v);
const moveVecOk = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e5);
export const isStill = (v) => v.every((x) => Math.abs(x) < 1e-9);
const axisOk = (a, goodName = (n) => typeof n === 'string' && !!n) => MOVEFACE_AXES.includes(a) || (!!a && typeof a === 'object' && edgeOk(a.edge, goodName));
const edgeCopy = (e) => ({ faces: [...e.faces], ...(e.at ? { at: [...e.at] } : {}) });

/** The one thing wrong with the values, as a language key, or null. */
export function movefaceProblem(f) {
  if (f.copy) return copyProblem(f);
  if (f.turn) {
    if (!axisOk(f.turn.axis)) return 'moveface.err.axis';
    const a = f.turn.angle;
    if (typeof a !== 'number' || !Number.isFinite(a) || Math.abs(a) > MAX_TURN) return 'moveface.err.angle';
    return Math.abs(a) < 1e-9 ? 'moveface.err.angle_zero' : null;
  }
  if (isVec(f.dir)) return !moveVecOk(f.dir.v) ? 'moveface.err.distance' : isStill(f.dir.v) ? 'moveface.err.zero' : null;
  if (!dirOk(f.dir)) return 'moveface.err.dir';
  if (typeof f.distance !== 'number' || !Number.isFinite(f.distance) || Math.abs(f.distance) > 1e5) return 'moveface.err.distance';
  if (Math.abs(f.distance) < 1e-9) return 'moveface.err.zero';
  return null;
}

function copyProblem(f) {
  if (!COPY_SHIFTS.every((k) => typeof f[k] === 'number' && Number.isFinite(f[k]) && Math.abs(f[k]) <= 1e5)) return 'moveface.copy.err.distance';
  if (typeof f.angle !== 'number' || !Number.isFinite(f.angle) || Math.abs(f.angle) > 3600) return 'moveface.copy.err.angle';
  return COPY_AXES.includes(f.axis) ? null : 'moveface.copy.err.axis';
}

export function readMoveface(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.faces) && f.faces.length <= MAX_MOVE_FACES, 'model.file.bad.its_face_list');
  g.faces = f.faces.map((r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || vec3(r.at), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  });
  need(new Set(g.faces.map((r) => r.name + '@' + (r.at || []).join(','))).size === g.faces.length, 'model.file.bad.its_face_list');
  const known = (n) => c.goodName(n) && c.nameFeatures(n).every((x) => c.ids.has(x));
  if (f.copy !== undefined && f.copy !== false) {
    need(f.copy === true && !copyProblem(f), 'moveface.file.bad.value');
    Object.assign(g, { copy: true, x: f.x, y: f.y, z: f.z, angle: f.angle, axis: f.axis });
    delete g.dir; delete g.distance; delete g.turn;
    return;
  }
  delete g.copy;
  if (f.curved === true && !f.turn) g.curved = true; else delete g.curved;
  if (f.turn !== undefined && f.turn !== null) {
    const u = f.turn;
    need(typeof u === 'object' && axisOk(u.axis, known) && typeof u.angle === 'number' && Number.isFinite(u.angle) && Math.abs(u.angle) <= MAX_TURN, 'moveface.file.bad.turn');
    let through = null;
    if (u.through !== undefined && u.through !== null) {
      try { through = makeReaders(c).pointRef(u.through); } catch { need(false, 'moveface.file.bad.turn'); }
    }
    g.turn = { axis: typeof u.axis === 'string' ? u.axis : { edge: edgeCopy(u.axis.edge) }, angle: u.angle, ...(through ? { through } : {}) };
    delete g.dir; delete g.distance;
    return;
  }
  const dir = f.dir ?? 'normal';
  if (isVec(dir)) {   // MW.1672: all zeros opens (the step waits); the move is dir.v, so no distance is kept
    need(moveVecOk(dir.v), 'moveface.file.bad.value');
    g.dir = { v: [...dir.v] };
    delete g.distance;
    return;
  }
  need(dirOk(dir, known), 'moveface.file.bad.value');
  // a distance of zero opens (the step says so when built): only a value that is no number makes the file bad
  need(typeof f.distance === 'number' && Number.isFinite(f.distance) && Math.abs(f.distance) <= 1e5, 'moveface.file.bad.value');
  g.dir = typeof dir === 'string' ? dir : { edge: edgeCopy(dir.edge) };
  g.distance = f.distance;
}
export const usesMoveface = (part) => part.features.some((f) => f.type === 'moveface');
/** 0.17 MW.1494: a Move face with more than one face or a turn: only those parts take the newer file number. */
export const usesMovefaceMore = (part) => part.features.some((f) => f.type === 'moveface' && (f.faces?.length > 1 || !!f.turn));
/** 0.16 MW.1583: a Move face that copies: an older PartCraft would warp the faces instead, so only those parts take the newer number. */
export const usesMovefaceCopy = (part) => part.features.some((f) => f.type === 'moveface' && f.copy === true);
/** 0.16 MW.1672: a move by X, Y, Z: an older PartCraft would not read it, so only those parts take the newer file number (a curved face
 *  along an axis or an edge is marked by the step when it is built, `curved`, since the file holds only the face's name). */
export const usesMovefaceFree = (part) => part.features.some((f) => f.type === 'moveface' && (isVec(f.dir) || f.curved === true));
