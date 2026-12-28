/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-numbering-ui.js (0.14 MW.170): in the assembly's bill of materials, the Numbering window, Give part numbers, and
 * typing a part number, description or supplier straight into the list. The logic is part-numbering.js and bom.js.
 *
 *   createNumberingUi(ctx) → { actions() → [button…], cell(row, field, rows) → [node…], reset() }
 * A cell is a button until it is clicked (or Enter); then a text box. Enter or Tab keeps what was typed (Tab goes on to the
 * next cell, Shift+Tab back), Esc leaves the part as it was. Each changed cell is one undo step.
 */
import { t } from './i18n.js';
import { readPartProps, bomRows, propCell, propField, checkPropValue, setPropValue } from './bom.js';
import { standardText } from './part-props.js';
import { codeStatus } from './code-part.js';   // 0.14 MW.454: a part made from a code that was changed by hand
import { MAX_AFFIX, MAX_DIGITS, MAX_NUMBER, NUMBERING_DEFAULTS, readNumbering, formatNumber, peekNumber, giveNumbers, unnumbered } from './part-numbering.js';

const FIELDS = ['number', 'description', 'supplier', 'orderNo'];
const MAX = { number: MAX_NUMBER, description: 200, supplier: 60, orderNo: 60 };
const isProp = (f) => f.startsWith('p:');   // 0.14 MW.553: a property of the part's own, column 'p:<field name>'
const label = (f) => isProp(f) ? f.slice(2) : t(f === 'number' ? 'ui.asm.part.number' : f === 'description' ? 'ui.asm.part.description' : f === 'orderNo' ? 'mw1774.order_no' : 'pnum.supplier');
/** What a part holds when nothing is typed in the assembly: its own Part number or Description field. */
const fallback = (p, f) => (f === 'supplier' || f === 'orderNo' ? '' : standardText(p.part, f).slice(0, MAX[f]));

