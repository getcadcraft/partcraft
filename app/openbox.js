/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys and identifiers only. */
/**
 * openbox.js — 0.15: the extras of the Printed hardware kind Open box, DOM-free: a round outline (a cup) with an optional flat back, a label holder and a
 * grip notch. Millimetres, 64-bit. The extra fields are written only when used, so a plain box stays as it was:
 *   boxShape 'round' with boxD (outside diameter) and boxFlat (width of a flat on the back, 0 = none; the flat touches the circle's back, joined by tangents)
 *   labelOn with labelWall, labelW, labelH, labelT (the paper label): a shallow frame on the outside of the wall, two side rails and a bottom lip, open at the top
 *   gripOn with gripWall, gripW, gripD: a cut with round bottom corners in the top of the wall
 * The box stands on its plane: x = length, y = width, z = up. Front is -y, back +y, left -x, right +x. The label frame's sizes below are our own choices.
 */
export const BOX_OUTLINES = ['rect', 'round'];
export const BOX_WALLS = ['front', 'back', 'left', 'right'];
export const BOX_WALL_TURN = { front: 0, back: 180, left: -90, right: 90 };   // ° about z from the front wall
export const LABEL_SIDE = 1.6, LABEL_LIP = 1.5, LABEL_FACE = 1.2, LABEL_PLAY = 0.4, LABEL_PLAY_T = 0.3;
export const BOX_DEFAULTS = { round: { boxD: 70, boxFlat: 50 }, label: { labelWall: 'front', labelW: 50, labelH: 20, labelT: 0.3 }, grip: { gripWall: 'front', gripW: 30, gripD: 12 } };
export const BOX_NUMBERS = ['boxD', 'boxFlat', 'labelW', 'labelH', 'labelT', 'gripW', 'gripD'];
const E = 1e-9;
const R6 = (v) => +Number(v).toPrecision(6);
const isRound = (f) => f.boxShape === 'round';

/** Whether Properties lists an open box field now. */
export function openboxShows(f, k) {
  switch (k) {
    case 'boxD': case 'boxFlat': return isRound(f);
    case 'length': case 'width': case 'radius': return !isRound(f);
    case 'labelW': case 'labelH': case 'labelT': return f.labelOn === true;
    case 'gripW': case 'gripD': return f.gripOn === true;
    default: return true;
  }
}

/** The length of the flat part of a wall (mm) and the distance of its outer face from the box's middle. */
export function wallFace(f, wall) {
  const side = wall === 'left' || wall === 'right';
  if (isRound(f)) return { span: wall === 'back' ? f.boxFlat : 0, at: f.boxD / 2 };
  const len = side ? f.width : f.length, r = Math.min(f.radius, Math.min(f.length, f.width) / 2);
  return { span: len - 2 * r, at: (side ? f.length : f.width) / 2, len, r };
}
/** The widest notch a wall takes (mm): the flat of a rectangle wall clear of the corners; the inside diameter of a cup. */
export const notchMax = (f, wall) => (isRound(f) ? f.boxD - 2 * f.wall : (wallFace(f, wall).len - 2 * Math.max(f.wall, wallFace(f, wall).r)));

/** The label frame's sizes (mm): the channel (cw wide, cd deep), the window (ww), the frame (w wide, h high, d proud of the wall), from height z0. */
export function labelGeometry(f) {
  const cw = f.labelW + LABEL_PLAY, cd = f.labelT + LABEL_PLAY_T, ww = f.labelW - 2 * LABEL_LIP;
  const w = cw + 2 * LABEL_SIDE, h = LABEL_SIDE + f.labelH, d = cd + LABEL_FACE;
  const top = f.gripOn === true && f.gripWall === f.labelWall ? f.height - f.gripD : f.height;   // the frame stays under a notch in the same wall
  return { cw, cd, ww, w, h, d, room: top, z0: (top - h) / 2, at: wallFace(f, f.labelWall).at };
}
export function labelVolume(f) {
  const g = labelGeometry(f);
  return g.w * g.h * g.d - g.cw * (g.h - LABEL_SIDE) * g.cd - g.ww * (g.h - LABEL_SIDE - LABEL_LIP) * LABEL_FACE;
}
/** The notch: its corner radius and the area of its outline seen from outside (mm²). */
export function notchGeometry(f) {
  const r = Math.min(f.gripD, f.gripW / 2);
  return { r, area: f.gripW * f.gripD - (2 - Math.PI / 2) * r * r };
}
/** The cup's outline area (mm²): the circle, plus the two corners the flat back adds. */
export function cupArea(f) {
  const R = f.boxD / 2, a = f.boxFlat / 2;
  return Math.PI * R * R + (a > 0 ? 2 * (R * a - R * R * Math.atan(a / R)) : 0);
}

