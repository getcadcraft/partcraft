/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * spring.js — 0.15 MW.677: the Printed hardware kind "spring" (DOM-free). Flat springs a 3D printer suits, laid on their plane and pushed `thick` up.
 * Lengths in millimeters, 64-bit. Outlines, checks, a rough stiffness and the print warnings; spring-mesh.js builds the solid.
 *
 *   spForm 'spiral'     a hub (spHub across, bore spBore) and a strip spStrip wide wound spTurns times, spGap between turns (an Archimedean spiral),
 *                       joined to the hub by a short root and ending in an outer mount (spTab long, spTabW wide, hole spHole)
 *          'serpentine' a zig-zag of spBends U-turns, runs spPitch apart, spSpan across, between two end blocks spEnd long (each with a hole spHole)
 *          'leaf'       an arc of camber spCamber over spLength between two mounting eyes spEye across (hole spHole)
 *          'centering'  spArms S-shaped arms (swing spCurve) between a hub (spHub, bore spBore) and an outer ring (spOuter across, spRing thick)
 *   thick (the height), nozzle (line width: the strip should be two lines), spMinGap (warn about a smaller free gap), wall (least wall round a hole)
 *
 * Stiffness (rough): straight-beam energy along the strip's middle line, E from the part's material. Spiral: torsion E·I/L (L = strip length).
 * The others: compliance = ∫ M²/(E·I) ds (+ the stretch N²/(E·A)) for a unit load, ends held as each form says. I = thick·strip³/12, A = thick·strip.
 */
import { t } from './i18n.js';
import { MATERIALS } from './materials.js';

export const SPRING_KINDS = ['spring'];
export const SPRING_FORMS = ['spiral', 'serpentine', 'leaf', 'centering'];
export const SPRING_FIELDS = ['spStrip', 'thick', 'spTurns', 'spGap', 'spBends', 'spPitch', 'spSpan', 'spEnd', 'spLength', 'spCamber', 'spEye',
  'spArms', 'spOuter', 'spRing', 'spCurve', 'spHub', 'spBore', 'spTab', 'spTabW', 'spHole', 'wall', 'nozzle', 'spMinGap'];
export const SPRING_DEFAULTS = {
  op: 'new', spForm: 'spiral', spStrip: 1.2, thick: 3, spTurns: 4, spGap: 1.5, spHub: 12, spBore: 5, spTab: 8, spTabW: 9, spHole: 3.4,
  spBends: 4, spPitch: 4, spSpan: 20, spEnd: 8, spLength: 60, spCamber: 8, spEye: 10, spArms: 3, spOuter: 60, spRing: 3, spCurve: 4,
  wall: 1.2, nozzle: 0.4, spMinGap: 0.4,
};
export const SPRING_MAX = { turns: 40, bends: 60, arms: 12, size: 2000 };
/** Which forms show a field. The others (thick, strip, wall, nozzle, gap limit) are shared. */
const OF = {
  spTurns: ['spiral'], spGap: ['spiral'], spTab: ['spiral'], spTabW: ['spiral'],
  spBends: ['serpentine'], spPitch: ['serpentine'], spSpan: ['serpentine'], spEnd: ['serpentine'],
  spLength: ['leaf'], spCamber: ['leaf'], spEye: ['leaf'],
  spArms: ['centering'], spOuter: ['centering'], spRing: ['centering'], spCurve: ['centering'],
  spHub: ['spiral', 'centering'], spBore: ['spiral', 'centering'], spHole: ['spiral', 'serpentine', 'leaf'],
};
export const springShows = (f, k) => !OF[k] || OF[k].includes(f.spForm);

const R6 = (v) => +Number(v).toPrecision(6);
const TAU = 2 * Math.PI;
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** A strip `w` wide along the polyline `pts` (mitred joints) → its outline, counter-clockwise. */
export function stripOutline(pts, w) {
  const h = w / 2, left = [], right = [];
  const unit = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], n = Math.hypot(x, y); return [x / n, y / n]; };
  for (let i = 0; i < pts.length; i++) {
    const d0 = unit(pts[Math.max(0, i - 1)], pts[Math.max(1, i)]), d1 = unit(pts[Math.min(i, pts.length - 2)], pts[Math.min(i + 1, pts.length - 1)]);
    let tx = d0[0] + d1[0], ty = d0[1] + d1[1];
    const n = Math.hypot(tx, ty); tx /= n; ty /= n;
    const k = h / Math.max(0.5, tx * d0[0] + ty * d0[1]);
    left.push([pts[i][0] - ty * k, pts[i][1] + tx * k]);
    right.push([pts[i][0] + ty * k, pts[i][1] - tx * k]);
  }
  return [...right, ...left.reverse()];
}

