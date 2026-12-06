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
 *                clearance (radial and between knuckles), mode 'separate' | 'inplace', holes (countersunk, per leaf; 0 = none), screw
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
import { t } from './i18n.js';

export const HARDWARE_KINDS = ['standoff', 'clip', 'hinge', 'knob', 'bracket', 'hook'];
export const HARDWARE_OPS = ['add', 'cut', 'new'];
export const HARDWARE_SHAPES = ['round', 'hex'];
export const HARDWARE_HOLES = ['none', 'tap', 'clear', 'typed'];
export const HARDWARE_MODES = ['separate', 'inplace'];
export const KNOB_GRIPS = ['round', 'fluted', 'lobed', 'pointer'];
export const KNOB_EDGES = ['none', 'chamfer', 'round'];
export const KNOB_SHAFTS = ['round', 'd', 'hex'];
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
  standoff: ['size', 'height', 'hole', 'depth', 'wall', 'stud', 'studH', 'flange', 'flangeT', 'fillet'],
  clip: ['length', 'width', 'thick', 'tip', 'hook', 'lead', 'ret', 'base', 'fillet', 'clearance', 'wall', 'allow', 'gap'],
  hinge: ['length', 'width', 'thick', 'knuckles', 'knuckle', 'pin', 'clearance', 'wall', 'holes', 'gap'],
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
/** The numeric fields Properties lists for a kind (the choices — shape, hole by screw, mode, catch — are drawn by the panel). */
export const hardwareFields = (kind) => FIELDS[kind] || FIELDS.standoff;

export const HARDWARE_DEFAULTS = {
  hardware: (kind = 'standoff') => ({
    kind: HARDWARE_KINDS.includes(kind) ? kind : 'standoff', plane: { kind: 'base', name: 'top' }, at: [0, 0], angle: 0, op: 'add', reverse: false,
    gap: 10, wall: 1.2,
    shape: 'hex', size: kind === 'knob' ? 20 : 8, height: 12, holeMode: kind === 'bracket' || kind === 'hook' ? 'clear' : 'tap', screw: kind === 'bracket' || kind === 'hook' ? 'M4' : 'M3', hole: 3, depth: 0, stud: 0, studH: 4, flange: 0, flangeT: 2,
    fillet: 0,
    length: kind === 'hinge' ? 60 : 20, width: kind === 'hinge' || kind === 'hook' ? 25 : kind === 'bracket' ? 20 : 6, thick: kind === 'hook' ? 4 : kind === 'hinge' || kind === 'bracket' ? 3 : 2, tip: kind === 'hook' ? 4 : 2, hook: 1.5, lead: 30, ret: 90, base: 4,
    clearance: kind === 'hinge' ? 0.3 : kind === 'knob' ? 0.1 : 0.2, allow: 0, catch: false,
    knuckles: 5, knuckle: 7, pin: 3, mode: 'inplace', holes: kind === 'hook' ? 2 : 0,
    grip: 'round', flutes: 12, fluteD: 1, lobes: 6, edge: 'none', edgeS: 1, skirt: 0, skirtH: 2, pointW: 1.5, pointH: 1,
    shaft: 'round', bore: 6, flat: 4.5, boreDepth: 8, setScrew: 'none', setH: 4, setD: 3,
    legA: 40, legB: 40, corner: 90, holesA: 2, holesB: 2, rows: 1, holeShape: 'plain', slot: 8, first: 10, pitch: 0, gusset: 'none', gussetT: 3, gussetSize: 0.6,
    plateH: 60, radius: 3, armAt: 15, hookShape: 'j', reach: 30, bend: 8, tipH: 20, arm: 6, lip: 0, opening: 5,
  }),
};

