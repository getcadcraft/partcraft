/* SPDX-License-Identifier: Apache-2.0 */
/**
 * param-sweep.js — try one or two parameters over a range and compare every variant (0.14 MW.263). DOM-free: the dialog
 * (param-sweep-ui.js) hands in the way of building a part. The open part is never changed: every row is built on a copy made by
 * the variant pack's variantPart() (variants.js), with the part's equations and rules applied as for a configuration.
 *
 *   sweepable(params, part?)      → [{ name, value }]   the parameters that can be stepped: plain numbers (not formulas); with
 *                                   the part, its picture parameters too ({ name, value: drawing name, pictures: [names] }),
 *                                   which step through every drawing (0.15 MW.690: a row's value is then the drawing's name)
 *   specValues(spec)              → { values } | { error }   spec = { name, mode: 'range', start, end, steps } or
 *                                   { name, mode: 'list', list }   (list: numbers split by commas, semicolons or spaces)
 *   sweepPlan(params, specs, max, part?) → { ok, errors[], names[], rows: [{ <name>: value }], total, capped }
 *                                   one or two parameters (every combination, the first one slowest), at most `max` rows
 *   runSweep(part, rows, opts)    → { results[], stopped }
 *       opts.build      async (part) → the regenerate() result; required
 *       opts.massProps  async (part) → { volume, area, centre } from the exact kernel, or absent (then from the triangles)
 *       opts.onRow      async (result, index, total)
 *       opts.signal     { aborted }: checked before each row and after each build; finished rows are kept
 *       opts.pictures   default true: the variant pack's isometric line picture of each row (previewSvg)
 *   result = { index, values: { <name>: value the variant ended with }, ok, feature, message, adjusted,
 *              volume (mm³), mass (g, null without a material), area (mm²), sizeX, sizeY, sizeZ (mm, part axes),
 *              comX, comY, comZ (mm), conditions (null without conditions, else { ok, failed: [text] }), svg }
 *   extremes(results)             → { <column>: { min, max } } for the columns where the built rows differ
 *   sortResults(results, key, dir) → a sorted copy; rows that failed stay at the end
 *   sweepCsv(names, results)      → CSV text (every finished row, failed ones with the reason)
 *   configRow(part, values, name) → a configuration row (configs.js) of the current values with the sweep's put in
 */
import { variantPart, failedFeatures, previewSvg } from './variants.js';
import * as CF from './configs.js';
import { isDriving, evaluateVars } from './params.js';
import { literal, formatNumber } from './expr.js';
import { meshMass } from './measure.js';
import { exportBodies, exportRegen } from './bodies.js';
import { massOf } from './bom.js';
import { weighPart, hasBodyMaterials } from './body-material.js';   // 0.15 MW.798
import { partAdapter } from './params-part.js';
import { evaluateExpects } from './expect.js';
import { picList, picByName, choiceOf } from './picture-params.js';   // 0.15 MW.690
import { t } from './i18n.js';

export const SWEEP_MAX = 200;
export const MEASURES = ['volume', 'mass', 'area', 'sizeX', 'sizeY', 'sizeZ', 'comX', 'comY', 'comZ'];

export function sweepable(params, part = null) {
  const vals = params ? evaluateVars(params).values : new Map();
  const nums = (params?.vars || []).filter((v) => isDriving(v) && Number.isFinite(vals.get(v.name))).map((v) => ({ name: v.name, value: vals.get(v.name) }));
  const pics = picList(part).filter((p) => p.items.length > 1).map((p) => ({ name: p.name, value: choiceOf(part, p).item.name, pictures: p.items.map((x) => x.name) }));
  return [...nums, ...pics];
}
/** A row's value as text: a number, or a picture parameter's drawing name. */
export const valueText = (v) => (typeof v === 'string' ? v : formatNumber(v));

const number = (s) => { const v = literal(String(s ?? '').trim()); return v === null || !Number.isFinite(v) ? null : v; };
const tidy = (x) => Number(x.toPrecision(12));

