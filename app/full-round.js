/* SPDX-License-Identifier: Apache-2.0 */
/**
 * full-round.js: a Full round for the mesh kernel (0.15 MW.891; DOM-free).
 *
 * MW.1372 (0.16) adds flat neighbours that lean (a cylinder, or a cone when the width narrows) and the flat rim of a tube
 * (half a torus): slantRound() and rimRound() below.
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
 *     square to it. Refused in words: a neighbour that is curved (other than a tube's walls), an inside face (a slot floor),
 *     a strip that ends against a face that would cut the round, a strip that runs to a point, a face under 0.1 mm wide.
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
  const notes = new Set();
  let piece = 0;
  const env = { B, t, fail, ctx, MF, tools, radii, surfs, notes, say, pt, P, I, edgesOf, other, faceByName, pickedNames, nextName: () => `${f.id}.blend:${piece++}` };   // i18n-ignore: a face name (identifier)
  for (const { k, name } of picked) {
    if (done.has(name)) continue;
    const F = faceByName.get(name);
    if (rimRound(env, k, name, F)) { done.add(name); continue; }   // MW.1372: the rim of a tube
    // 1. the two long neighbours
    const len = new Map();
    for (const { e } of edgesOf(name)) { const o = other(e, name); if (o !== name) len.set(o, (len.get(o) || 0) + (e.len ?? V.len(V.sub(e.b, e.a)))); }
    const ranked = [...len.entries()].sort((a, b) => b[1] - a[1]);
    if (ranked.length < 2) fail(t('model.fillet.full_neighbours', { face: name }));
    const [g1, g2] = [faceByName.get(ranked[0][0]), faceByName.get(ranked[1][0])];
    if (g1.type !== 'plane' || g2.type !== 'plane') fail(t('model.fillet.full_curved', { face: name, other: g1.type !== 'plane' ? g1.name : g2.name }));
    const dotn = V.dot(g1.n, g2.n);
    if (dotn > -1 + 1e-6) { slantRound(env, k, name, F, g1, g2); done.add(name); continue; }   // MW.1372: neighbours that lean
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
  return { tools, radii, ...(notes.size ? { warning: [...notes].join(' ') } : {}) };
}

/* ── MW.1372: neighbours that are not parallel, and the rim of a tube ─────────────────────────────────────────────── */

/** Solve a small square linear system (Gauss with pivoting); null when it has no single answer. */
function solveLin(rows, rhs) {
  const n = rhs.length, a = rows.map((r, i) => [...r, rhs[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) < 1e-12) return null;
    [a[c], a[p]] = [a[p], a[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const q = a[r][c] / a[c][c];
      for (let j = c; j <= n; j++) a[r][j] -= q * a[c][j];
    }
  }
  return a.map((r, i) => r[n] / r[i]);
}

/** The corners of a face's triangles. */
function faceTris(env, name) {
  const { B, I, pt } = env, out = [];
  for (let ti = 0; ti < I.length / 3; ti++) {
    const fi = B.triFace[ti];
    if (fi >= 0 && B.faces[fi].name === name) out.push([pt(I[ti * 3]), pt(I[ti * 3 + 1]), pt(I[ti * 3 + 2])]);
  }
  return out;
}

/** Is p (on the face's plane) on one of these triangles? */
function onTris(tris, p, tol) {
  for (const [a, b, c] of tris) {
    const n = V.cross(V.sub(b, a), V.sub(c, a)), l = V.len(n);
    if (l < 1e-12) continue;
    const u = V.mul(n, 1 / l);
    if (Math.abs(V.dot(V.sub(p, a), u)) > tol) continue;
    if ([[a, b], [b, c], [c, a]].every(([x, y]) => V.dot(V.cross(V.sub(y, x), V.sub(p, x)), u) >= -tol * V.len(V.sub(y, x)))) return true;
  }
  return false;
}

/** A closed tool from its vertices and triangles, wound outward. */
function toolOf(env, verts, tris) {
  let vol = 0;
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => verts.slice(tris[i + k] * 3, tris[i + k] * 3 + 3));
    vol += V.dot(a, V.cross(b, c));
  }
  if (vol < 0) for (let i = 0; i < tris.length; i += 3) { const x = tris[i + 1]; tris[i + 1] = tris[i + 2]; tris[i + 2] = x; }
  const { ctx } = env;
  env.tools.push({ m: ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp: 3, vertProperties: new Float32Array(verts), triVerts: new Uint32Array(tris) }))), op: 'cut' });
}

