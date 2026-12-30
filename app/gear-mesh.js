/* SPDX-License-Identifier: Apache-2.0 */
/**
 * gear-mesh.js — 0.13 MW.18: the Gear feature on the mesh kernel. FEATURES.gear builds the toothed solid straight from the tooth outline
 * (gear-math.js): the outline as a CrossSection, extruded `width` along the plane's normal, twisted for a helical gear (a right hand tooth
 * turns counter-clockwise going up), a herringbone as two mirrored halves of half the width; a ring gear is its outer circle with the tooth
 * shape as a hole; a rack is its straight outline extruded. kernel.js then applies the usual boolean (add, cut, intersect).
 * Faces are named `<id>.start`, `.end` (the two ends), `.tip`, `.root`, `.flank` (flanks and root fillets, named but not classified),
 * `.bore`, `.outer` (a ring gear), and for a rack `.base`, `.side0`, `.side1` (its two ends). Flats are offered as faces to sketches and shapes.
 * Flanks are facets exactly on the true involute: the Curves setting (part.resolution) sets how many (resolution / 4 per flank), so a volume is a
 * hair under the exact one. "New body" builds only as the first body (the mesh kernel keeps one solid). Exact Solids: not built there; the part
 * is built by this kernel as a whole.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { gearProblem, gearDims, outline, outlineInfo, ringOutline, rackOutline, twistOf, gearReadout, DEG, faceDims, faceProblem, faceProfile, faceZ, faceReadout, boreLoop, boreHole, boreTurnOf,
  bevelDims, bevelOutline, ratchetOutline, ratchetReadout, crownAsFace, wormDims, wormOutline, wheelDims, pairPlan, kindReadout, undercutLimit } from './gear-math.js';   // 0.14 MW.356
import { hypoidBuild, hypoidMatrix, wheelMesh, pinionMesh, wheelRim } from './gear-hypoid.js';   // 0.16 MW.1516
import { t } from './i18n.js';

/**
 * 0.13 MW.39: the face coupling as one closed, outward-facing triangle mesh (axis z, base bottom on z = 0), straight from the geometry in gear-math.js:
 * the base disc (with the bore), the step at the base thickness inside the tooth ring, the inner wall, the tooth surface between the inner and outer
 * radius (flanks and the cone flats as planar facets), the outer wall. `res` (Curves) sets the steps round the axis. `flip` mirrors it in z about
 * its top (a Cut takes the teeth down into the part). Returns { pos (Float64Array), tri (Uint32Array), d (faceDims), zTop }.
 */
