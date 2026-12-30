/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pulley-mesh.js — 0.15 MW.774: the Printed hardware pulley's solid, in the hardware feature's own frame (z up from the plane, the axis on the
 * plane's point). One turned section for the wheel with its groove, discs for the thrust collars and the hub, then the bore (or the bearing pocket
 * from the top with its stop lip) and the set screw cut out. Sizes are checked before (pulley.js pulleyProblem).
 */
import { pulleyGeometry, toothGroove, driveFacts, matePulley, pulleyTurnOf } from './pulley.js';
import { splineStar } from './gear-math.js';   // 0.16 MW.1116: one star for gears and pulleys

/** The groove's +u side from the middle of its floor out to the rim, as [u, v] points (T: toothGroove's numbers); arcs follow `res` per full turn. */
export function grooveSide(f, T, res) {
  const side = [[0, T.floor]];
  if (f.toothForm === 'curved') {   // 0.16 MW.1130: the three arcs, each with at least 4 points (the small rounding too), ending exactly on the rim
    for (const A of T.arcs) {
      const sweep = Math.abs(A.a1 - A.a0), n = Math.max(4, Math.ceil(res * sweep / (2 * Math.PI)));
      for (let i = 1; i <= n; i++) { const a = A.a0 + (A.a1 - A.a0) * i / n; side.push([A.cx + A.r * Math.cos(a), A.cy + A.r * Math.sin(a)]); }
    }
    side[side.length - 1] = [T.u, T.v];
    return side;
  }
  if (f.toothForm === 'flat') side.push([f.grooveBottomW / 2 + f.toothFit, T.floor], [T.u, T.v]);
  else {
    const top = T.u < T.r - 1e-12 || T.v < T.cv ? Math.asin(Math.max(-1, Math.min(1, (T.v - T.cv) / T.r))) : 0;   // the arc's last angle: its widest, or the rim
    const sweep = top + Math.PI / 2, n = Math.max(4, Math.ceil(res * sweep / (2 * Math.PI)));
    for (let i = 1; i <= n; i++) { const a = -Math.PI / 2 + sweep * i / n; side.push([T.r * Math.cos(a), T.cv + T.r * Math.sin(a)]); }
    if (T.v > T.cv + 1e-9) side.push([T.u, T.v]);
  }
  return side;
}

/**
 * MW.35: the toothed wheel's outline (counter-clockwise, about the axis): beltTeeth grooves, the first on +x, each with a point in the middle of its
 * floor, and the rim between them with a point in the middle of every land (so the outside diameter is measured across two teeth). Arcs follow `res`
 * segments per full turn.
 */
export function pulleyOutline(f, res = 64) {
  const g = pulleyGeometry(f), R = g.R, N = f.beltTeeth, T = g.teethGroove;
  const even = (sweep) => 2 * Math.max(2, Math.ceil(res * sweep / (4 * Math.PI)));
  const side = grooveSide(f, T, res);
  const groove = [...side.slice(1).reverse().map(([u, v]) => [-u, v]), ...side];
  const land = 2 * Math.PI / N - 2 * T.beta, m = even(land), pts = [];
  for (let k = 0; k < N; k++) {
    const th = 2 * Math.PI * k / N, c = Math.cos(th), s = Math.sin(th);
    for (const [u, v] of groove) pts.push([v * c - u * s, v * s + u * c]);
    for (let i = 1; i < m; i++) { const a = th + T.beta + land * i / m; pts.push([R * Math.cos(a), R * Math.sin(a)]); }
  }
  return pts.filter((p, i, l) => i === 0 || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 1e-9);
}

/** The wheel's half section as [radius, height] points, counter-clockwise, the groove in its rim. */
export function pulleySection(f, res = 64) {
  const g = pulleyGeometry(f), R = g.R, zc = g.zc;
  const pts = [[0, g.z0], [R, g.z0]];
  if (f.groove === 'round') {
    const r = f.ropeD / 2, rc = g.bottomR + r, n = 2 * Math.max(16, Math.round(res / 4));   // even: a point lands on the groove's bottom
    pts.push([R, zc - r]);
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 - Math.PI * i / n; pts.push([rc + r * Math.cos(a), zc + r * Math.sin(a)]); }
    pts.push([R, zc + r]);
  } else pts.push([R, zc - f.vTop / 2], [g.bottomR, zc - Math.max(0, g.botW) / 2], [g.bottomR, zc + Math.max(0, g.botW) / 2], [R, zc + f.vTop / 2]);
  pts.push([R, g.zTop], [0, g.zTop]);
  return pts.filter((p, i, l) => i === 0 || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 1e-9);
}

