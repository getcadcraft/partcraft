/* SPDX-License-Identifier: Apache-2.0 */
/**
 * script-components-cache.js — identical component instances are built once and placed (0.16 MW.934; DOM-free).
 *
 * A component's body is built one time, unplaced, for each distinct key: a hash of the normalized definition (and the
 * definitions it uses), the input values, the kernel's name and the settings that shape it. Every instance then places a
 * moved and turned copy under its own face names. Kept in memory for the session (the page's, or the kernel worker's).
 *
 * An instance is placed from the cache only when that gives the same result as building its steps: the steps are still what
 * the definition makes, no later step refers to them, and its cuts cannot reach material made before it. Anything else is
 * built step by step, as always.
 *
 * kernel.js calls plan() once per build; the plan answers at(index) for the first step of an instance.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import * as SC from './script-components.js';
import { componentIo } from './script.js';
import { solveSketch } from './solver.js';

export const KERNEL_NAME = 'mesh';
export const CACHE_LIMITS = Object.freeze({ entries: 200, tris: 1500000 });
const CACHE = { M: null, map: new Map(), tris: 0, on: true, cleared: 0 };

const drop = (key) => {
  const e = CACHE.map.get(key);
  if (!e) return;
  CACHE.map.delete(key);
  if (e.body) { CACHE.tris -= e.tris; try { e.body.delete(); } catch { /* already gone */ } }
};
/** Free every body the cache holds. */
export function clearComponentCache() { for (const k of [...CACHE.map.keys()]) drop(k); CACHE.tris = 0; CACHE.M = null; }
/** Reuse on or off (off also empties the cache). */
export function setComponentReuse(on) { if (!on) clearComponentCache(); CACHE.on = !!on; }
export const componentReuse = () => CACHE.on;
export const componentCacheSize = () => CACHE.map.size;

function hash(s) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36) + ':' + s.length;
}

/** A definition as written, without comments and blank lines (the line reader has dropped them). */
const normalDef = (def) => [def.name, def.inputs.map((i) => [i.key, i.type, i.value, i.min ?? null, i.max ?? null, i.options ?? null]), def.lines.map((L) => (L.indent ? ' ' : '') + L.body.replace(/\s+/g, ' ').trim())];
/** The keys of the definitions a definition uses, and theirs. */
function childKeys(def, defs, seen = new Set([def.name])) {
  const out = [];
  for (const L of def.lines) {
    const m = !L.indent && /^use\s+([A-Za-z][A-Za-z0-9_-]*)/.exec(L.body);
    const child = m && defs.get(m[1]);
    if (!child || seen.has(child.name)) continue;
    seen.add(child.name);
    out.push(hash(JSON.stringify(normalDef(child))), ...childKeys(child, defs, seen));
  }
  return out;
}
/** The key of a built component: definition, input values, kernel name, child keys, and what else shapes the body. */
export function componentKey(def, values, defs, { kernel = KERNEL_NAME, resolution = 64, units = 'mm' } = {}) {
  return hash(JSON.stringify([normalDef(def), def.inputs.map((i) => values[i.key]), kernel, childKeys(def, defs), resolution, units]));
}

const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : typeof x === 'number' ? Math.round(x * 1e7) / 1e7 + 0 : x));
/** A step without its name and suppression flag, sketch points as solved. */
const shapeOf = (f) => {
  const { name, ...g } = f;
  if (g.type === 'sketch') g.sketch = { entities: g.sketch.entities, constraints: g.sketch.constraints };
  return canon(g);
};
const normalize = (part, features) => componentIo.check({ format: part.format, version: part.version, name: part.name, units: part.units, resolution: part.resolution, seq: part.seq, rollback: null, features: JSON.parse(JSON.stringify(features)) }).features;

