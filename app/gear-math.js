/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: numbers and geometry; the words are in gear.js and gear-mesh.js. */
/**
 * gear-math.js — 0.13 MW.18: the tooth maths of cylindrical gears (DOM-free, 64-bit). Our own, from the published geometry of the involute.
 *
 * Involute of a base circle rb: the point at roll angle θ is rb (cos θ + θ sin θ, sin θ − θ cos θ); its radius is r = rb √(1+θ²) and
 * its polar angle θ − atan θ. With the pressure angle α at radius r, cos α = rb / r, the polar angle is inv α = tan α − α.
 *
 * Basic rack (ISO 53, constants in shapes/parts.js GEAR_RACK): pressure angle 20°, addendum 1 m, dedendum 1.25 m. Then
 *   pitch circle rp = m z / 2        tip ra = rp + ha m        root rf = rp − hf m        base rb = rp cos α
 * Half the tooth's angular thickness at radius r (the tooth is symmetric about its own centre line):
 *   η(r) = s / (2 rp) + inv α_p − inv α_r          s = the tooth thickness on the pitch circle, π m / 2 less the backlash
 * The root fillet is a circular arc of radius ρ = 0.38 m (the rack's tip radius, ISO 53 profile A; value not checked against the standard's
 * text here) tangent to the root circle and to the flank (or, below the base circle, to the radial line the flank continues on). It is NOT
 * the trochoid a hob cuts. Where the teeth are too few for a rack to cut a full involute (z < 2 ha / sin² α), a cutter would undercut the
 * root: this outline stays the full involute down to the base circle, and says so (undercutLimit).
 *
 * The facets' error against the closed forms is the Curves setting's: outline() puts every point exactly on the true curve, so the polygon
 * lies inside the tooth by the chord sag only. area() / areaClosed() give the area of the polygon and of the exact outline.
 */
import { GEAR_RACK } from './shapes/parts.js';
import { hypoidProblem, hypoidReadout } from './gear-hypoid.js';   // 0.16 MW.1516

export const DEG = Math.PI / 180;
export const inv = (a) => Math.tan(a) - a;
/** 0.14 MW.356: the default rolling circle of the cycloidal tooth form: half the pitch radius of a 12-tooth mate = 3 m, so a diameter of 6 m. */
export const CYC_ROLL_MODULES = 6;
const TAU = 2 * Math.PI;

/** The numbers of a gear: { m, z, alpha (rad), rp, rb, ra, rf, s (tooth thickness on the pitch circle), ha, hf, rho }. kind 'internal' = a ring gear's tooth SPACE shape. */
export function gearDims(p) {
  const m = p.module ?? p.m, z = p.teeth ?? p.z, alpha = (p.pressure ?? GEAR_RACK.alpha) * DEG, b = p.backlash || 0;
  const ha = GEAR_RACK.addendum, hf = GEAR_RACK.dedendum;
  const rp = m * z / 2, rb = rp * Math.cos(alpha);
  const ring = p.kind === 'ring';
  // a ring gear: its tooth space is the shape of an external tooth; the space is b wider than the mating tooth (backlash)
  const s = Math.PI * m / 2 + (ring ? b : -b);
  const cyc = p.form === 'cycloidal', rc = cyc ? (p.roll > 0 ? p.roll / 2 : CYC_ROLL_MODULES * m / 2) : 0;   // 0.14 MW.356: the rolling circle's radius
  return { cyc, rc, m, z, alpha, ring, rp, rb, s, ha, hf, ra: ring ? rp + hf * m : rp + ha * m, rf: ring ? rp - ha * m : rp - hf * m, rho: ring ? 0 : GEAR_RACK.rootRadius * m,
    tipRadius: rp + ha * m, rootRadius: rp - hf * m };
}

