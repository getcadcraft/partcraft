/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: numbers and geometry; the words are in gear.js and gear-mesh.js. */
/**
 * gear-hypoid.js — 0.16 MW.1516: a hypoid pair (shafts at 90 degrees that do not meet), DOM-free, 64-bit. Our own, from the general
 * theory of conjugate tooth surfaces; no table and no other program's method.
 *
 * "Math frame": the wheel's axis is Z, the wheel's pitch cone has its apex at the origin and the mean point M is at azimuth 0.
 *   Wheel (the larger member): its flanks are GIVEN. The tooth trace is a circular arc in the developed pitch cone (radius = the mean cone
 *   distance) meeting the mean circle at the spiral angle; a flank is that trace with a straight-sided profile of the pressure angle, the
 *   heights and widths tapering with the cone distance (addendum 1.0, dedendum 1.25 of the mean normal module).
 *   Pitch surfaces: two cones touching at M with a common tooth direction, shafts square. tan(d1) = r1 / r2 = cos(e) / tan(d2), with
 *   r1 / r2 = N1 cos(b2) / (N2 cos(b2 + e)); e (pinion spiral less wheel spiral) is solved by bisection from the offset.
 *   Pinion: the envelope of the wheel's flanks. The wheel turns phi2, the pinion -phi2 N2 / N1; at contact n . (v1 - v2) = 0. For each
 *   wheel flank point that equation is solved for phi2 and the point is carried back into the pinion's own frame. A pinion grid node
 *   (axial position, radius) is found by Newton on the two wheel flank parameters, so every node is exactly on the envelope.
 *   Blank: the pinion's tip and root radius at each axial position are the closest approach of the wheel's root and tip cones to the
 *   pinion axis, less a clearance of 0.25 mean module.
 * Not worked out: tooth strength, contact pattern, lengthwise crowning, cutter or machine settings. Conjugate teeth touch along a line.
 */
const DEG = Math.PI / 180, TAU = 2 * Math.PI;
export const HYP_ADD = 1.0, HYP_DED = 1.25, HYP_CLEAR = 0.25;
export const HYP_LIMITS = { offsetShare: 0.4, pinion: 5, wheel: 20, ratio: 1.5, spiral: 45, tip: 0.2 };

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const lin = (a, s, b, t) => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
const rotZ = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [c * p[0] - s * p[1], s * p[0] + c * p[1], p[2]]; };
/** Rotate the vector p about the unit axis k by a (Rodrigues). */
const rotK = (p, k, a) => { const c = Math.cos(a), s = Math.sin(a), x = cross(k, p), d = dot(k, p) * (1 - c); return [p[0] * c + x[0] * s + k[0] * d, p[1] * c + x[1] * s + k[1] * d, p[2] * c + x[2] * s + k[2] * d]; };

/** The pitch surfaces for wheel spiral b2 (rad) and the pinion's extra spiral e (rad, signed). hand s = +1 / -1 is the trace's turn. */
function pitchAt(n, e, s) {
  const { N1, N2, d2, F, b2 } = n;
  const k = N1 * Math.cos(b2) / (N2 * Math.cos(b2 + e));   // r1 / r2
  const d1 = Math.atan(k), delta2 = Math.atan(Math.cos(e) / k);
  const r2 = d2 / 2 - F / 2 * Math.sin(delta2), r1 = k * r2, R2 = r2 / Math.sin(delta2), R1 = r1 / Math.sin(d1);
  const M = [r2, 0, R2 * Math.cos(delta2)];
  const g2 = [Math.sin(delta2), 0, Math.cos(delta2)], nn = [Math.cos(delta2), 0, -Math.sin(delta2)], t = [0, 1, 0];
  const g1 = lin(g2, Math.cos(e), t, -s * Math.sin(e));
  const a1 = unit(lin(g1, Math.cos(d1), nn, Math.sin(d1)));
  const A1 = sub(M, lin(g1, R1, g1, 0));
  const across = cross([0, 0, 1], a1);
  return { e, delta1: d1, delta2, r1, r2, R1, R2, M, g1, g2, nn, a1, A1, off: s * dot(A1, unit(across)) };
}

