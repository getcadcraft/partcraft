/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * hardware.js — 0.13 MW.30: the Printed hardware feature's data (DOM-free): standoff, snap clip, two-leaf hinge. The solids are built in
 * hardware-mesh.js. Every length is in millimetres and may be a parameter.
 *
 *   hardware { kind: 'standoff' | 'clip' | 'hinge', plane: PlaneRef, at: [u, v], angle (° about the plane's normal), op: 'add' | 'cut' | 'new', reverse,
 *              gap (mm between the pieces of one feature), wall (the least wall: round a hole, a knuckle or a catch slot),
 *     standoff:  shape 'round' | 'hex', size (outside diameter, or across flats), height, holeMode 'none' | 'tap' | 'clear' | 'typed', screw ('M3'),
 *                hole (typed diameter), depth (0 = through), stud (diameter, 0 = none), studH, flange (diameter, 0 = none), flangeT, fillet (root fillet
 *                between a round body and its flange; 0 = none)
 *     clip:      length, width, thick (at the root), tip (thickness at the tip), hook (depth: the deflection), lead (lead-in angle ° from the beam),
 *                ret (return angle ° from the beam, 90 = square), base (root block length; 0 = none), fillet (root fillet, needs the block),
 *                catch (true: the matching slot piece beside it), clearance (per side), allow (allowed strain %, 0 = not typed)
 *     hinge:     length (along the pin), width (pin to the leaf's edge), thick (leaf), knuckles (odd 3..15), knuckle (outside diameter), pin (diameter),
 *                clearance (radial and between knuckles), mode 'separate' | 'inplace' | 'clickon' | 'living', holes (countersunk, per leaf; 0 = none), screw
 *                (0.14 MW.460) clickon: snap (% of the pin the clips' opening is narrower than the pin); living: strip (thickness), stripW (length of the strip across
 *                the bend), relief 'flat' | 'v' | 'round', fold (° it must fold; a hook's `reach` is another thing); the hinge print check: nozzle, layer, overhang
 *     knob:      grip 'round' | 'fluted' | 'lobed' | 'pointer', size (diameter), height, flutes (6..60) and fluteD (the flute or lobe depth), lobes (3..8),
 *                edge 'none' | 'chamfer' | 'round' with edgeS, skirt (diameter, 0 = none) and skirtH, pointW / pointH (the pointer's line),
 *                shaft 'round' | 'd' | 'hex', bore (diameter, or across flats), flat (D: flat to the far side of the shaft), boreDepth, clearance (per side),
 *                setScrew 'none' | 'tap' | 'typed' (screw from the table, or setD typed) at setH, wall (the least wall between hole and grip) }
 *     bracket:   legA, legB (outside lengths of the two legs, from the outer corner), width, thick (both legs), corner (° between the legs, 45..135),
 *                fillet (inside corner round, 0 = none), holesA / holesB (0..6 per leg), rows (1 | 2 across the width), holeMode 'clear' | 'typed' (screw from the
 *                table, or hole typed), holeShape 'plain' | 'countersunk' | 'slot' with slot (travel along the leg, centre to centre), first (centre of the first hole
 *                from the INSIDE corner along the leg), pitch (0 = spread evenly: the last hole's edge one hole diameter from the leg's end),
 *                gusset 'none' | 'middle' | 'edges', gussetT, gussetSize (share of the shorter leg, measured from the inside corner, 0.2..1)
 *     hook:      plateH (back plate height), width, thick (plate), radius (plate corners seen from the front, 0 = square), armAt (height of the arm's underside
 *                above the plate's lower end), hookShape 'j' | 'u', reach (wall to the INSIDE of the tip; for U to the inside of the far side), bend (inside radius),
 *                tipH (J: the tip's top above the arm's top face; U: the loop's inside height), arm (thickness at the plate), tip (thickness at the tip, U: at the far
 *                side's middle; linear taper between), lip (J: inward bump at the tip, 0 = none), opening (the least opening allowed: refusal), holes (1 above the arm,
 *                2 adds one below), holeMode 'clear' | 'typed' (screw, or hole typed), always countersunk on the front
 *     bearing:   (MW.138) bore, od (outside diameter), width, balls (0 = as many as fit), ball (diameter, 0 = 0.6 x the ring gap (od - bore) / 2), clearance (ball to
 *                race), race 'closed' | 'open' (open: both grooves cut straight up from the ball centre plane), chamfer (bore and outside edges), wall
 *     spline:    (MW.138) root (the shaft's root diameter), teeth (4..40), toothH, toothW (0 = half the pitch at the root), length, clearance (per side), entry
 *                (45° chamfer on the shaft's top end and the hole's mouth), piece 'shaft' | 'hub' | 'both', hubOd, hubLen, gap, wall (hub round the hole).
 *                op 'cut' with piece 'hub' cuts the splined hole into the part.
 *     cableclip: (0.14 MW.187) cable (diameter), count (1..6, side by side along x), wall (of the ring), mouth (share of the diameter the ring is open at the top),
 *                width (along the cable), gap (between rings), baseStyle 'screw' | 'flat', baseT, hole (the screw clearance hole of the base's tab)
 *     magnetpocket: magnetD, magnetH, clearance (on the diameter), wellD (glue well; 0 = 60 % of the magnet), wellH, cover (0 = open pocket), wall (the least wall the
 *                read-out checks against). Always a Cut.
 *     honeypanel: length, width, thick, cell (across flats), cellWall, rim (solid edge), skin (0 = open both sides, else a sheet on the placed side), cellTurn (0 | 30°)
 *     openbox:   length, width, height (outside), wall, radius (outside corner, 0 = square; inside = radius - wall, never below 0), bottom (0 = no bottom)
 *     clamp:     (0.14 MW.459) pipe (diameter), play (on the diameter), wall (also the least: not under 1.2), width (along the pipe), gap (the slit, or between the halves), screw (M3..M8
 *                from the nut table), clearance (nut pocket, added to across flats), pieces 1 | 2, foot (true: a plate with two countersunk holes of footScrew behind the ring)
 *     handle:    (0.14 MW.459) width (between the eyes), gripLen (pivot to the bow's far end; `grip` is the knob's), bar (bow thickness = eye diameter), pin, clearance (pin to eye,
 *                and under the bow), notch (finger notch radius, recess only), mount 'face' | 'recess' (recess also cuts a pocket the outline plus clearance), wall (least eye wall)
 * The hook's local frame: the plate's back (wall) face on x = 0, the plate up along y from 0 to plateH and `width` along z; the hook leaves the front face (x = thick)
 * toward +x. The outline lies in x, y and is pushed `width` up in z: it lies on its side on the plane, as it prints.
 * The bracket's local frame: the L outline lies in x, y (leg A along +x with its outside face on y = 0, the outer corner at the origin) and is pushed `width` up
 * in z, so it lies on its side on the plane, as it prints.
 * The knob's local frame: z up from the plane (the underside on it), the D flat and the set screw on +x, the pointer on -x (away from the flat).
 *
 * The mesh kernel keeps one solid per part. Pieces of one feature that do not touch (the hinge's leaves, its pin, the clip's catch) are
 * disjoint shells of one manifold: volume, STL and the print check see all of them.
 */
import { registerParamField } from './params-part.js';
import { POCKET_SHAPES, pocketArea } from './magnet-shape.js';   // 0.16 MW.1552
import { pulleyProblem, pulleyShows, pulleyFacts, usesPulley, PULLEY_FIELDS, PULLEY_DEFAULTS, PULLEY_NUMBERS, PULLEY_GROOVES, PULLEY_CENTRES, PULLEY_COLLARS, PULLEY_FORMS, usesPulleyTeeth, pulleyGrooveSwitch, beltFacts, driveFacts, usesBeltDrive, PULLEY_DRIVE_FITS, PULLEY_BELT_FORMS, PULLEY_CURVE_DEFAULTS, PULLEY_PROFILE_KEYS, profileOf, pulleyProfileSet, pulleyFormSwitch, PULLEY_PROFILES, PULLEY_PROFILES_CHECKED, pulleyTurned } from './pulley.js';   // 0.15 MW.774, MW.35
import { t } from './i18n.js';
import { seatpadProblem, seatpadShows, SEAT_SHAPES, SEAT_FACINGS, SEAT_PLANES, SEAT_AXES, BUMPERS } from './seatpad.js';   // 0.14 MW.525
export { seatpadShows, SEAT_SHAPES, SEAT_FACINGS, SEAT_PLANES, SEAT_AXES };
import { channelProblem, chainProblem, CABLE_FITTINGS, CABLE_KINDS, CHAIN_MAX_LINKS, CHAIN_ENDS, CHAIN_END_SCREWS, CHAIN_END_DEFAULTS, chainEnded } from './cable-parts.js';   // 0.15 MW.650
import { goodRows, PATH_PLACES } from './cable-path.js';   // 0.16 MW.1629
import { channelWords } from './cable-path-words.js';
import { fanplateProblem, FANPLATE_KINDS, FANPLATE_DEFAULTS, FANPLATE_FIELDS, FAN_SIZES, FAN_GRILLES, PLATE_SQUARES, GUARD_MAX } from './fanplate.js';   // 0.15 MW.646
import { WALLMOUNT_KINDS, WALLMOUNT_FIELDS, WALLMOUNT_DEFAULTS, WALLMOUNT_NUMBERS, CLEAT_SIDES, ZIP_STYLES, BEVEL_MIN, BEVEL_MAX, wallmountProblem, PEG_STYLES, PEG_MAX_COLUMNS, JOIN_STYLES, JOIN_MAX_ROWS, JOIN_SLOT_DEFAULTS, SLOT_MAX } from './wallmount.js';
import { OPENING_KINDS } from './boardopenings.js';   // 0.16 MW.1271
import { PLAIN_DEFAULTS, plainProblem } from './plainbearing.js';   // 0.16 MW.1271
import { BOARD_HOLE_MODES, BOARD_HOLE_SHAPES, BOARD_HOLE_KINDS } from './boardpanel.js';   // 0.15 MW.645
import { TONGUE_DEFAULTS, SLOT_BOARD_DEFAULTS, TURN_DIRS, LOCK_DEFAULTS, pegLocked, placesOf } from './wallmount.js';
import { SLOTPEG_FRONTS } from './slotpeg.js';   // 0.16 MW.1591
import { BOX_NUMBERS, BOX_WALLS, openboxShows, openboxExtrasProblem, readOpenboxExtras, cupArea, labelVolume, notchGeometry } from './openbox.js';   // 0.15
export { openboxShows };
import { DRAWER_DEFAULTS, DRAWER_FIELDS, drawerShows, drawerProblem, readDrawer } from './drawerbox.js';   // 0.16 MW.1596
import { TRAY_DEFAULTS, TRAY_NUMBERS, TRAY_ZERO_OK, TRAY_COUNTS, trayShows, trayProblem, readTray } from './tray.js';   // 0.16 MW.1728
export { drawerShows };
import { ADAPTER_DEFAULTS, ADAPTER_FIELDS, adapterShows, adapterProblem, readAdapter } from './adapter.js';   // 0.16 MW.1627
export { adapterShows };
import { SPRING_KINDS, SPRING_FORMS, SPRING_FIELDS, SPRING_DEFAULTS, SPRING_MAX, springShows, springProblem } from './spring.js';   // 0.15 MW.677
import { NFC_KINDS, NFC_FIELDS, NFC_DEFAULTS, NFC_SIZE_KEYS, NFC_SHAPES, NFC_MAX_LAYERS, nfcProblem } from './nfc-pocket.js';   // 0.15 MW.671

export const HARDWARE_KINDS = ['standoff', 'clip', 'hinge', 'knob', 'bracket', 'hook', 'bearing', 'plainbearing', 'pulley', 'spline', 'cableclip', 'magnetpocket', 'honeypanel', 'openbox', 'clamp', 'handle', 'seatpad', ...WALLMOUNT_KINDS, ...FANPLATE_KINDS, ...CABLE_KINDS, ...NFC_KINDS, ...SPRING_KINDS, 'drawerbox', 'adapter', 'tray'];
export { PULLEY_PROFILE_KEYS, profileOf, pulleyProfileSet, pulleyFormSwitch, PULLEY_PROFILES, PULLEY_PROFILES_CHECKED };   // 0.16 MW.1130
export { pulleyShows, pulleyFacts, usesPulley, PULLEY_GROOVES, PULLEY_CENTRES, PULLEY_COLLARS, PULLEY_FORMS, usesPulleyTeeth, pulleyGrooveSwitch, beltFacts, driveFacts, usesBeltDrive, PULLEY_DRIVE_FITS, PULLEY_BELT_FORMS };
export const CLAMP_PIECES = [1, 2];   // 0.14 MW.459
export const CLAMP_STYLES = ['ring', 'strap', 'pclip'];   // 0.15: strap = one U band over the pipe with two flat ears on the wall; 0.16 MW.1018: pclip = a thin open band whose two tabs one screw pulls together
export const PCLIP_EAR = 12, PCLIP_LEAST_THICK = 0.8, PCLIP_ROUND_WALL = 2;
/** 0.16 MW.1018: what a band with tabs does not take (a ring's or a wall strap's own settings). */
export const pclipStrays = (f) => f.pipe2 > 0 || f.pieces === 2 || f.foot === true || f.standoff === true || f.slots === true || f.cbore === true;
export const STRAP_DEFAULTS = { earLen: 12, cbore: false, cboreD: 0, cboreDepth: 0 };   // cboreD / cboreDepth 0 = worked out
export const CLAMP_SCREWS = [1, 2, 3];   // 0.15 MW.741: screws side by side along the pipe, in each ear
/** 0.16 MW.904: the wall strap's Stand-off plate and the ring's Slotted bore (their keys are written only when ticked). */
export const STANDOFF_DEFAULT_T = 10, STANDOFF_MIN = 1, STANDOFF_MAX = 200;
export const SLOT_BORE_DEFAULTS = { slotW: 1.2, slotPitch: 4, slotDepth: 2 };
export const SLOT_BORE_MIN_W = 0.6, SLOT_BORE_MAX_W = 5, SLOT_LEAST_FINGER = 0.8;
export const HANDLE_MOUNTS = ['face', 'recess'];
export const BEARING_RACES = ['closed', 'open'];   // 0.14 MW.138
export const SPLINE_PIECES = ['shaft', 'hub', 'both'];
export const HARDWARE_OPS = ['add', 'cut', 'new'];
export const CLIP_BASES = ['screw', 'flat'];   // 0.14 MW.187
export const CELL_TURNS = [0, 30];
export const HARDWARE_SHAPES = ['round', 'hex'];
export const HARDWARE_HOLES = ['none', 'tap', 'clear', 'typed'];
export const HARDWARE_MODES = ['separate', 'inplace', 'clickon', 'living'];   // 0.14 MW.460: clickon (pin on one leaf, open clips on the other), living (a thin strip)
export const HINGE_RELIEFS = ['flat', 'v', 'round'];
export const KNOB_GRIPS = ['round', 'fluted', 'lobed', 'pointer'];
export const KNOB_EDGES = ['none', 'chamfer', 'round'];
export const KNOB_SHAFTS = ['round', 'd', 'hex'];
export const PULLEY_SHAFTS = [...KNOB_SHAFTS, 'spline'];   // 0.16 MW.1116: a pulley's bore may also be splined; a knob's may not
export const KNOB_SCREWS = ['none', 'tap', 'typed'];
export const BRACKET_MODES = ['clear', 'typed'];   // 0.13 MW.92
export const BRACKET_SHAPES = ['plain', 'countersunk', 'slot'];
export const BRACKET_GUSSETS = ['none', 'middle', 'edges'];
export const HOOK_SHAPES = ['j', 'u'];   // 0.13 MW.93
export const HARDWARE_LABELS = { get hardware() { return t('model.feature.hardware'); } };
export const HARDWARE_BASE = { hardware: 'Hardware' };
export const HARDWARE_ICONS = { hardware: 'tools' };

/** Screw sizes (ISO metric): [nominal, clearance hole (ISO 273, medium series), tap drill for a cut thread or a self-tapping screw], mm. */
export const SCREWS = {
  M2: { d: 2, clear: 2.4, tap: 1.6 }, 'M2.5': { d: 2.5, clear: 2.9, tap: 2.05 }, M3: { d: 3, clear: 3.4, tap: 2.5 }, M4: { d: 4, clear: 4.5, tap: 3.3 },
  M5: { d: 5, clear: 5.5, tap: 4.2 }, M6: { d: 6, clear: 6.6, tap: 5 }, M8: { d: 8, clear: 9, tap: 6.8 },
};
export const SCREW_NAMES = Object.keys(SCREWS);

const FIELDS = {
  drawerbox: DRAWER_FIELDS,   // 0.16 MW.1596
  tray: TRAY_NUMBERS,   // 0.16 MW.1728
  adapter: ADAPTER_FIELDS,   // 0.16 MW.1627
  ...WALLMOUNT_FIELDS,   // 0.15 MW.645
  pulley: PULLEY_FIELDS,   // 0.15 MW.774
  cablechannel: ['width', 'height', 'wall', 'baseT', 'hole', 'run', 'bed', 'pieceLen', 'length', 'tongue', 'thick', 'skirtH', 'hook', 'clearance', 'allow', 'gap'],   // 0.15 MW.650
  cablechain: ['width', 'height', 'wall', 'links', 'pitch', 'bend', 'pin', 'clearance', 'layer', 'endLen', 'coverT'],   // the last two: MW.1459, listed only with end brackets
  seatpad: ['size', 'length', 'width', 'height', 'draft', 'fillet', 'hole', 'depth', 'sink', 'wall'],   // 0.14 MW.525
  ...FANPLATE_FIELDS,   // 0.15 MW.646
  clamp: ['pipe', 'play', 'wall', 'thick', 'width', 'gap', 'clearance', 'earLen', 'hole', 'cboreD', 'cboreDepth', 'standoffT', 'slotW', 'slotPitch', 'slotDepth'],
  handle: ['width', 'gripLen', 'bar', 'pin', 'clearance', 'notch', 'wall'],
  cableclip: ['cable', 'count', 'wall', 'mouth', 'width', 'gap', 'baseT', 'hole'],
  magnetpocket: ['magnetD', 'magnetH', 'clearance', 'wellD', 'wellH', 'cover', 'wall'],
  nfcpocket: NFC_FIELDS,   // 0.15 MW.671
  spring: SPRING_FIELDS,   // 0.15 MW.677
  honeypanel: ['length', 'width', 'thick', 'cell', 'cellWall', 'rim', 'skin'],
  openbox: ['boxD', 'boxFlat', 'length', 'width', 'height', 'wall', 'radius', 'bottom', 'labelW', 'labelH', 'labelT', 'gripW', 'gripD'],
  bearing: ['bore', 'od', 'width', 'balls', 'ball', 'clearance', 'chamfer', 'wall'],
  plainbearing: ['bore', 'od', 'width', 'clearance', 'ridge', 'chamfer', 'wall'],   // 0.16 MW.1271
  spline: ['root', 'teeth', 'toothH', 'toothW', 'length', 'clearance', 'entry', 'hubOd', 'hubLen', 'gap', 'wall'],
  standoff: ['size', 'height', 'hole', 'depth', 'wall', 'stud', 'studH', 'flange', 'flangeT', 'fillet', 'ribs', 'ribT', 'ribH', 'ribL', 'ribAngle'],   // ORS4.29: ribs
  clip: ['length', 'width', 'thick', 'tip', 'hook', 'lead', 'ret', 'base', 'fillet', 'clearance', 'wall', 'allow', 'gap'],
  hinge: ['length', 'width', 'thick', 'knuckles', 'knuckle', 'pin', 'clearance', 'snap', 'strip', 'stripW', 'fold', 'allow', 'wall', 'holes', 'gap'],
  hook: ['plateH', 'width', 'thick', 'radius', 'armAt', 'reach', 'bend', 'tipH', 'arm', 'tip', 'lip', 'opening', 'holes', 'hole', 'wall'],
  bracket: ['legA', 'legB', 'width', 'thick', 'corner', 'fillet', 'holesA', 'holesB', 'rows', 'hole', 'slot', 'first', 'pitch', 'gussetT', 'gussetSize', 'wall'],
  knob: ['size', 'height', 'flutes', 'fluteD', 'lobes', 'edgeS', 'skirt', 'skirtH', 'pointW', 'pointH', 'bore', 'flat', 'boreDepth', 'clearance', 'setH', 'setD', 'wall'],
};
/** Whether Properties lists a knob field now: the grip's own, the edge size only with an edge, the D flat only on a D shaft, the set screw's only with one. */
export function knobShows(f, k) {
  switch (k) {
    case 'flutes': return f.grip === 'fluted';
    case 'fluteD': return f.grip === 'fluted' || f.grip === 'lobed';
    case 'lobes': return f.grip === 'lobed';
    case 'pointW': case 'pointH': return f.grip === 'pointer';
    case 'edgeS': return f.edge !== 'none';
    case 'skirtH': return f.skirt > 0;
    case 'flat': return f.shaft === 'd';
    case 'setH': return f.setScrew !== 'none';
    case 'setD': return f.setScrew === 'typed';
    default: return true;
  }
}
/** Whether Properties lists a bracket field now: the typed hole only when typed, the slot only for slots, the gusset's only with a gusset. */
export function bracketShows(f, k) {
  switch (k) {
    case 'hole': return f.holeMode === 'typed';
    case 'slot': return f.holeShape === 'slot';
    case 'gussetT': case 'gussetSize': return f.gusset !== 'none';
    case 'rows': case 'first': case 'pitch': return f.holesA > 0 || f.holesB > 0;
    default: return true;
  }
}
/** Whether Properties lists a hook field now: the typed hole only when typed, the lip only on the J. */
export function hookShows(f, k) {
  switch (k) {
    case 'hole': return f.holeMode === 'typed';
    case 'lip': return f.hookShape !== 'u';
    default: return true;
  }
}
/** Whether Properties lists a spline field now: the shaft's length, the hub's own sizes, the gap only with both pieces. A cut has no hub outside. */
export function splineShows(f, k) {
  switch (k) {
    case 'length': return f.piece !== 'hub';
    case 'hubLen': return f.piece !== 'shaft';
    case 'hubOd': case 'wall': return f.piece !== 'shaft' && f.op !== 'cut';
    case 'gap': return f.piece === 'both';
    default: return true;
  }
}
/** Whether Properties lists a cable clip field now: the screw hole only on a screw base. */
export function cableclipShows(f, k) { return k === 'hole' ? f.baseStyle === 'screw' : true; }
/** Whether Properties lists a clamp field now: the ring clamp's own, or the wall strap's. */
export function clampShows(f, k) {
  if (k === 'slotW' || k === 'slotPitch' || k === 'slotDepth') return f.clampStyle !== 'strap' && f.slots === true;   // MW.904
  if (k === 'standoffT') return f.clampStyle === 'strap' && f.standoff === true;
  if (f.clampStyle === 'pclip') return k === 'hole' ? f.holeMode === 'typed' : !['wall', 'clearance', 'cboreD', 'cboreDepth'].includes(k);   // MW.1018
  if (f.clampStyle !== 'strap') return !['thick', 'earLen', 'hole', 'cboreD', 'cboreDepth'].includes(k);
  if (k === 'wall' || k === 'gap' || k === 'clearance') return false;
  if (k === 'hole') return f.holeMode === 'typed';
  if (k === 'cboreD' || k === 'cboreDepth') return f.cbore === true;
  return true;
}
/** The numeric fields Properties lists for a kind (the choices — shape, hole by screw, mode, catch — are drawn by the panel). */
export const hardwareFields = (kind) => FIELDS[kind] || FIELDS.standoff;

export const HARDWARE_DEFAULTS = {
  hardware: (kind = 'standoff') => ({ ...baseDefaults(kind), ...(KIND_DEFAULTS[kind] || {}) }),
};
/** 0.14 MW.187: the starting values of a kind where they differ from the shared ones (our own choices). */
const KIND_DEFAULTS = {
  plainbearing: PLAIN_DEFAULTS,   // 0.16 MW.1271
  ...FANPLATE_DEFAULTS,   // 0.15 MW.646
  pulley: { op: 'new', ...PULLEY_DEFAULTS },   // 0.15 MW.774
  ...WALLMOUNT_DEFAULTS,   // 0.15 MW.645
  cablechannel: { op: 'new', width: 20, height: 15, wall: 2, baseT: 2.4, baseStyle: 'screw', hole: 3.4, thick: 1.2, skirtH: 6, hook: 0.6, clearance: 0.2, length: 40, gap: 4 },   // 0.15 MW.650
  cablechain: { op: 'new', width: 15, height: 10, wall: 1.6, pitch: 0, bend: 40, pin: 4, clearance: 0.3, layer: 0.1 },
  clamp: { wall: 3, width: 15, gap: 2, screw: 'M4', clearance: 0.2 },   // 0.14 MW.459
  handle: { width: 80, wall: 1.2, clearance: 0.3, pin: 3 },
  cableclip: { wall: 1.6, width: 8, gap: 1, hole: 3.4 },
  magnetpocket: { op: 'cut', clearance: 0.1, wall: 1.2 },
  nfcpocket: NFC_DEFAULTS,   // 0.15 MW.671
  spring: SPRING_DEFAULTS,   // 0.15 MW.677
  honeypanel: { op: 'new', length: 120, width: 80, thick: 6 },
  openbox: { op: 'new', length: 80, width: 60, height: 40, wall: 2, radius: 3 },
  drawerbox: DRAWER_DEFAULTS,   // 0.16 MW.1596
  tray: TRAY_DEFAULTS,   // 0.16 MW.1728
  adapter: ADAPTER_DEFAULTS,   // 0.16 MW.1627
  standoff: { ribs: 0, ribT: 1.2, ribH: 0, ribL: 4, ribAngle: 0, ribDraft: 0 },   // ORS4.29: no ribs unless asked; ribH 0 = two thirds of the height (our own starting sizes)
  seatpad: { shape: 'round', size: 12, length: 16, width: 12, height: 3, holeMode: 'none', hole: 3.2, depth: 0, fillet: 0, wall: 1.2 },   // 0.14 MW.525
};
function baseDefaults(kind) {
  return {
    pipe: 22, play: 0.3, pieces: 1, foot: false, footScrew: 'M4', gripLen: 60, bar: 8, mount: 'face', notch: 8,
    cable: 5, count: 1, mouth: 0.7, baseStyle: 'screw', baseT: 2,
    magnetD: 6, magnetH: 3, wellD: 0, wellH: 0.6, cover: 0,
    cell: 8, cellWall: 1.2, rim: 3, skin: 0, cellTurn: 0,
    fitting: 'straight', lid: true, run: 600, bed: 250, pieceLen: 0, tongue: 6, links: 12,   // 0.15 MW.650
    bottom: 2,
    draft: 0, sink: 1, facing: 'face', facePlane: 'top', faceAxis: 'z', wallAt: null, wallDir: null,   // 0.14 MW.525
    kind: HARDWARE_KINDS.includes(kind) ? kind : 'standoff', plane: { kind: 'base', name: 'top' }, at: [0, 0], angle: 0, op: 'add', reverse: false,
    gap: 10, wall: 1.2,
    shape: 'hex', size: kind === 'knob' ? 20 : 8, height: 12, holeMode: kind === 'bracket' || kind === 'hook' ? 'clear' : 'tap', screw: kind === 'bracket' || kind === 'hook' ? 'M4' : 'M3', hole: 3, depth: 0, stud: 0, studH: 4, flange: 0, flangeT: 2,
    fillet: 0,
    length: kind === 'hinge' ? 60 : 20, width: kind === 'hinge' || kind === 'hook' ? 25 : kind === 'bracket' ? 20 : kind === 'bearing' ? 12 : 6, thick: kind === 'hook' ? 4 : kind === 'hinge' || kind === 'bracket' ? 3 : 2, tip: kind === 'hook' ? 4 : 2, hook: 1.5, lead: 30, ret: 90, base: 4,
    clearance: kind === 'hinge' || kind === 'bearing' ? 0.3 : kind === 'knob' ? 0.1 : 0.2, allow: 0, catch: false,
    knuckles: 5, knuckle: 7, pin: 3, mode: 'inplace', holes: kind === 'hook' ? 2 : 0,
    snap: 15, strip: 0.6, stripW: 3, relief: 'v', fold: 180, nozzle: 0.4, layer: 0.1, overhang: 45,   // 0.14 MW.460
    grip: 'round', flutes: 12, fluteD: 1, lobes: 6, edge: 'none', edgeS: 1, skirt: 0, skirtH: 2, pointW: 1.5, pointH: 1,
    shaft: 'round', bore: kind === 'bearing' ? 8 : 6, flat: 4.5, boreDepth: 8, setScrew: 'none', setH: 4, setD: 3,
    legA: 40, legB: 40, corner: 90, holesA: 2, holesB: 2, rows: 1, holeShape: 'plain', slot: 8, first: 10, pitch: 0, gusset: 'none', gussetT: 3, gussetSize: 0.6,
    plateH: 60, radius: 3, armAt: 15, hookShape: 'j', reach: 30, bend: 8, tipH: 20, arm: 6, lip: 0, opening: 5,
    od: 40, balls: 0, ball: 0, race: 'closed', chamfer: 0.5,
    root: 10, teeth: 8, toothH: 1.5, toothW: 0, entry: 0.5, piece: 'both', hubOd: 20, hubLen: 12,
  };
}

const NEUTRAL = ['count', 'columns'];   // these two started as one kind's words
const label = (key) => ({ get label() { return t('hardware.field.' + key.toLowerCase() + (NEUTRAL.includes(key) ? '_n' : '')); } });
const on = (...ks) => (f) => ks.includes(f.kind);
const L = (key, kinds, min = 1e-6, max = 1e6) => registerParamField('hardware', key, { ...label(key), kind: 'length', min, max, when: on(...kinds) });
L('size', ['standoff', 'knob', 'seatpad']); L('height', ['adapter', 'drawerbox', 'standoff', 'knob', 'openbox', 'seatpad', 'cleat', 'fanblank', 'cablechannel', 'cablechain', 'boardpanel']); L('depth', ['standoff', 'seatpad', 'adhesive', 'fanmount'], 0); L('stud', ['standoff'], 0); L('studH', ['standoff']);
L('flange', ['standoff'], 0); L('flangeT', ['standoff', 'slotpeg']); L('fillet', ['standoff', 'clip', 'bracket', 'seatpad'], 0); L('sink', ['seatpad']);
registerParamField('hardware', 'hole', { ...label('hole'), kind: 'length', min: 1e-6, max: 1e6, when: (f) => ((f.kind === 'standoff' || f.kind === 'bracket' || f.kind === 'hook' || f.kind === 'seatpad') && f.holeMode === 'typed') || ((f.kind === 'cableclip' || f.kind === 'cablechannel') && f.baseStyle === 'screw') || (f.kind === 'boardpanel' && f.holeMode === 'typed' && f.screwHoles === true) || (f.kind === 'clamp' && (f.clampStyle === 'strap' || f.clampStyle === 'pclip') && f.holeMode === 'typed') });
for (const [k, min] of [['earLen', 1e-6], ['cboreD', 0], ['cboreDepth', 0]]) registerParamField('hardware', k, { ...label(k), kind: 'length', min, max: 1e6, when: (f) => f.kind === 'clamp' && (f.clampStyle === 'strap' || (k === 'earLen' && f.clampStyle === 'pclip')) });
L('length', ['drawerbox', 'clip', 'hinge', 'spline', 'honeypanel', 'openbox', 'seatpad', 'cleat', 'adhesive', 'zipslot', 'zipanchor', 'monitorplate', 'cablechannel', 'boardjoiner']); L('width', ['drawerbox', 'clip', 'hinge', 'bracket', 'hook', 'bearing', 'plainbearing', 'pulley', 'cableclip', 'honeypanel', 'openbox', 'clamp', 'handle', 'seatpad', 'adhesive', 'monitorplate', 'cablechannel', 'cablechain', 'boardpegs', 'boardpanel', 'slotpeg']); L('thick', ['clip', 'hinge', 'bracket', 'hook', 'honeypanel', 'cleat', 'monitorplate', 'cablechannel', 'spring', 'boardjoiner', 'clamp']); L('tip', ['clip', 'hook']); L('hook', ['clip', 'cablechannel']);
registerParamField('hardware', 'lead', { ...label('lead'), kind: 'angle', min: 5, max: 85, when: on('clip') });
registerParamField('hardware', 'ret', { ...label('ret'), kind: 'angle', min: 20, max: 90, when: on('clip') });
L('base', ['clip'], 0); L('clearance', ['clip', 'hinge', 'knob', 'bearing', 'plainbearing', 'pulley', 'spline', 'magnetpocket', 'clamp', 'handle', 'keyhole', 'zipslot', 'zipanchor', 'cablechannel', 'cablechain', 'nfcpocket', 'boardpegs', 'boardjoiner', 'slotback', 'wallpeg', 'slotpeg', 'drawerbox', 'tray'], 0, 100); L('wall', ['tray', 'adapter', 'drawerbox', 'standoff', 'clip', 'hinge', 'knob', 'bracket', 'hook', 'bearing', 'plainbearing', 'pulley', 'spline', 'cableclip', 'magnetpocket', 'openbox', 'clamp', 'handle', 'seatpad', ...WALLMOUNT_KINDS, 'fanmount', 'monitorplate', 'cablechannel', 'cablechain', 'nfcpocket', 'spring'], 1e-6, 1e5); registerParamField('hardware', 'allow', { ...label('allow'), kind: 'length', min: 0, max: 100, when: (f) => f.kind === 'clip' || f.kind === 'hinge' || f.kind === 'cablechannel' || f.kind === 'slotpeg' || pegLocked(f) });
L('gap', ['clip', 'hinge', 'spline', 'cableclip', 'clamp', 'cleat', 'cablechannel', 'tray'], 0);
L('keyD', ['keyhole'], 0); L('keyS', ['keyhole'], 0); L('travel', ['keyhole', 'slotback']); L('pocket', ['keyhole', 'slotback', 'wallpeg'], 0); L('headD', ['slotback', 'wallpeg']); L('neckD', ['slotback', 'wallpeg']); L('baseD', ['wallpeg']); L('tieW', ['zipslot', 'zipanchor']); L('tieT', ['zipslot', 'zipanchor']); L('spacing', ['zipslot', 'boardpegs', 'boardjoiner', 'boardpanel', 'slotback', 'wallpeg']);   // 0.15 MW.645
L('boardT', ['boardpegs', 'boardjoiner', 'boardpanel', 'slotpeg']); L('margin', ['boardpanel', 'slotpeg']); L('screwSpacing', ['boardpanel'], 0); L('bossD', ['boardpanel'], 0); L('standoff', ['boardpanel'], 0); L('bedW', ['boardpanel'], 0); L('bedD', ['boardpanel'], 0); L('wireD', ['boardpegs']); L('holeEdge', ['boardjoiner']); L('seam', ['boardjoiner'], 0);   // 0.15 MW.794 (holeD, clearance, wall, width and tipH are shared, see their lists)
registerParamField('hardware', 'columns', { ...label('columns'), kind: 'count', min: 1, max: SLOT_MAX, when: on('boardpegs', 'slotback') });   // board pegs take 1..6 (boardProblem says so)
registerParamField('hardware', 'bevel', { ...label('bevel'), kind: 'angle', min: BEVEL_MIN, max: BEVEL_MAX, when: on('cleat') });
registerParamField('hardware', 'knuckles', { ...label('knuckles'), kind: 'count', min: 3, max: 15, when: (f) => f.kind === 'hinge' && f.mode !== 'living' });
registerParamField('hardware', 'snap', { ...label('snap'), kind: 'number', min: 0, max: 60, when: (f) => f.kind === 'hinge' && f.mode === 'clickon' });   // 0.14 MW.460
L('strip', ['hinge']); L('stripW', ['hinge']);
registerParamField('hardware', 'fold', { ...label('fold'), kind: 'angle', min: 1, max: 360, when: (f) => f.kind === 'hinge' && f.mode === 'living' });
L('nozzle', ['hinge', 'spring']); L('layer', ['hinge', 'cablechain', 'nfcpocket']);
// 0.15 MW.677: the Printed spring's sizes (thick, wall and nozzle are shared with other kinds, see their lists).
for (const [k, min] of [['spStrip', 1e-6], ['spGap', 0.05], ['spHub', 1e-6], ['spBore', 0], ['spTab', 1e-6], ['spTabW', 1e-6], ['spHole', 0], ['spPitch', 1e-6], ['spSpan', 1e-6], ['spEnd', 1e-6], ['spLength', 1e-6], ['spCamber', 0], ['spEye', 1e-6], ['spOuter', 1e-6], ['spRing', 1e-6], ['spCurve', 0], ['spMinGap', 0]]) registerParamField('hardware', k, { ...label(k), kind: 'length', min, max: SPRING_MAX.size, when: (f) => f.kind === 'spring' && springShows(f, k) });
registerParamField('hardware', 'spTurns', { ...label('spTurns'), kind: 'number', min: 1, max: SPRING_MAX.turns, when: (f) => f.kind === 'spring' && f.spForm === 'spiral' });
registerParamField('hardware', 'spBends', { ...label('spBends'), kind: 'count', min: 1, max: SPRING_MAX.bends, when: (f) => f.kind === 'spring' && f.spForm === 'serpentine' });
registerParamField('hardware', 'spArms', { ...label('spArms'), kind: 'count', min: 2, max: SPRING_MAX.arms, when: (f) => f.kind === 'spring' && f.spForm === 'centering' });
L('tagD', ['nfcpocket']); L('tagT', ['nfcpocket']); L('headroom', ['nfcpocket'], 0); L('metalGap', ['nfcpocket']);   // 0.15 MW.671
registerParamField('hardware', 'coverLayers', { ...label('coverLayers'), kind: 'count', min: 1, max: NFC_MAX_LAYERS, when: on('nfcpocket') });
registerParamField('hardware', 'overhang', { ...label('overhang'), kind: 'angle', min: 1, max: 89, when: on('hinge') });
L('knuckle', ['hinge']); L('pin', ['hinge', 'handle', 'cablechain']);
registerParamField('hardware', 'holes', { ...label('holes'), kind: 'count', min: 0, max: 12, when: on('hinge', 'hook', 'cleat') });
L('fluteD', ['knob']); L('edgeS', ['knob']); L('skirt', ['knob'], 0); L('skirtH', ['knob', 'cablechannel']); L('pointW', ['knob']); L('pointH', ['knob']);
L('bore', ['knob', 'bearing', 'plainbearing', 'pulley']); L('flat', ['knob', 'pulley']); L('boreDepth', ['knob']); L('setH', ['knob', 'pulley']); L('setD', ['knob', 'pulley']);
registerParamField('hardware', 'flutes', { ...label('flutes'), kind: 'count', min: 6, max: 60, when: (f) => f.kind === 'knob' && f.grip === 'fluted' });
registerParamField('hardware', 'lobes', { ...label('lobes'), kind: 'count', min: 3, max: 8, when: (f) => f.kind === 'knob' && f.grip === 'lobed' });
L('legA', ['bracket']); L('legB', ['bracket']); L('first', ['bracket'], 0); L('pitch', ['bracket', 'cablechain'], 0); L('gussetT', ['bracket']);
registerParamField('hardware', 'slot', { ...label('slot'), kind: 'length', min: 1e-6, max: 1e6, when: (f) => f.kind === 'bracket' && f.holeShape === 'slot' });
registerParamField('hardware', 'corner', { ...label('corner'), kind: 'angle', min: 45, max: 135, when: on('bracket') });
registerParamField('hardware', 'holesA', { ...label('holesA'), kind: 'count', min: 0, max: 6, when: on('bracket') });
registerParamField('hardware', 'holesB', { ...label('holesB'), kind: 'count', min: 0, max: 6, when: on('bracket') });
registerParamField('hardware', 'rows', { ...label('rows'), kind: 'count', min: 1, max: SLOT_MAX, when: on('bracket', 'boardjoiner', 'slotback') });   // a bracket takes 1 or 2 (bracketProblem says so)
registerParamField('hardware', 'gussetSize', { ...label('gussetSize'), kind: 'number', min: 0.2, max: 1, when: (f) => f.kind === 'bracket' && f.gusset !== 'none' });
L('plateH', ['hook']); L('reach', ['hook', 'boardjoiner', 'slotpeg']); L('bend', ['hook', 'cablechain']); L('tipH', ['hook', 'boardpegs', 'slotpeg']); L('arm', ['hook', 'slotpeg']); L('radius', ['drawerbox', 'hook', 'openbox', 'monitorplate', 'boardpanel'], 0); L('armAt', ['hook'], 0); L('opening', ['hook'], 0);
registerParamField('hardware', 'lip', { ...label('lip'), kind: 'length', min: 0, max: 1e6, when: (f) => (f.kind === 'hook' && f.hookShape !== 'u') || f.kind === 'keyhole' || f.kind === 'slotback' || f.kind === 'wallpeg' });
registerParamField('hardware', 'od', { ...label('od'), kind: 'length', min: 1e-6, max: 1e6, when: (f) => f.kind === 'bearing' || f.kind === 'plainbearing' || (f.kind === 'pulley' && f.groove !== 'teeth') });   // MW.35: a toothed pulley's outside diameter is worked out
L('ball', ['bearing'], 0); L('chamfer', ['bearing', 'plainbearing'], 0); L('ridge', ['plainbearing']);   // 0.16 MW.1271
registerParamField('hardware', 'balls', { ...label('balls'), kind: 'count', min: 0, max: 200, when: on('bearing') });
L('root', ['spline']); L('toothH', ['spline']); L('toothW', ['spline'], 0); L('entry', ['spline'], 0); L('hubOd', ['spline', 'pulley']); L('hubLen', ['spline', 'pulley'], 0);
registerParamField('hardware', 'teeth', { ...label('teeth'), kind: 'count', min: 4, max: 40, when: on('spline') });
L('pipe', ['clamp']); L('play', ['clamp'], 0); registerParamField('hardware', 'pipe2', { ...label('pipe2'), kind: 'length', min: 0, max: 1e6, when: (f) => f.kind === 'clamp' && f.pipe2 > 0 });   // 0.15 MW.741
for (const k of ['cornerU', 'cornerV']) registerParamField('hardware', k, { ...label(k), kind: 'length', min: 1e-6, max: 1e6, when: (f) => f.kind === 'magnetpocket' && f.corners === true }); L('gripLen', ['handle']); L('bar', ['handle']); L('notch', ['handle'], 0);
for (const k of ['legT', 'legL', 'catchH', 'pegD', 'pegLen', 'lipD', 'lipT']) L(k, ['slotpeg']);   // 0.16 MW.1591
registerParamField('hardware', 'pegTilt', { ...label('pegTilt'), kind: 'angle', min: 0, max: 30, when: on('slotpeg') });
L('cable', ['cableclip']); L('baseT', ['cableclip', 'cablechannel', 'wallpeg']);   // 0.14 MW.187
L('run', ['cablechannel']); L('bed', ['cablechannel']); L('pieceLen', ['cablechannel'], 0); L('tongue', ['cablechannel']);   // 0.15 MW.650
registerParamField('hardware', 'endLen', { ...label('endlen'), kind: 'length', min: 0, max: 1e6, when: (f) => f.kind === 'cablechain' && chainEnded(f) });   // 0.16 MW.1459
registerParamField('hardware', 'coverT', { ...label('covert'), kind: 'length', min: 1e-6, max: 1e6, when: (f) => f.kind === 'cablechain' && chainEnded(f) && f.endCover === true });
registerParamField('hardware', 'links', { ...label('links'), kind: 'count', min: 2, max: CHAIN_MAX_LINKS, when: on('cablechain') });
registerParamField('hardware', 'count', { ...label('count'), kind: 'count', min: 1, max: SLOT_MAX, when: on('cableclip', 'wallpeg') });
registerParamField('hardware', 'mouth', { ...label('mouth'), kind: 'number', min: 0.3, max: 0.95, when: on('cableclip') });
registerParamField('hardware', 'pocketTurn', { get label() { return t('hardware.field.pocketturn'); }, kind: 'angle', min: -360, max: 360, when: (f) => f.kind === 'magnetpocket' && f.pocketShape === 'hex' });   // 0.16 MW.1552
L('magnetD', ['magnetpocket']); L('magnetH', ['magnetpocket']); L('wellD', ['magnetpocket'], 0); L('wellH', ['magnetpocket'], 0); L('cover', ['magnetpocket'], 0);
L('cell', ['honeypanel', 'fanmount']); L('cellWall', ['honeypanel']); L('rim', ['honeypanel']); L('skin', ['honeypanel'], 0); L('bottom', ['openbox', 'drawerbox'], 0);
// 0.16 MW.1596: the drawer box's own sizes
for (const k of ['topT', 'drWall', 'drFloor', 'railW', 'frontT', 'overlap', 'bevelW', 'frameW', 'frameD', 'pullZ', 'knobD', 'pullLen', 'pullClear', 'cupW', 'cupDepth', 'notchW', 'notchD']) registerParamField('hardware', k, { ...label(k), kind: 'length', min: k === 'pullZ' ? -1e6 : k === 'overlap' ? 0 : 1e-6, max: 1e6, when: (f) => f.kind === 'drawerbox' && drawerShows(f, k) });
// 0.16 MW.1728: the Insert tray's own sizes
for (const k of ['trFloor', 'trHigh', 'trRest', 'trL', 'trW', 'trDiv', 'trNotchW']) registerParamField('hardware', k, { ...label(k), kind: TRAY_COUNTS.includes(k) ? 'count' : 'length', min: TRAY_COUNTS.includes(k) ? 1 : TRAY_ZERO_OK.includes(k) ? 0 : 1e-6, max: TRAY_COUNTS.includes(k) ? 12 : 1e6, when: (f) => f.kind === 'tray' && trayShows(f, k) });
registerParamField('hardware', 'draft', { ...label('draft'), kind: 'angle', min: 0, max: 30, when: on('seatpad') });   // 0.14 MW.525
registerParamField('hardware', 'proud', { ...label('proud'), kind: 'length', min: 1e-6, max: 1e4, when: (f) => f.kind === 'seatpad' && !!f.bumper });   // 0.15 MW.649
L('ribT', ['standoff']); L('ribH', ['standoff'], 0); L('ribL', ['standoff']);   // ORS4.29
registerParamField('hardware', 'ribs', { ...label('ribs'), kind: 'count', min: 0, max: 6, when: on('standoff') });
registerParamField('hardware', 'ribAngle', { ...label('ribangle'), kind: 'angle', min: -3600, max: 3600, when: (f) => f.kind === 'standoff' && f.ribs > 0 });
// 0.15: slots on the perforated board and the tongues for them; the open box's cup, label holder and grip notch (listed only while used)
const only = (key, when, min = 1e-6) => registerParamField('hardware', key, { ...label(key), kind: 'length', min, max: 1e6, when });
const slotted = (f) => (f.kind === 'boardpanel' && f.boardHoles === 'slot') || (f.kind === 'boardpegs' && f.pegStyle === 'slots') || (f.kind === 'boardjoiner' && f.joinFor === 'slots');   // 0.16 MW.1066: the joiner's slot plate
only('slotH', (f) => slotted(f) || f.kind === 'slotpeg'); only('spacingUp', slotted);
const slottedBore = (f) => f.kind === 'clamp' && f.clampStyle !== 'strap' && f.slots === true;   // 0.16 MW.904: the clamp shares the name slotW
only('slotW', (f) => slotted(f) || slottedBore(f) || f.kind === 'slotpeg');
only('slotPitch', slottedBore); only('slotDepth', slottedBore);
only('standoffT', (f) => f.kind === 'clamp' && f.clampStyle === 'strap' && f.standoff === true);
for (const k of ['tongueT', 'tongueW', 'turnL']) only(k, (f) => f.kind === 'boardpegs' && f.pegStyle === 'slots');
for (const k of ['lockCatch', 'lockT']) only(k, pegLocked);   // 0.16: the lock tongue on round-hole pegs
for (const k of BOX_NUMBERS) only(k, (f) => f.kind === 'openbox' && openboxShows(f, k), k === 'boxFlat' ? 0 : 1e-6);
L('fanPitch', ['fanmount', 'fanblank'], 0); L('holeD', ['fanmount', 'fanblank', 'monitorplate', 'boardpegs', 'boardjoiner', 'boardpanel'], 0); L('openD', ['fanmount', 'fanblank'], 0); L('rib', ['fanmount']); L('air', ['fanmount']);   // 0.15 MW.646
registerParamField('hardware', 'guard', { ...label('guard'), kind: 'count', min: 0, max: GUARD_MAX, when: on('fanmount') });
// 0.16 MW.1627: the adapter's own sizes
for (const k of ADAPTER_FIELDS) {
  if (k === 'height' || k === 'wall') continue;
  const count = k.endsWith('Sides'), turn = k === 'adTurn', off = k === 'adOffX' || k === 'adOffY';
  registerParamField('hardware', k, { ...label(k), kind: turn ? 'angle' : count ? 'count' : 'length', min: turn ? -3600 : off ? -1e6 : count ? 3 : k.endsWith('Col') || k.endsWith('Rad') ? 0 : 1e-6, max: turn ? 3600 : count ? 64 : 1e6, when: (f) => f.kind === 'adapter' && adapterShows(f, k) });
}
registerParamField('hardware', 'angle', { ...label('angle'), kind: 'angle', min: -3600, max: 3600 });
// 0.15 MW.774: the pulley's own sizes (od, width, bore, flat, hubOd, hubLen, setH, setD, clearance and wall are shared, see their lists).
for (const [k, min] of [['vTop', 1e-6], ['grooveDepth', 1e-6], ['ropeD', 1e-6], ['seatD', 1e-6], ['seatW', 1e-6], ['lipW', 1e-6], ['seatFit', 0], ['collarD', 1e-6], ['collarH', 1e-6]]) registerParamField('hardware', k, { ...label(k), kind: 'length', min, max: 1e6, when: (f) => f.kind === 'pulley' && pulleyShows(f, k) });
registerParamField('hardware', 'boreTurn', { get label() { return t('gear.field.bore_turn'); }, kind: 'angle', min: -360, max: 360, when: (f) => f.kind === 'pulley' && pulleyShows(f, 'boreTurn') });   // 0.16 MW.1219
registerParamField('hardware', 'splines', { ...label('splines'), kind: 'count', min: 4, max: 60, when: (f) => f.kind === 'pulley' && pulleyShows(f, 'splines') });   // 0.16 MW.1116
registerParamField('hardware', 'splineRoot', { ...label('splineRoot'), kind: 'length', min: 1e-6, max: 1e6, when: (f) => f.kind === 'pulley' && pulleyShows(f, 'splineRoot') });
registerParamField('hardware', 'vAngle', { ...label('vAngle'), kind: 'angle', min: 10, max: 150, when: (f) => f.kind === 'pulley' && f.groove === 'v' });
// MW.35: the toothed pulley's sizes. Their names are their own: `teeth`, `toothW` and `clearance` already mean other things (spline, shaft hole).
for (const [k, kind, min, max] of [['beltTeeth', 'count', 10, 200], ['beltPitch', 'length', 1e-6, 1e6], ['toothR', 'length', 1e-6, 1e6], ['grooveBottomW', 'length', 1e-6, 1e6], ['toothAngle', 'angle', 0, 60], ['pitchOffset', 'length', 0, 1e6], ['toothFit', 'length', 0, 1e6], ['mateTeeth', 'count', 0, 200], ['centreDist', 'length', 1e-6, 1e6], ['beltT', 'length', 1e-6, 1e6], ['mateBore', 'length', 1e-6, 1e6], ['curveR', 'length', 1e-6, 1e6], ['flankR', 'length', 1e-6, 1e6], ['tipR', 'length', 0, 1e6]]) registerParamField('hardware', k, { ...label(k), kind, min, max, when: (f) => f.kind === 'pulley' && pulleyShows(f, k) });

/** The hole diameter of a standoff (mm): the table's clearance or tap drill for the screw, or the typed one; 0 for none. */
export function holeDiameter(f) {
  if (f.holeMode === 'none') return 0;
  if (f.holeMode === 'typed') return f.hole;
  const s = SCREWS[f.screw];
  return s ? (f.holeMode === 'clear' ? s.clear : s.tap) : NaN;
}

const R6 = (v) => +Number(v).toPrecision(6);
const BIG = 1e6;

/** [message key, values] when the sizes cannot make the hardware, else null. The words say what to change. */
export function hardwareProblem(f) {
  const pos = (v) => Number.isFinite(v) && v > 0;
  const nn = (v) => Number.isFinite(v) && v >= 0;
  if (!HARDWARE_KINDS.includes(f.kind)) return ['hardware.err.kind'];
  if (!pos(f.wall) || !nn(f.gap)) return ['hardware.err.positive'];
  if (f.kind === 'seatpad') return seatpadProblem(f, pos, nn);   // 0.14 MW.525
  if (f.kind === 'cablechannel') return channelProblem(f, pos, nn);   // 0.15 MW.650
  if (f.kind === 'cablechain') return chainProblem(f, pos, nn, SCREWS);
  if (FANPLATE_KINDS.includes(f.kind)) return fanplateProblem(f, pos, nn);   // 0.15 MW.646
  if (WALLMOUNT_KINDS.includes(f.kind)) return wallmountProblem(f, pos, nn, SCREWS, bracketHole);   // 0.15 MW.645
  if (f.kind === 'clamp') return clampProblem(f, pos, nn);   // 0.14 MW.459
  if (f.kind === 'handle') return handleProblem(f, pos, nn);
  if (f.kind === 'cableclip') return cableclipProblem(f, pos, nn);   // 0.14 MW.187
  if (f.kind === 'magnetpocket') return magnetProblem(f, pos, nn);
  if (f.kind === 'nfcpocket') return nfcProblem(f, pos, nn);   // 0.15 MW.671
  if (f.kind === 'spring') return springProblem(f);   // 0.15 MW.677
  if (f.kind === 'honeypanel') return honeyProblem(f, pos, nn);
  if (f.kind === 'openbox') return openboxProblem(f, pos, nn);
  if (f.kind === 'drawerbox') return drawerProblem(f);   // 0.16 MW.1596
  if (f.kind === 'tray') return trayProblem(f);   // 0.16 MW.1728
  if (f.kind === 'adapter') return adapterProblem(f);   // 0.16 MW.1627
  if (f.kind === 'knob') return knobProblem(f, pos, nn);
  if (f.kind === 'pulley') {   // 0.15 MW.774
    const bad = pulleyProblem(f, pos, nn, SCREWS, PULLEY_SHAFTS, KNOB_SCREWS);
    return bad && bad[0] === 'hardware.err.pulley_drive_second' ? [bad[0], { why: t(bad[1].why[0], bad[1].why[1] || {}) }] : bad;   // MW.889: the second pulley's own refusal, in words
  }
  if (f.kind === 'bracket') return bracketProblem(f, pos, nn);
  if (f.kind === 'hook') return hookProblem(f, pos, nn);
  if (f.kind === 'bearing') return bearingProblem(f, pos, nn);
  if (f.kind === 'plainbearing') return plainProblem(f);   // 0.16 MW.1271
  if (f.kind === 'spline') return splineProblem(f, pos, nn);
  if (f.kind === 'standoff') {
    if (!HARDWARE_SHAPES.includes(f.shape) || !HARDWARE_HOLES.includes(f.holeMode)) return ['hardware.err.kind'];
    if (!(pos(f.size) && pos(f.height) && nn(f.depth) && nn(f.stud) && nn(f.flange) && nn(f.fillet) && pos(f.studH) && pos(f.flangeT))) return ['hardware.err.positive'];
    const hd = holeDiameter(f);
    if (f.holeMode !== 'none' && !pos(hd)) return ['hardware.err.positive'];
    const circ = f.shape === 'hex' ? f.size * 2 / Math.sqrt(3) : f.size;
    if (f.holeMode !== 'none') {
      const room = f.size - 2 * f.wall;
      if (hd > room + 1e-9) return ['hardware.err.hole_wide', { hole: R6(hd), max: R6(Math.max(room, 0)), wall: R6(f.wall) }];
      if (f.depth > f.height + 1e-9) return ['hardware.err.hole_deep', { max: R6(f.height) }];
    }
    if (f.stud > 0) {
      if (f.stud > f.size - 2 * f.wall + 1e-9) return ['hardware.err.stud_wide', { max: R6(Math.max(f.size - 2 * f.wall, 0)) }];
    }
    if (f.flange > 0) {
      if (f.flange <= circ + 1e-9) return ['hardware.err.flange_small', { min: R6(circ) }];
      if (f.flangeT > f.height + 1e-9) return ['hardware.err.flange_thick', { max: R6(f.height) }];
    }
    { const rp = standoffRibProblem(f, pos, nn, circ); if (rp) return rp; }   // ORS4.29
    if (f.fillet > 0) {
      if (f.shape !== 'round') return ['hardware.err.fillet_round'];
      if (!(f.flange > 0)) return ['hardware.err.fillet_flange'];
      if (f.fillet > (f.flange - f.size) / 2 + 1e-9) return ['hardware.err.fillet_wide', { max: R6((f.flange - f.size) / 2) }];
      if (f.fillet > f.height - f.flangeT + 1e-9) return ['hardware.err.fillet_high', { max: R6(f.height - f.flangeT) }];
    }
    return null;
  }
  if (f.kind === 'clip') {
    if (!(pos(f.length) && pos(f.width) && pos(f.thick) && pos(f.tip) && pos(f.hook) && nn(f.base) && nn(f.fillet) && nn(f.clearance) && Number.isFinite(f.allow) && f.allow >= 0)) return ['hardware.err.positive'];
    if (!(Number.isFinite(f.lead) && f.lead >= 5 && f.lead <= 85 && Number.isFinite(f.ret) && f.ret >= 20 && f.ret <= 90)) return ['hardware.err.angles'];
    if (f.tip > f.thick + 1e-9) return ['hardware.err.tip'];
    const g = clipGeometry(f);
    if (g.x0 < 0.05 * f.length - 1e-9) return ['hardware.err.hook_long', { max: R6(Math.max(0, hookMax(f))) }];
    if (f.fillet > 0) {
      if (!(f.base > 0)) return ['hardware.err.fillet_block'];
      if (f.fillet > f.thick + 1e-9) return ['hardware.err.fillet_big', { max: R6(f.thick) }];
      if (f.fillet > g.x0 - 1e-9) return ['hardware.err.hook_long', { max: R6(Math.max(0, hookMax(f))) }];
    }
    if (f.catch && !(f.clearance >= 0)) return ['hardware.err.positive'];
    return null;
  }
  // hinge
  if (!HARDWARE_MODES.includes(f.mode)) return ['hardware.err.kind'];
  if (f.mode === 'living') return livingProblem(f, pos);   // 0.14 MW.460
  if (!(pos(f.length) && pos(f.width) && pos(f.thick) && pos(f.knuckle) && pos(f.pin) && nn(f.clearance))) return ['hardware.err.positive'];
  if (f.mode === 'clickon' && !(Number.isFinite(f.snap) && f.snap >= 0 && f.snap <= 60)) return ['hardware.err.snap'];
  if (!(Number.isInteger(f.knuckles) && f.knuckles >= 3 && f.knuckles <= 15 && f.knuckles % 2 === 1)) return ['hardware.err.knuckles'];
  if (!(Number.isInteger(f.holes) && f.holes >= 0 && f.holes <= 12)) return ['hardware.err.positive'];
  if ((f.mode === 'inplace' || f.mode === 'clickon') && !(f.clearance > 0)) return ['hardware.err.inplace_zero'];
  const kn = (f.knuckle - f.pin) / 2 - f.clearance;
  if (kn < f.wall - 1e-9) return ['hardware.err.knuckle_thin', { wall: R6(f.wall), have: R6(Math.max(kn, 0)) }];
  if (f.thick > f.knuckle + 1e-9) return ['hardware.err.leaf_thick', { max: R6(f.knuckle) }];
  const kw = (f.length - (f.knuckles - 1) * f.clearance) / f.knuckles;
  if (kw < f.wall - 1e-9) return ['hardware.err.knuckle_narrow', { wall: R6(f.wall), have: R6(Math.max(kw, 0)) }];
  if (f.width <= f.knuckle / 2 + f.clearance) return ['hardware.err.leaf_narrow'];
  if (f.holes > 0) {
    const s = SCREWS[f.screw];
    if (!s) return ['hardware.err.kind'];
    const dk = 2 * s.d, depth = (dk - s.clear) / 2;
    if (depth > f.thick - 0.4 + 1e-9) return ['hardware.err.csk_thin', { min: R6(depth + 0.4) }];
    const room = (f.width - f.knuckle / 2 - f.clearance);
    if (dk + 2 > room + 1e-9) return ['hardware.err.csk_narrow'];
    if (f.holes * (dk + 2) > f.length + 1e-9) return ['hardware.err.csk_many', { max: Math.floor(f.length / (dk + 2)) }];
  }
  return null;
}

/** The knob's sizes derived from its fields: the shaft hole's reach from the axis, the least wall, the flute width. */
export function knobFacts(f) {
  const R = f.size / 2;
  const af = f.bore + 2 * f.clearance;
  const boreR = f.shaft === 'hex' ? af / Math.sqrt(3) : f.bore / 2 + f.clearance;   // the farthest the hole reaches from the axis
  const notch = f.grip === 'fluted' || f.grip === 'lobed' ? f.fluteD : 0;
  const wall = R - boreR - notch;
  const across = f.shaft === 'hex' ? af : f.bore + 2 * f.clearance;
  const flatToFar = f.shaft === 'd' ? f.flat + f.clearance : NaN;   // the flat stays where it was typed; the round part and the far side take the clearance
  const sd = f.setScrew === 'none' ? 0 : f.setScrew === 'typed' ? f.setD : (SCREWS[f.screw] ? SCREWS[f.screw].tap : NaN);
  // closed-form volume where the outline is a circle or a cosine lobed one (no fluted, the scallops have no simple area)
  let volume = NaN;
  if (f.grip !== 'fluted') {
    let area;
    if (f.grip === 'lobed') { const a = R - f.fluteD / 2, b = f.fluteD / 2; area = Math.PI * (a * a + b * b / 2); } else area = Math.PI * R * R;
    let v = area * f.height;
    if (f.edge !== 'none' && f.grip !== 'lobed') {
      const r = f.edgeS;
      v -= f.edge === 'chamfer' ? 2 * Math.PI * (R - r / 3) * r * r / 2 : (() => { const A = r * r * (1 - Math.PI / 4); return 2 * Math.PI * (R - r + r * r * r / 6 / A) * A; })();
    } else if (f.edge !== 'none') v = NaN;
    if (f.skirt > 0) v += Math.PI * (f.skirt * f.skirt / 4 - R * R) * f.skirtH;
    if (f.grip === 'pointer') v += f.pointW * (R - (f.edge !== 'none' ? f.edgeS : 0)) * f.pointH;
    let hole;
    if (f.shaft === 'round') hole = Math.PI * boreR * boreR;
    else if (f.shaft === 'hex') hole = Math.sqrt(3) / 2 * af * af;
    else { const rr = boreR, d = (-f.bore / 2 + f.flat) - 0; hole = Math.PI * rr * rr - (rr * rr * Math.acos(d / rr) - d * Math.sqrt(Math.max(rr * rr - d * d, 0))); }
    v -= hole * f.boreDepth;
    volume = v;
  }
  return { volume, wall, boreR, across, flatToFar, setScrewD: sd, flutePitch: f.grip === 'fluted' ? Math.PI * f.size / f.flutes : NaN };
}

const rad = (d) => d * Math.PI / 180;
/** The bracket's screw hole: hd (the hole), dk (the widest, at the inside face: the countersink's head, 2 x the nominal), depth (of the 90° cone), slot (travel), long (end to end along the leg). */
export function bracketHole(f) {
  const s = SCREWS[f.screw];
  const hd = f.holeMode === 'typed' ? f.hole : s ? s.clear : NaN;
  const nom = f.holeMode === 'typed' ? f.hole : s ? s.d : NaN;
  const csk = f.holeShape === 'countersunk';
  const dk = csk ? 2 * nom : hd;
  const slot = f.holeShape === 'slot' ? f.slot : 0;
  return { hd, dk, depth: csk ? (dk - hd) / 2 : 0, slot, long: slot + dk };
}

/**
 * The bracket's corner geometry and hole places. Leg A lies along +x on y = 0..thick; leg B leaves the outer corner at `corner` degrees. The inside corner
 * is `e` = thick / tan(corner / 2) from the outer corner along each leg; hole places are measured from it. { e, lenA, lenB (each leg from the inside corner),
 * k (where a fillet starts along a leg), hole, A, B: centre distances from the inside corner }.
 */
export function bracketGeometry(f) {
  const tn = Math.tan(rad(f.corner) / 2), e = f.thick / tn, H = bracketHole(f);
  const lenA = f.legA - e, lenB = f.legB - e;
  const centres = (n, len) => {
    if (!(n > 0)) return [];
    let p = f.pitch;
    if (!(p > 0)) p = n > 1 ? (len - H.hd - H.long / 2 - f.first) / (n - 1) : 0;
    return Array.from({ length: n }, (_, i) => f.first + i * p);
  };
  return { e, tn, lenA, lenB, k: f.fillet > 0 ? f.fillet / tn : 0, hole: H, A: centres(f.holesA, lenA), B: centres(f.holesB, lenB) };
}

/** Across the width, the hole rows' centres (mm from one side): one row in the middle, or two at a quarter and three quarters. */
export const bracketRows = (f) => (f.rows === 2 ? [f.width / 4, 3 * f.width / 4] : [f.width / 2]);
/** The gusset's z ranges across the width. */
export const bracketGussetZ = (f) => (f.gusset === 'middle' ? [[f.width / 2 - f.gussetT / 2, f.width / 2 + f.gussetT / 2]] : f.gusset === 'edges' ? [[0, f.gussetT], [f.width - f.gussetT, f.width]] : []);

function bracketProblem(f, pos, nn) {
  if (!BRACKET_MODES.includes(f.holeMode) || !BRACKET_SHAPES.includes(f.holeShape) || !BRACKET_GUSSETS.includes(f.gusset)) return ['hardware.err.bracket_choice'];
  if (!(pos(f.legA) && pos(f.legB) && pos(f.width) && pos(f.thick) && nn(f.fillet) && nn(f.first) && nn(f.pitch) && pos(f.gussetT) && pos(f.slot) && pos(f.hole))) return ['hardware.err.positive'];
  if (!(Number.isFinite(f.corner) && f.corner >= 45 && f.corner <= 135)) return ['hardware.err.bracket_corner'];
  if (!(Number.isInteger(f.holesA) && Number.isInteger(f.holesB) && f.holesA >= 0 && f.holesB >= 0 && f.holesA <= 6 && f.holesB <= 6) || !(f.rows === 1 || f.rows === 2)) return ['hardware.err.bracket_count'];
  if (!(Number.isFinite(f.gussetSize) && f.gussetSize >= 0.2 && f.gussetSize <= 1)) return ['hardware.err.bracket_gsize'];
  const g = bracketGeometry(f);
  const minLeg = Math.min(g.lenA, g.lenB);
  if (!(minLeg > 1e-9)) return ['hardware.err.bracket_leg', { min: R6(g.e) }];
  if (f.fillet > 0 && f.fillet > minLeg * g.tn + 1e-9) return ['hardware.err.bracket_fillet', { max: R6(minLeg * g.tn) }];
  const H = g.hole;
  const nHoles = f.holesA + f.holesB;
  if (nHoles > 0) {
    if (!(H.hd > 0)) return ['hardware.err.kind'];
    if (H.depth > f.thick - 0.4 + 1e-9) return ['hardware.err.csk_thin', { min: R6(H.depth + 0.4) }];
    const room = f.width / f.rows - 2 * f.wall;
    if (H.dk > room + 1e-9) return ['hardware.err.bracket_hole_wide', { hole: R6(H.dk), max: R6(Math.max(room, 0)), wall: R6(f.wall) }];
  }
  const legs = [['A', f.holesA, g.A, g.lenA], ['B', f.holesB, g.B, g.lenB]];
  for (const [name, n, cs, len] of legs) {
    for (let i = 0; i < n; i++) {
      if (cs[i] - H.long / 2 < g.k - 1e-9) return ['hardware.err.bracket_hole_corner', { leg: name, n: i + 1, min: R6(g.k + H.long / 2) }];
      if (cs[i] + H.long / 2 > len + 1e-9) return ['hardware.err.bracket_hole_off', { leg: name, n: i + 1, max: R6(len - H.long / 2) }];
      if (i > 0 && cs[i] - cs[i - 1] < H.long + 1e-3) return ['hardware.err.bracket_hole_overlap', { leg: name, n: i + 1, min: R6(H.long) }];
    }
  }
  if (f.gusset !== 'none') {
    const zr = bracketGussetZ(f);
    if (f.gusset === 'middle' ? f.gussetT >= f.width - 1e-9 : 2 * f.gussetT >= f.width - 1e-9) return ['hardware.err.bracket_gusset_thick', { max: R6(f.gusset === 'middle' ? f.width : f.width / 2) }];
    const s = f.gussetSize * minLeg;
    const rows = bracketRows(f);
    for (const [name, n, cs] of legs) {
      for (let i = 0; i < n; i++) {
        if (cs[i] - H.long / 2 >= s - 1e-9) continue;
        for (let r = 0; r < rows.length; r++) {
          const lo = rows[r] - H.dk / 2, hi = rows[r] + H.dk / 2;
          if (zr.some(([a, b]) => lo < b - 1e-9 && hi > a + 1e-9)) return ['hardware.err.bracket_gusset_hole', { leg: name, n: r * n + i + 1 }];
        }
      }
    }
  }
  return null;
}

/** The bracket's read-out: outside sizes, every hole's place from the inside corner, and the closed-form volume (NaN with a fillet and a gusset together). 64-bit. */
export function bracketFacts(f) {
  const g = bracketGeometry(f), H = g.hole, th = rad(f.corner), t = f.thick;
  const holes = [];
  for (const [name, cs] of [['A', g.A], ['B', g.B]]) for (let r = 0; r < (f.rows === 2 ? 2 : 1); r++) cs.forEach((c, i) => holes.push({ leg: name, n: r * cs.length + i + 1, at: c, fromCorner: c + g.e }));
  const d = [Math.cos(th), Math.sin(th)], nin = [Math.sin(th), -Math.cos(th)];
  const pts = [[0, 0], [f.legA, 0], [f.legA, t], [g.e, t], [f.legB * d[0] + t * nin[0], f.legB * d[1] + t * nin[1]], [f.legB * d[0], f.legB * d[1]]];
  let area = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; });
  area = Math.abs(area) / 2;
  if (f.fillet > 0) area += f.fillet * f.fillet * (1 / g.tn - (Math.PI - th) / 2);
  let v = area * f.width;
  const s = f.gussetSize * Math.min(g.lenA, g.lenB);
  if (f.gusset !== 'none') v += (f.fillet > 0 ? NaN : 0.5 * s * s * Math.sin(th)) * f.gussetT * (f.gusset === 'edges' ? 2 : 1);
  const nH = (f.holesA + f.holesB) * (f.rows === 2 ? 2 : 1);
  if (nH > 0 && H.hd > 0) {
    const R = H.dk / 2, r = H.hd / 2, h = H.depth;
    let one = Math.PI * r * r * t + H.slot * H.hd * t;
    if (h > 0) one += Math.PI * h / 3 * (R * R + R * r + r * r) - Math.PI * r * r * h + H.slot * h * (R - r);
    v -= nH * one;
  }
  return { volume: v, holes, e: g.e, hole: H.hd, slotLong: H.slot > 0 ? H.slot + H.hd : 0, outside: [f.legA, f.legB, f.width, t], gussetSize: f.gusset === 'none' ? 0 : s };
}

/** The hook's screw hole: always countersunk on the front face (90° cone, head 2 x the nominal, as the hinge and the bracket do). */
export function hookHole(f) {
  const s = SCREWS[f.screw];
  const hd = f.holeMode === 'typed' ? f.hole : s ? s.clear : NaN;
  const nom = f.holeMode === 'typed' ? f.hole : s ? s.d : NaN;
  const dk = 2 * nom;
  return { hd, dk, depth: (dk - hd) / 2 };
}

/**
 * The hook's INSIDE path (the face a coat or cable rests on) as segments, in the outline's x, y. It starts half a plate thickness inside the plate (the `stub`,
 * covered by the plate), runs along the arm's top face to the bend, round the bend (inside radius `bend`) and up the tip (J: ends half a tip thickness below the
 * tip's top, where the round end starts), or (U) up the far side, round a second bend and back along the loop's underside into the plate. The solid lies on the
 * outer side of the path; its thickness at arc length s (from the plate's front face) is the linear taper arm -> tip (U: arm -> tip at the middle -> arm).
 * Returns { segs: [{ kind, len, s0, ... }], S (length from the front face), yT (arm's top face), cx, top (the hook's highest point), thickAt(s) }.
 */
export function hookSegments(f) {
  const th = f.thick, R = f.bend, u = f.hookShape === 'u', yT = f.armAt + f.arm, cx = f.reach - R, x0 = th / 2;
  const segs = [];
  const line = (a, b, n, stub = false) => segs.push({ kind: 'line', a, b, n, len: Math.hypot(b[0] - a[0], b[1] - a[1]), stub });
  const arc = (c, a0, a1) => segs.push({ kind: 'arc', c, R, a0, a1, len: R * (a1 - a0), stub: false });
  line([x0, yT], [th, yT], [0, -1], true);
  line([th, yT], [cx, yT], [0, -1]);
  arc([cx, yT + R], -Math.PI / 2, 0);
  if (u) {
    const yb = yT + R, yt = yT + f.tipH - R, ym = (yb + yt) / 2;
    line([f.reach, yb], [f.reach, ym], [1, 0]); line([f.reach, ym], [f.reach, yt], [1, 0]);
    arc([cx, yt], 0, Math.PI / 2);
    line([cx, yT + f.tipH], [th, yT + f.tipH], [0, 1]);
    line([th, yT + f.tipH], [x0, yT + f.tipH], [0, 1], true);
  } else line([f.reach, yT + R], [f.reach, yT + f.tipH - f.tip / 2], [1, 0]);
  const main = segs.filter((g) => !g.stub);
  const S = main.reduce((a, g) => a + g.len, 0);
  for (let i = 0, a = 0; i < main.length; i++) { main[i].s0 = a; a += main[i].len; }
  segs[0].s0 = -th / 2;
  if (u) segs[segs.length - 1].s0 = S;
  const thickAt = (sv) => {
    const q = Math.min(1, Math.max(0, sv / S));
    return f.arm + (f.tip - f.arm) * (u ? 1 - Math.abs(2 * q - 1) : q);
  };
  return { segs, S, yT, cx, u, top: u ? yT + f.tipH + f.arm : yT + f.tipH, thickAt };
}

/** The hook's point at distance d along a segment, and the outward unit normal there. */
function hookPoint(g, d) {
  if (g.kind === 'line') { const q = g.len > 0 ? d / g.len : 0; return { p: [g.a[0] + (g.b[0] - g.a[0]) * q, g.a[1] + (g.b[1] - g.a[1]) * q], n: g.n }; }
  const a = g.a0 + d / g.R;
  return { p: [g.c[0] + g.R * Math.cos(a), g.c[1] + g.R * Math.sin(a)], n: [Math.cos(a), Math.sin(a)] };
}

/**
 * The hook's outline (counter-clockwise points, x, y) with arcs in `nArc` facets per quarter, and the lip's bump as its own small polygon (or null).
 * The plate is not in it (it is the rectangle 0..thick by 0..plateH).
 */
export function hookOutline(f, nArc = 16) {
  const G = hookSegments(f), ins = [], out = [];
  for (const g of G.segs) {
    const n = g.kind === 'arc' ? Math.max(2, Math.round(nArc * (g.a1 - g.a0) / (Math.PI / 2))) : 1;
    for (let i = 0; i <= n; i++) {
      if (i === 0 && ins.length) continue;
      const q = hookPoint(g, g.len * i / n), tt = G.thickAt(g.s0 + g.len * i / n);
      ins.push(q.p); out.push([q.p[0] + q.n[0] * tt, q.p[1] + q.n[1] * tt]);
    }
  }
  let pts;
  if (G.u) pts = [...ins, ...out.reverse()];
  else {
    const e = ins[ins.length - 1], r = f.tip / 2, cap = [];
    for (let i = 1; i < 2 * Math.max(4, Math.round(nArc / 2)); i++) { const a = Math.PI - Math.PI * i / (2 * Math.max(4, Math.round(nArc / 2))); cap.push([e[0] + r + r * Math.cos(a), e[1] + r * Math.sin(a)]); }
    pts = [...ins, ...cap, ...out.reverse()];
  }
  let A = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; A += p[0] * q[1] - q[0] * p[1]; });
  if (A < 0) pts.reverse();
  let lip = null;
  if (!G.u && f.lip > 0) {
    const yE = G.yT + f.tipH - f.tip / 2, ov = 0.5 * Math.min(f.arm, f.tip);
    lip = [[f.reach + ov, yE], [f.reach - f.lip, yE], [f.reach, yE - f.lip], [f.reach + ov, yE - f.lip]];
    // (f.reach - lip, yE) to (f.reach, yE - lip): the bump's underside is 45 degrees, its top face is flat where the round end begins
  }
  return { pts, lip, G };
}

/** The hook's holes: centres above (always) and below (holes = 2) the arm, distance from the plate's lower end; `m` is the centre's distance from its plate end. */
export function hookHolePlaces(f) {
  const H = hookHole(f), m = H.dk / 2 + f.wall;
  const list = [{ n: 1, where: 'above', y: f.plateH - m }];
  if (f.holes === 2) list.push({ n: 2, where: 'below', y: m });
  return { H, m, list };
}

function hookProblem(f, pos, nn) {
  if (!HOOK_SHAPES.includes(f.hookShape) || !BRACKET_MODES.includes(f.holeMode)) return ['hardware.err.hook_choice'];
  if (!(pos(f.plateH) && pos(f.width) && pos(f.thick) && pos(f.reach) && pos(f.bend) && pos(f.tipH) && pos(f.arm) && pos(f.tip) && nn(f.radius) && nn(f.lip) && nn(f.armAt) && nn(f.opening) && pos(f.hole))) return ['hardware.err.positive'];
  if (!(f.holes === 1 || f.holes === 2)) return ['hardware.err.hook_count'];
  const u = f.hookShape === 'u';
  const thickest = Math.max(f.arm, f.tip);
  if (f.bend < thickest / 2 - 1e-9) return ['hardware.err.hook_bend', { min: R6(thickest / 2) }];
  if (f.reach < f.thick + f.bend - 1e-9) return ['hardware.err.hook_reach', { min: R6(f.thick + f.bend) }];
  const minTip = u ? 2 * f.bend : f.bend + f.tip / 2;
  if (f.tipH < minTip - 1e-9) return ['hardware.err.hook_tip_low', { min: R6(minTip) }];
  const opening = f.reach - f.thick - (u ? 0 : f.lip);
  if (opening < f.opening - 1e-9 || !(opening > 0)) return ['hardware.err.hook_opening', { have: R6(opening), min: R6(f.opening) }];
  if (!u && f.lip > f.tipH - f.tip / 2 - f.bend + 1e-9) return ['hardware.err.hook_lip_long', { max: R6(Math.max(0, f.tipH - f.tip / 2 - f.bend)) }];
  const { H, list } = hookHolePlaces(f);
  if (!(H.hd > 0)) return ['hardware.err.kind'];
  if (H.depth > f.thick - 0.4 + 1e-9) return ['hardware.err.csk_thin', { min: R6(H.depth + 0.4) }];
  const room = f.width - 2 * f.wall;
  if (H.dk > room + 1e-9) return ['hardware.err.hook_hole_wide', { hole: R6(H.dk), max: R6(Math.max(room, 0)), wall: R6(f.wall) }];
  if (f.radius > Math.min(f.plateH, f.width) / 2 + 1e-9) return ['hardware.err.hook_radius', { max: R6(Math.min(f.plateH, f.width) / 2) }];
  const G = hookSegments(f);
  if (u && G.top > f.plateH - f.radius + 1e-9) return ['hardware.err.hook_tall', { max: R6(Math.max(0, f.plateH - f.radius - f.armAt - 2 * f.arm)) }];
  if (f.armAt < f.radius - 1e-9 || f.armAt + f.arm > f.plateH - f.radius + 1e-9) return ['hardware.err.hook_corner', { radius: R6(f.radius) }];
  const need = H.dk + 2 * f.wall;
  if (f.plateH < f.armAt + f.arm + need - 1e-9) return ['hardware.err.hook_plate_short', { min: R6(f.armAt + f.arm + need) }];
  if (f.holes === 2 && f.armAt < need - 1e-9) return ['hardware.err.hook_arm_low', { min: R6(need) }];
  for (const h of list) {
    const lo = h.y - H.dk / 2, hi = h.y + H.dk / 2;
    if (hi > f.armAt + 1e-9 && lo < G.top - 1e-9) return [u ? 'hardware.err.hook_shadow_loop' : 'hardware.err.hook_shadow_tip', { n: h.n, where: h.where, min: R6(G.top + H.dk + f.wall) }];
  }
  return null;
}

/**
 * The hook's read-out, closed form (64-bit): opening (plate's front face to the tip's inside, less the lip), the overall size, the outline's area and the
 * volume. Area: along the inside path each straight piece adds length x mean thickness; each arc adds the annulus sector, (t + t^2 / 2R) ds.
 */
export function hookFacts(f) {
  const G = hookSegments(f), u = G.u, H = hookHole(f);
  let area = f.plateH * f.thick;
  for (const g of G.segs) {
    if (g.stub) continue;
    const t0 = G.thickAt(g.s0), t1 = G.thickAt(g.s0 + g.len);
    area += g.len * (t0 + t1) / 2;
    if (g.kind === 'arc') area += g.len * (t0 * t0 + t0 * t1 + t1 * t1) / 3 / (2 * f.bend);
  }
  if (!u) { area += Math.PI * f.tip * f.tip / 8; area += f.lip * f.lip / 2; }
  const arcEnd = G.segs.filter((g) => !g.stub).slice(0, 2).reduce((a, g) => a + g.len, 0);
  const maxX = f.reach + Math.max(G.thickAt(arcEnd), f.tip);
  let v = area * f.width - 4 * (1 - Math.PI / 4) * f.radius * f.radius * f.thick;
  const n = f.holes === 2 ? 2 : 1;
  if (H.hd > 0) {
    const R = H.dk / 2, r = H.hd / 2, h = H.depth;
    v -= n * (Math.PI * r * r * f.thick + Math.PI * h / 3 * (R * R + R * r + r * r) - Math.PI * r * r * h);
  }
  return { volume: v, area, opening: f.reach - f.thick - (u ? 0 : f.lip), overall: [maxX, Math.max(f.plateH, G.top), f.width], top: G.top, holes: hookHolePlaces(f).list, hole: H.hd, length: G.S };
}

function knobProblem(f, pos, nn) {
  if (!KNOB_GRIPS.includes(f.grip) || !KNOB_EDGES.includes(f.edge) || !KNOB_SHAFTS.includes(f.shaft) || !KNOB_SCREWS.includes(f.setScrew)) return ['hardware.err.kind'];
  if (!(pos(f.size) && pos(f.height) && pos(f.bore) && pos(f.boreDepth) && nn(f.clearance) && nn(f.skirt) && pos(f.fluteD) && pos(f.edgeS) && pos(f.skirtH) && pos(f.pointW) && pos(f.pointH) && pos(f.flat) && pos(f.setH) && pos(f.setD))) return ['hardware.err.positive'];
  if (f.grip === 'fluted' && !(Number.isInteger(f.flutes) && f.flutes >= 6 && f.flutes <= 60)) return ['hardware.err.knob_flutes'];
  if (f.grip === 'lobed' && !(Number.isInteger(f.lobes) && f.lobes >= 3 && f.lobes <= 8)) return ['hardware.err.knob_lobes'];
  const R = f.size / 2;
  if (f.grip === 'fluted') {
    const c = 0.4 * Math.PI * f.size / f.flutes;   // half the flute's width (0.8 of the pitch)
    if (f.fluteD > c + 1e-9) return ['hardware.err.knob_flute_deep', { max: R6(c) }];
  }
  if (f.grip === 'lobed' && f.fluteD > R / 2 + 1e-9) return ['hardware.err.knob_flute_deep', { max: R6(R / 2) }];
  if (f.edge !== 'none' && (f.edgeS > f.height / 2 + 1e-9 || f.edgeS > R / 2 + 1e-9)) return ['hardware.err.knob_edge', { max: R6(Math.min(f.height / 2, R / 2)) }];
  if (f.skirt > 0) {
    if (f.skirt <= f.size + 1e-9) return ['hardware.err.knob_skirt', { min: R6(f.size) }];
    if (f.skirtH >= f.height - 1e-9) return ['hardware.err.knob_skirt_high', { max: R6(f.height) }];
  }
  if (f.grip === 'pointer' && f.pointW >= R + 1e-9) return ['hardware.err.knob_point', { max: R6(R) }];
  if (f.shaft === 'd' && !(f.flat < f.bore - 1e-9 && f.flat >= f.bore / 2 - 1e-9)) return ['hardware.err.knob_flat', { min: R6(f.bore / 2), max: R6(f.bore) }];
  const K = knobFacts(f);
  if (K.wall < f.wall - 1e-9) return ['hardware.err.knob_wall', { have: R6(Math.max(K.wall, 0)), wall: R6(f.wall) }];
  if (f.boreDepth > f.height - f.wall + 1e-9) return ['hardware.err.knob_bore_deep', { max: R6(Math.max(f.height - f.wall, 0)) }];
  if (f.setScrew !== 'none') {
    if (!SCREWS[f.screw] && f.setScrew === 'tap') return ['hardware.err.kind'];
    const sd = K.setScrewD;
    if (!(sd > 0)) return ['hardware.err.positive'];
    if (f.setH + sd / 2 > f.boreDepth + 1e-9) return ['hardware.err.knob_set_high', { max: R6(Math.max(f.boreDepth - sd / 2, 0)) }];
    if (f.setH - sd / 2 < -1e-9) return ['hardware.err.knob_set_low', { min: R6(sd / 2) }];
  }
  return null;
}

/** The longest hook depth that still fits the beam (the return face must start at least 5 % of the length from the root). */
function hookMax(f) {
  let lo = 0, hi = f.length * 4;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (clipGeometry({ ...f, hook: mid }).x0 >= 0.05 * f.length) lo = mid; else hi = mid; }
  return lo;
}

/**
 * The clip's profile in its own x (along the beam, root at 0, tip at `length`) and z (up from the bottom, which is flat on the plane).
 * The top face tapers from `thick` to `tip`; the hook stands `hook` above the tip thickness, its lead-in ramp comes down to the tip, its
 * return face goes back to the top face at the return angle (90° = square). Returns { xp (the peak), x0 (where the return face leaves the top),
 * zTop(x), peak (height) }.
 */
export function clipGeometry(f) {
  const { length: Lg, thick: tr, tip: tt, hook: y } = f;
  const s = (tt - tr) / Lg;
  const zTop = (x) => tr + s * x;
  const xp = Lg - y / Math.tan(f.lead * Math.PI / 180);
  let x0;
  if (f.ret >= 89.999) x0 = xp;
  else {
    const k = Math.tan(f.ret * Math.PI / 180);   // the return face: z = tt + y - (xp - x) k
    x0 = (tt + y - k * xp - tr) / (s - k);
  }
  return { xp, x0, zTop, peak: tt + y, s };
}

/** F(q): how much stiffer than the prismatic beam of the root thickness the beam is when it tapers to q x the root thickness (deflection ratio, 1 at q = 1). */
export function taperFactor(q) {
  if (!(q > 0)) return Infinity;
  const a = 1 - q;
  if (a < 0.05) {   // near the prismatic beam: Simpson on the integrand, the closed form loses digits
    const n = 2000, h = 1 / n; let s = 0;
    const g = (u) => (1 - u) ** 2 / (1 - a * u) ** 3;
    for (let i = 0; i <= n; i++) s += g(i * h) * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2);
    return 3 * s * h / 3;
  }
  return 3 * (2 * q - q * q / 2 - Math.log(q) - 1.5) / (a ** 3);
}

/**
 * Closed-form facts of the clip, a first estimate from the textbook rectangular cantilever (not a design check):
 * strain at the root = 1.5 t y / (L² F(q)), F the taper factor (1 for a beam of constant thickness).
 * { strain (percent), deflection, factor, over (allowed typed and passed), slot: [x, y] (the catch's slot: the hook's size + 2 clearance), hookSpan }.
 */
export function clipFacts(f) {
  const g = clipGeometry(f);
  const F = taperFactor(f.tip / f.thick);
  const strain = 100 * 1.5 * f.thick * f.hook / (f.length * f.length * F);
  const span = f.length - g.x0;
  return { strain, deflection: f.hook, factor: F, over: f.allow > 0 && strain > f.allow, slot: [span + 2 * f.clearance, f.width + 2 * f.clearance], hookSpan: span, peakX: g.xp, x0: g.x0 };
}

/** The hinge's sizes: knuckle width, barrel radius, the bore, the pin and the knuckle wall. */
export function hingeFacts(f) {
  const kw = (f.length - (f.knuckles - 1) * f.clearance) / f.knuckles;
  return { knuckleWidth: kw, barrel: f.knuckle / 2, bore: f.pin + 2 * f.clearance, pin: f.pin, wallAround: (f.knuckle - f.pin) / 2 - f.clearance, shells: f.mode === 'separate' ? 3 : 2 };
}

/** 0.14 MW.460: the living hinge's refusals: a strip thinner than the leaf, a strip with some length, a fold angle, a leaf wider than the strip. */
function livingProblem(f, pos) {
  if (!(pos(f.length) && pos(f.width) && pos(f.thick) && pos(f.strip) && pos(f.stripW) && pos(f.fold))) return ['hardware.err.positive'];
  if (!HINGE_RELIEFS.includes(f.relief)) return ['hardware.err.kind'];
  if (!(f.fold >= 1 && f.fold <= 360)) return ['hardware.err.fold'];
  if (f.strip >= f.thick - 1e-9) return ['hardware.err.strip_thick', { max: R6(f.thick) }];
  if (f.holes > 0) return ['hardware.err.living_holes'];
  if (f.relief !== 'flat' && f.width <= f.thick - f.strip + 1e-9) return ['hardware.err.leaf_narrow'];
  return null;
}

/**
 * 0.14 MW.460: the living hinge's sizes, 64-bit. The strip's length across the bend is the arc it bends along, so the bend radius is stripW / fold (fold in radians)
 * and the outer fibre's strain = strip / (2 x radius) = strip x fold / (2 x stripW), as a percent. `over` against the typed allowed strain (0 = none typed).
 */
export function livingFacts(f) {
  const th = f.fold * Math.PI / 180, radius = f.stripW / th, strain = 100 * f.strip / (2 * radius);
  return { radius, strain, over: f.allow > 0 && strain > f.allow, fold: f.fold };
}

/**
 * 0.14 MW.460: the click-on clip's sizes, 64-bit. The clip is a ring (outside radius R, bore pin/2 + clearance) open upward by `opening` = pin x (1 - snap/100): the pin
 * must push each arm out by (pin - opening)/2. An arm is a beam held at the ring's horizontal diameter and free at the lip, its length the arc between them along the
 * mean radius, its thickness R - bore radius. Its strain is the snap clip's own formula for a beam of one thickness (factor 1): 100 x 1.5 x t x deflection / L^2.
 */
export function clickonFacts(f) {
  const R = f.knuckle / 2, rb = f.pin / 2 + f.clearance, rm = (R + rb) / 2, opening = f.pin * (1 - f.snap / 100);
  const lip = Math.asin(Math.min(1, opening / 2 / rm)), arm = rm * (Math.PI / 2 - lip), t = R - rb, defl = (f.pin - opening) / 2;
  const strain = 100 * 1.5 * t * defl / (arm * arm);
  return { opening, narrower: f.pin - opening, deflection: defl, arm, armThick: t, strain, over: f.allow > 0 && strain > f.allow, bore: 2 * rb };
}

/**
 * 0.14 MW.460: the print check of a hinge: a list of lines { code, at: [x, y, z] in the hinge's own frame (pin along x, the print position: z up), size?, have?, min? },
 * empty when it will print. Inputs are the feature's nozzle (line width), layer, overhang (°); `least` is the least gap (mm per side), by default twice the layer.
 *   gap     the clearance is under the least gap (a hinge that moves or clicks: separate, in place, click-on)
 *   thin    the pin (or the strip of a living hinge) is thinner than two lines; a click-on clip's arm too
 *   touch   in place, the gap between two neighbouring knuckles is under one layer: they print fused
 *   steep   a bore's ceiling is steeper than the overhang angle over a span longer than 12 lines (a shorter one the printer bridges); not for the click-on clip, whose mouth opens the ceiling
 */
export function hingeCheck(f, { least } = {}) {
  const out = [];
  const lines = 2 * f.nozzle, gapMin = Number.isFinite(least) && least > 0 ? least : 2 * f.layer;
  const living = f.mode === 'living', R = f.knuckle / 2, zc = R;
  if (living) {
    if (f.strip < lines - 1e-9) out.push({ code: 'thin', at: [f.length / 2, 0, f.strip], size: f.strip, min: lines, what: 'strip' });
    return out;
  }
  const kw = (f.length - (f.knuckles - 1) * f.clearance) / f.knuckles, seam = (i) => i * (kw + f.clearance) - f.clearance / 2;
  if (f.clearance < gapMin - 1e-9) out.push({ code: 'gap', at: [seam(1), 0, zc], size: f.clearance, min: gapMin });
  if (f.pin < lines - 1e-9) out.push({ code: 'thin', at: [f.length / 2, 0, zc], size: f.pin, min: lines, what: 'pin' });
  if (f.mode === 'clickon') {
    const arm = clickonFacts(f).armThick;
    if (arm < lines - 1e-9) out.push({ code: 'thin', at: [kw * 1.5 + f.clearance, -(R + f.pin / 2 + f.gap), zc - R], size: arm, min: lines, what: 'arm' });
  }
  if (f.mode === 'inplace' && f.clearance < f.layer - 1e-9) out.push({ code: 'touch', at: [seam(1), 0, zc], size: f.clearance, min: f.layer });
  const rb = f.pin / 2 + f.clearance, span = 2 * rb * Math.cos(f.overhang * Math.PI / 180);
  if (f.mode !== 'clickon' && span > 12 * f.nozzle + 1e-9) out.push({ code: 'steep', at: [kw / 2 + (f.mode === 'separate' ? 0 : kw + f.clearance), 0, zc + rb], size: span, min: 12 * f.nozzle, angle: f.overhang });
  return out;
}

/** Whether Properties lists a hinge number now: each mode shows its own. */
export function hingeShows(f, k) {
  const living = f.mode === 'living';
  switch (k) {
    case 'snap': return f.mode === 'clickon';
    case 'allow': return f.mode === 'clickon' || living;
    case 'strip': case 'stripW': case 'fold': return living;
    case 'knuckles': case 'knuckle': case 'pin': case 'clearance': case 'gap': case 'holes': case 'wall': return !living;
    default: return true;
  }
}

/** ORS4.29: how many ribs a standoff may have. */
export const RIB_COUNTS = [0, 2, 3, 4, 6];
/** The height of a standoff's ribs (mm): the typed one, or two thirds of the height when ribH is 0. */
export const ribHeight = (f) => (f.ribH > 0 ? f.ribH : f.height * 2 / 3);
/** Thickness of a rib at its top (mm): each side leans in by the draft the wall rule gave (`ribDraft`, °; 0 = straight sides). 64-bit. */
export const ribTopT = (f) => f.ribT - 2 * ribHeight(f) * Math.tan((f.ribDraft || 0) * Math.PI / 180);
/** ORS4.29: [key, values] when the ribs cannot be made, else null. Ribs are refused thicker than the boss wall, taller than the boss and, on a flange, reaching past it. */
function standoffRibProblem(f, pos, nn, circ) {
  if (f.ribs === undefined || f.ribs === 0) return null;   // a feature switched from another kind has none yet
  if (!RIB_COUNTS.includes(f.ribs)) return ['hardware.err.rib_count'];
  if (!(pos(f.ribT) && nn(f.ribH) && pos(f.ribL) && Number.isFinite(f.ribAngle))) return ['hardware.err.positive'];
  if (f.ribT > f.wall + 1e-9) return ['hardware.err.rib_thick', { max: R6(f.wall), wall: R6(f.wall) }];
  const h = ribHeight(f);
  if (h > f.height + 1e-9) return ['hardware.err.rib_high', { max: R6(f.height) }];
  if (!(ribTopT(f) > 1e-6)) return ['hardware.err.rib_draft', { draft: R6(f.ribDraft), max: R6(Math.atan(f.ribT / (2 * h)) * 180 / Math.PI) }];
  if (f.flange > 0 && circ / 2 + f.ribL > f.flange / 2 + 1e-9) return ['hardware.err.rib_long', { max: R6(Math.max(0, f.flange / 2 - circ / 2)) }];
  if (f.ribT > circ * Math.PI / f.ribs * 0.9) return ['hardware.err.rib_crowd'];
  return null;
}

/** The closed-form volume of the standoff (mm³): what the facets approach as the Curves setting rises. 64-bit. */
export function standoffFacts(f) {
  const hex = f.shape === 'hex';
  const bodyA = hex ? Math.sqrt(3) / 2 * f.size * f.size : Math.PI / 4 * f.size * f.size;
  let v = bodyA * f.height;
  if (f.flange > 0) v += (Math.PI / 4 * f.flange * f.flange - bodyA) * f.flangeT;
  if (f.stud > 0) v += Math.PI / 4 * f.stud * f.stud * f.studH;
  if (f.fillet > 0 && !hex && f.flange > 0) {
    const r = f.fillet, A = r * r * (1 - Math.PI / 4);
    const cx = (r * r * r / 2 - Math.PI * r * r / 4 * (r - 4 * r / (3 * Math.PI))) / A;   // distance of the centroid from the body wall
    v += 2 * Math.PI * (f.size / 2 + cx) * A;
  }
  const hd = holeDiameter(f);
  const depth = f.depth > 0 ? Math.min(f.depth, f.height) : f.height;
  if (hd > 0) v -= Math.PI / 4 * hd * hd * depth;
  return { volume: v, ribsLeftOut: f.ribs > 0, hole: hd, across: f.size, circum: hex ? f.size * 2 / Math.sqrt(3) : f.size, height: f.height + (f.stud > 0 ? f.studH : 0) };
}

/**
 * 0.14 MW.138: the bearing's derived sizes (mm), all in 64-bit. The balls sit on the pitch circle (radius (bore + od) / 4) at half the width. Each ring has a
 * round groove of radius `ball / 2 + clearance` about that circle. The rings' facing walls are `ringGap` apart: as close as leaves `wall` of material between the
 * groove and each face (never closer than twice the clearance), so there is as much groove floor under each ball as the width allows.
 * { pitch (radius), ball, groove (radius), count, auto (the count that fits), ringGap, reach (groove's half height where it meets the ring's wall), ringWall
 * (radial, groove to bore or outside), sideWall, between (least gap between neighbouring balls), under (height of a ball's lowest point above the bed) }
 */
export function bearingGeometry(f) {
  const pitch = (f.bore + f.od) / 4;
  const ball = f.ball > 0 ? f.ball : 0.6 * (f.od - f.bore) / 2;
  const groove = ball / 2 + f.clearance;
  const side = f.width / 2 - f.wall;
  const ringGap = 2 * Math.max(f.clearance, Math.sqrt(Math.max(0, (groove - side) * (groove + side))), side > 0 ? 0 : groove);
  const reach = Math.sqrt(Math.max(0, (groove - ringGap / 2) * (groove + ringGap / 2)));
  const between = (n) => 2 * pitch * Math.sin(Math.PI / n) - ball;
  let auto = Math.floor(Math.PI * 2 * pitch / (ball + 2 * f.clearance + 0.2));
  if (!Number.isFinite(auto) || auto < 0) auto = 0;
  auto = Math.min(auto, 200);
  while (auto >= 3 && between(auto) < f.clearance - 1e-9) auto--;
  const count = f.balls > 0 ? f.balls : auto;
  return { pitch, ball, groove, count, auto, ringGap, reach, ringWall: pitch - groove - f.bore / 2, sideWall: f.width / 2 - reach, between: count > 1 ? between(count) : Infinity, under: (f.width - ball) / 2 };
}

function bearingProblem(f, pos, nn) {
  if (!BEARING_RACES.includes(f.race)) return ['hardware.err.bearing_choice'];
  if (!(pos(f.bore) && pos(f.od) && pos(f.width) && nn(f.ball) && nn(f.chamfer) && nn(f.clearance))) return ['hardware.err.positive'];
  if (!(f.clearance > 0)) return ['hardware.err.bearing_clearance'];
  if (!(Number.isInteger(f.balls) && f.balls >= 0 && f.balls <= 200)) return ['hardware.err.bearing_count'];
  if (!(f.od > f.bore)) return ['hardware.err.bearing_od', { bore: R6(f.bore) }];
  const g = bearingGeometry(f);
  if (g.ringWall < f.wall - 1e-9) return ['hardware.err.bearing_wall', { have: R6(Math.max(g.ringWall, 0)), wall: R6(f.wall) }];
  if (f.race === 'closed' && g.ball > f.width - 2 * f.wall + 1e-9) return ['hardware.err.bearing_ball_wide', { ball: R6(g.ball), max: R6(Math.max(f.width - 2 * f.wall, 0)), wall: R6(f.wall) }];
  if (f.race === 'open' && g.ball > f.width + 1e-9) return ['hardware.err.bearing_ball_out', { ball: R6(g.ball), width: R6(f.width) }];
  if (g.ringGap > 0.8 * g.ball + 1e-9) return ['hardware.err.bearing_held', { gap: R6(g.ringGap), ball: R6(g.ball) }];
  if (g.count < 3) return ['hardware.err.bearing_few'];
  if (g.between < f.clearance - 1e-9) return ['hardware.err.bearing_touch', { n: g.count, max: g.auto }];
  const chMax = Math.min(g.ringWall, f.width / 2);
  if (f.chamfer > chMax + 1e-9) return ['hardware.err.bearing_chamfer', { max: R6(chMax) }];
  return null;
}

/**
 * 0.14 MW.138: the bearing's closed-form volumes (mm³). Each ring is its rectangle section turned about the axis, less the part of the groove's circle that
 * lies in it (Pappus: area times the path of its centroid), less the two 45° edge chamfers. An open race also loses the straight part above the ball centre.
 */
export function bearingFacts(f) {
  const g = bearingGeometry(f), w = f.width, rg = g.groove, a = g.ringGap / 2, rp = g.pitch;
  const seg = rg * rg * Math.acos(Math.min(1, a / rg)) - a * g.reach;   // the circle's segment beyond the ring's wall
  const mom = 2 / 3 * g.reach ** 3;                                    // its area x the centroid's distance from the groove's centre
  const wallR = [rp - a, rp + a];
  const ring = (inner) => {
    const [r0, r1] = inner ? [f.bore / 2, wallR[0]] : [wallR[1], f.od / 2];
    const sg = inner ? -1 : 1;
    let v = Math.PI * (r1 * r1 - r0 * r0) * w;
    const grooveV = 2 * Math.PI * (rp * seg + sg * mom);
    if (f.race === 'open') {
      v -= grooveV / 2;
      const x1 = rg, x0 = a;   // straight up from the groove's widest point: x0..x1 from the pitch circle, over the upper half
      v -= 2 * Math.PI * (rp + sg * (x0 + x1) / 2) * (x1 - x0) * (w / 2);
    } else v -= grooveV;
    const c = f.chamfer, rc = inner ? f.bore / 2 + c / 3 : f.od / 2 - c / 3;
    v -= 2 * (2 * Math.PI * rc * c * c / 2);
    return v;
  };
  const inner = ring(true), outer = ring(false), ballV = Math.PI / 6 * g.ball ** 3;
  return { ...g, inner, outer, ballVolume: ballV, volume: inner + outer + g.count * ballV };
}

/** 0.14 MW.138: the spline's sizes: root and tip radius of the shaft and of the hole (grown by the clearance on every side), the tooth width. */
export function splineGeometry(f) {
  const r = f.root / 2, tw = f.toothW > 0 ? f.toothW : Math.PI * f.root / f.teeth / 2, c = f.clearance;
  return { r, R: r + f.toothH, width: tw, holeRoot: r + c, holeTip: r + f.toothH + c, holeWidth: tw + 2 * c, hubWall: f.hubOd / 2 - (r + f.toothH + c) };
}

/** Area of a splined outline: the root disc and `n` straight-sided teeth of width `w` out to radius `R` (R >= root radius >= w / 2). */
export function splineArea(n, r, R, w) {
  const h = w / 2;
  const F = (x) => h * Math.sqrt(Math.max(0, (x - h) * (x + h))) + x * x * Math.asin(Math.min(1, h / x));
  return Math.PI * r * r + n * (F(R) - F(r));
}

function splineProblem(f, pos, nn) {
  if (!SPLINE_PIECES.includes(f.piece)) return ['hardware.err.spline_choice'];
  if (!(pos(f.root) && pos(f.toothH) && nn(f.toothW) && pos(f.length) && nn(f.clearance) && nn(f.entry) && pos(f.hubOd) && pos(f.hubLen))) return ['hardware.err.positive'];
  if (!(Number.isInteger(f.teeth) && f.teeth >= 4 && f.teeth <= 40)) return ['hardware.err.spline_teeth'];
  if (f.op === 'cut' && f.piece !== 'hub') return ['hardware.err.spline_cut'];
  const g = splineGeometry(f);
  // neighbouring teeth must leave a gap at the root, and neighbouring slots of the hole a land between them
  const maxShaft = 2 * g.r * Math.sin(Math.PI / f.teeth) * 0.98;
  const maxHole = 2 * g.holeRoot * Math.sin(Math.PI / f.teeth) * 0.98 - 2 * f.clearance;
  const max = f.piece === 'shaft' ? maxShaft : Math.min(maxShaft, maxHole);
  if (g.width > max + 1e-9) return ['hardware.err.spline_teeth_wide', { width: R6(g.width), max: R6(Math.max(max, 0)) }];
  const len = f.piece === 'shaft' ? f.length : f.piece === 'hub' ? f.hubLen : Math.min(f.length, f.hubLen);
  const eMax = Math.min(f.toothH, len / 2);
  if (f.entry > eMax + 1e-9) return ['hardware.err.spline_entry', { max: R6(eMax) }];
  if (f.piece !== 'shaft' && f.op !== 'cut') {
    const have = g.hubWall;
    if (have < f.wall - 1e-9 || !(have > f.entry)) return ['hardware.err.spline_hub', { have: R6(Math.max(have, 0)), wall: R6(f.wall), min: R6(2 * (g.holeTip + Math.max(f.wall, f.entry + 0.1))) }];
  }
  return null;
}

/** 0.14 MW.138: the spline's closed-form volumes (mm³): the shaft as a prism, the hub as a disc less the grown prism, and the two 45° entry chamfers
 *  (the shaft's end by Simpson's rule over the outline clipped to the shrinking circle, the hole's mouth as a cone). */
export function splineFacts(f) {
  const g = splineGeometry(f), e = f.entry;
  const full = splineArea(f.teeth, g.r, g.R, g.width);
  let end = full * e;
  if (e > 0) {
    const n = 64, step = e / n; let s = 0;
    for (let i = 0; i <= n; i++) s += splineArea(f.teeth, g.r, g.R - i * step, g.width) * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2);
    end = s * step / 3;
  }
  const shaft = full * (f.length - e) + end;
  const holeArea = splineArea(f.teeth, g.holeRoot, g.holeTip, g.holeWidth);
  const mouth = e > 0 ? Math.PI / 3 * e * ((g.holeTip + e) ** 2 + (g.holeTip + e) * g.holeTip + g.holeTip ** 2) - holeArea * e : 0;
  const hole = holeArea * f.hubLen + mouth;
  const hub = Math.PI * f.hubOd * f.hubOd / 4 * f.hubLen - hole;
  return { ...g, shaft, hub, hole, area: full, holeArea, volume: f.piece === 'shaft' ? shaft : f.piece === 'hub' ? hub : shaft + hub };
}