/** [message key, values] when the extras cannot be made, else null. */
export function openboxExtrasProblem(f) {
  const pos = (v) => Number.isFinite(v) && v > 0, nn = (v) => Number.isFinite(v) && v >= 0;
  if (f.boxShape !== undefined && !BOX_OUTLINES.includes(f.boxShape)) return ['hardware.err.kind'];
  if (isRound(f)) {
    if (!(pos(f.boxD) && nn(f.boxFlat) && pos(f.height) && nn(f.bottom))) return ['hardware.err.positive'];
    if (f.wall >= f.boxD / 2 - E) return ['hardware.err.openbox_wall', { max: R6(f.boxD / 2) }];
    if (f.boxFlat > f.boxD + E) return ['hardware.err.openbox_flat', { max: R6(f.boxD) }];
    if (f.bottom >= f.height - E) return ['hardware.err.openbox_bottom', { max: R6(f.height) }];
  }
  if (f.gripOn === true) {
    if (!BOX_WALLS.includes(f.gripWall)) return ['hardware.err.kind'];
    if (!(pos(f.gripW) && pos(f.gripD))) return ['hardware.err.positive'];
    const max = notchMax(f, f.gripWall);
    if (f.gripW > max + E) return ['hardware.err.openbox_notch_wide', { w: R6(f.gripW), max: R6(Math.max(0, max)) }];
    if (f.gripD > f.height - f.bottom + E) return ['hardware.err.openbox_notch_deep', { max: R6(f.height - f.bottom) }];
  }
  if (f.labelOn === true) {
    if (!BOX_WALLS.includes(f.labelWall)) return ['hardware.err.kind'];
    if (!(pos(f.labelW) && pos(f.labelH) && pos(f.labelT))) return ['hardware.err.positive'];
    if (f.labelW <= 2 * LABEL_LIP + E || f.labelH <= LABEL_LIP + E) return ['hardware.err.openbox_label_small', { w: R6(2 * LABEL_LIP), h: R6(LABEL_LIP) }];
    const face = wallFace(f, f.labelWall), g = labelGeometry(f);
    if (isRound(f) && !(face.span > 0)) return ['hardware.err.openbox_label_round'];
    if (g.w > face.span + E) return ['hardware.err.openbox_label_wide', { need: R6(g.w), max: R6(Math.max(0, face.span)) }];
    if (g.h > g.room + E) return ['hardware.err.openbox_label_high', { need: R6(g.h), max: R6(Math.max(0, g.room)) }];
  }
  return null;
}

/**
 * The flat outside walls in the box's own frame, so a later feature (Board pegs) can stand on one: [{ wall, n, o }] (named <box>.side:<wall>, so a click on it gives a face reference the kernel and the file reader know).
 * A cup has one only where it has a flat back. `reverse` = the box hangs below its plane.
 */
export function openboxWalls(f) {
  const h = (f.reverse ? -1 : 1) * f.height / 2;
  if (isRound(f)) return f.boxFlat > 0 ? [{ wall: 'back', n: [0, 1, 0], o: [0, f.boxD / 2, h] }] : [];
  const x = f.length / 2, y = f.width / 2;
  return [{ wall: 'front', n: [0, -1, 0], o: [0, -y, h] }, { wall: 'back', n: [0, 1, 0], o: [0, y, h] }, { wall: 'left', n: [-1, 0, 0], o: [-x, 0, h] }, { wall: 'right', n: [1, 0, 0], o: [x, 0, h] }];
}