/** The numbers of a hypoid pair from the feature's values. Returns { problem: [key, vars] } or the whole geometry. */
export function hypoidDims(p) {
  const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const L = HYP_LIMITS, N1 = p.teeth, N2 = p.mate, m = p.module, F = p.width, E = p.offset ?? 0, spiral = p.spiral ?? 30;
  const bad = (key, vars) => ({ problem: [key, vars || {}] });
  if (!(Number.isInteger(N1) && N1 >= L.pinion && N1 <= 400)) return bad('gear.err.hyp_pinion', { min: L.pinion });
  if (!(Number.isInteger(N2) && N2 >= L.wheel && N2 <= 400)) return bad('gear.err.hyp_wheel', { min: L.wheel });
  if (!(N2 / N1 >= L.ratio - 1e-12)) return bad('gear.err.hyp_ratio', { min: L.ratio });
  if (!fin(spiral, 0, L.spiral)) return bad('gear.err.hyp_spiral', { max: L.spiral });
  if (!fin(E, 0, 1e5)) return bad('gear.err.hyp_offset_sign');
  if (!fin(m, 1e-3, 1e3) || !fin(p.pressure, 5, 35) || !fin(F, 1e-6, 1e6)) return bad('gear.err.hyp_size');
  const d2 = m * N2, b2 = spiral * DEG, al = p.pressure * DEG;
  if (!(F <= 0.19 * d2)) return bad('gear.err.hyp_width', { max: +(0.19 * d2).toFixed(2) });
  const hand = p.hand === 'right' ? 'right' : 'left', below = p.below !== false;
  const s = hand === 'left' ? 1 : -1;
  const sign = (hand === 'left') === below ? 1 : -1;   // +1: the pinion's spiral comes out larger than the wheel's
  const nums = { N1, N2, d2, F, b2 };
  const most = L.offsetShare * pitchAt(nums, 0, s).r2;
  if (!(E <= most + 1e-9)) return bad('gear.err.hyp_offset', { max: +most.toFixed(2) });
  let e = 0;
  if (E > 0) {
    // |offset| grows with e from 0; bisect on the signed side
    const offAt = (x) => Math.abs(pitchAt(nums, sign * x, s).off);
    const cap = Math.min(80 * DEG, sign > 0 ? 84 * DEG - b2 : 80 * DEG);
    let lo = 0, hi = 0;
    for (let i = 1; i <= 160; i++) { const x = cap * i / 160; if (offAt(x) >= E) { hi = x; lo = cap * (i - 1) / 160; break; } }
    if (!hi) return bad('gear.err.hyp_open');
    for (let i = 0; i < 70; i++) { const mid = (lo + hi) / 2; if (offAt(mid) < E) lo = mid; else hi = mid; }
    e = sign * (lo + hi) / 2;
  }
  const P = pitchAt(nums, e, s);
  if (!(Math.abs(Math.abs(P.off) - E) < 1e-9 * Math.max(1, E))) return bad('gear.err.hyp_open');
  const { delta2, r2, R2, a1, A1, g1, nn, delta1 } = P;
  const mn = 2 * r2 * Math.cos(b2) / N2;
  const Ro = R2 + F / 2, Ri = R2 - F / 2;
  const x1 = unit(lin(g1, Math.sin(delta1), nn, -Math.cos(delta1))), y1 = cross(a1, x1);
  // the trace: a circle of radius rc about C in the developed pitch cone (x along the generator through M, y round)
  const rc = R2, C = [R2 - rc * Math.sin(b2), s * rc * Math.cos(b2)], Cl = Math.hypot(C[0], C[1]), Ca = Math.atan2(C[1], C[0]);
  const gam = (rho) => Math.acos(Math.max(-1, Math.min(1, (rho * rho + Cl * Cl - rc * rc) / (2 * rho * Cl))));
  const branch = Math.abs(Ca - gam(R2)) < Math.abs(Ca + gam(R2)) ? -1 : 1;
  const bl = p.backlash || 0;
  const d = { ...P, N1, N2, ratio: N2 / N1, m, F, E, offSign: sign, s, hand, below, alpha: al, b2, b1: b2 + e, mn, rc, Ro, Ri, x1, y1,
    backlash: bl, bore: p.bore || 0, bore2: p.bore2 || 0, d2, k: N2 / N1, Ca, branch, gam, Cl };
  d.thetaT = (rho) => (d.Ca + d.branch * d.gam(rho)) / Math.sin(d.delta2);
  d.betaAt = (rho) => Math.asin(Math.max(-1, Math.min(1, (rho * rho + rc * rc - Cl * Cl) / (2 * rho * rc))));
  d.half = Math.PI / (2 * N2);
  d.za = 0; d.zb = 0;
  const span = pinionSpan(d);
  if (!span) return bad('gear.err.hyp_open');
  [d.za, d.zb] = span;
  if (!(d.za > 0 && d.zb > d.za)) return bad('gear.err.hyp_open');
  return d;
}

/** A point of a wheel flank: side +1 / -1, cone distance rho, height eta in mean modules (tapering with rho). `thin` = the angle taken off. */
export function wheelPoint(d, side, rho, eta, thin = 0) {
  const h = eta * d.mn * rho / d.R2;
  const th = d.thetaT(rho) + side * (d.half - thin - h * Math.tan(d.alpha) / (Math.cos(d.betaAt(rho)) * rho * Math.sin(d.delta2)));
  const sd = Math.sin(d.delta2), cd = Math.cos(d.delta2), c = Math.cos(th), sn = Math.sin(th);
  const q = rho * sd + h * cd;
  return [q * c, q * sn, rho * cd - h * sd];
}
/** The point and the unit normal (out of the tooth). */
export function wheelFlankAt(d, side, rho, eta, thin = 0) {
  const P = wheelPoint(d, side, rho, eta, thin), k = 1e-6 * d.R2, j = 1e-6;
  const du = sub(wheelPoint(d, side, rho + k, eta, thin), wheelPoint(d, side, rho - k, eta, thin));
  const dv = sub(wheelPoint(d, side, rho, eta + j, thin), wheelPoint(d, side, rho, eta - j, thin));
  let n = unit(cross(du, dv));
  const out = [-Math.sin(Math.atan2(P[1], P[0])) * side, Math.cos(Math.atan2(P[1], P[0])) * side, 0];
  if (dot(n, out) < 0) n = [-n[0], -n[1], -n[2]];
  return { P, n };
}
/** The brief's wheel flanks of one tooth on a grid: { side: [[{P, n}]] } over rho (nu) and root to tip (nv). */
export function wheelFlank(p, nu = 12, nv = 8) {
  const d = hypoidDims(p);
  if (d.problem) return d;
  const grid = (side) => Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => wheelFlankAt(d, side, d.Ri + d.F * i / nu, -HYP_DED + (HYP_ADD + HYP_DED) * j / nv, d.backlash / 4 / d.r2)));
  return { left: grid(1), right: grid(-1) };
}

