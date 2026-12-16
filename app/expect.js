/* SPDX-License-Identifier: Apache-2.0 */
/**
 * expect.js — what a part must stay true to (0.13 MW.52; DOM-free). A part states conditions on its built solid; they are
 * checked on every rebuild, in the Parameters tab, in the Problems list and by the command line `check`.
 *
 *   part.expects = [{ id, kind, op, value | expr, value2 | expr2, tol?, note? }]     (written only when not empty)
 *     kind   one of EXPECT_KINDS: volume (mm³) · area (mm²) · size x · size y · size z (mm, the solid's box along the kernel's
 *            axes) · mass (g, only when the part has a material with a density) · bodies (separate closed pieces) ·
 *            wall (mm, the thinnest wall found by rays on the mesh, print-walls.js)
 *     op     '<' '<=' '>' '>=' '=' 'between'. The right side is a number (`value`) or an expression of the part's parameters
 *            (`expr`, expr.js: units as in `param` lines). `between` has two sides: value / expr and value2 / expr2.
 *            `=` accepts `tol` (within): default 0.000001, or 0.000001 of the number when that is bigger. The other
 *            comparisons forgive a rounding error of 1e-9 (relative).
 *     note   a few words on why (200 characters)
 *   An older PartCraft (and a file with no expects) builds the part and ignores the key: no file version change.
 *
 *   cleanExpects(list)                        → { list, warnings }   at most MAX_EXPECTS; a bad one is dropped and said
 *   measureFor(kinds, built, { density })     → { <kind>: number | null }   only the kinds asked for (wall only when asked); null =
 *                                               not measured (no solid, no density, no wall found)
 *   checkExpects(expects, values, vars)       → [{ expect, value, ok (true | false | null = not measured), text, what }]
 *   evaluateExpects(part, built)              → the three above in one go for a rebuild result (cached per rebuild)
 *   describe(expect, vars)                    → "size x <= 120", "volume between 39000 and 41000"
 */
import { weighPart, hasBodyMaterials } from './body-material.js';   // 0.15 MW.798
import { parse as parseExpr, compute, literal, formatNumber } from './expr.js';
import { evaluateVars, LIMITS as PLIMITS } from './params.js';
import { weld } from './print3d.js';
import { wallThickness } from './print-walls.js';
import { t } from './i18n.js';

export const EXPECT_KINDS = ['volume', 'area', 'size x', 'size y', 'size z', 'mass', 'bodies', 'wall'];
export const EXPECT_OPS = ['<', '<=', '>', '>=', '=', 'between'];
export const MAX_EXPECTS = 100;
export const MAX_NOTE = 200;
export const DEFAULT_TOL = 1e-6;
const SLACK = 1e-9;
const BIG = 1e12;

const finite = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= BIG;
const clean1 = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const num = (v) => formatNumber(Number(v.toPrecision(10)));
/** A measured value as shown: a rounding error of the solid (99.99999999 on a 100 mm box) reads as the round number. */
export const shown = (v) => { const r = Number(v.toPrecision(8)); return Math.abs(r - v) <= SLACK * Math.max(1, Math.abs(v)) ? r : Number(v.toPrecision(10)); };

/** One side of a comparison from an untrusted object: { v: number } | { e: expression } | null (missing or bad). */
function side(value, expr) {
  if (typeof expr === 'string' && expr.trim()) {
    const e = expr.trim();
    if (e.length > PLIMITS.expr) return null;
    const p = parseExpr(e);
    return p.ok ? { e } : null;
  }
  return finite(value) ? { v: value } : null;
}

