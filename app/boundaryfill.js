/**
 * boundaryfill.js — Boundary fill (0.15, DOM-free): the spaces that bodies and planes close off.
 *
 * The space is the box around the picked bodies, with a margin, less the bodies; every plane cuts it; it falls into connected
 * pieces. A piece that reaches the box is open to the outside and is dropped. What is left are the enclosed cells.
 *
 * A kept cell is remembered by a point inside it (feature.keep = [{ n, at: [x, y, z] }]), so it is found again when sizes change.
 * The mesh kernel builds the cells here (fillMesh); the exact kernel (krn-build.js) builds its own and shares the rest.
 */

export const FILL_MAX_PLANES = 10;
export const FILL_MAX_KEEP = 100;

/** How far the box stands clear of the bodies. */
export const fillMargin = (min, max) => Math.max(1, 0.1 * Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]));

/** Does a piece's box reach the outer box [min, max] on any side? */
export function reachesBox(box, min, max) {
  const eps = 1e-6 * Math.max(1, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]));
  return [0, 1, 2].some((k) => box.min[k] <= min[k] + eps || box.max[k] >= max[k] - eps);
}

const corner = (P, I, i) => { const v = I[i] * 3; return [P[v], P[v + 1], P[v + 2]]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The distances along the ray p + s·dir (s > min) at which it passes through the triangles. */
function hits(p, dir, P, I, min = 0) {
  const out = [];
  for (let i = 0; i < I.length; i += 3) {
    const a = corner(P, I, i), e1 = sub(corner(P, I, i + 1), a), e2 = sub(corner(P, I, i + 2), a), pv = cross(dir, e2), det = dot(e1, pv);
    if (Math.abs(det) < 1e-12) continue;
    const tv = sub(p, a), u = dot(tv, pv) / det, qv = cross(tv, e1), w = dot(dir, qv) / det, s = dot(e2, qv) / det;
    if (u >= 0 && w >= 0 && u + w <= 1 && s > min) out.push(s);
  }
  return out;
}

const SKEW = (() => { const d = [0.5377, 0.6213, 0.5693], l = Math.hypot(...d); return d.map((x) => x / l); })();   // runs along no face of an ordinary part
/** Is the point inside the closed mesh (holes inside it are outside)? */
export const insideMesh = (p, P, I) => hits(p, SKEW, P, I).length % 2 === 1;

/**
 * A point well inside a closed mesh: its centre of volume when that is inside (a tube's bore stays on its axis), else the middle
 * of the way through from the largest triangle. → [x, y, z]
 */
export function interiorPoint(P, I) {
  let vol = 0; const c = [0, 0, 0];
  const o = [P[0], P[1], P[2]];
  let best = -1, at = 0;
  for (let i = 0; i < I.length; i += 3) {
    const a = corner(P, I, i), b = corner(P, I, i + 1), d = corner(P, I, i + 2);
    const v = dot(sub(a, o), cross(sub(b, o), sub(d, o))) / 6;
    vol += v;
    for (let k = 0; k < 3; k++) c[k] += v * (a[k] + b[k] + d[k] + o[k]) / 4;
    const area = Math.hypot(...cross(sub(b, a), sub(d, a)));
    if (area > best) { best = area; at = i; }
  }
  const mid = c.map((x) => x / vol);
  if (mid.every(Number.isFinite) && insideMesh(mid, P, I)) return mid;
  // from inside the largest triangle, inwards to the first face met: halfway there
  const a = corner(P, I, at), b = corner(P, I, at + 1), d = corner(P, I, at + 2);
  const n = cross(sub(b, a), sub(d, a)), l = Math.hypot(...n), dir = n.map((x) => -x / l);
  const from = [0, 1, 2].map((k) => 0.55 * a[k] + 0.3 * b[k] + 0.15 * d[k]);
  const far = Math.min(...hits(from, dir, P, I, 1e-9 * Math.sqrt(best)));
  return Number.isFinite(far) ? from.map((x, k) => x + dir[k] * far / 2) : mid;
}

/**
 * The cells as the feature lists them, in a steady order (bottom to top, then X, then Z), each with its point; the kept ones found
 * again by theirs. `raw` = [{ positions, indices, volume, box }]. → { cells: [{ …raw, at, n: number | null }], lost: [n] }
 */
export function matchKept(raw, keep) {
  const mid = (c, k) => (c.box.min[k] + c.box.max[k]) / 2;
  const cells = raw.slice().sort((a, b) => { for (const k of [1, 0, 2]) { const d = mid(a, k) - mid(b, k); if (Math.abs(d) > 1e-6) return d; } return a.volume - b.volume; })
    .map((c) => ({ ...c, at: interiorPoint(c.positions, c.indices), n: null }));
  const lost = [];
  for (const k of keep || []) {
    const hit = cells.find((c) => c.n === null && insideMesh(k.at, c.positions, c.indices));
    if (hit) { hit.n = k.n; hit.at = [...k.at]; } else lost.push(k.n);
  }
  return { cells, lost };
}

/** What the rebuild says about the feature: the cells (drawn see-through, listed with volumes) and the kept ones it lost. */
export const fillInfo = ({ cells, lost }) => ({ boundary: { cells: cells.map((c) => ({ at: c.at, volume: c.volume, n: c.n, positions: c.positions, indices: c.indices })), lost } });

/**
 * The enclosed cells on the mesh kernel. `solid` = the part's manifold (or a list of them, or null), `planes` = [{ o, n }] (n of
 * length 1), `sheets` = the boundary surfaces (fill-surfaces.js fillSheets) or null; `T` keeps a manifold for the caller to free.
 * → [{ m (manifold), positions, indices, volume, box }]
 */
export function fillMesh(M, solid, planes, T, sheets = null) {
  const solids = [solid].flat().filter(Boolean);
  const boxes = [...solids.map((s) => s.boundingBox()), ...(sheets ? [sheets.box] : [])];
  if (!boxes.length) return [];
  const bb = { min: [0, 1, 2].map((k) => Math.min(...boxes.map((b) => b.min[k]))), max: [0, 1, 2].map((k) => Math.max(...boxes.map((b) => b.max[k]))) };
  const margin = fillMargin(bb.min, bb.max);
  const min = [0, 1, 2].map((k) => bb.min[k] - margin), max = [0, 1, 2].map((k) => bb.max[k] + margin);
  const slabs = (sheets ? sheets.slabs : []).map((s) => T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(s.positions), triVerts: s.indices }))));
  // The box is cut first and the bodies are taken from each chunk after: a plane lying on a flat face of a body then leaves no
  // film over that face (cutting the finished space would, and the film joins the cell to the outside).
  let chunks = [T(T(M.Manifold.cube([0, 1, 2].map((k) => max[k] - min[k]))).translate(min))];
  for (const { o, n } of planes) {
    const d = dot(o, n), back = n.map((x) => -x);
    chunks = chunks.flatMap((m) => [T(m.trimByPlane(n, d)), T(m.trimByPlane(back, -d))].filter((x) => !x.isEmpty()));
  }
  const parts = chunks.map((m) => [...solids, ...slabs].reduce((x, s) => T(x.subtract(s)), m)).filter((x) => !x.isEmpty());
  const read = (m) => {
    const g = m.getMesh(), np = g.numProp, nv = g.vertProperties.length / np, positions = new Float64Array(nv * 3);
    for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = g.vertProperties[i * np + k];
    if (sheets) for (let i = 0; i < nv; i++) sheets.snap(positions.subarray(i * 3, i * 3 + 3));
    return { m, positions, indices: new Uint32Array(g.triVerts), volume: m.volume(), box: m.boundingBox() };
  };
  // a hollow cell (something floats inside it) comes apart as an outer shell and inside-out shells: each goes back to its shell
  const pieces = parts.flatMap((m) => m.decompose().map(T)).map((m) => read(sheets ? T(m.warp((v) => sheets.snap(v))) : m));
  const tiny = 1e-9 * (max[0] - min[0]) * (max[1] - min[1]) * (max[2] - min[2]);
  const outer = pieces.filter((p) => p.volume > tiny).map((p) => ({ ...p, voids: [] }));
  for (const v of pieces.filter((p) => p.volume < -tiny)) {
    const p = corner(v.positions, v.indices, 0);
    outer.filter((x) => insideMesh(p, x.positions, x.indices)).sort((a, b) => a.volume - b.volume)[0]?.voids.push(v);
  }
  return outer.filter((p) => !reachesBox(p.box, min, max)).map((p) => {
    if (!p.voids.length) return { m: p.m, positions: p.positions, indices: p.indices, volume: p.volume, box: { min: [...p.box.min], max: [...p.box.max] } };
    const all = [p, ...p.voids], positions = new Float64Array(all.reduce((s, x) => s + x.positions.length, 0)), indices = new Uint32Array(all.reduce((s, x) => s + x.indices.length, 0));
    let np = 0, ni = 0;
    for (const x of all) { positions.set(x.positions, np); for (let i = 0; i < x.indices.length; i++) indices[ni + i] = x.indices[i] + np / 3; np += x.positions.length; ni += x.indices.length; }
    return { m: T(M.Manifold.compose(all.map((x) => x.m))), positions, indices, volume: all.reduce((s, x) => s + x.volume, 0), box: { min: [...p.box.min], max: [...p.box.max] } };
  });
}
