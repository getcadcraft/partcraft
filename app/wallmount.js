/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys and identifiers only. */
/**
 * wallmount.js — 0.15 MW.645: the Printed hardware kinds that hang a part or tie to it (DOM-free): keyhole slot, French cleat, adhesive strip seat,
 * zip-tie slots / bridge, zip-tie anchor. The solids are built in wallmount-mesh.js. Every length is in millimetres. The starting sizes are our own,
 * not a standard, and nothing is claimed about the load a mount or a tie holds.
 *
 *   keyhole   (always Cut) screw ('M4'), keyD (entry diameter, 0 = the head 2 x screw + clearance), keyS (slot width, 0 = screw + clearance),
 *             travel (slot length, entry centre to slot end centre), lip (thickness of the face the head sits behind), pocket (depth behind the lip,
 *             0 = 0.6 x screw), clearance, wall (least skin left behind the pocket). The slot runs toward +v of the plane at angle 0.
 *   cleat     (Add / New) side 'both' | 'wall' | 'part', length, height (at the long face), thick, bevel (30..60 ° between the slope and the mounting
 *             face), screw, holes (countersunk, wall strip), gap, wall. Both strips lie flat on their backs with the same section, as they print.
 *   adhesive  (always Cut) length, width, depth, wall (least skin left under the recess)
 *   zipslot   zipStyle 'slots' (always Cut: two slots through the wall) | 'bridge' (Add / New: an arch standing on the face); tieW, tieT, clearance,
 *             spacing (slot centres), length (bridge, along the tie), wall. The tie runs along u at angle 0.
 *   zipanchor (Add / New) tieW, tieT, clearance, length (along the tie), wall (floor, sides and roof round the tunnel)
 *
 * 0.15 MW.794: boardpegs (Add / New), pegStyle 'pegs' | 'wire'. +v of the plane (angle 0) is up; on an upright face that is the world's up.
 *   'pegs' (a board of round holes): holeD, spacing (hole centres, both ways), boardT, clearance (fit, off the peg diameter), columns (1..6), tipH (rise of
 *             the tip's end above the peg's axis), lower (the straight peg one spacing below). The upper pegs' axes are on the line v = 0, centred on u = 0.
 *             lock (0.16, written only when ticked, with lockCatch, lockT, allow): a springy tongue in the hole one spacing above each upper peg, see lockGeometry.
 *             places (0.16 MW.1576, absent = the shape above) with rows (1..4): one letter a place, rows x columns, row by row from the top, left to right AS
 *             SEEN FROM THE FRONT of the part ('h' hook, 'p' straight peg, '-' nothing), see placesOf. Pegs and slot tongues both.
 *   'wire' (a grid of round wire): wireD, spacing, clearance, width (of the hook), wall (round the slot), lower (a rest on the next wire down).
 *             The wire runs along u through (v = 0); the slot is open downward.
 * 0.15 MW.805: boardjoiner (New only), joinStyle 'plate' | 'clip': a part of its own that holds two perforated boards side by side. +u of the plane runs
 * across the seam between the boards.
 *   'plate' (behind the seam): holeD, spacing (rows apart), boardT, clearance (fit, off the peg diameter), holeEdge (from each board's edge to the centre of its
 *             first column of holes), seam (gap left between the boards), rows (1..6 pairs of pegs), thick (plate), wall (plate margin round the pegs).
 *             The two columns of pegs are 2 x holeEdge + seam apart; a peg is 0.8 x boardT long, so it stays behind the board's front.
 *   'clip' (over an outer edge of both boards): boardT, clearance (the whole fit, not per side), reach (channel depth), length (across the seam), wall.
 *             The channel's inside width is boardT + clearance.
 * 0.15: boardpanel (New only): a perforated wall board of its own; its sizes and rules are in boardpanel.js.
 * 0.16: slotback (always Cut): a grid of keyhole-shaped slots on the back of a part, for wall pegs of our own. columns, rows (1..12), spacing (both ways), and the
 *   peg it is made for: headD (head diameter), neckD (neck diameter), lip, pocket, clearance; travel and wall as the keyhole. Entry = headD + clearance, slot =
 *   neckD + clearance. The grid's footprint is centred on the point; the slots run toward +v at angle 0.
 * 0.16: wallpeg (Add / New): the peg for those slots: a round base (baseD, baseT), a neck neckD long lip + clearance, a head headD high pocket - clearance, and a
 *   countersunk screw hole down the middle. count (1..12) along u at `spacing`; strip: they stand on one bar. It prints standing on its base.
 *
 * The upper peg goes straight out through the board (boardT + clearance) and then bends up on a circle. With g = hole - peg (= the fit) and a board T thick,
 * an arc whose inner radius is Ri turns through the hole when Ri >= T²/(8g) + g/2 (the sagitta of the board's thickness must fit the play). We bend at
 * exactly that radius, so the largest rise is a quarter turn: tipH <= R = d/2 + T²/(8g) + g/2.
 */
