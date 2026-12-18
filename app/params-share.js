/* SPDX-License-Identifier: Apache-2.0 */
/**
 * params-share.js — the parameter list as a CSV file, out and in, and the shared parameter file (0.14 MW.227; DOM-free).
 *
 *   The file:  name,value or formula,unit,note,source      one header row; `name,value` alone is read too
 *   A value or formula is written as typed (a plain number with a unit is split: 2 | in). `source` is "kind" or
 *   "kind: how". A leading = in the value cell is dropped: a formula is read by our own parser, nothing else.
 *
 *   listCsv(params)                 the local and shared variables as that file
 *   readList(csv)                   → { ok, rows: [{ line, name, expr, note?, from? }], bad: [{ line, name, why }] } | { ok: false, error }
 *   importReport(csv, params)       → { ok, added, changed: [{ name, expr, was, … }], same: [names], bad } (changes nothing)
 *   applyReport(params, report)     the added and changed variables into `params` (one undo step is the caller's)
 *   readSharedText(text, name, id)  → { ok, shared, bad } | { ok: false, error }: formulas among the file's own names only
 *   textHash(text)                  a short hash that says whether the file changed
 *   unlinkShared(params)            the shared variables become local ones
 */
import { LIMITS, SOURCE_KINDS, allVars, cloneParams, evaluateVars, nameProblem, cleanFrom, splitCsv, varByName, flatParams } from './params.js';
import { parse, literal, formatNumber, UNITS } from './expr.js';
import { csvCell } from './configs.js';
import { t } from './i18n.js';

