/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: keys and identifiers only; midsurface-ui.js words them. */
/**
 * midsurface.js — 0.16 MW.1328: the middle surface of a thin-walled solid (DOM-free; the mesh engine's 2D regions are passed in).
 *
 *   analyze(src, M, { maxT }) → { pairs, maxT, unpaired: [face name], freeform: n, faces, adj }
 *     src = { mesh: { positions, indices, triFace }, faces }  (the part as built: meshfaces.js records), mm
 *     A flat pair: two flat faces looking away from each other (within 0.5°), material between them, outlines overlapping by at
 *     least 20 % of the smaller. A round pair: two cylinders on one axis (or two cones with one half-angle), one facing in, one
 *     out. maxT empty = found from the part.
 *   build(an, M, N, { ticks, position, join }) → { surfaces: [{ name, surface, trim, pair }], joints, open: [{ a, b }], area, walls }
 *     position 0..1 = share of the thickness measured from the pair's first face; join = walls that meet are run on or cut back
 *     to the line where they meet (in their own plane or cylinder) and pieces of one wall are made one.
 */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => mul(a, 1 / (len(a) || 1));
const perp = (d) => norm(cross(d, Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
const TAU = 2 * Math.PI;
const COS_PAR = Math.cos(0.5 * Math.PI / 180);
const SHARE = 0.2;   // the overlap a pair needs, of the smaller face
const THIN = 0.25;   // a distance counts as a wall (when the thickness is found, not typed) up to this share of the side of the overlap

// ------------------------------------------------------------------------------------------------ faces
function readFaces(src) {
  const { positions: P, indices: I, triFace } = src.mesh;
  const vid = new Map(), pts = [], map = new Int32Array(P.length / 3);
  for (let i = 0; i < P.length / 3; i++) {
    const p = [P[3 * i], P[3 * i + 1], P[3 * i + 2]], k = p.map((v) => Math.round(v * 1e4)).join(',');
    let id = vid.get(k);
    if (id === undefined) { id = pts.length; pts.push(p); vid.set(k, id); }
    map[i] = id;
  }
  const faces = src.faces.map((f, i) => ({ i, name: f.name, type: f.type, rec: f, tris: [], area: 0, n: [0, 0, 0], verts: new Set(), edges: new Map() }));
  // a face cut in pieces (a plate's top face on the two sides of a rib) is one face here
  const whole = new Map(), same = src.faces.map((f, i) => {
    const key = f.name + '|' + f.type + '|' + (f.type === 'plane' ? [...f.n, dot(f.n, f.o)].map((v) => Math.round(v * 1e3)).join(',') : f.type === 'cylinder' ? f.r + ',' + f.axis.d.map((v) => Math.round(Math.abs(v) * 1e3)).join(',') : i);
    if (!whole.has(key)) whole.set(key, i);
    return whole.get(key);
  });
  const tris = [], edgeFaces = new Map();
  for (let t = 0; t < I.length / 3; t++) {
    const v = [map[I[3 * t]], map[I[3 * t + 1]], map[I[3 * t + 2]]];
    if (v[0] === v[1] || v[1] === v[2] || v[2] === v[0]) continue;
    const a = pts[v[0]], nr = cross(sub(pts[v[1]], a), sub(pts[v[2]], a)), l = len(nr);
    tris.push(v);
    const f = faces[same[triFace[t]]];
    if (!f) continue;
    f.tris.push({ v, n: l > 0 ? mul(nr, 1 / l) : [0, 0, 0], area: l / 2 });
    f.area += l / 2; f.n = add(f.n, mul(nr, 0.5));
    for (const x of v) f.verts.add(x);
    for (let k = 0; k < 3; k++) {
      const x = v[k], y = v[(k + 1) % 3], back = y + ':' + x;
      if (f.edges.has(back)) f.edges.delete(back); else f.edges.set(x + ':' + y, [x, y]);
      const key = x < y ? x + ':' + y : y + ':' + x;
      let s = edgeFaces.get(key);
      if (!s) edgeFaces.set(key, s = new Set());
      s.add(f.i);
    }
  }
  const adj = faces.map(() => new Set());
  for (const s of edgeFaces.values()) if (s.size > 1) for (const a of s) for (const b of s) if (a !== b) adj[a].add(b);
  for (const f of faces) f.n = norm(f.n);
  return { faces, pts, tris, adj };
}

/** The face's boundary as closed loops of points, from the edges its own triangles do not share. */
function loops(f, pts) {
  const next = new Map();
  for (const [a, b] of f.edges.values()) (next.get(a) || next.set(a, []).get(a)).push(b);
  const out = [];
  for (const start of next.keys()) {
    while (next.get(start)?.length) {
      const L = [];
      for (let k = start; next.get(k)?.length;) { L.push(pts[k]); k = next.get(k).pop(); if (k === start) break; }
      if (L.length >= 3) out.push(L);
    }
  }
  return out;
}

function inside(pts, tris, p) {
  const d = norm([0.5477, 0.6123, 0.5701]);
  let n = 0;
  for (const v of tris) {
    const a = pts[v[0]], e1 = sub(pts[v[1]], a), e2 = sub(pts[v[2]], a), h = cross(d, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-12) continue;
    const s = sub(p, a), u = dot(s, h) / det;
    if (u < 0 || u > 1) continue;
    const q = cross(s, e1), w = dot(d, q) / det;
    if (w < 0 || u + w > 1) continue;
    if (dot(e2, q) / det > 1e-7) n++;
  }
  return n % 2 === 1;
}

// ------------------------------------------------------------------------------------------------ 2D regions (the mesh engine's)
const area2 = (L) => L.reduce((s, p, i) => { const q = L[(i + 1) % L.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
function regions(M) {
  const live = [];
  const keep = (x) => { live.push(x); return x; };
  return {
    of: (polys, rule = 'EvenOdd') => keep(polys.length ? new M.CrossSection(polys, rule) : new M.CrossSection([[0, 0], [1, 0], [2, 0]], 'Positive')),
    keep,
    free: () => { for (const x of live) { try { x.delete(); } catch { /* gone */ } } live.length = 0; },
  };
}
const polysOf = (cs) => cs.toPolygons().map((L) => L.map((p) => [p[0], p[1]]));
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function inPolys(polys, p) {
  let w = false;
  for (const L of polys) for (let i = 0, j = L.length - 1; i < L.length; j = i++) {
    const a = L[i], b = L[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (p[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) w = !w;
  }
  return w;
}
function regionDist(polys, p) {
  if (inPolys(polys, p)) return 0;
  let d = Infinity;
  for (const L of polys) for (let i = 0; i < L.length; i++) d = Math.min(d, segDist(p, L[i], L[(i + 1) % L.length]));
  return d;
}

const frameOf = (n) => { const e1 = perp(n); return { n, e1, e2: cross(n, e1) }; };
const to2 = (F, p) => [dot(p, F.e1), dot(p, F.e2)];
const to3 = (F, q, h) => add(add(mul(F.e1, q[0]), mul(F.e2, q[1])), mul(F.n, h));

// ------------------------------------------------------------------------------------------------ round faces
/** The angles about the axis that points cover: { a0, span } (all the way round: span = 2π). */
function arcOf(o, d, x, y, pts) {
  const ang = [];
  for (const p of pts) { const q = sub(p, o), a = dot(q, x), b = dot(q, y); if (Math.hypot(a, b) > 1e-9) ang.push(Math.atan2(b, a)); }
  ang.sort((a, b) => a - b);
  let gap = 0, from = 0;
  for (let i = 0; i < ang.length; i++) { const g = (i + 1 < ang.length ? ang[i + 1] : ang[0] + TAU) - ang[i]; if (g > gap) { gap = g; from = i + 1 < ang.length ? ang[i + 1] : ang[0]; } }
  return gap < 0.35 ? { a0: -Math.PI, span: TAU } : { a0: from, span: TAU - gap };
}
/** The common part of two arcs → { a0, span } | null. */
function arcBoth(p, q) {
  if (p.span >= TAU - 1e-9) return q;
  if (q.span >= TAU - 1e-9) return p;
  let best = null;
  for (const shift of [-TAU, 0, TAU]) {
    const lo = Math.max(p.a0, q.a0 + shift), hi = Math.min(p.a0 + p.span, q.a0 + shift + q.span);
    if (hi - lo > 1e-4 && (!best || hi - lo > best.span)) best = { a0: lo, span: hi - lo };
  }
  return best;
}
/** A cylinder or cone face as { d (axis, made to point one way), o (axis point nearest the origin), k, r (radius at o), out }. */
function roundOf(f, pts) {
  const rec = f.rec, ax = rec.axis || rec.surf;
  const s = rec.surf;
  let d, o, k = 0, r;
  if (f.type === 'cylinder') { d = norm(ax.d); o = ax.o; r = rec.r; }
  else if (s?.type === 'cone') { d = norm(s.d); o = s.o; k = s.k; r = s.r0 || 0; }
  else if (rec.axis && rec.k !== undefined) { d = norm(rec.axis.d); o = rec.axis.o; k = rec.k; r = 0; }
  else return null;
  if (d[0] + d[1] * 1.01 + d[2] * 1.02 < 0) { d = mul(d, -1); k = -k; }
  const t = dot(o, d);
  r -= k * t; o = sub(o, mul(d, t));   // the axis point nearest the origin
  let facing = 0;
  for (const tri of f.tris) {
    const c = mul(add(add(pts[tri.v[0]], pts[tri.v[1]]), pts[tri.v[2]]), 1 / 3), q = sub(c, o), rad = sub(q, mul(d, dot(q, d)));
    facing += dot(norm(rad), tri.n) * tri.area;
  }
  const list = [...f.verts].map((v) => pts[v]), h = list.map((p) => dot(sub(p, o), d));
  return { d, o, k, r, out: facing > 0, list, h0: Math.min(...h), h1: Math.max(...h) };
}

// ------------------------------------------------------------------------------------------------ pairs
function candidates(R, M, limit) {
  const { faces, pts, tris } = R, G = regions(M), out = [];
  try {
    const flat = faces.filter((f) => f.type === 'plane' && f.tris.length).map((f) => ({ f, F: frameOf(f.n), h: dot(pts[f.tris[0].v[0]], f.n), L: loops(f, pts) }));
    for (let i = 0; i < flat.length; i++) for (let j = i + 1; j < flat.length; j++) {
      const A = flat[i], B = flat[j];
      if (dot(A.f.n, B.f.n) > -COS_PAR) continue;
      const t = A.h - dot(pts[B.f.tris[0].v[0]], A.f.n);   // how far B lies behind A, on the material side
      if (!(t > 1e-4) || t > limit) continue;
      const a = G.of(A.L.map((L) => L.map((p) => to2(A.F, p)))), b = G.of(B.L.map((L) => L.map((p) => to2(A.F, p))));
      const both = G.keep(a.intersect(b)), area = both.area();
      if (!(area >= SHARE * Math.min(A.f.area, B.f.area))) continue;
      out.push({ kind: 'flat', i: A.f.i, j: B.f.i, t, area, F: A.F, h: A.h, polys: polysOf(both) });
    }
    const round = faces.filter((f) => (f.type === 'cylinder' || f.type === 'cone') && f.tris.length).map((f) => ({ f, c: roundOf(f, pts) })).filter((x) => x.c);
    for (let i = 0; i < round.length; i++) for (let j = i + 1; j < round.length; j++) {
      const A = round[i], B = round[j], a = A.c, b = B.c;
      if (A.f.type !== B.f.type || a.out === b.out) continue;
      if (dot(a.d, b.d) < COS_PAR || len(sub(b.o, a.o)) > 1e-3 + 1e-6 * len(a.o) || Math.abs(a.k - b.k) > 0.01) continue;
      const outer = a.out ? a : b, inner = a.out ? b : a, rise = outer.r - inner.r;
      const t = rise / Math.sqrt(1 + a.k * a.k);
      if (!(t > 1e-4) || t > limit) continue;
      const x = perp(a.d), y = cross(a.d, x);
      const arc = arcBoth(arcOf(a.o, a.d, x, y, a.list), arcOf(a.o, a.d, x, y, b.list));
      const h0 = Math.max(a.h0, b.h0), h1 = Math.min(a.h1, b.h1);
      if (!arc || !(h1 - h0 > 1e-4)) continue;
      const rm = (a.r + b.r) / 2 + a.k * (h0 + h1) / 2, area = rm * arc.span * (h1 - h0) * Math.sqrt(1 + a.k * a.k);
      if (!(area >= SHARE * Math.min(A.f.area, B.f.area))) continue;
      out.push({ kind: 'round', i: A.f.i, j: B.f.i, t, area, o: a.o, d: a.d, x, y, k: a.k, rA: a.r, rB: b.r, h0, h1, a0: arc.a0, span: arc.span });
    }
    // material between the two faces (a slot's sides look away from each other too, with air between)
    return out.filter((c) => {
      let p;
      if (c.kind === 'flat') {
        const flatPts = c.polys.flat(), T = M.triangulate(c.polys, -1);
        let best = null, most = 0;
        for (const tri of T) { const L = [...tri].map((v) => flatPts[v]), s = Math.abs(area2(L)); if (s > most) { most = s; best = L; } }
        if (!best) return false;
        p = to3(c.F, [(best[0][0] * 0.5 + best[1][0] * 0.3 + best[2][0] * 0.2), (best[0][1] * 0.5 + best[1][1] * 0.3 + best[2][1] * 0.2)], c.h - c.t * 0.4871);
      } else {
        const ang = c.a0 + c.span * 0.4813, h = c.h0 + (c.h1 - c.h0) * 0.4877, r = c.rA + (c.rB - c.rA) * 0.4871 + c.k * h;
        p = add(add(c.o, mul(c.d, h)), add(mul(c.x, r * Math.cos(ang)), mul(c.y, r * Math.sin(ang))));
      }
      return inside(pts, tris, p);
    });
  } finally { G.free(); }
}

/** The greatest thickness found from the part: the thickness with the most wall area, and any thinner than twice it. */
function foundThickness(list) {
  const thin = list.filter((c) => c.t <= THIN * Math.sqrt(c.area));
  if (!thin.length) return 0;
  const groups = new Map();
  for (const c of thin) { const k = Math.round(c.t * 20) / 20; groups.set(k, (groups.get(k) || 0) + c.area); }
  const common = [...groups.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return Math.max(...thin.filter((c) => c.t <= common * 2 + 0.05).map((c) => c.t));
}

export function analyze(src, M, opts = {}) {
  const R = readFaces(src);
  const typed = Number(opts.maxT) > 0 ? Number(opts.maxT) : 0;
  let found = candidates(R, M, typed ? typed + 1e-4 : Infinity);
  const maxT = typed || foundThickness(found);
  found = found.filter((c) => c.t <= maxT + 1e-4 && (typed || c.t <= THIN * 2 * Math.sqrt(c.area) || c.kind === 'round'));
  found.sort((a, b) => a.t - b.t || b.area - a.area);
  // a face's region is used once: a long face may take several partners, each over its own part
  const G = regions(M), used = new Map(), pairs = [];
  try {
    for (const c of found) {
      if (c.kind === 'flat') {
        let cs = G.of(c.polys);
        for (const fi of [c.i, c.j]) for (const u of used.get(fi) || []) cs = G.keep(cs.subtract(G.of(u.map((L) => L.map((p) => to2(c.F, to3(u.F, p, 0)))), 'Positive')));
        const a = cs.area();
        if (!(a >= SHARE * Math.min(R.faces[c.i].area, R.faces[c.j].area))) continue;
        c.polys = polysOf(cs); c.area = a;
        for (const fi of [c.i, c.j]) { const u = c.polys.slice(); u.F = c.F; (used.get(fi) || used.set(fi, []).get(fi)).push(u); }
      } else if (pairs.some((p) => p.kind === 'round' && (p.i === c.i || p.j === c.i || p.i === c.j || p.j === c.j) && Math.min(p.h1, c.h1) - Math.max(p.h0, c.h0) > 1e-4 && arcBoth(p, c))) continue;
      pairs.push(c);
    }
  } finally { G.free(); }
  pairs.sort((a, b) => Math.min(a.i, a.j) - Math.min(b.i, b.j) || Math.max(a.i, a.j) - Math.max(b.i, b.j));
  for (const p of pairs) { p.a = R.faces[p.i].name; p.b = R.faces[p.j].name; }
  const paired = new Set(pairs.flatMap((p) => [p.i, p.j]));
  const rest = R.faces.filter((f) => f.tris.length && !paired.has(f.i));
  return { pairs, maxT, unpaired: rest.map((f) => f.name), freeform: rest.filter((f) => !['plane', 'cylinder', 'cone'].includes(f.type)).length, faces: R.faces, adj: R.adj, paired };
}

// ------------------------------------------------------------------------------------------------ build
/** Loops without the points that only lie on a straight stretch. */
function straighten(L) {
  const out = [];
  for (let i = 0; i < L.length; i++) {
    const a = out.length ? out[out.length - 1] : L[L.length - 1], p = L[i], b = L[(i + 1) % L.length];
    if (Math.hypot(p[0] - a[0], p[1] - a[1]) < 1e-6) continue;
    if (segDist(p, a, b) > 1e-6) out.push(p);
  }
  return out;
}
/** Move the edges that have a target line onto it: each corner is where the lines of its two edges cross. */
function moveEdges(L, lineFor) {
  const n = L.length;
  const lines = L.map((p, i) => {
    const q = L[(i + 1) % n], own = { p, d: norm2([q[0] - p[0], q[1] - p[1]]) };
    return { own, to: lineFor(p, q) };
  });
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = lines[(i + n - 1) % n], next = lines[i], a = prev.to || prev.own, b = next.to || next.own, v = L[i];
    const det = a.d[0] * b.d[1] - a.d[1] * b.d[0];
    if (Math.abs(det) > 0.02) {
      const s = ((b.p[0] - a.p[0]) * b.d[1] - (b.p[1] - a.p[1]) * b.d[0]) / det;
      out.push([a.p[0] + s * a.d[0], a.p[1] + s * a.d[1]]);
    } else {
      for (const l of [a, b]) {
        const s = (v[0] - l.p[0]) * l.d[0] + (v[1] - l.p[1]) * l.d[1], q = [l.p[0] + s * l.d[0], l.p[1] + s * l.d[1]];
        if (!out.length || Math.hypot(q[0] - out[out.length - 1][0], q[1] - out[out.length - 1][1]) > 1e-7) out.push(q);
      }
    }
  }
  return out;
}
const norm2 = (d) => { const l = Math.hypot(d[0], d[1]) || 1; return [d[0] / l, d[1] / l]; };

export function build(an, M, N, opts = {}) {
  const s = Math.max(0, Math.min(1, Number.isFinite(opts.position) ? opts.position : 0.5));
  const join = opts.join !== false;
  const ticked = an.pairs.filter((p, k) => !opts.ticks || opts.ticks[k]);
  const G = regions(M);
  try {
    const walls = ticked.map((p) => {
      const w = { pair: p, n: an.pairs.indexOf(p) + 1, kind: p.kind, t: p.t };
      if (p.kind === 'flat') { w.F = p.F; w.h = p.h - s * p.t; w.polys = p.polys.map(straighten).filter((L) => L.length > 2); w.moves = []; }
      else Object.assign(w, { o: p.o, d: p.d, x: p.x, y: p.y, k: p.k, r: p.rA + s * (p.rB - p.rA), h0: p.h0, h1: p.h1, a0: p.a0, span: p.span });
      w.faces = new Set([p.i, p.j]);
      return w;
    });
    // walls are neighbors when their faces touch, or both touch one thickness face
    const near = (u, v) => {
      let direct = false, via = false;
      for (const f of u.faces) for (const g of v.faces) {
        if (f === g || an.adj[f].has(g)) direct = true;
        else for (const x of an.adj[f]) if (!an.paired.has(x) && an.adj[g].has(x)) { via = true; break; }
      }
      return direct ? 2 : via ? 1 : 0;
    };
    const meets = [], open = [];
    // two flat walls that a bend joins (both tangent to one round wall) meet through that bend, not at a corner
    const tangentTo = (r, f) => !r.k && Math.abs(dot(f.F.n, r.d)) < 0.02 && Math.abs(Math.abs(dot(r.o, f.F.n) - f.h) - r.r) <= 0.2 * r.t + 1e-3 && near(r, f) === 2;
    const bent = (u, v) => walls.some((r) => r.kind === 'round' && tangentTo(r, u) && tangentTo(r, v));
    for (let i = 0; i < walls.length; i++) for (let j = i + 1; j < walls.length; j++) {
      const u = walls[i], v = walls[j], how = near(u, v);
      if (!how) continue;
      if (u.kind === 'flat' && v.kind === 'flat') {
        const nu = u.F.n, nv = v.F.n, dir = cross(nu, nv), sin = len(dir);
        if (sin < 0.02 || bent(u, v)) continue;
        const d = mul(dir, 1 / sin), c = dot(nu, nv);
        const x0 = add(mul(nu, (u.h - v.h * c) / (1 - c * c)), mul(nv, (v.h - u.h * c) / (1 - c * c)));
        const reach = Math.max(u.t, v.t) / sin + 0.05;
        const lineIn = (w) => ({ p: to2(w.F, x0), d: norm2([dot(d, w.F.e1), dot(d, w.F.e2)]) });
        const lu = lineIn(u), lv = lineIn(v), m = { u, v, x0, d, lu, lv, reach, found: 0 };
        const gather = (w, l, other) => {
          for (const L of w.polys) for (let k = 0; k < L.length; k++) {
            const a = L[k], b = L[(k + 1) % L.length], e = norm2([b[0] - a[0], b[1] - a[1]]);
            if (Math.abs(e[0] * l.d[1] - e[1] * l.d[0]) > 0.018) continue;
            const off = Math.abs((a[0] - l.p[0]) * l.d[1] - (a[1] - l.p[1]) * l.d[0]);
            if (off > reach) continue;
            const alongside = [0.02, 0.25, 0.5, 0.75, 0.98].some((f) => {
              const q = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], at = (q[0] - l.p[0]) * l.d[0] + (q[1] - l.p[1]) * l.d[1];
              return regionDist(other.polys, to2(other.F, add(x0, mul(d, at * Math.sign(dot(d, to3(w.F, l.d, 0)) || 1))))) <= reach;
            });
            if (!alongside) continue;
            m.found++;
            if (join) w.moves.push({ a, b, line: l, off });
          }
        };
        gather(u, lu, v); gather(v, lv, u);
        meets.push(m);
        if (!m.found && how === 2) open.push({ a: u.n, b: v.n });
      } else if (u.kind !== v.kind) {
        const f = u.kind === 'flat' ? u : v, r = f === u ? v : u, along = Math.abs(dot(f.F.n, r.d));
        const reach = 3 * Math.max(f.t, r.t);
        if (along > COS_PAR && !r.k) {   // a flat end across a round wall: run the wall to the plane, the plate to the wall
          const st = f.h * Math.sign(dot(f.F.n, r.d)) - dot(r.o, r.d);
          const end = Math.abs(st - r.h0) < Math.abs(st - r.h1) ? 'h0' : 'h1';
          const c2 = to2(f.F, r.o);
          const hits = f.polys.some((L) => L.some((q) => Math.abs(Math.hypot(q[0] - c2[0], q[1] - c2[1]) - r.r) <= reach));
          if (Math.abs(st - r[end]) > reach || !hits) { if (how === 2) open.push({ a: u.n, b: v.n }); continue; }
          if (join) {
            r[end] = st;
            const band = 0.75 * (f.t + r.t) + 0.05;
            f.polys = f.polys.map((L) => L.map((q) => { const dx = q[0] - c2[0], dy = q[1] - c2[1], rr = Math.hypot(dx, dy); return Math.abs(rr - r.r) <= band && rr > 1e-9 ? [c2[0] + dx * r.r / rr, c2[1] + dy * r.r / rr] : q; }));
          }
        } else if (how === 2) {
          const tangent = along < 0.02 && !r.k && Math.abs(Math.abs(dot(r.o, f.F.n) - f.h) - r.r) <= 0.2 * r.t + 1e-3;
          if (!tangent) open.push({ a: u.n, b: v.n });
        }
      } else if (how === 2 && !(dot(u.d, v.d) > COS_PAR && len(sub(u.o, v.o)) < 1e-3 && Math.abs(u.r + u.k * u.h1 - v.r - v.k * v.h0) < 0.2 * u.t)) {
        const tangentPair = Math.abs(dot(u.d, v.d)) > COS_PAR && Math.abs(len(cross(sub(v.o, u.o), u.d)) - Math.abs(u.r - v.r)) < 0.2 * u.t + 1e-3;
        if (!tangentPair) open.push({ a: u.n, b: v.n });
      }
    }
    // the outlines with the meeting edges moved; pieces of one wall that now touch become one
    for (const w of walls) {
      if (w.kind !== 'flat') continue;
      let polys = w.polys;
      if (w.moves.length) {
        polys = polys.map((L) => moveEdges(L, (a, b) => {
          let best = null;
          for (const m of w.moves) if ((segDist(a, m.a, m.b) < 1e-5 && segDist(b, m.a, m.b) < 1e-5) && (!best || m.off < best.off)) best = m;
          return best?.line || null;
        }));
      }
      let cs = G.of(polys.filter((L) => L.length > 2 && Math.abs(area2(L)) > 1e-7), 'Positive');
      if (join) { cs = G.keep(cs.offset(2e-4, 'Miter', 4)); cs = G.keep(cs.offset(-2e-4, 'Miter', 4)); }
      w.parts = cs.decompose().map((c) => G.keep(c)).map((c) => polysOf(c).map(straighten).filter((L) => L.length > 2)).filter((p) => p.length);
      w.polys = w.parts.flat();
    }
    const joints = jointsOf(meets);
    const surfaces = [];
    let area = 0;
    for (const w of walls) {
      if (w.kind === 'flat') {
        for (const part of w.parts) {
          const made = planeSurface(N, w, part);
          if (made) { surfaces.push({ ...made, wall: w.n }); area += part.reduce((a, L) => a + area2(L), 0); }
        }
      } else {
        const made = roundSurface(N, w);
        if (made) { surfaces.push({ ...made, wall: w.n }); area += (w.r + w.k * (w.h0 + w.h1) / 2) * w.span * (w.h1 - w.h0) * Math.sqrt(1 + w.k * w.k); }
      }
    }
    return { surfaces, joints, open, area, walls: walls.length };
  } finally { G.free(); }
}

/** Every meeting of two flat walls: L (both end there), T (one runs through) or X (both run through). */
function jointsOf(meets) {
  const out = [];
  for (const m of meets) {
    const { u, v, x0, d } = m;
    if (!u.polys.length || !v.polys.length) continue;
    const span = (w) => { const ts = w.polys.flat().map((q) => dot(sub(to3(w.F, q, w.h), x0), d)); return [Math.min(...ts), Math.max(...ts)]; };
    const su = span(u), sv = span(v), lo = Math.max(su[0], sv[0]), hi = Math.min(su[1], sv[1]);
    if (!(hi - lo > 1e-3)) continue;
    const eps = Math.max(2e-3, 0.02 * Math.min(u.t, v.t));
    const side = (w) => { const dd = norm(cross(w.F.n, d)); return dd; };
    const du = side(u), dv = side(v);
    const has = (w, p) => inPolys(w.polys, to2(w.F, p));
    const N_ = 41, hits = [];
    let pu = 0, mu = 0, pv = 0, mv = 0;
    for (let k = 0; k < N_; k++) {
      const t = lo + (hi - lo) * (k + 0.5) / N_, p = add(x0, mul(d, t));
      const a = has(u, add(p, mul(du, eps))), b = has(u, add(p, mul(du, -eps))), c = has(v, add(p, mul(dv, eps))), e = has(v, add(p, mul(dv, -eps)));
      if (!(a || b) || !(c || e)) continue;
      hits.push(t); pu += a; mu += b; pv += c; mv += e;
    }
    if (hits.length < 2) continue;
    const half = hits.length * 0.3;
    const uTwo = pu > half && mu > half, vTwo = pv > half && mv > half;
    const kind = uTwo && vTwo ? 'X' : uTwo || vTwo ? 'T' : 'L';
    const iu = pu >= mu ? du : mul(du, -1), iv = pv >= mv ? dv : mul(dv, -1);
    let angle = Math.acos(Math.max(-1, Math.min(1, dot(iu, iv)))) * 180 / Math.PI;
    if (kind !== 'L' && angle > 90) angle = 180 - angle;
    const mid = add(x0, mul(d, (hits[0] + hits[hits.length - 1]) / 2));
    out.push({ kind, angle, a: u.n, b: v.n, at: mid, from: add(x0, mul(d, hits[0])), to: add(x0, mul(d, hits[hits.length - 1])) });
  }
  return out;
}

function planeSurface(N, w, part) {
  const all = part.flat();
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [a, b] of all) { u0 = Math.min(u0, a); u1 = Math.max(u1, a); v0 = Math.min(v0, b); v1 = Math.max(v1, b); }
  const m = 0.02 * Math.max(u1 - u0, v1 - v0);
  if (!(u1 - u0 > 1e-4 && v1 - v0 > 1e-4)) return null;
  u0 -= m; u1 += m; v0 -= m; v1 += m;
  const P = (a, b) => to3(w.F, [a, b], w.h);
  const surface = N.surface.cleanSurface({ degU: 1, degV: 1, knotsU: [0, 0, u1 - u0, u1 - u0], knotsV: [0, 0, v1 - v0, v1 - v0], cvs: [[P(u0, v0), P(u0, v1)], [P(u1, v0), P(u1, v1)]], w: null });
  const sorted = part.slice().sort((a, b) => Math.abs(area2(b)) - Math.abs(area2(a)));
  const uv = (L) => L.map(([a, b]) => [a - u0, b - v0]);
  let trim = N.trim.addLoop(surface, null, uv(sorted[0]), { hole: false });
  for (const h of sorted.slice(1)) { try { trim = N.trim.addLoop(surface, trim, uv(h), { hole: true }); } catch { /* a hole that touches the rim is left out */ } }
  return { surface, trim };
}
function roundSurface(N, w) {
  const e = add(mul(w.x, Math.cos(w.a0)), mul(w.y, Math.sin(w.a0)));
  const P = (h) => add(add(w.o, mul(w.d, h)), mul(e, w.r + w.k * h));
  const surface = N.surface.cleanSurface(N.construct.revolve(N.curve.line(P(w.h0), P(w.h1)), w.o, w.d, w.span).surface);
  return { surface, trim: null };
}

/** The joints as CSV text; `name(n)` words a wall. */
export function jointsCsv(joints, head, name) {
  const q = (x) => { let s = String(x); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?([eE][+-]?\d+)?$/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const num = (x) => (Math.round(x * 1000) / 1000).toString();
  return [head.map(q).join(','), ...joints.map((j) => [j.kind, num(j.angle), q(name(j.a)), q(name(j.b)), num(j.at[0]), num(j.at[1]), num(j.at[2])].join(','))].join('\r\n') + '\r\n';
}
