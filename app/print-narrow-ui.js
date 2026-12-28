/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-narrow-ui.js: Narrowest gap in Check for 3D printing (drawing-export-ui.js): slots and slits too narrow to print,
 * found by print-walls.js narrowGaps, blue on the model, listed narrowest first with Show. 0 turns it off.
 *
 *   narrowSection({ el, t, settings, part, closed, mesh, paint, showAt, loc, counted }) → { box, run(), count() }
 *     mesh()  → the welded printer mesh · paint(tris | null) · showAt(region) · counted() after the number changed
 */
import { narrowGaps } from './print-walls.js';

export const GAP_DEFAULT = 0.4;
const usable = (v) => Number.isFinite(v) && v >= 0 && v <= 10;

export function narrowSection({ el, t, settings, part, closed, mesh, paint, showAt, loc, counted }) {
  // the part's nozzle width when it has one, else what was typed last
  let now = usable(part?.nozzle) ? part.nozzle : usable(settings.gapMin) ? settings.gapMin : GAP_DEFAULT;
  let found = 0;
  const field = el('input', { type: 'number', className: 'field-cc', min: '0', max: '10', step: '0.1', value: String(now), dataset: { gapMin: '' } });
  const out = el('div', {});   // rebuilt on a change; the field stays put
  const box = el('div', { className: 'pc-print-gaps', dataset: { printGaps: '' } }, el('label', {}, t('app.print3d.gap.min') + ' ', field), out);
  const num = (v, p = 2) => v.toLocaleString(loc(), { maximumFractionDigits: p });
  const two = (v) => v.toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const run = () => {
    found = 0;
    if (!(now > 0) || !closed) { paint(null); out.replaceChildren(); return; }
    const r = narrowGaps(mesh(), { min: now });
    found = r.regions.length;
    paint(found ? r.thin : null);
    out.replaceChildren(...[
      el('p', { dataset: { gapsResult: String(found) } }, found ? t('app.print3d.gap.found', { n: found, min: num(now) }) : t('app.print3d.gap.fine', { min: num(now) })),
      found ? el('ul', { dataset: { gapsList: '' } }, ...r.regions.slice(0, 8).map((g) => {
        const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { gapsShow: '' } }, t('app.print3d.walls.show'));
        b.addEventListener('click', () => showAt(g));
        return el('li', {}, t('app.print3d.gap.item', { w: two(g.thinnest), x: num(g.at[0], 1), y: num(g.at[1], 1), z: num(g.at[2], 1) }), ' ', b);
      })) : null,
      found > 8 ? el('p', { className: 'pc-muted' }, t('app.print3d.gap.more', { n: found - 8 })) : null,
      r.decimated ? el('p', { className: 'pc-muted' }, t('app.print3d.gap.decimated', { n: r.rays, all: r.values.length })) : null,
      el('p', { className: 'pc-muted' }, t('app.print3d.gap.how')),
    ].filter(Boolean));
  };
  field.addEventListener('change', () => {
    const v = field.value.trim() === '' ? NaN : Number(field.value);
    if (!usable(v)) { field.value = String(now); return; }
    now = settings.gapMin = v;
    try { const s = JSON.parse(localStorage.getItem('partcraft.settings') || '{}'); s.gapMin = v; localStorage.setItem('partcraft.settings', JSON.stringify(s)); } catch { /* this visit keeps it */ }
    run(); counted();
  });
  return { box, run, count: () => found };
}
