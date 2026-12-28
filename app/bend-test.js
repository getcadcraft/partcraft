/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bend-test.js — MW.1636: a clamped strip test checked before it is loaded, and the stiffness worked out from a measured bend (DOM-free).
 * A flat strip b wide and t thick is held in a clamp at one end; a load P pushes down on the free end, a length L from the clamp.
 *
 * Formulas: the textbook Euler–Bernoulli beam fixed at one end (Gere & Goodno, Mechanics of Materials, appendix "Deflections and
 * slopes of beams", cantilever cases; Roark's Formulas for Stress and Strain, table of shear, moment and deflection, end fixed /
 * end free). Units here: mm, N, MPa (N/mm²), density kg/m³.
 *
 *   checkBendTest({ width, thickness, free, clamped, unit?, load, material?, measured?, limits? })
 *     load      a number (N) | { force, unit: 'N'|'kN'|'lbf'|'kgf' } | { mass, unit: 'g'|'kg'|'lb' }
 *     material  a built-in id | { E?, yield?, density? }     measured: the bend the load added, in `unit`
 *     unit      of width, thickness, free, clamped, measured (mm when not given)
 *   → { ok, load_N, size_mm, I_mm4, expected_bend_mm, stress_MPa, strain, self_bend_mm, bend_used_mm,
 *       checks: [{ id, ok: true|false|null (not checked), value, limit, why }],
 *       measured_bend_mm?, stiffness_MPa?, listed_MPa?, difference_percent? }
 * Bad input throws BendTestError with the reason.
 */
import { MATERIALS, materialById } from './materials.js';
import { forceN, lengthMm, FORCE_UNITS, LENGTH_UNITS } from './design-it.js';
import { bendWords as w } from './bend-test-words.js';

export class BendTestError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const bad = (code, message) => { throw new BendTestError(code, message); };

export const STANDARD_GRAVITY = FORCE_UNITS.kgf;   // 9.80665 m/s²
export const MASS_UNITS = { g: 0.001, kg: 1, lb: 0.45359237 };   // → kg
export const MAX_SIZE_MM = 10000;
/** The limits: common practice, not a standard; each can be passed in. */
export const LIMIT_DEFAULTS = Object.freeze({
  minLengthRatio: 15,     // free length / thickness: below it the clamp's give and shear are a large share of the bend
  maxWidthRatio: 10,      // width / thickness: above it anticlastic curvature is held back and the strip acts as a plate
  stressShare: 0.5,       // largest stress / elastic limit
  maxBendShare: 0.1,      // end bend / free length: linear (small-slope) theory
  minClampRatio: 5,       // clamped length / thickness
  maxWeightShare: 0.25,   // own-weight sag / bend from the load
  minReadable: 0.5,       // mm: a bend smaller than this is not read well with a rule or an indicator
});
export const CHECK_IDS = ['length', 'width', 'stress', 'bend', 'clamp', 'weight', 'readable'];

const positive = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

export function loadN(load) {
  if (typeof load === 'number') return positive(load) ? load : bad('load', w('bendtest.err.load'));
  if (!load || typeof load !== 'object') return bad('load', w('bendtest.err.load'));
  if (load.mass !== undefined && load.mass !== null) {
    const k = MASS_UNITS[load.unit || 'g'];
    if (!k) bad('load_unit', w('bendtest.err.load_unit'));
    if (!positive(load.mass)) bad('load', w('bendtest.err.load'));
    return load.mass * k * STANDARD_GRAVITY;
  }
  if (!positive(load.force)) bad('load', w('bendtest.err.load'));
  if (!FORCE_UNITS[load.unit || 'N']) bad('load_unit', w('bendtest.err.load_unit'));
  return forceN(load.force, load.unit || 'N');
}

/** The E, elastic limit and density of a material given as an id or an object; a missing one stays missing. */
function materialValues(material) {
  if (material === undefined || material === null || material === '') return {};
  const m = typeof material === 'string' ? materialById(material) : material;
  if (!m || typeof m !== 'object') return bad('material', w('bendtest.err.material'));
  const out = {};
  for (const k of ['E', 'yield', 'density']) {
    if (m[k] === undefined || m[k] === null || m[k] === '') continue;
    if (!positive(m[k])) bad('material', w('bendtest.err.material'));
    out[k] = m[k];
  }
  return out;
}

export function readLimits(limits) {
  const out = { ...LIMIT_DEFAULTS };
  for (const k of Object.keys(out)) {
    const v = limits?.[k];
    if (v === undefined || v === null) continue;
    if (!positive(v)) bad('limit', w('bendtest.err.limit'));
    out[k] = v;
  }
  return out;
}