/* ----- middle lines ----- */
export const spiralPitch = (f) => f.spStrip + f.spGap;
export const spiralStart = (f) => f.spHub / 2 + f.spGap + f.spStrip / 2;
export function spiralLine(f, per = 96) {
  const n = Math.max(8, Math.ceil(per * f.spTurns)), r0 = spiralStart(f), p = spiralPitch(f), out = [];
  for (let i = 0; i <= n; i++) { const a = TAU * f.spTurns * i / n, r = r0 + p * f.spTurns * i / n; out.push([r * Math.cos(a), r * Math.sin(a)]); }
  return out;
}
/** The free length of the zig-zag between the two blocks. */
export const serpentineLength = (f) => 2 * (f.spPitch - f.spStrip / 2) + f.spBends * f.spPitch;
export function serpentineLine(f) {
  const R = f.spPitch / 2, A = f.spSpan / 2 - f.spStrip / 2 - R, x0 = f.spPitch - f.spStrip / 2, L = serpentineLength(f), pts = [[0, 0]];
  const push = (p) => { const q = pts[pts.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-7) pts.push(p); };
  const arc = (cx, cy, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); } };
  arc(x0 - R, R, -Math.PI / 2, 0, 12);
  for (let k = 0; k < f.spBends; k++) {
    const s = k % 2 === 0 ? 1 : -1;
    arc(x0 + k * f.spPitch + R, s * A, Math.PI, s > 0 ? 0 : TAU, 24);
  }
  const s = (f.spBends - 1) % 2 === 0 ? 1 : -1, xn = x0 + f.spBends * f.spPitch;
  arc(xn + R, s * R, Math.PI, s > 0 ? 1.5 * Math.PI : Math.PI / 2, 12);
  push([L, 0]);
  return pts.map(([x, y]) => [x - L / 2, y]);
}
export function leafLine(f, n = 128) {
  const half = f.spLength / 2, h = f.spCamber, out = [];
  if (!(h > 1e-9)) { for (let i = 0; i <= n; i++) out.push([-half + f.spLength * i / n, 0]); return out; }
  const R = (half * half + h * h) / (2 * h), a = Math.atan2(half, R - h);
  for (let i = 0; i <= n; i++) { const u = -a + 2 * a * i / n; out.push([R * Math.sin(u), h - R + R * Math.cos(u) - h / 2]); }
  out[0] = [-half, -h / 2]; out[n] = [half, -h / 2];
  return out;
}
/** One centering arm from the hub's edge to the ring's inner edge, along +x. */
export function armLine(f, n = 160) {
  const ra = f.spHub / 2, rb = f.spOuter / 2 - f.spRing, out = [];
  for (let i = 0; i <= n; i++) { const u = i / n; out.push([ra + (rb - ra) * u, i === n ? 0 : f.spCurve * Math.sin(TAU * u)]); }
  return out;
}
const turned = (pts, a) => pts.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
/** The arm with a short straight run at each end, so it is well joined to the hub and the ring. */
function armJoined(f) {
  const line = armLine(f), over = (p, q, d) => { const n = Math.hypot(q[0] - p[0], q[1] - p[1]); return [q[0] + (q[0] - p[0]) / n * d, q[1] + (q[1] - p[1]) / n * d]; };
  const inner = Math.min(f.spStrip, (f.spHub - f.spBore) / 4), outer = Math.min(f.spStrip, f.spRing / 2);
  return [over(line[1], line[0], inner), ...line, over(line[line.length - 2], line[line.length - 1], outer)];
}

