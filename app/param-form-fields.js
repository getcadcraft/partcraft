/* SPDX-License-Identifier: Apache-2.0 */
/**
 * param-form-fields.js — 0.16 MW.1504: the fields of a parameter form, drawn once for the Form card of a part (param-form-ui.js) and
 * for the form of a placed part in an assembly (asm-form-ui.js). Who keeps the values is the caller's business.
 *
 *   formHelpers(part()) → { unitOf, mark, shown, readIn, varsOf, ownVar, values }     numbers the way the part shows them
 *   drawForm(ctx) → [nodes]
 *     ctx = { form, known: Map name → variable, val: Map name → number, h: formHelpers, readonly(v) → bool,
 *             setNumber(row, x), setText(name, s) → Promise<bool>, preview(name, x, slowNote), dragging(name) → bool, busy() → bool,
 *             foldOpen(index, row) → bool, toggleFold(index, open), useWhen?(name) }
 */
import { el } from './ui-util.js';
import * as PR from './params.js';
import * as PU from './part-units.js';
import { paramUnit } from './web-page.js';
import { literal, formatNumber } from './expr.js';
import { t } from './i18n.js';

let uid = 0;

export function formHelpers(part) {
  const unitOf = (name) => paramUnit(part(), name).unit;
  const isLen = (name) => unitOf(name) === 'mm';
  return {
    unitOf,
    shown: (name, x) => (isLen(name) ? PU.show(x, 'length') : formatNumber(x)),
    mark: (name) => (isLen(name) ? PU.markOf() : unitOf(name)),
    readIn: (name, s) => {
      const x = String(s).trim();
      if (!x) return null;
      if (isLen(name)) { const r = PU.read(x, 'length'); if (r?.ok) return r.value; }
      return literal(x);
    },
    varsOf: () => { const p = part().params; return p ? [...(p.shared?.vars.filter((s) => !p.vars.some((v) => v.name === s.name)) || []), ...p.vars] : []; },
    ownVar: (name) => (part().params ? PR.varByName(part().params, name) : null),
    values: () => (part().params ? PR.evaluateVars(part().params).values : new Map()),
  };
}

const picture = (src, cls, alt = '') => el('img', { src, className: cls, alt, draggable: false });

