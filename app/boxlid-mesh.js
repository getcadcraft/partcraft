/* SPDX-License-Identifier: Apache-2.0 */
/**
 * boxlid-mesh.js — the mesh kernel's Box and lid feature (0.13 MW.21). FEATURES.boxlid builds two pieces that do not touch:
 *   sizes mode   the box (an outside rounded rectangle less its cavity, floor kept) standing on the plane, and the lid beside it, `gap` apart;
 *   opening mode the lid only, made from the one flat rim face of an open part (outer loop = outside of the wall, inner loop = the opening),
 *                put beside the part on the build plane (its right-hand side, `gap` from the part's box).
 * Every outline is a 2D CrossSection; the fit is the 2D offset of manifold (Miter joins, limit 2: straight edges and facet arcs move exactly
 * by the clearance, corners of 60° or sharper are cut square). The lid is turned the way it prints: plate flat on the build plane, step or
 * skirt pointing up, so its outline is mirrored against the seated view (a lid turned over about its first axis).
 *   plug  plate (outline of the rim) + a step ring (the opening less the clearance, a wall thick, solid when it would meet itself) going up
 *   cap   plate (outline + clearance + wall) + a skirt of one wall outside the rim, clearance from it
 *   both  the cap's plate and skirt + a solid core (the opening less the clearance): the groove between them takes the wall
 *   flat  a plate the size of the rim
 * A printed seal ring (0.16 MW.1569) is a third loose piece: flat on the plate past the lid, `gap` from it (never nearer than RING_GAP).
 * The two pieces are added to the part as two disjoint tools; the part's volume is the sum. Round shapes are facets (Curves setting).
 */
import * as V from './vec.js';
import { cellsOf, hasDividers, separateLids, isDoors, dividerRects, lidPieces, LEAST_ROW_GAP } from './boxlid-cells.js';   // 0.16 MW.908
import { boxlidProblem, postCentres, postTop, mountCentres, headD, sealRoom } from './boxlid.js';
import { snapOf, slideOf, slideFacts, slideOverFacts, sealDims, ringEdges, ringRise, latchFacts, stackOf, STACK_RIM, LATCH_SLIT, clickStations } from './boxlid-closures.js';   // 0.15 MW.644, MW.740
import { SCREWS } from './hardware.js';
import { screwDims, screwPlug, screwSocket, gripOutline, loopCircle } from './boxlid-screw.js';   // 0.14 MW.462
import { CAP_STYLES, capSolids } from './boxlid-caps.js';   // 0.15: screw-on and bayonet caps
import { lidSpots } from './boxlid-lids.js';   // 0.16 MW.1102
import { capLip, capSkirt, hingeHalves, magnetPockets, labelRecess, latchParts, lidToPrint, doorStep, doorRest } from './boxlid-lids-mesh.js';
import { t } from './i18n.js';

/** The least space between the lid and a printed seal ring, mm (a gap of 0 would fuse them). */
const RING_GAP = 0.5;
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const ccw = (p) => (area(p) < 0 ? [...p].reverse() : p);

/** A rounded rectangle centred on (cx, cy), corner radius r (0 = square), `n` facets per corner. */
export function rrect(L, W, r, n, cx = 0, cy = 0) {
  const x = L / 2, y = W / 2, p = [];
  if (!(r > 1e-9)) return [[cx - x, cy - y], [cx + x, cy - y], [cx + x, cy + y], [cx - x, cy + y]];
  const corners = [[x - r, y - r, 0], [-x + r, y - r, Math.PI / 2], [-x + r, -y + r, Math.PI], [x - r, -y + r, 1.5 * Math.PI]];
  for (const [ox, oy, a0] of corners) for (let i = 0; i <= n; i++) { const a = a0 + (Math.PI / 2) * i / n; p.push([cx + ox + r * Math.cos(a), cy + oy + r * Math.sin(a)]); }
  return p;
}

/**
 * A closed ring swept round a rounded rectangle L x W (corner radius r, `n` facets per corner). `profile` is a closed polygon of [d, z]:
 * d is the offset from the outline (+ outward), z the height. Every profile corner becomes one loop of the same count of points.
 */
function ringSolid(M, T, L, W, r, n, profile) {
  const loop = (d) => {
    if (!(r > 1e-9)) return rrect(L + 2 * d, W + 2 * d, 0, n);
    return rrect(L + 2 * d, W + 2 * d, Math.max(r + d, 1e-4), n);
  };
  const loops = profile.map(([d]) => loop(d)), m = loops[0].length, K = profile.length;
  const pos = new Float32Array(K * m * 3), tri = new Uint32Array(K * m * 6);
  loops.forEach((l, k) => l.forEach(([x, y], i) => pos.set([x, y, profile[k][1]], (k * m + i) * 3)));
  let t0 = 0;
  for (let k = 0; k < K; k++) for (let i = 0; i < m; i++) {
    const a = k * m + i, b = k * m + (i + 1) % m, c = ((k + 1) % K) * m + (i + 1) % m, d = ((k + 1) % K) * m + i;
    tri.set([a, b, c, a, c, d], t0); t0 += 6;
  }
  let solid = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: pos, triVerts: tri })));
  if (solid.volume() < 0) {   // the profile ran the other way round: turn every triangle over
    for (let i = 0; i < tri.length; i += 3) { const s = tri[i + 1]; tri[i + 1] = tri[i + 2]; tri[i + 2] = s; }
    solid = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: pos, triVerts: tri })));
  }
  return solid;
}

