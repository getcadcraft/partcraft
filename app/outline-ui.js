/* SPDX-License-Identifier: Apache-2.0 */
/**
 * outline-ui.js — 0.14 MW.231: the window "Outline for a laser": what to save (sketch, picked face, top view), SVG or DXF, and
 * stencil bridges. The geometry and the writers are in outline-svg.js.
 *   openOutlineDialog({ ask, el, status, download, name(), file(), sources: [{ id, label, note, tag, outline: () => outline }] })
 */
import * as O from './outline-svg.js';
import { dxfFlat } from './export.js';
import { t } from './i18n.js';

const last = { format: 'svg', bridges: false, count: 2, width: 1 };
const safe = (s) => String(s).replace(/[^\p{L}\p{N} _.-]+/gu, '_').trim() || 'part';

export async function openOutlineDialog(ctx) {
  const { el, sources } = ctx;
  if (!sources.length) { ctx.status(t('outline.nothing'), true); return null; }
  const row = (label, input) => el('label', { className: 'pc-field' }, el('span', {}, label), input);
  const sel = (opts, value) => el('select', { className: 'pc-select' }, ...opts.map(([v, l]) => el('option', { value: v, selected: v === value }, l)));
  const num = (value, min, max, step) => el('input', { type: 'number', className: 'pc-input', value: String(value), min: String(min), max: String(max), step, inputMode: 'decimal' });
  const what = sel(sources.map((s) => [s.id, s.label]), sources[0].id);
  const format = sel([['svg', 'SVG'], ['dxf', 'DXF']], last.format);   // i18n-ignore: format names
  const on = el('input', { type: 'checkbox', checked: last.bridges });
  const count = num(last.count, 1, 12, '1'), width = num(last.width, 0.1, 100, 'any');
  const note = el('p', { className: 'pc-note' });
  const info = el('p', { className: 'pc-note', role: 'status' });
  what.dataset.outline = 'what'; format.dataset.outline = 'format'; on.dataset.outline = 'bridges'; count.dataset.outline = 'count'; width.dataset.outline = 'width'; info.dataset.outline = 'info';

  const cache = new Map();
  const outlineOf = (id) => { if (!cache.has(id)) cache.set(id, Promise.resolve().then(sources.find((s) => s.id === id).outline)); return cache.get(id); };
  /** { paths, outlines, bridges } as chosen now; throws with words a person can act on. */
  const plan = async () => {
    let br = null;
    if (on.checked) {
      br = { count: Number(count.value), width: Number(width.value) };
      if (!(Number.isInteger(br.count) && br.count >= 1 && br.count <= 12 && br.width >= 0.1 && br.width <= 100)) throw new Error(t('outline.bad_bridges'));
    }
    const outline = await outlineOf(what.value);
    if (!outline.loops.length) throw new Error(t('outline.nothing'));
    try { return O.withBridges(outline, br); } catch (e) { if (e instanceof O.BridgeError) throw new Error(t('outline.too_wide', { w: String(e.width) })); throw e; }
  };
  let turn = 0;
  const refresh = async () => {
    const mine = ++turn;
    count.disabled = width.disabled = !on.checked;
    note.textContent = sources.find((s) => s.id === what.value).note;
    try {
      const p = await plan(), b = O.boundsOf(p.paths);
      if (mine === turn) info.textContent = t('outline.info', { w: (b.x1 - b.x0).toFixed(3), h: (b.y1 - b.y0).toFixed(3), n: p.outlines, m: p.bridges });
    } catch (e) { if (mine === turn) info.textContent = e.message; }
  };
  const body = el('div', { className: 'pc-form', dataset: { outlineForm: '1' } },
    row(t('outline.what'), what), note, row(t('outline.format'), format),
    el('label', { className: 'pc-check' }, on, t('outline.bridges')),
    el('div', { style: 'display:flex;gap:.75rem;flex-wrap:wrap' }, row(t('outline.count'), count), row(t('outline.width'), width)), info);
  for (const c of [what, format, on, count, width]) c.addEventListener('input', refresh);
  refresh();
  const key = await ctx.ask({ title: t('outline.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['save', t('outline.save'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (key !== 'save') return null;
  try {
    const p = await plan();
    Object.assign(last, { format: format.value, bridges: on.checked }, on.checked ? { count: Number(count.value), width: Number(width.value) } : {});
    const file = safe(ctx.file()) + ' - ' + safe(sources.find((s) => s.id === what.value).tag) + '.' + format.value;
    if (format.value === 'svg') ctx.download(O.svgText(p.paths, { title: ctx.name() }), file, 'image/svg+xml');
    else ctx.download(dxfFlat(O.dxfParts(p.paths)).text, file, 'image/vnd.dxf');
    ctx.status(t('outline.saved', { file, n: p.outlines, m: p.bridges }));
    return { file, ...p };
  } catch (e) { ctx.status(e.message, true); return null; }
}
