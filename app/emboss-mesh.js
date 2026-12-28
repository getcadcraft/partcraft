/* SPDX-License-Identifier: Apache-2.0 */
/**
 * emboss-mesh.js — 0.13 ORS4.26: the Emboss feature on the mesh kernel.
 *   project (flat faces): the sketch's closed loops (its text loops too) are cut out along the sketch's normal and kept between the face's plane
 *           and `depth` along the face's normal: raised = added above the face, cut = taken out below it. A raised pattern must lie on the face.
 *   wrap (cylinders, cones): the pattern is unrolled onto the face keeping lengths along the surface (emboss.js wrapMap: arc length round the
 *           axis, distance along the axis or the slant; a cone uses its developed flat pattern). The tool is the pattern extruded in its own
 *           plane, cut to the Curves tolerance in length (refineToLength), then every vertex moved to the surface and `depth` along its normal.
 *   wrap (free-form faces, MW.944): the pattern laid along the surface from the picked point (f.spot) by a geodesic polar map (emboss-free.js).
 *   flush (0.14 MW.414, flat faces only): the cut, plus info.inlays = the volume it removed as closed meshes ({ positions, indices, volume }); never added to the solid.
 * The result on the mesh kernel is faceted like every round face of it (the Curves setting). Result info: { patterns: [{ face, method, area, expected, ... }], ms }.
 */
import * as V from './vec.js';
import { findFace } from './brep.js';
import * as MF from './meshfaces.js';
import { profile } from './sketch.js';
import { picturedFeature } from './picture-params.js';   // 0.15 MW.690
import { embossProblem, wrapMap, refAxes, upFlip, faceRegion } from './emboss.js';
import { measureRound, steady } from './sketch-round.js';   // MW.1526
import { t } from './i18n.js';
import { sphereTool, torusTool, chainTool } from './emboss-round-mesh.js';   // 0.14 MW.364: spheres, tori, a chain of smooth faces
import { freeTool } from './emboss-free-mesh.js';   // MW.944: free-form faces
import { turnedTool } from './emboss-turned-mesh.js';   // MW.1510: a turned wall with a curved outline, cut off at its edges
import { outlineRegion, cutToOutline } from './emboss-outline.js';   // MW.1510
import { boundaryLoops } from './faces.js';

const TAU = 2 * Math.PI;

/** True when a round face's boundary is only level rims and straight sides: then its height range and angle say all of it (faceRegion). */
function plainOutline(rings, o, d, X0, Y0, h0, h1, r) {
  const tol = 2e-5 * Math.max(1, Math.abs(h0), Math.abs(h1), r);
  return rings.every((l) => {
    const q = l.map((p) => { const v = V.sub(p, o); return [Math.atan2(V.dot(v, Y0), V.dot(v, X0)), V.dot(v, d)]; });
    return q.every(([a, h], i) => {
      const [b, k] = q[(i + 1) % q.length], turn = Math.abs(a - b - TAU * Math.round((a - b) / TAU));
      return (Math.abs(h - h0) <= tol || Math.abs(h - h1) <= tol) && (Math.abs(h - k) <= tol || turn * r <= tol);
    });
  });
}

