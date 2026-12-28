/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the reasons are keys (defeature.why.*) that kernel.js words with t(); no sentence is built here. */
/**
 * defeature.js — 0.13 MW.14: remove features from a solid and heal it (DOM-free; the mesh kernel's Defeature, kernel.js).
 *
 * Input is the body as the mesh kernel has it: triangles, and for each triangle its named face (meshfaces.js: type plane /
 * cylinder / cone / sphere / torus with the exact surface; an imported STEP solid keeps its surfaces, so its holes are
 * cylinders here and not facets). Output is a new triangle list that is closed again. Nothing is rebuilt with booleans:
 * the faces to remove are cut out of the triangle list and the gap is closed exactly, so the result has no sliver
 * triangles and the plain faces around it keep their names.
 *
 *   cap    a hole (through, blind, counterbore, countersink, any mix of round walls and their floors), a boss or a pocket:
 *          the faces of the feature are removed and the loop where they met the flat face around them is filled flat.
 *          The loop must lie in the plane of the face(s) around it. The cap triangles join that face (its run and face id).
 *   corner (picked faces only, 0.16 MW.1329) a rib between a floor and a wall: the rim lies on two flat faces that meet, and
 *          each part of it is filled flat in its own face's plane.
 *   blend  a fillet (cylinder) or chamfer (flat band) between two flat faces, straight, ending on flat faces: the face is
 *          removed and the two neighbours are extended to meet at the sharp edge; the ends meet the end faces in the corner
 *          of the three planes. Convex and concave alike.
 *
 * What it refuses, each with a reason (a key the caller words): a rim that does not lie on one flat face, a rim that
 * touches itself or holds another loop, a blend whose neighbours or ends are not flat (a fillet running into another
 * fillet, a vertex blend, a rounded end), parallel neighbours, healing that would fold a face, a removal that would take
 * most of the part. The size limit decides which faces count as small when it finds features itself (picked faces ignore it).
 *
 *   defeature(src, opts) → { positions, indices, runOf, fidOf, removed: [{ kind, faces: [name], at }], refused: [{ faces, why, vars }], changed }
 *     src  = { positions, indices, triFace (a face index per triangle, −1 = none), faces (meshfaces.js records), runOf?, fidOf? }
 *     opts = { picks: [face index], find: bool, kinds: { holes, bosses, fillets, chamfers }, limit: mm }
 *            or { grow: [face index] } → { grown: [{ set: [face index] } | { why }] } (nothing is removed)
 *            or { blend: [face index] } → { blends: [{ kind, size, backA, backB, c1, c2, sides, … } | { why }] } (nothing is removed)
 *     feet (in the result) = [{ n: outward normal, tris: [[p, p, p]] }] the flat patches that closed the gaps
 */

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };

/** Intersection point of three planes (n·x = n·o); null when they do not meet in one point. */
function meet3(p, q, r) {
  const a = [p.n, q.n, r.n], b = [dot(p.n, p.o), dot(q.n, q.o), dot(r.n, r.o)];
  const det = dot(a[0], cross(a[1], a[2]));
  if (Math.abs(det) < 1e-6) return null;
  const x = add(add(mul(cross(a[1], a[2]), b[0]), mul(cross(a[2], a[0]), b[1])), mul(cross(a[0], a[1]), b[2]));
  return mul(x, 1 / det);
}

