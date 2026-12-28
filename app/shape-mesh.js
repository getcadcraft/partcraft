/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shape-mesh.js — the mesh kernel's Shape feature (0.13 MW.17): Box, Cylinder, Cone, Sphere, Torus (0.14 MW.166: Tube, Pyramid,
 * Wedge, Ellipsoid) placed on a plane or flat face.
 *
 * FEATURES.shape builds the solid straight from manifold's own primitives (a cube, a cylinder / cone, a sphere, a revolved circle) in
 * the shape's own axes, turns it about the plane's normal by `angle`, moves it to the point (`at`) on the plane and into the plane's
 * frame; kernel.js then applies the usual boolean (add, cut, intersect). The tool carries its exact surfaces (named `<id>.start`,
 * `.end`, `.side` — a box's four sides `.side:x0 x1 y0 y1`), so the result's faces are named and later features can refer to them, and
 * the flat ones are offered to sketches and shapes as faces (ctx.candidates: start, end, side:<entity>).
 *
 * A pyramid and a wedge are the convex hull of their corners (flat faces: `.start`, `.end` when the top is a face, sides `.side:s0…`
 * for a polygon base, `.side:x0 x1 y0 y1` for a rectangle); a tube is a revolved rectangle (`.side` outside, `.inner` the bore); an
 * ellipsoid is a unit sphere scaled by its three half sizes.
 *
 * Round shapes are facet meshes: `part.resolution` facets per turn, corners on the true surface, so a round volume is a little under
 * the closed form (a cylinder at 64 facets: 0.16 %). A Cut goes into the part (an Extrude cut does too); Reverse flips the side.
 * "New body" has no meaning on the mesh kernel (one solid): it builds when nothing is there yet, else says so (kernel.mesh.new_body).
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { shapeProblem, shapeProblemVars, shapeSweep, shapeTubeSweep, tubeProfiled, shapeFlares, flareOutline, flareLevels } from './shape.js';
import { tubeSpecs, tubeOutline, tubePoints, tubeSides, tubeRounded, tubeLoop } from './tube-profile.js';   // 0.15 MW.667
import { t } from './i18n.js';

export function installShapeMesh(FEATURES, lib) {
  const { fail, resolvePlane } = lib;

  FEATURES.shape = (f, ctx) => {
    const prob = shapeProblem(f);
    if (prob) fail(t(prob, shapeProblemVars(f)));
    let op = f.op;
    if (op === 'new') { if (ctx.hasBody()) fail(t('kernel.mesh.new_body')); op = 'add'; }
    const frame = resolvePlane(f.plane, ctx);
    const res = Math.max(8, Math.min(720, Math.round(ctx.part.resolution || 64)));
    const M = ctx.M, T = ctx.T;
    const cut = op === 'cut';
    const dirSign = (cut ? -1 : 1) * (f.reverse ? -1 : 1);   // the side of the plane the shape rises to
    const flip = cut ? -1 : 1;                                // faces of a cut point back into the tool
    const ang = (f.angle || 0) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const ex = V.add(V.mul(frame.x, ca), V.mul(frame.y, sa)), ey = V.add(V.mul(frame.x, -sa), V.mul(frame.y, ca)), n = frame.n;
    const O = V.toWorld(frame, f.at[0], f.at[1]);
    const up = V.mul(n, dirSign);
    const at = (a, b, c) => V.add(V.add(O, V.mul(ex, a)), V.add(V.mul(ey, b), V.mul(n, c)));   // shape coordinates → world
    const place = (m, zShift) => T(T(T(m.rotate([0, 0, f.angle || 0])).translate([f.at[0], f.at[1], zShift])).transform(V.frameMatrix(frame)));
    const cand = [], surfs = [];
    const flat = (face, outward, p, entity) => cand.push({ ref: { face, ...(entity ? { entity } : {}) }, frame: V.frameFor(V.mul(outward, flip), p) });
    const profile = (pts) => [pts.filter((p, i) => { const q = pts[(i + pts.length - 1) % pts.length]; return !(p[0] === q[0] && p[1] === q[1]); })];   // a corner on the axis: no doubled point
    let m, fo = null;
    if (f.kind === 'box') {
      const L = f.length, W = f.width, H = f.height;
      const u0 = f.centred === false ? 0 : -L / 2, v0 = f.centred === false ? 0 : -W / 2, z0 = dirSign < 0 ? -H : 0;
      const rr = (w, l, r) => {   // a rounded rectangle, counter-clockwise, centred; the corners are arcs of the Curves setting
        if (!(r > 0)) return [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]];
        const q = Math.max(4, Math.round(res / 4)), pts = [];
        [[w / 2 - r, l / 2 - r, 0], [-w / 2 + r, l / 2 - r, 90], [-w / 2 + r, -l / 2 + r, 180], [w / 2 - r, -l / 2 + r, 270]].forEach(([cx, cy, a0]) => {
          for (let i = 0; i <= q; i++) { const a = (a0 + 90 * i / q) * Math.PI / 180; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
        });
        return pts;
      };
      fo = { pts: rr(L, W, f.radius || 0).map(([a, b]) => [a + u0 + L / 2, b + v0 + W / 2]), H, sides: [] };   // 0.16 MW.1049: the outline the flares grow from
      if (f.frame === true || (f.radius || 0) > 0) {   // 0.14 MW.458: rounded uprights, or an open frame (the outside minus an opening each way)
        const cx = u0 + L / 2, cy = v0 + W / 2;
        let body = T(T(M.Manifold.extrude([rr(L, W, f.radius || 0)], H)).translate([cx, cy, 0]));
        if (f.frame === true) {
          const b = f.bar, E = Math.max(L, W, H);   // an opening runs past the faces so no thin skin is left
          const hole = (sx, sy, sz, x, y, z) => T(T(M.Manifold.cube([sx, sy, sz], true)).translate([cx + x, cy + y, z]));
          const cuts = [];
          if (f.openX !== false) cuts.push(hole(L + 2 * E, W - 2 * b, H - 2 * b, 0, 0, H / 2));
          if (f.openY !== false) cuts.push(hole(L - 2 * b, W + 2 * E, H - 2 * b, 0, 0, H / 2));
          if (f.openZ !== false) cuts.push(T(T(M.Manifold.extrude([rr(L - 2 * b, W - 2 * b, Math.max(0, (f.radius || 0) - b))], H + 2 * E)).translate([cx, cy, -E])));
          for (const c of cuts) body = T(body.subtract(c));
        }
        m = place(body, z0);
      } else m = place(T(M.Manifold.cube([L, W, H], false)).translate([u0, v0, 0]), z0);
      const c = (a, b, h) => at(a, b, h * dirSign);
      const sides = [['x0', V.mul(ex, -1), c(u0, v0 + W / 2, H / 2)], ['x1', ex, c(u0 + L, v0 + W / 2, H / 2)], ['y0', V.mul(ey, -1), c(u0 + L / 2, v0, H / 2)], ['y1', ey, c(u0 + L / 2, v0 + W, H / 2)]];
      surfs.push(MF.plane(`${f.id}.start`, V.mul(up, -1), at(0, 0, 0)), MF.plane(`${f.id}.end`, up, at(0, 0, H * dirSign))); // i18n-ignore: mesh face-group identifier, not shown
      flat('start', V.mul(up, -1), at(0, 0, 0)); flat('end', up, at(0, 0, H * dirSign));
      for (const [e, nn, p] of sides) { fo.sides.push({ n: nn, p }); surfs.push(MF.plane(`${f.id}.side:${e}`, nn, p)); flat('side', nn, p, e); } // i18n-ignore: mesh face-group identifier, not shown
    } else if (f.kind === 'cylinder' || f.kind === 'cone') {
      const r1 = f.diameter / 2, r2 = f.kind === 'cone' ? f.diameter2 / 2 : r1, H = f.height;
      if (shapeSweep(f) < 360) m = place(T(T(M.Manifold.revolve(profile([[0, 0], [r1, 0], [r2, H], [0, H]]), res, shapeSweep(f))).rotate([0, 0, f.start || 0])), dirSign < 0 ? -H : 0);   // 0.14 MW.458: kept by angle, flat faces through the axis
      else m = place(T(M.Manifold.cylinder(H, r1, r2, res, false)), dirSign < 0 ? -H : 0);
      if (f.kind === 'cylinder') fo = { H, r1 };
      const base = at(0, 0, 0), top = at(0, 0, H * dirSign);
      if (f.kind === 'cylinder') surfs.push(MF.cylinder(`${f.id}.side`, base, up, r1)); // i18n-ignore: mesh face-group identifier, not shown
      else if (Math.abs(r1 - r2) < 1e-12) surfs.push(MF.cylinder(`${f.id}.side`, base, up, r1)); // i18n-ignore: mesh face-group identifier, not shown
      else {
        const k = Math.abs(r1 - r2) / H, dApex = r1 * H / Math.abs(r2 - r1);   // apex distance from the base along `up`
        surfs.push(r1 > r2 ? MF.cone(`${f.id}.side`, V.add(base, V.mul(up, dApex)), V.mul(up, -1), k) : MF.cone(`${f.id}.side`, V.sub(base, V.mul(up, dApex)), up, k)); // i18n-ignore: mesh face-group identifier, not shown
      }
      if (r1 > 0) { surfs.push(MF.plane(`${f.id}.start`, V.mul(up, -1), base)); flat('start', V.mul(up, -1), base); } // i18n-ignore: mesh face-group identifier, not shown
      if (r2 > 0) { surfs.push(MF.plane(`${f.id}.end`, up, top)); flat('end', up, top); } // i18n-ignore: mesh face-group identifier, not shown
    } else if (f.kind === 'sphere') {
      const r = f.diameter / 2;
      m = place(T(M.Manifold.sphere(r, res)), 0);
      surfs.push(MF.sphere(`${f.id}.side`, at(0, 0, 0), r)); // i18n-ignore: mesh face-group identifier, not shown
    } else if (f.kind === 'tube' && tubeProfiled(f)) {   // 0.15 MW.667: other profiles, or a solid bar: the flat outline, drawn up
      const H = f.height, { outer, inner } = tubeSpecs(f);
      const ends = tubeRounded(f);   // 0.16 MW.1026: a cut tube with half-round ends is one loop
      const rings = ends ? [tubePoints(tubeLoop(f), res)] : [tubePoints(tubeOutline(outer, 'side'), res)];
      if (inner && !ends) rings.push(tubePoints(tubeOutline(inner, 'inner'), res).reverse());
      let cs = T(new M.CrossSection(rings, 'EvenOdd'));
      if (shapeSweep(f) < 360 && !ends) {   // the angle cut: the part of the outline between two rays from the axis, so the wall keeps its section
        const far = 10 * outer.size, a0 = (f.start || 0) * Math.PI / 180, phi = shapeSweep(f) * Math.PI / 180, k = Math.ceil(shapeSweep(f) / 30), wedge = [[0, 0]];
        for (let i = 0; i <= k; i++) wedge.push([far * Math.cos(a0 + phi * i / k), far * Math.sin(a0 + phi * i / k)]);
        cs = T(cs.intersect(T(new M.CrossSection([wedge], 'NonZero'))));
      }
      m = place(T(M.Manifold.extrude(cs, H)), dirSign < 0 ? -H : 0);
      fo = { pts: rings[0], H, sides: [] };
      const base = at(0, 0, 0), top = at(0, 0, H * dirSign);
      if (ends) for (const s of tubeLoop(f)) if (s.id === 'cut0' || s.id === 'cut1') surfs.push(MF.cylinder(`${f.id}.${s.id}`, at(s.c[0], s.c[1], 0), up, s.r)); // i18n-ignore: mesh face-group identifier, not shown
      for (const s of tubeSides(f, { O, ex, ey, n }, dirSign)) {
        if (s.axis) surfs.push(MF.cylinder(`${f.id}.${s.name}`, s.axis.o, up, s.axis.r)); // i18n-ignore: mesh face-group identifier, not shown
        else if (s.seg.type === 'ellipse') { const pts = tubePoints([s.seg], res); surfs.push(MF.extruded(`${f.id}.${s.name}`, O, ex, ey, [...pts, pts[0]])); } // i18n-ignore: mesh face-group identifier, not shown
        else { surfs.push(MF.plane(`${f.id}.${s.name}`, s.plane.n, s.plane.p)); if (s.outer) { fo.sides.push({ n: s.plane.n, p: s.plane.p }); flat('side', s.plane.n, s.plane.p, s.entity); } } // i18n-ignore: mesh face-group identifier, not shown
      }
      surfs.push(MF.plane(`${f.id}.start`, V.mul(up, -1), base), MF.plane(`${f.id}.end`, up, top)); // i18n-ignore: mesh face-group identifier, not shown
      flat('start', V.mul(up, -1), base); flat('end', up, top);
      if (outer.kind === 'ellipse' && !inner) rings[0].forEach((a, i) => {   // 0.17 MW.1184: each facet's normal, so a flare reads as one face
        const b = rings[0][(i + 1) % rings[0].length], du = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(du, dv);
        fo.sides.push({ n: V.add(V.mul(ex, dv / l), V.mul(ey, -du / l)), p: at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0) });
      });
      if (outer.kind === 'slot' && !inner) fo.ends = tubeOutline(outer, 'side').filter((s) => s.type === 'arc');
    } else if (f.kind === 'tube') {
      const ro = f.diameter / 2, ri = ro - f.wall, H = f.height;
      m = place(T(T(M.Manifold.revolve([[[ri, 0], [ro, 0], [ro, H], [ri, H]]], res, shapeSweep(f))).rotate([0, 0, f.start || 0])), dirSign < 0 ? -H : 0);   // 0.14 MW.458: sweep < 360 keeps the wall section
      const base = at(0, 0, 0), top = at(0, 0, H * dirSign);
      // the bore first: its radius is the smaller, so a thin wall's outside facets can never be taken for it
      surfs.push(MF.cylinder(`${f.id}.inner`, base, up, ri), MF.cylinder(`${f.id}.side`, base, up, ro), MF.plane(`${f.id}.start`, V.mul(up, -1), base), MF.plane(`${f.id}.end`, up, top)); // i18n-ignore: mesh face-group identifier, not shown
      flat('start', V.mul(up, -1), base); flat('end', up, top);
    } else if (f.kind === 'pyramid' || f.kind === 'wedge') {
      const H = f.height;
      let low, high, names;   // corners [u, v], counter-clockwise; side i runs from corner i to i + 1
      if (f.kind === 'wedge' || f.base === 'rect') {
        const rect = (l, w) => [[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]];
        low = rect(f.length, f.width);
        high = f.kind === 'wedge' ? rect(f.topLength, f.topWidth) : rect(f.length * f.top, f.width * f.top);
        names = ['y0', 'x1', 'y1', 'x0'];
      } else {
        const nn = f.sides, R = f.diameter / 2;
        low = [];
        for (let i = 0; i < nn; i++) { const a = -Math.PI / 2 - Math.PI / nn + 2 * Math.PI * i / nn; low.push([R * Math.cos(a), R * Math.sin(a)]); }   // side s0 faces -v
        high = low.map(([a, b]) => [a * f.top, b * f.top]);
        names = low.map((_, i) => 's' + i);
      }
      const P0 = low.map(([a, b]) => at(a, b, 0)), P1 = high.map(([a, b]) => at(a, b, H * dirSign));
      const same = (p, q) => V.len(V.sub(p, q)) <= 1e-9 * Math.max(1, H);
      const uniq = (pts) => pts.filter((p, i) => pts.findIndex((q) => same(p, q)) === i);
      const mid = (pts) => V.mul(pts.reduce((q, p) => V.add(q, p), [0, 0, 0]), 1 / pts.length);
      m = T(M.Manifold.hull([...P0, ...uniq(P1)]));
      const base = at(0, 0, 0), heart = at(0, 0, H * dirSign / 2);
      surfs.push(MF.plane(`${f.id}.start`, V.mul(up, -1), base)); flat('start', V.mul(up, -1), base); // i18n-ignore: mesh face-group identifier, not shown
      if (high.every(([a]) => a === high[0][0]) === false && high.every(([, b]) => b === high[0][1]) === false) {
        surfs.push(MF.plane(`${f.id}.end`, up, at(0, 0, H * dirSign))); flat('end', up, at(0, 0, H * dirSign)); // i18n-ignore: mesh face-group identifier, not shown
      }
      for (let i = 0; i < low.length; i++) {
        const j = (i + 1) % low.length, ring = uniq([P0[i], P0[j], P1[j], P1[i]]);
        if (ring.length < 3) continue;
        const p = mid(ring);
        let nn = V.norm(V.cross(V.sub(ring[1], ring[0]), V.sub(ring[2], ring[0])));
        if (V.dot(nn, V.sub(p, heart)) < 0) nn = V.mul(nn, -1);
        surfs.push(MF.plane(`${f.id}.side:${names[i]}`, nn, p)); flat('side', nn, p, names[i]); // i18n-ignore: mesh face-group identifier, not shown
      }
    } else if (f.kind === 'dome') {   // 0.16 MW.1138: a Dome shape: a slice of a sphere or half an ellipsoid standing on the plane, a revolved arc
      const a = f.diameter / 2, H = f.height, ell = f.form === 'ellipsoid';
      const R = (a * a + H * H) / (2 * H), th0 = Math.atan2(a, R - H);   // the sphere form: radius and the half angle the arc spans
      const steps = Math.max(6, ell ? Math.ceil(res / 4) : Math.ceil(res * th0 / (2 * Math.PI)));   // the facets of the arc it really spans, never fewer than 6 rings (3 is the least that is round at all)
      const arc = [[a, 0]];
      for (let i = 1; i < steps; i++) { const q = i / steps; arc.push(ell ? [a * Math.cos(q * Math.PI / 2), H * Math.sin(q * Math.PI / 2)] : [R * Math.sin(th0 * (1 - q)), H - R + R * Math.cos(th0 * (1 - q))]); }
      arc.push([0, H]);
      m = place(T(M.Manifold.revolve([[[0, 0], ...arc]], res)), dirSign < 0 ? -H : 0);
      if (ell) surfs.push(a === H ? MF.sphere(`${f.id}.side`, at(0, 0, 0), a) : MF.ellipsoid(`${f.id}.side`, at(0, 0, 0), [ex, ey, n], [a, a, H])); // i18n-ignore: mesh face-group identifier, not shown
      else surfs.push(MF.sphere(`${f.id}.side`, at(0, 0, (H - R) * dirSign), R)); // i18n-ignore: mesh face-group identifier, not shown
      surfs.push(MF.plane(`${f.id}.start`, V.mul(up, -1), at(0, 0, 0))); flat('start', V.mul(up, -1), at(0, 0, 0)); // i18n-ignore: mesh face-group identifier, not shown
    } else if (f.kind === 'ellipsoid') {
      const a = f.diameter / 2, b = f.diameter2 / 2, c = f.height / 2;
      m = place(T(T(M.Manifold.sphere(1, res)).scale([a, b, c])), 0);
      surfs.push(a === b && b === c ? MF.sphere(`${f.id}.side`, at(0, 0, 0), a) : MF.ellipsoid(`${f.id}.side`, at(0, 0, 0), [ex, ey, n], [a, b, c])); // i18n-ignore: mesh face-group identifier, not shown
    } else {
      const R = f.diameter / 2, r = f.diameter2 / 2, k = Math.max(12, Math.round(res / 2)), w = f.wall || 0, ri = r - w;
      const phi = shapeTubeSweep(f), a0 = (f.tubeStart || 0) * Math.PI / 180;
      const arc = (rad, from, to, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = from + (to - from) * i / n; o.push([R + rad * Math.cos(a), rad * Math.sin(a)]); } return o; };
      let cs;
      if (phi >= 360) {   // the whole tube circle: solid, or an annulus (an enclosed void on a whole torus, open rings on a slice)
        const outer = arc(r, 0, 2 * Math.PI, k).slice(0, k);
        cs = w > 0 ? new M.CrossSection([outer, arc(ri, 0, -2 * Math.PI, k).slice(0, k)], 'EvenOdd') : new M.CrossSection([outer], 'NonZero');
      } else {   // part of the tube: closed across by a flat face (a gutter when it has a wall)
        const n = Math.max(2, Math.ceil(k * phi / 360)), a1 = a0 + phi * Math.PI / 180;
        cs = new M.CrossSection([w > 0 ? [...arc(r, a0, a1, n), ...arc(ri, a1, a0, n)] : arc(r, a0, a1, n)], 'NonZero');
      }
      m = place(T(T(M.Manifold.revolve(T(cs), res, shapeSweep(f))).rotate([0, 0, f.start || 0])), 0);
      if (w > 0) surfs.push(MF.torus(`${f.id}.inner`, at(0, 0, 0), n, R, ri)); // i18n-ignore: mesh face-group identifier, not shown
      surfs.push(MF.torus(`${f.id}.side`, at(0, 0, 0), n, R, r)); // i18n-ignore: mesh face-group identifier, not shown
    }
    // 0.16 MW.1049: foot and top flares: a ring of material outside the wall, built as hulls of neighbouring pushed outlines (each slab
    // between two levels of a convex outline is convex, so the hull is exact), joined to the body before it is placed
    const fl = fo ? shapeFlares(f) : { foot: null, top: null };
    for (const [which, spec] of [['foot', fl.foot], ['top', fl.top]]) {
      if (!spec) continue;
      const H = fo.H, atPlane = (which === 'foot') === (dirSign > 0);   // the flare at the shape's z = 0 end, else at z = H
      const q = spec.kind === 'chamfer' ? 1 : Math.max(4, Math.round(res / 8)), lv = flareLevels(spec, q);
      let rings;
      if (f.kind === 'cylinder') rings = lv.map((l) => ({ z: l.z, pts: Array.from({ length: res }, (_, i) => [(fo.r1 + l.d) * Math.cos(2 * Math.PI * i / res), (fo.r1 + l.d) * Math.sin(2 * Math.PI * i / res)]) }));
      else {
        const base = T(new M.CrossSection([fo.pts], 'NonZero')), join = flareOutline(f).join;
        rings = lv.map((l) => ({ z: l.z, pts: (l.d > 0 ? T(base.offset(l.d, join, 10, res)) : base).toPolygons()[0] }));
      }
      for (let i = 0; i + 1 < rings.length; i++) {
        const pts3 = [];
        for (const r of [rings[i], rings[i + 1]]) for (const p of r.pts) pts3.push([p[0], p[1], atPlane ? r.z : H - r.z]);
        const slab = T(M.Manifold.hull(pts3));
        m = T(m.add(place(slab, dirSign < 0 ? -H : 0)));
      }
      // its face: <id>.foot / <id>.top (one face each: every piece carries the same join name)
      const name = `${f.id}.${which}`, floor = which === 'foot' ? at(0, 0, 0) : at(0, 0, H * dirSign), inward = which === 'foot' ? up : V.mul(up, -1);
      if (f.kind === 'cylinder') {
        const R = fo.r1;
        if (spec.kind === 'chamfer') { const zA = (R + spec.size) * spec.height / spec.size, k = spec.size / spec.height; surfs.push({ ...MF.cone(name, V.add(floor, V.mul(inward, zA)), V.mul(inward, -1), k), join: name }); } // i18n-ignore: mesh face-group identifier, not shown
        else surfs.push({ ...MF.torus(name, V.add(floor, V.mul(inward, spec.size)), n, R + spec.size, spec.size), join: name }); // i18n-ignore: mesh face-group identifier, not shown
      } else {   // box and bar: each flat side's flare is its profile run along the side; corners join their neighbors
        const prof = lv.map((l) => [l.d, l.z]);
        for (const e of fo.ends || []) surfs.push({ ...MF.revolved(name, at(e.c[0], e.c[1], which === 'foot' ? 0 : H * dirSign), inward, lv.map((l) => [e.r + l.d, l.z])), join: name });   // a slot's half-round ends
        for (const sd of fo.sides) { const o = V.sub(sd.p, V.mul(up, V.dot(V.sub(sd.p, at(0, 0, 0)), up))); surfs.push({ ...MF.extruded(name, which === 'foot' ? o : V.add(o, V.mul(up, H * dirSign)), sd.n, inward, prof), join: name }); } // i18n-ignore: mesh face-group identifier, not shown
      }
    }
    if (['cylinder', 'cone', 'tube', 'torus'].includes(f.kind) && shapeSweep(f) < 360 && !tubeRounded(f)) {   // 0.14 MW.458: the two flat faces of a slice, through the axis
      const a0 = (f.start || 0) * Math.PI / 180, a1 = a0 + shapeSweep(f) * Math.PI / 180, dir = (x, y) => V.add(V.mul(ex, x), V.mul(ey, y));
      surfs.push(MF.plane(`${f.id}.cut0`, dir(Math.sin(a0), -Math.cos(a0)), at(0, 0, 0)), MF.plane(`${f.id}.cut1`, dir(-Math.sin(a1), Math.cos(a1)), at(0, 0, 0))); // i18n-ignore: mesh face-group identifier, not shown
    }
    if (m.status() !== 'NoError' || m.isEmpty()) fail(t('shape.err.not_solid'));
    ctx.candidates.set(f.id, cand);
    return { tools: [{ m, op, surfs }] };
  };
}
