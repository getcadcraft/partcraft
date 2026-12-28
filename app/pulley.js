/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: identifiers and numbers only; the words are in hardware.js callers. */
/**
 * pulley.js — 0.15 MW.774: the Printed hardware pulley's data (DOM-free; hardware.js calls it, pulley-mesh.js builds). Millimetres, 64-bit.
 * A plain idler or rope pulley, or (0.15 MW.35) a toothed pulley for a timing belt, from typed sizes: there are no belt presets or groove tables.
 *
 *   od (outside diameter), width (the wheel, along the axis)
 *   groove   'v' (vTop: width at the rim, vAngle: included angle, grooveDepth) | 'round' (ropeD: width of the groove and diameter of its bottom, grooveDepth)
 *   centre   'bore' (bore, flat for a D, clearance per side, shaft 'round' | 'd' | 'hex' | 'spline' (0.16 MW.1116: splines 4 to 60 and splineRoot, the shaft's diameter at the groove bottoms; clearance per side along the radius; 0.16 MW.1219: boreTurn, degrees, turns a D, hex or splined hole and the set screw with it, written only when not 0); hub hubOd x hubLen on the top face, 0 = none; setScrew
 *            'none' | 'tap' (screw) | 'typed' (setD) at setH above the wheel's top face, on +x) |
 *            'bearing' (seatD x seatW: the typed outside diameter and width of the bearing, seatFit added per side, lipW: how far the stop lip
 *            reaches inward; the pocket opens at the top, the lip is what is left under it; no hub)
 *   collar   'none' | 'one' (top face) | 'both' (collarD x collarH): thrust collars; with teeth these are the flanges and must be wider than the wheel
 *   groove   'teeth' (MW.35): beltTeeth grooves along the axis at beltPitch; od is not typed (pitch diameter = beltTeeth x beltPitch / pi, outside
 *            diameter = that - 2 x pitchOffset); toothForm 'round' (toothR: groove radius) | 'flat' (grooveBottomW: width at the bottom, toothAngle:
 *            included angle of the sides); grooveDepth; toothFit widens (each side) and deepens every groove. mateTeeth (0 = none) and centreDist
 *            only feed the belt length read-out.
 * Local frame: the axis is z, the lowest face on the plane (z = 0).
 */
export const PULLEY_GROOVES = ['v', 'round', 'teeth'];
export const PULLEY_FORMS = ['round', 'flat', 'curved'];   // MW.35; 0.16 MW.1130: curved (three arcs)
export const PULLEY_TEETH = { min: 10, max: 200 };
export const PULLEY_CENTRES = ['bore', 'bearing'];
export const PULLEY_COLLARS = ['none', 'one', 'both'];
export const PULLEY_NUMBERS = ['splineRoot', 'vTop', 'vAngle', 'grooveDepth', 'ropeD', 'seatD', 'seatW', 'lipW', 'seatFit', 'collarD', 'collarH', 'beltTeeth', 'beltPitch', 'toothR', 'grooveBottomW', 'toothAngle', 'pitchOffset', 'toothFit', 'mateTeeth', 'centreDist', 'beltT', 'mateBore', 'curveR', 'flankR', 'tipR'];
export const PULLEY_DRIVE_FITS = ['typed', 'belt'];   // MW.889
export const PULLEY_BELT_FORMS = ['teeth', 'plain'];
export const PULLEY_DEFAULTS = {
  od: 40, width: 10, groove: 'v', vTop: 6, vAngle: 40, grooveDepth: 6, ropeD: 4,
  centre: 'bore', bore: 8, flat: 7, clearance: 0.1, splines: 25, splineRoot: 7.2, shaft: 'round', setScrew: 'none', setH: 4, setD: 3, hubOd: 16, hubLen: 8,
  seatD: 22, seatW: 7, lipW: 1.5, seatFit: 0, collar: 'none', collarD: 20, collarH: 1,
  // MW.35: our own round starting numbers for a 2 mm pitch; they are not a belt maker's numbers
  beltTeeth: 20, beltPitch: 2, toothForm: 'round', toothR: 0.6, grooveBottomW: 0.8, toothAngle: 40, pitchOffset: 0.25, toothFit: 0.1, mateTeeth: 0, centreDist: 60,
  // MW.889: the belt drive is off unless ticked; the numbers are our own round ones
  beltT: 1.5, mateBore: 5, driveFit: 'typed', beltForm: 'teeth',
};
export const PULLEY_FIELDS = ['od', 'width', 'vTop', 'vAngle', 'ropeD', 'grooveDepth', 'bore', 'flat', 'clearance', 'boreTurn', 'splines', 'splineRoot', 'hubOd', 'hubLen', 'setH', 'setD', 'seatD', 'seatW', 'seatFit', 'lipW', 'collarD', 'collarH', 'wall',
  'beltTeeth', 'beltPitch', 'toothR', 'curveR', 'flankR', 'tipR', 'grooveBottomW', 'toothAngle', 'pitchOffset', 'toothFit', 'mateTeeth', 'centreDist', 'beltT', 'mateBore'];