/** Half the tooth's angular thickness at radius r (r ≥ rb). */
export const halfAngle = (d, r) => d.s / (2 * d.rp) + inv(d.alpha) - inv(Math.acos(Math.min(1, d.rb / r)));
/** The radius at which the two flanks meet (η = 0), bisected; Infinity when they never do below `hi`. */
export function pointRadius(d, hi) {
  if (halfAngle(d, hi) >= 0) return Infinity;
  let lo = Math.max(d.rb, 1e-12) * (1 + 1e-12);
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (halfAngle(d, mid) > 0) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
/** The fewest teeth a basic rack cuts without undercut: 2 ha / sin² α (17.1 at 20°). */
export const undercutLimit = (alphaDeg) => 2 * GEAR_RACK.addendum / Math.sin(alphaDeg * DEG) ** 2;

/** 0.14 MW.461: the shaft hole of an external gear or a face coupling. `bore` is the shaft's diameter; boreShape 'round' | 'd' | 'dd';
 *  D: `flat` is the distance from the flat to the far side of the shaft (the flat stays as typed; the round part and the far side take boreClear);
 *  double D: `flat` is across the two flats (each flat moves out by boreClear). Round ignores boreClear (older files unchanged). */
export const BORE_SHAPES = ['round', 'd', 'dd', 'spline'];
export const boreShapeOf = (p) => (BORE_SHAPES.includes(p.boreShape) ? p.boreShape : 'round');
/** The hole's round radius (mm) and, for a D / double D, where its flat(s) sit on x. */
/** 0.16 MW.1116: the splined bore's count and root diameter as typed (defaults: 25 splines, a root at 0.9 of the bore). */
export const splineCount = (p) => p.splines ?? 25;
export const splineRootOf = (p) => p.splineRoot ?? 0.9 * (p.bore || 0);
/** 0.16 MW.1116: the 2N corners of a splined hole, counter-clockwise, each [x, y, angle in [0, 2π)]. The shaft is a star of 2N straight sides, tips on D/2 and valleys on d/2
 *  (`splineRoot`); the hole is that star moved out by `boreClear` along the radius. A groove of the hole (a far corner) faces +x. Shared by the mesh kernel, Exact Solids and the pulley cutter. */
export function splineStar(p) {
  const N = splineCount(p), c = p.boreClear || 0, R = (p.bore || 0) / 2 + c, r = splineRootOf(p) / 2 + c, TAU = 2 * Math.PI;
  const turn = (p.boreTurn || 0) * DEG;   // MW.1219
  return Array.from({ length: 2 * N }, (_, i) => { const a = i * Math.PI / N + turn, rr = i % 2 ? r : R; return [rr * Math.cos(a), rr * Math.sin(a), a - Math.floor(a / TAU) * TAU]; });
}
/** MW.1219: the turn of a bore about the axis, degrees, counter-clockwise seen from the side the gear's plane faces (0 = none; a round hole has none). Only the hole turns: the teeth stay. */
export const boreTurnOf = (p) => (boreShapeOf(p) === 'round' || !Number.isFinite(p.boreTurn) ? 0 : p.boreTurn);
/** The turn that puts half a tooth between the flat and a tooth: 180 / teeth, or null where the kind has no teeth round its own axis (worm) or no bore (ring, rack). */
export const halfTooth = (f) => (!['worm', 'ring', 'rack'].includes(f.kind) && Number.isInteger(f.teeth) && f.teeth > 0 ? 180 / f.teeth : null);
export function boreHole(p) {
  const sh = boreShapeOf(p), bR = (p.bore || 0) / 2;
  if (sh === 'round' || !(bR > 0)) return { shape: 'round', r: bR, xf: null };
  if (sh === 'spline') return { shape: 'spline', r: bR + (p.boreClear || 0), xf: null };
  const c = p.boreClear || 0, r = bR + c;
  return { shape: sh, r, xf: sh === 'd' ? -bR + (p.flat || 0) : (p.flat || 0) / 2 + c };
}
/** The hole's outline, counter-clockwise, centred on the axis, the flat on +x; each point is [x, y, angle in [0, 2π)]. `res` steps round a full circle. */
export function boreLoop(p, res) {
  const h = boreHole(p), TAU = 2 * Math.PI, n = Math.max(8, Math.round(res));
  const pt = (r, a) => { const th = a - Math.floor(a / TAU) * TAU; return [r * Math.cos(a), r * Math.sin(a), th]; };
  if (h.shape === 'round') return Array.from({ length: n }, (_, i) => pt(h.r, i * TAU / n));
  if (h.shape === 'spline') return splineStar(p);
  const turn = boreTurnOf(p) * DEG;   // MW.1219: the outline is made with the flat on +x, then turned as a whole
  const turned = (list) => (turn ? list.map(([x, y]) => { const c = Math.cos(turn), s = Math.sin(turn), X = x * c - y * s, Y = x * s + y * c, a = Math.atan2(Y, X); return [X, Y, a < 0 ? a + TAU : a]; }) : list);
  const tf = Math.acos(Math.max(-1, Math.min(1, h.xf / h.r)));
  // an arc from a0 to a1 with a vertex at every quarter turn inside it, so the far side and the widest points are exact
  const arc = (a0, a1) => {
    const cuts = [a0]; for (let q = Math.floor(a0 / (Math.PI / 2)) + 1; q * Math.PI / 2 < a1 - 1e-12; q++) if (q * Math.PI / 2 > a0 + 1e-12) cuts.push(q * Math.PI / 2); cuts.push(a1);
    const out = [];
    for (let j = 0; j + 1 < cuts.length; j++) { const k = Math.max(1, Math.ceil(n * (cuts[j + 1] - cuts[j]) / TAU)); for (let i = 0; i < k; i++) out.push(pt(h.r, cuts[j] + (cuts[j + 1] - cuts[j]) * i / k)); }
    out.push(pt(h.r, a1)); return out;
  };
  if (h.shape === 'd') return turned(arc(tf, TAU - tf));
  return turned([...arc(tf, Math.PI - tf), ...arc(Math.PI + tf, TAU - tf)]);
}
/** Why a bore cannot be: a gear.err.* word or null. `wallR` is the radius the hole may reach (mm). */
function boreProblem(p, wallR) {
  const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  if (!BORE_SHAPES.includes(p.boreShape ?? 'round')) return ['gear.err.bore_shape'];
  if (!fin(p.boreClear ?? 0, 0, 5)) return ['gear.err.bore_clear'];
  if (boreShapeOf(p) !== 'round' && (p.bore || 0) > 0 && !fin(p.boreTurn ?? 0, -360, 360)) return ['gear.err.bore_turn'];   // MW.1219
  if (boreShapeOf(p) === 'spline' && (p.bore || 0) > 0) {   // 0.16 MW.1116
    if (!(Number.isInteger(splineCount(p)) && splineCount(p) >= 4 && splineCount(p) <= 60)) return ['gear.err.spline_count'];
    const d = splineRootOf(p);
    if (!(typeof d === 'number' && Number.isFinite(d) && d > p.bore / 2 && d < p.bore)) return ['gear.err.spline_root'];
  }
  if (boreShapeOf(p) !== 'round' && boreShapeOf(p) !== 'spline' && (p.bore || 0) > 0 && !(fin(p.flat, 1e-6, 1e6) && p.flat < p.bore)) return ['gear.err.bore_flat'];
  const h = boreHole(p);
  if (h.r >= wallR) return ['gear.err.bore'];
  return null;
}

/** The one thing wrong with the numbers, as [key, vars] (a gear.err.* word), or null. */
export function gearProblem(p) {
  const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  if (p.kind === 'bevel') return bevelProblem(p);   // 0.14 MW.356
  if (p.kind === 'crown') return crownProblem(p);
  if (p.kind === 'worm') return wormProblem(p);
  if (p.kind === 'wheel') return wheelProblem(p);
  if (p.kind === 'ratchet') return ratchetProblem(p);   // MW.903
  if (p.kind === 'hypoid') return Number.isFinite(p.backlash ?? 0) && (p.backlash ?? 0) >= 0 && (p.backlash ?? 0) <= p.module * 0.5 ? hypoidProblem(p) : ['gear.err.backlash'];   // 0.16 MW.1516
  const m = p.module, z = p.teeth;
  if (!(p.form === undefined || p.form === 'involute' || p.form === 'cycloidal')) return ['gear.err.form'];
  if (!fin(p.roll ?? 0, 0, 1e6)) return ['gear.err.cyc_roll'];
  if (p.form === 'cycloidal' && p.kind === 'ring') return ['gear.err.cyc_kind'];
  if (!fin(m, 1e-3, 1e3)) return ['gear.err.module'];
  if (!(Number.isInteger(z) && z >= 3 && z <= 2000)) return ['gear.err.teeth'];
  if (!fin(p.pressure, 5, 35)) return ['gear.err.pressure'];
  if (!fin(p.width, 1e-6, 1e6)) return ['gear.err.width'];
  if (!fin(p.backlash ?? 0, 0, m * 0.5)) return ['gear.err.backlash'];
  if (p.kind === 'helical' || p.kind === 'herringbone') if (!fin(p.helix, 0.5, 45)) return ['gear.err.helix'];
  const d = gearDims(p);
  if (p.kind === 'ring') {
    if (!(z >= 20)) return ['gear.err.ring_teeth'];
    if (!fin(p.rim, 1e-3, 1e6)) return ['gear.err.rim'];
    if (!(d.rb < d.rp - d.ha * m)) return ['gear.err.ring_base'];
  } else if (p.kind === 'rack') {
    if (!fin(p.rim, 1e-3, 1e6)) return ['gear.err.rim'];
    if (p.form === 'cycloidal') { const rk = rackCyc(p); if (rk.bad) return [rk.bad]; }
  } else {
    if (!(d.rf > 0)) return ['gear.err.root'];
    if (d.cyc) { const c = cycFlank(d, 4); if (c.bad) return [c.bad]; }   // 0.14 MW.356
    if (!fin(p.bore ?? 0, 0, 1e6) || !((p.bore || 0) / 2 < d.rf * 0.98)) return ['gear.err.bore'];
    const bp = boreProblem(p, d.rf * 0.98); if (bp) return bp;   // 0.14 MW.461: the D hole's round part keeps the same wall
  }
  if (p.kind !== 'rack' && !(d.s > 0.05 * m)) return ['gear.err.thin'];
  return null;
}

/**
 * 0.14 MW.356: the cycloidal tooth form. Our own, from the textbook construction of the cycloidal system: the flank above the pitch circle is an
 * epicycloid (a point on a circle of radius rc rolling on the OUTSIDE of the pitch circle rp), the flank below it a hypocycloid (the same circle rolling
 * on the INSIDE). With angles measured from the tooth's centre line, ψ0 = s / (2 rp) is half the tooth's angle on the pitch circle, and a roll angle τ
 * of the circle's centre about the gear centre gives, relative to the direction ψ0:
 *    epicycloid   Q = (rp + rc) e^(−iτ) − rc e^(−i (rp + rc) τ / rc)         |Q|² = (rp+rc)² + rc² − 2 rc (rp+rc) cos(rp τ / rc)
 *    hypocycloid  Q = (rp − rc) e^(+iτ) + rc e^(−i (rp − rc) τ / rc)         |Q|² = (rp−rc)² + rc² + 2 rc (rp−rc) cos(rp τ / rc)
 * so the roll angle that reaches a given radius is closed form. With rc = rp / 2 the hypocycloid is the straight radial line (the 12-tooth mate's
 * flank at the default rolling circle). Two gears (and a rack) mesh when they are cut with the same rolling circle. No fillet is drawn at the root.
 * Returns { plus (tip → root), phiC (the angle at the root), tipR, pointed } or { bad: a gear.err.* word }.
 */
export function cycFlank(d, nF = 16) {
  const { rp, rf, rc } = d, psi0 = d.s / (2 * rp);
  if (!(rc > 0) || !(rc < rp)) return { bad: 'gear.err.cyc_roll' };
  const ke = (rp + rc) / rc, kh = (rp - rc) / rc;
  const qe = (t) => [(rp + rc) * Math.cos(t) - rc * Math.cos(ke * t), -(rp + rc) * Math.sin(t) + rc * Math.sin(ke * t)];
  const qh = (t) => [(rp - rc) * Math.cos(t) + rc * Math.cos(kh * t), (rp - rc) * Math.sin(t) - rc * Math.sin(kh * t)];
  const pt = (q) => [Math.hypot(q[0], q[1]), psi0 + Math.atan2(q[1], q[0])];
  const ce = ((rp + rc) ** 2 + rc * rc - d.ra * d.ra) / (2 * rc * (rp + rc));
  const ch = (rf * rf - (rp - rc) ** 2 - rc * rc) / (2 * rc * (rp - rc));
  if (ce < -1 || ch < -1) return { bad: 'gear.err.cyc_reach' };
  let ta = rc / rp * Math.acos(Math.min(1, ce)), pointed = false;
  const tf = rc / rp * Math.acos(Math.min(1, ch));
  if (pt(qe(ta))[1] <= 1e-9) {   // the two flanks cross before the tip: cut the tooth where they meet
    let lo = 0, hi = ta;
    for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (pt(qe(mid))[1] > 1e-9) lo = mid; else hi = mid; }
    ta = lo; pointed = true;
  }
  const plus = [];
  for (let i = 0; i <= nF; i++) plus.push(pt(qe(ta * (1 - i / nF))));
  for (let i = 1; i <= nF; i++) plus.push(pt(qh(tf * i / nF)));
  const phiC = plus[plus.length - 1][1];
  if (!(phiC > 0) || !(phiC < Math.PI / d.z * 0.98)) return { bad: 'gear.err.cyc_root' };
  return { plus, phiC, tipR: plus[0][0], pointed };
}

/** Points of the +side flank of an external-tooth shape from the tip down to its start, then the radial run and the fillet to the root circle.
 *  Returns { plus: [[r, phi]…] (tip → root tangent), phiC (the root tangent's angle), tipR, pointed, rho (the fillet radius used) } */
