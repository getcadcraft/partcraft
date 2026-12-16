/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys and identifiers only. */
/**
 * seatpad.js — 0.14 MW.525: the Seating pad kind of Printed hardware (DOM-free): a flat place on a curved or sloped wall, made in one step.
 *
 *   hardware { kind: 'seatpad', wallAt: [x, y, z] (world: the picked point), wallDir: [x, y, z] (world, unit: the wall's outward direction there),
 *              shape 'round' | 'rect', size (diameter) or length × width, height (the flat top above the picked point, Add), draft (° on the sides, Add),
 *              fillet (foot radius where a round pad meets the wall, Add), holeMode 'none' | 'typed', hole, depth (0 = through the pad), wall (least wall
 *              round the hole), sink (depth of a Cut seat below the picked point), op 'add' | 'cut', angle (° about the pad's axis),
 *              facing 'face' (square to the wall at the point) | 'plane' (along a base plane's normal: facePlane) | 'axis' (along a world axis: faceAxis) }
 *
 * The pad is found again on every rebuild: a line through `wallAt` along `wallDir` meets the wall as it is now, so a changed diameter still carries the pad.
 * The flat top lies `height` above that point along the facing; the column runs from the top down past the lowest wall point under the footprint by OVERLAP
 * (the part keeps one solid, no coincident faces). Rays are cast along the facing at a grid of points under the footprint; where one finds no wall the
 * footprint is partly off the wall and the build is refused, and so when the top is not above the highest wall point under it.
 */
export const SEAT_SHAPES = ['round', 'rect'];
export const SEAT_FACINGS = ['face', 'plane', 'axis'];
export const SEAT_PLANES = ['front', 'top', 'right'];
export const SEAT_AXES = ['x', 'y', 'z'];
export const SEAT_OVERLAP = 0.4;   // mm the column runs into the wall beyond its lowest point under the footprint
export const SEAT_DRAFT_MAX = 30;

/**
 * 0.15 MW.649: stick-on rubber bumpers by size (the usual nominal sizes sold; measure yours): key → [shape, diameter or side mm, height mm].
 *   hardware seatpad + bumper (a key), proud (mm the foot stands above the wall, default 1), printedPad (New piece: the foot as its own body)
 * With a bumper the seat is a sunk (Cut) seat: width = the bumper + SEAT_PLAY each side, depth = height − proud.
 */
export const BUMPERS = {
  'r6.4x2': ['round', 6.4, 2], 'r8x2.5': ['round', 8, 2.5], 'r10x3': ['round', 10, 3], 'r11.1x5': ['round', 11.1, 5], 'r12.7x3.5': ['round', 12.7, 3.5],
  'r12.7x6': ['round', 12.7, 6], 'r16x8': ['round', 16, 8], 'r19x4': ['round', 19, 4], 'r22x10': ['round', 22, 10],
  's10x3': ['square', 10, 3], 's12.7x6': ['square', 12.7, 6], 's20.5x7.5': ['square', 20.5, 7.5],
};
export const SEAT_PLAY = 0.2, SEAT_PROUD = 1, FOOT_GAP = 5;
export const SEAT_FLOOR = 0.4;   // the least wall left under a bumper seat
export const usesBumper = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'seatpad' && !!f.bumper);
/** The pad as it is built: with a bumper, its seat's sizes replace the typed ones. */
export function seatEffective(f) {
  const b = BUMPERS[f.bumper];
  if (!b) return f;
  const [shape, d, h] = b, wide = +(d + 2 * SEAT_PLAY).toPrecision(12);
  return { ...f, op: 'cut', shape: shape === 'square' ? 'rect' : 'round', size: wide, length: wide, width: wide, sink: +(h - (f.proud ?? SEAT_PROUD)).toPrecision(12), holeMode: 'none' };
}
/** What the bumper asks for: { shape, d, h, proud, wide, depth }, or null. */
export function bumperFacts(f) {
  const b = BUMPERS[f.bumper];
  if (!b) return null;
  const e = seatEffective(f);
  return { shape: b[0], d: b[1], h: b[2], proud: f.proud ?? SEAT_PROUD, wide: e.size, depth: e.sink };
}

const R6 = (v) => +Number(v).toPrecision(6);
const rad = (d) => d * Math.PI / 180;

/** Half-extent of the footprint at its top: [rx, ry] (round: the radius twice). */
export const seatHalf = (f) => (f.shape === 'rect' ? [f.length / 2, f.width / 2] : [f.size / 2, f.size / 2]);
/** The footprint at the bottom of a column of depth `d` below the top: grown by the draft and the foot. → [rx, ry]. */
export function seatGrown(f, d) {
  const [rx, ry] = seatHalf(f), g = Math.tan(rad(f.op === 'cut' ? 0 : f.draft || 0)) * d, ft = f.op === 'cut' || f.shape !== 'round' ? 0 : (f.fillet || 0);
  return [rx + g + ft, ry + g + ft];
}
/** Whether Properties lists a seating pad field now. */
export function seatpadShows(f, k) {
  if (f.bumper) return false;   // 0.15 MW.649: the bumper gives the sizes
  const add = f.op !== 'cut';
  switch (k) {
    case 'size': return f.shape === 'round';
    case 'length': case 'width': return f.shape === 'rect';
    case 'height': case 'draft': return add;
    case 'fillet': return add && f.shape === 'round';
    case 'hole': return add && f.holeMode === 'typed';
    case 'depth': case 'wall': return add && f.holeMode === 'typed';
    case 'sink': return !add;
    default: return true;
  }
}

