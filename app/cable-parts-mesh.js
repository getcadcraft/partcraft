/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cable-parts-mesh.js — 0.15 MW.650: the solids of the cable channel and the cable chain (mesh kernel), in the feature's own frame (z up from the plane).
 *
 *   channel  a floor and two walls per arm of the piece (straight, corner or tee), a groove along the outside of each wall for the lid's beads. One end has a
 *            socket (cut from the underside of the floor and the inner half of the walls), every other end a tongue of that shape that lies flat on the bed.
 *            The lid is a plate with two skirts and a 45° bead on each, built the way it prints: plate on the bed, skirts up. Straight runs lie side by side in y
 *            with the lids toward -y.
 *   chain    links laid flat along x. Each is two stepped side plates joined by a floor and a roof bar; the front (narrower) plates carry pins that stand in the
 *            holes of the next link's rear plates with the clearance all round, so the links print already joined.
 */
import { channelPlan, channelArms, chainFacts } from './cable-parts.js';

/** → one manifold of disjoint shells. `k`: { M, T, poly, up, union, box, circle, E } of hardware-mesh.js. */
export function cableSolid(f, k) { return f.kind === 'cablechain' ? chain(f, k) : channel(f, k); }

function channel(f, { M, T, union, box, E }) {
  const p = channelPlan(f), c = f.clearance, b = f.hook, W2 = f.width / 2, straight = f.fitting === 'straight';
  const { top, tw, tf, e, hwI, hwO, Wo } = p;
  const rz = (m, deg) => (deg ? T(m.rotate([0, 0, deg])) : m);
  /** A box in an arm's frame: r along the arm, s across. */
  const armBox = (a, r0, r1, s0, s1, z0, z1) => rz(box(r0, s0, z0, r1, s1, z1), a.dir);
  const beadStart = straight ? 0 : hwO;   // no grooves or beads in the corner square

  const piece = () => {
    const arms = channelArms(f, p);
    let body = union(arms.map((a) => armBox(a, -Wo / 2, a.len, -Wo / 2, Wo / 2, 0, top)));
    body = T(body.subtract(union(arms.map((a) => armBox(a, -W2, a.len + E, -W2, W2, f.baseT, top + E)))));
    const cuts = [], adds = [];
    for (const a of arms) {
      if (f.lid !== false) {
        for (const sg of [1, -1]) cuts.push(armBox(a, beadStart - c, a.len - e + c, Math.min(sg * (Wo / 2 - b), sg * (Wo / 2 + E)), Math.max(sg * (Wo / 2 - b), sg * (Wo / 2 + E)), top - f.skirtH - c, top - f.skirtH + 2 * b + c));
      }
      const hw = W2 + tw + (a.end === 'socket' ? c : 0);
      const r0 = a.end === 'socket' ? a.len - f.tongue - c : a.len - E, r1 = a.end === 'socket' ? a.len + E : a.len + f.tongue;
      const zLo = a.end === 'socket' ? -E : 0, zFloor = a.end === 'socket' ? tf + c : tf, zTop = a.end === 'socket' ? top + E : top;
      const list = a.end === 'socket' ? cuts : adds;
      list.push(armBox(a, r0, r1, -hw, hw, zLo, zFloor));
      for (const sg of [1, -1]) {
        const s0 = a.end === 'socket' ? W2 - E : W2, s1 = hw;
        list.push(armBox(a, r0, r1, Math.min(sg * s0, sg * s1), Math.max(sg * s0, sg * s1), zLo, zTop));
      }
      if (f.baseStyle === 'screw') {
        const r = Math.max(0, a.len - e - f.hole / 2 - 1);
        cuts.push(rz(T(T(M.Manifold.cylinder(f.baseT + 2 * E, f.hole / 2, f.hole / 2, 48)).translate([r, 0, -E])), a.dir));
      }
    }
    if (adds.length) body = union([body, ...adds]);
    return T(body.subtract(union(cuts)));
  };

  const lid = () => {
    // built upside down, as it prints: turning it over mirrors y, so the arms turn the other way here
    const arms = channelArms(f, p).map((a) => ({ ...a, dir: -a.dir })), t = f.thick, zT = t + f.skirtH;
    let body = union(arms.map((a) => armBox(a, -hwO, a.len, -hwO, hwO, 0, zT)));
    body = T(body.subtract(union(arms.map((a) => armBox(a, -hwI, a.len + hwO + E, -hwI, hwI, t, zT + E)))));
    const beads = [];
    for (const a of arms) {
      const r0 = beadStart, r1 = a.len - e;
      if (!(r1 > r0)) continue;
      for (const sg of [1, -1]) {
        const pts = [[hwI + E, zT - 2 * b], [hwI, zT - 2 * b], [hwI - b, zT - b], [hwI, zT], [hwI + E, zT]].map(([s, z]) => [sg * s, z]);
        let A = 0; pts.forEach((q, i) => { const n = pts[(i + 1) % pts.length]; A += q[0] * n[1] - n[0] * q[1]; });
        if (A < 0) pts.reverse();
        const prism = T(T(T(T(new M.CrossSection([pts], 'Positive')).extrude(r1 - r0)).rotate([90, 0, 90])).translate([r0, 0, 0]));   // (s, z) pushed along r
        beads.push(rz(prism, a.dir));
      }
    }
    return beads.length ? union([body, ...beads]) : body;
  };

  const list = [];
  const one = piece();
  for (let i = 0; i < p.n; i++) list.push(i ? T(one.translate([0, i * (Wo + f.gap), 0])) : one);
  if (f.lid !== false) {
    const cover = lid();
    for (let i = 0; i < p.n; i++) list.push(T(cover.translate([0, -(Wo / 2 + f.gap + hwO) - i * (2 * hwO + f.gap), 0])));
  }
  return union(list);
}

