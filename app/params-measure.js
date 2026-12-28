/* SPDX-License-Identifier: Apache-2.0 */
/**
 * params-measure.js — a parameter that is measured on the part (0.16 MW.899; DOM-free).
 *
 * A variable with `measure: { kind, a, b? }` (params.js cleanMeasure) holds in `expr` the last number measured, so
 * everything that reads parameters builds from it as from any other. After a rebuild remeasure() works the number out
 * again from the built part; when it moved, the app writes it and builds once more (createSettler: at most 3 times).
 *
 * 0.16 MW.1252: a distance between two round things may carry `main`: 'nearest' | 'centre' | 'farthest' (measure.js
 * roundPair); without it the value is the least distance, as before.
 *
 * The references are the stable ones of topo-refs.js: a face { name, at }, an edge { kind, name, faces, at } (with
 * `pt`: 'mid' | 'center' for its midpoint or its circle's centre) and a corner { kind, name, at }. A place clicked on a
 * face is never kept: a spot stands for its face.
 *
 *   offers(build, picks) → { list: [{ kind, value, a, b? }], why }   what Make parameter can keep of Measure's picks,
 *        the usual one first; why ('' when the list has something): 'assembly' | 'body' | 'cut' | 'curve' | 'unnamed' |
 *        'spot' | 'pair' | 'point' | 'none' | 'two'
 *   valueOf(build, measure, exact?) → Promise<number|null>   null: what was measured is gone. exact(a, b) → the exact
 *        worker's { distance } for two picks (used for anything that is not flat faces or points)
 *   remeasure(params, build, exact?) → Promise<{ moved: [{ name, value }], gone: [names] }>   changes nothing
 *   write(params, moved)
 *   picksOf(build, measure) → [pick, pick?] | null   for showing them in the view
 */
import * as ME from './measure.js';
import * as TR from './topo-refs.js';
import * as V from './vec.js';

export const MAX_PASSES = 3;
export const TOL = 1e-6;
const tidy = (v) => Math.round(v * 1e6) / 1e6 + 0;
const FACETED = 1e-3;   // mm: how far facet distance may be from the gap of two flat faces and still be that gap

export const measuredVars = (params) => (params?.vars || []).filter((v) => v.measure);
const named = (build) => !!(build && (build.exact || build.named) && build.faces && build.mesh);

// ---------------------------------------------------------------- references ↔ picks
const pickOfRef = (build, ref) => {
  const tbl = TR.tables(build), kind = TR.kindOfRef(ref), rec = TR.find(kind, tbl, ref);
  if (!rec) return null;
  const target = { build };
  if (kind === 'face') return { kind: 'face', target, matrix: null, index: rec.index, local: rec.at };
  if (kind === 'vertex') return { kind: 'vertex', target, matrix: null, local: rec.at };
  const e = build.edges[rec.index];
  if (ref.pt === 'mid') return { kind: 'midpoint', target, matrix: null, local: e.type === 'line' ? V.mul(V.add(e.a, e.b), 0.5) : e.at };
  if (ref.pt === 'center') {
    const c = circleIn(build, rec.index);
    return c ? { kind: 'center', target, matrix: null, local: c.c } : null;
  }
  return { kind: 'edge', target, matrix: null, index: rec.index, at: e.at, local: e.at };
};
/** The circle an edge is, from the kernel's own record where it gives one. */
function circleIn(build, index) {
  const e = build.edges[index];
  if (!e || e.type !== 'circle') return null;
  return e.circ ? { c: e.circ.c, r: e.circ.r } : ME.circleOf(e, build, index);
}

/** A Measure pick → the reference to keep, or null (nothing named there). */
export function refFor(build, pick) {
  if (!named(build)) return null;
  const tbl = TR.tables(build);
  if (pick.kind === 'face' || pick.spot) {
    const rec = tbl.faces.find((f) => f.index === pick.index);
    return rec ? TR.refOf('face', rec) : null;
  }
  if (pick.kind === 'vertex') {
    const rec = TR.nearest('vertex', tbl, pick.local, 1e-3);
    return rec ? TR.refOf('vertex', rec) : null;
  }
  const index = pick.kind === 'edge' ? pick.index : pick.edge;
  const rec = tbl.edges.find((e) => e.index === index);
  if (!rec) return null;
  const ref = TR.refOf('edge', rec);
  if (pick.kind === 'midpoint') ref.pt = 'mid';
  if (pick.kind === 'center') ref.pt = 'center';
  return ref;
}

export function picksOf(build, measure) {
  if (!named(build) || !measure) return null;
  const out = [pickOfRef(build, measure.a), ...(measure.b ? [pickOfRef(build, measure.b)] : [])];
  return out.every(Boolean) ? out : null;
}

// ---------------------------------------------------------------- the number
async function distanceOf(build, A, B, ia, ib, exact) {
  if (ME.isPointPick(A) && ME.isPointPick(B)) return V.len(V.sub(ib.p, ia.p));
  const facets = () => ME.meshDistance(ME.geometryOf(build, A), ME.geometryOf(build, B)).distance;
  // two parallel flat faces that face each other across their gap: the kernel's own planes, not the facets
  if (ia.type === 'plane' && ib.type === 'plane' && Math.abs(Math.abs(V.dot(ia.n, ib.n)) - 1) < 1e-9) {
    const gap = Math.abs(V.dot(V.sub(ib.o, ia.o), ia.n)), d = facets();
    return Math.abs(d - gap) < FACETED ? gap : d;
  }
  if (exact) { const d = await exact(A, B); if (d && Number.isFinite(d.distance)) return d.distance; }
  return facets();
}

