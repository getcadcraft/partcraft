/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: identifiers only. */
/**
 * boxlid-lids-mesh.js — 0.16 MW.1102: the solids of what a separate lid carries (see boxlid-lids.js). Every builder works in the seated frame
 * (the box's own: x along the length, y across, z up from its base) and returns solids; boxlid-mesh.js turns the lid's ones over to print
 * (lidToPrint) and adds or cuts them. `kit` = { M, T, res, n, outer (CrossSection), off(cs, d) }.
 */
import { cellsOf, dividerRects, LID_GAP, isDoors } from './boxlid-cells.js';
import { latchFacts, LATCH_SLIT } from './boxlid-closures.js';
import { hexOutline } from './magnet-shape.js';   // 0.16 MW.1552
import { lidOf, capDimsOf, plateZ, hingeDims, hingeReach, doorEnd, HINGE, LABEL_CORNER } from './boxlid-lids.js';

const E = 0.01;
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const ccw = (p) => (area(p) < 0 ? [...p].reverse() : p);

/** Turn a seated lid solid over to the printing position (plate on z = 0, everything mirrored in y and z). */
export const lidToPrint = (kit, f, m) => kit.T(kit.T(m.rotate([180, 0, 0])).translate([0, 0, plateZ(f) + f.thick]));

const rectCs = ({ M, T }, x0, x1, y0, y1) => T(T(M.CrossSection.square([x1 - x0, y1 - y0])).translate([x0, y0]));
const ext = ({ T }, cross, h, z) => T(T(cross.extrude(h)).translate([0, 0, z]));
/** A (y, z) section pushed along x from x0 to x1. */
const alongX = ({ T }, cross, x0, x1) => T(T(T(cross.extrude(x1 - x0)).rotate([90, 0, 90])).translate([x0, 0, 0]));

/** The box's lip (a CrossSection): the outside ring and a strip over each divider that stands between two different lids. */
export function capLip(kit, f) {
  const { M, T, outer, off } = kit, { lip } = capDimsOf(f), c = cellsOf(f), L = f.length, W = f.width;
  const bits = [T(outer.subtract(off(outer, -lip)))];
  const strips = isDoors(f) ? [] : dividerRects(f), step = c.group;   // 0.16 MW.1606: doors have no skirt along their free edges
  strips.forEach(([a, b, y0, y1], k) => {
    const mid = k < c.nL - 1 ? (a + b) / 2 : (y0 + y1) / 2;
    if (k < c.nL - 1) { if (Math.floor(k / step) === Math.floor((k + 1) / step)) return; bits.push(T(rectCs(kit, mid - lip / 2, mid + lip / 2, -W / 2, W / 2).intersect(outer))); }
    else bits.push(T(rectCs(kit, -L / 2, L / 2, mid - lip / 2, mid + lip / 2).intersect(outer)));
  });
  return T(M.CrossSection.union(bits));
}

/** A lid's skirt (a CrossSection, seated frame): the footprint pulled in to stand clear inside the lip. */
export function capSkirt(kit, f, spot) {
  const { M, T, outer, off } = kit, { lip, skirt } = capDimsOf(f), c = f.clearance, [x0, x1, y0, y1] = spot.piece.foot, L = f.length, W = f.width, big = 10;
  const half = LID_GAP / 2, pull = lip / 2 + c;
  if (isDoors(f)) {   // the ring round the whole box, cut at the gap: legs on the three wall sides only
    const all = T(off(outer, -(lip + c))), ring = T(all.subtract(off(all, -skirt)));
    const e = doorEnd(f);
    return T(ring.intersect(spot.hinge < 0 ? rectCs(kit, x0 - big, x1 + big, y0 - big, -e) : rectCs(kit, x0 - big, x1 + big, e, y1 + big)));
  }
  const rx0 = x0 > -L / 2 + 1e-9 ? x0 - half + pull : -L / 2 - big, rx1 = x1 < L / 2 - 1e-9 ? x1 + half - pull : L / 2 + big;
  const ry0 = y0 > -W / 2 + 1e-9 ? y0 - half + pull : -W / 2 - big, ry1 = y1 < W / 2 - 1e-9 ? y1 + half - pull : W / 2 + big;
  const region = T(off(outer, -(lip + c)).intersect(rectCs(kit, rx0, rx1, ry0, ry1)));
  return T(region.subtract(off(region, -skirt)));
}