/**
 * 0.16 MW.1130: the Curved tooth form's ready profiles, in millimetres: the belt tooth's own measures, named by pitch and shape. They are written
 * here from memory of public belt data and are starting values (see PULLEY_PROFILES_CHECKED). Not in PULLEY_DEFAULTS: a file with another form never carries them.
 */
export const PULLEY_PROFILE_KEYS = ['beltPitch', 'grooveDepth', 'curveR', 'flankR', 'tipR', 'pitchOffset'];
export const PULLEY_PROFILES = {
  c2: { beltPitch: 2, grooveDepth: 0.75, curveR: 0.555, flankR: 1.0, tipR: 0.15, pitchOffset: 0.254 },
  c3: { beltPitch: 3, grooveDepth: 1.14, curveR: 0.85, flankR: 1.52, tipR: 0.25, pitchOffset: 0.381 },
};
export const PULLEY_PROFILES_CHECKED = false;   // set true only after each number is read off a belt maker's data sheet
export const PULLEY_CURVE_DEFAULTS = { profile: 'c2', curveR: PULLEY_PROFILES.c2.curveR, flankR: PULLEY_PROFILES.c2.flankR, tipR: PULLEY_PROFILES.c2.tipR };
/** Which ready profile the numbers equal ('c2', 'c3'), else 'typed'. */
export function profileOf(f) {
  for (const [name, P] of Object.entries(PULLEY_PROFILES)) if (PULLEY_PROFILE_KEYS.every((k) => Math.abs(f[k] - P[k]) < 1e-9)) return name;
  return 'typed';
}
/** Choosing a profile writes its numbers; 'typed' leaves the numbers as they are. */
export function pulleyProfileSet(g, name) {
  const P = PULLEY_PROFILES[name];
  g.profile = name;
  if (P) Object.assign(g, P);
}
/** Choosing the Curved form brings the curve numbers in (the starting profile) when the feature has none; leaving it removes them, so other forms keep their file as before. */
export function pulleyFormSwitch(g, v) {
  g.toothForm = v;
  if (v === 'curved') { if (g.curveR === undefined) pulleyProfileSet(g, 'c2'); else g.profile = profileOf(g); }
  else { delete g.curveR; delete g.flankR; delete g.tipR; delete g.profile; }
}

/** MW.35: choosing Teeth (or leaving it) moves the sizes that mean another thing there. The depth always; the others only while they still are the starting ones. */
export function pulleyGrooveSwitch(g, v) {
  const was = g.groove;
  g.groove = v;
  if ((was === 'teeth') === (v === 'teeth')) return;
  const D = PULLEY_DEFAULTS, S = { grooveDepth: 0.8, bore: 5, flat: 4.5, hubOd: 10, collarD: 16 };
  const [from, to] = v === 'teeth' ? [D, S] : [S, D];
  g.grooveDepth = to.grooveDepth;
  if (g.bore === from.bore && g.flat === from.flat) { g.bore = to.bore; g.flat = to.flat; }
  for (const k of ['hubOd', 'collarD']) if (g[k] === from[k]) g[k] = to[k];
}

/** Whether Properties lists a pulley field now. */
export function pulleyShows(f, k) {
  const bore = f.centre !== 'bearing';
  const teeth = f.groove === 'teeth';
  switch (k) {
    case 'od': return !teeth;
    case 'vTop': case 'vAngle': return f.groove !== 'round' && !teeth;
    case 'ropeD': return f.groove === 'round';
    case 'beltTeeth': case 'beltPitch': case 'pitchOffset': case 'toothFit': case 'mateTeeth': return teeth;
    case 'toothR': return teeth && f.toothForm !== 'flat' && f.toothForm !== 'curved';
    case 'curveR': case 'flankR': case 'tipR': return teeth && f.toothForm === 'curved';
    case 'grooveBottomW': case 'toothAngle': return teeth && f.toothForm === 'flat';
    case 'centreDist': return teeth && f.mateTeeth > 0;
    case 'beltT': case 'mateBore': return teeth && f.mateTeeth > 0 && f.drive === true;
    case 'bore': case 'clearance': case 'hubOd': case 'hubLen': return bore;
    case 'flat': return bore && f.shaft === 'd';
    case 'splines': case 'splineRoot': return bore && f.shaft === 'spline';   // 0.16 MW.1116
    case 'boreTurn': return bore && f.shaft !== 'round';   // 0.16 MW.1219
    case 'setH': return bore && f.setScrew !== 'none';
    case 'setD': return bore && f.setScrew === 'typed';
    case 'seatD': case 'seatW': case 'seatFit': case 'lipW': return !bore;
    case 'collarD': case 'collarH': return f.collar !== 'none';
    default: return true;
  }
}