async function raw(build, kind, picks, exact, main) {
  const [A, B] = picks;
  if (kind === 'distance' || kind === 'angle') {
    if (!B) return null;
    const ia = ME.info(build, A), ib = ME.info(build, B);
    if (kind === 'distance' && main) return ME.mainOf(ME.roundPair(ia, ib), main)?.distance ?? null;   // MW.1252
    if (kind === 'distance') return distanceOf(build, A, B, ia, ib, exact);
    return ME.pair(A, B, ia, ib, { distance: 0, p1: [0, 0, 0], p2: [0, 0, 0] }).angle ?? null;
  }
  if (B) return null;
  if (A.kind === 'face') { const i = ME.info(build, A); return i.type === 'cylinder' && i.r > 0 && kind !== 'length' ? (kind === 'diameter' ? 2 * i.r : i.r) : null; }
  if (A.kind !== 'edge') return null;
  const e = build.edges[A.index], c = circleIn(build, A.index);
  if (kind === 'length') {
    if (e.type === 'line') return V.len(V.sub(e.b, e.a));
    return c && V.len(V.sub(e.a, e.b)) < 1e-9 * Math.max(1, V.len(e.a)) ? 2 * Math.PI * c.r : e.len;
  }
  return c ? (kind === 'diameter' ? 2 * c.r : c.r) : null;
}

export async function valueOf(build, measure, exact = null) {
  const picks = picksOf(build, measure);
  if (!picks) return null;
  const v = await raw(build, measure.kind, picks, exact, measure.main);
  return Number.isFinite(v) ? tidy(v) : null;
}

// ---------------------------------------------------------------- what Make parameter offers
export async function offers(build, picks, exact = null, main = null) {
  const no = (why) => ({ list: [], why });
  if (!picks?.length) return no('none');
  if (picks.length > 2) return no('two');
  if (picks.some((p) => p.target?.id)) return no('assembly');
  if (picks.some((p) => p.curve)) return no('curve');
  if (picks.some((p) => p.kind === 'arc')) return no('cut');
  if (picks.some((p) => p.kind === 'body')) return no('body');
  if (!named(build)) return no('unnamed');
  const refs = picks.map((p) => refFor(build, p));
  if (refs.some((r) => !r)) return no('unnamed');
  const spots = picks.filter((p) => p.spot).length;
  let kinds;
  if (picks.length === 1) {
    if (picks[0].spot || picks[0].kind === 'face') kinds = ['diameter', 'radius'];
    else if (picks[0].kind === 'edge') kinds = circleIn(build, picks[0].index) ? ['diameter', 'radius', 'length'] : ['length'];
    else return no('point');
  } else {
    if (spots === 1) return no('spot');
    if (JSON.stringify(refs[0]) === JSON.stringify(refs[1])) return no('pair');
    kinds = ['distance', 'angle'];
  }
  const list = [];
  for (const kind of kinds) {
    const m = { kind, a: refs[0], ...(refs[1] ? { b: refs[1] } : {}) };
    let value = await valueOf(build, m, exact);
    // MW.1252: two round things keep the main distance that is shown. 'nearest' is written only where it is not the least distance
    if (kind === 'distance' && main && value !== null) {
      const chosen = await valueOf(build, { ...m, main }, exact);
      if (chosen !== null && (main !== 'nearest' || Math.abs(chosen - value) > TOL)) { m.main = main; value = chosen; }
    }
    if (value !== null) list.push({ ...m, value });
  }
  // two faces or edges that are not parallel meet or cross: the angle is the usual answer, else the distance
  const angle = list.findIndex((o) => o.kind === 'angle');
  if (angle > 0 && list[angle].value > 0.01 && list[angle].value < 179.99) list.unshift(...list.splice(angle, 1));
  return list.length ? { list, why: '' } : no(picks.length === 1 && picks[0].spot ? 'spot' : 'pair');
}

// ---------------------------------------------------------------- after a rebuild
export async function remeasure(params, build, exact = null) {
  const moved = [], gone = [];
  for (const v of measuredVars(params)) {
    const value = await valueOf(build, v.measure, exact);
    if (value === null) gone.push(v.name);
    else if (!(Math.abs(Number(v.expr) - value) <= TOL)) moved.push({ name: v.name, value });
  }
  return { moved, gone };
}
export function write(params, moved) {
  for (const m of moved) { const v = params.vars.find((x) => x.name === m.name); if (v) v.expr = String(m.value); }
}

/**
 * Counts the builds a measured value causes. step(key, moved) after each full build: key = what the person last did
 * (their newest undo step and part): a new key starts the count again. → 'settled' | 'again' (write and build) |
 * 'stuck' (moved for the fourth time: keep the numbers and say so).
 */
export function createSettler() {
  let was = [], passes = 0;
  return {
    step(key, moved) {
      if (key.length !== was.length || key.some((k, i) => k !== was[i])) { was = key; passes = 0; }
      if (!moved.length) { passes = 0; return 'settled'; }
      if (passes >= MAX_PASSES) return 'stuck';
      passes++;
      return 'again';
    },
  };
}