/**
 * MW.889: the belt round two toothed pulleys (the first on the axis, the second `C` along +x), counter-clockwise: arc round the first, the lower straight,
 * arc round the second, the upper straight. `p1`, `p2` are the pitch radii, `s` runs along the pitch line from the start of the first arc.
 */
export function beltPath(r1, r2, C) {
  const dr = r2 - r1, al = Math.asin(dr / C), S = Math.sqrt(C * C - dr * dr);
  const th1 = Math.PI / 2 + al, thb = -Math.PI / 2 - al, A1 = r1 * (Math.PI - 2 * al), A2 = r2 * (Math.PI + 2 * al);
  const segs = [{ kind: 'arc', c: [0, 0], r: r1, a0: th1, sweep: Math.PI - 2 * al, len: A1 }, { kind: 'line', len: S, a: thb }, { kind: 'arc', c: [C, 0], r: r2, a0: thb, sweep: Math.PI + 2 * al, len: A2 }, { kind: 'line', len: S, a: th1 }];
  const pt = (k, th) => (k === 0 ? [r1 * Math.cos(th), r1 * Math.sin(th)] : [C + r2 * Math.cos(th), r2 * Math.sin(th)]);
  segs[1].from = pt(0, thb + 2 * Math.PI); segs[3].from = pt(1, th1);
  const total = segs.reduce((a, q) => a + q.len, 0);
  let acc = 0; for (const q of segs) { q.s0 = acc; acc += q.len; }
  /** [x, y, tx, ty, nx, ny, kind (0 first arc, 1 second arc, 2 straight)] at length s (n = the way out, away from the loop's inside). */
  const at = (s) => {
    s = ((s % total) + total) % total;
    const q = segs.find((g) => s < g.s0 + g.len + 1e-12) || segs[3], d = s - q.s0;
    if (q.kind === 'arc') { const th = q.a0 + d / q.r, c = Math.cos(th), sn = Math.sin(th); return [q.c[0] + q.r * c, q.c[1] + q.r * sn, -sn, c, c, sn, q === segs[0] ? 0 : 1, th]; }
    const tx = Math.cos(q.a + Math.PI / 2), ty = Math.sin(q.a + Math.PI / 2), u = d;   // the straight's direction is perpendicular to its outward normal
    return [q.from[0] + u * tx, q.from[1] + u * ty, tx, ty, ty, -tx, 2, NaN];
  };
  return { segs, total, at, th1, thb, al, S };
}

export function pulleySolid(f, { M, T, res, E, poly, up, circle, union, screws }) {
  const first = pulleyOne(f, { M, T, res, E, poly, up, circle, union, screws });
  if (!(f.drive === true && f.groove === 'teeth')) return first;
  return driveSolid(f, first, { M, T, res, E, poly, up, circle, union, screws });
}

function driveSolid(f, first, ctx) {
  const { M, T, res, poly, up, union } = ctx;
  const fa = driveFacts(f), g = pulleyGeometry(f), C = fa.centre, p = f.beltPitch;
  const r1 = f.beltTeeth * p / (2 * Math.PI), r2 = f.mateTeeth * p / (2 * Math.PI), path = beltPath(r1, r2, C), B = f.beltT;
  // where the belt's teeth fall: on the first wheel's grooves (the first on +x); the second wheel is turned to meet them
  const th0 = path.th1, m0 = Math.ceil(th0 * f.beltTeeth / (2 * Math.PI) - 1e-9), s0 = r1 * (2 * Math.PI * m0 / f.beltTeeth - th0);
  let psi = 0;
  if (fa.toothed) {
    const s2 = path.segs[2].s0, k = Math.ceil((s2 - s0) / p + 1e-6), q = path.at(s0 + k * p), th = q[7], step = 2 * Math.PI / f.mateTeeth;
    psi = th - step * Math.floor(th / step);
  }
  const second = T(T(pulleyOne(matePulley(f), ctx).rotate([0, 0, psi * 180 / Math.PI])).translate([C, 0, 0]));
  // the band: its inside face on the pitch line, B thick; polygons follow `res` segments per full turn
  const loop = (off) => {
    const pts = [], seg = (q) => Math.max(4, Math.ceil(res * q.sweep / (2 * Math.PI)));
    for (const q of path.segs) {
      if (q.kind === 'arc') { const n = seg(q); for (let i = 0; i <= n; i++) { const a = q.a0 + q.sweep * i / n; pts.push([q.c[0] + (q.r + off) * Math.cos(a), q.c[1] + (q.r + off) * Math.sin(a)]); } }
    }
    return pts;   // arcs in order; each straight is the chord from one arc's end to the next arc's start
  };
  const band = T(poly([loop(B)]).subtract(poly([loop(0)])));
  const parts = [band];
  if (fa.toothed) {
    const T0 = toothGroove({ ...f, toothFit: 0 }), side = grooveSide({ ...f, toothFit: 0 }, T0, res), last = side[side.length - 1], top = r1 + 0.3 * B;
    const tooth = [...side.slice(1).reverse().map(([u, v]) => [-u, v - r1]), ...side.map(([u, v]) => [u, v - r1]), [last[0], top - r1], [-last[0], top - r1]];
    const polys = [];
    for (let k = 0; k < fa.n; k++) {
      const q = path.at(s0 + k * p);
      const o = tooth.map(([u, w]) => [q[0] + u * q[2] + w * q[4], q[1] + u * q[3] + w * q[5]]);
      polys.push(o.reduce((a, c, i) => a + (c[0] * o[(i + 1) % o.length][1] - o[(i + 1) % o.length][0] * c[1]), 0) < 0 ? o.reverse() : o);   // counter-clockwise
    }
    parts.push(T(poly(polys)));
  }
  const cs = parts.length === 1 ? parts[0] : T(M.CrossSection.union(parts));
  const belt = up(cs, f.width - 2 * f.toothFit, g.z0 + f.toothFit);   // a little narrower than the wheel (by the fit each side), so it clears the flanges
  return T(M.Manifold.union([first, second, belt]));
}

