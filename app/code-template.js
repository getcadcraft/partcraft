/* SPDX-License-Identifier: Apache-2.0 */
/**
 * code-template.js — the template form behind "Part from a code" (0.14 MW.454; DOM-free, no words: errors are codes the app words).
 *
 * A template is a small JSON text:
 *   { cadcraft: 'part-code-template', v: 1, name, target: { kind: 'standard', family } | { kind: 'generator', generator?, script? } | { kind: 'partfile', part? (the part file text; each field `sets` a parameter of it) },
 *     spaces: 'flex' | 'strict' (default flex: a space in fixed text matches one or more spaces, the ends are trimmed),
 *     caseSensitive: false (default), fields: [field…] }
 * Fields, in the order of the code; each names what it sets (`sets`, a size, a length, an input or a parameter):
 *   { kind: 'text', text }                                            fixed text (the separators are fixed text)
 *   { kind: 'number', sets, min?, max?, step?, unit?, scale?, decimals?, digits? }
 *        the digits in the code × scale = the value (scale 1 by default); decimals: fixed places written; digits: zero-padded width
 *   { kind: 'choice', sets, options: [{ code, value }] }              code text ↔ value; the longest code that fits wins
 *   { kind: 'group', fields: [field…], optional?: true }              an optional group is left out of the code when its values are absent
 *
 * readCode(tpl, code)  → { ok: true, values: { sets: value }, fields: [{ index, kind, sets, text, value }] }
 *                      | { ok: false, error: { code, field (index), at (offset), …details } }
 *   error codes: expect_text {expected}, bad_choice {allowed}, bad_number, out_of_range {min,max}, bad_step {min,step}, extra_text, empty
 * writeCode(tpl, values) → { ok: true, code } | { ok: false, error: { code: 'missing_value' | 'no_code' | 'out_of_range' | 'bad_step', field, sets } }
 * checkTemplate(raw)   → { ok: true, template } | { ok: false, error: { code, … } }   (untrusted JSON text or object)
 */
export const KIND = 'part-code-template';
export const TARGETS = ['standard', 'generator', 'partfile'];
export const MAX_TEMPLATE = 200000, MAX_FIELDS = 60, MAX_OPTIONS = 2000, MAX_CODE = 200, MAX_DEPTH = 3;
const SETS = /^[A-Za-z_][A-Za-z0-9_.-]{0,39}$/;
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const fix = (v) => Number(Number(v).toPrecision(12));   // 64-bit result with the binary noise of a scale taken off
const str = (v, max) => typeof v === 'string' && v.length <= max;

function bad(code, extra = {}) { return { ok: false, error: { code, ...extra } }; }

