/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rivet-nut.js — rivet nuts (blind threaded sleeves squeezed onto a thin wall), 0.15 MW.734. DOM-free, no imports.
 *
 * The table is NOT a standard: rivet nuts differ from maker to maker. These are our own typical starting sizes for
 * round-body, flat-flange steel rivet nuts; check the maker's sheet. mm:
 *   hole    the hole in the wall (the body diameter plus 0.1)
 *   flange  flange diameter            flangeH  flange height
 *   length  body length of the short grip range; the longer range has a body LONG_EXTRA longer
 *   grips   the wall thicknesses each body holds, [thinnest, thickest], in order and touching
 *
 * The Hole type "rivetnut" keeps `grip` only when the person picks a range by hand (0 = short, 1 = long); without it the
 * range is worked out from the wall on every rebuild and never stored.
 */
export const RIVET_NUTS = {
  M3: { thread: 3, hole: 5.0, flange: 7.5, flangeH: 0.8, length: 9.0, grips: [[0.5, 2.0], [2.0, 3.5]] },
  M4: { thread: 4, hole: 6.0, flange: 9.0, flangeH: 0.8, length: 10.5, grips: [[0.5, 2.5], [2.5, 4.5]] },
  M5: { thread: 5, hole: 7.0, flange: 10.0, flangeH: 1.0, length: 12.0, grips: [[0.5, 3.0], [3.0, 5.5]] },
  M6: { thread: 6, hole: 9.0, flange: 13.0, flangeH: 1.5, length: 14.5, grips: [[0.5, 3.0], [3.0, 5.5]] },
  M8: { thread: 8, hole: 11.0, flange: 16.0, flangeH: 1.5, length: 16.5, grips: [[0.5, 3.0], [3.0, 5.5]] },
  M10: { thread: 10, hole: 13.0, flange: 19.0, flangeH: 2.0, length: 20.0, grips: [[1.0, 3.5], [3.5, 6.0]] },
};
export const RIVET_SIZES = Object.keys(RIVET_NUTS);
export const rivetNut = (size) => (Object.hasOwn(RIVET_NUTS, size) ? RIVET_NUTS[size] : null);
export const LONG_EXTRA = 2;
export const BLIND_SPARE = 1;
export const rivetBody = (size, grip = 0) => +(RIVET_NUTS[size].length + (grip === 1 ? LONG_EXTRA : 0)).toFixed(4);
export const rivetBodyD = (size) => +(RIVET_NUTS[size].hole - 0.1).toFixed(4);
export const usesRivetNut = (part) => part.features.some((f) => f.type === 'hole' && f.kind === 'rivetnut');
/** A grip figure as it is written: at least one decimal ("3.0", "0.5"). */
export const gripText = (v) => (Math.abs(v * 10 - Math.round(v * 10)) < 1e-9 ? v.toFixed(1) : String(+v.toFixed(3)));
const num = (v) => String(+v.toFixed(2));

/** Mesh points come as 32-bit numbers: lengths are compared with this slack (mm). */
const TOL = 1e-4;

/**
 * The wall and the edge distance at one hole. mesh = { positions (x, y, z …), indices }, o = the hole's centre on the sketch
 * plane, din = unit direction into the material. → { wall (from where the line enters the material to where it first comes
 * out, or null), entry, exit (distances from o), edge (in-plane distance from the centre to the nearest edge of the entry face, or null) }.
 */
export function measureHole(mesh, o, din) {
  const P = mesh.positions, I = mesh.indices;
  const seed = Math.abs(din[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let ex = cr(din, seed); const l = Math.hypot(...ex); ex = ex.map((v) => v / l);
  const ey = cr(din, ex);
  const nv = P.length / 3, q = new Float64Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    const x = P[i * 3] - o[0], y = P[i * 3 + 1] - o[1], z = P[i * 3 + 2] - o[2];
    q[i * 3] = x * ex[0] + y * ex[1] + z * ex[2];
    q[i * 3 + 1] = x * ey[0] + y * ey[1] + z * ey[2];
    q[i * 3 + 2] = x * din[0] + y * din[1] + z * din[2];
  }
  const hits = [];   // [distance along din, leaves the material]
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const area = (q[b] - q[a]) * (q[c + 1] - q[a + 1]) - (q[c] - q[a]) * (q[b + 1] - q[a + 1]);   // > 0: the face looks along din
    if (Math.abs(area) < 1e-12) continue;
    const wa = (q[b] * q[c + 1] - q[c] * q[b + 1]) / area, wb = (q[c] * q[a + 1] - q[a] * q[c + 1]) / area, wc = 1 - wa - wb;
    if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
    hits.push([wa * q[a + 2] + wb * q[b + 2] + wc * q[c + 2], area > 0]);
  }
  hits.sort((x, y) => x[0] - y[0]);
  const enter = hits.find(([w, out]) => !out && w >= -1e-3);
  const firstOut = hits.find(([w, out]) => out && w > 1e-6);
  // a sketch plane inside the material: the way out comes before any way in
  const inside = firstOut && (!enter || firstOut[0] < enter[0] - TOL);
  const entry = inside ? 0 : enter ? enter[0] : null;
  const exit = entry === null ? null : hits.find(([w, out]) => out && w > entry + TOL)?.[0] ?? null;
  return { wall: exit === null ? null : exit - entry, entry, exit, edge: inside || entry === null ? null : faceEdge(q, I, entry) };
}

