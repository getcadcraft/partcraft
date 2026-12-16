/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: identifiers and numbers only; the words are in hardware.js callers. */
/**
 * fanplate.js — 0.15 MW.646: three kinds of Printed hardware (DOM-free): a fan mount cut into a face, a fan blank (the space a fan takes) and a monitor
 * plate. The solids are built in fanplate-mesh.js. Every length is in millimetres.
 *
 *   hardware { kind: 'fanmount', op: 'cut', frame (FAN_SIZES), fanPitch (0 = the table), holeD (0 = the table), openD (0 = the table),
 *              grille: 'round' | 'rings' | 'bars' | 'hex', rib (width of the grille's and guard's bars), air (open gap of rings and bars),
 *              cell (hex cells, across flats), guard (finger guard bars across the middle, 0..6), depth (cut depth, 0 = the wall under the face),
 *              wall (the least material between a screw hole and the opening) }
 *            { kind: 'fanblank', op: 'new' | 'add', frame, height (the fan's depth), fanPitch, holeD, openD }
 *            { kind: 'monitorplate', op: 'new' | 'add', length, width, thick, radius (corners), holeD (0 = 4.5), squares: '75' | '100' | 'both', wall }
 */

/** The usual sizes of square cooling fans by frame size (mm): screw spacing (centre to centre along a side), screw clearance hole, air opening. */
export const FAN_FRAMES = Object.freeze({
  40: { spacing: 32, hole: 3.4, open: 37 },
  50: { spacing: 40, hole: 4.3, open: 47 },
  60: { spacing: 50, hole: 4.3, open: 57 },
  70: { spacing: 60, hole: 4.3, open: 67 },
  80: { spacing: 71.5, hole: 4.3, open: 76 },
  92: { spacing: 82.5, hole: 4.3, open: 87 },
  120: { spacing: 105, hole: 4.3, open: 115 },
  140: { spacing: 124.5, hole: 4.3, open: 134 },
});
export const FAN_SIZES = Object.keys(FAN_FRAMES).map(Number);
export const FAN_GRILLES = ['round', 'rings', 'bars', 'hex'];
export const PLATE_SQUARES = ['75', '100', 'both'];
export const FANPLATE_KINDS = ['fanmount', 'fanblank', 'monitorplate'];
export const MONITOR_HOLE = 4.5;   // clearance for an M4 screw
export const GUARD_MAX = 6;

/** The starting values of the three kinds where they differ from the shared ones. */
export const FANPLATE_DEFAULTS = {
  fanmount: { op: 'cut', frame: 80, fanPitch: 0, holeD: 0, openD: 0, grille: 'round', rib: 1.6, air: 5, cell: 8, guard: 0, depth: 0 },
  fanblank: { op: 'new', frame: 80, fanPitch: 0, holeD: 0, openD: 0, height: 25 },
  monitorplate: { op: 'new', length: 120, width: 120, thick: 5, radius: 5, holeD: MONITOR_HOLE, squares: 'both' },
};
export const FANPLATE_FIELDS = {
  fanmount: ['fanPitch', 'holeD', 'openD', 'rib', 'air', 'cell', 'guard', 'depth', 'wall'],
  fanblank: ['height', 'fanPitch', 'holeD', 'openD'],
  monitorplate: ['length', 'width', 'thick', 'radius', 'holeD', 'wall'],
};

/** Whether Properties lists a fan mount field now: bar width only with bars to draw, the gap only for rings and bars, the cell only for hex. */
export function fanplateShows(f, k) {
  if (f.kind !== 'fanmount') return true;
  if (k === 'rib') return f.grille !== 'round' || f.guard > 0;
  if (k === 'air') return f.grille === 'rings' || f.grille === 'bars';
  if (k === 'cell') return f.grille === 'hex';
  return true;
}

const R6 = (v) => +Number(v).toPrecision(6);

/** A fan's sizes (mm): the table's, or the typed spacing, hole and opening. null for a frame size the table does not have. */
export function fanSizes(f) {
  const row = FAN_FRAMES[f.frame];
  if (!row) return null;
  return { size: f.frame, spacing: f.fanPitch > 0 ? f.fanPitch : row.spacing, hole: f.holeD > 0 ? f.holeD : row.hole, open: f.openD > 0 ? f.openD : row.open };
}
export const fanHoles = (s) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * s / 2, b * s / 2]);

/** The fan blank's own shape numbers: the frame's corner radius (about the screw holes), the hub disc and the depth of the ring recess round it. */
export function fanblankGeometry(f) {
  const s = fanSizes(f);
  return { ...s, corner: Math.max(0, (s.size - s.spacing) / 2), hub: 0.4 * s.size, recess: Math.min(5, f.height / 2) };
}