export function specValues(spec, max = SWEEP_MAX) {
  const name = spec?.name || '';
  if (spec?.mode === 'list') {
    const words = String(spec.list ?? '').split(/[;,\s]+/).filter(Boolean);
    if (!words.length) return { error: t('psweep.err.list_empty', { name }) };
    const values = [];
    for (const w of words) {
      const v = number(w);
      if (v === null) return { error: t('psweep.err.list_word', { name, word: w.slice(0, 30) }) };
      if (!values.includes(tidy(v))) values.push(tidy(v));
    }
    return { values, total: values.length };
  }
  const a = number(spec?.start), b = number(spec?.end), n = number(spec?.steps);
  if (a === null || b === null) return { error: t('psweep.err.range', { name }) };
  if (n === null || !Number.isInteger(n) || n < 2 || n > 100000) return { error: t('psweep.err.steps', { name }) };
  if (a === b) return { error: t('psweep.err.same', { name }) };
  const values = [];
  for (let i = 0; i < Math.min(n, max); i++) values.push(tidy(i === n - 1 ? b : a + ((b - a) * i) / (n - 1)));
  return { values, total: n };
}

export function sweepPlan(params, specs, max = SWEEP_MAX, part = null) {
  const out = { ok: false, errors: [], names: [], rows: [], total: 0, capped: false };
  const list0 = sweepable(params, part), may = new Set(list0.map((v) => v.name));
  const list = (specs || []).filter((s) => s && s.name).slice(0, 2);
  if (!list.length) out.errors.push(t('psweep.err.none'));
  if (list.length === 2 && list[0].name === list[1].name) out.errors.push(t('psweep.err.twice', { name: list[0].name }));
  const axes = [];
  for (const s of list) {
    if (!may.has(s.name)) { out.errors.push(t('psweep.err.not_offered', { name: s.name })); continue; }
    const pics = list0.find((v) => v.name === s.name).pictures;
    const r = pics ? { values: pics.slice(0, max), total: pics.length } : specValues(s, max);
    if (r.error) out.errors.push(r.error); else axes.push({ name: s.name, values: r.values, total: r.total });
  }
  if (out.errors.length) return out;
  out.names = axes.map((a) => a.name);
  out.total = axes.reduce((n, a) => n * a.total, 1);
  out.capped = out.total > max;
  const [a, b] = axes;
  for (const x of a.values) {
    for (const y of b ? b.values : [null]) {
      if (out.rows.length >= max) break;
      out.rows.push(b ? { [a.name]: x, [b.name]: y } : { [a.name]: x });
    }
  }
  out.ok = true;
  return out;
}

const offNow = (part) => (part.features || []).filter((f) => f.suppressed).map((f) => f.id);
/** A copy of `base` with `values` put in as a configuration would (rules and equations applied); the open part is not touched.
 * Also what a version offered by an assistant is built from and applied with (version-tools.js, 0.14 MW.398). */