import { boardPlan, boardSides } from './boardpanel.js';
import { has, lazyStrings } from './i18n.js';
import { SLOTPEG_FIELDS, SLOTPEG_NUMBERS, SLOTPEG_DEFAULTS, slotPegProblem, slotPegShows } from './slotpeg.js';   // 0.16 MW.1591
export const WALLMOUNT_KINDS = ['keyhole', 'cleat', 'adhesive', 'zipslot', 'zipanchor', 'boardpegs', 'boardjoiner', 'boardpanel', 'slotback', 'wallpeg', 'slotpeg'];
/** 0.16: the most columns or rows of slots, and the most pegs in a row. */
export const SLOT_MAX = 12;
export const CLEAT_SIDES = ['both', 'wall', 'part'];
export const ZIP_STYLES = ['slots', 'bridge'];
export const BEVEL_MIN = 30, BEVEL_MAX = 60;
export const PEG_STYLES = ['pegs', 'wire', 'slots'];   // 0.15 MW.794
/** Our own least sizes (mm): the thinnest peg we make, and the thinnest wall round a wire slot. Printability, not strength. */
export const PEG_MIN_D = 2, WIRE_MIN_WALL = 0.8, PEG_MAX_COLUMNS = 6;
export const JOIN_FOR = ['round', 'slots'];   // 0.16 MW.1066: Made for; 'slots' is written (as joinFor) only when chosen
export const JOIN_STYLES = ['plate', 'clip'];   // 0.15 MW.805
/** Our own least plate and channel wall (mm), the most rows of pegs, and the share of the board's thickness a joiner peg is long. */
export const JOIN_MIN_WALL = 0.8, JOIN_MAX_ROWS = 6, JOIN_PEG_SHARE = 0.8;
/** 0.16 MW.1066: the values a slot plate takes when Made for: Slots is chosen. holeEdge is half the slot spacing, so the grid carries on over a closed seam. Our own sizes: measure your boards. */
export const JOIN_SLOT_DEFAULTS = { joinFor: 'slots', slotW: 5, slotH: 15, spacing: 40, spacingUp: 40, holeEdge: 20 };
export const JOIN_LEAD_IN = 0.6;   // mm, the chamfer at a tongue's tip
export const WALLMOUNT_FIELDS = {
  keyhole: ['keyD', 'keyS', 'travel', 'lip', 'pocket', 'clearance', 'wall'],
  cleat: ['length', 'height', 'thick', 'bevel', 'holes', 'gap', 'wall'],
  adhesive: ['length', 'width', 'depth', 'wall'],
  zipslot: ['tieW', 'tieT', 'clearance', 'spacing', 'length', 'wall'],
  zipanchor: ['tieW', 'tieT', 'clearance', 'length', 'wall'],
  boardpegs: ['holeD', 'wireD', 'slotW', 'slotH', 'tongueT', 'tongueW', 'spacing', 'spacingUp', 'boardT', 'clearance', 'columns', 'tipH', 'lockCatch', 'lockT', 'allow', 'turnL', 'width', 'wall'],
  boardjoiner: ['holeD', 'slotW', 'slotH', 'spacing', 'spacingUp', 'boardT', 'clearance', 'holeEdge', 'seam', 'rows', 'thick', 'reach', 'length', 'wall'],   // 0.15 MW.805; slotW, slotH, spacingUp are shown only for joinFor: 'slots' (0.16 MW.1066)
  boardpanel: ['width', 'height', 'boardT', 'holeD', 'slotW', 'slotH', 'spacing', 'spacingUp', 'wall', 'margin', 'radius', 'hole', 'screwSpacing', 'bossD', 'standoff', 'bedW', 'bedD'],
  slotback: ['columns', 'rows', 'spacing', 'headD', 'neckD', 'lip', 'pocket', 'clearance', 'travel', 'wall'],   // 0.16: the pair's numbers first, as on the peg
  wallpeg: ['count', 'spacing', 'headD', 'neckD', 'lip', 'pocket', 'clearance', 'baseD', 'baseT', 'wall'],
  slotpeg: SLOTPEG_FIELDS,   // 0.16 MW.1591
};
/** The number fields only these kinds have (the file reader checks them). */
export const WALLMOUNT_NUMBERS = ['keyD', 'keyS', 'travel', 'lip', 'pocket', 'bevel', 'tieW', 'tieT', 'spacing', 'boardT', 'wireD', 'holeEdge', 'seam', 'margin', 'screwSpacing', 'bossD', 'standoff', 'bedW', 'bedD', 'slotW', 'slotH', 'spacingUp', 'tongueT', 'tongueW', 'turnL', 'headD', 'neckD', 'baseD', ...SLOTPEG_NUMBERS];
/** 0.15: the values a board takes when slots are chosen and the pegs when Made for: Slots is (written only then). Our own starting sizes: measure your board. */
export const SLOT_BOARD_DEFAULTS = { slotW: 5, slotH: 15, spacing: 40, spacingUp: 40 };
export const TONGUE_DEFAULTS = { slotW: 5, slotH: 15, tongueT: 4.6, tongueW: 8, turnL: 6, turnDir: 'down', spacing: 40, spacingUp: 40 };
export const TURN_DIRS = ['down', 'up'];
/** 0.16: what ticking Lock tongue writes (round-hole pegs only). `allow` starts as the snap clip's: 0 = no allowed strain typed. Our own sizes. */
export const LOCK_DEFAULTS = { lock: true, lockCatch: 0.6, lockT: 1.6, allow: 0 };
export const PEG_MAX_ROWS = 4;
/** English for the grid of places; a language file's own entry for a key always wins. Call before the first of these keys is read. */
export const PEG_PLACE_EN = {
  'hardware.ui.pegrows': 'Rows',
  'hardware.ui.pegplaces_front': 'Seen from the front',
  'hardware.ui.pegplaces_hint': 'Click a place: hook, peg, nothing. Arrow keys move, Space steps.',
  'hardware.ui.pegplaces_name': 'row {row}, column {col}: {kind}',
  'hardware.ui.pegplace.h': 'hook',
  'hardware.ui.pegplace.p': 'peg',
  'hardware.ui.pegplace.none': 'nothing',
  'hardware.ui.pegplaces_group': 'Places of the pegs',
  'hardware.err.peg_no_hook': 'At least one hook is needed: with none, nothing holds the part on the board. Click a place to set it to a hook.',
  'hardware.err.peg_hooks_clash': 'The hooks in column {col}, rows {a} and {b}, would meet: a bent end takes {need} mm and the rows are {have} mm apart. Make one of them a peg or nothing, or make the tip shorter.',
  'hardware.err.peg_rows_short': 'This face is too short for row {row} of the places: they need {need} mm of height. Move the point up, or set that row to nothing.',
  'hardware.ui.facts.hooks_at': 'Hooks, mm from the point (across, up): {list}.',
  'hardware.ui.facts.pegs_at': 'Straight pegs, mm from the point (across, up): {list}. Each is {len} mm long.',
  'hardware.ui.facts.lock_count': 'Lock tongues made: {n}.',
  'hardware.ui.facts.lock_at_places': 'Lock tongues, each one spacing above its hook, mm from the point (across, up): {list}. Each is {t} mm thick, {w} mm wide and {len} mm long.',
  'hardware.ui.facts.hook_rows': 'Hooks stand in more than one row. How the part gets onto the board then has not been worked out: print one and try it.',
};
export function pegPlaceStrings() {
  const strings = lazyStrings();
  for (const [k, v] of Object.entries(PEG_PLACE_EN)) if (!has(k)) strings[k] = v;
}
export const PLACE_KINDS = ['h', 'p', '-'];   // hook (bent), straight peg, nothing
/** Cut or pad a place string read as `wasColumns` wide to rows x columns. A new column takes its row's first place; a new row is all pegs (the top one hooks). */
export function tidyPlaces(places, rows, columns, wasColumns = columns) {
  const s = typeof places === 'string' ? places : '';
  let out = '';
  for (let r = 0; r < rows; r++) {
    const first = s[r * wasColumns];
    const def = PLACE_KINDS.includes(first) ? first : r === 0 ? 'h' : 'p';
    for (let c = 0; c < columns; c++) {
      const ch = c < wasColumns ? s[r * wasColumns + c] : undefined;
      out += PLACE_KINDS.includes(ch) ? ch : def;
    }
  }
  return out;
}
/**
 * 0.16 MW.1576: the grid of places { rows, columns, places } for the old shape (`lower` alone) and the new one (`rows`, `places`). The stored string is `rows`
 * rows of whatever width it was written at, so a change of Columns keeps the choices of the columns that stay.
 */
