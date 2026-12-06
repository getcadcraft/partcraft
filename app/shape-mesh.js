/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shape-mesh.js — the mesh kernel's Shape feature (0.13 MW.17): Box, Cylinder, Cone, Sphere, Torus placed on a plane or flat face.
 *
 * FEATURES.shape builds the solid straight from manifold's own primitives (a cube, a cylinder / cone, a sphere, a revolved circle) in
 * the shape's own axes, turns it about the plane's normal by `angle`, moves it to the point (`at`) on the plane and into the plane's
 * frame; kernel.js then applies the usual boolean (add, cut, intersect). The tool carries its exact surfaces (named `<id>.start`,
 * `.end`, `.side` — a box's four sides `.side:x0 x1 y0 y1`), so the result's faces are named and later features can refer to them, and
 * the flat ones are offered to sketches and shapes as faces (ctx.candidates: start, end, side:<entity>).
 *
 * Round shapes are facet meshes: `part.resolution` facets per turn, corners on the true surface, so a round volume is a little under
 * the closed form (a cylinder at 64 facets: 0.16 %). A Cut goes into the part (an Extrude cut does too); Reverse flips the side.
 * "New body" has no meaning on the mesh kernel (one solid): it builds when nothing is there yet, else says so (kernel.mesh.new_body).
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { shapeProblem } from './shape.js';
import { t } from './i18n.js';

export function installShapeMesh(FEATURES, lib) {
  const { fail, resolvePlane } = lib;

  FEATURES.shape = (f, ctx) => {
    const prob = shapeProblem(f);
    if (prob) fail(t(prob));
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
    let m;
    if (f.kind === 'box') {
      const L = f.length, W = f.width, H = f.height;
      const u0 = f.centred === false ? 0 : -L / 2, v0 = f.centred === false ? 0 : -W / 2, z0 = dirSign < 0 ? -H : 0;
      m = place(T(M.Manifold.cube([L, W, H], false)).translate([u0, v0, 0]), z0);
      const c = (a, b, h) => at(a, b, h * dirSign);
      const sides = [['x0', V.mul(ex, -1), c(u0, v0 + W / 2, H / 2)], ['x1', ex, c(u0 + L, v0 + W / 2, H / 2)], ['y0', V.mul(ey, -1), c(u0 + L / 2, v0, H / 2)], ['y1', ey, c(u0 + L / 2, v0 + W, H / 2)]];
      surfs.push(MF.plane(`${f.id}.start`, V.mul(up, -1), at(0, 0, 0)), MF.plane(`${f.id}.end`, up, at(0, 0, H * dirSign))); // i18n-ignore: mesh face-group identifier, not shown
      flat('start', V.mul(up, -1), at(0, 0, 0)); flat('end', up, at(0, 0, H * dirSign));
      for (const [e, nn, p] of sides) { surfs.push(MF.plane(`${f.id}.side:${e}`, nn, p)); flat('side', nn, p, e); } // i18n-ignore: mesh face-group identifier, not shown
    } else if (f.kind === 'cylinder' || f.kind === 'cone') {
      const r1 = f.diameter / 2, r2 = f.kind === 'cone' ? f.diameter2 / 2 : r1, H = f.height;
      m = place(T(M.Manifold.cylinder(H, r1, r2, res, false)), dirSign < 0 ? -H : 0);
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
    } else {
      const R = f.diameter / 2, r = f.diameter2 / 2, k = Math.max(12, Math.round(res / 2)), ring = [];
      for (let i = 0; i < k; i++) { const a = 2 * Math.PI * i / k; ring.push([R + r * Math.cos(a), r * Math.sin(a)]); }
      m = place(T(M.Manifold.revolve([ring], res)), 0);
      surfs.push(MF.torus(`${f.id}.side`, at(0, 0, 0), n, R, r)); // i18n-ignore: mesh face-group identifier, not shown
    }
    if (m.status() !== 'NoError' || m.isEmpty()) fail(t('shape.err.not_solid'));
    ctx.candidates.set(f.id, cand);
    return { tools: [{ m, op, surfs }] };
  };
}
