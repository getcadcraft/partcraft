/* SPDX-License-Identifier: Apache-2.0 */
/**
 * panels.js — 0.14 MW.427: the plain helpers of Panels from a body (bodies.js file form, krn-build.js BODY.panels): the six
 * outward directions of a box, a step from a clicked flat face, and the cut list (boards merged by size, CSV). No words in
 * here: the caller passes them (the app's lang files).
 */
import { csvCell } from './util.js';

/** [key, outward direction]: the faces of a box block, −X first (the key names the lang word ui.bodies.panels.dir_<key>). */
export const PANEL_DIRS = [['left', [-1, 0, 0]], ['right', [1, 0, 0]], ['front', [0, -1, 0]], ['back', [0, 1, 0]], ['bottom', [0, 0, -1]], ['top', [0, 0, 1]]];

/** The key of a direction that is one of the six, else null. */
export const dirKey = (dir) => (PANEL_DIRS.find(([, d]) => d.every((v, i) => Math.abs(v - dir[i]) < 1e-6)) || [null])[0];

/** The next free step number (1-9999). */
export const nextStepNo = (steps) => { let n = 1; for (const s of steps) n = Math.max(n, s.n + 1); return n; };

/** A new step: the face by its outward direction, `d` its position along it (null = the outermost face that way). */
export const newStep = (steps, dir, d = null) => ({ n: nextStepNo(steps), dir: dir.slice(), d, t: null, setback: 0, skip: false });

/** A step from a face row of the build (flat faces only): its outward normal and where the plane lies; null for a curved face. */
export function stepFromFace(face) {
  if (!face || face.type !== 'plane' || !Array.isArray(face.n)) return null;
  const L = Math.hypot(...face.n);
  if (!(L > 0)) return null;
  const dir = face.n.map((v) => v / L), at = face.o || face.at;
  if (!Array.isArray(at)) return null;
  return { dir, d: dir[0] * at[0] + dir[1] * at[1] + dir[2] * at[2] };
}

/** Move step `from` to index `to` (a list copy). */
export function moved(steps, from, to) {
  const l = steps.slice();
  if (from < 0 || from >= l.length || to < 0 || to >= l.length) return l;
  l.splice(to, 0, l.splice(from, 1)[0]);
  return l;
}

/**
 * The cut list: boards (the build's `boards`: { id, len, wid, t, area }) merged when length, width and thickness agree to 1e-4 mm:
 * [{ names: [..], count, len, wid, t, area (total of the equal boards), curved }], first board first.
 */
export function cutRows(boards, nameOf) {
  const rows = [], at = new Map();
  for (const b of boards || []) {
    const key = [b.len, b.wid, b.t].map((v) => v.toFixed(4)).join('x');
    let r = at.get(key);
    if (!r) { r = { names: [], count: 0, len: b.len, wid: b.wid, t: b.t, area: 0, curved: false }; at.set(key, r); rows.push(r); }
    r.names.push(nameOf(b.id)); r.count++; r.area += b.area; r.curved = r.curved || b.curved === true;
  }
  return rows;
}

/** A number for a file: a point for the decimal mark whatever the language, 3 decimals. */
const num = (v) => String(+v.toFixed(3));

/** The CSV of a cut list; `words` = { name, length, width, thickness, count, area } (the column heads). */
export function cutCsv(rows, words) {
  const head = ['name', 'length', 'width', 'thickness', 'count', 'area'].map((k) => csvCell(words[k]));
  const lines = [head.join(',')];
  for (const r of rows) lines.push([csvCell(r.names.join(', ')), num(r.len), num(r.wid), num(r.t), String(r.count), num(r.area)].join(','));
  return lines.join('\r\n') + '\r\n';
}
