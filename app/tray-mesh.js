/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys and identifiers only; the words go through t(). */
/**
 * tray-mesh.js — 0.16 MW.1728: the mesh kernel's Insert tray (fields and words: tray.js). The cavity is read from a box step's own sizes, or from
 * the body under a picked rim face; the tray (floor plate, walls, dividers, finger notches) is built in the cavity's own axes, then laid beside
 * the body on its print plane, or (Show in place) stood inside the box.
 *
 * Under a rim face the outline is the free space that stays free all the way down: the rim's inner loop less the shadow of everything of the body
 * between the floor and the rim (an exact projection), so a tray passes every narrowing on its way in.
 */
import * as V from './vec.js';
import { t } from './i18n.js';
import { rrect, faceRing } from './boxlid-mesh.js';
import { dividerRects } from './boxlid-cells.js';
import { slideFacts } from './boxlid-closures.js';
import { screwDims } from './boxlid-screw.js';
import { openboxGeometry } from './hardware.js';
import { drawerGeometry } from './drawerbox.js';
import { drawerSolid } from './drawerbox-mesh.js';
import { isTraySource } from './tray.js';

const E = 1e-3;
export const LID_ROOM = 0.2;     // mm between the tray's top and the underside of a lid's plug
export const SHOW_LIFT = 0.05;   // mm a tray shown in place stands off the floor, so the two stay separate pieces
export const FLOOR_FLAT = 0.2;   // mm the floor under the tray may rise or fall

const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const inside = (p, [x, y]) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if ((a[1] > y) !== (b[1] > y) && x < a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])) c = !c;
  }
  return c;
};
const nearest = (p, [x, y]) => {
  let best = Infinity;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    const k = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
    best = Math.min(best, Math.hypot(a[0] + k * dx - x, a[1] + k * dy - y));
  }
  return best;
};
/** Where the line of constant second axis `at` lies inside the loops: [[from, to], ...]. swap = read the loops as (y, x). */
function spans(loops, at, swap = false) {
  const xs = [];
  for (const p of loops) for (let i = 0; i < p.length; i++) {
    const a = swap ? [p[i][1], p[i][0]] : p[i], q = p[(i + 1) % p.length], b = swap ? [q[1], q[0]] : q;
    if ((a[1] > at) !== (b[1] > at)) xs.push(a[0] + (b[0] - a[0]) * (at - a[1]) / (b[1] - a[1]));
  }
  xs.sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]);
  return out;
}
const widest = (list) => list.reduce((a, s) => (!a || s[1] - s[0] > a[1] - a[0] ? s : a), null);
/** A point inside a simple loop: its centroid when that is inside, else the middle of the widest stretch at the centroid's height. */
function pointIn(p) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < p.length; i++) { const u = p[i], v = p[(i + 1) % p.length], k = u[0] * v[1] - v[0] * u[1]; a += k; cx += (u[0] + v[0]) * k; cy += (u[1] + v[1]) * k; }
  const c = [cx / (3 * a), cy / (3 * a)];
  if (inside(p, c)) return c;
  const s = widest(spans([p], c[1] + 1e-6));
  return s ? [(s[0] + s[1]) / 2, c[1]] : p[0];
}

