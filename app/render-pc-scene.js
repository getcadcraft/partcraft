/* SPDX-License-Identifier: Apache-2.0 */
/**
 * render-pc-scene.js — 0.12 ORS4.21: PartCraft's adapter for the shared renderer (render/render-core.js header says what a
 * scene is). A part or an assembly, as the kernel in use built it (mesh kernel, or the exact kernel's tessellation), becomes
 * that plain scene; the renderer is never told it is PartCraft. DOM-free; three.js is handed in (buildScene's THREE).
 *
 * The stage: Y up (as PartCraft's view), the whole model scaled to fit a sphere of radius 1 and stood on the ground at
 * y = 0, so one lighting set lights a screw and a machine frame alike. Texture coordinates stay in real metres (the part's
 * millimetres / 1000), so a textured finish keeps its real grain size.
 *
 *   smoothNormals(positions, indices, { crease, skip }) → { positions, normals } per triangle corner (corners of faces
 *       meeting at less than `crease` degrees share a normal; sharper edges stay sharp; skip(t) leaves a triangle out)
 *   stageOf(list) → { scale, origin, radius (mm) }     list = [{ positions, matrix (16, column-major, part → model, mm) }]
 *   frame({ dir, aspect, lens }) → { world, proj }     the camera that fits the stage's sphere, looking from `dir`
 *   frameFill({ points, center, dir, aspect, lens, margin }) → { world, proj }   FX.1091: the camera that fits the model as seen from
 *       `dir`: the stage-space points' bounds in the picture, fitted to the picture with a small margin (1.05)
 *   reducePoints(P, max) → Float64Array   a part's vertices cut down to its extreme points (many directions), for the fit
 *   turnMatrix(m, angle) → m turned about the vertical through the stage's middle (the turntable)
 *   buildScene(THREE, { items: [{ id, key, mesh, matrix, look, hidden?, decals?: [{ pos, nor, uv, look }] (decals-pc.js) }], dir, lighting rig, lens, clip,
 *       fit: 'fill' (default: frameFill) | 'sphere' (frame: the whole sphere, room to turn), floor: { color, rough, metal } | null })
 *       → render scene + { frameMatrices(angle), stage, dispose() }
 */
import { planarUV } from './render/materials.js';

export const CREASE = 34;
export const FOV = 28;
export const IDENT = Object.freeze([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export function smoothNormals(P, I, { crease = CREASE, skip = null, given = null } = {}) {
  const nt = I.length / 3, keep = [];
  for (let t = 0; t < nt; t++) if (!skip || !skip(t)) keep.push(t);
  const positions = new Float64Array(keep.length * 9), normals = new Float32Array(keep.length * 9);
  const angle = new Float64Array(keep.length * 3), unit = new Float64Array(keep.length * 3);
  // corners are grouped by place (kernels may repeat a vertex along an edge): a key on a grid of one millionth of the size
  let ext = 0;
  for (let i = 0; i < P.length; i++) ext = Math.max(ext, Math.abs(P[i]));
  const q = 1e6 / Math.max(ext, 1e-9), at = new Map(), keys = new Array(keep.length * 3);
  keep.forEach((t, k) => {
    const v = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]];
    for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) positions[k * 9 + c * 3 + a] = P[v[c] * 3 + a];
    const o = k * 9;
    const ux = positions[o + 3] - positions[o], uy = positions[o + 4] - positions[o + 1], uz = positions[o + 5] - positions[o + 2];
    const vx = positions[o + 6] - positions[o], vy = positions[o + 7] - positions[o + 1], vz = positions[o + 8] - positions[o + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(n[0], n[1], n[2]);
    for (let a = 0; a < 3; a++) unit[k * 3 + a] = l > 0 ? n[a] / l : 0;
    // each face counts at a corner by the angle it turns there, so how a flat face was cut into triangles makes no difference
    for (let c = 0; c < 3; c++) {
      const a = o + c * 3, b = o + ((c + 1) % 3) * 3, d = o + ((c + 2) % 3) * 3;
      const e = [0, 1, 2].map((i) => positions[b + i] - positions[a + i]), f = [0, 1, 2].map((i) => positions[d + i] - positions[a + i]);
      const len = Math.hypot(...e) * Math.hypot(...f);
      angle[k * 3 + c] = len > 0 ? Math.acos(Math.max(-1, Math.min(1, (e[0] * f[0] + e[1] * f[1] + e[2] * f[2]) / len))) : 0;
    }
    if (given) return;
    for (let c = 0; c < 3; c++) {
      const key = Math.round(positions[o + c * 3] * q) + ',' + Math.round(positions[o + c * 3 + 1] * q) + ',' + Math.round(positions[o + c * 3 + 2] * q);
      keys[k * 3 + c] = key;
      let list = at.get(key);
      if (!list) at.set(key, (list = []));
      list.push(k * 3 + c);
    }
  });
  const limit = Math.cos((crease * Math.PI) / 180);
  keep.forEach((t, k) => {
    for (let c = 0; c < 3; c++) {
      const o = k * 9 + c * 3;
      if (given) { for (let a = 0; a < 3; a++) normals[o + a] = given[t * 9 + c * 3 + a]; continue; }
      let x = 0, y = 0, z = 0;
      for (const corner of at.get(keys[k * 3 + c])) {
        const j = (corner - (corner % 3)) / 3;
        if (unit[j * 3] * unit[k * 3] + unit[j * 3 + 1] * unit[k * 3 + 1] + unit[j * 3 + 2] * unit[k * 3 + 2] < limit) continue;
        x += unit[j * 3] * angle[corner]; y += unit[j * 3 + 1] * angle[corner]; z += unit[j * 3 + 2] * angle[corner];
      }
      const l = Math.hypot(x, y, z);
      normals[o] = l > 0 ? x / l : unit[k * 3]; normals[o + 1] = l > 0 ? y / l : unit[k * 3 + 1]; normals[o + 2] = l > 0 ? z / l : unit[k * 3 + 2];
    }
  });
  return { positions, normals };
}