export const sweepVariant = (base, values) => variantPart(base, { name: base.configs?.active || '', values, off: offNow(base) });
/** The copy for one row: the drawings chosen first (rules and equations then see them), the numbers as a configuration would. */
function variantOfRow(base, values) {
  const pics = Object.entries(values).filter(([, v]) => typeof v === 'string');
  if (!pics.length) return sweepVariant(base, values);
  const own = structuredClone(base);
  for (const [n, drawing] of pics) { const q = picByName(own, n), i = q ? q.items.findIndex((x) => x.name === drawing) : -1; if (i >= 0) { q.chosen = i; delete q.follow; } }
  const nums = Object.fromEntries(Object.entries(values).filter(([, v]) => typeof v === 'number'));
  if (Object.keys(nums).length || own.params) return sweepVariant(own, nums);
  const ap = partAdapter.sync(own);
  return { part: own, errors: (ap.errors || []).map((e) => `${e.where}: ${e.message}`), refused: [], adjusted: [], ruleOff: [] };
}
const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function boxOf(mesh) {
  const P = mesh.positions, I = mesh.indices, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < I.length; i++) for (let k = 0; k < 3; k++) { const v = P[I[i] * 3 + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  return { min, max };
}

/** A parameter that is a count as it stands (a pattern's number) is rounded when built: the row says so. */
function roundedCounts(part, values) {
  const out = [], targets = partAdapter.targets(part);
  for (const l of part.params?.links || []) {
    const name = l.expr.trim(), v = typeof values[name] === 'number' ? values[name] : undefined, tg = targets.get(l.target);
    if (v === undefined || Number.isInteger(v) || !tg || !(tg.integer || tg.kind === 'count')) continue;
    const line = t('psweep.rounded', { name, value: formatNumber(v), n: formatNumber(Math.round(v)) });
    if (!out.includes(line)) out.push(line);
  }
  return out;
}

async function sweepRowResult(base, values, index, opts) {
  const res = { index, values: { ...values }, ok: false, feature: '', message: '', adjusted: '', conditions: null, svg: null };
  for (const k of MEASURES) res[k] = null;
  const fail = (message, feature = '') => { res.message = message; res.feature = feature; return res; };
  // the features that are off now stay off (a part whose configurations control features would otherwise turn all on)
  const ap = variantOfRow(base, values);
  if (ap.refused.length) return fail(ap.refused.join(' '));
  if (ap.errors.length) return fail(ap.errors.join('; '));
  const ended = ap.part.params ? evaluateVars(ap.part.params).values : new Map();
  for (const k of Object.keys(values)) if (Number.isFinite(ended.get(k))) res.values[k] = tidy(ended.get(k));
  res.adjusted = [...ap.adjusted, ...roundedCounts(ap.part, res.values)].join(' ');
  let regen = await opts.build(ap.part);
  const bad = failedFeatures(ap.part, regen);
  if (bad.length) return fail(bad[0].message, bad[0].name);
  if (!regen?.mesh || !regen.mesh.indices.length) return fail(t('variants.err.no_solid'));
  // reference bodies are not weighed (as Measure does it)
  let counted = false;
  if (regen.faceBody && exportBodies(ap.part, regen, { hidden: false }).skip.length) { regen = exportRegen(ap.part, regen, { hidden: false }); counted = true; }
  if (!regen.mesh.indices.length) return fail(t('variants.err.no_solid'));
  let props = null;
  if (opts.massProps && !counted) { try { props = await opts.massProps(ap.part); } catch { props = null; } }
  const tri = props ? null : meshMass(regen.mesh);
  res.volume = finite(props ? props.volume : regen.stats?.volume ?? tri.volume);
  res.area = finite(props ? props.area : regen.stats?.area ?? tri.area);
  const centre = props ? props.centre : tri.centre;
  [res.comX, res.comY, res.comZ] = [0, 1, 2].map((k) => finite(centre?.[k]));
  const bb = regen.stats?.bbox || boxOf(regen.mesh);
  [res.sizeX, res.sizeY, res.sizeZ] = [0, 1, 2].map((k) => finite(bb.max[k] - bb.min[k]));
  const density = ap.part.material?.density;
  res.mass = density && res.volume !== null ? massOf(res.volume, density) : null;
  if (hasBodyMaterials(ap.part)) { const w = weighPart(ap.part, regen); if (w.own) res.mass = w.grams; }   // MW.798
  if (ap.part.expects?.length) {
    const checks = evaluateExpects(ap.part, regen);
    res.conditions = { ok: checks.every((c) => c.ok === true), failed: checks.filter((c) => c.ok !== true).map((c) => c.what || c.text) };
  }
  if (opts.pictures !== false) res.svg = previewSvg(regen.mesh);
  res.ok = true;
  return res;
}

export async function runSweep(part, rows, opts = {}) {
  if (typeof opts.build !== 'function') throw new Error('runSweep needs opts.build');   // i18n-ignore: a programming error
  const base = structuredClone(part);   // the whole run is of the part as it was when Run was pressed
  const results = [];
  let stopped = false;
  for (let i = 0; i < rows.length; i++) {
    if (opts.signal?.aborted) { stopped = true; break; }
    let res;
    try { res = await sweepRowResult(base, rows[i], i, opts); } catch (e) {
      res = { index: i, values: { ...rows[i] }, ok: false, feature: '', message: e.message, adjusted: '', conditions: null, svg: null };
      for (const k of MEASURES) res[k] = null;
    }
    results.push(res);
    if (opts.onRow) await opts.onRow(res, i, rows.length);
  }
  return { results, stopped };
}

const same = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

export function extremes(results) {
  const out = {};
  for (const key of MEASURES) {
    const xs = results.filter((r) => r.ok && r[key] !== null).map((r) => r[key]);
    if (xs.length < 2) continue;
    let min = xs[0], max = xs[0];
    for (const x of xs) { if (x < min) min = x; if (x > max) max = x; }
    if (!same(min, max)) out[key] = { min, max };
  }
  return out;
}
export const isExtreme = (ext, key, v) => (!ext[key] || v === null ? null : same(v, ext[key].min) ? 'min' : same(v, ext[key].max) ? 'max' : null);

/** `key`: a measure, 'p:<parameter name>' or 'index' (the order run). */
export function sortResults(results, key = 'index', dir = 1) {
  const get = (r) => (key.startsWith('p:') ? r.values[key.slice(2)] : r[key]);
  return [...results].sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    const x = get(a), y = get(b);
    if (x === null || x === undefined || y === null || y === undefined) return a.index - b.index;
    return (x - y) * dir || a.index - b.index;
  });
}