// ---------------------------------------------------------------- 0.14 MW.187: cable clip, magnet pocket, honeycomb panel, open box
/** The cable clip's sizes (mm): inner and outer ring radius, the mouth's width, the ring centres' x, the base's two ends and the screw hole's x (or null). The rings
 *  sit with their inside bottom on the base's top face; the rings and base together are centred on x = 0. */
export function cableclipGeometry(f) {
  const r = f.cable / 2, R = r + f.wall, pitch = 2 * R + f.gap, n = f.count;
  const tab = f.baseStyle === 'screw' ? f.hole + 2 * Math.max(f.wall, 1.5) : 0;
  const rings = 2 * R + (n - 1) * pitch, length = rings + tab;
  const x0 = -length / 2;
  return { r, R, pitch, mouth: f.mouth * f.cable, centres: Array.from({ length: n }, (_, i) => x0 + R + i * pitch), x0, x1: x0 + length, length, tab, holeX: tab > 0 ? x0 + rings + tab / 2 : null, zc: f.baseT + r, height: f.baseT + r + Math.sqrt((R - f.mouth * r) * (R + f.mouth * r)) };   // the highest points are the mouth's two lips
}

function cableclipProblem(f, pos, nn) {
  if (!CLIP_BASES.includes(f.baseStyle)) return ['hardware.err.cableclip_choice'];
  if (!(pos(f.cable) && pos(f.width) && pos(f.baseT) && nn(f.gap) && pos(f.hole))) return ['hardware.err.positive'];
  if (!(Number.isInteger(f.count) && f.count >= 1 && f.count <= 6)) return ['hardware.err.cableclip_count'];
  if (!(Number.isFinite(f.mouth) && f.mouth >= 0.3 && f.mouth <= 0.95)) return ['hardware.err.cableclip_mouth'];
  if (f.baseStyle === 'screw' && f.hole > f.width - 2 + 1e-9) return ['hardware.err.cableclip_hole', { max: R6(Math.max(f.width - 2, 0)) }];
  return null;
}