/**
 * The outline loops of one flat face (B = the kernel's bodyFaces, fc = one of B.faces), in 2D axes of its own, biggest first.
 * → { loops, n (the face's normal), X, Y (X × Y = n), o }. Lip and groove (0.14 MW.148) reads rims with it too.
 */
export function faceRing(B, fc) {
  const P = B.mesh.positions, I = B.mesh.indices;
  const n = fc.n;
  const X = V.norm(Math.abs(n[0]) < 0.9 ? V.cross(n, [1, 0, 0]) : V.cross(n, [0, 1, 0])), Y = V.cross(n, X);
  // a face the kernel split into pieces (a shelled rim comes back in several) is read as one: same name, same plane
  const mine = new Set();
  B.faces.forEach((q, i) => { if (q.name === fc.name && q.type === 'plane' && q.n && V.dot(q.n, n) > 0.9999 && Math.abs(V.dot(V.sub(q.o, fc.o), n)) < 1e-4) mine.add(i); });
  // an edge walked once each way is inside the face; what is left over is its outline (net count per direction)
  const net = new Map();
  for (let ti = 0; ti < I.length / 3; ti++) {
    if (!mine.has(B.triFace[ti])) continue;
    for (let k = 0; k < 3; k++) {
      const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3], key = u < v ? u + ',' + v : v + ',' + u;
      net.set(key, (net.get(key) || 0) + (u < v ? 1 : -1));
    }
  }
  // zero-width triangles can leave two outline edges at one point: every edge is kept, and a walk that comes back to a point closes a loop
  const next = new Map();
  for (const [key, c] of net) {
    if (!c) continue;
    const [p, q] = key.split(',').map(Number), [u, v] = c > 0 ? [p, q] : [q, p];
    if (next.has(u)) next.get(u).push(v); else next.set(u, [v]);
  }
  const loops = [];
  const flat = (v) => { const w = V.sub([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], fc.o); return [V.dot(w, X), V.dot(w, Y)]; };
  for (const st of next.keys()) {
    const path = [st], seen = new Map([[st, 0]]);
    for (let v = st; next.get(v)?.length;) {
      v = next.get(v).pop();
      if (seen.has(v)) {
        const cycle = path.splice(seen.get(v) + 1);
        for (const q of cycle) seen.delete(q);
        if (cycle.length >= 2) loops.push([v, ...cycle].map(flat));
      } else { seen.set(v, path.length); path.push(v); }
    }
  }
  // slivers with no area (zero-width triangles a shell can leave in a rim) are not openings
  const big = Math.max(...loops.map((l) => Math.abs(area(l))), 0);
  const real = loops.filter((l) => Math.abs(area(l)) > 1e-6 * big);
  real.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  return { loops: real, n, X, Y, o: fc.o };
}

