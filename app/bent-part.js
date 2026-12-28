/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bent-part.js — MW.1467, the Cut check's bent parts: is a body read from a file one sheet of even thickness with bends, where are
 * its bends and flanges, and what is its flat pattern. DOM-free; 64-bit; millimetres. Read from the file's own flat and round
 * faces; no kernel.
 *
 *   bentPartOf(body) → { ok: true, thickness, bends: [{ r (inside), angle (degrees), length }], flanges: n, edges3: [[p, q]…],
 *                        flat(k) → flat }  |  { ok: false, why: 'uneven' | 'faces' | 'empty' }
 *     body = one solid as step/read.js gives it (positions, indices, triFace, surfs).
 *     flat(k = 0.44) → { thickness, k, loops: [path…] (the outline first, then holes and cutouts; the form laser-check.js takes),
 *       bends: [{ a, b (the bend line: the middle of the bend laid flat), angle, r, length, regions: [i, j] }],
 *       flanges: [{ region, bend, length (the straight leg past the bend), at: [x, y], box }], box, at3(x, y) → [x, y, z] }
 *     A bend's strip is angle × (r + k × thickness) wide, the same rule as PartCraft's own flat pattern.
 *   How it reads: the largest flat face and the face a wall behind it start the two sides of the sheet; each side is every face
 *   that runs on from it smoothly. Every face of one side must have its partner on the other one thickness away (parallel flat
 *   faces, or round faces about one axis); every other face must stand square across the sheet. A fold with no inside radius
 *   is not read.
 */
import { toPath } from './plate-outline.js';

export const K_DEFAULT = 0.44;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const NEAR = 2e-3;                                       // mm: vertices this near are one
const PAR = Math.cos(0.5 * Math.PI / 180);
const SMOOTH = Math.cos(3 * Math.PI / 180);

/** Vertex numbers: points within NEAR of each other get one. */
function welder() {
  const cells = new Map(), pts = [];
  return {
    pts,
    id(p) {
      const c = p.map((v) => Math.floor(v / NEAR));
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        for (const n of cells.get((c[0] + i) + ',' + (c[1] + j) + ',' + (c[2] + k)) || []) if (len(sub(pts[n], p)) <= NEAR) return n;
      }
      const key = c.join(','), n = pts.length;
      pts.push(p);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(n);
      return n;
    },
  };
}

/** The faces of the body with their triangles, or null when a face is neither flat nor round. */
function facesOf(body, weld) {
  const P = body.positions, I = body.indices, map = new Map();
  for (let k = 0; k + 2 < I.length; k += 3) {
    const v = [0, 1, 2].map((j) => { const i = I[k + j] * 3; return [P[i], P[i + 1], P[i + 2]]; });
    const c = cross(sub(v[1], v[0]), sub(v[2], v[0])), l = len(c);
    if (!(l > 1e-12)) continue;
    const f = body.triFace ? body.triFace[k / 3] : -1;
    if (!map.has(f)) map.set(f, { s: body.surfs?.[f] || null, tris: [], area: 0, ids: new Set() });
    const face = map.get(f), ids = v.map((p) => weld.id(p));
    face.tris.push({ v, ids, n: mul(c, 1 / l), area: l / 2 });
    face.area += l / 2;
    for (const id of ids) face.ids.add(id);
  }
  const faces = [...map.values()].filter((f) => f.area > 1e-4);       // a sliver of a face tells nothing
  for (const f of faces) {
    if (!f.s || (f.s.type !== 'plane' && f.s.type !== 'cylinder')) return null;
    if (f.s.type === 'plane') {
      f.n = unit(f.tris.reduce((a, t) => add(a, mul(t.n, t.area)), [0, 0, 0]));       // outward, as the triangles run
      f.d = dot(f.n, f.tris[0].v[0]);
    } else {
      f.a = unit(f.s.d); f.o = f.s.o; f.r = f.s.r;
      const t = f.tris.reduce((a, q) => (q.area > a.area ? q : a), f.tris[0]);
      const m = mul(add(add(t.v[0], t.v[1]), t.v[2]), 1 / 3);
      f.inward = dot(t.n, radial(f, m)) < 0;                 // the material is outside the round face
    }
  }
  return faces;
}
/** The unit vector from a round face's axis to the point. */
function radial(f, p) { const d = sub(p, f.o); return unit(sub(d, mul(f.a, dot(d, f.a)))); }
const normalAt = (f, p) => (f.s.type === 'plane' ? f.n : mul(radial(f, p), f.inward ? -1 : 1));
const offSurface = (f, p) => {
  if (f.s.type === 'plane') return Math.abs(dot(f.n, p) - f.d);
  const d = sub(p, f.o);
  return Math.abs(len(sub(d, mul(f.a, dot(d, f.a)))) - f.r);
};