/** Solve the meshing equation for one wheel flank point: the wheel's turn phi2 at which it touches the pinion. */
export function contactAt(d, side, rho, eta, guess) {
  const { P, n } = wheelFlankAt(d, side, rho, eta);
  const f = (phi) => {
    const Q = rotZ(P, phi), N = rotZ(n, phi);
    const v2 = [-Q[1], Q[0], 0], w = cross(d.a1, sub(Q, d.A1));
    return N[0] * (-d.k * w[0] - v2[0]) + N[1] * (-d.k * w[1] - v2[1]) + N[2] * (-d.k * w[2] - v2[2]);
  };
  const start = guess ?? -Math.atan2(P[1], P[0]);
  let x = start, ok = false;
  for (let i = 0; i < 40; i++) {
    const v = f(x), h = 1e-6, g = (f(x + h) - f(x - h)) / (2 * h);
    if (!g) break;
    let step = v / g;
    if (Math.abs(step) > 0.2) step = 0.2 * Math.sign(step);
    x -= step;
    if (Math.abs(step) < 1e-12) { ok = true; break; }
  }
  if (!ok || Math.abs(x - start) > 1.6) {   // scan for the sign change nearest the start, then bisect
    ok = false;
    const w = 0.04;
    for (let i = 0; i < 40 && !ok; i++) for (const dir of [1, -1]) {
      let lo = start + dir * i * w, hi = start + dir * (i + 1) * w, a = f(lo);
      if (a * f(hi) > 0) continue;
      for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2, b = f(mid); if (a * b <= 0) hi = mid; else { lo = mid; a = b; } }
      x = (lo + hi) / 2; ok = true; break;
    }
    if (!ok) return null;
  }
  const Q = rotZ(P, x), N = rotZ(n, x);
  const back = d.k * x;   // the pinion has turned -k phi2: carry the point back by +k phi2
  const q = rotK(sub(Q, d.A1), d.a1, back), qn = rotK(N, d.a1, back);
  const u = dot(q, d.x1), v = dot(q, d.y1), z = dot(q, d.a1);
  return { phi: x, P: Q, N, f: f(x), z, r: Math.hypot(u, v), psi: Math.atan2(v, u), q: [u, v, z], n: [dot(qn, d.x1), dot(qn, d.y1), dot(qn, d.a1)] };
}

/** The pinion's face: the axial positions touched by the wheel's toe and heel at the pitch height. */
function pinionSpan(d) {
  const zs = [];
  for (const rho of [d.Ri, d.Ro]) for (const side of [1, -1]) { const c = contactAt(d, side, rho, 0); if (!c) return null; zs.push(c.z); }
  return [Math.min(...zs), Math.max(...zs)];
}

/** Closest approach to the pinion axis, at axial position z, of the wheel's cone at height eta (mean modules). */
function coneReach(d, eta, z) {
  const k = eta * d.mn / d.R2, sd = Math.sin(d.delta2), cd = Math.cos(d.delta2), A1a = dot(d.A1, d.a1);
  const at = (th) => {
    const g = [(sd + k * cd) * Math.cos(th), (sd + k * cd) * Math.sin(th), cd - k * sd];
    const den = dot(g, d.a1);
    if (!(den > 1e-9)) return Infinity;
    const rho = (z + A1a) / den;
    const q = sub([g[0] * rho, g[1] * rho, g[2] * rho], d.A1);
    return Math.hypot(dot(q, d.x1), dot(q, d.y1));
  };
  let best = 0, val = at(0);
  for (let i = -60; i <= 60; i++) { const v = at(i * 0.02); if (v < val) { val = v; best = i * 0.02; } }
  let lo = best - 0.02, hi = best + 0.02;
  for (let i = 0; i < 50; i++) { const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3; if (at(a) < at(b)) hi = b; else lo = a; }
  return Math.min(val, at((lo + hi) / 2));
}
/** { tip, root }: the pinion's blank radii at axial position z (from the apex of its pitch cone). */
export const pinionBlank = (d, z) => ({ tip: coneReach(d, -HYP_DED, z) - HYP_CLEAR * d.mn, root: coneReach(d, HYP_ADD, z) - HYP_CLEAR * d.mn });

