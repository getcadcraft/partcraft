/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-layers.js — the print check layer by layer (0.14 MW.239). DOM-free, no imports. PartCraft only.
 *
 * A closed printer mesh (print3d.js: mm, Z up, corners welded) is cut by planes through the middle of each layer. A layer is
 * held as outlines (exact 64-bit crossings of the mesh edges) and as scan rows: for each row across the bed, the stretches
 * that are solid, found by winding number, so bodies that overlap count once. Only the layer below is kept while going up.
 *
 *   checkLayers(mesh, limits, opts) → {
 *     height (the layer height used), asked, coarsened, count, z0 (bed, mm), areas: Float64Array (mm², one per layer),
 *     com: [x, y] | null, findings: [… from the bed up], weakest: {layer, z, area, ratio, average} | null, ms }
 *     finding: {kind: 'island'|'tip'|'lift'|'weak'|'bridge', layer, z (mm above the bed, the layer's bottom),
 *               box: [x0, y0, x1, y1] (printer mm), …}
 *       island: w, d, area · tip: reason 'outside'|'tall', ratio, width, tall · lift: length (0 = not long), sharp (corners),
 *       share (%, 0 = not small) · weak: area, ratio · bridge: span
 *     opts: overlap (bodies overlap: areas come from the rows, not the outlines), maxLayers, maxCuts
 *   findingTriangles(finding, mesh, result) → triangle numbers of `mesh` to paint for a finding
 *   cleanLimits(o) → every limit inside its range · keptFrom(result) / cleanKept(o) → the record saved with a part
 */

export const LAYER_DEFAULTS = Object.freeze({ height: 0.2, tipRatio: 5, liftLength: 100, liftShare: 10, weakRatio: 0.3, bridge: 10 });
export const LAYER_RANGES = Object.freeze({ height: [0.05, 1], tipRatio: [1, 50], liftLength: [10, 2000], liftShare: [0, 100], weakRatio: [0, 1], bridge: [1, 500] });
export const MAX_LAYERS = 1500, MAX_CUTS = 3e6;
const SHARP = 100;      // a corner whose inside angle is under this is sharp
const WINDOW = 2;       // …measured over this length of outline, mm: a corner rounded smaller than about 1.3 mm still counts
const SKIP_LOW = 3;     // layers not judged as the weakest at the bottom
const TOP_SHARE = 0.02; // …and at the top, where under this share of the volume is left above (a tip has nothing to snap off)
const KEEP_MAX = 100;

export function cleanLimits(o) {
  const out = { ...LAYER_DEFAULTS };
  for (const [k, [lo, hi]] of Object.entries(LAYER_RANGES)) { const v = o?.[k]; if (typeof v === 'number' && v >= lo && v <= hi) out[k] = v; }
  return out;
}

// ---------------------------------------------------------------- cutting

/** The segments of one plane through the triangles `act`, solid on their left. seg: [x0, y0, x1, y1] ×n; from/to: edge keys. */
function cutPlane(P, I, nv, act, z) {
  const seg = [], from = [], to = [];
  for (const t of act) {
    const v = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]];
    const up = [P[v[0] * 3 + 2] > z, P[v[1] * 3 + 2] > z, P[v[2] * 3 + 2] > z];
    if (up[0] === up[1] && up[1] === up[2]) continue;
    let a = null, b = null;
    for (let k = 0; k < 3; k++) {
      const j = (k + 1) % 3;
      if (up[k] === up[j]) continue;
      // always from the lower vertex number, so the two faces of an edge give the same point to the last bit
      const u = Math.min(v[k], v[j]), w = Math.max(v[k], v[j]), zu = P[u * 3 + 2], f = (z - zu) / (P[w * 3 + 2] - zu);
      const q = [P[u * 3] + (P[w * 3] - P[u * 3]) * f, P[u * 3 + 1] + (P[w * 3 + 1] - P[u * 3 + 1]) * f, u * nv + w];
      if (up[k]) a = q; else b = q;   // starts on the edge going down, ends on the edge going up
    }
    seg.push(a[0], a[1], b[0], b[1]); from.push(a[2]); to.push(b[2]);
  }
  return { seg, from, to };
}