/** Which faces run on smoothly from which: two shared corners and one direction of the surface at them. */
function neighbours(faces) {
  const byId = new Map();
  faces.forEach((f, i) => { for (const id of f.ids) { if (!byId.has(id)) byId.set(id, []); byId.get(id).push(i); } });
  const shared = new Map();
  for (const [id, list] of byId) for (const i of list) for (const j of list) if (i < j) { const k = i + ':' + j; if (!shared.has(k)) shared.set(k, []); shared.get(k).push(id); }
  const smooth = faces.map(() => []), any = faces.map(() => []);
  for (const [k, ids] of shared) {
    if (ids.length < 2) continue;
    const [i, j] = k.split(':').map(Number);
    any[i].push(j); any[j].push(i);
  }
  return { shared, smooth, any };
}

function flood(start, smooth) {
  const seen = new Set(start), todo = [...start];
  while (todo.length) for (const j of smooth[todo.pop()]) if (!seen.has(j)) { seen.add(j); todo.push(j); }
  return seen;
}

/** Does the point (in the plane of face f) lie in one of its triangles? */
function inFace(f, p) {
  return f.tris.some((t) => {
    let s = 0;
    for (let i = 0; i < 3; i++) {
      const c = dot(cross(sub(t.v[(i + 1) % 3], t.v[i]), sub(p, t.v[i])), t.n);
      if (Math.abs(c) < 1e-9) continue;
      if (s && Math.sign(c) !== s) return false;
      s = Math.sign(c);
    }
    return true;
  });
}

/** The wall's thickness seen from the largest flat face: the distance to the face behind it that covers most of it. */
function thicknessFrom(seed, faces) {
  let best = null;
  const probes = seed.tris.map((t) => mul(add(add(t.v[0], t.v[1]), t.v[2]), 1 / 3)).slice(0, 400);
  for (const b of faces) {
    if (b.s.type !== 'plane' || dot(seed.n, b.n) > -PAR) continue;
    const t = seed.d + b.d;
    if (!(t > 0.01)) continue;
    const cover = probes.reduce((n, p) => n + (inFace(b, sub(p, mul(seed.n, t))) ? 1 : 0), 0);
    if (!cover) continue;
    if (!best || cover > best.cover || (cover === best.cover && t < best.t)) best = { t, cover, face: b };
  }
  return best;
}

/** Is face b the other side of face a, one thickness t away? */
function partner(a, b, t, tol) {
  if (a.s.type !== b.s.type) return false;
  if (a.s.type === 'plane') return dot(a.n, b.n) < -PAR && Math.abs(a.d + b.d - t) <= tol;
  if (a.inward === b.inward || Math.abs(dot(a.a, b.a)) < PAR || len(cross(sub(b.o, a.o), a.a)) > 0.02) return false;
  const inner = a.inward ? a : b, outer = a.inward ? b : a;
  return Math.abs(outer.r - inner.r - t) <= tol;
}

/** Faces of one side that lie on one surface, joined: [{ faces: [i…], f (the first), ids }]. */
function groups(side, faces, any, same) {
  const left = new Set(side), out = [];
  while (left.size) {
    const first = left.values().next().value;
    left.delete(first);
    const g = { faces: [first], f: faces[first], ids: new Set(faces[first].ids) };
    for (let k = 0; k < g.faces.length; k++) for (const j of any[g.faces[k]]) if (left.has(j) && same(g.f, faces[j])) { left.delete(j); g.faces.push(j); for (const id of faces[j].ids) g.ids.add(id); }
    out.push(g);
  }
  return out;
}
const samePlane = (a, b) => dot(a.n, b.n) > PAR && Math.abs(a.d - b.d) <= 0.005;
const sameRound = (a, b) => Math.abs(dot(a.a, b.a)) > PAR && len(cross(sub(b.o, a.o), a.a)) <= 0.02 && Math.abs(a.r - b.r) <= 0.005 && a.inward === b.inward;
const sharedCount = (a, b) => { let n = 0; for (const id of a) if (b.has(id)) n++; return n; };

