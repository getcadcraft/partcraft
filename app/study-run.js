/* SPDX-License-Identifier: Apache-2.0 */
/**
 * study-run.js — runs a design study (study/study.js, 0.8 EG.33) on a part: each variant is the part with a configuration or a set of
 * driving-parameter values applied (variants.js variantPart), rebuilt by the kernel in use, solved with the part's Simulation study and
 * the environment, and reduced to numbers. DOM-free; the app hands in how it builds and how it solves.
 *
 *   METRICS                      the numbers a variant can report: key → { unit, goal } (what the solver gives for the study's kind)
 *   metricsOf(result, regen, material)    → { mass (kg), volume (mm³), maxVm, maxDisp, minSafety | freq1 | maxT, … }
 *   runPartStudy({ part, sim, env, study, buildPart, solve, concurrency, onProgress, cancelled }) → runStudy's { rows, failed, cancelled }
 *       solve(job) → Promise<result>   the caller owns the workers
 *   runSensitivity({ part, buildPart, names?, step?, onProgress?, cancelled? }) → the table of study.js sensitivityTable over the
 *       part's own figures (SENSITIVITY_METRICS), plus { material, cancelled, broken: [feature names that fail as the part is] }.
 *       Works on copies: the part is not touched. Needs no solver.
 */
import { runStudy, sensitivityPlan, sensitivityTable } from './study/study.js';
import { searchStudy } from './study/search.js';
import { literal, parse } from './expr.js';
import { drivingBehind } from './params.js';
import { meshMass, principal } from './measure.js';
import { variantPart } from './variants.js';
import * as CF from './configs.js';
import * as PP from './params-part.js';
import { simJob, materialOf } from './sim.js';
import { t } from './i18n.js';

export const METRICS = {
  mass: { unit: 'kg', goal: 'min' }, volume: { unit: 'mm³', goal: 'min' },
  maxVm: { unit: 'MPa', goal: 'min' }, maxDisp: { unit: 'mm', goal: 'min' }, minSafety: { unit: '', goal: 'max' },
  freq1: { unit: 'Hz', goal: 'max' }, maxT: { unit: '°C', goal: 'min' }, minT: { unit: '°C', goal: 'none' }, bucklingFactor: { unit: '', goal: 'max' },
};

/** Numbers out of a solver result (any kind) and the rebuilt part. Keys that the kind does not give are left out. */
export function metricsOf(r, regen, material) {
  const m = {};
  const vol = regen && regen.stats && regen.stats.volume;
  if (Number.isFinite(vol)) { m.volume = vol; if (material && material.density) m.mass = vol * 1e-9 * material.density; }
  const val = (x) => (x && typeof x === 'object' ? x.value : x);
  if (r.kind === 'static') { m.maxVm = val(r.maxVm); m.maxDisp = val(r.maxDisp); m.minSafety = r.minSafety; }
  else if (r.kind === 'modal') m.freq1 = r.freqs[0];
  else if (r.kind === 'thermal') { m.maxT = val(r.maxT); m.minT = val(r.minT); }
  else if (r.kind === 'buckling') m.bucklingFactor = r.factors[0];
  for (const k of Object.keys(m)) if (!Number.isFinite(m[k])) delete m[k];
  return m;
}

/** The part with one variant applied: a configuration by name (variants.js), or driving-parameter values typed by the study. */
export function variantOf(part, v) {
  if (v.set.$config !== undefined) {
    const row = (part.configs?.rows || []).find((r) => r.name === v.set.$config);
    return row ? variantPart(part, row) : { part, errors: [t('study.run.no_config', { name: String(v.set.$config) })] };
  }
  const p = structuredClone(part), errors = [];
  try {
    if (!p.params) throw new Error(t('variants.err.no_params'));
    CF.applyRow(p.params, { name: v.id, values: v.set });
  } catch (e) { return { part: p, errors: [e.message] }; }
  for (const e of PP.applyPartParams(p).errors || []) errors.push(`${e.where}: ${e.message}`);
  return { part: p, errors };
}