/** The cable clip's read-out and closed-form volume (64-bit): base rectangle plus, per ring, the annulus above the base's top face less the mouth's strip. */
export function cableclipFacts(f) {
  const g = cableclipGeometry(f), { r, R } = g, h = g.mouth / 2;
  const seg = R * R * Math.acos(r / R) - r * Math.sqrt((R - r) * (R + r));   // of the outer disc, below the base's top face
  const F = (x) => h * Math.sqrt((x - h) * (x + h)) + x * x * Math.asin(h / x);
  const ring = Math.PI * (R - r) * (R + r) - seg - (F(R) - F(r));
  const volume = (g.length * f.baseT + f.count * ring) * f.width - (g.holeX === null ? 0 : Math.PI / 4 * f.hole * f.hole * f.baseT);
  return { ...g, volume };
}

/** The magnet pocket's sizes (mm): pocket and well diameter, the depth where the pocket starts, where the magnet's seat is and the total depth. */
export function magnetGeometry(f) {
  const pocket = f.magnetD + f.clearance, well = f.wellD > 0 ? f.wellD : 0.6 * f.magnetD, wellH = well > 0 ? f.wellH : 0;
  return { pocket, well, wellH, top: f.cover, seat: f.cover + f.magnetH, depth: f.cover + f.magnetH + wellH,
    // 0.16 MW.1552: a six-sided pocket is `pocket` across its flats; `turn` is its own turn plus the step's
    shape: f.pocketShape === 'hex' ? 'hex' : 'round', turn: (f.pocketTurn || 0) + (f.angle || 0) };
}