/** Segments joined end to start → closed outlines [{pts: [x, y, …], area (signed: + outer, − hole)}]. */
function loopsOf({ seg, from, to }) {
  const next = new Map();
  for (let i = 0; i < from.length; i++) { const l = next.get(from[i]); if (l) l.push(i); else next.set(from[i], [i]); }
  const used = new Uint8Array(from.length), loops = [];
  for (let s = 0; s < from.length; s++) {
    if (used[s]) continue;
    const pts = [];
    for (let i = s; i !== undefined && !used[i];) {
      used[i] = 1;
      pts.push(seg[i * 4], seg[i * 4 + 1]);
      const l = next.get(to[i]);
      i = l && l.find((k) => !used[k]);
    }
    let a = 0;
    const n = pts.length, ox = pts[0], oy = pts[1];
    for (let k = 0; k < n; k += 2) { const j = (k + 2) % n; a += (pts[k] - ox) * (pts[j + 1] - oy) - (pts[j] - ox) * (pts[k + 1] - oy); }
    loops.push({ pts, area: a / 2 });
  }
  return loops;
}

// ---------------------------------------------------------------- scan rows
// rows = {off: Int32Array(n + 1), x: Float64Array of [start, end] pairs}; grid = {at: first row's middle, step, n}
// swap = true scans columns instead (x and y change places).

const gridFor = (lo, hi, step) => { const n = Math.max(1, Math.ceil((hi - lo) / step - 1e-9)), s = (hi - lo) / n || step; return { at: lo + s / 2, step: s, n }; };

function scan(seg, grid, swap) {
  const lists = Array.from({ length: grid.n }, () => []), ax = swap ? 1 : 0, ay = swap ? 0 : 1;
  for (let i = 0; i < seg.length; i += 4) {
    const x0 = seg[i + ax], y0 = seg[i + ay], x1 = seg[i + 2 + ax], y1 = seg[i + 2 + ay];
    if (y0 === y1) continue;
    const lo = Math.min(y0, y1), hi = Math.max(y0, y1);
    for (let j = Math.max(0, Math.ceil((lo - grid.at) / grid.step)); j < grid.n; j++) {
      const y = grid.at + j * grid.step;
      if (y >= hi) break;
      if (y < lo) continue;
      lists[j].push([x0 + (x1 - x0) * (y - y0) / (y1 - y0), y1 > y0 ? 1 : -1]);
    }
  }
  const off = new Int32Array(grid.n + 1), x = [];
  for (let j = 0; j < grid.n; j++) {
    const l = lists[j].sort((a, b) => a[0] - b[0]);
    let w = 0, start = 0;
    for (const [at, d] of l) {
      if (w === 0) start = at;
      w += d;
      if (w === 0 && at - start > 1e-9) {
        if (x.length > off[j] * 2 && start - x[x.length - 1] <= 1e-9) x[x.length - 1] = at; else x.push(start, at);
      }
    }
    off[j + 1] = x.length / 2;
  }
  return { off, x };
}

/** Stretches of `list` [[a, b]] sorted and joined. */
function joined(list) {
  list.sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [a, b] of list) { const l = out[out.length - 1]; if (l && a <= l[1] + 1e-9) { if (b > l[1]) l[1] = b; } else out.push([a, b]); }
  return out;
}
const rowOf = (rows, j) => { const out = []; for (let i = rows.off[j]; i < rows.off[j + 1]; i++) out.push([rows.x[i * 2], rows.x[i * 2 + 1]]); return out; };

/** What the layer below holds up in row j: its stretches within `r` rows, widened by `tol`. */
function support(below, j, n, r, tol) {
  const list = [];
  for (let k = Math.max(0, j - r); k <= Math.min(n - 1, j + r); k++) for (let i = below.off[k]; i < below.off[k + 1]; i++) list.push([below.x[i * 2] - tol, below.x[i * 2 + 1] + tol]);
  return joined(list);
}

/** Stretches in neighbouring rows that overlap, as groups: items [{row, a, b}] in row order. */
function groups(items) {
  const parent = items.map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  let prevStart = 0, start = 0;
  for (let i = 0; i < items.length; i++) {
    if (items[i].row !== items[start].row) { prevStart = start; start = i; }
    for (let k = prevStart; k < start; k++) {
      if (items[k].row === items[i].row - 1 && items[k].a < items[i].b + 1e-9 && items[i].a < items[k].b + 1e-9) parent[find(k)] = find(i);
    }
  }
  const out = new Map();
  items.forEach((it, i) => { const r = find(i); if (!out.has(r)) out.set(r, []); out.get(r).push(it); });
  return [...out.values()];
}

