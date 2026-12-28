/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: no words here (results are codes; geom-check-ui.js words them). */
/**
 * geom-join.js — 0.16 MW.1374: the surface side of Check geometry, between cc-nurbs' patch set and geom-check.js's checkSurfaces. No DOM.
 *
 *   surfaceEntries(N, doc, { tol }) → [{ id, name, positions, indices, edges }]   the shown surfaces: their triangles and their exact rims
 *   joinSurfaces(N, doc, gaps, { dist, all, links }) → { ok, doc, moved, solids, merged, skipped } | { ok: false, why: 'limit'|'nothing', limit? }
 *     gaps = entries of checkSurfaces().gaps (kind 'gap'). Only a gap that runs along a whole untrimmed side of both surfaces can be
 *     joined: the two sides are given the same degree and knots, their control points are moved to the middle, and then
 *       a set that closes (heal.js healFaces) becomes one solid; otherwise two surfaces that share a whole side become one surface.
 *     all = every gap of the report (a surface with another gap still open is not merged); links = the pairs already joined.
 *     The set is never changed in place: one new doc comes back (one Undo step for the caller). dist may not exceed heal.js's limit.
 */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };

/** A surface's trim loops (or its domain rectangle) sampled on the surface, with the direction into the face at each point. */
export function rimsOf(N, item, { steps = 64 } = {}) {
  const s = item.surface, [ua, ub] = N.surface.domainU(s), [va, vb] = N.surface.domainV(s);
  const rect = [[ua, va], [ub, va], [ub, vb], [ua, vb]];
  const loops = [item.trim?.outer || rect, ...(item.trim?.holes || [])];
  const eu = (ub - ua) * 1e-4, ev = (vb - va) * 1e-4;
  return loops.map((L, li) => {
    let area = 0; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const sign = (area >= 0 ? 1 : -1) * (li === 0 ? 1 : -1);   // +1: the face is to the left of the way round
    const points = [], inward = [];
    for (let i = 0; i < L.length; i++) {
      const a = L[i], b = L[(i + 1) % L.length];
      const du = b[0] - a[0], dv = b[1] - a[1], m = Math.hypot(du / (ub - ua), dv / (vb - va));
      if (!(m > 0)) continue;
      const nu = -dv / (vb - va) / m * sign, nv = du / (ub - ua) / m * sign;   // unit normal of the step in the domain's own shares
      const n = Math.max(1, Math.ceil(m * steps));
      for (let k = 0; k < n; k++) {
        const u = a[0] + du * k / n, v = a[1] + dv * k / n, p = N.surface.point(s, u, v);
        const q = N.surface.point(s, Math.max(ua, Math.min(ub, u + nu * eu)), Math.max(va, Math.min(vb, v + nv * ev)));
        points.push(p); inward.push(unit(sub(q, p)));
      }
    }
    return { points, inward };
  });
}

export function surfaceEntries(N, doc, { tol = 0.02 } = {}) {
  return (doc?.items || []).filter((i) => i.kind === 'surface' && !i.hidden).map((it) => {
    const t = it.trim ? N.trim.tessellate(it.surface, it.trim, { tol }) : N.surface.tessellate(it.surface, { tol });
    return { id: it.id, name: it.name || it.id, positions: Float64Array.from(t.positions), indices: Uint32Array.from(t.indices), edges: rimsOf(N, it) };
  });
}

/** Which whole side of an untrimmed surface the points run along (u0|u1|v0|v1), or null. */
function sideAt(N, item, pts, near) {
  if (item.trim) return null;
  const s = item.surface;
  let length = 0; for (let i = 1; i < pts.length; i++) length += len(sub(pts[i], pts[i - 1]));
  for (const e of N.surface.EDGES) {
    const line = [];
    for (let i = 0; i <= 200; i++) { const t = i / 200, [a, b] = e[0] === 'u' ? N.surface.domainV(s) : N.surface.domainU(s); const uv = N.surface.edgeUV(s, e, a + (b - a) * t); line.push(N.surface.point(s, uv[0], uv[1])); }
    let el = 0; for (let i = 1; i < line.length; i++) el += len(sub(line[i], line[i - 1]));
    if (!(el > 0) || length < el - Math.max(4 * near, el * 0.03)) continue;
    const off = (p) => { let best = Infinity; for (let i = 1; i < line.length; i++) { const a = line[i - 1], ab = sub(line[i], a), l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2, f = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / l2)) : 0; best = Math.min(best, len(sub(p, [a[0] + ab[0] * f, a[1] + ab[1] * f, a[2] + ab[2] * f]))); } return best; };
    if (pts.every((p) => off(p) <= Math.max(near, el * 1e-4))) return e;
  }
  return null;
}

