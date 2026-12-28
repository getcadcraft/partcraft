/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-light.js — 0.16 MW.1640: "Use less filament". A lighter print (fewer walls, less infill) that keeps the places that have to
 * fit or hold at the walls and infill the job has now, as stronger regions (MW.647). The outside shape is not changed and no
 * strength is worked out. DOM-free; Node-tested (tools/partcraft-test/test-print-light.mjs).
 *
 *   lightPlaces(part, build) → [{ id, kind, what, label, box }]  fit places (print-fit.js) one by one, plus lip and groove and a box lid's
 *       seat. what = hole | thread | screw | pin | tab | slot | clip | hinge | standoff | lip | lid | own. box in part space (Y up).
 *   pickedPlace(point, normal, half) → a place of the person's own, round a picked face
 *   lightPlan(places, { job, level, laid, margin, within, max }) → { job: { walls, infill }, regions, kept: [{ place, box, why }], merged, dropped, already }
 *       laid(point) → the same point on the bed (Z up); a place may carry its own `laid` and `within` (the body's box on the bed).
 *   saving(before, after, material) → { before: { grams, seconds, cost }, after, share }   from two slice results' stats
 */
import { fitPlaces } from './print-fit.js';

export const LEVELS = Object.freeze({ light: Object.freeze({ walls: 2, infill: 10 }), lighter: Object.freeze({ walls: 2, infill: 5 }) });
export const MARGIN = 3, MAX_REGIONS = 32, PICK_HALF = 8;
const FAR = 1e5;   // a hole keeps its whole depth: the box runs to the far side and is cut to the part
const SEAT_HOLES = ['cbore', 'csink', 'nut', 'insert', 'selftap', 'rivetnut'];
const HARDWARE = ['clip', 'hinge', 'standoff'];

const num = (v, lo, hi, d) => { const n = Number(v); return v !== '' && v !== null && v !== undefined && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const r2 = (v) => Math.round(v * 100) / 100;

/** The walls and infill of a level: a named one, or typed { walls, infill }. */
export function levelOf(level) {
  if (level && typeof level === 'object') return { walls: Math.round(num(level.walls, 1, 8, LEVELS.light.walls)), infill: num(level.infill, 0, 100, LEVELS.light.infill) };
  return { ...(LEVELS[level] || LEVELS.light) };
}

const boxOfRange = (lo, hi) => ({ c: [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], h: [0, 1, 2].map((k) => (hi[k] - lo[k]) / 2) });

/** The separate pieces of the triangles one feature made, each as its range [lo, hi] (a box and its lid are two). */
function piecesOf(mesh, id) {
  const k = mesh?.featIds?.indexOf(id) ?? -1;
  if (k < 0 || !mesh.triFeature) return [];
  const P = mesh.positions, I = mesh.indices, parent = new Map();
  const find = (a) => { let r = a; while (parent.get(r) !== r) r = parent.get(r); while (parent.get(a) !== r) { const n = parent.get(a); parent.set(a, r); a = n; } return r; };
  const ids = new Map();
  const vid = (i) => {
    const key = Math.round(P[3 * i] * 1e4) + ',' + Math.round(P[3 * i + 1] * 1e4) + ',' + Math.round(P[3 * i + 2] * 1e4);
    let n = ids.get(key);
    if (n === undefined) { n = ids.size; ids.set(key, n); parent.set(n, n); }
    return n;
  };
  const tris = [];
  for (let t = 0; t < mesh.triFeature.length; t++) {
    if (mesh.triFeature[t] !== k) continue;
    const v = [0, 1, 2].map((j) => vid(I[3 * t + j]));
    parent.set(find(v[1]), find(v[0])); parent.set(find(v[2]), find(v[0]));
    tris.push([t, v[0]]);
  }
  const by = new Map();
  for (const [t, v] of tris) {
    const r = find(v);
    let b = by.get(r);
    if (!b) by.set(r, b = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] });
    for (let j = 0; j < 3; j++) for (let a = 0; a < 3; a++) { const x = P[I[3 * t + j] * 3 + a]; if (x < b.lo[a]) b.lo[a] = x; if (x > b.hi[a]) b.hi[a] = x; }
  }
  return [...by.values()];
}