/** The wheel flank point carried into the pinion's frame at the wheel's turn phi: [axial, radius, angle]. */
function inPinion(d, side, rho, eta, phi) {
  const q = rotK(sub(rotZ(wheelPoint(d, side, rho, eta), phi), d.A1), d.a1, d.k * phi);
  const u = dot(q, d.x1), v = dot(q, d.y1);
  return [dot(q, d.a1), Math.hypot(u, v), Math.atan2(v, u)];
}
/** Where one flank, at the wheel's turn phi, crosses the circle (z, r) about the pinion axis: Newton on (rho, eta) from `from`. */
function crossing(d, side, phi, z, r, from) {
  let { rho, eta } = from;
  const hr = 1e-6 * d.R2, he = 1e-6;
  for (let it = 0; it < 25; it++) {
    const c = inPinion(d, side, rho, eta, phi), ez = c[0] - z, er = c[1] - r;
    if (Math.abs(ez) < 1e-9 * d.R2 && Math.abs(er) < 1e-9 * d.R2) return { rho, eta, phi, psi: c[2] };
    const a = inPinion(d, side, rho + hr, eta, phi), b = inPinion(d, side, rho, eta + he, phi);
    const J11 = (a[0] - c[0]) / hr, J12 = (b[0] - c[0]) / he, J21 = (a[1] - c[1]) / hr, J22 = (b[1] - c[1]) / he, det = J11 * J22 - J12 * J21;
    if (!det) return null;
    let du = (ez * J22 - J12 * er) / det, dv = (J11 * er - ez * J21) / det;
    const cap = Math.max(1, Math.abs(du) / (0.2 * d.F), Math.abs(dv) / 0.6);
    du /= cap; dv /= cap;
    rho -= du; eta -= dv;
    if (!(Math.abs(eta) < 3 && rho > 0.5 * d.Ri && rho < 1.5 * d.Ro)) return null;
  }
  return null;
}

/**
 * How far one flank reaches round the circle (z, r) as the wheel turns: its extreme angle each way, with the wheel no higher than its tip.
 * An extreme inside the pass is the envelope (the meshing equation holds there); one at the tip is the tip corner's path (a fillet, or an
 * undercut where it goes past the envelope). `seed` = a crossing near the middle of the pass. Returns { hi, lo } or null.
 */
function sweptReach(d, side, z, r, seed, ref) {
  const step = TAU / d.N2 / 6, wrap = (a) => a - Math.round((a - ref) / TAU) * TAU;
  const first = crossing(d, side, seed.phi, z, r, seed);
  if (!first) return null;
  const list = [first];
  for (const dir of [1, -1]) {
    let prev = first, before = null;
    for (let i = 1; i <= 90; i++) {
      const guess = before ? { rho: 2 * prev.rho - before.rho, eta: 2 * prev.eta - before.eta } : prev;
      const got = crossing(d, side, seed.phi + dir * i * step, z, r, guess);
      if (!got) break;
      if (dir > 0) list.push(got); else list.unshift(got);
      if (got.eta > HYP_ADD + 0.4) break;
      before = prev; prev = got;
    }
  }
  const inside = (c) => c && c.eta <= HYP_ADD && c.eta > -HYP_DED - 0.4;
  const out = { seed: first };
  for (const [name, sign] of [['hi', 1], ['lo', -1]]) {
    const val = (c) => (inside(c) ? sign * wrap(c.psi) : -Infinity);
    let at = -1, best = -Infinity, interior = -Infinity;
    list.forEach((c, i) => { const v = val(c); if (v > best) { best = v; at = i; } });
    for (let i = 1; i + 1 < list.length; i++) { const v = val(list[i]); if (v > val(list[i - 1]) && v >= val(list[i + 1]) && inside(list[i - 1]) && inside(list[i + 1])) interior = Math.max(interior, v); }
    if (at < 0) { out[name] = null; continue; }
    // refine between the neighbours (ternary search; a place above the tip counts as not reached)
    let lo = (list[at - 1] || list[at]).phi, hi = (list[at + 1] || list[at]).phi, from = list[at];
    const f = (phi) => { const c = crossing(d, side, phi, z, r, from); return { c, v: val(c) }; };
    for (let k = 0; k < 28; k++) {
      const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3, A = f(m1), B = f(m2);
      if (A.v > best) best = A.v;
      if (B.v > best) best = B.v;
      const inA = A.v > -Infinity, inB = B.v > -Infinity;
      if (inA && inB) { if (A.v < B.v) lo = m1; else hi = m2; } else if (inA) hi = m2; else if (inB) lo = m1; else if (m1 > from.phi) hi = m1; else lo = m2;
    }
    out[name] = sign * best;
    out[name + 'Under'] = interior > -Infinity && best - interior > 0.05 * d.mn / r;
  }
  return out;
}

/**
 * The pinion flanks of one tooth space on a grid: nu steps along the axis, nv from root to tip. Returns { z[], root[], tip[], lo[i][j],
 * hi[i][j] (the angles about the pinion axis bounding the space, backlash not yet taken), undercut, tipWidth (least) }.
 */