function cleanField(raw, depth, state) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { err: { code: 'field_shape', field: state.n } };
  if (++state.n > MAX_FIELDS) return { err: { code: 'too_many_fields', max: MAX_FIELDS } };
  const index = state.n - 1;
  const at = { field: index };
  switch (raw.kind) {
    case 'text': {
      if (!str(raw.text, 80) || raw.text === '') return { err: { code: 'bad_text', ...at } };
      return { f: { kind: 'text', text: raw.text } };
    }
    case 'number': {
      if (!str(raw.sets, 40) || !SETS.test(raw.sets)) return { err: { code: 'bad_sets', ...at } };
      const f = { kind: 'number', sets: raw.sets };
      for (const k of ['min', 'max', 'step', 'scale']) {
        if (raw[k] === undefined) continue;
        if (!finite(raw[k]) || (k === 'step' || k === 'scale') && raw[k] <= 0) return { err: { code: 'bad_number_option', option: k, ...at } };
        f[k] = raw[k];
      }
      if (f.min !== undefined && f.max !== undefined && f.min > f.max) return { err: { code: 'bad_number_option', option: 'min', ...at } };
      for (const k of ['decimals', 'digits']) {
        if (raw[k] === undefined) continue;
        if (!Number.isInteger(raw[k]) || raw[k] < 0 || raw[k] > 12) return { err: { code: 'bad_number_option', option: k, ...at } };
        f[k] = raw[k];
      }
      if (raw.unit !== undefined) { if (!str(raw.unit, 12)) return { err: { code: 'bad_number_option', option: 'unit', ...at } }; f.unit = raw.unit; }
      return { f };
    }
    case 'choice': {
      if (!str(raw.sets, 40) || !SETS.test(raw.sets)) return { err: { code: 'bad_sets', ...at } };
      if (!Array.isArray(raw.options) || !raw.options.length || raw.options.length > MAX_OPTIONS) return { err: { code: 'bad_options', ...at } };
      const options = [], seen = new Set();
      for (const o of raw.options) {
        if (!o || !str(o.code, 40) || o.code === '' || !(typeof o.value === 'string' || finite(o.value))) return { err: { code: 'bad_options', ...at } };
        const key = String(o.code);
        if (seen.has(key)) return { err: { code: 'dup_code', code_text: key, ...at } };
        seen.add(key);
        options.push({ code: o.code, value: o.value });
      }
      return { f: { kind: 'choice', sets: raw.sets, options } };
    }
    case 'group': {
      if (depth >= MAX_DEPTH || !Array.isArray(raw.fields) || !raw.fields.length) return { err: { code: 'bad_group', ...at } };
      const fields = [];
      for (const r of raw.fields) { const c = cleanField(r, depth + 1, state); if (c.err) return c; fields.push(c.f); }
      return { f: { kind: 'group', optional: raw.optional !== false, fields } };
    }
    default: return { err: { code: 'bad_kind', ...at } };
  }
}

/** A template from untrusted text or an object, cleaned; or the first thing wrong, as a code. */
export function checkTemplate(raw) {
  let j = raw;
  if (typeof raw === 'string') {
    if (raw.length > MAX_TEMPLATE) return bad('too_big');
    try { j = JSON.parse(raw); } catch { return bad('not_json'); }
  }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return bad('shape');
  if (j.cadcraft !== undefined && j.cadcraft !== KIND) return bad('not_template');
  if (j.v !== undefined && j.v !== 1) return bad('version');
  if (!str(j.name, 60) || !j.name.trim()) return bad('no_name');
  const tg = j.target;
  if (!tg || typeof tg !== 'object' || !TARGETS.includes(tg.kind)) return bad('bad_target');
  const target = { kind: tg.kind };
  if (tg.kind === 'standard') { if (!str(tg.family, 30) || !/^[a-z0-9-]+$/.test(tg.family)) return bad('bad_target'); target.family = tg.family; }
  if (tg.kind === 'generator') {
    if (tg.generator !== undefined) { if (!str(tg.generator, 40) || !/^[a-z0-9-]+$/.test(tg.generator)) return bad('bad_target'); target.generator = tg.generator; }
    if (tg.script !== undefined) {
      if (!tg.script || typeof tg.script.text !== 'string' || tg.script.text.length > 100000 || (tg.script.lang !== undefined && tg.script.lang !== 'craft')) return bad('bad_target');
      target.script = { lang: 'craft', text: tg.script.text };
    }
    if (!target.generator && !target.script) return bad('bad_target');
  }
  if (tg.kind === 'partfile') {
    if (tg.file !== undefined) { if (!str(tg.file, 200)) return bad('bad_target'); target.file = tg.file; }
    if (tg.part !== undefined) {   // the part file (its text) the parameters of which the fields set
      const pt = typeof tg.part === 'string' ? tg.part : (tg.part && typeof tg.part === 'object' ? JSON.stringify(tg.part) : null);
      if (pt === null || pt.length > 150000) return bad('bad_target');
      target.part = pt;
    }
  }
  if (!Array.isArray(j.fields) || !j.fields.length) return bad('no_fields');
  const state = { n: 0 }, fields = [];
  for (const r of j.fields) { const c = cleanField(r, 0, state); if (c.err) return { ok: false, error: c.err }; fields.push(c.f); }
  const template = { cadcraft: KIND, v: 1, name: j.name.trim(), target, spaces: j.spaces === 'strict' ? 'strict' : 'flex', caseSensitive: j.caseSensitive === true, fields };
  return { ok: true, template };
}

