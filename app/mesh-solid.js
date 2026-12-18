/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mesh-solid.js — from a triangle mesh to an exact solid, a STEP file and a part script (0.16 MW.941; DOM-free). Our own design.
 *
 *   1. the faces are fitted by cc-nurbs (reverse.js: planes, cylinders, spheres ..., each with its error measured) and stitched;
 *   2. the fitted faces are read as simple features: a box (along the axes or turned) or a round bar, round bosses, round holes
 *      (through or blind) square to its faces, and constant-radius rounds along its edges;
 *   3. those are built again with the part's own kernel and MEASURED against the mesh (volume within 0.1 %, and every sampled
 *      vertex within a small distance of the rebuilt surface). Only then are they offered as script steps; anything else
 *      stays one body, brought into the script by one import line, and the report says so.
 *
 *   meshToSolid({ positions, indices }, env) → result          positions in mm, Y up (the part's space)
 *     env = { N (cc-nurbs), P (part.js), K (kernel.js), M (manifold), partToScript, step(part, name) → { ok, text },
 *             faceted(mesh, name) → STEP text, meshPart(name, mesh) → part, name, stepName, tol?, t }
 *     result = { ok, kind: 'features' | 'import', why, tol, mesh: { triangles, volume, closed, size }, fit: { faces, rms, max, within, unfitted },
 *                stitched: { ok, volume }, features: { base, holes, bosses, rounds } | null, rebuilt: { volume, diff, dev } | null,
 *                part | null, script, step (text) | null, stepKind: 'exact' | 'fitted' | 'faceted' | null, stepName }
 */

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const tidy = (v, d = 4) => Number(v.toFixed(d)) + 0;
export const VOLUME_LIMIT = 0.001;   // the rebuilt features must hold the mesh's volume to 0.1 %
const Y_TO_Z = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1];   // row-major, as cc-nurbs transforms: (x, y, z) to (x, -z, y), Z up in the file

class Plain extends Error { constructor(why, vars = {}) { super(why); this.why = why; this.vars = vars; } }

/** Weld, triangle normals and areas, signed volume, whether every edge is used once each way. */
export function meshFacts(mesh) {
  const P0 = mesh.positions, I0 = mesh.indices;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P0.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P0[i + k]); hi[k] = Math.max(hi[k], P0[i + k]); }
  const size = len(sub(hi, lo)) || 1, q = size * 1e-7, map = new Map(), P = [], remap = new Int32Array(P0.length / 3);
  for (let i = 0; i < P0.length / 3; i++) {
    const key = Math.round((P0[i * 3] - lo[0]) / q) + ',' + Math.round((P0[i * 3 + 1] - lo[1]) / q) + ',' + Math.round((P0[i * 3 + 2] - lo[2]) / q);
    let id = map.get(key);
    if (id === undefined) { id = P.length; map.set(key, id); P.push([P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]]); }
    remap[i] = id;
  }
  const tris = [], edges = new Map(); let volume = 0;
  const mid = mul(add(lo, hi), 0.5);
  for (let i = 0; i < I0.length; i += 3) {
    const v = [remap[I0[i]], remap[I0[i + 1]], remap[I0[i + 2]]];
    if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
    const [a, b, c] = v.map((k) => P[k]), n = cross(sub(b, a), sub(c, a)), l = len(n);
    volume += dot(sub(a, mid), cross(sub(b, mid), sub(c, mid))) / 6;
    for (let k = 0; k < 3; k++) { const x = v[k], y = v[(k + 1) % 3], key = x < y ? x + ':' + y : y + ':' + x; const e = edges.get(key) || [0, 0]; e[x < y ? 0 : 1]++; edges.set(key, e); }
    if (l > 0) tris.push({ v, n: mul(n, 1 / l), area: l / 2, c: mul(add(add(a, b), c), 1 / 3) });
  }
  let closed = tris.length > 3;
  for (const [f, r] of edges.values()) if (f !== 1 || r !== 1) { closed = false; break; }
  return { P, tris, volume, closed, size, lo, hi };
}

// ------------------------------------------------------------------------------------------------ reading features

/** Planes with their outward normals, from the triangles that lie on them. */
function planesOf(F, patches, tol) {
  const out = [];
  for (const p of patches.filter((x) => x.kind === 'plane')) {
    const n0 = norm(p.model.n), o = p.model.o, side = [[], []];
    for (const t of F.tris) {
      const d = dot(t.n, n0);
      if (Math.abs(d) < 0.995 || t.v.some((k) => Math.abs(dot(sub(F.P[k], o), n0)) > tol)) continue;
      side[d > 0 ? 0 : 1].push(t);
    }
    const area = side.map((l) => l.reduce((a, t) => a + t.area, 0)), s = area[0] >= area[1] ? 0 : 1;
    if (!side[s].length) continue;
    let n = [0, 0, 0]; for (const t of side[s]) n = add(n, mul(t.n, t.area));
    out.push({ n: norm(n), tris: side[s], area: area[s] });
  }
  return out;
}