export function faceMesh(f, res = 64, flip = false) {
  const d = faceDims(f), TAU = 2 * Math.PI, step = TAU / Math.max(8, res);
  const prof = faceProfile(d, step), N = prof.length;
  const pos = [], tri = [];
  const vert = (x, y, z) => { pos.push(x, y, z); return pos.length / 3 - 1; };
  const ringAt = (r, zf) => prof.map((q) => { const th = q.th; return vert(r * Math.cos(th), r * Math.sin(th), zf(r, q)); });
  const top = (r) => ringAt(r, (rr, q) => faceZ(d, rr, q.th, q.a, q.b, q.bt));
  const Ttop = top(d.Ri), Otop = top(d.Ro), Obot = ringAt(d.Ro, () => 0), Ilow = ringAt(d.Ri, () => d.B);
  const add = (a, b, c) => tri.push(a, b, c);
  for (let j = 0; j < N; j++) {
    const k = (j + 1) % N;
    // tooth surface (up), outer wall (out), inner wall (towards the axis)
    add(Ttop[j], Otop[j], Otop[k]); add(Ttop[j], Otop[k], Ttop[k]);
    add(Obot[j], Obot[k], Otop[k]); add(Obot[j], Otop[k], Otop[j]);
    add(Ilow[k], Ilow[j], Ttop[j]); add(Ilow[k], Ttop[j], Ttop[k]);
  }
  // step at the base thickness and the bottom: a fan to the axis, or a strip to the bore ring (its own steps, the Curves setting)
  if (d.Rb > 0) {
    const bl = boreLoop(f, res), m = bl.length, a0 = prof[0].th;   // 0.14 MW.461: round, D or double D
    const bth = bl.map((q) => q[2]);
    const nrm = bth.map((x) => x - Math.floor((x - a0) / TAU) * TAU), order = nrm.map((v, i) => i).sort((x, y) => nrm[x] - nrm[y]);
    let ang = order.map((i) => nrm[i]);
    const rot = ang[0] - a0 > 1e-12;   // the ring starts at or before the profile's first angle
    let ord = order;
    if (rot) { ord = [order[order.length - 1], ...order.slice(0, -1)]; ang = [ang[ang.length - 1] - TAU, ...ang.slice(0, -1)]; }
    const mk = (z) => ord.map((i) => vert(bl[i][0], bl[i][1], z));
    const Btop = mk(d.B), Bbot = mk(0);
    const pa = prof.map((q) => q.th);
    const strip = (outer, inner, flipTri) => {
      let i = 0, j = 0;
      const nA = outer.length, nB = inner.length;
      const nextA = () => (i + 1 < nA ? pa[i + 1] : pa[0] + TAU), nextB = () => (j + 1 < nB ? ang[j + 1] : ang[0] + TAU);
      while (i < nA || j < nB) {
        const adv = i < nA && (j >= nB || nextA() <= nextB() + 1e-13);
        if (adv) { const t3 = [inner[j % nB], outer[i], outer[(i + 1) % nA]]; flipTri ? add(t3[0], t3[2], t3[1]) : add(...t3); i++; }
        else { const t3 = [inner[j], outer[i % nA], inner[(j + 1) % nB]]; flipTri ? add(t3[0], t3[2], t3[1]) : add(...t3); j++; }
      }
    };
    strip(Ilow, Btop, false); strip(Obot, Bbot, true);
    for (let j = 0; j < m; j++) { const k = (j + 1) % m; add(Bbot[k], Bbot[j], Btop[j]); add(Bbot[k], Btop[j], Btop[k]); }
  } else {
    const ct = vert(0, 0, d.B), cb = vert(0, 0, 0);
    for (let j = 0; j < N; j++) { const k = (j + 1) % N; add(ct, Ilow[j], Ilow[k]); add(cb, Obot[k], Obot[j]); }
  }
  const P = Float64Array.from(pos), T = Uint32Array.from(tri);
  if (flip) { for (let i = 2; i < P.length; i += 3) P[i] = d.zTop - P[i]; for (let i = 0; i < T.length; i += 3) { const t = T[i + 1]; T[i + 1] = T[i + 2]; T[i + 2] = t; } }
  return { pos: P, tri: T, d, zTop: d.zTop };
}