const HEADS = { volume: 'volume_mm3', mass: 'mass_g', area: 'area_mm2', sizeX: 'size_x_mm', sizeY: 'size_y_mm', sizeZ: 'size_z_mm', comX: 'center_x_mm', comY: 'center_y_mm', comZ: 'center_z_mm' };   // i18n-ignore: column names of a data file

export function sweepCsv(names, results) {
  const cond = results.some((r) => r.conditions);
  const head = [...names, 'built', ...MEASURES.map((k) => HEADS[k]), ...(cond ? ['conditions_failed'] : []), 'failed_feature', 'message'];   // i18n-ignore: column names of a data file
  const num = (v) => (v === null || v === undefined ? '' : valueText(v));
  const lines = [head, ...results.map((r) => [
    ...names.map((n) => num(r.values[n])), r.ok ? 'yes' : 'no', ...MEASURES.map((k) => num(r[k])),   // i18n-ignore: values of a data file
    ...(cond ? [r.conditions ? r.conditions.failed.join('; ') : ''] : []), r.feature, r.ok ? r.adjusted : r.message])];
  return '﻿' + lines.map((l) => l.map(CF.csvCell).join(',')).join('\r\n') + '\r\n';
}

/** A configuration for one row: every driving parameter's current value with the sweep's put in, and the features off now. */
export function configRow(part, values, name) {
  const row = CF.rowFromCurrent(part.params, name, part.features);
  Object.assign(row.values, values);
  return row;
}

/** A name for that configuration that does not replace another one with other values. */
export function configName(part, values) {
  const base = CF.cleanName(Object.entries(values).map(([k, v]) => `${k} ${valueText(v)}`).join(', '));
  const rows = part.configs?.rows || [];
  let name = base;
  for (let i = 2; ; i++) {
    const hit = rows.find((r) => r.name.toLowerCase() === name.toLowerCase());
    if (!hit || Object.entries(configRow(part, values, name).values).every(([k, v]) => hit.values[k] === v)) return name;
    name = CF.cleanName(`${base.slice(0, CF.CONFIG_NAME_MAX - 6)} (${i})`);
  }
}
