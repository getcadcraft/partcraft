/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wallmount-mesh.js — 0.15 MW.645: the mesh kernel's wall mounts and zip-tie pieces (kinds of Printed hardware; the data and rules are in wallmount.js).
 * wallmountTools(f, ctx, lib) → the feature result of FEATURES.hardware. The piece is built in its own frame (x, y in the plane, centred on the point)
 * with z = depth into the part for a cut and z = height above the plane for an added piece, then turned by the angle and put on the plane.
 * Before a cut (and before adding onto a face) the part is measured under the footprint: a ray into the part from each sample point must enter the
 * part at the face (else the footprint is off the face) and reads the material up to where it leaves it (the wall).
 */
import * as V from './vec.js';
import { wallmountProblem, keyholeGeometry, cleatGeometry, zipGeometry, pegGeometry, pegLocked, lockGeometry, tongueGeometry, pegPlaceStrings, wireGeometry, joinPlateGeometry, joinSlotGeometry, joinClipGeometry, slotGeometry, wallPegGeometry } from './wallmount.js';
import { boardPlan, boardSides, BOARD_PIECE_GAP } from './boardpanel.js';
import { lineHits } from './seatpad.js';
import * as MF from './meshfaces.js';
import { slotPegSolid } from './slotpeg-mesh.js';   // 0.16 MW.1591
import { t } from './i18n.js';

const R6 = (v) => +Number(v).toPrecision(6);
const LIFT = 0.01;   // mm the rays start outside the face
const TOL = 1e-4;    // the mesh keeps 32-bit vertices