function boundsOf(list, grid) {
  let a = Infinity, b = -Infinity, lo = Infinity, hi = -Infinity, area = 0;
  for (const it of list) { if (it.a < a) a = it.a; if (it.b > b) b = it.b; if (it.row < lo) lo = it.row; if (it.row > hi) hi = it.row; area += (it.b - it.a) * grid.step; }
  return [a, grid.at + (lo - 0.5) * grid.step, b, grid.at + (hi + 0.5) * grid.step, area];
}

/** The parts of this layer with nothing under them, and the runs held at both ends, in one scan direction. */
function overAir(rows, below, grid, r, tol) {
  const solid = [], bare = [];
  for (let j = 0; j < grid.n; j++) {
    if (rows.off[j] === rows.off[j + 1]) continue;
    const sup = support(below, j, grid.n, r, tol);
    for (const [a, b] of rowOf(rows, j)) {
      let at = a, held = false;
      const item = { row: j, a, b, held: false };
      for (const [s, e] of sup) {
        if (e <= a) continue;
        if (s >= b) break;
        // a gap that ends here is held at both ends when the solid was held before it too
        if (s > at + 1e-9) bare.push({ row: j, a: at, b: s, span: held ? s - at + 2 * tol : 0 });
        held = true; item.held = true;
        at = Math.max(at, e);
      }
      if (b > at + 1e-9) bare.push({ row: j, a: at, b, span: 0 });
      solid.push(item);
    }
  }
  return { solid, bare };
}

/** Bridges of one layer: unsupported places held at both ends, with the span across the shorter held direction. */
function bridgesOf(pass, cross, grid, crossGrid, limit) {
  const found = (p, g) => groups(p.bare).map((list) => {
    let span = 0, held = 0, all = 0;
    for (const it of list) { all += it.b - it.a; if (it.span) { held += it.b - it.a; if (it.span > span) span = it.span; } }
    return { box: boundsOf(list, g), span: held >= all / 2 ? span : 0 };
  });
  const across = found(pass, grid), down = found(cross(), crossGrid).map((d) => ({ ...d, box: [d.box[1], d.box[0], d.box[3], d.box[2]] }));
  const meets = (p, q) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];
  const out = [];
  const add = (box, span) => { if (span > limit + 1e-6 && !out.some((o) => meets(o.box, box))) out.push({ box: box.slice(0, 4), span }); };
  for (const [one, other] of [[across, down], [down, across]]) for (const u of one) {
    if (!u.span) continue;
    const ways = other.filter((v) => v.span && meets(u.box, v.box)).map((v) => v.span);
    add(u.box, Math.min(u.span, ...ways));
  }
  return out;
}

// ---------------------------------------------------------------- outlines on the bed

function hull(pts) {
  const p = [];
  for (let i = 0; i < pts.length; i += 2) p.push([pts[i], pts[i + 1]]);
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 1e-12) h.pop(); h.push(q); } h.pop(); return h; };
  return half(p).concat(half([...p].reverse()));   // counter-clockwise
}

/** The narrowest way across a convex outline, and the long side of the smallest rectangle round it. */
function sides(h) {
  if (h.length < 3) return { width: 0, length: h.length === 2 ? Math.hypot(h[1][0] - h[0][0], h[1][1] - h[0][1]) : 0 };
  let width = Infinity, best = Infinity, length = 0;
  const step = Math.max(1, Math.floor(h.length / 360));   // a round outline needs no more directions than this
  for (let i = 0; i < h.length; i += step) {
    const a = h[i], b = h[(i + 1) % h.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-12) continue;
    const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
    let far = 0, lo = Infinity, hi = -Infinity;
    for (const q of h) {
      const along = q[0] * ux + q[1] * uy, off = (q[1] - a[1]) * ux - (q[0] - a[0]) * uy;
      if (off > far) far = off;
      if (along < lo) lo = along;
      if (along > hi) hi = along;
    }
    if (far < width) width = far;
    if (far * (hi - lo) < best) { best = far * (hi - lo); length = Math.max(far, hi - lo); }
  }
  return { width, length };
}

function inside(h, x, y) {
  if (h.length < 3) return false;
  const eps = 1e-6;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / l < -eps) return false;
  }
  return true;
}

