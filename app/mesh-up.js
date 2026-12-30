/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: names and comments written into the files, never shown. */
/**
 * mesh-up.js — the up axis of the mesh files PartCraft saves (0.16 MW.1142). DOM-free.
 *
 * PartCraft models with Y up. The Up axis setting ('auto', 'y', 'z') says which way the files stand:
 *   auto  each format as it always was (UP_TABLE.usual): STL and 3MF Z up, OBJ, PLY, VRML, AMF and GLB Y up
 *   y / z every format that may be changed follows it (UP_TABLE.fixed = false); GLB (glTF rule: Y up) and 3MF (3MF rule: Z up) never do
 *   USD (MW.1695): auto writes .usdz Y up (viewers on phones) and .usda / .usdc Z up; y or z forces all three
 *
 *   turnToZ(x, y, z) → [x, -z, y]           a turn of +90° about X (never a mirror: the volume keeps its sign)
 *   turnToY(x, y, z) → [x, z, -y]           its inverse
 *   Z_TURN                                   the same turn as a 4×4 column-major matrix (placements of an assembly)
 *   upFor(kind, setting) → 'y' | 'z'         the axis a file of that kind is written with
 *   upPref                                   the app sets get / set (the setting, kept with the others)
 *   turnScene(scene) → scene                 every object's placement turned (points, normals follow the placement)
 *   turnMesh(mesh) → mesh                    positions turned to Z up (copy)
 *   upWords(kind, setting) → status words
 */
import { t } from './i18n.js';

export const UP_SETTINGS = ['auto', 'y', 'z'];
/** usual: the axis the file has when the setting is As each format expects; fixed: the format's own rule, the setting does not change it. */
export const UP_TABLE = {
  stl: { usual: 'z', fixed: false }, '3mf': { usual: 'z', fixed: true }, obj: { usual: 'y', fixed: false }, ply: { usual: 'y', fixed: false },
  wrl: { usual: 'y', fixed: false }, amf: { usual: 'y', fixed: false }, scad: { usual: 'z', fixed: true }, glb: { usual: 'y', fixed: true },
  usdz: { usual: 'y', fixed: false }, usda: { usual: 'z', fixed: false }, usdc: { usual: 'z', fixed: false },   // MW.1695
};
export const upPref = { get: () => 'auto', set: () => {} };
export const cleanUp = (v) => (UP_SETTINGS.includes(v) ? v : 'auto');

export const turnToZ = (x, y, z) => [x, -z, y];
export const turnToY = (x, y, z) => [x, z, -y];
/** x' = x, y' = −z, z' = y (column-major). */
export const Z_TURN = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];

export function upFor(kind, setting = upPref.get()) {
  const row = UP_TABLE[kind];
  if (!row) return 'y';
  const s = cleanUp(setting);
  return row.fixed || s === 'auto' ? row.usual : s;
}
export const isFixed = (kind) => !!UP_TABLE[kind]?.fixed;

const mul = (a, b) => {   // a · b, column-major
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** The scene as it stands when turned as one: every placement gets the turn on top (a part and an assembly alike). */
export function turnScene(scene) {
  return { ...scene, objects: scene.objects.map((o) => ({ ...o, matrix: mul(Z_TURN, o.matrix || ID) })) };
}

/** A mesh with its points turned to Z up (triangles untouched: the turn keeps their winding). */
export function turnMesh(mesh) {
  const P = mesh.positions, out = new (P.constructor)(P.length);
  for (let i = 0; i < P.length; i += 3) { const q = turnToZ(P[i], P[i + 1], P[i + 2]); out[i] = q[0]; out[i + 1] = q[1]; out[i + 2] = q[2]; }
  return { ...mesh, positions: out };
}

/** A mesh that is Z up (as the printing writers hold it) turned back to Y up. */
export function turnMeshToY(mesh) {
  const P = mesh.positions, out = new (P.constructor)(P.length);
  for (let i = 0; i < P.length; i += 3) { const q = turnToY(P[i], P[i + 1], P[i + 2]); out[i] = q[0]; out[i + 1] = q[1]; out[i + 2] = q[2]; }
  return { ...mesh, positions: out };
}

/** Points written the way the STL writer wants them (Z up by default); a Y up file keeps the model's own numbers. */
export const stlPoint = (up, x, y, z) => (up === 'y' ? [x, y, z] : turnToZ(x, y, z));

/** What a status line adds after a saved file: a space and the words; VRML's own line already names the axis. */
export const upSay = (kind) => (kind === 'wrl' ? '' : ' ' + upWords(kind));

/** The words a status line adds for a file: the axis, and the format's own rule when the setting could not change it. */
export function upWords(kind, setting = upPref.get()) {
  const up = upFor(kind, setting), fixed = isFixed(kind);   // a fixed format always says its rule (3MF and GLB; the other words said Z up twice)
  if (fixed) return t('mw1142.up.fixed', { kind: kind.toUpperCase(), axis: up.toUpperCase() });
  return t('mw1142.up.said', { axis: up.toUpperCase() });
}