/** The smallest free gap between neighbouring arms, and between an arm's swing and the ring (mm; Infinity when there is nothing to meet). */
export function armClearances(f) {
  const line = armLine(f, 240), ra = f.spHub / 2, rb = f.spOuter / 2 - f.spRing, w = f.spStrip;
  const mid = line.filter(([x, y]) => { const r = Math.hypot(x, y); return r > ra + w && r < rb - w; });
  const next = turned(mid, TAU / f.spArms);
  let arms = Infinity;
  for (const p of mid) for (const q of next) arms = Math.min(arms, Math.hypot(p[0] - q[0], p[1] - q[1]) - w);
  let ring = Infinity;
  for (let i = 24; i <= 204; i++) ring = Math.min(ring, rb - Math.hypot(line[i][0], line[i][1]) - w / 2);
  return { arms, ring };
}

/** The smallest free gap the strip leaves (mm), or null where there is none to speak of (a leaf). */
export function springGap(f) {
  if (f.spForm === 'spiral') return f.spGap;
  if (f.spForm === 'serpentine') return f.spPitch - f.spStrip;
  if (f.spForm === 'centering') { const c = armClearances(f); const g = Math.min(c.arms, c.ring); return Number.isFinite(g) ? g : null; }
  return null;
}

/** [message key, values] when the sizes cannot make the spring, else null. The words say what to change. */
export function springProblem(f) {
  const pos = (v) => Number.isFinite(v) && v > 0 && v <= SPRING_MAX.size, nn = (v) => Number.isFinite(v) && v >= 0 && v <= SPRING_MAX.size;
  if (!SPRING_FORMS.includes(f.spForm)) return ['hardware.err.kind'];
  if (f.op !== 'add' && f.op !== 'new') return ['hardware.err.spring_op'];
  if (!(pos(f.spStrip) && pos(f.thick) && pos(f.wall) && pos(f.nozzle) && nn(f.spMinGap) && nn(f.spHole))) return ['hardware.err.positive'];
  const w = f.spStrip, hole = (room) => (f.spHole > 0 && f.spHole + 2 * f.wall > room + 1e-9 ? ['hardware.err.spring_hole', { max: R6(Math.max(0, room - 2 * f.wall)) }] : null);
  const hub = () => (!(pos(f.spHub) && nn(f.spBore)) ? ['hardware.err.positive'] : f.spHub < f.spBore + 2 * f.wall - 1e-9 ? ['hardware.err.spring_hub', { min: R6(f.spBore + 2 * f.wall) }] : null);
  if (f.spForm === 'spiral') {
    if (!(Number.isFinite(f.spGap) && pos(f.spTab) && pos(f.spTabW))) return ['hardware.err.positive'];
    if (!(f.spGap >= 0.05 && f.spGap <= SPRING_MAX.size)) return ['hardware.err.spring_cross', { min: 0.05 }];
    if (!(f.spTurns >= 1 && f.spTurns <= SPRING_MAX.turns)) return ['hardware.err.spring_turns', { max: SPRING_MAX.turns }];
    return hub() || (f.spHub / 2 < w ? ['hardware.err.spring_hub', { min: R6(2 * w) }] : null) || hole(Math.min(f.spTab, f.spTabW));
  }
  if (f.spForm === 'serpentine') {
    if (!(pos(f.spPitch) && pos(f.spSpan) && pos(f.spEnd))) return ['hardware.err.positive'];
    if (!(Number.isInteger(f.spBends) && f.spBends >= 1 && f.spBends <= SPRING_MAX.bends)) return ['hardware.err.spring_bends', { max: SPRING_MAX.bends }];
    if (f.spPitch - w < 0.05 - 1e-9) return ['hardware.err.spring_pitch', { min: R6(w + 0.05) }];
    if (f.spSpan < w + 2 * f.spPitch - 1e-9) return ['hardware.err.spring_span', { min: R6(w + 2 * f.spPitch) }];
    return hole(Math.min(f.spEnd, f.spSpan));
  }
  if (f.spForm === 'leaf') {
    if (!(pos(f.spLength) && nn(f.spCamber) && pos(f.spEye))) return ['hardware.err.positive'];
    if (f.spEye < w - 1e-9) return ['hardware.err.spring_eye', { min: R6(w) }];
    if (f.spLength < f.spEye + w - 1e-9) return ['hardware.err.spring_short', { min: R6(f.spEye + w) }];
    if (f.spCamber > f.spLength / 2 + 1e-9) return ['hardware.err.spring_camber', { max: R6(f.spLength / 2) }];
    return hole(f.spEye);
  }
  if (!(pos(f.spOuter) && pos(f.spRing) && nn(f.spCurve))) return ['hardware.err.positive'];
  if (!(Number.isInteger(f.spArms) && f.spArms >= 2 && f.spArms <= SPRING_MAX.arms)) return ['hardware.err.spring_arms', { max: SPRING_MAX.arms }];
  const h = hub();
  if (h) return h;
  const free = f.spOuter / 2 - f.spRing - f.spHub / 2;
  if (!(free >= 2 * w)) return ['hardware.err.spring_ring', { min: R6(f.spHub + 2 * f.spRing + 4 * w) }];
  const most = free * free / (4 * Math.PI * Math.PI * w);   // the tightest bend of the S keeps a radius over one strip width
  if (f.spCurve > most + 1e-9) return ['hardware.err.spring_curve', { max: R6(most) }];
  const c = armClearances(f);
  if (c.ring < 0.05 || c.arms < 0.05) return ['hardware.err.spring_meet'];
  return null;
}

