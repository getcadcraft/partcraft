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
import { gearProblem, gearDims, outline, outlineInfo, ringOutline, rackOutline, twistOf, gearReadout, DEG, faceDims, faceProblem, faceProfile, faceZ, faceReadout } from './gear-math.js';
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
    const m = Math.max(8, Math.round(res)), a0 = prof[0].th;
    const bth = Array.from({ length: m }, (_, i) => i * TAU / m);
    const nrm = bth.map((x) => x - Math.floor((x - a0) / TAU) * TAU), order = nrm.map((v, i) => i).sort((x, y) => nrm[x] - nrm[y]);
    let ang = order.map((i) => nrm[i]);
    const rot = ang[0] - a0 > 1e-12;   // the ring starts at or before the profile's first angle
    let ord = order;
    if (rot) { ord = [order[order.length - 1], ...order.slice(0, -1)]; ang = [ang[ang.length - 1] - TAU, ...ang.slice(0, -1)]; }
    const mk = (z) => ord.map((i) => vert(d.Rb * Math.cos(bth[i]), d.Rb * Math.sin(bth[i]), z));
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

  FEATURES.gear = (f, ctx) => {
    const face = f.kind === 'face';
    const prob = face ? faceProblem(f) : gearProblem(f);
    if (prob) fail(t(prob[0], prob[1] || {}));
    let op = f.op;
    if (op === 'new') { if (ctx.hasBody()) fail(t('kernel.mesh.new_body')); op = 'add'; }
    const frame = resolvePlane(f.plane, ctx);
    const res = Math.max(8, Math.min(720, Math.round(ctx.part.resolution || 64)));
    const nF = Math.max(6, Math.round(res / 4));
    const M = ctx.M, T = ctx.T;
    const cut = op === 'cut';
    const fd = face ? faceDims(f) : null;
    const W = face ? fd.zTop : f.width;
    const dirSign = (cut ? -1 : 1) * (f.reverse ? -1 : 1);
    const flip = cut ? -1 : 1;
    const ang = (f.angle || 0) * DEG, ca = Math.cos(ang), sa = Math.sin(ang);
    const ex = V.add(V.mul(frame.x, ca), V.mul(frame.y, sa)), ey = V.add(V.mul(frame.x, -sa), V.mul(frame.y, ca)), n = frame.n;
    const up = V.mul(n, dirSign), O = V.toWorld(frame, f.at[0], f.at[1]);
    const at = (a, b, c) => V.add(V.add(O, V.mul(ex, a)), V.add(V.mul(ey, b), V.mul(n, c)));
    const place = (m) => T(T(T(m.rotate([0, 0, f.angle || 0])).translate([f.at[0], f.at[1], dirSign < 0 ? -W : 0])).transform(V.frameMatrix(frame)));
    const cand = [], surfs = [], warns = [];
    const flat = (face, outward, p) => cand.push({ ref: { face }, frame: V.frameFor(V.mul(outward, flip), p) });
    const poly = (loops) => T(new M.CrossSection(loops, 'EvenOdd'));
    const circle = (r) => Array.from({ length: res }, (_, i) => [r * Math.cos(2 * Math.PI * i / res), r * Math.sin(2 * Math.PI * i / res)]);
    const turn = (cs, h, tw) => {
      const deg = tw / DEG;
      return T(cs.extrude(h, Math.abs(deg) < 1e-9 ? 0 : Math.max(2, Math.ceil(Math.abs(deg) / 1.5)), deg));
    };
    let m;
    const d = face ? { rp: 0, hf: 0, ha: 0, m: 1 } : gearDims(f);
    const ends = () => {
      surfs.push(MF.plane(`${f.id}.start`, V.mul(up, -1), at(0, 0, 0)), MF.plane(`${f.id}.end`, up, at(0, 0, W * dirSign))); // i18n-ignore: mesh face-group identifier, not shown
      flat('start', V.mul(up, -1), at(0, 0, 0)); flat('end', up, at(0, 0, W * dirSign));
    };
    if (face) {
      const fm = faceMesh(f, res, dirSign < 0);
      m = place(T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(fm.pos), triVerts: fm.tri }))));
      if (m.status() !== 'NoError') fail(t('gear.err.not_solid'));
      const ax = at(0, 0, 0), zs = dirSign;
      surfs.push(MF.plane(`${f.id}.start`, V.mul(up, -1), ax), MF.plane(`${f.id}.step`, up, at(0, 0, fd.B * zs)), // i18n-ignore: mesh face-group identifier, not shown
        MF.cylinder(`${f.id}.outer`, ax, up, fd.Ro), MF.cylinder(`${f.id}.inner`, ax, up, fd.Ri), MF.other(`${f.id}.flank`)); // i18n-ignore: mesh face-group identifier, not shown
      if (fd.Rb > 0) surfs.push(MF.cylinder(`${f.id}.bore`, ax, up, fd.Rb)); // i18n-ignore: mesh face-group identifier, not shown
      flat('start', V.mul(up, -1), ax);
      if (fd.cut) warns.push(t('gear.warn.face_cut'));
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
      } else {
        const loops = [outline(d, nF)];
        if (f.bore > 0) loops.push(circle(f.bore / 2));
        const cs = poly(loops);
        const hand = f.hand === 'left' ? -1 : 1;
        if (f.kind === 'spur') m = place(turn(cs, W, 0));
        else if (f.kind === 'helical') m = place(turn(cs, W, hand * twistOf(d, W, f.helix)));
        else {
          const half = turn(cs, W / 2, twistOf(d, W / 2, f.helix));
          const other = T(T(half.mirror([0, 0, 1])).translate([0, 0, W]));
          m = place(T(M.Manifold.union([half, other])));
        }
        if (f.bore > 0) surfs.push(MF.cylinder(`${f.id}.bore`, ax, up, f.bore / 2)); // i18n-ignore: mesh face-group identifier, not shown
        const oi = outlineInfo(d);
        if (oi.pointed) warns.push(t('gear.warn.pointed', { r: String(+oi.tipR.toFixed(3)) }));
        const lim = 2 / Math.sin(f.pressure * DEG) ** 2;
        if (f.teeth < lim) warns.push(t('gear.warn.undercut', { z: f.teeth, limit: String(+lim.toFixed(1)), a: f.pressure }));
      }
      ends();
      const ring = f.kind === 'ring';
      surfs.push(MF.cylinder(`${f.id}.tip`, ax, up, ring ? d.rp - d.ha * d.m : d.rp + d.ha * d.m), MF.cylinder(`${f.id}.root`, ax, up, ring ? d.rp + d.hf * d.m : d.rp - d.hf * d.m), MF.other(`${f.id}.flank`)); // i18n-ignore: mesh face-group identifier, not shown
    }
    if (m.status() !== 'NoError' || m.isEmpty()) fail(t('gear.err.not_solid'));
    ctx.candidates.set(f.id, cand);
    // every triangle says which named surface it is on (manifold's faceID): ends, tip, root, bore and outer are exact; the rest is the flank
    const gm = m.getMesh(), pos = gm.vertProperties, np = gm.numProp, nt = gm.triVerts.length / 3;
    const size = face ? Math.max(W, f.outer) : Math.max(f.width, 2 * (d.rp + d.hf * d.m) * (f.kind === 'rack' ? f.teeth * Math.PI / 2 : 1)), tol = 1e-5 * size + 1e-7;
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
    return { tools: [{ m: tagged, op, surfs, oid, faceHint: surfs.length }], info: { readout: face ? faceReadout(f) : gearReadout(f, f.mate || 0) }, ...(warns.length ? { warning: warns.join(' ') } : {}) };
  };
}
