/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pattern-values.js — Sizes per copy of a Point pattern, 0.15 MW.783 (DOM-free).
 *
 *   pointpattern gains `values: { "<copy number>": { "<seed id>.<field>": "<number, name or formula>" } }` (written only when
 *   used). A blank cell is not stored and keeps the seed's value. For a copy with values the seed is evaluated again with those
 *   values (the kernels do that with their own feature evaluators) and the new solid is moved to the copy's place. Copies keep
 *   their numbers, so a skipped copy keeps its row. A file with sizes per copy says version 105, so an older PartCraft refuses
 *   the part instead of building equal copies.
 */
import { evaluateVars, valueProblem, splitCsv } from './params.js';
import { compute, parse, renameIn, formatNumber } from './expr.js';
import { PARAM_FIELDS } from './params-part.js';
import { t } from './i18n.js';

export const CELL_MAX = 200;
const KEY_RE = /^([A-Za-z0-9_-]{1,40})\.([A-Za-z][A-Za-z0-9]{0,30})$/;

export const usesPatternValues = (part) => part.features.some((f) => f.type === 'pointpattern' && !!f.values);

/** The values map as the file keeps it (blank cells and empty rows left out), or null when there is nothing. */
export function cleanValues(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const n of Object.keys(raw).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 100000).sort((a, b) => a - b)) {
    const row = raw[n], kept = {};
    if (!row || typeof row !== 'object') continue;
    for (const [key, v] of Object.entries(row)) {
      const s = typeof v === 'string' ? v.trim() : Number.isFinite(v) ? formatNumber(v) : '';
      if (KEY_RE.test(key) && s && s.length <= CELL_MAX) kept[key] = s;
    }
    if (Object.keys(kept).length) out[n] = kept;
  }
  return Object.keys(out).length ? out : null;
}

/** The sizes of a seed feature a copy may have of its own, as it is set now. */
export function fieldsOf(seed) {
  if (!seed) return [];
  if (seed.type === 'hole') {
    return ['d', 'depth', 'cboreD', 'cboreDepth', 'csinkD'].filter((k) => (k === 'd' ? seed.kind !== 'tapped' : k === 'depth' ? !seed.through : k === 'csinkD' ? seed.kind === 'csink' : seed.kind === 'cbore'));
  }
  if (seed.type === 'extrude') return !seed.end || seed.end === 'blind' || seed.end === 'mid' ? ['depth'] : [];
  if (seed.type === 'revolve') return seed.end ? [] : ['angle'];
  return [];
}

/** The table's columns: [{ key, seed, field, label, kind, base }] in the order of the pattern's seeds. */
export function valueColumns(part, f) {
  const out = [];
  for (const id of f.seeds || []) {
    const seed = part.features.find((x) => x.id === id);
    for (const field of fieldsOf(seed)) {
      const spec = PARAM_FIELDS[seed.type]?.[field];
      if (spec && Number.isFinite(seed[field])) out.push({ key: `${seed.id}.${field}`, seed, field, spec, label: spec.label, kind: spec.kind, base: seed[field] });
    }
  }
  return out;
}

export const variableValues = (part) => (part.params ? evaluateVars(part.params).values : new Map());

/** One cell → { value } | { error }. */
export function cellValue(text, spec, vars) {
  const r = compute(text, vars);
  if (!r.ok) return { error: r.error };
  const bad = valueProblem(spec, r.value);
  return bad ? { error: bad } : { value: r.value };
}

/**
 * Copy n of pattern f: { clones: Map(seed id → the seed with this copy's sizes), errors: [text], unused: [key] }.
 * unused = stored sizes the seeds do not use as they are set now (a seed left out, a hole switched to Through all).
 */
export function copyPlan(part, f, n, vars) {
  const clones = new Map(), errors = [], unused = [];
  const row = f.values?.[n];
  if (!row) return { clones, errors, unused };
  const cols = new Map(valueColumns(part, f).map((c) => [c.key, c]));
  for (const [key, text] of Object.entries(row)) {
    const c = cols.get(key);
    if (!c) { unused.push(key); continue; }
    const got = cellValue(text, c.spec, vars);
    if (got.error) { errors.push(`${c.seed.name} ${c.label}: ${got.error}`); continue; }
    if (!clones.has(c.seed.id)) clones.set(c.seed.id, { ...c.seed });
    clones.get(c.seed.id)[c.field] = got.value;
  }
  return { clones, errors, unused };
}

/** The evaluators write notes about the feature they build (hole axes, threads); a rebuild for one copy must not replace the seed's. */
export function holdNotes(ctx, id) {
  const held = ['holeAxes', 'threads', 'candidates', 'axes', 'frames'].filter((k) => ctx[k]).map((k) => [ctx[k], ctx[k].has(id), ctx[k].get(id)]);
  return () => { for (const [map, had, v] of held) { if (had) map.set(id, v); else map.delete(id); } };
}

/** The words for the copies that could not be built: every one is named by its number. */
export const copiesFailed = (bad) => bad.map(([n, error]) => t('patternvals.err.copy', { n, error })).join(' ');

/** What the pattern resolves to just now, for the rebuild's checkpoints: a parameter changes it without changing the feature. */
export function valuesKey(part, f) {
  if (!f.values) return '';
  const vars = variableValues(part);
  return Object.keys(f.values).map((n) => Object.values(f.values[n]).map((s) => { const r = compute(s, vars); return r.ok ? r.value : '!'; }).join()).join(';');
}

/** A parameter renamed (or written out as its value) in every cell. */
export function renameInValues(features, from, to) {
  for (const f of features) {
    // 0.15 MW.648: a QR code's {name}: renamed with the parameter; written out as its value, the braces go
    if (f.type === 'qrcode' || f.type === 'braille') { f.text = f.text.split(`{${from}}`).join(to.startsWith('(') ? to.slice(1, -1) : `{${to}}`); continue; }
    if (f.type !== 'pointpattern' || !f.values) continue;
    for (const row of Object.values(f.values)) for (const k of Object.keys(row)) row[k] = renameIn(row[k], from, to);
  }
}

/** The parameter names a pattern's cells use. */
export function namesInValues(f) {
  const out = new Set();
  for (const row of Object.values(f.values || {})) for (const s of Object.values(row)) { const r = parse(s, null); if (r.ok) for (const n of r.uses) out.add(n); }
  return [...out];
}

/**
 * Text copied from a spreadsheet → rows of cells. Cells are split at tabs, else at semicolons, else at commas (not inside a
 * formula with brackets). A first line with nothing that reads as a number or a formula of the part's names is a heading.
 */
export function parseBlock(text, names = []) {
  const lines = String(text ?? '').replace(/^﻿/, '').replace(/[\r\n]+$/, '').split(/\r\n|\r|\n/);
  const all = lines.join('\n');
  const sep = all.includes('\t') ? '\t' : all.includes(';') ? ';' : all.includes(',') && !all.includes('(') ? ',' : null;
  const rows = lines.map((l) => (sep ? splitCsv(l, sep) : [l]).map((c) => c.trim()));
  if (rows.length > 1 && rows[0].some((c) => c) && rows[0].every((c) => !c || !parse(c, names).ok)) rows.shift();
  return rows;
}