/** The two clips of a lid's hinge (the box's half) and the tab with its pin (the lid's half), seated. → { box, lid } */
export function hingeHalves(kit, f, spot) {
  const { M, T, res } = kit, hd = hingeDims(spot.len, spot.hspan), sH = spot.hinge, W = f.width, za = plateZ(f), ya = sH * (W / 2 + hd.da);
  const x0 = spot.xc - hd.length / 2, a0 = x0, a1 = a0 + hd.kw, b0 = a1 + hd.hc, b1 = b0 + hd.kw, c0 = b1 + hd.hc, c1 = c0 + hd.kw;
  const circ = (r) => T(T(M.CrossSection.circle(r, res)).translate([ya, za]));
  const sq = (y0, y1, z0, z1) => T(T(M.CrossSection.square([y1 - y0, z1 - z0])).translate([y0, z0]));
  const wallY = sH * (W / 2 - 0.4), webLo = Math.min(f.height - 2, za - hd.Rk);
  const web = sq(Math.min(wallY, ya), Math.max(wallY, ya), webLo, za);
  const clip = T(T(T(M.CrossSection.union([circ(hd.Rk), web])).subtract(circ(hd.rb))).subtract(sq(ya - hd.opening / 2, ya + hd.opening / 2, za, za + hd.Rk + 1)));
  const box = T(M.Manifold.union([alongX(kit, clip, a0, a1), alongX(kit, clip, c0, c1)]));
  const tab = T(T(M.Manifold.cube([b1 - b0, Math.abs(ya - sH * (W / 2 - 0.5)), f.thick])).translate([b0, Math.min(ya, sH * (W / 2 - 0.5)), za]));
  const pin = T(T(T(M.Manifold.cylinder(c1 - a0 - 0.6, hd.pinR, hd.pinR, res)).rotate([0, 90, 0])).translate([a0 + 0.3, ya, za]));
  return { box, lid: T(M.Manifold.union([tab, pin])), dims: hd, axis: [ya, za] };
}

/** The magnet pockets of a lid and of the rim under it (cuts), seated: { lid, box }. */
export function magnetPockets(kit, f, spot) {
  const { M, T, res } = kit, D = lidOf(f), r = D.magnetD / 2 + D.magnetFit, deep = D.magnetT + D.magnetFit, z = plateZ(f);
  // 0.16 MW.1552: six-sided, both pockets alike so they face each other: `2r` across the flats
  const prism = (h) => (D.magnetShape === 'hex' ? T(new M.CrossSection([hexOutline(2 * r, D.magnetTurn)], 'Positive')).extrude(h) : M.Manifold.cylinder(h, r, r, res));
  const cyl = (h, z0) => T(T(prism(h)).translate([spot.xc, spot.pocketY, z0]));
  const at = (h, z0) => { const all = spot.pockets.map(([x, y]) => T(T(prism(h)).translate([x, y, z0]))); return all.length === 1 ? all[0] : T(M.Manifold.union(all)); };
  return { lid: at(deep + 0.2, z - 0.2), box: at(deep + 0.2, f.height - deep) };
}

/**
 * 0.16 MW.1606: the step of a plug door (a CrossSection, seated frame): the inner outline of the whole box, the clearance in and a wall
 * wide, up to the gap (no step along the free edge), less the dividers it would stand on. A divider along the length is also kept out of
 * the step's swing: what is on the hinge side of it and would reach it as the door opens is cut back to sqrt(dist^2 - depth^2).
 */