function pulleyOne(f, { M, T, res, E, poly, up, circle, union, screws }) {
  const g = pulleyGeometry(f, screws);
  const cyl = (r, h, z) => up(poly([circle(r)]), h, z);
  // MW.35: the toothed wheel is its outline pushed along the axis; the others are turned
  // A toothed wheel's flanges are wider than it, so the overlap that joins them is inside the flange: the wheel reaches E into each, the flange is exact.
  const teeth = f.groove === 'teeth', lowE = teeth && f.collar === 'both' ? E : 0, topE = teeth && f.collar !== 'none' ? E : 0, joinE = teeth ? 0 : E;
  const list = [teeth ? up(poly([pulleyOutline(f, res)]), f.width + lowE + topE, g.z0 - lowE) : T(poly([pulleySection(f, res)]).revolve(res))];
  if (f.collar === 'both') list.push(cyl(f.collarD / 2, f.collarH + joinE, 0));
  if (f.collar !== 'none') list.push(cyl(f.collarD / 2, f.collarH + joinE, g.zTop - joinE));
  if (g.hub > 0) list.push(cyl(f.hubOd / 2, g.hub + E, g.zTop - E));
  const cutters = [];
  if (f.centre === 'bearing') {
    cutters.push(cyl(g.seatR, f.seatW + E, g.height - f.seatW));
    cutters.push(cyl(g.lipHoleR, g.height + 2 * E, -E));
  } else {
    const h = g.height + 2 * E, bR = g.bR;
    const turn = pulleyTurnOf(f), turned = (m) => (turn ? T(m.rotate([0, 0, turn])) : m);   // 0.16 MW.1219: the hole and the set screw turn together; the wheel does not
    if (f.shaft === 'round') cutters.push(cyl(bR, h, -E));
    else if (f.shaft === 'spline') cutters.push(up(poly([splineStar({ bore: f.bore, boreClear: f.clearance, splines: f.splines, splineRoot: f.splineRoot, boreTurn: turn }).map((q) => [q[0], q[1]])]), h, -E));   // 0.16 MW.1116
    else if (f.shaft === 'hex') cutters.push(turned(up(poly([Array.from({ length: 6 }, (_, k) => [bR * Math.cos(Math.PI / 6 + k * Math.PI / 3), bR * Math.sin(Math.PI / 6 + k * Math.PI / 3)])]), h, -E)));
    else {
      const half = T(M.CrossSection.square([2 * bR + 2, 2 * bR + 2], true).translate([-f.bore / 2 + f.flat - (bR + 1), 0]));   // the flat, on the +x side
      cutters.push(turned(up(T(poly([circle(bR)]).intersect(half)), h, -E)));
    }
    if (f.setScrew !== 'none') cutters.push(T(turned(T(T(poly([circle(g.setD / 2)]).extrude(f.hubOd / 2 + 1)).rotate([0, 90, 0]))).translate([0, 0, g.zTop + f.setH])));
  }
  return T(union(list).subtract(union(cutters)));
}