/** The fields in reading order, each with its index (a group is one index, then its fields). */
export function flatFields(tpl) {
  const out = [];
  const walk = (list) => { for (const f of list) { out.push(f); if (f.kind === 'group') walk(f.fields); } };
  walk(tpl.fields);
  return out;
}
const indexOf = (tpl) => { const m = new Map(); flatFields(tpl).forEach((f, i) => m.set(f, i)); return m; };

const NUM = /^[+-]?(\d+(\.\d+)?|\.\d+)/;
const WS = /^\s+/;

export function readCode(template, code) {
  const tpl = template.cadcraft === KIND ? template : (checkTemplate(template).template || template);
  const text0 = String(code ?? '');
  if (text0.length > MAX_CODE * 4) return bad('extra_text', { field: -1, at: MAX_CODE });
  const text = tpl.spaces === 'strict' ? text0 : text0.trim();
  if (!text) return bad('empty', { field: 0, at: 0 });
  const idx = indexOf(tpl), cs = tpl.caseSensitive, flex = tpl.spaces !== 'strict';
  let fail = { at: -1, error: null };
  const note = (at, error) => { if (at >= fail.at) fail = { at, error: { ...error, at } }; };
  const same = (a, b) => (cs ? a === b : a.toLowerCase() === b.toLowerCase());

  function seq(fields, i, pos, vals, parts, cont) {
    if (i === fields.length) return cont(pos, vals, parts);
    const f = fields[i], index = idx.get(f);
    const next = (p, v, ps) => seq(fields, i + 1, p, v, ps, cont);
    if (f.kind === 'text') {
      let p = pos;
      for (const piece of f.text.split(/(\s+)/)) {
        if (piece === '') continue;
        if (/^\s+$/.test(piece) && flex) {
          const m = WS.exec(text.slice(p));
          if (!m) { note(p, { code: 'expect_text', field: index, expected: f.text }); return null; }
          p += m[0].length;
        } else {
          if (!same(text.slice(p, p + piece.length), piece)) { note(p, { code: 'expect_text', field: index, expected: f.text }); return null; }
          p += piece.length;
        }
      }
      return next(p, vals, [...parts, { index, kind: 'text', text: text.slice(pos, p) }]);
    }
    if (f.kind === 'number') {
      const m = NUM.exec(text.slice(pos));
      if (!m) { note(pos, { code: 'bad_number', field: index, sets: f.sets }); return null; }
      const value = fix(Number(m[0]) * (f.scale ?? 1));
      if ((f.min !== undefined && value < f.min) || (f.max !== undefined && value > f.max)) { note(pos, { code: 'out_of_range', field: index, sets: f.sets, min: f.min ?? null, max: f.max ?? null, value }); return null; }
      if (f.step !== undefined) {
        const q = (value - (f.min ?? 0)) / f.step;
        if (Math.abs(q - Math.round(q)) > 1e-9) { note(pos, { code: 'bad_step', field: index, sets: f.sets, min: f.min ?? 0, step: f.step, value }); return null; }
      }
      return next(pos + m[0].length, { ...vals, [f.sets]: value }, [...parts, { index, kind: 'number', sets: f.sets, text: m[0], value }]);
    }
    if (f.kind === 'choice') {
      const fits = f.options.filter((o) => same(text.slice(pos, pos + o.code.length), o.code)).sort((a, b) => b.code.length - a.code.length);
      if (!fits.length) { note(pos, { code: 'bad_choice', field: index, sets: f.sets, allowed: f.options.map((o) => o.code) }); return null; }
      for (const o of fits) {
        const r = next(pos + o.code.length, { ...vals, [f.sets]: o.value }, [...parts, { index, kind: 'choice', sets: f.sets, text: text.slice(pos, pos + o.code.length), value: o.value }]);
        if (r) return r;
      }
      return null;
    }
    // group: with its fields, then (when optional) without
    const withIt = seq(f.fields, 0, pos, vals, [...parts, { index, kind: 'group', present: true }], (p, v, ps) => next(p, v, ps));
    if (withIt) return withIt;
    return f.optional ? next(pos, vals, [...parts, { index, kind: 'group', present: false }]) : null;
  }
  const r = seq(tpl.fields, 0, 0, {}, [], (pos, vals, parts) => {
    if (pos !== text.length) { note(pos, { code: 'extra_text', field: -1 }); return null; }
    return { values: vals, fields: parts };
  });
  if (r) return { ok: true, values: r.values, fields: r.fields };
  return { ok: false, error: fail.error || { code: 'empty', field: 0, at: 0 } };
}