const along = (e) => (e[0] === 'u' ? 'v' : 'u');   // the direction a side runs
const sideCount = (s, e) => (e[0] === 'u' ? s.cvs[0].length : s.cvs.length);
const sideIndex = (s, e, k) => (e[0] === 'u' ? [e === 'u0' ? 0 : s.cvs.length - 1, k] : [k, e === 'v0' ? 0 : s.cvs[0].length - 1]);
const sideEnd = (N, s, e, at) => { const [a, b] = along(e) === 'v' ? N.surface.domainV(s) : N.surface.domainU(s); const uv = N.surface.edgeUV(s, e, at ? b : a); return N.surface.point(s, uv[0], uv[1]); };
const degAlong = (s, e) => (along(e) === 'v' ? s.degV : s.degU);
const knotsAlong = (s, e) => (along(e) === 'v' ? s.knotsV : s.knotsU);
const to01 = (N, s) => N.surface.reparam(s, [0, 1], [0, 1]);

/** Two sides brought to the same degree and knots. flip: B's side runs the other way. → [A, B] or null when they cannot match. */
function compatible(N, A, ea, B, eb, flip) {
  const da = along(ea), db = along(eb);
  let a = to01(N, A), b = to01(N, B);
  if (flip) b = to01(N, N.surface.reverse(b, db));
  const p = Math.max(degAlong(a, ea), degAlong(b, eb));
  if (degAlong(a, ea) < p) a = to01(N, N.surface.elevate(a, da, p - degAlong(a, ea)));
  if (degAlong(b, eb) < p) b = to01(N, N.surface.elevate(b, db, p - degAlong(b, eb)));
  const missing = (have, want) => { const rest = have.slice(), out = []; for (const k of want) { const i = rest.findIndex((x) => Math.abs(x - k) < 1e-9); if (i >= 0) rest.splice(i, 1); else out.push(k); } return out; };
  const inner = (s, e) => knotsAlong(s, e).slice(degAlong(s, e) + 1, -(degAlong(s, e) + 1));
  const xa = missing(inner(a, ea), inner(b, eb)), xb = missing(inner(b, eb), inner(a, ea));
  if (xa.length) a = N.surface.refine(a, da, xa);
  if (xb.length) b = N.surface.refine(b, db, xb);
  if (sideCount(a, ea) !== sideCount(b, eb)) return null;
  if (flip) b = to01(N, N.surface.reverse(b, db));
  return [a, b];
}

const reversedOf = (N, A, ea, B, eb) => len(sub(sideEnd(N, A, ea, 0), sideEnd(N, B, eb, 1))) + len(sub(sideEnd(N, A, ea, 1), sideEnd(N, B, eb, 0)))
  < len(sub(sideEnd(N, A, ea, 0), sideEnd(N, B, eb, 0))) + len(sub(sideEnd(N, A, ea, 1), sideEnd(N, B, eb, 1)));