/** The axis a box and lid stands up along (part space, Y up): top plane → Y, front → Z, right → X. */
const upAxis = (f) => ({ front: 2, right: 0 }[f.plane?.name] ?? 1);

/** A box lid's seat: the whole lid (its step or skirt and the plate it hangs from) and the rim of the box as deep as the step. */
function lidPlaces(f, mesh) {
  const up = upAxis(f), pieces = piecesOf(mesh, f.id);
  if (!pieces.length) return [];
  const tall = (p) => p.hi[up] - p.lo[up];
  const deep = (Number(f.depth) || 4) + 1;
  if (pieces.length === 1) {   // a lid made for an open part: all of it
    return [{ id: 'lid:' + f.id + ':0', kind: 'lid', what: 'lid', label: f.name || '', box: boxOfRange(pieces[0].lo, pieces[0].hi) }];
  }
  const lid = pieces.reduce((a, b) => (tall(b) < tall(a) ? b : a));
  return pieces.map((p, i) => {
    const lo = p.lo.slice();
    if (p !== lid) lo[up] = Math.max(p.lo[up], p.hi[up] - deep);
    return { id: 'lid:' + f.id + ':' + i, kind: 'lid', what: 'lid', label: f.name || '', box: boxOfRange(lo, p.hi) };
  });
}

export function lightPlaces(part, build) {
  const mesh = build?.mesh;
  if (!part || !mesh?.indices?.length) return [];
  const feature = (id) => (part.features || []).find((x) => x.id === id);
  const out = [];
  for (const p of fitPlaces(part, build, { margin: 0, maxHeight: FAR, each: true })) {
    const f = feature(p.featureId);
    let what = p.kind === 'boss' ? 'pin' : p.kind;
    if (p.kind === 'hardware') { if (!HARDWARE.includes(f?.kind || 'standoff')) continue; what = f.kind || 'standoff'; }
    else if (f?.type === 'hole' && SEAT_HOLES.includes(f.kind)) what = 'screw';
    out.push({ id: p.id, kind: p.kind, what, label: p.label, box: p.box });
  }
  for (const f of part.features || []) {
    if (f.suppressed) continue;
    if (f.type === 'lipgroove') for (const [i, p] of piecesOf(mesh, f.id).entries()) out.push({ id: 'lip:' + f.id + ':' + i, kind: 'lip', what: 'lip', label: f.name || '', box: boxOfRange(p.lo, p.hi) });
    else if (f.type === 'boxlid') out.push(...lidPlaces(f, mesh));
  }
  return out;
}

export function pickedPlace(point, normal, half = PICK_HALF) {
  const l = Math.hypot(...normal) || 1, w = normal.map((v) => v / l), a = Math.abs(w[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const u0 = cross(a, w), ul = Math.hypot(...u0) || 1, u = u0.map((v) => v / ul), v = cross(w, u), below = 4, top = 0.5;
  return { id: 'own:' + point.map(r2).join(','), kind: 'own', what: 'own', label: '', box: { c: point.map((x, k) => x + w[k] * (top - below) / 2), ax: [u, v, w], h: [half, half, (top + below) / 2] } };
}

/** The box on the bed round a place: its eight corners laid, grown by the margin, cut to the body's own box. null = not on the body. */
export function bedBox(box, laid, margin, within = null) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 8; i++) {
    const p = box.c.slice();
    for (let a = 0; a < 3; a++) { const s = (i >> a) & 1 ? box.h[a] : -box.h[a]; for (let k = 0; k < 3; k++) p[k] += box.ax[a][k] * s; }
    const q = laid(p);
    for (let k = 0; k < 3; k++) { if (q[k] < lo[k]) lo[k] = q[k]; if (q[k] > hi[k]) hi[k] = q[k]; }
  }
  for (let k = 0; k < 3; k++) {
    lo[k] -= margin; hi[k] += margin;
    if (within) { lo[k] = Math.max(lo[k], within.min[k]); hi[k] = Math.min(hi[k], within.max[k]); }
    if (!(hi[k] - lo[k] > 1e-6)) return null;
  }
  return { min: lo, max: hi };
}