/** Corners of an outer outline that turn more than 180° − SHARP within WINDOW mm of its length. */
function sharpCorners(pts) {
  const e = [];
  for (let i = 0, n = pts.length; i < n; i += 2) {
    const dx = pts[(i + 2) % n] - pts[i], dy = pts[(i + 3) % n] - pts[i + 1], l = Math.hypot(dx, dy);
    if (l > 1e-7) e.push({ a: Math.atan2(dy, dx), l, s: 0, turn: 0 });
  }
  const m = e.length;
  if (m < 3) return 0;
  let s = 0;
  for (let i = 0; i < m; i++) {
    const d = e[i].a - e[(i + m - 1) % m].a;
    e[i].turn = Math.atan2(Math.sin(d), Math.cos(d));   // + turns left: a convex corner
    e[i].s = s; s += e[i].l;
  }
  const need = (180 - SHARP) * Math.PI / 180;
  const hits = [];
  for (let i = 0; i < m; i++) {
    let sum = 0, run = 0;
    for (let k = 0; k < m; k++) {
      const q = e[(i + k) % m];
      sum += q.turn;
      if (sum > need) { hits.push(e[i].s); break; }
      run += q.l;
      if (run > WINDOW) break;
    }
  }
  let n = 0, last = -Infinity;
  for (const at of hits) { if (at - last > WINDOW) n++; last = at; }
  if (n > 1 && hits[0] + s - hits[hits.length - 1] <= WINDOW) n--;
  return n;
}

// ---------------------------------------------------------------- the check