export function installEmbossMesh(FEATURES, { fail, sketchOf, bodyFaces }) {
  FEATURES.emboss = (f, ctx) => {
    const prob = embossProblem(f);
    if (prob) fail(t(prob));
    if (!ctx.body) fail(t('emboss.err.no_body'));
    if (!f.faces.length && ctx.part.features.find((g) => g.id === f.sketch)?.plane?.kind !== 'round') fail(t('emboss.err.pick'));
    let { sk, frame } = sketchOf(ctx, f.sketch, { round: true });
    // MW.1526: a sketch drawn on a round face gives the face and the place: wrapped there, at its own coordinates
    const own = frame.round || null;
    if (own) f = { ...f, faces: [ctx.part.features.find((g) => g.id === f.sketch).plane.face], method: 'wrap', centre: false, chain: false };
    if (f.picture) ({ sk } = picturedFeature(ctx.part, f, sk, fail));   // 0.15 MW.690: a picture parameter's drawing in the sketch's box
    const res = Math.max(24, ctx.part.resolution || 64);
    const pr = profile(sk, res);
    if (pr.error) fail(pr.error);
    if (!pr.loops.length) fail(t('emboss.err.no_profile'));
    const t0ms = Date.now();
    const B = bodyFaces(ctx), Pp = B.mesh.positions, I = B.mesh.indices, M = ctx.M, T = ctx.T;
    const raised = f.mode === 'raised';
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const l of pr.loops) for (const [x, y] of l) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
    const ox = f.centre !== false ? (bx0 + bx1) / 2 : 0, oy = f.centre !== false ? (by0 + by1) / 2 : 0;
    if (f.mirrored) pr.loops = pr.loops.map((l) => l.map(([x, y]) => [bx0 + bx1 - x, y]).reverse());   // 0.14 MW.364: mirror writing: flipped across the pattern's own middle line
    const area = T(new M.CrossSection(pr.loops, 'EvenOdd')).area();
    if (!(area > 1e-12)) fail(t('model.kernel.profile_no_area'));
    const tools = [], info = [], inlays = [];   // 0.14 MW.414: flush keeps the cut-out volume as a piece beside the result
    const flush = f.mode === 'flush';
    const vert = (ti, k) => [Pp[I[ti * 3 + k] * 3], Pp[I[ti * 3 + k] * 3 + 1], Pp[I[ti * 3 + k] * 3 + 2]];

    f.faces.forEach((ref, i) => {
      const fi = findFace(B.faces, ref);
      if (fi < 0) fail(t('emboss.err.face_gone', { face: ref.name }));
      const fc = B.faces[fi];
      const tris = [];
      for (let ti = 0; ti < I.length / 3; ti++) if (B.triFace[ti] === fi) tris.push(ti);
      if (!tris.length) fail(t('emboss.err.face_gone', { face: ref.name }));
      // MW.1510: the face's real boundary, outer loops and holes, for the cut at the edges
      const outline = () => boundaryLoops(B.mesh, tris).map((l) => l.map((v) => [Pp[v * 3], Pp[v * 3 + 1], Pp[v * 3 + 2]]));

      if (fc.type === 'sphere' || fc.type === 'torus' || (f.chain && fc.type !== 'cone')) {   // 0.14 MW.364
        if (flush) fail(t('emboss.err.flush_round', { face: ref.name }));
        if (f.method !== 'wrap' && fc.type !== 'plane') fail(t('emboss.err.project_round'));
        let bmn = [Infinity, Infinity, Infinity], bmx = [-Infinity, -Infinity, -Infinity];
        for (let q = 0; q < Pp.length; q += 3) for (let k = 0; k < 3; k++) { bmn[k] = Math.min(bmn[k], Pp[q + k]); bmx[k] = Math.max(bmx[k], Pp[q + k]); }
        const env = { f, fc, ref, i, fi, tris, B, I, vert, outline, triFace: B.triFace, frame, loops: pr.loops, ox, oy, area, M, T, res, raised, fail, bodyMin: bmn, bodyMax: bmx };
        const r = f.chain ? (fc.type === 'sphere' || fc.type === 'torus' ? fail(t('emboss.err.chain_round', { face: ref.name })) : chainTool(env)) : fc.type === 'sphere' ? sphereTool(env) : torusTool(env);
        if (r) { tools.push({ m: r.m, op: r.op, surfs: r.surfs }); info.push(r.info); return; }
      }
      if (fc.type === 'plane') {
        if (f.method !== 'project') fail(t('emboss.err.wrap_flat'));
        // the face's normal as the mesh has it (away from the material), and a point on it
        let nn = [0, 0, 0];
        for (const ti of tris) { const a = vert(ti, 0), b = vert(ti, 1), c = vert(ti, 2); nn = V.add(nn, V.cross(V.sub(b, a), V.sub(c, a))); }
        const n = V.norm(nn), o = vert(tris[0], 0);
        const sn = frame.n, dn = V.dot(n, sn);
        if (Math.abs(dn) < 0.02) fail(t('emboss.err.edge_on', { face: ref.name }));
        const far = ctx.bodyBox ? (() => { const bb = ctx.bodyBox(); return V.len(V.sub(bb.max, bb.min)); })() : 1000;
        const L = 2 * far + Math.abs(V.dot(V.sub(frame.o, o), sn)) + 10;
        if (raised) {   // every outline point, taken along the sketch normal onto the face, must lie on the face
          let ext = 0;
          for (const ti of tris) for (let k = 0; k < 3; k++) ext = Math.max(ext, V.len(V.sub(vert(ti, k), o)));
          const tol = 1e-6 * Math.max(1, ext) + 1e-6;
          const e1 = V.norm(V.cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), e2 = V.cross(n, e1);
          const q2 = (p) => [V.dot(V.sub(p, o), e1), V.dot(V.sub(p, o), e2)];
          const T2 = tris.map((ti) => [0, 1, 2].map((k) => q2(vert(ti, k))));
          let pts = pr.loops.flat();
          const step = Math.max(1, Math.ceil(pts.length * T2.length / 2e7));
          for (let pi = 0; pi < pts.length; pi += step) {
            const w = V.toWorld(frame, pts[pi][0], pts[pi][1]);
            const q = q2(V.add(w, V.mul(sn, V.dot(n, V.sub(o, w)) / dn)));
            const hit = T2.some(([a, b, c]) => {
              const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
              if (Math.abs(d) < 1e-18) return false;
              const l1 = ((b[1] - c[1]) * (q[0] - c[0]) + (c[0] - b[0]) * (q[1] - c[1])) / d, l2 = ((c[1] - a[1]) * (q[0] - c[0]) + (a[0] - c[0]) * (q[1] - c[1])) / d, l3 = 1 - l1 - l2;
              const m = tol / Math.sqrt(Math.abs(d));
              return l1 >= -m && l2 >= -m && l3 >= -m;
            });
            if (!hit) fail(t('emboss.err.off_face', { face: ref.name }));
          }
        }
        const eps = Math.min(0.5 * f.depth, 0.05 + 0.02 * f.depth);
        const lo = raised ? -eps : -f.depth, hi = raised ? f.depth : eps;   // along n, from the face's plane
        const cs = T(new M.CrossSection(pr.loops, 'EvenOdd'));
        let m = T(T(T(cs.extrude(2 * L)).translate([0, 0, -L])).transform(V.frameMatrix(frame)));
        m = T(m.trimByPlane(n, V.dot(n, o) + lo));
        m = T(m.trimByPlane(V.mul(n, -1), -(V.dot(n, o) + hi)));
        if (m.isEmpty() || m.status() !== 'NoError') fail(t('emboss.err.not_solid'));
        const topO = V.add(o, V.mul(n, raised ? f.depth : -f.depth));
        const surfs = [MF.plane(`${f.id}.${raised ? 'top' : 'floor'}:${i}`, n, topO), MF.other(`${f.id}.wall:${i}`)]; // i18n-ignore: mesh face-group identifier, not shown
        tools.push({ m, op: raised ? 'add' : 'cut', surfs });
        if (flush) {   // the inlay: the body's own volume inside the pocket, so its top lies on the face and it touches the pocket with no gap or overlap
          const inl = T(ctx.body.intersect(m));
          if (inl.status() !== 'NoError') fail(t('emboss.err.not_solid'));
          const gm = inl.getMesh(), np = gm.numProp, nv = gm.vertProperties.length / np, positions = new Float32Array(nv * 3);
          for (let q = 0; q < nv; q++) for (let k = 0; k < 3; k++) positions[q * 3 + k] = gm.vertProperties[q * np + k];
          if (!inl.isEmpty()) inlays.push({ positions, indices: new Uint32Array(gm.triVerts), volume: inl.volume() });
        }
        info.push({ face: ref.name, method: 'project', area, expected: area * f.depth / Math.abs(dn) });
        return;
      }

      if (fc.type === 'other') {   // MW.944: a free-form face: the pattern laid along the surface from a point of it
        if (flush) fail(t('emboss.err.flush_round', { face: ref.name }));
        if (f.method !== 'wrap') fail(t('emboss.err.project_round'));
        const revolved = fc.free?.kind === 'revolved';
        const env = { f, fc, ref, i, frame, fail, raised, I, vert, tris, M, T, loops: pr.loops, ox, oy, area, res, outline, turned: revolved };
        const r = revolved && f.trim === true ? turnedTool(env) : freeTool(env);
        tools.push({ m: r.m, op: r.op, surfs: r.surfs, oid: r.oid, faceHint: r.faceHint }); info.push(r.info); return;
      }
      if (fc.type !== 'cylinder' && fc.type !== 'cone') fail(t('emboss.err.face_type', { face: ref.name }));
      if (flush) fail(t('emboss.err.flush_round', { face: ref.name }));
      if (f.method !== 'wrap') fail(t('emboss.err.project_round'));
      const geom = own ? steady(measureRound(fc, tris, vert)) : measureRound(fc, tris, vert);
      if (!geom) fail(t('emboss.err.face_type', { face: ref.name }));
      const { d, sn, sigma, h0, h1, sA, sB, arc } = geom, o = fc.axis.o, cone = fc.type === 'cone';
      const k = cone ? geom.k : 0, cs0 = cone ? 1 / Math.sqrt(1 + k * k) : 1, sMid = (sA + sB) / 2;
      const { X0, Y0 } = refAxes(d);
      const s0 = own ? own.s0 : sMid + f.shift, th0 = own ? own.th0 : f.angle * Math.PI / 180;
      const shape = cone ? { type: 'cone', axis: { o, d }, k } : { type: 'cylinder', axis: { o, d }, r: fc.r };
      const fl = (own ? own.flip : upFlip(d)) ? -1 : 1;   // letters stand upright: half a turn in the surface when the axis (or the slant away from the apex) points down
      let loops = pr.loops.map((l) => l.map(([x, y]) => [fl * (x - ox), fl * (y - oy)]));
      const rMean = cone ? Math.max(1e-3, s0 * sn) : fc.r;
      const offEnd = f.trim === true ? 'emboss.err.off_end' : 'emboss.err.off_end_tick';   // MW.1510: without the tick the refusal names it
      // 1) where the pattern lands: round the axis less than a full turn, and on the face
      let ua = Infinity, ub = -Infinity, va = Infinity, vb = -Infinity;
      for (const l of loops) for (const [x, y] of l) { ua = Math.min(ua, x); ub = Math.max(ub, x); va = Math.min(va, y); vb = Math.max(vb, y); }
      let dth, phiA = 0, phiB = 0, kept = null, keptArea = area, shown = null, endCut = false, followed = false, warn = null;
      const tolS = 1e-6 * Math.max(1, Math.abs(sB), Math.abs(sA));
      if (!cone && !((ub - ua) / fc.r < TAU - 1e-9)) fail(t('emboss.err.too_wide', { face: ref.name, width: String(+(ub - ua).toFixed(3)), circ: String(+(TAU * fc.r).toFixed(3)) }));
      // the height of the wall in the tool: how far it reaches into and out of the face along the normal
      const sag = rMean * (1 - Math.cos(Math.PI / res));
      const eps = Math.min(0.5 * f.depth, 2 * sag + 0.02 + 0.02 * f.depth);
      const zlo = raised ? -eps : -f.depth, zhi = raised ? f.depth : eps;
      // MW.1405: cut off at the face edges. `kept` is measured against the face's own outline; the tool of a cut runs a little (OVER) past it so no skin is left
      const OVER = raised ? 0 : 0.01;
      // MW.1510: a face whose outline is not just level rims and straight sides (a slanted or notched rim, a hole) is cut along its real outline
      let region = null;
      if (f.trim === true) {
        const rings = outline();
        if (!plainOutline(rings, o, d, X0, Y0, h0, h1, rMean)) {
          const rel = (p) => { const v = V.sub(p, o), h = V.dot(v, d), x = sigma * (Math.atan2(V.dot(v, Y0), V.dot(v, X0)) - th0); return [x - TAU * Math.round(x / TAU), cone ? h / cs0 : h - s0]; };
          const box = { a0: Infinity, a1: -Infinity, s0: Infinity, s1: -Infinity };
          for (const l of loops) for (const [x, y] of l) {
            const a = cone ? Math.atan2(x, s0 + y) / sn : x / fc.r, s = cone ? Math.hypot(x, s0 + y) : y;
            box.a0 = Math.min(box.a0, a); box.a1 = Math.max(box.a1, a); box.s0 = Math.min(box.s0, s); box.s1 = Math.max(box.s1, s);
          }
          region = outlineRegion({ loops: rings, param: rel, aScale: cone ? Math.max(sB * sn, 1e-3) : fc.r, box,
            ...(cone ? { curved: true, toXY: (a, s) => [s * Math.sin(a * sn), s * Math.cos(a * sn) - s0], clampA: [-Math.PI / sn + 1e-6, Math.PI / sn - 1e-6], sFloor: 1e-6 } : { toXY: (a, s) => [a * fc.r, s] }) });
          if (!region) warn = 'outline';
        }
      }
      if (region) {
        const exact = cutToOutline(M, T, loops, region), a = exact.area();
        if (!(a > 1e-9 * Math.max(1, area))) fail(t('emboss.err.trim_off', { face: ref.name }));
        followed = true;
        if (a < area * (1 - 1e-9)) {
          loops = cutToOutline(M, T, loops, region, raised ? -0.02 : OVER).toPolygons();
          kept = a / area; keptArea = a; shown = exact.bounds();
          ua = Infinity; ub = -Infinity; va = Infinity; vb = -Infinity;
          for (const l of loops) for (const [x, y] of l) { ua = Math.min(ua, x); ub = Math.max(ub, x); va = Math.min(va, y); vb = Math.max(vb, y); }
          if (!loops.length) fail(t('emboss.err.trim_off', { face: ref.name }));
        }
      } else if (f.trim === true) {
        const base = { cone, r: fc.r, sn, lo: sA, hi: sB, s0, sigma, th0, arc, uLo: ua, uHi: ub };
        const clip = (region) => T(T(new M.CrossSection(loops, 'EvenOdd')).intersect(T(new M.CrossSection(region, 'NonZero'))));
        const exact = clip(faceRegion(base)), a = exact.area();
        if (!(a > 1e-9 * Math.max(1, area))) fail(t('emboss.err.trim_off', { face: ref.name }));
        if (a < area * (1 - 1e-9)) {
          // on a cone the normal leans along the axis: the tool is taken further and then cut flat at the planes of the rims
          const lean = cone ? sn / cs0 : 0;
          const tool = clip(faceRegion({ ...base, over: OVER, lowMore: Math.max(0, -sigma * zlo, -sigma * zhi) * lean, highMore: Math.max(0, sigma * zlo, sigma * zhi) * lean }));
          loops = tool.toPolygons();
          kept = a / area; keptArea = a; shown = exact.bounds(); endCut = cone;
          ua = Infinity; ub = -Infinity; va = Infinity; vb = -Infinity;
          for (const l of loops) for (const [x, y] of l) { ua = Math.min(ua, x); ub = Math.max(ub, x); va = Math.min(va, y); vb = Math.max(vb, y); }
        }
      }
      if (!cone) {
        dth = (ub - ua) / fc.r;
        if (kept === null && !followed && (s0 + va < sA - tolS || s0 + vb > sB + tolS)) fail(t(offEnd, { face: ref.name }));
      } else {
        phiA = Infinity; phiB = -Infinity;
        let rmax = 0, rmin = Infinity;
        for (const l of loops) for (let j = 0; j < l.length; j++) {
          const [x, y] = l[j], yy = s0 + y;
          if (!(yy > 1e-9)) fail(t(offEnd, { face: ref.name }));
          const ph = Math.atan2(x, yy);
          phiA = Math.min(phiA, ph); phiB = Math.max(phiB, ph); rmax = Math.max(rmax, Math.hypot(x, yy));
          const [x2, y2] = l[(j + 1) % l.length], b = [x2 - x, s0 + y2 - yy], bb = b[0] * b[0] + b[1] * b[1];
          const u = bb > 0 ? Math.max(0, Math.min(1, -(x * b[0] + yy * b[1]) / bb)) : 0;
          rmin = Math.min(rmin, Math.hypot(x + u * b[0], yy + u * b[1]));
        }
        dth = (phiB - phiA) / sn;
        if (!(dth < TAU - 1e-9)) fail(t('emboss.err.too_wide', { face: ref.name, width: String(+(ub - ua).toFixed(3)), circ: String(+(TAU * s0 * sn).toFixed(3)) }));
        if (kept === null && !followed && (rmin < sA - tolS || rmax > sB + tolS)) fail(t(offEnd, { face: ref.name }));
      }
      // a face that is only part of a turn: the pattern must stay in its angles
      if (arc && kept === null && !followed) {
        const span = arc.span;
        const lowTh = cone ? th0 + (sigma > 0 ? phiA : -phiB) / sn : th0 + (sigma > 0 ? ua : -ub) / fc.r;
        const rel = (((lowTh - arc.start) % TAU) + TAU) % TAU;
        if (rel + dth > span + 1e-6) fail(t(f.trim === true ? 'emboss.err.off_arc' : 'emboss.err.off_arc_tick', { face: ref.name }));
      }
      // 2) the tool: the pattern as a slab, cut fine enough for the Curves setting, then moved onto the surface
      const wrap = wrapMap(shape, sigma, th0, s0);
      const chord = Math.max(0.02, Math.min(2 * rMean * Math.sin(Math.PI / res), 5));
      let m0 = T(T(new M.CrossSection(loops, 'EvenOdd')).extrude(zhi - zlo));
      m0 = T(T(m0.translate([0, 0, zlo])).refineToLength(chord));
      let m = T(m0.warp((p) => { const q = wrap.at(p[0], p[1], p[2]); p[0] = q[0]; p[1] = q[1]; p[2] = q[2]; }));
      if (endCut) {   // MW.1405: a cone's rims are flat planes: nothing of the tool past them (a cut: past them by OVER). Raised stops 0.02 mm short:
        const past = raised ? -0.02 : OVER;   // ending in the rim's own plane left slivers and loose fragments in the result (Check geometry)
        m = T(m.trimByPlane(d, V.dot(d, o) + h0 - past));
        m = T(m.trimByPlane(V.mul(d, -1), -(V.dot(d, o) + h1 + past)));
      }
      if (m.isEmpty() || m.status() !== 'NoError' || !(m.volume() > 0)) fail(t('emboss.err.not_solid'));
      // named faces: the top (or the floor) and the walls
      const topT = raised ? sigma * f.depth : -sigma * f.depth, nm = `${f.id}.${raised ? 'top' : 'floor'}:${i}`;
      const surfs = [cone ? MF.cone(nm, V.sub(o, V.mul(d, topT / sn)), d, k) : MF.cylinder(nm, o, d, fc.r + topT), MF.other(`${f.id}.wall:${i}`)]; // i18n-ignore: mesh face-group identifier, not shown
      tools.push({ m, op: raised ? 'add' : 'cut', surfs });
      const R = !cone ? fc.r + topT : null;
      info.push({ face: ref.name, method: 'wrap', type: fc.type, inside: sigma < 0, area: keptArea, turn: dth * 180 / Math.PI, width: shown ? shown.max[0] - shown.min[0] : ub - ua, height: shown ? shown.max[1] - shown.min[1] : vb - va,
        expected: !cone ? Math.abs(R * R - fc.r * fc.r) / (2 * fc.r) * keptArea : null, facets: m.numTri(), ...(kept === null ? {} : { kept }), ...(warn ? { warn } : {}), ...(followed ? { outline: true } : {}) });
    });
    return { tools, info: { patterns: info, ms: Date.now() - t0ms, ...(flush ? { inlays } : {}) } };
  };
}
