/* SPDX-License-Identifier: Apache-2.0 */
/**
 * form-tools.js — 0.16 MW.1504: the parameter form for an assistant. In a part: the form's rows and values, and setting them within the
 * rows' limits in one undo step. In an assembly (instance: a placed part's name or id): that placement's form (asm-config.js).
 *
 *   formRows(part) → [rows]      planForm(part, values) → [[row, { expr } | { text }]]   throws naming the first value refused
 *   rangeWarning(part, name) → words | null     for param_set: the value now is outside what the form's row allows
 *   installFormTools(T, app, { assembly, label })
 */
import * as PR from './params.js';
import * as FM from './param-form.js';
import * as CFG from './asm-config.js';
import { applyPartParams } from './params-part.js';
import { formatNumber } from './expr.js';

const valueOf = (part, v) => (v.kind ? v.text : PR.evaluateVars(part.params).values.get(v.name));
const varOf = (part, name) => part.params?.vars?.find((v) => v.name === name) || null;
const readonly = (v) => !v.kind && (!PR.isDriving(v) || !!v.measure);

export function formRows(part) {
  return (part.paramForm?.rows || []).map((r) => {
    if (r.kind === 'heading') return { kind: 'heading', text: r.text, ...(r.fold ? { folds: true } : {}) };
    const v = varOf(part, r.name);
    if (!v) return { kind: 'missing', name: r.name };
    const kind = v.kind || (r.tick ? 'tick' : r.sizes ? 'sizes' : 'number');
    const out = { kind, name: r.name, ...(r.label ? { label: r.label } : {}), ...(r.hint ? { hint: r.hint } : {}), value: valueOf(part, v) };
    for (const k of ['min', 'max', 'step', 'sizes']) if (r[k] !== undefined) out[k] = r[k];
    if (v.kind === 'choice') out.options = v.choices;
    if (readonly(v)) out.readOnly = true;
    return out;
  });
}

export function planForm(part, values) {
  const rows = new Map((part.paramForm?.rows || []).filter((r) => r.kind === 'var').map((r) => [r.name, r]));
  if (!rows.size) throw new Error('This part has no parameter form.');   // i18n-ignore: read by the assistant
  const params = PR.cloneParams(part.params || PR.emptyParams());
  return Object.entries(values || {}).map(([name, value]) => {
    const row = rows.get(name), v = varOf(part, name);
    if (!row || !v) throw new Error(name + ' is not in the form; nothing changed. form_get lists the names.');   // i18n-ignore: read by the assistant
    if (readonly(v)) throw new Error(name + ' is read only (a formula or a measured value); nothing changed.');   // i18n-ignore: read by the assistant
    if (v.kind) {
      const r = PR.setTextValue(params, name, String(value));
      if (!r.ok) throw new Error(name + ': ' + r.error + ' Nothing changed.');   // i18n-ignore: read by the assistant
      return [row, { text: r.to }];
    }
    const x = typeof value === 'boolean' && row.tick ? Number(value) : typeof value === 'number' ? value : Number(value);
    const c = String(value).trim() === '' ? { ok: false, error: name + ' takes a number.' } : FM.checkValue(row, x, { label: name });   // i18n-ignore: read by the assistant
    if (!c.ok) throw new Error(c.error + ' Nothing changed.');   // i18n-ignore: read by the assistant
    return [row, { expr: formatNumber(x) }];
  });
}

export function rangeWarning(part, name) {
  const row = part.paramForm?.rows.find((r) => r.kind === 'var' && r.name === name), v = row && varOf(part, name);
  if (!v || v.kind) return null;
  const c = FM.checkValue(row, valueOf(part, v), { label: name });
  return c.ok ? null : 'Set, but outside what the form allows: ' + c.error;   // i18n-ignore: read by the assistant
}

/** The numbers and words of `plan` written into a part (the caller makes it one undo step). */
function write(part, plan) {
  for (const [row, val] of plan) {
    if (val.text !== undefined) PR.setTextValue(part.params, row.name, val.text);
    else {
      const done = PR.driveVar(part.params, row.name, Number(val.expr));
      if (done.ok === false) return done.error;
    }
  }
  applyPartParams(part);
  return null;
}

export function installFormTools(T, app, { assembly, label }) {
  const placed = async (which) => {
    const asm = await assembly();
    const inst = asm.instances.find((i) => i.id === which) || asm.instances.find((i) => i.name === which);
    if (!inst) throw new Error('There is no placed part "' + which + '".');   // i18n-ignore: read by the assistant
    if (inst.mir || inst.hs) throw new Error(inst.name + ' follows another copy; set that one.');   // i18n-ignore: read by the assistant
    return { asm, inst, part: asm.parts[inst.part].part };
  };
  const inPart = () => { if (app.mode() === 'assembly') throw new Error('An assembly is open: give instance, the placed part whose form is meant.'); return app.part(); };   // i18n-ignore: read by the assistant
  const instance = { type: 'string', minLength: 1, maxLength: 200, description: 'In an assembly: the placed part, by its name or id.' };   // i18n-ignore: the assistant's tool

  T({ name: 'form_get', group: 'read', untrusted: true, title: 'The parameter form', description: 'The part\'s parameter form: its rows in order (headings; numbers with range or list of sizes, tick boxes, choices with their options, words) and the value of each. In an assembly give instance for a placed part\'s own values. Millimeters and degrees. Changes nothing.',   // i18n-ignore: the assistant's tool
    inputSchema: { type: 'object', additionalProperties: false, properties: { instance } },
    run: async (a = {}) => {
      const part = a.instance ? (await placed(a.instance)).part : inPart();
      return { title: part.paramForm?.title || null, rows: formRows(part) };
    } });
  T({ name: 'form_set', group: 'edit', rollbackPreview: true, title: 'Fill in the parameter form', description: 'Set values of the parameter form, checked against each row\'s limits (form_get), as one undo step. When one value is refused nothing changes and the message names it. A tick box takes 0 or 1. With instance (in an assembly) only that placement changes.',   // i18n-ignore: the assistant's tool
    inputSchema: { type: 'object', additionalProperties: false, required: ['values'], properties: { instance, values: { type: 'object', minProperties: 1, maxProperties: 60, additionalProperties: { type: ['number', 'string', 'boolean'] }, description: 'Variable name → value, such as { "len": 80, "holes": 1 }.' } } },
    run: async (a) => {
      const words = label + 'fill in the form';   // i18n-ignore: the assistant's tool
      if (a.instance) {
        const { asm, inst, part } = await placed(a.instance);
        const plan = planForm(part, a.values);
        const each = (to) => { for (const [row, val] of plan) CFG.setFormValue(to, inst.id, row.name, val); };
        each(structuredClone(asm));   // a refused value throws here, before anything changes
        app.commitAsm(words, () => each(app.asm()));
        await app.asmBuilt();
        const now = app.asm().instances.find((i) => i.id === inst.id);
        return { undo: words, instance: now.name, rows: formRows(app.asm().parts[now.part].part) };
      }
      const part = inPart();
      const plan = planForm(part, a.values);
      const refused = write(structuredClone(part), plan);
      if (refused) throw new Error(refused + ' Nothing changed.');   // i18n-ignore: read by the assistant
      app.commit(words, () => { write(app.part(), plan); });
      await app.built();
      return { undo: words, rows: formRows(app.part()) };
    } });
}