const R6 = (v) => +Number(v).toPrecision(6);

/**
 * MW.35: one tooth groove of a toothed pulley, in its own frame (u along the rim, counter-clockwise; v out along the groove's middle line).
 * `half` is the groove's right-hand side from the middle of its floor out to the rim circle as [u, v] corner points or an arc; `u`, `v` where it
 * meets the rim, `beta` the half angle it takes of the circle (>= pi / teeth: neighbouring grooves run into each other), `area` of one groove
 * (closed form, between the floor and the circle). The fit widens each side by toothFit and deepens by toothFit.
 */
export function toothGroove(f) {
  const N = f.beltTeeth, pitchD = N * f.beltPitch / Math.PI, od = pitchD - 2 * f.pitchOffset, Ro = od / 2;
  const depth = f.grooveDepth + f.toothFit, floor = Ro - depth;
  const out = { pitchD, od, depth, floor, u: NaN, v: NaN, beta: Math.PI, area: NaN, r: NaN, cv: NaN };
  if (!(Ro > 0 && floor > 0)) return out;
  const cap = (u) => Ro * Ro * Math.asin(Math.min(1, u / Ro)) - u * Math.sqrt(Math.max(0, Ro * Ro - u * u));   // the circle above its chord of half width u
  let u, v, body;
  if (f.toothForm === 'curved') {
    const ch = curveChain(Ro, f);
    if (!ch.ok) return out;
    return { ...out, ...ch, beta: Math.atan2(ch.u, ch.v), area: ch.half * 2 };
  }
  if (f.toothForm === 'flat') {
    const a = f.grooveBottomW / 2 + f.toothFit, tn = Math.tan(f.toothAngle * Math.PI / 360);
    const c = a * a + floor * floor - Ro * Ro;
    if (!(c < 0)) return out;
    const A = 1 + tn * tn, B = a * tn + floor, s = (-B + Math.sqrt(B * B - A * c)) / A;
    u = a + s * tn; v = floor + s;
    body = (a + u) * s;                                            // the trapezoid under the chord where the sides meet the circle
  } else {
    const r = f.toothR + f.toothFit, cv = floor + r;              // the groove's circle: its lowest point is the floor
    out.r = r; out.cv = cv;
    if (!(r < Ro)) return out;
    const straight = Math.sqrt(Ro * Ro - r * r);
    if (straight >= cv) {                                          // half a circle, then straight sides out to the rim
      u = r; v = straight;
      body = Math.PI * r * r / 2 + 2 * r * (v - cv);
    } else {                                                       // the arc meets the rim below its widest
      v = (Ro * Ro - r * r + cv * cv) / (2 * cv);
      u = Math.sqrt(Math.max(0, Ro * Ro - v * v));
      body = r * r * Math.acos(Math.max(-1, Math.min(1, (cv - v) / r))) - (cv - v) * u;
    }
  }
  return { ...out, u, v, beta: Math.atan2(u, v), area: body + cap(u) };
}

const arcArea = (cx, cy, r, a0, a1) => 0.5 * (r * r * (a1 - a0) + r * cx * (Math.sin(a1) - Math.sin(a0)) - r * cy * (Math.cos(a1) - Math.cos(a0)));   // half of the loop integral of (x dy - y dx), along an arc

/**
 * 0.16 MW.1130: the Curved groove's three arcs, in the groove's frame (the right-hand side; the left is its mirror), from the middle of the floor out to the rim:
 *   bottom  centre (0, cv), radius curveR + fit, from straight down to the join at CURVE_JOIN below the horizontal (its lowest point is the floor);
 *   flank   centre on that ray, curveR + flankR from the bottom's centre (so the two touch from outside and share the direction at the join: no corner), radius flankR - fit,
 *           bending out to meet the rounding;
 *   tip     the rounding, radius tipR (0 = none: the flank meets the rim itself), tangent to the flank and to the rim circle.
 * The fit widens and deepens the bottom and flank arcs (their centres stay); the rounding keeps its size. `ok` false with `why` ('shallow' | 'reach') when the chain cannot reach the rim.
 * Returns the arcs ({ cx, cy, r, a0, a1 }, angles in radians), `u`, `v` where it meets the rim, `half` (area of the half groove, under the rim circle).
 */