/** An untrusted list → { list: clean, warnings: [text] }. */
export function cleanExpects(raw) {
  const out = [], warnings = [], ids = new Set();
  if (!Array.isArray(raw)) return { list: out, warnings };
  for (const r of raw) {
    if (out.length >= MAX_EXPECTS) { warnings.push(t('expect.warn.max', { n: MAX_EXPECTS })); break; }
    if (!r || typeof r !== 'object') continue;
    if (!EXPECT_KINDS.includes(r.kind)) { warnings.push(t('expect.warn.kind', { kind: clean1(r.kind, 40) })); continue; }
    if (!EXPECT_OPS.includes(r.op)) { warnings.push(t('expect.warn.op', { op: clean1(r.op, 20) })); continue; }
    const a = side(r.value, r.expr);
    const b = r.op === 'between' ? side(r.value2, r.expr2) : null;
    if (!a || (r.op === 'between' && !b)) { warnings.push(t('expect.warn.value', { kind: r.kind })); continue; }
    const e = { id: '', kind: r.kind, op: r.op };
    if (a.e !== undefined) e.expr = a.e; else e.value = a.v;
    if (b) { if (b.e !== undefined) e.expr2 = b.e; else e.value2 = b.v; }
    if (r.tol !== undefined && r.tol !== null && r.op === '=') { if (finite(r.tol) && r.tol >= 0) e.tol = r.tol; else { warnings.push(t('expect.warn.tol', { kind: r.kind })); continue; } }
    const note = clean1(r.note, MAX_NOTE);
    if (note) e.note = note;
    e.id = typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(r.id) && !ids.has(r.id) ? r.id : '';
    if (e.id) ids.add(e.id);
    out.push(e);
  }
  let n = 1;
  for (const e of out) if (!e.id) { while (ids.has('e' + n)) n++; e.id = 'e' + n; ids.add(e.id); }
  return { list: out, warnings };
}

// ---------------------------------------------------------------- measuring
const AXIS = { 'size x': 0, 'size y': 1, 'size z': 2 };
let wallCache = new WeakMap();

/** The thinnest wall of a built solid (mm), or null when no ray found one. */
export function wallOf(built) {
  const mesh = built && built.mesh;
  if (!mesh || !mesh.positions || !mesh.indices || !mesh.indices.length) return null;
  if (wallCache.has(mesh)) return wallCache.get(mesh);
  let v = null;
  try {
    const w = weld({ positions: Float64Array.from(mesh.positions), indices: mesh.indices, colors: null });
    const r = wallThickness(w, { min: 0 });
    v = Number.isFinite(r.thinnest) ? r.thinnest : null;
  } catch { v = null; }
  wallCache.set(mesh, v);
  return v;
}

/** Values for the kinds asked for, from the rebuild result (kernel.js / brep.js regenerate). */
export function measureFor(kinds, built, { density = null } = {}) {
  const out = {};
  const s = built && built.stats ? built.stats : null;
  for (const k of new Set(kinds)) {
    if (k === 'volume') out[k] = s && Number.isFinite(s.volume) ? s.volume : null;
    else if (k === 'area') out[k] = s && Number.isFinite(s.area) ? s.area : null;
    else if (k in AXIS) out[k] = s && s.bbox ? s.bbox.max[AXIS[k]] - s.bbox.min[AXIS[k]] : null;
    else if (k === 'mass') out[k] = s && Number.isFinite(s.volume) && typeof density === 'number' && density > 0 ? s.volume * density / 1000 : null;
    else if (k === 'bodies') out[k] = s && Number.isInteger(s.bodies) ? s.bodies : null;
    else if (k === 'wall') out[k] = wallOf(built);
  }
  return out;
}

// ---------------------------------------------------------------- checking
const resolve = (sd, vars) => {
  if (sd.v !== undefined) return { ok: true, v: sd.v };
  const r = compute(sd.e, vars instanceof Map ? vars : new Map(Object.entries(vars || {})));
  return r.ok ? { ok: true, v: r.value } : { ok: false, error: r.error };
};
const sideOf = (e, second) => (second ? (e.expr2 !== undefined ? { e: e.expr2 } : { v: e.value2 }) : (e.expr !== undefined ? { e: e.expr } : { v: e.value }));
const sideText = (sd, v) => (sd.e !== undefined ? `${sd.e} (${v === undefined ? '?' : num(v)})` : num(sd.v));

