/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hardware-mesh.js — the mesh kernel's Printed hardware feature (0.13 MW.30). FEATURES.hardware builds, in its own frame (z up from the plane, the
 * piece's centre on the plane's point), then puts the piece on the plane like the gear does (turn about the normal, move to the point, plane frame):
 *   standoff  round or hex body (hex: `size` across flats, flats facing ±y), optional flange at the bottom, stud on top, root fillet (round body and
 *             flange: a revolved quarter profile), hole by screw size or typed, from the top (from the bottom when there is a stud), through or to a depth
 *   clip      a cantilever beam lying flat (bottom on the plane), tapering on its top face from the root to the tip, a hook at the tip (lead-in ramp, return
 *             face), an optional root block with a fillet; with catch: a plate beside it (`gap` apart) with a slot wider than the hook by 2 x clearance
 *   knob      one piece standing on the plane (underside on it): grip round, fluted (circular scallops of 0.8 of the pitch), lobed (cosine outline) or
 *             pointer (round, with a raised line from the centre to the flat top's rim on -x); top edge chamfer or round (the body meets a revolved
 *             envelope); optional skirt; shaft hole from the underside: round, D (flat on +x, `flat` from it to the far side, the flat stays as typed, the
 *             round part and far side take the clearance) or hex (flats facing ±x, across flats = bore + 2 clearance); set screw radial on +x at setH
 *   bracket   one flat L outline (legs at `corner`, sharp outer corner, optional inside fillet) pushed `width` up in z, so it lies on its side as it prints;
 *             holes go through each leg (plain, 90° countersunk on the inside face, or slot = hull of two), in 1 or 2 rows across the width; gusset =
 *             triangle prism(s) filling the inside corner, in the middle or at both edges, sunk into the legs so the part stays one shell
 *   hook      one flat side outline (back plate, arm, bend, tip; J, or U closing back into the plate) pushed `width` up in z, so it lies on its side as it
 *             prints; plate corners rounded seen from the front (a prism along x), countersunk holes cut along x, the lip a small bump on the tip's inside face
 *   hinge     leaves laid flat, pin axis along x: leaf A on +y with the even knuckles, leaf B on -y with the odd ones; each leaf's plate stops `clearance`
 *             short of the other leaf's knuckles. Printed in place: the pin is one piece with leaf A's knuckles and free in leaf B's bores (radius pin/2 +
 *             clearance). Separate pin: both leaves are bored and the pin lies beside leaf A (gap apart). Optional countersunk holes (90°) in each plate.
 *   bearing   (MW.138) two rings and the balls, centred on the point, standing on the plane: each ring one revolved section (wall, round groove about the pitch
 *             circle, 45° chamfers on the bore and outside edges; open race: straight up from the groove's widest point), the balls spheres on the pitch circle at
 *             half the width. The turn count is a multiple of the ball count (at least 128), so the gap at every ball is measured between true radii.
 *   pulley    (MW.774) a turned wheel with a V or round groove, thrust collars, hub, bore (round, D or hex) with set screw, or a bearing pocket with a
 *             stop lip (pulley-mesh.js)
 *   spline    (MW.138) shaft: root disc and straight-sided teeth, standing on end, the top end chamfered; hub: a disc with the same outline grown by the clearance,
 *             the hole's top mouth countersunk; both: the hub `gap` to the +x of the shaft. Cut (hub only): the hole alone, its mouth on the face.
 *   cableclip (MW.187) one x-z outline pushed `width` along y: a base bar, a C ring per cable with its inside bottom on the bar's top, the mouth a straight
 *             slot upward; a screw base has a tab with one hole at the +x end
 *   magnetpocket (MW.187) always a cut: the pocket cylinder and the narrower glue well under it, from the face (or `cover` under it). Before the cut the wall
 *             left is measured in the part (pocketWalls) and handed back as the result's info.pocket, with a warning when it is thin or breaks through
 *   nfcpocket (MW.671) always a cut: a round or square pocket `coverLayers x layer` under the face. The pause height, the closed check and the metal warning are
 *             worked out after the whole rebuild (nfc-pocket.js nfcAfter)
 *   spring    (MW.677) a flat spring: spiral, serpentine, leaf or centering (spring.js outlines, spring-mesh.js), standing on the plane
 *   honeypanel (MW.187) a plate less whole six-sided cells inside the rim, laid out by the Cell grid's cellOutlines; a skin closes the placed side
 *   openbox   (MW.187) a rounded-rectangle prism less the inner one above the bottom
 * Every piece is a 2D CrossSection extruded, or a revolve; round shapes are facets with their vertices on the true circle (Curves setting), so a
 * measured gap between two facet circles is the clearance times cos(180° / facets) at the facet middles. Pieces that do not touch are disjoint shells
 * of one manifold. `op` add and new add the piece, cut mirrors it into the part. Exact Solids: not built there, the mesh kernel builds the part.
 */
import { openboxExtrasSolid, openboxWalls } from './openbox.js';   // 0.15
import * as MF from './meshfaces.js';
import { drawerSolid } from './drawerbox-mesh.js';   // 0.16 MW.1596
import { trayTools } from './tray-mesh.js';   // 0.16 MW.1728
import { adapterSolid } from './adapter-mesh.js';   // 0.16 MW.1627
import * as V from './vec.js';
import { cornerRadius, hexOutline, hexReach, hexRays } from './magnet-shape.js';   // 0.16 MW.1552
import { hardwareProblem, holeDiameter, ribHeight, clipGeometry, clipFacts, hingeFacts, livingFacts, clickonFacts, knobFacts, bracketHole, bracketGeometry, bracketRows, bracketGussetZ, hookOutline, hookHole, hookHolePlaces, bearingGeometry, splineGeometry, SCREWS, cableclipGeometry, magnetGeometry, wallState, honeyFacts, openboxGeometry, clampGeometry, clampSecond, slotPlaces, handleGeometry, strapGeometry, pclipGeometry } from './hardware.js';
import { ribFaceProblem } from './hardware-ribface.js';   // ORS4.29: ribs against the face under them
import { cellOutlines } from './cellgrid-mesh.js';
import { seatpadTools } from './seatpad-mesh.js';   // 0.14 MW.525
import { cableSolid, pathChannel } from './cable-parts-mesh.js';
import { channelWords } from './cable-path-words.js';   // 0.16 MW.1629   // 0.15 MW.650
import { lidFacts, CABLE_KINDS } from './cable-parts.js';
import { FANPLATE_KINDS } from './fanplate.js';   // 0.15 MW.646
import { fanplateSolid } from './fanplate-mesh.js';
import { plainSections } from './plainbearing.js';   // 0.16 MW.1271
import { wallmountTools } from './wallmount-mesh.js';   // 0.15 MW.645
import { WALLMOUNT_KINDS } from './wallmount.js';
import { t } from './i18n.js';
import { pulleySolid } from './pulley-mesh.js';   // 0.15 MW.774
import { fourCorners } from './face-rect.js';   // 0.15 MW.741
import { nfcGeometry } from './nfc-pocket.js';   // 0.15 MW.671
import { springSolid } from './spring-mesh.js';   // 0.15 MW.677
import { springWords } from './spring.js';

/** How far the ray from `o` along `dir` runs inside the part before it leaves it (0: it does not start inside). `list` = first index of each triangle tried; `s` -1 for a mirrored frame. */
export function castWall(P, I, s, list, o, dir) {
  let best = Infinity, way = 0;
  for (const t of list) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
    const px = dir[1] * e2z - dir[2] * e2y, py = dir[2] * e2x - dir[0] * e2z, pz = dir[0] * e2y - dir[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const tx = o[0] - P[a], ty = o[1] - P[a + 1], tz = o[2] - P[a + 2];
    const x = (tx * px + ty * py + tz * pz) / det;
    if (x < -1e-9 || x > 1 + 1e-9) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const y = (dir[0] * qx + dir[1] * qy + dir[2] * qz) / det;
    if (y < -1e-9 || x + y > 1 + 1e-9) continue;
    const d = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (d < -1e-5 || d >= best) continue;
    best = d;
    way = s * (dir[0] * (e1y * e2z - e1z * e2y) + dir[1] * (e1z * e2x - e1x * e2z) + dir[2] * (e1x * e2y - e1y * e2x));   // > 0: leaving the part
  }
  return best < Infinity && way > 0 ? Math.max(0, best) : 0;
}

/**
 * 0.14 MW.187: the wall left round a magnet pocket, measured in the part BEFORE the cut. `P` holds the part's vertices as (u, v, d): u, v in the face's plane from
 * the pocket's axis, d the depth into the part; `I` the triangles; `s` is -1 when (u, v, d) is a mirrored frame of the world (so a triangle's normal flips), else 1.
 * Rays go straight out from the pocket's side wall and straight down from its floor and shoulder; each reads the material up to where it leaves the part. A start
 * point that is not inside the part (the first thing met is a way in, or nothing at all) has no wall: 0. `g` is magnetGeometry's. → { beside, under } in mm.
 * 0.16 MW.1552: for a six-sided pocket the rays start on the hexagon itself, its corners included (magnet-shape.js hexRays).
 */
export function pocketWalls(P, I, g, s) {
  const hex = g.shape === 'hex', rp = cornerRadius(g.pocket, g.shape), rw = g.wellH > 0 ? g.well / 2 : g.pocket / 2, e = 1e-3;
  const cast = (list, o, dir) => castWall(P, I, s, list, o, dir);
  const range = (t, k) => { const a = P[I[t] * 3 + k], b = P[I[t + 1] * 3 + k], c = P[I[t + 2] * 3 + k]; return [Math.min(a, b, c), Math.max(a, b, c)]; };
  const all = []; for (let t = 0; t < I.length; t += 3) all.push(t);
  const below = all.filter((t) => { const u = range(t, 0), v = range(t, 1); return u[0] <= rp && u[1] >= -rp && v[0] <= rp && v[1] >= -rp && range(t, 2)[1] >= g.seat - 1e-5; });
  let under = Infinity;
  const disc = (depth, radii) => {
    for (const r of radii) for (let i = 0; i < (r > 0 ? 48 : 1); i++) {
      const a = 2 * Math.PI * (i + 0.5) / 48 + 0.0011;
      under = Math.min(under, cast(below, r > 0 ? [r * Math.cos(a), r * Math.sin(a), depth] : [1.3e-4, 0.7e-4, depth], [0, 0, 1]));
    }
  };
  if (hex && !(g.wellH > 0)) {   // the floor is the whole hexagon
    disc(g.depth, [0]);
    for (const k of [0.5, 1 - 1e-3]) for (let i = 0; i < 48; i++) {
      const a = g.turn * Math.PI / 180 + 2 * Math.PI * i / 48 + 1.1e-4, r = k * hexReach(g.pocket, g.turn, a);
      under = Math.min(under, cast(below, [r * Math.cos(a), r * Math.sin(a), g.depth], [0, 0, 1]));
    }
  } else disc(g.depth, [0, rw / 2, rw - Math.min(e, rw / 4)]);
  if (g.wellH > 0 && !hex) disc(g.seat, [rw + Math.min(e, (rp - rw) / 4), (rw + rp) / 2, rp - Math.min(e, (rp - rw) / 4)]);
  if (g.wellH > 0 && hex) for (let i = 0; i < 48; i++) {   // the shoulder, from the round well out to the six sides
    const a = g.turn * Math.PI / 180 + 2 * Math.PI * i / 48 + 1.1e-4, out = hexReach(g.pocket, g.turn, a), step = Math.min(e, (out - rw) / 4);
    for (const r of [rw + step, (rw + out) / 2, out - step]) under = Math.min(under, cast(below, [r * Math.cos(a), r * Math.sin(a), g.seat], [0, 0, 1]));
  }
  const sides = hex ? hexRays(g.pocket, g.turn) : Array.from({ length: 72 }, (_, i) => { const a = 2 * Math.PI * (i + 0.5) / 72 + 0.0007, c = Math.cos(a), sn = Math.sin(a); return { x: rp * c, y: rp * sn, dx: c, dy: sn }; });
  let beside = Infinity;
  const h = g.seat - g.top, ie = Math.min(e, h / 4);
  for (const d of [g.top + ie, g.top + h / 4, g.top + h / 2, g.top + 3 * h / 4, g.seat - ie]) {
    const near = all.filter((t) => { const [lo, hi] = range(t, 2); return lo <= d && hi >= d; });
    let least = Infinity, most = 0;
    for (const q of sides) {
      const w = cast(near, [q.x, q.y, d], [q.dx, q.dy, 0]);
      least = Math.min(least, w); most = Math.max(most, w);
    }
    if (under <= 0 && most <= 0) continue;   // the floor is through and this whole ring is past the part's far side: it says nothing about the side
    beside = Math.min(beside, least);
  }
  return { beside: beside < Infinity ? beside : 0, under };
}

/** 0.16 MW.904: solids that touch, kept as separate shells: their triangles side by side, no boolean. */
function sideBySide(M, list) {
  const P = [], I = [];
  for (const m of list) {
    const g = m.getMesh(), np = g.numProp, base = P.length / 3;
    for (let i = 0; i < g.vertProperties.length; i += np) P.push(g.vertProperties[i], g.vertProperties[i + 1], g.vertProperties[i + 2]);
    for (const v of g.triVerts) I.push(base + v);
  }
  return new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: new Float32Array(P), triVerts: new Uint32Array(I) }));
}