export const CURVE_JOIN = -5 * Math.PI / 180;   // where the bottom arc ends and the side arc begins: a little below its widest, so the groove flares to the rim
export function curveChain(Ro, f, depth = f.grooveDepth) {
  const fit = f.toothFit, rb = f.curveR + fit, rf = f.flankR - fit, rt = f.tipR;
  const cv = Ro - depth + f.curveR, sc = f.curveR + f.flankR, cu = sc * Math.cos(CURVE_JOIN), cy = cv + sc * Math.sin(CURVE_JOIN), floor = cv - rb;
  const bad = (why) => ({ ok: false, why });
  if (!(rb > 0 && rf > rt && rf > 0 && cv > 0 && floor > 0)) return bad('shallow');
  const a = Ro - rt, b = rf - rt, d = Math.hypot(cu, cy);
  if (!(d <= a + b + 1e-12 && d >= Math.abs(a - b) - 1e-12)) return bad(depth - f.curveR > 0 ? 'reach' : 'shallow');
  const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
  const ex = cu / d, ey = cy / d;                                    // along the line from the wheel's centre to the flank's centre
  const c1 = [x * ex - h * ey, x * ey + h * ex], c2 = [x * ex + h * ey, x * ey - h * ex], C3 = c1[0] < c2[0] ? c1 : c2;   // the one nearer the groove
  const nl = Math.hypot(C3[0] - cu, C3[1] - cy), dir = nl > 0 ? [(C3[0] - cu) / nl, (C3[1] - cy) / nl] : [-1, 0];
  const Q = [cu + dir[0] * rf, cy + dir[1] * rf];                    // flank to rounding
  const aq = Math.atan2(dir[1], dir[0]);
  if (!(aq > 0 && aq <= Math.PI + CURVE_JOIN + 1e-9 && C3[1] > 0)) return bad(aq > 0 ? 'reach' : 'shallow');   // the flank must run on from the join, not back
  const hc = Math.hypot(C3[0], C3[1]);
  const S = rt > 0 ? [C3[0] * Ro / hc, C3[1] * Ro / hc] : Q;          // where it meets the rim
  const as = Math.atan2(C3[1], C3[0]);
  const arcs = [{ cx: 0, cy: cv, r: rb, a0: -Math.PI / 2, a1: CURVE_JOIN }, { cx: cu, cy: cy, r: rf, a0: Math.PI + CURVE_JOIN, a1: aq }];
  if (rt > 0) arcs.push({ cx: C3[0], cy: C3[1], r: rt, a0: aq, a1: as });
  const ph = Math.atan2(S[1], S[0]);
  if (!(S[0] > rb - 1e-9 && ph < Math.PI / 2)) return bad('reach');
  let half = 0;
  for (const A of arcs) half += arcArea(A.cx, A.cy, A.r, A.a0, A.a1);
  half += arcArea(0, 0, Ro, ph, Math.PI / 2);
  return { ok: true, arcs, u: S[0], v: S[1], cv, half };
}

/** The smallest and largest grooveDepth the curved chain works for (scanned, then bisected), or null. For the refusal's words. */
export function curveDepthRange(f) {
  const Ro = (f.beltTeeth * f.beltPitch / Math.PI) / 2 - f.pitchOffset;
  const ok = (d) => curveChain(Ro, f, d).ok;
  const lo0 = f.curveR * 0.5, hi0 = f.curveR + 2 * f.flankR + 1, steps = 600, at = (i) => lo0 + (hi0 - lo0) * i / steps;
  let first = -1, last = -1;
  for (let i = 0; i <= steps; i++) if (ok(at(i))) { if (first < 0) first = i; last = i; }
  if (first < 0) return null;
  const edge = (bad, good) => { for (let k = 0; k < 60; k++) { const m = (bad + good) / 2; if (ok(m)) good = m; else bad = m; } return good; };
  return { min: first === 0 ? at(0) : edge(at(first - 1), at(first)), max: last === steps ? at(steps) : edge(at(last + 1), at(last)) };
}

/** MW.35: the length of an open belt round two pulleys of pitch radii r1, r2 at centre distance C (two arcs and two tangents). */
export function beltLength(r1, r2, C) {
  const dr = Math.abs(r2 - r1);
  return 2 * Math.sqrt(C * C - dr * dr) + Math.PI * (r1 + r2) + 2 * dr * Math.asin(dr / C);
}

/** MW.35: the belt read-out for the second pulley: { why } when it cannot be worked out, else the length at the typed centre distance, the nearest
 *  whole number of belt teeth and the centre distance that length gives. */
