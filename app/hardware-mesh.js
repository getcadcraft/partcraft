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
 * Every piece is a 2D CrossSection extruded, or a revolve; round shapes are facets with their vertices on the true circle (Curves setting), so a
 * measured gap between two facet circles is the clearance times cos(180° / facets) at the facet middles. Pieces that do not touch are disjoint shells
 * of one manifold. `op` add and new add the piece, cut mirrors it into the part. Exact Solids: not built there, the mesh kernel builds the part.
 */
import * as V from './vec.js';
import { hardwareProblem, holeDiameter, clipGeometry, clipFacts, hingeFacts, knobFacts, bracketGeometry, bracketRows, bracketGussetZ, hookOutline, hookHole, hookHolePlaces, SCREWS } from './hardware.js';
import { t } from './i18n.js';

export function installHardwareMesh(FEATURES, lib) {
  const { fail, resolvePlane } = lib;

  FEATURES.hardware = (f, ctx) => {
    const prob = hardwareProblem(f);
    if (prob) fail(t(prob[0], prob[1] || {}));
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
    let m;

    if (f.kind === 'standoff') {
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
    } else {
      const hf = hingeFacts(f), L = f.length, W = f.width, Tl = f.thick, R = hf.barrel, c = f.clearance, n = f.knuckles, kw = hf.knuckleWidth, zc = R;
      const rb = f.pin / 2 + c, inplace = f.mode === 'inplace';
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
        const bored = inplace && leaf === 0 ? [] : mine;   // in place: leaf A's knuckles are one piece with the pin
        for (const [a, b] of bored) shell = T(shell.subtract(cylX(rb, a - E, b + E, 0, zc)));
        return shell;
      };
      const list = [side(0), side(1)];
      if (inplace) list[0] = T(M.Manifold.union([list[0], cylX(f.pin / 2, 0, L, 0, zc)]));
      else list.push(cylX(f.pin / 2, 0, L, W + f.gap + f.pin / 2, f.pin / 2));
      m = union(list);
    }
    if (m.status() !== 'NoError' || m.isEmpty()) fail(t('hardware.err.not_solid'));
    if (f.op === 'cut' || f.reverse) m = T(m.mirror([0, 0, 1]));
    const placed = T(T(T(m.rotate([0, 0, f.angle || 0])).translate([f.at[0], f.at[1], 0])).transform(V.frameMatrix(frame)));
    if (placed.status() !== 'NoError' || placed.isEmpty()) fail(t('hardware.err.not_solid'));
    ctx.candidates.set(f.id, []);
    return { tools: [{ m: placed, op: f.op === 'cut' ? 'cut' : 'add', surfs: [] }], ...(warns.length ? { warning: warns.join(' ') } : {}) };
  };
}
