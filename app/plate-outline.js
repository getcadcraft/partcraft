/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plate-outline.js — is a body a flat plate of one thickness, and what is its outline (MW.1176, the Cut check's "Check files…").
 * DOM-free; 64-bit; millimetres.
 *
 *   plateOf(body) → { ok: true, thickness, loops: [path…] } | { ok: false, why: 'not-plate' | 'bent' | 'empty' }
 *     body = one solid as step/read.js gives it: { positions (xyz…), indices, triFace?, surfs? (per face: the exact surface or null), kind? }
 *     A plate: two flat faces, the largest of the body, parallel and facing apart, with the same area; every other face square to
 *     them within half a degree and lying between them. loops = the outline and holes of one of the two faces in its own plane
 *     ([{ x, y, b? }], closed, the form laser-check.js takes). An edge the face shares with a round face square to it becomes an arc on
 *     the surface's own circle; facets on one circle (within 0.01) are fitted back into an arc.
 *     'bent' is said only when round walls of one thickness show a bend; anything else that fails is 'not-plate'.
 */
const EPS_FLAT = 0.01;                       // mm: a point this near a plane lies in it
const SQUARE = Math.sin(0.5 * Math.PI / 180);
const PARALLEL = Math.cos(0.5 * Math.PI / 180);

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const size = (a) => Math.hypot(a[0], a[1], a[2]);

/** The triangles with their unit normal, area and the three points; slivers of no area are left out. */
function triangles(body) {
  const P = body.positions, I = body.indices, out = [];
  if (!P || !I) return out;
  for (let k = 0; k + 2 < I.length; k += 3) {
    const v = [0, 1, 2].map((j) => { const i = I[k + j] * 3; return [P[i], P[i + 1], P[i + 2]]; });
    const c = cross(sub(v[1], v[0]), sub(v[2], v[0])), l = size(c);
    if (!(l > 1e-12)) continue;
    out.push({ v, n: scale(c, 1 / l), area: l / 2, face: body.triFace ? body.triFace[k / 3] : -1 });
  }
  return out;
}

/** Triangles in one plane, facing one way: [{ n, d, area, tris }], largest first. */
function planes(tris) {
  const out = [], cells = new Map();
  const key = (n) => n.map((x) => Math.round(x * 50)).join(',');
  for (const t of tris.slice().sort((a, b) => b.area - a.area)) {
    let g = null;
    const q = t.n.map((x) => Math.round(x * 50));
    for (let i = -1; i <= 1 && !g; i++) for (let j = -1; j <= 1 && !g; j++) for (let k = -1; k <= 1 && !g; k++) {
      for (const c of cells.get((q[0] + i) + ',' + (q[1] + j) + ',' + (q[2] + k)) || []) {
        if (dot(c.n, t.n) > 0.99999 && t.v.every((p) => Math.abs(dot(c.n, p) - c.d) <= EPS_FLAT)) { g = c; break; }
      }
    }
    if (!g) {
      g = { n: t.n, d: dot(t.n, t.v[0]), area: 0, tris: [] };
      out.push(g);
      const k = key(t.n);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(g);
    }
    g.area += t.area;
    g.tris.push(t);
  }
  return out.sort((a, b) => b.area - a.area);
}

/**
 * A wall triangle square to the faces: by the file's own surface where it gives one (a triangle of a round wall leans a little when
 * its two ends are not sampled alike), else by the triangle itself, with 0.05 mm of lean allowed for such facets.
 */
function square(body, t, n, h) {
  const s = t.face >= 0 ? body.surfs?.[t.face] : null;
  const lean = Math.abs(dot(n, t.n));
  if (s?.type === 'plane') return Math.abs(dot(n, s.n)) <= SQUARE;
  if (s?.type === 'cylinder') return Math.abs(dot(n, s.d)) >= PARALLEL;
  if (s) return false;                       // a cone, ball or ring: a countersink, a rounded or slanted edge
  return lean <= SQUARE || lean * h <= 0.05;
}

/** The thickness when face group a and one behind it bound the whole body as a plate, else null. */
function plateBetween(body, a, groups, tris) {
  for (const b of groups) {
    if (b === a || dot(a.n, b.n) > -PARALLEL) continue;
    const h = a.d + b.d;                     // b's plane is n·p = −b.d along a.n
    if (!(h > 0.001) || Math.abs(a.area - b.area) > 1e-3 * a.area + 1e-3) continue;
    const skin = new Set([...a.tris, ...b.tris]);
    const fits = tris.every((t) => t.v.every((p) => { const q = dot(a.n, p); return q <= a.d + EPS_FLAT && q >= a.d - h - EPS_FLAT; }) && (skin.has(t) || square(body, t, a.n, h)));
    if (fits) return { a, b, h };
  }
  return null;
}

/** Two round faces about one axis lying in the big face's plane, a wall's thickness apart: a bend. */
function hasBend(body, a, groups) {
  const round = (body.surfs || []).filter((s) => s && s.type === 'cylinder' && Math.abs(dot(s.d, a.n)) < 0.1);
  if (round.length < 2) return false;
  // the wall's thickness: from the largest face back to the nearest face behind it that faces the other way
  let wall = Infinity;
  for (const b of groups) if (dot(a.n, b.n) < -PARALLEL && a.d + b.d > 0.001) wall = Math.min(wall, a.d + b.d);
  if (!Number.isFinite(wall)) return false;
  for (let i = 0; i < round.length; i++) for (let j = i + 1; j < round.length; j++) {
    const p = round[i], q = round[j];
    if (Math.abs(dot(p.d, q.d)) < 0.9999 || size(cross(sub(q.o, p.o), p.d)) > 0.02) continue;
    if (Math.abs(Math.abs(p.r - q.r) - wall) <= 0.02) return true;
  }
  return false;
}

const vkey = (p) => Math.round(p[0] * 1e4) + ',' + Math.round(p[1] * 1e4) + ',' + Math.round(p[2] * 1e4);

/** The boundary of face group g as loops of 3D points, each edge with the round face across it (or null). */
function boundary(g, body, tris) {
  const edges = new Map();                   // 'from|to' → { from, to, p, q }
  for (const t of g.tris) for (let i = 0; i < 3; i++) {
    const p = t.v[i], q = t.v[(i + 1) % 3], from = vkey(p), to = vkey(q);
    if (from === to) continue;
    if (edges.has(to + '|' + from)) edges.delete(to + '|' + from);
    else edges.set(from + '|' + to, { from, to, p, q });
  }
  const skin = new Set(g.tris), across = new Map();
  for (const t of tris) {
    if (skin.has(t)) continue;
    const s = t.face >= 0 ? body.surfs?.[t.face] : null;
    if (!s || s.type !== 'cylinder' || Math.abs(dot(s.d, g.n)) < 0.9999) continue;
    for (let i = 0; i < 3; i++) {
      const a = vkey(t.v[i]), b = vkey(t.v[(i + 1) % 3]);
      across.set(a + '|' + b, s); across.set(b + '|' + a, s);
    }
  }
  const next = new Map();
  for (const e of edges.values()) { if (!next.has(e.from)) next.set(e.from, []); next.get(e.from).push(e); }
  const used = new Set(), loops = [];
  for (const first of edges.values()) {
    if (used.has(first)) continue;
    const loop = [];
    let e = first, end = '';
    while (e && !used.has(e)) {
      used.add(e);
      end = e.to;
      loop.push({ p: e.p, round: across.get(e.from + '|' + e.to) || null });
      e = (next.get(e.to) || []).find((x) => !used.has(x));
    }
    if (loop.length >= 3 && end === first.from) loops.push(loop);
  }
  return loops;
}

/** The circle through three points of the plane, or null. */
function circleOf(a, b, c) {
  const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y, d = 2 * (bx * cy - by * cx);
  if (Math.abs(d) < 1e-9) return null;
  const ux = (cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / d, uy = (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / d;
  const r = Math.hypot(ux, uy);
  return r <= 1e5 ? { x: a.x + ux, y: a.y + uy, r } : null;
}
const turnAt = (a, b, c) => Math.atan2((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y));
const MAX_TURN = 30 * Math.PI / 180;

/** The circle that fits all the points best (least squares on x² + y², about their mean), else the one given. */
function bestCircle(q, was) {
  const mx = q.reduce((a, p) => a + p.x, 0) / q.length, my = q.reduce((a, p) => a + p.y, 0) / q.length;
  let uu = 0, uv = 0, vv = 0, uz = 0, vz = 0, z0 = 0;
  for (const p of q) { const u = p.x - mx, v = p.y - my, z = u * u + v * v; uu += u * u; uv += u * v; vv += v * v; uz += u * z; vz += v * z; z0 += z; }
  const d = 2 * (uu * vv - uv * uv);
  if (!(Math.abs(d) > 1e-12 * (uu + vv) ** 2)) return was;
  const a = (uz * vv - vz * uv) / d, b = (vz * uu - uz * uv) / d, r = Math.sqrt(a * a + b * b + z0 / q.length);
  const fit = { x: mx + a, y: my + b, r };
  return q.every((p) => Math.abs(Math.hypot(p.x - fit.x, p.y - fit.y) - r) <= EPS_FLAT) ? fit : was;
}

/** Gives the straight pieces that lie on one circle (facets of a round edge) that circle. pts: closed loop, pts[i].c = its circle. */
function fitRounds(pts) {
  const n = pts.length;
  if (n < 4) return;
  const len = (i) => Math.hypot(pts[(i + 1) % n].x - pts[i % n].x, pts[(i + 1) % n].y - pts[i % n].y);
  // start at a sharp corner, so a run is not cut in two at the loop's seam
  let s = 0;
  for (let i = 0; i < n; i++) if (Math.abs(turnAt(pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n])) >= MAX_TURN) { s = i; break; }
  const P = (i) => pts[(s + i) % n];
  for (let i = 0; i + 3 <= n;) {
    if (P(i).c || P(i + 1).c || P(i + 2).c) { i++; continue; }
    const t0 = turnAt(P(i), P(i + 1), P(i + 2)), c = circleOf(P(i), P(i + 1), P(i + 2));
    const near = (a, b) => { const x = len(s + a), y = len(s + b); return x <= 3 * y && y <= 3 * x; };
    if (!c || !(Math.abs(t0) > 1e-6 && Math.abs(t0) < MAX_TURN) || !near(i, i + 1)) { i++; continue; }
    let j = i + 2;                           // pieces i … j − 1 are on the circle
    while (j < i + n && !P(j).c) {
      const turn = turnAt(P(j - 1), P(j), P(j + 1));
      if (!(turn * t0 > 0 && Math.abs(turn) < MAX_TURN) || Math.abs(Math.hypot(P(j + 1).x - c.x, P(j + 1).y - c.y) - c.r) > EPS_FLAT || !near(j - 1, j)) break;
      j++;
    }
    if (j - i < 3) { i++; continue; }
    const best = bestCircle(Array.from({ length: j - i + 1 }, (_, k) => P(i + k)), c);
    for (let k = i; k < j; k++) P(k).c = best;
    i = j;
  }
}

/** Points with the circle of the piece that leaves each → a path with bulges; arcs of at most 120°, straight runs without extra points. */
export function toPath(pts) {
  const n = pts.length;
  const same = (a, b) => a === b || (a && b && Math.hypot(a.x - b.x, a.y - b.y) <= 1e-4 && Math.abs(a.r - b.r) <= 1e-4);
  const straightOn = (i) => {                // point i only continues a straight line
    const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n];
    return !a.c && !b.c && Math.abs(turnAt(a, b, c)) < 1e-7;
  };
  let s = 0;
  for (let i = 0; i < n; i++) if (!same(pts[(i + n - 1) % n].c, pts[i].c) || (!pts[i].c && !straightOn(i))) { s = i; break; }
  const P = (i) => pts[(s + i) % n];
  const out = [];
  for (let i = 0; i < n;) {
    const c = P(i).c;
    if (!c) {
      if (i === 0 || !straightOn((s + i) % n)) out.push({ x: P(i).x, y: P(i).y });
      i++;
      continue;
    }
    // one run on one circle: sweep it chord by chord, then cut it into arcs
    const on = (p) => { const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy) || 1; return { x: c.x + dx / d * c.r, y: c.y + dy / d * c.r }; };
    let j = i, sweep = 0;
    for (; j < n && same(P(j).c, c); j++) {
      const a = Math.atan2(P(j).y - c.y, P(j).x - c.x);
      let d = Math.atan2(P(j + 1).y - c.y, P(j + 1).x - c.x) - a;
      d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
      sweep += d;
    }
    const parts = Math.max(1, Math.ceil(Math.abs(sweep) / (2 * Math.PI / 3) - 1e-9));
    const from = on(P(i)), a0 = Math.atan2(from.y - c.y, from.x - c.x), b = Math.tan(sweep / parts / 4);
    for (let k = 0; k < parts; k++) out.push({ ...(k ? { x: c.x + c.r * Math.cos(a0 + sweep * k / parts), y: c.y + c.r * Math.sin(a0 + sweep * k / parts) } : from), b });
    i = j;
  }
  return out;
}