export function bentPartOf(body) {
  if (!body?.positions?.length || !body.indices?.length) return { ok: false, why: 'empty' };
  if (body.kind === 'surface') return { ok: false, why: 'uneven' };
  const weld = welder();
  const faces = facesOf(body, weld);
  if (!faces) return { ok: false, why: 'faces' };
  const { shared, smooth, any } = neighbours(faces);
  for (const [k, ids] of shared) {
    if (ids.length < 2) continue;
    const [i, j] = k.split(':').map(Number);
    if (ids.slice(0, 8).every((id) => Math.abs(dot(normalAt(faces[i], weld.pts[id]), normalAt(faces[j], weld.pts[id]))) > SMOOTH && dot(normalAt(faces[i], weld.pts[id]), normalAt(faces[j], weld.pts[id])) > 0)) { smooth[i].push(j); smooth[j].push(i); }
  }
  const flats = faces.map((f, i) => ({ f, i })).filter((q) => q.f.s.type === 'plane').sort((a, b) => b.f.area - a.f.area);
  if (!flats.length) return { ok: false, why: 'uneven' };
  const found = thicknessFrom(flats[0].f, faces);
  if (!found) return { ok: false, why: 'uneven' };
  const t = found.t, tol = Math.max(1e-4 * t, 5e-4);
  const sideA = flood([flats[0].i], smooth), sideB = flood([faces.indexOf(found.face)], smooth);
  if ([...sideA].some((i) => sideB.has(i))) return { ok: false, why: 'uneven' };
  const lone = (from, to) => [...from].some((i) => ![...to].some((j) => partner(faces[i], faces[j], t, tol)));
  if (lone(sideA, sideB) || lone(sideB, sideA)) return { ok: false, why: 'uneven' };
  // every other face stands across the sheet: its corners on the two sides, its surface square to them
  const skin = [...sideA, ...sideB].map((i) => faces[i]);
  const pairs = [...sideA].flatMap((i) => [...sideB].filter((j) => partner(faces[i], faces[j], t, tol)).map((j) => [faces[i], faces[j]]));
  const walls = faces.map((f, i) => i).filter((i) => !sideA.has(i) && !sideB.has(i));
  const skinIds = new Set(skin.flatMap((f) => [...f.ids]));
  for (const i of walls) {
    const w = faces[i];
    for (const id of w.ids) {
      const p = weld.pts[id];
      // on one of the two sides, or between a face and its partner (a wall may be drawn with corners part way through)
      const on = skinIds.has(id) ? skin.filter((f) => f.ids.has(id)) : pairs.filter(([a, b]) => offSurface(a, p) + offSurface(b, p) <= t + 0.02).flat();
      if (!on.length) return { ok: false, why: 'uneven' };
      if (!on.some((f) => {
        const n = normalAt(f, p);
        // a round hole drilled through a bend after folding leans to the surface there: up to 45 degrees is still a hole
        return w.s.type === 'plane' ? Math.abs(dot(w.n, n)) <= 0.09 : Math.abs(dot(w.a, n)) >= (f.s.type === 'cylinder' ? 0.7 : 0.98);
      })) return { ok: false, why: 'uneven' };
    }
  }

  // ---- the flange regions and the bends of side A
  const regions = groups([...sideA].filter((i) => faces[i].s.type === 'plane'), faces, any, samePlane);
  const rounds = groups([...sideA].filter((i) => faces[i].s.type === 'cylinder'), faces, any, sameRound);
  // round faces about one axis that a cut has parted are one bend
  const bendsA = [];
  for (const g of rounds) {
    const had = bendsA.find((q) => sameRound(q.f, g.f) && regions.filter((r) => sharedCount(r.ids, q.ids) >= 2).some((r) => sharedCount(r.ids, g.ids) >= 2));
    if (had) { had.faces.push(...g.faces); for (const id of g.ids) had.ids.add(id); } else bendsA.push({ ...g });
  }
  const bends = [];
  for (const g of bendsA) {
    const f = g.f, ids = [...g.ids];
    const u = radial(f, weld.pts[ids[0]]), v = cross(f.a, u);
    const angs = ids.map((id) => { const r = radial(f, weld.pts[id]); return Math.atan2(dot(r, v), dot(r, u)); }).sort((a, b) => a - b);
    let gap = angs[0] + 2 * Math.PI - angs[angs.length - 1];
    for (let i = 1; i < angs.length; i++) gap = Math.max(gap, angs[i] - angs[i - 1]);
    const theta = 2 * Math.PI - gap;
    const spans = g.faces.map((i) => { const s = [...faces[i].ids].map((id) => dot(sub(weld.pts[id], f.o), f.a)); return [Math.min(...s), Math.max(...s)]; }).sort((a, b) => a[0] - b[0]);
    let length = 0, end = -Infinity;
    for (const [a, b] of spans) if (b > end) { length += b - Math.max(a, end); end = b; }
    const to = regions.map((r, i) => i).filter((i) => sharedCount(regions[i].ids, g.ids) >= 2);
    bends.push({ g, f, theta, r: f.inward ? f.r : f.r - t, length, s0: spans[0][0], s1: Math.max(...spans.map((s) => s[1])), regions: to });
  }
  if (bends.some((b) => b.r < -1e-6 || b.regions.length > 2)) return { ok: false, why: 'uneven' };

  const edges3 = [], seen = new Set();
  for (const f of faces) {
    const used = new Map();
    for (const tri of f.tris) for (let i = 0; i < 3; i++) { const a = tri.ids[i], b = tri.ids[(i + 1) % 3]; if (used.has(b + ':' + a)) used.delete(b + ':' + a); else used.set(a + ':' + b, [a, b]); }
    for (const [a, b] of used.values()) { const k = Math.min(a, b) + ':' + Math.max(a, b); if (!seen.has(k)) { seen.add(k); edges3.push([weld.pts[a], weld.pts[b]]); } }
  }

  const round6 = (x) => Math.round(x * 1e6) / 1e6;
  return {
    ok: true,
    thickness: round6(t),
    bends: bends.map((b) => ({ r: round6(Math.max(0, b.r)), angle: round6(b.theta * 180 / Math.PI), length: round6(b.length) })),
    flanges: regions.length,
    edges3,
    flat: (k = K_DEFAULT) => unfold({ faces, weld, regions, bends, walls, sideA, t: round6(t), k }),
  };
}