export function beltFacts(f) {
  const M = f.mateTeeth, p = f.beltPitch;
  if (!(M > 0)) return null;
  if (!(Number.isInteger(M) && M >= PULLEY_TEETH.min && M <= PULLEY_TEETH.max)) return { why: 'mate' };
  const r1 = f.beltTeeth * p / (2 * Math.PI), r2 = M * p / (2 * Math.PI), least = r1 + r2, C = f.centreDist;
  if (!(C > least)) return { why: 'close', least };
  const length = beltLength(r1, r2, C), shortest = beltLength(r1, r2, least);
  let teeth = Math.round(length / p);
  if (teeth * p < shortest) teeth = Math.floor(shortest / p) + 1;
  let lo = least, hi = teeth * p / 2 + 1;                          // the length grows with the distance and is at least twice it
  for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (beltLength(r1, r2, mid) < teeth * p) lo = mid; else hi = mid; }
  return { length, beltTeeth: teeth, centre: (lo + hi) / 2 };
}

/**
 * MW.889: the belt drive. { centre (the distance used), n (belt teeth), length (the pitch line), toothed (whether the belt carries teeth), why (why it is
 * plain although teeth were asked: 'typed' = the length is not a whole number of pitches) } or null when there is no drive (or its numbers do not work out).
 */
export function driveFacts(f) {
  if (f.drive !== true) return null;
  const B = beltFacts(f);
  if (!B || B.why) return null;
  const p = f.beltPitch;
  if (f.driveFit === 'belt') return { centre: B.centre, n: B.beltTeeth, length: B.beltTeeth * p, toothed: f.beltForm !== 'plain', why: '' };
  const whole = Math.abs(B.length / p - Math.round(B.length / p)) < 1e-6;
  const want = f.beltForm !== 'plain';
  return { centre: f.centreDist, n: Math.round(B.length / p), length: B.length, toothed: want && whole, why: want && !whole ? 'typed' : '' };
}

/** MW.889: the second pulley's own numbers (the same flanges' overhang, width and groove; its own tooth count and bore; no hub or set screw). */
export function matePulley(f) {
  const T1 = toothGroove(f), T2 = toothGroove({ ...f, beltTeeth: f.mateTeeth });
  const over = f.collar === 'none' ? 0 : f.collarD - T1.od;
  return { ...f, beltTeeth: f.mateTeeth, bore: f.mateBore, shaft: 'round', flat: f.mateBore - 0.5, hubLen: 0, setScrew: 'none', drive: false, mateTeeth: 0, boreTurn: 0,
    collarD: f.collar === 'none' ? f.collarD : T2.od + over };
}

/** The sizes derived from the fields: the groove, the stack along the axis, how far the centre reaches. */
export function pulleyGeometry(f, screws = {}) {
  const teeth = f.groove === 'teeth';
  const T = teeth ? toothGroove(f) : null;
  const od = teeth ? T.od : f.od;
  const R = od / 2, d = teeth ? T.depth : f.grooveDepth, round = f.groove === 'round', bearing = f.centre === 'bearing';
  const mouth = teeth ? 2 * T.u : round ? f.ropeD : f.vTop;
  const botW = teeth ? (f.toothForm === 'flat' ? f.grooveBottomW + 2 * f.toothFit : 0) : round ? 0 : f.vTop - 2 * d * Math.tan(f.vAngle * Math.PI / 360);
  const bR = f.shaft === 'hex' ? (f.bore + 2 * f.clearance) / Math.sqrt(3) : f.bore / 2 + f.clearance;   // the farthest a shaft bore reaches from the axis
  const seatR = f.seatD / 2 + f.seatFit;
  const inner = bearing ? seatR : bR;
  const z0 = f.collar === 'both' ? f.collarH : 0;                     // the wheel's underside
  const zTop = z0 + f.width;                                          // the wheel's top face
  const hub = !bearing && f.hubLen > 0 ? f.hubLen : 0;
  const collarTop = f.collar === 'none' ? 0 : f.collarH;
  const height = zTop + Math.max(hub, collarTop);
  const setD = bearing || f.setScrew === 'none' ? 0 : f.setScrew === 'typed' ? f.setD : (screws[f.screw] ? screws[f.screw].tap : NaN);
  return { od, R, teethGroove: T, depth: d, mouth, botW, bottomR: R - d, bR, seatR, inner, z0, zTop, zc: z0 + f.width / 2, hub, collarTop, height, setD,
    wallLeft: R - d - inner, lip: bearing ? height - f.seatW : 0, lipHoleR: bearing ? seatR - f.lipW : 0 };
}