/** Two surfaces whose sides coincide, as one surface (a knot of full strength along the seam). */
function mergeTwo(N, A, ea, B, eb) {
  const flip = reversedOf(N, A, ea, B, eb);
  const c = compatible(N, A, ea, B, eb, flip);
  if (!c) return null;
  let [a, b] = c, fa = ea, fb = eb;
  if (flip) { b = N.surface.reverse(b, along(fb)); }
  // A's side to u1, B's side to u0, both sides running along v
  if (fa[0] === 'v') { a = N.surface.swap(a); fa = 'u' + fa[1]; }
  if (fb[0] === 'v') { b = N.surface.swap(b); fb = 'u' + fb[1]; }
  if (fa === 'u0') a = N.surface.reverse(a, 'u');
  if (fb === 'u1') b = N.surface.reverse(b, 'u');
  const p = Math.max(a.degU, b.degU);
  if (a.degU < p) a = N.surface.elevate(a, 'u', p - a.degU);
  if (b.degU < p) b = N.surface.elevate(b, 'u', p - b.degU);
  const chord = (s) => { let l = 0; for (let i = 1; i < s.cvs.length; i++) l += len(sub(s.cvs[i][0], s.cvs[i - 1][0])); return l || 1; };
  const la = chord(a), lb = chord(b);
  a = N.surface.reparam(a, [0, la / (la + lb)], [0, 1]); b = N.surface.reparam(b, [la / (la + lb), 1], [0, 1]);
  if (a.cvs[0].length !== b.cvs[0].length || a.knotsV.some((k, i) => Math.abs(k - b.knotsV[i]) > 1e-7)) return null;
  const last = a.cvs.length - 1;
  for (let j = 0; j < a.cvs[0].length; j++) {
    if (len(sub(a.cvs[last][j], b.cvs[0][j])) > 1e-6) return null;
    if (Math.abs((a.w ? a.w[last][j] : 1) - (b.w ? b.w[0][j] : 1)) > 1e-9) return null;
  }
  const w = a.w || b.w ? [...(a.w || a.cvs.map((r) => r.map(() => 1))), ...(b.w || b.cvs.map((r) => r.map(() => 1))).slice(1)] : null;
  return { degU: p, degV: a.degV, knotsU: [...a.knotsU.slice(0, -1), ...b.knotsU.slice(p + 1)], knotsV: a.knotsV, cvs: [...a.cvs, ...b.cvs.slice(1)], w };
}