const apply = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

export function stageOf(list) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const each = (fn) => { for (const it of list) { const P = it.positions, m = it.matrix || IDENT; for (let i = 0; i < P.length; i += 3) fn(apply(m, P[i], P[i + 1], P[i + 2])); } };
  each((p) => { for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); } });
  if (!(hi[0] >= lo[0])) return null;
  const mid = [0, 1, 2].map((a) => (lo[a] + hi[a]) / 2);
  let r2 = 0;
  each((p) => { r2 = Math.max(r2, (p[0] - mid[0]) ** 2 + (p[1] - mid[1]) ** 2 + (p[2] - mid[2]) ** 2); });
  const radius = Math.sqrt(r2) || 1, scale = 1 / radius;
  const size = [0, 1, 2].map((a) => (hi[a] - lo[a]) * scale);
  return { radius, scale, origin: [mid[0], lo[1], mid[2]], size, center: [0, size[1] / 2, 0] };
}

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The camera fitting a sphere of radius 1 at `center`: perspective (FOV on the picture's short side) or parallel. */
export function frame({ center, dir, aspect = 1.5, lens = 'perspective', margin = 1.08 }) {
  const back = norm(dir);
  const worldUp = Math.abs(back[1]) > 0.999 ? [0, 0, back[1] > 0 ? -1 : 1] : [0, 1, 0];
  const right = norm(cross(worldUp, back)), up = cross(back, right);
  const half = (FOV * Math.PI) / 360, tanShort = Math.tan(half);
  const tx = aspect >= 1 ? tanShort * aspect : tanShort, ty = aspect >= 1 ? tanShort : tanShort / aspect;
  const dist = lens === 'parallel' ? 6 : margin / Math.sin(half);
  const eye = center.map((v, a) => v + back[a] * dist);
  const near = Math.max(0.05, dist - 2.5), far = dist + 400;
  const world = [right[0], right[1], right[2], 0, up[0], up[1], up[2], 0, back[0], back[1], back[2], 0, eye[0], eye[1], eye[2], 1];
  let proj;
  if (lens === 'parallel') {
    const hw = margin * (aspect >= 1 ? aspect : 1), hh = margin * (aspect >= 1 ? 1 : 1 / aspect);
    proj = [1 / hw, 0, 0, 0, 0, 1 / hh, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1];
  } else proj = [1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
  return { world, proj };
}

/** FX.1091: up to ~`max` of the vertices P (flat xyz): the ones extreme along many directions, so the bounds of what is seen from
 *  any side are kept (a vertex missed lies within a fraction of a percent of one kept). Small parts are kept whole. */
export function reducePoints(P, max = 800) {
  const n = P.length / 3;
  if (n <= max) return Float64Array.from(P);
  const K = Math.floor(max / 2), dirs = [], g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < K; i++) { const y = 1 - (2 * (i + 0.5)) / K, r = Math.sqrt(1 - y * y); dirs.push(Math.cos(g * i) * r, y, Math.sin(g * i) * r); }
  const best = new Float64Array(K).fill(-Infinity), at = new Int32Array(K);
  for (let v = 0; v < n; v++) {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    for (let k = 0; k < K; k++) { const d = x * dirs[k * 3] + y * dirs[k * 3 + 1] + z * dirs[k * 3 + 2]; if (d > best[k]) { best[k] = d; at[k] = v; } }
  }
  const keep = [...new Set(at)], out = new Float64Array(keep.length * 3);
  keep.forEach((v, i) => { out[i * 3] = P[v * 3]; out[i * 3 + 1] = P[v * 3 + 1]; out[i * 3 + 2] = P[v * 3 + 2]; });
  return out;
}

/**
 * FX.1091: the camera that fills the picture with the model as seen from `dir` (Perspective and Parallel). `points` are flat xyz
 * in stage space (the whole model's vertices, or their extremes), `center` the stage's middle. The model's bounds in the view
 * are fitted to the picture with `margin` (1.05): parallel by the size of the rectangle; perspective by the nearest distance at
 * which every point is inside the frustum, the eye moved sideways to the rectangle's middle. Looking along the same `dir`, with
 * the same picture-shape rules and the same near / far as frame(), so both engines read it alike.
 */
export function frameFill({ points, center, dir, aspect = 1.5, lens = 'perspective', margin = 1.05, atLeast = null }) {
  const back = norm(dir);
  const worldUp = Math.abs(back[1]) > 0.999 ? [0, 0, back[1] > 0 ? -1 : 1] : [0, 1, 0];
  const right = norm(cross(worldUp, back)), up = cross(back, right);
  const n = points.length / 3, U = new Float64Array(n), W = new Float64Array(n), Z = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const x = points[i * 3] - center[0], y = points[i * 3 + 1] - center[1], z = points[i * 3 + 2] - center[2];
    U[i] = x * right[0] + y * right[1] + z * right[2]; W[i] = x * up[0] + y * up[1] + z * up[2]; Z[i] = x * back[0] + y * back[1] + z * back[2];
  }
  const half = (FOV * Math.PI) / 360, tanShort = Math.tan(half);
  const tx = aspect >= 1 ? tanShort * aspect : tanShort, ty = aspect >= 1 ? tanShort : tanShort / aspect;
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity], zmax = -Infinity;
  for (let i = 0; i < n; i++) {
    lo[0] = Math.min(lo[0], U[i]); hi[0] = Math.max(hi[0], U[i]); lo[1] = Math.min(lo[1], W[i]); hi[1] = Math.max(hi[1], W[i]); zmax = Math.max(zmax, Z[i]);
  }
  if (!(n > 0)) return frame({ center, dir, aspect, lens });
  // the nearest eye distance d along `back` (from the stage's middle) with every point inside, for a sideways shift s of one axis:
  // d(s) = max_i (Z_i + margin |A_i - s| / t), convex in s: minimized by a search; then s is the middle of what still fits at d
  const solve = (A, t, a0, a1) => {
    const f = (s) => { let d = -Infinity; for (let i = 0; i < n; i++) d = Math.max(d, Z[i] + (margin * Math.abs(A[i] - s)) / t); return d; };
    let l = a0, h = a1;
    for (let k = 0; k < 60; k++) { const m1 = l + (h - l) / 3, m2 = h - (h - l) / 3; if (f(m1) < f(m2)) h = m2; else l = m1; }
    const s = (l + h) / 2;
    return { s, d: f(s) };
  };
  let cu, cv, dist, near, far;
  if (lens === 'parallel') {
    cu = (lo[0] + hi[0]) / 2; cv = (lo[1] + hi[1]) / 2; dist = 6;
    const hh = Math.max(((hi[1] - lo[1]) / 2) * margin, (((hi[0] - lo[0]) / 2) * margin) / aspect, 1e-6, atLeast?.hh || 0), hw = hh * aspect;
    near = Math.max(0.05, dist - 2.5); far = dist + 400;
    const eye = [0, 1, 2].map((k) => center[k] + back[k] * dist + right[k] * cu + up[k] * cv);
    const world = [right[0], right[1], right[2], 0, up[0], up[1], up[2], 0, back[0], back[1], back[2], 0, eye[0], eye[1], eye[2], 1];
    return { world, proj: [1 / hw, 0, 0, 0, 0, 1 / hh, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1], fit: { hh } };
  }
  const X = solve(U, tx, lo[0], hi[0]), Y = solve(W, ty, lo[1], hi[1]);
  dist = Math.max(X.d, Y.d, zmax + 0.05, atLeast?.dist || 0);
  // at the final distance each axis has room: put the eye in the middle of the shifts that still fit
  const mid = (A, t, s0) => {
    let a = -Infinity, b = Infinity;
    for (let i = 0; i < n; i++) { const r = (dist - Z[i]) * t / margin; a = Math.max(a, A[i] - r); b = Math.min(b, A[i] + r); }
    return a <= b ? (a + b) / 2 : s0;
  };
  cu = mid(U, tx, X.s); cv = mid(W, ty, Y.s);
  near = Math.max(0.02, (dist - zmax) * 0.9); far = dist + 400;
  const eye = [0, 1, 2].map((k) => center[k] + back[k] * dist + right[k] * cu + up[k] * cv);
  const world = [right[0], right[1], right[2], 0, up[0], up[1], up[2], 0, back[0], back[1], back[2], 0, eye[0], eye[1], eye[2], 1];
  const proj = [1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
  return { world, proj, fit: { dist } };
}