function magnetProblem(f, pos, nn) {
  if (!(pos(f.magnetD) && pos(f.magnetH) && nn(f.clearance) && nn(f.wellD) && nn(f.wellH) && nn(f.cover))) return ['hardware.err.positive'];
  const g = magnetGeometry(f);
  if (g.shape === 'hex' && !Number.isFinite(f.pocketTurn || 0)) return ['hardware.err.positive'];
  if (g.wellH > 0 && !(g.well < g.pocket - 1e-9)) return [g.shape === 'hex' ? 'hardware.err.magnet_well_hex' : 'hardware.err.magnet_well', { max: R6(g.pocket) }];
  return null;
}

/** 'through' | 'thin' | 'ok' for the thinnest wall `least` (mm) against the least wall asked for. The mesh keeps 32-bit vertices: 1e-4 mm of slack. */
export const wallState = (least, min) => (least <= 1e-4 ? 'through' : least < min - 1e-4 ? 'thin' : 'ok');

/** The pocket's volume as typed (mm³), for a pocket wholly inside the part. */
export function magnetFacts(f) {
  const g = magnetGeometry(f);
  return { ...g, volume: g.shape === 'hex' ? pocketArea(g.pocket, 'hex') * f.magnetH + pocketArea(g.well, 'round') * g.wellH : Math.PI / 4 * (g.pocket * g.pocket * f.magnetH + g.well * g.well * g.wellH) };
}

