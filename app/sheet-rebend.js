/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-rebend.js — 0.15 MW.896 (DOM-free): give one bend of a thin solid a new inside radius, in the solid itself.
 *
 * A bend is two flat walls F and H of thickness th that turn through the angle theta about an axis e. Seen along e it is a corner:
 * the outer sharp corner Co and the inner one Ci (the planes of the two outer faces meet in Co, those of the two inner faces in Ci;
 * Ci = Co + th/(1 + cos theta)·(towards the metal)). A bend of inside radius r is that corner with the inner wedge (between the
 * inner planes and the arc of radius r, tangent to both) filled and the outer wedge (arc of radius r + th about the same centre)
 * cut away; the tangent lines lie (r + th)·tan(theta/2) along each wall from Co.
 * So going from r0 to r1 is four prism tools over the bend's extent (each lapping a hair into the metal so the pieces join):
 *   1 add the outer wedge of r0 + th   (the old outer round is filled to a sharp corner)   [only when r0 > 0]
 *   2 cut the inner wedge of r0        (the old inner round is cut away to a sharp corner)  [only when r0 > 0]
 *   3 add the inner wedge of r1
 *   4 cut the outer wedge of r1 + th
 * The planes the tools leave in view carry the names of the wall faces (and of the end faces), so a wall stays one named face;
 * the two new round faces are named from the two walls (stable when other bends are added).
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { t } from './i18n.js';

const DEG = Math.PI / 180;
export const BEND_MIN = 5 * DEG, BEND_MAX = 175 * DEG;

/** How far along a wall, from the outer corner, a bend of inside radius r puts its tangent line. */
export const reachOf = (th, theta, r) => (r + th) * Math.tan(theta / 2);
/** The largest inside radius whose tangent line still lies within X of the outer corner. */
export const maxRadius = (th, theta, X) => X / Math.tan(theta / 2) - th;
/** The area between the corner and the arc of radius R (the wedge) for a bend of angle theta. */
export const wedgeArea = (R, theta) => R * R * (Math.tan(theta / 2) - theta / 2);

/**
 * d = { C (the corner on the face fi side), nF, nH (unit, outward from the solid at the two faces), dF, dH (unit, along each wall away from the corner),
 *       e (unit, the bend's axis), th, theta, aInner (the faces fi and hi are the inner ones) }
 * → the two corners and the normals that point into the air at the inner and outer planes.
 */
export function frameOf(d) {
  const c = V.dot(d.nF, d.nH), k = d.th / (1 + c);
  const Cb = V.sub(d.C, V.mul(V.add(d.nF, d.nH), k));
  const inner = d.aInner ? d.C : Cb, outer = d.aInner ? Cb : d.C;
  const s = d.aInner ? 1 : -1;
  return { Ci: inner, Co: outer, naF: V.mul(d.nF, s), naH: V.mul(d.nH, s), noF: V.mul(d.nF, -s), noH: V.mul(d.nH, -s), c };
}

/** The wall reach of a wall from Co: its farthest vertex along dir. */
export const wallReach = (fr, verts, dir) => Math.max(...verts.map((p) => V.dot(V.sub(p, fr.Co), dir)));

/** Why a bend cannot be given the radius r1: { key, p } for the words, or null. */
export function refusal(d, fr, r1, names, XF, XH) {
  if (!(d.theta >= BEND_MIN && d.theta <= BEND_MAX)) return { key: 'sheet.rebend.err.angle', p: { a: +(d.theta / DEG).toFixed(2) } };
  const x = reachOf(d.th, d.theta, r1), tol = 1e-6 * Math.max(1, x);
  for (const [X, wall] of [[XF, names.F], [XH, names.H]]) {
    if (x > X + tol) return { key: 'sheet.rebend.err.reach', p: { wall, r: +Math.max(0, maxRadius(d.th, d.theta, X)).toFixed(4), x: +r1.toFixed(4) } };
  }
  return null;
}