/** The face's own axes: the file's X and Y where the face lies in XY, turned (by less than 45°) to square up its longest straight edge. */
function axes(n, loops) {
  let u = Math.abs(n[0]) > 0.99 ? [0, 1, 0] : [1, 0, 0];
  u = sub(u, scale(n, dot(u, n))); u = scale(u, 1 / size(u));
  const v = cross(n, u);
  let best = 0, turn = 0;
  for (const loop of loops) for (let i = 0; i < loop.length; i++) {
    if (loop[i].round) continue;
    const d = sub(loop[(i + 1) % loop.length].p, loop[i].p), l = size(d);
    if (l > best + 1e-9) { best = l; const a = Math.atan2(dot(d, v), dot(d, u)); turn = a - Math.PI / 2 * Math.round(a / (Math.PI / 2)); }
  }
  const c = Math.cos(turn), s = Math.sin(turn);
  return { u: [0, 1, 2].map((i) => u[i] * c + v[i] * s), v: [0, 1, 2].map((i) => v[i] * c - u[i] * s) };
}

export function plateOf(body) {
  const tris = body ? triangles(body) : [];
  if (!tris.length) return { ok: false, why: 'empty' };
  if (body.kind === 'surface') return { ok: false, why: 'not-plate' };
  const groups = planes(tris);
  if (!groups.length) return { ok: false, why: 'not-plate' };
  // the two faces must be the largest of the body; of several as large, the one seen from above is taken
  const top = groups.filter((g) => g.area >= groups[0].area * 0.999)
    .sort((p, q) => q.n[2] - p.n[2] || p.n[1] - q.n[1] || q.n[0] - p.n[0]);
  let plate = null;
  for (const g of top) { plate = plateBetween(body, g, groups, tris); if (plate) break; }
  if (!plate) return { ok: false, why: hasBend(body, groups[0], groups) ? 'bent' : 'not-plate' };
  const raw = boundary(plate.a, body, tris);
  if (!raw.length) return { ok: false, why: 'not-plate' };
  const { u, v } = axes(plate.a.n, raw);
  const at = (p) => ({ x: dot(p, u), y: dot(p, v) });
  const loops = raw.map((loop) => {
    const pts = loop.map((e) => {
      const q = at(e.p);
      return { x: q.x, y: q.y, c: e.round ? { ...at(e.round.o), r: e.round.r } : null };
    });
    fitRounds(pts);
    return toPath(pts);
  }).filter((p) => p.length >= 2);
  return { ok: true, thickness: Math.round(plate.h * 1e6) / 1e6, loops };
}