export function placesOf(f) {
  const columns = Number.isInteger(f.columns) && f.columns >= 1 ? Math.min(f.columns, PEG_MAX_COLUMNS) : 0;
  const byLower = f.lower ? 2 : 1;
  if (typeof f.places !== 'string') return { rows: byLower, columns, places: tidyPlaces('', byLower, columns, 0) };   // the old shape (every hardware step has a `rows` of 1; it is not ours until `places` is written)
  const len = f.places.length, whole = (w, max) => Number.isInteger(w) && w >= 1 && w <= max;
  let rows = Number.isFinite(f.rows) ? Math.max(1, Math.min(PEG_MAX_ROWS, Math.round(f.rows))) : byLower;
  if (!whole(len / rows, PEG_MAX_COLUMNS) && columns && whole(len / columns, PEG_MAX_ROWS)) rows = len / columns;
  const was = whole(len / rows, PEG_MAX_COLUMNS) ? len / rows : columns;
  return { rows, columns, places: tidyPlaces(f.places, rows, columns, was) };
}
/** The places that carry something: { row, col, kind, u, v } from the point; col 0 is the left as seen from the front, which is +u (the right on the back). */
export function pegPlaceList(f, step) {
  const g = placesOf(f), out = [];
  for (let row = 0; row < g.rows; row++) for (let col = 0; col < g.columns; col++) {
    const kind = g.places[row * g.columns + col];
    if (kind !== '-') out.push({ row, col, kind, u: ((g.columns - 1) / 2 - col) * f.spacing, v: row ? -row * step : 0 });
  }
  return out;
}
/** The lists the mesh and the read-outs take: hooks and straight pegs (row by row, u ascending), the old `upper` (top-row hooks) and `lowerAt` (pegs below the top row). */
function placeLists(f, step) {
  const list = pegPlaceList(f, step).sort((a, b) => a.row - b.row || a.u - b.u), at = (q) => [q.u, q.v];
  return { places: list, hooks: list.filter((q) => q.kind === 'h').map(at), pegs: list.filter((q) => q.kind === 'p').map(at),
    upper: list.filter((q) => q.row === 0 && q.kind === 'h').map(at), lowerAt: list.filter((q) => q.row > 0 && q.kind === 'p').map(at) };
}
/** A hook's bent end reaching into another hook of the same column (`reach` from its own axis, `half` the other's half thickness): the refusal, or null. */
function hookClash(f, list, step, reach, half) {
  const hooks = list.filter((q) => q.kind === 'h');
  for (const a of hooks) for (const b of hooks) {
    if (a.col !== b.col || !(b.row > a.row)) continue;
    const have = (b.row - a.row) * step;
    if (reach + half >= have - 1e-9) return ['hardware.err.peg_hooks_clash', { col: a.col + 1, a: a.row + 1, b: b.row + 1, need: R6(+(reach + half).toFixed(2)), have: R6(have) }];
  }
  return null;
}
export const pegLocked = (f) => f.kind === 'boardpegs' && f.pegStyle === 'pegs' && f.lock === true;
export const WALLMOUNT_DEFAULTS = {
  keyhole: { op: 'cut', screw: 'M4', keyD: 0, keyS: 0, travel: 10, lip: 1, pocket: 0, clearance: 0.4, wall: 0.6 },
  cleat: { op: 'new', side: 'both', length: 100, height: 25, thick: 6, bevel: 45, screw: 'M4', holes: 2, gap: 8, wall: 1.2 },
  adhesive: { op: 'cut', length: 40, width: 20, depth: 0.8, wall: 1.2 },
  zipslot: { op: 'cut', zipStyle: 'slots', tieW: 3.6, tieT: 1.2, clearance: 0.4, spacing: 6, length: 6, wall: 1.2 },
  zipanchor: { op: 'add', tieW: 3.6, tieT: 1.2, clearance: 0.4, length: 8, wall: 1.2 },
  boardpegs: { op: 'add', pegStyle: 'pegs', holeD: 6.35, spacing: 25.4, boardT: 5, clearance: 0.35, columns: 2, tipH: 4, lower: true, wireD: 4, width: 10, wall: 1.6 },
  boardjoiner: { op: 'new', joinStyle: 'plate', holeD: 6.35, spacing: 25.4, boardT: 5, clearance: 0.35, holeEdge: 12.7, seam: 0, rows: 2, thick: 3, reach: 12, length: 40, wall: 2.4 },
  boardpanel: { op: 'new', width: 200, height: 150, boardT: 5, holeD: 6.35, spacing: 25.4, margin: 8, radius: 3, screwHoles: false, holeMode: 'clear', screw: 'M4', hole: 4.5, holeShape: 'countersunk', screwSpacing: 0, bossD: 0, standoff: 10, bedW: 0, bedD: 0 },
  slotback: { op: 'cut', columns: 2, rows: 1, spacing: 25, headD: 10, neckD: 6, lip: 1.6, pocket: 3, clearance: 0.4, travel: 10, wall: 0.8 },
  wallpeg: { op: 'new', count: 1, strip: false, spacing: 25, headD: 10, neckD: 6, lip: 1.6, pocket: 3, clearance: 0.4, baseD: 16, baseT: 3, screw: 'M3', wall: 0.8 },
  slotpeg: SLOTPEG_DEFAULTS,   // 0.16 MW.1591
};

/** The operations a wall-mount kind can have. */
export function wallmountOps(f) {
  if (f.kind === 'boardjoiner' || f.kind === 'boardpanel') return ['new'];   // 0.15 MW.805: a part of its own
  if (f.kind === 'keyhole' || f.kind === 'slotback' || f.kind === 'adhesive' || (f.kind === 'zipslot' && f.zipStyle !== 'bridge')) return ['cut'];
  return ['add', 'new'];
}
/** Whether Properties lists a wall-mount field now. */
export function wallmountShows(f, k) {
  if (f.kind === 'slotpeg') return slotPegShows(f, k);   // 0.16 MW.1591
  if (f.kind === 'boardpanel' && ['holeD', 'slotW', 'slotH', 'spacingUp', 'wall'].includes(k)) return f.boardHoles === 'slot' ? k !== 'holeD' : k === 'holeD';
  if (f.kind === 'boardpegs' && f.pegStyle === 'slots') return ['slotW', 'slotH', 'tongueT', 'tongueW', 'spacing', 'spacingUp', 'boardT', 'clearance', 'columns', 'turnL'].includes(k);
  if (f.kind === 'boardpanel') return k === 'hole' ? f.screwHoles === true && f.holeMode === 'typed' : ['screwSpacing', 'bossD', 'standoff'].includes(k) ? f.screwHoles === true : WALLMOUNT_FIELDS.boardpanel.includes(k);
  if (f.kind === 'boardjoiner' && f.joinStyle !== 'clip' && f.joinFor === 'slots') return ['slotW', 'slotH', 'spacing', 'spacingUp', 'boardT', 'clearance', 'holeEdge', 'seam', 'rows', 'thick', 'wall'].includes(k);   // 0.16 MW.1066
  if (f.kind === 'boardjoiner') return (f.joinStyle === 'clip' ? ['boardT', 'clearance', 'reach', 'length', 'wall'] : ['holeD', 'spacing', 'boardT', 'clearance', 'holeEdge', 'seam', 'rows', 'thick', 'wall']).includes(k);   // 0.15 MW.805
  if (f.kind === 'boardpegs') return f.pegStyle === 'wire' ? ['wireD', 'spacing', 'clearance', 'width', 'wall'].includes(k) : ['holeD', 'spacing', 'boardT', 'clearance', 'columns', 'tipH', ...(pegLocked(f) ? ['lockCatch', 'lockT', 'allow'] : [])].includes(k);   // 0.15 MW.794
  if (f.kind === 'zipslot') return f.zipStyle === 'bridge' ? k !== 'spacing' : k !== 'length';
  if (f.kind === 'cleat') return k === 'holes' ? f.side !== 'part' : k === 'gap' ? f.side === 'both' : true;
  return true;
}