/** [message key, values] when the sizes cannot make a pulley, else null. */
export function pulleyProblem(f, pos, nn, screws, shafts, screwModes) {
  if (!PULLEY_GROOVES.includes(f.groove) || !PULLEY_CENTRES.includes(f.centre) || !PULLEY_COLLARS.includes(f.collar)) return ['hardware.err.kind'];
  const teeth = f.groove === 'teeth';
  if (!((teeth || pos(f.od)) && pos(f.width) && pos(f.grooveDepth))) return ['hardware.err.positive'];
  const round = f.groove === 'round', bearing = f.centre === 'bearing';
  if (teeth) {
    const flat = f.toothForm === 'flat', curved = f.toothForm === 'curved';
    if (!PULLEY_FORMS.includes(f.toothForm)) return ['hardware.err.kind'];
    if (!(Number.isInteger(f.beltTeeth) && f.beltTeeth >= PULLEY_TEETH.min && f.beltTeeth <= PULLEY_TEETH.max)) return ['hardware.err.pulley_teeth', PULLEY_TEETH];
    if (!(pos(f.beltPitch) && nn(f.pitchOffset) && nn(f.toothFit) && (curved ? pos(f.curveR) && pos(f.flankR) && nn(f.tipR) : flat ? pos(f.grooveBottomW) : pos(f.toothR)))) return ['hardware.err.positive'];
    if (flat && !(f.toothAngle >= 0 && f.toothAngle <= 60)) return ['hardware.err.pulley_tooth_angle'];
    const pitchD = f.beltTeeth * f.beltPitch / Math.PI;
    if (!(pitchD - 2 * f.pitchOffset > 0)) return ['hardware.err.pulley_no_od', { pitch: R6(pitchD), max: R6(pitchD / 2) }];
    if (curved) {   // 0.16 MW.1130: the three arcs must make a tangent chain from the floor to the rim
      const fit = f.toothFit;
      if (!(f.flankR > f.curveR && f.flankR > fit)) return ['hardware.err.pulley_curve_flank', { min: R6(Math.max(f.curveR, fit)) }];
      const room = f.grooveDepth - f.curveR;
      if (!(room > 0)) return ['hardware.err.pulley_curve_shallow', { min: R6(f.curveR), depth: R6(f.grooveDepth) }];
      if (!(f.tipR < f.flankR - 1e-12 && f.tipR < room)) return ['hardware.err.pulley_curve_tip', { max: R6(Math.min(f.flankR, room)) }];
      const ch = curveChain(pitchD / 2 - f.pitchOffset, f);
      if (!ch.ok) {
        const rg = curveDepthRange(f);
        if (!rg) return ['hardware.err.pulley_curve_none'];
        return f.grooveDepth < rg.min ? ['hardware.err.pulley_curve_shallow', { min: R6(rg.min), depth: R6(f.grooveDepth) }] : ['hardware.err.pulley_curve_reach', { max: R6(rg.max), depth: R6(f.grooveDepth) }];
      }
    }
  } else {
    if (round ? !pos(f.ropeD) : !(pos(f.vTop) && Number.isFinite(f.vAngle))) return ['hardware.err.positive'];
    if (!round && !(f.vAngle >= 10 && f.vAngle <= 150)) return ['hardware.err.pulley_angle'];
  }
  if (bearing) {
    if (!(pos(f.seatD) && pos(f.seatW) && pos(f.lipW) && nn(f.seatFit))) return ['hardware.err.positive'];
  } else {
    if (!shafts.includes(f.shaft) || !screwModes.includes(f.setScrew)) return ['hardware.err.kind'];
    if (!(pos(f.bore) && nn(f.clearance) && nn(f.hubLen) && (f.hubLen === 0 || pos(f.hubOd)))) return ['hardware.err.positive'];
    if (f.shaft === 'spline' && !(Number.isInteger(f.splines) && f.splines >= 4 && f.splines <= 60)) return ['gear.err.spline_count'];   // 0.16 MW.1116
    if (f.shaft === 'spline' && !(f.splineRoot > f.bore / 2 && f.splineRoot < f.bore)) return ['gear.err.spline_root'];
    if (f.shaft !== 'round' && !(Math.abs(f.boreTurn || 0) <= 360)) return ['gear.err.bore_turn'];   // 0.16 MW.1219
    if (f.shaft === 'd' && !(f.flat < f.bore - 1e-9 && f.flat >= f.bore / 2 - 1e-9)) return ['hardware.err.knob_flat', { min: R6(f.bore / 2), max: R6(f.bore) }];
  }
  if (f.collar !== 'none' && !(pos(f.collarD) && pos(f.collarH))) return ['hardware.err.positive'];
  const g = pulleyGeometry(f, screws);
  if (teeth) {
    const room = g.R - g.inner - f.wall;
    if (g.wallLeft < f.wall - 1e-9) return [bearing ? 'hardware.err.pulley_teeth_wall_seat' : 'hardware.err.pulley_teeth_wall_bore', { depth: R6(g.depth), od: R6(g.od), have: R6(Math.max(g.wallLeft, 0)), wall: R6(f.wall), max: R6(Math.max(room - f.toothFit, 0)) }];
    const T = g.teethGroove, pitch = 2 * Math.PI * g.R / f.beltTeeth;
    if (!(T.beta < Math.PI / f.beltTeeth - 1e-9)) {
      const wide = Number.isFinite(T.u) ? 2 * T.beta * g.R : f.toothForm === 'curved' ? 2 * (f.curveR + f.toothFit) : f.toothForm === 'flat' ? f.grooveBottomW + 2 * f.toothFit : 2 * (f.toothR + f.toothFit);
      return ['hardware.err.pulley_teeth_wide', { groove: R6(wide), pitch: R6(pitch) }];
    }
  }
  if (!teeth && g.wallLeft < f.wall - 1e-9) return [bearing ? 'hardware.err.pulley_wall_seat' : 'hardware.err.pulley_wall_bore', { depth: R6(f.grooveDepth), od: R6(f.od), have: R6(Math.max(g.wallLeft, 0)), wall: R6(f.wall), max: R6(Math.max(g.R - g.inner - f.wall, 0)) }];
  if (!teeth && g.mouth > f.width - 2 * f.wall + 1e-9) return ['hardware.err.pulley_groove_wide', { groove: R6(g.mouth), width: R6(f.width), wall: R6(f.wall), min: R6(g.mouth + 2 * f.wall) }];
  if (teeth) {
    // the toothed wheel's collars are the belt's flanges
    if (f.collar !== 'none' && !(f.collarD > g.od + 1e-9)) return ['hardware.err.pulley_flange_small', { od: R6(g.od), min: R6(Math.ceil((g.od + 1) * 10) / 10) }];
  } else if (round) {
    if (f.grooveDepth < f.ropeD / 2 - 1e-9) return ['hardware.err.pulley_round_shallow', { min: R6(f.ropeD / 2) }];
  } else if (g.botW < -1e-9) return ['hardware.err.pulley_v_cross', { angle: R6(f.vAngle), top: R6(f.vTop), max: R6(f.vTop / 2 / Math.tan(f.vAngle * Math.PI / 360)) }];
  if (f.collar !== 'none') {
    if (!teeth && f.collarD > f.od + 1e-9) return ['hardware.err.pulley_collar_big', { max: R6(f.od) }];
    if (f.collarD / 2 - g.inner < f.wall - 1e-9) return ['hardware.err.pulley_collar_small', { min: R6(2 * (g.inner + f.wall)) }];
    if (g.hub > 0 && f.collarD <= f.hubOd + 1e-9) return ['hardware.err.pulley_collar_hub', { hub: R6(f.hubOd) }];
  }
  if (bearing) {
    if (g.lipHoleR <= 1e-9) return ['hardware.err.pulley_lip_wide', { max: R6(g.seatR) }];
    if (g.lip < f.wall - 1e-9) return ['hardware.err.pulley_lip_thin', { have: R6(Math.max(g.lip, 0)), wall: R6(f.wall), max: R6(Math.max(g.height - f.wall, 0)) }];
    return null;
  }
  if (g.hub > 0) {
    if (f.hubOd > g.od + 1e-9) return ['hardware.err.pulley_hub_big', { max: R6(g.od) }];
    if (f.hubOd / 2 - g.bR < f.wall - 1e-9) return ['hardware.err.pulley_hub_thin', { min: R6(2 * (g.bR + f.wall)) }];
  }
  if (f.setScrew !== 'none') {
    if (!(g.setD > 0)) return ['hardware.err.positive'];
    if (!(g.hub > 0)) return ['hardware.err.pulley_set_nohub'];
    const low = g.collarTop + g.setD / 2, high = g.hub - g.setD / 2;
    if (!Number.isFinite(f.setH) || high < low - 1e-9) return ['hardware.err.pulley_set_room', { min: R6(g.collarTop + g.setD) }];
    if (f.setH < low - 1e-9 || f.setH > high + 1e-9) return ['hardware.err.pulley_set_high', { min: R6(low), max: R6(high) }];
  }
  if (f.drive === true && teeth) {
    const bad = driveProblem(f, pos, nn, screws, shafts, screwModes);
    if (bad) return bad;
  }
  return null;
}

