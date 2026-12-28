/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions, results and refusals are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * spot-tools.js — 0.16 MW.1597: an assistant shows the person a spot. DOM-free: which spot is meant, from which side it is
 * seen and, when it is inside the part, where the part is cut open. What the person sees (arrow, bar, camera, section card)
 * is spot-ui.js.
 *
 *   spotOf(build, part, spec, matrix?) → { kind, at, normal, box: { min, max }, faces: [i], edges: [i], p? }   (world, mm)
 *   chooseView(scene, spot, viewDir, o)          → { dir, visible }           no cut; dir = from the spot toward the eye
 *   chooseCut(scene, spot, viewDir, o)           → { n, c, dir, axis, at } | null
 *   SPOT_TOOL_DEFS: [{ name, group, title, description, inputSchema, exec(ui, args) }]   ui: spot-ui.js
 */
import * as TR from './topo-refs.js';
import { firstMet } from './ray-pick.js';
import { noteTarget } from './note-tools.js';

const bad = (m) => { throw new Error(m); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : null; };
export const angleDeg = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * 180 / Math.PI;

export const SPOT_KEYS = ['face', 'edge', 'point', 'near', 'feature', 'body'];
export const SEEN_DOT = 0.15;   // a face looked at flatter than about 81 degrees does not count as seen
export const CUT_TILT = 30;     // degrees off the cut plane's normal

/** The point of triangle abc nearest p. */
export function nearestOnTri(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6)));
  const k = 1 / (va + vb + vc);
  return add(add(a, ab, vb * k), ac, vc * k);
}

const placed = (M, x, y, z) => (M ? [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]] : [x, y, z]);
const vertex = (mesh, i, M) => placed(M, mesh.positions[i * 3], mesh.positions[i * 3 + 1], mesh.positions[i * 3 + 2]);
const corners = (mesh, t, M) => [0, 1, 2].map((k) => vertex(mesh, mesh.indices[t * 3 + k], M));

function boxOf(points) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let k = 0; k < 3; k++) { if (p[k] < min[k]) min[k] = p[k]; if (p[k] > max[k]) max[k] = p[k]; }
  return { min, max };
}

/** The point of these triangles nearest p, and that triangle's outward normal. */
function onTris(mesh, tris, p, M) {
  let best = null;
  for (const t of tris) {
    const [a, b, c] = corners(mesh, t, M);
    const q = nearestOnTri(p, a, b, c), d = len(sub(q, p));
    const n = unit(cross(sub(b, a), sub(c, a)));
    if (n && (!best || d < best.d)) best = { d, at: q, normal: n };
  }
  if (best && M && det3(M) < 0) best.normal = best.normal.map((v) => -v);   // a mirrored copy winds the other way
  return best;
}
const det3 = (M) => M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]);

/** The sum of the outward normals of the triangles that touch p (an edge or a corner). */
function normalAround(mesh, p, M, tol) {
  let sum = [0, 0, 0];
  const seen = [];
  for (let t = 0; t < mesh.indices.length / 3; t++) {
    const [a, b, c] = corners(mesh, t, M);
    if (len(sub(nearestOnTri(p, a, b, c), p)) > tol) continue;
    let n = unit(cross(sub(b, a), sub(c, a)));
    if (!n) continue;
    if (M && det3(M) < 0) n = n.map((v) => -v);
    if (!seen.some((m) => dot(m, n) > 0.999)) { seen.push(n); sum = add(sum, n); }   // one say per direction, not per triangle
  }
  return unit(sum) || seen[0] || [0, 1, 0];
}

/**
 * The spot a description names, on one build (a part's, or a placed part's in an assembly with its matrix).
 * spec: exactly one of face, edge, point, near, feature, body (as note_add takes them), or none with whole: true.
 */