const numberText = (f, value) => {
  const raw = fix(value / (f.scale ?? 1));
  let s = f.decimals !== undefined ? raw.toFixed(f.decimals) : String(raw);
  if (f.digits) { const neg = s.startsWith('-'); const body = neg ? s.slice(1) : s; const [i, d] = body.split('.'); s = (neg ? '-' : '') + i.padStart(f.digits, '0') + (d !== undefined ? '.' + d : ''); }
  return s;
};

export function writeCode(template, values) {
  const tpl = template.cadcraft === KIND ? template : (checkTemplate(template).template || template);
  const idx = indexOf(tpl);
  const has = (v) => v !== undefined && v !== null && v !== '';
  const sets = (list) => list.flatMap((f) => (f.kind === 'group' ? sets(f.fields) : f.sets ? [f.sets] : []));
  let err = null;
  const emit = (fields) => {
    let out = '';
    for (const f of fields) {
      if (err) return '';
      const index = idx.get(f);
      if (f.kind === 'text') out += f.text;
      else if (f.kind === 'group') {
        const need = sets(f.fields), present = need.every((s) => has(values[s]));
        if (!present && f.optional) continue;   // an optional group with a value missing is left out of the code
        out += emit(f.fields);
      } else if (!has(values[f.sets])) { err = { code: 'missing_value', field: index, sets: f.sets }; return ''; }
      else if (f.kind === 'number') {
        const v = values[f.sets];
        if (!finite(v)) { err = { code: 'missing_value', field: index, sets: f.sets }; return ''; }
        if ((f.min !== undefined && v < f.min) || (f.max !== undefined && v > f.max)) { err = { code: 'out_of_range', field: index, sets: f.sets, min: f.min ?? null, max: f.max ?? null }; return ''; }
        if (f.step !== undefined) { const q = (v - (f.min ?? 0)) / f.step; if (Math.abs(q - Math.round(q)) > 1e-9) { err = { code: 'bad_step', field: index, sets: f.sets }; return ''; } }
        out += numberText(f, v);
      } else {
        const o = f.options.find((x) => x.value === values[f.sets]);
        if (!o) { err = { code: 'no_code', field: index, sets: f.sets }; return ''; }
        out += o.code;
      }
    }
    return out;
  };
  const code = emit(tpl.fields);
  return err ? { ok: false, error: err } : { ok: true, code };
}

/** Which of several templates read a code: [{ template, values, fields }] (in the given order). */
export const matchCode = (templates, code) => templates.flatMap((template) => { const r = readCode(template, code); return r.ok ? [{ template, values: r.values, fields: r.fields }] : []; });

/** part.codePart from a file: { template, code, values } with a template that checks and a code (text) that is not too long; or null. */
export function readCodePart(raw) {
  if (!raw || typeof raw !== 'object' || !str(raw.code, MAX_CODE)) return null;
  const c = checkTemplate(raw.template);
  if (!c.ok) return null;
  const values = {};
  if (raw.values && typeof raw.values === 'object') for (const [k, v] of Object.entries(raw.values)) if (SETS.test(k) && (finite(v) || str(v, 200))) values[k] = v;
  return { template: c.template, code: raw.code, values };
}

/** The templates a part or assembly file carries (`codeTemplates`): up to MAX_TEMPLATES that check, each under its name once. */
export const MAX_TEMPLATES = 40;
export function readTemplates(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [], seen = new Set();
  for (const r of raw.slice(0, MAX_TEMPLATES)) {
    const c = checkTemplate(r);
    if (c.ok && !seen.has(c.template.name)) { seen.add(c.template.name); out.push(c.template); }
  }
  return out;
}