export function installGearMesh(FEATURES, lib) {
  const { fail, resolvePlane } = lib;

  // 0.14 MW.356: one body. `mate` is null for the feature's own gear, or { M } for the second body of a Pair whose axes are tilted to the first
  // (M: its own frame in the first body's frame; `place1` places the first body's frame in the world).
  const one = (f, ctx, mate) => {
    const crown = f.kind === 'crown', face = f.kind === 'face' || crown;
    const FF = crown ? crownAsFace(f) : f;   // a crown gear is built as the face-coupling mesh (faceMesh) from the rack's flats
    const prob = f.kind === 'face' ? faceProblem(f) : gearProblem(f);
    if (prob) fail(t(prob[0], prob[1] || {}));
    let op = f.op;
    if (op === 'new') { if (ctx.hasBody()) fail(t('kernel.mesh.new_body')); op = 'add'; }
    const frame = resolvePlane(f.plane, ctx);
    const res = Math.max(8, Math.min(720, Math.round(ctx.part.resolution || 64)));
    const nF = Math.max(6, Math.round(res / 4));
    const M = ctx.M, T = ctx.T;
    const cut = op === 'cut';
    const fd = face ? faceDims(FF) : null;
    const bd = f.kind === 'bevel' ? bevelDims(f) : null, wm = f.kind === 'worm' ? wormDims(f) : null, wh = f.kind === 'wheel' ? wheelDims(f) : null;
    const W = face ? fd.zTop : bd ? bd.H : f.width;
    const dirSign = (cut ? -1 : 1) * (f.reverse ? -1 : 1);
    const flip = cut ? -1 : 1;
    const ang = (f.angle || 0) * DEG, ca = Math.cos(ang), sa = Math.sin(ang);
    const ex = V.add(V.mul(frame.x, ca), V.mul(frame.y, sa)), ey = V.add(V.mul(frame.x, -sa), V.mul(frame.y, ca)), n = frame.n;
    const up = V.mul(n, dirSign), O = V.toWorld(frame, f.at[0], f.at[1]);
    const at = (a, b, c) => V.add(V.add(O, V.mul(ex, a)), V.add(V.mul(ey, b), V.mul(n, c)));
    const place1 = (m) => T(T(T(m.rotate([0, 0, f.angle || 0])).translate([f.at[0], f.at[1], dirSign < 0 ? -W : 0])).transform(V.frameMatrix(frame)));
    const place = mate && mate.M ? (m) => mate.place1(T(m.transform(mate.M))) : place1;
    const cand = [], surfs = [], warns = [];
    const flat = (face, outward, p) => cand.push({ ref: { face }, frame: V.frameFor(V.mul(outward, flip), p) });
    const poly = (loops) => T(new M.CrossSection(loops, 'EvenOdd'));
    const boreOf = () => boreLoop(f, res).map((q) => [q[0], q[1]]);
    const circle = (r) => Array.from({ length: res }, (_, i) => [r * Math.cos(2 * Math.PI * i / res), r * Math.sin(2 * Math.PI * i / res)]);
    const turn = (cs, h, tw, stepDeg = 1.5) => {
      const deg = tw / DEG;
      return T(cs.extrude(h, Math.abs(deg) < 1e-9 ? 0 : Math.max(2, Math.ceil(Math.abs(deg) / stepDeg)), deg));
    };
    const holeIn = (solid, len) => (f.bore > 0 ? T(solid.subtract(T(T(poly([boreOf()]).extrude(len + 2)).translate([0, 0, -1])))) : solid);   // a bore through a body whose section tapers or turns
    let m;
    // the bore's named faces: the flat(s) of a D hole first (a flat wins over the cylinder it chords), then the round part
    const boreSurfs = (ax) => {
      const bh = boreHole(f), turn = boreTurnOf(f) * DEG;
      const fx = turn ? V.add(V.mul(ex, Math.cos(turn)), V.mul(ey, Math.sin(turn))) : ex;   // 0.16 MW.1219: where the flat faces
      if (bh.xf !== null) {
        surfs.push(MF.plane(`${f.id}.boreflat`, V.mul(fx, -1), V.add(ax, V.mul(fx, bh.xf)))); // i18n-ignore: mesh face-group identifier, not shown
        if (bh.shape === 'dd') surfs.push(MF.plane(`${f.id}.boreflat2`, fx, V.add(ax, V.mul(fx, -bh.xf)))); // i18n-ignore: mesh face-group identifier, not shown
      }
      if (bh.shape === 'spline') { surfs.push(MF.other(`${f.id}.bore`)); return; } // i18n-ignore: mesh face-group identifier, not shown; 0.16 MW.1116: a star has no one cylinder
      surfs.push(MF.cylinder(`${f.id}.bore`, ax, up, bh.r)); // i18n-ignore: mesh face-group identifier, not shown
    };
    const rt = f.kind === 'ratchet';   // MW.903: no module; rp/ha/m only give the tip and root cylinders of the face names
    const d = rt ? { rp: f.outer / 2 - (f.depth ?? 3), ha: f.depth ?? 3, hf: 0, m: 1 } : face ? { rp: 0, hf: 0, ha: 0, m: 1 } : wm ? { rp: wm.rp, ha: wm.ha / f.module, hf: wm.hf / f.module, m: f.module } : wh ? wh.d : gearDims(f);
    const g = wh ? wh.spec : f;   // a wheel is the helical gear it is
    const ends = () => {
      surfs.push(MF.plane(`${f.id}.start`, V.mul(up, -1), at(0, 0, 0)), MF.plane(`${f.id}.end`, up, at(0, 0, W * dirSign))); // i18n-ignore: mesh face-group identifier, not shown
      flat('start', V.mul(up, -1), at(0, 0, 0)); flat('end', up, at(0, 0, W * dirSign));
    };
    if (face) {
      const fm = faceMesh(FF, res, dirSign < 0);
      m = place(T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(fm.pos), triVerts: fm.tri }))));
      if (m.status() !== 'NoError') fail(t('gear.err.not_solid'));
      const ax = at(0, 0, 0), zs = dirSign;
      surfs.push(MF.plane(`${f.id}.start`, V.mul(up, -1), ax), MF.plane(`${f.id}.step`, up, at(0, 0, fd.B * zs)), // i18n-ignore: mesh face-group identifier, not shown
        MF.cylinder(`${f.id}.outer`, ax, up, fd.Ro), MF.cylinder(`${f.id}.inner`, ax, up, fd.Ri), MF.other(`${f.id}.flank`)); // i18n-ignore: mesh face-group identifier, not shown
      if (fd.Rb > 0) boreSurfs(ax);
      flat('start', V.mul(up, -1), ax);
      if (fd.cut && !crown) warns.push(t('gear.warn.face_cut'));
      if (crown && FF.clamped) warns.push(t('gear.warn.crown_clamp', { f: String(+((FF.outer - FF.inner) / 2).toFixed(3)), w: String(f.width) }));
    } else if (f.kind === 'rack') {
      const rk = rackOutline(f);
      m = place(turn(poly([rk.poly]), W, 0));
      ends();
      surfs.push(MF.plane(`${f.id}.tip`, ey, at(0, rk.tipY, 0)), MF.plane(`${f.id}.root`, ey, at(0, rk.rootY, 0)), MF.plane(`${f.id}.base`, V.mul(ey, -1), at(0, rk.baseY, 0)), // i18n-ignore: mesh face-group identifier, not shown
        MF.plane(`${f.id}.side0`, V.mul(ex, -1), at(-rk.length / 2, 0, 0)), MF.plane(`${f.id}.side1`, ex, at(rk.length / 2, 0, 0)), MF.other(`${f.id}.flank`)); // i18n-ignore: mesh face-group identifier, not shown
      flat('base', V.mul(ey, -1), at(0, rk.baseY, W * dirSign / 2));
    } else {
      const ax = at(0, 0, 0);
      if (f.kind === 'ring') {
        const rg = ringOutline(f, nF, res);
        m = place(turn(poly([rg.outer, rg.hole]), W, 0));
        surfs.push(MF.cylinder(`${f.id}.outer`, ax, up, rg.Ro)); // i18n-ignore: mesh face-group identifier, not shown
      } else if (rt) {   // MW.903: the saw-tooth outline, extruded as a spur gear is, the bore cut the same way
        const loops = [ratchetOutline(f, res)];
        if (f.bore > 0) loops.push(boreOf());
        m = place(turn(poly(loops), W, 0));
        if (f.bore > 0) boreSurfs(ax);
        const rr = ratchetReadout(f, res);
        if (rr.rootClamped) warns.push(t('gear.warn.ratchet_fillet', { r: String(+rr.rootR.toFixed(3)), t: String(f.rootR) }));
      } else if (bd) {   // 0.14 MW.356: bevel, the section at the large end tapered to the apex
        let sol = T(poly([bevelOutline(f, nF)]).extrude(bd.H, 0, 0, [bd.scaleTop, bd.scaleTop]));
        sol = holeIn(sol, bd.H);
        m = place(sol);
        if (f.bore > 0) boreSurfs(ax);
        if (bd.clamped) warns.push(t('gear.warn.bevel_clamp', { f: String(+bd.F.toFixed(3)), w: String(f.width) }));
        const oi = outlineInfo(bd.vd);
        if (oi.pointed) warns.push(t('gear.warn.pointed', { r: String(+oi.tipR.toFixed(3)) }));
        const lim = undercutLimit(f.pressure);
        if (bd.zv < lim) warns.push(t('gear.warn.undercut', { z: +bd.zv.toFixed(1), limit: String(+lim.toFixed(1)), a: f.pressure }));
      } else if (wm) {   // the thread: the section turned once per lead
        const tw = (f.hand === 'left' ? -1 : 1) * 2 * Math.PI * W / wm.L;
        let sol = turn(poly([wormOutline(f, 12)]), W, tw, 4);
        sol = holeIn(sol, W);
        m = place(sol);
        if (f.bore > 0) boreSurfs(ax);
      } else {
        const loops = [outline(d, nF)];
        if (f.bore > 0) loops.push(boreOf());
        const cs = poly(loops);
        const hand = g.hand === 'left' ? -1 : 1;
        if (f.kind === 'spur') m = place(turn(cs, W, 0));
        else if (g.kind === 'helical') {
          let sol = turn(cs, W, hand * twistOf(d, W, g.helix));
          if (wh && wh.throat) {   // the rim hollowed by the torus about the worm's axis: revolve of (the box up to the worm's axis) minus the throat circle
            const th = wh.throat, env = T(M.CrossSection.square([th.a, W], false)).subtract(T(M.CrossSection.circle(th.T, Math.max(48, res)).translate([th.a, W / 2])));
            sol = T(sol.intersect(T(M.Manifold.revolve(env, Math.max(64, res)))));
          }
          m = place(sol);
        } else {
          const half = turn(cs, W / 2, twistOf(d, W / 2, f.helix));
          const other = T(T(half.mirror([0, 0, 1])).translate([0, 0, W]));
          m = place(T(M.Manifold.union([half, other])));
        }
        if (f.bore > 0) { boreSurfs(ax); }
        const oi = outlineInfo(d);
        if (oi.pointed) warns.push(t('gear.warn.pointed', { r: String(+oi.tipR.toFixed(3)) }));
        const lim = 2 / Math.sin(f.pressure * DEG) ** 2;
        if (f.teeth < lim && !d.cyc) warns.push(t('gear.warn.undercut', { z: f.teeth, limit: String(+lim.toFixed(1)), a: f.pressure }));
      }
      ends();
      const ring = f.kind === 'ring';
      if (bd) surfs.push(MF.other(`${f.id}.flank`)); // i18n-ignore: mesh face-group identifier, not shown (the tip and root of a bevel gear are cones)
      else surfs.push(...(wh && wh.throat ? [] : [MF.cylinder(`${f.id}.tip`, ax, up, ring ? d.rp - d.ha * d.m : d.rp + d.ha * d.m)]), MF.cylinder(`${f.id}.root`, ax, up, ring ? d.rp + d.hf * d.m : d.rp - d.hf * d.m), MF.other(`${f.id}.flank`)); // i18n-ignore: mesh face-group identifier, not shown
    }
    if (m.status() !== 'NoError' || m.isEmpty()) fail(t('gear.err.not_solid'));
    if (!mate) ctx.candidates.set(f.id, cand);
    if (mate && mate.M) { surfs.length = 0; surfs.push(MF.other(`${f.id}.flank`)); } // i18n-ignore: mesh face-group identifier, not shown (a tilted second body: its faces are not classified)
    // every triangle says which named surface it is on (manifold's faceID): ends, tip, root, bore and outer are exact; the rest is the flank
    const gm = m.getMesh(), pos = gm.vertProperties, np = gm.numProp, nt = gm.triVerts.length / 3;
    const size = face ? Math.max(W, FF.outer) : rt ? Math.max(f.width, f.outer) : Math.max(f.width, 2 * (d.rp + d.hf * d.m) * (f.kind === 'rack' ? f.teeth * Math.PI / 2 : 1)), tol = 1e-5 * size + 1e-7;
    const flankAt = surfs.findIndex((x) => x.type === 'other');
    const faceID = new Uint32Array(nt);
    const vp = (i) => [pos[i * np], pos[i * np + 1], pos[i * np + 2]];
    for (let ti = 0; ti < nt; ti++) {
      const q = [0, 1, 2].map((k) => vp(gm.triVerts[ti * 3 + k]));
      let hit = flankAt;
      for (let si = 0; si < surfs.length && hit === flankAt; si++) {
        const sf = surfs[si];
        if (sf.type === 'plane' && q.every((p) => Math.abs(V.dot(V.sub(p, sf.o), sf.n)) < tol)) hit = si;
        else if (sf.type === 'cylinder' && q.every((p) => { const v = V.sub(p, sf.axis.o), w = V.sub(v, V.mul(sf.axis.d, V.dot(v, sf.axis.d))); return Math.abs(Math.hypot(...w) - sf.r) < tol; })) hit = si;
      }
      faceID[ti] = hit;
    }
    const oid = M.Manifold.reserveIDs(1);
    let tagged;
    try {
      tagged = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from({ length: pos.length / np * 3 }, (_, i) => pos[Math.floor(i / 3) * np + i % 3]), triVerts: gm.triVerts, faceID,
        runIndex: new Uint32Array([0, gm.triVerts.length]), runOriginalID: new Uint32Array([oid]) })));
    } catch { fail(t('gear.err.not_solid')); }
    if (tagged.status() !== 'NoError' || tagged.isEmpty()) fail(t('gear.err.not_solid'));
    const readout = f.kind === 'face' ? faceReadout(f) : kindReadout(f) || gearReadout(f, f.mate || 0);
    return { tools: [{ m: tagged, op, surfs, oid, faceHint: surfs.length }], info: { readout }, ...(warns.length ? { warning: warns.join(' ') } : {}), place: place1 };
  };

  // 0.16 MW.1516: a hypoid pair. Both bodies are meshes built straight from the tooth grids (gear-hypoid.js). The wheel lies on the plane, its
  // axis the plane's normal; the pinion stands where the offset puts it. `member` can make either one alone, on the plane.
  const hypoid = (f, ctx) => {
    const prob = gearProblem(f);
    if (prob) fail(t(prob[0], prob[1] || {}));
    let op = f.op;
    if (op === 'new') { if (ctx.hasBody()) fail(t('kernel.mesh.new_body')); op = 'add'; }
    const b = hypoidBuild(f), d = b.d, frame = resolvePlane(f.plane, ctx), M = ctx.M, T = ctx.T;
    const cut = op === 'cut', dirSign = (cut ? -1 : 1) * (f.reverse ? -1 : 1);
    const member = f.member || 'both';
    const rim = wheelRim(d), ang = (f.angle || 0) * DEG;
    const Hw = rim.zBack - (d.Ro * Math.cos(d.delta2) - d.mn * d.Ro / d.R2 * Math.sin(d.delta2));   // the wheel's height above its back
    const H = member === 'pinion' ? d.zb - d.za : Hw;
    const ex = V.add(V.mul(frame.x, Math.cos(ang)), V.mul(frame.y, Math.sin(ang))), ey = V.add(V.mul(frame.x, -Math.sin(ang)), V.mul(frame.y, Math.cos(ang))), n = frame.n;
    const O = V.toWorld(frame, f.at[0], f.at[1]), up = V.mul(n, dirSign);
    const place = (m) => T(T(T(m.rotate([0, 0, f.angle || 0])).translate([f.at[0], f.at[1], dirSign < 0 ? -H : 0])).transform(V.frameMatrix(frame)));
    const world = (p) => V.add(V.add(O, V.mul(n, dirSign < 0 ? -H : 0)), V.add(V.add(V.mul(ex, p[0]), V.mul(ey, p[1])), V.mul(n, p[2])));
    const vec = (p) => V.add(V.add(V.mul(ex, p[0]), V.mul(ey, p[1])), V.mul(n, p[2]));
    const tools = [], warns = [];
    const body = (mesh, mat, id, bore, len) => {
      // the named surfaces: flanks, tip and root, the two ends (planes where they are flat), the outer wall and the bore
      const at = (p) => (mat ? [0, 1, 2].map((i) => mat[i] * p[0] + mat[4 + i] * p[1] + mat[8 + i] * p[2] + mat[12 + i]) : p);
      const dir = (p) => (mat ? [0, 1, 2].map((i) => mat[i] * p[0] + mat[4 + i] * p[1] + mat[8 + i] * p[2]) : p);
      const axis = V.norm(vec(dir([0, 0, 1])));
      const names = ['flank', 'tip', 'root', 'start', 'end', 'outer', 'front', 'bore'];
      const surfs = names.map((x) => {
        if (x === 'start') return MF.plane(`${id}.start`, V.mul(axis, -1), world(at([0, 0, 0]))); // i18n-ignore: mesh face-group identifier, not shown
        if (x === 'bore') return bore > 0 ? MF.cylinder(`${id}.bore`, world(at([0, 0, 0])), axis, bore / 2) : MF.other(`${id}.bore`); // i18n-ignore: mesh face-group identifier, not shown
        if (x === 'end' && len) return MF.plane(`${id}.end`, axis, world(at([0, 0, len]))); // i18n-ignore: mesh face-group identifier, not shown
        return MF.other(`${id}.${x}`); // i18n-ignore: mesh face-group identifier, not shown
      });
      let m;
      try {
        // placed vertex by vertex (a rigid move), so the maker's triangle tags stay in step
        const oid = M.Manifold.reserveIDs(1);
        const P = new Float32Array(mesh.pos.length);
        for (let i = 0; i < P.length; i += 3) {
          const q = world(at([mesh.pos[i], mesh.pos[i + 1], mesh.pos[i + 2]]));
          P[i] = q[0]; P[i + 1] = q[1]; P[i + 2] = q[2];
        }
        const faceID = Uint32Array.from(mesh.tags, (x) => names.indexOf(x));
        m = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: P, triVerts: mesh.tri, faceID, runIndex: new Uint32Array([0, mesh.tri.length]), runOriginalID: new Uint32Array([oid]) })));
        if (m.status() !== 'NoError' || m.isEmpty()) fail(t('gear.err.not_solid'));
        tools.push({ m, op, surfs, oid, faceHint: surfs.length });
      } catch (e) { fail(t('gear.err.not_solid')); }
    };
    if (member !== 'pinion') body(wheelMesh(b), null, f.id, d.bore2, 0);
    if (member !== 'wheel') body(pinionMesh(b), member === 'both' ? hypoidMatrix(d) : null, member === 'both' ? `${f.id}.b` : f.id, d.bore, d.zb - d.za);
    if (!ctx.candidates.has(f.id)) ctx.candidates.set(f.id, [{ ref: { face: 'start' }, frame: V.frameFor(V.mul(up, -1), world([0, 0, 0])) }]);
    if (b.flank.undercut) warns.push(t('gear.warn.hyp_undercut'));
    const info = { readout: { kind: 'hypoid', ratio: d.ratio }, ...(member === 'both' ? { pair: { centre: d.E, ratio: d.ratio } } : {}) };
    return { tools, info, ...(warns.length ? { warning: warns.join(' ') } : {}), place };
  };

  // the feature: the one body, and with Pair the second, at the working centre distance (or shaft angle) and turned so a tooth sits in a space
  FEATURES.gear = (f, ctx) => {
    if (f.kind === 'hypoid') { const { place, ...out } = hypoid(f, ctx); return out; }
    const plan = pairPlan(f);
    const main = one(plan ? { ...f, backlash: (f.backlash || 0) / 2 } : f, ctx, null);   // the typed backlash is the pair's: half each
    const { place, ...out } = main;
    if (!plan) return out;
    if (plan.problem) fail(t(plan.problem[0], plan.problem[1] || {}));
    const pr = gearProblem(plan.spec);
    if (pr) fail(t('gear.err.pair_mate_body', { problem: t(pr[0], pr[1] || {}) }));
    const second = one(plan.spec, ctx, { M: plan.M, place1: place });
    const w = [out.warning, second.warning].filter(Boolean).join(' ');
    return { tools: [...out.tools, ...second.tools], info: { ...out.info, pair: { centre: plan.centre, ratio: plan.ratio } }, ...(w ? { warning: w } : {}) };
  };
}