export function spotOf(build, part, spec, matrix = null, { whole = false } = {}) {
  const mesh = build?.mesh;
  if (!mesh?.indices?.length) bad('There is no built solid to show a spot on.');
  const given = SPOT_KEYS.filter((k) => spec[k] !== undefined);
  if (given.length > 1 || (!given.length && !whole)) bad('Say which spot: exactly one of face, edge, point, near, feature or body.');
  const nt = mesh.indices.length / 3, all = () => Array.from({ length: nt }, (_, i) => i);
  const trisOf = (faces) => { const want = new Set(faces), out = []; if (mesh.triFace) for (let t = 0; t < nt; t++) if (want.has(mesh.triFace[t])) out.push(t); return out; };
  let kind = 'whole', faces = [], edges = [], at = null;
  if (given.length) {
    const key = given[0];
    const t = noteTarget(build, { [key]: spec[key] }, part);
    const tbl = TR.tables(build);
    kind = t.on.kind;
    if (kind === 'feature') faces = (build.faces || []).flatMap((f, i) => (f?.name && TR.featuresOf(f.name).includes(t.on.ref.feature) ? [i] : []));
    else if (kind === 'body') faces = (build.faces || []).flatMap((f, i) => (build.faceBody?.[i] === t.on.ref.body ? [i] : []));
    else {
      const rec = TR.find(kind === 'point' ? 'vertex' : kind, tbl, t.on.ref);
      if (!rec) bad('That spot is not in the current build.');
      at = t.at || rec.at;
      if (kind === 'face') faces = [rec.index];
      else if (kind === 'edge') edges = [rec.index];
    }
  }
  const M = matrix ? [...matrix] : null;
  let local = at;
  at = local ? placed(M, ...local) : null;
  if (kind === 'edge') {
    const segs = [], pts = [];
    if (mesh.edgeSegs && mesh.segEdge) for (let k = 0; k < mesh.segEdge.length; k++) if (mesh.segEdge[k] === edges[0]) {
      const a = placed(M, mesh.edgeSegs[k * 6], mesh.edgeSegs[k * 6 + 1], mesh.edgeSegs[k * 6 + 2]);
      const b = placed(M, mesh.edgeSegs[k * 6 + 3], mesh.edgeSegs[k * 6 + 4], mesh.edgeSegs[k * 6 + 5]);
      segs.push([a, b]); pts.push(a, b);
    }
    let best = null;   // onto the drawn edge: a round edge's middle is a little off its facets
    for (const [a, b] of segs) {
      const q = nearestOnTri(at, a, b, b), d = len(sub(q, at));
      if (!best || d < best.d) best = { d, q };
    }
    if (best) at = best.q;
    const box = boxOf(pts.length ? pts : [at]);
    const b = boxOf(all().flatMap((t) => corners(mesh, t, M)));
    return { kind, at, normal: normalAround(mesh, at, M, Math.max(len(sub(b.max, b.min)) * 1e-4, 1e-3)), box, faces: [], edges };
  }
  if (kind === 'point') {
    const b = boxOf(all().flatMap((t) => corners(mesh, t, M)));
    return { kind, at, normal: normalAround(mesh, at, M, Math.max(len(sub(b.max, b.min)) * 1e-4, 1e-3)), box: boxOf([at]), faces: [], edges: [], p: at };
  }
  const tris = kind === 'whole' ? all() : trisOf(faces);
  if (!tris.length) bad(kind === 'feature' ? 'That feature has no face in the built part to show.' : 'That spot is not in the built part.');
  const box = boxOf(tris.flatMap((t) => corners(mesh, t, M)));
  const want = kind === 'face' && at ? at : box.min.map((v, k) => (v + box.max[k]) / 2);   // a face's middle may lie in a hole of it
  const on = onTris(mesh, tris, want, M);
  if (!on) bad('That face has no area to point at.');
  return { kind, at: on.at, normal: on.normal, box, faces, edges: [] };
}

/** True when a ray from far along dir reaches the spot first: nothing of the solid (or of the cut face) lies before it. */
export function seen(scene, at, dir, { far, tol, section = null }) {
  if (section && dot(section.n, at) - section.c > tol) return false;
  const o = add(at, dir, far), d = dir.map((v) => -v);
  const met = firstMet(scene.cast(o, d), o, d, section, scene.eps);
  return !met || met.t >= far - tol;
}

/** The directions tried without a cut: the face's own normal, the six axes, the eight corners. */
export function candidateDirs(normal) {
  const out = normal ? [normal] : [];
  for (let k = 0; k < 3; k++) for (const s of [1, -1]) { const v = [0, 0, 0]; v[k] = s; out.push(v); }
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) out.push(unit([x, y, z]));
  return out;
}

/** The candidate with a clear sight of the spot that is nearest where the person looks from. visible false: none has. */
export function chooseView(scene, spot, viewDir, o) {
  let best = null;
  for (const dir of candidateDirs(spot.normal)) {
    if (dot(dir, spot.normal) < SEEN_DOT) continue;
    const k = dot(dir, viewDir);
    if ((!best || k > best.k + 1e-9) && seen(scene, spot.at, dir, o)) best = { dir, k };
  }
  return best ? { dir: best.dir, visible: true } : { dir: viewDir, visible: false };
}