function plusSide(d, nF) {
  if (d.cyc) { const c = cycFlank(d, nF); if (c.bad) throw new Error(c.bad); return { plus: c.plus, phiC: c.phiC, tipR: c.tipR, pointed: c.pointed, rho: 0 }; }   // 0.14 MW.356
  const { rb, rf, rp } = d;
  let ra = d.ra, pointed = false;
  const rt = pointRadius(d, ra);
  if (rt !== Infinity) { ra = rt * (1 + 1e-9); pointed = true; }
  const r0 = Math.max(rb, rf);
  const th = (r) => Math.sqrt(Math.max(0, (r / rb) ** 2 - 1));
  const polar = (r) => halfAngle(d, Math.max(r, rb));
  const cart = (r, phi) => [r * Math.cos(phi), r * Math.sin(phi)];
  // the flank, tip → r0, sampled uniformly in roll angle (points exactly on the involute)
  const t1 = th(ra), t0 = th(r0), flank = [];
  for (let i = 0; i <= nF; i++) { const t = t1 + (t0 - t1) * i / nF, r = rb * Math.sqrt(1 + t * t); flank.push([r, polar(r)]); }
  const C = polar(rb);   // η at the base circle: the radial line below it sits at this angle
  const half = Math.PI / d.z;
  let out = flank.slice(), phiC = null, rho = 0;
  // try the fillet at its full radius, then smaller
  for (let k = 0, trial = d.rho; k < 7 && trial > 1e-9 * d.m && !d.ring; k++, trial /= 2) {
    const raw = ((rf + trial) ** 2 - rb * rb);
    let thT = raw >= 0 ? (-trial + Math.sqrt(raw)) / rb : -1;
    if (thT >= 0 && thT >= t0 - 1e-12 && rb >= 0) {
      // involute fillet: centre is the flank's offset point; flank (unrotated mirrored) normal (sin θ, cos θ) points into the gap
      const Mx = rb * (Math.cos(thT) + thT * Math.sin(thT)), My = -rb * (Math.sin(thT) - thT * Math.cos(thT));
      const Q = [Mx + trial * Math.sin(thT), My + trial * Math.cos(thT)];
      const rot = (q) => { const c = Math.cos(C), s = Math.sin(C); return [q[0] * c - q[1] * s, q[0] * s + q[1] * c]; };
      const Qr = rot(Q), Mr = rot([Mx, My]);
      const phiQ = Math.atan2(Qr[1], Qr[0]);
      if (!(phiQ < half - 1e-9)) continue;
      const rootPt = [Qr[0] * rf / (rf + trial), Qr[1] * rf / (rf + trial)];
      const a0 = Math.atan2(Mr[1] - Qr[1], Mr[0] - Qr[0]);
      let a1 = Math.atan2(rootPt[1] - Qr[1], rootPt[0] - Qr[0]);
      while (a1 < a0 - 1e-12) a1 += TAU;   // the arc turns counter-clockwise from the flank's end to the root
      if (a1 - a0 > Math.PI) a1 -= TAU;
      // the flank now ends at thT, not at r0: replace the tail of the flank
      const tEnd = thT; out = [];
      for (let i = 0; i <= nF; i++) { const t = t1 + (tEnd - t1) * i / nF, r = rb * Math.sqrt(1 + t * t); out.push([r, polar(r)]); }
      const nA = Math.max(3, Math.ceil(Math.abs(a1 - a0) / (TAU / 48)));
      for (let i = 1; i <= nA; i++) { const a = a0 + (a1 - a0) * i / nA; const q = [Qr[0] + trial * Math.cos(a), Qr[1] + trial * Math.sin(a)]; out.push([Math.hypot(q[0], q[1]), Math.atan2(q[1], q[0])]); }
      out[out.length - 1] = [rf, Math.atan2(rootPt[1], rootPt[0])];
      phiC = Math.atan2(rootPt[1], rootPt[0]); rho = trial; break;
    }
    if (thT < 0 && rb >= rf) {
      // radial fillet: the flank runs on, radially, from the base circle down; the arc is tangent to that line and to the root circle
      const phiQ = C + Math.asin(trial / (rf + trial));
      if (!(phiQ < half - 1e-9)) continue;
      const Q = cart(rf + trial, phiQ), tl = cart(Math.sqrt(rf * rf + 2 * rf * trial), C), rootPt = cart(rf, phiQ);
      const a0 = Math.atan2(tl[1] - Q[1], tl[0] - Q[0]);
      let a1 = Math.atan2(rootPt[1] - Q[1], rootPt[0] - Q[0]);
      while (a1 < a0 - 1e-12) a1 += TAU;
      if (a1 - a0 > Math.PI) a1 -= TAU;
      out = flank.slice();
      if (Math.sqrt(rf * rf + 2 * rf * trial) < rb - 1e-12 * rb) out.push([Math.sqrt(rf * rf + 2 * rf * trial), C]);
      const nA = Math.max(3, Math.ceil(Math.abs(a1 - a0) / (TAU / 48)));
      for (let i = 1; i <= nA; i++) { const a = a0 + (a1 - a0) * i / nA; const q = [Q[0] + trial * Math.cos(a), Q[1] + trial * Math.sin(a)]; out.push([Math.hypot(q[0], q[1]), Math.atan2(q[1], q[0])]); }
      out[out.length - 1] = [rf, phiQ];
      phiC = phiQ; rho = trial; break;
    }
  }
  if (phiC === null) {
    // no fillet: the flank (and, when the root is below the base circle, the radial line) meets the root circle in a corner
    if (rb > rf) out.push([rf, C]);
    phiC = rb > rf ? C : polar(rf);
  }
  void rp;
  return { plus: out, phiC, tipR: ra, pointed, rho };
}

/** The outline of an external gear (or, with d.ring, of a ring gear's tooth-space shape) as one CCW polygon [[x, y]…]; `n` = flank points. */
export function outline(d, n = 16, bev = null) {   // bev (0.14 MW.356): { count, map(r, phi) → [x, y] } for a bevel gear's planar section
  const { plus, phiC, tipR } = plusSide(d, n);
  const tipEta = plus[0][1];
  const pitch = TAU / d.z, pts = [];
  const step = TAU / Math.max(96, 6 * n);   // arcs get finer with the flanks
  const tipArc = Math.max(2, Math.ceil(2 * tipEta / step));
  const rootArc = (a, b) => Math.max(1, Math.ceil((b - a) / step));
  const polarPt = bev ? bev.map : (r, phi) => [r * Math.cos(phi), r * Math.sin(phi)];
  for (let k = 0, kn = bev ? bev.count : d.z; k < kn; k++) {
    const base = k * pitch;
    // minus side, root → tip (the plus side mirrored and reversed)
    for (let i = plus.length - 1; i >= 0; i--) pts.push(polarPt(plus[i][0], base - plus[i][1]));
    for (let i = 1; i < tipArc; i++) pts.push(polarPt(tipR, base - tipEta + 2 * tipEta * i / tipArc));
    for (let i = 0; i < plus.length; i++) pts.push(polarPt(plus[i][0], base + plus[i][1]));
    // the root arc to the next tooth
    const a = base + phiC, b = base + pitch - phiC, nR = rootArc(a, b);
    for (let i = 1; i < nR; i++) pts.push(polarPt(d.rf, a + (b - a) * i / nR));
  }
  return pts;
}
/** What outline() built: whether the tip was pointed (truncated at the radius the flanks meet) and the fillet radius used. */
export function outlineInfo(d) { const { pointed, rho, tipR } = plusSide(d, 4); return { pointed, rho, tipR }; }

/** Polygon area (shoelace, 64-bit). */
export function area(poly) {
  let s = 0;
  for (let i = 0, n = poly.length; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; }
  return s / 2;
}

/** Gauss–Legendre 16 points on [a, b], composite over `parts` panels (64-bit). */
function gauss(f, a, b, parts = 64) {
  const X = [0.0950125098376374, 0.2816035507792589, 0.4580167776572274, 0.6178762444026438, 0.7554044083550030, 0.8656312023878318, 0.9445750230732326, 0.9894009349916499];
  const W = [0.1894506104550685, 0.1826034150449236, 0.1691565193950025, 0.1495959888165767, 0.1246289712555339, 0.0951585116824928, 0.0622535239386479, 0.0271524594117541];
  let s = 0;
  for (let p = 0; p < parts; p++) {
    const lo = a + (b - a) * p / parts, hi = a + (b - a) * (p + 1) / parts, c = (lo + hi) / 2, h = (hi - lo) / 2;
    for (let i = 0; i < 8; i++) s += W[i] * h * (f(c + h * X[i]) + f(c - h * X[i]));
  }
  return s;
}
/**
 * The exact area of an external gear's outline with NO root fillet (ρ = 0): π rf² + z ∫ w(r) r dr, w the tooth's angular width at radius r
 * (2 η below the base circle's radial run: 2 η(rb)). Integrated by composite Gauss–Legendre (error about 1e-13 of the area).
 */
export function areaClosed(d) {
  const { rb, rf } = d;
  let ra = d.ra;
  const rt = pointRadius(d, ra); if (rt !== Infinity) ra = rt;
  const r0 = Math.max(rb, rf);
  let tooth = gauss((r) => 2 * halfAngle(d, r) * r, r0, ra);
  if (rb > rf) tooth += halfAngle(d, rb) * (rb * rb - rf * rf);   // the radial run: width 2 η(rb) from rf to rb
  return Math.PI * rf * rf + d.z * tooth;
}

/** 0.14 MW.356: a cycloidal rack's rolling circle radius and the roll angles that reach the tip and the root (cycloid y = rc (1 − cos t)); problem word or null. */
export function rackCyc(p) {
  const m = p.module, rc = p.roll > 0 ? p.roll / 2 : CYC_ROLL_MODULES * m / 2, ha = GEAR_RACK.addendum * m, hf = GEAR_RACK.dedendum * m, s = Math.PI * m / 2 - (p.backlash || 0);
  if (ha > 2 * rc || hf > 2 * rc) return { rc, bad: 'gear.err.cyc_reach' };
  const ta = Math.acos(1 - ha / rc), tf = Math.acos(1 - hf / rc);
  if (!(s / 2 - rc * (ta - Math.sin(ta)) > 0.02 * m)) return { rc, ta, tf, bad: 'gear.err.cyc_root' };
  return { rc, ta, tf, bad: null };
}

/** The outline of one rack: { poly (CCW, pitch line at y = 0, tooth tips up, centred on x = 0), length, tipY, rootY, baseY }. */
export function rackOutline(p) {
  const m = p.module, N = p.teeth, a = p.pressure * DEG, b = p.backlash || 0;
  const ha = GEAR_RACK.addendum * m, hf = GEAR_RACK.dedendum * m, pitch = Math.PI * m, s = pitch / 2 - b, ta = Math.tan(a);
  const length = N * pitch, x0 = -length / 2, base = -hf - p.rim;
  const pts = [[x0, base], [x0 + length, base], [x0 + length, -hf]];
  const rcy = p.form === 'cycloidal' ? rackCyc(p) : null;
  for (let k = N - 1; k >= 0; k--) {
    const c = x0 + (k + 0.5) * pitch;
    if (rcy) {   // 0.14 MW.356: cycloidal flanks, the dedendum one the point-mirror of the addendum one through the pitch point
      const nF = 12, f = (t) => rcy.rc * (t - Math.sin(t)), g = (t) => rcy.rc * (1 - Math.cos(t));
      for (let i = 0; i <= nF; i++) { const t = rcy.tf * (1 - i / nF); pts.push([c + s / 2 + f(t), -g(t)]); }
      for (let i = 1; i <= nF; i++) { const t = rcy.ta * i / nF; pts.push([c + s / 2 - f(t), g(t)]); }
      for (let i = nF; i >= 0; i--) { const t = rcy.ta * i / nF; pts.push([c - s / 2 + f(t), g(t)]); }
      for (let i = 1; i <= nF; i++) { const t = rcy.tf * i / nF; pts.push([c - s / 2 - f(t), -g(t)]); }
      continue;
    }
    pts.push([c + s / 2 + hf * ta, -hf], [c + s / 2 - ha * ta, ha], [c - s / 2 + ha * ta, ha], [c - s / 2 - hf * ta, -hf]);
  }
  pts.push([x0, -hf]);
  return { poly: pts, length, tipY: ha, rootY: -hf, baseY: base };
}
/** The exact area of a rack: the base band under the roots + N trapezoids (root to tip). */
export function rackArea(p) {
  const m = p.module, N = p.teeth, ta = Math.tan(p.pressure * DEG), b = p.backlash || 0;
  const ha = GEAR_RACK.addendum, hf = GEAR_RACK.dedendum, s = Math.PI * m / 2 - b;
  return N * Math.PI * m * p.rim + N * (ha + hf) * m * (s + (hf - ha) * m * ta);
}

