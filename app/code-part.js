/* SPDX-License-Identifier: Apache-2.0 */
/**
 * code-part.js — Part from a code (0.14 MW.454; DOM-free; the reader and writer are in code-template.js).
 *
 *   SHIPPED                         the first templates: the standard designation (standard number, thread or bore, length) of the metric bolts, screws,
 *                                   nuts, washers, pins, parallel keys and ball bearings that stdparts.js has. No maker's code or catalogue data.
 *   standardValues(family, values)  → { ok } | { ok: false, error } the table check: the size is a row, the length one the table has
 *   allowedLengths(family, size)    → [mm] the lengths a size can be made at ([] when the family has no length)
 *   partFromCode(tpl, code)         → { ok: true, part, code, values } | { ok: false, error } — a standard part at that size (its configuration for the
 *                                   size, the length set), or a generated part (a Generated feature with the template's script and the inputs);
 *                                   the code is kept on the part (`part.codePart`) and is its Part number (part.props, bom.js reads it)
 *   rewriteCode(part, values)       → { ok, part, code } the part rebuilt with changed field values and the code written again
 *   codeStatus(part)                → 'ok' | 'mismatch' | 'none' — "code no longer matches" when a standard part or a part file was changed by hand
 *
 * part.codePart = { template, code, values } (no file version bump: an older PartCraft ignores the key; the template rides in the part file).
 * A generator's script runs in the Engineer sandbox that Generated bodies already use (engineer/generated.js runGenerator: no network, no files); this
 * file adds no runner — it only fills the feature's script and inputs.
 */
import * as P from './part.js';
import { checkTemplate, readCode, writeCode, flatFields, KIND } from './code-template.js';
import { makeTemplate, templateSizes } from './stdparts.js';
import { applyPartParams } from './params-part.js';
import { partSizes, partOptions, nominalLengths, makePart, findFamily } from './shapes/parts.js';
import { addField, setValue, fieldsOf } from './part-props.js';
import { parseHeader } from './generated.js';

/** Families with a length, and the parameter it drives. */
const LENGTH_FAMILIES = { iso4017: 'l', iso4014: 'l', iso2338: 'l', din6885: 'l' };
const FAMILY_TEXT = { iso4017: 'ISO 4017', iso4014: 'ISO 4014', iso4032: 'ISO 4032', iso7089: 'ISO 7089', iso2338: 'ISO 2338', din6885: 'DIN 6885', iso15: 'ISO 15' };
const sizeOptions = (family) => partSizes(family).map((z) => ({ code: z.size, value: z.size }));

function shipped(family) {
  const lead = [{ kind: 'text', text: FAMILY_TEXT[family] + ' ' }];
  const size = { kind: 'choice', sets: 'size', options: sizeOptions(family) };
  const fields = LENGTH_FAMILIES[family] ? [...lead, size, { kind: 'text', text: 'x' }, { kind: 'number', sets: 'length', min: 1, unit: 'mm' }] : [...lead, size];
  return { cadcraft: KIND, v: 1, name: FAMILY_TEXT[family], target: { kind: 'standard', family }, spaces: 'flex', caseSensitive: false, fields };
}
export const SHIPPED = Object.keys(FAMILY_TEXT).map((id) => checkTemplate(shipped(id)).template);

export function allowedLengths(family, size) {
  if (!LENGTH_FAMILIES[family] || !partSizes(family).some((z) => z.size === size)) return [];
  const fam = findFamily(family);
  const nominal = nominalLengths(family);
  const spec = fam.options.find((o) => o.key === 'length');
  const list = nominal.length ? nominal : [];
  if (!list.length) return [];   // pins and keys: any length in the family's range
  return list.filter((l) => makePart(family, size, { length: l }).ok && l >= spec.min && l <= spec.max);
}

/**
 * The code a template starts from when it is picked in the list without a code typed (0.16 MW.1332): a generator's @input defaults, a
 * standard's first size and length, a choice's first option, else a number's minimum. Each kept inside the field's limits. '' = none.
 */
export function starterCode(tpl) {
  const head = tpl.target.script ? parseHeader(tpl.target.script.text).inputs : [];
  const values = {};
  for (const f of flatFields(tpl)) {
    if (!f.sets) continue;
    const def = head.find((i) => i.name === f.sets)?.def;
    if (f.kind === 'choice') {
      const o = f.options.find((x) => x.value === def || String(x.value) === String(def)) || f.options[0];
      values[f.sets] = o.value;
      continue;
    }
    let v = typeof def === 'number' ? def : (f.min ?? 1);
    if (tpl.target.kind === 'standard' && f.sets === 'length') v = allowedLengths(tpl.target.family, values.size)[0] ?? partOptions(tpl.target.family, values.size).length ?? v;
    if (f.min !== undefined) v = Math.max(v, f.min);
    if (f.max !== undefined) v = Math.min(v, f.max);
    if (f.step !== undefined) v = Number(((f.min ?? 0) + Math.round((v - (f.min ?? 0)) / f.step) * f.step).toPrecision(12));
    values[f.sets] = v;
  }
  const w = writeCode(tpl, values);
  return w.ok ? w.code : '';
}