const area2 = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
const ccw = (p) => (area2(p) < 0 ? [...p].reverse() : p);

/** A prism: the 3D polygon pts (all in the plane square to e) extruded along e from abs. position s0 to s1 (positions: dot(p, e)). */
function prism(ctx, d, pts, s0, s1) {
  const X = d.dF, Y = V.cross(d.e, d.dF), Z = V.cross(X, Y), A = d.C, a0 = V.dot(A, d.e);
  const poly = ccw(pts.map((p) => { const q = V.sub(p, A); return [V.dot(q, X), V.dot(q, Y)]; }));
  const cs = ctx.T(new ctx.M.CrossSection([poly], 'Positive'));
  const same = V.dot(Z, d.e) > 0, lo = s0 - a0, hi = s1 - a0;
  const origin = V.add(A, V.mul(d.e, same ? lo : hi));
  return ctx.T(ctx.T(cs.extrude(hi - lo)).transform(V.basisMatrix(X, Y, Z, origin)));
}

const arcPoints = (Cc, R, na, nb, theta, n, sg) => {
  const out = [], sn = Math.sin(theta);
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    out.push(V.add(Cc, V.mul(V.add(V.mul(na, Math.sin((1 - s) * theta)), V.mul(nb, Math.sin(s * theta))), sg * R / sn)));
  }
  return out;
};

/**
 * The tools that turn the bend from r0 into r1 (r0 = 0: a sharp corner). nm: names { Fin, Fout, Hin, Hout, capLo, capHi (or null), arcIn, arcOut }.
 * ext = [s0, s1]: the bend's extent along e (positions). → [{ m, op, surfs }] in the order to apply.
 */
export function rebendTools(ctx, d, fr, r0, r1, nm, ext, res = 64) {
  const th = d.th, theta = d.theta, h = 1e-3 * Math.max(1, th), lap = 0.25 * th;
  const n = Math.max(6, Math.ceil(theta / (2 * Math.PI) * Math.max(8, res)));
  const { Ci, Co, naF, naH, noF, noH, c } = fr, k = 1 / (1 + c);
  const tools = [];
  const center = (r) => V.add(Ci, V.mul(V.add(naF, naH), r * k));
  const innerPts = (r) => { const Cc = center(r), tl = r * Math.tan(theta / 2); return { T1: V.add(Ci, V.mul(d.dF, tl)), T2: V.add(Ci, V.mul(d.dH, tl)), arc: arcPoints(Cc, r, naF, naH, theta, n, -1), Cc }; };
  const outerPts = (R, rr) => { const Cc = center(R - th), tl = R * Math.tan(theta / 2); return { T1: V.add(Co, V.mul(d.dF, tl)), T2: V.add(Co, V.mul(d.dH, tl)), arc: arcPoints(Cc, rr, noF, noH, theta, n, 1), Cc }; };
  const planes = [
    ...(nm.Fin ? [MF.plane(nm.Fin, naF, Ci)] : []), ...(nm.Hin ? [MF.plane(nm.Hin, naH, Ci)] : []),
    ...(nm.Fout ? [MF.plane(nm.Fout, noF, Co)] : []), ...(nm.Hout ? [MF.plane(nm.Hout, noH, Co)] : []),
    ...(nm.capLo ? [MF.plane(nm.capLo, d.e, V.add(d.C, V.mul(d.e, ext[0] - V.dot(d.C, d.e))))] : []),
    ...(nm.capHi ? [MF.plane(nm.capHi, d.e, V.add(d.C, V.mul(d.e, ext[1] - V.dot(d.C, d.e))))] : []),
  ];
  const push = (pts, op, extra = []) => tools.push({ m: prism(ctx, d, pts, ext[0], ext[1]), op, surfs: [...planes, ...extra] });
  if (r0 > 1e-9) {
    const R0 = r0 + th, o = outerPts(R0, R0 - lap);   // the arc lapped into the metal
    push([Co, o.T1, ...o.arc, o.T2], 'add');
    const i = innerPts(r0);
    push([V.add(Ci, V.mul(V.add(naF, naH), h)), V.add(i.T1, V.mul(naF, h)), i.T1, i.T2, V.add(i.T2, V.mul(naH, h))], 'cut');
  }
  const i1 = innerPts(r1);
  push([V.sub(Ci, V.mul(V.add(naF, naH), h)), V.sub(i1.T1, V.mul(naF, h)), i1.T1, ...i1.arc, i1.T2, V.sub(i1.T2, V.mul(naH, h))], 'add',
    [MF.cylinder(nm.arcIn, i1.Cc, d.e, r1)]);
  const R1 = r1 + th, o1 = outerPts(R1, R1);
  push([V.add(Co, V.mul(V.add(noF, noH), h)), V.add(o1.T1, V.mul(noF, h)), o1.T1, ...o1.arc, o1.T2, V.add(o1.T2, V.mul(noH, h))], 'cut',
    [MF.cylinder(nm.arcOut, o1.Cc, d.e, R1)]);
  return tools;
}