/** The three square directions of the part, snapped to the world axes when they sit on them. */
function frameOf(planes) {
  if (!planes.length) throw new Plain('no_faces');
  const big = planes.slice().sort((a, b) => b.area - a.area), e1 = big[0].n;
  const second = big.find((p) => Math.abs(dot(p.n, e1)) < 0.02);
  if (!second) throw new Plain('not_square');
  const sum = [[0, 0, 0], [0, 0, 0]], seed = [e1, norm(sub(second.n, mul(e1, dot(second.n, e1))))];
  for (const p of big) for (let k = 0; k < 2; k++) { const d = dot(p.n, seed[k]); if (Math.abs(d) > 0.999) sum[k] = add(sum[k], mul(p.n, Math.sign(d) * p.area)); }
  const a = norm(sum[0]), b = norm(sub(sum[1], mul(a, dot(sum[1], a)))), axes = [a, b, cross(a, b)];
  // up = the direction nearest the part's up; x = the one nearest world x among the others
  const up = [0, 1, 2].sort((i, j) => Math.abs(axes[j][1]) - Math.abs(axes[i][1]))[0];
  const rest = [0, 1, 2].filter((i) => i !== up).sort((i, j) => Math.abs(axes[j][0]) - Math.abs(axes[i][0]));
  let U = mul(axes[up], Math.sign(axes[up][1] || 1)), X = mul(axes[rest[0]], Math.sign(axes[rest[0]][0] || 1));
  const snap = (v) => { const k = v.findIndex((c) => Math.abs(c) > Math.cos(0.15 * Math.PI / 180)); return k < 0 ? v : [0, 1, 2].map((i) => (i === k ? Math.sign(v[k]) : 0)); };
  U = snap(U); X = snap(X);
  X = norm(sub(X, mul(U, dot(X, U))));
  return [X, U, cross(X, U)];
}

/** Which of the three directions `v` runs along (1 degree), else -1. */
const axisOf = (B, v) => B.findIndex((e) => Math.abs(dot(e, v)) > Math.cos(1 * Math.PI / 180));

/** Cylinders: the direction, the centre line (in frame coordinates), the span along it, how far round, and boss or hole. */
function cylindersOf(F, B, patches, tol) {
  const out = [];
  for (const p of patches.filter((x) => x.kind === 'cylinder')) {
    const a = norm(p.model.a), k = axisOf(B, a);
    if (k < 0) throw new Plain('tilted');
    const c = B.map((e) => dot(p.model.c, e)), sign = Math.sign(dot(B[k], a));
    const ends = [p.model.z0, p.model.z1].map((z) => c[k] + sign * z).sort((x, y) => x - y);
    let turn = 0;
    const r = p.model.r;
    for (const t of F.tris) {
      const q = B.map((e) => dot(t.c, e)), d = q.map((x, i) => (i === k ? 0 : x - c[i])), l = len(d);
      if (q[k] < ends[0] - tol || q[k] > ends[1] + tol || Math.abs(l - r) > Math.max(tol, 0.02 * r) + r * 0.02) continue;
      const n = B.map((e) => dot(t.n, e)), m = dot(n, d) / (l || 1);
      if (Math.abs(n[k]) < 0.3 && Math.abs(m) > 0.9) turn += Math.sign(m) * t.area;
    }
    if (!turn) throw new Plain('unread');
    const cyl = { k, c, r, lo: ends[0], hi: ends[1], deg: p.model.spanDeg, convex: turn > 0, area: p.area };
    // one round surface found in two or more pieces
    const same = out.find((x) => x.k === k && x.convex === cyl.convex && Math.abs(x.r - r) <= Math.max(tol, 0.02 * r)
      && Math.hypot(...[0, 1, 2].filter((i) => i !== k).map((i) => x.c[i] - c[i])) <= Math.max(tol, 0.02 * r) && x.lo <= cyl.hi + tol && cyl.lo <= x.hi + tol);
    if (same) { const w = same.area + p.area; same.r = (same.r * same.area + r * p.area) / w; same.c = same.c.map((x, i) => (x * same.area + c[i] * p.area) / w); same.area = w; same.deg = Math.min(360, same.deg + cyl.deg); same.lo = Math.min(same.lo, cyl.lo); same.hi = Math.max(same.hi, cyl.hi); } else out.push(cyl);
  }
  return out;
}

/**
 * The faces the features are read from. The large flat faces are found first, with nothing else to compete for their triangles (a
 * flat face can pass for a very wide cylinder); the round faces are then fitted to the triangles that are not on a flat face.
 */