export function pinionFlank(d, nu = 24, nv = 16) {
  const z = Array.from({ length: nu + 1 }, (_, i) => d.za + (d.zb - d.za) * i / nu);
  const blanks = z.map((x) => pinionBlank(d, x));
  const root = blanks.map((b) => b.root), tip = blanks.map((b) => b.tip);
  if (!root.every((r, i) => r > 0 && tip[i] > r)) return null;
  let undercut = false;
  const lo = [], hi = [];
  // a crossing near the pitch point of station i, walked there from the previous station
  const seeds = {};
  for (const s of [1, -1]) { const c = contactAt(d, s, d.R2, 0); if (!c) return null; seeds[s] = { rho: d.R2, eta: 0, phi: c.phi, z: c.z, r: c.r }; }
  const walkTo = (s, from, zz, r) => {
    let cur = from;
    const n = Math.max(1, Math.ceil(Math.hypot(zz - from.z, r - from.r) / (0.5 * d.mn)));
    for (let i = 1; i <= n; i++) {
      const got = crossing(d, s, from.phi, from.z + (zz - from.z) * i / n, from.r + (r - from.r) * i / n, cur);
      if (!got) return null;
      cur = got;
    }
    return { rho: cur.rho, eta: cur.eta, phi: from.phi, z: zz, r };
  };
  const mid = Math.round(nv / 2);
  for (let i = 0; i <= nu; i++) {
    const lr = new Array(nv + 1), hr = new Array(nv + 1);
    const rad = (j) => root[i] + (tip[i] - root[i]) * j / nv;
    // the turn that puts the contact near this station: from the toe / heel / middle contact
    const rho = d.Ri + d.F * i / nu;
    const at = {};
    for (const s of [1, -1]) {
      const c = contactAt(d, s, rho, 0);
      if (!c) return null;
      at[s] = walkTo(s, { rho, eta: 0, phi: c.phi, z: c.z, r: c.r }, z[i], rad(mid)) || walkTo(s, seeds[s], z[i], rad(mid));
      if (!at[s]) return null;
      seeds[s] = at[s];
    }
    const mids = {};
    for (const s of [1, -1]) { mids[s] = crossing(d, s, at[s].phi, z[i], rad(mid), at[s]); if (!mids[s]) return null; }
    const ref = (mids[1].psi + mids[-1].psi) / 2;
    for (const dir of [1, -1]) {
      const cur = { 1: at[1], [-1]: at[-1] };
      for (let j = dir > 0 ? mid : mid - 1; j >= 0 && j <= nv; j += dir) {
        let a = Infinity, b = -Infinity;
        for (const s of [1, -1]) {
          const start = walkTo(s, cur[s], z[i], rad(j));
          if (!start) continue;
          const got = sweptReach(d, s, z[i], rad(j), start, ref);
          if (!got) continue;
          cur[s] = start;
          if (got.lo !== null && got.lo < a) { a = got.lo; }
          if (got.hi !== null && got.hi > b) { b = got.hi; }
          if ((got.hiUnder || got.loUnder) && j > 0) undercut = true;
        }
        // below what the wheel reaches (the clearance at the root) the flank goes on radially
        if (!(b > a)) { if (j === mid) return null; a = lr[j - dir]; b = hr[j - dir]; }
        if (dir < 0) { a = Math.min(a, lr[j + 1]); b = Math.max(b, hr[j + 1]); }   // towards the root never narrower than just above
        lr[j] = a; hr[j] = b;
      }
    }
    lo.push(lr); hi.push(hr);
  }
  const pitch = TAU / d.N1;
  let tipWidth = Infinity;
  for (let i = 0; i <= nu; i++) tipWidth = Math.min(tipWidth, (pitch - (hi[i][nv] - lo[i][nv]) - d.backlash / 2 / d.r1) * tip[i]);
  return { nu, nv, z, root, tip, lo, hi, undercut, tipWidth };
}

const cubic = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
/** Catmull-Rom on a grid, with linear continuation at the edges. */
function sample(g, x, y) {
  const nx = g.length - 1, ny = g[0].length - 1;
  const i = Math.max(0, Math.min(nx - 1, Math.floor(x))), j = Math.max(0, Math.min(ny - 1, Math.floor(y))), tx = x - i, ty = y - j;
  const at = (a, b) => {
    if (a < 0) return 2 * at(0, b) - at(1, b);
    if (a > nx) return 2 * at(nx, b) - at(nx - 1, b);
    if (b < 0) return 2 * g[a][0] - g[a][1];
    if (b > ny) return 2 * g[a][ny] - g[a][ny - 1];
    return g[a][b];
  };
  const col = (a) => cubic(at(a, j - 1), at(a, j), at(a, j + 1), at(a, j + 2), ty);
  return cubic(col(i - 1), col(i), col(i + 1), col(i + 2), tx);
}

/**
 * The running check: both members at the pair's position, `steps` positions over one tooth pitch at the ratio; every wheel flank point
 * that lies within the pinion's teeth is measured to the pinion flank grids (square to the surface). Negative = the wheel cuts in.
 * `pinionLead` (rad) turns the pinion off its timing, for tests. Returns { min, max (of the least gap over the steps), points }.
 */
export function hypoidCheck(d, F, steps = 48, pinionLead = 0) {
  const nu = 24, nv = 10, pitch1 = TAU / d.N1, pitch2 = TAU / d.N2;
  const thin2 = d.backlash / 4 / d.r2, thin1 = d.backlash / 4 / d.r1;
  const pts = [];
  for (const side of [1, -1]) for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pts.push(wheelPoint(d, side, d.Ri + d.F * i / nu, -HYP_DED + (HYP_ADD + HYP_DED) * j / nv, thin2));
  const reach = Math.max(...F.tip) * 1.02, teeth = [];
  for (let k = 0; k < d.N2; k++) if (Math.abs(Math.atan2(Math.sin(k * pitch2), Math.cos(k * pitch2))) < 1.3) teeth.push(k);
  const dz = (d.zb - d.za) / F.nu;
  let min = Infinity, max = -Infinity, points = 0;
  for (let st = 0; st < steps; st++) {
    const phi2 = pitch2 * st / steps, phi1 = -d.k * phi2 + pinionLead;
    let low = Infinity;
    for (const k of teeth) for (const P of pts) {
      const Q = rotZ(P, phi2 + k * pitch2);
      const q = rotK(sub(Q, d.A1), d.a1, -phi1);
      const z = dot(q, d.a1);
      if (z < d.za || z > d.zb) continue;
      const u = dot(q, d.x1), v = dot(q, d.y1), r = Math.hypot(u, v);
      if (r > reach) continue;
      const x = (z - d.za) / dz, i = Math.min(F.nu - 1, Math.floor(x)), t = x - i;
      const root = F.root[i] + t * (F.root[i + 1] - F.root[i]), tip = F.tip[i] + t * (F.tip[i + 1] - F.tip[i]);
      if (r > tip || r < root) continue;
      const y = (r - root) / (tip - root) * F.nv;
      const lo = sample(F.lo, x, y) - thin1, hi = sample(F.hi, x, y) + thin1;
      const c = (lo + hi) / 2;
      let psi = Math.atan2(v, u);
      psi -= Math.round((psi - c) / pitch1) * pitch1;
      const onLo = psi - lo < hi - psi, g = onLo ? F.lo : F.hi;
      const ang = onLo ? psi - lo : hi - psi;
      // square to the surface psi(z, r)
      const dr = (sample(g, x, y + 0.5) - sample(g, x, y - 0.5)) / ((tip - root) / F.nv);
      const da = (sample(g, x + 0.5, y) - sample(g, x - 0.5, y)) / dz;
      const gap = ang * r / Math.sqrt(1 + (r * dr) ** 2 + (r * da) ** 2);
      points++;
      if (gap < low) low = gap;
    }
    if (low < min) min = low;
    if (low > max && low < Infinity) max = low;
  }
  return { min, max, points, steps };
}