function honeyProblem(f, pos, nn) {
  if (!(pos(f.length) && pos(f.width) && pos(f.thick) && pos(f.cell) && pos(f.cellWall) && pos(f.rim) && nn(f.skin))) return ['hardware.err.positive'];
  if (!CELL_TURNS.includes(f.cellTurn)) return ['hardware.err.honey_turn'];
  if (f.skin >= f.thick - 1e-9) return ['hardware.err.honey_skin', { max: R6(f.thick) }];
  if (2 * f.rim + f.cell > Math.min(f.length, f.width) + 1e-9) return ['hardware.err.honey_none'];
  return null;
}

/** The honeycomb panel's closed-form volume for `n` whole cells (the kernel lays them out), and the share of the solid panel's material it uses. */
export function honeyFacts(f, n) {
  const solid = f.length * f.width * f.thick;
  const volume = solid - n * Math.sqrt(3) / 2 * f.cell * f.cell * (f.thick - f.skin);
  return { volume, share: volume / solid };
}

/** The open box's corner radii (mm): the outside one, limited to half the shorter side, and the inside one (radius - wall, never below 0). */
export function openboxGeometry(f) {
  const half = Math.min(f.length, f.width) / 2, radius = Math.min(f.radius, half);
  return { radius, limited: f.radius > half + 1e-9, inner: Math.max(0, radius - f.wall), inLength: f.length - 2 * f.wall, inWidth: f.width - 2 * f.wall, inHeight: f.height - f.bottom };
}