/** [message key, values] when the typed sizes cannot make the pad, else null (the wall itself is tested at build time). */
export function seatpadProblem(f, pos, nn) {
  if (f.bumper) {   // 0.15 MW.649
    const b = BUMPERS[f.bumper];
    if (!b) return ['hardware.err.kind'];
    const p = f.proud ?? SEAT_PROUD;
    if (!(Number.isFinite(p) && p > 0 && p < b[2])) return ['hardware.err.seat_proud', { h: R6(b[2]) }];
    f = seatEffective(f);
  }
  if (!SEAT_SHAPES.includes(f.shape) || !SEAT_FACINGS.includes(f.facing) || !(f.holeMode === 'none' || f.holeMode === 'typed')) return ['hardware.err.kind'];
  if (!(f.op === 'add' || f.op === 'cut')) return ['hardware.err.seat_op'];
  if (f.facing === 'plane' && !SEAT_PLANES.includes(f.facePlane)) return ['hardware.err.kind'];
  if (f.facing === 'axis' && !SEAT_AXES.includes(f.faceAxis)) return ['hardware.err.kind'];
  const okv = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x));
  if (!okv(f.wallAt) || !okv(f.wallDir) || !(Math.hypot(...f.wallDir) > 1e-9)) return ['hardware.err.seat_nopoint'];
  if (f.shape === 'round' ? !pos(f.size) : !(pos(f.length) && pos(f.width))) return ['hardware.err.positive'];
  if (f.op === 'cut') return pos(f.sink) ? null : ['hardware.err.seat_sink'];
  if (!(pos(f.height) && nn(f.fillet) && nn(f.depth))) return ['hardware.err.positive'];
  if (!(Number.isFinite(f.draft) && f.draft >= 0 && f.draft <= SEAT_DRAFT_MAX)) return ['hardware.err.seat_draft', { max: SEAT_DRAFT_MAX }];
  if (f.fillet > 0 && f.shape !== 'round') return ['hardware.err.seat_foot_round'];
  if (f.holeMode === 'typed') {
    if (!pos(f.hole)) return ['hardware.err.positive'];
    const room = Math.min(...seatHalf(f)) * 2 - 2 * f.wall;
    if (f.hole > room + 1e-9) return ['hardware.err.hole_wide', { hole: R6(f.hole), max: R6(Math.max(room, 0)), wall: R6(f.wall) }];
  }
  return null;
}

/** What a seating pad adds: its read-out in the panel. */
export function seatpadFacts(f) {
  const [rx, ry] = seatHalf(f);
  const area = f.shape === 'round' ? Math.PI * rx * rx : 4 * rx * ry;
  return { top: area, topSize: f.shape === 'round' ? f.size : null };
}

// ---- rays against a triangle mesh (positions P, indices I) -----------------------------------------------------------------------------
/**
 * Where the line o + t d meets the mesh: [{ t, n, up }] (n the triangle's unit normal; up = its normal looks the way d points, i.e. dot(n, d) > 0).
 * Moller–Trumbore, both sides.
 */
export function lineHits(P, I, o, d) {
  const out = [];
  for (let k = 0; k < I.length; k += 3) {
    const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
    const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-14) continue;
    const tx = o[0] - P[a], ty = o[1] - P[a + 1], tz = o[2] - P[a + 2];
    const u = (tx * px + ty * py + tz * pz) / det;
    if (u < -1e-9 || u > 1 + 1e-9) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v < -1e-9 || u + v > 1 + 1e-9) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) / det;
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    out.push({ t, n: [nx, ny, nz], up: nx * d[0] + ny * d[1] + nz * d[2] > 0 });
  }
  return out.sort((x, y) => x.t - y.t);
}

/** Sample points (u, v) under a footprint of half-extents [rx, ry]: the centre, and rings (round) or a grid (rectangle) out to the very edge. */
export function seatSamples(shape, rx, ry) {
  const pts = [[0, 0]];
  if (shape === 'round') {
    for (const k of [0.5, 1]) for (let i = 0; i < 16; i++) { const a = 2 * Math.PI * i / 16; pts.push([k * rx * Math.cos(a), k * ry * Math.sin(a)]); }
  } else {
    for (const iu of [-1, -0.5, 0, 0.5, 1]) for (const iv of [-1, -0.5, 0, 0.5, 1]) if (iu || iv) pts.push([iu * rx, iv * ry]);
  }
  return pts;
}