const cache = new Map();
const keyOf = (p) => JSON.stringify([p.teeth, p.mate, p.module, p.width, p.offset ?? 0, p.spiral ?? 30, p.hand, p.below !== false, p.pressure, p.backlash || 0, p.bore || 0, p.bore2 || 0]);
/** Everything about one pair, worked out once: { d, flank, check } or { problem }. */
export function hypoidBuild(p) {
  const key = keyOf(p);
  if (cache.has(key)) return cache.get(key);
  const made = build(p);
  cache.set(key, made);
  if (cache.size > 12) cache.delete(cache.keys().next().value);
  return made;
}
function build(p) {
  const d = hypoidDims(p);
  if (d.problem) return { problem: d.problem };
  const flank = pinionFlank(d, 24, 16);
  if (!flank) return { problem: ['gear.err.hyp_open', {}] };
  if (!(flank.tipWidth >= HYP_LIMITS.tip * d.mn)) return { problem: ['gear.err.hyp_pointed', {}] };
  const most1 = 2 * (flank.root[0] - 0.4 * d.mn), most2 = 2 * (wheelRim(d).ri - 0.8 * d.mn);
  if (!((p.bore || 0) >= 0 && (p.bore || 0) < most1)) return { problem: ['gear.err.hyp_bore', { max: +most1.toFixed(2) }] };
  if (!((p.bore2 || 0) >= 0 && (p.bore2 || 0) < most2)) return { problem: ['gear.err.hyp_bore2', { max: +most2.toFixed(2) }] };
  return { d, flank, check: hypoidCheck(d, flank) };
}
export const hypoidProblem = (p) => hypoidBuild(p).problem || null;

/** The wheel's blank in the math frame: root cone at the toe (ri, zi) and heel (ro, zo), and the flat back at zBack. */
export function wheelRim(d) {
  const sd = Math.sin(d.delta2), cd = Math.cos(d.delta2);
  const at = (rho) => { const h = -HYP_DED * d.mn * rho / d.R2; return [rho * sd + h * cd, rho * cd - h * sd]; };
  const [ri, zi] = at(d.Ri), [ro, zo] = at(d.Ro);
  return { ri, zi, ro, zo, zBack: Math.max(zi, zo) + 2 * d.mn };
}

export function hypoidReadout(p) {
  const b = hypoidBuild(p);
  if (b.problem) return { problem: b.problem };
  const { d, flank, check } = b;
  return { ratio: d.ratio, offset: d.E, spiralPinion: d.b1 / DEG, spiralWheel: d.b2 / DEG, conePinion: d.delta1 / DEG, coneWheel: d.delta2 / DEG, meanPinion: d.R1, meanWheel: d.R2,
    outerPinion: 2 * Math.max(...flank.tip), outerWheel: 2 * (d.Ro * Math.sin(d.delta2) + HYP_ADD * d.mn * d.Ro / d.R2 * Math.cos(d.delta2)), gap: check.min, meanModule: d.mn, undercut: flank.undercut, tipWidth: flank.tipWidth };
}

/* ---- the bodies: one closed, outward triangle mesh each, straight from the flank grids ------------------------------------------------ */

function meshMaker() {
  const pos = [], tri = [], tags = [];
  return {
    pos, tri, tags,
    vert(p) { pos.push(p[0], p[1], p[2]); return pos.length / 3 - 1; },
    face(a, b, c, tag) { if (a !== b && b !== c && a !== c) { tri.push(a, b, c); tags.push(tag); } },
    quad(a, b, c, e, tag) { this.face(a, b, c, tag); this.face(a, c, e, tag); },
    done() {
      const P = Float64Array.from(pos), T = Uint32Array.from(tri);
      let vol = 0;
      for (let i = 0; i < T.length; i += 3) {
        const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
        vol += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) + P[a + 1] * (P[b + 2] * P[c] - P[b] * P[c + 2]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
      }
      vol /= 6;
      if (vol < 0) for (let i = 0; i < T.length; i += 3) { const t = T[i + 1]; T[i + 1] = T[i + 2]; T[i + 2] = t; }
      return { pos: P, tri: T, tags, volume: Math.abs(vol) };
    },
  };
}