/** MW.889: why a belt drive cannot be made, as [message key, values], else null. */
function driveProblem(f, pos, nn, screws, shafts, screwModes) {
  if (!PULLEY_DRIVE_FITS.includes(f.driveFit ?? 'typed') || !PULLEY_BELT_FORMS.includes(f.beltForm ?? 'teeth')) return ['hardware.err.kind'];
  const M = f.mateTeeth;
  if (!(Number.isInteger(M) && M >= PULLEY_TEETH.min && M <= PULLEY_TEETH.max)) return ['hardware.err.pulley_drive_mate', { min: PULLEY_TEETH.min, max: PULLEY_TEETH.max }];
  if (!(pos(f.beltT) && pos(f.mateBore) && pos(f.centreDist))) return ['hardware.err.positive'];
  if (f.beltT < f.wall - 1e-9) return ['hardware.err.pulley_drive_thin', { have: R6(f.beltT), wall: R6(f.wall) }];
  if (!(f.width - 2 * f.toothFit >= f.wall - 1e-9)) return ['hardware.err.pulley_drive_narrow', { have: R6(f.width - 2 * f.toothFit), wall: R6(f.wall), fit: R6(f.toothFit) }];
  const g1 = pulleyGeometry(f), g2 = pulleyGeometry({ ...f, beltTeeth: M }), least = g1.R + g2.R + 2 * f.beltT;
  const fa = driveFacts(f), c = fa ? fa.centre : f.centreDist;
  if (!(c >= least - 1e-9)) return ['hardware.err.pulley_drive_close', { least: R6(least), have: R6(c), t: R6(f.beltT) }];
  const P2 = matePulley(f), bad = pulleyProblem(P2, pos, nn, screws, shafts, screwModes);
  if (bad) return ['hardware.err.pulley_drive_second', { why: bad }];
  if (f.collar !== 'none' && !(c > P2.collarD / 2 + f.collarD / 2 - 1e-9)) return ['hardware.err.pulley_drive_flanges', { least: R6(f.collarD / 2 + P2.collarD / 2) }];
  return null;
}