const R6 = (v) => +Number(v).toPrecision(6);

/** The keyhole's sizes (mm) for the screw: head, shank, entry, slot, travel, lip, pocket, total depth. */
export function keyholeGeometry(f, screws) {
  const s = screws[f.screw], d = s ? s.d : NaN, head = 2 * d;
  const entry = f.keyD > 0 ? f.keyD : head + f.clearance, slot = f.keyS > 0 ? f.keyS : d + f.clearance, pocket = f.pocket > 0 ? f.pocket : R6(0.6 * d);
  return { d, head, entry, slot, travel: f.travel, lip: f.lip, pocket, depth: f.lip + pocket };
}
/**
 * 0.16: the slot back's sizes (mm): one slot is the keyhole's shape, sized by the peg's head and neck in place of a screw. `at` = each entry's [u, v] from the point;
 * the whole grid's footprint (entry circle to the pocket's far end) is centred on it.
 */
export function slotGeometry(f) {
  const g = keyholeGeometry({ screw: 'peg', keyD: R6(f.headD + f.clearance), keyS: R6(f.neckD + f.clearance), travel: f.travel, lip: f.lip, pocket: f.pocket, clearance: f.clearance }, { peg: { d: f.neckD } });
  const nc = Number.isInteger(f.columns) && f.columns > 0 ? Math.min(f.columns, SLOT_MAX) : 0, nr = Number.isInteger(f.rows) && f.rows > 0 ? Math.min(f.rows, SLOT_MAX) : 0;
  const at = [];
  for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) at.push([(i - (nc - 1) / 2) * f.spacing, (j - (nr - 1) / 2) * f.spacing - f.travel / 2]);
  return { ...g, at, width: (nc - 1) * f.spacing + g.entry, height: (nr - 1) * f.spacing + g.travel + g.entry };
}
/** 0.16: the wall peg's sizes (mm): head, neck, their lengths, the whole height, the screw hole and its countersink, each peg's u. */
export function wallPegGeometry(f, screws) {
  const s = screws[f.screw], hole = s ? s.clear : NaN, sink = s ? 2 * s.d : NaN;
  const neckL = R6(f.lip + f.clearance), headH = R6(f.pocket - f.clearance), n = Number.isInteger(f.count) && f.count > 0 ? Math.min(f.count, SLOT_MAX) : 0;
  const at = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * f.spacing);
  return { head: f.headD, neck: f.neckD, headH, neckL, height: R6(f.baseT + neckL + headH), entry: R6(f.headD + f.clearance), slot: R6(f.neckD + f.clearance), hole, sink, sinkDepth: (sink - hole) / 2, at };
}
function slotbackProblem(f, pos, nn) {
  if (!(pos(f.spacing) && pos(f.headD) && pos(f.neckD) && pos(f.lip) && pos(f.pocket) && pos(f.travel) && nn(f.clearance))) return ['hardware.err.positive'];
  if (!(Number.isInteger(f.columns) && f.columns >= 1 && f.columns <= SLOT_MAX && Number.isInteger(f.rows) && f.rows >= 1 && f.rows <= SLOT_MAX)) return ['hardware.err.slot_count', { max: SLOT_MAX }];
  if (f.neckD + f.clearance > f.headD - 1 + 1e-9) return ['hardware.err.slot_neck', { max: R6(Math.max(0, f.headD - 1 - f.clearance)) }];
  const g = slotGeometry(f), min = (g.entry + g.slot) / 2;
  if (g.travel < min - 1e-9) return ['hardware.err.key_short', { min: R6(min) }];
  if (f.columns > 1 && f.spacing < g.entry + f.wall - 1e-9) return ['hardware.err.slot_close', { min: R6(g.entry + f.wall) }];
  if (f.rows > 1 && f.spacing < g.entry + g.travel + f.wall - 1e-9) return ['hardware.err.slot_close', { min: R6(g.entry + g.travel + f.wall) }];
  return null;
}
function wallpegProblem(f, pos, nn, screws) {
  if (typeof f.strip !== 'boolean' || !screws[f.screw]) return ['hardware.err.kind'];
  if (!(pos(f.spacing) && pos(f.headD) && pos(f.neckD) && pos(f.lip) && pos(f.pocket) && pos(f.baseD) && pos(f.baseT) && nn(f.clearance))) return ['hardware.err.positive'];
  if (!(Number.isInteger(f.count) && f.count >= 1 && f.count <= SLOT_MAX)) return ['hardware.err.wallpeg_count', { max: SLOT_MAX }];
  if (f.neckD + f.clearance > f.headD - 1 + 1e-9) return ['hardware.err.slot_neck', { max: R6(Math.max(0, f.headD - 1 - f.clearance)) }];
  const g = wallPegGeometry(f, screws);
  if (f.baseD < f.neckD - 1e-9) return ['hardware.err.wallpeg_base', { min: R6(f.neckD) }];
  if (f.neckD < g.hole + 2 * f.wall - 1e-9) return ['hardware.err.wallpeg_screw', { min: R6(g.hole + 2 * f.wall), screw: f.screw }];
  if (g.sink > f.headD - 2 * f.wall + 1e-9) return ['hardware.err.wallpeg_screw_head', { min: R6(g.sink + 2 * f.wall), screw: f.screw }];
  if (g.headH < g.sinkDepth + 0.4 - 1e-9) return ['hardware.err.wallpeg_head_low', { min: R6(g.sinkDepth + 0.4 + f.clearance), screw: f.screw }];
  const apart = f.strip ? f.headD : f.baseD;
  if (f.count > 1 && f.spacing <= apart + 1e-9) return ['hardware.err.wallpeg_close', { min: R6(apart) }];
  return null;
}
/** The cleat strip's section: `set` is how far the slope runs along the height; the short (back) face is height - set, the long face height. */
export function cleatGeometry(f, screws) {
  const set = f.thick / Math.tan(f.bevel * Math.PI / 180), s = screws[f.screw], d = s ? s.d : NaN;
  const hd = s ? s.clear : NaN, dk = 2 * d, depth = (dk - hd) / 2, back = f.height - set;
  const holesAt = Array.from({ length: f.holes > 0 ? f.holes : 0 }, (_, i) => -f.length / 2 + f.length * (i + 0.5) / f.holes);
  return { set, back, hd, dk, depth, holesAt, holeY: -f.height / 2 + back / 2 };
}
/** The zip-tie sizes: the opening the tie passes (width x height), the slot, the bridge and anchor outsides. */
export function zipGeometry(f) {
  const ow = f.tieW + f.clearance, oh = f.tieT + f.clearance;
  return { ow, oh, web: f.spacing - oh, bridgeW: ow + 2 * f.wall, bridgeH: oh + f.wall, anchorW: ow + 2 * f.wall, anchorH: oh + 2 * f.wall };
}

/**
 * 0.15 MW.794: the pegs' sizes (mm, degrees). `d` peg diameter, `radius` the bend (centre line) = the largest rise, `turn` the bend's angle, `straight` the
 * length before the bend, `reach` how far the tip gets behind the face, `lowerL` the lower peg, `upper` / `lowerAt` each peg's [u, v] from the point,
 * `tilt` the angle the part is held at while the tip goes in, `above` how high a part may reach above the upper pegs without touching the board then.
 */
