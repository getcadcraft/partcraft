/* SPDX-License-Identifier: Apache-2.0 */
/**
 * furniture-part.js (0.17 FX.1325): a piece of furniture as a PartCraft part with one body per board. DOM-free.
 *
 *   furniturePart(pieces, { name }) → part (part.js), or throws
 *   pieces = [{ name, material?: { name, density }, kind: 'box', box: [x0, y0, z0, x1, y1, z1] }
 *             | { …, kind: 'prism', x0, x1, profile: [[y, z]…] }      a side view carried across (a notched side board)
 *             | { …, kind: 'mesh', positions: [x, y, z…], indices }]   any other shape, as triangles
 *   Coordinates are millimeters in the furniture's own frame: x across, y from the front to the back, z up.
 *   PartCraft's up is Y, so (x, y, z) is written as (x, z, −y).
 *
 * The boards come as ONE import step holding one solid each (`solids`, as a STEP file's solids are kept), each a body with its
 * name and material. The mesh kernel, which every build has, joins touching boards that separate steps add into one solid; the
 * solids of one import stay apart.
 */
import { newPart, addFeature, readPart, toJSON } from './part.js';
import { encodeMesh } from './meshimport.js';

const num = (v) => Math.round(v * 1000) / 1000;

/** Ears cut off a simple outline given counter-clockwise → [[a, b, c]] corner numbers. */
function ears(pts) {
  const left = pts.map((_, i) => i), out = [];
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const within = (p, a, b, c) => turn(a, b, p) >= -1e-9 && turn(b, c, p) >= -1e-9 && turn(c, a, p) >= -1e-9;
  for (let guard = 0; left.length > 3 && guard < 500; guard++) {
    const n = left.length;
    const k = left.findIndex((i, at) => {
      const h = left[(at + n - 1) % n], j = left[(at + 1) % n];
      if (turn(pts[h], pts[i], pts[j]) <= 1e-9) return false;
      return !left.some((o) => o !== h && o !== i && o !== j && within(pts[o], pts[h], pts[i], pts[j]));
    });
    if (k < 0) break;
    out.push([left[(k + n - 1) % n], left[k], left[(k + 1) % n]]);
    left.splice(k, 1);
  }
  if (left.length === 3) out.push([left[0], left[1], left[2]]);
  return out;
}

/** One board as closed triangles, faces outward, in the furniture's frame. */
function solidOf(q) {
  const positions = [], indices = [];
  if (q.kind === 'mesh') {
    const at = new Map();   // corners at one place are one corner (a model lists them once per face)
    const of = [];
    for (let i = 0; i < q.positions.length; i += 3) {
      const p = [q.positions[i], q.positions[i + 1], q.positions[i + 2]].map(num), key = p.join(',');
      if (!at.has(key)) { at.set(key, positions.length / 3); positions.push(...p); }
      of.push(at.get(key));
    }
    for (let i = 0; i < q.indices.length; i += 3) {
      const [a, b, c] = [of[q.indices[i]], of[q.indices[i + 1]], of[q.indices[i + 2]]];
      if (a !== b && b !== c && c !== a) indices.push(a, b, c);
    }
    return { positions, indices };
  }
  let prof, x0, x1;
  if (q.kind === 'prism') {
    prof = q.profile.map(([y, z]) => [num(y), num(z)]); x0 = num(q.x0); x1 = num(q.x1);
  } else {
    const [a, b, c, d, e, f] = q.box.map(num);
    prof = [[b, c], [e, c], [e, f], [b, f]]; x0 = a; x1 = d;
  }
  const area = prof.reduce((s, p, i) => { const r = prof[(i + 1) % prof.length]; return s + p[0] * r[1] - r[0] * p[1]; }, 0);
  if (area < 0) prof.reverse();
  const n = prof.length;
  for (const x of [x0, x1]) for (const [y, z] of prof) positions.push(x, y, z);
  for (const [a, b, c] of ears(prof)) indices.push(a, c, b, n + a, n + b, n + c);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; indices.push(i, j, n + j, i, n + j, n + i); }
  return { positions, indices };
}

export function furniturePart(pieces, { name = 'Furniture' } = {}) {
  if (!Array.isArray(pieces) || !pieces.length) throw new Error('no pieces');   // i18n-ignore: a developer's message
  const part = newPart(name);
  const positions = [], indices = [], solids = [];
  for (const q of pieces) {
    const s = solidOf(q), base = positions.length / 3;
    for (let i = 0; i < s.positions.length; i += 3) positions.push(s.positions[i], s.positions[i + 2], -s.positions[i + 1]);
    for (const k of s.indices) indices.push(base + k);
    solids.push({ name: String(q.name || '').slice(0, 80), tris: s.indices.length / 3 });
  }
  const f = addFeature(part, 'import', { file: name, mesh: encodeMesh({ positions, indices }), units: 'mm', up: 'y', op: 'add', report: {}, solids });
  f.name = String(name).slice(0, 80);
  const info = {};
  pieces.forEach((q, k) => {
    info[k ? `${f.id}:${k + 1}` : f.id] = { name: solids[k].name || `${f.name} ${k + 1}`, ...(q.material ? { material: { name: String(q.material.name).slice(0, 80), density: q.material.density } } : {}) };
  });
  part.bodyInfo = info;
  const back = readPart(toJSON(part));   // the reader is the judge of what a part may be
  return back.part || back;
}
