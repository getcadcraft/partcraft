/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: face names are identifiers. */
/**
 * slotpeg-mesh.js — 0.16 MW.1591: the Slot peg's solid and its named faces (sizes and rules in slotpeg.js). Built lying as it prints: X = a (through the
 * board), Y = s (up the slot), Z = across the slot with the lowest point at 0. Added to a face it is turned so that X runs out of the face.
 */
import * as MF from './meshfaces.js';
import { slotPegGeometry, LAND } from './slotpeg.js';

const E = 1e-3;

/** lib: { M, T, res, along (a (y, z) section pushed along x, centred), union, poly, id } → { m, faces(at, dir), k, zc } */
export function slotPegSolid(f, lib) {
  const { M, T, res, along, union, poly } = lib, k = slotPegGeometry(f), add = f.op === 'add';
  const { rb, sc, hs, lw, out, tip, run, stem, F, catchAt, bar, bodyEnd, length } = k;
  const h = lw / 2 - 0.02, two = f.legs === 2, L = f.legL, legT = f.legT;
  const half = f.slotH / 2 + f.margin, wall = f.slotW / 2 + f.margin;   // the flange
  const flat = add || f.flatSide;
  // the lowest point of the front piece, under the slot's centre line
  const lowest = add ? rb : flat ? rb : Math.max(wall, f.front === 'peg' ? f.lipD / 2 : f.front === 'hook' ? f.width / 2 : 0);
  const zc = lowest;
  const planes = [], cyls = [];
  /** A polygon whichever way round it was written (the fill rule keeps only counterclockwise ones). */
  const ccw = (pts) => {
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const [a, b] = pts[i], [c, d] = pts[(i + 1) % pts.length]; area += a * d - c * b; }
    return poly([area < 0 ? [...pts].reverse() : pts]);
  };
  const plane = (n, o) => planes.push([n, o]);
  const px = (x) => plane([1, 0, 0], [x, 0, zc]), py = (y) => plane([0, 1, 0], [0, y, zc]), pz = (z) => plane([0, 0, 1], [0, 0, z]);

  /** A box, its six planes declared. */
  const box = (x0, x1, y0, y1, z0, z1) => {
    [x0, x1].forEach(px); [y0, y1].forEach(py); [z0, z1].forEach(pz);
    return T(T(M.Manifold.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
  };
  // the slot's round-ended section less the fit, in (y, z)
  const n = Math.max(4, Math.ceil(res / 2));
  // the two end arcs, joined by the straight sides (counterclockwise in (y, z))
  const ring = [];
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n; ring.push([sc + rb * Math.cos(a), zc + rb * Math.sin(a)]); }
  for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + Math.PI * i / n; ring.push([-sc + rb * Math.cos(a), zc + rb * Math.sin(a)]); }
  if (sc === 0) { ring.splice(n + 1, 1); ring.pop(); }
  const whole = ccw(ring);
  /** A rectangle of the side view (along the board x, up the slot s), its edges' planes declared where they can be faces. */
  const side_ = (x0, x1, s0, s1) => {
    [x0, x1].forEach(px);
    for (const s of [s0, s1]) if (Math.abs(s) < hs - 1e-9) py(s);
    return ccw([[x0, s0], [x1, s0], [x1, s1], [x0, s1]]);
  };
  /** The side view's parts joined, then cut to the slot's section in one go, so the round ends are one surface from the flange to the tip. */
  const slotShaped = (rects, x0, x1) => {
    const plan = rects.reduce((a, b) => T(a.add(b)));
    const tall = T(T(plan.extrude(2 * rb + 2)).translate([0, 0, zc - rb - 1]));
    return T(tall.intersect(T(along(whole, x1 - x0).translate([(x0 + x1) / 2, 0, 0]))));
  };
  for (const y of sc > 0 ? [sc, -sc] : [0]) cyls.push({ o: [0, y, zc], d: [1, 0, 0], r: rb });
  pz(zc - rb); pz(zc + rb);

  /** The catch (side +1 = top, -1 = bottom): its slope in (x, y) toward the tip, its two sides pushed in at 45 degrees as it rises, so it prints. */
  const catchAt_ = (side, inner) => {
    const y = (s) => side * s, x0 = catchAt, x1 = x0 + LAND, x2 = x1 + run;
    const prof = [[x0, y(inner)], [x0, y(tip)], [x1, y(tip)], [x2, y(out)], [x2, y(inner)]];
    const a = T(T(ccw(prof).extrude(2 * h)).translate([0, 0, zc - h]));
    // the bottom face rises 45 degrees from the leg's face (flat prints need nothing under it)
    const low = zc - h + (tip - out);
    const sec = [[y(inner), zc - h], [y(out), zc - h], [y(tip), low], [y(tip), zc + h], [y(inner), zc + h]];
    const b = T(along(ccw(sec), x2 - x0 + 2).translate([(x0 + x2) / 2, 0, 0]));
    px(x0); px(x2); py(y(tip)); py(y(out)); py(y(inner)); pz(zc - h); pz(zc + h);
    plane([tip - out, side * run, 0], [x1, y(tip), zc]);
    plane([0, side, -1], [x0, y(out), zc - h]);
    return T(a.intersect(b));
  };

  const list = [];
  if (!add) list.push(box(0, F, -half, half, flat ? zc - rb : zc - wall, zc + wall));
  const x0 = add ? -E : F - E, barEnd = length, legEnd = catchAt + L;
  const rects = [side_(x0, bodyEnd, -(f.slotH / 2), f.slotH / 2), side_(bodyEnd - E, legEnd + bar / 2, -stem, stem), side_(legEnd, barEnd, two ? -out : -stem, out)];
  for (const side of two ? [1, -1] : [1]) rects.push(side_(catchAt, legEnd + bar / 2, side > 0 ? out - legT : -out, side > 0 ? out : -(out - legT)));
  list.push(slotShaped(rects, x0, barEnd));
  for (const side of two ? [1, -1] : [1]) list.push(catchAt_(side, out - 0.05));
  if (!two) list.push(catchAt_(-1, stem - E));   // the fixed lip: the same catch, rooted in the stem

  // ---- the front piece, in front of x = 0
  if (!add && f.front === 'peg') {
    const th = f.pegTilt * Math.PI / 180, d = [-Math.cos(th), Math.sin(th), 0], o = [F / 2, 0, zc];
    const reach = F / 2 / Math.cos(th) + f.pegLen;   // from inside the flange to the lip
    const post = (r, t0, len) => {
      let c = T(T(M.Manifold.cylinder(len, r, r, res)).translate([0, 0, t0]));
      c = T(c.rotate([0, 90, 0]));                       // +z -> +x
      c = T(c.rotate([0, 0, 180 - f.pegTilt]));          // +x -> (-cos, +sin)
      return T(c.translate(o));
    };
    const at = (t) => [o[0] + d[0] * t, o[1] + d[1] * t, zc];
    let peg = union([post(f.pegD / 2, 0, reach + E), post(f.lipD / 2, reach, f.lipT)]);
    if (flat) { peg = T(peg.trimByPlane([0, 0, 1], zc - rb)); pz(zc - rb); }
    list.push(peg);
    cyls.push({ o, d, r: f.pegD / 2 }, { o, d, r: f.lipD / 2 });
    for (const t of [0, reach, reach + f.lipT, reach + E]) plane(d, at(t));
  } else if (!add && f.front === 'hook') {
    const x0 = -f.reach - f.arm, y0 = -f.arm / 2, z0 = flat ? Math.max(zc - f.width / 2, zc - rb) : zc - f.width / 2, z1 = zc + f.width / 2;
    list.push(box(x0, F / 2, y0, y0 + f.arm, z0, z1));
    list.push(box(x0, x0 + f.arm, y0 + f.arm - E, y0 + f.arm + f.tipH, z0, z1));
  }
  const m = union(list);

  /** A point of the lying piece in the frame the caller places: as it is, or (added to a face) X out of the face. */
  const toFrame = add ? ([x, y, z]) => [zc - z, y, x] : (p) => p;
  const turnDir = add ? ([x, y, z]) => [-z, y, x] : (d) => d;
  const placed = add ? T(T(m.rotate([0, -90, 0])).translate([zc, 0, 0])) : m;
  const faces = (at, dir) => {
    const name = (s) => `${f.id}.${s}`;
    return [
      ...planes.map(([nn, o], i) => MF.plane(name('flat:' + i), dir(turnDir(nn)), at(toFrame(o)))),
      ...cyls.map((c, i) => MF.cylinder(name('round:' + i), at(toFrame(c.o)), dir(turnDir(c.d)), c.r)),
    ];
  };
  return { m: placed, faces, k, zc };
}