/** The ring gear's outline: outer circle (CCW) and the space shape (the hole), for a CrossSection of two loops. */
export function ringOutline(p, n = 16, segments = 64) {
  const d = gearDims(p);
  const Ro = d.rp + d.hf * p.module + p.rim;
  const outer = []; const k = Math.max(24, segments);
  for (let i = 0; i < k; i++) outer.push([Ro * Math.cos(TAU * i / k), Ro * Math.sin(TAU * i / k)]);
  return { outer, hole: outline(d, n), Ro, d };
}

/** The twist (radians) of a helical tooth over the face width on the pitch circle: width · tan β / rp. */
export const twistOf = (d, width, helixDeg) => width * Math.tan(helixDeg * DEG) / d.rp;

/**
 * The read-outs of a gear, and of a mate with `mate` teeth (module and pressure angle the same):
 * { pitch, tip, root, base (diameters), normalModule, normalPressure (°), undercutLimit, undercut (bool), pointed, toothThickness (pitch circle arc),
 *   mate: { teeth, centre (distance), ratio, turn (° to turn the mate so a tooth space faces this gear at the shown centre), contact (transverse contact ratio) } }
 */
export function gearReadout(p, mateTeeth = 0) {
  const d = gearDims(p);
  const helixed = p.kind === 'helical' || p.kind === 'herringbone';
  const beta = helixed ? p.helix * DEG : 0;
  const out = {
    pitch: 2 * d.rp, tip: p.kind === 'ring' ? 2 * (d.rp - d.ha * d.m) : 2 * d.tipRadius, root: p.kind === 'ring' ? 2 * (d.rp + d.hf * d.m) : 2 * d.rootRadius, base: 2 * d.rb,
    normalModule: d.m * Math.cos(beta), normalPressure: Math.atan(Math.tan(d.alpha) * Math.cos(beta)) / DEG,
    undercutLimit: undercutLimit(p.pressure), undercut: p.kind !== 'ring' && p.kind !== 'rack' && p.teeth < undercutLimit(p.pressure),
    pointed: false, toothThickness: d.ring ? Math.PI * d.m - d.s : d.s, mate: null,
  };
  if (p.kind !== 'ring' && p.kind !== 'rack') out.pointed = outlineInfo(d).pointed;
  if (mateTeeth > 0 && p.kind !== 'rack') {
    const ring = p.kind === 'ring';
    const d2 = gearDims({ ...p, teeth: mateTeeth, kind: 'spur' });
    const centre = ring ? Math.abs(d.rp - d2.rp) : d.rp + d2.rp;
    // transverse contact ratio of two external gears: (path of contact along the line of action) / base pitch
    const g1 = Math.sqrt(Math.max(0, (d.rp + d.ha * d.m) ** 2 - d.rb ** 2)), g2 = Math.sqrt(Math.max(0, (d2.rp + d2.ha * d2.m) ** 2 - d2.rb ** 2));
    out.mate = {
      teeth: mateTeeth, centre, ratio: ring ? p.teeth / mateTeeth : mateTeeth / p.teeth,
      turn: ring ? 0 : (mateTeeth % 2 === 0 ? 180 / mateTeeth : 0),   // the mate sits on the plane's first axis; an even tooth count needs half a pitch
      contact: ring ? null : (g1 + g2 - centre * Math.sin(d.alpha)) / (Math.PI * d.m * Math.cos(d.alpha)),
    };
  }
  return out;
}

/* ------------------------------------------------------------------------------------------------------------------------------------
 * 0.14 MW.356: bevel, crown and worm gears, and the meshing pair. Our own, from the published geometry (any machine-design text).
 *
 * BEVEL (straight teeth). Shaft angle Σ, tooth counts z (this gear) and z2 (the mate): pitch cone angles tan δ = sin Σ / (z2/z + cos Σ) and
 * δ2 = Σ − δ; cone distance R = m z / (2 sin δ) (m = the module at the large end); face width F, at most R/3 (clamped, and said). Tredgold's
 * approximation: the tooth at the large end is the involute of the BACK-CONE equivalent gear, z' = z / cos δ teeth of module m (pitch radius
 * m z' / 2 = rp / cos δ). The back cone is perpendicular to the pitch cone at the large end; a point at u from the pitch circle along it
 * (u = r' − r'p) is at radius rp + u cos δ and axial distance zP − u sin δ from the apex plane (zP = R cos δ is the pitch point's height above the
 * apex), at the angle φ' / cos δ (the cone's circumference is cos δ times the equivalent gear's). Every tooth point lies on a line through the apex
 * (teeth and gaps all taper in proportion to the distance from the apex: the depth is proportional to R). The solid is the planar section of that
 * conical tooth by the plane through the pitch point square to the axis (each point moved along its line through the apex to that plane, radius
 * × zP / z), extruded toward the apex and scaled to 1 − F/R at the small end. The two end faces are planes square to the axis (not the back and
 * front cones of a drawn gear). Outside diameter in the read-out: m z + 2 m cos δ (the tip on the back cone).
 *
 * CROWN: the limit δ = 90° of the bevel gear: the equivalent gear is a rack (the straight flank of the basic rack, 20°), the teeth lie on the flat
 * face, each radial through the axis, and their height and width grow in proportion to the radius (as a face coupling's do: faceDims with the
 * root and crest lines through the pitch plane's point on the axis). NOT a generated face-gear flank: the flank is that approximation.
 *
 * WORM. Axial module m, z1 starts, pitch diameter dw (typed), lead L = z1 π m, lead angle γ = atan(L / (π dw)) = atan(z1 m / dw). The axial section
 * of the thread is the basic rack (addendum m, dedendum 1.25 m, flank angle α, thickness π m / 2 less the backlash). The section square to the axis
 * at one height is a z1-lobed shape whose half angle at radius r is η(r) = (s/2 − (r − rp) tan α) · 2π / L; turned by 360° per lead going up (twist
 * of an extrusion) it is the thread, right hand when it turns counter-clockwise going up. Centre distance with a wheel of zw teeth: a = (dw + m zw) / 2.
 * WORM WHEEL: a helical gear of module m with helix angle γ (the worm's lead angle), the hand of the worm; with a throat radius T the rim is hollowed
 * by the torus of tube radius T about the worm's axis (its tip at mid-width is a − T; the teeth are drawn out to the rim's edge height).
 * Self-locking is a rule of thumb only: lead angle under about 5° (it depends on friction, lubrication and vibration; nothing is worked out).
 * ------------------------------------------------------------------------------------------------------------------------------------ */
const finN = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
export const NEW_KINDS = ['bevel', 'crown', 'worm', 'wheel'];
export const PAIR_KINDS = ['spur', 'helical', 'bevel', 'worm', 'wheel'];
export const SELF_LOCK_DEG = 5;

/** The numbers of a bevel gear (this one of the pair), from typed values only. */
export function bevelDims(p) {
  const m = p.module, z = p.teeth, z2 = p.mate, sg = (p.shaft ?? 90) * DEG;
  const dl = Math.atan2(Math.sin(sg), z2 / z + Math.cos(sg)), dl2 = sg - dl, cd = Math.cos(dl), sd = Math.sin(dl);
  const R = m * z / (2 * sd), Fmax = R / 3, F = Math.min(p.width, Fmax), rp = m * z / 2, zv = z / cd;
  const vd = gearDims({ module: m, teeth: zv, pressure: p.pressure, backlash: p.backlash || 0 });
  return { m, z, z2, sigma: sg, delta: dl, delta2: dl2, cd, sd, R, Fmax, F, clamped: p.width > Fmax * (1 + 1e-12), H: F * cd, zP: R * cd, scaleTop: 1 - F / R, rp, zv, vd,
    od: m * z + 2 * m * cd, zP2: R * Math.cos(dl2) };
}
/** The large-end section's polygon of a bevel gear (CCW, 64-bit): the equivalent gear's tooth carried to the plane through the pitch point. */
export function bevelMap(b) {
  return (r, phi) => {
    const u = r - b.vd.rp, rho = b.rp + u * b.cd, zz = b.zP - u * b.sd, k = b.zP / zz, a = phi / b.cd;
    return [rho * k * Math.cos(a), rho * k * Math.sin(a)];
  };
}
export const bevelOutline = (p, nF = 16) => { const b = bevelDims(p); return outline(b.vd, nF, { count: p.teeth, map: bevelMap(b) }); };
/** The radius of the root circle's section at the large end (mm). */
export const bevelRootR = (b) => bevelMap(b)(b.vd.rf, 0)[0];
export function bevelProblem(p) {
  if (!finN(p.module, 1e-3, 1e3)) return ['gear.err.module'];
  if (!(Number.isInteger(p.teeth) && p.teeth >= 6 && p.teeth <= 2000)) return ['gear.err.teeth'];
  if (!(Number.isInteger(p.mate) && p.mate >= 6 && p.mate <= 2000)) return ['gear.err.bevel_mate'];
  if (!finN(p.pressure, 5, 35)) return ['gear.err.pressure'];
  if (!finN(p.width, 1e-6, 1e6)) return ['gear.err.width'];
  if (!finN(p.backlash ?? 0, 0, p.module * 0.5)) return ['gear.err.backlash'];
  if (!finN(p.shaft ?? 90, 20, 160)) return ['gear.err.bevel_shaft'];
  if (p.form === 'cycloidal') return ['gear.err.cyc_kind'];
  const b = bevelDims(p);
  if (!(b.delta > 1 * DEG && b.delta < 89 * DEG && b.delta2 > 1 * DEG && b.delta2 < 89 * DEG)) return ['gear.err.bevel_cone'];
  if (!(b.vd.rf > 0)) return ['gear.err.root'];
  if (!(b.vd.s > 0.05 * b.m)) return ['gear.err.thin'];
  if (!finN(p.bore ?? 0, 0, 1e6)) return ['gear.err.bore'];
  const wall = bevelRootR(b) * (1 - b.F / b.R) * 0.98;
  const bp = boreProblem(p, wall); if (bp) return bp;
  return null;
}
export function bevelReadout(p) {
  const b = bevelDims(p);
  return { delta: b.delta / DEG, delta2: b.delta2 / DEG, R: b.R, od: b.od, pitch: b.m * b.z, F: b.F, Fmax: b.Fmax, clamped: b.clamped, ratio: b.z2 / b.z, apex: b.zP,
    pointed: outlineInfo(b.vd).pointed, undercut: b.zv < undercutLimit(p.pressure), zv: b.zv };
}