export function wallmountTools(f, ctx, lib) {
  const { fail, resolvePlane, screws } = lib, M = ctx.M, T = ctx.T;
  const prob = wallmountProblem(f, (v) => Number.isFinite(v) && v > 0, (v) => Number.isFinite(v) && v >= 0, screws, lib.holeOf);
  if (prob) fail(t(prob[0], prob[1] || {}));
  const frame = resolvePlane(f.plane, ctx);
  const res = Math.max(8, Math.min(720, Math.round(ctx.part.resolution || 64)));
  const E = 1e-3;
  const cut = f.op === 'cut';
  const poly = (loops) => T(new M.CrossSection(loops, 'Positive'));
  const rectPts = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const rect = (x0, y0, x1, y1) => poly([rectPts(x0, y0, x1, y1)]);
  const circle = (r, cx = 0, cy = 0) => Array.from({ length: res }, (_, i) => [cx + r * Math.cos(2 * Math.PI * i / res), cy + r * Math.sin(2 * Math.PI * i / res)]);
  const prism = (cs, z0, z1) => T(T(cs.extrude(z1 - z0)).translate([0, 0, z0]));
  /** A section drawn in (y, z), pushed along x, centred. */
  const along = (cs, len) => T(T(T(cs.extrude(len)).rotate([90, 0, 90])).translate([-len / 2, 0, 0]));
  const union = (list) => (list.length === 1 ? list[0] : T(M.Manifold.union(list)));

  // ---- the part under the footprint, in the piece's own frame
  let probe = null;
  const measure = () => {
    if (!ctx.body || ctx.body.isEmpty?.()) fail(t('hardware.err.mount_nopart'));
    const gm = ctx.body.getMesh(), np = gm.numProp, nv = gm.vertProperties.length / np;
    const into = f.reverse ? 1 : -1, a = (f.angle || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const P = new Float64Array(nv * 3);
    for (let i = 0; i < nv; i++) {
      const w = [gm.vertProperties[i * np] - frame.o[0], gm.vertProperties[i * np + 1] - frame.o[1], gm.vertProperties[i * np + 2] - frame.o[2]];
      const u = V.dot(w, frame.x) - f.at[0], v = V.dot(w, frame.y) - f.at[1];
      P[i * 3] = u * ca + v * sa; P[i * 3 + 1] = v * ca - u * sa; P[i * 3 + 2] = into * V.dot(w, frame.n);
    }
    /** The material under (x, y) from the face to where the ray leaves the part; null when the point is not on the face. `into` < 0 mirrors the frame. */
    probe = (x, y) => {
      const hits = lineHits(P, gm.triVerts, [x, y, -LIFT], [0, 0, 1]).map((h) => ({ t: h.t, out: into > 0 ? h.up : !h.up }));
      const inAt = hits.find((h) => !h.out && Math.abs(h.t - LIFT) < 1e-3);
      if (!inAt) return null;
      const out = hits.find((h) => h.out && h.t > inAt.t + TOL);
      return out ? out.t - inAt.t : null;
    };
  };
  /** Sample points of a rectangle (its edges and a grid inside). */
  const rectSamples = (x0, y0, x1, y1) => {
    const pts = [], n = 12;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) pts.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * j / n]);
    return pts;
  };
  /** Sample points of a stadium of radius r from (0, 0) to (0, len). */
  const stadiumSamples = (r, len) => {
    const pts = [];
    for (const k of [1, 0.6, 0.2]) {
      for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; pts.push([k * r * Math.cos(a), len + k * r * Math.sin(a)], [k * r * Math.cos(a), -k * r * Math.sin(a)]); }
      for (let i = 0; i <= 12; i++) pts.push([k * r, len * i / 12], [-k * r, len * i / 12]);
    }
    for (let i = 0; i <= 12; i++) pts.push([0, len * i / 12]);
    return pts;
  };
  /** Every sample must be on the face; → { least, most } material. */
  const under = (pts, offKey, vals) => {
    let least = Infinity, most = 0;
    for (const [x, y] of pts) {
      const d = probe(x, y);
      if (d === null) fail(t(offKey, vals));
      least = Math.min(least, d); most = Math.max(most, d);
    }
    return { least, most };
  };
  /** The wall left behind a pocket `depth` deep must be at least f.wall; → the info for the panel. `margin` points must only be on the face. */
  const skin = (inner, margin, depth) => {
    measure();
    under(margin, 'hardware.err.mount_off', {});
    const { least } = under(inner, 'hardware.err.mount_off', {});
    if (least < depth + f.wall - TOL) fail(t('hardware.err.mount_thin', { thick: R6(+least.toFixed(3)), depth: R6(depth), left: R6(Math.max(0, +(least - depth).toFixed(3))), wall: R6(f.wall) }));
    return { thick: R6(+least.toFixed(3)), depth: R6(depth), left: R6(+(least - depth).toFixed(3)) };
  };

  /** 0.15 MW.794: a disc of radius r around (cx, cy), for the footprint test. */
  const discSamples = (cx, cy, r) => {
    const pts = [[cx, cy]];
    for (let i = 0; i < 24; i++) { const a = Math.PI * i / 12; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    return pts;
  };
  const onFace = (pts) => pts.every(([x, y]) => probe(x, y) !== null);
  /** 0.15 MW.794: an upper peg at u: straight along +z, then up (+y) on a circle of radius g.radius; a polygon of radius r swept along that line. */
  const bentPeg = (u, g) => {
    const r = g.d / 2, R = g.radius, rings = [];
    const steps = Math.max(8, Math.ceil(res * g.turn / (2 * Math.PI)));
    const ring = (y, z, a) => Array.from({ length: res }, (_, i) => {
      const b = 2 * Math.PI * i / res, c = r * Math.cos(b), s = r * Math.sin(b);
      return [u + c, y + s * Math.cos(a), z - s * Math.sin(a)];
    });
    rings.push(ring(0, -E, 0));
    for (let k = 0; k <= steps; k++) { const a = g.turn * k / steps; rings.push(ring(R * (1 - Math.cos(a)), g.straight + R * Math.sin(a), a)); }
    const verts = rings.flat(), tris = [], at = (k, i) => k * res + (i % res);
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < res; i++) tris.push(at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k, i), at(k + 1, i + 1), at(k + 1, i));
    const last = rings.length - 1, c0 = verts.length, c1 = c0 + 1, a = g.turn;
    verts.push([u, 0, -E], [u, R * (1 - Math.cos(a)), g.straight + R * Math.sin(a)]);
    for (let i = 0; i < res; i++) tris.push(c0, at(0, i + 1), at(0, i), c1, at(last, i), at(last, i + 1));
    return T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(verts.flat()), triVerts: Uint32Array.from(tris) })));
  };

  /** 0.15: a flat tongue at u: a tongueT x tongueW section swept straight along +z, then up (+y) or down on a circle of radius g.radius. */
  const bentTongue = (u, g) => {
    const x = g.th / 2, y = g.w / 2, R = g.radius, rings = [];
    const steps = Math.max(8, Math.ceil(res * g.turn / (2 * Math.PI)));
    const ring = (cy, z, a) => [[x, y], [-x, y], [-x, -y], [x, -y]].map(([c, s]) => [c, cy + s * Math.cos(a), z - s * Math.sin(a)]);
    rings.push(ring(0, -E, 0));
    for (let k = 0; k <= steps; k++) { const a = g.turn * k / steps; rings.push(ring(R * (1 - Math.cos(a)), g.straight + R * Math.sin(a), a)); }
    const verts = rings.flat(), tris = [], at = (k, i) => k * 4 + (i % 4);
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < 4; i++) tris.push(at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k, i), at(k + 1, i + 1), at(k + 1, i));
    const last = rings.length - 1;
    tris.push(at(0, 0), at(0, 2), at(0, 1), at(0, 0), at(0, 3), at(0, 2), at(last, 0), at(last, 1), at(last, 2), at(last, 0), at(last, 2), at(last, 3));
    let one = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(verts.flat()), triVerts: Uint32Array.from(tris) })));
    if (f.turnDir === 'down') one = T(one.mirror([0, 1, 0]));
    return T(one.translate([u, 0, 0]));
  };

  /** The perforated board: each piece is its outline less the round holes, pushed to the thickness, with its bosses and screw holes; pieces lie apart. */
  const boardSolid = () => {
    const sides = boardSides(res), plan = boardPlan(f, { holeOf: lib.holeOf, screws }, sides);
    if (plan.err) fail(t(plan.err[0], plan.err[1] || {}));
    const ring = (cx, cy, r) => Array.from({ length: sides }, (_, i) => [cx + r * Math.cos(2 * Math.PI * i / sides), cy + r * Math.sin(2 * Math.PI * i / sides)]);
    // a slot: two half circles on the ends of its longer side
    const stadium = (cx, cy) => {
      const upright = f.slotH >= f.slotW, r = Math.min(f.slotW, f.slotH) / 2, half = Math.abs(f.slotH - f.slotW) / 2, k = sides / 2, pts = [];
      for (const end of [1, -1]) for (let i = 0; i <= k; i++) {
        const a = Math.PI * i / k + (end > 0 ? 0 : Math.PI) + (upright ? 0 : -Math.PI / 2);
        const p = [cx + (upright ? 0 : end * half) + r * Math.cos(a), cy + (upright ? end * half : 0) + r * Math.sin(a)], q = pts[pts.length - 1];
        if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9) pts.push(p);
      }
      if (Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-9) pts.pop();
      return pts;
    };
    const W = f.width / 2, H = f.height / 2, r = plan.radius, n = Math.max(3, sides / 4), outline = [];
    if (r > 0) {
      [[W - r, -H + r, -0.5], [W - r, H - r, 0], [-W + r, H - r, 0.5], [-W + r, -H + r, 1]].forEach(([cx, cy, a0]) => {
        for (let i = 0; i <= n; i++) { const a = Math.PI * (a0 + 0.5 * i / n), p = [cx + r * Math.cos(a), cy + r * Math.sin(a)], q = outline[outline.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9) outline.push(p); }
      });
    } else outline.push(...rectPts(-W, -H, W, H));
    const whole = poly([outline]), nc = plan.cutsX.length, nr = plan.cutsY.length;
    const list = plan.pieces.map((p) => {
      const inside = (x, y) => x > p.x0 && x < p.x1 && y > p.y0 && y < p.y1;
      const shape = nc || nr ? T(whole.intersect(rect(p.x0, p.y0, p.x1, p.y1))) : whole;
      const holes = plan.holes.filter(([x, y]) => inside(x, y)).map(([x, y]) => (plan.slot ? stadium(x, y) : ring(x, y, f.holeD / 2)));
      for (const q of plan.openings) if (inside(q[0][0], q[0][1])) holes.push(q);   // 0.16 MW.1271: cut in the same subtraction as the holes
      let body = prism(holes.length ? T(shape.subtract(poly(holes))) : shape, 0, f.boardT);
      const screwsHere = plan.screws.filter((q) => inside(q.x, q.y));
      if (screwsHere.length) {
        const h = plan.hole, top = f.boardT + (plan.bossD > 0 ? f.standoff : 0);
        if (plan.bossD > 0) body = T(body.add(prism(poly(screwsHere.map((q) => ring(q.x, q.y, plan.bossR))), f.boardT - E, top)));
        // one turned cutter per screw: the countersink opens on the front face (z = 0), where the screw head sits. (A cone and a cylinder joined here
        // would touch along a ring and leave zero-width triangles, which an STL file welds into open edges.)
        const rh = h.hd / 2, profile = h.depth > 0 ? [[0, -E], [h.dk / 2 + E, -E], [rh, h.depth], [rh, top + E], [0, top + E]] : [[0, -E], [rh, -E], [rh, top + E], [0, top + E]];
        const cutter = T(poly([profile]).revolve(sides));
        body = T(body.subtract(union(screwsHere.map((q) => T(cutter.translate([q.x, q.y, 0]))))));
      }
      return T(body.translate([(p.col - nc / 2) * BOARD_PIECE_GAP, (p.row - nr / 2) * BOARD_PIECE_GAP, 0]));
    });
    return union(list);
  };

  /** The keyhole's cut, entry at (0, 0), the slot running toward +y: the opening through the lip, then the wider pocket behind it. */
  const keySlot = (g) => {
    const R = g.entry / 2, L = g.travel;
    const face = T(M.CrossSection.union([poly([circle(R)]), rect(-g.slot / 2, 0, g.slot / 2, L), poly([circle(g.slot / 2, 0, L)])]));
    const behind = T(M.CrossSection.union([poly([circle(R)]), rect(-R, 0, R, L), poly([circle(R, 0, L)])]));
    return union([prism(face, -E, g.lip + E), prism(behind, g.lip, g.depth)]);
  };

  let m, info = null, faces = null;   // faces: the wall peg's named flat and round faces, in the piece's own frame → surfaces in the part's
  if (f.kind === 'boardpegs') pegPlaceStrings();
  if (f.kind === 'boardpegs' && f.pegStyle === 'pegs') {   // 0.15 MW.794
    const g = pegGeometry(f), r = g.d / 2;
    if (f.op === 'add' && f.plane.kind === 'face') {
      measure();
      const fits = (list) => list.every(([u, v]) => onFace(discSamples(u, v, r - E)));
      const top = g.places.filter((q) => q.row === 0).map((q) => [q.u, q.v]), below = g.places.filter((q) => q.row > 0).map((q) => [q.u, q.v]);
      if (!fits(top)) {
        if (f.columns > 1 && onFace(discSamples(0, 0, r - E))) fail(t('hardware.err.peg_wide', { n: f.columns, need: R6((f.columns - 1) * f.spacing + g.d) }));
        fail(t('hardware.err.peg_off'));
      }
      if (!fits(below)) {
        const deep = Math.max(...g.places.map((q) => q.row));
        fail(f.places === undefined ? t('hardware.err.peg_short', { need: R6(f.spacing + g.d), spacing: R6(f.spacing) })
          : t('hardware.err.peg_rows_short', { need: R6(deep * f.spacing + g.d), row: deep + 1 }));
      }
      if (pegLocked(f)) {   // 0.16: each tongue's root, one spacing up
        const k = lockGeometry(f), x = k.w / 2 - E;
        if (!k.at.every(([u, v]) => onFace(rectSamples(u - x, v + k.bottom + E, u + x, v + k.top - E)))) fail(t('hardware.err.peg_lock_off', { need: R6(+(f.spacing + k.top).toFixed(2)), spacing: R6(f.spacing) }));
      }
    }
    const list = g.hooks.map(([u, v]) => (v ? T(bentPeg(u, g).translate([0, v, 0])) : bentPeg(u, g)));
    for (const [u, v] of g.pegs) list.push(T(T(M.Manifold.cylinder(g.lowerL + E, r, r, res)).translate([u, v, -E])));
    if (pegLocked(f)) {   // 0.16: the tongue's side view in (y, z), with the catch's two 45° slopes on top, pushed to its width
      const k = lockGeometry(f), z0 = k.peak - k.c;
      const side = poly([[[k.bottom, -E], [k.top, -E], [k.top, z0], [k.top + k.c, k.peak], [k.top, k.length], [k.bottom, k.length]]]);
      for (const [u, v] of k.at) list.push(T(along(side, k.w).translate([u, v, 0])));
    }
    m = union(list);
  } else if (f.kind === 'boardpegs' && f.pegStyle === 'slots') {   // 0.15: flat tongues through slots
    const g = tongueGeometry(f), x = g.th / 2 - E, y = g.w / 2 - E;
    if (f.op === 'add' && f.plane.kind === 'face') {
      measure();
      const fits = (list) => list.every(([u, v]) => onFace(rectSamples(u - x, v - y, u + x, v + y)));
      const top = g.places.filter((q) => q.row === 0).map((q) => [q.u, q.v]), below = g.places.filter((q) => q.row > 0).map((q) => [q.u, q.v]);
      if (!fits(top)) {
        if (f.columns > 1 && onFace(rectSamples(-x, -y, x, y))) fail(t('hardware.err.peg_wide', { n: f.columns, need: R6((f.columns - 1) * f.spacing + g.th) }));
        fail(t('hardware.err.tongue_off'));
      }
      if (!fits(below)) {
        const deep = Math.max(...g.places.map((q) => q.row));
        fail(f.places === undefined ? t('hardware.err.tongue_lower_off', { need: R6(f.spacingUp + g.w), spacing: R6(f.spacingUp) })
          : t('hardware.err.peg_rows_short', { need: R6(deep * f.spacingUp + g.w), row: deep + 1 }));
      }
    }
    const list = g.hooks.map(([u, v]) => (v ? T(bentTongue(u, g).translate([0, v, 0])) : bentTongue(u, g)));
    for (const [u, v] of g.pegs) list.push(T(T(M.Manifold.cube([g.th, g.w, g.lowerL + E])).translate([u - g.th / 2, v - g.w / 2, -E])));
    m = union(list);
  } else if (f.kind === 'boardpegs') {   // 0.15 MW.794: the wire hook, drawn in (y, z) and pushed along the wire
    const g = wireGeometry(f), w = f.wall, s = g.slot, W = f.width, half = Math.max(4, Math.ceil(res / 2));
    const x = W / 2 - E, restY0 = g.restAt - g.lip, restY1 = g.restAt + g.lip;
    if (f.op === 'add' && f.plane.kind === 'face') {
      measure();
      if (!onFace(rectSamples(-x, -g.lip + E, x, g.top - E))) fail(t('hardware.err.wire_off', { width: R6(W), height: R6(g.top + g.lip) }));
      if (f.lower && !onFace(rectSamples(-x, restY0 + E, x, restY1 - E))) fail(t('hardware.err.wire_short', { need: R6(f.spacing + g.lip + g.top), spacing: R6(f.spacing) }));
    }
    const arc = Array.from({ length: half + 1 }, (_, i) => { const a = Math.PI * i / half; return [(s / 2) * Math.sin(a), w + s / 2 + (s / 2) * Math.cos(a)]; });
    const list = [along(poly([[[-g.lip, -E], [g.top, -E], [g.top, g.depth], [-g.lip, g.depth], [-g.lip, w + s], ...arc, [-g.lip, w]]]), W)];
    if (f.lower) list.push(along(rect(restY0, -E, restY1, g.restH), W));
    m = union(list);
  } else if (f.kind === 'boardpanel') {   // 0.15: a perforated board, lying as it prints (front face on the plane, bosses up)
    m = boardSolid();
  } else if (f.kind === 'boardjoiner' && f.joinStyle === 'plate' && f.joinFor === 'slots') {   // 0.16 MW.1066: the plate flat on the plane, a flat tongue standing square on it for each slot, its tip chamfered
    const g = joinSlotGeometry(f), x = g.width / 2, y = g.height / 2, c = g.lead, body = g.tongueL - c;
    const tongue = ([u, v]) => {
      const base = T(T(rect(u - g.w / 2, v - g.h / 2, u + g.w / 2, v + g.h / 2).extrude(body + E)).translate([0, 0, g.thick - E]));
      if (!(c > 0)) return base;
      const tip = T(T(rect(-g.w / 2, -g.h / 2, g.w / 2, g.h / 2).extrude(c, 0, 0, [(g.w - 2 * c) / g.w, (g.h - 2 * c) / g.h])).translate([u, v, g.thick + body]));
      return union([base, tip]);
    };
    m = union([prism(rect(-x, -y, x, y), 0, g.thick), ...g.tongues.map(tongue)]);
  } else if (f.kind === 'boardjoiner' && f.joinStyle === 'plate') {   // 0.15 MW.805: the plate flat on the plane, the pegs standing on it
    const g = joinPlateGeometry(f), r = g.d / 2, x = g.width / 2, y = g.height / 2;
    m = union([prism(rect(-x, -y, x, y), 0, g.thick), ...g.pegs.map(([u, v]) => T(T(M.Manifold.cylinder(g.pegL + E, r, r, res)).translate([u, v, g.thick - E])))]);
  } else if (f.kind === 'boardjoiner') {   // 0.15 MW.805: the clip lies on its back, the channel open upward, its length across the seam
    const g = joinClipGeometry(f);
    m = along(T(rect(-g.outW / 2, 0, g.outW / 2, g.outH).subtract(rect(-g.inside / 2, f.wall, g.inside / 2, g.outH + E))), g.length);
  } else if (f.kind === 'keyhole') {
    const g = keyholeGeometry(f, screws), R = g.entry / 2, L = g.travel;
    info = { mount: skin(stadiumSamples(R, L), stadiumSamples(R + f.wall - E, L), g.depth) };
    m = keySlot(g);
  } else if (f.kind === 'slotback') {   // 0.16: the keyhole's slot at every grid place
    const g = slotGeometry(f), R = g.entry / 2, L = g.travel;
    const at = (list) => g.at.flatMap(([u, v]) => list.map(([x, y]) => [x + u, y + v]));
    info = { mount: skin(at(stadiumSamples(R, L)), at(stadiumSamples(R + f.wall - E, L)), g.depth) };
    const one = keySlot(g);
    m = union(g.at.map(([u, v]) => T(one.translate([u, v, 0]))));
  } else if (f.kind === 'wallpeg') {   // 0.16: the pegs stand on z = 0 (their bases, or one bar), the screw holes countersunk from the head
    const g = wallPegGeometry(f, screws), B = f.baseD / 2, z0 = f.op === 'add' ? -E : 0, top = g.height;
    const post = (r, a, b, u, r1 = r) => T(T(M.Manifold.cylinder(b - a, r, r1, res)).translate([u, 0, a]));
    if (f.op === 'add' && f.plane.kind === 'face') {
      measure();
      const ends = f.strip && g.at.length > 1 ? rectSamples(g.at[0], -B + E, g.at[g.at.length - 1], B - E) : [];
      if (!onFace([...g.at.flatMap((u) => discSamples(u, 0, B - E)), ...ends])) fail(t('hardware.err.wallpeg_off'));
    }
    const list = g.at.map((u) => union([post(f.neckD / 2, f.baseT - E, f.baseT + g.neckL + E, u), post(f.headD / 2, f.baseT + g.neckL, top, u)]));
    if (f.strip && g.at.length > 1) {
      const a = g.at[0], b = g.at[g.at.length - 1];
      list.push(prism(T(M.CrossSection.union([poly([circle(B, a, 0)]), rect(a, -B, b, B), poly([circle(B, b, 0)])])), z0, f.baseT));
    } else for (const u of g.at) list.push(post(B, z0, f.baseT, u));
    const holes = g.at.flatMap((u) => [post(g.hole / 2, z0 - E, top + E, u), post(g.hole / 2, top - g.sinkDepth, top + E, u, g.sink / 2 + E)]);
    m = T(union(list).subtract(union(holes)));
    faces = (at, dir) => {
      const up = dir([0, 0, 1]), name = (s) => `${f.id}.${s}`;   // i18n-ignore: a face name (identifier)
      const out = [['bottom', z0, -1], ['basetop', f.baseT, 1], ['underhead', f.baseT + g.neckL, -1], ['top', top, 1]].map(([s, z, way]) => MF.plane(name(s), up.map((v) => v * way), at([0, 0, z])));
      const bar = f.strip && g.at.length > 1;
      g.at.forEach((u, i) => {
        out.push(MF.cylinder(name('neck:' + i), at([u, 0, 0]), up, f.neckD / 2), MF.cylinder(name('head:' + i), at([u, 0, 0]), up, f.headD / 2),
          MF.cylinder(name('bore:' + i), at([u, 0, 0]), up, g.hole / 2), MF.cone(name('sink:' + i), at([u, 0, top - g.sinkDepth - g.hole / 2]), up, 1));
        if (!bar || i === 0 || i === g.at.length - 1) out.push(MF.cylinder(name('base:' + i), at([u, 0, 0]), up, B));
      });
      if (bar) for (const way of [-1, 1]) out.push(MF.plane(name(way < 0 ? 'barside:0' : 'barside:1'), dir([0, way, 0]), at([0, way * B, 0])));
      return out;
    };
  } else if (f.kind === 'slotpeg') {   // 0.16 MW.1591: see slotpeg-mesh.js
    const peg = slotPegSolid(f, { M, T, res, along, union, poly });
    if (f.op === 'add' && f.plane.kind === 'face') {
      measure();
      const x = peg.k.rb - E, y = peg.k.hs - peg.k.rb;
      if (!onFace([...rectSamples(-x, -y, x, y), ...discSamples(0, y, x), ...discSamples(0, -y, x)])) fail(t('hardware.err.slotpeg_off'));
    }
    m = peg.m;
    faces = peg.faces;
    info = { slotpeg: { volume: m.volume() } };
  } else if (f.kind === 'adhesive') {
    const x = f.length / 2, y = f.width / 2, w = f.wall - E;
    info = { mount: skin(rectSamples(-x + E, -y + E, x - E, y - E), rectSamples(-x - w, -y - w, x + w, y + w), f.depth) };
    m = prism(rect(-x, -y, x, y), -E, f.depth);
  } else if (f.kind === 'zipslot' && cut) {
    const g = zipGeometry(f);
    measure();
    const slots = [-1, 1].map((side) => {
      const x0 = side * f.spacing / 2 - g.oh / 2, x1 = x0 + g.oh, y = g.ow / 2, w = f.wall - E;
      const vals = { w: R6(f.tieW), need: R6(g.ow + 2 * f.wall) };
      under(rectSamples(x0 - w, -y - w, x1 + w, y + w), 'hardware.err.zip_off', vals);
      const { most } = under(rectSamples(x0 + E, -y + E, x1 - E, y - E), 'hardware.err.zip_off', vals);
      info = { mount: { thick: R6(+Math.max(most, info?.mount.thick || 0).toFixed(3)) } };
      return prism(rect(x0, -y, x1, y), -E, most + E);
    });
    m = union(slots);
  } else if (f.kind === 'cleat') {
    const g = cleatGeometry(f, screws), h = f.height / 2, th = f.thick;
    const strip = () => along(poly([[[-h, 0], [h - g.set, 0], [h, th], [-h, th]]]), f.length);
    const list = [];
    if (f.side !== 'part') {
      let w = strip();
      for (const x of g.holesAt) {
        const thru = T(T(M.Manifold.cylinder(th + 2 * E, g.hd / 2, g.hd / 2, res)).translate([x, g.holeY, -E]));
        // the 90° countersink on the front face (z = thick): the cone's radius grows as it rises
        const cone = T(T(M.Manifold.cylinder(g.depth + E, g.hd / 2, g.dk / 2 + E, res)).translate([x, g.holeY, th - g.depth]));
        w = T(T(w.subtract(thru)).subtract(cone));
      }
      list.push(w);
    }
    if (f.side !== 'wall') {   // the part's strip is the same section turned half round: its slope faces the wall strip's
      const p = T(strip().rotate([0, 0, 180]));
      list.push(f.side === 'both' ? T(p.translate([0, f.height + f.gap, 0])) : p);
    }
    m = union(list);
  } else {   // zipanchor, or zipslot's bridge: an added piece
    const g = zipGeometry(f), L = f.length;
    const anchor = f.kind === 'zipanchor', W = anchor ? g.anchorW : g.bridgeW, H = anchor ? g.anchorH : g.bridgeH, z0 = anchor ? f.wall : -E;
    if (f.op === 'add' && f.plane.kind === 'face') {
      measure();
      under(rectSamples(-L / 2 + E, -W / 2 + E, L / 2 - E, W / 2 - E), 'hardware.err.zip_off', { w: R6(f.tieW), need: R6(W) });
    }
    m = along(T(poly([rectPts(-W / 2, 0, W / 2, H)]).subtract(rect(-g.ow / 2, z0, g.ow / 2, anchor ? z0 + g.oh : g.oh))), L);
  }
  if (m.status() !== 'NoError' || m.isEmpty()) fail(t('hardware.err.not_solid'));
  // a cut goes into the face (Reverse turns it); an added piece stands on it (Reverse turns it)
  if (cut ? !f.reverse : f.reverse) m = T(m.mirror([0, 0, 1]));
  const placed = T(T(T(m.rotate([0, 0, f.angle || 0])).translate([f.at[0], f.at[1], 0])).transform(V.frameMatrix(frame)));
  if (placed.status() !== 'NoError' || placed.isEmpty()) fail(t('hardware.err.not_solid'));
  ctx.candidates.set(f.id, []);
  // the same turn, move and mirror as the piece, for its face surfaces
  const ca = Math.cos((f.angle || 0) * Math.PI / 180), sa = Math.sin((f.angle || 0) * Math.PI / 180), mz = (cut ? !f.reverse : f.reverse) ? -1 : 1;
  const dir = ([x, y, z]) => { const u = x * ca - y * sa, v = x * sa + y * ca, w = z * mz; return [0, 1, 2].map((k) => u * frame.x[k] + v * frame.y[k] + w * frame.n[k]); };
  const at = ([x, y, z]) => { const d = dir([x, y, z]); return [0, 1, 2].map((k) => frame.o[k] + f.at[0] * frame.x[k] + f.at[1] * frame.y[k] + d[k]); };
  return { tools: [{ m: placed, op: cut ? 'cut' : 'add', surfs: faces ? faces(at, dir) : [] }], ...(info ? { info } : {}) };
}
