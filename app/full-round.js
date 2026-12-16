/* SPDX-License-Identifier: Apache-2.0 */
/**
 * full-round.js: a Full round for the mesh kernel (0.15 MW.891; DOM-free).
 *
 * A face between two parallel flat faces (a rib's top, the edge strip of a plate) is replaced by one half round whose
 * radius is half the distance between those two faces. The two rounds are not built apart (nothing would be left of the
 * face between them): one tool per run of the strip is swept along the strip's outline, its section the region between the
 * outline and the half circle, and taken from the part, so both rounds are one surface.
 *
 *   fullRoundTools(f, ctx, { B, findFace, fail, t, MF }) → { tools, radii: [{ k, r }], warning? }
 *     f.full = [FaceRef]; B = the named body (kernel.js bodyFaces). The faces named, the strips that run on from them
 *     tangentially (flat faces into the arcs of rounded corners) and any other picked face that meets them make a strip;
 *     a strip that closes on itself is a ring (corners between flat runs are mitred), an open one ends against flat faces
 *     square to it. Refused in words: neighbours not parallel (the angle is named), a neighbour that is curved, an inside
 *     face (a slot floor), a strip that ends against a face that would cut the round, a face under 0.1 mm wide.
 */
import * as V from './vec.js';

export const FULL_ROUND_MIN = 0.1;   // mm: the narrowest face a full round takes (a radius of 0.05)

const key = (p) => p.map((v) => Math.round(v * 1e4)).join(',');
const same = (a, b, tol = 1e-4) => V.len(V.sub(a, b)) <= tol * Math.max(1, V.len(a));