/** A crown gear as the face-coupling numbers faceDims / faceMesh take: outer and inner diameter, crest and root flats at the outer diameter (the basic rack's). */
export function crownAsFace(p) {
  const m = p.module, a = p.pressure * DEG, b = p.backlash || 0, ha = GEAR_RACK.addendum * m, hf = GEAR_RACK.dedendum * m;
  const Ro = m * p.teeth / 2, s = Math.PI * m / 2 - b, F = Math.min(p.width, Ro / 3);
  return { teeth: p.teeth, outer: 2 * Ro, inner: 2 * (Ro - F), tooth: 2 * p.pressure, crest: s - 2 * ha * Math.tan(a), rootflat: Math.PI * m - s - 2 * hf * Math.tan(a), base: p.base ?? 4,
    clearance: 0, mating: false, kr: hf / (ha + hf), bore: p.bore || 0, boreShape: p.boreShape, flat: p.flat, boreClear: p.boreClear, boreTurn: p.boreTurn, clamped: p.width > Ro / 3 * (1 + 1e-12) };
}
export function crownProblem(p) {
  if (!finN(p.module, 1e-3, 1e3)) return ['gear.err.module'];
  if (!(Number.isInteger(p.teeth) && p.teeth >= 12 && p.teeth <= 2000)) return ['gear.err.crown_teeth'];
  if (!(p.mate === undefined || (Number.isInteger(p.mate) && p.mate >= 0 && p.mate <= 2000))) return ['gear.err.crown_pinion'];
  if (!finN(p.pressure, 5, 35)) return ['gear.err.pressure'];
  if (!finN(p.width, 1e-6, 1e6)) return ['gear.err.width'];
  if (!finN(p.backlash ?? 0, 0, p.module * 0.5)) return ['gear.err.backlash'];
  if (!finN(p.base ?? 4, 1e-6, 1e5)) return ['gear.err.face_base'];
  if (p.form === 'cycloidal') return ['gear.err.cyc_kind'];
  const ff = crownAsFace(p);
  if (!(ff.crest >= 0)) return ['gear.err.crown_pointed'];
  if (!finN(p.bore ?? 0, 0, 1e5) || !((p.bore || 0) < ff.inner)) return ['gear.err.face_bore'];
  { const bp = boreProblem(p, ff.inner / 2); if (bp) return bp[0] === 'gear.err.bore' ? ['gear.err.face_bore'] : bp; }
  const d = faceDims(ff);
  if (!(d.q > 1e-9) || !(d.Wb > 1e-9 && d.hc > 1e-9)) return ['gear.err.face_flank'];
  return null;
}
export function crownReadout(p) {
  const ff = crownAsFace(p), d = faceDims(ff), m = p.module;
  return { pitch: m * p.teeth, inner: ff.inner, F: (ff.outer - ff.inner) / 2, clamped: ff.clamped, ratio: p.mate > 0 ? p.teeth / p.mate : null, pinion: p.mate > 0 ? m * p.mate : null,
    axisAbove: p.mate > 0 ? d.A + m * p.mate / 2 : null, hOut: d.hOut, step: d.step, apex: d.A };
}

/** The numbers of a worm (and of the worm side of a wheel). */
export function wormDims(p) {
  const m = p.module, z1 = p.starts ?? 1, dw = p.wormDia ?? 20, al = p.pressure * DEG, b = p.backlash || 0;
  const rp = dw / 2, ha = GEAR_RACK.addendum * m, hf = GEAR_RACK.dedendum * m, L = z1 * Math.PI * m;
  return { m, z1, dw, rp, ha, hf, ra: rp + ha, rf: rp - hf, alpha: al, tan: Math.tan(al), L, gamma: Math.atan2(z1 * m, dw), s: Math.PI * m / 2 - b };
}
/** Half angle (rad) of the worm's section square to its axis, at radius r. */
export const wormEta = (d, r) => (d.s / 2 - (r - d.rp) * d.tan) * TAU / d.L;
/** The section of a worm square to its axis, CCW: z1 lobes. */
export function wormOutline(p, nF = 12) {
  const d = wormDims(p), pitch = TAU / d.z1, pts = [], step = TAU / 192;
  const pp = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  const eT = wormEta(d, d.ra), eR = wormEta(d, d.rf), tipArc = Math.max(2, Math.ceil(2 * eT / step)), rootArc = Math.max(1, Math.ceil((pitch - 2 * eR) / step));
  const rr = (i) => d.rf + (d.ra - d.rf) * i / nF;
  for (let k = 0; k < d.z1; k++) {
    const base = k * pitch;
    for (let i = 0; i <= nF; i++) pts.push(pp(rr(i), base - wormEta(d, rr(i))));
    for (let i = 1; i < tipArc; i++) pts.push(pp(d.ra, base - eT + 2 * eT * i / tipArc));
    for (let i = nF; i >= 0; i--) pts.push(pp(rr(i), base + wormEta(d, rr(i))));
    for (let i = 1; i < rootArc; i++) pts.push(pp(d.rf, base + eR + (pitch - 2 * eR) * i / rootArc));
  }
  return pts;
}
const wormCommon = (p) => {
  if (!finN(p.module, 1e-3, 1e3)) return ['gear.err.module'];
  if (!(Number.isInteger(p.starts ?? 1) && (p.starts ?? 1) >= 1 && (p.starts ?? 1) <= 4)) return ['gear.err.worm_starts'];
  if (!finN(p.wormDia ?? 20, 1e-3, 1e6) || !((p.wormDia ?? 20) > 3 * p.module)) return ['gear.err.worm_dia'];
  if (!finN(p.pressure, 5, 35)) return ['gear.err.pressure'];
  if (!finN(p.width, 1e-6, 1e6)) return ['gear.err.width'];
  if (!finN(p.backlash ?? 0, 0, p.module * 0.5)) return ['gear.err.backlash'];
  if (p.form === 'cycloidal') return ['gear.err.cyc_kind'];
  if (!(p.hand === undefined || p.hand === 'right' || p.hand === 'left')) return ['gear.err.worm_hand'];
  return null;
};
export function wormProblem(p) {
  const c = wormCommon(p); if (c) return c;
  if (!(p.mate === undefined || (Number.isInteger(p.mate) && p.mate >= 0 && p.mate <= 2000))) return ['gear.err.worm_wheel'];
  const d = wormDims(p);
  if (!(d.rf > 0)) return ['gear.err.root'];
  if (!(wormEta(d, d.ra) > 0.02 * TAU / d.L * d.m) || !(wormEta(d, d.rf) < Math.PI / d.z1 * 0.98)) return ['gear.err.worm_thread'];
  if (!finN(p.bore ?? 0, 0, 1e6)) return ['gear.err.bore'];
  const bp = boreProblem(p, d.rf * 0.98); if (bp) return bp;
  return null;
}
/** The wheel as the helical gear it is: the lead angle as its helix angle. */
export const wheelSpec = (p) => ({ ...p, kind: 'helical', helix: wormDims(p).gamma / DEG, form: undefined, roll: undefined, hand: p.hand || 'right' });
/** The wheel's numbers; with a throat T the tooth outline is drawn out to the rim's edge height ra (see above). */
export function wheelDims(p) {
  const sp = wheelSpec(p), d = gearDims(sp), w = wormDims(p), a = (w.dw + p.module * p.teeth) / 2;
  let throat = null;
  if ((p.throat || 0) > 0) {
    const T = p.throat, half = p.width / 2, edge = a - Math.sqrt(Math.max(0, T * T - half * half));
    throat = { T, a, edge, mid: a - T };
    d.ra = Math.max(d.ra, edge);
  }
  return { spec: sp, d, w, a, throat };
}
export function wheelProblem(p) {
  const c = wormCommon(p); if (c) return c;
  if (!(Number.isInteger(p.teeth) && p.teeth >= 6 && p.teeth <= 2000)) return ['gear.err.teeth'];
  if (!finN(p.throat ?? 0, 0, 1e6)) return ['gear.err.throat'];
  const w = wormDims(p), sp = wheelSpec(p);
  if (!finN(sp.helix, 0.5, 45)) return ['gear.err.worm_lead'];
  if ((p.throat || 0) > 0) {
    const a = (w.dw + p.module * p.teeth) / 2, rpw = p.module * p.teeth / 2;
    const lo = a - rpw - GEAR_RACK.addendum * p.module, hi = a - rpw;   // the tip at mid-width from the standard tip down to the pitch circle
    if (!(p.throat > p.width / 2) || !(p.throat >= lo - 1e-9) || !(p.throat <= hi + 1e-9)) return ['gear.err.throat', { lo: String(+lo.toFixed(3)), hi: String(+hi.toFixed(3)) }];
  }
  return gearProblem(sp);
}
/** Read-out of a worm or a wheel with its partner's tooth count (`mate` for a worm, `teeth` for a wheel). */
export function wormReadout(p) {
  const w = wormDims(p), zw = p.kind === 'wheel' ? p.teeth : p.mate, m = p.module;
  return { pitch: w.dw, tip: 2 * w.ra, root: 2 * w.rf, lead: w.L, gamma: w.gamma / DEG, ratio: zw > 0 ? zw / w.z1 : null, centre: zw > 0 ? (w.dw + m * zw) / 2 : null,
    selfLock: w.gamma / DEG < SELF_LOCK_DEG, wheelPitch: zw > 0 ? m * zw : null };
}

