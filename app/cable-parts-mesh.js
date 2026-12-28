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
 *   path     0.16 MW.1629 (channel): the channel's section and the lid's, each a closed outline, carried along the legs and bends of the typed path. The lid
 *            lies turned over beside the channel, or sits on it (a path that leaves one plane, or the Lid position asks).
 *            0.16 MW.1459: end brackets. Each is the half of a link it stands in for (before the first link the pins, after the last the holes), a floor
 *            with four countersunk holes and no roof bar; a sliding cover lies beside it, the way it prints.
 */
import { channelPlan, channelArms, chainFacts, endFacts } from './cable-parts.js';
import { pathOf, pathAt, pathStations, pathPieces, pathPlanar } from './cable-path.js';   // 0.16 MW.1629
import { carrySolid } from './sketch3d-mesh.js';

/** → one manifold of disjoint shells. `k`: { M, T, poly, up, union, box, circle, E, screws } of hardware-mesh.js. */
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

export const SEAT_LIFT = 0.01;   // a seated lid stands this far above the walls, so the two stay two bodies

/** The channel's section across the run (s: left of the path, z: toward the opening) as one outline, without its grooves. */
export function channelOutline(f, p = channelPlan(f)) {
  const a = p.Wo / 2, w = f.width / 2;
  return [[-a, 0], [a, 0], [a, p.top], [w, p.top], [w, f.baseT], [-w, f.baseT], [-w, p.top], [-a, p.top]];
}
/** The lid's section as it sits on the channel, without its beads and with them. */
export function lidOutline(f, p = channelPlan(f), beads = true) {
  const { hwI, hwO, top } = p, t = f.thick, b = f.hook, zT = t + f.skirtH, seat = (s, z) => [s, top + t - z];   // z from the plate's outer face
  const inner = (sg) => (beads ? [[sg * hwI, zT], [sg * (hwI - b), zT - b], [sg * hwI, zT - 2 * b]] : [[sg * hwI, zT]]);
  return [[-hwO, 0], [hwO, 0], [hwO, zT], ...inner(1), [hwI, t], [-hwI, t], ...inner(-1).reverse(), [-hwO, zT]].map(([s, z]) => seat(s, z));
}

/**
 * The path piece. `k`: { M, T, union, box, E, res, fail }. → { list: [{ m, role: 'channel' | 'lid', i }], seated, pieces, planar } in the feature's frame,
 * the first piece starting at the origin heading +x; further pieces are laid side by side (+y) and lids beside them (-y).
 */