/** Distance in the face's plane from (0, 0) to the nearest edge of the flat face at distance `at` that faces back along the hole. */
function faceEdge(q, I, at) {
  const edges = new Map();
  let under = false;
  const key = (i) => `${Math.round(q[i] * 1e4)},${Math.round(q[i + 1] * 1e4)}`;   // i18n-ignore: a vertex key
  for (let t = 0; t < I.length; t += 3) {
    const v = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
    if (v.some((i) => Math.abs(q[i + 2] - at) > 1e-3)) continue;
    const [a, b, c] = v;
    const area = (q[b] - q[a]) * (q[c + 1] - q[a + 1]) - (q[c] - q[a]) * (q[b + 1] - q[a + 1]);
    if (!(area < -1e-12)) continue;
    const wa = (q[b] * q[c + 1] - q[c] * q[b + 1]) / area, wb = (q[c] * q[a + 1] - q[a] * q[c + 1]) / area;
    if (wa >= -1e-6 && wb >= -1e-6 && 1 - wa - wb >= -1e-6) under = true;
    for (const [i, j] of [[a, b], [b, c], [c, a]]) {
      const ki = key(i), kj = key(j);
      if (ki === kj) continue;
      const k = ki < kj ? ki + '|' + kj : kj + '|' + ki;
      const e = edges.get(k); if (e) e.n++; else edges.set(k, { n: 1, i, j });
    }
  }
  if (!under) return null;
  let best = Infinity;
  for (const { n, i, j } of edges.values()) {
    if (n !== 1) continue;
    const dx = q[j] - q[i], dy = q[j + 1] - q[i + 1], l2 = dx * dx + dy * dy;
    const s = l2 > 0 ? Math.max(0, Math.min(1, -(q[i] * dx + q[i + 1] * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(q[i] + s * dx, q[i + 1] + s * dy));
  }
  return Number.isFinite(best) ? best : null;
}

const holds = ([lo, hi], a, b) => a >= lo - TOL && b <= hi + TOL;

/**
 * What the feature says after a rebuild. f = the hole, marks = one measureHole() per point, depth = the hole's depth,
 * t = the language function. → { size, grip (0 | 1 | null: the range in force), range ([lo, hi] | null), picked, wall (the
 * thinnest measured, or null), note, warnings: [] }.
 */
export function rivetReport(f, marks, depth, t) {
  const R = RIVET_NUTS[f.screw], picked = f.grip === 0 || f.grip === 1;
  const out = { size: f.screw, grip: picked ? f.grip : null, range: picked ? R.grips[f.grip] : null, picked, wall: null, note: '', warnings: [] };
  const words = ([lo, hi]) => ({ lo: gripText(lo), hi: gripText(hi) });
  // the walls the hole comes out of (a blind hole that stays inside a thick part has none to grip)
  const walls = marks.filter((m) => m.wall !== null && (f.through || depth >= m.exit - TOL)).map((m) => m.wall);
  if (!marks.length || marks.some((m) => m.wall === null)) out.warnings.push(t('app.hole.rivet_unmeasured'));
  else if (!walls.length) out.note = t('app.hole.rivet_blind');
  if (walls.length) {
    const min = Math.min(...walls), max = Math.max(...walls), [lo, hi] = [R.grips[0][0], R.grips[R.grips.length - 1][1]];
    out.wall = min;
    const said = max - min > TOL ? t('app.hole.rivet_walls', { min: num(min), max: num(max) }) : num(min);
    if (!picked) { const i = R.grips.findIndex((g) => holds(g, min, max)); if (i >= 0) { out.grip = i; out.range = R.grips[i]; } }
    if (out.range && holds(out.range, min, max)) out.note = t(picked ? 'app.hole.rivet_picked' : 'app.hole.rivet_chosen', { ...words(out.range), wall: said });
    else if (min < lo - TOL) out.warnings.push(t('app.hole.rivet_thin', { wall: num(min), lo: gripText(lo), short: num(lo - min) }));
    else if (max > hi + TOL) out.warnings.push(t('app.hole.rivet_thick', { wall: num(max), hi: gripText(hi), over: num(max - hi) }));
    else if (picked) out.warnings.push(t('app.hole.rivet_not_held', { ...words(out.range), wall: said }));
    else out.warnings.push(t('app.hole.rivet_mixed', { wall: said }));
  }
  const edges = marks.map((m) => m.edge).filter((v) => v !== null);
  if (edges.length && Math.min(...edges) < R.flange - 1e-3) out.warnings.push(t('app.hole.rivet_edge', { edge: num(Math.min(...edges)), flange: num(R.flange) }));
  return out;
}

/** Why a rivet nut hole cannot be cut → [message key, fills], else null. */
export function rivetProblem(f) {
  if (!rivetNut(f.screw)) return ['app.hole.rivet_refused', { size: f.screw || '—' }];
  if (f.far === 'cbore' || f.far === 'csink') return ['app.hole.rivet_no_far', {}];
  if (f.taper) return ['app.hole.rivet_no_taper', {}];
  if (f.printShape && f.printShape !== 'round') return ['holeshape.err.kind', {}];
  const need = rivetBody(f.screw, f.grip) + BLIND_SPARE;
  if (!f.through && !(f.depth >= need - 1e-9)) return ['app.hole.rivet_blind_short', { depth: num(f.depth), need: num(need) }];
  return null;
}

/** The report for the holes at `centres` (world points on the sketch plane), measured on the body before they are cut. */
export const rivetCheck = (f, mesh, centres, din, depth, t) => rivetReport(f, mesh ? centres.map((o) => measureHole(mesh, o, din)) : [], depth, t);