export function checkBendTest(input) {
  const a = input || {};
  const unit = a.unit || 'mm';
  if (!LENGTH_UNITS[unit]) bad('unit', w('bendtest.err.unit'));
  const size = {};
  for (const k of ['width', 'thickness', 'free', 'clamped']) {
    const v = positive(a[k]) ? lengthMm(a[k], unit) : NaN;
    if (!(v > 0 && v <= MAX_SIZE_MM)) bad(k, w('bendtest.err.size', { what: w('bendtest.what.' + k) }));
    size[k] = v;
  }
  const { width: b, thickness: h, free: L, clamped } = size;
  const P = loadN(a.load);
  const mat = materialValues(a.material);
  const lim = readLimits(a.limits);
  let measured;
  if (a.measured !== undefined && a.measured !== null && a.measured !== '') {
    if (!positive(a.measured)) bad('measured', w('bendtest.err.measured'));
    measured = lengthMm(a.measured, unit);
  }

  const I = b * h ** 3 / 12;                                       // second moment of area of a rectangle
  const M = P * L;                                                 // largest moment, at the clamp
  const stress = M * (h / 2) / I;                                  // σ = M c / I = 6 P L / (b t²)
  const expected = mat.E ? P * L ** 3 / (3 * mat.E * I) : null;    // δ = P L³ / (3 E I)
  const stiffness = measured ? P * L ** 3 / (3 * measured * I) : null;   // the same formula turned round for E
  const E = mat.E || stiffness;
  const strain = E ? stress / E : null;                            // Hooke: ε = σ / E
  // own weight: a uniform load w per length = ρ g b t (N/mm with ρ in kg/mm³); δ = w L⁴ / (8 E I)
  const self = E && mat.density ? (mat.density * 1e-9 * STANDARD_GRAVITY * b * h) * L ** 4 / (8 * E * I) : null;
  const bend = measured ?? expected;
  for (const v of [I, stress, expected, stiffness, self]) if (v !== null && !(Number.isFinite(v) && v > 0)) bad('range', w('bendtest.err.range'));

  const checks = [];
  const add = (id, value, limit, pass, skip) => checks.push(value === null
    ? { id, ok: null, value: null, limit, why: w('bendtest.skip.' + skip) }
    : { id, ok: pass, value, limit, why: pass ? '' : w('bendtest.why.' + id) });
  // a hair of slack, so a value typed exactly on a limit passes
  const least = (v, lim_) => v !== null && v >= lim_ * (1 - 1e-9);
  const most = (v, lim_) => v !== null && v <= lim_ * (1 + 1e-9);
  add('length', L / h, lim.minLengthRatio, least(L / h, lim.minLengthRatio));
  add('width', b / h, lim.maxWidthRatio, most(b / h, lim.maxWidthRatio));
  const share = mat.yield ? stress / mat.yield : null;
  add('stress', share, lim.stressShare, most(share, lim.stressShare), 'no_yield');
  const bendShare = bend === null ? null : bend / L;
  add('bend', bendShare, lim.maxBendShare, most(bendShare, lim.maxBendShare), 'no_E');
  add('clamp', clamped / h, lim.minClampRatio, least(clamped / h, lim.minClampRatio));
  const weightShare = self === null || bend === null ? null : self / bend;
  add('weight', weightShare, lim.maxWeightShare, most(weightShare, lim.maxWeightShare), 'no_weight');
  add('readable', bend, lim.minReadable, least(bend, lim.minReadable), 'no_E');

  const out = {
    ok: checks.every((c) => c.ok === true), load_N: P, size_mm: size, I_mm4: I, expected_bend_mm: expected,
    stress_MPa: stress, strain, self_bend_mm: self, bend_used_mm: bend, checks,
  };
  if (measured) {
    out.measured_bend_mm = measured;
    out.stiffness_MPa = stiffness;
    if (mat.E) { out.listed_MPa = mat.E; out.difference_percent = (stiffness - mat.E) / mat.E * 100; }
  }
  return out;
}

/* ---- the assistant tool (registered by agents.js): the same input and output as checkBendTest ---- */
/* i18n-ignore-start — the tool's name and description are read by the assistant program, not shown to the person */
const num = (description) => ({ type: 'number', exclusiveMinimum: 0, description });
export const BEND_TOOL_DEFS = [
  { name: 'bend_test_check', group: 'read', untrusted: false, title: 'Check a bend test',
    description: 'Check the set-up of a bend test before it is loaded: a flat strip clamped at one end with a load on the free end. Returns the expected end bend, the largest stress and strain at the clamp, the sag from the strip\'s own weight and a list of checks ({id, ok: true, false or null when not checked, value, limit, why}). With `measured` (the bend the load added) it also returns the stiffness of the material worked out from it. Lengths in `unit` (mm when not given); results in mm, N and MPa. The default limits are common practice, not a standard. Changes nothing.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['width', 'thickness', 'free', 'clamped', 'load'], properties: {
      width: num('Strip width'), thickness: num('Strip thickness'), free: num('Free length, from the clamp to the load'), clamped: num('Length held in the clamp'),
      unit: { type: 'string', enum: Object.keys(LENGTH_UNITS), description: 'Unit of the four lengths and of measured' },
      load: { type: ['number', 'object'], description: 'A force in N, or {force, unit: N|kN|lbf|kgf}, or {mass, unit: g|kg|lb} (standard gravity)' },
      material: { type: ['string', 'object'], maxLength: 40, description: 'A built-in material id (' + MATERIALS.map((m) => m.id).join(', ') + ') or {E, yield, density} in MPa, MPa, kg/m³' },
      measured: num('The bend the load added, if measured'),
      limits: { type: 'object', description: 'Limits to use instead of the defaults: ' + Object.keys(LIMIT_DEFAULTS).join(', ') },
    } },
    exec: async (args) => checkBendTest(args) },
];
/* i18n-ignore-end */