/** A counter-clockwise 2D outline and its triangles. */
function capOf(env, prof) {
  let area = 0;
  for (let i = 0; i < prof.length; i++) { const a = prof[i], b = prof[(i + 1) % prof.length]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) prof.reverse();
  return env.ctx.M.triangulate([prof]);
}

/**
 * Two flat neighbours that are not parallel. Three planes (A, the face, B) have one round that touches all of them from
 * the material side: a cylinder when A and B cross the face in parallel lines, else a cone with its tip where the three
 * planes meet. The tool is the region between the round and the three planes, ruled from one end face to the other.
 */
function slantRound(env, k, name, F, A, Bf) {
  const { t, fail, say, faceByName, edgesOf, other, pickedNames, notes } = env;
  if (F.type !== 'plane') fail(t('model.fillet.full_flat', { face: name }));
  const faces = [A, F, Bf], m = faces.map((g) => V.mul(g.n, -1)), mp = faces.map((g, i) => V.dot(m[i], g.o));
  for (const i of [0, 2]) if (V.dot(m[i], F.at) - mp[i] <= 1e-7) fail(t('model.fillet.full_inside', { face: name }));
  const cr = V.cross(m[0], m[2]);
  if (V.len(cr) < 1e-7) {
    fail(t('model.fillet.full_parallel', { face: name, a: A.name, b: Bf.name, deg: say(180 - Math.acos(Math.max(-1, Math.min(1, V.dot(A.n, Bf.n)))) * 180 / Math.PI) }));
  }
  const none = () => fail(t('model.fillet.full_no_circle', { face: name, a: A.name, b: Bf.name }));
  let cone = null, origin, u, r = 0;
  if (Math.abs(V.dot(m[1], V.norm(cr))) < 1e-6) {   // even width: a cylinder
    u = V.norm(cr);
    const x = solveLin([...m.map((n) => [...n, -1]), [...u, 0]], [...mp, V.dot(u, F.at)]);
    if (!x || x[3] <= 1e-9) none();
    origin = x.slice(0, 3); r = x[3];
  } else {   // narrowing: a cone, n·u = sin(half angle) for all three
    const w = solveLin(m, [1, 1, 1]), tip = solveLin(m, mp);
    if (!w || !tip) none();
    const sin = 1 / V.len(w);
    if (!(sin > 1e-7 && sin < 1 - 1e-7)) none();
    u = V.norm(w); origin = tip;
    cone = { sin, tan: sin / Math.sqrt(1 - sin * sin) };
    if (V.dot(V.sub(F.at, origin), u) <= 0) none();
  }
  const hOf = (p) => V.dot(V.sub(p, origin), u);
  const e1 = V.norm(V.cross(Math.abs(u[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], u)), e2 = V.cross(u, e1);
  // the radial direction (2D, in the plane across u) to each contact
  const e = m.map((n) => {
    const d = cone ? V.norm(V.sub(V.mul(u, cone.sin), n)) : V.mul(n, -1);
    return [V.dot(d, e1), V.dot(d, e2)];
  });
  const h0 = cone ? hOf(F.at) : 0, rho = cone ? h0 * cone.tan : r;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const phi = e.map(([x, y]) => Math.atan2(y, x));
  const turn1 = wrap(phi[1] - phi[0]), turn2 = wrap(phi[2] - phi[1]);
  if (!(turn1 * turn2 > 0)) none();
  // a point of the section at height h: y is in the plane across u (at h0 for a cone)
  const Q3 = (y) => V.add(V.mul(e1, y[0]), V.mul(e2, y[1]));
  const at = (h, y) => (cone ? V.add(origin, V.mul(V.add(V.mul(u, h0), Q3(y)), h / h0)) : V.add(origin, V.add(Q3(y), V.mul(u, h))));
  const radius = (h) => (cone ? h * cone.tan : r);
  // the face's own extent along the axis
  const hs = faceTris(env, name).flat().map(hOf);
  const hmin = Math.min(...hs), hmax = Math.max(...hs);
  if (cone && radius(hmin) < FULL_ROUND_MIN / 2) fail(t('model.fillet.full_point', { face: name, min: say(FULL_ROUND_MIN) }));
  if (!cone && 2 * r < FULL_ROUND_MIN) fail(t('model.fillet.full_thin', { face: name, w: say(2 * r), min: say(FULL_ROUND_MIN) }));
  const eps = Math.max(0.02 * radius(hmin), 1e-3);
  // the two ends
  const ends = [null, null];
  for (const { e: edge } of edgesOf(name)) {
    const o = other(edge, name);
    if (o === name || o === A.name || o === Bf.name) continue;
    const g = faceByName.get(o), side = hOf(edge.at) < (hmin + hmax) / 2 ? 0 : 1;
    let plane;
    if (g.type === 'plane') {
      if (pickedNames.has(o)) {   // the next picked round: both end on the shared edge
        plane = { n: V.norm(V.sub(g.n, F.n)), p: edge.at, ext: 0 };
        notes.add(t('model.fillet.full_meet', { face: name < o ? name : o, other: name < o ? o : name }));
      } else {
        const convex = V.dot(V.sub(F.at, g.o), g.n) < 0;   // the part ends there; else a wall stands there
        plane = { n: g.n, p: g.o, ext: convex ? eps : 0 };
      }
    } else {
      const w = g.axis ? V.sub(edge.at, g.axis.o) : null;
      const nr = w ? V.norm(V.sub(w, V.mul(g.axis.d, V.dot(w, g.axis.d)))) : null;
      if (g.type !== 'cylinder' || Math.abs(V.dot(nr, F.n)) < 0.999) fail(t('model.fillet.full_end_curved', { face: name, other: o }));
      plane = { n: V.mul(u, side ? 1 : -1), p: edge.at, ext: 0 };
      notes.add(t('model.fillet.full_stop', { face: name, other: o }));
    }
    const had = ends[side];
    if (had && !(V.dot(had.n, plane.n) > 1 - 1e-6 && Math.abs(V.dot(had.n, V.sub(plane.p, had.p))) < 1e-5)) fail(t('model.fillet.full_ends', { face: name }));
    ends[side] = plane;
  }
  if (!ends[0] || !ends[1]) fail(t('model.fillet.full_ends', { face: name }));
  /** Where the line of the section point y meets an end plane (as h). */
  const meet = (pl, y, ext) => {
    const dir = cone ? V.add(V.mul(u, h0), Q3(y)) : u, from = cone ? origin : V.add(origin, Q3(y));
    const den = V.dot(pl.n, dir);
    if (Math.abs(den) < 0.05 * V.len(dir)) fail(t('model.fillet.full_ends', { face: name }));
    const s = (V.dot(pl.n, V.sub(pl.p, from)) + ext) / den;
    if (cone && s <= 0) fail(t('model.fillet.full_point', { face: name, min: say(FULL_ROUND_MIN) }));
    return cone ? s * h0 : s;
  };
  // the neighbours must reach the contact lines
  const lines = [0, 2].map((i) => {
    const y = [e[i][0] * rho, e[i][1] * rho];
    return { i, y, a: meet(ends[0], y, 0), b: meet(ends[1], y, 0) };
  });
  for (const { i, y, a, b } of lines) {
    const tris = faceTris(env, faces[i].name);
    for (const q of [0.02, 0.5, 0.98]) {
      const h = a + (b - a) * q;
      if (!onTris(tris, at(h, y), 1e-3)) {
        const half = Math.acos(Math.max(-1, Math.min(1, e[i][0] * e[1][0] + e[i][1] * e[1][1]))) / 2;
        fail(t('model.fillet.full_short', { face: name, other: faces[i].name, need: say(radius(Math.max(a, b)) * Math.tan(half)) }));
      }
    }
  }
  // the section: the arc A → face → B, then out past the three planes
  const res = Math.max(16, env.ctx.part.resolution || 64);
  const prof = [];
  for (const [p0, turn] of [[phi[0], turn1], [phi[1], turn2]]) {
    const N = Math.max(4, Math.ceil(res * Math.abs(turn) / (2 * Math.PI)));
    for (let q = prof.length ? 1 : 0; q <= N; q++) { const a = p0 + turn * q / N; prof.push([rho * Math.cos(a), rho * Math.sin(a)]); }
  }
  const out = cone ? Math.max(0.02 * rho, 1e-3) : eps;
  const off = (i) => [e[i][0] * (rho + out), e[i][1] * (rho + out)];
  const corner = (i, j) => { const q = (rho + out) / (1 + e[i][0] * e[j][0] + e[i][1] * e[j][1]); return [(e[i][0] + e[j][0]) * q, (e[i][1] + e[j][1]) * q]; };
  prof.push(off(2), corner(2, 1), corner(1, 0), off(0));
  const cap = capOf(env, prof), n = prof.length;
  const verts = [], tris = [];
  const hi = [];
  for (const y of prof) {
    const a = meet(ends[0], y, ends[0].ext), b = meet(ends[1], y, ends[1].ext);
    if (!(b - a > 1e-6)) fail(t('model.fillet.full_ends', { face: name }));
    verts.push(...at(a, y)); hi.push(at(b, y));
  }
  for (const p of hi) verts.push(...p);
  for (let j = 0; j < n; j++) { const j2 = (j + 1) % n; tris.push(j, j2, n + j2, j, n + j2, n + j); }
  for (const [x, y, z] of cap) tris.push(x, z, y, n + x, n + y, n + z);
  toolOf(env, verts, tris);
  const nm = env.nextName();
  env.surfs.push(cone ? env.MF.cone(nm, origin, u, cone.tan) : env.MF.cylinder(nm, origin, u, r));
  if (!cone) env.radii.push({ k, r });
  else {
    const mid = (h) => radius((meet(ends[h], lines[0].y, 0) + meet(ends[h], lines[1].y, 0)) / 2);
    env.radii.push({ k, r: mid(0), r2: mid(1) });
  }
}

/**
 * A flat ring between the inner and outer wall of a tube (two cylinders on one axis, across the face): half a torus, the
 * tube radius half the wall. The tool follows the walls' own facets; a ring that is only part of the way round ends on the
 * flat faces at its ends. false: this face is no rim (the caller goes on).
 */
function rimRound(env, k, name, F) {
  const { B, t, fail, say, faceByName, edgesOf, other } = env;
  const near = [...new Set(edgesOf(name).map(({ e }) => other(e, name)))].filter((o) => o !== name).map((o) => faceByName.get(o));
  const cyls = near.filter((g) => g.type === 'cylinder');
  if (cyls.length < 2) return false;
  const a0 = cyls[0].axis, coax = (g) => Math.abs(V.dot(g.axis.d, a0.d)) > 1 - 1e-6 && V.len(V.cross(V.sub(g.axis.o, a0.o), a0.d)) < 1e-4;
  const walls = cyls.filter(coax);
  const radiiOf = [...new Set(walls.map((g) => Math.round(g.r * 1e5) / 1e5))].sort((a, b) => a - b);
  if (radiiOf.length !== 2) return false;
  if (F.type !== 'plane' || Math.abs(V.dot(F.n, a0.d)) < 1 - 1e-6) fail(t('model.fillet.full_rim_flat', { face: name }));
  const curved = near.find((g) => !walls.includes(g) && g.type !== 'plane');
  if (curved) fail(t('model.fillet.full_curved', { face: name, other: curved.name }));
  const [Ri, Ro] = radiiOf, r = (Ro - Ri) / 2, Rc = (Ro + Ri) / 2;
  if (2 * r < FULL_ROUND_MIN) fail(t('model.fillet.full_thin', { face: name, w: say(2 * r), min: say(FULL_ROUND_MIN) }));
  const ax = F.n, O = V.add(a0.o, V.mul(ax, V.dot(V.sub(F.o, a0.o), ax)));
  const e1 = V.norm(V.cross(Math.abs(ax[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], ax)), e2 = V.cross(ax, e1);
  const outerNames = new Set(walls.filter((g) => Math.abs(g.r - Ro) < 1e-4).map((g) => g.name));
  const innerNames = new Set(walls.filter((g) => Math.abs(g.r - Ri) < 1e-4).map((g) => g.name));
  const ang = (p) => { const d = V.sub(p, O); return Math.atan2(V.dot(d, e2), V.dot(d, e1)); };
  const rad = (p) => { const d = V.sub(p, O); return Math.hypot(V.dot(d, e1), V.dot(d, e2)); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // material on the right side of each wall, and the walls as deep as the round
  for (const [names, out] of [[outerNames, 1], [innerNames, -1]]) {
    let deep = 0, side = 0;
    for (const nm of names) {
      for (const [a, b, c] of faceTris(env, nm)) {
        const n = V.cross(V.sub(b, a), V.sub(c, a)), mid = V.mul(V.add(V.add(a, b), c), 1 / 3), d = V.sub(mid, O);
        side += V.dot(n, V.sub(d, V.mul(ax, V.dot(d, ax))));
        for (const p of [a, b, c]) deep = Math.max(deep, -V.dot(V.sub(p, O), ax));
      }
    }
    if (side * out <= 0) fail(t('model.fillet.full_inside', { face: name }));
    if (deep < r - 1e-4) fail(t('model.fillet.full_short', { face: name, other: [...names][0], need: say(r) }));
  }
  // the boundary with each wall, as the mesh has it: chords [from, to] counter-clockwise
  const chords = (names) => {
    const out = [];
    for (let s = 0; s < B.segEdge.length; s++) {
      const ed = B.edges[B.segEdge[s]];
      if (!ed.faces.includes(name) || !names.has(other(ed, name))) continue;
      const o = s * 6, p = [B.edgeSegs[o], B.edgeSegs[o + 1], B.edgeSegs[o + 2]], q = [B.edgeSegs[o + 3], B.edgeSegs[o + 4], B.edgeSegs[o + 5]];
      let a = ang(p), d = wrap(ang(q) - a), from = p, to = q;
      if (d < 0) { a = ang(q); d = -d; from = q; to = p; }
      if (d > 1e-9) out.push({ a, d, from, to });
    }
    return out;
  };
  const oc = chords(outerNames), ic = chords(innerNames);
  if (!oc.length || !ic.length) fail(t('model.fillet.full_ends', { face: name }));
  const TAU = 2 * Math.PI, pos = (a) => ((a % TAU) + TAU) % TAU;
  /** The radius of the faceted wall in the direction th. */
  const wallAt = (list, th) => {
    let best = null, score = Infinity;
    for (const c of list) {
      const rel = wrap(th - (c.a + c.d / 2)), miss = Math.max(0, Math.abs(rel) - c.d / 2);
      if (miss < score) { score = miss; best = c; }
    }
    const P0 = [V.dot(V.sub(best.from, O), e1), V.dot(V.sub(best.from, O), e2)], P1 = [V.dot(V.sub(best.to, O), e1), V.dot(V.sub(best.to, O), e2)];
    const nx = P1[1] - P0[1], ny = P0[0] - P1[0], den = nx * Math.cos(th) + ny * Math.sin(th);
    return Math.abs(den) > 1e-12 ? (nx * P0[0] + ny * P0[1]) / den : rad(best.from);
  };
  // arcs of the ring: chords that share a point are one piece
  const arcs = [];
  const sorted = [...oc].sort((x, y) => pos(x.a) - pos(y.a));
  const total = sorted.reduce((s, c) => s + c.d, 0), closed = total > TAU - 1e-3;
  if (!closed) {
    const touches = (x, y) => V.len(V.sub(x.to, y.from)) < 1e-4;
    for (const first of sorted.filter((c) => !sorted.some((o) => o !== c && touches(o, c)))) {
      const list = [first];
      for (let cur = first; ;) { const nx = sorted.find((o) => touches(cur, o) && !list.includes(o)); if (!nx) break; list.push(nx); cur = nx; }
      arcs.push(list);
    }
    if (!arcs.length) fail(t('model.fillet.full_ends', { face: name }));
  }
  const endFaces = near.filter((g) => !walls.includes(g));
  const eps = Math.max(0.02 * r, 1e-3);
  // the section (radius, height above the face): the half circle from the inner wall to the outer, then out past both
  const res = Math.max(16, env.ctx.part.resolution || 64), N = Math.max(8, 2 * Math.round(res / 4));
  const prof = [];
  for (let q = 0; q <= N; q++) { const a = Math.PI * q / N; prof.push([Rc - r * Math.cos(a), -r + r * Math.sin(a)]); }
  prof.push([Ro + eps, -r], [Ro + eps, eps], [Ri - eps, eps], [Ri - eps, -r]);
  const cap = capOf(env, prof), n = prof.length;
  const point = (th, [rr, z]) => {
    const wi = wallAt(ic, th), wo = wallAt(oc, th), q = wi + (rr - Ri) / (Ro - Ri) * (wo - wi);
    return V.add(O, V.add(V.add(V.mul(e1, q * Math.cos(th)), V.mul(e2, q * Math.sin(th))), V.mul(ax, z)));
  };
  const angles = [...oc, ...ic].flatMap((c) => [c.a, c.a + c.d]);
  const unique = (list) => list.sort((x, y) => x - y).filter((v, i, a) => !i || v - a[i - 1] > 1e-5);
  const build = (stations, ringClosed) => {
    const verts = [], tris = [], m = stations.length;
    for (const st of stations) for (let j = 0; j < n; j++) verts.push(...point(typeof st === 'function' ? st(prof[j]) : st, prof[j]));
    for (let s = 0; s < (ringClosed ? m : m - 1); s++) {
      const s2 = (s + 1) % m;
      for (let j = 0; j < n; j++) { const j2 = (j + 1) % n; tris.push(s * n + j, s * n + j2, s2 * n + j2, s * n + j, s2 * n + j2, s2 * n + j); }
    }
    if (!ringClosed) { const last = (m - 1) * n; for (const [x, y, z] of cap) tris.push(x, z, y, last + x, last + y, last + z); }
    toolOf(env, verts, tris);
  };
  if (closed) {
    let st = unique(angles.map(pos));
    if (st.length > 1 && st[0] + TAU - st[st.length - 1] < 1e-5) st = st.slice(0, -1);
    build(st, true);
  } else {
    for (const list of arcs) {
      const start = list[0].a, span = list.reduce((s, c) => s + c.d, 0), stop = start + span;
      /** The end face through a point of the outer boundary, as a function of the section point giving its angle. */
      const endAt = (p, th0, dir) => {
        const g = endFaces.find((g2) => Math.abs(V.dot(V.sub(p, g2.o), g2.n)) < 1e-4 && Math.abs(V.dot(g2.n, V.add(V.mul(e1, -Math.sin(th0)), V.mul(e2, Math.cos(th0))))) > 0.2);
        if (!g) fail(t('model.fillet.full_ends', { face: name }));
        const convex = V.dot(V.sub(F.at, g.o), g.n) < 0 || V.dot(g.n, V.add(V.mul(e1, -Math.sin(th0)), V.mul(e2, Math.cos(th0)))) * dir > 0;
        const ext = convex ? eps : 0;
        return (y) => {
          let th = th0;
          for (let it = 0; it < 30; it++) {
            const f0 = V.dot(V.sub(point(th, y), g.o), g.n) - ext, f1 = V.dot(V.sub(point(th + 1e-6, y), g.o), g.n) - ext;
            const step = f0 * 1e-6 / (f1 - f0);
            if (!Number.isFinite(step)) break;
            th -= step;
            if (Math.abs(step) < 1e-11) break;
          }
          return th;
        };
      };
      const lo = endAt(list[0].from, start, -1), hi = endAt(list[list.length - 1].to, stop, 1);
      const a = Math.max(...prof.map(lo)), b = Math.min(...prof.map((y) => { let th = hi(y); while (th < a - Math.PI) th += TAU; return th; }));
      const mids = unique(angles.map((v) => start + wrap(v - start - span / 2) + span / 2)).filter((v) => v > a + 1e-4 && v < b - 1e-4);
      build([lo, ...mids, hi], false);
    }
  }
  env.surfs.push(env.MF.torus(env.nextName(), V.sub(O, V.mul(ax, r)), ax, Rc, r));
  env.radii.push({ k, r });
  return true;
}