/* the pair (spur, helical, bevel, worm, wheel): the second body, placed by a rigid 4x4 in the first body's own frame (column-major, like V.frameMatrix) */
const MAT_I = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export function matMul(A, B) { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += A[k * 4 + r] * B[c * 4 + k]; return o; }
export function matRigidInv(A) {
  const o = MAT_I();
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 4 + r] = A[r * 4 + c];
  for (let r = 0; r < 3; r++) o[12 + r] = -(o[r] * A[12] + o[4 + r] * A[13] + o[8 + r] * A[14]);
  return o;
}
export const matRotZ = (deg) => { const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
export const matTransZ = (z) => { const o = MAT_I(); o[14] = z; return o; };
const mod = (a, n) => ((a % n) + n) % n;

/** Everything about the second body of a pair, or null when the kind has no pair: { spec (the mate's feature numbers), M (4x4 in this body's frame, or null when only
 *  the plane position changes), centre, ratio }. Backlash b is shared: each body gets b / 2. */
export function pairPlan(f) {
  if (!f.pair || !PAIR_KINDS.includes(f.kind)) return null;
  const b2 = (f.backlash || 0) / 2, m = f.module, base = { ...f, pair: false, backlash: b2, id: f.id + '.b' };
  if (f.kind === 'spur' || f.kind === 'helical') {
    const z2 = f.mate;
    if (!(Number.isInteger(z2) && z2 >= 3 && z2 <= 2000)) return { problem: ['gear.err.pair_mate'] };
    const d1 = gearDims(f), d2 = gearDims({ ...f, teeth: z2 }), a = d1.rp + d2.rp, A = (f.angle || 0) * DEG;
    return { spec: { ...base, teeth: z2, mate: f.teeth, hand: f.kind === 'helical' ? (f.hand === 'left' ? 'right' : 'left') : f.hand,
      at: [f.at[0] + a * Math.cos(A), f.at[1] + a * Math.sin(A)], angle: (f.angle || 0) + (z2 % 2 === 0 ? 180 / z2 : 0) }, M: null, centre: a, ratio: z2 / f.teeth };
  }
  if (f.kind === 'bevel') {
    const b = bevelDims(f), S = b.sigma, sS = Math.sin(S), cS = Math.cos(S);
    // the mate: axis u2 through the same apex, x2 toward the shared generator at azimuth 0, y2 = u2 × x2; half a pitch on so a space faces this gear's tooth
    const x2 = [-cS, 0, -sS], y2 = [0, -1, 0], u2 = [-sS, 0, cS], apex = [0, 0, b.zP];
    const O = [apex[0] - b.zP2 * u2[0], apex[1] - b.zP2 * u2[1], apex[2] - b.zP2 * u2[2]];
    const R = [...x2, 0, ...y2, 0, ...u2, 0, ...O, 1];
    return { spec: { ...base, teeth: f.mate, mate: f.teeth, width: b.F * 1 }, M: matMul(R, matRotZ(180 / f.mate)), centre: null, ratio: f.mate / f.teeth, apex: b.zP };
  }
  // worm (this body is the worm) or wheel (this body is the wheel)
  const w = wormDims(f), isWorm = f.kind === 'worm', zw = isWorm ? f.mate : f.teeth;
  if (!(Number.isInteger(zw) && zw >= 6 && zw <= 2000)) return { problem: ['gear.err.pair_wheel'] };
  const a = (w.dw + m * zw) / 2, rpw = m * zw / 2, Rt = rpw + w.ha, rtw = w.ra;
  const wheelW = isWorm ? Math.max(3 * m, 0.75 * w.dw) : f.width, wormL = isWorm ? f.width : 2 * Math.sqrt(Math.max(0, Rt * Rt - (a - rtw) ** 2)) + 2 * Math.PI * m;
  const zc = wormL / 2, hs = (f.hand === 'left' ? -1 : 1), tw = wheelW * Math.tan(w.gamma) / rpw;
  const theta0 = hs * tw / 2, period = TAU / zw;
  const psi = mod((0.5 * Math.PI * m - zc) / rpw - theta0, period) / DEG;
  const REL = [-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, a, 0, zc, 1];   // wheel frame in the worm's: x2 = −x, y2 = z, axis = y, origin (a, 0, zc)
  const Mw = matMul(REL, matMul(matRotZ(psi), matTransZ(-wheelW / 2)));
  if (isWorm) return { spec: { ...base, kind: 'wheel', teeth: zw, mate: 0, width: wheelW, throat: 0, starts: w.z1 }, M: Mw, centre: a, ratio: zw / w.z1, wheelW };
  return { spec: { ...base, kind: 'worm', teeth: f.teeth, mate: f.teeth, width: wormL, starts: w.z1 }, M: matRigidInv(Mw), centre: a, ratio: zw / w.z1, wormL };
}

/* ------------------------------------------------------------------------------------------------------------------------------------
 * MW.903: the ratchet wheel (saw teeth that a pawl holds in one direction). Our own, from typed values only: outside radius Ro, n teeth, tooth depth
 * (root radius Rr = Ro - depth), rake of the steep face from the radius, a tip land (arc on the outside circle) and a root fillet.
 * One tooth, counter-clockwise, for a wheel held against counter-clockwise turning: the tip land, the steep face inwards at the rake angle (positive
 * rake = undercut), the fillet (tangent to the face and to the root circle, so the root diameter is exact), then the back, a straight line rising to
 * the next tip (tangent to the fillet; with few teeth it follows the root circle first, so it never dips inside it). 'right' (locks clockwise, seen
 * from the plane's front) is that outline mirrored in the plane's first axis and reversed, so it stays counter-clockwise. Tip 0 is centred on the axis.
 * ------------------------------------------------------------------------------------------------------------------------------------ */
export const RATCHET_DEFAULTS = { depth: 3, rake: 0, tipLand: 0.4, rootR: 0.5 };
export const RATCHET_MAX_TEETH = 200;
export const RATCHET_DEPTH_SHARE = 0.4;   // the depth is at most this share of the outside radius
const ratchetNums = (p) => ({ Ro: p.outer / 2, n: p.teeth, h: p.depth ?? RATCHET_DEFAULTS.depth, g: (p.rake ?? 0) * DEG, land: p.tipLand ?? RATCHET_DEFAULTS.tipLand, r: p.rootR ?? RATCHET_DEFAULTS.rootR });
const wrap = (a) => a - Math.floor(a / TAU) * TAU;

/** The tooth at tip 0 for a fillet radius r: the points from the tip land's start up to (not with) the next tip land's start, or null when they do not fit. */
function ratchetTooth(q, r, res) {
  const { Ro, n, h, g, land } = q, Rr = Ro - h, pitch = TAU / n, beta = land / (2 * Ro);
  if (!(2 * beta < pitch * (1 - 1e-6)) || !(Rr > 0)) return null;
  const P = [Ro * Math.cos(beta), Ro * Math.sin(beta)], er = [Math.cos(beta), Math.sin(beta)], et = [-er[1], er[0]];
  const d = [-Math.cos(g) * er[0] - Math.sin(g) * et[0], -Math.cos(g) * er[1] - Math.sin(g) * et[1]];   // down the steep face
  const nn = [Math.cos(g) * et[0] - Math.sin(g) * er[0], Math.cos(g) * et[1] - Math.sin(g) * er[1]];     // square to it, into the gap
  const P0 = [P[0] + r * nn[0], P[1] + r * nn[1]], pd = P0[0] * d[0] + P0[1] * d[1], disc = pd * pd - (P0[0] ** 2 + P0[1] ** 2 - (Rr + r) ** 2);
  if (!(disc >= 0)) return null;
  const tt = -pd - Math.sqrt(disc);
  if (!(tt > 0.02 * h)) return null;   // some straight steep face is left, whatever the fillet
  const C = [P0[0] + tt * d[0], P0[1] + tt * d[1]];
  const A = [Ro * Math.cos(pitch - beta), Ro * Math.sin(pitch - beta)], thA = pitch - beta;
  const thT = Math.atan2(C[1], C[0]);                       // where the fillet touches the root circle
  const thU = thA - Math.acos(Math.min(1, Rr / Ro));        // where a line from the next tip would touch the root circle
  if (!(thT < thA - 1e-9)) return null;
  const aF = Math.atan2(-nn[1], -nn[0]), aT = thT + Math.PI;
  const arcStep = TAU / Math.max(48, res), ringStep = TAU / Math.max(96, 2 * res);
  const pts = [];
  const tipArc = land > 0 ? Math.max(1, Math.ceil(2 * beta / ringStep)) : 0;
  for (let i = 0; i < tipArc; i++) { const a = -beta + 2 * beta * i / tipArc; pts.push([Ro * Math.cos(a), Ro * Math.sin(a)]); }
  pts.push(P);
  const filletArc = (from, sweep) => {   // clockwise about C from the angle `from`; the start point is already placed
    const k = Math.max(1, Math.ceil(sweep / arcStep - 1e-9));
    for (let i = 1; i <= k; i++) { const a = from - sweep * i / k; pts.push([C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)]); }
  };
  pts.push([P[0] + tt * d[0], P[1] + tt * d[1]]);            // the face's foot (the fillet's start; with no fillet, the root corner itself)
  const sweepT = wrap(aF - aT);
  if (thU > thT + 1e-9) {                                     // few teeth: fillet, then along the root circle, then the back
    if (r > 0 && sweepT > 1e-9) filletArc(aF, sweepT);
    const k = Math.max(1, Math.ceil((thU - thT) / ringStep));
    for (let i = 1; i <= k; i++) { const a = thT + (thU - thT) * i / k; pts.push([Rr * Math.cos(a), Rr * Math.sin(a)]); }
  } else if (r > 0) {                                         // the back is the tangent from the next tip to the fillet
    const vx = A[0] - C[0], vy = A[1] - C[1], D = Math.hypot(vx, vy);
    if (!(D > r)) return null;
    const u = [vx / D, vy / D];
    let w = [-u[1], u[0]];
    if (w[0] * C[0] + w[1] * C[1] > 0) w = [-w[0], -w[1]];
    const c = r / D, s = Math.sqrt(1 - c * c);
    const S = [C[0] + r * (c * u[0] + s * w[0]), C[1] + r * (c * u[1] + s * w[1])];
    const sweepS = wrap(aF - Math.atan2(S[1] - C[1], S[0] - C[0]));
    if (!(sweepS < Math.PI * 1.5) || !(Math.atan2(S[1], S[0]) < thA)) return null;
    if (sweepT > 1e-9 && sweepS > sweepT + 1e-9) { filletArc(aF, sweepT); filletArc(aF - sweepT, sweepS - sweepT); }   // a point exactly on the root circle
    else filletArc(aF, sweepS);
  }
  // no zero-length segments
  const out = [];
  for (const p of pts) if (!out.length || Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) > 1e-9 * Ro) out.push(p);
  if (Math.hypot(out[out.length - 1][0] - A[0], out[out.length - 1][1] - A[1]) <= 1e-9 * Ro) out.pop();
  return ratchetClean(out, A, pitch) ? out : null;
}