export function standardValues(family, values) {
  const z = partSizes(family).find((x) => x.size === values.size);
  const sizeField = (tpl) => flatFields(tpl).findIndex((f) => f.sets === 'size');
  if (!z) return { ok: false, error: { code: 'bad_choice', sets: 'size', allowed: partSizes(family).map((x) => x.size) } };
  if (LENGTH_FAMILIES[family]) {
    const l = values.length;
    if (typeof l !== 'number') return { ok: false, error: { code: 'missing_value', sets: 'length' } };
    const list = allowedLengths(family, z.size);
    if (list.length) { if (!list.includes(l)) return { ok: false, error: { code: 'not_in_table', sets: 'length', allowed: list } }; }
    else {
      const r = makePart(family, z.size, { length: l });
      if (!r.ok) { const spec = findFamily(family).options.find((o) => o.key === 'length'); return { ok: false, error: { code: 'out_of_range', sets: 'length', min: spec.min, max: spec.max } }; }
    }
  }
  void sizeField;
  return { ok: true };
}

function setNumber(part, code) {
  let f = fieldsOf(part).find((x) => x.name === 'Part number');   // i18n-ignore: the stored field name (part-props.js ENGLISH)
  if (!f) f = addField(part, { name: 'Part number', kind: 'text' });   // i18n-ignore: the stored field name
  setValue(part, f.id, code.slice(0, 200));
}

function standardPart(tpl, values) {
  const family = tpl.target.family;
  const part = makeTemplate(family, values.size);
  if (LENGTH_FAMILIES[family]) {
    const row = part.configs.rows.find((r) => r.name === part.configs.active);
    row.values = { ...row.values, l: values.length };
    row.name = part.configs.active.split(' × ')[0] + ' × ' + String(values.length);
    part.configs.active = row.name;
    part.params.vars.find((v) => v.name === 'l').expr = String(values.length);
    const res = applyPartParams(part);
    if (res && res.ok === false) return { ok: false, error: { code: 'unsolved' } };
  }
  return { ok: true, part };
}

function generatedPart(tpl, values) {
  if (!tpl.target.script) return { ok: false, error: { code: 'no_script' } };
  const part = P.newPart(tpl.name);
  const inputs = {};
  for (const [k, v] of Object.entries(values)) inputs[k] = v;
  P.addFeature(part, 'generated', { script: { lang: 'craft', text: tpl.target.script.text }, inputs });
  return { ok: true, part };
}

/** A part file with parameters (the template carries its text): each field sets the parameter of that name. */
function partfilePart(tpl, values) {
  if (!tpl.target.part) return { ok: false, error: { code: 'no_part' } };
  let part;
  try { part = P.readPart(JSON.parse(tpl.target.part)); } catch { return { ok: false, error: { code: 'bad_part' } }; }
  for (const [k, v] of Object.entries(values)) {
    const v0 = part.params?.vars?.find((x) => x.name === k);
    if (!v0) return { ok: false, error: { code: 'no_parameter', sets: k } };
    if (typeof v !== 'number') return { ok: false, error: { code: 'bad_number', sets: k } };
    v0.expr = String(v);
  }
  const res = applyPartParams(part);
  if (res && res.ok === false) return { ok: false, error: { code: 'unsolved' } };
  return { ok: true, part };
}

export function partFromCode(tpl, code) {
  const r = readCode(tpl, code);
  if (!r.ok) return r;
  return fromValues(tpl, r.values, null);
}

function fromValues(tpl, values, codeIn) {
  const w = codeIn === null ? writeCode(tpl, values) : { ok: true, code: codeIn };
  if (!w.ok) return w;
  let made;
  if (tpl.target.kind === 'standard') {
    const c = standardValues(tpl.target.family, values);
    if (!c.ok) return { ok: false, error: { ...c.error, field: flatFields(tpl).findIndex((f) => f.sets === c.error.sets) } };
    made = standardPart(tpl, values);
  } else if (tpl.target.kind === 'generator') made = generatedPart(tpl, values);
  else if (tpl.target.kind === 'partfile') made = partfilePart(tpl, values);
  else return { ok: false, error: { code: 'target_not_built', kind: tpl.target.kind } };
  if (!made.ok) return made;
  made.part.codePart = { template: tpl, code: w.code, values: { ...values } };
  setNumber(made.part, w.code);
  return { ok: true, part: made.part, code: w.code, values };
}

export function rewriteCode(part, changes) {
  const cp = part.codePart;
  if (!cp) return { ok: false, error: { code: 'none' } };
  return fromValues(cp.template, { ...cp.values, ...changes }, null);
}

export function codeStatus(part) {
  const cp = part?.codePart;
  if (!cp) return 'none';
  if (cp.template.target.kind === 'generator') return 'ok';
  const want = cp.template.target.kind === 'partfile' ? partfilePart(cp.template, cp.values) : standardPart(cp.template, cp.values);
  if (!want.ok) return 'mismatch';
  const a = JSON.stringify(want.part.params.vars), b = JSON.stringify(part.params?.vars || null);
  return a === b ? 'ok' : 'mismatch';
}

export const sizeNames = (family) => templateSizes(family);