export function pegGeometry(f) {
  const d = f.holeD - f.clearance, g = f.clearance, T = f.boardT, r = d / 2;
  const radius = g > 0 ? r + T * T / (8 * g) + g / 2 : Infinity;
  // with a lock tongue the part cannot be swung on (what stands above the pegs meets the board first): the tips rise no more than the fit, and it pushes straight on
  const tip = pegLocked(f) ? Math.min(f.tipH, g) : f.tipH;
  const turn = tip <= radius * (1 + 1e-9) ? Math.acos(Math.max(0, Math.min(1, 1 - tip / radius))) : NaN;
  const straight = T + g, reach = straight + (radius + r) * Math.sin(turn);
  // the part turns about a centre `radius` above the bend's start, over the middle of the board; the tip enters where the arc meets the front face
  const enter = turn + Math.asin(Math.min(1, T / 2 / radius));
  const above = radius + ((T + g) * Math.cos(enter) - T / 2) / Math.sin(enter);
  return { d, tip, radius, maxTip: radius, turn, straight, reach, lowerL: 0.8 * T, ...placeLists(f, f.spacing), tilt: enter * 180 / Math.PI, above };
}
/**
 * 0.16: the lock tongues of round-hole pegs (mm, percent). One flat cantilever per upper peg, in the hole one spacing above it, standing straight out of the face:
 * `t` thick (up), `w` wide, `length` free = board + fit + the catch's length. The catch is on the upper side at the tip, `c` high, 45° up and 45° down, its
 * high point `peak` from the face. `top` and `bottom` are the flat faces' heights from the hole's centre: the top sits half the fit under the hole's edge (lower
 * where the corners need it), so the catch passes that edge by `engage` with the pegs centred and by `hang` with the part hanging at its lowest (half the fit
 * down). `limit` is the most t + c that gets through the hole. The strain is the snap clip's formula for a beam of one thickness (factor 1):
 * 100 x 1.5 x t x c / L². `maxCatch` / `maxT` are the largest catch and thickness within `allow` (NaN: none, or none typed).
 */
export function lockGeometry(f) {
  const R = f.holeD / 2, g = f.clearance, t = f.lockT, c = f.lockCatch, T = f.boardT;
  const corner = R - g / 4;   // the corners keep a quarter of the fit inside the hole
  let top = R - g / 2, w = 2 * Math.sqrt(Math.max(0, corner * corner - top * top));
  if (w < PEG_MIN_D) { w = PEG_MIN_D; top = Math.min(top, Math.sqrt(Math.max(0, corner * corner - w * w / 4))); }
  const length = T + g + 2 * c, peak = T + g + c, bottom = top - t;
  const engage = c + top - R, hang = engage - g / 2;
  const limit = Math.min(f.holeD - g, top + Math.sqrt(Math.max(0, R * R - w * w / 4)));
  const strain = 100 * 1.5 * t * c / (length * length), allow = f.allow > 0 ? f.allow : 0, over = allow > 0 && strain > allow + 1e-9;
  let maxCatch = NaN, maxT = NaN;
  if (allow > 0) {
    // allow (a + 2c)² = 150 t c, with a = T + g: the smaller root is the largest catch below the worst one
    const a = T + g, B = 4 * allow * a - 150 * t, disc = B * B - 16 * allow * allow * a * a;
    if (disc >= 0) maxCatch = (-B - Math.sqrt(disc)) / (8 * allow);
    maxT = allow * length * length / (150 * c);
  }
  // one above each hook of the top row; a hook lower down takes one only where the place above it is empty
  const grid = placesOf(f);
  const at = pegPlaceList(f, f.spacing).filter((q) => q.kind === 'h' && (q.row === 0 || grid.places[(q.row - 1) * grid.columns + q.col] === '-'))
    .sort((a, b) => a.row - b.row || a.u - b.u).map((q) => [q.u, q.v + f.spacing]);
  return { t, c, w, top, bottom, length, peak, deflection: c, engage, hang, limit, minCatch: R - top + g / 2, strain, allow, over, maxCatch, maxT, at };
}
function lockProblem(f, pos) {
  if (!(pos(f.lockCatch) && pos(f.lockT) && Number.isFinite(f.allow) && f.allow >= 0)) return ['hardware.err.positive'];
  if (f.lockT < WIRE_MIN_WALL - 1e-9) return ['hardware.err.peg_lock_thin', { t: R6(f.lockT), min: WIRE_MIN_WALL }];
  const k = lockGeometry(f), down = (v) => R6(Math.floor(v * 100 + 1e-6) / 100), up = (v) => R6(Math.ceil(v * 100 - 1e-6) / 100);
  if (k.t + k.c > k.limit + 1e-9) return ['hardware.err.peg_lock_pass', { t: R6(k.t), c: R6(k.c), hole: R6(f.holeD), max: down(Math.max(0, k.limit - k.t)) }];
  if (!(k.hang > 1e-9)) return ['hardware.err.peg_lock_shallow', { c: R6(k.c), min: up(k.minCatch + 0.01) }];
  const d = f.holeD - f.clearance;
  if (f.spacing + k.bottom <= d / 2 + 1e-9) return ['hardware.err.peg_lock_close', { min: up(d / 2 - k.bottom + 0.01) }];
  if (k.over) {
    const vals = { e: R6(+k.strain.toFixed(2)), a: R6(f.allow), c: down(k.maxCatch), t: down(k.maxT) };
    const catchOk = k.maxCatch > k.minCatch + 0.01, tOk = k.maxT >= WIRE_MIN_WALL;
    return ['hardware.err.peg_lock_strain' + (catchOk && tOk ? '' : catchOk ? '_catch' : tOk ? '_t' : '_none'), vals];
  }
  return null;
}
/**
 * 0.15: the tongues for a board with slots (mm, degrees). The tongue is flat: `tongueT` across the slot, `tongueW` standing in its height. A slot has round ends,
 * so the height the square tongue really gets (`room`) is less than `slotH`. `play` = room - tongueW. The turned end bends on a circle: `radius` (centre line) is
 * the largest of the end's length and the least radius that still passes the board in that play (T²/(8 play) + play/2 inside, as for the round pegs).
 * `turn` = the bend's angle, `reach` behind the face, `catch` = how far the end passes the slot's edge when the tongue rests on the slot's bottom,
 * `minUp` = the least length that catches when it turns up, `through` = the hook passes the slot straight, without tilting.
 */