function openboxProblem(f, pos, nn) {
  if (f.boxShape === 'round') return openboxExtrasProblem(f);   // 0.15: a cup
  if (!(pos(f.length) && pos(f.width) && pos(f.height) && nn(f.radius) && nn(f.bottom))) return ['hardware.err.positive'];
  const max = Math.min(f.length, f.width) / 2;
  if (f.wall >= max - 1e-9) return ['hardware.err.openbox_wall', { max: R6(max) }];
  if (f.bottom >= f.height - 1e-9) return ['hardware.err.openbox_bottom', { max: R6(f.height) }];
  return openboxExtrasProblem(f);   // 0.15: label holder, grip notch
}

/** The open box's closed-form volume (mm³): the rounded outline's prism less the inner one above the bottom. */
export function openboxFacts(f) {
  const g = openboxGeometry(f), area = (l, w, r) => l * w - (4 - Math.PI) * r * r;
  const label = f.labelOn === true ? labelVolume(f) : 0;
  if (f.boxShape === 'round') {   // a notch in a curved wall has no closed form: no volume then
    const r = f.boxD / 2 - f.wall;
    return { ...g, limited: false, round: true, inD: 2 * r, inHeight: g.inHeight, volume: f.gripOn === true ? NaN : cupArea(f) * f.height - Math.PI * r * r * g.inHeight + label };
  }
  const notch = f.gripOn === true ? notchGeometry(f).area * f.wall : 0;
  return { ...g, volume: area(f.length, f.width, g.radius) * f.height - area(g.inLength, g.inWidth, g.inner) * g.inHeight + label - notch };
}