const label = (key) => ({ get label() { return t('hardware.field.' + key.toLowerCase()); } });
const on = (...ks) => (f) => ks.includes(f.kind);
const L = (key, kinds, min = 1e-6, max = 1e6) => registerParamField('hardware', key, { ...label(key), kind: 'length', min, max, when: on(...kinds) });
L('size', ['standoff', 'knob']); L('height', ['standoff', 'knob']); L('depth', ['standoff'], 0); L('stud', ['standoff'], 0); L('studH', ['standoff']);
L('flange', ['standoff'], 0); L('flangeT', ['standoff']); L('fillet', ['standoff', 'clip', 'bracket'], 0);
registerParamField('hardware', 'hole', { ...label('hole'), kind: 'length', min: 1e-6, max: 1e6, when: (f) => (f.kind === 'standoff' || f.kind === 'bracket' || f.kind === 'hook') && f.holeMode === 'typed' });
L('length', ['clip', 'hinge']); L('width', ['clip', 'hinge', 'bracket', 'hook']); L('thick', ['clip', 'hinge', 'bracket', 'hook']); L('tip', ['clip', 'hook']); L('hook', ['clip']);
registerParamField('hardware', 'lead', { ...label('lead'), kind: 'angle', min: 5, max: 85, when: on('clip') });
registerParamField('hardware', 'ret', { ...label('ret'), kind: 'angle', min: 20, max: 90, when: on('clip') });
L('base', ['clip'], 0); L('clearance', ['clip', 'hinge', 'knob'], 0, 100); L('wall', ['standoff', 'clip', 'hinge', 'knob', 'bracket', 'hook'], 1e-6, 1e5); L('allow', ['clip'], 0, 100);
L('gap', ['clip', 'hinge'], 0);
registerParamField('hardware', 'knuckles', { ...label('knuckles'), kind: 'count', min: 3, max: 15, when: on('hinge') });
L('knuckle', ['hinge']); L('pin', ['hinge']);
registerParamField('hardware', 'holes', { ...label('holes'), kind: 'count', min: 0, max: 12, when: on('hinge', 'hook') });
L('fluteD', ['knob']); L('edgeS', ['knob']); L('skirt', ['knob'], 0); L('skirtH', ['knob']); L('pointW', ['knob']); L('pointH', ['knob']);
L('bore', ['knob']); L('flat', ['knob']); L('boreDepth', ['knob']); L('setH', ['knob']); L('setD', ['knob']);
registerParamField('hardware', 'flutes', { ...label('flutes'), kind: 'count', min: 6, max: 60, when: (f) => f.kind === 'knob' && f.grip === 'fluted' });
registerParamField('hardware', 'lobes', { ...label('lobes'), kind: 'count', min: 3, max: 8, when: (f) => f.kind === 'knob' && f.grip === 'lobed' });
L('legA', ['bracket']); L('legB', ['bracket']); L('first', ['bracket'], 0); L('pitch', ['bracket'], 0); L('gussetT', ['bracket']);
registerParamField('hardware', 'slot', { ...label('slot'), kind: 'length', min: 1e-6, max: 1e6, when: (f) => f.kind === 'bracket' && f.holeShape === 'slot' });
registerParamField('hardware', 'corner', { ...label('corner'), kind: 'angle', min: 45, max: 135, when: on('bracket') });
registerParamField('hardware', 'holesA', { ...label('holesA'), kind: 'count', min: 0, max: 6, when: on('bracket') });
registerParamField('hardware', 'holesB', { ...label('holesB'), kind: 'count', min: 0, max: 6, when: on('bracket') });
registerParamField('hardware', 'rows', { ...label('rows'), kind: 'count', min: 1, max: 2, when: on('bracket') });
registerParamField('hardware', 'gussetSize', { ...label('gussetSize'), kind: 'number', min: 0.2, max: 1, when: (f) => f.kind === 'bracket' && f.gusset !== 'none' });
L('plateH', ['hook']); L('reach', ['hook']); L('bend', ['hook']); L('tipH', ['hook']); L('arm', ['hook']); L('radius', ['hook'], 0); L('armAt', ['hook'], 0); L('opening', ['hook'], 0);
registerParamField('hardware', 'lip', { ...label('lip'), kind: 'length', min: 0, max: 1e6, when: (f) => f.kind === 'hook' && f.hookShape !== 'u' });
registerParamField('hardware', 'angle', { ...label('angle'), kind: 'angle', min: -3600, max: 3600 });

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
  if (f.kind === 'knob') return knobProblem(f, pos, nn);
  if (f.kind === 'bracket') return bracketProblem(f, pos, nn);
  if (f.kind === 'hook') return hookProblem(f, pos, nn);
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
  if (!(pos(f.length) && pos(f.width) && pos(f.thick) && pos(f.knuckle) && pos(f.pin) && nn(f.clearance))) return ['hardware.err.positive'];
  if (!HARDWARE_MODES.includes(f.mode)) return ['hardware.err.kind'];
  if (!(Number.isInteger(f.knuckles) && f.knuckles >= 3 && f.knuckles <= 15 && f.knuckles % 2 === 1)) return ['hardware.err.knuckles'];
  if (!(Number.isInteger(f.holes) && f.holes >= 0 && f.holes <= 12)) return ['hardware.err.positive'];
  if (f.mode === 'inplace' && !(f.clearance > 0)) return ['hardware.err.inplace_zero'];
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
  return { knuckleWidth: kw, barrel: f.knuckle / 2, bore: f.pin + 2 * f.clearance, pin: f.pin, wallAround: (f.knuckle - f.pin) / 2 - f.clearance, shells: f.mode === 'inplace' ? 2 : 3 };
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
  return { volume: v, hole: hd, across: f.size, circum: hex ? f.size * 2 / Math.sqrt(3) : f.size, height: f.height + (f.stud > 0 ? f.studH : 0) };
}