export function checkLayers(mesh, limitsIn = {}, { overlap = false, maxLayers = MAX_LAYERS, maxCuts = MAX_CUTS } = {}) {
  const started = Date.now();
  const L = cleanLimits(limitsIn), P = mesh.positions, I = mesh.indices, nv = P.length / 3, nt = I.length / 3;
  const empty = { height: L.height, asked: L.height, coarsened: false, count: 0, z0: 0, areas: new Float64Array(0), com: null, findings: [], weakest: null, ms: 0 };
  if (!nt) return empty;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < I.length; i++) for (let k = 0; k < 3; k++) { const x = P[I[i] * 3 + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
  const tall = hi[2] - lo[2];
  if (!(tall > 0)) return empty;
  const zlo = new Float64Array(nt), zhi = new Float64Array(nt);
  let span = 0;
  for (let t = 0; t < nt; t++) {
    const a = P[I[t * 3] * 3 + 2], b = P[I[t * 3 + 1] * 3 + 2], c = P[I[t * 3 + 2] * 3 + 2];
    zlo[t] = Math.min(a, b, c); zhi[t] = Math.max(a, b, c); span += zhi[t] - zlo[t];
  }
  // the caps: a coarser layer (a whole number of the typed one) when there would be too many layers or crossings
  const asked = L.height;
  const factor = Math.max(1, Math.ceil(Math.ceil(tall / asked - 1e-6) / maxLayers), Math.ceil(span / asked / maxCuts));
  const h = asked * factor;
  const count = Math.max(1, Math.ceil(tall / h - 1e-6));
  const pitch = Math.max(0.1, Math.max(hi[0] - lo[0], hi[1] - lo[1]) / 1000);
  const rowsGrid = gridFor(lo[1], hi[1], pitch), colsGrid = gridFor(lo[0], hi[0], pitch);
  const tol = Math.max(0.05, h);   // what leans out by one layer height per layer (45°) still counts as held
  const rr = Math.max(1, Math.round(tol / rowsGrid.step)), rc = Math.max(1, Math.round(tol / colsGrid.step));

  const order = new Uint32Array(nt);
  for (let t = 0; t < nt; t++) order[t] = t;
  order.sort((a, b) => zlo[a] - zlo[b]);
  let act = [], next = 0;
  const areas = new Float64Array(count), mx = new Float64Array(count), my = new Float64Array(count);
  const shadow = Array.from({ length: rowsGrid.n }, () => []);
  const findings = [];
  let below = null, belowSeg = null, base = null, islands = 0, bridges = 0;

  for (let n = 0; n < count; n++) {
    // the middle of the layer; the last one is taken no higher than the middle of what is left of it
    const z = lo[2] + (n < count - 1 ? (n + 0.5) * h : n * h + (tall - n * h) / 2);
    while (next < nt && zlo[order[next]] <= z) act.push(order[next++]);
    act = act.filter((t) => zhi[t] > z);
    const cut = cutPlane(P, I, nv, act, z), rows = scan(cut.seg, rowsGrid, false);
    let area = 0, sx = 0, sy = 0;
    for (let j = 0; j < rowsGrid.n; j++) {
      const y = rowsGrid.at + j * rowsGrid.step;
      for (let i = rows.off[j]; i < rows.off[j + 1]; i++) {
        const a = rows.x[i * 2], b = rows.x[i * 2 + 1], w = (b - a) * rowsGrid.step;
        area += w; sx += w * (a + b) / 2; sy += w * y;
      }
    }
    const rowArea = area;
    let loops = null;
    if (!overlap) { loops = loopsOf(cut); let v = 0; for (const l of loops) v += l.area; if (v > 0) area = v; }
    areas[n] = area;
    if (rowArea > 0) { mx[n] = sx / rowArea; my[n] = sy / rowArea; }
    if (area > 0) for (let j = 0; j < rowsGrid.n; j++) {
      if (rows.off[j] === rows.off[j + 1]) continue;
      const s = shadow[j], r = rowOf(rows, j);
      if (s.length === r.length && r.every((q, i) => q[0] >= s[i][0] && q[1] <= s[i][1])) continue;
      shadow[j] = joined(s.concat(r));
    }
    if (n === 0) base = { loops: loops || loopsOf(cut), area: rowArea, outline: area };
    else {
      const pass = overAir(rows, below, rowsGrid, rr, tol);
      // mid-air: a piece of this layer none of whose rows rest on the layer below
      let air = false;
      if (pass.solid.some((s) => !s.held)) for (const g of groups(pass.solid)) {
        if (g.some((s) => s.held)) continue;
        air = true;
        if (islands++ >= 20) continue;
        const [x0, y0, x1, y1, a] = boundsOf(g, rowsGrid);
        findings.push({ kind: 'island', layer: n, z: n * h, box: [x0, y0, x1, y1], w: x1 - x0, d: y1 - y0, area: a });
      }
      let long = null;
      if (bridges < 20 && pass.bare.length) {
        let x0 = Infinity, x1 = -Infinity, j0 = Infinity, j1 = -Infinity;
        for (const b of pass.bare) { if (b.a < x0) x0 = b.a; if (b.b > x1) x1 = b.b; if (b.row < j0) j0 = b.row; if (b.row > j1) j1 = b.row; }
        if (Math.max(x1 - x0, (j1 - j0 + 1) * rowsGrid.step) + 2 * tol > L.bridge) {
          long = bridgesOf(pass, () => overAir(scan(cut.seg, colsGrid, true), scan(belowSeg, colsGrid, true), colsGrid, rc, tol), rowsGrid, colsGrid, L.bridge);
        }
      }
      if (long && !(air && !long.length)) for (const b of long) { bridges++; findings.push({ kind: 'bridge', layer: n, z: n * h, box: b.box, span: b.span }); }
    }
    below = rows; belowSeg = cut.seg;
  }

  let volume = 0, cx = 0, cy = 0;
  const thick = (n) => (n < count - 1 ? h : tall - n * h);
  for (let n = 0; n < count; n++) { const v = areas[n] * thick(n); volume += v; cx += v * mx[n]; cy += v * my[n]; }
  const com = volume > 0 ? [cx / volume, cy / volume] : null;

  // may tip over, and first layer may lift
  const pts = [];
  for (const l of base.loops) for (const v of l.pts) pts.push(v);
  const foot = hull(pts);
  const bx = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of foot) { bx[0] = Math.min(bx[0], x); bx[1] = Math.min(bx[1], y); bx[2] = Math.max(bx[2], x); bx[3] = Math.max(bx[3], y); }
  if (com && foot.length) {
    const { width } = sides(foot), ratio = width > 1e-9 ? tall / width : Infinity;
    const out = !inside(foot, com[0], com[1]);
    if (out || ratio > L.tipRatio + 1e-9) findings.push({ kind: 'tip', layer: 0, z: 0, box: bx, reason: out ? 'outside' : 'tall', ratio: Math.min(ratio, 1e6), width, tall });
  }
  let length = 0, sharp = 0;
  let liftBox = null;
  for (const l of base.loops) {
    if (l.area <= 0) continue;
    const s = sides(hull(l.pts));
    if (s.length <= L.liftLength + 1e-6) continue;
    sharp += sharpCorners(l.pts);
    if (s.length > length) { length = s.length; liftBox = bx; }
  }
  let cover = 0;
  for (const s of shadow) for (const [a, b] of s) cover += (b - a) * rowsGrid.step;
  const share = cover > 0 ? 100 * base.area / cover : 100;
  const small = share < L.liftShare;
  if (length || small) findings.push({ kind: 'lift', layer: 0, z: 0, box: liftBox || bx, length, sharp, share: small ? share : 0 });

  // the weakest layer
  let weakest = null;
  let total = 0;
  for (let n = 0; n < count; n++) total += areas[n];
  const average = total / count;
  let above = 0;
  const usable = new Uint8Array(count);
  for (let n = count - 1; n >= 0; n--) { above += areas[n] * thick(n); usable[n] = n >= SKIP_LOW && above >= TOP_SHARE * volume && areas[n] > 0 ? 1 : 0; }
  let best = -1;
  for (let n = 0; n < count; n++) if (usable[n] && (best < 0 || areas[n] < areas[best] * (1 - 1e-9))) best = n;
  if (best >= 0 && average > 0) {
    // a run of layers as small as the smallest: its middle
    let end = best;
    while (end + 1 < count && usable[end + 1] && areas[end + 1] <= areas[best] * (1 + 1e-9)) end++;
    const n = Math.floor((best + end) / 2);
    weakest = { layer: n, z: n * h, area: areas[n], ratio: areas[n] / average, average };
    if (weakest.ratio < L.weakRatio) findings.push({ kind: 'weak', layer: n, z: n * h, box: [lo[0], lo[1], hi[0], hi[1]], area: areas[n], ratio: weakest.ratio });
  }
  const rank = { tip: 0, lift: 1, island: 2, bridge: 3, weak: 4 };
  findings.sort((a, b) => a.z - b.z || rank[a.kind] - rank[b.kind]);
  return { height: h, asked, coarsened: factor > 1, count, z0: lo[2], areas, com, findings, weakest, ms: Date.now() - started };
}