export const MAX_FILE = 1024 * 1024;
const HEAD = ['name', 'value or formula', 'unit', 'note', 'source'];   // i18n-ignore: the column words the reader looks for
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max);
const unguard = (s) => String(s ?? '').replace(/^'(?='*[=+\-@\t\r])/, '');
const NUMBER_UNIT = /^(-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?) ?(mm|cm|m|in|ft|deg|rad|°|"|')$/;

/** Two expressions that say the same: the same text, or the same plain number. */
const sameExpr = (a, b) => a === b || (literal(a) !== null && literal(a) === literal(b));
const sameFrom = (a, b) => (a?.kind || '') === (b?.kind || '') && (a?.how || '') === (b?.how || '');

export function listCsv(params) {
  const lines = [HEAD];
  for (const v of params ? allVars(params) : []) {
    const m = NUMBER_UNIT.exec(v.expr.trim());
    lines.push([v.name, m ? m[1] : v.expr, m ? m[2] : '', v.note || '', v.from ? v.from.kind + (v.from.how ? ': ' + v.from.how : '') : '']);
  }
  return lines.map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function readList(csv) {
  const text = String(csv ?? '').replace(/^﻿/, '');
  if (text.length > MAX_FILE) return { ok: false, error: t('share.err.big') };
  const lines = text.split(/\r?\n/).map((l, i) => [l, i + 1]).filter(([l]) => l.trim() !== '');
  if (!lines.length) return { ok: false, error: t('share.err.empty') };
  const sep = ['\t', ';', ','].find((c) => lines[0][0].includes(c)) || ',';
  const head = splitCsv(lines[0][0], sep).map((h) => h.trim().toLowerCase());
  const col = (...names) => head.findIndex((h) => names.includes(h));
  const at = { name: col('name'), expr: col('value or formula', 'value', 'formula', 'expression'), unit: col('unit'), note: col('note'), source: col('source') };   // i18n-ignore: accepted column header of a parameter table file (file format), not shown
  if (at.name < 0 || at.expr < 0) return { ok: false, error: t('share.err.header') };
  if (lines.length > 10001) return { ok: false, error: t('share.err.big') };
  const rows = [], bad = [], seen = new Set();
  for (const [line, n] of lines.slice(1)) {
    const cells = splitCsv(line, sep);
    const cell = (j) => (j < 0 ? '' : unguard(cells[j] ?? '').trim());
    const name = cell(at.name);
    const no = (why) => bad.push({ line: n, name: clean(name, 40), why });
    let expr = cell(at.expr).replace(/^=\s*/, '');
    if (!name && !expr) continue;
    const named = nameProblem(name);
    if (named) { no(named); continue; }
    if (seen.has(name)) { no(t('share.err.twice')); continue; }
    if (expr.length > LIMITS.expr) { no(t('share.err.long', { n: LIMITS.expr })); continue; }
    const unit = cell(at.unit);
    if (unit && !['mm', 'deg'].includes(unit)) {
      if (!Object.hasOwn(UNITS, unit) || literal(expr) === null || !/^-?[\d.eE+-]+$/.test(expr)) { no(t('share.err.unit', { unit: clean(unit, 12) })); continue; }
      expr += unit;
    }
    const p = parse(expr);
    if (!p.ok) { no(p.error); continue; }
    seen.add(name);
    const row = { line: n, name, expr };
    if (at.note >= 0) row.note = clean(cell(at.note), LIMITS.note);
    if (at.source >= 0) {
      const m = /^([^:]*)(?::\s*(.*))?$/.exec(cell(at.source));
      const kind = m[1].trim().toLowerCase();
      if (kind && !SOURCE_KINDS.includes(kind)) { seen.delete(name); no(t('share.err.source', { source: clean(kind, 20) })); continue; }
      row.from = cleanFrom({ kind, how: m[2] || '' });
    }
    rows.push(row);
  }
  return { ok: true, rows, bad };
}

/** Rows whose formula has no value among `base` and each other are moved to `bad`, until what is left works. */
function settle(rows, base, bad) {
  let left = rows;
  for (;;) {
    const trial = base();
    for (const r of left) {
      const v = varByName(trial, r.name);
      if (v) v.expr = r.expr; else trial.vars.push({ name: r.name, expr: r.expr });
    }
    const ev = evaluateVars(trial);
    const wrong = left.filter((r) => ev.errors.has(r.name));
    if (!wrong.length) return left;
    // a missing name first: what only rested on it may work out once the culprit is named
    const known = new Set(allVars(trial).map((v) => v.name));
    const rootless = wrong.filter((r) => parse(r.expr).uses.some((n) => !known.has(n)));
    const out = rootless.length ? rootless : wrong;
    for (const r of out) {
      const missing = parse(r.expr).uses.filter((n) => !known.has(n));
      bad.push({ line: r.line, name: r.name, why: missing.length ? t('share.err.missing', { names: missing.join(', ') }) : ev.errors.get(r.name) });
    }
    left = left.filter((r) => !out.includes(r));
  }
}

export function importReport(csv, params) {
  const r = readList(csv);
  if (!r.ok) return r;
  const p = params || { vars: [], links: [] };
  const shared = new Map((p.shared?.vars || []).map((v) => [v.name, v]));
  const bad = [...r.bad], same = [], wanted = [];
  let room = LIMITS.vars - p.vars.length;
  for (const row of r.rows) {
    const v = varByName(p, row.name);
    if (v) {
      if (v.measure && !sameExpr(row.expr, v.expr)) { bad.push({ line: row.line, name: row.name, why: t('param.measured_refused', { name: row.name }) }); continue; }   // 0.16 MW.899
      const note = row.note !== undefined && row.note !== (v.note || '');
      const from = row.from !== undefined && !sameFrom(row.from, v.from);
      if (sameExpr(row.expr, v.expr) && !note && !from) same.push(row.name);
      else wanted.push({ ...row, expr: sameExpr(row.expr, v.expr) ? v.expr : row.expr, was: v.expr, noteChanged: note, fromChanged: from });
    } else if (shared.has(row.name) && sameExpr(row.expr, shared.get(row.name).expr)) same.push(row.name);
    else if (room <= 0) bad.push({ line: row.line, name: row.name, why: t('share.err.many', { n: LIMITS.vars }) });
    else { room--; wanted.push(row); }
  }
  const good = settle(wanted, () => cloneParams(p), bad);
  bad.sort((a, b) => a.line - b.line);
  return { ok: true, added: good.filter((x) => x.was === undefined), changed: good.filter((x) => x.was !== undefined), same, bad };
}

export function applyReport(params, report) {
  for (const row of [...report.changed, ...report.added]) {
    let v = varByName(params, row.name);
    if (!v) { v = { name: row.name, expr: row.expr }; params.vars.push(v); }
    v.expr = row.expr;
    if (row.note !== undefined) { if (row.note) v.note = row.note; else delete v.note; }
    if (row.from !== undefined) { if (row.from) v.from = row.from; else delete v.from; }
  }
}

/** cyrb53: 53 bits, enough to tell one version of a file from another (not a security check). */
export function textHash(text) {
  const s = String(text ?? '').replace(/^﻿/, '').replace(/\r\n/g, '\n');
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export function readSharedText(text, name, id, now = new Date()) {
  const r = readList(text);
  if (!r.ok) return r;
  const bad = [...r.bad];
  const rows = r.rows.slice(0, LIMITS.vars);
  for (const x of r.rows.slice(LIMITS.vars)) bad.push({ line: x.line, name: x.name, why: t('share.err.many', { n: LIMITS.vars }) });
  const good = settle(rows, () => ({ vars: [], links: [] }), bad);
  bad.sort((a, b) => a.line - b.line);
  if (!good.length) return { ok: false, error: t('share.err.none'), bad };
  const vars = good.map((x) => (x.note ? { name: x.name, expr: x.expr, note: x.note } : { name: x.name, expr: x.expr }));
  return { ok: true, shared: { id, name: clean(name, 200), hash: textHash(text), readAt: now.toISOString(), vars }, bad };
}

export function unlinkShared(params) {
  if (!params.shared) return;
  params.vars = flatParams(params).vars;
  delete params.shared;
}

/** "12" for the report: the value an expression of `params` comes to, or ''. */
export const valueText = (params, name) => { const v = evaluateVars(params).values.get(name); return v === undefined ? '' : formatNumber(v); };