function control(ctx, row, v, value) {
  const { h } = ctx;
  const label = row.label || row.name, id = 'pc-pform-' + (++uid), unit = v.kind || row.tick ? '' : h.mark(row.name);
  const hintId = row.hint ? id + '-hint' : null;
  const words = [label, unit ? el('span', { className: 'pc-muted' }, ' (' + unit + ')') : null];
  const common = { id, ...(hintId ? { 'aria-describedby': hintId } : {}) };
  const slow = el('p', { className: 'pc-muted', hidden: true, dataset: { pformSlow: row.name } }, t('pform.slow'));
  const locked = ctx.readonly(v);
  const tiles = v.kind === 'choice' && row.pics;
  const tick = !v.kind && row.tick && !locked;
  const parts = tick ? [] : [tiles ? el('p', { className: 'pc-pform-label', id: id + '-label' }, ...words) : el('label', { htmlFor: id, className: 'pc-pform-label' }, ...words)];
  if (tiles) {
    const grid = el('div', { className: 'pc-pform-tiles', role: 'group', 'aria-labelledby': id + '-label', dataset: { pform: row.name } },
      ...v.choices.map((c) => {
        const b = el('button', { type: 'button', className: 'pc-pform-tile', 'aria-pressed': String(c === v.text), dataset: { pformTile: row.name + '|' + c } },
          row.pics[c] ? picture(row.pics[c], 'pc-pform-tileimg') : null, el('span', {}, c));
        b.addEventListener('click', () => { if (c !== v.text) ctx.setText(row.name, c); });
        return b;
      }));
    parts.push(grid);
  } else if (v.kind === 'choice') {
    const sel = el('select', { ...common, className: 'pc-select', dataset: { pform: row.name } }, ...v.choices.map((c) => el('option', { value: c, selected: c === v.text }, c)));
    sel.addEventListener('change', () => ctx.setText(row.name, sel.value).then((ok) => { if (!ok && sel.isConnected) sel.value = v.text; }));
    parts.push(sel);
  } else if (v.kind === 'word') {
    const inp = el('input', { ...common, type: 'text', className: 'pc-input', value: v.text, autocomplete: 'off', spellcheck: false, dataset: { pform: row.name } });
    inp.addEventListener('change', () => ctx.setText(row.name, inp.value).then((ok) => { if (!ok && inp.isConnected) inp.value = v.text; }));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); inp.blur(); } e.stopPropagation(); });
    parts.push(inp);
  } else if (locked) {
    parts.push(el('output', { ...common, dataset: { pform: row.name } }, h.shown(row.name, value)), el('p', { className: 'pc-muted' }, t('pform.readonly')));
  } else if (row.tick) {
    const box = el('input', { ...common, type: 'checkbox', checked: value === 1, dataset: { pform: row.name } });
    box.indeterminate = value !== 0 && value !== 1;   // neither on nor off: a tick sets 1
    box.addEventListener('change', () => ctx.setNumber(row, box.checked ? 1 : 0));
    parts.push(el('label', { className: 'pc-pform-tick', htmlFor: id }, box, el('span', {}, label)));
    if (box.indeterminate) parts.push(el('p', { className: 'pc-muted' }, t('pform.tick.other', { value: h.shown(row.name, value) })));
    if (ctx.useWhen) parts.push(el('button', { type: 'button', className: 'pc-linkbtn', onclick: () => ctx.useWhen(row.name), dataset: { pformWhen: row.name } }, t('pform.tick.when')));
  } else if (row.sizes) {
    const has = row.sizes.some((s) => Math.abs(s - value) <= 1e-9);
    const sel = el('select', { ...common, className: 'pc-select', dataset: { pform: row.name } },
      has ? null : el('option', { value: '', selected: true }, t('pform.other', { value: h.shown(row.name, value) })),
      ...row.sizes.map((s) => el('option', { value: String(s), selected: has && Math.abs(s - value) <= 1e-9 }, h.shown(row.name, s))));
    sel.addEventListener('change', () => { if (sel.value !== '') ctx.setNumber(row, Number(sel.value)); });
    parts.push(sel);
  } else {
    const inp = el('input', { ...common, type: 'text', inputMode: 'decimal', className: 'pc-input pc-pval', value: h.shown(row.name, value), dataset: { pform: row.name } });
    inp.addEventListener('change', () => ctx.setNumber(row, h.readIn(row.name, inp.value)));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); inp.blur(); } e.stopPropagation(); });
    if (row.min !== undefined && row.max !== undefined) {
      const range = el('input', { type: 'range', className: 'pc-pform-range', min: String(row.min), max: String(row.max), step: String(row.step || PR.plainStep(row.min, row.max)), 'aria-label': t('pform.slider_of', { name: label }), dataset: { pformSlider: row.name } });
      range.value = String(value);
      range.addEventListener('input', () => { const x = Number(range.value); inp.value = h.shown(row.name, x); ctx.preview(row.name, x, slow); });
      const let_go = () => { if (range.isConnected) ctx.setNumber(row, Number(range.value)); };
      range.addEventListener('change', let_go);
      for (const type of ['pointerup', 'pointercancel', 'blur']) range.addEventListener(type, () => setTimeout(() => { if (ctx.dragging(row.name)) let_go(); }, 0));
      range.addEventListener('keydown', (e) => {
        if (ctx.busy() && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); return; }   // no Undo or Save mid-drag: the part holds the preview
        if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key !== 'Tab') e.stopPropagation();
      });
      parts.push(el('span', { className: 'pc-pform-pair' }, range, inp), slow);
    } else parts.push(inp);
  }
  if (row.hint) parts.push(el('p', { className: 'pc-muted pc-pform-hint', id: hintId }, row.hint));
  parts.push(el('p', { className: 'pc-perr', role: 'alert', hidden: true, dataset: { pformSay: row.name } }));
  return el('div', { className: 'pc-pform-row' + (row.pic ? ' has-pic' : ''), dataset: { pformRow: row.name } },
    ...(row.pic ? [picture(row.pic, 'pc-pform-pic'), el('div', { className: 'pc-pform-body' }, ...parts)] : parts));
}

/** The form's picture, then its rows: a heading that folds holds the rows up to the next heading. */
export function drawForm(ctx) {
  const { form } = ctx;
  const out = [];
  if (form?.picture) out.push(picture(form.picture, 'pc-pform-top', form.title || t('pform.title')));
  const grid = () => el('div', { className: 'pc-pform-grid' + (form.columns === 2 ? ' is-two' : '') });
  let into = null;
  (form?.rows || []).forEach((r, i) => {
    if (r.kind === 'heading') {
      into = null;
      const head = { className: 'pc-props-sub', role: 'heading', 'aria-level': '3', dataset: { pformHeading: '' } };
      if (!r.fold) { out.push(el('p', head, r.text)); return; }
      into = grid();
      const open = ctx.foldOpen(i, r);
      const det = el('details', { className: 'pc-pform-sec', open, dataset: { pformSec: String(i) } }, el('summary', head, r.text), into);
      det.addEventListener('toggle', () => { if (det.isConnected) ctx.toggleFold(i, det.open); });
      out.push(det);
      return;
    }
    const v = ctx.known.get(r.name);
    if (!v) return;
    if (!into) out.push(into = grid());
    into.append(control(ctx, r, v, ctx.val.get(r.name)));
  });
  if ((form?.rows || []).some((r) => r.tick && ctx.known.has(r.name))) out.push(el('p', { className: 'pc-muted', dataset: { pformTickNote: '' } }, t('pform.tick.note')));
  return out;
}