// ---------------------------------------------------------------- which faces to paint

export function findingTriangles(f, mesh, res) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3, out = [];
  const h = res.height, at = res.z0 + f.z, mid = at + h / 2, [x0, y0, x1, y1] = f.box;
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const za = P[a + 2], zb = P[b + 2], zc = P[c + 2], zl = Math.min(za, zb, zc), zh = Math.max(za, zb, zc);
    if (Math.max(P[a], P[b], P[c]) < x0 || Math.min(P[a], P[b], P[c]) > x1 || Math.max(P[a + 1], P[b + 1], P[c + 1]) < y0 || Math.min(P[a + 1], P[b + 1], P[c + 1]) > y1) continue;
    if (f.kind === 'weak') { if (zl <= mid && zh > mid) out.push(t); continue; }
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1];
    const nz = ux * vy - uy * vx, len = Math.hypot(uy * (zc - za) - (zb - za) * vy, (zb - za) * vx - ux * (zc - za), nz);
    if (!len || nz / len > -0.1) continue;   // only faces that look down
    if (f.kind === 'tip' || f.kind === 'lift') { if (zh <= res.z0 + h && nz / len < -0.99) out.push(t); continue; }
    if (zl >= at - h && zl <= at + h) out.push(t);
  }
  return out;
}

// ---------------------------------------------------------------- kept with the part

const KEPT_FIELDS = { island: ['w', 'd', 'area'], tip: ['ratio', 'width', 'tall'], lift: ['length', 'sharp', 'share'], weak: ['area', 'ratio'], bridge: ['span'] };
const round = (v) => Math.round(v * 1000) / 1000;

export function keptFrom(res) {
  return { height: round(res.height), items: res.findings.slice(0, KEEP_MAX).map((f) => ({
    kind: f.kind, z: round(f.z), ...(f.kind === 'tip' ? { reason: f.reason } : {}), ...Object.fromEntries(KEPT_FIELDS[f.kind].map((k) => [k, round(f[k])])),
  })) };
}

/** A record read from a file (untrusted): null when it is not one; a finding that is not right is left out. */
export function cleanKept(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.items) || !(o.height > 0 && o.height <= 1e4)) return null;
  const num = (v) => typeof v === 'number' && v >= 0 && v <= 1e12;
  const items = [];
  for (const f of o.items.slice(0, KEEP_MAX)) {
    const keys = f && Object.hasOwn(KEPT_FIELDS, f.kind) ? KEPT_FIELDS[f.kind] : null;
    if (!keys || !num(f.z) || !keys.every((k) => num(f[k])) || (f.kind === 'tip' && f.reason !== 'tall' && f.reason !== 'outside')) continue;
    items.push({ kind: f.kind, z: f.z, ...(f.kind === 'tip' ? { reason: f.reason } : {}), ...Object.fromEntries(keys.map((k) => [k, f[k]])) });
  }
  return { height: o.height, items };
}