function facesFor(N, F, mesh, tol) {
  const flat = N.reverse.fit(mesh, { tol, cylinders: false, spheres: false, cones: false, tori: false, blends: false, varFillets: false, freeform: false, minShare: 0.015, maxPatches: 40 }).patches.filter((p) => p.kind === 'plane');
  const taken = new Set(planesOf(F, flat, tol).flatMap((p) => p.tris));
  const rest = F.tris.filter((t) => !taken.has(t));
  if (!rest.length) return { patches: flat, stats: flat };
  const indices = Uint32Array.from(rest.flatMap((t) => t.v)), positions = Float64Array.from(F.P.flat());
  const round = N.reverse.fit({ positions, indices }, { tol, freeform: false, varFillets: false, tori: false, cones: false, maxPatches: 64 }).patches.filter((p) => p.kind === 'cylinder' || p.kind === 'sphere');
  return { patches: [...flat, ...round] };
}

/** The faces, read as a base shape with bosses, holes and rounds. All numbers are in the frame B. */
function readFeatures(F, patches, tol) {
  const planes = planesOf(F, patches, tol), B = frameOf(planes), cyls = cylindersOf(F, B, patches, tol);
  const near = (a, b, t = tol) => Math.abs(a - b) <= t;
  const flat = planes.map((p) => {
    const k = axisOf(B, p.n);
    if (k < 0) throw new Plain('tilted');
    let d = 0, w = 0;
    for (const t of p.tris) { d += dot(t.c, B[k]) * t.area; w += t.area; }
    const pts = p.tris.flatMap((t) => t.v.map((i) => B.map((e) => dot(F.P[i], e))));
    return { k, s: Math.sign(dot(p.n, B[k])), d: d / w, pts, area: p.area };
  });
  const full = cyls.filter((c) => c.deg >= 340), part = cyls.filter((c) => c.deg < 340);
  // a flat end of a round feature: every corner of it inside that circle, at one of its ends
  const capOf = (pl) => full.find((c) => c.k === pl.k && (near(pl.d, c.lo, 3 * tol) || near(pl.d, c.hi, 3 * tol))
    && pl.pts.every((q) => Math.hypot(...[0, 1, 2].filter((i) => i !== c.k).map((i) => q[i] - c.c[i])) <= c.r + 2 * tol));
  const walls = flat.filter((pl) => !capOf(pl));
  /** Is there a flat disk of `c` at height z, and which way does it look (+1 / -1, else 0)? Read from the mesh itself: the fitter
   *  leaves very small faces (the floor of a small hole) unfitted. */
  const disk = (c, z) => {
    let area = 0, way = 0;
    for (const t of F.tris) {
      const n = dot(t.n, B[c.k]);
      if (Math.abs(n) < 0.99 || Math.abs(dot(t.c, B[c.k]) - z) > 3 * tol) continue;
      if (t.v.some((i) => Math.hypot(...[0, 1, 2].filter((a) => a !== c.k).map((a) => dot(F.P[i], B[a]) - c.c[a])) > c.r + 3 * tol)) continue;
      area += t.area; way += Math.sign(n) * t.area;
    }
    return area >= 0.8 * Math.PI * c.r * c.r ? Math.sign(way) : 0;
  };
  const faces = new Map();   // 'k+' / 'k-' → offset along the frame's axis
  for (const pl of walls) {
    const key = pl.k + (pl.s > 0 ? '+' : '-');
    if (faces.has(key) && !near(faces.get(key).d, pl.d, 3 * tol)) throw new Plain('steps');
    const was = faces.get(key), w = (was?.area || 0) + pl.area;
    faces.set(key, { k: pl.k, s: pl.s, d: was ? (was.d * was.area + pl.d * pl.area) / w : pl.d, area: w });
  }
  const F2 = (k, s) => faces.get(k + (s > 0 ? '+' : '-'))?.d;
  let base = null;
  const holes = [], bosses = [], used = new Set();
  if (faces.size === 6) {
    base = { type: 'box', lo: [0, 1, 2].map((k) => F2(k, -1)), hi: [0, 1, 2].map((k) => F2(k, 1)) };
    if (base.lo.some((v, k) => !(base.hi[k] - v > 4 * tol))) throw new Plain('unread');
  } else {
    // a round bar: one full outer cylinder whose two ends are flat, and nothing else flat round it
    const bar = full.filter((c) => c.convex).sort((a, b) => b.r - a.r)[0];
    if (!bar || walls.length || disk(bar, bar.lo) !== -1 || disk(bar, bar.hi) !== 1) throw new Plain('no_box');
    base = { type: 'cylinder', k: bar.k, c: bar.c, r: bar.r, lo: bar.lo, hi: bar.hi };
    used.add(bar);
  }
  // openings: the flat places a hole can start or end on in a direction (a face of the base, or the end of a boss)
  for (const c of full.filter((x) => x.convex && !used.has(x))) {
    if (base.type !== 'box') throw new Plain('unread');
    const s = near(c.lo, base.hi[c.k], 3 * tol) ? 1 : near(c.hi, base.lo[c.k], 3 * tol) ? -1 : 0;
    const end = s > 0 ? c.hi : c.lo;
    if (!s || disk(c, end) !== s) throw new Plain('boss');
    const from = s > 0 ? base.hi[c.k] : base.lo[c.k];
    bosses.push({ k: c.k, s, c: c.c, r: c.r, from, height: Math.abs(end - from) });
  }
  const openings = (k, s) => [
    base.type === 'box' ? F2(k, s) : base.k === k ? (s > 0 ? base.hi : base.lo) : undefined,
    ...bosses.filter((b) => b.k === k && b.s === s).map((b) => b.from + s * b.height),
  ].filter((v) => v !== undefined);
  for (const c of full.filter((x) => !x.convex)) {
    const top = openings(c.k, 1).find((v) => near(v, c.hi, 3 * tol)), bot = openings(c.k, -1).find((v) => near(v, c.lo, 3 * tol));
    if (top !== undefined && bot !== undefined) { holes.push({ k: c.k, s: 1, c: c.c, r: c.r, from: top, depth: top - bot, through: true }); continue; }
    const s = top !== undefined ? 1 : bot !== undefined ? -1 : 0, from = s > 0 ? top : bot;
    const floor = s > 0 ? c.lo : c.hi;
    if (!s || disk(c, floor) !== s) throw new Plain('hole');
    holes.push({ k: c.k, s, c: c.c, r: c.r, from, depth: Math.abs(from - floor), through: false });
  }
  // rounds: an outer quarter cylinder along an edge of the box, its axis one radius in from both faces
  const rounds = [];
  for (const c of part) {
    if (!c.convex || base.type !== 'box' || c.deg < 55 || c.deg > 125) throw new Plain('round');
    const edge = [c.k];
    for (const i of [0, 1, 2].filter((x) => x !== c.k)) {
      const s = [-1, 1].find((x) => Math.abs(c.c[i] - ((x > 0 ? base.hi[i] : base.lo[i]) - x * c.r)) <= Math.max(3 * tol, 0.05 * c.r));
      if (!s) throw new Plain('round');
      edge.push({ i, s });
    }
    if (!rounds.some((r) => r.k === c.k && r.sides.every((q, n) => q.i === edge[n + 1].i && q.s === edge[n + 1].s))) rounds.push({ k: c.k, sides: edge.slice(1), r: c.r, area: c.area });
  }
  if (rounds.length) {
    const rs = rounds.map((r) => r.r), mean = rounds.reduce((a, r) => a + r.r * r.area, 0) / rounds.reduce((a, r) => a + r.area, 0);
    if (Math.max(...rs) - Math.min(...rs) > Math.max(2 * tol, 0.05 * mean)) throw new Plain('radii');
    for (const r of rounds) r.r = mean;
  }
  // whatever else was fitted must be the small ball corners of those rounds; a face left unexplained keeps the body whole
  let total = 0; for (const t of F.tris) total += t.area;
  const extra = patches.filter((p) => p.kind !== 'plane' && p.kind !== 'cylinder');
  for (const p of extra) {
    const corner = rounds.length && p.area < 0.02 * total && (p.kind === 'sphere' ? Math.abs(p.model.r - rounds[0].r) <= Math.max(3 * tol, 0.1 * rounds[0].r) : p.area < 0.003 * total);
    if (!corner) throw new Plain('free_face');
  }
  return { B, base, bosses, holes, rounds };
}

