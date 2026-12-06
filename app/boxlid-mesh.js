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
 * The two pieces are added to the part as two disjoint tools; the part's volume is the sum. Round shapes are facets (Curves setting).
 */
import * as V from './vec.js';
import { boxlidProblem, postCentres, postTop, mountCentres, headD } from './boxlid.js';
import { SCREWS } from './hardware.js';
import { t } from './i18n.js';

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
    const P = B.mesh.positions, I = B.mesh.indices;
    const n = fc.n;
    const X = V.norm(Math.abs(n[0]) < 0.9 ? V.cross(n, [1, 0, 0]) : V.cross(n, [0, 1, 0])), Y = V.cross(n, X);
    // a face the kernel split into pieces (a shelled rim comes back in several) is read as one: same name, same plane
    const mine = new Set();
    B.faces.forEach((q, i) => { if (q.name === fc.name && q.type === 'plane' && q.n && V.dot(q.n, n) > 0.9999 && Math.abs(V.dot(V.sub(q.o, fc.o), n)) < 1e-4) mine.add(i); });
    const cnt = new Map(), dir = new Map();
    for (let ti = 0; ti < I.length / 3; ti++) {
      if (!mine.has(B.triFace[ti])) continue;
      for (let k = 0; k < 3; k++) {
        const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3], key = u < v ? u + ',' + v : v + ',' + u;
        cnt.set(key, (cnt.get(key) || 0) + 1); dir.set(key, [u, v]);
      }
    }
    const next = new Map();
    for (const [key, c] of cnt) if (c === 1) { const [u, v] = dir.get(key); next.set(u, v); }
    const loops = [], used = new Set();
    for (const st of next.keys()) {
      if (used.has(st)) continue;
      const loop = [];
      for (let v = st, g = 0; v !== undefined && !used.has(v) && g < next.size + 1; v = next.get(v), g++) {
        used.add(v);
        const w = V.sub([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], fc.o);
        loop.push([V.dot(w, X), V.dot(w, Y)]);
      }
      if (loop.length >= 3) loops.push(loop);
    }
    // slivers with no area (zero-width triangles a shell can leave in a rim) are not openings
    const big = Math.max(...loops.map((l) => Math.abs(area(l))));
    const real = loops.filter((l) => Math.abs(area(l)) > 1e-6 * big);
    if (real.length !== 2) fail(t('boxlid.err.rim_loops'));
    real.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
    return { outer: real[0], inner: real[1] };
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
    let rimBox = null;
    if (!opening2) {
      outer = cs(rrect(f.length, f.width, f.radius, n));
      opening = cs(rrect(f.length - 2 * w, f.width - 2 * w, Math.max(f.radius - w, 0), n));
      frame = resolvePlane(f.plane, ctx);
    } else {
      const rim = rimLoops(f, ctx);
      const flip = (l) => l.map(([u, v]) => [u, -v]);   // printed turned over: mirrored
      outer = cs(flip(rim.outer)); opening = cs(flip(rim.inner));
      const o = outer.bounds(), i = opening.bounds();
      wallT = Math.max(1e-6, Math.min(i.min[0] - o.min[0], o.max[0] - i.max[0], i.min[1] - o.min[1], o.max[1] - i.max[1]));
      if (!(2 * c < Math.min(i.max[0] - i.min[0], i.max[1] - i.min[1]))) fail(t('boxlid.err.clearance'));
      const bb = ctx.body.boundingBox();
      rimBox = { min: [...bb.min], max: [...bb.max] };
    }
    const T0 = f.thick, D = f.depth;
    const ext = (cross, h, z) => T(T(cross.extrude(h)).translate([0, 0, z]));
    const parts = [];
    const plateOut = (f.style === 'cap' || f.style === 'both') ? off(outer, c + wallT) : outer;
    parts.push(ext(plateOut, T0, 0));
    if (f.style === 'plug') {
      const core = off(opening, -c);
      const inner = off(opening, -c - wallT);
      const ring = inner.isEmpty() ? core : T(core.subtract(inner));
      if (core.isEmpty()) fail(t('boxlid.err.clearance'));
      parts.push(ext(ring, D, T0));
    } else if (f.style === 'cap' || f.style === 'both') {
      const skirt = T(off(outer, c + wallT).subtract(off(outer, c)));
      parts.push(ext(skirt, D, T0));
      if (f.style === 'both') { const core = off(opening, -c); if (core.isEmpty()) fail(t('boxlid.err.clearance')); parts.push(ext(core, D, T0)); }
    }
    let lid = parts.length === 1 ? parts[0] : T(M.Manifold.union(parts));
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
        holes.push(T(T(M.Manifold.cylinder(T0 + D + 4, sc.clear / 2, sc.clear / 2, res)).translate([x, y, -2])));
        if (f.lidHole === 'countersunk') {
          const head = headD(f.postScrew), cone = (head - sc.clear) / 2, e = 1;   // a 90 degree cone, opening on the outside face (z = 0)
          holes.push(T(T(M.Manifold.cylinder(cone + e, head / 2 + e, sc.clear / 2, res)).translate([x, y, -e])));
        }
      }
      lid = T(lid.subtract(T(M.Manifold.union(holes))));
    }
    if (lid.status() !== 'NoError' || lid.isEmpty()) fail(t('boxlid.err.not_solid'));
    const lb = plateOut.bounds();
    const lidW = lb.max[0] - lb.min[0], lidCx = (lb.max[0] + lb.min[0]) / 2, lidCy = (lb.max[1] + lb.min[1]) / 2;
    const tools = [];
    if (!opening2) {
      const ang = f.angle || 0;
      const L = f.length;
      const h = f.height, fl = f.floor;
      let boxM = T(T(outer.extrude(h)).subtract(T(T(opening.extrude(h - fl)).translate([0, 0, fl]))));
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
      if (boxM.status() !== 'NoError' || boxM.isEmpty()) fail(t('boxlid.err.not_solid'));
      lid = T(lid.translate([L / 2 + f.gap + lidW / 2 - lidCx, -lidCy, 0]));
      const both = T(M.Manifold.union([boxM, lid]));
      const placed = T(T(T(both.rotate([0, 0, ang])).translate([f.at[0], f.at[1], 0])).transform(V.frameMatrix(frame)));
      tools.push({ m: T(placed), op: 'add', surfs: [] });
    } else {
      // on the build plane (the world's top plane), right of the part: x from the part's right side + gap, resting at the part's lowest point
      const top = V.BASE_PLANES.top;
      const px = rimBox.max[0] + f.gap + lidW / 2, pz = (rimBox.min[2] + rimBox.max[2]) / 2;
      const local = T(lid.translate([-lidCx, -lidCy, 0]));
      const m = T(T(local.transform(V.frameMatrix({ ...top, o: [px, rimBox.min[1], pz] }))));
      tools.push({ m, op: 'add', surfs: [] });
    }
    ctx.candidates.set(f.id, []);
    return { tools };
  };
}
