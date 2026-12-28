/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shared-faces.js — 0.16 MW.1468: Combine's "Shared faces": what to do where the bodies touch. DOM-free; our own code.
 *
 * meet(faces, tol) looks at every pair of faces from two different bodies whose boxes meet and says whether the bodies only meet
 * on shared surfaces (so the boolean need not work out where their other faces cross), and which pairs are identical outlines.
 * Both exact engines describe a face the same way:
 *   { solid: n, rec: analytic record | null, out: ±1 (outward against the record's normal), box: [x0,y0,z0,x1,y1,z1],
 *     flat: [points] | null (a plane face's corners, only when every edge is straight), key: string (its outline) }
 *
 * sew(topos) — the "Identical" join for the Exact Solids engine: plain topologies (krn.topo) whose touching faces are identical
 * are joined by taking those faces away and sewing what is left, with no boolean at all.
 */
import * as V from './nurbs/vec.js';
import * as A from './nurbs/analytic.js';

export const SHARED_MODES = ['full', 'surface', 'identical'];

/** Points within tol of each other get one number. */
export function welder(tol) {
  const cell = tol * 4, grid = new Map(), pts = [];
  const key = (x, y, z) => x + ',' + y + ',' + z;
  const id = (p) => {
    const ix = Math.floor(p[0] / cell), iy = Math.floor(p[1] / cell), iz = Math.floor(p[2] / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const l = grid.get(key(ix + dx, iy + dy, iz + dz));
      if (l) for (const i of l) if (V.dist(pts[i], p) <= tol) return i;
    }
    const n = pts.length, k = key(ix, iy, iz);
    pts.push(p.slice());
    if (grid.has(k)) grid.get(k).push(n); else grid.set(k, [n]);
    return n;
  };
  return { id, pts };
}

/** A face's outline as a string: its edges, each by its two ends and its middle (any order, any direction). edges: [[p0, mid, p1]] */
export function outlineKey(weld, edges) {
  return edges.map(([a, m, b]) => { const x = weld.id(a), y = weld.id(b); return `${Math.min(x, y)}.${weld.id(m)}.${Math.max(x, y)}`; }).sort().join('|');
}

/** Is every point on one closed side of the plane? */
function oneSide(rec, pts, tol) {
  let lo = 0, hi = 0;
  for (const p of pts) { const d = V.dot(V.sub(p, rec.o), rec.n); if (d < lo) lo = d; if (d > hi) hi = d; }
  return lo >= -tol || hi <= tol;
}
const corners = (b) => { const out = []; for (let i = 0; i < 8; i++) out.push([b[i & 1 ? 3 : 0], b[i & 2 ? 4 : 1], b[i & 4 ? 5 : 2]]); return out; };

/**
 * → { pairs: count of faces on one surface that overlap, identical: [[i, j]] (of those, the same outline and facing each other),
 *     sameSide: how many face the same way (the bodies overlap there), cross: true when two other faces may pass through each other }
 */
export function meet(faces, tol) {
  const order = faces.map((_, i) => i).sort((a, b) => faces[a].box[0] - faces[b].box[0]);
  const identical = [];
  let pairs = 0, sameSide = 0, cross = false;
  const near = Math.max(tol, 1e-6);
  for (let a = 0; a < order.length; a++) {
    const f = faces[order[a]];
    for (let b = a + 1; b < order.length; b++) {
      const g = faces[order[b]];
      if (g.box[0] > f.box[3] + near) break;
      if (f.solid === g.solid) continue;
      let meets = true, wide = 0, flush = false;
      for (let k = 0; k < 3; k++) {
        const over = Math.min(f.box[k + 3], g.box[k + 3]) - Math.max(f.box[k], g.box[k]);
        if (over < -near) { meets = false; break; }
        if (over > near) wide++;
        else if (f.box[k + 3] - f.box[k] > near && g.box[k + 3] - g.box[k] > near) flush = true;   // both reach along here, yet only meet end to end
      }
      if (!meets) continue;
      const same = f.rec && g.rec ? A.sameSurface(f.rec, g.rec, near) : 0;
      if (same) {
        if (wide < 2 || flush) continue;   // they only touch along a line or in a point (two halves of one wall end to end, too)
        pairs++;
        const facing = same * f.out * g.out;
        if (facing > 0) sameSide++;
        if (f.key === g.key) identical.push([order[a], order[b]]);
        continue;
      }
      // two other surfaces: safe only when one face stays on one side of the other's plane
      const fp = f.rec?.kind === 'plane', gp = g.rec?.kind === 'plane';
      const safe = (gp && oneSide(g.rec, f.flat || corners(f.box), near)) || (fp && oneSide(f.rec, g.flat || corners(g.box), near));
      if (!safe) cross = true;
    }
  }
  return { pairs, identical, sameSide, cross };
}

// ------------------------------------------------------------------------------------------------ sewing (Exact Solids engine)

const edgePoints = (e) => [A.cpoint(e.c, e.t[0]), A.cpoint(e.c, (e.t[0] + e.t[1]) / 2), A.cpoint(e.c, e.t[1])];

/** The faces of plain topologies as meet() reads them; weld is shared so identical outlines get one key. */
function describe(topos, weld) {
  const out = [];
  topos.forEach((tp, solid) => tp.faces.forEach((fc, face) => {
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], edges = [], flat = [];
    let straight = true;
    const put = (p) => { for (let k = 0; k < 3; k++) { if (p[k] < box[k]) box[k] = p[k]; if (p[k] > box[k + 3]) box[k + 3] = p[k]; } };
    for (const loop of fc.loops) for (const ce of loop) {
      const e = tp.edges[Math.abs(ce) - 1], b = A.cbox(e.c, e.t[0], e.t[1]), pts = edgePoints(e);
      put(b.slice(0, 3)); put(b.slice(3));
      edges.push(pts); flat.push(pts[0], pts[2]);
      if (e.c.kind !== 'line') straight = false;
    }
    const r = fc.s;
    if (r.kind === 'sphere' || r.kind === 'torus') { const R = r.kind === 'torus' ? r.R + r.r : r.r; put(r.o.map((x) => x - R)); put(r.o.map((x) => x + R)); } else if (r.kind === 'cone') put(r.o);
    out.push({ solid, face, rec: r, out: fc.out, box, flat: r.kind === 'plane' && straight ? flat : null, key: outlineKey(weld, edges) });
  }));
  return out;
}

/**
 * Join plain topologies by their identical faces.
 * → { topo, pairs } when every contact is an identical pair and the pieces hang together;
 *   { unmatched: n } when n faces on one surface do not match (the caller works them out with the boolean); null when it cannot sew.
 */
export function sew(topos, tol) {
  const weld = welder(tol), faces = describe(topos, weld), m = meet(faces, tol);
  const bad = m.pairs - m.identical.length + m.identical.filter(([i, j]) => A.sameSurface(faces[i].rec, faces[j].rec, tol) * faces[i].out * faces[j].out > 0).length;
  if (bad) return { unmatched: bad };
  if (m.cross || !m.identical.length) return null;
  // the bodies must hang together through the pairs
  const par = topos.map((_, i) => i), find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const gone = new Set();
  for (const [i, j] of m.identical) { if (gone.has(i) || gone.has(j)) return null; gone.add(i); gone.add(j); par[find(faces[i].solid)] = find(faces[j].solid); }
  if (new Set(topos.map((_, i) => find(i))).size !== 1) return null;

  // one list of vertices and edges
  const edges = [], edgeAt = new Map(), vertexOf = new Map(), vertices = [];
  const vert = (p) => { const w = weld.id(p); let v = vertexOf.get(w); if (v === undefined) { v = vertices.length; vertices.push(weld.pts[w]); vertexOf.set(w, v); } return v; };
  const coedge = (tp, ce) => {
    const e = tp.edges[Math.abs(ce) - 1], [p0, mid, p1] = edgePoints(e), a = vert(p0), b = vert(p1), mw = weld.id(mid);
    const key = `${Math.min(a, b)}.${mw}.${Math.max(a, b)}`;
    let at = edgeAt.get(key);
    if (at === undefined) {
      at = edges.length; edgeAt.set(key, at); edges.push({ c: e.c, t: e.t.slice(), v: [a, b] });
      return ce > 0 ? at + 1 : -(at + 1);
    }
    // the same edge from another body: does it run the same way?
    const have = edges[at];
    let same;
    if (a !== b) same = have.v[0] === a;
    else same = V.dot(A.cderiv(have.c, (have.t[0] + have.t[1]) / 2), A.cderiv(e.c, (e.t[0] + e.t[1]) / 2)) > 0;
    return (ce > 0) === same ? at + 1 : -(at + 1);
  };
  const kept = [];
  faces.forEach((f, i) => {
    if (gone.has(i)) return;
    const tp = topos[f.solid], fc = tp.faces[f.face];
    kept.push({ name: fc.name, aka: fc.aka || [], s: fc.s, out: fc.out, loops: fc.loops.map((L) => L.map((ce) => coedge(tp, ce))) });
  });
  const uses = new Map();
  kept.forEach((f, i) => { for (const L of f.loops) for (const ce of L) { const e = Math.abs(ce) - 1; if (!uses.has(e)) uses.set(e, []); uses.get(e).push({ face: i, ce }); } });
  for (const u of uses.values()) if (u.length !== 2 || (u[0].ce > 0) === (u[1].ce > 0)) return null;   // open, or three faces at one edge

  // faces of one plane that share an edge become one face (this engine's boolean does the same)
  const fp = kept.map((_, i) => i), top = (a) => { while (fp[a] !== a) { fp[a] = fp[fp[a]]; a = fp[a]; } return a; };
  for (const [x, y] of uses.values()) {
    const f = kept[x.face], g = kept[y.face];
    const same = A.sameSurface(f.s, g.s, tol);
    if (same && same * f.out * g.out > 0) {
      if (f.s.kind !== 'plane') return null;
      fp[top(x.face)] = top(y.face);
    }
  }
  const groups = new Map();
  kept.forEach((_, i) => { const r = top(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });
  const size = (f) => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (const L of f.loops) for (const ce of L) for (const v of edges[Math.abs(ce) - 1].v) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], vertices[v][k]); b[k + 3] = Math.max(b[k + 3], vertices[v][k]); } return (b[3] - b[0]) + (b[4] - b[1]) + (b[5] - b[2]); };
  const out = [];
  for (const members of groups.values()) {
    if (members.length === 1) { out.push(kept[members[0]]); continue; }
    const count = new Map();
    for (const i of members) for (const L of kept[i].loops) for (const ce of L) count.set(Math.abs(ce), (count.get(Math.abs(ce)) || 0) + 1);
    const next = new Map();
    let left = 0;
    for (const i of members) for (const L of kept[i].loops) for (const ce of L) {
      if (count.get(Math.abs(ce)) !== 1) continue;
      const e = edges[Math.abs(ce) - 1], from = ce > 0 ? e.v[0] : e.v[1];
      if (next.has(from)) return null;   // two loops through one corner: left to the boolean
      next.set(from, ce); left++;
    }
    const loops = [];
    while (left) {
      const [start] = next.keys(), loop = [];
      for (let v = start; next.has(v);) { const ce = next.get(v); next.delete(v); left--; loop.push(ce); const e = edges[Math.abs(ce) - 1]; v = ce > 0 ? e.v[1] : e.v[0]; }
      loops.push(loop);
    }
    // the first body's face (the larger, among equals the earlier) gives the name; the others are answered to as well
    let lead = members[0];
    for (const i of members) if (size(kept[i]) > size(kept[lead]) * (1 + 1e-9)) lead = i;
    const names = [];
    for (const i of [lead, ...members]) for (const n of [kept[i].name, ...kept[i].aka]) if (n && !names.includes(n) && names.length < 65) names.push(n);
    out.push({ name: names[0] || '', aka: names.slice(1), s: kept[lead].s, out: kept[lead].out, loops });
  }

  // two straight pieces of one line that meet where nothing else does are one edge again
  const at = new Map();
  const live = new Set();
  for (const f of out) for (const L of f.loops) for (const ce of L) live.add(Math.abs(ce) - 1);
  for (const e of live) for (const v of edges[e].v) { if (!at.has(v)) at.set(v, new Set()); at.get(v).add(e); }
  const owners = new Map();   // edge → loops that use it
  for (const f of out) for (const L of f.loops) for (const ce of L) { const e = Math.abs(ce) - 1; if (!owners.has(e)) owners.set(e, []); owners.get(e).push(L); }
  for (const [v, set] of at) {
    if (set.size !== 2) continue;
    const [x, y] = [...set], a = edges[x], b = edges[y];
    if (a.c.kind !== 'line' || b.c.kind !== 'line' || V.len(V.cross(a.c.d, b.c.d)) > 1e-9) continue;
    const pa = a.v[0] === v ? a.v[1] : a.v[0], pb = b.v[0] === v ? b.v[1] : b.v[0];
    if (pa === pb) continue;
    const merged = { c: A.line(vertices[pa], V.sub(vertices[pb], vertices[pa])), t: [0, V.dist(vertices[pa], vertices[pb])], v: [pa, pb] };
    let ok = true;
    const fixes = [];
    for (const L of owners.get(x)) {
      const n = L.length, i = L.findIndex((ce) => Math.abs(ce) - 1 === x), j = L.findIndex((ce) => Math.abs(ce) - 1 === y);
      if (i < 0 || j < 0 || n < 3 || ((i + 1) % n !== j && (j + 1) % n !== i)) { ok = false; break; }
      const first = (i + 1) % n === j ? i : j, ce = L[first], e = edges[Math.abs(ce) - 1], start = ce > 0 ? e.v[0] : e.v[1];
      fixes.push({ L, first, co: start === pa ? x + 1 : -(x + 1) });
    }
    if (!ok) continue;
    for (const { L, first, co } of fixes) { const second = (first + 1) % L.length; L[first] = co; L.splice(second, 1); }
    edges[x] = merged;
    at.get(pb).delete(y); at.get(pb).add(x);
    set.clear();
  }

  // only what the faces still use
  const eMap = new Map(), vMap = new Map(), E = [], Vs = [];
  const vNew = (v) => { let n = vMap.get(v); if (n === undefined) { n = Vs.length; Vs.push(vertices[v]); vMap.set(v, n); } return n; };
  const eNew = (ce) => { const e = Math.abs(ce) - 1; let n = eMap.get(e); if (n === undefined) { n = E.length; E.push({ c: edges[e].c, t: edges[e].t, v: edges[e].v.map(vNew) }); eMap.set(e, n); } return ce > 0 ? n + 1 : -(n + 1); };
  const fs = out.map((f) => ({ name: f.name, ...(f.aka.length ? { aka: f.aka } : {}), s: f.s, out: f.out, loops: f.loops.map((L) => L.map(eNew)) }));
  return { topo: { v: 1, vertices: Vs, edges: E, faces: fs }, pairs: m.identical.length };
}