function chain(f, { M, T, poly, union, box, circle, E }) {
  const F = chainFacts(f), c = f.clearance, s = f.wall, W2 = f.width / 2, H = F.Ho, R = H / 2, pitch = F.pitch;
  const bx0 = R + c, bx1 = pitch - R - c, yA = W2 + s, yB0 = yA + c, yB1 = yB0 + s;
  const disc = (x) => T(poly([circle(R)]).translate([x, R]));
  const rect = (x0, x1) => poly([[[x0, 0], [x1, 0], [x1, H], [x0, H]]]);
  /** A side outline (x, z) as a slab from y0 to y1. */
  const slab = (cs, y0, y1) => T(T(T(cs.extrude(y1 - y0)).rotate([90, 0, 0])).translate([0, y1, 0]));
  const cylY = (r, y0, y1, x, z) => T(T(T(poly([circle(r)]).extrude(y1 - y0)).rotate([-90, 0, 0])).translate([x, y0, z]));
  const rear = T(M.CrossSection.union([disc(0), rect(0, bx1)]));
  const front = T(M.CrossSection.union([rect(bx0, pitch), disc(pitch)]));
  const parts = [box(bx0, -W2 - E, 0, bx1, W2 + E, s), box(bx0, -W2 - E, H - s, bx1, W2 + E, H)];
  for (const sg of [1, -1]) {
    const side = (a, b) => [Math.min(sg * a, sg * b), Math.max(sg * a, sg * b)];
    parts.push(slab(rear, ...side(yB0, yB1)), slab(front, ...side(W2, yA)), box(bx0, side(W2, yB1)[0], 0, bx1, side(W2, yB1)[1], H), cylY(f.pin / 2, ...side(yA - E, yB1), pitch, R));
  }
  let link = union(parts);
  // the bridge between the two plate levels stops at |y| = width / 2 inside: the cable space is the typed width all along
  for (const sg of [1, -1]) link = T(link.subtract(cylY(f.pin / 2 + c, Math.min(sg * (yB0 - E), sg * (yB1 + E)), Math.max(sg * (yB0 - E), sg * (yB1 + E)), 0, R)));
  const x0 = -(f.links * pitch) / 2;
  return union(Array.from({ length: f.links }, (_, i) => T(link.translate([x0 + i * pitch, 0, 0]))));
}