export function pathChannel(f, { M, T, union, box, E, res, fail }) {
  const p = channelPlan(f), c = f.clearance, b = f.hook, W2 = f.width / 2, { top, tw, tf, e, hwI, Wo } = p;
  const P = pathOf(f.path), cut = pathPieces(f, p, P), planar = pathPlanar(P), seated = f.pathLid === 'on' || !planar, step = 2 * Math.PI / res;
  const sweep = (stations, loops) => carrySolid({ M, T, fail }, stations.map((q) => ({ p: q.p, t: q.T })), loops, stations[0].S).m;
  /** A solid built as (r along the run, s left, z up) set at the path's frame `q`. */
  const set = (m, q) => T(m.transform([...q.T, 0, ...q.S, 0, ...q.U, 0, ...q.p, 1]));
  /** The frame `q` back to the origin. */
  const home = (m, q) => T(m.transform([q.T[0], q.S[0], q.U[0], 0, q.T[1], q.S[1], q.U[1], 0, q.T[2], q.S[2], q.U[2], 0, ...[q.T, q.S, q.U].map((v) => -(v[0] * q.p[0] + v[1] * q.p[1] + v[2] * q.p[2])), 1]));
  const list = [];
  let chanTop = null, lidBottom = null;
  cut.list.forEach((pc, i) => {
    const inA = pc.a + e, inB = pc.b - e, grooved = f.lid !== false && inB - inA > 1e-6;
    const all = pathStations(P, pc.a, pc.b, step, grooved ? [inA - c, inA, inB, inB + c] : []);
    const slice = (u, v) => all.filter((q) => q.s >= u - 1e-6 && q.s <= v + 1e-6);
    let body = sweep(all, [channelOutline(f, p)]);
    const cuts = [], adds = [];
    if (grooved) {
      const z0 = top - f.skirtH - c, z1 = top - f.skirtH + 2 * b + c;
      cuts.push(sweep(slice(inA - c, inB + c), [1, -1].map((sg) => [[sg * (Wo / 2 - b), z0], [sg * (Wo / 2 + E), z0], [sg * (Wo / 2 + E), z1], [sg * (Wo / 2 - b), z1]])));
    }
    const start = pathAt(P, pc.a), end = pathAt(P, pc.b);
    const joint = (list2, q, r0, r1, hw, s0, z0, z1, z2) => {
      list2.push(set(box(r0, -hw, z0, r1, hw, z1), q));
      for (const sg of [1, -1]) list2.push(set(box(r0, Math.min(sg * s0, sg * hw), z0, r1, Math.max(sg * s0, sg * hw), z2), q));
    };
    if (pc.socket) joint(cuts, start, -E, f.tongue + c, W2 + tw + c, W2 - E, -E, tf + c, top + E);
    if (pc.tongue) joint(adds, end, -E, f.tongue, W2 + tw, W2, 0, tf, top);
    for (const s of pc.holes) cuts.push(set(T(T(M.Manifold.cylinder(f.baseT + 2 * E, f.hole / 2, f.hole / 2, 48)).translate([0, 0, -E])), pathAt(P, s)));
    if (adds.length) body = union([body, ...adds]);
    if (cuts.length) body = T(body.subtract(union(cuts)));
    body = home(body, start);
    let lid = null;
    if (f.lid !== false) {
      lid = sweep(all, [lidOutline(f, p, false)]);
      if (grooved) {
        const zT = f.thick + f.skirtH, at = (z) => top + f.thick - z;
        const beads = [1, -1].map((sg) => [[sg * (hwI + E), at(zT - 2 * b)], [sg * hwI, at(zT - 2 * b)], [sg * (hwI - b), at(zT - b)], [sg * hwI, at(zT)], [sg * (hwI + E), at(zT)]]);
        lid = union([lid, sweep(slice(inA, inB), beads)]);
      }
      lid = home(lid, start);
      if (seated) lid = T(lid.translate([0, 0, SEAT_LIFT]));
    }
    // the pieces side by side, toward +y
    const bb = body.boundingBox(), lb = lid && seated ? lid.boundingBox() : null;
    const lo = Math.min(bb.min[1], lb ? lb.min[1] : bb.min[1]), hi = Math.max(bb.max[1], lb ? lb.max[1] : bb.max[1]);
    const dy = chanTop === null ? 0 : chanTop + f.gap - lo;
    chanTop = hi + dy;
    if (dy) body = T(body.translate([0, dy, 0]));
    list.push({ m: body, role: 'channel', i });
    if (lid) {
      if (seated) list.push({ m: dy ? T(lid.translate([0, dy, 0])) : lid, role: 'lid', i });
      else {
        // turned over about the run's axis, plate down, on the bed beside the channels
        const flat = T(lid.rotate([180, 0, 0])), fb = flat.boundingBox();
        const floor = lidBottom === null ? body.boundingBox().min[1] : lidBottom;
        const moved = T(flat.translate([0, floor - f.gap - fb.max[1], -fb.min[2]]));
        lidBottom = moved.boundingBox().min[1];
        list.push({ m: moved, role: 'lid', i });
      }
    }
  });
  list.sort((x, y) => x.i - y.i || (x.role === 'channel' ? -1 : 1));
  return { list, seated, planar, pieces: cut.list.length };
}