/**
 * A toothed ring from rows of loops. `rows[i]` lists the teeth of station i, each { a: [root..tip], tip: [between], b: [tip..root], root: [land] }
 * (points). Returns per station the vertex ids, and the ring of root-level ids for the end face. Tags: flank, tip, root, toe / heel.
 */
function toothRing(mm, rows, endTag) {
  const ids = rows.map((teeth) => teeth.map((t) => ({ a: t.a.map((p) => mm.vert(p)), tip: t.tip.map((p) => mm.vert(p)), b: t.b.map((p) => mm.vert(p)), root: t.root.map((p) => mm.vert(p)) })));
  const loop = (st) => {
    const out = [], tag = [];
    for (const t of st) {
      const seq = [...t.a, ...t.tip, ...t.b, ...t.root];
      const na = t.a.length - 1, nt = t.tip.length + 1;
      seq.forEach((v, i) => { out.push(v); tag.push(i < na ? 'flank' : i < na + nt ? 'tip' : i < na + nt + na ? 'flank' : 'root'); });
    }
    return { out, tag };
  };
  const loops = ids.map(loop);
  for (let i = 0; i + 1 < loops.length; i++) {
    const A = loops[i].out, B = loops[i + 1].out, n = A.length;
    for (let j = 0; j < n; j++) { const k = (j + 1) % n; mm.quad(A[j], A[k], B[k], B[j], loops[i].tag[j]); }
  }
  const caps = (st, flip) => {
    const f = (a, b, c) => (flip ? mm.face(a, c, b, endTag) : mm.face(a, b, c, endTag));
    for (const t of st) {
      const n = t.a.length, A = t.a, B = [...t.b].reverse();   // both root to tip
      for (let j = 0; j + 2 < n; j++) { f(A[j], B[j], B[j + 1]); f(A[j], B[j + 1], A[j + 1]); }
      // the top rung with the tip's inner points: a fan from the rung below
      const top = [A[n - 1], ...t.tip, B[n - 1]];
      for (let j = 0; j + 1 < top.length; j++) f(A[n - 2], top[j + 1], top[j]);
      f(A[n - 2], B[n - 2], B[n - 1]);
    }
  };
  // the cap runs against the direction the side quads left open at that end
  caps(ids[0], false); caps(ids[ids.length - 1], true);
  const ring = (st) => st.flatMap((t) => [t.a[0], t.b[t.b.length - 1], ...t.root]);
  return { first: ring(ids[0]), last: ring(ids[ids.length - 1]) };
}

/** Close an end: the root ring to the bore circle (or a centre point). `cuts(j)` splits the bore arc under outer edge j. Returns the bore ring's ids. */
function disc(mm, outer, z, rb, flip, tag, cuts = () => 1) {
  const n = outer.length;
  const f = (a, b, c) => (flip ? mm.face(a, c, b, tag) : mm.face(a, b, c, tag));
  if (!(rb > 0)) { const c = mm.vert([0, 0, z]); for (let j = 0; j < n; j++) f(c, outer[(j + 1) % n], outer[j]); return null; }
  const ang = outer.map((v) => Math.atan2(mm.pos[v * 3 + 1], mm.pos[v * 3]));
  const at = (a) => mm.vert([rb * Math.cos(a), rb * Math.sin(a), z]);
  const inner = ang.map(at);
  const all = [];
  for (let j = 0; j < n; j++) {
    const k = (j + 1) % n, m = cuts(j), span = ang[k] - ang[j] - TAU * Math.round((ang[k] - ang[j]) / TAU);
    const arc = [inner[j], ...Array.from({ length: m - 1 }, (_, i) => at(ang[j] + span * (i + 1) / m)), inner[k]];
    f(arc[0], outer[k], outer[j]);
    for (let i = 0; i < m; i++) f(arc[i], arc[i + 1], outer[k]);
    all.push(...arc.slice(0, m));
  }
  return all;
}

/** The pinion in its own frame: axis z, its toe face on z = 0. */
export function pinionMesh(b) {
  const { d, flank: F } = b, pitch = TAU / d.N1, thin = d.backlash / 4 / d.r1;
  const rows = F.z.map((zz, i) => {
    const z = zz - d.za, rr = F.root[i], rt = F.tip[i], radius = (j) => rr + (rt - rr) * j / F.nv;
    const at = (r, th) => [r * Math.cos(th), r * Math.sin(th), z];
    return Array.from({ length: d.N1 }, (_, k) => {
      // tooth k: between the space k's upper flank and the space (k + 1)'s lower flank
      const from = F.hi[i].map((v) => v + thin + k * pitch), to = F.lo[i].map((v) => v - thin + (k + 1) * pitch);
      const a = from.map((th, j) => at(radius(j), th)), bb = to.map((th, j) => at(radius(j), th)).reverse();
      const t0 = from[F.nv], t1 = to[F.nv], r0 = to[0], r1 = F.hi[i][0] + thin + (k + 1) * pitch;
      const tip = [1, 2].map((q) => at(rt, t0 + (t1 - t0) * q / 3));
      const root = [1, 2, 3].map((q) => at(rr, r0 + (r1 - r0) * q / 4));
      return { a, tip, b: bb, root };
    });
  });
  const mm = meshMaker();
  const ring = toothRing(mm, rows, 'end');
  const L = d.zb - d.za, rb = d.bore / 2;
  // each tooth's ring starts with the long chord under it (a, then b): its bore arc is split so the hole stays round
  const cuts = (j) => (j % 5 === 0 ? 4 : 1);
  const i0 = disc(mm, ring.first, 0, rb, false, 'start', cuts), i1 = disc(mm, ring.last, L, rb, true, 'end', cuts);
  if (rb > 0) for (let j = 0; j < i0.length; j++) { const k = (j + 1) % i0.length; mm.quad(i0[k], i0[j], i1[j], i1[k], 'bore'); }
  return mm.done();
}