/**
 * The outline on the spring's plane: { add: [outlines to join], holes: [{x, y, r}] to cut after, clip: radius to keep inside (or null) }.
 * Discs are {x, y, r}; everything else is a closed polygon [[x, y], ...].
 */
export function springShape(f) {
  const w = f.spStrip, add = [], holes = [];
  const hole = (x, y) => { if (f.spHole > 0) holes.push({ x, y, r: f.spHole / 2 }); };
  if (f.spForm === 'spiral') {
    const line = spiralLine(f), R = f.spHub / 2, r0 = spiralStart(f), re = r0 + spiralPitch(f) * f.spTurns, ae = TAU * f.spTurns;
    add.push({ x: 0, y: 0, r: R });
    add.push(rect(Math.max(0, R - Math.min(2, R / 2)), 0, r0 + w / 2, w));   // the root: hub to the first turn
    add.push(stripOutline(line, w));
    // the outer mount: a sector from the strip's middle line outward, over the last `spTabW` of the strip
    const span = Math.min(f.spTabW / re, TAU * Math.min(f.spTurns, 1) / 3), out = re + w / 2 + f.spTab, p = spiralPitch(f), n = 24, tab = [];
    for (let i = 0; i <= n; i++) { const a = ae - span + span * i / n, r = re - p * (ae - a) / TAU; tab.push([r * Math.cos(a), r * Math.sin(a)]); }
    for (let i = n; i >= 0; i--) { const a = ae - span + span * i / n; tab.push([out * Math.cos(a), out * Math.sin(a)]); }
    tab.reverse();
    add.push(tab);
    const rh = re + w / 2 + f.spTab / 2, ah = ae - span / 2;
    hole(rh * Math.cos(ah), rh * Math.sin(ah));
    if (f.spBore > 0) holes.push({ x: 0, y: 0, r: f.spBore / 2 });
    return { add, holes, clip: null };
  }
  if (f.spForm === 'serpentine') {
    const line = serpentineLine(f), L = serpentineLength(f), over = Math.min(f.spEnd / 2, w);
    add.push(stripOutline([[-L / 2 - over, 0], ...line.slice(1, -1), [L / 2 + over, 0]], w));
    for (const s of [-1, 1]) {
      const a = s * L / 2, b = s * (L / 2 + f.spEnd);
      add.push(rect(Math.min(a, b), -f.spSpan / 2, Math.max(a, b), f.spSpan / 2));
      hole(s * (L / 2 + f.spEnd / 2), 0);
    }
    return { add, holes, clip: null };
  }
  if (f.spForm === 'leaf') {
    const line = leafLine(f);
    add.push(stripOutline(line, w));
    for (const [x, y] of [line[0], line[line.length - 1]]) { add.push({ x, y, r: f.spEye / 2 }); hole(x, y); }
    return { add, holes, clip: null };
  }
  const O = f.spOuter / 2, ri = O - f.spRing, arm = stripOutline(armJoined(f), w);
  add.push({ ring: true, outer: O, inner: ri });
  add.push({ x: 0, y: 0, r: f.spHub / 2 });
  for (let k = 0; k < f.spArms; k++) add.push(turned(arm, TAU * k / f.spArms));
  if (f.spBore > 0) holes.push({ x: 0, y: 0, r: f.spBore / 2 });
  return { add, holes, clip: O };
}

