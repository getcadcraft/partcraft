/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawerbox-mesh.js — 0.16 MW.1596: the mesh kernel's Drawer box (the data, sizes and checks are in drawerbox.js).
 * drawerSolid(f, lib) → { m, surfs(at, dir), info }. Both pieces are built in the box's own frame (x across, y depth with the front at -y, z up),
 * then laid out for the Show choice: in their print positions (box on its back, drawer on its floor) or in place. Every face is declared: planes
 * and cylinders, each moved with its piece, so STEP gets exact faces.
 */
import * as MF from './meshfaces.js';
import { drawerGeometry, pullPlace, knobShape, BAR_T, BAR_H, BOW_T, BOW_H } from './drawerbox.js';

const E = 1e-3;
const C = Math.SQRT1_2;

export function drawerSolid(f, { M, T, res }) {
  const g = drawerGeometry(f), { W, D, H, inW, c, front, tray, rail, stop } = g;
  const q = Math.max(4, Math.round(res / 4));   // facets per quarter turn
  const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
  const ccw = (p) => (area(p) < 0 ? [...p].reverse() : p);
  const cs = (pts) => T(new M.CrossSection([ccw(pts)], 'Positive'));
  const move = (m, v) => T(m.translate(v));
  const box = (x0, y0, z0, x1, y1, z1) => move(T(M.Manifold.cube([x1 - x0, y1 - y0, z1 - z0])), [x0, y0, z0]);
  const upZ = (pts, z0, z1) => move(T(cs(pts).extrude(z1 - z0)), [0, 0, z0]);                                     // (x, y) pushed up
  const alongY = (pts, y0, y1) => move(T(T(cs(pts).extrude(y1 - y0)).rotate([90, 0, 0])), [0, y1, 0]);           // (x, z) pushed from y0 to y1
  const alongX = (pts, x0, x1) => move(T(T(cs(pts).extrude(x1 - x0)).rotate([90, 0, 90])), [x0, 0, 0]);          // (y, z) pushed from x0 to x1
  const add = (a, b) => T(a.add(b));
  const sub = (a, b) => T(a.subtract(b));
  const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const P = Math.PI;

  // ---- faces, in the box's frame: [piece, type, name, ...]
  const faces = { box: [], drawer: [] };
  const plane = (piece, name, n, o) => faces[piece].push({ type: 'plane', name, n, o });
  const cyl = (piece, name, o, d, r) => faces[piece].push({ type: 'cylinder', name, o, d, r });
  /** A square pyramid: base half size s at `base` along axis (unit, one of the axes), apex s further on; its 4 sides and its base declared. */
  const pyramid = (piece, name, centre, axis, s, base) => {
    const i = axis.findIndex((v) => v !== 0), sg = axis[i], j = (i + 1) % 3, k = (i + 2) % 3;
    const at = (u, v, w) => { const p = [0, 0, 0]; p[i] = base + sg * w; p[j] = centre[j] + u; p[k] = centre[k] + v; return p; };
    const apex = at(0, 0, s);
    for (const [n, a, sign] of [['a', j, 1], ['b', j, -1], ['c', k, 1], ['d', k, -1]]) {
      const nrm = [0, 0, 0]; nrm[i] = sg * C; nrm[a] = sign * C;
      plane(piece, name + ':' + n, nrm, apex);
    }
    const bn = [0, 0, 0]; bn[i] = -sg;
    plane(piece, name + ':base', bn, at(0, 0, 0));
    return T(M.Manifold.hull([at(-s, -s, 0), at(s, -s, 0), at(s, s, 0), at(-s, s, 0), apex]));
  };

  // ---- the box: a rounded prism along y, open at the front, closed at the back
  const r = f.radius;
  const outline = r > 0
    ? [...arc(W / 2 - r, r, r, -P / 2, 0, q), ...arc(W / 2 - r, H - r, r, 0, P / 2, q), ...arc(-W / 2 + r, H - r, r, P / 2, P, q), ...arc(-W / 2 + r, r, r, P, 1.5 * P, q)]
    : [[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]];
  let bx = sub(alongY(outline, -D / 2, D / 2), box(-inW / 2, -D / 2 - E, f.bottom, inW / 2, D / 2 - f.wall, H - f.topT));
  for (const [n, nn, o] of [['outleft', [-1, 0, 0], [-W / 2, 0, 0]], ['outright', [1, 0, 0], [W / 2, 0, 0]], ['under', [0, 0, -1], [0, 0, 0]], ['top', [0, 0, 1], [0, 0, H]],
    ['front', [0, -1, 0], [0, -D / 2, 0]], ['back', [0, 1, 0], [0, D / 2, 0]], ['inleft', [1, 0, 0], [-inW / 2, 0, 0]], ['inright', [-1, 0, 0], [inW / 2, 0, 0]],
    ['floor', [0, 0, 1], [0, 0, f.bottom]], ['ceiling', [0, 0, -1], [0, 0, H - f.topT]], ['inback', [0, -1, 0], [0, D / 2 - f.wall, 0]]]) plane('box', n, nn, o);
  if (r > 0) for (const [i, x, z] of [[0, W / 2 - r, r], [1, W / 2 - r, H - r], [2, -W / 2 + r, H - r], [3, -W / 2 + r, r]]) cyl('box', 'corner:' + i, [x, 0, z], [0, 1, 0], r);

  // ---- the rails, part of the box: V rails whose flanks lean 45 degrees; the stop's pyramid near their front end
  const h = rail.h, grooveCuts = [], notches = [];
  const gapex = h + c * Math.SQRT2;   // the groove's point, from the box's face
  const places = f.rails === 'under'
    ? rail.xs.map((x, i) => ({ i, at: (d, w, y) => [x + w, y, f.bottom + d], axis: [0, 0, 1], base: f.bottom }))
    : [-1, 1].map((s, i) => ({ i, side: s, at: (d, w, y) => [s * (inW / 2 - d), y, rail.z + w], axis: [-s, 0, 0], base: s * inW / 2 }));
  for (const pl of places) {
    // the profile in the plane across the rail: (d into the box, w sideways)
    const prism = (dApex, dBase, y0, y1) => {
      const half = dApex - dBase, pts = [pl.at(dBase, -half, 0), pl.at(dApex, 0, 0), pl.at(dBase, half, 0)];
      return f.rails === 'under' ? alongY(pts.map((p) => [p[0], p[2]]), y0, y1) : alongY(pts.map((p) => [p[0], p[2]]), y0, y1);
    };
    bx = add(bx, prism(h, -E, rail.y0, rail.y1 + E));
    const flank = (piece, name, dApex, side) => {
      const apex = pl.at(dApex, 0, 0), side1 = pl.at(0, side * dApex, 0), o0 = pl.at(0, 0, 0);
      // the flank's normal points away from the profile: half way out of the face, half way sideways
      const up = pl.at(1, 0, 0).map((v, k) => v - o0[k]), across = pl.at(0, 1, 0).map((v, k) => v - o0[k]);
      void side1;
      plane(piece, name, up.map((v, k) => C * (v + side * across[k])), apex);
    };
    for (const s of [-1, 1]) flank('box', `rail:${pl.i}:${s < 0 ? 0 : 1}`, h, s);
    plane('box', `rail:${pl.i}:end`, [0, -1, 0], pl.at(0, 0, rail.y0));
    // the groove in the drawer, from the drawer's face out past its back; its mouth starts just outside the drawer's face
    grooveCuts.push(prism(gapex, c - 0.05, tray.y0, tray.y1 + 1));
    for (const s of [-1, 1]) flank('drawer', `groove:${pl.i}:${s < 0 ? 0 : 1}`, gapex, s);
    if (stop) {
      const zb = h + stop.bh - stop.s;   // the pyramid's base, from the box's face
      const centre = pl.at(0, 0, stop.ya);
      bx = add(bx, pyramid('box', `stop:${pl.i}`, centre, pl.axis, stop.s, pl.at(zb, 0, stop.ya)[pl.axis.findIndex((v) => v !== 0)]));
      // the notches: the stop's pyramid moved out by the clearance, cut at the closed place and at the pulled-out place
      const apexD = h + stop.bh + c * Math.SQRT2, baseD = c - 0.05, sn = apexD - baseD;
      for (const [k, y] of [['closed', stop.ya], ['out', stop.yb]]) {
        notches.push(pyramid('drawer', `notch:${pl.i}:${k}`, pl.at(0, 0, y), pl.axis, sn, pl.at(baseD, 0, y)[pl.axis.findIndex((v) => v !== 0)]));
      }
    }
  }

  // ---- the drawer's tray
  const tx = tray.x, wt = f.drWall;
  let dr = sub(box(-tx, tray.y0, tray.z0, tx, tray.y1, tray.z1), box(-tx + wt, tray.y0 + wt, tray.z0 + f.drFloor, tx - wt, tray.y1 - wt, tray.z1 + E));
  for (const [n, nn, o] of [['left', [-1, 0, 0], [-tx, 0, 0]], ['right', [1, 0, 0], [tx, 0, 0]], ['under', [0, 0, -1], [0, 0, tray.z0]], ['rim', [0, 0, 1], [0, 0, tray.z1]],
    ['rear', [0, 1, 0], [0, tray.y1, 0]], ['inleft', [1, 0, 0], [-tx + wt, 0, 0]], ['inright', [-1, 0, 0], [tx - wt, 0, 0]], ['infloor', [0, 0, 1], [0, 0, tray.z0 + f.drFloor]],
    ['infront', [0, 1, 0], [0, tray.y0 + wt, 0]], ['inrear', [0, -1, 0], [0, tray.y1 - wt, 0]]]) plane('drawer', n, nn, o);

  // ---- the front plate
  const fx = front.x, { y0, y1, z0, z1 } = front;
  let plate;
  if (f.frontStyle === 'bevel') {
    const b = f.bevelW, pts = [];
    for (const [y, i] of [[y0, b], [y0 + b, 0], [y1 + E, 0]]) for (const x of [-fx + i, fx - i]) for (const z of [z0 + i, z1 - i]) pts.push([x, y, z]);
    plate = T(M.Manifold.hull(pts));
    plane('drawer', 'bevel:left', [-C, -C, 0], [-fx, y0 + b, 0]); plane('drawer', 'bevel:right', [C, -C, 0], [fx, y0 + b, 0]);
    plane('drawer', 'bevel:bottom', [0, -C, -C], [0, y0 + b, z0]); plane('drawer', 'bevel:top', [0, -C, C], [0, y0 + b, z1]);
  } else plate = box(-fx, y0, z0, fx, y1 + E, z1);
  for (const [n, nn, o] of [['face', [0, -1, 0], [0, y0, 0]], ['inside', [0, 1, 0], [0, y1, 0]], ['edgeleft', [-1, 0, 0], [-fx, 0, 0]], ['edgeright', [1, 0, 0], [fx, 0, 0]],
    ['edgebottom', [0, 0, -1], [0, 0, z0]], ['edgetop', [0, 0, 1], [0, 0, z1]]]) plane('drawer', n, nn, o);
  dr = add(dr, plate);
  if (f.frontStyle === 'frame') {   // a sunk field; its top wall leans 45 degrees so it needs no support
    const d = f.frameD, xf = fx - f.frameW, lo = z0 + f.frameW, hi = z1 - f.frameW;
    dr = sub(dr, alongX([[y0 - E, lo], [y0 + d, lo], [y0 + d, hi - d], [y0 - E, hi + E]], -xf, xf));
    plane('drawer', 'field', [0, -1, 0], [0, y0 + d, 0]);
    plane('drawer', 'field:left', [1, 0, 0], [-xf, 0, 0]); plane('drawer', 'field:right', [-1, 0, 0], [xf, 0, 0]);
    plane('drawer', 'field:bottom', [0, 0, 1], [0, 0, lo]); plane('drawer', 'field:top', [0, -C, -C], [0, y0, hi]);
  }
  // the grooves are cut from the tray only: they start at the front plate's back
  for (const cut of grooveCuts) dr = sub(dr, cut);
  for (const cut of notches) dr = sub(dr, cut);

  // ---- the pull, on the face of the front (the field's face when framed)
  const fy = g.faceY, p = f.pull === 'none' ? null : pullPlace(f, g);
  if (f.pull === 'knob') {
    const k = knobShape(f), n = Math.max(12, res);
    // turned about its own axis, then the axis tipped 45 degrees up and out: every side is then 45 degrees or steeper
    const profile = [[0, -k.root], [k.rn, -k.root], [k.rn, k.ln], [k.rh, k.ln], [k.rh, k.ln + k.ht], [0, k.ln + k.ht]];
    const turned = move(T(T(cs(profile).revolve(n)).rotate([45, 0, 0])), [0, fy, p.root]);
    dr = add(dr, T(turned.intersect(box(-k.rh - 1, fy - k.reach - 2, p.lo - k.rh - 2, k.rh + 1, fy + 0.5, p.hi + 1))));
    const axis = [0, -C, C], along = (s) => [0, fy - s * C, p.root + s * C];
    cyl('drawer', 'knob:neck', along(0), axis, k.rn); cyl('drawer', 'knob:head', along(0), axis, k.rh);
    plane('drawer', 'knob:under', [0, C, -C], along(k.ln)); plane('drawer', 'knob:end', axis, along(k.ln + k.ht));
  } else if (f.pull === 'bar' || f.pull === 'bow') {
    const bow = f.pull === 'bow', a = f.pullLen / 2, out = p.out, top = p.hi;
    let plan;
    if (bow) {   // an arch through the two feet and the tip, seen from above
      const R = (a * a + out * out) / (2 * out), cy = fy - (out - R);   // y = face - distance out; the arc's middle
      const ring = (rr) => { const half = Math.acos(Math.max(-1, Math.min(1, (R - out - 0.5) / rr))); return arc(0, cy, rr, -P / 2 - half, -P / 2 + half, 4 * q); };
      const outer = ring(R), inner = ring(R - BOW_T);
      plan = sub(upZ(outer, p.lo - 1, top), upZ(inner, p.lo - 1 - E, top + E));
      cyl('drawer', 'bow:outer', [0, cy, 0], [0, 0, 1], R); cyl('drawer', 'bow:inner', [0, cy, 0], [0, 0, 1], R - BOW_T);
      plane('drawer', 'bow:cut', [0, 1, 0], [0, fy + 0.5, 0]);
    } else {
      plan = sub(upZ([[-a, fy - out], [a, fy - out], [a, fy + 0.5], [-a, fy + 0.5]], p.lo - 1, top),
        upZ([[-a + BAR_T, fy - f.pullClear], [a - BAR_T, fy - f.pullClear], [a - BAR_T, fy + 1], [-a + BAR_T, fy + 1]], p.lo - 1 - E, top + E));
      for (const s of [-1, 1]) { plane('drawer', 'bar:end' + (s < 0 ? 0 : 1), [s, 0, 0], [s * a, 0, 0]); plane('drawer', 'bar:gap' + (s < 0 ? 0 : 1), [-s, 0, 0], [s * (a - BAR_T), 0, 0]); }
      plane('drawer', 'bar:outer', [0, -1, 0], [0, fy - out, 0]); plane('drawer', 'bar:inner', [0, 1, 0], [0, fy - f.pullClear, 0]);
    }
    // the underside rises 45 degrees from the face
    const trim = alongX([[fy + 0.5, p.root - 0.5], [fy + 0.5, top + 1], [fy - out - 2, top + 1], [fy - out - 2, p.root + out + 2]], -a - 2, a + 2);
    dr = add(dr, T(plan.intersect(trim)));
    plane('drawer', 'pull:under', [0, -C, -C], [0, fy, p.root]); plane('drawer', 'pull:top', [0, 0, 1], [0, 0, top]);
    void (bow ? BOW_H : BAR_H);
  } else if (f.pull === 'cup') {
    const rr = f.cupW / 2, d = f.cupDepth;
    const half = alongY([...arc(0, p.root, rr, P, 2 * P, 2 * q)], fy - E, fy + d);
    const trim = alongX([[fy - E, p.root - rr - 1], [fy + d, p.root - rr - 1], [fy + d, p.root - d], [fy - E, p.root + E]], -rr - 1, rr + 1);
    dr = sub(dr, T(half.intersect(trim)));
    cyl('drawer', 'cup:round', [0, 0, p.root], [0, 1, 0], rr); plane('drawer', 'cup:back', [0, -1, 0], [0, fy + d, 0]); plane('drawer', 'cup:roof', [0, -C, -C], [0, fy, p.root]);
  } else if (f.pull === 'notch') {
    const w = f.notchW / 2, low = z1 - f.notchD, rn = Math.min(f.notchD, w);
    const pts = [[w, z1 + E], [-w, z1 + E]];
    for (const [cx, a0] of [[-w + rn, P], [w - rn, 1.5 * P]]) for (const pt of arc(cx, low + rn, rn, a0, a0 + P / 2, q)) { const last = pts[pts.length - 1]; if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 1e-9) pts.push(pt); }
    dr = sub(dr, alongY(pts, y0 - E, tray.y0 + wt + E));
    for (const s of [-1, 1]) {
      plane('drawer', 'notch:side' + (s < 0 ? 0 : 1), [-s, 0, 0], [s * w, 0, 0]);
      cyl('drawer', 'notch:corner' + (s < 0 ? 0 : 1), [s * (w - rn), 0, low + rn], [0, 1, 0], rn);
    }
    plane('drawer', 'notch:floor', [0, 0, 1], [0, 0, low]);
  }

  // ---- lay the pieces out
  const pullOut = p && p.out > 0 ? p.out : 0;
  const dy0 = y0 - pullOut, dy1 = tray.y1, ym = (dy0 + dy1) / 2;
  const dw = 2 * Math.max(fx, p ? p.half : 0);
  // print positions: the box on its back with the opening up; the drawer on its floor
  const layout = {
    box: { pt: (v, dx) => [v[0] + dx, v[2] - H / 2, D / 2 - v[1]], dir: (v) => [v[0], v[2], -v[1]] },
    drawer: { pt: (v, dx) => [v[0] + dx, v[1] - ym, v[2] - tray.z0], dir: (v) => [v[0], v[1], v[2]] },
    place: { pt: (v, dx) => [v[0] + dx, v[1], v[2]], dir: (v) => [v[0], v[1], v[2]] },
  };
  const printBox = (m) => move(T(T(m.rotate([-90, 0, 0])).translate([0, -H / 2, D / 2])), [0, 0, 0]);
  const show = f.dbShow;
  let shiftBox = 0, shiftDrawer = 0;
  if (show === 'both') { const total = W + f.gap + dw; shiftBox = -total / 2 + W / 2; shiftDrawer = total / 2 - dw / 2; }
  const pieces = [];
  const items = [];
  if (show !== 'drawer') {
    const how = show === 'inplace' ? layout.place : layout.box;
    const m = show === 'inplace' ? bx : move(printBox(bx), [shiftBox, 0, 0]);
    pieces.push(m); items.push(['box', how, shiftBox]);
  }
  if (show !== 'box') {
    const how = show === 'inplace' ? layout.place : layout.drawer;
    const m = show === 'inplace' ? dr : move(dr, [shiftDrawer, -ym, -tray.z0]);
    pieces.push(m); items.push(['drawer', how, shiftDrawer]);
  }
  const m = pieces.length === 1 ? pieces[0] : T(M.Manifold.union(pieces));
  const info = { boxVolume: bx.volume(), drawerVolume: dr.volume(), overlap: bx.intersect(dr).volume(), travel: stop ? stop.travel : null };
  /** The face surfaces for the placed piece: at(point) and dir(vector) map the piece's own frame into the part. */
  const surfs = (at, dir) => items.flatMap(([piece, how, dx]) => faces[piece].map((s) => (s.type === 'plane'
    ? MF.plane(`${f.id}.${piece}:${s.name}`, dir(how.dir(s.n)), at(how.pt(s.o, dx)))   // i18n-ignore: a face name (identifier)
    : MF.cylinder(`${f.id}.${piece}:${s.name}`, at(how.pt(s.o, dx)), dir(how.dir(s.d)), s.r))));   // i18n-ignore: a face name (identifier)
  const drawerAt = show === 'box' ? null : show === 'inplace' ? [0, 0, 0] : [shiftDrawer, -ym, -tray.z0];   // 0.16 MW.1728: where an Insert tray finds the drawer
  return { m, surfs, info, drawerAt, parts: { box: bx, drawer: dr } };
}
