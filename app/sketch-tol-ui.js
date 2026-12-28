/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-tol-ui.js (MW.1169): the tolerance of a sketch dimension, a small block under the box its value is typed in: Tolerance
 * (None, Plus and minus, Limits), the two boxes of the kind chosen, and Decimals. The value box stays as it was; nothing here is
 * needed to accept a dimension. Enter (here or in the value box) or leaving both accepts, Escape drops everything.
 */
import { el } from './ui-util.js';
import * as PU from './part-units.js';
import { tolFields } from './dim-figures.js';
import { t } from './i18n.js';

const KINDS = { pm: ['plus', 'minus'], lim: ['upper', 'lower'] };
const LABEL = { plus: 'ui.annot.dlg.plus', minus: 'ui.annot.dlg.minus', upper: 'ui.annot.dlg.upper', lower: 'ui.annot.dlg.lower' };

/**
 * c: the dimension. opts: { input (the value box, or null for a reference dimension), at: [left, top], stage (parent element),
 * done(apply) }. → { node, read() → { tol, dec } | { error }, say(text), close() }
 */
export function tolBlock(c, { input, at, stage, done }) {
  const doc = stage.ownerDocument, angle = c.type === 'angle';
  const show = (v) => (v === undefined ? '' : !angle && PU.current() ? PU.show(v, 'length') : String(+v.toFixed(6)));
  const kind = c.tol ? (c.tol.upper !== undefined || c.tol.lower !== undefined ? 'lim' : 'pm') : '';
  const select = (id, label, options, value) => {
    const s = el('select', { className: 'pc-input', id: 'pc-sktol-' + id, dataset: { skTol: id } }, ...options.map(([v, text]) => el('option', { value: v }, text)));
    s.value = value;
    return [s, el('label', { className: 'pc-sktol-row' }, el('span', {}, label), s)];
  };
  const [kindSel, kindRow] = select('kind', t('sketch.dim.tol.label'), [['', t('sketch.dim.tol.none')], ['pm', t('sketch.dim.tol.pm')], ['lim', t('sketch.dim.tol.limits')]], kind);
  const boxes = {}, rows = {};
  for (const k of [...KINDS.pm, ...KINDS.lim]) {
    boxes[k] = el('input', { type: 'text', className: 'pc-input', id: 'pc-sktol-' + k, inputMode: 'decimal', autocomplete: 'off', spellcheck: false, value: show(c.tol?.[k]), dataset: { skTol: k } });
    rows[k] = el('label', { className: 'pc-sktol-row' }, el('span', {}, t(LABEL[k])), boxes[k]);
  }
  const [decSel, decRow] = select('dec', t('ui.annot.dlg.dec'), [['', t('sketch.dim.tol.dec_auto')], ...[0, 1, 2, 3, 4].map((n) => [String(n), String(n)])], c.dec === undefined ? '' : String(c.dec));
  const why = el('p', { className: 'pc-sktol-why', role: 'alert', hidden: true, dataset: { skTolWhy: '' } });
  const node = el('div', { className: 'pc-sktol', role: 'group', 'aria-label': t('sketch.dim.tol.label'), dataset: { skTolBox: c.id } },
    kindRow, ...Object.values(rows), decRow, why);
  const shape = () => {
    for (const [k, fields] of Object.entries(KINDS)) for (const f of fields) rows[f].hidden = kindSel.value !== k;
    decRow.hidden = !kindSel.value && !decSel.value && !node.dataset.open;
  };
  const say = (text) => { why.textContent = text; why.hidden = !text; };
  // Decimals stands with the tolerance: shown once one is chosen (or set already), so None adds one line only
  kindSel.addEventListener('change', () => { if (kindSel.value) node.dataset.open = '1'; else delete node.dataset.open; say(''); shape(); place(); });
  node.addEventListener('input', () => say(''));
  shape();

  const place = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    const left = Math.max(4, Math.min(at[0], w - node.offsetWidth - 4));
    let top = at[1];
    if (top + node.offsetHeight > h - 4) top = Math.max(4, at[1] - node.offsetHeight - 34);   // no room below: above the value box
    node.style.left = left + 'px'; node.style.top = top + 'px';
  };
  stage.append(node);
  place();

  node.addEventListener('pointerdown', (e) => e.stopPropagation());
  node.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); done(true); } else if (e.key === 'Escape') { e.preventDefault(); done(false); }
  });
  node.addEventListener('mousedown', (e) => { if (!e.target.matches('input, select, option')) e.preventDefault(); });   // a press on the words keeps the focus
  let closed = false;
  node.addEventListener('focusout', (e) => { const to = e.relatedTarget; if (!closed && node.isConnected && to !== input && !node.contains(to)) done(true, true); });

  /** A typed size: sums, fractions and units as in the value box; an angle is plain degrees. */
  const num = (raw) => {
    const s = raw.trim();
    if (s === '') return undefined;
    const plus = s.startsWith('+') ? s.slice(1) : s;
    const r = PU.read(plus, angle ? 'angle' : 'length');
    return r.ok ? r.value : NaN;
  };
  const read = () => {
    const src = {};
    for (const k of KINDS[kindSel.value] || []) src[k] = num(boxes[k].value);
    if (decSel.value !== '') src.dec = Number(decSel.value);
    const r = tolFields(src);
    if (r.error) return { error: t(r.error) };
    const { dec, ...tol } = r.fields;
    return { tol: Object.keys(tol).length ? tol : undefined, dec };
  };

  return { node, read, say, contains: (x) => node.contains(x), close: () => { closed = true; node.remove(); }, focus: () => kindSel.focus() };
}

/** Put what read() gave on a dimension (None takes the fields away, so the file is as before). */
export function setTol(k, got) {
  if (got.tol) k.tol = got.tol; else delete k.tol;
  if (got.dec !== undefined) k.dec = got.dec; else delete k.dec;
}
export const sameTol = (c, got) => JSON.stringify([c.tol, c.dec]) === JSON.stringify([got.tol, got.dec]);