// ------------------------------------------------------------------------------------------------ building the features

/** The frame a feature on a plane is placed in (as vec.js frameFor). */
function planeFrame(n, p) {
  const z = norm(n), x = Math.abs(z[1]) > 0.9 ? norm(sub([1, 0, 0], mul(z, z[0]))) : norm(cross([0, 1, 0], z));
  return { o: mul(z, dot(p, z)), x, y: cross(z, x), n: z };
}
const inPlane = (f, p) => { const d = sub(p, f.o); return [tidy(dot(d, f.x)), tidy(dot(d, f.y))]; };
const planeRef = (n, p) => (Math.abs(n[1] - 1) < 1e-12 && Math.abs(dot(p, n)) < 1e-4 ? { kind: 'base', name: 'top' } : { kind: 'fixed', o: mul(n, tidy(dot(p, n))).map((v) => tidy(v, 6)), n: n.map((v) => tidy(v, 9)) });

/**
 * The features as a part. Two forms of the same solid: shapes (box, cylinder: what the script shows) or sketches with Extrude and
 * Hole (what the exact kernel builds, for the STEP file). → the part, its rounds placed on the faces by their directions.
 */
function partOf(env, R, name, sketched) {
  const { P, K, M } = env, { B, base } = R;
  const world = (q) => add(add(mul(B[0], q[0]), mul(B[1], q[1])), mul(B[2], q[2]));
  const part = P.newPart(name);
  part.resolution = 256;
  const sketch = (ref, entities) => P.addFeature(part, 'sketch', { plane: ref, sketch: { entities, constraints: [] } });
  const named = (f, label) => { let n = 1; while (part.features.some((x) => x !== f && x.name === label + n)) n++; f.name = label + n; return f; };

  /** A cylinder from the point `at` (frame coordinates) going `dir` (world) out of the plane with normal `face`. */
  const bar = (at, face, r, height, op, label) => {
    const p = world(at), ref = planeRef(face, p), fr = planeFrame(face, p), uv = inPlane(fr, p);
    if (!sketched) return named(P.addFeature(part, 'shape', { kind: 'cylinder', diameter: tidy(2 * r), height: tidy(height), plane: ref, at: uv, op, reverse: false }), label);
    if (op === 'cut') {
      const sk = sketch(ref, [{ id: 'p1', type: 'point', x: uv[0], y: uv[1] }]);
      return named(P.addFeature(part, 'hole', { sketch: sk.id, d: tidy(2 * r), through: false, depth: tidy(height) }), label);
    }
    const sk = sketch(ref, [{ id: 'p1', type: 'point', x: uv[0], y: uv[1] }, { id: 'c1', type: 'circle', c: 'p1', r: tidy(r) }]);
    return named(P.addFeature(part, 'extrude', { sketch: sk.id, depth: tidy(height), op }), label);
  };

  if (base.type === 'cylinder') {
    const at = base.c.slice(); at[base.k] = base.lo;
    bar(at, B[base.k], base.r, base.hi - base.lo, 'add', 'Cylinder');
  } else {
    const size = [0, 1, 2].map((k) => base.hi[k] - base.lo[k]);
    const foot = [(base.lo[0] + base.hi[0]) / 2, base.lo[1], (base.lo[2] + base.hi[2]) / 2], p = world(foot), fr = planeFrame(B[1], p);
    let angle = Math.atan2(dot(B[0], fr.y), dot(B[0], fr.x)) * 180 / Math.PI, long = size[0], wide = size[2];
    while (angle > 90) angle -= 180;
    while (angle <= -90) angle += 180;
    if (Math.abs(Math.abs(angle) - 90) < 0.02) { angle = 0; [long, wide] = [wide, long]; }
    if (Math.abs(angle) < 0.02) angle = 0;
    const ref = planeRef(B[1], p), at = inPlane(fr, p);
    if (!sketched) named(P.addFeature(part, 'shape', { kind: 'box', length: tidy(long, 3), width: tidy(wide, 3), height: tidy(size[1], 3), plane: ref, at, angle: tidy(angle), op: 'add', reverse: false }), 'Box');
    else {
      const c = Math.cos(angle * Math.PI / 180), s = Math.sin(angle * Math.PI / 180);
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v], i) => ({ id: 'p' + (i + 1), type: 'point', x: tidy(at[0] + c * u * long / 2 - s * v * wide / 2), y: tidy(at[1] + s * u * long / 2 + c * v * wide / 2) }));
      const sk = sketch(ref, [...pts, ...pts.map((q, i) => ({ id: 'l' + (i + 1), type: 'line', p1: q.id, p2: 'p' + ((i + 1) % 4 + 1) }))]);
      named(P.addFeature(part, 'extrude', { sketch: sk.id, depth: tidy(size[1]) }), 'Box');
    }
  }
  if (R.rounds.length) {
    const r = tidy(R.rounds[0].r, 3);
    if (R.rounds.length === 12) named(P.addFeature(part, 'fillet', { r, edgeRule: 'sharp' }), 'Round');
    else {
      // the box's faces by the way they look
      const built = K.regenerate(part, M), list = (built.faces || []).filter((f) => f.n);
      const face = (i, s) => { const want = mul(B[i], s); const f = list.find((x) => dot(x.n, want) > 0.999); if (!f) throw new Plain('unread'); return f.name; };
      const edges = R.rounds.map((e) => ({ faces: e.sides.map((q) => face(q.i, q.s)) }));
      named(P.addFeature(part, 'fillet', { r, edges }), 'Round');
    }
  }
  for (const b of R.bosses) { const at = b.c.slice(); at[b.k] = b.from; bar(at, mul(B[b.k], b.s), b.r, b.height, 'add', 'Boss'); }
  for (const h of R.holes) {
    const at = h.c.slice(); at[h.k] = h.from;
    const f = bar(at, mul(B[h.k], h.s), h.r, h.depth, 'cut', 'Hole');
    if (sketched && h.through) { f.through = true; }
  }
  return part;
}