/**
 * 0.16 MW.1629: solids side by side as one (no boolean) with faces: each solid's triangles that meet at under 25 degrees are one face, so the bends' facets
 * are one smooth face and the section's corners are edges. → { m, surfs, oid } for a tool; `names[k]` begins the face names of solid k.
 */
function facedSideBySide(M, list, names, other) {
  const P = [], I = [], face = [], surfs = [];
  list.forEach((m, k) => {
    const g = m.getMesh(), np = g.numProp, base = P.length / 3, T = g.triVerts, nt = T.length / 3;
    for (let i = 0; i < g.vertProperties.length; i += np) P.push(g.vertProperties[i], g.vertProperties[i + 1], g.vertProperties[i + 2]);
    for (const v of T) I.push(base + v);
    const normal = Array.from({ length: nt }, (_, t) => {
      const [a, b, c] = [0, 1, 2].map((j) => { const v = (base + T[t * 3 + j]) * 3; return [P[v], P[v + 1], P[v + 2]]; });
      const n = V.cross(V.sub(b, a), V.sub(c, a)), l = V.len(n);
      return l > 0 ? V.mul(n, 1 / l) : null;
    });
    const edge = new Map();
    for (let t = 0; t < nt; t++) for (let j = 0; j < 3; j++) edge.set(T[t * 3 + j] + ',' + T[t * 3 + (j + 1) % 3], t);
    const of = new Int32Array(nt).fill(-1), smooth = Math.cos(25 * Math.PI / 180);
    for (let seed = 0; seed < nt; seed++) {
      if (of[seed] >= 0) continue;
      const id = surfs.length;
      surfs.push(other(`${names[k]}:${id}`));
      const todo = [seed];
      of[seed] = id;
      while (todo.length) {
        const t = todo.pop();
        for (let j = 0; j < 3; j++) {
          const u = edge.get(T[t * 3 + (j + 1) % 3] + ',' + T[t * 3 + j]);
          if (u === undefined || of[u] >= 0 || (normal[t] && normal[u] && V.dot(normal[t], normal[u]) < smooth)) continue;
          of[u] = id; todo.push(u);
        }
      }
    }
    for (const id of of) face.push(id);
  });
  const oid = M.Manifold.reserveIDs(1);
  const m = new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: new Float32Array(P), triVerts: new Uint32Array(I), faceID: new Uint32Array(face), runIndex: new Uint32Array([0, I.length]), runOriginalID: new Uint32Array([oid]) }));
  return { m, surfs, oid };
}