/** One variant's numbers: rebuild, then solve unless the study asks only for the part's own figures (mass, volume: no solve, no set-up needed). */
function evaluator({ part, sim, env, study, buildPart, solve }) {
  const material = materialOf(sim.material), solved = study.metrics.some((m) => m.key !== 'mass' && m.key !== 'volume');
  return async (v) => {
    const vp = variantOf(part, v);
    if (vp.errors.length) return { error: vp.errors[0] };
    const regen = await buildPart(vp.part);
    if (!solved) return regen && regen.stats ? metricsOf({}, regen, material) : { error: t('study.ws.nothing') };
    const { job, problems } = simJob(sim, regen, { env });
    if (!job || problems.length) return { error: problems[0] || t('study.ws.nothing') };
    return metricsOf(await solve(job), regen, material);
  };
}

export async function runPartStudy({ part, sim, env = null, study, buildPart, solve, concurrency = 2, onProgress = null, cancelled = () => false }) {
  return runStudy(study, evaluator({ part, sim, env, study, buildPart, solve }), { concurrency, onProgress, cancelled });
}

/** A search for a better variant (0.14 MW.403, study/search.js): one build at a time, onRow after each, rows kept when cancelled. */
export async function runPartSearch({ part, sim, env = null, study, buildPart, solve, onRow = null, onProgress = null, cancelled = () => false }) {
  const evaluate = evaluator({ part, sim, env, study, buildPart, solve });
  return searchStudy(study, async (v, o) => { await new Promise((r) => setTimeout(r, 0)); return evaluate(v, o); }, { onRow, onProgress, cancelled });   // the mesh kernel builds on this thread: let the page paint and Stop be pressed
}


// ---------------------------------------------------------------- sensitivity (0.14 MW.129)

/** The figures a rebuilt part gives. mass only with a material; i1..i3 are the principal moments about the centre of mass, smallest first. */
export const SENSITIVITY_METRICS = ['volume', 'mass', 'area', 'comX', 'comY', 'comZ', 'i1', 'i2', 'i3', 'sizeX', 'sizeY', 'sizeZ'];

/** The unit of a metric, given whether there is a material (the moments are g·mm² with one, mm⁵ without). */
export const sensitivityUnit = (key, material) => (key === 'volume' ? 'mm³' : key === 'mass' ? 'g' : key === 'area' ? 'mm²' : /^i\d$/.test(key) ? (material ? 'g·mm²' : 'mm⁵') : 'mm');

/** The part's own material, else the one of its Simulation study: { name, density (g/cm³) } or null. */
export function densityOf(part) {
  const own = part.material;
  if (own && Number.isFinite(own.density) && own.density > 0) return { name: own.name, density: own.density };
  const sim = part.studies?.simulation;
  const m = sim && materialOf(sim.material);
  return m && m.density > 0 ? { name: m.name, density: m.density / 1000 } : null;
}

/** Every parameter, free or following others; a free one carries its unit and whether it is a count (from the numbers it drives). */
export function sensitivityParams(part) {
  const p = part.params;
  if (!p?.vars?.length) return [];
  const targets = PP.partAdapter.targets(part);
  const driven = new Map(p.vars.map((v) => [v.name, []]));
  for (const l of p.links) {
    const tg = targets.get(l.target);
    if (!tg) continue;
    for (const n of drivingBehind(p, l.expr)) driven.get(n)?.push(tg.integer || tg.kind === 'count' ? 'count' : tg.kind);
  }
  return p.vars.map((v) => {
    const value = literal(v.expr);
    if (value === null) return { name: v.name, value: null, follows: parse(v.expr).uses || [] };
    const kinds = [...new Set(driven.get(v.name))];
    const unit = kinds.length === 1 ? (kinds[0] === 'length' ? 'mm' : kinds[0] === 'angle' ? '°' : '') : '';
    return { name: v.name, value, unit, whole: kinds.includes('count') && Number.isInteger(value) };
  });
}