/* ----- stiffness ----- */
export const lineLength = (pts) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
/** ∫ over the line's segments, at each segment's middle: fn(x, y, ds, tx, ty). */
function along(pts, fn) {
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], ds = Math.hypot(bx - ax, by - ay);
    if (ds > 0) fn((ax + bx) / 2, (ay + by) / 2, ds, (bx - ax) / ds, (by - ay) / ds);
  }
}

/** The modulus to use → { E (MPa), name, assumed }. The part's own material, else the kept print material, else PLA (and the panel says so). */
export function springModulus(part) {
  const m = part?.material, kept = part?.printChoice?.material;
  if (m?.card?.E > 0) return { E: m.card.E, name: m.name, assumed: false };
  const byName = (n) => { const k = String(n || '').trim().toLowerCase(); return MATERIALS.find((x) => x.id === k || String(x.name).toLowerCase() === k); };
  const found = byName(m?.name) || byName(kept?.kind);
  if (found) return { E: found.E, name: found.name, assumed: false };
  const pla = MATERIALS.find((x) => x.id === 'pla');
  return { E: pla.E, name: pla.name, assumed: true, other: m?.name || kept?.name || '' };
}

/** A rough stiffness: spiral { torque: N·mm per degree }, the others { rate: N per mm }. E in MPa (N/mm²). */
export function springStiffness(f, E) {
  const EI = E * f.thick * f.spStrip ** 3 / 12, EA = E * f.thick * f.spStrip;
  if (f.spForm === 'spiral') { const length = lineLength(spiralLine(f, 360)); return { torque: EI / length * Math.PI / 180, length }; }
  if (f.spForm === 'leaf') {
    // pushed at the middle toward the line between the eyes; one end free to slide
    const line = leafLine(f, 1024);
    let c = 0;
    along(line, (x, y, ds) => { const m = (f.spLength / 2 - Math.abs(x)) / 2; c += m * m * ds / EI; });
    return { rate: 1 / c, length: lineLength(line) };
  }
  if (f.spForm === 'serpentine') {
    // pulled or pushed along its axis, both blocks held square: M = F·y + M0 + V·x with M0 and V taking their least-energy values
    const line = serpentineLine(f);
    let n = 0, sx = 0, sxx = 0, sy = 0, sxy = 0, syy = 0, ax = 0;
    along(line, (x, y, ds, tx) => { n += ds; sx += x * ds; sxx += x * x * ds; sy += y * ds; sxy += x * y * ds; syy += y * y * ds; ax += tx * tx * ds; });
    const det = n * sxx - sx * sx, a = (sy * sxx - sx * sxy) / det, b = (n * sxy - sx * sy) / det;
    const c = (syy - a * sy - b * sxy) / EI + ax / EA;
    return { rate: 1 / c, length: n };
  }
  // centering: the hub pushed sideways inside the ring. Each arm: end force (Fx, Fy), its end held from turning; arms add to n/2 · (kxx + kyy)
  const line = armLine(f, 480);
  let n = 0, sx = 0, sy = 0;
  along(line, (x, y, ds) => { n += ds; sx += x * ds; sy += y * ds; });
  const mx = sx / n, my = sy / n;
  let cxx = 0, cxy = 0, cyy = 0;
  along(line, (x, y, ds, tx, ty) => {
    const a = y - my, b = -(x - mx);
    cxx += a * a * ds / EI + tx * tx * ds / EA; cxy += a * b * ds / EI + tx * ty * ds / EA; cyy += b * b * ds / EI + ty * ty * ds / EA;
  });
  const det = cxx * cyy - cxy * cxy;
  return { rate: f.spArms / 2 * (cxx + cyy) / det, length: n };
}

/** The print warnings: [[message key, values]]. */
export function springWarnings(f) {
  const out = [], need = 2 * f.nozzle, gap = springGap(f);
  if (f.spStrip < need - 1e-9) out.push(['hardware.warn.spring_strip', { have: String(R6(f.spStrip)), min: String(R6(need)) }]);
  if (gap !== null && gap < f.spMinGap - 1e-9) out.push(['hardware.warn.spring_gap', { have: String(+gap.toFixed(3)), min: String(R6(f.spMinGap)) }]);
  return out;
}
export const springWords = (f) => springWarnings(f).map(([k, v]) => t(k, v));
export const usesSpring = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'spring');