// ------------------------------------------------------------------------------------------------ checking and the whole run

/** The box corners where two or more rounds meet (frame B): the mesh kernel mitres them, a scan or an exact solid rounds them. */
function corners(R) {
  if (R.base.type !== 'box' || !R.rounds.length) return [];
  const out = [];
  for (let m = 0; m < 8; m++) {
    const s = [0, 1, 2].map((k) => (m & (1 << k) ? 1 : -1));
    const n = R.rounds.filter((e) => e.sides.every((q) => s[q.i] === q.s)).length;
    if (n < 2) continue;
    out.push({ n, p: [0, 1, 2].reduce((a, k) => add(a, mul(R.B[k], s[k] > 0 ? R.base.hi[k] : R.base.lo[k])), [0, 0, 0]), r: R.rounds[0].r });
  }
  return out;
}

/** Every length of the features to `d` decimals, where that moves it by no more than `slack`. */
function rounded(R, d, slack) {
  const n = (v) => { const r = Number(v.toFixed(d)) + 0; return Math.abs(r - v) <= slack ? r : v; };
  const one = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, ['lo', 'hi', 'c', 'r', 'from', 'depth', 'height'].includes(k) ? (Array.isArray(v) ? v.map(n) : n(v)) : v]));
  return { B: R.B, base: one(R.base), bosses: R.bosses.map(one), holes: R.holes.map(one), rounds: R.rounds.map(one) };
}