/** The figures of one rebuilt part → { values, scales (the size each figure's rounding is judged against) }, or null with no solid. */
export function shapeMetrics(regen, material) {
  if (!regen?.mesh || !regen.stats || !(regen.stats.volume > 0)) return null;
  const mm = meshMass(regen.mesh), st = regen.stats, k = material ? material.density / 1000 : 1;   // g/cm³ → g/mm³
  const I = principal(mm.tensor).moments.map((x) => x * k), box = st.bbox;
  const size = [0, 1, 2].map((i) => box.max[i] - box.min[i]), reach = Math.max(...size);
  const area = Number.isFinite(st.area) ? st.area : mm.area;
  const values = { volume: st.volume, ...(material ? { mass: st.volume * k } : {}), area, comX: mm.centre[0], comY: mm.centre[1], comZ: mm.centre[2], i1: I[0], i2: I[1], i3: I[2], sizeX: size[0], sizeY: size[1], sizeZ: size[2] };
  const scales = { volume: st.volume, mass: st.volume * k, area, comX: reach, comY: reach, comZ: reach, i1: I[2], i2: I[2], i3: I[2], sizeX: reach, sizeY: reach, sizeZ: reach };
  return { values, scales };
}

const failing = (regen) => [...(regen?.results || [])].filter(([, r]) => r.status === 'error');

export async function runSensitivity({ part, buildPart, names = null, step = null, onProgress = null, cancelled = () => false }) {
  const own = structuredClone(part), material = densityOf(own);
  const params = sensitivityParams(own);
  if (!params.length) throw new Error(t('study.sens.no_params'));
  const plan = sensitivityPlan(params, { step, names });
  // the part as it is, through the same steps as every variant
  const base = variantOf(own, { id: 'base', set: {} }), baseRegen = await buildPart(base.part);
  const now = shapeMetrics(baseRegen, material);
  if (!now) throw new Error(t('study.sens.no_solid'));
  const known = new Set(base.errors), brokenIds = new Set(failing(baseRegen).map(([id]) => id));
  const nameOf = (id) => own.features.find((f) => f.id === id)?.name || id;
  const evaluate = async (v) => {
    await new Promise((r) => setTimeout(r, 0));   // the mesh kernel builds on this thread: let the progress paint and Cancel be pressed
    if (cancelled()) return { error: 'cancelled' };   // i18n-ignore: marked, dropped below
    const vp = variantOf(own, v);
    const fresh = vp.errors.find((e) => !known.has(e));
    if (fresh) return { error: fresh };
    const regen = await buildPart(vp.part);
    const lost = failing(regen).find(([id]) => !brokenIds.has(id));   // a failed feature leaves a solid without it: not this part's figures
    if (lost) return { error: `${nameOf(lost[0])}: ${lost[1].message || lost[1].error || ''}` };
    const got = shapeMetrics(regen, material);
    return got ? got.values : { error: t('study.sens.no_solid') };
  };
  const results = {};
  if (plan.variants.length) {
    const study = { source: { kind: 'list', variants: plan.variants.map((v) => ({ label: v.id, set: v.set })) }, metrics: Object.keys(now.values).map((key) => ({ key })) };
    const run = await runStudy(study, evaluate, { concurrency: 1, onProgress, cancelled });
    for (const row of run.rows) {
      if (row.error === 'cancelled') continue;
      results[row.label] = row.error !== undefined ? { error: row.error } : row.values;
    }
  }
  const table = sensitivityTable(now.values, results, plan, { scales: now.scales });
  return { ...table, material: material ? material.name : null, cancelled: table.rows.length < plan.params.length, broken: [...brokenIds].map(nameOf) };
}
