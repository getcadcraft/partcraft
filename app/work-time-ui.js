/* SPDX-License-Identifier: Apache-2.0 */
/** work-time-ui.js — MW.1760: the clock in the page, and the "This visit" and "Total" rows of the Properties panel. */
import { t } from './i18n.js';
import { createWorkClock, hoursMinutes } from './work-time.js';

const words = (ms) => t('mw1760.time.value', hoursMinutes(ms));

/** { on() → the setting, doc() → the shown document or null, ask, cleared(doc) → the panel and the changed mark follow } */
export function mountWorkTime({ on, doc, ask, cleared }) {
  const clock = createWorkClock({ now: () => performance.now(), doc, on, visible: () => document.visibilityState === 'visible' });
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel']) window.addEventListener(type, () => clock.activity(), { capture: true, passive: true });
  const shown = new Map();   // the rows on the page: element → () → words
  setInterval(() => {
    clock.tick();
    for (const [node, read] of shown) { if (!node.isConnected) { shown.delete(node); continue; } const s = read(); if (node.textContent !== s) node.textContent = s; }
  }, 1000);
  const live = (el, read, data) => { const n = el('span', { dataset: data }, read()); shown.set(n, read); return n; };

  /** → [label, control, …] for a property grid; nothing when the setting is off. */
  clock.rows = ({ el, field, doc: d }) => {
    if (!on()) return [];
    const clearBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', dataset: { workClear: '' } }, t('mw1760.time.clear'));
    clearBtn.addEventListener('click', async () => {
      const ch = await ask({ title: t('mw1760.time.clear'), text: t('mw1760.time.clear_ask'), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['clear', t('mw1760.time.clear'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (ch !== 'clear') return;
      clock.clear(d);
      cleared(d);
    });
    return [
      ...field(t('mw1760.time.visit'), live(el, () => words(clock.visitMs(d)), { workVisit: '' })),
      ...field(t('mw1760.time.total'), el('span', { className: 'pc-mat-row' }, live(el, () => words(clock.totalMs(d)), { workTotal: '' }), ' ', clearBtn)),
    ];
  };
  return clock;
}