export function trayTools(f, ctx, lib) {
  const { fail, resolvePlane, bodyFaces, findFace } = lib;
  const M = ctx.M, T = ctx.T;
  const res = Math.max(8, Math.min(720, Math.round(ctx.part.resolution || 64)));
  const quarter = Math.max(4, Math.round(res / 4));
  const R6 = (v) => +Number(v).toPrecision(6);
  const cs = (loops) => T(new M.CrossSection(loops, 'Positive'));
  const off = (c, d) => T(c.offset(d, 'Miter', 2, res));
  const up = (c, h, z = 0) => T(T(c.extrude(h)).translate([0, 0, z]));
  const box = (x0, y0, z0, x1, y1, z1) => T(T(M.Manifold.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
  const rect = (x0, y0, x1, y1) => cs([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]);

  // ---- the cavity: region (2D, in its own axes), origin (world, on the floor), axes, depth up to the rim, the lid's reach
  const c = f.clearance;
  let region, ex, ey, ez, floorAt, depth, zone = 0, lay, lx = 0, ly = 0, source = null, standing = true, level = 0, outline;
  if (f.trFor !== 'rim') {
    const at = ctx.part.features.findIndex((g) => g.id === f.trFor), mine = ctx.part.features.findIndex((g) => g.id === f.id);
    const src = ctx.part.features[at];
    if (!src) fail(t('hardware.err.tray_gone'));
    if (!isTraySource(src)) fail(t('hardware.err.tray_source', { name: src.name }));
    if (mine >= 0 && at > mine) fail(t('hardware.err.tray_later', { name: src.name }));
    if (ctx.results.get(src.id)?.status !== 'ok') fail(t('hardware.err.tray_broken', { name: src.name }));
    source = src;
    const frame = resolvePlane(src.plane, ctx), a = (src.angle || 0) * Math.PI / 180;
    ex = V.add(V.mul(frame.x, Math.cos(a)), V.mul(frame.y, Math.sin(a)));
    ey = V.add(V.mul(frame.x, -Math.sin(a)), V.mul(frame.y, Math.cos(a)));
    ez = frame.n;
    const base = V.add(frame.o, V.add(V.mul(frame.x, src.at[0]), V.mul(frame.y, src.at[1])));
    let ox = 0, oy = 0, oz = 0, loop;
    if (src.type === 'boxlid') {
      loop = rrect(src.length - 2 * src.wall, src.width - 2 * src.wall, Math.max(src.radius - src.wall, 0), quarter);
      oz = src.floor; depth = src.height - src.floor;
      if (src.style === 'plug' || src.style === 'both') zone = src.depth;
      else if (src.style === 'slide') zone = src.height - slideFacts(src).sill;
      else if (src.style === 'screw') zone = screwDims(src, (src.length - 2 * src.wall) / 2, src.wall).zone || 0;
      lx = 0;
    } else if (src.kind === 'openbox') {
      const g = openboxGeometry(src);
      if (!(src.bottom > 0)) fail(t('hardware.err.tray_floorless', { name: src.name }));
      if (src.boxShape === 'round') { const r = src.boxD / 2 - src.wall; loop = Array.from({ length: res }, (_, i) => [r * Math.cos(2 * Math.PI * i / res), r * Math.sin(2 * Math.PI * i / res)]); }
      else loop = rrect(g.inLength, g.inWidth, g.inner, quarter);
      oz = src.bottom; depth = g.inHeight;
      standing = !src.reverse;
    } else {   // the drawer of a Drawer box, not its shell
      const g = drawerGeometry(src), w = src.drWall, y0 = g.tray.y0 + w, y1 = g.tray.y1 - w;
      loop = rrect(2 * (g.tray.x - w), y1 - y0, 0, 1);
      depth = g.tray.z1 - (g.tray.z0 + src.drFloor);
      const where = drawerSolid(src, { M, T, res }).drawerAt;   // where the drawer is shown; null when only the box is
      standing = !!where && !src.reverse;
      const d = where || [0, 0, 0];
      ox = d[0]; oy = (y0 + y1) / 2 + d[1]; oz = g.tray.z0 + src.drFloor + d[2];
    }
    region = cs([loop]);
    floorAt = V.add(base, V.add(V.mul(ex, ox), V.add(V.mul(ey, oy), V.mul(ez, oz))));
    if (f.trRest > 0) fail(t('hardware.err.tray_no_ledge', { z: R6(f.trRest) }));
    outline = region;
    lay = { x: frame.x, y: frame.y, n: frame.n, o: base };
  } else {
    if (!ctx.body) fail(t('hardware.err.tray_no_body'));
    const B = bodyFaces(ctx);
    const fi = f.trRim ? findFace(B.faces, f.trRim) : -1;
    if (fi < 0) fail(t('hardware.err.tray_rim_gone'));
    const fc = B.faces[fi];
    if (fc.type !== 'plane') fail(t('hardware.err.tray_rim_flat'));
    const ring = faceRing(B, fc);
    const n = V.norm(ring.n);
    // the cavity's axes: as near the print plane's (the top plane: its normal is up) as the face allows, so a tray beside the body keeps its directions
    const ground = resolvePlane({ kind: 'base', name: 'top' }, ctx);
    let ax = V.sub(ground.x, V.mul(n, V.dot(ground.x, n)));
    if (V.len(ax) < 0.5) ax = V.sub(ground.y, V.mul(n, V.dot(ground.y, n)));
    ex = V.norm(ax); ey = V.cross(n, ex); ez = n;
    const o = ring.o;
    const to2 = (p) => { const d = V.sub(p, o); return [V.dot(d, ex), V.dot(d, ey)]; };
    const loops = ring.loops.map((l) => l.map(([u, v]) => to2(V.add(o, V.add(V.mul(ring.X, u), V.mul(ring.Y, v))))));
    const nest = loops.map((l, i) => loops.filter((m, j) => j !== i && inside(m, l[0])).length);
    const holes = loops.map((l, i) => i).filter((i) => nest[i] % 2 === 1);
    if (!holes.length) fail(t('hardware.err.tray_not_hollow'));
    const hit = f.trRimAt ? to2(f.trRimAt) : null;
    let pick = holes[0];
    if (hit) pick = holes.find((i) => inside(loops[i], hit)) ?? holes.reduce((a, i) => (nearest(loops[i], hit) < nearest(loops[a], hit) ? i : a), holes[0]);
    if (loops.some((l, i) => i !== pick && nest[i] > nest[pick] && inside(loops[pick], l[0]))) fail(t('hardware.err.tray_islands'));
    const rim = area(loops[pick]) < 0 ? [...loops[pick]].reverse() : loops[pick];
    // the body in the cavity's axes, the rim at height 0
    const local = T(ctx.body.transform(V.basisMatrix([ex[0], ey[0], n[0]], [ex[1], ey[1], n[1]], [ex[2], ey[2], n[2]], [-V.dot(ex, o), -V.dot(ey, o), -V.dot(n, o)])));
    // the floor: lines down from a point inside the opening and from a grid across it; the level met most often is the floor (a post or a
    // step under one point must not stand for it)
    const mesh = local.getMesh(), P = mesh.vertProperties, I = mesh.triVerts, np = mesh.numProp;
    const down = (px, py) => {
      let z0 = -Infinity;
      for (let k = 0; k < I.length; k += 3) {
        const A = I[k] * np, Bk = I[k + 1] * np, C = I[k + 2] * np;
        const d = (P[Bk + 1] - P[C + 1]) * (P[A] - P[C]) + (P[C] - P[Bk]) * (P[A + 1] - P[C + 1]);
        if (Math.abs(d) < 1e-12) continue;
        const u = ((P[Bk + 1] - P[C + 1]) * (px - P[C]) + (P[C] - P[Bk]) * (py - P[C + 1])) / d;
        const v = ((P[C + 1] - P[A + 1]) * (px - P[C]) + (P[A] - P[C]) * (py - P[C + 1])) / d;
        if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue;
        const z = u * P[A + 2] + v * P[Bk + 2] + (1 - u - v) * P[C + 2];
        if (z < -0.01 && z > z0) z0 = z;
      }
      return z0;
    };
    const centre = pointIn(rim), xs = rim.map((p) => p[0]), ys = rim.map((p) => p[1]);
    const probes = [centre, centre];
    for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) {
      const p = [Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * i / 6 + 0.0137, Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * j / 6 + 0.0071];
      if (inside(rim, p)) probes.push(p);
    }
    const levels = new Map();
    for (const [px, py] of probes) { const z = down(px, py); if (z > -Infinity) { const k = Math.round(z * 1e3) / 1e3; levels.set(k, (levels.get(k) || 0) + 1); } }
    let zf = [...levels].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? -Infinity;
    if (!(zf <= -1)) fail(t('hardware.err.tray_not_hollow'));
    zf = Math.round(zf * 1e4) / 1e4;
    depth = -zf; level = zf + f.trRest;
    floorAt = V.add(o, V.mul(n, zf));
    const hole = cs([rim]);
    const free = (from) => {
      const prism = up(off(hole, -0.002), -from - 0.002, from);
      const inWay = T(local.intersect(prism));
      // a shell can leave flat slivers in its hollow: the shadow is taken in by a hair and let out again, which drops their lines
      const left = inWay.isEmpty() ? hole : T(hole.subtract(off(off(cs(T(inWay.project()).toPolygons()), -0.01), 0.01)));
      return off(off(left, -0.01), 0.01);   // without the hair-thin rings left where a face of the body lies on the prism's side
    };
    if (!(level + FLOOR_FLAT < -1)) fail(t('hardware.err.tray_shallow', { max: R6(Math.max(0, depth - f.trRest)) }));
    const open = free(level + FLOOR_FLAT);
    const polys = open.toPolygons().filter((p) => Math.abs(area(p)) > 0.05);
    const outers = polys.filter((p) => area(p) > 0).sort((a, b) => area(b) - area(a));
    if (!outers.length) fail(t('hardware.err.tray_no_room'));
    if (polys.some((p) => area(p) < 0 && area(p) < -0.5)) fail(t('hardware.err.tray_islands'));
    if (outers.length > 1 && area(outers[1]) > 0.01 * area(outers[0])) fail(t('hardware.err.tray_split'));
    region = cs([outers[0]]);
    outline = region;
    // under the tray: a flat floor (rest 0), or a ledge that carries it
    const under = off(region, -c);
    if (!under.isEmpty()) {
      const below = T(local.slice(level - FLOOR_FLAT - 0.001));
      if (f.trRest > 0) {
        const carried = T(under.intersect(below)), b = under.bounds(), mid = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2];
        const hull = carried.isEmpty() ? null : T(carried.hull()).toPolygons();
        const gapTop = T(under.subtract(T(local.slice(level + 0.01)))).area();
        if (!(carried.area() >= 1 && hull.some((p) => inside(p, mid)) && gapTop > 0.5 * under.area())) fail(t('hardware.err.tray_no_ledge', { z: R6(f.trRest) }));
      } else if (T(under.subtract(below)).area() > 0.5) fail(t('hardware.err.tray_floor'));
    }
    // beside the body, standing on its lowest level
    const bb = ctx.body.boundingBox();
    let low = Infinity, at0 = [0, 0, 0];
    for (let i = 0; i < 8; i++) { const p = [0, 1, 2].map((k) => ((i >> k) & 1 ? bb.max[k] : bb.min[k])); low = Math.min(low, V.dot(p, ground.n)); at0 = V.add(at0, V.mul(p, 1 / 8)); }
    lay = { x: ground.x, y: ground.y, n: ground.n, o: V.add(at0, V.mul(ground.n, low - V.dot(at0, ground.n))) };
  }

  // ---- the wall height
  const avail = depth - f.trRest - zone - (zone > 0 ? LID_ROOM : 0);
  if (!(avail >= f.trFloor + 1)) fail(t('hardware.err.tray_shallow', { max: R6(Math.max(0, avail)) }));
  const H = f.trHigh > 0 ? f.trHigh : avail;
  if (H > avail + 1e-9) fail(t(zone > 0 ? 'hardware.err.tray_under_lid' : 'hardware.err.tray_above_rim', { max: R6(avail), z: R6(zone) }));
  if (H < f.trFloor + 0.5) fail(t('hardware.err.tray_shallow', { max: R6(avail) }));

  // ---- the tray, its underside at 0
  const out = off(outline, -c);
  if (out.isEmpty()) fail(t('hardware.err.tray_no_room'));
  const pieces = out.toPolygons().filter((p) => area(p) > 0.05);
  if (pieces.length !== 1) fail(t('hardware.err.tray_no_room'));
  const bb2 = out.bounds(), W = bb2.max[0] - bb2.min[0], D = bb2.max[1] - bb2.min[1], mid = [(bb2.min[0] + bb2.max[0]) / 2, (bb2.min[1] + bb2.max[1]) / 2];
  const inner = off(out, -f.wall);
  if (inner.isEmpty() || inner.area() < 1) fail(t('hardware.err.tray_walls', { w: R6(f.wall), x: R6(W), y: R6(D) }));
  let tray = T(up(out, H).subtract(up(inner, H, f.trFloor)));
  const nL = f.trL, nW = f.trW;
  const cell = [(W - 2 * f.wall - (nL - 1) * f.trDiv) / nL, (D - 2 * f.wall - (nW - 1) * f.trDiv) / nW];
  if (nL > 1 || nW > 1) {
    if ((nL > 1 && !(cell[0] >= 2)) || (nW > 1 && !(cell[1] >= 2))) fail(t('hardware.err.tray_cells_small', { a: R6(Math.max(0, cell[0])), b: R6(Math.max(0, cell[1])) }));
    const keep = off(inner, f.wall / 2);
    const walls = dividerRects({ length: W, width: D, wall: f.wall, cellsL: nL, cellsW: nW, divider: f.trDiv }, f.wall / 2)
      .map(([x0, x1, y0, y1]) => up(T(rect(x0 + mid[0], y0 + mid[1], x1 + mid[0], y1 + mid[1]).intersect(keep)), H - f.trFloor + E, f.trFloor - E));
    tray = T(M.Manifold.union([tray, ...walls]));
    tray = T(tray.intersect(up(out, H)));
  }
  let notchDepth = 0;
  if (f.trNotch === 'two') {
    // in the two walls at the ends of the longer direction
    const alongX = W >= D, loops = out.toPolygons(), hollow = inner.toPolygons();
    const lo = alongX ? bb2.min[0] : bb2.min[1], hi = alongX ? bb2.max[0] : bb2.max[1];
    notchDepth = Math.max(Math.min(f.trNotchW / 2, (H - f.trFloor) * 0.6), Math.min(2, H - f.trFloor));
    for (const s of [-1, 1]) {
      const end = s < 0 ? lo : hi;
      const flat = widest(spans(loops, end - s * Math.min(f.wall / 2, 0.5), alongX));
      const max = flat ? Math.max(0, flat[1] - flat[0] - 2 * f.wall) : 0;
      if (!flat || f.trNotchW > max + 1e-9) fail(t('hardware.err.tray_notch', { w: R6(f.trNotchW), max: R6(max) }));
      const v = (flat[0] + flat[1]) / 2, w = f.trNotchW / 2, r = Math.min(notchDepth, w), low = H - notchDepth;
      // how far in the wall reaches across the notch (a round wall reaches further at its sides)
      let reach = f.wall;
      for (let i = 0; i <= 8; i++) {
        const list = spans(hollow, v + w * (1 - 1e-6) * (i / 4 - 1), !alongX);
        if (list.length) reach = Math.max(reach, Math.abs(end - (s < 0 ? list[0][0] : list[list.length - 1][1])));
      }
      reach = Math.min(reach, (hi - lo) / 2 - 0.5);
      const prof = [[v + w, H + 1], [v - w, H + 1]];
      for (const [cx, a0] of [[v - w + r, Math.PI], [v + w - r, 1.5 * Math.PI]]) {
        for (let i = 0; i <= quarter; i++) { const a = a0 + (Math.PI / 2) * i / quarter, p = [cx + r * Math.cos(a), low + r + r * Math.sin(a)], q = prof[prof.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9) prof.push(p); }
      }
      const from = s < 0 ? end - 1 : end - reach - 0.05, len = reach + 1.05;
      const cut = alongX
        ? T(T(T(cs([prof]).extrude(len)).rotate([90, 0, 90])).translate([from, 0, 0]))
        : T(T(T(cs([prof]).extrude(len)).rotate([90, 0, 0])).translate([0, from + len, 0]));
      tray = T(tray.subtract(cut));
    }
  }
  if (tray.status() !== 'NoError' || tray.isEmpty()) fail(t('hardware.err.not_solid'));

  // ---- where it goes
  const place = (m, x, y, n, o) => T(m.transform(V.basisMatrix(x, y, n, o)));
  if (source) {   // whatever the box holds (dividers, screw posts, board mounts) would be run through
    const there = place(tray, ex, ey, ez, V.add(floorAt, V.mul(ez, 0.01)));
    if (standing && c > 0 && T(there.intersect(ctx.body)).volume() > 0.01) fail(t('hardware.err.tray_inside'));
  }
  // beside: past everything along the print plane's X, standing on that plane
  const bbw = ctx.body.boundingBox();
  let far = -Infinity;
  for (let i = 0; i < 8; i++) far = Math.max(far, V.dot(V.sub([0, 1, 2].map((k) => ((i >> k) & 1 ? bbw.max[k] : bbw.min[k])), lay.o), lay.x));
  const tb = tray.boundingBox();
  const beside = V.add(lay.o, V.add(V.mul(lay.x, far + f.gap - tb.min[0]), V.mul(lay.y, -(tb.min[1] + tb.max[1]) / 2)));
  let placed;
  if (f.trShow === true) {
    if (!(c > 0) || !standing) fail(t('hardware.err.tray_show'));
    placed = place(tray, ex, ey, ez, V.add(floorAt, V.mul(ez, f.trRest + SHOW_LIFT)));
  } else placed = place(tray, lay.x, lay.y, lay.n, beside);
  if (placed.status() !== 'NoError' || placed.isEmpty()) fail(t('hardware.err.not_solid'));

  // the tray alone, lying flat at the origin, for its own file (the view's axes: y up)
  const flat = T(tray.translate([-(tb.min[0] + tb.max[0]) / 2, -(tb.min[1] + tb.max[1]) / 2, -tb.min[2]]));
  const g = flat.getMesh(), np = g.numProp, positions = new Float32Array((g.vertProperties.length / np) * 3);
  for (let i = 0; i < positions.length / 3; i++) positions.set([g.vertProperties[i * np], g.vertProperties[i * np + 2], -g.vertProperties[i * np + 1]], i * 3);
  const rb = region.bounds();
  const info = {
    tray: {
      mesh: { positions, indices: Uint32Array.from(g.triVerts) },
      size: [W, D, H], cavity: [rb.max[0] - rb.min[0], rb.max[1] - rb.min[1], depth], cells: nL * nW, cell, notch: notchDepth,
      zone, rest: f.trRest, inPlace: f.trShow === true, lift: SHOW_LIFT, volume: tray.volume(),
    },
  };
  ctx.candidates.set(f.id, []);
  return { tools: [{ m: placed, op: 'add', surfs: [] }], info };
}