const touch = (a, b) => [0, 1, 2].every((k) => a.min[k] <= b.max[k] + 1e-6 && b.min[k] <= a.max[k] + 1e-6);
const union = (a, b) => ({ min: a.min.map((v, k) => Math.min(v, b.min[k])), max: a.max.map((v, k) => Math.max(v, b.max[k])) });
const gap = (a, b) => Math.hypot(...[0, 1, 2].map((k) => Math.max(0, a.min[k] - b.max[k], b.min[k] - a.max[k])));
const volume = (a) => (a.max[0] - a.min[0]) * (a.max[1] - a.min[1]) * (a.max[2] - a.min[2]);

/** Join boxes that touch, then the nearest ones while there are more than `max`. → { boxes, merged: how many places went into another's region } */
export function joinBoxes(list, max = MAX_REGIONS) {
  const boxes = list.slice();
  const join = (i, j) => { boxes[i] = union(boxes[i], boxes[j]); boxes.splice(j, 1); };
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < boxes.length; i++) for (let j = boxes.length - 1; j > i; j--) if (touch(boxes[i], boxes[j])) { join(i, j); again = true; }
  }
  while (boxes.length > Math.max(1, max)) {
    let best = null;
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const g = gap(boxes[i], boxes[j]), extra = volume(union(boxes[i], boxes[j])) - volume(boxes[i]) - volume(boxes[j]);
      if (!best || g < best.g - 1e-9 || (g < best.g + 1e-9 && extra < best.extra)) best = { i, j, g, extra };
    }
    join(best.i, best.j);
  }
  return { boxes, merged: list.length - boxes.length };
}

/** A bed box as the stronger region the card keeps. Rounded outwards. */
export function regionOf(box, walls, infill) {
  const lo = box.min.map((v) => Math.floor(v * 100 + 1e-6) / 100), hi = box.max.map((v) => Math.ceil(v * 100 - 1e-6) / 100);
  return { kind: 'box', x: r2((lo[0] + hi[0]) / 2), y: r2((lo[1] + hi[1]) / 2), z: Math.max(0, lo[2]), w: r2(Math.max(1, hi[0] - lo[0])), d: r2(Math.max(1, hi[1] - lo[1])), h: r2(Math.max(0.1, hi[2] - Math.max(0, lo[2]))), walls, infill, light: true };
}

export function lightPlan(places, { job, level = 'light', laid = null, margin = MARGIN, within = null, max = MAX_REGIONS } = {}) {
  const now = { walls: Math.round(num(job?.walls, 1, 20, 2)), infill: num(job?.infill, 0, 100, 15) }, want = levelOf(level);
  const next = { walls: Math.min(now.walls, want.walls), infill: Math.min(now.infill, want.infill) };
  const already = next.walls === now.walls && next.infill === now.infill;
  const out = { job: next, now, regions: [], kept: [], merged: 0, dropped: [], already };
  if (already) return out;
  const nozzle = num(job?.nozzle, 0.1, 2, 0.4), m = Math.max(num(margin, 0, 30, MARGIN), 2 * nozzle);
  for (const place of places) {
    const lay = place.laid || laid, box = lay ? bedBox(place.box, lay, m, place.within || within) : null;
    if (box && max > 0) out.kept.push({ place, box, why: place.what }); else out.dropped.push({ place, why: box ? 'room' : 'off' });
  }
  const joined = joinBoxes(out.kept.map((k) => k.box), max);
  out.merged = joined.merged;
  out.regions = joined.boxes.map((b) => regionOf(b, now.walls, now.infill));
  return out;
}

export function saving(before, after, material = null) {
  const side = (s) => {
    const grams = Math.round((Number(s?.grams) || 0) * 10) / 10, seconds = Math.round(Number(s?.seconds) || 0);
    return { grams, seconds, cost: material?.price > 0 ? Math.round(grams / 1000 * material.price * 100) / 100 : null };
  };
  const a = side(before), b = side(after), raw = Number(before?.grams) || 0;
  return { before: a, after: b, share: raw > 0 ? Math.max(0, 1 - (Number(after?.grams) || 0) / raw) : 0 };
}