/** The closed-form volume of the fan blank (mm³). 64-bit. */
export function fanblankFacts(f) {
  const g = fanblankGeometry(f);
  const volume = (g.size * g.size - (4 - Math.PI) * g.corner * g.corner) * f.height - Math.PI * g.hole * g.hole * f.height - Math.PI / 4 * (g.open * g.open - g.hub * g.hub) * g.recess;
  return { ...g, volume };
}

export const plateHole = (f) => (f.holeD > 0 ? f.holeD : MONITOR_HOLE);
/** The squares (side, mm) a monitor plate is drilled for. */
export const plateSquares = (f) => (f.squares === 'both' ? [75, 100] : [Number(f.squares)]);
/** The hole centres, the smaller square first. */
export const plateHoles = (f) => plateSquares(f).flatMap((s) => fanHoles(s));

/** The plate's closed-form volume (mm³). 64-bit. */
export function monitorFacts(f) {
  const holes = plateHoles(f), d = plateHole(f);
  return { holes, hole: d, volume: (f.length * f.width - (4 - Math.PI) * f.radius * f.radius - holes.length * Math.PI / 4 * d * d) * f.thick };
}

/** [message key, values] when the sizes cannot be made, else null. */
export function fanplateProblem(f, pos, nn) {
  if (f.kind === 'monitorplate') return plateProblem(f, pos, nn);
  if (!FAN_FRAMES[f.frame]) return ['hardware.err.fan_frame'];
  if (!(nn(f.fanPitch) && nn(f.holeD) && nn(f.openD))) return ['hardware.err.positive'];
  const s = fanSizes(f);
  if (s.spacing + s.hole > s.size + 1e-9) return ['hardware.err.fan_spacing_wide', { max: R6(Math.max(s.size - s.hole, 0)), size: s.size }];
  if (s.spacing < s.hole + f.wall - 1e-9) return ['hardware.err.fan_spacing_small', { min: R6(s.hole + f.wall) }];
  if (s.open > s.size + 1e-9) return ['hardware.err.fan_open_big', { max: s.size }];
  const room = 2 * (s.spacing * Math.SQRT1_2 - s.hole / 2 - f.wall);
  if (s.open > room + 1e-9) return ['hardware.err.fan_open_holes', { max: R6(Math.max(room, 0)) }];
  if (f.kind === 'fanblank') {
    if (f.op === 'cut') return ['hardware.err.blank_cut'];
    if (!pos(f.height)) return ['hardware.err.positive'];
    if (s.open < 0.4 * s.size + 2) return ['hardware.err.blank_open', { min: R6(0.4 * s.size + 2) }];
    return null;
  }
  if (f.op !== 'cut') return ['hardware.err.fan_cut'];
  if (!FAN_GRILLES.includes(f.grille)) return ['hardware.err.kind'];
  if (!(pos(f.rib) && pos(f.air) && pos(f.cell) && nn(f.depth))) return ['hardware.err.positive'];
  if (!(Number.isInteger(f.guard) && f.guard >= 0 && f.guard <= GUARD_MAX)) return ['hardware.err.fan_guard', { max: GUARD_MAX }];
  return null;
}

function plateProblem(f, pos, nn) {
  if (!PLATE_SQUARES.includes(f.squares)) return ['hardware.err.kind'];
  if (f.op === 'cut') return ['hardware.err.plate_cut'];
  if (!(pos(f.length) && pos(f.width) && pos(f.thick) && nn(f.radius) && nn(f.holeD))) return ['hardware.err.positive'];
  const d = plateHole(f);
  const max = Math.min(f.length, f.width) / 2;
  if (f.radius > max + 1e-9) return ['hardware.err.plate_radius', { max: R6(max) }];
  for (const s of plateSquares(f)) {
    const need = s + d + 2 * f.wall;
    if (need > Math.min(f.length, f.width) + 1e-9) return ['hardware.err.plate_room', { square: s, need: R6(need) }];
    const cx = f.length / 2 - f.radius, cy = f.width / 2 - f.radius, h = s / 2;
    if (h > cx && h > cy && Math.hypot(h - cx, h - cy) + d / 2 + f.wall > f.radius + 1e-9) return ['hardware.err.plate_corner', { square: s }];
  }
  if (f.squares === 'both' && d + f.wall > 12.5 * Math.SQRT2 + 1e-9) return ['hardware.err.plate_hole_big', { max: R6(Math.max(12.5 * Math.SQRT2 - f.wall, 0)) }];
  return null;
}