/** The flat pattern of side A: the largest region stays, each neighbour is turned about its bend and set out by the strip. */
function unfold({ faces, weld, regions, bends, walls, t, k }) {
  const pts = weld.pts;
  const area = (g) => g.faces.reduce((a, i) => a + faces[i].area, 0);
  const root = regions.reduce((best, g, i) => (area(g) > area(regions[best]) ? i : best), 0);
  const map = (M, p) => { const d = sub(p, M.o3), x = dot(d, M.e1), y = dot(d, M.e2); return [M.o2[0] + M.f1[0] * x + M.f2[0] * y, M.o2[1] + M.f1[1] * x + M.f2[1] * y]; };
  const lin = (M, v) => [M.f1[0] * dot(v, M.e1) + M.f2[0] * dot(v, M.e2), M.f1[1] * dot(v, M.e1) + M.f2[1] * dot(v, M.e2)];
  const centre = (ids) => mul([...ids].reduce((a, id) => add(a, pts[id]), [0, 0, 0]), 1 / ids.size);
  // the root's own axes, squared to its longest straight edge
  const n0 = regions[root].f.n;
  let e1 = null, longest = 0;
  const side = new Map();                                      // the region's own edges: those one triangle of it has
  for (const i of regions[root].faces) for (const tri of faces[i].tris) for (let j = 0; j < 3; j++) {
    const a = tri.ids[j], b = tri.ids[(j + 1) % 3];
    if (side.has(b + ':' + a)) side.delete(b + ':' + a); else side.set(a + ':' + b, sub(tri.v[(j + 1) % 3], tri.v[j]));
  }
  for (const d of side.values()) if (len(d) > longest + 1e-9) { longest = len(d); e1 = unit(d); }
  if (!e1) e1 = unit(cross(n0, Math.abs(n0[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  e1 = unit(sub(e1, mul(n0, dot(e1, n0))));
  const lead = e1.reduce((m, v, i) => (Math.abs(v) > Math.abs(e1[m]) + 1e-9 ? i : m), 0);
  if (e1[lead] < 0) e1 = mul(e1, -1);
  const M = [];
  M[root] = { o3: centre(regions[root].ids), e1, e2: cross(n0, e1), o2: [0, 0], f1: [1, 0], f2: [0, 1] };
  const laid = bends.map(() => null);
  const queue = [root];
  while (queue.length) {
    const at = queue.shift();
    bends.forEach((b, bi) => {
      if (laid[bi] || !b.regions.includes(at)) return;
      const to = b.regions.find((r) => r !== at);
      const f = b.f, sign = f.inward ? -1 : 1, R = f.r;
      const foot = (region) => add(f.o, mul(regions[region].f.n, sign * R));                 // the tangent line, at axis height 0
      const into = (region) => { const g = regions[region]; const d = sub(centre(g.ids), foot(region)); const m = unit(cross(g.f.n, f.a)); return dot(m, d) >= 0 ? m : mul(m, -1); };
      const L1 = foot(at), w = mul(into(at), -1), P = M[at];
      const BA = b.theta * (Math.max(0, b.r) + k * t);
      const u0 = unit(mul(regions[at].f.n, sign));
      laid[bi] = { P, L1, w, BA, u0 };
      if (to !== undefined && !M[to]) {
        M[to] = { o3: foot(to), e1: f.a, e2: into(to), o2: add2(map(P, L1), scale2(lin(P, w), BA)), f1: lin(P, f.a), f2: lin(P, w) };
        queue.push(to);
      }
    });
  }
  const onBend = (b, l, p, share) => {
    const s = dot(sub(p, l.L1), b.f.a);
    const q = map(l.P, add(l.L1, mul(b.f.a, s))), d = lin(l.P, l.w);
    return [q[0] + d[0] * l.BA * share, q[1] + d[1] * l.BA * share];
  };
  // ---- every triangle of side A in the plane; the edges used once are the outline
  const flatWeld = welder();
  const tris = [];
  const put = (p2) => flatWeld.id([p2[0], p2[1], 0]);
  regions.forEach((g, i) => { if (!M[i]) return; for (const fi of g.faces) for (const tri of faces[fi].tris) tris.push(tri.v.map((p) => put(map(M[i], p)))); });
  bends.forEach((b, bi) => {
    const l = laid[bi];
    if (!l) return;
    for (const fi of b.g.faces) for (const tri of faces[fi].tris) tris.push(tri.v.map((p) => {
      const r = radial(b.f, p);
      const phi = Math.acos(Math.max(-1, Math.min(1, dot(r, l.u0))));
      return put(onBend(b, l, p, phi / b.theta));
    }));
  });
  const fp = flatWeld.pts;
  const edges = new Map();
  const take = (a, b) => {
    if (a === b) return;
    const back = edges.get(b + ':' + a);
    if (back) { if (!--back.n) edges.delete(b + ':' + a); return; }
    const had = edges.get(a + ':' + b);
    if (had) had.n++; else edges.set(a + ':' + b, { a, b, n: 1 });
  };
  for (const [a, b, c] of tris) { take(a, b); take(b, c); take(c, a); }
  // where one face's edge is cut in two by the next face's corner, cut it too, so the two cancel
  const rest = [...edges.values()];
  edges.clear();
  const corners = [...new Set(rest.flatMap((e) => [e.a, e.b]))];
  for (const e of rest) {
    const A = fp[e.a], B = fp[e.b], d = sub(B, A), l2 = dot(d, d);
    const mid = corners.filter((c) => c !== e.a && c !== e.b).map((c) => ({ c, s: dot(sub(fp[c], A), d) / l2 }))
      .filter((q) => q.s > 0 && q.s < 1 && len(sub(fp[q.c], add(A, mul(d, q.s)))) <= NEAR).sort((x, y) => x.s - y.s);
    let from = e.a;
    for (const q of [...mid, { c: e.b }]) { for (let n = 0; n < e.n; n++) take(from, q.c); from = q.c; }
  }
  const next = new Map();
  for (const e of edges.values()) { if (!next.has(e.a)) next.set(e.a, []); next.get(e.a).push(e.b); }
  const raw = [];
  for (const first of [...next.keys()]) {
    while (next.get(first)?.length) {
      const loop = [first];
      let cur = next.get(first).pop();
      while (cur !== undefined && cur !== first && loop.length < 100000) { loop.push(cur); cur = next.get(cur)?.pop(); }
      if (cur === first && loop.length >= 3) raw.push(loop.map((i) => ({ x: fp[i][0], y: fp[i][1] })));
    }
  }
  // ---- round holes and corners keep their own circle
  const circles = [];
  for (const i of walls) {
    const w = faces[i];
    if (w.s.type !== 'cylinder') continue;
    regions.forEach((g, ri) => {
      if (!M[ri] || Math.abs(dot(w.a, g.f.n)) < 0.9999 || sharedCount(w.ids, g.ids) < 2) return;
      const o = add(w.o, mul(w.a, (g.f.d - dot(g.f.n, w.o)) / dot(g.f.n, w.a)));
      const c = map(M[ri], o);
      circles.push({ x: c[0], y: c[1], r: w.r });
    });
  }
  const signed = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + (p.x - l[0].x) * (q.y - l[0].y) - (q.x - l[0].x) * (p.y - l[0].y); }, 0) / 2;
  raw.sort((a, b) => Math.abs(signed(b)) - Math.abs(signed(a)));
  const loops = raw.map((l) => toPath(l.map((p, i) => {
    const q = l[(i + 1) % l.length];
    const c = circles.find((c) => Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - c.r) <= 0.005 && Math.abs(Math.hypot(q.x - c.x, q.y - c.y) - c.r) <= 0.005 && Math.hypot(p.x - q.x, p.y - q.y) < 1.9 * c.r);
    return { x: p.x, y: p.y, c: c || null };
  }))).filter((p) => p.length >= 2);
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const l of raw) for (const p of l) { box.x0 = Math.min(box.x0, p.x); box.y0 = Math.min(box.y0, p.y); box.x1 = Math.max(box.x1, p.x); box.y1 = Math.max(box.y1, p.y); }
  // ---- bend lines and flanges
  const outBends = [], flanges = [];
  const index = [];
  bends.forEach((b, bi) => {
    const l = laid[bi];
    if (!l) return;
    const end = (s) => onBend(b, l, add(b.f.o, mul(b.f.a, s)), 0.5);
    index[bi] = outBends.length;
    outBends.push({ a: end(b.s0), b: end(b.s1), angle: b.theta * 180 / Math.PI, r: Math.max(0, b.r), length: b.length, regions: b.regions.slice() });
  });
  regions.forEach((g, ri) => {
    if (!M[ri]) return;
    const mine = bends.map((b, bi) => bi).filter((bi) => laid[bi] && bends[bi].regions.includes(ri));
    if (mine.length !== 1) return;                        // a web between bends is judged by bend to bend
    const b = bends[mine[0]], f = b.f;
    const foot = add(f.o, mul(g.f.n, (f.inward ? -1 : 1) * f.r));
    let m = unit(cross(g.f.n, f.a));
    if (dot(m, sub(centre(g.ids), foot)) < 0) m = mul(m, -1);
    let length = 0;
    const q = [];
    for (const id of g.ids) { length = Math.max(length, dot(sub(pts[id], foot), m)); q.push(map(M[ri], pts[id])); }
    const bx = { x0: Math.min(...q.map((p) => p[0])), y0: Math.min(...q.map((p) => p[1])), x1: Math.max(...q.map((p) => p[0])), y1: Math.max(...q.map((p) => p[1])) };
    flanges.push({ region: ri, bend: index[mine[0]], length, at: [(bx.x0 + bx.x1) / 2, (bx.y0 + bx.y1) / 2], box: bx });
  });
  /** A point of the flat pattern back on the folded part (the flange whose box holds it, else the nearest). */
  const at3 = (x, y) => {
    let best = null;
    regions.forEach((g, ri) => {
      if (!M[ri]) return;
      const q = [...g.ids].map((id) => map(M[ri], pts[id]));
      const dx = Math.max(Math.min(...q.map((p) => p[0])) - x, 0, x - Math.max(...q.map((p) => p[0])));
      const dy = Math.max(Math.min(...q.map((p) => p[1])) - y, 0, y - Math.max(...q.map((p) => p[1])));
      const d = Math.hypot(dx, dy);
      if (!best || d < best.d) best = { d, ri };
    });
    const m = M[best.ri], dx = x - m.o2[0], dy = y - m.o2[1];
    return add(m.o3, add(mul(m.e1, dx * m.f1[0] + dy * m.f1[1]), mul(m.e2, dx * m.f2[0] + dy * m.f2[1])));
  };
  return { thickness: t, k, loops, bends: outBends, flanges, box, at3 };
}
const add2 = (a, b) => [a[0] + b[0], a[1] + b[1]];
const scale2 = (a, k) => [a[0] * k, a[1] * k];