/** "size x <= 120" (an expression shown as typed, with its value when known). */
export function describe(e, vars = null) {
  const val = (sd) => { if (!vars) return sideText(sd); const r = resolve(sd, vars); return sideText(sd, r.ok ? r.v : undefined); };
  const a = val(sideOf(e, false));
  if (e.op === 'between') return t('expect.between', { kind: e.kind, a, b: val(sideOf(e, true)) });
  return `${e.kind} ${e.op} ${a}${e.op === '=' && e.tol !== undefined ? ' ' + t('expect.within', { tol: num(e.tol) }) : ''}`;
}

/** Expectations against measured values and the part's parameter values (a Map or an object). */
export function checkExpects(expects, values, vars = null) {
  return (expects || []).map((e) => {
    const what = describe(e, vars);
    const value = values && values[e.kind] !== undefined ? values[e.kind] : null;
    if (value === null || value === undefined) {
      const why = e.kind === 'mass' ? t('expect.nm.mass') : e.kind === 'wall' ? t('expect.nm.wall') : t('expect.nm.solid');
      return { expect: e, value: null, ok: null, what, text: t('expect.text.not_measured', { what, why }) };
    }
    const A = resolve(sideOf(e, false), vars), B = e.op === 'between' ? resolve(sideOf(e, true), vars) : null;
    const bad = !A.ok ? A : B && !B.ok ? B : null;
    if (bad) return { expect: e, value, ok: false, what, text: t('expect.text.cannot', { what, error: bad.error }) };
    const a = A.v, tol = SLACK * Math.max(1, Math.abs(a));
    let ok;
    if (e.op === '<') ok = value < a;
    else if (e.op === '<=') ok = value <= a + tol;
    else if (e.op === '>') ok = value > a;
    else if (e.op === '>=') ok = value >= a - tol;
    else if (e.op === '=') ok = Math.abs(value - a) <= (e.tol !== undefined ? e.tol : Math.max(DEFAULT_TOL, DEFAULT_TOL * Math.abs(a)));
    else { const lo = Math.min(a, B.v), hi = Math.max(a, B.v), tb = SLACK * Math.max(1, Math.abs(lo), Math.abs(hi)); ok = value >= lo - tb && value <= hi + tb; }
    return { expect: e, value, ok, what, text: ok ? t('expect.text.ok', { what, value: formatNumber(shown(value)) }) : t('expect.text.fail', { what, value: formatNumber(shown(value)) }) };
  });
}

// ---------------------------------------------------------------- one call for a rebuild
const evalCache = new WeakMap();
/** Results for a part's expectations after a rebuild; `built` null = nothing built yet (every one is not measured). Cached per rebuild result and list. */
export function evaluateExpects(part, built) {
  const list = part && part.expects ? part.expects : [];
  if (!list.length) return [];
  const vars = part.params ? evaluateVars(part.params).values : new Map();
  let density = part.material && part.material.density ? part.material.density : null;
  if (hasBodyMaterials(part) && built) { const w = weighPart(part, built); if (w.own) density = w.density; }   // MW.798: each body with its own
  const key = JSON.stringify([list, part.params || null, density]);
  const hit = built && typeof built === 'object' ? evalCache.get(built) : null;
  if (hit && hit.key === key) return hit.res;
  const values = measureFor(list.map((e) => e.kind), built, { density });
  const res = checkExpects(list, values, vars);
  if (built && typeof built === 'object') evalCache.set(built, { key, res });
  return res;
}

/** Only the failed ones (ok === false). */
export const failed = (results) => results.filter((r) => r.ok === false);

/** The literal of a typed right side, or an expression: { value } | { expr } | { error }. */
export function sideFromText(text, names = null) {
  const s = String(text ?? '').trim();
  if (!s) return { error: t('expect.err.empty') };
  const n = literal(s);
  if (n !== null) return finite(n) ? { value: n } : { error: t('expect.err.big') };
  const p = parseExpr(s, names);
  return p.ok ? { expr: s } : { error: p.error };
}
