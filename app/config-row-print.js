/* SPDX-License-Identifier: Apache-2.0 */
/**
 * config-row-print.js — MW.1760: has a configuration row been tried since the last change that touches it? (DOM-free)
 *
 *   rowPrint(part, row)          → short text: what the row would build (the row put on a copy of the part, before any build)
 *   partPrint(part)              → short text of the open part's build inputs (a row's print can only change when this or the row does)
 *   noteTried(part, row, result, print?)   keep, for this visit, that `row` was built: result = { ok, feature, message, outside? }
 *   triedOf(part, name)          → { print, res } | null
 *   renameTried(part, from, to)
 *
 * Only build inputs count: features without their names and what a build writes back into them, the parameters' values and words, the
 * rollback bar and the kernel settings. The part's name, description, dates, drawings and the other rows do not. Numbers are rounded,
 * so the route by which a row was reached (another row applied in between, the sketch solver starting elsewhere) makes no difference.
 * Nothing is kept in the file: after opening a part every row is not tried.
 */
import { variantPart } from './variants.js';
import { withRow } from './config-build-check.js';
import { evaluateVars } from './params.js';

const DP = 1e5;   // numbers are compared to 0.00001 (mm, degrees)
/** Feature keys that are a name, a look, or written back by a build. */
const NOT_INPUT = new Set(['name', 'cone', 'onWall', 'hidden', 'nopick', 'color', 'codeNote', 'plateCheck']);

const round = (x) => { const v = Math.round(x * DP) / DP; return v === 0 ? 0 : v; };

/** Stable words of a value: keys sorted, numbers rounded, false and absent alike for `suppressed`. */
function words(v) {
  if (typeof v === 'number') return String(Number.isFinite(v) ? round(v) : v);
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? '';
  if (ArrayBuffer.isView(v)) return words(Array.from(v));
  if (Array.isArray(v)) return '[' + v.map(words).join(',') + ']';
  return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => k + ':' + words(v[k])).join(',') + '}';
}

/** A sketch whose projected curves follow the part: where they were last seen is written by the build, not by a person. */
function steadySketch(sk) {
  if (!sk?.entities?.some((e) => e.proj)) return sk;
  const moved = new Set();
  for (const e of sk.entities) if (e.proj) { moved.add(e.id); for (const x of Object.values(e).flat()) if (typeof x === 'string' && x !== e.type) moved.add(x); }
  return {
    ...sk,
    entities: sk.entities.map((e) => (moved.has(e.id) ? { id: e.id, type: e.type, proj: e.proj ? { faces: e.proj.faces, end: e.proj.end } : undefined, construction: e.construction } : e)),
  };
}

function feature(f) {
  const out = {};
  for (const [k, v] of Object.entries(f)) if (!NOT_INPUT.has(k) && !(k === 'suppressed' && !v)) out[k] = k === 'sketch' && v && typeof v === 'object' ? steadySketch(v) : v;
  return out;
}

function inputs(part) {
  const vals = part.params ? evaluateVars(part.params).values : new Map();
  return {
    features: (part.features || []).map(feature),
    vars: (part.params?.vars || []).map((v) => [v.name, Number.isFinite(vals.get(v.name)) ? vals.get(v.name) : String(v.expr ?? ''), v.text ?? null]),
    rollback: part.rollback ?? null,
    resolution: part.resolution ?? null,
    kernel: part.kernel ?? null,
    mirrored: !!part.mirrored,
  };
}

/** 2 × 32-bit hash of the text, with its length. */
function hash(text) {
  let a = 5381, b = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = ((a * 33) ^ c) >>> 0; b = Math.imul(b ^ c, 16777619) >>> 0; }
  return `${a.toString(36)}.${b.toString(36)}.${text.length.toString(36)}`;
}

/** The parts of the document that a build never reads are left out before the copy, so a large drawing costs nothing here. */
const slim = (part) => ({ name: '', features: part.features || [], params: part.params, rules: part.rules, configs: part.configs, rollback: part.rollback, resolution: part.resolution, kernel: part.kernel, mirrored: part.mirrored });

export function rowPrint(part, row) {
  const ap = variantPart(withRow(slim(part), row), row);
  // what stops the row before any build (a refused rule, a sketch that cannot be solved) is part of what the row would build
  return hash(words({ ...inputs(ap.part), refused: ap.refused, errors: ap.errors }));
}

export const partPrint = (part) => hash(words({ ...inputs(part), rules: part.rules || [], params: part.params?.vars?.map((v) => v.expr), links: [part.params?.links || [], part.params?.wlinks || []] }));

const tried = new WeakMap();   // part → Map(row name → { print, res })

export function noteTried(part, row, res, print = null) {
  if (!part || !row || !res) return;
  let map = tried.get(part);
  if (!map) tried.set(part, map = new Map());
  try { map.set(row.name, { print: print ?? rowPrint(part, row), res }); } catch { map.delete(row.name); }
}

export const triedOf = (part, name) => tried.get(part)?.get(name) || null;

export function renameTried(part, from, to) {
  const map = tried.get(part), got = map?.get(from);
  if (!got || from === to) return;
  map.delete(from);
  map.set(to, got);
}