function chain(f, { M, T, poly, union, box, circle, E, screws }) {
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
  const links = Array.from({ length: f.links }, (_, i) => T(link.translate([x0 + i * pitch, 0, 0])));
  const G = endFacts(f, screws);
  if (!G) return union(links);

  /** A (y, z) outline pushed along x from a to b. */
  const along = (pts, a, b) => {
    let A = 0; pts.forEach((q, i) => { const n = pts[(i + 1) % pts.length]; A += q[0] * n[1] - n[0] * q[1]; });
    const loop = A < 0 ? [...pts].reverse() : pts;
    return T(T(T(T(new M.CrossSection([loop], 'Positive')).extrude(b - a)).rotate([90, 0, 90])).translate([a, 0, 0]));
  };
  // a bracket in its own frame: its joint at x = 0, running to +x away from the chain (the fixed one is mirrored into place)
  const bracket = (pins) => {
    const L = G.L, p = [box(G.step, -W2, 0, L, W2, s)];
    // two plate levels, each one side outline pushed through its own thickness: the level with the joint half (rounded, as on a link: the front half is
    // the narrow level, the rear half the wide one) runs on into the wall; the other level starts at the step
    const wall = T(poly([[[G.step, 0], [L, 0], [L, G.top], [G.step, G.top]]]));
    const half = T(M.CrossSection.union([disc(0), rect(0, G.step + 0.5), wall]));
    for (const sg of [1, -1]) {
      const side = (a, b) => [Math.min(sg * a, sg * b), Math.max(sg * a, sg * b)];
      p.push(slab(half, ...side(...(pins ? [W2, yA] : [yB0, yB1]))), slab(wall, ...side(...(pins ? [yA, yB1] : [W2, yB0]))));
      if (pins) p.push(cylY(f.pin / 2, ...side(yA - E, yB1), 0, R));
    }
    const b = union(p);
    const cuts = [];
    if (!pins) for (const sg of [1, -1]) cuts.push(cylY(f.pin / 2 + c, Math.min(sg * (yB0 - E), sg * (yB1 + E)), Math.max(sg * (yB0 - E), sg * (yB1 + E)), 0, R));
    for (const x of [G.u1, G.u2]) {
      for (const y of [-G.yh, G.yh]) {
        cuts.push(T(T(M.Manifold.cylinder(s + 2 * E, G.hole / 2, G.hole / 2, circle(1).length)).translate([x, y, -E])));
        // the countersink opens on the floor's inside face: 90°, so the radius grows as much as the depth
        cuts.push(T(T(M.Manifold.cylinder(G.depth + E, G.hole / 2, G.dk / 2 + E, circle(1).length)).translate([x, y, s - G.depth])));
      }
    }
    if (G.cover) {
      const { z0, zRoof, under } = G;
      for (const sg of [1, -1]) {
        const pts = [[W2 - E, z0], [W2 + under, z0], [W2 + under, zRoof - under], [W2 - E, zRoof + E]].map(([y, z]) => [sg * y, z]);
        cuts.push(along(pts, G.uStop, L + E));
      }
    }
    const cut = T(b.subtract(union(cuts)));
    return typeof cut.simplify === 'function' ? T(cut.simplify(1e-4)) : cut;   // no hair-thin triangles where the floor meets the walls
  };
  // the cover: a flat plate, its two edges chamfered on top to match the rails' roofs
  const cover = () => {
    const a = G.coverW / 2, t = G.coverT, k = G.under - c;
    return along([[-a, 0], [a, 0], [a, t - k], [a - k, t], [k - a, t], [-a, t - k]], 0, G.coverL);
  };
  const extra = [], yCover = -(yB1 + CHAIN_COVER_APART + G.coverW / 2);
  const place = (m, fixed, x) => T((fixed ? T(m.mirror([1, 0, 0])) : m).translate([x, 0, 0]));
  for (const fixed of [true, false]) {
    if (!(fixed ? G.fixed : G.moving)) continue;
    const x = fixed ? x0 : x0 + f.links * pitch;
    extra.push(place(bracket(fixed), fixed, x));
    if (G.cover) extra.push(place(T(cover().translate([G.uStop + c, yCover, 0])), fixed, x));
  }
  return union([...links, ...extra]);
}
const CHAIN_COVER_APART = 4;   // between a bracket and its cover on the bed