export function doorStep(kit, f, spot, opening, wallT) {
  const { M, T, off } = kit, c = f.clearance, [x0, x1, y0, y1] = spot.piece.foot, c0 = cellsOf(f), D = f.depth;
  const core = off(opening, -c), inside = off(opening, -c - wallT);
  if (core.isEmpty()) return core;
  const e = doorEnd(f);
  let step = T((inside.isEmpty() ? core : T(core.subtract(inside))).intersect(spot.hinge < 0 ? rectCs(kit, x0, x1, y0, -e) : rectCs(kit, x0, x1, e, y1)));
  const zones = [], side = spot.hinge, A = hingeReach(f), over = f.length;
  dividerRects(f, 1).forEach(([a, b, ya, yb], k) => {
    if (k < c0.nL - 1) { zones.push(rectCs(kit, a - c, b + c, ya, yb)); return; }
    let lo = ya - c, hi = yb + c;
    const near = side < 0 ? ya : yb, dist = side < 0 ? near + A : A - near;   // from the hinge to the divider's near face
    if (dist > 0) {
      const reach = Math.sqrt(Math.max(dist * dist - D * D, 0)) - 0.02;   // farther from the hinge than this would hit it
      if (side < 0) lo = Math.min(lo, -A + reach); else hi = Math.max(hi, A - reach);
    }
    zones.push(rectCs(kit, -over, over, lo, hi));
  });
  return zones.length ? T(step.subtract(T(M.CrossSection.union(zones)))) : step;
}

/** 0.16 MW.1606: under cap doors the plate stands `depth` above the rim, so a divider along the middle gets a rest up to the plate,
 *  between the end legs of the two skirts. null when there is none. */
export function doorRest(kit, f) {
  const { M, T } = kit, c = cellsOf(f), { lip, skirt } = capDimsOf(f);
  const mid = dividerRects(f).slice(c.nL - 1).find((q) => Math.abs(q[2] + q[3]) < 1e-9);
  if (!mid) return null;
  const x = f.length / 2 - lip - 2 * f.clearance - skirt;
  return T(T(rectCs(kit, -x, x, mid[2], mid[3]).extrude(f.depth + 0.01)).translate([0, 0, f.height - 0.01]));
}

/** The label recess of a lid (a cut), seated. */
export function labelRecess(kit, f, spot) {
  const { M, T } = kit, D = lidOf(f), { L, W } = spot.label, top = plateZ(f) + f.thick;
  const n = Math.max(4, kit.n), r = Math.min(LABEL_CORNER, L / 2, W / 2), pts = [];
  const cx = spot.xc, cy = spot.yc, x = L / 2, y = W / 2;
  for (const [ox, oy, a0] of [[x - r, y - r, 0], [-x + r, y - r, Math.PI / 2], [-x + r, -y + r, Math.PI], [x - r, -y + r, 1.5 * Math.PI]])
    for (let i = 0; i <= n; i++) { const a = a0 + (Math.PI / 2) * i / n; pts.push([cx + ox + r * Math.cos(a), cy + oy + r * Math.sin(a)]); }
  return ext(kit, T(new M.CrossSection([ccw(pts)], 'Positive')), D.labelDepth + 0.2, top - D.labelDepth);
}

/** One lid's latch: the hook and tab on the lid (print frame: plate on z = 0, y mirrored) and the catch on the box (seated). */
export function latchParts(kit, f, spot) {
  const { M, T } = kit, l = latchFacts(f), p = l.catch, a = l.reach, c = f.clearance, T0 = f.thick, arm = p + c, out = arm + l.thick;
  const z0 = T0 - Math.min(T0 / 2, 0.2), tip = T0 + a, side = spot.front, zb = plateZ(f);
  const onSide = (profile, wide, sign) => {
    const flat = T(T(T(new M.CrossSection([ccw(profile)], 'Positive')).extrude(wide, 0, 0, [1, 1], true)).rotate([90, 0, 0]));
    return T(T(T(flat.translate([l.half, 0, 0])).rotate([0, 0, sign > 0 ? 90 : 270])).translate([spot.xc, 0, 0]));
  };
  const tab = onSide([[-0.5, 0], [out, 0], [out, T0], [-0.5, T0]], l.width, -side);
  const hook = onSide([[arm, z0], [out, z0], [out, tip], [arm, tip], [c, tip - p], [c, tip - 2 * p], [arm, tip - 3 * p]], l.width, -side);
  const z = zb - l.reach;
  const box = onSide([[-0.2, z + 5 * p], [0, z + 5 * p], [p, z + 4 * p], [p, z + 3 * p], [0, z + 2 * p], [-0.2, z + 2 * p]], l.width, side);
  return { lid: T(M.Manifold.union([tab, hook])), box };
}
export { HINGE, LATCH_SLIT };
