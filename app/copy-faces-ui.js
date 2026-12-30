/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: words go through copyWords(); the rest are identifiers. */
/**
 * copy-faces-ui.js — 0.16 MW.1583: what Move face with Copy shows and drags in the view: the copy drawn see-through (red where it cuts,
 * green where it adds; no rebuild), three arrows along the part's axes and a ring for the turn. handles.js draws and drags them.
 */
import { THREE } from './view3d.js';
import * as V from './vec.js';
import { copyMatrix, copyAxis, COPY_SHIFTS } from './moveface.js';
import { copyWords } from './copy-faces-words.js';
import { vecWords } from './moveface-words.js';
import { linkOf } from './params-part.js';

const GHOST = 'mw1583-ghost';
const UNIT = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const COLOR = { cut: 0xd02a2a, add: 0x2e8b57 };

/** The axis (x, y or z) that runs along the normal of the face the shape sits on, or null. */
export const liftAxis = (sit) => (sit ? COPY_SHIFTS.find((k) => Math.abs(V.dot(UNIT[k], sit)) > 0.999) || null : null);

/** The handles of a copy step: an arrow per axis and the turn ring (none for a value an equation drives). */
export function copyHandles(part, f, info, steps = {}) {
  const at = [0, 1, 2].map((k) => info.center[k] + (f[COPY_SHIFTS[k]] || 0)), lift = liftAxis(info.sit), out = [];
  for (const [k, key] of COPY_SHIFTS.entries()) {
    if (linkOf(part, f.id + '.' + key)) continue;
    const base = [...at]; base[k] = info.center[k];
    out.push({ kind: 'copy', id: f.id, key, base, dir: UNIT[key], value: f[key] || 0, step: steps.lengthStep > 0 ? steps.lengthStep : 1, grey: key === lift,
      labelText: copyWords('moveface.copy.handle.' + key) + (key === lift ? ' ' + copyWords('moveface.copy.handle.lift') : '') });
  }
  const axis = copyAxis(f, info.sit);
  if (axis && !linkOf(part, f.id + '.angle')) out.push({ kind: 'copyturn', id: f.id, key: 'angle', base: at, axisDir: V.norm(axis), value: f.angle || 0, step: steps.angleStep > 0 ? steps.angleStep : 15, labelText: copyWords('moveface.copy.handle.turn') });
  return out;
}

/** 0.16 MW.1672: the arrows of a By X, Y, Z move, on the last picked face. Like the copy's: each drags its own length (`vec` = which). */
export function vecHandles(part, f, m, steps = {}) {
  if (!f.dir?.v || !m?.at) return [];
  const out = [];
  for (const [k, key] of ['vx', 'vy', 'vz'].entries()) {
    if (linkOf(part, f.id + '.' + key)) continue;
    const base = [...m.at]; base[k] -= m.v?.[k] || 0;
    out.push({ kind: 'copy', id: f.id, key, vec: k, base, dir: UNIT['xyz'[k]], value: f.dir.v[k], step: steps.lengthStep > 0 ? steps.lengthStep : 1, labelText: vecWords('moveface.vec.handle.' + 'xyz'[k]) });
  }
  return out;
}

/** The pointer's angle (degrees) round a copyturn handle's axis, or null when the ray runs along its plane. */
export function ringAngle(h, ro, rd) {
  const n = h.axisDir, den = V.dot(rd, n);
  if (Math.abs(den) < 0.02) return null;
  const k = V.dot(V.sub(h.base, ro), n) / den, p = V.sub(V.add(ro, V.mul(rd, k)), h.base);
  const u = V.norm(V.cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), v = V.cross(n, u);
  return Math.atan2(V.dot(p, v), V.dot(p, u)) * 180 / Math.PI;
}
/** The angle a drag from pointer angle t0 to t gives, from the angle v0, in the handle's steps (free: Shift). */
export function ringDrag(h, v0, t0, t, free) {
  const step = free ? 0.1 : h.step, turned = ((t - t0 + 540) % 360) - 180;
  return Number((Math.round((v0 + turned) / step) * step).toFixed(6)) || 0;
}

/** The copy as it would be, drawn see-through over the part (or taken away: info null). */
export function drawCopyGhost(view, f, info) {
  if (!view?.setOverlay) return;
  if (!info) { if (view.overlays?.has(GHOST)) view.setOverlay(GHOST, null); return; }
  const all = new THREE.Group(), axis = copyAxis(f, info.sit), M4 = new THREE.Matrix4().fromArray(copyMatrix(f, info.center, axis));
  for (const g of info.ghost) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(g.positions.slice(), 3));
    geo.setIndex(new THREE.BufferAttribute(g.indices.slice(), 1));
    const color = COLOR[g.op];
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 }));
    for (const o of [mesh, lines]) { o.matrixAutoUpdate = false; o.matrix.copy(M4); o.renderOrder = 9; all.add(o); }
  }
  all.userData.handle = true;
  all.userData.copyGhost = { id: f.id, matrix: M4.toArray() };   // read by the browser test
  view.setOverlay(GHOST, all);
}