export function tongueGeometry(f) {
  const w = f.tongueW, th = f.tongueT, T = f.boardT, g = f.clearance, short = Math.min(f.slotW, f.slotH), rs = short / 2;
  const over = Math.max(0, th - Math.max(0, f.slotW - f.slotH)) / 2;
  const room = Math.max(0, f.slotH - f.slotW) + 2 * Math.sqrt(Math.max(0, rs * rs - over * over));
  const play = room - w;
  const least = play > 0 ? w / 2 + T * T / (8 * play) + play / 2 : Infinity;
  const radius = Math.max(least, f.turnL);
  const turn = Math.acos(Math.max(0, Math.min(1, 1 - f.turnL / radius)));
  const straight = T + g, reach = straight + radius * Math.sin(turn) + (w / 2) * Math.sin(turn);
  const up = f.turnDir === 'up';
  const catches = up ? f.turnL + (w / 2) * Math.cos(turn) - (room - w / 2) : f.turnL - (w / 2) * (1 - Math.cos(turn));
  const minUp = play >= T / 2 ? room - w / 2 : play * least / (least - w / 2);
  const height = w / 2 + f.turnL + (w / 2) * Math.cos(turn);
  const tilt = (turn + Math.asin(Math.min(1, T / 2 / radius))) * 180 / Math.PI;
  return { w, th, room, play, least, radius, turn, straight, reach, catches, minUp, through: height <= room - g + 1e-9, lowerL: 0.8 * T, bendOut: f.turnL + (w / 2) * Math.cos(turn), ...placeLists(f, f.spacingUp), tilt };
}
function tongueProblem(f, pos, nn) {
  if (!TURN_DIRS.includes(f.turnDir)) return ['hardware.err.kind'];
  if (!(pos(f.slotW) && pos(f.slotH) && pos(f.tongueT) && pos(f.tongueW) && pos(f.spacing) && pos(f.spacingUp) && pos(f.boardT) && pos(f.turnL) && Number.isFinite(f.clearance))) return ['hardware.err.positive'];
  if (!(Number.isInteger(f.columns) && f.columns >= 1 && f.columns <= PEG_MAX_COLUMNS)) return ['hardware.err.peg_columns', { max: PEG_MAX_COLUMNS }];
  if (!(f.clearance > 0)) return ['hardware.err.tongue_fit'];
  const thin = Math.min(f.tongueT, f.tongueW);
  if (thin < PEG_MIN_D - 1e-9) return ['hardware.err.tongue_thin', { d: R6(thin), min: PEG_MIN_D }];
  if (f.tongueT + f.clearance > f.slotW + 1e-9) return ['hardware.err.tongue_thick', { t: R6(f.tongueT), max: R6(Math.max(0, f.slotW - f.clearance)), slot: R6(f.slotW) }];
  const g = tongueGeometry(f);
  if (g.play < f.clearance - 1e-9) return ['hardware.err.tongue_wide', { w: R6(f.tongueW), max: R6(Math.floor(Math.max(0, g.room - f.clearance) * 100) / 100), room: R6(Math.floor(g.room * 100) / 100) }];
  if (f.columns > 1 && f.spacing <= f.tongueT + 1e-9) return ['hardware.err.tongue_close', { min: R6(f.tongueT) }];
  const grid = placesOf(f);
  if (grid.rows > 1 && f.spacingUp <= f.tongueW + 1e-9) return ['hardware.err.tongue_close', { min: R6(f.tongueW) }];
  if (!grid.places.includes('h')) return ['hardware.err.peg_no_hook'];
  if (f.turnDir === 'up' && !(g.catches > 1e-9)) return ['hardware.err.tongue_short', { min: R6(Math.ceil(g.minUp * 100) / 100) }];
  return hookClash(f, g.places, f.spacingUp, g.bendOut, g.w / 2);
}

/** 0.15 MW.794: the wire hook's sizes (mm): the slot, how far the lips reach below the wire, the top, the outside depth, the rest's height off the face. */
export function wireGeometry(f) {
  const slot = f.wireD + f.clearance, lip = f.wireD;
  return { slot, lip, top: slot / 2 + f.wall, depth: 2 * f.wall + slot, restH: f.wall + f.clearance / 2, restAt: -f.spacing };
}
/** 0.15 MW.805: the joiner plate's sizes (mm): peg diameter and length, the distance between the two columns, the plate's size, each peg's [u, v]. */
export function joinPlateGeometry(f) {
  const d = f.holeD - f.clearance, apart = 2 * f.holeEdge + f.seam, n = Number.isInteger(f.rows) && f.rows > 0 ? Math.min(f.rows, JOIN_MAX_ROWS) : 0;
  const rowsAt = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * f.spacing);
  return { d, apart, pegL: JOIN_PEG_SHARE * f.boardT, width: apart + d + 2 * f.wall, height: (n - 1) * f.spacing + d + 2 * f.wall, thick: f.thick,
    pegs: rowsAt.flatMap((v) => [[-apart / 2, v], [apart / 2, v]]) };
}
/**
 * 0.16 MW.1066: the slot plate's sizes (mm): each tongue is a flat block `w` (across the seam, the slot's width less the fit) by `h` (up, the slot's height less the
 * fit), `tongueL` long (0.8 x the board's thickness), with a lead-in chamfer `lead` at its tip. The two columns are `apart` = 2 x holeEdge + seam apart.
 */