/** Read one hardware from a file (untrusted); `c` is part.js's reader context. Throws Error with a plain message. */
export function readHardware(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  need(HARDWARE_KINDS.includes(f.kind), 'hardware.file.bad.kind');
  need(HARDWARE_OPS.includes(f.op), 'model.file.bad.the_operation');
  if (f.kind === 'boardpegs') {   // 0.15 MW.794: the kind's own words for a bad value
    need(f.pegStyle === undefined || PEG_STYLES.includes(f.pegStyle), 'hardware.file.bad.boardpegs');
    need(f.lower === undefined || typeof f.lower === 'boolean', 'hardware.file.bad.boardpegs');
    need(f.columns === undefined || (Number.isInteger(f.columns) && f.columns >= 1 && f.columns <= PEG_MAX_COLUMNS), 'hardware.file.bad.boardpegs');
    for (const k of ['holeD', 'spacing', 'boardT', 'clearance', 'tipH', 'wireD', 'width', 'wall']) need(f[k] === undefined || num(f[k], 0, BIG), 'hardware.file.bad.boardpegs');
  }
  if (f.kind === 'boardpanel') {   // 0.15: the perforated board's own words for a bad value
    need(f.screwHoles === undefined || typeof f.screwHoles === 'boolean', 'hardware.file.bad.boardpanel');
    need(f.holeMode === undefined || BOARD_HOLE_MODES.includes(f.holeMode), 'hardware.file.bad.boardpanel');
    need(f.holeShape === undefined || BOARD_HOLE_SHAPES.includes(f.holeShape), 'hardware.file.bad.boardpanel');
    need(f.screw === undefined || (typeof f.screw === 'string' && Object.hasOwn(SCREWS, f.screw)), 'hardware.file.bad.boardpanel');
    for (const k of ['width', 'height', 'boardT', 'holeD', 'spacing', 'margin', 'radius', 'hole', 'screwSpacing', 'bossD', 'standoff', 'bedW', 'bedD']) need(f[k] === undefined || num(f[k], 0, BIG), 'hardware.file.bad.boardpanel');
  }
  if (f.kind === 'boardjoiner') {   // 0.15 MW.805: the kind's own words for a bad value
    need(f.joinStyle === undefined || JOIN_STYLES.includes(f.joinStyle), 'hardware.file.bad.boardjoiner');
    need(f.rows === undefined || (Number.isInteger(f.rows) && f.rows >= 1 && f.rows <= JOIN_MAX_ROWS), 'hardware.file.bad.boardjoiner');
    for (const k of ['holeD', 'spacing', 'boardT', 'clearance', 'holeEdge', 'seam', 'thick', 'reach', 'length', 'wall', 'slotW', 'slotH', 'spacingUp']) need(f[k] === undefined || num(f[k], 0, BIG), 'hardware.file.bad.boardjoiner');
    need(f.joinFor === undefined || f.joinFor === 'slots', 'hardware.file.bad.boardjoiner');   // 0.16 MW.1066: written only for slots; an older reader keeps its known fields only, so it reads the joiner as round holes
  }
  need(Array.isArray(f.at) && f.at.length === 2 && f.at.every((v) => num(v, -1e9, 1e9)), 'hardware.file.bad.at');
  need(f.angle === undefined || num(f.angle, -3600, 3600), 'hardware.file.bad.at');
  const plane = (() => { try { return c.readPlane(f.plane, c.ids, c.types); } catch (e) { throw new Error(t('hardware.file.bad.plane', { name: g.name, problem: String(e.message).replace(/\.$/, '') })); } })();
  const d = HARDWARE_DEFAULTS.hardware(f.kind);
  need(f.ribs === undefined || RIB_COUNTS.includes(f.ribs), 'hardware.file.bad.size');   // ORS4.29
  for (const k of ['ribT', 'ribH', 'ribL']) need(f[k] === undefined || num(f[k], 0, BIG), 'hardware.file.bad.size');
  need(f.ribAngle === undefined || num(f.ribAngle, -3600, 3600), 'hardware.file.bad.size');
  for (const k of PULLEY_NUMBERS) need(f[k] === undefined || num(f[k], 0, BIG), f.kind === 'pulley' ? 'hardware.file.bad.pulley' : 'hardware.file.bad.size');   // 0.15 MW.774, MW.35: the pulley's own words
  need(f.toothForm === undefined || PULLEY_FORMS.includes(f.toothForm), 'hardware.file.bad.pulley');   // MW.35
  need(f.groove === undefined || PULLEY_GROOVES.includes(f.groove), 'hardware.file.bad.choice');
  need(f.centre === undefined || PULLEY_CENTRES.includes(f.centre), 'hardware.file.bad.choice');
  need(f.collar === undefined || PULLEY_COLLARS.includes(f.collar), 'hardware.file.bad.choice');
  need(f.ribDraft === undefined || num(f.ribDraft, 0, 30), 'hardware.file.bad.size');
  for (const k of ['size', 'height', 'depth', 'stud', 'studH', 'flange', 'flangeT', 'fillet', 'length', 'width', 'thick', 'tip', 'hook', 'base', 'clearance', 'knuckle', 'pin', 'wall', 'gap', 'hole', 'fluteD', 'edgeS', 'skirt', 'skirtH', 'pointW', 'pointH', 'bore', 'flat', 'boreDepth', 'setH', 'setD', 'legA', 'legB', 'first', 'pitch', 'slot', 'gussetT', 'plateH', 'radius', 'armAt', 'reach', 'bend', 'tipH', 'arm', 'lip', 'opening', 'od', 'ball', 'chamfer', 'root', 'toothH', 'toothW', 'entry', 'hubOd', 'hubLen', 'cable', 'baseT', 'pipe', 'play', 'gripLen', 'bar', 'notch', 'magnetD', 'magnetH', 'wellD', 'wellH', 'cover', 'cell', 'cellWall', 'rim', 'skin', 'bottom', 'run', 'bed', 'pieceLen', 'tongue', ...WALLMOUNT_NUMBERS, 'fanPitch', 'holeD', 'openD', 'rib', 'air']) {
    if (k === 'standoff' && f.kind === 'clamp') continue;   // MW.904: the clamp's Stand-off plate is a tick under the board panel's name
    need(f[k] === undefined || num(f[k], 0, BIG), 'hardware.file.bad.size');
  }
  need(f.lead === undefined || num(f.lead, 5, 85), 'hardware.file.bad.size');
  need(f.ret === undefined || num(f.ret, 20, 90), 'hardware.file.bad.size');
  need(f.allow === undefined || num(f.allow, 0, 100), 'hardware.file.bad.size');
  need(f.knuckles === undefined || (Number.isInteger(f.knuckles) && f.knuckles >= 3 && f.knuckles <= 15), 'hardware.file.bad.size');
  need(f.holes === undefined || (Number.isInteger(f.holes) && f.holes >= 0 && f.holes <= 12), 'hardware.file.bad.size');
  need(f.kind !== 'hook' || f.holes === undefined || f.holes === 1 || f.holes === 2, 'hardware.file.bad.size');
  need(f.shape === undefined || (f.kind === 'seatpad' ? SEAT_SHAPES : HARDWARE_SHAPES).includes(f.shape), 'hardware.file.bad.choice');
  need(f.draft === undefined || num(f.draft, 0, 30), 'hardware.file.bad.size');   // 0.14 MW.525
  need(f.bevel === undefined || num(f.bevel, BEVEL_MIN, BEVEL_MAX), 'hardware.file.bad.size');   // 0.15 MW.645
  need(f.side === undefined || CLEAT_SIDES.includes(f.side), 'hardware.file.bad.choice');
  need(f.zipStyle === undefined || ZIP_STYLES.includes(f.zipStyle), 'hardware.file.bad.choice');
  need(f.sink === undefined || num(f.sink, 0, BIG), 'hardware.file.bad.size');
  need(f.facing === undefined || SEAT_FACINGS.includes(f.facing), 'hardware.file.bad.choice');
  need(f.facePlane === undefined || SEAT_PLANES.includes(f.facePlane), 'hardware.file.bad.choice');
  need(f.faceAxis === undefined || SEAT_AXES.includes(f.faceAxis), 'hardware.file.bad.choice');
  for (const k of ['wallAt', 'wallDir']) need(f[k] === undefined || f[k] === null || (Array.isArray(f[k]) && f[k].length === 3 && f[k].every((v) => num(v, -1e9, 1e9))), 'hardware.file.bad.at');
  need(f.holeMode === undefined || HARDWARE_HOLES.includes(f.holeMode), 'hardware.file.bad.choice');
  need(f.mode === undefined || HARDWARE_MODES.includes(f.mode), 'hardware.file.bad.choice');
  need(f.relief === undefined || HINGE_RELIEFS.includes(f.relief), 'hardware.file.bad.choice');   // 0.14 MW.460
  for (const k of ['snap', 'strip', 'stripW', 'nozzle', 'layer']) need(f[k] === undefined || num(f[k], 0, BIG) || (k === 'strip' && f.kind === 'wallpeg' && typeof f[k] === 'boolean'), 'hardware.file.bad.size');   // the wall peg's strip is a tick
  need(f.fold === undefined || num(f.fold, 1, 360), 'hardware.file.bad.size');
  need(f.overhang === undefined || num(f.overhang, 1, 89), 'hardware.file.bad.size');
  need(f.screw === undefined || (typeof f.screw === 'string' && SCREWS[f.screw]), 'hardware.file.bad.choice');
  need(f.flutes === undefined || (Number.isInteger(f.flutes) && f.flutes >= 6 && f.flutes <= 60), 'hardware.file.bad.size');
  need(f.lobes === undefined || (Number.isInteger(f.lobes) && f.lobes >= 3 && f.lobes <= 8), 'hardware.file.bad.size');
  need(f.grip === undefined || KNOB_GRIPS.includes(f.grip), 'hardware.file.bad.choice');
  need(f.edge === undefined || KNOB_EDGES.includes(f.edge), 'hardware.file.bad.choice');
  need(f.shaft === undefined || (f.kind === 'pulley' ? PULLEY_SHAFTS : KNOB_SHAFTS).includes(f.shaft), 'hardware.file.bad.choice');
  need(f.splines === undefined || (Number.isInteger(f.splines) && f.splines >= 4 && f.splines <= 60), 'hardware.file.bad.pulley');   // 0.16 MW.1116
  need(f.setScrew === undefined || KNOB_SCREWS.includes(f.setScrew), 'hardware.file.bad.choice');
  need(f.corner === undefined || num(f.corner, 45, 135), 'hardware.file.bad.size');
  need(f.gussetSize === undefined || num(f.gussetSize, 0.2, 1), 'hardware.file.bad.size');
  need(f.holesA === undefined || (Number.isInteger(f.holesA) && f.holesA >= 0 && f.holesA <= 6), 'hardware.file.bad.size');
  need(f.holesB === undefined || (Number.isInteger(f.holesB) && f.holesB >= 0 && f.holesB <= 6), 'hardware.file.bad.size');
  need(f.rows === undefined || f.rows === 1 || f.rows === 2 || f.kind === 'boardjoiner' || f.kind === 'slotback' || (f.kind === 'boardpegs' && typeof f.rows === 'number'), 'hardware.file.bad.size');   // 0.15 MW.805: the joiner's rows are checked above
  need(f.holeShape === undefined || BRACKET_SHAPES.includes(f.holeShape), 'hardware.file.bad.choice');
  need(f.gusset === undefined || BRACKET_GUSSETS.includes(f.gusset), 'hardware.file.bad.choice');
  need((f.kind !== 'bracket' && f.kind !== 'hook') || f.holeMode === undefined || BRACKET_MODES.includes(f.holeMode), 'hardware.file.bad.choice');
  need(f.hookShape === undefined || HOOK_SHAPES.includes(f.hookShape), 'hardware.file.bad.choice');
  need(f.catch === undefined || typeof f.catch === 'boolean', 'hardware.file.bad.choice');
  need(f.balls === undefined || (Number.isInteger(f.balls) && f.balls >= 0 && f.balls <= 200), 'hardware.file.bad.size');
  need(f.teeth === undefined || (Number.isInteger(f.teeth) && f.teeth >= 4 && f.teeth <= 40), 'hardware.file.bad.size');
  need(f.beltTeeth === undefined || Number.isInteger(f.beltTeeth), 'hardware.file.bad.pulley');   // MW.35 (the range is the pulley's own refusal, so a part with a refused count still opens)
  need(f.mateTeeth === undefined || Number.isInteger(f.mateTeeth), 'hardware.file.bad.pulley');
  need(f.drive === undefined || typeof f.drive === 'boolean', 'hardware.file.bad.pulley');   // MW.889
  need(f.driveFit === undefined || PULLEY_DRIVE_FITS.includes(f.driveFit), 'hardware.file.bad.pulley');
  need(f.beltForm === undefined || PULLEY_BELT_FORMS.includes(f.beltForm), 'hardware.file.bad.pulley');
  need(f.race === undefined || BEARING_RACES.includes(f.race), 'hardware.file.bad.choice');
  need(f.ridge === undefined || num(f.ridge, 0, BIG), 'hardware.file.bad.size');   // 0.16 MW.1271
  need(f.piece === undefined || SPLINE_PIECES.includes(f.piece), 'hardware.file.bad.choice');
  need(f.count === undefined || (Number.isInteger(f.count) && f.count >= 1 && f.count <= (f.kind === 'wallpeg' ? SLOT_MAX : 6)), 'hardware.file.bad.size');
  if (f.kind === 'slotback' || f.kind === 'wallpeg') {   // 0.16
    for (const k of ['columns', 'rows', 'count']) need(f[k] === undefined || (Number.isInteger(f[k]) && f[k] >= 1 && f[k] <= SLOT_MAX), 'hardware.file.bad.size');
    need(f.kind !== 'wallpeg' || ((f.strip === undefined || typeof f.strip === 'boolean') && (f.screw === undefined || (typeof f.screw === 'string' && Object.hasOwn(SCREWS, f.screw)))), 'hardware.file.bad.choice');
  }
  if (f.kind === 'slotpeg') {   // 0.16 MW.1591
    need((f.legs === undefined || f.legs === 1 || f.legs === 2) && (f.front === undefined || SLOTPEG_FRONTS.includes(f.front)) && (f.flatSide === undefined || typeof f.flatSide === 'boolean'), 'hardware.file.bad.choice');
    need(f.pegTilt === undefined || num(f.pegTilt, 0, 90), 'hardware.file.bad.size');
  }
  need(f.mouth === undefined || num(f.mouth, 0.3, 0.95), 'hardware.file.bad.size');
  need(f.baseStyle === undefined || CLIP_BASES.includes(f.baseStyle), 'hardware.file.bad.choice');
  need(f.pieces === undefined || CLAMP_PIECES.includes(f.pieces), 'hardware.file.bad.choice');   // 0.14 MW.459
  need(f.mount === undefined || HANDLE_MOUNTS.includes(f.mount), 'hardware.file.bad.choice');
  need(f.foot === undefined || typeof f.foot === 'boolean', 'hardware.file.bad.choice');
  need(f.footScrew === undefined || (typeof f.footScrew === 'string' && SCREWS[f.footScrew]), 'hardware.file.bad.choice');
  need(f.cellTurn === undefined || CELL_TURNS.includes(f.cellTurn), 'hardware.file.bad.choice');
  need(f.fitting === undefined || CABLE_FITTINGS.includes(f.fitting), 'hardware.file.bad.choice');   // 0.15 MW.650
  need(f.lid === undefined || typeof f.lid === 'boolean', 'hardware.file.bad.choice');
  need(f.followClearance === undefined || typeof f.followClearance === 'boolean', 'hardware.file.bad.choice');
  need(f.links === undefined || (Number.isInteger(f.links) && f.links >= 2 && f.links <= CHAIN_MAX_LINKS), 'hardware.file.bad.size');
  need(f.frame === undefined || FAN_SIZES.includes(f.frame), 'hardware.file.bad.choice');   // 0.15 MW.646
  need(f.grille === undefined || FAN_GRILLES.includes(f.grille), 'hardware.file.bad.choice');
  need(f.squares === undefined || PLATE_SQUARES.includes(f.squares), 'hardware.file.bad.choice');
  need(f.guard === undefined || (Number.isInteger(f.guard) && f.guard >= 0 && f.guard <= GUARD_MAX), 'hardware.file.bad.size');
  need(f.tagSize === undefined || NFC_SIZE_KEYS.includes(f.tagSize), 'hardware.file.bad.choice');   // 0.15 MW.671
  need(f.tagShape === undefined || NFC_SHAPES.includes(f.tagShape), 'hardware.file.bad.choice');
  need(f.spForm === undefined || SPRING_FORMS.includes(f.spForm), 'hardware.file.bad.choice');   // 0.15 MW.677
  for (const k of ['spStrip', 'spTurns', 'spGap', 'spHub', 'spBore', 'spTab', 'spTabW', 'spHole', 'spPitch', 'spSpan', 'spEnd', 'spLength', 'spCamber', 'spEye', 'spOuter', 'spRing', 'spCurve', 'spMinGap']) need(f[k] === undefined || num(f[k], 0, BIG), 'hardware.file.bad.size');
  need(f.spBends === undefined || (Number.isInteger(f.spBends) && f.spBends >= 1 && f.spBends <= SPRING_MAX.bends), 'hardware.file.bad.size');
  need(f.spArms === undefined || (Number.isInteger(f.spArms) && f.spArms >= 2 && f.spArms <= SPRING_MAX.arms), 'hardware.file.bad.size');
  for (const k of ['tagD', 'tagT', 'headroom', 'metalGap']) need(f[k] === undefined || num(f[k], 0, BIG), 'hardware.file.bad.size');
  need(f.coverLayers === undefined || (Number.isInteger(f.coverLayers) && f.coverLayers >= 1 && f.coverLayers <= NFC_MAX_LAYERS), 'hardware.file.bad.size');
  const out = { kind: f.kind, plane, at: [...f.at], angle: f.angle ?? 0, op: f.kind === 'magnetpocket' || f.kind === 'nfcpocket' ? 'cut' : f.op, reverse: f.reverse === true };
  for (const k of Object.keys(d)) if (!(k in out)) out[k] = f[k] === undefined ? d[k] : f[k];
  // 0.15 MW.741: written only when used
  need(f.corners === undefined || typeof f.corners === 'boolean', 'hardware.file.bad.choice');
  if (f.kind === 'magnetpocket' && f.corners === true) {
    need(num(f.cornerU, 1e-6, BIG) && num(f.cornerV, 1e-6, BIG), 'hardware.file.bad.size');
    Object.assign(out, { corners: true, cornerU: f.cornerU, cornerV: f.cornerV });
  }
  // 0.16 MW.1552: the pocket's shape, written only when six-sided (a round pocket is as before)
  need(f.pocketShape === undefined || POCKET_SHAPES.includes(f.pocketShape), 'hardware.file.bad.choice');
  need(f.pocketTurn === undefined || num(f.pocketTurn, -360, 360), 'hardware.file.bad.size');
  if (f.kind === 'magnetpocket' && f.pocketShape === 'hex') { out.pocketShape = 'hex'; if (f.pocketTurn) out.pocketTurn = f.pocketTurn; }
  need(f.pipe2 === undefined || num(f.pipe2, 0, BIG), 'hardware.file.bad.size');
  need(f.screws === undefined || CLAMP_SCREWS.includes(f.screws), 'hardware.file.bad.size');
  if (f.kind === 'clamp' && f.pipe2 > 0) out.pipe2 = f.pipe2;
  if (f.kind === 'clamp' && f.screws > 1) out.screws = f.screws;
  need(f.clampStyle === undefined || CLAMP_STYLES.includes(f.clampStyle), 'hardware.file.bad.choice');
  if (f.kind === 'clamp' && f.clampStyle === 'strap') {   // 0.15: the wall strap's fields, written only with that style
    need(f.cbore === undefined || typeof f.cbore === 'boolean', 'hardware.file.bad.choice');
    for (const k of ['earLen', 'cboreD', 'cboreDepth']) need(f[k] === undefined || num(f[k], 0, BIG), 'hardware.file.bad.size');
    out.clampStyle = 'strap';
    for (const k of Object.keys(STRAP_DEFAULTS)) out[k] = f[k] === undefined ? STRAP_DEFAULTS[k] : f[k];
  }
  if (f.kind === 'clamp' && f.clampStyle === 'pclip') {   // 0.16 MW.1018: the band with tabs takes none of the ring's or the strap's extras
    need(!pclipStrays(f), 'hardware.file.bad.pclip');
    need(f.earLen === undefined || num(f.earLen, 0, BIG), 'hardware.file.bad.size');
    out.clampStyle = 'pclip';
    out.earLen = f.earLen === undefined ? PCLIP_EAR : f.earLen;
  }
  // 0.16 MW.904: written only when ticked. A value out of its limits opens and is refused in words by the feature.
  if (f.kind === 'clamp' && f.clampStyle === 'strap' && f.standoff !== undefined && typeof f.standoff !== 'number') {
    need(typeof f.standoff === 'boolean', 'hardware.file.bad.choice');
    need(f.standoffT === undefined || num(f.standoffT, 0, BIG), 'hardware.file.bad.size');
    if (f.standoff) Object.assign(out, { standoff: true, standoffT: f.standoffT ?? STANDOFF_DEFAULT_T });
  }
  if (f.kind === 'clamp' && f.clampStyle !== 'strap' && f.slots !== undefined) {
    need(typeof f.slots === 'boolean', 'hardware.file.bad.choice');
    for (const k of Object.keys(SLOT_BORE_DEFAULTS)) need(f[k] === undefined || num(f[k], 0, BIG), 'hardware.file.bad.size');
    if (f.slots) { out.slots = true; for (const k of Object.keys(SLOT_BORE_DEFAULTS)) out[k] = f[k] ?? SLOT_BORE_DEFAULTS[k]; }
  }
  if (f.kind === 'cablechain' && f.followClearance === true) out.followClearance = true;   // 0.15 MW.650
  if (f.kind === 'cablechannel' && f.fitting === 'path') {   // 0.16 MW.1629: the path's rows, written only with that piece
    if (!(goodRows(f.path) && (f.pathLid === undefined || PATH_PLACES.includes(f.pathLid)))) throw new Error(channelWords('hardware.file.bad.path'));
    out.path = f.path.map((r) => ({ len: r.len, angle: r.angle, radius: r.radius, dir: r.dir }));
    if (f.pathLid === 'on') out.pathLid = 'on';
  }
  if (f.kind === 'cablechain' && f.ends !== undefined && f.ends !== 'none') {   // 0.16 MW.1459: end brackets, written only when used
    need(CHAIN_ENDS.includes(f.ends) && (f.endScrew === undefined || CHAIN_END_SCREWS.includes(f.endScrew)) && (f.endCover === undefined || typeof f.endCover === 'boolean'), 'hardware.file.bad.choice');
    for (const k of ['endLen', 'coverT']) need(f[k] === undefined || num(f[k], 0, BIG), 'hardware.file.bad.size');
    out.ends = f.ends;
    for (const k of Object.keys(CHAIN_END_DEFAULTS)) out[k] = f[k] ?? CHAIN_END_DEFAULTS[k];
  }
  if (f.kind === 'pulley' && f.groove === 'teeth' && f.toothForm === 'curved') {   // 0.16 MW.1130: written only for the Curved form, so a file with the other forms is as before
    need(f.profile === undefined || f.profile === 'typed' || Object.hasOwn(PULLEY_PROFILES, f.profile), 'hardware.file.bad.pulley');
    for (const k of Object.keys(PULLEY_CURVE_DEFAULTS)) out[k] = f[k] === undefined ? PULLEY_CURVE_DEFAULTS[k] : f[k];
  } else if (f.kind === 'pulley') for (const k of ['profile', 'curveR', 'flankR', 'tipR']) delete out[k];
  need(f.boreTurn === undefined || num(f.boreTurn, -360, 360), 'hardware.file.bad.pulley');   // 0.16 MW.1219: written only for a turned D, hex or splined pulley bore
  if (pulleyTurned({ type: 'hardware', ...out, boreTurn: f.boreTurn })) out.boreTurn = f.boreTurn;
  if (f.kind === 'pulley' && f.drive === true) out.drive = true;   // MW.889: written only when on, so a part without it keeps its file as before
  if (f.kind === 'seatpad' && f.bumper !== undefined && f.bumper !== null) {   // 0.15 MW.649: written only when used
    need(Object.hasOwn(BUMPERS, f.bumper), 'hardware.file.bad.choice');
    need(f.proud === undefined || num(f.proud, 0, BIG), 'hardware.file.bad.size');
    need(f.printedPad === undefined || typeof f.printedPad === 'boolean', 'hardware.file.bad.choice');
    out.bumper = f.bumper;
    if (f.proud !== undefined) out.proud = f.proud;
    if (f.printedPad) out.printedPad = true;
  }
  // 0.15: slots, tongues and the box's extras are written only when used
  const size = (v) => num(v, 0, BIG), choice = (ok) => need(ok, 'hardware.file.bad.choice');
  const take = (d) => { for (const k of Object.keys(d)) { out[k] = f[k] === undefined ? d[k] : f[k]; if (typeof d[k] === 'number') need(size(out[k]), 'hardware.file.bad.size'); } };
  choice(f.boardHoles === undefined || BOARD_HOLE_KINDS.includes(f.boardHoles));
  if (f.kind === 'boardpanel' && f.openings !== undefined && f.openings !== null) {   // 0.16 MW.1271: written only when openings are cut
    const o = f.openings;
    need(typeof o === 'object' && OPENING_KINDS.includes(o.kind) && [o.rib, o.size, o.ring].every((v) => size(v)) && Number.isInteger(o.seed ?? 1) && (o.seed ?? 1) >= 0 && (o.seed ?? 1) <= 1e9, 'hardware.file.bad.boardpanel');
    out.openings = { kind: o.kind, rib: o.rib, size: o.size, ring: o.ring, seed: o.seed ?? 1 };
  }
  if (f.kind === 'boardpanel' && f.boardHoles === 'slot') { out.boardHoles = 'slot'; take({ slotW: SLOT_BOARD_DEFAULTS.slotW, slotH: SLOT_BOARD_DEFAULTS.slotH, spacingUp: SLOT_BOARD_DEFAULTS.spacingUp }); }
  if (f.kind === 'boardjoiner' && f.joinFor === 'slots') {   // 0.16 MW.1066: the slot plate takes the slot grid's starting sizes where the file has none
    out.joinFor = 'slots';
    take({ slotW: JOIN_SLOT_DEFAULTS.slotW, slotH: JOIN_SLOT_DEFAULTS.slotH, spacingUp: JOIN_SLOT_DEFAULTS.spacingUp });
    out.spacing = f.spacing ?? JOIN_SLOT_DEFAULTS.spacing; out.holeEdge = f.holeEdge ?? JOIN_SLOT_DEFAULTS.holeEdge;
  }
  if (f.kind === 'boardpegs' && f.pegStyle === 'slots') { const { spacing, ...d } = TONGUE_DEFAULTS; take(d); choice(TURN_DIRS.includes(out.turnDir)); }
  if (f.kind === 'boardpegs' && typeof f.places === 'string') {   // 0.16 MW.1576: wrong letters or length are tidied
    const grid = placesOf({ columns: f.columns ?? 2, lower: f.lower !== false, rows: Number.isFinite(f.rows) ? f.rows : undefined, places: f.places.slice(0, 64) });
    out.rows = grid.rows; out.places = grid.places;
  }
  if (f.kind === 'openbox') readOpenboxExtras(f, out, choice, size);
  if (f.kind === 'drawerbox') readDrawer(f, out, choice, size);   // 0.16 MW.1596
  if (f.kind === 'tray') readTray(f, out, choice, size);   // 0.16 MW.1728
  if (f.kind === 'adapter') readAdapter(f, out, (ok) => need(ok, 'hardware.file.bad.adapter'), size);   // 0.16 MW.1627
  if (f.kind === 'boardpegs' && f.lock !== undefined && f.lock !== null) {   // 0.16: written only while Lock tongue is ticked
    choice(typeof f.lock === 'boolean' && (!f.lock || f.pegStyle === undefined || f.pegStyle === 'pegs'));
    if (f.lock) { const { lock, ...d } = LOCK_DEFAULTS; out.lock = lock; take(d); }
  }
  Object.assign(g, out);
}

/** Feature ids a hardware depends on: the face it stands on. */
export function hardwareDeps(f, nameFeatures) {
  if (f.type !== 'hardware' || !f.plane) return [];
  const d = new Set();
  // 0.16 MW.1728: a tray under a rim face waits for that face. Its box step is not listed: tray-mesh.js says itself what became of it.
  if (f.kind === 'tray') { if (f.trFor === 'rim' && f.trRim?.name) nameFeatures(f.trRim.name).forEach((x) => d.add(x)); return [...d]; }
  if (f.plane.kind === 'face') { d.add(f.plane.feature); if (f.plane.name) nameFeatures(f.plane.name).forEach((x) => d.add(x)); }
  return [...d];
}

