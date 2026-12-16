/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-color-ui.js (0.14 MW.178): the color row of what is selected on a drawing sheet, the sheet's starting colors and the
 * Print in black switch. The store is drawing-color.js.
 */
import * as C from './drawing-color.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';

export function mountDrawingColors({ ctx, commitDrawing, check, btn }) {
  /** The palette and a box for any other color; `now` = '#rrggbb', null (black) or undefined (they differ). */
  function palette(now, onPick) {
    const swatches = C.PALETTE.map(([name, hex]) => {
      const dot = el('span', { 'aria-hidden': 'true' });
      dot.style.cssText = 'display:inline-block;width:1em;height:1em;border-radius:50%;border:1px solid var(--ink-2);vertical-align:-.15em;background:' + (hex || '#000000');
      const b = btn('', () => onPick(hex), 'pc-btn btn-line btn-xs-cc', { title: t('draw.color.' + name), dataset: { color: name } });
      b.setAttribute('aria-label', t('draw.color.' + name));
      b.setAttribute('aria-pressed', String(now === hex));
      if (now === hex) b.style.cssText = 'outline:2px solid var(--ink);outline-offset:1px';
      b.append(dot);
      return b;
    });
    const own = el('input', { type: 'color', value: now || '#000000', dataset: { colorCustom: '1' } });
    own.setAttribute('aria-label', t('draw.color.custom'));
    own.addEventListener('change', () => onPick(C.readColor(own.value)));
    return el('div', { className: 'pc-actions' }, ...swatches, el('label', { className: 'pc-check' }, own, t('draw.color.custom')));
  }

  /** The color block for the selected things, or null when none of them can have one. */
  function selectionBlock(d, ids) {
    const mine = C.colorableIds(d, ids);
    if (!mine.length) return null;
    const all = mine.map((id) => C.colorOf(d, id));
    return el('div', { className: 'pc-block', dataset: { colorBlock: String(mine.length) } },
      el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('draw.color.head', { n: mine.length })),
      palette(all.every((c) => c === all[0]) ? all[0] : undefined, (hex) => commitDrawing(t('draw.color.undo'), (dd) => C.setColor(dd, mine, hex))));
  }

  /** The sheet panel: what newly placed things start with. */
  function defaultsBlock(d) {
    return el('div', { className: 'pc-block', dataset: { colorDefaults: '1' } },
      el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('draw.color.defaults')),
      ...C.COLOR_KINDS.map((k) => el('div', { dataset: { colorDefault: k } }, el('span', { className: 'pc-note' }, t('draw.color.kind.' + k)),
        palette(d.colors?.[k] || null, (hex) => commitDrawing(t('draw.color.undo_default'), (dd) => C.setDefaultColor(dd, k, hex))))),
      el('p', { className: 'pc-note' }, t('draw.color.defaults_note')));
  }

  /** MW.654: the model lines of every sheet, a color for each kind. */
  function linesBlock(d) {
    return el('div', { className: 'pc-block', dataset: { lineColors: '1' } },
      el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('draw.color.lines')),
      ...C.LINE_KINDS.map((k) => el('div', { dataset: { lineKind: k } }, el('span', { className: 'pc-note' }, t('draw.color.line.' + k)),
        palette(d.lineColors?.[k] || null, (hex) => commitDrawing(t('draw.color.undo_lines'), (dd) => C.setLineColor(dd, k, hex))))),
      el('p', { className: 'pc-note' }, t('draw.color.lines_note')));
  }

  function blackSwitch() {
    const c = check(t('draw.color.black_print'), !!ctx.drawingState?.black, (v) => { ctx.drawingState.black = v; });
    c.dataset.printBlack = '1';
    return el('div', { className: 'pc-block' }, c, el('p', { className: 'pc-note' }, t('draw.color.black_note')));
  }

  return { selectionBlock, defaultsBlock, linesBlock, blackSwitch };
}