export function installBoxlidMesh(FEATURES, lib) {
  const { fail, resolvePlane, bodyFaces, findFace } = lib;

  /** The one flat rim face's two loops, in the face's own 2D axes, plus the frame; fails in words. */
  function rimLoops(f, ctx) {
    if (!ctx.body) fail(t('boxlid.err.no_body'));
    const B = bodyFaces(ctx);
    const ref = f.faces[0];
    const fi = ref ? findFace(B.faces, ref) : -1;
    if (fi < 0) fail(t('boxlid.err.rim_gone'));
    const fc = B.faces[fi];
    if (fc.type !== 'plane') fail(t('boxlid.err.rim_flat'));
    const { loops: real, n, X, Y, o } = faceRing(B, fc);
    if (real.length !== 2) fail(t('boxlid.err.rim_loops'));
    return { outer: real[0], inner: real[1], n, X, Y, o };
  }

  FEATURES.boxlid = (f, ctx) => {
    const prob = boxlidProblem(f);
    if (prob) fail(t(prob[0], prob[1] || {}));
    const M = ctx.M, T = ctx.T;
    const res = Math.max(8, Math.min(720, Math.round(ctx.part.resolution || 64)));
    const n = Math.max(2, Math.round(res / 4));
    const cs = (poly) => T(new M.CrossSection([ccw(poly)], 'Positive'));
    const off = (c, d) => (d === 0 ? c : T(c.offset(d, 'Miter', 2, res)));
    const c = f.clearance, w = f.wall;
    let outer, opening, wallT = f.wall, frame;
    const opening2 = f.mode === 'opening';
    let rimBox = null, rim = null, ring = null;   // ring: the round opening's { cx, cy, r } (screw style), in the rim face's axes
    if (!opening2) {
      outer = cs(rrect(f.length, f.width, f.radius, n));
      opening = cs(rrect(f.length - 2 * w, f.width - 2 * w, Math.max(f.radius - w, 0), n));
      frame = resolvePlane(f.plane, ctx);
    } else {
      rim = rimLoops(f, ctx);
      if (f.style === 'screw') { ring = loopCircle(rim.inner); if (!ring) fail(t('boxlid.err.screw_round')); }
      const flip = (l) => l.map(([u, v]) => [u, -v]);   // printed turned over: mirrored
      outer = cs(flip(rim.outer)); opening = cs(flip(rim.inner));
      const o = outer.bounds(), i = opening.bounds();
      wallT = Math.max(1e-6, Math.min(i.min[0] - o.min[0], o.max[0] - i.max[0], i.min[1] - o.min[1], o.max[1] - i.max[1]));
      if (!(2 * c < Math.min(i.max[0] - i.min[0], i.max[1] - i.min[1]))) fail(t('boxlid.err.clearance'));
      const bb = ctx.body.boundingBox();
      rimBox = { min: [...bb.min], max: [...bb.max] };
    }
    // 0.16 MW.908: the walls between compartments, from just inside the floor to `top`, running a little into the box's walls
    const box2 = (x0, x1, y0, y1) => cs([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    const addDividers = (solid, top) => {
      if (!hasDividers(f)) return solid;
      const over = Math.min(f.wall, f.floor) / 2, keep = off(opening, over);
      const walls = dividerRects(f, over).map((q) => T(T(T(box2(...q).intersect(keep)).extrude(top - f.floor + over)).translate([0, 0, f.floor - over])));
      return T(M.Manifold.union([solid, ...walls]));
    };
    if (CAP_STYLES.includes(f.style)) {   // 0.15: the neck on the box and the cap over it, beside each other like every lid
      const hollow = addDividers(T(T(outer.extrude(f.height)).subtract(T(T(opening.extrude(f.height - f.floor + 1)).translate([0, 0, f.floor])))), f.height);
      const made = capSolids(M, T, f, hollow, { res });
      if (made.box.status() !== 'NoError' || made.lid.status() !== 'NoError' || made.box.isEmpty() || made.lid.isEmpty()) fail(t('boxlid.err.not_solid'));
      const q = made.lid.boundingBox();
      const moved = T(made.lid.translate([f.length / 2 + made.past + f.gap - q.min[0], 0, 0]));
      const both = T(M.Manifold.union([made.box, moved]));
      const placed = T(T(T(both.rotate([0, 0, f.angle || 0])).translate([f.at[0], f.at[1], 0])).transform(V.frameMatrix(frame)));
      ctx.candidates.set(f.id, []);
      return { tools: [{ m: placed, op: 'add', surfs: [] }] };
    }
    const T0 = f.thick, D = f.depth;
    const ext = (cross, h, z) => T(T(cross.extrude(h)).translate([0, 0, z]));
    const parts = [];
    const screw = f.style === 'screw';
    let sd = null, sock = null, plugC = [0, 0];
    if (screw) {
      // the thread's numbers (a round opening only): the socket goes into the box (wall), or onto the rim as a collar (opening mode: collar only)
      sd = opening2 ? screwDims(f, ring.r, wallT, true) : screwDims(f, (f.length - 2 * w) / 2, w);
      if (sd.error) fail(t(sd.error[0], sd.error[1] || {}));
      if (opening2) {
        const bb = ctx.body.boundingBox(), nn = rim.n;
        const room = Math.abs(nn[0]) * (bb.max[0] - bb.min[0]) + Math.abs(nn[1]) * (bb.max[1] - bb.min[1]) + Math.abs(nn[2]) * (bb.max[2] - bb.min[2]);
        if (sd.zone > room) fail(t('boxlid.err.depth', { max: +room.toPrecision(6) }));
        plugC = [ring.cx, -ring.cy];
      } else if (sd.zone > f.height - f.floor) fail(t('boxlid.err.depth', { max: +(f.height - f.floor).toPrecision(6) }));
      sock = screwSocket(M, T, sd, { res });
    }
    // 0.15 MW.644: the snap bead and the sliding lid (typed sizes only; boxlidProblem refused the rest)
    const snap = f.style === 'snap' ? snapOf(f) : null;
    const slide = f.style === 'slide' ? { ...slideFacts(f), ...slideOf(f) } : null;
    const rectCs = (x0, x1, y0, y1) => cs([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    // 0.16 MW.1018: the lid that slides on over the box. The grooves open at the box's low end (-x), where the lid's end skirt is.
    const over = f.style === 'slideover' ? slideOverFacts(f) : null;
    /** A (y, z) outline pushed along x from x0 to x1. */
    const alongX = (poly, x0, x1) => T(T(T(cs(poly).extrude(x1 - x0)).rotate([90, 0, 90])).translate([x0, 0, 0]));
    let slidePlate = null;
    if (slide) {
      const L = f.length, hw = f.width / 2 - w + slide.groove - c;
      const reach = T(M.CrossSection.union([off(opening, slide.groove - c), rectCs(-L / 2 - 1, 0, -hw, hw)]));
      slidePlate = T(T(reach.intersect(rectCs(-L / 2, L / 2 - w - c, -hw, hw))).intersect(outer));
    }
    const plateOut = (f.style === 'cap' || f.style === 'both') ? off(outer, c + wallT) : screw ? gripOutline(M, T, outer, f, sd.rPlug[1])
      : snap ? off(outer, c + snap.skirtWall) : slide ? slidePlate
      : over ? rectCs(-f.length / 2 - c - over.skirtWall, f.length / 2, -f.width / 2 - c - over.skirtWall, f.width / 2 + c + over.skirtWall) : outer;
    // 0.16 MW.908: a lid for each compartment (or each group), in a row in their order, turned over like the one lid (so y is mirrored)
    const lidBox = { add: [], cut: [] };   // 0.16 MW.1102: what the box gets for its lids (clips, catches, pockets)
    const lidRow = () => {
      const flipped = ([x0, x1, y0, y1]) => box2(x0, x1, -y1, -y0);
      const row = [], space = Math.max(f.gap / 2, LEAST_ROW_GAP);
      let at = 0;
      const kit = { M, T, res, n, outer, off }, spots = lidSpots(f);   // 0.16 MW.1102: what each lid carries
      for (const [pi, piece] of lidPieces(f).entries()) {
        const spot = spots[pi];
        const bits = [ext(T(flipped(piece.foot).intersect(outer)), T0, 0)];
        if (f.style === 'cap') bits.push(ext(T(capSkirt(kit, f, spot).mirror([0, 1])), f.depth, T0));
        if (f.style === 'plug' && isDoors(f)) {   // 0.16 MW.1606
          const step = doorStep(kit, f, spot, opening, wallT);
          if (step.isEmpty()) fail(t('boxlid.err.clearance'));
          bits.push(ext(T(step.mirror([0, 1])), D, T0));
        } else if (f.style === 'plug') for (const cell of piece.cells) {
          const room = T(flipped(cell).intersect(opening)), core = off(room, -c), inside = off(room, -c - wallT);
          if (core.isEmpty()) fail(t('boxlid.err.clearance'));
          bits.push(ext(inside.isEmpty() ? core : T(core.subtract(inside)), D, T0));
        }
        const cuts = [];
        if (f.lidHinge) { const hh = hingeHalves(kit, f, spot); bits.push(lidToPrint(kit, f, hh.lid)); lidBox.add.push(hh.box); }
        if (f.latch) { const lp = latchParts(kit, f, spot); bits.push(lp.lid); lidBox.add.push(lp.box); }
        if (f.lidMagnet) { const mp = magnetPockets(kit, f, spot); cuts.push(lidToPrint(kit, f, mp.lid)); lidBox.cut.push(mp.box); }
        if (f.lidLabel) cuts.push(lidToPrint(kit, f, labelRecess(kit, f, spot)));
        let one = bits.length === 1 ? bits[0] : T(M.Manifold.union(bits));
        if (cuts.length) one = T(one.subtract(T(M.Manifold.union(cuts))));
        const q = one.boundingBox();
        row.push(T(one.translate([at - q.min[0], -(q.min[1] + q.max[1]) / 2, 0])));
        at += q.max[0] - q.min[0] + space;
      }
      return T(M.Manifold.union(row));
    };
    const rowLid = !opening2 && separateLids(f) ? lidRow() : null;
    parts.push(rowLid || ext(plateOut, T0, 0));
    if (rowLid) { /* complete: the refusals leave only plate and step for separate lids */ }
    else if (screw) {
      const plug = T(screwPlug(M, T, sd, { z0: T0, res, ext: 0.4 }));
      parts.push(T(plug.translate([plugC[0], plugC[1], 0])));
    } else if (f.style === 'plug') {
      const core = off(opening, -c);
      const inner = off(opening, -c - wallT);
      const ring = inner.isEmpty() ? core : T(core.subtract(inner));
      if (core.isEmpty()) fail(t('boxlid.err.clearance'));
      parts.push(ext(ring, D, T0));
    } else if (f.style === 'cap' || f.style === 'both') {
      const skirt = T(off(outer, c + wallT).subtract(off(outer, c)));
      parts.push(ext(skirt, D, T0));
      if (f.style === 'both') { const core = off(opening, -c); if (core.isEmpty()) fail(t('boxlid.err.clearance')); parts.push(ext(core, D, T0)); }
    } else if (over) {   // skirts down both sides and the low end, a rail inside each side skirt (built plate down: z' = height + c + thick - z)
      const L = f.length, hw = f.width / 2, sw = over.skirtWall, x0 = -L / 2 - c - sw, up = f.height + c + T0;
      const hk = f.height + c - over.skirtFoot;
      for (const side of [-1, 1]) parts.push(ext(rectCs(x0, L / 2, ...[side * (hw + c), side * (hw + c + sw)].sort((a, b) => a - b)), hk, T0));
      parts.push(ext(rectCs(x0, -L / 2 - c, -hw - c - sw, hw + c + sw), hk, T0));
      const q = Math.SQRT2 * c, e = c + 0.02, tip = over.groove - c;
      const rail = [[-e, over.foot + q - e], [tip, over.foot + q + tip], [tip, over.top - q - tip], [-e, over.top - q + e]];   // (d, z)
      for (const side of [-1, 1]) parts.push(alongX(rail.map(([d, z]) => [side * (hw - d), up - z]), -L / 2 - c - 0.02, L / 2 - w - c));
    } else if (snap) {
      parts.push(ext(T(off(outer, c + snap.skirtWall).subtract(off(outer, c))), D, T0));
      const b = snap.bead, z = T0 + D - 3 * b, e = c + snap.skirtWall / 2;   // the bead reaches into the skirt's wall so the two are one solid
      parts.push(ringSolid(M, T, f.length, f.width, f.radius, n, [[e, z], [c, z], [c - b, z + b], [c - b, z + 2 * b], [c, z + 3 * b], [e, z + 3 * b]]));
    }
    let lid = parts.length === 1 ? parts[0] : T(M.Manifold.union(parts));
    if (screw && sd.hole > 0) {   // the open ring: the hole goes through the plug and the plate
      lid = T(lid.subtract(T(T(M.Manifold.cylinder(T0 + sd.lp + 2, sd.hole, sd.hole, res)).translate([plugC[0], plugC[1], -1]))));
    }
    if (slide) {
      const L = f.length, inW = f.width - 2 * w, px = -L / 2 + Math.max(w, f.radius);
      // a shallow scoop across the plate near the open end, for a finger nail to pull on
      const deep = Math.min(T0 / 2, 1.2), half = 4, R0 = (half * half + deep * deep) / (2 * deep), len = Math.min(14, inW * 0.6);
      const scoop = T(T(T(M.Manifold.cylinder(len, R0, R0, res, true)).rotate([90, 0, 0])).translate([px + 3 + half, 0, T0 + R0 - deep]));
      lid = T(lid.subtract(scoop));
      // a 45° ridge on each tongue: near the open end (the closing click), and near the inner end (0.16 MW.1696, a click at each divider)
      const h = slide.bump, wide = slide.groove - c;
      for (const x0 of [...(slide.click ? [px + 3 + h + c] : []), ...(slide.clickEach ? [clickStations(f).ridge] : [])]) {
        for (const side of [-1, 1]) {
          const y = side * (inW / 2 + wide / 2);
          const prism = T(T(T(new M.CrossSection([ccw([[-h, -0.05], [h, -0.05], [0, h]])], 'Positive')).extrude(wide, 0, 0, [1, 1], true)).rotate([90, 0, 0]));
          lid = T(M.Manifold.union([lid, T(prism.translate([x0, y, T0]))]));
        }
      }
    }
    let gasket = null;   // 0.16 MW.1569: { d (the seal's sizes), base (the outline the ring follows) }
    if (f.seal && (f.style === 'plug' || f.style === 'both')) {   // the groove for the cord, round the plug
      const bb = opening.bounds(), half = Math.min(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1]) / 2 - c;
      const sl = sealDims(f, { ring: f.style === 'plug' ? Math.min(wallT, half) : half });
      if (sl.error) fail(t(sl.error[0], sl.error[1] || {}));
      const core = off(opening, -c), inside = off(opening, -c - sl.cut);
      const band = T(off(core, 0.01).subtract(inside));
      lid = T(lid.subtract(ext(band, sl.width, T0 + (D - sl.width) / 2)));
      if (sl.kind === 'ring') gasket = { d: sl, base: core };
    }
    // 0.15 MW.740: latches (the hooks on the lid) and the stacking rim; typed sizes only (boxlidProblem refused the rest)
    const latch = f.latch && !opening2 && !rowLid ? latchFacts(f) : null;   // separate lids carry their own (boxlid-lids-mesh.js)
    const stack = f.stack && !opening2 ? stackOf(f) : null;
    // a prism of a (d, z) profile, `wide` along a side: d is measured outwards from the wall face of side (axis, sign)
    const onSide = (profile, wide, sign) => {
      const flat = T(T(T(new M.CrossSection([ccw(profile)], 'Positive')).extrude(wide, 0, 0, [1, 1], true)).rotate([90, 0, 0]));
      const turn = latch.axis === 'x' ? (sign > 0 ? 0 : 180) : (sign > 0 ? 90 : 270);
      return T(T(flat.translate([latch.half, 0, 0])).rotate([0, 0, turn]));
    };
    if (latch) {
      const p = latch.catch, a = latch.reach, arm = p + c, out = arm + latch.thick, z0 = T0 - Math.min(T0 / 2, 0.2), tip = T0 + a;
      for (const side of latch.sides) {
        const s = latch.axis === 'y' ? -side : side;   // the lid is printed turned over
        if (f.style === 'cap') lid = T(lid.subtract(onSide([[c - 0.05, T0], [c + wallT + 0.05, T0], [c + wallT + 0.05, T0 + D + 1], [c - 0.05, T0 + D + 1]], latch.width + 2 * LATCH_SLIT, s)));
        const tab = onSide([[-0.5, 0], [out, 0], [out, T0], [-0.5, T0]], latch.width, s);
        const hook = onSide([[arm, z0], [out, z0], [out, tip], [arm, tip], [c, tip - p], [c, tip - 2 * p], [arm, tip - 3 * p]], latch.width, s);
        lid = T(M.Manifold.union([lid, tab, hook]));
      }
    }
    if (stack) {
      const R = STACK_RIM;
      const ring = T(T(outer.subtract(cs(rrect(f.length - 2 * R, f.width - 2 * R, Math.max(f.radius - R, 0), n)))).intersect(plateOut));
      lid = T(M.Manifold.union([lid, ext(ring, stack.stackDepth + 0.01, -stack.stackDepth)]));
    }
    // 0.13 MW.94: screw posts. The post footprint is a circle bridged to its wall(s) by a web a post wide, clipped to the box's outline.
    const posts = !opening2 ? postCentres(f) : [];
    const pr = f.postD / 2;
    const disc = (r, x, y) => T(T(M.CrossSection.circle(r, res)).translate([x, y]));
    const sq = (x0, x1, y0, y1) => T(M.CrossSection.square([x1 - x0, y1 - y0]).translate([x0, y0]));
    const footprint = (px, py) => {
      const hl = f.length / 2 - w / 2, hw = f.width / 2 - w / 2;   // halfway into the wall: the web fuses with it
      const bits = [disc(pr, px, py)];
      if (Math.abs(px) > 1e-9) bits.push(px > 0 ? sq(px, hl, py - pr, py + pr) : sq(-hl, px, py - pr, py + pr));
      if (Math.abs(py) > 1e-9) bits.push(py > 0 ? sq(px - pr, px + pr, py, hw) : sq(px - pr, px + pr, -hw, py));
      return T(T(M.CrossSection.union(bits)).intersect(outer));
    };
    if (posts.length) {
      const flipV = (q) => [q[0], -q[1]];   // the lid is printed turned over
      const cut = posts.map((q) => flipV(q));
      if (f.style === 'plug' || f.style === 'both') {
        const zone = T(M.CrossSection.union(cut.map(([x, y]) => off(footprint(x, y), c))));
        lid = T(lid.subtract(ext(zone, D + 2, T0)));
      }
      const sc = SCREWS[f.postScrew];
      const holes = [];
      for (const [x, y] of cut) {
        const under = stack ? stack.stackDepth : 0;
        holes.push(T(T(M.Manifold.cylinder(T0 + D + 4 + under, sc.clear / 2, sc.clear / 2, res)).translate([x, y, -2 - under])));
        if (f.lidHole === 'countersunk') {
          const head = headD(f.postScrew), cone = (head - sc.clear) / 2, e = 1;   // a 90 degree cone, opening on the outside face (z = 0)
          holes.push(T(T(M.Manifold.cylinder(cone + e, head / 2 + e, sc.clear / 2, res)).translate([x, y, -e])));
        }
      }
      lid = T(lid.subtract(T(M.Manifold.union(holes))));
    }
    // 0.16 MW.908: the one lid's step (and core) is cut where the dividers stand, the clearance on each side
    if (!rowLid && !opening2 && hasDividers(f) && (f.style === 'plug' || f.style === 'both')) {
      const zones = dividerRects(f, 1).map(([x0, x1, y0, y1], i) => (i < cellsOf(f).nL - 1 ? box2(x0 - c, x1 + c, -y1, -y0) : box2(x0, x1, -y1 - c, -y0 + c)));
      lid = T(lid.subtract(ext(T(T(M.CrossSection.union(zones)).intersect(opening)), D + 2, T0)));
    }
    if (lid.status() !== 'NoError' || lid.isEmpty()) fail(t('boxlid.err.not_solid'));
    // 0.15 MW.740: a flat lid with a stacking rim and no hooks is turned over, rim up, so it prints without support
    let lidUp = 0;
    if (stack) {
      lidUp = stack.stackDepth;
      if (f.style === 'flat' && !latch) lid = T(T(lid.rotate([180, 0, 0])).translate([0, 0, T0]));
      else lid = T(lid.translate([0, 0, lidUp]));
    }
    const lb = latch || rowLid ? (() => { const q = lid.boundingBox(); return { min: q.min, max: q.max }; })() : plateOut.bounds();
    const lidW = lb.max[0] - lb.min[0], lidCx = (lb.max[0] + lb.min[0]) / 2, lidCy = (lb.max[1] + lb.min[1]) / 2;
    /** 0.16 MW.1569: the printed ring flat at z = 0, past `beside` along x. */
    const ringBeside = (beside) => {
      const [a, b] = ringEdges(gasket.d);
      const ring = T(off(gasket.base, b).subtract(off(gasket.base, a))), rb = ring.bounds(), q = beside.boundingBox();
      ringAlone = ringMesh(ext(T(ring.translate([-(rb.min[0] + rb.max[0]) / 2, -(rb.min[1] + rb.max[1]) / 2])), ringRise(gasket.d), 0));
      return ext(T(ring.translate([q.max[0] + Math.max(f.gap, RING_GAP) - rb.min[0], -(rb.min[1] + rb.max[1]) / 2])), ringRise(gasket.d), 0);
    };
    /** The ring by itself for Save the ring: centred, flat on the plate, in the model's axes (y up). Plain arrays, kept with the step's result. */
    let ringAlone = null;
    const ringMesh = (solid) => {
      const g = solid.getMesh(), np = g.numProp, positions = new Float32Array((g.vertProperties.length / np) * 3);
      for (let i = 0; i < positions.length / 3; i++) positions.set([g.vertProperties[i * np], g.vertProperties[i * np + 2], -g.vertProperties[i * np + 1]], i * 3);
      return { positions, indices: Uint32Array.from(g.triVerts) };
    };
    const tools = [];
    if (!opening2) {
      const ang = f.angle || 0;
      const L = f.length;
      const h = f.height, fl = f.floor;
      const wallThread = screw && sd.where === 'wall';
      let boxM = T(T(outer.extrude(h)).subtract(T(T(opening.extrude(h - fl - (wallThread ? sd.zone : 0))).translate([0, 0, fl]))));
      if (screw) {
        if (wallThread) boxM = T(boxM.subtract(T(sock.cut.translate([0, 0, h]))));
        else boxM = T(M.Manifold.union([boxM, T(sock.add.translate([0, 0, h]))]));
      }
      const zc = (r, h, x, y, z) => T(T(M.Manifold.cylinder(h, r, r, res)).translate([x, y, z]));
      const adds = [], subs = [];
      if (posts.length) {
        const top = postTop(f), zb = fl / 2;   // starts inside the floor so the post is one solid with it
        for (const [x, y] of posts) adds.push(ext(footprint(x, y), top - zb, zb));
        const hd = f.postHole === 'tap' ? SCREWS[f.postScrew].tap : f.postHoleD;
        for (const [x, y] of posts) subs.push(zc(hd / 2, f.postDepth + 1, x, y, top - f.postDepth));
      }
      const mc = mountCentres(f);
      if (mc.length) {
        const top = fl + f.mountH, zb = fl / 2;
        const md = f.mountHole === 'tap' ? SCREWS[f.postScrew].tap : f.mountHoleD;
        for (const [x, y] of mc) { adds.push(zc(f.mountD / 2, top - zb, x, y, zb)); subs.push(zc(md / 2, f.mountDepth + 1, x, y, top - f.mountDepth)); }
      }
      if (adds.length) boxM = T(M.Manifold.union([boxM, ...adds]));
      if (subs.length) boxM = T(boxM.subtract(T(M.Manifold.union(subs))));
      boxM = addDividers(boxM, slide ? slide.sill : h);   // MW.908 (a sliding lid runs above them)
      if (rowLid) {   // 0.16 MW.1102: the lip for cap lids, the hinge clips and latch catches, then the magnet pockets
        const adds = [...lidBox.add];
        if (f.style === 'cap') adds.push(ext(capLip({ M, T, res, n, outer, off }, f), f.depth + 0.01, h - 0.01));
        const rest = f.style === 'cap' && isDoors(f) ? doorRest({ M, T }, f) : null;   // 0.16 MW.1606
        if (rest) adds.push(rest);
        if (adds.length) boxM = T(M.Manifold.union([boxM, ...adds]));
        if (lidBox.cut.length) boxM = T(boxM.subtract(T(M.Manifold.union(lidBox.cut))));
      }
      if (snap) {   // the groove the bead clicks into, round the box's outside (the bead's shape, the clearance away)
        const b = snap.bead, z = h - D;
        boxM = T(boxM.subtract(ringSolid(M, T, L, f.width, f.radius, n, [[0, z], [-b, z + b], [-b, z + 2 * b], [0, z + 3 * b], [1, z + 3 * b], [1, z]])));
      }
      if (over) {   // the two outside grooves, open at the low end and stopping a wall short of the far end
        const hw = f.width / 2, g = over.groove;
        const section = [[-1, over.foot - 1], [g, over.foot + g], [g, over.top - g], [-1, over.top + 1]];   // (d, z)
        for (const side of [-1, 1]) boxM = T(boxM.subtract(alongX(section.map(([d, z]) => [side * (hw - d), z]), -L / 2 - 1, L / 2 - w)));
      }
      if (slide) {
        const hw = f.width / 2 - w + slide.groove, far = L / 2 - w;
        const track = T(M.CrossSection.union([T(off(opening, slide.groove).intersect(rectCs(-L, far, -hw, hw))), rectCs(-L / 2 - 1, 0, -hw, hw)]));
        boxM = T(boxM.subtract(ext(track, slide.channel, slide.sill)));
        boxM = T(boxM.subtract(ext(rectCs(-L / 2 - 1, -L / 2 + w + 0.01, -hw, hw), h - slide.sill + 1, slide.sill)));   // the open end
        // the dimples the ridges drop into, in the roof of the grooves: the closing click's, then the shut place and each divider's (MW.1696)
        const bh = slide.bump + c, wide = slide.groove + 0.02;
        const each = slide.clickEach ? clickStations(f) : null;
        for (const x0 of [...(slide.click ? [-L / 2 + Math.max(w, f.radius) + 3 + slide.bump + c] : []), ...(each ? [each.shut, ...each.stations.map((q) => q.x)] : [])]) {
          for (const side of [-1, 1]) {
            const y = side * (f.width / 2 - w + slide.groove / 2 - 0.01);
            const prism = T(T(T(new M.CrossSection([ccw([[-bh, 0], [bh, 0], [0, bh]])], 'Positive')).extrude(wide, 0, 0, [1, 1], true)).rotate([90, 0, 0]));
            boxM = T(boxM.subtract(T(prism.translate([x0, y, slide.sill + T0]))));
          }
        }
      }
      if (f.seal && (snap || screw)) {   // the groove for the cord in the flat of the rim (cut last, so posts and the collar do not refill it)
        const sl = sealDims(f, sealRoom(f, w, sd));
        if (sl.error) fail(t(sl.error[0], sl.error[1] || {}));
        const band = T(off(outer, -(sl.mid - sl.width / 2)).subtract(off(outer, -(sl.mid + sl.width / 2))));
        boxM = T(boxM.subtract(ext(band, sl.depth + 1, h - sl.depth)));
        if (sl.kind === 'ring') gasket = { d: sl, base: outer };
      }
      if (latch) {   // the catches, 45° above and below, a little into the wall so the two are one solid
        const p = latch.catch, z = h - latch.reach;
        for (const side of latch.sides) boxM = T(M.Manifold.union([boxM, onSide([[-0.2, z + 5 * p], [0, z + 5 * p], [p, z + 4 * p], [p, z + 3 * p], [0, z + 2 * p], [-0.2, z + 2 * p]], latch.width, side)]));
      }
      if (stack) {   // the foot: the bottom inset so that another lid's rim goes round it, the typed gap away
        const q = STACK_RIM + stack.stackGap;
        const band = T(off(outer, 1).subtract(cs(rrect(L - 2 * q, f.width - 2 * q, Math.max(f.radius - q, 0), n))));
        boxM = T(boxM.subtract(ext(band, stack.stackDepth + 1, -1)));
      }
      if (boxM.status() !== 'NoError' || boxM.isEmpty()) fail(t('boxlid.err.not_solid'));
      const past = latch && latch.axis === 'x' && latch.sides.includes(1) ? latch.catch : 0;   // the box's own catch counts in the gap
      lid = T(lid.translate([L / 2 + past + f.gap + lidW / 2 - lidCx, -lidCy, 0]));
      const both = T(M.Manifold.union(gasket ? [boxM, lid, ringBeside(lid)] : [boxM, lid]));
      const placed = T(T(T(both.rotate([0, 0, ang])).translate([f.at[0], f.at[1], 0])).transform(V.frameMatrix(frame)));
      tools.push({ m: T(placed), op: 'add', surfs: [] });
    } else {
      // on the build plane (the world's top plane), right of the part: x from the part's right side + gap, resting at the part's lowest point
      const top = V.BASE_PLANES.top;
      const px = rimBox.max[0] + f.gap + lidW / 2, pz = (rimBox.min[2] + rimBox.max[2]) / 2;
      let local = T(lid.translate([-lidCx, -lidCy, 0]));
      if (gasket) local = T(M.Manifold.union([local, ringBeside(local)]));   // a loose piece of the lid's tool
      const m = T(T(local.transform(V.frameMatrix({ ...top, o: [px, rimBox.min[1], pz] }))));
      tools.push({ m, op: 'add', surfs: [] });
      if (screw) {   // the matching collar inside the rim, fused with the part (axes of the rim face; its z is the face's outward normal)
        const o = V.add(rim.o, V.add(V.mul(rim.X, ring.cx), V.mul(rim.Y, ring.cy)));
        tools.push({ m: T(T(sock.add).transform(V.frameMatrix({ x: rim.X, y: rim.Y, n: rim.n, o }))), op: 'add', surfs: [] });
      }
    }
    ctx.candidates.set(f.id, []);
    return { tools, ...(ringAlone ? { info: { ring: ringAlone } } : {}) };
  };
}
