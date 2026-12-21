/* SPDX-License-Identifier: Apache-2.0 */
/**
 * export-chord.js — the chord tolerance of a mesh export (0.15 MW.856). DOM-free.
 *
 * With a tolerance typed (mm), the file is written from a build of its own in which no curved face strays further than that
 * from the true surface. The open part and the view are never touched: the build is made from a copy.
 *   mesh kernel    the facet count per turn (what Curves sets) is worked out from the largest radius (sagitta R(1 − cos(π/n))),
 *                  the built copy is measured, and built again finer if something still strays. FACETS_MIN ≤ n ≤ FACETS_MAX.
 *   exact kernels  the tolerance goes to the tessellator.
 * Imported meshes are written as they are (their triangles are the data).
 *
 *   cleanChord(v) → mm | null                 the typed or stored value
 *   countFor(tol, radius) → n | null          facets per turn for a circle of that radius
 *   measureChord(regen, part) → { radius, dev, imported }
 *   chordShape(part, regen, tol, { upTo, build }) → { part, regen, n, dev, curved, reached, capped, failed, exact, imported }
 *   firstRolled(part, regen) → upTo | null
 *   chordWorst(results) → one of them, to say for a whole assembly
 *   chordWords(tol, result) → the sentence for the status line
 *   chordPref                                  the app sets get / set / env (the setting and which kernel builds)
 */
import * as P from './part.js';
import { prepare as prepareAddonFeatures } from './addon-features.js';
import { t } from './i18n.js';

export const CHORD_MIN = 0.001, CHORD_MAX = 1000;
export const FACETS_MIN = 16, FACETS_MAX = 512;
const MAX_BUILDS = 4;

export const chordPref = { get: () => null, set: () => {}, env: () => ({}) };

/** 0.16 MW.1142: the Facets choice: a grade is a chord tolerance (mm); '' = Own tolerance (the typed value, none = the part as built). */
export const FACET_GRADES = { coarse: 0.2, normal: 0.05, fine: 0.01 };
export const FACET_CHOICES = ['', 'coarse', 'normal', 'fine'];
export const cleanFacets = (v) => (Object.prototype.hasOwnProperty.call(FACET_GRADES, v) ? v : '');
/** The tolerance a mesh export uses: the grade's, else the typed one (null = as built). */
export const effectiveChord = (own, grade) => { const g = cleanFacets(grade); return g ? FACET_GRADES[g] : cleanChord(own); };

export function cleanChord(v) {
  const x = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof x === 'number' && Number.isFinite(x) && x >= CHORD_MIN && x <= CHORD_MAX ? x : null;
}

const clampCount = (n) => Math.min(FACETS_MAX, Math.max(FACETS_MIN, n));

/** n chords of a circle stray R(1 − cos(π/n)) = 2R sin²(π/2n). */
export function countFor(tol, radius) {
  if (!(radius > 0) || !(tol > 0)) return null;
  const x = Math.sqrt(tol / (2 * radius));
  return clampCount(x >= 1 ? FACETS_MIN : Math.ceil(Math.PI / (2 * Math.asin(x)) - 1e-9));
}

const importedIds = (part) => new Set((part?.features || []).filter((f) => f.type === 'import' || f.type === 'generated').map((f) => f.id));

/**
 * What a built mesh is like: the largest radius of its round faces, and how far its triangles stray from the true surfaces
 * (edge midpoints and centroids on cylinders, cones, spheres and tori; on other smooth faces an estimate from the turn
 * between neighbouring triangles). Faces of imported meshes are left out.
 */
