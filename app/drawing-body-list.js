/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-body-list.js (0.15 FX.1026): the bodies of a part as a parts list for its drawing, and the item numbers that balloons on
 * bodies carry. DOM-free.
 *
 *   bodyGroups(part, regen)     → [{ item, qty, ids: [body id…], name, size: [mm, mm, mm] (largest first), volume (mm3), material (name | ''), density | null, grams (one body) | null }]
 *                               Identical bodies are one line with a quantity: the same volume (0.1 %), the same box (0.01 mm), the same
 *                               material and, when both were renamed by hand, the same name. Hidden and reference bodies are not listed.
 *   bodyListRows(part, regen)   → [[header…], [row…]…] for a drawing table ([] when the part holds fewer than two bodies)
 *   bodyListRecord(rows, { h, measure }) → those rows as a table record, with its title
 *   bodyNumbers(part, regen)    → Map(body id → item number) for the balloons
 *   bodyPointFor(part, regen, id) → a point on the body in model axes (its box center, moved to the nearest vertex of the body's own faces
 *                               when the center is outside) for a balloon placed without a click
 *   bodyCount(part, regen)      how many bodies there are to list
 */
import { listBodies } from './body-shells.js';
import { bodyRows, materialOfBody } from './body-material.js';
import { bodyLabel } from './bodies.js';
import { tableFromRows } from './draftkit/tables.js';
import { t } from './i18n.js';

const r1 = (v) => Math.round(v * 1e4) / 1e4;
const fmt = (v) => String(Number(Number(v).toFixed(2)));
const massText = (g) => (g === null || g === undefined ? '' : g >= 1000 ? String(Number((g / 1000).toFixed(3))) + ' kg' : String(Number(g.toFixed(2))) + ' g');

/** The bodies of the built part that are kept (not hidden, not reference) with their volume, box and material. */
function bodiesOf(part, regen) {
  const rows = bodyRows(part, regen);
  if (!rows.length) return [];
  const keep = new Set(rows.map((r) => r.shell || r.id));
  return listBodies(part, regen).filter((b) => keep.has(b.id) && Number.isFinite(b.volume) && b.volume > 0).map((b) => {
    const size = [0, 1, 2].map((k) => b.bbox.max[k] - b.bbox.min[k]).sort((p, q) => q - p);
    const own = part.bodyInfo?.[b.id]?.name || '';
    const mat = materialOfBody(part, regen, b.id);
    const density = mat && Number.isFinite(mat.density) && mat.density > 0 ? mat.density : null;
    return { id: b.id, name: own || bodyLabel(part, b.id), own, size, volume: b.volume, material: mat?.name || '', density, grams: density === null ? null : b.volume * density / 1000, bbox: b.bbox };
  });
}

const sameBody = (a, b) => Math.abs(a.volume - b.volume) <= 1e-3 * Math.max(a.volume, b.volume) && a.size.every((v, k) => Math.abs(v - b.size[k]) <= 0.01)
  && a.material === b.material && (!a.own || !b.own || a.own === b.own);

export function bodyGroups(part, regen) {
  const groups = [];
  for (const b of bodiesOf(part, regen)) {
    const hit = groups.find((g) => sameBody(g.first, b));
    if (hit) { hit.ids.push(b.id); hit.qty++; continue; }
    groups.push({ first: b, ids: [b.id], qty: 1 });
  }
  return groups.map((g, i) => ({ item: i + 1, qty: g.qty, ids: g.ids, name: g.first.name, size: g.first.size.map(r1), volume: g.first.volume, material: g.first.material, density: g.first.density, grams: g.first.grams }));
}

export const bodyCount = (part, regen) => bodiesOf(part, regen).length;

export function bodyListRows(part, regen) {
  const groups = bodyGroups(part, regen);
  if (groups.reduce((n, g) => n + g.qty, 0) < 2) return [];
  return [
    ['item', 'qty', 'name', 'size', 'material', 'mass'].map((k) => t('draw.bl.h.' + k)),
    ...groups.map((g) => [String(g.item), String(g.qty), g.name, g.size.map(fmt).join(' x '), g.material, massText(g.grams)]),
  ];
}