/** Read-outs (closed form, 64-bit; the volume is NaN with a set screw, whose crossing hole has no simple one). */
export function pulleyFacts(f, screws) {
  const g = pulleyGeometry(f, screws), R = g.R, d = g.depth, P = Math.PI;
  let groove;
  if (f.groove === 'teeth') groove = f.beltTeeth * g.teethGroove.area * f.width;
  else if (f.groove === 'round') {
    const r = f.ropeD / 2, h = d - r, rc = R - h;                   // straight walls h deep, then half a circle about radius rc
    groove = 2 * P * (R - h / 2) * (2 * r * h) + 2 * P * (rc - 4 * r / (3 * P)) * (P * r * r / 2);
  } else {
    const a = f.vTop, b = g.botW, area = d * (a + b) / 2, depthC = d * (a + 2 * b) / (3 * (a + b));
    groove = 2 * P * (R - depthC) * area;
  }
  let v = P * R * R * f.width - groove;
  if (f.collar !== 'none') v += (f.collar === 'both' ? 2 : 1) * P * f.collarD * f.collarD / 4 * f.collarH;
  if (g.hub > 0) v += P * f.hubOd * f.hubOd / 4 * g.hub - (f.collar !== 'none' ? P * f.hubOd * f.hubOd / 4 * Math.min(f.collarH, g.hub) : 0);
  if (f.centre === 'bearing') v -= P * g.seatR ** 2 * f.seatW + P * g.lipHoleR ** 2 * g.lip;
  else {
    let area = P * g.bR * g.bR;
    if (f.shaft === 'hex') area = Math.sqrt(3) / 2 * (f.bore + 2 * f.clearance) ** 2;
    else if (f.shaft === 'spline') area = f.splines * g.bR * (f.splineRoot / 2 + f.clearance) * Math.sin(Math.PI / f.splines);   // 0.16 MW.1116: a 2N star, N R r sin(π/N)
    else if (f.shaft === 'd') { const x = -f.bore / 2 + f.flat; area -= g.bR * g.bR * Math.acos(Math.min(1, x / g.bR)) - x * Math.sqrt(Math.max(0, g.bR * g.bR - x * x)); }
    v -= area * g.height;
  }
  return { ...g, volume: f.setScrew !== 'none' && f.centre === 'bore' ? NaN : v, bottomD: 2 * g.bottomR };
}

/** 0.16 MW.1219: the turn that applies to a pulley's bore (degrees): none on a round hole or a bearing seat. */
export const pulleyTurnOf = (f) => (f.centre === 'bearing' || f.shaft === 'round' || !Number.isFinite(f.boreTurn) ? 0 : f.boreTurn);
export const pulleyTurned = (f) => f.type === 'hardware' && f.kind === 'pulley' && pulleyTurnOf(f) !== 0;
export const usesPulley = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'pulley');
/** MW.35: a toothed pulley (an older PartCraft would not know the groove; its other checks would not accept more than 40 teeth). */
/** MW.889: a belt drive (an older PartCraft would not know the second pulley or the belt). */
export const usesBeltDrive = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'pulley' && f.drive === true);
export const usesPulleyTeeth = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'pulley' && f.groove === 'teeth');