const ID_REF = /(?:^|["@~.])(f\d+)(?=$|["\\.:@~#])/g;
/** Step ids that steps or links outside their own instance refer to. */
function referredFromOutside(part, owner) {
  const out = new Set();
  const scan = (value, own) => {
    ID_REF.lastIndex = 0;
    for (const m of JSON.stringify(value).matchAll(ID_REF)) if (owner.has(m[1]) && owner.get(m[1]) !== own) out.add(m[1]);
  };
  for (const f of part.features) { const { id, name, sketch, ...rest } = f; scan(rest, owner.get(id)); }
  return out;
}

const matrixOf = (place) => {
  const t = place.at || [0, 0, 0];
  if (!t.some(Boolean) && !(place.turned || []).some(Boolean)) return null;
  const R = SC.rotation(place.turned);
  return [R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, t[0], t[1], t[2], 1];
};
const moveBox = (b, M) => {
  if (!M) return b;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let c = 0; c < 8; c++) {
    const p = V.applyMat(M, [0, 1, 2].map((k) => ((c >> k) & 1 ? b.max[k] : b.min[k])));
    for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
  }
  return { min, max };
};
const overlaps = (a, b) => [0, 1, 2].every((k) => a.min[k] < b.max[k] - 1e-6 && b.min[k] < a.max[k] - 1e-6);
const dirOf = (M, d) => (M ? [0, 1, 2].map((k) => M[k] * d[0] + M[4 + k] * d[1] + M[8 + k] * d[2]) : d);
const moveFrame = (fr, M) => (M ? V.frameFor(V.norm(dirOf(M, fr.n)), V.applyMat(M, fr.o)) : fr);

/**
 * Build the definition once, unplaced. → an entry, or { body: null } when this component cannot be placed from a copy.
 * make(part) is the kernel's own build of those steps.
 */
function buildEntry(part, def, values, defs, make) {
  const none = { body: null, tris: 0 };
  let features;
  let nested = null;
  try { ({ features, nested } = SC.expand(def, values, { at: null, turned: null }, { defs, read: componentIo.read })); } catch { return none; }
  if (nested === null) return none;
  if (!features.length || !features.every((f) => SC.PLACEABLE.includes(f.type))) return none;
  for (const f of features) if (f.type === 'sketch') solveSketch(f.sketch);
  const mini = { format: part.format, version: part.version, name: part.name, units: part.units, resolution: part.resolution, seq: features.length + 1, rollback: null, params: { vars: [], links: [] }, features };
  // 0.16 MW.1070: the components this one uses are instances of the mini part too: the build of it plans them against the same cache
  if (nested.length) {
    mini.components = part.components;
    mini.folders = nested.map((n, i) => ({ id: 'd' + (i + 1), name: n.name, first: n.ids[0], last: n.ids[n.ids.length - 1], open: false, use: { comp: n.comp, args: n.args, ...(n.at ? { at: n.at } : {}), ...(n.turned ? { turned: n.turned } : {}), ids: n.ids, vals: '' } }));
  }
  const r = make(mini);
  if (!r) return none;
  const results = [...r.results.values()];
  if (!r.body || results.some((x) => (x.status !== 'ok' && x.status !== 'suppressed') || x.warning) || [...r.tools.values()].some((ts) => ts.some((tl) => tl.op !== 'add' && tl.op !== 'cut' || tl.surfs?.near)) || r.refGeom.size) { r.free(); return none; }
  const cuts = [];
  for (const ts of r.tools.values()) for (const tl of ts) if (tl.op === 'cut') { const b = tl.m.boundingBox(); cuts.push({ min: [...b.min], max: [...b.max] }); }
  cuts.push(...(r.placedCuts || []));   // the cuts of the components placed inside
  const through = features.filter((f) => !f.suppressed && (f.type === 'hole' ? f.through : f.op === 'cut' && f.end !== 'blind' && f.end !== 'mid'));   // these run as far as the body does
  const everywhere = through.length && features.some((f) => f.type === 'cpattern' || f.type === 'mirror');
  const reach = everywhere ? [[1, 1, 1]] : through.map((f) => r.frames.get(f.type === 'sketch' ? f.id : f.sketch)?.n || [1, 1, 1]);
  const bb = r.body.boundingBox();
  const e = { ...r, features, cuts, reach, box: { min: [...bb.min], max: [...bb.max] }, tris: r.body.numTri() };
  r.keep();
  return e;
}

/** Put one instance into the build. */
function place(ctx, origin, faceHints, e, run) {
  const M = run.matrix;
  const ids = run.ids;
  if (e.cuts.length) (ctx.placedCuts ||= []).push(...e.cuts.map((c) => moveBox(c, M)));   // an outer component's entry keeps them
  const local = new Map(e.features.map((f, i) => [f.id, ids[i]]));
  const rename = (s) => (typeof s === 'string' ? s.replace(/(^|[@~.])(f\d+)(?=$|[.:@~#])/g, (all, pre, id) => pre + (local.get(id) ?? id)) : s);
  const surfsOf = (surfs) => (surfs ? (M ? MF.moveSurfs(surfs, M, '') : surfs).map((s) => ({ ...s, name: rename(s.name) })) : surfs);
  const gm = (M ? ctx.T(e.body.transform(M)) : e.body).getMesh();
  // fresh original ids for this copy, so its faces are named after its own steps
  const olds = [...new Set(gm.runOriginalID)];
  const base = ctx.M.Manifold.reserveIDs(olds.length);
  const fresh = new Map(olds.map((o, i) => [o, base + i]));
  gm.runOriginalID = Uint32Array.from(gm.runOriginalID, (o) => fresh.get(o));
  const body = ctx.T(new ctx.M.Manifold(gm));
  for (const o of olds) {
    const to = fresh.get(o);
    const fid = e.origin.get(o);
    if (fid) origin.set(to, local.get(fid));
    if (e.toolSurfs.has(o)) ctx.toolSurfs.set(to, surfsOf(e.toolSurfs.get(o)));
    if (e.faceHints.has(o)) faceHints.set(to, e.faceHints.get(o));
  }
  for (const [id, fr] of e.frames) ctx.frames.set(local.get(id), moveFrame(fr, M));
  for (const [id, list] of e.candidates) ctx.candidates.set(local.get(id), list.map((c) => ({ ref: { ...c.ref }, frame: moveFrame(c.frame, M) })));
  for (const [id, a] of e.axes) ctx.axes.set(local.get(id), M ? { o: V.applyMat(M, a.o), d: V.norm(dirOf(M, a.d)) } : a);
  for (const [id, list] of e.holeAxes) ctx.holeAxes.set(local.get(id), M ? list.map((a) => ({ o: V.applyMat(M, a.o), d: V.norm(dirOf(M, a.d)) })) : list);
  for (const [id, th] of e.threads) {
    const pt = (p) => (M ? V.applyMat(M, p) : p), d = (v) => (M ? V.norm(dirOf(M, v)) : v);
    ctx.threads.set(local.get(id), { ...th, list: th.list.map((x) => ({ ...x, ...(x.o ? { o: pt(x.o) } : {}), ...(x.d ? { d: d(x.d) } : {}) })) });
  }
  for (const [id, list] of e.toolBoxes) ctx.toolBoxes.set(local.get(id), list.map((b) => moveBox(b, M)));
  for (const [id, r] of e.results) ctx.results.set(local.get(id), { ...r });
  return body;
}

/**
 * The instances of this build. → null when the part has none, else { at(index, ctx), report }.
 * built = how many steps the rebuild goes to; when = conditionStates(part); make = the kernel's own build of a mini part.
 */
export function plan(part, M, { built, when, make, parent = null, depth = 0 }) {
  const folders = SC.instanceFolders(part);
  if (!folders.length || depth > SC.COMPONENT_LIMITS.depth) return null;
  // 0.16 MW.1070: inside a component's own build (parent = the report of the whole build) the counts go to that report, and to its `nested`
  const report = parent || { on: CACHE.on, total: 0, built: 0, reused: 0, stepwise: 0, nested: { total: 0, built: 0, reused: 0 } };
  report.total += folders.length;
  if (parent) report.nested.total += folders.length;
  const tally = (k) => { report[k]++; if (parent && report.nested[k] !== undefined) report.nested[k]++; };
  if (CACHE.M !== M) { clearComponentCache(); CACHE.M = M; }
  const index = new Map(part.features.map((f, i) => [f.id, i]));
  const owner = new Map();
  for (const fo of folders) for (const id of fo.use.ids) owner.set(id, fo.id);
  const outside = referredFromOutside(part, owner);
  const linked = new Set((part.params?.links || []).map((l) => String(l.target).split('.')[0]));
  const runs = new Map();
  let defs = null, calc = null;
  for (const fo of folders) {
    const ids = fo.use.ids, start = index.get(ids[0]);
    if (start === undefined || start >= built) continue;
    const run = { fo, ids, start, end: start + ids.length, ok: false };
    runs.set(start, run);
    if (!CACHE.on) continue;
    try {
      if (run.end > built || ids.some((id, i) => part.features[start + i]?.id !== id || outside.has(id) || linked.has(id))) continue;
      defs ||= SC.defsOf(part, componentIo.lex);
      calc ||= SC.calcFor(part.params);
      const def = defs.get(fo.use.comp);
      const use = { comp: fo.use.comp, args: fo.use.args, at: fo.use.at || null, turned: fo.use.turned || null };
      const values = SC.valuesOf(use, def, calc), at = SC.placeOf(use, calc);
      Object.assign(run, { def, values, at, matrix: matrixOf(at), key: componentKey(def, values, defs, { resolution: part.resolution, units: part.units }) });
      run.ok = true;
    } catch { /* built step by step, where the step says what is wrong */ }
  }
  // are the instance's steps still exactly what the definition makes?
  const faithful = (run, e) => {
    if (e.features.length !== run.ids.length) return false;
    const made = normalize(part, SC.settle(SC.transform(e.features, run.at), run.ids, run.fo.name));
    return made.length === run.ids.length && made.every((f, i) => {
      const own = part.features[run.start + i];
      if (!!f.suppressed !== !!own.suppressed || own.buildWhen || when.get(own.id)) return false;
      if (own.type === 'sketch') solveSketch(own.sketch);
      if (f.type === 'sketch') solveSketch(f.sketch);
      return shapeOf({ ...f, suppressed: !!f.suppressed }) === shapeOf({ ...own, suppressed: !!own.suppressed });
    });
  };
  const entryFor = (run) => {
    let e = CACHE.map.get(run.key);
    if (e) { CACHE.map.delete(run.key); CACHE.map.set(run.key, e); return { e, made: false }; }
    e = buildEntry(part, run.def, run.values, defs, (mini) => make(mini, report, depth + 1));
    CACHE.map.set(run.key, e);
    CACHE.tris += e.tris;
    for (const k of CACHE.map.keys()) { if (CACHE.map.size <= CACHE_LIMITS.entries && CACHE.tris <= CACHE_LIMITS.tris) break; if (k !== run.key) drop(k); }
    return { e, made: true };
  };
  return {
    report,
    /**
     * The instance starting at step i, placed from the cache → { end, body, box, ids }, or null to build its steps.
     * `others` = the boxes of what was built before it.
     */
    at(i, ctx, origin, faceHints, others) {
      const run = runs.get(i);
      if (!run) return null;
      const stepwise = () => { tally('stepwise'); return null; };
      if (!run.ok) return stepwise();
      try {
        const { e, made } = entryFor(run);
        if (!e.body || !faithful(run, e)) return stepwise();
        if (e.cuts.length) {
          const reach = e.reach.map((n) => dirOf(run.matrix, n));
          const cuts = e.cuts.flatMap((c) => {
            const b = moveBox(c, run.matrix);
            return [b, ...reach.map((n) => ({ min: b.min.map((v, k) => (Math.abs(n[k]) > 1e-9 ? -1e12 : v)), max: b.max.map((v, k) => (Math.abs(n[k]) > 1e-9 ? 1e12 : v)) }))];
          });
          for (const o of others()) if (cuts.some((c) => overlaps(c, o))) return stepwise();
        }
        const body = place(ctx, origin, faceHints, e, run);
        tally(made ? 'built' : 'reused');
        return { end: run.end, ids: run.ids, body, box: moveBox(e.box, run.matrix) };
      } catch (err) {
        console.warn('component reuse: built step by step', err);   // i18n-ignore: a developer's console line
        return stepwise();
      }
    },
    /** Instances wholly before a checkpoint the build started from: nothing of theirs is built again. */
    resumed(first) { for (const run of runs.values()) if (run.end <= first) report.reused++; },
  };
}