export function joinSlotGeometry(f) {
  const w = f.slotW - f.clearance, h = f.slotH - f.clearance, apart = 2 * f.holeEdge + f.seam, n = Number.isInteger(f.rows) && f.rows > 0 ? Math.min(f.rows, JOIN_MAX_ROWS) : 0;
  const tongueL = JOIN_PEG_SHARE * f.boardT, lead = Math.max(0, Math.min(JOIN_LEAD_IN, tongueL / 2, w / 4, h / 4));
  const rowsAt = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * f.spacingUp);
  return { w, h, apart, tongueL, lead, width: apart + w + 2 * f.wall, height: (n - 1) * f.spacingUp + h + 2 * f.wall, thick: f.thick,
    tongues: rowsAt.flatMap((v) => [[-apart / 2, v], [apart / 2, v]]), grid: f.spacing > 0 ? apart / f.spacing : NaN };
}
/** 0.15 MW.805: the edge clip's sizes (mm): the channel's inside width and depth, its outside width and height, its length. */
export function joinClipGeometry(f) {
  const inside = f.boardT + f.clearance;
  return { inside, reach: f.reach, outW: inside + 2 * f.wall, outH: f.reach + f.wall, length: f.length };
}
function joinerProblem(f, pos, nn) {
  if (!JOIN_STYLES.includes(f.joinStyle)) return ['hardware.err.kind'];
  if (f.joinStyle === 'clip') {
    if (!(pos(f.boardT) && pos(f.length) && Number.isFinite(f.clearance) && Number.isFinite(f.reach))) return ['hardware.err.positive'];
    if (!nn(f.clearance)) return ['hardware.err.join_fit', { board: R6(f.boardT) }];
    if (!(f.reach > 0)) return ['hardware.err.join_reach'];
    if (!(f.wall >= JOIN_MIN_WALL - 1e-9)) return ['hardware.err.join_wall', { min: JOIN_MIN_WALL }];
    return null;
  }
  if (f.joinFor !== undefined && f.joinFor !== 'slots') return ['hardware.err.kind'];
  if (f.joinFor === 'slots') {   // 0.16 MW.1066
    if (!(pos(f.slotW) && pos(f.slotH) && pos(f.spacing) && pos(f.spacingUp) && pos(f.boardT) && pos(f.holeEdge) && pos(f.thick) && nn(f.seam) && Number.isFinite(f.clearance))) return ['hardware.err.positive'];
    if (!(Number.isInteger(f.rows) && f.rows >= 1 && f.rows <= JOIN_MAX_ROWS)) return ['hardware.err.join_rows', { max: JOIN_MAX_ROWS }];
    if (!(f.clearance > 0)) return ['hardware.err.tongue_fit'];
    const s = joinSlotGeometry(f), thin = Math.min(s.w, s.h);
    if (thin < PEG_MIN_D - 1e-9) return ['hardware.err.tongue_thin', { d: R6(Math.max(0, thin)), min: PEG_MIN_D }];
    if (!(f.thick >= JOIN_MIN_WALL - 1e-9)) return ['hardware.err.join_thin', { min: JOIN_MIN_WALL }];
    if (!(f.wall >= JOIN_MIN_WALL - 1e-9)) return ['hardware.err.join_margin', { min: JOIN_MIN_WALL }];
    const edge = R6(f.slotW / 2 + JOIN_MIN_WALL);
    if (f.holeEdge < f.slotW / 2 + JOIN_MIN_WALL - 1e-9) return ['hardware.err.join_slot_edge', { edge: R6(f.holeEdge), min: edge, slot: R6(f.slotW), wall: JOIN_MIN_WALL }];
    if (s.apart <= s.w + 1e-9) return ['hardware.err.join_slot_touch', { apart: R6(s.apart), w: R6(s.w) }];
    if (f.rows > 1 && f.spacingUp <= s.h + 1e-9) return ['hardware.err.tongue_close', { min: R6(s.h) }];
    return null;
  }
  if (!(pos(f.holeD) && pos(f.spacing) && pos(f.boardT) && pos(f.holeEdge) && pos(f.thick) && nn(f.seam) && Number.isFinite(f.clearance))) return ['hardware.err.positive'];
  if (!(Number.isInteger(f.rows) && f.rows >= 1 && f.rows <= JOIN_MAX_ROWS)) return ['hardware.err.join_rows', { max: JOIN_MAX_ROWS }];
  if (!(f.clearance > 0)) return ['hardware.err.peg_fit'];
  const g = joinPlateGeometry(f);
  if (g.d < PEG_MIN_D - 1e-9) return ['hardware.err.peg_thin', { d: R6(Math.max(0, g.d)), min: PEG_MIN_D }];
  if (!(f.thick >= JOIN_MIN_WALL - 1e-9)) return ['hardware.err.join_thin', { min: JOIN_MIN_WALL }];
  if (!(f.wall >= JOIN_MIN_WALL - 1e-9)) return ['hardware.err.join_margin', { min: JOIN_MIN_WALL }];
  if (g.apart <= g.d + 1e-9) return ['hardware.err.join_touch', { apart: R6(g.apart), d: R6(g.d), edge: R6((g.d - f.seam) / 2) }];
  if (f.rows > 1 && f.spacing <= g.d + 1e-9) return ['hardware.err.peg_close', { min: R6(g.d) }];
  return null;
}

function boardProblem(f, pos, nn) {
  if (!PEG_STYLES.includes(f.pegStyle) || typeof f.lower !== 'boolean') return ['hardware.err.kind'];
  if (f.pegStyle === 'slots') return tongueProblem(f, pos, nn);
  if (f.pegStyle === 'wire') {
    if (!(pos(f.wireD) && pos(f.spacing) && pos(f.width) && Number.isFinite(f.clearance))) return ['hardware.err.positive'];
    if (!nn(f.clearance)) return ['hardware.err.wire_narrow', { wire: R6(f.wireD), slot: R6(f.wireD + f.clearance) }];
    if (!(f.wall >= WIRE_MIN_WALL - 1e-9)) return ['hardware.err.wire_wall', { min: WIRE_MIN_WALL }];
    if (f.lower && f.spacing < 2 * f.wireD - 1e-9) return ['hardware.err.wire_close', { min: R6(2 * f.wireD) }];
    return null;
  }
  if (!(pos(f.holeD) && pos(f.spacing) && pos(f.boardT) && Number.isFinite(f.clearance) && pos(f.tipH))) return ['hardware.err.positive'];
  if (!(Number.isInteger(f.columns) && f.columns >= 1 && f.columns <= PEG_MAX_COLUMNS)) return ['hardware.err.peg_columns', { max: PEG_MAX_COLUMNS }];
  if (!(f.clearance > 0)) return ['hardware.err.peg_fit'];
  const g = pegGeometry(f);
  if (g.d < PEG_MIN_D - 1e-9) return ['hardware.err.peg_thin', { d: R6(Math.max(0, g.d)), min: PEG_MIN_D }];
  if (f.spacing <= g.d + 1e-9) return ['hardware.err.peg_close', { min: R6(g.d) }];
  if (f.lock !== undefined && typeof f.lock !== 'boolean') return ['hardware.err.kind'];
  if (!placesOf(f).places.includes('h')) return ['hardware.err.peg_no_hook'];
  if (f.lock) { const bad = lockProblem(f, pos); if (bad) return bad; }
  else if (!(f.tipH <= g.maxTip + 1e-9)) return ['hardware.err.peg_tip', { max: R6(Math.floor(g.maxTip * 100) / 100), hole: R6(f.holeD), board: R6(f.boardT), d: R6(g.d) }];
  // the bent end's top: the tip's centre line plus the peg's radius as the end face tilts it
  return hookClash(f, g.places, f.spacing, g.tip + (g.d / 2) * Math.cos(g.turn), g.d / 2);
}