/** The wheel in its own frame: axis z, the flat back on z = 0, the teeth upwards (the math frame turned half round its x axis). */
export function wheelMesh(b) {
  const { d } = b, rim = wheelRim(d), pitch = TAU / d.N2, thin = d.backlash / 4 / d.r2, nu = 20, nv = 10;
  const local = (p) => [p[0], -p[1], rim.zBack - p[2]];
  const rows = Array.from({ length: nu + 1 }, (_, i) => {
    const rho = d.Ri + d.F * i / nu;
    const eta = (j) => -HYP_DED + (HYP_ADD + HYP_DED) * j / nv;
    const sd = Math.sin(d.delta2), cd = Math.cos(d.delta2);
    const cone = (e, th) => { const h = e * d.mn * rho / d.R2, q = rho * sd + h * cd; return [q * Math.cos(th), q * Math.sin(th), rho * cd - h * sd]; };
    const az = (p) => Math.atan2(p[1], p[0]), mid = d.thetaT(rho);
    const near = (th) => th - Math.round((th - mid) / TAU) * TAU;
    return Array.from({ length: d.N2 }, (_, k) => {
      const lowP = Array.from({ length: nv + 1 }, (_, j) => wheelPoint(d, -1, rho, eta(j), thin));
      const upP = Array.from({ length: nv + 1 }, (_, j) => wheelPoint(d, 1, rho, eta(j), thin));
      const t0 = near(az(lowP[nv])), t1 = near(az(upP[nv])), r0 = near(az(upP[0])), r1 = near(az(lowP[0])) + pitch;
      const turn = (p) => local(rotZ(p, k * pitch));
      return {
        a: lowP.map(turn),
        tip: [1, 2].map((q) => turn(cone(HYP_ADD, t0 + (t1 - t0) * q / 3))),
        b: upP.map(turn).reverse(),
        root: [1, 2, 3].map((q) => turn(cone(-HYP_DED, r0 + (r1 - r0) * q / 4))),
      };
    });
  });
  const mm = meshMaker();
  const ring = toothRing(mm, rows, 'end');
  const rb = d.bore2 / 2;
  const toeZ = rim.zBack - rim.zi;
  // the flat front inside the toe
  const front = disc(mm, ring.first, toeZ, rb, false, 'front');
  // the heel: straight down to the back, then the back face
  const low = ring.last.map((v) => mm.vert([mm.pos[v * 3], mm.pos[v * 3 + 1], 0]));
  for (let j = 0; j < low.length; j++) { const k = (j + 1) % low.length; mm.quad(ring.last[j], ring.last[k], low[k], low[j], 'outer'); }
  const back = disc(mm, low, 0, rb, true, 'start');
  if (rb > 0) {
    // the bore: the two rings have different angles (toe and heel), so they are zipped by angle
    const ang = (v) => { const a = Math.atan2(mm.pos[v * 3 + 1], mm.pos[v * 3]); return a < 0 ? a + TAU : a; };
    const sorted = (ids) => { let s = 0; ids.forEach((v, i) => { if (ang(v) < ang(ids[s])) s = i; }); return [...ids.slice(s), ...ids.slice(0, s)]; };
    zip(mm, sorted(front), sorted(back), ang);
  }
  return mm.done();
}

/** Join two rings round the z axis (different vertex angles) into a tube. `top` and `bot` are in one angular order. */
function zip(mm, top, bot, ang) {
  const na = top.length, nb = bot.length;
  // the direction the ring runs: read from its first steps
  const step = ((ang(top[1]) - ang(top[0]) + TAU) % TAU) < Math.PI ? 1 : -1;
  const T = step > 0 ? top : [top[0], ...top.slice(1).reverse()], B = step > 0 ? bot : [bot[0], ...bot.slice(1).reverse()];
  const at = (ring, i) => (i < ring.length ? ang(ring[i]) : ang(ring[0]) + TAU);
  let i = 0, j = 0;
  while (i < na || j < nb) {
    const adv = i < na && (j >= nb || at(T, i + 1) <= at(B, j + 1));
    if (adv) { mm.face(T[i % na], T[(i + 1) % na], B[j % nb], 'bore'); i++; }
    else { mm.face(B[(j + 1) % nb], B[j % nb], T[i % na], 'bore'); j++; }
  }
}

/** The pinion's own frame (pinionMesh) placed in the wheel's own frame (wheelMesh): column-major 4x4. */
export function hypoidMatrix(d) {
  const rim = wheelRim(d);
  const v = (a) => [a[0], -a[1], -a[2]];
  const o = [d.A1[0] + d.za * d.a1[0], d.A1[1] + d.za * d.a1[1], d.A1[2] + d.za * d.a1[2]];
  return [...v(d.x1), 0, ...v(d.y1), 0, ...v(d.a1), 0, o[0], -o[1], rim.zBack - o[2], 1];
}