/** Does this tooth's outline cross itself or its neighbours'? (segments of one tooth against its own and the two beside it) */
function ratchetClean(tooth, end, pitch) {
  const line = [...tooth, end], m = tooth.length;
  const turn = (pt, a) => [pt[0] * Math.cos(a) - pt[1] * Math.sin(a), pt[0] * Math.sin(a) + pt[1] * Math.cos(a)];
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (const k of [-1, 0, 1]) {
    const other = k ? line.map((p) => turn(p, k * pitch)) : line;
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
      const gap = k * m + j - i;
      if (Math.abs(gap) <= 1) continue;
      const a = line[i], b = line[i + 1], c = other[j], d = other[j + 1];
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return false;
    }
  }
  return true;
}

/** The root fillet really drawn: the typed one, cut down when the tooth has no room for it. null = not even a sharp root fits. */
function ratchetFillet(q, res) {
  if (ratchetTooth(q, q.r, res)) return q.r;
  if (!ratchetTooth(q, 0, res)) return null;
  let lo = 0, hi = q.r;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (ratchetTooth(q, mid, res)) lo = mid; else hi = mid; }
  return lo > 1e-6 * q.Ro ? lo : 0;
}

/** The wheel's outline as one CCW polygon [[x, y]…]; `res` = the Curves setting. Call ratchetProblem first. */
export function ratchetOutline(p, res = 64) {
  const q = ratchetNums(p), r = ratchetFillet(q, res);
  if (r === null) return null;
  const tooth = ratchetTooth(q, r, res), pitch = TAU / q.n, pts = [];
  for (let k = 0; k < q.n; k++) { const c = Math.cos(k * pitch), s = Math.sin(k * pitch); for (const [x, y] of tooth) pts.push([x * c - y * s, x * s + y * c]); }
  if ((p.hand ?? 'right') === 'left') return pts;
  return pts.map(([x, y]) => [x, -y]).reverse();
}

/**
 * MW.1072: the same outline as exact pieces, for the Exact Solids build: segments in the form tube-profile.js uses ({ type: 'line', a, b } or
 * { type: 'arc', c, r, a, mid, b }, each with an `id`), counter-clockwise, closed (every piece ends where the next begins). Per tooth: the tip land
 * (an arc on the outside circle, none when the land is 0), the steep face (a line), the root fillet (an arc, none when its radius is 0), an arc on
 * the root circle when the back follows it, and the straight back. Same numbers as ratchetTooth; call ratchetProblem first. No `res`.
 */
export function ratchetSegs(p) {
  const q = ratchetNums(p), r = ratchetFillet(q, 64);
  if (r === null) return null;
  const { Ro, n, h, g, land } = q, Rr = Ro - h, pitch = TAU / n, beta = land / (2 * Ro);
  const P = [Ro * Math.cos(beta), Ro * Math.sin(beta)], er = [Math.cos(beta), Math.sin(beta)], et = [-er[1], er[0]];
  const d = [-Math.cos(g) * er[0] - Math.sin(g) * et[0], -Math.cos(g) * er[1] - Math.sin(g) * et[1]];
  const nn = [Math.cos(g) * et[0] - Math.sin(g) * er[0], Math.cos(g) * et[1] - Math.sin(g) * er[1]];
  const P0 = [P[0] + r * nn[0], P[1] + r * nn[1]], pd = P0[0] * d[0] + P0[1] * d[1], disc = pd * pd - (P0[0] ** 2 + P0[1] ** 2 - (Rr + r) ** 2);
  const tt = -pd - Math.sqrt(disc), C = [P0[0] + tt * d[0], P0[1] + tt * d[1]];
  const A = [Ro * Math.cos(pitch - beta), Ro * Math.sin(pitch - beta)], thA = pitch - beta;
  const thT = Math.atan2(C[1], C[0]), thU = thA - Math.acos(Math.min(1, Rr / Ro));
  const aF = Math.atan2(-nn[1], -nn[0]), aT = thT + Math.PI, sweepT = wrap(aF - aT);
  const polar = (c, rad, a) => [c[0] + rad * Math.cos(a), c[1] + rad * Math.sin(a)];
  const arc = (c, rad, a0, sweep, id) => ({ type: 'arc', c, r: rad, a: polar(c, rad, a0), mid: polar(c, rad, a0 + sweep / 2), b: polar(c, rad, a0 + sweep), id });   // sweep > 0 counter-clockwise
  const tooth = [];   // the pieces of the tooth at tip 0, in order; ends are fixed up when the teeth are joined
  if (land > 0) tooth.push(arc([0, 0], Ro, -beta, 2 * beta, 'tip'));
  const foot = [P[0] + tt * d[0], P[1] + tt * d[1]];
  tooth.push({ type: 'line', a: P, b: foot, id: 'flank' });
  if (thU > thT + 1e-9) {   // few teeth: fillet, root circle, back
    if (r > 0 && sweepT > 1e-9) tooth.push(arc(C, r, aF, -sweepT, 'fillet'));
    tooth.push(arc([0, 0], Rr, thT, thU - thT, 'root'));
    tooth.push({ type: 'line', a: polar([0, 0], Rr, thU), b: A, id: 'back' });
  } else if (r > 0) {
    const vx = A[0] - C[0], vy = A[1] - C[1], D = Math.hypot(vx, vy), u = [vx / D, vy / D];
    let w = [-u[1], u[0]];
    if (w[0] * C[0] + w[1] * C[1] > 0) w = [-w[0], -w[1]];
    const c = r / D, s = Math.sqrt(1 - c * c), S = [C[0] + r * (c * u[0] + s * w[0]), C[1] + r * (c * u[1] + s * w[1])];
    const sweepS = wrap(aF - Math.atan2(S[1] - C[1], S[0] - C[0]));
    tooth.push(arc(C, r, aF, -sweepS, 'fillet'));
    tooth.push({ type: 'line', a: S, b: A, id: 'back' });
  } else tooth.push({ type: 'line', a: foot, b: A, id: 'back' });
  const turn = (pt, a) => [pt[0] * Math.cos(a) - pt[1] * Math.sin(a), pt[0] * Math.sin(a) + pt[1] * Math.cos(a)];
  const all = [];
  for (let k = 0; k < n; k++) for (const s of tooth) {
    const o = { type: s.type, a: turn(s.a, k * pitch), b: turn(s.b, k * pitch), id: `${s.id}:${k}` };
    if (s.type === 'arc') Object.assign(o, { c: turn(s.c, k * pitch), r: s.r, mid: turn(s.mid, k * pitch) });
    all.push(o);
  }
  const m = all.length;
  for (let i = 0; i < m; i++) all[i].b = all[(i + 1) % m].a;   // closed exactly
  if ((p.hand ?? 'right') === 'left') return all;
  const fl = (pt) => [pt[0], -pt[1]];
  return all.map((s) => {
    const o = { ...s, a: fl(s.b), b: fl(s.a) };
    if (s.type === 'arc') Object.assign(o, { c: fl(s.c), mid: fl(s.mid) });
    return o;
  }).reverse();
}

/** MW.1072: the shaft hole as exact pieces, counter-clockwise, the flat on +x: a whole circle, or arcs ('bore', 'bore2') and lines ('boreflat', 'boreflat2') for a D / double D. */
export function boreSegs(p) {
  const h = boreHole(p);
  if (!(h.r > 0)) return null;
  if (h.shape === 'round') return [{ type: 'circle', c: [0, 0], r: h.r, id: 'bore' }];
  if (h.shape === 'spline') { const s = splineStar(p); return s.map((q, i) => ({ type: 'line', a: [q[0], q[1]], b: [s[(i + 1) % s.length][0], s[(i + 1) % s.length][1]], id: 'bore' + i })); }   // 0.16 MW.1116
  const turn = boreTurnOf(p) * DEG;   // MW.1219
  const pt = (a) => [h.r * Math.cos(a + turn), h.r * Math.sin(a + turn)];
  const tf = Math.acos(Math.max(-1, Math.min(1, h.xf / h.r)));
  const arc = (a0, a1, id) => ({ type: 'arc', c: [0, 0], r: h.r, a: pt(a0), mid: pt((a0 + a1) / 2), b: pt(a1), id });
  if (h.shape === 'd') { const a = arc(tf, TAU - tf, 'bore'); return [a, { type: 'line', a: a.b, b: a.a, id: 'boreflat' }]; }
  const a1 = arc(tf, Math.PI - tf, 'bore'), a2 = arc(Math.PI + tf, TAU - tf, 'bore2');
  return [a1, { type: 'line', a: a1.b, b: a2.a, id: 'boreflat2' }, a2, { type: 'line', a: a2.b, b: a1.a, id: 'boreflat' }];
}

/** Why a ratchet wheel cannot be: [key, vars] or null. */
export function ratchetProblem(p) {
  const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  if (!fin(p.outer, 1e-3, 1e5)) return ['gear.err.ratchet_size'];
  if (!(Number.isInteger(p.teeth) && p.teeth >= 3 && p.teeth <= RATCHET_MAX_TEETH)) return ['gear.err.ratchet_teeth', { max: RATCHET_MAX_TEETH }];
  if (!fin(p.width, 1e-6, 1e6)) return ['gear.err.width'];
  const q = ratchetNums(p), most = +(RATCHET_DEPTH_SHARE * q.Ro).toFixed(3);
  if (!(fin(q.h, 1e-6, 1e5) && q.h <= RATCHET_DEPTH_SHARE * q.Ro * (1 + 1e-12))) return ['gear.err.ratchet_depth', { max: most }];
  if (!fin(p.rake ?? 0, -10, 30)) return ['gear.err.ratchet_rake'];
  if (!fin(q.land, 0, 1e4) || !fin(q.r, 0, 1e4)) return ['gear.err.ratchet_size'];
  if (!fin(p.bore ?? 0, 0, 1e6) || !((p.bore || 0) / 2 < (q.Ro - q.h) * 0.98)) return ['gear.err.ratchet_bore', { root: +(2 * (q.Ro - q.h)).toFixed(3) }];
  const bp = boreProblem(p, (q.Ro - q.h) * 0.98); if (bp) return bp;
  if (p.hand !== undefined && p.hand !== 'right' && p.hand !== 'left') return ['gear.err.ratchet_size'];
  if (ratchetFillet(q, 64) !== null) return null;
  for (let n = q.n - 1; n >= 3; n--) if (ratchetTooth({ ...q, n }, 0, 64)) return ['gear.err.ratchet_fit', { z: q.n, max: n }];
  return ['gear.err.ratchet_shape'];
}