export const bodyListRecord = (rows, { h = 2.5, measure = null } = {}) => tableFromRows(rows, { h, header: true, title: t('draw.bl.title'), measure });

export function bodyNumbers(part, regen) {
  const m = new Map();
  for (const g of bodyGroups(part, regen)) for (const id of g.ids) m.set(id, g.item);
  return m;
}

/** A point of a body in model axes: the middle of its box. */
export function bodyPointFor(part, regen, id) {
  const b = bodiesOf(part, regen).find((x) => x.id === id);
  return b ? [0, 1, 2].map((k) => r1((b.bbox.min[k] + b.bbox.max[k]) / 2)) : null;
}

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/**
 * The first body a ray o + dir * t meets (t >= 0; the ray starts on the viewer's side, so the first is the one that is seen).
 * `only` limits the search to one body id. → { id, point (model axes), dist (t) } or null.
 */
export function bodyHit(part, regen, o, dir, only = null) {
  const m = regen?.mesh;
  if (!m?.indices?.length) return null;
  const keep = new Set(bodyRows(part, regen).map((r) => r.shell || r.id));
  let best = null;
  for (const b of listBodies(part, regen)) {
    if (!keep.has(b.id) || (only && b.id !== only)) continue;
    for (const t0 of b.tris) {
      const P = [0, 1, 2].map((k) => { const i = m.indices[t0 * 3 + k] * 3; return [m.positions[i], m.positions[i + 1], m.positions[i + 2]]; });
      const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], e2 = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
      const h = [dir[1] * e2[2] - dir[2] * e2[1], dir[2] * e2[0] - dir[0] * e2[2], dir[0] * e2[1] - dir[1] * e2[0]];   // dir x e2
      const det = dot3(e1, h);
      if (Math.abs(det) < 1e-12) continue;
      const s = [o[0] - P[0][0], o[1] - P[0][1], o[2] - P[0][2]], u = dot3(s, h) / det;
      if (u < -1e-9 || u > 1 + 1e-9) continue;
      const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = dot3(dir, q) / det;
      if (v < -1e-9 || u + v > 1 + 1e-9) continue;
      const tt = dot3(e2, q) / det;   // the ray is o + dir * tt
      if (tt < 0) continue;
      if (!best || tt < best.dist) best = { id: b.id, point: [0, 1, 2].map((k) => r1(o[k] + dir[k] * tt)), dist: tt };
    }
  }
  return best;
}

/** A point on the body's visible skin in a view with this basis ({ right, up, dir }) and where it falls in the view (u, v), or null when the body is hidden behind others. */
export function bodyPointInView(part, regen, id, basis) {
  const b = bodiesOf(part, regen).find((x) => x.id === id);
  if (!b) return null;
  const c = [0, 1, 2].map((k) => (b.bbox.min[k] + b.bbox.max[k]) / 2);
  const cu = dot3(c, basis.right), cv = dot3(c, basis.up);
  const ext = [0, 1, 2].map((k) => b.bbox.max[k] - b.bbox.min[k]);
  const ru = Math.abs(basis.right[0]) * ext[0] + Math.abs(basis.right[1]) * ext[1] + Math.abs(basis.right[2]) * ext[2];
  const rv = Math.abs(basis.up[0]) * ext[0] + Math.abs(basis.up[1]) * ext[1] + Math.abs(basis.up[2]) * ext[2];
  const far = Math.max(...ext, 1) * 4 + Math.hypot(...c);
  for (const [fu, fv] of [[0, 0], [-0.25, 0], [0.25, 0], [0, -0.25], [0, 0.25], [-0.25, -0.25], [0.25, 0.25], [-0.25, 0.25], [0.25, -0.25], [-0.4, 0], [0.4, 0], [0, -0.4], [0, 0.4]]) {
    const u = cu + fu * ru, v = cv + fv * rv;
    const o = [0, 1, 2].map((k) => basis.right[k] * u + basis.up[k] * v + basis.dir[k] * far);
    const hit = bodyHit(part, regen, o, basis.dir.map((x) => -x));
    if (hit && hit.id === id) return { point: hit.point, uv: [r1(dot3(hit.point, basis.right)), r1(dot3(hit.point, basis.up))] };
  }
  return null;
}