export function joinSurfaces(N, doc, gaps, { dist, all = gaps, links = [] }) {
  const items = new Map(doc.items.filter((i) => i.kind === 'surface' && !i.hidden).map((i) => [i.id, i]));
  if (!items.size) return { ok: false, why: 'nothing' };
  const limit = Math.max(...[...items.values()].map((i) => N.surface.size(i.surface))) * N.heal.JOIN_SHARE;
  if (dist > limit * (1 + 1e-9)) return { ok: false, why: 'limit', limit };
  const surf = new Map(), get = (id) => surf.get(id) || items.get(id).surface;
  const pairs = [], inSolid = (id) => !!N.solid.solidOf(doc, id);
  let skipped = 0;
  for (const g of gaps) {
    if (g.kind !== 'gap' || g.widest > dist || !items.has(g.a) || !items.has(g.b) || inSolid(g.a) || inSolid(g.b)) { skipped++; continue; }
    const ea = sideAt(N, items.get(g.a), g.where, Math.max(1e-3, g.widest * 0.05)), eb = sideAt(N, items.get(g.b), g.to, Math.max(1e-3, g.widest * 0.05));
    if (!ea || !eb || (g.a === g.b && ea === eb)) { skipped++; continue; }
    pairs.push({ a: g.a, ea, b: g.b, eb });
  }
  if (!pairs.length) return { ok: false, why: 'nothing', skipped };
  // the same degree and knots on both sides of every pair (twice: a later pair can refine a side an earlier one used)
  for (let pass = 0; pass < 2; pass++) for (const q of pairs) {
    if (q.a === q.b) continue;
    const A = get(q.a), B = get(q.b), c = compatible(N, A, q.ea, B, q.eb, reversedOf(N, A, q.ea, B, q.eb));
    if (c) { surf.set(q.a, c[0]); surf.set(q.b, c[1]); }
  }
  // the control points of the paired sides, and every one they meet through a corner, go to their middle
  const up = new Map(), find = (k) => { while (up.has(k) && up.get(k) !== k) k = up.get(k); return k; };
  const where = new Map(), node = (id, i, j) => { const k = id + '|' + i + '|' + j; if (!up.has(k)) { up.set(k, k); where.set(k, [id, i, j]); } return k; };
  const good = [];
  for (const q of pairs) {
    const A = get(q.a), B = get(q.b), n = sideCount(A, q.ea);
    if (n !== sideCount(B, q.eb)) { skipped++; continue; }
    const flip = reversedOf(N, A, q.ea, B, q.eb);
    for (let k = 0; k < n; k++) {
      const x = find(node(q.a, ...sideIndex(A, q.ea, k))), y = find(node(q.b, ...sideIndex(B, q.eb, flip ? n - 1 - k : k)));
      if (x !== y) up.set(y, x);
    }
    good.push(q);
  }
  if (!good.length) return { ok: false, why: 'nothing', skipped };
  const groups = new Map();
  for (const k of up.keys()) { const r = find(k); (groups.get(r) || groups.set(r, []).get(r)).push(where.get(k)); }
  const next = new Map(), copy = (id) => { let s = next.get(id); if (!s) { const o = get(id); s = { ...o, cvs: o.cvs.map((r) => r.map((p) => p.slice())), w: o.w ? o.w.map((r) => r.slice()) : null }; next.set(id, s); } return s; };
  let moved = 0;
  for (const g of groups.values()) {
    const mid = [0, 0, 0]; let w = 0;
    for (const [id, i, j] of g) { const s = get(id); for (let k = 0; k < 3; k++) mid[k] += s.cvs[i][j][k] / g.length; w += (s.w ? s.w[i][j] : 1) / g.length; }
    for (const [id, i, j] of g) {
      const s = copy(id); moved = Math.max(moved, len(sub(s.cvs[i][j], mid)));
      s.cvs[i][j] = mid.slice();
      if (s.w) s.w[i][j] = w; else if (Math.abs(w - 1) > 1e-9) { s.w = s.cvs.map((r) => r.map(() => 1)); s.w[i][j] = w; }
    }
  }
  const touched = new Set(next.keys());
  let out = { ...doc, items: doc.items.map((i) => { if (!next.has(i.id)) return i; const c = { ...i, surface: N.surface.cleanSurface(next.get(i.id)) }; delete c.patch; return c; }) };

  // surfaces that hang together and now close become one solid
  let solids = 0, merged = 0;
  const free = new Set(out.items.filter((i) => i.kind === 'surface' && !i.hidden && !N.solid.solidOf(out, i.id)).map((i) => i.id));
  const root = new Map([...free].map((id) => [id, id])), top = (id) => { while (root.get(id) !== id) id = root.get(id); return id; };
  for (const [x, y] of [...links, ...good.map((q) => [q.a, q.b])]) if (free.has(x) && free.has(y)) root.set(top(x), top(y));
  const sets = new Map();
  for (const id of free) if (good.some((q) => top(q.a) === top(id))) (sets.get(top(id)) || sets.set(top(id), []).get(top(id))).push(id);
  const inOne = new Set();
  for (const ids of sets.values()) {
    const faces = ids.map((id) => N.doc.item(out, id));
    const healed = N.heal.healFaces(faces.map((i) => ({ surface: i.surface, trim: i.trim || null })), { join: Math.min(dist, limit) });
    if (!healed.ok || !healed.closed || ids.length < 2) continue;
    try { out = N.solid.addSolid(out, ids, {}).doc; solids++; ids.forEach((id) => inOne.add(id)); } catch (e) { if (!(e && e.code)) throw e; }
  }
  // otherwise two surfaces that have nothing else to join become one surface
  const uses = new Map();
  for (const g of all) for (const id of new Set([g.a, g.b])) uses.set(id, (uses.get(id) || 0) + 1);
  for (const [x, y] of links) for (const id of new Set([x, y])) uses.set(id, (uses.get(id) || 0) + 1);
  for (const q of good) {
    const a = q.a, b = q.b;
    if (a === b || inOne.has(a) || inOne.has(b) || uses.get(a) > 1 || uses.get(b) > 1) continue;
    const A = N.doc.item(out, a), B = N.doc.item(out, b);
    if (!A || !B || A.trim || B.trim) continue;
    const done = mergeTwo(N, A.surface, q.ea, B.surface, q.eb);
    if (!done) continue;
    out = { ...out, items: out.items.filter((i) => i.id !== b).map((i) => { if (i.id !== a) return i; const c = { ...i, surface: N.surface.cleanSurface(done) }; delete c.patch; return c; }), links: (out.links || []).filter((l) => l.a !== a && l.b !== a && l.a !== b && l.b !== b) };
    merged++;
  }
  return { ok: true, doc: out, moved, solids, merged, skipped, surfaces: touched.size };
}