export function defeature(src, opts = {}) {
  const { faces: F0, triFace, indices: I0 } = src;
  const picks = opts.picks || [], kinds = opts.kinds || {}, L = Math.max(0, Number(opts.limit) || 0);
  const nv = src.positions.length / 3, nt = I0.length / 3;
  const P = Float64Array.from(src.positions);
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const setPt = (i, p) => { P[i * 3] = p[0]; P[i * 3 + 1] = p[1]; P[i * 3 + 2] = p[2]; };
  // ---------------------------------------------------------------- working triangle list (original triangles, then added ones)
  const tv = Array.from(I0), run = Array.from(src.runOf || new Uint32Array(nt)), fid = Array.from(src.fidOf || new Uint32Array(nt)), alive = new Uint8Array(nt).fill(1);
  const faceOf = Array.from(triFace);
  const nF = F0.length;
  const faces = F0.concat([{ type: 'other', name: null, name0: '?' }]);   // one more "face" for the triangles with no face: never removable
  for (let t = 0; t < nt; t++) if (faceOf[t] < 0) faceOf[t] = nF;
  const vt = Array.from({ length: nv }, () => []);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) vt[tv[t * 3 + k]].push(t);
  let aliveArr = alive;
  const killTri = (t) => { aliveArr[t] = 0; };
  const addTri = (a, b, c, r, f, face) => { const t = tv.length / 3; tv.push(a, b, c); run.push(r); fid.push(f); faceOf.push(face); if (t >= aliveArr.length) { const n = new Uint8Array(Math.max(t + 1, aliveArr.length * 2)); n.set(aliveArr); aliveArr = n; } aliveArr[t] = 1; for (const v of [a, b, c]) vt[v].push(t); return t; };
  const NK = nv + 1;
  const dirKey = (a, b) => a * NK + b;
  const dirEdge = new Map();   // a→b → triangle (original triangles; kept up to date for the ones this module edits)
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) dirEdge.set(dirKey(tv[t * 3 + k], tv[t * 3 + (k + 1) % 3]), t);

  // ---------------------------------------------------------------- bounding box and tolerances
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); }
  const diag = Math.max(1e-9, len(sub(hi, lo)));
  const tol = 5e-6 * diag + 1e-6;
  const lineTol = 5e-5 * diag + 1e-5;

  // ---------------------------------------------------------------- faces: triangles, adjacency, sizes
  const faceTris = Array.from({ length: nF + 1 }, () => []);
  for (let t = 0; t < nt; t++) faceTris[faceOf[t]].push(t);
  const adj = Array.from({ length: nF + 1 }, () => new Set());
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const t2 = dirEdge.get(dirKey(tv[t * 3 + (k + 1) % 3], tv[t * 3 + k]));
    if (t2 !== undefined && faceOf[t2] !== faceOf[t]) adj[faceOf[t]].add(faceOf[t2]);
  }
  const faceVerts = (fi) => { const s = new Set(); for (const t of faceTris[fi]) for (let k = 0; k < 3; k++) s.add(tv[t * 3 + k]); return [...s]; };
  const radialOf = (fi, v) => { const f = faces[fi], ax = f.axis; const d = sub(pt(v), ax.o); return len(sub(d, mul(ax.d, dot(d, ax.d)))); };
  const spanCache = new Map();
  /** angle covered about a cylinder's axis (radians): a whole hole 2π, a fillet well under π */
  const span = (fi) => {
    if (spanCache.has(fi)) return spanCache.get(fi);
    const f = faces[fi], ax = f.axis;
    const u = unit(cross(ax.d, Math.abs(ax.d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), w = cross(ax.d, u);
    const ang = faceVerts(fi).map((v) => { const d = sub(pt(v), ax.o); return Math.atan2(dot(d, w), dot(d, u)); }).sort((a, b) => a - b);
    let gap = ang.length ? ang[0] + 2 * Math.PI - ang[ang.length - 1] : 2 * Math.PI;
    for (let i = 1; i < ang.length; i++) gap = Math.max(gap, ang[i] - ang[i - 1]);
    const s = 2 * Math.PI - gap;
    spanCache.set(fi, s);
    return s;
  };
  const BLEND_SPAN = 175 * Math.PI / 180;
  const isBlendCyl = (fi) => faces[fi].type === 'cylinder' && span(fi) < BLEND_SPAN;
  /** the narrowest width of a flat face (its smaller dimension), by turning a bounding rectangle 5° at a time */
  const minWidth = (fi) => {
    const f = faces[fi], n = f.n || [0, 0, 1];
    const u = unit(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), w = cross(n, u);
    const pts = faceVerts(fi).map((v) => [dot(pt(v), u), dot(pt(v), w)]);
    let best = Infinity;
    for (let a = 0; a < 18; a++) {
      const c = Math.cos(a * Math.PI / 36), s = Math.sin(a * Math.PI / 36);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of pts) { const x = p[0] * c + p[1] * s, y = -p[0] * s + p[1] * c; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      best = Math.min(best, x1 - x0, y1 - y0);
    }
    return best;
  };
  const sizeCache = new Map();
  /** the face's size against the limit: a hole's diameter, a fillet's radius, a flat face's narrow width; Infinity = never small */
  const sizeOf = (fi) => {
    if (sizeCache.has(fi)) return sizeCache.get(fi);
    const f = faces[fi];
    let s = Infinity;
    if (fi === nF || !f.name) s = Infinity;
    else if (f.type === 'plane' && f.n) s = minWidth(fi);
    else if (f.type === 'cylinder') s = isBlendCyl(fi) ? f.r : 2 * f.r;
    else if (f.type === 'cone') s = 2 * Math.max(...faceVerts(fi).map((v) => radialOf(fi, v)));
    else if (f.type === 'sphere' && f.surf) s = 2 * f.surf.r;
    else if (f.type === 'torus' && f.surf) s = 2 * (f.surf.R + f.surf.r);
    sizeCache.set(fi, s);
    return s;
  };

  // ---------------------------------------------------------------- an island = a set of faces; its rim and a plan to remove it
  const removable = (fi) => fi < nF && !!faces[fi].name && ['plane', 'cylinder', 'cone', 'sphere', 'torus'].includes(faces[fi].type);
  const namesOf = (set) => [...set].map((fi) => faces[fi].name || '?');
  const meanAt = (set) => { let a = 0, c = [0, 0, 0]; for (const fi of set) { const r = faces[fi]; const w = r.area || 1; a += w; c = add(c, mul(r.at || [0, 0, 0], w)); } return a ? mul(c, 1 / a).map((x) => +x.toFixed(6)) : [0, 0, 0]; };

  /** boundary loops of a face set: [{ verts: [v…] in the island's winding, nbr: [triangle across each edge] }] or { why } */
  function loopsOf(set) {
    const out = new Map();
    for (const fi of set) for (const t of faceTris[fi]) for (let k = 0; k < 3; k++) {
      const a = tv[t * 3 + k], b = tv[t * 3 + (k + 1) % 3], t2 = dirEdge.get(dirKey(b, a));
      if (t2 === undefined) return { why: 'rim_open' };
      if (set.has(faceOf[t2])) continue;
      if (!out.has(a)) out.set(a, []);
      out.get(a).push({ a, b, nbr: t2 });
    }
    const loops = [];
    const used = new Set();
    for (const list of out.values()) for (const e0 of list) {
      if (used.has(e0)) continue;
      const verts = [], nbr = [];
      let e = e0;
      for (let guard = 0; guard < 1e6; guard++) {
        used.add(e); verts.push(e.a); nbr.push(e.nbr);
        const nx = out.get(e.b);
        if (!nx || nx.length !== 1) return { why: 'rim_pinch' };
        e = nx[0];
        if (e === e0) break;
        if (used.has(e)) return { why: 'rim_pinch' };
      }
      loops.push({ verts, nbr });
    }
    return { loops };
  }
  const newell = (verts) => { let n = [0, 0, 0]; for (let i = 0; i < verts.length; i++) n = add(n, cross(pt(verts[i]), pt(verts[(i + 1) % verts.length]))); return n; };

  /** ear-clipping of a flat loop: [[i, j, k]] (indices into verts), in the loop's winding */
  function earClip(verts, m) {
    const n = verts.length;
    const uAx = unit(cross(m, Math.abs(m[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), vAx = cross(m, uAx);
    const p2 = verts.map((v) => { const p = pt(v); return [dot(p, uAx), dot(p, vAx)]; });
    const cr = (a, b, c) => (p2[b][0] - p2[a][0]) * (p2[c][1] - p2[a][1]) - (p2[b][1] - p2[a][1]) * (p2[c][0] - p2[a][0]);
    const inside = (a, b, c, q) => cr(a, b, q) >= -1e-12 && cr(b, c, q) >= -1e-12 && cr(c, a, q) >= -1e-12;
    let ring = verts.map((_, i) => i);
    const tris = [];
    let sc = 0;
    while (ring.length > 3 && sc++ < n * n + 10) {
      let best = -1, bestScore = -Infinity;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[(i + ring.length - 1) % ring.length], b = ring[i], c = ring[(i + 1) % ring.length];
        const area = cr(a, b, c);
        if (area <= 1e-14) continue;
        let ok = true;
        for (const q of ring) if (q !== a && q !== b && q !== c && inside(a, b, c, q) && !(Math.abs(cr(a, b, q)) < 1e-14 && Math.abs(cr(b, c, q)) < 1e-14)) { ok = false; break; }
        if (!ok) continue;
        // prefer the fattest ear (best shortest-side to longest-side), so a round rim is not left as thin fans
        const ls = [Math.hypot(p2[a][0] - p2[b][0], p2[a][1] - p2[b][1]), Math.hypot(p2[b][0] - p2[c][0], p2[b][1] - p2[c][1]), Math.hypot(p2[c][0] - p2[a][0], p2[c][1] - p2[a][1])];
        const score = area / Math.max(1e-30, Math.max(...ls) ** 2);
        if (score > bestScore) { bestScore = score; best = i; }
      }
      if (best < 0) {   // stuck (collinear points): clip the flattest corner
        let flat = Infinity;
        for (let i = 0; i < ring.length; i++) { const a = ring[(i + ring.length - 1) % ring.length], b = ring[i], c = ring[(i + 1) % ring.length]; const ar = Math.abs(cr(a, b, c)); if (ar < flat) { flat = ar; best = i; } }
      }
      const a = ring[(best + ring.length - 1) % ring.length], b = ring[best], c = ring[(best + 1) % ring.length];
      tris.push([a, b, c]);
      ring = ring.filter((_, i) => i !== best);
    }
    if (ring.length === 3) tris.push([ring[0], ring[1], ring[2]]);
    return tris;
  }
  /** point-in-polygon of a loop's vertex in another coplanar loop (the loops are nested then) */
  function nestedLoops(a, b, m) {
    const uAx = unit(cross(m, Math.abs(m[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), vAx = cross(m, uAx);
    const to2 = (v) => [dot(pt(v), uAx), dot(pt(v), vAx)];
    const poly = b.verts.map(to2);
    const q = to2(a.verts[0]);
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i][1] > q[1]) !== (poly[j][1] > q[1]) && q[0] < (poly[j][0] - poly[i][0]) * (q[1] - poly[i][1]) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c;
    return c;
  }
  const triVol = (a, b, c) => dot(a, cross(b, c)) / 6;
  const volOfTris = (list) => { let v = 0; for (const t of list) v += triVol(pt(tv[t * 3]), pt(tv[t * 3 + 1]), pt(tv[t * 3 + 2])); return v; };
  let totalVol = 0;
  for (let t = 0; t < nt; t++) totalVol += triVol(pt(tv[t * 3]), pt(tv[t * 3 + 1]), pt(tv[t * 3 + 2]));
  totalVol = Math.abs(totalVol);

  // ---------------------------------------------------------------- plan: cap (a hole, boss or pocket)
  function planCap(set, corners = false) {
    const lp = loopsOf(set);
    if (lp.why) return { why: lp.why };
    if (!lp.loops.length) return { why: 'rim_open' };
    const caps = [];
    for (const loop of lp.loops) {
      if (loop.verts.length < 3) return { why: 'rim_open' };
      const flat = flatCap(loop);
      if (flat.cap) { caps.push(flat.cap); continue; }
      const two = corners ? cornerCaps(loop) : null;
      if (!two) return { why: flat.why };
      caps.push(...two);
    }
    function flatCap(loop) {
      const m = newell(loop.verts), ml = len(m);
      if (!(ml > 1e-12)) return { why: 'rim_open' };
      const mh = mul(m, 1 / ml), p0 = pt(loop.verts[0]);
      if (loop.verts.some((v) => Math.abs(dot(sub(pt(v), p0), mh)) > tol * 4)) return { why: 'rim_flat' };
      // every face across the rim is flat, in the loop's plane
      let same = null;
      for (const t2 of loop.nbr) {
        const g = faces[faceOf[t2]];
        if (g.type !== 'plane' || !g.n || Math.abs(Math.abs(dot(g.n, mh)) - 1) > 1e-4 || Math.abs(dot(sub(p0, g.o), g.n)) > tol * 4) return { why: 'rim_flat' };
        if (same === null) same = t2;
      }
      if (dot(faces[faceOf[same]].n, mh) < 0) return { why: 'rim_flat' };
      return { cap: { loop, m: mh, nbr: same } };
    }
    for (let i = 0; i < caps.length; i++) for (let j = i + 1; j < caps.length; j++) {
      if (Math.abs(dot(caps[i].m, caps[j].m)) > 1 - 1e-6 && Math.abs(dot(sub(pt(caps[i].loop.verts[0]), pt(caps[j].loop.verts[0])), caps[i].m)) <= tol * 4
        && (nestedLoops(caps[i].loop, caps[j].loop, caps[i].m) || nestedLoops(caps[j].loop, caps[i].loop, caps[i].m))) return { why: 'rim_nested' };
    }
    const tris = [];
    const setTris = [];
    for (const fi of set) setTris.push(...faceTris[fi]);
    for (const c of caps) for (const [a, b, d] of earClip(c.loop.verts, c.m)) tris.push([c.loop.verts[a], c.loop.verts[b], c.loop.verts[d], run[c.nbr], fid[c.nbr], faceOf[c.nbr]]);
    let dv = 0;
    for (const x of tris) dv += triVol(pt(x[0]), pt(x[1]), pt(x[2]));
    dv -= volOfTris(setTris);
    if (Math.abs(dv) > 0.4 * totalVol) return { why: 'too_much' };
    // which side the feature is on: its faces behind the cap plane (inside the part) = a recess, in front = a boss
    let sgn = 0;
    for (const c of caps) { const p0 = pt(c.loop.verts[0]); for (const fi of set) sgn += Math.sign(dot(sub(faces[fi].at || p0, p0), c.m)) * (faces[fi].area || 1); }
    const round = [...set].some((fi) => ['cylinder', 'cone', 'sphere'].includes(faces[fi].type));
    const feet = caps.map((c) => ({ n: c.m, tris: earClip(c.loop.verts, c.m).map((x) => x.map((i) => pt(c.loop.verts[i]))) }));   // 0.16 MW.1329: where the feature stands
    return { kind: sgn <= 0 ? (round ? 'hole' : 'pocket') : 'boss', remove: setTris, tris, dv, feet };
  }

  // ---------------------------------------------------------------- plan: corner (a picked rib: its rim lies on two flat faces that meet)
  /** One loop split at the two places where it passes from one plane to the other → [{ verts, m, nbr }] or null. */
  function cornerCaps(loop) {
    const n = loop.verts.length, planes = [], of = [];
    for (const t2 of loop.nbr) {
      const g = faces[faceOf[t2]];
      if (g.type !== 'plane' || !g.n) return null;
      let i = planes.findIndex((q) => dot(q.n, g.n) > 1 - 1e-6 && Math.abs(dot(sub(g.o, q.o), q.n)) <= tol * 4);
      if (i < 0) { if (planes.length === 2) return null; i = planes.length; planes.push({ n: g.n, o: g.o, nbr: t2 }); }
      of.push(i);
    }
    if (planes.length !== 2 || len(cross(planes[0].n, planes[1].n)) < 0.05) return null;
    const starts = of.map((_, i) => i).filter((i) => of[i] !== of[(i + n - 1) % n]);
    if (starts.length !== 2) return null;
    const out = [];
    for (let k = 0; k < 2; k++) {
      const a = starts[k], b = starts[1 - k], q = planes[of[a]];
      const verts = [];
      for (let i = a; ; i = (i + 1) % n) { verts.push(loop.verts[i]); if (i === b) break; }
      if (verts.length < 3 || verts.some((v) => Math.abs(dot(sub(pt(v), q.o), q.n)) > tol * 4)) return null;
      const m = newell(verts), ml = len(m);
      if (!(ml > 1e-12) || dot(q.n, m) <= 0) return null;
      out.push({ loop: { verts }, m: mul(m, 1 / ml), nbr: q.nbr });
    }
    return out;
  }

  // ---------------------------------------------------------------- plan: blend (a fillet or chamfer between two flat faces)
  function planBlend(fi) {
    const F = faces[fi];
    const lp = loopsOf(new Set([fi]));
    if (lp.why) return { why: lp.why };
    if (lp.loops.length !== 1) return { why: 'blend_shape' };
    const { verts, nbr } = lp.loops[0];
    const n = verts.length;
    // runs of edges with one neighbouring face
    const gOf = nbr.map((t2) => faceOf[t2]);
    let s0 = 0;
    while (s0 < n && gOf[s0] === gOf[(s0 + n - 1) % n]) s0++;
    if (s0 === n) return { why: 'blend_shape' };
    const groups = [];
    for (let i = 0; i < n; i++) {
      const e = (s0 + i) % n;
      if (!groups.length || groups[groups.length - 1].face !== gOf[e]) groups.push({ face: gOf[e], edges: [] });
      groups[groups.length - 1].edges.push(e);
    }
    if (groups.length !== 4) return { why: 'blend_shape' };
    // vertices of a group: the start of each edge, then the end of the last
    for (const g of groups) { g.verts = g.edges.map((e) => verts[e]); g.verts.push(verts[(g.edges[g.edges.length - 1] + 1) % n]); }
    const straight = (g) => {
      const a = pt(g.verts[0]), b = pt(g.verts[g.verts.length - 1]), d = unit(sub(b, a));
      g.len = len(sub(b, a)); g.dir = d;
      return g.len > tol && g.verts.every((v) => len(cross(sub(pt(v), a), d)) <= lineTol);
    };
    const st = groups.map(straight);
    const par = (i, j) => len(cross(groups[i].dir, groups[j].dir)) < 1e-3;
    const axisOk = (i) => F.type !== 'cylinder' || Math.abs(dot(groups[i].dir, F.axis.d)) > 0.999;
    const pairs = [[0, 2], [1, 3]].filter(([i, j]) => st[i] && st[j] && par(i, j) && axisOk(i) && axisOk(j));
    if (!pairs.length) return { why: 'blend_shape' };
    pairs.sort((p, q) => Math.min(groups[q[0]].len, groups[q[1]].len) - Math.min(groups[p[0]].len, groups[p[1]].len));
    const [ia, ib] = pairs[0], ie1 = (ia + 1) % 4, ie2 = (ia + 3) % 4;
    const A = groups[ia], B = groups[ib], E1 = groups[ie1], E2 = groups[ie2];
    const fa = faces[A.face], fb = faces[B.face], fe1 = faces[E1.face], fe2 = faces[E2.face];
    if (![fa, fb, fe1, fe2].every((g) => g.type === 'plane' && g.n && g.name)) return { why: [fa, fb].every((g) => g.type === 'plane') ? 'blend_end' : 'blend_neighbors' };
    if (A.face === B.face) return { why: 'blend_neighbors' };
    if (len(cross(fa.n, fb.n)) < 0.05) return { why: 'blend_parallel' };
    const c1 = meet3(fa, fb, fe1), c2 = meet3(fa, fb, fe2);
    if (!c1 || !c2 || len(sub(c1, c2)) < tol * 10) return { why: 'blend_end' };
    const ld = unit(sub(c2, c1));
    // the vertices: both ends collapse to their corner; the two sides slide onto the sharp edge
    const onLine = (v) => add(c1, mul(ld, dot(sub(pt(v), c1), ld)));
    const e1set = new Set(E1.verts), e2set = new Set(E2.verts);
    if ([...e1set].some((v) => e2set.has(v))) return { why: 'blend_end' };
    const slide = [];
    for (const g of [A, B]) for (const v of g.verts) if (!e1set.has(v) && !e2set.has(v)) slide.push(v);
    const width = F.area / Math.max(1e-30, (A.len + B.len) / 2);
    const setTris = faceTris[fi].slice();
    return { kind: F.type === 'plane' ? 'chamfer' : 'fillet', size: F.type === 'plane' ? width : F.r, remove: setTris, blend: { A, B, E1, E2, c1, c2, ld, onLine, slide, e1: [...e1set], e2: [...e2set] } };
  }

  // ---------------------------------------------------------------- apply
  const removedOut = [], refusedOut = [], feetOut = [];
  const touched = new Set();   // faces already used by a plan
  function applyCap(plan) {
    for (const t of plan.remove) killTri(t);
    for (const x of plan.tris) addTri(...x);
  }
  function applyBlend(plan) {
    const { A, B, E1, E2, c1, c2, ld, onLine, slide, e1, e2 } = plan.blend;
    const before = new Map();   // triangle → its normal before (to find a fold)
    const incident = new Set();
    for (const v of [...slide, ...e1, ...e2]) for (const t of vt[v]) if (aliveArr[t] && !plan.remove.includes(t)) incident.add(t);
    const normalOf = (t) => cross(sub(pt(tv[t * 3 + 1]), pt(tv[t * 3])), sub(pt(tv[t * 3 + 2]), pt(tv[t * 3])));
    for (const t of incident) before.set(t, normalOf(t));
    const volBefore = volOfTris([...incident, ...plan.remove]);
    for (const t of plan.remove) killTri(t);
    // corner vertices: one id per end
    const remap = new Map();
    const k1 = e1[0], k2 = e2[0];
    for (const v of e1) remap.set(v, k1);
    for (const v of e2) remap.set(v, k2);
    setPt(k1, c1); setPt(k2, c2);
    // the two sides share the edge: equal places are one vertex
    const moved = slide.map((v) => ({ v, p: onLine(v), s: dot(sub(onLine(v), c1), ld) }));
    moved.sort((a, b) => a.s - b.s);
    const places = [];
    for (const m of moved) {
      const hit = places.find((q) => Math.abs(q.s - m.s) <= tol * 4);
      if (hit) { remap.set(m.v, hit.v); } else { places.push(m); setPt(m.v, m.p); }
    }
    // the end faces: the arc (or end edge) that the blend leaves on each is replaced by the corner, and the triangles round it are made again
    // from their outline (collapsing the arc's points onto the corner folds the long thin triangles a hole-rich face has)
    for (const [chain, k, ef] of [[e1, k1, E1.face], [e2, k2, E2.face]]) {
      const T = new Set();
      for (const v of chain) for (const t of vt[v]) if (aliveArr[t] && faceOf[t] === ef) T.add(t);
      if (!T.size) continue;
      const out = new Map();
      for (const t of T) for (let q = 0; q < 3; q++) {
        const x = tv[t * 3 + q], y = tv[t * 3 + (q + 1) % 3], t2 = dirEdge.get(dirKey(y, x));
        if (t2 !== undefined && T.has(t2) && aliveArr[t2]) continue;
        if (out.has(x)) { out.set(x, null); continue; }
        out.set(x, y);
      }
      if ([...out.values()].some((y) => y === null)) continue;
      const loop = [];
      let x0 = out.keys().next().value, x = x0;
      for (let g = 0; g <= out.size; g++) { loop.push(x); x = out.get(x); if (x === undefined) break; if (x === x0) break; }
      if (x !== x0 || loop.length !== out.size) continue;
      const inLoop = new Set(loop);
      let interior = false;
      for (const t of T) for (let q = 0; q < 3; q++) if (!inLoop.has(tv[t * 3 + q])) interior = true;
      if (interior) continue;
      const poly = [];
      for (const v of loop) { const m = remap.get(v) ?? v; if (!poly.length || poly[poly.length - 1] !== m) poly.push(m); }
      while (poly.length > 1 && poly[0] === poly[poly.length - 1]) poly.pop();
      if (poly.length < 3 || new Set(poly).size !== poly.length) continue;
      const m = newell(poly);
      if (!(dot(m, faces[ef].n) > 1e-12 * len(m))) continue;
      const first = [...T][0], r1 = run[first], f1 = fid[first];
      for (const t of T) killTri(t);
      for (const [i, j, l] of earClip(poly, m)) addTri(poly[i], poly[j], poly[l], r1, f1, ef);
    }
    const rewrite = [];
    for (const t of incident) {
      if (!aliveArr[t]) continue;
      let changed = false;
      for (let k = 0; k < 3; k++) { const v = tv[t * 3 + k], r = remap.get(v); if (r !== undefined && r !== v) { tv[t * 3 + k] = r; changed = true; } }
      if (changed) rewrite.push(t);
    }
    for (const t of incident) {
      if (!aliveArr[t]) continue;
      const a = tv[t * 3], b = tv[t * 3 + 1], c = tv[t * 3 + 2];
      if (a === b || b === c || a === c) { killTri(t); continue; }
      for (let k = 0; k < 3; k++) vt[tv[t * 3 + k]].push(t);
    }
    // directed edges changed: rebuild them for the triangles around the moved places
    const around = new Set();
    for (const v of [...places.map((p) => p.v), k1, k2]) for (const t of vt[v]) if (aliveArr[t]) around.add(t);
    for (const t of around) for (let k = 0; k < 3; k++) dirEdge.set(dirKey(tv[t * 3 + k], tv[t * 3 + (k + 1) % 3]), t);
    // T-junctions: a place on the sharp edge that one side has and the other side's edge runs past
    const line = [k1, ...places.map((p) => p.v), k2];   // ordered along the edge
    const sOf = new Map(line.map((v) => [v, dot(sub(pt(v), c1), ld)]));
    const sideEdges = (g) => {
      const vs = [...new Set(g.verts.map((v) => remap.get(v) ?? v))];
      const out = [];
      for (let i = 0; i + 1 < vs.length; i++) out.push([vs[i], vs[i + 1]]);
      return out;
    };
    for (const g of [A, B]) {
      for (const [p, q] of sideEdges(g)) {
        const lo2 = Math.min(sOf.get(p) ?? 0, sOf.get(q) ?? 0), hi2 = Math.max(sOf.get(p) ?? 0, sOf.get(q) ?? 0);
        const inner = line.filter((v) => v !== p && v !== q && sOf.get(v) > lo2 + tol * 2 && sOf.get(v) < hi2 - tol * 2);
        if (!inner.length) continue;
        // the triangle that holds this edge, in either direction (A's side runs one way, B's the other)
        let t = dirEdge.get(dirKey(p, q)), fwd = true;
        if (t === undefined || !aliveArr[t]) { t = dirEdge.get(dirKey(q, p)); fwd = false; }
        if (t === undefined || !aliveArr[t]) continue;
        const [a, b] = fwd ? [p, q] : [q, p];
        const ord = inner.slice().sort((x, y) => (sOf.get(x) - sOf.get(y)) * (sOf.get(b) > sOf.get(a) ? 1 : -1));
        let third = null;
        for (let k = 0; k < 3; k++) { const v = tv[t * 3 + k]; if (v !== a && v !== b) third = v; }
        const seq = [a, ...ord, b];
        const r = run[t], f = fid[t], fc = faceOf[t];
        killTri(t);
        // keep the winding of t: it holds a→b, so the pieces hold a→w1, w1→w2 … in the same order
        for (let k = 0; k + 1 < seq.length; k++) { const nt2 = addTri(seq[k], seq[k + 1], third, r, f, fc); dirEdge.set(dirKey(seq[k], seq[k + 1]), nt2); dirEdge.set(dirKey(seq[k + 1], third), nt2); dirEdge.set(dirKey(third, seq[k]), nt2); }
      }
    }
    // no face may fold over, and the part must not change by much
    for (const [t, n0] of before) {
      if (!aliveArr[t]) continue;
      const n1 = normalOf(t);
      if (dot(n0, n1) < 0) return { why: 'blend_fold' };
    }
    const after = [];
    for (let t = 0; t < tv.length / 3; t++) if (aliveArr[t] && (before.has(t) || t >= nt)) after.push(t);
    const dv = volOfTris(after) - volBefore;
    if (Math.abs(dv) > 0.4 * totalVol) return { why: 'too_much' };
    plan.dv = dv;
    return null;
  }

  // ---------------------------------------------------------------- what to remove: picks, then what is found by size
  const planOf = (set, fromPick) => {
    let p = planCap(set, fromPick);
    if (!p.kind && set.size === 1) {
      const fi = [...set][0];
      if ((faces[fi].type === 'cylinder' && isBlendCyl(fi)) || faces[fi].type === 'plane') { const b = planBlend(fi); if (b.kind || !p.why || p.why === 'rim_flat') p = b.kind ? b : (b.why && faces[fi].type === 'cylinder' ? b : p); }
    }
    return p;
  };
  const record = (set, plan, ok) => {
    if (ok) removedOut.push({ kind: plan.kind, faces: namesOf(set), at: meanAt(set), ...(plan.size !== undefined ? { size: +plan.size.toFixed(6) } : {}) });
    else refusedOut.push({ faces: namesOf(set), at: meanAt(set), why: plan.why });
  };
  // 0.16 MW.1329: the whole feature one face belongs to: that face alone, else the smallest joined group of faces no larger than
  // some size that Defeature can remove (the same sizes and the same plans as the search below)
  const growOne = (fi) => {
    if (!(fi >= 0 && fi < nF) || !removable(fi)) return { why: 'not_removable' };
    const first = planOf(new Set([fi]), true);
    if (first.kind && (!first.blend || faces[fi].type === 'cylinder')) return { set: [fi] };
    const s0 = sizeOf(fi), limits = [];
    for (let i = 0; i < nF; i++) if (removable(i) && sizeOf(i) < Infinity && sizeOf(i) >= s0 * (1 - 1e-6)) limits.push(sizeOf(i));
    limits.sort((a, b) => a - b);
    let last = 1;
    for (const lim of limits) {
      const comp = new Set([fi]), st = [fi];
      while (st.length) { const x = st.pop(); for (const y of adj[x]) if (!comp.has(y) && removable(y) && sizeOf(y) <= lim * (1 + 1e-6)) { comp.add(y); st.push(y); } }
      if (comp.size === last) continue;
      last = comp.size;
      if (comp.size > 400) break;
      const p = planOf(comp, true);
      if (p.kind && !p.blend) return { set: [...comp] };
    }
    return first.kind ? { set: [fi] } : { why: first.why };
  };
  if (opts.grow) return { grown: opts.grow.map(growOne) };
  // 0.16 MW.1353: what one face is as a blend, and where its sharp edge would be (nothing is removed): Replace a round asks first
  const probeBlend = (fi) => {
    if (!(fi >= 0 && fi < nF) || !removable(fi) || !(faces[fi].type === 'plane' || isBlendCyl(fi))) return { why: 'blend_shape' };
    const p = planBlend(fi);
    if (!p.kind) return { why: p.why };
    const { A, B, c1, c2, ld } = p.blend;
    const back = (g) => g.verts.reduce((s, v) => s + len(cross(sub(pt(v), c1), ld)), 0) / g.verts.length;
    return { kind: p.kind, size: p.size, backA: back(A), backB: back(B), c1, c2, sides: [faces[A.face].name, faces[B.face].name],
      n: faces[fi].n || null, nA: faces[A.face].n, nB: faces[B.face].n, width: p.kind === 'chamfer' ? p.size : 0, widthA: minWidth(A.face), widthB: minWidth(B.face) };
  };
  if (opts.blend) return { blends: opts.blend.map(probeBlend) };
  // the sets: picked faces in connected groups; found islands (small faces joined by shared edges)
  const sets = [];
  const pickSet = new Set(picks.filter((fi) => fi >= 0 && fi < nF));
  const seen = new Set();
  for (const fi of pickSet) {
    if (seen.has(fi)) continue;
    const comp = new Set([fi]), st = [fi];
    seen.add(fi);
    while (st.length) { const x = st.pop(); for (const y of adj[x]) if (pickSet.has(y) && !seen.has(y)) { seen.add(y); comp.add(y); st.push(y); } }
    sets.push({ set: comp, pick: true });
  }
  if (opts.find && L > 0) {
    const small = [];
    for (let fi = 0; fi < nF; fi++) if (removable(fi) && !pickSet.has(fi) && sizeOf(fi) <= L) small.push(fi);
    const smallSet = new Set(small), done = new Set();
    for (const fi of small) {
      if (done.has(fi)) continue;
      const comp = new Set([fi]), st = [fi];
      done.add(fi);
      if (!isBlendCyl(fi)) while (st.length) { const x = st.pop(); for (const y of adj[x]) if (smallSet.has(y) && !done.has(y) && !isBlendCyl(y)) { done.add(y); comp.add(y); st.push(y); } }
      // a flat face with nothing round near it that is only a wall of the part is not a feature: a lone flat face is a chamfer candidate only
      sets.push({ set: comp, pick: false });
    }
  }
  const planned = [];
  for (const s of sets) {
    if (!s.pick && [...s.set].some((fi) => pickSet.has(fi))) continue;
    if ([...s.set].some((fi) => !removable(fi))) { if (s.pick) record(s.set, { why: 'not_removable' }, false); continue; }
    if (s.set.size > 400) { if (s.pick) record(s.set, { why: 'too_much' }, false); continue; }
    const plan = planOf(s.set, s.pick);
    if (!plan.kind) { if (s.pick || [...s.set].some((fi) => faces[fi].type !== 'plane') ) record(s.set, plan, false); continue; }
    const want = { hole: kinds.holes, pocket: kinds.bosses, boss: kinds.bosses, fillet: kinds.fillets, chamfer: kinds.chamfers }[plan.kind];
    if (!s.pick && !want) continue;
    if (!s.pick && plan.kind === 'chamfer' && !(plan.size <= L)) continue;
    // a lone flat face that is no chamfer is not a feature (it is just small): leave it
    planned.push({ set: s.set, plan });
  }
  // apply, one island at a time (a refusal while healing leaves that island as it was)
  let changed = false;
  for (const { set, plan } of planned) {
    if (plan.blend) {
      const keep = { P: P.slice(), n: tv.length, al: aliveArr.slice(), vtl: vt.map((l) => l.length), tvc: tv.slice(0, tv.length) };
      const bad = applyBlend(plan);
      if (bad) {
        P.set(keep.P); tv.length = keep.n; run.length = fid.length = faceOf.length = keep.n / 3; aliveArr = keep.al;
        for (let i = 0; i < keep.n; i++) tv[i] = keep.tvc[i];
        vt.forEach((l, i) => { l.length = keep.vtl[i]; });
        dirEdge.clear(); for (let t = 0; t < keep.n / 3; t++) for (let k = 0; k < 3; k++) dirEdge.set(dirKey(tv[t * 3 + k], tv[t * 3 + (k + 1) % 3]), t);
        record(set, bad, false);
        continue;
      }
    } else { applyCap(plan); feetOut.push(...plan.feet); }
    changed = true;
    record(set, plan, true);
  }
  // ---------------------------------------------------------------- the new triangle list, vertices not used any more dropped
  const outTris = [];
  const total = tv.length / 3;
  for (let t = 0; t < total; t++) if (aliveArr[t]) outTris.push(t);
  const newId = new Int32Array(nv).fill(-1);
  const pos = [];
  const indices = new Uint32Array(outTris.length * 3);
  outTris.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const v = tv[t * 3 + k];
      if (newId[v] < 0) { newId[v] = pos.length / 3; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
      indices[i * 3 + k] = newId[v];
    }
  });
  return { positions: Float32Array.from(pos), indices, runOf: Uint32Array.from(outTris.map((t) => run[t])), fidOf: Uint32Array.from(outTris.map((t) => fid[t])), removed: removedOut, refused: refusedOut, changed, feet: feetOut };
}