export function ratchetReadout(p, res = 64) {
  const q = ratchetNums(p), used = ratchetFillet(q, res);
  return { pitchTip: TAU * q.Ro / q.n, step: 360 / q.n, root: 2 * (q.Ro - q.h), rootR: used, rootClamped: used !== null && used < q.r - 1e-9 };
}

/** One read-out for any kind the panel shows (the old kinds keep gearReadout). */
export function kindReadout(p) {
  if (p.kind === 'bevel') return { kind: 'bevel', ...bevelReadout(p) };
  if (p.kind === 'crown') return { kind: 'crown', ...crownReadout(p) };
  if (p.kind === 'worm' || p.kind === 'wheel') return { kind: p.kind, ...wormReadout(p) };
  if (p.kind === 'ratchet') return { kind: 'ratchet', ...ratchetReadout(p) };
  if (p.kind === 'hypoid') return { kind: 'hypoid', ...hypoidReadout(p) };   // 0.16 MW.1516
  return null;
}

/* ------------------------------------------------------------------------------------------------------------------------------------
 * 0.13 MW.39: the face coupling (two discs with radial V teeth). Our own, from typed values only.
 *
 * Cylindrical coordinates (r, θ, z), the disc's axis is z. n teeth, pitch angle φ = 2π/n. The tooth surface is z = A + r g(θ): both the crest
 * lines and the root lines (and every flank edge) run through ONE point on the axis, the apex (0, 0, A). So the tooth height above the root,
 * r · h, grows in proportion to the radius, and a flank is exactly a plane (two lines through a common point span a plane).
 *   Typed: tooth angle α (the included angle of the V across a tooth, at any one radius; the section is the same shape at every radius),
 *   crest flat c and root flat f (widths at the OUTER diameter; in angle c / Ro and f / Ro, so they scale with the radius), clearance e
 *   (each flank is drawn e back, at the outer diameter, so a tooth is 2 e thinner), base thickness B, outer Ro, inner Ri (radii).
 *   Angles of the profile (all in radians about the axis):
 *      c_a = c / Ro, f_a = f / Ro, d = e / Ro
 *      flank run (angle)       q = (φ − c_a − f_a) / 2             > 0 or there is no flank
 *      height per radius       η = q / tan(α/2)                    (a flank climbs 1 in 1/tan(α/2) across the tooth)
 *      tooth width at its foot Wb = φ − f_a − 2 d                  (narrower by the clearance on both flanks)
 *      width at height h·r     W(h) = Wb − 2 h tan(α/2)
 *      the crest is at         hc = min(η, Wb / (2 tan(α/2)))      (the clearance can cut the point lower: then the crest is a point)
 *      crest flat after e      wt = Wb − 2 hc tan(α/2)             (= c_a − 2 d when the crest is not cut)
 *   Root line z = A − r η/2, crest line z = A − r η/2 + r hc. With A = B + Ro η / 2 the root at the outer diameter lies exactly at the base
 *   thickness B; the height of a tooth at radius r is r hc (so the height at 40 mm outside against 20 mm inside is 2 : 1).
 *   Why two discs seat: turn one over (z → 2A − z) and half a pitch about the axis. The profile g is symmetric about a tooth centre; turned
 *   over it is −g, and half a pitch moves a crest to where a root is. The mate has the crest flat and the root flat swapped (so a crest flat
 *   fits the other's root flat); then it is the same surface z = A + r g(θ) and the two touch everywhere. With clearance each flank is e back on
 *   both discs, so the two teeth have 2 e of room across a flank (horizontally at the outer diameter, in proportion at other radii).
 *   Volume (closed form, in gear-test): V = π (Ro² − Rb²) B + 2π [ (η/2) (Ro (Ro² − Ri²)/2 − (Ro³ − Ri³)/3) + hbar (Ro³ − Ri³)/3 ],
 *   hbar = (Wb + wt) / 2 · hc / φ (the mean height above the root of the profile).
 * No torque, load or fit class is worked out.
 * ------------------------------------------------------------------------------------------------------------------------------------ */

/** The numbers of a face coupling from the typed values (`p.mating` swaps the flats, for the second disc). */
export function faceDims(p) {
  const n = p.teeth, phi = TAU / n, Ro = p.outer / 2, Ri = p.inner / 2, th = Math.tan((p.tooth ?? 60) * DEG / 2);
  const crest = p.mating ? (p.rootflat || 0) : (p.crest || 0), rootf = p.mating ? (p.crest || 0) : (p.rootflat || 0);
  const ca = crest / Ro, fa = rootf / Ro, da = (p.clearance || 0) / Ro, B = p.base;
  const q = (phi - ca - fa) / 2, eta = q / th;
  const Wb = phi - fa - 2 * da, hc = Math.min(eta, Wb / (2 * th)), wt = Math.max(0, Wb - 2 * hc * th);
  const kr = p.kr ?? 0.5, A = B + Ro * eta * kr;   // 0.14 MW.356: kr = the share of the tooth height below the pitch plane (a face coupling: a half; a crown gear: dedendum / whole depth)
  return {
    n, phi, kr, shift: p.mating ? phi / 2 : 0, Ro, Ri, Rb: (p.bore || 0) / 2, B, tanH: th, ca, fa, da, q, eta, Wb, hc, wt, A, cut: hc < eta - 1e-12,
    hOut: Ro * hc, hIn: Ri * hc, step: 360 / n, pitchOut: Math.PI * p.outer / n, pitchIn: Math.PI * p.inner / n, zTop: B + Ro * hc, stack: 2 * A,
  };
}

/** The tooth height at radius r (mm): in proportion to r. */
export const faceHeightAt = (d, r) => r * d.hc;

/** The one thing wrong with the numbers, as [key, vars] (a gear.err.face_* word), or null. */
export function faceProblem(p) {
  const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  if (!(Number.isInteger(p.teeth) && p.teeth >= 6 && p.teeth <= 360)) return ['gear.err.face_teeth'];
  if (!fin(p.outer, 1e-3, 1e5) || !fin(p.inner, 1e-3, 1e5)) return ['gear.err.face_size'];
  if (!(p.inner < p.outer)) return ['gear.err.face_inner'];
  if (!fin(p.tooth, 40, 120)) return ['gear.err.face_angle'];
  if (!fin(p.base, 1e-6, 1e5)) return ['gear.err.face_base'];
  if (!fin(p.crest ?? 0, 0, 1e5) || !fin(p.rootflat ?? 0, 0, 1e5) || !fin(p.clearance ?? 0, 0, 1e5)) return ['gear.err.face_flats'];
  if (!fin(p.bore ?? 0, 0, 1e5) || !((p.bore || 0) < p.inner)) return ['gear.err.face_bore'];
  { const bp = boreProblem(p, p.inner / 2); if (bp) return bp[0] === 'gear.err.bore' ? ['gear.err.face_bore'] : bp; }
  const d = faceDims(p);
  if (!(d.q > 1e-9)) return ['gear.err.face_flank'];
  if (!(d.Wb > 1e-9 && d.hc > 1e-9)) return ['gear.err.face_clearance'];
  return null;
}

/**
 * The tooth profile as consecutive { th (angle), g (z = A + r g) } points going round once, flats and flanks cut into steps of at most `step` rad
 * (a flat is a cone, so its steps are planar chords; a flank is a plane, so its steps are points on that plane: see faceZ). Segments carry their ends.
 */
export function faceProfile(d, step) {
  const pts = [];
  const lo = -d.eta * d.kr, hi = lo + d.hc;
  const key = (th, g) => { const l = pts[pts.length - 1]; if (!l || Math.abs(l.th - th) > 1e-12 || Math.abs(l.g - g) > 1e-12) pts.push({ th, g }); };
  for (let k = 0; k < d.n; k++) {
    const c = k * d.phi + d.shift;
    key(c - d.Wb / 2, lo); key(c - d.wt / 2, hi); key(c + d.wt / 2, hi); key(c + d.Wb / 2, lo);
  }
  // the first point of the next period may repeat the last one: drop it
  pts.sort((x, y) => x.th - y.th);
  const l = pts[pts.length - 1], f = pts[0], wrap = f.th + TAU;
  if (Math.abs(l.th - wrap) < 1e-12 && Math.abs(l.g - f.g) < 1e-12) pts.pop();
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], bt = i + 1 < pts.length ? b.th : b.th + TAU;
    const k = Math.max(1, Math.ceil((bt - a.th) / step - 1e-9));
    for (let j = 0; j < k; j++) out.push({ th: a.th + (bt - a.th) * j / k, a, b, bt, j, k });
  }
  return out;
}

/** z of the tooth surface at radius r and angle th on the segment a to b (b at angle bt): a flat is the cone z = A + r g, a flank the plane through the apex. */
export function faceZ(d, r, th, a, b, bt) {
  if (Math.abs(a.g - b.g) < 1e-12) return d.A + r * a.g;
  // r (cos th, sin th) = s (cos a, sin a) + u (cos b, sin b), z = A + s ga + u gb
  const ca = Math.cos(a.th), sa = Math.sin(a.th), cb = Math.cos(bt), sb = Math.sin(bt), det = ca * sb - sa * cb;
  const x = r * Math.cos(th), y = r * Math.sin(th);
  const s = (x * sb - y * cb) / det, u = (ca * y - sa * x) / det;
  return d.A + s * a.g + u * b.g;
}

/** The read-out of a face coupling: heights (mm), pitches, indexing step (°), whether the clearance cut the crests, the two discs' stack thickness. */
export function faceReadout(p) {
  const d = faceDims(p);
  return { step: d.step, hOut: d.hOut, hIn: d.hIn, pitchOut: d.pitchOut, pitchIn: d.pitchIn, cut: d.cut, stack: d.stack, wt: d.wt * d.Ro };
}