export function createNumberingUi(ctx) {
  const { el } = ctx;
  const asm = () => ctx.asm;
  let open = null;    // { owner, pid, field, draft?, input } the cell being typed in
  let focus = null;   // { pid, field } the cell to give the keyboard back to after the panel is drawn again

  // ---------------------------------------------------------------- typing in the list
  /** Keep what the open box holds (unless `keep` is false), then open `next` ({ pid, field }) or none. */
  function move(next, keep = true, strict = false) {
    const was = open;
    if (keep && was && was.owner === asm() && was.draft !== undefined && isProp(was.field) && asm().parts[was.pid]) {   // 0.14 MW.553
      const part = asm().parts[was.pid].part, name = was.field.slice(2);
      try { checkPropValue(part, name, was.draft); } catch (e) {
        ctx.status(e.message);
        if (strict) { ctx.renderAll(); return; }   // Enter or Tab: the box stays open, the wrong value in it
        open = next ? { owner: asm(), pid: next.pid, field: next.field } : null; ctx.renderAll(); return;   // leaving it any other way: the part is left as it was
      }
      open = next ? { owner: asm(), pid: next.pid, field: next.field } : null;
      const cur = propField(part, name);
      const was0 = JSON.stringify([cur?.value, cur?.stale]);
      const probe = structuredClone(part); setPropValue(probe, name, was.draft);
      const q = propField(probe, name);
      if (JSON.stringify([q.value, q.stale]) === was0) { ctx.renderAll(); return; }
      ctx.commitAsm(t('mw553.undo', { name }), () => { setPropValue(asm().parts[was.pid].part, name, was.draft); });
      return;
    }
    open = next ? { owner: asm(), pid: next.pid, field: next.field } : null;
    const p = keep && was && was.owner === asm() && was.draft !== undefined ? asm().parts[was.pid] : null;
    if (p) {
      const value = readPartProps({ [was.field]: was.draft })[was.field] || '';
      if (value !== (p[was.field] || '')) {
        ctx.commitAsm(label(was.field), () => { const x = asm().parts[was.pid]; if (value) x[was.field] = value; else delete x[was.field]; });
        return;   // commitAsm draws the panel again
      }
    }
    ctx.renderAll();
  }
  function close(keep, strict = false) { if (!open) return; focus = { pid: open.pid, field: open.field }; move(null, keep, strict); }
  function step(pids, back) {
    const cells = pids.flatMap((pid) => [...FIELDS, ...(ctx.bomPropCols?.() || []).filter((c) => propField(asm().parts[pid]?.part, c)).map((c) => 'p:' + c)].map((field) => ({ pid, field })));
    const i = cells.findIndex((c) => c.pid === open.pid && c.field === open.field);
    const next = cells[i + (back ? -1 : 1)];
    if (next) move(next, true, true); else close(true, true);
  }

  const kindBox = (row, field, p, rows) => {   // 0.14 MW.553: the control that fits the property's kind
    const f = propField(p.part, field.slice(2));
    const aria = t('pnum.cell', { col: label(field), name: row.name });
    const now = f.kind === 'yesno' ? (f.value ? 'yes' : 'no') : String(f.value);
    const shown = open.draft ?? now;
    let input;
    if (f.kind === 'yesno' || f.kind === 'pick') {
      const opts = f.kind === 'yesno' ? [['yes', t('pprops.yes')], ['no', t('pprops.no')]] : [['', ' '], ...[...f.choices, ...(f.stale && !f.choices.includes(f.value) ? [f.value] : [])].map((c) => [c, c])];
      input = el('select', { className: 'pc-input pc-bom-input', 'aria-label': aria, 'data-bom-input': field, 'data-prop-kind': f.kind }, ...opts.map(([v, w]) => el('option', { value: v, ...(v === shown ? { selected: '' } : {}) }, w)));
      input.value = shown;
      input.addEventListener('change', () => { if (open?.input !== input) return; open.draft = input.value; close(true, true); });
    } else {
      input = el('input', { type: f.kind === 'date' ? 'date' : 'text', className: 'pc-input pc-bom-input', value: shown, maxLength: 200, 'aria-label': aria, 'data-bom-input': field, 'data-prop-kind': f.kind, ...(f.kind === 'number' ? { inputmode: 'decimal' } : {}) });
      input.addEventListener('input', () => { if (open?.input === input) open.draft = input.value; });
    }
    open.input = input;
    input.addEventListener('keydown', (e) => {
      if (e.isComposing || !['Enter', 'Tab', 'Escape'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      if (open?.input !== input) return;
      if (open.draft === undefined) open.draft = input.value;
      if (e.key === 'Tab') step(rows.map((r) => r.pid), e.shiftKey);
      else close(e.key === 'Enter', true);
    });
    input.addEventListener('blur', () => setTimeout(() => { if (open?.input === input && input.ownerDocument.activeElement !== input) move(null); }, 0));
    queueMicrotask(() => { if (open?.input === input && input.isConnected) { input.focus({ preventScroll: true }); if (open.draft === undefined && input.select) input.select(); queueMicrotask(() => input.scrollIntoView({ block: 'nearest', inline: 'nearest' })); } });
    return input;
  };

  function box(row, field, p, rows) {
    if (isProp(field)) return kindBox(row, field, p, rows);
    const input = el('input', { type: 'text', className: 'pc-input pc-bom-input', value: open.draft ?? p[field] ?? '', placeholder: fallback(p, field), maxLength: MAX[field], 'aria-label': t('pnum.cell', { col: label(field), name: row.name }), 'data-bom-input': field });
    open.input = input;
    input.addEventListener('input', () => { if (open?.input === input) open.draft = input.value; });
    input.addEventListener('keydown', (e) => {
      if (e.isComposing || !['Enter', 'Tab', 'Escape'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      if (open?.input !== input) return;
      if (e.key === 'Tab') step(rows.map((r) => r.pid), e.shiftKey);
      else close(e.key === 'Enter', true);
    });
    // leaving the box any other way keeps what was typed; a box replaced by a fresh drawing of the panel is not "left"
    input.addEventListener('blur', () => setTimeout(() => { if (open?.input === input && input.ownerDocument.activeElement !== input) move(null); }, 0));
    queueMicrotask(() => { if (open?.input === input && input.isConnected) { input.focus({ preventScroll: true }); if (open.draft === undefined) input.select(); queueMicrotask(() => input.scrollIntoView({ block: 'nearest', inline: 'nearest' })); } });   // a narrow panel: show the box
    return input;
  }

  /** The content of one editable cell of `row` (bom.js bomRows). `rows` = the rows listed, for Tab. */
  function cell(row, field, rows) {
    if (open && (open.owner !== asm() || !asm().parts[open.pid])) open = null;
    const p = asm().parts[row.pid];
    if (isProp(field) && !propField(p.part, field.slice(2))) return [];   // this part has no such property: nothing to type
    if (open && open.pid === row.pid && open.field === field) return [box(row, field, p, rows)];
    const text = isProp(field) ? propCell(row, field.slice(2)) : row[field] || '';
    const off = field === 'number' && !p.number && text && codeStatus(p.part) === 'mismatch';   // 0.14 MW.454: the number is the part's code, which it no longer matches
    const b = el('button', { type: 'button', className: 'pc-bom-cell' + (!isProp(field) && text && !p[field] ? ' is-from-part' : '') + (off ? ' is-code-off' : ''), 'aria-label': t('pnum.cell', { col: label(field), name: row.name }) + (text ? ': ' + text : '') + (off ? '. ' + t('mw454.off') : ''), 'data-bom-cell': field, ...(off ? { 'data-code-off': '', title: text + ': ' + t('mw454.off') } : text.length > 24 ? { title: text } : {}) }, text || ' ');
    const go = () => move({ pid: row.pid, field });
    b.addEventListener('mousedown', (e) => { if (e.button === 0) { e.preventDefault(); go(); } });   // before the open box's blur redraws the list
    b.addEventListener('click', go);   // Enter or Space on the keyboard
    // the panel can be drawn twice in one edit: the button that is still on the page takes the keyboard
    if (focus && focus.pid === row.pid && focus.field === field) { const want = focus; queueMicrotask(() => { if (focus === want && b.isConnected) { focus = null; b.focus({ preventScroll: true }); } }); }
    return [b];
  }

  // ---------------------------------------------------------------- the scheme
  async function openScheme() {
    const had = asm().numbering;
    const s = { ...NUMBERING_DEFAULTS(), ...(had || {}) };
    const text = (id, value, max) => el('input', { type: 'text', className: 'pc-input', id, value, maxLength: max });
    const whole = (id, value, min, max) => el('input', { type: 'number', className: 'pc-input', id, value: String(value), min: String(min), step: '1', ...(max ? { max: String(max) } : {}) });
    const prefix = text('pc-num-prefix', s.prefix, MAX_AFFIX), digits = whole('pc-num-digits', s.digits, 1, MAX_DIGITS), next = whole('pc-num-next', s.next, 0), suffix = text('pc-num-suffix', s.suffix, MAX_AFFIX);
    const auto = ctx.check(t('pnum.auto'), s.auto, () => {});
    const example = el('output', { 'data-num-example': '' });
    const read = () => {
      const d = Math.trunc(Number(digits.value)), n = Math.trunc(Number(next.value));
      return readNumbering({ prefix: prefix.value, digits: Math.min(MAX_DIGITS, Math.max(1, d || 1)), next: n >= 0 ? n : 1, suffix: suffix.value, auto: auto.querySelector('input').checked });
    };
    const show = () => { const x = read(); example.textContent = peekNumber(asm(), x) ?? t('pnum.too_long', { max: MAX_NUMBER }); };
    for (const i of [prefix, digits, next, suffix]) i.addEventListener('input', show);
    show();
    const body = el('div', { className: 'pc-props', 'data-num-scheme': '' },
      ...ctx.field(t('pnum.prefix'), prefix), ...ctx.field(t('pnum.digits'), digits), ...ctx.field(t('pnum.next'), next), ...ctx.field(t('pnum.suffix'), suffix),
      el('span', { className: 'k' }, t('pnum.example')), example, auto,
      el('p', { className: 'span pc-note' }, t('pnum.auto_note')));
    const key = await ctx.ask({ title: t('pnum.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ...(had ? [['remove', t('pnum.remove'), 'pc-btn btn-line btn-danger btn-xs-cc']] : []), ['save', t('pnum.save'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (key === 'remove' && asm().numbering) { ctx.commitAsm(t('pnum.undo.scheme'), () => { delete asm().numbering; }); ctx.status(t('pnum.removed')); return; }
    if (key !== 'save') return;
    const out = read();
    if (formatNumber(out, out.next).length > MAX_NUMBER) { ctx.status(t('pnum.too_long', { max: MAX_NUMBER })); return; }
    if (JSON.stringify(out) === JSON.stringify(asm().numbering)) return;
    ctx.commitAsm(t('pnum.undo.scheme'), () => { asm().numbering = out; });
    ctx.status(t('pnum.saved', { example: peekNumber(asm()) ?? formatNumber(out, out.next) }));
  }

  async function giveAll() {
    if (!asm().numbering) { await openScheme(); if (!asm().numbering) return; }
    const pids = bomRows(asm(), ctx.builds).map((r) => r.pid);
    const todo = unnumbered(asm(), pids);
    if (!todo.length) { ctx.status(t('pnum.none_needed')); return; }
    if (peekNumber(asm()) === null) { ctx.status(t('pnum.too_long', { max: MAX_NUMBER })); return; }
    const given = ctx.commitAsm(t('pnum.give'), () => giveNumbers(asm(), todo));
    const left = todo.length - given.length;
    ctx.status(t('pnum.given', { n: given.length, first: given[0].number, last: given[given.length - 1].number }) + (left ? ' ' + t('pnum.left', { n: left, max: MAX_NUMBER }) : ''));
  }

  const actions = () => [
    ctx.btn(t('pnum.open'), openScheme, 'pc-btn btn-line btn-xs-cc', { 'data-num-open': '' }),
    ctx.btn(t('pnum.give'), giveAll, 'pc-btn btn-line btn-xs-cc', { 'data-num-give': '' }),
  ];

  return { actions, cell, reset: () => { open = null; focus = null; } };
}
