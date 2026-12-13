/* SPDX-License-Identifier: Apache-2.0 */
/**
 * flat-parts-ui.js — 0.14 MW.343: Export › Flat parts as DXF… (the window; the work is in flat-parts-dxf.js).
 *
 *   openFlatParts(ctx, { baseName, entries }) → Promise<{ done: true, file } | null>
 *       ctx = { el, ask, status, download }; entries = [{ name, count, build, material? }] (a part: one entry; an assembly: one per different part)
 *   entriesOf(asm, builds)  the entries of an assembly (equal parts once, with their count)
 */
import { t } from './i18n.js';
import { flatPartsZip, flatPartsPlan } from './flat-parts-dxf.js';
import { printParts } from './asm-print-plate.js';

const safe = (s) => String(s || 'parts').replace(/[^\p{L}\p{N}._ -]+/gu, '_').trim().slice(0, 80) || 'parts';
const f2 = (v) => String(Math.round(v * 100) / 100);

export function entriesOf(asm, builds) {
  return printParts(asm, { buildPart: (pid) => builds.get(pid) || null }).filter((e) => e.mesh).map((e) => ({ key: e.key, name: e.name, count: e.count, build: e.mesh, material: asm.parts[e.key]?.part?.material?.name || '' }));
}

let kept = { units: 'mm', relief: false, dia: 6 };

export async function openFlatParts(ctx, { baseName, entries }) {
  const { el } = ctx;
  if (!entries.length) { ctx.status(t('mw343.nothing')); return null; }
  let { units, relief, dia } = kept;
  const sel = el('select', { className: 'pc-select', dataset: { fpUnits: '' } }, ...[['mm', t('mw343.units.mm')], ['in', t('mw343.units.in')]].map(([v, l]) => el('option', { value: v, selected: v === units }, l)));
  const box = el('input', { type: 'checkbox', checked: relief, dataset: { fpRelief: '' } });
  const num = el('input', { type: 'number', className: 'pc-input', value: String(dia), step: 'any', min: '0.1', inputMode: 'decimal', dataset: { fpDia: '' } });
  const list = el('div', { dataset: { fpList: '' } }), summary = el('p', { className: 'pc-note', role: 'status', dataset: { fpSummary: '' } });
  const unitName = () => (units === 'in' ? 'in' : 'mm');
  let plan = null;
  const opts = () => ({ units, relief: relief && dia > 0 ? (units === 'in' ? dia * 25.4 : dia) : 0 });   // the cutter is typed in the unit chosen
  function render() {
    num.disabled = !relief;
    plan = flatPartsPlan(entries, opts());
    const rows = plan.parts.map((p) => el('tr', { dataset: { fpPart: p.name, fpQty: String(p.count) } },
      el('td', {}, p.name), el('td', {}, f2(p.r.thickness) + ' ' + unitName()), el('td', {}, String(p.count)), el('td', {}, f2(p.r.w) + ' × ' + f2(p.r.h) + ' ' + unitName()),
      el('td', {}, p.r.files.length > 1 ? t('mw343.two_faces') : '')));
    const out = [];
    if (rows.length) out.push(el('table', { className: 'pc-table' }, el('thead', {}, el('tr', {}, ...['mw343.col.name', 'mw343.col.thickness', 'mw343.col.qty', 'mw343.col.size', 'mw343.col.note'].map((k) => el('th', {}, t(k))))), el('tbody', {}, ...rows)));
    if (plan.left.length) out.push(el('div', { dataset: { fpLeft: String(plan.left.length) } }, el('p', { className: 'pc-note' }, t('mw343.left')), el('ul', {}, ...plan.left.map((x) => el('li', { dataset: { fpLeftName: x.name } }, t('mw343.left.item', { name: x.name, why: t('mw343.why.' + x.why) }))))));
    list.replaceChildren(...out);
    const reliefs = relief ? ' ' + t('mw343.relief_count', { n: plan.reliefs.made, skipped: plan.reliefs.skipped }) : '';
    summary.textContent = plan.parts.length ? t('mw343.summary', { parts: plan.parts.length, copies: plan.parts.reduce((s, p) => s + p.count, 0) }) + reliefs : t('mw343.none_flat');
    summary.dataset.fpReliefMade = String(plan.reliefs.made);
    const dl = body.closest('dialog')?.querySelector('button[data-key="download"]');
    if (dl) dl.disabled = !plan.parts.length;
  }
  const body = el('div', { className: 'pc-form', dataset: { fpWindow: String(entries.length) } },
    el('p', { className: 'pc-note' }, t('mw343.intro')),
    el('label', { className: 'pc-field' }, el('span', {}, t('mw343.units')), sel),
    el('label', { className: 'pc-field' }, box, el('span', {}, t('mw343.relief'))),
    el('label', { className: 'pc-field' }, el('span', {}, t('mw343.relief.dia')), num),
    el('p', { className: 'pc-note' }, t('mw343.relief.note')),
    list, summary);
  sel.addEventListener('change', () => { units = sel.value; render(); });
  box.addEventListener('change', () => { relief = box.checked; render(); });
  num.addEventListener('change', () => { const v = Number(num.value); if (Number.isFinite(v) && v > 0 && v < 1000) dia = v; num.value = String(dia); render(); });
  render();
  const answer = ctx.ask({ title: t('mw343.title'), body, wide: true, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['download', t('mw343.download'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  queueMicrotask(() => { const dl = body.closest('dialog')?.querySelector('button[data-key="download"]'); if (dl) dl.disabled = !plan.parts.length; });
  const key = await answer;
  kept = { units, relief, dia };
  if (key !== 'download') return null;
  const r = flatPartsZip(entries, opts());
  if (!r.zip) { ctx.status(t('mw343.none_flat')); return null; }
  const file = safe(baseName) + ' - flat parts.zip';   // i18n-ignore: download file name
  ctx.download(r.zip, file, 'application/zip');
  ctx.status(t('mw343.done', { file, parts: r.parts.length, left: r.left.length }) + (relief ? ' ' + t('mw343.relief_count', { n: r.reliefs.made, skipped: r.reliefs.skipped }) : ''));
  return { done: true, file };
}