export const usesHardware = (part) => part.features.some((f) => f.type === 'hardware');
/** 0.15 MW.650: the cable channel and cable chain: an older reader does not know the kinds. */
export const usesCableParts = (part) => part.features.some((f) => f.type === 'hardware' && CABLE_KINDS.includes(f.kind));
/** 0.16 MW.1629: a cable channel along a path: an older PartCraft does not know the piece. */
export const usesChannelPath = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'cablechannel' && f.fitting === 'path');
/** 0.16 MW.1459: a cable chain with end brackets: an older PartCraft would build the chain without them. */
export const usesChainEnds = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'cablechain' && chainEnded(f));
/** 0.14 MW.138: kinds an older reader does not know; such a file says a newer version, so it is refused as newer and not as damaged. */
export const usesBearingSpline = (part) => part.features.some((f) => f.type === 'hardware' && (f.kind === 'bearing' || f.kind === 'spline'));
/** 0.14 MW.187: the same for the cable clip, magnet pocket, honeycomb panel and open box. */
/** 0.14 MW.460: a hinge that clicks on or is a living strip: an older reader refuses the mode as damaged, so the file says a newer version. */
export const usesHingeModes = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'hinge' && (f.mode === 'clickon' || f.mode === 'living'));
/** 0.16 MW.1596: the drawer box: an older PartCraft does not know the kind. */
/** 0.16 MW.1627: the adapter: an older PartCraft does not know the kind. */
export const usesAdapter = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'adapter');
export const usesDrawerbox = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'drawerbox');
export const usesHexPocket = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'magnetpocket' && f.pocketShape === 'hex');   // 0.16 MW.1552
export const usesHardware187 = (part) => part.features.some((f) => f.type === 'hardware' && ['cableclip', 'magnetpocket', 'honeypanel', 'openbox'].includes(f.kind));
/** 0.14 MW.459: the pipe clamp and the folding handle. Older readers do not know them, so such a file says a newer version. */
/** 0.14 MW.525: the seating pad. Older readers do not know the kind, so such a file says a newer version. */
export const usesWallmount = (part) => part.features.some((f) => f.type === 'hardware' && WALLMOUNT_KINDS.includes(f.kind));   // 0.15 MW.645
/** 0.15: slots, tongues, a cup, a label holder or a grip notch: an older PartCraft would build the part without them. */
/** 0.16 MW.1576: board pegs with their own grid of places; an older PartCraft would build the old two rows. */
export const usesPegPlaces = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'boardpegs' && typeof f.places === 'string');
/** 0.16: a lock tongue on board pegs; an older PartCraft would drop it, so the file says a newer version. */
export const usesPegLock = (part) => part.features.some((f) => f.type === 'hardware' && pegLocked(f));
export const usesSlotsBoxExtras = (part) => part.features.some((f) => f.type === 'hardware' && ((f.kind === 'boardpanel' && f.boardHoles === 'slot') || (f.kind === 'boardpegs' && f.pegStyle === 'slots') || (f.kind === 'boardjoiner' && f.joinFor === 'slots')
  || (f.kind === 'openbox' && (f.boxShape === 'round' || f.labelOn === true || f.gripOn === true))));
export const usesSeatpad = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'seatpad');
export const usesFanPlate = (part) => part.features.some((f) => f.type === 'hardware' && FANPLATE_KINDS.includes(f.kind));   // 0.15 MW.646
export const usesHardware459 = (part) => part.features.some((f) => f.type === 'hardware' && (f.kind === 'clamp' || f.kind === 'handle'));
/** 0.15 MW.741: four corners, a thin or slotted or sunk nut pocket, a two-pipe clamp or more screws per ear: an older PartCraft would drop it. */
export const usesCornersNutPipes = (part) => part.features.some((f) => (f.type === 'hole' && (f.corners === true || f.nutThin === true || f.nutSink > 0 || !!f.nutSlot))
  || (f.type === 'hardware' && ((f.kind === 'magnetpocket' && f.corners === true) || (f.kind === 'clamp' && (f.pipe2 > 0 || f.screws > 1)))));

/** 0.15: a pipe clamp as a wall strap: an older PartCraft would drop the style and build a ring, so the file says its version. */
export const usesWallStrap = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'clamp' && f.clampStyle === 'strap');
/** 0.16 MW.1018: a band with tabs: an older PartCraft does not know the style, so the file says a newer version. */
export const usesBandClip = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'clamp' && f.clampStyle === 'pclip');
/** 0.16 MW.904: a stand-off plate, a slotted bore, or a wall strap with two pipes or more screws: an older PartCraft would drop them. */
export const usesClampPlateSlots = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'clamp'
  && (f.clampStyle === 'strap' ? f.standoff === true || f.screws > 1 || f.pipe2 > 0 : f.slots === true));
/** Hex nut across flats and thickness (ISO 4032 style, mm) for the screws a clamp can take. */
export const NUTS = { M3: { af: 5.5, t: 2.4 }, M4: { af: 7, t: 3.2 }, M5: { af: 8, t: 4 }, M6: { af: 10, t: 5 }, M8: { af: 13, t: 6.5 } };
export const CLAMP_LENGTHS = [6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100];   // the usual screw lengths
export const CLAMP_LEAST_WALL = 1.2;
export const HANDLE_LEAST_CLEARANCE = 0.1;
export const HANDLE_LEAST_PIN = 1.5;

/** The clamp's sizes (mm). The ring axis is z; the ears stand out on +x (one piece: either side of the slit, which is `gap` wide; two halves: each half has one ear at each end, on its split face). */
export function clampGeometry(f) {
  const ri = (f.pipe + f.play) / 2, Ro = ri + f.wall, nut = NUTS[f.screw], s = SCREWS[f.screw];
  const af = nut ? nut.af + f.clearance : NaN, rh = af / Math.sqrt(3), pocket = nut ? nut.t + f.clearance : NaN, earT = pocket + f.wall;
  const xs = ri + f.wall + rh, xe = xs + rh + f.wall;
  const len = 2 * earT + (f.pieces === 1 ? f.gap : 0);
  const usual = CLAMP_LENGTHS.find((n) => n >= len - 1e-9) ?? Math.ceil(len / 10) * 10;
  const fs = SCREWS[f.footScrew], dk = fs ? 2 * fs.d : NaN, tf = fs ? (dk - fs.clear) / 2 + f.wall : NaN;
  // 0.15 MW.741: the screws' places along the pipe (one: the middle; more: spread with `wall` left at both ends)
  const n = f.screws || 1, zs = n === 1 ? [f.width / 2] : Array.from({ length: n }, (_, i) => f.wall + af / 2 + i * (f.width - 2 * f.wall - af) / (n - 1));
  return { ri, Ro, af, rh, pocket, earT, xs, xe, hole: s ? s.clear : NaN, len, screwLen: usual, dk, tf, footHalf: Ro + 1.5 * dk + f.wall, footHoleAt: Ro + dk, screws: n, zs };
}

/**
 * 0.15 MW.741: the second pipe's ring beside the first, on the foot they share; null with one pipe. Both bores touch the plane the foot
 * is on (the larger pipe's ri from the first axis). One piece: the rings lie along y, `apart` leaves room for both ears and a nut between
 * them. Two halves: the rings lie along x and share the screws of one ear between them, so `apart` = xs + xs2.
 */
export function clampSecond(f) {
  if (!(f.pipe2 > 0)) return null;
  const g = clampGeometry(f), g2 = clampGeometry({ ...f, pipe: f.pipe2 }), h = f.gap / 2, back = Math.max(g.ri, g2.ri);
  const apart = f.pieces === 1 ? Math.max(g.Ro, h + g.earT) + Math.max(g2.Ro, h + g.earT) + Math.max(f.wall, (NUTS[f.screw]?.t || 0) + 1) : g.xs + g2.xs;
  return { g, g2, back, apart };
}

/**
 * The wall strap's sizes (mm). The pipe's axis is z at (0, ri); the wall is the plane y = 0 and the ears lie on it, from x0 to x1.
 * 0.16 MW.904: a second pipe sits at x = apart, the two sharing a middle ear `earLen` long; `holesX` are the screw columns and `zs` the
 * screws' places along the pipe; with a stand-off plate (`plateT` thick, else 0) the band and its ears stand that far off the wall.
 */
export function strapGeometry(f) {
  const o = { ...STRAP_DEFAULTS, ...Object.fromEntries(Object.keys(STRAP_DEFAULTS).filter((k) => f[k] !== undefined).map((k) => [k, f[k]])) };
  const ri = (f.pipe + f.play) / 2, Ro = ri + f.thick, s = SCREWS[f.screw], typed = f.holeMode === 'typed';
  const hole = typed ? f.hole : s ? s.clear : NaN;
  const cboreD = o.cboreD > 0 ? o.cboreD : typed ? 2 * f.hole : s ? 2 * s.d + 0.4 : NaN;
  const cboreDepth = o.cboreDepth > 0 ? o.cboreDepth : f.thick / 2;
  const half = Ro + o.earLen, holeAt = Ro + o.earLen / 2, head = o.cbore === true ? cboreD : hole;
  const two = f.pipe2 > 0, ri2 = two ? (f.pipe2 + f.play) / 2 : 0, Ro2 = two ? ri2 + f.thick : 0, apart = two ? Ro + o.earLen + Ro2 : 0;
  const n = f.screws || 1, e = CLAMP_LEAST_WALL + head / 2, zs = n === 1 ? [f.width / 2] : Array.from({ length: n }, (_, i) => e + i * (f.width - 2 * e) / (n - 1));
  return { ri, Ro, hole, cbore: o.cbore === true, cboreD, cboreDepth, earLen: o.earLen, half, holeAt, head,
    ri2, Ro2, apart, screws: n, zs, x0: -half, x1: two ? apart + Ro2 + o.earLen : half,
    holesX: two ? [-holeAt, holeAt, apart + Ro2 + o.earLen / 2] : [-holeAt, holeAt], plateT: f.standoff === true ? f.standoffT : 0 };
}

/**
 * 0.16 MW.904: the grooves of a slotted bore of radius `ri` (ring outside `Ro`). `n` = the whole number of places that fits the circle at
 * about `slotPitch`, evenly spread and mirrored about the slit; `pitch` their true spacing on the circle. `angles` (radians from the slit)
 * are the places cut: none comes within one slot width of where an ear (or the split, with two halves) meets the ring.
 */
export function slotPlaces(f, ri, Ro) {
  const w = f.slotW, n = Math.max(1, Math.round(2 * Math.PI * ri / f.slotPitch)), pitch = 2 * Math.PI * ri / n;
  const et = (NUTS[f.screw]?.t ?? 0) + f.clearance + f.wall, root = f.pieces === 2 ? et : f.gap / 2 + et;
  const keep = ri * Math.asin(Math.min(1, root / Ro)) + 1.5 * w - 1e-9;
  const all = Array.from({ length: n }, (_, k) => (k + 0.5) * 2 * Math.PI / n);
  const angles = all.filter((a) => {
    const fromSlit = ri * Math.min(a, 2 * Math.PI - a), fromSplit = f.pieces === 2 ? ri * Math.abs(a - Math.PI) : Infinity;
    return Math.min(fromSlit, fromSplit) >= keep;
  });
  // two halves: each half holds the grooves of its own side (B is A turned or mirrored)
  const count = f.pieces === 2 ? 2 * angles.filter((a) => a < Math.PI).length : angles.length;
  return { n, pitch, finger: pitch - w, angles, count };
}

function strapProblem(f, pos, nn) {
  if (!(pos(f.pipe) && nn(f.play) && pos(f.width) && pos(f.thick))) return ['hardware.err.positive'];
  if (f.holeMode !== 'typed' && !NUTS[f.screw]) return ['hardware.err.clamp_screw'];
  const g = strapGeometry(f);
  if (!(pos(g.earLen) && pos(g.hole))) return ['hardware.err.positive'];
  if (f.thick < CLAMP_LEAST_WALL - 1e-9) return ['hardware.err.strap_thick', { min: CLAMP_LEAST_WALL }];
  if (g.cbore && !(g.cboreD > g.hole)) return ['hardware.err.strap_cbore', { min: R6(g.hole) }];
  if (g.cbore && !(g.cboreDepth <= f.thick - 0.6 + 1e-9)) return ['hardware.err.strap_cbore_deep', { max: R6(Math.max(0, f.thick - 0.6)) }];
  const need = g.head + CLAMP_LEAST_WALL;
  if (g.earLen < need - 1e-9) return ['hardware.err.strap_ear', { min: R6(need) }];
  if (f.width < need - 1e-9) return ['hardware.err.strap_width', { min: R6(need) }];
  if (!nn(f.pipe2 ?? 0) || !CLAMP_SCREWS.includes(f.screws ?? 1)) return ['hardware.err.positive'];
  const across = g.screws * g.head + (g.screws + 1) * CLAMP_LEAST_WALL;
  if (g.screws > 1 && f.width < across - 1e-9) return ['hardware.err.clamp_screws', { min: R6(across), n: g.screws, screw: f.holeMode === 'typed' ? R6(g.hole) + ' mm' : f.screw }];
  if (f.standoff === true && !(f.standoffT >= STANDOFF_MIN - 1e-9 && f.standoffT <= STANDOFF_MAX + 1e-9)) return ['hardware.err.standoff_t', { min: STANDOFF_MIN, max: STANDOFF_MAX }];
  return null;
}

/** 0.16 MW.904: the Slotted bore's limits. */
function slotsProblem(f, pos) {
  if (!(f.slotW >= SLOT_BORE_MIN_W - 1e-9 && f.slotW <= SLOT_BORE_MAX_W + 1e-9)) return ['hardware.err.slot_width', { min: SLOT_BORE_MIN_W, max: SLOT_BORE_MAX_W }];
  if (!(pos(f.slotPitch) && pos(f.slotDepth))) return ['hardware.err.positive'];
  const deep = f.wall - CLAMP_LEAST_WALL;
  if (f.slotDepth > deep + 1e-9) return ['hardware.err.slot_deep', { max: R6(Math.max(0, deep)), least: CLAMP_LEAST_WALL }];
  for (const d of f.pipe2 > 0 ? [f.pipe, f.pipe2] : [f.pipe]) {
    const ri = (d + f.play) / 2, p = slotPlaces(f, ri, ri + f.wall);
    if (p.finger < SLOT_LEAST_FINGER - 1e-9) return ['hardware.err.slot_finger', { finger: +Math.max(0, p.finger).toFixed(3), min: SLOT_LEAST_FINGER }];
    if (!p.count) return ['hardware.err.slot_none'];
  }
  return null;
}

/**
 * 0.16 MW.1018: the band with tabs' sizes (mm). The pipe's axis is z at the origin; the band opens toward +x, where the two tabs run out
 * to x1 (earLen past the band's outside), `gap` apart and `thick` thick, so their outer faces are y = ±Y. `round` is the inside round
 * where a tab leaves the band, its centre at (cx, ±(Y + round)); the screws run along y at x = holeAt, at `zs` along the pipe.
 */
export function pclipGeometry(f) {
  const ri = (f.pipe + f.play) / 2, Ro = ri + f.thick, s = SCREWS[f.screw], hole = f.holeMode === 'typed' ? f.hole : s ? s.clear : NaN;
  const earLen = f.earLen === undefined ? PCLIP_EAR : f.earLen, Y = f.gap / 2 + f.thick, round = f.thick;
  const n = f.screws || 1, e = CLAMP_LEAST_WALL + hole / 2, zs = n === 1 ? [f.width / 2] : Array.from({ length: n }, (_, i) => e + i * (f.width - 2 * e) / (n - 1));
  return { ri, Ro, hole, earLen, Y, round, cx: Math.sqrt((Ro + round) ** 2 - (Y + round) ** 2), x1: Ro + earLen, holeAt: Ro + earLen / 2,
    slit: Math.max(f.gap, 0.02), screws: n, zs };   // a gap of 0: the faces touch but stay two faces
}

function pclipProblem(f, pos, nn) {
  if (!(pos(f.pipe) && nn(f.play) && pos(f.width) && pos(f.thick) && nn(f.gap))) return ['hardware.err.positive'];
  if (pclipStrays(f)) return ['hardware.err.pclip_stray'];
  if (f.holeMode !== 'typed' && !NUTS[f.screw]) return ['hardware.err.clamp_screw'];
  const g = pclipGeometry(f);
  if (!(pos(g.earLen) && pos(g.hole))) return ['hardware.err.positive'];
  if (!CLAMP_SCREWS.includes(f.screws ?? 1)) return ['hardware.err.positive'];
  if (f.thick < PCLIP_LEAST_THICK - 1e-9) return ['hardware.err.pclip_thick', { min: PCLIP_LEAST_THICK }];
  if (f.gap > f.pipe / 2 + 1e-9) return ['hardware.err.pclip_gap', { max: R6(f.pipe / 2) }];
  const ear = g.hole + 2 * PCLIP_ROUND_WALL;
  if (g.earLen < ear - 1e-9) return ['hardware.err.pclip_ear', { min: R6(ear) }];
  const need = g.screws * g.hole + (g.screws + 1) * CLAMP_LEAST_WALL;
  if (f.width < need - 1e-9) return ['hardware.err.pclip_width', { min: R6(need) }];
  return null;
}

function clampProblem(f, pos, nn) {
  if (f.clampStyle === 'strap') return strapProblem(f, pos, nn);
  if (f.clampStyle === 'pclip') return pclipProblem(f, pos, nn);
  if (!(pos(f.pipe) && nn(f.play) && pos(f.width) && nn(f.clearance))) return ['hardware.err.positive'];
  if (!NUTS[f.screw]) return ['hardware.err.clamp_screw'];
  if (!CLAMP_PIECES.includes(f.pieces)) return ['hardware.err.kind'];
  if (f.wall < CLAMP_LEAST_WALL - 1e-9) return ['hardware.err.clamp_wall', { min: CLAMP_LEAST_WALL }];
  if (!(f.gap > 0)) return ['hardware.err.clamp_gap'];
  if (!nn(f.pipe2 ?? 0) || !CLAMP_SCREWS.includes(f.screws ?? 1)) return ['hardware.err.positive'];
  const g = clampGeometry(f), n = g.screws, least = n * g.af + (n + 1) * f.wall;
  if (n === 1 && f.width < g.af + 2 * f.wall - 1e-9) return ['hardware.err.clamp_ears', { min: R6(g.af + 2 * f.wall), screw: f.screw }];
  if (n > 1 && f.width < least - 1e-9) return ['hardware.err.clamp_screws', { min: R6(least), n, screw: f.screw }];
  if (f.foot) {
    if (!SCREWS[f.footScrew] || !NUTS[f.footScrew]) return ['hardware.err.clamp_screw'];
    if (f.width < g.dk + 2 * f.wall - 1e-9) return ['hardware.err.clamp_foot', { min: R6(g.dk + 2 * f.wall) }];
  }
  return f.slots === true ? slotsProblem(f, pos) : null;
}

/** The note Properties shows: the screw and nut that fit, the ring's sizes. */
export function clampFacts(f) {
  if (f.clampStyle === 'strap') {
    const s = strapGeometry(f);
    return { ...s, ringId: f.pipe + f.play, long: s.x1 - s.x0, high: s.plateT + Math.max(s.ri + s.Ro, s.ri2 + s.Ro2), ...(s.apart ? { ringId2: f.pipe2 + f.play } : {}), total: s.holesX.length * s.screws };
  }
  if (f.clampStyle === 'pclip') {
    const p = pclipGeometry(f);
    return { ...p, ringId: f.pipe + f.play, ringOd: 2 * p.Ro };
  }
  const g = clampGeometry(f);
  const two = clampSecond(f);
  const bore = f.slots === true && f.slotPitch > 0 && f.slotW > 0 ? slotPlaces(f, g.ri, g.Ro) : null;
  return { ...g, screw: f.screw, nutT: NUTS[f.screw]?.t, ringId: f.pipe + f.play, ringOd: 2 * g.Ro, pieces: f.pieces,
    ...(bore ? { slotCount: bore.count, slotSpacing: bore.pitch, slotCount2: two ? slotPlaces(f, two.g2.ri, two.g2.Ro).count : 0 } : {}),
    ...(two ? { ringId2: f.pipe2 + f.play, apart: two.apart, total: f.screws > 0 ? f.screws : 1 } : {}) };
}

/** The handle's sizes (mm). The pivot axis is x at height zc; the bow folds flat toward +y and stands up to +z; the stop is a lug on each eye's top that meets the rear bar when upright. */
export function handleGeometry(f) {
  const c = f.clearance, b = f.bar, D = c + b, z0 = f.mount === 'recess' ? -D : 0, W2 = f.width / 2;
  const lugH = f.wall, Lt = b / 2 + lugH, yb = -(Lt + c);
  return { c, b, D, z0, W2, zc: z0 + c + b / 2, lugH, Lt, lugW: 0.6 * b, yb, eyeWall: b / 2 - f.pin / 2 - c, postX: W2 + b + c, outerX: W2 + 2 * b + c,
    yMin: yb - b, yMax: f.gripLen, upright: z0 + c + b / 2 + f.gripLen };
}

function handleProblem(f, pos, nn) {
  if (!(pos(f.width) && pos(f.gripLen) && pos(f.bar) && pos(f.pin) && nn(f.clearance) && nn(f.notch))) return ['hardware.err.positive'];
  if (!HANDLE_MOUNTS.includes(f.mount)) return ['hardware.err.kind'];
  if (f.op === 'cut') return ['hardware.err.handle_cut'];
  if (f.clearance < HANDLE_LEAST_CLEARANCE - 1e-9) return ['hardware.err.handle_clearance', { min: HANDLE_LEAST_CLEARANCE }];
  if (f.pin < HANDLE_LEAST_PIN - 1e-9) return ['hardware.err.handle_pin', { min: HANDLE_LEAST_PIN }];
  const g = handleGeometry(f);
  if (g.eyeWall < f.wall - 1e-9) return ['hardware.err.handle_eye', { min: R6(f.pin + 2 * f.clearance + 2 * f.wall) }];
  if (f.gripLen < 2 * f.bar) return ['hardware.err.handle_fold', { min: R6(2 * f.bar) }];
  return null;
}

/** The handle's read-out: overall size folded, height upright, recess depth. */
export function handleFacts(f) {
  const g = handleGeometry(f);
  return { ...g, x: 2 * g.outerX, y: g.yMax - g.yMin, depth: f.mount === 'recess' ? g.D : 0, height: f.gripLen + g.b / 2 + g.c + g.lugH * 0 };
}