/** Read the extras of a file's open box into `out` (untrusted input). `need(ok)` throws; `num(v)` = a finite size in range. */
export function readOpenboxExtras(f, out, need, num) {
  need(f.boxShape === undefined || BOX_OUTLINES.includes(f.boxShape));
  for (const k of ['labelOn', 'gripOn']) need(f[k] === undefined || typeof f[k] === 'boolean');
  for (const k of BOX_NUMBERS) need(f[k] === undefined || num(f[k]));
  const take = (d) => { for (const k of Object.keys(d)) out[k] = f[k] === undefined ? d[k] : f[k]; };
  if (f.boxShape === 'round') { out.boxShape = 'round'; take(BOX_DEFAULTS.round); }
  if (f.labelOn === true) { out.labelOn = true; take(BOX_DEFAULTS.label); need(BOX_WALLS.includes(out.labelWall)); }
  if (f.gripOn === true) { out.gripOn = true; take(BOX_DEFAULTS.grip); need(BOX_WALLS.includes(out.gripWall)); }
}

/**
 * The box's solid with its extras, from `plain` (the rectangle box as it always was, or null for a cup, built here). lib = { M, T, res, poly(loops) }.
 */
export function openboxExtrasSolid(f, plain, { M, T, res, poly }) {
  const E3 = 1e-3;
  const extr = (cs, z0, z1) => T(T(cs.extrude(z1 - z0)).translate([0, 0, z0]));
  const box = (x0, y0, z0, x1, y1, z1) => T(T(M.Manifold.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
  let m = plain;
  if (isRound(f)) {
    const R = f.boxD / 2, a = f.boxFlat / 2, circle = (r, from = 0, sweep = 2 * Math.PI, n = res) => Array.from({ length: n }, (_, i) => [r * Math.cos(from + sweep * i / n), r * Math.sin(from + sweep * i / n)]);
    let outline = circle(R);
    if (a > 0) {
      const b = Math.atan(a / R), from = Math.PI / 2 + 2 * b, sweep = 2 * Math.PI - 4 * b, n = Math.max(8, Math.ceil(res * sweep / (2 * Math.PI)));
      outline = [[a, R], [-a, R], ...Array.from({ length: n + 1 }, (_, i) => [R * Math.cos(from + sweep * i / n), R * Math.sin(from + sweep * i / n)])];
    }
    const z0 = f.bottom > 0 ? f.bottom : -E3;
    m = T(extr(poly([outline]), 0, f.height).subtract(extr(poly([circle(R - f.wall)]), z0, f.height + E3)));
  }
  if (f.gripOn === true) {
    const g = notchGeometry(f), w = f.gripW / 2, low = f.height - f.gripD, r = g.r, n = Math.max(4, Math.round(res / 4));
    // the outline in (u, height), counter-clockwise: two round bottom corners, straight up past the top
    const pts = [[w, f.height + E3], [-w, f.height + E3]];
    for (const [cx, a0] of [[-w + r, Math.PI], [w - r, 1.5 * Math.PI]]) {
      for (let i = 0; i <= n; i++) { const a = a0 + (Math.PI / 2) * i / n, p = [cx + r * Math.cos(a), low + r + r * Math.sin(a)], q = pts[pts.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9) pts.push(p); }
    }
    const at = wallFace(f, f.gripWall).at, from = isRound(f) ? 0 : at - f.wall - E3, to = at + E3;
    // drawn in (u, height), pushed along +z, stood up (height = z), then set on the front wall (outward = -y) and turned to its wall
    const prism = T(T(T(poly([pts]).extrude(to - from)).rotate([90, 0, 0])).translate([0, -from, 0]));
    m = T(m.subtract(T(prism.rotate([0, 0, BOX_WALL_TURN[f.gripWall]]))));
  }
  if (f.labelOn === true) {
    const g = labelGeometry(f), at = g.at, z0 = g.z0, z1 = z0 + g.h, x = g.w / 2;
    let frame = box(-x, -at - g.d, z0, x, -at + E3, z1);
    frame = T(frame.subtract(box(-g.cw / 2, -at - g.cd, z0 + LABEL_SIDE, g.cw / 2, -at + 2 * E3, z1 + E3)));
    frame = T(frame.subtract(box(-g.ww / 2, -at - g.d - E3, z0 + LABEL_SIDE + LABEL_LIP, g.ww / 2, -at - g.cd + E3, z1 + E3)));
    m = T(m.add(T(frame.rotate([0, 0, BOX_WALL_TURN[f.labelWall]]))));
  }
  return m;
}