/** Read one hardware from a file (untrusted); `c` is part.js's reader context. Throws Error with a plain message. */
export function readHardware(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  need(HARDWARE_KINDS.includes(f.kind), 'hardware.file.bad.kind');
  need(HARDWARE_OPS.includes(f.op), 'model.file.bad.the_operation');
  need(Array.isArray(f.at) && f.at.length === 2 && f.at.every((v) => num(v, -1e9, 1e9)), 'hardware.file.bad.at');
  need(f.angle === undefined || num(f.angle, -3600, 3600), 'hardware.file.bad.at');
  const plane = (() => { try { return c.readPlane(f.plane, c.ids, c.types); } catch (e) { throw new Error(t('hardware.file.bad.plane', { name: g.name, problem: String(e.message).replace(/\.$/, '') })); } })();
  const d = HARDWARE_DEFAULTS.hardware(f.kind);
  for (const k of ['size', 'height', 'depth', 'stud', 'studH', 'flange', 'flangeT', 'fillet', 'length', 'width', 'thick', 'tip', 'hook', 'base', 'clearance', 'knuckle', 'pin', 'wall', 'gap', 'hole', 'fluteD', 'edgeS', 'skirt', 'skirtH', 'pointW', 'pointH', 'bore', 'flat', 'boreDepth', 'setH', 'setD', 'legA', 'legB', 'first', 'pitch', 'slot', 'gussetT', 'plateH', 'radius', 'armAt', 'reach', 'bend', 'tipH', 'arm', 'lip', 'opening']) {
    need(f[k] === undefined || num(f[k], 0, BIG), 'hardware.file.bad.size');
  }
  need(f.lead === undefined || num(f.lead, 5, 85), 'hardware.file.bad.size');
  need(f.ret === undefined || num(f.ret, 20, 90), 'hardware.file.bad.size');
  need(f.allow === undefined || num(f.allow, 0, 100), 'hardware.file.bad.size');
  need(f.knuckles === undefined || (Number.isInteger(f.knuckles) && f.knuckles >= 3 && f.knuckles <= 15), 'hardware.file.bad.size');
  need(f.holes === undefined || (Number.isInteger(f.holes) && f.holes >= 0 && f.holes <= 12), 'hardware.file.bad.size');
  need(f.kind !== 'hook' || f.holes === undefined || f.holes === 1 || f.holes === 2, 'hardware.file.bad.size');
  need(f.shape === undefined || HARDWARE_SHAPES.includes(f.shape), 'hardware.file.bad.choice');
  need(f.holeMode === undefined || HARDWARE_HOLES.includes(f.holeMode), 'hardware.file.bad.choice');
  need(f.mode === undefined || HARDWARE_MODES.includes(f.mode), 'hardware.file.bad.choice');
  need(f.screw === undefined || (typeof f.screw === 'string' && SCREWS[f.screw]), 'hardware.file.bad.choice');
  need(f.flutes === undefined || (Number.isInteger(f.flutes) && f.flutes >= 6 && f.flutes <= 60), 'hardware.file.bad.size');
  need(f.lobes === undefined || (Number.isInteger(f.lobes) && f.lobes >= 3 && f.lobes <= 8), 'hardware.file.bad.size');
  need(f.grip === undefined || KNOB_GRIPS.includes(f.grip), 'hardware.file.bad.choice');
  need(f.edge === undefined || KNOB_EDGES.includes(f.edge), 'hardware.file.bad.choice');
  need(f.shaft === undefined || KNOB_SHAFTS.includes(f.shaft), 'hardware.file.bad.choice');
  need(f.setScrew === undefined || KNOB_SCREWS.includes(f.setScrew), 'hardware.file.bad.choice');
  need(f.corner === undefined || num(f.corner, 45, 135), 'hardware.file.bad.size');
  need(f.gussetSize === undefined || num(f.gussetSize, 0.2, 1), 'hardware.file.bad.size');
  need(f.holesA === undefined || (Number.isInteger(f.holesA) && f.holesA >= 0 && f.holesA <= 6), 'hardware.file.bad.size');
  need(f.holesB === undefined || (Number.isInteger(f.holesB) && f.holesB >= 0 && f.holesB <= 6), 'hardware.file.bad.size');
  need(f.rows === undefined || f.rows === 1 || f.rows === 2, 'hardware.file.bad.size');
  need(f.holeShape === undefined || BRACKET_SHAPES.includes(f.holeShape), 'hardware.file.bad.choice');
  need(f.gusset === undefined || BRACKET_GUSSETS.includes(f.gusset), 'hardware.file.bad.choice');
  need((f.kind !== 'bracket' && f.kind !== 'hook') || f.holeMode === undefined || BRACKET_MODES.includes(f.holeMode), 'hardware.file.bad.choice');
  need(f.hookShape === undefined || HOOK_SHAPES.includes(f.hookShape), 'hardware.file.bad.choice');
  need(f.catch === undefined || typeof f.catch === 'boolean', 'hardware.file.bad.choice');
  const out = { kind: f.kind, plane, at: [...f.at], angle: f.angle ?? 0, op: f.op, reverse: f.reverse === true };
  for (const k of Object.keys(d)) if (!(k in out)) out[k] = f[k] === undefined ? d[k] : f[k];
  Object.assign(g, out);
}

/** Feature ids a hardware depends on: the face it stands on. */
export function hardwareDeps(f, nameFeatures) {
  if (f.type !== 'hardware' || !f.plane) return [];
  const d = new Set();
  if (f.plane.kind === 'face') { d.add(f.plane.feature); if (f.plane.name) nameFeatures(f.plane.name).forEach((x) => d.add(x)); }
  return [...d];
}

export const usesHardware = (part) => part.features.some((f) => f.type === 'hardware');