export const AXES = ['right', 'top', 'front'];   // the section card's base planes, by the axis of their normal

/** A plane through the spot square to an axis (nearest the view first), and a side to look from that sees the spot. */
export function chooseCut(scene, spot, viewDir, o) {
  const order = [0, 1, 2].sort((a, b) => Math.abs(viewDir[b]) - Math.abs(viewDir[a]));
  const cos = Math.cos(CUT_TILT * Math.PI / 180), sin = Math.sin(CUT_TILT * Math.PI / 180);
  for (const flipped of [false, true]) for (const k of order) {
    const sign = ((viewDir[k] < 0 ? -1 : 1) * (flipped ? -1 : 1));
    const n = [0, 0, 0]; n[k] = sign;
    const c = dot(n, spot.at) + o.off;   // a hair past the spot, so that a face lying along the plane stays
    const flat = (v) => unit(add(v, n, -dot(v, n)));
    const tilts = [spot.normal, viewDir].map(flat).filter(Boolean);
    for (const j of [0, 1, 2]) if (j !== k) for (const s of [1, -1]) { const v = [0, 0, 0]; v[j] = s; tilts.push(v); }
    for (const t of tilts) {
      const dir = unit([0, 1, 2].map((i) => n[i] * cos + t[i] * sin));
      if (dot(dir, spot.normal) < SEEN_DOT) continue;
      if (seen(scene, spot.at, dir, { ...o, section: { n, c } })) return { n, c, dir, axis: 'xyz'[k], at: +(spot.at[k] + sign * o.off).toFixed(4) };
    }
  }
  return null;
}

// ---------------------------------------------------------------- the tools

const where = (extra = {}) => ({
  face: { type: ['string', 'object'], maxLength: 400, description: 'A face: a handle ("F3") or name ("f2.end") from faces_list, or its ref { name, at }.' },
  edge: { type: ['string', 'object'], maxLength: 40, description: 'An edge: a handle ("E7") from edges_list, or its ref { faces: [name, name], at }.' },
  point: { type: ['array', 'object'], maxItems: 3, items: { type: 'number' }, description: 'A corner: its [x, y, z] in mm (as edges_list gives from and to).' },
  near: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number', minimum: -1e7, maximum: 1e7 }, description: 'A spot [x, y, z] in mm, snapped to the nearest face of the built part.' },
  feature: { type: 'string', maxLength: 80, description: 'A feature: its id ("f2") or its name, as the history shows them.' },
  body: { type: 'string', maxLength: 300, description: 'A body (Exact Solids kernel): its id or its name, as bodies_list shows them.' },
  part: { type: 'string', maxLength: 200, description: 'In an assembly only, and needed there: the placed part, by its id or name (assembly_describe). The spot is then named as in that part, with near and point in the part\'s own coordinates; part alone means the whole part.' },
  ...extra,
});

export const SPOT_TOOL_DEFS = [
  { name: 'spot_show', group: 'read', title: 'Show the person a spot',
    description: 'Point at a spot in the person\'s own 3D view: the view turns (as little as it can) so the spot is seen, an arrow and your words are drawn on it and the face or edge is lit. When the spot is inside, the part is cut open with Section view. The person has a Back to my view button, which puts their view and section back; spot_clear does the same. Name the spot with exactly one of face, edge, point, near, feature or body (in an assembly also part). also takes up to 5 more spots, numbered 2 to 6. cut: auto (default: only when the spot cannot be seen), yes or no. visible: false means the arrow is there but the spot itself cannot be seen. The part is not changed and there is no undo step. The person can switch this off in Settings, Assistants.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['text'], properties: where({
      text: { type: 'string', minLength: 1, maxLength: 200, description: 'The words shown beside the arrow and in the bar: what the person should look at.' },
      also: { type: 'array', maxItems: 5, description: 'More spots, numbered 2 to 6, each with exactly one of face, edge, point, near, feature or body (and part in an assembly).', items: { type: 'object', additionalProperties: false, properties: where() } },
      cut: { type: 'string', enum: ['auto', 'yes', 'no'], default: 'auto', description: 'Cut the part open: auto (only when nothing sees the spot), yes, or no.' },
    }) },
    exec: (ui, a) => ui.show(a) },
  { name: 'spot_clear', group: 'read', title: 'Back to the person\'s view',
    description: 'Take away the arrow that spot_show drew and put the person\'s view and section back as they were. cleared: false when nothing was being shown.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    exec: (ui) => ({ cleared: ui.clear() }) },
];