/** MW.1281: the camera for `dir` at the one scale that fits every direction of `dirs`, so pictures of the same model taken from
 *  several sides compare: parallel holds the largest half height, perspective the largest eye distance (the same scale at the
 *  stage's middle). The largest view fills its picture; the others are drawn at that size. */
export function frameShared({ points, center, dir, dirs, aspect = 1.5, lens = 'perspective', margin = 1.05 }) {
  const fits = dirs.map((d) => frameFill({ points, center, dir: d, aspect, lens, margin }).fit || {});
  const atLeast = { hh: Math.max(0, ...fits.map((f) => f.hh || 0)), dist: Math.max(0, ...fits.map((f) => f.dist || 0)) };
  return frameFill({ points, center, dir, aspect, lens, margin, atLeast });
}

/** The camera's azimuth about the vertical (0 = from +Z, π/2 = from +X); a view straight down counts as the front. */
export const azimuthOf = (dir) => (Math.hypot(dir[0], dir[2]) > 1e-6 ? Math.atan2(dir[0], dir[2]) : 0);

/** A stage placement turned `angle` radians about the vertical axis through the stage's middle (x = z = 0). */
export function turnMatrix(m, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), out = Array.from(m);
  for (let col = 0; col < 4; col++) {
    const x = m[col * 4], z = m[col * 4 + 2];
    out[col * 4] = c * x + s * z;
    out[col * 4 + 2] = -s * x + c * z;
  }
  return out;
}