export function installHardwareMesh(FEATURES, lib) {
  const { fail, resolvePlane } = lib;

  FEATURES.hardware = (f, ctx) => {
    const prob = hardwareProblem(f);
    if (prob) fail(channelWords(prob[0], prob[1] || {}));   // MW.1629: t(), with the path's English until translated
    if (f.kind === 'tray') return trayTools(f, ctx, lib);   // 0.16 MW.1728: fitted to a box step or a rim face
    if (f.kind === 'seatpad') return seatpadTools(f, ctx, lib);   // 0.14 MW.525: placed by a ray on the wall, not on a plane
    if (WALLMOUNT_KINDS.includes(f.kind)) return wallmountTools(f, ctx, { ...lib, screws: SCREWS, holeOf: bracketHole });   // 0.15 MW.645
    const frame = resolvePlane(f.plane, ctx);
    const M = ctx.M, T = ctx.T;
    const res = Math.max(8, Math.min(720, Math.round(ctx.part.resolution || 64)));
    const E = 1e-3;   // overshoot of a cutter past a face
    const circle = (r) => Array.from({ length: res }, (_, i) => [r * Math.cos(2 * Math.PI * i / res), r * Math.sin(2 * Math.PI * i / res)]);
    const poly = (loops) => T(new M.CrossSection(loops, 'Positive'));
    const up = (cs, h, z = 0) => T(T(cs.extrude(h)).translate([0, 0, z]));
    const union = (list) => (list.length === 1 ? list[0] : T(M.Manifold.union(list)));
    const cylZ = (r, h, z) => up(poly([circle(r)]), h, z);
    /** A cylinder along x from x0 to x1, axis at (y, z). */
    const cylX = (r, x0, x1, y, z) => T(T(T(poly([circle(r)]).extrude(x1 - x0)).rotate([0, 90, 0])).translate([x0, y, z]));
    /** A box from its lower corner. */
    const box = (x0, y0, z0, x1, y1, z1) => T(T(M.Manifold.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
    const warns = [];
    let m, info = null, cutM = null, solids = null;
    let places = [f.at];   // 0.15 MW.741: a magnet pocket with Four corners goes to four
    let drawer = null;   // 0.16 MW.1596
    let adapter = null;   // 0.16 MW.1627
    let run = null, runFaces = null;   // 0.16 MW.1629: the channel along a path, its pieces kept apart

    if (f.kind === 'adapter') {   // 0.16 MW.1627: see adapter-mesh.js
      adapter = adapterSolid(f, { M, T, res, fail });
      m = adapter.m; info = { adapter: adapter.info };
    } else if (f.kind === 'drawerbox') {   // 0.16 MW.1596: the box and its drawer, see drawerbox-mesh.js
      drawer = drawerSolid(f, { M, T, res });
      m = drawer.m; info = { drawerbox: drawer.info };
    } else if (FANPLATE_KINDS.includes(f.kind)) {   // 0.15 MW.646: fan mount, fan blank, monitor plate
      const made = fanplateSolid(f, { M, T, res, E, poly, up, circle, union, ctx, frame, castWall, fail });
      m = made.m; info = made.info;
      if (made.warn) warns.push(made.warn);
    } else if (f.kind === 'cablechannel' && f.fitting === 'path') {   // 0.16 MW.1629: see cable-parts-mesh.js
      run = pathChannel(f, { M, T, union, box, E, res, fail });
      const faced2 = facedSideBySide(M, run.list.map((x) => x.m), run.list.map((x) => `${f.id}.${x.role}${x.i + 1}`), MF.other);   // i18n-ignore: face names (identifiers); not a union: a seated lid stays a body of its own
      m = T(faced2.m);
      runFaces = { surfs: faced2.surfs, oid: faced2.oid };
      info = { channelPath: { pieces: run.pieces, seated: run.seated } };
      if (f.lid !== false) { const lf = lidFacts(f); if (lf.over) warns.push(t('hardware.warn.lid_strain', { strain: String(+lf.strain.toFixed(2)), allow: String(f.allow) })); }
    } else if (CABLE_KINDS.includes(f.kind)) {   // 0.15 MW.650: cable channel, cable chain
      m = cableSolid(f, { M, T, poly, union, box, circle, E, screws: SCREWS });
      if (f.kind === 'cablechannel' && f.lid !== false) { const lf = lidFacts(f); if (lf.over) warns.push(t('hardware.warn.lid_strain', { strain: String(+lf.strain.toFixed(2)), allow: String(f.allow) })); }
    } else if (f.kind === 'pulley') {   // 0.15 MW.774
      m = pulleySolid(f, { M, T, res, E, poly, up, circle, union, screws: SCREWS });
    } else if (f.kind === 'clamp' && f.clampStyle === 'strap') {   // 0.15: the wall strap: a U band, two flat ears on the wall, pushed `width` up
      const g = strapGeometry(f), ri = g.ri, Ro = g.Ro, th = f.thick, W = f.width;
      const rect = (x0, y0, x1, y1) => poly([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]);
      // one band per pipe (0.16 MW.904: the second at x = apart) on the flat that makes the ears
      const bands = [[0, ri, Ro, (r) => T(poly([circle(r)]).translate([0, ri]))]];
      if (g.apart) bands.push([g.apart, g.ri2, g.Ro2, (r) => T(poly([circle(r)]).translate([g.apart, g.ri2]))]);
      const outside = T(M.CrossSection.union([...bands.flatMap(([c, a, b, at]) => [rect(c - b, 0, c + b, a), T(at(b).intersect(rect(c - b - 1, a, c + b + 1, a + b + 1)))]), rect(g.x0, 0, g.x1, th)]));
      let body = up(T(outside.subtract(T(M.CrossSection.union(bands.flatMap(([c, a, , at]) => [rect(c - a, -1, c + a, a), at(a)]))))), W);
      /** A cylinder along y from y0 to y1 at (x, z). */
      const cylY = (r, y0, y1, x, z) => T(T(T(poly([circle(r)]).extrude(y1 - y0)).rotate([-90, 0, 0])).translate([x, y0, z]));
      for (const x of g.holesX) for (const z of g.zs) {
        body = T(body.subtract(cylY(g.hole / 2, -E, th + E, x, z)));
        if (g.cbore) body = T(body.subtract(cylY(g.cboreD / 2, th - g.cboreDepth, th + E, x, z)));
      }
      m = body;
      if (g.plateT > 0) {   // 0.16 MW.904: the stand-off plate between wall and strap, a body of its own that touches the ears
        let plate = box(g.x0, 0, 0, g.x1, g.plateT, W);
        for (const x of g.holesX) for (const z of g.zs) plate = T(plate.subtract(cylY(g.hole / 2, -E, g.plateT + E, x, z)));
        const strap = T(body.translate([0, g.plateT, 0]));
        m = T(sideBySide(M, [strap, plate]));   // not a union (nor compose, which joins touching faces): the two stay apart
        if (f.op !== 'cut' && !ctx.hasBody()) solids = [strap, plate].map((x, i) => ({ id: i ? f.id + ':2' : f.id, name: '', colour: null, volume: x.volume() }));
      }
    } else if (f.kind === 'clamp' && f.clampStyle === 'pclip') {   // 0.16 MW.1018: an open band, two tabs, pushed `width` along the pipe
      const g = pclipGeometry(f), { ri, Ro, Y, round: r, cx, x1 } = g, th = f.thick;
      const rect = (x0, y0, xb, yb) => poly([[[x0, y0], [xb, y0], [xb, yb], [x0, yb]]]);
      // the inside round at each tab: from the tab's face (below the centre) round to the point where it touches the band
      const a0 = -Math.PI / 2, a1 = Math.atan2(-(Y + r), -cx), sweep = a1 - a0 < 0 ? a1 - a0 : a1 - a0 - 2 * Math.PI;
      const n = Math.max(6, Math.ceil(res / 8));
      const arc = Array.from({ length: n + 1 }, (_, i) => { const a = a0 + sweep * i / n; return [cx + r * Math.cos(a), Y + r + r * Math.sin(a)]; });
      const t2 = arc[n], k = (Ro - th / 2) / Ro;
      const fill = [...arc, [t2[0] * k, t2[1] * k], [cx, Y - th / 2]];
      const outside = T(M.CrossSection.union([poly([circle(Ro)]), rect(0, -Y, x1, Y), poly([fill]), poly([fill.map(([x, y]) => [x, -y]).reverse()])]));
      let body = up(T(outside.subtract(T(M.CrossSection.union([poly([circle(ri)]), rect(0, -g.slit / 2, x1 + 1, g.slit / 2)])))), f.width);
      for (const z of g.zs) body = T(body.subtract(T(T(T(poly([circle(g.hole / 2)]).extrude(2 * Y + 2)).rotate([-90, 0, 0])).translate([g.holeAt, -Y - 1, z]))));
      m = body;
    } else if (f.kind === 'clamp') {   // 0.14 MW.459
      const g = clampGeometry(f), two = clampSecond(f), W = f.width, h = f.gap / 2, et = g.earT;   // two: 0.15 MW.741, the second pipe's ring
      const rect = (x0, y0, x1, y1) => poly([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]);
      /** A cylinder along y from y0 to y1 at (x, z). */
      const cylY = (r, y0, y1, x, z) => T(T(T(poly([circle(r)]).extrude(y1 - y0)).rotate([-90, 0, 0])).translate([x, y0, z]));
      const hexY = (y0, y1, x, z) => T(T(T(poly([Array.from({ length: 6 }, (_, k) => [g.rh * Math.cos(k * Math.PI / 3), g.rh * Math.sin(k * Math.PI / 3)])]).extrude(y1 - y0)).rotate([-90, 0, 0])).translate([x, y0, z]));
      /** The bore's outline: the circle, or (0.16 MW.904, Slotted bore) the circle with its grooves, cut as one outline. */
      const boreOf = (q) => {
        const round = poly([circle(q.ri)]);
        if (f.slots !== true) return round;
        const R = q.ri + f.slotDepth, y = f.slotW / 2, a = Math.asin(y / R), x0 = Math.max(0, Math.sqrt(Math.max(0, q.ri * q.ri - y * y)) - 0.5);
        const one = [[x0, -y], ...Array.from({ length: 9 }, (_, i) => [R * Math.cos(a * (i - 4) / 4), R * Math.sin(a * (i - 4) / 4)]), [x0, y]];
        const grooves = slotPlaces(f, q.ri, q.Ro).angles.map((t0) => poly([one.map(([u, v]) => [u * Math.cos(t0) - v * Math.sin(t0), u * Math.sin(t0) + v * Math.cos(t0)])]));
        return T(M.CrossSection.union([round, ...grooves]));
      };
      const ringOf = (q) => T(poly([circle(q.Ro)]).subtract(poly([circle(q.ri)])));
      const xa = (q, y) => { const mid = q.ri + f.wall / 2; return Math.sqrt(Math.max(0, mid * mid - y * y)); };
      /** A screw hole and, with `pocket` (the ear face it opens on: +1 or -1), its nut pocket, at each place along the pipe. */
      const screwsAt = (b, x, y0, y1, pocket) => {
        for (const z of g.zs) {
          b = T(b.subtract(cylY(g.hole / 2, y0 - E, y1 + E, x, z)));
          if (pocket) b = T(b.subtract(pocket > 0 ? hexY(y1 - g.pocket, y1 + E, x, z) : hexY(y0 - E, y0 + g.pocket, x, z)));
        }
        return b;
      };
      /** The plate behind the ring(s), its face at x = -back, from y0 to y1 with a countersunk hole at each of `holes`. */
      const footPlate = (back, y0, y1, holes) => {
        const fs = SCREWS[f.footScrew], xf = -back, xb = xf - g.tf, depth = (g.dk - fs.clear) / 2;
        let p = box(xb, y0, 0, xf, y1, W);
        for (const yh of holes) {
          p = T(p.subtract(cylX(fs.clear / 2, xb - E, xf + E, yh, W / 2)));
          p = T(p.subtract(T(T(T(M.Manifold.cylinder(depth + E, fs.clear / 2 - E, g.dk / 2 + E, res)).rotate([0, 90, 0])).translate([xf - depth, yh, W / 2]))));
        }
        return p;
      };
      /** One piece: a ring with its slit and two ears on +x, about the origin. */
      const slitRing = (q) => {
        const cs = T(M.CrossSection.union([ringOf(q), rect(xa(q, h + et), h, q.xe, h + et), rect(xa(q, h + et), -h - et, q.xe, -h)]));
        return T(cs.subtract(boreOf(q)).subtract(rect(0, -h, q.xe + 1, h)));
      };
      if (two && f.foot && f.pieces === 2 && two.back < et - 1e-9) fail(t('hardware.err.clamp_two_foot', { min: String(+(2 * et - f.play).toFixed(3)) }));
      if (!two) {
        const bore = boreOf(g);
        const foot = f.foot ? footPlate(g.ri, -g.footHalf, g.footHalf, [g.footHoleAt, -g.footHoleAt]) : null;   // on -x; with halves on +y, on the first half
        if (f.pieces === 1) {
          let body = up(slitRing(g), W);
          if (foot) body = T(M.Manifold.union([body, foot]).subtract(up(bore, W + 2 * E, -E)));
          m = screwsAt(body, g.xs, -h - et, h + et, -1);
        } else {
          const half = (withFoot) => {
            let cs = T(M.CrossSection.union([T(ringOf(g).intersect(rect(-g.Ro - 1, 0, g.Ro + 1, g.Ro + 1))), rect(xa(g, et), 0, g.xe, et), rect(-g.xe, 0, -xa(g, et), et)]));
            cs = T(cs.subtract(bore));
            let b = up(cs, W);
            if (withFoot && foot) b = T(M.Manifold.union([b, T(foot.rotate([0, 0, -90]))]).subtract(up(bore, W + 2 * E, -E)));
            return screwsAt(screwsAt(b, g.xs, 0, et, 0), -g.xs, 0, et, 1);
          };
          const A = half(true);
          const B = T(T(half(false).rotate([0, 0, 180])).translate([0, -f.gap, 0]));
          m = T(M.Manifold.union([A, B]));
        }
      } else if (f.pieces === 1) {   // 0.15 MW.741: two slit rings along y, both bores against the foot's plane
        const g2 = two.g2, back = two.back, D = two.apart, c1 = g.ri - back, c2 = g2.ri - back;
        const bores = T(M.CrossSection.union([T(boreOf(g).translate([c1, 0])), T(boreOf(g2).translate([c2, D]))]));
        const link = f.foot ? footPlate(back, -g.footHalf, D + g2.footHalf, [-g.footHoleAt, D + g2.footHoleAt]) : box(-back - f.wall, 0, 0, -back, D, W);
        let body = T(M.Manifold.union([up(T(slitRing(g).translate([c1, 0])), W), up(T(slitRing(g2).translate([c2, D])), W), link]));
        body = T(body.subtract(up(bores, W + 2 * E, -E)));
        // the screw heads face outward, the nuts go in from between the rings
        body = screwsAt(body, c1 + g.xs, -h - et, h + et, 1);
        m = screwsAt(body, c2 + g2.xs, D - h - et, D + h + et, -1);
      } else {   // 0.15 MW.741: two halves, the pipes side by side along x; the ears between them are one, clamping both
        const g2 = two.g2, back = two.back, D = two.apart;
        const bores = T(M.CrossSection.union([boreOf(g), T(boreOf(g2).translate([D, 0]))]));
        const upper = (q) => T(ringOf(q).intersect(rect(-q.Ro - 1, 0, q.Ro + 1, q.Ro + 1)));
        const half = (foot) => {
          const parts = [upper(g), T(upper(g2).translate([D, 0])), rect(-g.xe, 0, -xa(g, et), et), rect(xa(g, et), 0, D - xa(g2, et), et), rect(D + xa(g2, et), 0, D + g2.xe, et)];
          if (foot) for (const [q, c] of [[g, 0], [g2, D]]) if (q.ri < back - 1e-9) parts.push(rect(c - q.Ro, 0, c + q.Ro, back));   // the smaller ring stands up to the foot
          let b = up(T(T(M.CrossSection.union(parts)).subtract(bores)), W);
          if (foot) b = T(M.Manifold.union([b, T(footPlate(back, -g.footHalf, D + g2.footHalf, [-g.footHoleAt, D + g2.footHoleAt]).rotate([0, 0, -90]))]).subtract(up(bores, W + 2 * E, -E)));
          return b;
        };
        let A = half(f.foot), B = T(T(half(false).mirror([0, 1, 0])).translate([0, -f.gap, 0]));
        for (const x of [-g.xs, g.xs, D + g2.xs]) { A = screwsAt(A, x, 0, et, 1); B = screwsAt(B, x, -f.gap - et, -f.gap, 0); }
        m = T(M.Manifold.union([A, B]));
      }
    } else if (f.kind === 'handle') {   // 0.14 MW.459
      const g = handleGeometry(f), b = g.b, c = g.c, W2 = g.W2, zc = g.zc, z0 = g.z0, zb = z0 + c, grip = f.gripLen, rb = f.pin / 2 + c;
      if (ctx.body) {   // the handle must lie within the part's extent along the face
        const gm = ctx.body.getMesh(), np = gm.numProp, nv = gm.vertProperties.length / np;
        let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
        for (let i = 0; i < nv; i++) {
          const w = [gm.vertProperties[i * np] - frame.o[0], gm.vertProperties[i * np + 1] - frame.o[1], gm.vertProperties[i * np + 2] - frame.o[2]];
          const u = V.dot(w, frame.x), v = V.dot(w, frame.y);
          lo = [Math.min(lo[0], u), Math.min(lo[1], v)]; hi = [Math.max(hi[0], u), Math.max(hi[1], v)];
        }
        const a = (f.angle || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), pad = f.mount === 'recess' ? c : 0;
        for (const [x, y] of [[-g.outerX - pad, g.yMin - pad], [g.outerX + pad, g.yMin - pad], [g.outerX + pad, g.yMax + pad], [-g.outerX - pad, g.yMax + pad]]) {
          const u = f.at[0] + x * ca - y * sa, v = f.at[1] + x * sa + y * ca;
          if (nv && (u < lo[0] - 1e-6 || u > hi[0] + 1e-6 || v < lo[1] - 1e-6 || v > hi[1] + 1e-6)) fail(t('hardware.err.handle_room'));
        }
      }
      const eyes = [], legs = [];
      const bow = [];
      for (const sg of [1, -1]) {
        const x0 = sg > 0 ? W2 : -W2 - b, x1 = sg > 0 ? W2 + b : -W2;
        bow.push(box(x0, 0, zb, x1, grip, zb + b), cylX(b / 2, x0, x1, 0, zc), box(x0, -g.lugW / 2, zc, x1, g.lugW / 2, zc + g.Lt));
        eyes.push([x0, x1]);
      }
      bow.push(box(-W2 - b, grip - b, zb, W2 + b, grip, zb + b));
      let bowM = union(bow);
      for (const [x0, x1] of eyes) bowM = T(bowM.subtract(cylX(rb, x0 - E, x1 + E, 0, zc)));
      const stand = [box(-g.outerX, g.yMin, z0, g.outerX, g.yb, z0 + c + b)];
      for (const sg of [1, -1]) {
        const x0 = sg > 0 ? g.postX : -g.outerX, x1 = sg > 0 ? g.outerX : -g.postX;
        stand.push(box(x0, g.yMin, z0, x1, b / 2, z0 + c + b));
        stand.push(sg > 0 ? cylX(f.pin / 2, W2, g.postX + E, 0, zc) : cylX(f.pin / 2, -g.postX - E, -W2, 0, zc));
      }
      m = T(M.Manifold.union([union(stand), bowM]));
      if (f.mount === 'recess' && f.op !== 'new') {
        let pocket = box(-g.outerX - c, g.yMin - c, z0, g.outerX + c, grip + c, E);
        if (f.notch > 0) pocket = T(M.Manifold.union([pocket, T(cylZ(f.notch, -z0 + E, z0).translate([0, grip + c, 0]))]));
        cutM = pocket;
      }
    } else if (f.kind === 'cableclip') {   // 0.14 MW.187
      const g = cableclipGeometry(f);
      const rect = (x0, z0, x1, z1) => poly([[[x0, z0], [x1, z0], [x1, z1], [x0, z1]]]);
      let cs = T(M.CrossSection.union([rect(g.x0, 0, g.x1, f.baseT), ...g.centres.map((x) => T(T(poly([circle(g.R)]).translate([x, g.zc])).intersect(rect(x - g.R - 1, 0, x + g.R + 1, g.zc + g.R + 1))))]));
      for (const x of g.centres) cs = T(cs.subtract(T(M.CrossSection.union([T(poly([circle(g.r)]).translate([x, g.zc])), rect(x - g.mouth / 2, g.zc, x + g.mouth / 2, g.zc + g.R + 1)]))));
      m = T(T(T(cs.extrude(f.width)).rotate([90, 0, 0])).translate([0, f.width / 2, 0]));
      if (g.holeX !== null) m = T(m.subtract(T(cylZ(f.hole / 2, f.baseT + 2 * E, -E).translate([g.holeX, 0, 0]))));
    } else if (f.kind === 'magnetpocket') {
      const g = magnetGeometry(f), z0 = f.cover > 0 ? f.cover : -E;
      // 0.16 MW.1552: six-sided, `pocket` across the flats (turned by its own turn; the step's turn is applied to the whole tool below)
      const list = [g.shape === 'hex' ? up(poly([hexOutline(g.pocket, f.pocketTurn || 0)]), g.seat - z0, z0) : cylZ(g.pocket / 2, g.seat - z0, z0)];
      if (g.wellH > 0) list.push(cylZ(g.well / 2, g.wellH + E, g.seat - E));
      m = union(list);
      if (f.corners) {   // 0.15 MW.741: the four places from the face's own rectangle
        const four = fourCorners(ctx.body ? ctx.meshNow() : null, frame, f, cornerRadius(g.pocket, g.shape), f.at);
        if (four.err) fail(t(...four.err));
        places = four.points.map((p) => [p.x, p.y]);
      }
      if (ctx.body) {
        const gm = ctx.body.getMesh(), np = gm.numProp, nv = gm.vertProperties.length / np;
        const into = f.reverse ? 1 : -1;
        let worst = null;
        for (const at of places) {   // the thinnest wall of them all is the one reported
          const P = new Float64Array(nv * 3);
          for (let i = 0; i < nv; i++) {
            const w = [gm.vertProperties[i * np] - frame.o[0], gm.vertProperties[i * np + 1] - frame.o[1], gm.vertProperties[i * np + 2] - frame.o[2]];
            P[i * 3] = V.dot(w, frame.x) - at[0]; P[i * 3 + 1] = V.dot(w, frame.y) - at[1]; P[i * 3 + 2] = into * V.dot(w, frame.n);
          }
          const wl = pocketWalls(P, gm.triVerts, g, into), least = Math.min(wl.beside, wl.under);
          if (!worst || least < worst.least) worst = { wl, least, at };
        }
        const { wl, least, at } = worst, state = wallState(least, f.wall);
        const o = V.add(frame.o, V.add(V.mul(frame.x, at[0]), V.mul(frame.y, at[1])));
        info = { pocket: { ...wl, least, state, min: f.wall, ring: { o, x: frame.x, y: frame.y, n: V.mul(frame.n, -into), r: cornerRadius(g.pocket, g.shape), ...(g.shape === 'hex' ? { sides: 6, turn: g.turn } : {}) } } };
        if (state !== 'ok') warns.push(t('hardware.warn.pocket_' + state, { have: String(+least.toFixed(3)), wall: String(f.wall) }));
      }
    } else if (f.kind === 'nfcpocket') {   // 0.15 MW.671
      const g = nfcGeometry(f), w = g.width / 2;
      m = f.tagShape === 'square' ? box(-w, -w, g.cover, w, w, g.depth) : cylZ(w, g.h, g.cover);
      const into = f.reverse ? 1 : -1, a = (f.angle || 0) * Math.PI / 180;
      info = { nfc: { ...g, o: V.add(frame.o, V.add(V.mul(frame.x, f.at[0]), V.mul(frame.y, f.at[1]))), x: V.add(V.mul(frame.x, Math.cos(a)), V.mul(frame.y, Math.sin(a))), n: V.mul(frame.n, -into) } };
    } else if (f.kind === 'spring') {   // 0.15 MW.677
      m = springSolid(f, { M, T, poly, circle });
      warns.push(...springWords(f));
    } else if (f.kind === 'honeypanel') {
      const L = f.length, W = f.width;
      const rect = [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]];
      const grid = cellOutlines(M, [rect], { shape: 'hexagon', size: f.cell, wall: f.cellWall, margin: f.rim, angle: f.cellTurn, at: [0, 0], edge: 'whole', layout: 'staggered' },
        { T, res, fail: (key, vals) => fail(t(key === 'cellgrid.err.too_many' ? 'hardware.err.honey_many' : 'hardware.err.honey_none', vals || {})) });
      const holes = poly(grid.cells.map((q) => q.loops[0]));
      const z0 = f.skin > 0 ? f.skin : -E;
      m = T(up(poly([rect]), f.thick).subtract(up(holes, f.thick + E - z0, z0)));
      info = { honey: { cells: grid.cells.length, share: honeyFacts(f, grid.cells.length).share } };
    } else if (f.kind === 'openbox') {
      const g = openboxGeometry(f), n = Math.max(4, Math.round(res / 4));
      const rounded = (l, w, r) => {
        if (!(r > 0)) return poly([[[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]]]);
        const pts = [];
        [[l / 2 - r, -w / 2 + r, -0.5], [l / 2 - r, w / 2 - r, 0], [-l / 2 + r, w / 2 - r, 0.5], [-l / 2 + r, -w / 2 + r, 1]].forEach(([cx, cy, a0]) => {
          for (let i = 0; i <= n; i++) { const a = Math.PI * (a0 + 0.5 * i / n), p = [cx + r * Math.cos(a), cy + r * Math.sin(a)], q = pts[pts.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9) pts.push(p); }
        });
        return poly([pts]);
      };
      const z0 = f.bottom > 0 ? f.bottom : -E;
      const plain = f.boxShape === 'round' ? null : T(up(rounded(f.length, f.width, g.radius), f.height).subtract(up(rounded(g.inLength, g.inWidth, g.inner), f.height + E - z0, z0)));
      m = openboxExtrasSolid(f, plain, { M, T, res, poly });   // 0.15: a cup, a label holder, a grip notch
    } else if (f.kind === 'standoff') {
      const H = f.height, hex = f.shape === 'hex';
      const parts = [];
      const bodyLoop = hex ? Array.from({ length: 6 }, (_, k) => [f.size / Math.sqrt(3) * Math.cos(k * Math.PI / 3), f.size / Math.sqrt(3) * Math.sin(k * Math.PI / 3)]) : circle(f.size / 2);
      parts.push(up(poly([bodyLoop]), H));
      if (f.flange > 0) parts.push(cylZ(f.flange / 2, f.flangeT, 0));
      if (f.stud > 0) parts.push(cylZ(f.stud / 2, f.studH, H));
      if (f.fillet > 0) {
        const rb = f.size / 2, rf = f.fillet, Tf = f.flangeT, d = Math.min(rb, Tf) / 2;
        const pts = [[rb - d, Tf - d], [rb + rf, Tf - d]];
        const n = Math.max(6, Math.round(res / 4));
        for (let i = 0; i <= n; i++) { const a = 1.5 * Math.PI - (Math.PI / 2) * i / n; pts.push([rb + rf + rf * Math.cos(a), Tf + rf + rf * Math.sin(a)]); }
        pts.push([rb - d, Tf + rf]);
        parts.push(T(poly([pts]).revolve(res)));
      }
      if (f.ribs > 0) {   // ORS4.29: triangular ribs stand on the face, start inside the boss (so they fuse) and reach `ribL` past its circumscribed circle
        const apo = f.size / 2, circR = hex ? f.size / Math.sqrt(3) : f.size / 2, rh = ribHeight(f), x0 = apo * 0.8;
        const side = [[x0, 0], [circR + f.ribL, 0], [apo, rh], [x0, rh]];
        const lean = Math.tan((f.ribDraft || 0) * Math.PI / 180);
        let one;
        if (lean > 0) {   // draft: each side leans in by the angle; the half thickness is linear in z, so the hull of both sides is the rib exactly
          const pts = [];
          for (const [x, z] of side) { const w = f.ribT / 2 - z * lean; pts.push([x, -w, z], [x, w, z]); }
          one = T(M.Manifold.hull(pts));
        } else one = T(T(T(poly([side]).extrude(f.ribT)).rotate([90, 0, 0])).translate([0, f.ribT / 2, 0]));
        for (let i = 0; i < f.ribs; i++) parts.push(T(one.rotate([0, 0, f.ribAngle + 360 * i / f.ribs])));
        // a rib on the face itself (no flange under it) must stay on it and clear of its holes, where the body's flat face can be read
        if (!(f.flange > 0) && ctx.body && f.op !== 'cut') {
          const bad = ribFaceProblem(ctx.body.getMesh(), frame, f.reverse ? -1 : 1, { at: f.at, angle: f.angle || 0, ribs: f.ribs, ribAngle: f.ribAngle, from: apo, to: circR + f.ribL, width: f.ribT, boss: circR });
          if (bad) fail(t('hardware.err.rib_' + bad.kind, { n: String(bad.rib), max: String(+Math.max(0, bad.max).toFixed(3)) }));
        }
      }
      m = union(parts);
      const hd = holeDiameter(f);
      if (hd > 0) {
        const depth = f.depth > 0 ? Math.min(f.depth, H) : H;
        const cutter = f.stud > 0 ? cylZ(hd / 2, depth + E, -E) : cylZ(hd / 2, depth + E, H - depth);
        m = T(m.subtract(cutter));
      }
    } else if (f.kind === 'knob') {
      const H = f.height, R = f.size / 2, kf = knobFacts(f), bR = kf.boreR;
      const n = Math.max(res, 8);
      let outline;
      if (f.grip === 'lobed') {
        const N = Math.max(res, f.lobes * 16), a = R - f.fluteD / 2, b = f.fluteD / 2;
        outline = poly([Array.from({ length: N }, (_, i) => { const th = 2 * Math.PI * i / N, r = a + b * Math.cos(f.lobes * th); return [r * Math.cos(th), r * Math.sin(th)]; })]);
      } else outline = poly([circle(R)]);
      if (f.grip === 'fluted') {
        const c = 0.4 * Math.PI * f.size / f.flutes, d = f.fluteD, rf = (c * c + d * d) / (2 * d);
        const cut = [];
        for (let i = 0; i < f.flutes; i++) { const th = 2 * Math.PI * i / f.flutes, rc = R + rf - d; cut.push(poly([Array.from({ length: n }, (_, k) => [rc * Math.cos(th) + rf * Math.cos(2 * Math.PI * k / n), rc * Math.sin(th) + rf * Math.sin(2 * Math.PI * k / n)])])); }
        outline = T(outline.subtract(T(M.CrossSection.union(cut))));
      }
      let body = up(outline, H);
      if (f.edge !== 'none') {   // the body meets a solid of revolution that has the edge cut off its top rim
        const r = f.edgeS, Rm = R + 1e-3, pts = [[0, 0], [Rm, 0]];
        if (f.edge === 'chamfer') pts.push([Rm, H - r], [Rm - r, H]);
        else { const q = Math.max(6, Math.round(res / 4)); pts.push([Rm, H - r]); for (let i = 1; i <= q; i++) { const a = (Math.PI / 2) * i / q; pts.push([Rm - r + r * Math.cos(a) , H - r + r * Math.sin(a)]); } }
        pts.push([0, H]);
        body = T(body.intersect(T(poly([pts]).revolve(res))));
      }
      const list = [body];
      if (f.skirt > 0) list.push(cylZ(f.skirt / 2, f.skirtH, 0));
      if (f.grip === 'pointer') {
        const re = R - (f.edge !== 'none' ? f.edgeS : 0);
        list.push(box(-re, -f.pointW / 2, H - E, 0, f.pointW / 2, H + f.pointH));
      }
      m = union(list);
      const cutters = [];
      const bd = f.boreDepth;
      if (f.shaft === 'round') cutters.push(cylZ(bR, bd + E, -E));
      else if (f.shaft === 'hex') cutters.push(up(poly([Array.from({ length: 6 }, (_, k) => [bR * Math.cos(Math.PI / 6 + k * Math.PI / 3), bR * Math.sin(Math.PI / 6 + k * Math.PI / 3)])]), bd + E, -E));
      else {
        const xf = -f.bore / 2 + f.flat;   // the flat, on the +x side
        const half = T(M.CrossSection.square([2 * bR + 2, 2 * bR + 2], true).translate([xf - (bR + 1), 0]));
        cutters.push(up(T(poly([circle(bR)]).intersect(half)), bd + E, -E));
      }
      if (f.setScrew !== 'none') {
        const sd = kf.setScrewD, reach = Math.max(R, f.skirt / 2) + 1;
        cutters.push(T(T(T(poly([circle(sd / 2)]).extrude(reach)).rotate([0, 90, 0])).translate([0, 0, f.setH])));
      }
      m = T(m.subtract(union(cutters)));
    } else if (f.kind === 'bracket') {
      const g = bracketGeometry(f), H = g.hole, th = f.corner * Math.PI / 180, t = f.thick, e = g.e;
      const d = [Math.cos(th), Math.sin(th)], nin = [Math.sin(th), -Math.cos(th)];
      const bOut = [f.legB * d[0], f.legB * d[1]], bIn = [bOut[0] + t * nin[0], bOut[1] + t * nin[1]];
      const pts = [[0, 0], [f.legA, 0], [f.legA, t]];
      if (f.fillet > 0) {
        const r = f.fillet, cx = e + g.k, cy = t + r, nArc = Math.max(8, Math.round(res / 4)), sweep = Math.PI - th;
        for (let i = 0; i <= nArc; i++) { const a = -Math.PI / 2 - sweep * i / nArc; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
      } else pts.push([e, t]);
      pts.push(bIn, bOut);
      const parts = [up(poly([pts]), f.width)];
      // a gusset: the triangle (inside corner, s along each inside face) sunk half a thickness into each leg and toward the outer corner
      const s = f.gussetSize * Math.min(g.lenA, g.lenB), P = [e, t], dl = t / 2;
      const tri = poly([[[P[0] + s, t - dl], [P[0] + s, t], [P[0] + s * d[0], t + s * d[1]], [P[0] + s * d[0] - dl * nin[0], t + s * d[1] - dl * nin[1]], [P[0] / 2, P[1] / 2]]]);
      for (const [a, b] of bracketGussetZ(f)) parts.push(up(tri, b - a, a));
      m = union(parts);
      if (H.hd > 0 && (f.holesA > 0 || f.holesB > 0)) {
        const rows = bracketRows(f);
        const one = (x, z) => {   // a hole in leg A's frame: axis along y through the thickness, countersink opening at y = t (the inside face)
          const at = (xx) => {
            const thru = T(T(M.Manifold.cylinder(t + 2 * E, H.hd / 2, H.hd / 2, res)).rotate([-90, 0, 0]));
            const list = [T(thru.translate([xx, -E, z]))];
            if (H.depth > 0) list.push(T(T(T(M.Manifold.cylinder(H.depth + E, H.hd / 2, H.hd / 2 + H.depth + E, res)).rotate([-90, 0, 0])).translate([xx, t - H.depth, z])));
            return union(list);
          };
          return H.slot > 0 ? T(M.Manifold.hull([at(x - H.slot / 2), at(x + H.slot / 2)])) : at(x);
        };
        const mk = (cs) => { const l = []; for (const c of cs) for (const z of rows) l.push(one(e + c, z)); return l; };
        const cutA = mk(g.A), cutB = mk(g.B).map((c) => T(T(c.mirror([0, 1, 0])).rotate([0, 0, f.corner])));
        const all = [...cutA, ...cutB];
        if (all.length) m = T(m.subtract(union(all)));
      }
    } else if (f.kind === 'hook') {
      const nArc = Math.max(8, Math.round(res / 4)), O = hookOutline(f, nArc), W = f.width, th = f.thick;
      let plate = up(poly([[[0, 0], [th, 0], [th, f.plateH], [0, f.plateH]]]), W);
      if (f.radius > 0) {   // the plate's corners seen from the front: a rounded rectangle (u = -z, v = y) as a prism along x
        const r = f.radius, rr = [], n = Math.max(4, Math.round(res / 4));
        const corner = (cu, cv, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + (Math.PI / 2) * i / n; rr.push([cu + r * Math.cos(a), cv + r * Math.sin(a)]); } };
        corner(-W + r, r, Math.PI); corner(-r, r, 1.5 * Math.PI); corner(-r, f.plateH - r, 0); corner(-W + r, f.plateH - r, Math.PI / 2);
        const rounded = T(T(T(poly([rr]).extrude(th + 2)).rotate([0, 90, 0])).translate([-1, 0, 0]));
        plate = T(plate.intersect(rounded));
      }
      const parts = [plate, up(poly([O.pts]), W)];
      if (O.lip) parts.push(up(poly([O.lip]), W));
      m = union(parts);
      const { H, list } = hookHolePlaces(f);
      const cutters = [];
      for (const h of list) {
        const thru = T(T(M.Manifold.cylinder(th + 2 * E, H.hd / 2, H.hd / 2, res)).rotate([0, 90, 0]));
        cutters.push(T(thru.translate([-E, h.y, W / 2])));
        // the 90 degree countersink on the front face (x = th): the cone's radius grows toward +x
        cutters.push(T(T(T(M.Manifold.cylinder(H.depth + E, H.hd / 2, H.hd / 2 + H.depth + E, res)).rotate([0, 90, 0])).translate([th - H.depth, h.y, W / 2])));
      }
      m = T(m.subtract(union(cutters)));
    } else if (f.kind === 'bearing') {   // 0.14 MW.138
      const g = bearingGeometry(f), W = f.width, zc = W / 2, rp = g.pitch, rg = g.groove, a = g.ringGap / 2, ch = f.chamfer, open = f.race === 'open';
      const segs = g.count * Math.ceil(Math.max(res, 128) / g.count);
      const half = Math.acos(Math.min(1, a / rg));   // the groove meets the ring's wall at this angle from its widest point
      const nArc = Math.max(12, Math.round(res / 4));
      const arc = (sg, from, to, n) => Array.from({ length: n + 1 }, (_, i) => { const th = from + (to - from) * i / n; return [rp + sg * rg * Math.cos(th), zc + rg * Math.sin(th)]; });
      const ring = (inner) => {   // the section in (radius, height)
        const sg = inner ? -1 : 1, rw = rp + sg * a, rf = inner ? f.bore / 2 : f.od / 2;
        const race = [[rw, 0], ...arc(sg, -half, 0, nArc), ...(open ? [[rp + sg * rg, W]] : [...arc(sg, 0, half, nArc).slice(1), [rw, W]])];
        const edge = ch > 0 ? [[rf - sg * ch, W], [rf, W - ch], [rf, ch], [rf - sg * ch, 0]] : [[rf, W], [rf, 0]];
        let pts = [...race, ...edge].filter((p, i, l) => i === 0 || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 1e-9);
        let area = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; });
        if (area < 0) pts = pts.reverse();
        return T(poly([pts]).revolve(segs));
      };
      const list = [ring(true), ring(false)];
      const ball = T(M.Manifold.sphere(g.ball / 2, Math.max(32, 4 * Math.ceil(res / 4))));
      for (let i = 0; i < g.count; i++) list.push(T(T(ball.translate([rp, 0, zc])).rotate([0, 0, 360 * i / g.count])));
      m = union(list);
    } else if (f.kind === 'plainbearing') {   // 0.16 MW.1271: two revolved rings, one shell each
      const segs = Math.max(res, 128);
      m = union(plainSections(f).map((pts) => {
        let area = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; });
        return T(poly([area < 0 ? [...pts].reverse() : pts]).revolve(segs));
      }));
    } else if (f.kind === 'spline') {   // 0.14 MW.138
      const g = splineGeometry(f), e = f.entry;
      const segs = 2 * f.teeth * Math.ceil(Math.max(res, 128) / (2 * f.teeth));   // even per tooth: a vertex mid tooth and mid root land
      const disc = (r) => poly([Array.from({ length: segs }, (_, i) => [r * Math.cos(2 * Math.PI * i / segs), r * Math.sin(2 * Math.PI * i / segs)])]);
      const outline = (r, R, w) => {   // the root disc and straight-sided teeth, trimmed to the tip circle; tooth 0 along +x
        const h = w / 2, x0 = Math.sqrt(Math.max(0, r * r - h * h)) * 0.5;
        const teeth = Array.from({ length: f.teeth }, (_, k) => {
          const th = 2 * Math.PI * k / f.teeth, c = Math.cos(th), s = Math.sin(th);
          const at = (x, y) => [x * c - y * s, x * s + y * c];
          const n = 8, phi = Math.asin(h / R);   // the tip: an arc of radius R across the tooth's width
          const tip = Array.from({ length: n + 1 }, (_, i) => { const q = -phi + 2 * phi * i / n; return at(R * Math.cos(q), R * Math.sin(q)); });
          return poly([[at(x0, -h), ...tip, at(x0, h)]]);
        });
        return T(M.CrossSection.union([disc(r), ...teeth]));
      };
      const hole = (len) => {   // the grown outline from the mouth (z = len) down; the 45° countersink at the mouth
        const parts = [up(outline(g.holeRoot, g.holeTip, g.holeWidth), len + 2 * E, -E)];
        if (e > 0) parts.push(T(T(M.Manifold.cylinder(e + E, g.holeTip, g.holeTip + e + E, segs)).translate([0, 0, len - e])));
        return union(parts);
      };
      if (f.op === 'cut') {   // the mouth on the face (z = 0 here), the hole running hubLen into the part once mirrored
        const parts = [up(outline(g.holeRoot, g.holeTip, g.holeWidth), f.hubLen + E, -E)];
        if (e > 0) parts.push(T(T(M.Manifold.cylinder(e + E, g.holeTip + e + E, g.holeTip, segs)).translate([0, 0, -E])));
        m = union(parts);
      } else {
        const list = [];
        if (f.piece !== 'hub') {
          let shaft = up(outline(g.r, g.R, g.width), f.length);
          if (e > 0) shaft = T(shaft.intersect(T(poly([[[0, 0], [g.R + E, 0], [g.R + E, f.length - e - E], [g.R - e, f.length], [0, f.length]]]).revolve(segs))));
          list.push(shaft);
        }
        if (f.piece !== 'shaft') {
          const hub = T(up(disc(f.hubOd / 2), f.hubLen).subtract(hole(f.hubLen)));
          list.push(f.piece === 'both' ? T(hub.translate([g.R + f.gap + f.hubOd / 2, 0, 0])) : hub);
        }
        m = union(list);
      }
    } else if (f.kind === 'clip') {
      const g = clipGeometry(f), L = f.length, W = f.width, tr = f.thick, tt = f.tip, y = f.hook;
      const hb = 2 * tr;
      // the profile runs counter-clockwise from the block's bottom left (or the root's, without a block)
      let cs = poly([f.base > 0 ? [[-f.base, 0], [L, 0], [L, tt], [g.xp, tt + y], [g.x0, g.zTop(g.x0)], [0, tr], [0, hb], [-f.base, hb]] : [[0, 0], [L, 0], [L, tt], [g.xp, tt + y], [g.x0, g.zTop(g.x0)], [0, tr]]]);
      if (f.fillet > 0 && f.base > 0) {
        const rf = f.fillet, d = Math.min(f.base, rf) / 2, zt = g.zTop(rf);
        const fp = [[-d, tr - 0.5 * Math.min(tr, 1)], [rf, 0.5 * zt], [rf, zt]];
        const n = Math.max(6, Math.round(res / 4));
        for (let i = 1; i <= n; i++) { const a = 1.5 * Math.PI - (Math.PI / 2) * i / n; fp.push([rf + rf * Math.cos(a), tr + rf + rf * Math.sin(a)]); }
        fp.push([-d, tr + rf]);
        cs = T(M.CrossSection.union([cs, poly([fp])]));
      }
      const beam = T(T(T(cs.extrude(W)).rotate([90, 0, 0])).translate([0, W / 2, 0]));
      const list = [beam];
      if (f.catch) {
        const cf = clipFacts(f), c = f.clearance, w = f.wall;
        const sx = cf.slot[0], sy = cf.slot[1], bx = sx + 2 * w, by = sy + 2 * w, bz = tr + y;
        const cx = g.x0 - c + sx / 2, cy = -(W / 2 + f.gap + by / 2);   // the slot sits where the hook would go
        const blk = box(cx - bx / 2, cy - by / 2, 0, cx + bx / 2, cy + by / 2, bz);
        const slot = box(cx - sx / 2, cy - sy / 2, -E, cx + sx / 2, cy + sy / 2, bz + E);
        list.push(T(blk.subtract(slot)));
      }
      m = union(list);
      const cf = clipFacts(f);
      if (cf.over) warns.push(t('hardware.warn.strain', { strain: String(+cf.strain.toFixed(2)), allow: String(f.allow) }));
    } else if (f.kind === 'hinge' && f.mode === 'living') {   // 0.14 MW.460: two leaves and a thin strip: one solid, the strip on the plate
      const L = f.length, W = f.width, Tl = f.thick, sw = f.stripW / 2, d = Tl - f.strip;
      let body = union([box(0, -sw - W, 0, L, -sw, Tl), box(0, sw, 0, L, sw + W, Tl), box(0, -sw - E, 0, L, sw + E, f.strip)]);
      const profile = f.relief === 'v' ? [[-sw - d, Tl + E], [-sw, f.strip], [sw, f.strip], [sw + d, Tl + E]]   // 45° walls, the floor stripW wide
        : f.relief === 'round' ? null : [[-sw, f.strip], [sw, f.strip], [sw, Tl + E], [-sw, Tl + E]];
      const groove = (pts) => T(T(T(poly([pts]).extrude(L + 2 * E)).rotate([90, 0, 90])).translate([-E, 0, 0]));   // the outline (y, z) pushed along x
      if (f.relief === 'round') {   // a circular groove: its lowest line is the strip's thickness, it meets the leaf's top face where the V would (sw + d from the middle)
        const h = sw + d, rho = (h * h + d * d) / (2 * d), th = Math.atan2(h, rho - d), n = Math.max(16, res), pts = [[-h, Tl + E]];
        for (let i = 0; i <= n; i++) { const a = -th + 2 * th * i / n; pts.push([rho * Math.sin(a), f.strip + rho - rho * Math.cos(a)]); }
        pts.push([h, Tl + E]);
        body = T(body.subtract(groove(pts)));
      } else {
        body = T(body.subtract(groove(profile)));
      }
      m = body;
    } else {
      const hf = hingeFacts(f), L = f.length, W = f.width, Tl = f.thick, R = hf.barrel, c = f.clearance, n = f.knuckles, kw = hf.knuckleWidth, zc = R;
      const rb = f.pin / 2 + c, inplace = f.mode === 'inplace', click = f.mode === 'clickon', opening = clickonFacts(f).opening;   // 0.14 MW.460: click-on
      const range = (i) => [i * (kw + c), i * (kw + c) + kw];
      const side = (leaf) => {   // leaf 0 = A (+y, even knuckles), 1 = B (-y, odd knuckles)
        const sg = leaf === 0 ? 1 : -1;
        const mine = [], other = [];
        for (let i = 0; i < n; i++) (i % 2 === leaf ? mine : other).push(range(i));
        const lo = Math.min(0, sg * W), hi = Math.max(0, sg * W);
        let plate = box(0, lo, 0, L, hi, Tl);
        for (const [a, b] of other) {   // the plate stops short of the other leaf's knuckle, and by the gap at its ends
          const x0 = Math.max(0, a - c), x1 = Math.min(L, b + c), yEnd = sg * (R + c);
          plate = T(plate.subtract(box(x0 - E, Math.min(0, yEnd) - E, -E, x1 + E, Math.max(0, yEnd), Tl + E)));
        }
        const barrels = mine.map(([a, b]) => cylX(R, a, b, 0, zc));
        let shell = union([plate, ...barrels]);
        if (f.holes > 0) {
          const s = SCREWS[f.screw], dk = 2 * s.d, depth = (dk - s.clear) / 2, room = W - R - c, yh = sg * (R + c + room / 2);
          for (let i = 0; i < f.holes; i++) {
            const xh = L * (i + 0.5) / f.holes;
            const thru = T(T(cylZ(s.clear / 2, Tl + 2 * E, -E)).translate([xh, yh, 0]));
            // the 90° countersink: the cone's radius grows as it rises, reaching dk/2 at the plate's top face
            const cone = T(T(M.Manifold.cylinder(depth + E, s.clear / 2 - E, dk / 2 + E, res)).translate([xh, yh, Tl - depth]));
            shell = T(shell.subtract(thru).subtract(cone));
          }
        }
        const bored = (inplace || click) && leaf === 0 ? [] : mine;   // in place: leaf A's knuckles are one piece with the pin; click-on: they carry it
        for (const [a, b] of bored) shell = T(shell.subtract(cylX(rb, a - E, b + E, 0, zc)));
        if (click && leaf === 1) for (const [a, b] of mine) shell = T(shell.subtract(box(a - E, -opening / 2, zc, b + E, opening / 2, 2 * R + E)));   // the clip's mouth, opening upward
        return shell;
      };
      const list = [side(0), side(1)];
      if (click) {   // the pin as short sections bridging leaf A's knuckles (in leaf B's ranges); leaf B lies beside it, `gap` clear of the pin
        const secs = [];
        for (let i = 1; i < n; i += 2) secs.push(cylX(f.pin / 2, range(i - 1)[1] - E, range(i + 1)[0] + E, 0, zc));
        list[0] = union([list[0], ...secs]);
        list[1] = T(list[1].translate([0, -(R + f.pin / 2 + f.gap), 0]));
      } else if (inplace) list[0] = T(M.Manifold.union([list[0], cylX(f.pin / 2, 0, L, 0, zc)]));
      else list.push(cylX(f.pin / 2, 0, L, W + f.gap + f.pin / 2, f.pin / 2));
      m = union(list);
    }
    if (f.kind === 'hinge' && (f.mode === 'clickon' || f.mode === 'living')) {   // 0.14 MW.460: the strain read against the typed allowed one
      const hf2 = f.mode === 'living' ? livingFacts(f) : clickonFacts(f);
      if (hf2.over) warns.push(t('hardware.warn.hinge_strain', { strain: String(+hf2.strain.toFixed(2)), allow: String(f.allow) }));
    }
    if (m.status() !== 'NoError' || m.isEmpty()) fail(t('hardware.err.not_solid'));
    const cut = f.op === 'cut' || f.kind === 'magnetpocket' || f.kind === 'nfcpocket';
    if (f.kind === 'magnetpocket' || f.kind === 'nfcpocket' ? !f.reverse : cut || f.reverse) { m = T(m.mirror([0, 0, 1])); if (cutM) cutM = T(cutM.mirror([0, 0, 1])); }   // a magnet pocket goes into the face; Reverse turns it
    const made = places.map((at) => T(T(T(m.rotate([0, 0, f.angle || 0])).translate([at[0], at[1], 0])).transform(V.frameMatrix(frame))));
    const placed = union(made);
    if (placed.status() !== 'NoError' || placed.isEmpty()) fail(t('hardware.err.not_solid'));
    // 0.15: an open box names its flat outside walls, so Board pegs can stand on one
    const surfs = [], cands = [];
    if (f.kind === 'openbox' && !cut) {
      const a = (f.angle || 0) * Math.PI / 180, turn = (v) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
      const world = (v) => V.add(V.add(V.mul(frame.x, v[0]), V.mul(frame.y, v[1])), V.mul(frame.n, v[2]));
      for (const w of openboxWalls(f)) {
        const p = turn(w.o), o = V.add(frame.o, world([p[0] + f.at[0], p[1] + f.at[1], p[2]])), n = world(turn(w.n));
        surfs.push(MF.plane(`${f.id}.side:${w.wall}`, n, o));   // i18n-ignore: a face name (identifier)
        cands.push({ ref: { face: 'side', entity: w.wall }, frame: V.frameFor(n, o) });
      }
    }
    const faced = drawer || adapter;
    if (faced) {   // the same turn, move and mirror as the piece, for its face surfaces
      const a = (f.angle || 0) * Math.PI / 180, mz = (cut || f.reverse) ? -1 : 1;
      const dir = ([x, y, z]) => { const u = x * Math.cos(a) - y * Math.sin(a), v = x * Math.sin(a) + y * Math.cos(a), w = z * mz; return [0, 1, 2].map((k) => u * frame.x[k] + v * frame.y[k] + w * frame.n[k]); };
      const at = (q) => { const d = dir(q); return [0, 1, 2].map((k) => frame.o[k] + f.at[0] * frame.x[k] + f.at[1] * frame.y[k] + d[k]); };
      surfs.push(...faced.surfs(at, dir));
    }
    ctx.candidates.set(f.id, cands);
    const place = (x) => T(T(T(x.rotate([0, 0, f.angle || 0])).translate([f.at[0], f.at[1], 0])).transform(V.frameMatrix(frame)));
    // 0.16 MW.1629: a part of its own lists the channel and the lid (each piece) as bodies
    if (run && run.list.length > 1 && !cut && !ctx.hasBody()) {
      let n = 0;
      solids = run.list.map((x) => {
        const one = place(f.reverse ? T(x.m.mirror([0, 0, 1])) : x.m), bb = one.boundingBox();
        const id = n++ ? `${f.id}:${n}` : f.id;
        return { id, name: '', colour: null, volume: one.volume(), box: [...bb.min, ...bb.max], shell: true };
      });
    }
    return { tools: [...(cutM ? [{ m: place(cutM), op: 'cut', surfs: [] }] : []), { m: placed, op: cut ? 'cut' : 'add', ...(runFaces ? { surfs: runFaces.surfs, oid: runFaces.oid, faceHint: runFaces.surfs.length } : { surfs }) }], ...(warns.length ? { warning: warns.join(' ') } : {}), ...(info ? { info } : {}), ...(solids ? { solids } : {}) };
  };
}