/** [message key, values] when the sizes cannot make the piece, else null (the part's own wall is tested at build time). */
export function wallmountProblem(f, pos, nn, screws, holeOf) {
  if (!wallmountOps(f).includes(f.op)) return [f.kind === 'boardjoiner' ? 'hardware.err.join_op' : f.kind === 'boardpanel' ? 'hardware.err.board_op' : 'hardware.err.mount_op'];
  if (f.kind === 'boardpanel') return holeOf ? boardPlan(f, { holeOf, screws }, boardSides()).err || null : null;
  if (f.kind === 'boardpegs') { pegPlaceStrings(); return boardProblem(f, pos, nn); }   // 0.15 MW.794
  if (f.kind === 'slotback') return slotbackProblem(f, pos, nn);   // 0.16
  if (f.kind === 'wallpeg') return wallpegProblem(f, pos, nn, screws);
  if (f.kind === 'slotpeg') return slotPegProblem(f, pos, nn);   // 0.16 MW.1591
  if (f.kind === 'boardjoiner') return joinerProblem(f, pos, nn);   // 0.15 MW.805
  if (f.kind === 'keyhole') {
    if (!screws[f.screw]) return ['hardware.err.kind'];
    if (!(nn(f.keyD) && nn(f.keyS) && pos(f.travel) && pos(f.lip) && nn(f.pocket) && nn(f.clearance))) return ['hardware.err.positive'];
    const g = keyholeGeometry(f, screws);
    if (g.entry < g.head - 1e-9) return ['hardware.err.key_entry', { min: R6(g.head), screw: f.screw }];
    if (g.slot < g.d - 1e-9) return ['hardware.err.key_narrow', { min: R6(g.d), screw: f.screw }];
    if (g.slot > g.head - 1 + 1e-9) return ['hardware.err.key_loose', { max: R6(g.head - 1), screw: f.screw }];
    const min = (g.entry + g.slot) / 2;
    if (g.travel < min - 1e-9) return ['hardware.err.key_short', { min: R6(min) }];
    return null;
  }
  if (f.kind === 'cleat') {
    if (!CLEAT_SIDES.includes(f.side)) return ['hardware.err.kind'];
    if (f.side === 'both' && f.plane?.kind === 'face') return ['hardware.err.cleat_both_face'];   // the wall strip would be joined to the part
    if (!(pos(f.length) && pos(f.height) && pos(f.thick))) return ['hardware.err.positive'];
    if (!(Number.isFinite(f.bevel) && f.bevel >= BEVEL_MIN && f.bevel <= BEVEL_MAX)) return ['hardware.err.cleat_bevel', { min: BEVEL_MIN, max: BEVEL_MAX }];
    const g = cleatGeometry(f, screws);
    if (g.back < f.wall - 1e-9) return ['hardware.err.cleat_low', { min: R6(g.set + f.wall) }];
    if (!(Number.isInteger(f.holes) && f.holes >= 0 && f.holes <= 12)) return ['hardware.err.positive'];
    if (f.side !== 'part' && f.holes > 0) {
      if (!screws[f.screw]) return ['hardware.err.kind'];
      if (g.depth > f.thick - 0.4 + 1e-9) return ['hardware.err.csk_thin', { min: R6(g.depth + 0.4) }];
      if (g.dk + 2 * f.wall > g.back + 1e-9) return ['hardware.err.cleat_holes_high', { min: R6(g.set + g.dk + 2 * f.wall) }];
      if (f.holes * (g.dk + f.wall) > f.length + 1e-9) return ['hardware.err.csk_many', { max: Math.floor(f.length / (g.dk + f.wall)) }];
    }
    return null;
  }
  if (f.kind === 'adhesive') return pos(f.length) && pos(f.width) && pos(f.depth) ? null : ['hardware.err.positive'];
  if (!(pos(f.tieW) && pos(f.tieT) && nn(f.clearance))) return ['hardware.err.positive'];
  if (f.kind === 'zipslot') {
    if (!ZIP_STYLES.includes(f.zipStyle)) return ['hardware.err.kind'];
    if (f.zipStyle === 'bridge') return pos(f.length) ? null : ['hardware.err.positive'];
    if (!pos(f.spacing)) return ['hardware.err.positive'];
    const g = zipGeometry(f);
    if (g.web < f.wall - 1e-9) return ['hardware.err.zip_close', { min: R6(g.oh + f.wall) }];
    return null;
  }
  return pos(f.length) ? null : ['hardware.err.positive'];
}

/** Closed-form volume (mm³): what a cut removes from a flat part thick enough to take it, or what an added piece is. 64-bit. */
export function wallmountVolume(f, screws, thick = NaN) {
  if (f.kind === 'keyhole') {
    const g = keyholeGeometry(f, screws), R = g.entry / 2, h = g.slot / 2, L = g.travel;
    const overlap = h * Math.sqrt((R - h) * (R + h)) + R * R * Math.asin(h / R);   // the slot's rectangle inside the entry circle
    const face = Math.PI * R * R + g.slot * L - overlap + Math.PI * h * h / 2;
    return face * g.lip + (Math.PI * R * R + g.entry * L) * g.pocket;
  }
  if (f.kind === 'adhesive') return f.length * f.width * f.depth;
  if (f.kind === 'slotback') {   // 0.16: one keyhole-shaped slot per grid place
    const g = slotGeometry(f);
    return g.at.length * wallmountVolume({ kind: 'keyhole', screw: 'peg', keyD: g.entry, keyS: g.slot, travel: g.travel, lip: g.lip, pocket: g.pocket, clearance: f.clearance }, { peg: { d: f.neckD } });
  }
  if (f.kind === 'wallpeg') {   // 0.16: round (not faceted) sections; the screw hole and its countersink taken out
    const g = wallPegGeometry(f, screws), B = f.baseD / 2, r = g.hole / 2, R = g.sink / 2;
    const base = f.strip ? (Math.PI * B * B + (g.at.length - 1) * f.spacing * f.baseD) * f.baseT : g.at.length * Math.PI * B * B * f.baseT;
    const post = Math.PI / 4 * (f.neckD * f.neckD * g.neckL + f.headD * f.headD * g.headH);
    const hole = Math.PI * r * r * (g.height - g.sinkDepth) + Math.PI * g.sinkDepth / 3 * (r * r + r * R + R * R);
    return base + g.at.length * (post - hole);
  }
  if (f.kind === 'boardjoiner') {   // 0.15 MW.805: the whole piece, with round (not faceted) pegs
    if (f.joinStyle === 'clip') { const g = joinClipGeometry(f); return g.length * (g.outW * g.outH - g.inside * g.reach); }
    if (f.joinFor === 'slots') {   // 0.16 MW.1066: the plate and each tongue: a box with its tip chamfered all round
      const s = joinSlotGeometry(f), c = s.lead, w2 = s.w - 2 * c, h2 = s.h - 2 * c, a1 = s.w * s.h;   // the tip: a frustum whose width and height shrink by different shares
      return s.width * s.height * s.thick + s.tongues.length * (a1 * (s.tongueL - c) + c * (a1 + w2 * h2) / 3 + c * (s.w * h2 + w2 * s.h) / 6);
    }
    const g = joinPlateGeometry(f);
    return g.width * g.height * g.thick + g.pegs.length * Math.PI * g.d * g.d / 4 * g.pegL;
  }
  if (f.kind === 'boardpegs') {   // 0.15 MW.794: what stands off the face, with round (not faceted) sections
    if (f.pegStyle === 'wire') {
      const g = wireGeometry(f);
      return f.width * (g.depth * (g.top + g.lip) - g.slot * g.lip - Math.PI * g.slot * g.slot / 8) + (f.lower ? f.width * 2 * g.lip * g.restH : 0);
    }
    if (f.pegStyle === 'slots') { const h = tongueGeometry(f); return h.w * h.th * (h.hooks.length * (h.straight + h.radius * h.turn) + h.pegs.length * h.lowerL); }
    const g = pegGeometry(f);
    const pegs = Math.PI * g.d * g.d / 4 * (g.hooks.length * (g.straight + g.radius * g.turn) + g.pegs.length * g.lowerL);
    if (!pegLocked(f)) return pegs;
    const k = lockGeometry(f);
    return pegs + k.at.length * k.w * (k.t * k.length + k.c * k.c);
  }
  if (f.kind === 'cleat') {
    const g = cleatGeometry(f, screws), one = f.length * f.thick * (f.height - g.set / 2);
    const r = g.hd / 2, R = g.dk / 2;
    const hole = Math.PI * r * r * (f.thick - g.depth) + Math.PI * g.depth / 3 * (r * r + r * R + R * R);
    const holes = f.side === 'part' ? 0 : f.holes * hole;
    return (f.side === 'both' ? 2 : 1) * one - holes;
  }
  const g = zipGeometry(f);
  if (f.kind === 'zipanchor') return f.length * (g.anchorW * g.anchorH - g.ow * g.oh);
  if (f.zipStyle === 'bridge') return f.length * (g.bridgeW * g.bridgeH - g.ow * g.oh);
  return 2 * g.ow * g.oh * thick;
}