export function fullRoundTools(f, ctx, { B, findFace, fail, t, MF }) {
  if (!f.full.length) fail(t('model.fillet.full_pick'));
  const P = B.mesh.positions, I = B.mesh.indices;
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const faceByName = new Map();
  for (const fc of B.faces) if (!faceByName.has(fc.name)) faceByName.set(fc.name, fc);
  const edgesOf = (name) => B.edges.map((e, i) => ({ e, i })).filter(({ e }) => e.faces.includes(name));
  const other = (e, name) => (e.faces[0] === name ? e.faces[1] : e.faces[0]);
  const say = (v) => String(Math.round(v * 100) / 100);
  const picked = f.full.map((ref, k) => {
    const i = findFace(B.faces, ref);
    if (i < 0) fail(t('model.fillet.full_gone', { n: k + 1 }));
    return { k, name: B.faces[i].name };
  });
  const pickedNames = new Set(picked.map((p) => p.name));
  const done = new Set(), tools = [], radii = [], surfs = ctx.edgeSurfs || (ctx.edgeSurfs = []);
  let piece = 0;
  for (const { k, name } of picked) {
    if (done.has(name)) continue;
    const F = faceByName.get(name);
    // 1. the two long neighbours
    const len = new Map();
    for (const { e } of edgesOf(name)) { const o = other(e, name); if (o !== name) len.set(o, (len.get(o) || 0) + (e.len ?? V.len(V.sub(e.b, e.a)))); }
    const ranked = [...len.entries()].sort((a, b) => b[1] - a[1]);
    if (ranked.length < 2) fail(t('model.fillet.full_neighbours', { face: name }));
    const [g1, g2] = [faceByName.get(ranked[0][0]), faceByName.get(ranked[1][0])];
    if (g1.type !== 'plane' || g2.type !== 'plane') fail(t('model.fillet.full_curved', { face: name, other: g1.type !== 'plane' ? g1.name : g2.name }));
    const dotn = V.dot(g1.n, g2.n);
    if (dotn > -1 + 1e-6) {
      const deg = Math.acos(Math.max(-1, Math.min(1, -dotn))) * 180 / Math.PI;
      fail(t('model.fillet.full_parallel', { face: name, a: g1.name, b: g2.name, deg: say(deg) }));
    }
    let P1 = g1, P2 = g2;
    const a = V.norm(P1.n);
    let z1 = V.dot(a, P1.o), z2 = V.dot(a, P2.o);
    if (z1 < z2) { [P1, P2] = [P2, P1]; [z1, z2] = [z2, z1]; }
    const ax = V.dot(a, P1.n) > 0 ? a : V.mul(a, -1);   // +axis points out of P1
    z1 = V.dot(ax, P1.o); z2 = V.dot(ax, P2.o);
    if (z1 < z2) { [P1, P2] = [P2, P1]; [z1, z2] = [z2, z1]; }
    const R = (z1 - z2) / 2, zm = (z1 + z2) / 2;
    // an inside face (a slot floor) lies in front of its neighbours, a round one behind
    if (V.dot(V.sub(F.at, P1.o), P1.n) > 1e-6 * Math.max(1, R) || V.dot(V.sub(F.at, P2.o), P2.n) > 1e-6 * Math.max(1, R)) fail(t('model.fillet.full_inside', { face: name }));
    if (2 * R < FULL_ROUND_MIN) fail(t('model.fillet.full_thin', { face: name, w: say(2 * R), min: say(FULL_ROUND_MIN) }));
    // 2. the strip: this face, what runs on from it tangentially, other picked faces that meet it
    const strip = new Set([name]), todo = [name];
    const touches = (nm) => { const o = new Set(edgesOf(nm).map(({ e }) => other(e, nm))); return o.has(P1.name) && o.has(P2.name); };
    const normalAt = (fc, p) => {
      if (fc.type === 'plane') return fc.n;
      if (fc.type !== 'cylinder') return null;
      const w = V.sub(p, fc.axis.o);
      return V.norm(V.sub(w, V.mul(fc.axis.d, V.dot(w, fc.axis.d))));
    };
    while (todo.length) {
      const nm = todo.pop(), fc = faceByName.get(nm);
      for (const { e } of edgesOf(nm)) {
        const o = other(e, nm);
        if (o === P1.name || o === P2.name || strip.has(o)) continue;
        const gc = faceByName.get(o);
        if (!gc || !touches(o)) continue;
        const n1 = normalAt(fc, e.at), n2 = normalAt(gc, e.at);
        const tangent = n1 && n2 && Math.abs(V.dot(n1, n2)) > 0.999 && Math.abs(V.dot(n1, ax)) < 1e-6;
        if (tangent || pickedNames.has(o)) { strip.add(o); todo.push(o); }
      }
    }
    for (const nm of strip) done.add(nm);
    // 3. the outline: the edges between the strip and the upper neighbour, as the mesh has them, in order
    const rows = [], segOf = [];
    B.edges.forEach((e, i) => { if (e.faces.includes(P1.name) && strip.has(other(e, P1.name))) rows.push(i); });
    const rows2 = B.edges.filter((e) => e.faces.includes(P2.name) && strip.has(other(e, P2.name)));
    const total = (arr) => arr.reduce((s, e) => s + (e.len ?? V.len(V.sub(e.b, e.a))), 0);
    if (!rows.length || Math.abs(total(rows.map((i) => B.edges[i])) - total(rows2)) > 1e-3 * Math.max(1, total(rows2))) fail(t('model.fillet.full_ends', { face: name }));
    const rowSet = new Set(rows);
    const segs = [];
    for (let s = 0; s < B.segEdge.length; s++) {
      if (!rowSet.has(B.segEdge[s])) continue;
      const o = s * 6;
      segs.push({ p: [B.edgeSegs[o], B.edgeSegs[o + 1], B.edgeSegs[o + 2]], q: [B.edgeSegs[o + 3], B.edgeSegs[o + 4], B.edgeSegs[o + 5]], edge: B.segEdge[s] });
    }
    void segOf;
    const at = new Map();
    segs.forEach((s, i) => { for (const p of [s.p, s.q]) { const kk = key(p); if (!at.has(kk)) at.set(kk, []); at.get(kk).push(i); } });
    const used = new Array(segs.length).fill(false), chains = [];
    const startOrder = [...segs.keys()].sort((x, y) => (at.get(key(segs[x].p)).length === 1 ? 0 : 1) - (at.get(key(segs[y].p)).length === 1 ? 0 : 1));
    for (const s0 of startOrder) {
      if (used[s0]) continue;
      // begin at a free end if there is one (an open chain), else anywhere (a ring)
      let first = s0, pts = [], es = [];
      let cur = segs[first], p = cur.p;
      if (at.get(key(cur.p)).length !== 1 && at.get(key(cur.q)).length === 1) { p = cur.q; }
      const list = [{ i: first, from: p }];
      used[first] = true;
      let end = same(p, cur.p) ? cur.q : cur.p;
      for (;;) {
        const nx = (at.get(key(end)) || []).find((j) => !used[j]);
        if (nx === undefined) break;
        used[nx] = true;
        list.push({ i: nx, from: end });
        end = same(end, segs[nx].p) ? segs[nx].q : segs[nx].p;
      }
      const closed = same(end, list[0].from);
      for (const { i, from } of list) { pts.push(from); es.push(segs[i].edge); }
      if (!closed) pts.push(end);
      chains.push({ pts, es, closed });
    }
    if (!chains.length) fail(t('model.fillet.full_ends', { face: name }));
    const resolution = Math.max(8, ctx.part.resolution || 64);
    for (const ch of chains) {
      const n = ch.pts.length, segN = ch.closed ? n : n - 1;
      if (n < 2) continue;
      const tan = [];
      for (let i = 0; i < segN; i++) tan.push(V.norm(V.sub(ch.pts[(i + 1) % n], ch.pts[i])));
      // which side is out: the outward normal of the strip's own triangles nearest the first segment
      const mid0 = V.mul(V.add(ch.pts[0], ch.pts[1 % n]), 0.5);
      let best = Infinity, outward = null;
      for (let ti = 0; ti < I.length / 3; ti++) {
        const fi = B.triFace[ti];
        if (fi < 0 || !strip.has(B.faces[fi].name)) continue;
        const A = pt(I[ti * 3]), Bp = pt(I[ti * 3 + 1]), C = pt(I[ti * 3 + 2]);
        const d = V.len(V.sub(V.mul(V.add(V.add(A, Bp), C), 1 / 3), mid0));
        if (d < best) { best = d; outward = V.norm(V.cross(V.sub(Bp, A), V.sub(C, A))); }
      }
      let sign = 1;
      const left0 = V.cross(ax, tan[0]);
      if (outward && V.dot(left0, outward) < 0) sign = -1;
      const nrm = tan.map((tt) => V.mul(V.norm(V.cross(ax, tt)), sign));
      // the mitre vector at each point: out along it by u moves the outline out by u
      const mit = [];
      for (let i = 0; i < n; i++) {
        if (!ch.closed && (i === 0 || i === n - 1)) { mit.push(nrm[i === 0 ? 0 : n - 2]); continue; }
        const nA = nrm[(i - 1 + segN) % segN], nB = nrm[i % segN], c = 1 + V.dot(nA, nB);
        if (c < 1e-3) fail(t('model.fillet.full_corner', { face: name }));
        mit.push(V.mul(V.add(nA, nB), 1 / c));
      }
      // a strip that is too narrow for the round (a corner tighter than the radius) turns inside out
      for (let i = 0; i < segN; i++) {
        const j = (i + 1) % n;
        const pa = V.sub(ch.pts[i], V.mul(mit[i], R)), pb = V.sub(ch.pts[j], V.mul(mit[j], R));
        if (V.dot(V.sub(pb, pa), tan[i]) < 1e-6 * Math.max(1, R)) fail(t('model.fillet.full_corner_small', { face: name, r: say(R) }));
      }
      // the ends of an open strip: flat faces square to it, so the round ends cleanly against them
      const eps = Math.max(0.02 * R, 1e-3);
      const pts = ch.pts.map((p) => [...p]);
      if (!ch.closed) {
        for (const [pe, dirOut] of [[ch.pts[0], V.mul(tan[0], -1)], [ch.pts[n - 1], tan[segN - 1]]]) {
          let bad = null;
          for (const { e } of B.edges.map((e) => ({ e }))) {
            if (!e.faces.some((x) => strip.has(x)) || e.faces.includes(P1.name) || e.faces.includes(P2.name)) continue;
            if (!(same(e.a, pe) || same(e.b, pe))) continue;
            const g = faceByName.get(e.faces.find((x) => !strip.has(x)));
            if (!g) continue;
            if (g.type !== 'plane' || Math.abs(V.dot(g.n, dirOut)) < 1 - 1e-3) bad = g;
          }
          if (bad) fail(t('model.fillet.full_end_angle', { face: name, other: bad.name }));
        }
        pts[0] = V.add(pts[0], V.mul(tan[0], -eps));
        pts[n - 1] = V.add(pts[n - 1], V.mul(tan[segN - 1], eps));
      }
      // the section in (u inward from the outline, z along the axis): the region between the outline and the half circle
      const N = Math.max(8, 2 * Math.round(resolution / 4));
      const prof = [[-eps, z2 - eps], [R, z2 - eps]];
      for (let q = 0; q <= N; q++) { const th = -Math.PI / 2 + Math.PI * q / N; prof.push([R - R * Math.cos(th), zm + R * Math.sin(th)]); }
      prof.push([R, z1 + eps], [-eps, z1 + eps]);
      let area = 0;
      for (let i = 0; i < prof.length; i++) { const A = prof[i], Bp = prof[(i + 1) % prof.length]; area += A[0] * Bp[1] - Bp[0] * A[1]; }
      if (area < 0) prof.reverse();
      const m = prof.length;
      const verts = [], tris = [];
      for (let i = 0; i < n; i++) for (const [u, z] of prof) verts.push(...V.add(V.sub(pts[i], V.mul(mit[i], u)), V.mul(ax, z - z1)));
      for (let s = 0; s < segN; s++) {
        const s2 = (s + 1) % n;
        for (let j = 0; j < m; j++) { const j2 = (j + 1) % m; tris.push(s * m + j, s * m + j2, s2 * m + j2, s * m + j, s2 * m + j2, s2 * m + j); }
      }
      if (!ch.closed) {
        const tri = ctx.M.triangulate([prof]);
        const last = (n - 1) * m;
        for (const [x, y, z] of tri) { tris.push(x, z, y); tris.push(last + x, last + y, last + z); }
      }
      let vol = 0;
      for (let i = 0; i < tris.length; i += 3) {
        const A = verts.slice(tris[i] * 3, tris[i] * 3 + 3), Bp = verts.slice(tris[i + 1] * 3, tris[i + 1] * 3 + 3), C = verts.slice(tris[i + 2] * 3, tris[i + 2] * 3 + 3);
        vol += V.dot(A, V.cross(Bp, C));
      }
      if (vol < 0) for (let i = 0; i < tris.length; i += 3) { const x = tris[i + 1]; tris[i + 1] = tris[i + 2]; tris[i + 2] = x; }
      const solid = ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp: 3, vertProperties: new Float32Array(verts), triVerts: new Uint32Array(tris) })));
      tools.push({ m: solid, op: 'cut' });
      // the faces the round makes: a cylinder along each straight run, a torus over each arc
      const crown = V.mul(ax, zm - z1);
      for (let i = 0; i < segN; ) {
        const e = B.edges[ch.es[i]];
        let j = i + 1;
        while (j < segN && ch.es[j] === ch.es[i]) j++;
        const nm = `${f.id}.blend:${piece++}`;   // i18n-ignore: a face name (identifier)
        if (e.type === 'circle' && e.circ) {
          const c = V.add(e.circ.c, V.mul(ax, zm - V.dot(ax, e.circ.c)));
          const inward = V.dot(V.sub(e.circ.c, ch.pts[i]), nrm[i]) < 0;
          surfs.push(MF.torus(nm, c, ax, inward ? e.circ.r - R : e.circ.r + R, R));
        } else if (e.type === 'line') {
          surfs.push(MF.cylinder(nm, V.add(V.sub(ch.pts[i], V.mul(nrm[i], R)), crown), tan[i], R));
        }
        i = j;
      }
    }
    radii.push({ k, r: R });
  }
  return { tools, radii };
}
