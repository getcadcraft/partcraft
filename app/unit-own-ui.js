/* SPDX-License-Identifier: Apache-2.0 */
/**
 * unit-own-ui.js (0.15 MW.620): two small dialogs of the part's units. A unit of one's own (name, mark, millimeters in one,
 * decimal places) and a sketch grid spacing of one's own (typed in the part's unit, with the minor squares per major line).
 * Both take the app's ask() dialog; nothing here changes the part (the caller does, as one undo step).
 *
 *   askOwnUnit(ask, { cur, places }) → { own: { name, mark, mm }, places } | null (cancel)
 *   askGrid(ask, { cur }) → { grid: { step, every } | null (automatic) } | null (cancel)
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import * as PU from './part-units.js';
import { readOwnUnit } from './drawing-units.js';
import { readGrid } from './sketch-grid.js';
import { readSize } from './typed-size.js';

const CANCEL = () => ['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'];
const row = (label, control) => el('label', { className: 'pc-section-row' }, el('span', { className: 'k' }, label), control);
const text = (value, key, max) => el('input', { type: 'text', className: 'pc-input', value, maxLength: max, autocomplete: 'off', dataset: { [key]: '' } });

export async function askOwnUnit(ask, { cur = null, places } = {}) {
  const name = text(cur?.name || '', 'ownName', 24), mark = text(cur?.mark || '', 'ownMark', 8), size = text(cur ? String(cur.mm) : '', 'ownMm', 40);
  size.dataset.comma = '';   // MW.1746
  const dp = el('select', { className: 'pc-select', dataset: { ownPlaces: '' } }, ...['', 0, 1, 2, 3, 4].map((n) => el('option', { value: String(n), selected: String(n) === (places === undefined ? '' : String(places)) }, n === '' ? t('pc.units.places.auto') : t('pc.units.places.n', { n }))));
  const why = el('p', { className: 'pc-note', role: 'alert' });
  const body = el('div', {}, el('p', { className: 'pc-note' }, t('pc.own.intro')), row(t('pc.own.name'), name), row(t('pc.own.mark'), mark), row(t('pc.own.mm'), size), row(t('pc.units.places'), dp), why);
  for (;;) {
    if (await ask({ title: t('pc.own.title'), body, buttons: [CANCEL(), ['ok', t('pc.own.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] }) !== 'ok') return null;
    const r = readSize(size.value, { kind: 'length' });   // millimeters, or a length with its unit: 4in
    const own = r.ok ? readOwnUnit({ name: name.value, mark: mark.value, mm: r.value }) : null;
    if (own) return { own, places: dp.value === '' ? undefined : Number(dp.value) };
    why.textContent = t('pc.own.bad');
  }
}

export async function askGrid(ask, { cur = null } = {}) {
  const u = PU.current();
  const step = text(cur ? PU.show(cur.step, 'length', u ? { ...u, places: undefined } : null) : '', 'gridSpacing', 40);
  const every = el('input', { type: 'number', className: 'pc-input', min: '1', max: '64', step: '1', value: String(cur?.every ?? 5), dataset: { gridEvery: '' } });
  step.dataset.comma = '';   // MW.1746
  const why = el('p', { className: 'pc-note', role: 'alert' });
  const mark = u?.unit === 'ftin' ? t('pc.units.ftin') : PU.markOf(u);
  const body = el('div', {}, el('p', { className: 'pc-note' }, t('pc.grid.intro', { unit: mark })), row(t('pc.grid.spacing'), step), row(t('pc.grid.every'), every), why);
  for (;;) {
    const key = await ask({ title: t('pc.grid.title'), body, buttons: [CANCEL(), ['auto', t('pc.grid.auto'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('pc.grid.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (key === 'auto') return { grid: null };
    if (key !== 'ok') return null;
    const r = PU.read(step.value, 'length');
    const g = r.ok ? readGrid({ step: r.value, every: Number(every.value) }) : null;
    if (g) return { grid: g };
    why.textContent = t('pc.grid.bad');
  }
}