/** The largest distance from the mesh's vertices (at most 1500 of them) to the rebuilt triangles. */
function deviation(F, mesh, skip = () => false) {
  const P = mesh.positions, I = mesh.indices, T = [];
  const at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let t = 0; t < I.length; t += 3) {
    const a = at(I[t]), b = at(I[t + 1]), c = at(I[t + 2]), ab = sub(b, a), ac = sub(c, a), m = mul(add(add(a, b), c), 1 / 3);
    T.push({ a, b, c, ab, ac, m, rad: Math.max(len(sub(a, m)), len(sub(b, m)), len(sub(c, m))) });
  }
  const closest = (p, t) => {   // Ericson, closest point on a triangle
    const ap = sub(p, t.a), d1 = dot(t.ab, ap), d2 = dot(t.ac, ap);
    if (d1 <= 0 && d2 <= 0) return t.a;
    const bp = sub(p, t.b), d3 = dot(t.ab, bp), d4 = dot(t.ac, bp);
    if (d3 >= 0 && d4 <= d3) return t.b;
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(t.a, mul(t.ab, d1 / (d1 - d3)));
    const cp = sub(p, t.c), d5 = dot(t.ab, cp), d6 = dot(t.ac, cp);
    if (d6 >= 0 && d5 <= d6) return t.c;
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(t.a, mul(t.ac, d2 / (d2 - d6)));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(t.b, mul(sub(t.c, t.b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
    const k = 1 / (va + vb + vc);
    return add(t.a, add(mul(t.ab, vb * k), mul(t.ac, vc * k)));
  };
  const step = Math.max(1, Math.ceil(F.P.length / 1500));
  let worst = 0;
  for (let i = 0; i < F.P.length; i += step) {
    const p = F.P[i]; let best = Infinity;
    if (skip(p)) continue;
    for (const t of T) if (len(sub(p, t.m)) - t.rad < best) { const d = len(sub(p, closest(p, t))); if (d < best) best = d; }
    worst = Math.max(worst, best);
  }
  return worst;
}

const volumeOf = (env, part) => {
  const r = env.K.regenerate(part, env.M);
  const bad = [...(r.results?.values?.() || [])].find((x) => x.status === 'error' || x.status === 'skipped');
  if (bad || !r.stats || !r.mesh) throw new Plain('rebuild', { why: bad?.message || '' });
  return { volume: r.stats.volume, mesh: r.mesh, bodies: r.stats.bodies };
};

/** What was fitted, as the report says it: the faces by kind and their measured distance from the mesh. */
function summary(patches, unfitted = 0) {
  const kinds = {}; let n = 0, ss = 0, max = 0;
  for (const p of patches) {
    const k = p.blend ? 'round' : p.kind; kinds[k] = (kinds[k] || 0) + 1;
    n += p.stats.n; ss += p.stats.rms * p.stats.rms * p.stats.n; max = Math.max(max, p.stats.max);
  }
  const list = patches.map((p) => ({ name: p.name, kind: p.blend ? 'round' : p.kind, radius: p.kind !== 'freeform' && p.model && p.model.r !== undefined ? p.model.r : null, max: p.stats.max }));
  return { faces: patches.length, list, kinds, rms: n ? Math.sqrt(ss / n) : null, max: n ? max : null, unfitted };
}

export async function meshToSolid(mesh, env) {
  const { N, t } = env, name = String(env.name || 'part').slice(0, 80), stepName = env.stepName || (name.replace(/[^A-Za-z0-9 _.-]+/g, '_') || 'part') + '.step';
  const F = meshFacts(mesh);
  const tol = env.tol > 0 ? env.tol : Math.min(0.2, Math.max(0.01, F.size * 8e-4));
  const out = { ok: false, kind: 'import', why: null, vars: {}, tol, mesh: { triangles: F.tris.length, volume: F.volume, closed: F.closed, size: F.size }, fit: null, stitched: { ok: false, volume: null }, features: null, rebuilt: null, part: null, script: '', step: null, stepKind: null, stepName };

  // 1. fit and stitch (the same two commands as Surfaces > Scan)
  const scan = { positions: mesh.positions, indices: mesh.indices };
  let doc = null, patches = [], solidId = null;
  try {
    const res = N.reverse.fit(scan, { tol, maxPatches: 64 });
    patches = res.patches;
    out.fit = summary(patches, res.unfitted.length);
    doc = N.reverse.intoDoc(N.doc, N.doc.newDoc(), res).doc;
    const st = N.tools.run(doc, 'scan.solid', { gap: Math.max(0.5, 5 * tol) }, { scan });
    doc = st.doc; solidId = N.solid.solids(doc)[0]?.id ?? null;
    out.stitched = { ok: solidId !== null, volume: st.report.volume ?? null };
  } catch (e) { if (!e || !e.code) throw e; out.stitched.why = e.code; }

  // 2. and 3. features, rebuilt and measured
  try {
    if (!F.closed) throw new Plain('open');
    if (F.volume <= 0) throw new Plain('inside_out');
    let faces;
    try { faces = facesFor(N, F, scan, tol).patches; } catch (e) { if (!e || !e.code) throw e; faces = []; }
    if (!faces.length) throw new Plain('no_faces');
    const R = readFeatures(F, faces, tol);
    // the numbers as measured first; where the kernel leaves a sliver with them, rounded as far as the tolerance allows
    let part, built, used = R;
    for (const d of [3, 2, 1]) {
      used = rounded(R, d, Math.max(tol, 0.02));
      part = partOf(env, used, name, false); built = volumeOf(env, part);
      if (built.bodies === 1) break;
    }
    const diff = Math.abs(built.volume - F.volume) / F.volume, at = corners(used), dev = deviation(F, built.mesh, (p) => at.some((c) => len(sub(p, c.p)) < 1.8 * c.r));
    // where three rounds meet the mesh may be a ball and the script's corner a miter: the volume between the two is known exactly
    const balls = faces.some((p) => p.kind === 'sphere') ? at.filter((c) => c.n === 3).length : 0;
    const ballDiff = balls ? Math.abs(built.volume - balls * (2 - Math.SQRT2 - Math.PI / 6) * used.rounds[0].r ** 3 - F.volume) / F.volume : null;
    out.rebuilt = { volume: built.volume, diff, dev, corners: at.length, ballDiff };
    if (diff > VOLUME_LIMIT && !(balls && ballDiff <= VOLUME_LIMIT)) throw new Plain('volume', { diff: tidy(diff * 100, 3) });
    if (dev > Math.max(4 * tol, 0.003 * F.size)) throw new Plain('apart', { dev: tidy(dev, 3) });
    out.ok = true; out.kind = 'features'; out.part = part;
    out.fit = summary(faces);
    const U = used;
    out.features = { base: U.base.type, size: U.base.type === 'box' ? [0, 2, 1].map((k) => U.base.hi[k] - U.base.lo[k]) : [2 * U.base.r, U.base.hi - U.base.lo],
      holes: U.holes.map((h) => ({ d: 2 * h.r, depth: h.depth, through: h.through })), bosses: U.bosses.map((b) => ({ d: 2 * b.r, height: b.height })), rounds: U.rounds.length ? { r: U.rounds[0].r, edges: U.rounds.length } : null };
    out.script = env.partToScript(part, { comment: false, notes: [t('meshsolid.script.features', { diff: tidy(diff * 100, 3) })] }).text;
    if (env.step) {
      // the STEP comes from the same features built on the exact kernel, checked to be the same solid
      try {
        const twin = partOf(env, used, name, true), tv = volumeOf(env, twin);
        if (Math.abs(tv.volume - built.volume) / built.volume <= VOLUME_LIMIT) {
          const s = await env.step(twin, name);
          if (s && s.ok) { out.step = s.text; out.stepKind = 'exact'; }
        }
      } catch (e) { out.stepError = String(e?.message || e); }   // the features stand; the STEP below is made another way
    }
  } catch (e) { if (!(e instanceof Plain)) throw e; out.why = e.why; out.vars = e.vars; out.features = null; }

  // the fitted, stitched faces as STEP (Z up, as the app's other STEP files), when there is no exact one
  const close = out.stitched.ok && Math.abs(out.stitched.volume - F.volume) <= 0.005 * Math.abs(F.volume);
  if (!out.step && solidId !== null && close) {
    try {
      const up = N.solid.transform(doc, solidId, Y_TO_Z);
      out.step = N.step.writeStep(up.doc || up, { name }); out.stepKind = 'fitted';
    } catch (e) { if (!e || !e.code) throw e; }
  }
  // no fitted solid (or one that strays from the mesh): the mesh itself, its triangles as the faces of the solid
  if (!out.step && F.closed && F.volume > 0 && env.faceted) { out.step = env.faceted(mesh, name); out.stepKind = 'faceted'; }
  if (out.kind === 'import') {
    // one import line: the body from the STEP file beside the script, or (when no solid closed) the mesh itself inside the script
    out.ok = out.step !== null;
    const why = t('meshsolid.why.' + (out.why || 'unread'), out.vars);
    if (out.step) {
      out.script = ['pcscript 1', `# ${t('meshsolid.script.import', { why })}`, `part ${JSON.stringify(name)}`, '', 'import Imported1', `  step-file ${JSON.stringify(stepName)}`, ''].join('\n');   // i18n-ignore: pcscript file text
    } else if (env.meshPart) {
      out.part = env.meshPart(name, mesh);
      out.script = env.partToScript(out.part, { comment: false, notes: [t('meshsolid.script.mesh', { why })] }).text;
    }
  }
  return out;
}

/** One sentence per fitted face: the surface found and its largest distance from the mesh, as measured. */
export function faceText(res, t, num = (v, d = 3) => String(Number(v.toFixed(d)))) {
  return (res.fit?.list || []).map((f) => t(f.radius === null ? 'meshsolid.face' : 'meshsolid.face_round', { name: f.name, kind: t('meshsolid.one.' + f.kind), r: f.radius === null ? '' : num(f.radius, 3), max: num(f.max, 4) }));
}

/** The report as sentences, in the order they are read. `num` writes a number in the person's language. */
export function reportText(res, t, num = (v, d = 3) => String(Number(v.toFixed(d)))) {
  const out = [];
  out.push(t('meshsolid.report.mesh', { n: res.mesh.triangles, volume: num(res.mesh.volume, 1) }));
  if (res.fit && res.fit.faces) {
    out.push(t('meshsolid.report.fit', { n: res.fit.faces, list: Object.entries(res.fit.kinds).map(([k, n]) => `${n} ${t('meshsolid.kind.' + k)}`).join(', ') }));
    if (res.fit.rms !== null) out.push(t('meshsolid.report.error', { rms: num(res.fit.rms, 4), max: num(res.fit.max, 4), tol: num(res.tol, 4) }));
  }
  if (res.stitched.ok) out.push(t('meshsolid.report.stitched', { volume: num(res.stitched.volume, 1) }));
  else if (!res.features) out.push(t('meshsolid.report.open'));
  if (res.features) {
    const f = res.features;
    out.push(t('meshsolid.report.base.' + f.base, { size: f.size.map((v) => num(v, 3)).join(' × ') }));
    for (const h of f.holes) out.push(h.through ? t('meshsolid.report.hole', { d: num(h.d, 3) }) : t('meshsolid.report.blind', { d: num(h.d, 3), depth: num(h.depth, 3) }));
    for (const b of f.bosses) out.push(t('meshsolid.report.boss', { d: num(b.d, 3), height: num(b.height, 3) }));
    if (f.rounds) out.push(t('meshsolid.report.rounds', { r: num(f.rounds.r, 3), n: f.rounds.edges }));
    out.push(t('meshsolid.report.rebuilt', { volume: num(res.rebuilt.volume, 1), diff: num(res.rebuilt.diff * 100, 3), dev: num(res.rebuilt.dev, 3) }));
    if (res.rebuilt.corners) out.push(t('meshsolid.report.corners', { n: res.rebuilt.corners }));
    if (res.rebuilt.ballDiff !== null && res.rebuilt.ballDiff < res.rebuilt.diff) out.push(t('meshsolid.report.ball', { diff: num(res.rebuilt.ballDiff * 100, 3) }));
  } else out.push(t('meshsolid.report.whole', { why: t('meshsolid.why.' + (res.why || 'unread'), res.vars) }));
  out.push(res.stepKind === 'exact' ? t('meshsolid.report.step_exact') : res.stepKind === 'fitted' ? t('meshsolid.report.step_fitted') : res.stepKind === 'faceted' ? t('meshsolid.report.step_faceted') : t('meshsolid.report.step_none'));
  return out;
}