/** A part's placement (mm) as a stage placement for geometry already scaled by stage.scale. */
export function stageMatrix(m, stage) {
  const out = Array.from(m || IDENT);
  for (let a = 0; a < 3; a++) out[12 + a] = (out[12 + a] - stage.origin[a]) * stage.scale;
  return out;
}

export function buildScene(THREE, { items, dir = [1, 0.8, 1], rig = { sun: null, lamps: [] }, lens = 'perspective', clip = null, rigFor = null, fit = 'fill', floor = null, oneScale = null }) {
  const geos = new Map();
  // one set of corners per part, however many copies of it are placed
  for (const it of items) {
    if (geos.has(it.key)) continue;
    const M = it.mesh;
    const given = M.cornerNormals && M.cornerNormals.length === M.indices.length * 3 ? M.cornerNormals : null;
    geos.set(it.key, smoothNormals(M.positions, M.indices, { given, skip: it.hidden && M.triFace ? (t) => it.hidden.has(M.triFace[t]) : null }));
  }
  const shown = items.filter((it) => geos.get(it.key).positions.length);
  const stage = stageOf(shown.map((it) => ({ positions: geos.get(it.key).positions, matrix: it.matrix })));
  if (!stage) return null;
  const made = new Map();
  const geometryOf = (key) => {
    let g = made.get(key);
    if (g) return g;
    const src = geos.get(key), n = src.positions.length / 3;
    const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const p = [src.positions[i * 3], src.positions[i * 3 + 1], src.positions[i * 3 + 2]];
      for (let a = 0; a < 3; a++) pos[i * 3 + a] = p[a] * stage.scale;
      const w = planarUV([p[0] / 1000, p[1] / 1000, p[2] / 1000], [src.normals[i * 3], src.normals[i * 3 + 1], src.normals[i * 3 + 2]], [0, 1, 0]);
      uv[i * 2] = w[0]; uv[i * 2 + 1] = w[1];
    }
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(src.normals, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    made.set(key, g);
    return g;
  };
  const list = shown.map((it) => ({ geometry: geometryOf(it.key), matrix: stageMatrix(it.matrix, stage), look: it.look }));
  // MW.333: decals (decals-pc.js): clipped copies of a face, in mm, drawn on each placement of their part
  const decalGeos = [], decalMade = new Map();
  for (const it of shown) for (const d of it.decals || []) {
    let geo = decalMade.get(d);
    if (!geo) {
      const pos = new Float32Array(d.pos.length);
      for (let i = 0; i < pos.length; i++) pos[i] = d.pos[i] * stage.scale;
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(d.nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
      decalMade.set(d, geo); decalGeos.push(geo);
    }
    list.push({ geometry: geo, matrix: stageMatrix(it.matrix, stage), look: d.look });
  }
  const up = [0, 1, 0];
  const light = rigFor ? rigFor(azimuthOf(dir), stage.center) : rig;
  // the section cut of the view: keep n·p ≤ c (mm), moved onto the stage
  const planes = clip ? [{ n: clip.n.slice(), d: (clip.c - (clip.n[0] * stage.origin[0] + clip.n[1] * stage.origin[1] + clip.n[2] * stage.origin[2])) * stage.scale }] : [];
  const flat = Math.hypot(stage.size[0], stage.size[2]) / 2;
  // FX.1091: 'fill' fits the model's own extent as seen from `dir`; 'sphere' (the turntable always) keeps room to turn
  let pts = null;
  const stagePoints = () => {
    if (pts) return pts;
    const reduced = new Map(), out = [];
    for (const it of shown) {
      let r = reduced.get(it.key);
      if (!r) reduced.set(it.key, (r = reducePoints(geos.get(it.key).positions)));
      const m = stageMatrix(it.matrix, stage), s = stage.scale;
      for (let i = 0; i < r.length; i += 3) {
        const x = r[i] * s, y = r[i + 1] * s, z = r[i + 2] * s;
        out.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      }
    }
    return (pts = Float64Array.from(out));
  };
  return {
    items: list, defaultColor: '#b9bcc0', up,
    bounds: { min: [-flat, 0, -flat], max: [flat, stage.size[1], flat] },
    groundAt: 0,
    camera: (aspect) => (oneScale ? frameShared({ points: stagePoints(), center: stage.center, dir, dirs: oneScale, aspect, lens })
      : fit === 'sphere' ? frame({ center: stage.center, dir, aspect, lens }) : frameFill({ points: stagePoints(), center: stage.center, dir, aspect, lens })),
    groundLook: floor || undefined,
    sun: light.sun, lights: light.lamps, clip: planes,
    stage,
    frameMatrices: (angle) => list.map((it) => turnMatrix(it.matrix, angle)),
    dispose() { for (const g of made.values()) g.dispose(); made.clear(); for (const g of decalGeos) g.dispose(); },
  };
}