/** Apply the tools to ctx.body (each made an original with its surfaces, so its faces are named). */
export function applyTools(ctx, tools, fid) {
  for (const tl of tools) {
    const m = ctx.T(tl.m.asOriginal());
    ctx.toolSurfs.set(m.originalID(), tl.surfs);
    ctx.origin.set(m.originalID(), fid);
    const next = ctx.T(tl.op === 'add' ? ctx.body.add(m) : ctx.body.subtract(m));
    if (next.status() !== 'NoError' || next.isEmpty()) return false;
    ctx.body = next;
  }
  return true;
}

/**
 * Is the metal near the bend what a bend of radius r0 should hold (no hole, cut-out or other bend within the reach Xz of the corner)?
 * Compared as volume over the bend's extent. → true when it is.
 */
export function zoneIsClean(ctx, d, fr, r0, Xz, ext) {
  const { Co, noF, noH } = fr, th = d.th, Ci = fr.Ci;
  const P1 = V.add(Co, V.mul(d.dF, Xz)), P2 = V.sub(P1, V.mul(noF, th)), P5 = V.add(Co, V.mul(d.dH, Xz)), P4 = V.sub(P5, V.mul(noH, th));
  // the old inner round lies outside the sharp corner (in the air side of it): the zone takes in the triangle that holds it (the rest of the triangle is air)
  const tl = r0 * Math.tan(d.theta / 2);
  const pts = r0 > 1e-9 ? [Co, P1, P2, V.add(Ci, V.mul(d.dF, tl)), V.add(Ci, V.mul(d.dH, tl)), P4, P5] : [Co, P1, P2, Ci, P4, P5];
  const X = d.dF, Y = V.cross(d.e, d.dF);
  const flat = [Co, P1, P2, Ci, P4, P5].map((p) => { const q = V.sub(p, Co); return [V.dot(q, X), V.dot(q, Y)]; });
  let A = Math.abs(area2(flat));
  if (r0 > 1e-9) A += wedgeArea(r0, d.theta) - wedgeArea(r0 + th, d.theta);
  const width = ext[1] - ext[0];
  const zone = prism(ctx, d, pts, ext[0], ext[1]);
  const got = ctx.T(ctx.body.intersect(zone)).volume();
  return Math.abs(got - A * width) <= 6e-3 * A * width + 1e-9;
}

/** The new name of a bend's round faces, from the two wall names (sorted, so adding a bend elsewhere never renames them). */
export const roundNames = (fid, a, b) => {
  const [x, y] = [a, b].sort();
  return { arcIn: `${fid}.rb:${x}~${y}.i`, arcOut: `${fid}.rb:${x}~${y}.o` };   // i18n-ignore: face names (identifiers)
};

export const sayRefusal = (r) => t(r.key, r.p);