export function measureChord(regen, part) {
  const mesh = regen?.mesh, faces = regen?.faces || [];
  const out = { radius: 0, dev: 0, imported: false };
  const imports = importedIds(part);
  out.imported = imports.size > 0 && (part.features || []).some((f) => imports.has(f.id) && regen?.results?.get(f.id)?.status === 'ok');
  if (!mesh?.triFace || !mesh.indices?.length) return out;
  const Q = mesh.positions, I = mesh.indices, nt = I.length / 3;
  const skip = faces.map((f) => !!f.name && String(f.name).split(/[^A-Za-z0-9_-]+/).some((s) => imports.has(s)));
  const pt = (i) => [Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /** → { d: distance from the surface, r: the radius there } */
  const at = (f, p) => {
    if (f.type === 'cylinder' && f.axis) { const w = sub(p, f.axis.o), h = dot(w, f.axis.d); return { d: Math.abs(Math.hypot(...sub(w, f.axis.d.map((c) => c * h))) - f.r), r: f.r }; }
    const s = f.surf;
    if (!s) return null;
    if (s.type === 'sphere') return { d: Math.abs(Math.hypot(...sub(p, s.c)) - s.r), r: s.r };
    const w = sub(p, s.type === 'torus' ? s.c : s.o), h = dot(w, s.d), rho = Math.hypot(...sub(w, s.d.map((c) => c * h)));
    if (s.type === 'torus') return { d: Math.abs(Math.hypot(rho - s.R, h) - s.r), r: s.R + s.r };
    if (s.type === 'cone') return { d: Math.abs(rho - (s.r0 + h * s.k)) / Math.hypot(1, s.k), r: rho };
    return null;
  };
  const smooth = new Map();   // edge of an unclassified face → its first triangle
  const normals = new Array(nt);
  for (let tri = 0; tri < nt; tri++) {
    const fi = mesh.triFace[tri], f = faces[fi];
    if (!f || skip[fi] || f.type === 'plane' || f.type === 'thread') { if (f && !skip[fi] && f.type === 'thread') out.radius = Math.max(out.radius, f.r || 0); continue; }
    const ids = [I[tri * 3], I[tri * 3 + 1], I[tri * 3 + 2]], v = ids.map(pt);
    if (f.type === 'cylinder' || f.surf) {
      let local = 0;
      for (const p of v) { const q = at(f, p); if (q) local = Math.max(local, q.r); }
      out.radius = Math.max(out.radius, local);
      const samples = [0, 1, 2].map((k) => v[k].map((c, j) => (c + v[(k + 1) % 3][j]) / 2));
      samples.push(v[0].map((c, j) => (c + v[1][j] + v[2][j]) / 3));
      for (const p of samples) { const q = at(f, p); if (q && q.d <= 0.25 * local) out.dev = Math.max(out.dev, q.d); }
      continue;
    }
    const n = cross(sub(v[1], v[0]), sub(v[2], v[0])), area2 = Math.hypot(...n);
    if (!(area2 > 0)) continue;
    normals[tri] = { n: n.map((c) => c / area2), area2 };
    for (let k = 0; k < 3; k++) {
      const a = ids[k], b = ids[(k + 1) % 3], key = fi + ':' + (a < b ? a + ':' + b : b + ':' + a);
      const other = smooth.get(key);
      if (other === undefined) { smooth.set(key, tri); continue; }
      const turn = Math.acos(Math.max(-1, Math.min(1, dot(normals[tri].n, normals[other].n))));
      const len = Math.hypot(...sub(v[(k + 1) % 3], v[k]));
      // a chord of width w turning θ to its neighbour strays about wθ/8
      if (len > 0 && turn < Math.PI / 3) out.dev = Math.max(out.dev, Math.min(area2, normals[other].area2) / len * turn / 8);
    }
  }
  return out;
}

const errorsOf = (regen) => new Set([...(regen?.results || [])].filter(([, r]) => r.status === 'error').map(([id]) => id));
const usable = (made, was) => !!made?.mesh?.indices?.length && [...errorsOf(made)].every((id) => errorsOf(was).has(id));

/** Where the open build stops (a feature being edited, or the history slider), so the export build stops there too. */
export const firstRolled = (part, regen) => { const i = (part?.features || []).findIndex((f) => regen?.results?.get(f.id)?.status === 'rolled'); return i < 0 ? null : i; };

/** A copy of the part to build from: the open one is never changed. */
function copyOf(part, resolution) {
  const copy = P.readPart(P.toJSON(part));
  if (resolution) copy.resolution = resolution;
  if (part.rollback !== undefined) copy.rollback = part.rollback;
  prepareAddonFeatures(copy);
  return copy;
}

/** Which kernel builds here → { exact(copy, upTo, tol) → regen } or { mesh(copy, upTo) → regen }. */
async function appBuild() {
  const env = chordPref.env();
  if (env.useExact) return { exact: (copy, upTo, tol) => env.exact.call('regen', { part: copy, upTo, tol }) };
  if (env.krn) {
    return {
      exact: (copy, upTo, tol) => env.krn.call('regen', { part: copy, upTo, tol }),
      mesh: (copy, upTo) => env.krn.call('regen', { part: copy, upTo }),
    };
  }
  const { regenerate } = await import('./kernel.js');
  return { mesh: async (copy, upTo) => { await new Promise((r) => setTimeout(r, 0)); return regenerate(copy, env.M, { upTo, checkpoints: false }); } };
}

export async function chordShape(part, regen, tol, { upTo = null, build = null } = {}) {
  const asIs = { part, regen, n: null, dev: 0, curved: false, reached: true, capped: false, failed: false, exact: false, imported: false };
  if (!(tol > 0) || !regen?.mesh) return asIs;
  const first = measureChord(regen, part);
  asIs.imported = first.imported;
  const B = build || await appBuild();
  if (B.exact) {
    const copy = copyOf(part);
    const made = await B.exact(copy, upTo, tol);
    if (!made?.krn?.fallback) return usable(made, regen) ? { ...asIs, part: copy, regen: made, curved: true, exact: true } : { ...asIs, failed: true };
  }
  if (!first.radius && !(first.dev > 0)) return asIs;   // nothing curved: the facets are the shape
  const now = part.resolution || 64;
  let n = countFor(tol, first.radius) ?? clampCount(Math.ceil(now * Math.sqrt(first.dev / tol)));
  let best = null, before = Infinity;
  for (let round = 0; round < MAX_BUILDS; round++) {
    const copy = n === now ? part : copyOf(part, n);
    const made = n === now ? regen : await B.mesh(copy, upTo);
    if (!usable(made, regen)) break;
    const m = n === now ? first : measureChord(made, copy);
    if (!best || m.dev < best.dev) best = { part: copy, regen: made, n, dev: m.dev };
    if (m.dev <= tol * (1 + 1e-4) || n >= FACETS_MAX || m.dev > before * 0.97) break;
    before = m.dev;
    n = clampCount(Math.max(n + 1, Math.ceil(n * Math.sqrt(m.dev / tol) * 1.01)));
  }
  // a feature that cannot be built at this count: finer than asked is tried from the open part's own
  if (!best) return { ...asIs, curved: true, failed: true, dev: first.dev, n: now, reached: first.dev <= tol * (1 + 1e-4) };
  const reached = best.dev <= tol * (1 + 1e-4);
  return { ...asIs, ...best, curved: true, reached, capped: !reached && best.n >= FACETS_MAX };
}

/** A length as the status line writes it: 3 significant digits. */
const mm = (v) => String(Number(v.toPrecision(3)));

/** Many parts (an assembly) in one sentence: what a reader must hear first wins. */
export function chordWorst(list) {
  const curved = list.filter((r) => r.curved), short = curved.filter((r) => !r.reached && !r.failed);
  const pick = list.find((r) => r.failed) || short.sort((a, b) => b.dev - a.dev)[0] || curved.filter((r) => !r.exact).sort((a, b) => b.n - a.n)[0] || curved[0] || list[0];
  return { ...pick, imported: list.some((r) => r.imported) };
}

export function chordWords(tol, r) {
  const out = [];
  if (r.failed) out.push(t('mw856.done.failed', { tol: mm(tol) }));
  else if (r.exact) out.push(t('mw856.done.exact', { tol: mm(tol) }));
  else if (!r.curved) out.push(t('mw856.done.flat', { tol: mm(tol) }));
  else if (r.reached) out.push(t('mw856.done.ok', { tol: mm(tol), n: r.n }));
  else out.push(t(r.capped ? 'mw856.done.capped' : 'mw856.done.short', { tol: mm(tol), n: r.n, max: FACETS_MAX, got: mm(r.dev) }));
  if (r.imported) out.push(t('mw856.done.imported'));
  return out.join(' ');
}
