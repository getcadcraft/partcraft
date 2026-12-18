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
import { embossProblem, wrapMap, refAxes, angleGap, upFlip } from './emboss.js';
import { t } from './i18n.js';
import { sphereTool, torusTool, chainTool } from './emboss-round-mesh.js';   // 0.14 MW.364: spheres, tori, a chain of smooth faces
import { freeTool } from './emboss-free-mesh.js';   // MW.944: free-form faces

const TAU = 2 * Math.PI;

export function installEmbossMesh(FEATURES, { fail, sketchOf, bodyFaces }) {
  FEATURES.emboss = (f, ctx) => {
    const prob = embossProblem(f);
    if (prob) fail(t(prob));
    if (!ctx.body) fail(t('emboss.err.no_body'));
    if (!f.faces.length) fail(t('emboss.err.pick'));
    let { sk, frame } = sketchOf(ctx, f.sketch);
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

      if (fc.type === 'sphere' || fc.type === 'torus' || (f.chain && fc.type !== 'cone')) {   // 0.14 MW.364
        if (flush) fail(t('emboss.err.flush_round', { face: ref.name }));
        if (f.method !== 'wrap' && fc.type !== 'plane') fail(t('emboss.err.project_round'));
        let bmn = [Infinity, Infinity, Infinity], bmx = [-Infinity, -Infinity, -Infinity];
        for (let q = 0; q < Pp.length; q += 3) for (let k = 0; k < 3; k++) { bmn[k] = Math.min(bmn[k], Pp[q + k]); bmx[k] = Math.max(bmx[k], Pp[q + k]); }
        const env = { f, fc, ref, i, fi, tris, B, I, vert, triFace: B.triFace, frame, loops: pr.loops, ox, oy, area, M, T, res, raised, fail, bodyMin: bmn, bodyMax: bmx };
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
        const r = freeTool({ f, ref, i, frame, fail, raised, I, vert, tris, M, T, loops: pr.loops, ox, oy, area });
        tools.push({ m: r.m, op: r.op, surfs: r.surfs, oid: r.oid, faceHint: r.faceHint }); info.push(r.info); return;
      }
      if (fc.type !== 'cylinder' && fc.type !== 'cone') fail(t('emboss.err.face_type', { face: ref.name }));
      if (flush) fail(t('emboss.err.flush_round', { face: ref.name }));
      if (f.method !== 'wrap') fail(t('emboss.err.project_round'));
      const ax = fc.axis, o = ax.o, d = V.norm(ax.d), cone = fc.type === 'cone';
      const k = cone ? (fc.surf?.k ?? fc.k) : 0, sn = cone ? k / Math.sqrt(1 + k * k) : 1, cs0 = cone ? 1 / Math.sqrt(1 + k * k) : 1;
      const { X0, Y0 } = refAxes(d);
      let h0 = Infinity, h1 = -Infinity, out = 0;
      const angs = [];
      for (const ti of tris) {
        const q = [0, 1, 2].map((kk) => vert(ti, kk));
        for (const p of q) {
          const v = V.sub(p, o), h = V.dot(v, d);
          h0 = Math.min(h0, h); h1 = Math.max(h1, h);
          angs.push(Math.atan2(V.dot(v, Y0), V.dot(v, X0)));
        }
        const c = V.mul(V.add(V.add(q[0], q[1]), q[2]), 1 / 3), nr = V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0]));
        const v = V.sub(c, o), rad = V.sub(v, V.mul(d, V.dot(v, d)));
        out += V.dot(nr, rad) / Math.max(1e-30, V.len(rad));
      }
      if (!(h1 > h0)) fail(t('emboss.err.face_type', { face: ref.name }));
      const sigma = out > 0 ? 1 : -1;
      // the surface line's range: axial for a cylinder, from the apex for a cone
      const sA = cone ? h0 / cs0 : h0, sB = cone ? h1 / cs0 : h1, sMid = (sA + sB) / 2;
      const s0 = sMid + f.shift, th0 = f.angle * Math.PI / 180;
      const shape = cone ? { type: 'cone', axis: { o, d }, k } : { type: 'cylinder', axis: { o, d }, r: fc.r };
      const fl = upFlip(d) ? -1 : 1;   // letters stand upright: half a turn in the surface when the axis (or the slant away from the apex) points down
      const loops = pr.loops.map((l) => l.map(([x, y]) => [fl * (x - ox), fl * (y - oy)]));
      const rMean = cone ? Math.max(1e-3, s0 * sn) : fc.r;
      // 1) where the pattern lands: round the axis less than a full turn, and on the face
      let ua = Infinity, ub = -Infinity, va = Infinity, vb = -Infinity;
      for (const l of loops) for (const [x, y] of l) { ua = Math.min(ua, x); ub = Math.max(ub, x); va = Math.min(va, y); vb = Math.max(vb, y); }
      let dth, phiA = 0, phiB = 0;
      const tolS = 1e-6 * Math.max(1, Math.abs(sB), Math.abs(sA));
      if (!cone) {
        dth = (ub - ua) / fc.r;
        if (!(dth < TAU - 1e-9)) fail(t('emboss.err.too_wide', { face: ref.name, width: String(+(ub - ua).toFixed(3)), circ: String(+(TAU * fc.r).toFixed(3)) }));
        if (s0 + va < sA - tolS || s0 + vb > sB + tolS) fail(t('emboss.err.off_end', { face: ref.name }));
      } else {
        phiA = Infinity; phiB = -Infinity;
        let rmax = 0, rmin = Infinity;
        for (const l of loops) for (let j = 0; j < l.length; j++) {
          const [x, y] = l[j], yy = s0 + y;
          if (!(yy > 1e-9)) fail(t('emboss.err.off_end', { face: ref.name }));
          const ph = Math.atan2(x, yy);
          phiA = Math.min(phiA, ph); phiB = Math.max(phiB, ph); rmax = Math.max(rmax, Math.hypot(x, yy));
          const [x2, y2] = l[(j + 1) % l.length], b = [x2 - x, s0 + y2 - yy], bb = b[0] * b[0] + b[1] * b[1];
          const u = bb > 0 ? Math.max(0, Math.min(1, -(x * b[0] + yy * b[1]) / bb)) : 0;
          rmin = Math.min(rmin, Math.hypot(x + u * b[0], yy + u * b[1]));
        }
        dth = (phiB - phiA) / sn;
        if (!(dth < TAU - 1e-9)) fail(t('emboss.err.too_wide', { face: ref.name, width: String(+(ub - ua).toFixed(3)), circ: String(+(TAU * s0 * sn).toFixed(3)) }));
        if (rmin < sA - tolS || rmax > sB + tolS) fail(t('emboss.err.off_end', { face: ref.name }));
      }
      // a face that is only part of a turn: the pattern must stay in its angles
      const gp = angleGap(angs);
      if (gp.gap > 3 * gp.median + 1e-6 && gp.gap > 0.2) {
        const span = TAU - gp.gap;
        const lowTh = cone ? th0 + (sigma > 0 ? phiA : -phiB) / sn : th0 + (sigma > 0 ? ua : -ub) / fc.r;
        const rel = (((lowTh - gp.start) % TAU) + TAU) % TAU;
        if (rel + dth > span + 1e-6) fail(t('emboss.err.off_arc', { face: ref.name }));
      }
      // 2) the tool: the pattern as a slab, cut fine enough for the Curves setting, then moved onto the surface
      const wrap = wrapMap(shape, sigma, th0, s0);
      const sag = rMean * (1 - Math.cos(Math.PI / res));
      const eps = Math.min(0.5 * f.depth, 2 * sag + 0.02 + 0.02 * f.depth);
      const zlo = raised ? -eps : -f.depth, zhi = raised ? f.depth : eps;
      const chord = Math.max(0.02, Math.min(2 * rMean * Math.sin(Math.PI / res), 5));
      let m0 = T(T(new M.CrossSection(loops, 'EvenOdd')).extrude(zhi - zlo));
      m0 = T(T(m0.translate([0, 0, zlo])).refineToLength(chord));
      const m = T(m0.warp((p) => { const q = wrap.at(p[0], p[1], p[2]); p[0] = q[0]; p[1] = q[1]; p[2] = q[2]; }));
      if (m.isEmpty() || m.status() !== 'NoError' || !(m.volume() > 0)) fail(t('emboss.err.not_solid'));
      // named faces: the top (or the floor) and the walls
      const topT = raised ? sigma * f.depth : -sigma * f.depth, nm = `${f.id}.${raised ? 'top' : 'floor'}:${i}`;
      const surfs = [cone ? MF.cone(nm, V.sub(o, V.mul(d, topT / sn)), d, k) : MF.cylinder(nm, o, d, fc.r + topT), MF.other(`${f.id}.wall:${i}`)]; // i18n-ignore: mesh face-group identifier, not shown
      tools.push({ m, op: raised ? 'add' : 'cut', surfs });
      const R = !cone ? fc.r + topT : null;
      info.push({ face: ref.name, method: 'wrap', type: fc.type, inside: sigma < 0, area, turn: dth * 180 / Math.PI, width: ub - ua, height: vb - va,
        expected: !cone ? Math.abs(R * R - fc.r * fc.r) / (2 * fc.r) * area : null, facets: m.numTri() });
    });
    return { tools, info: { patterns: info, ms: Date.now() - t0ms, ...(flush ? { inlays } : {}) } };
  };
}
