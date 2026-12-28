/* SPDX-License-Identifier: Apache-2.0 */
/**
 * config-preview-ui.js — 0.16 ORS4.38: the Preview card under a configuration row in Parameters › Configurations.
 * UI module; the reading and its rules are config-preview.js (Node-tested). The card builds the configuration off to the side
 * and shows its picture, its size, its volume and its mass beside what the open part has now. Nothing is applied, nothing is an
 * undo step, nothing is saved: closing the card (or the part changing under it) throws the reading away.
 *
 *   previewCard({ el, part, row, regen, build, cache, say? }) → node   (the card; it fills itself when the build is done)
 *   previewKey(part, row)   what a reading is kept under in `cache` (a Map): the row's values and off list, the part's features and its material
 */
import * as CP from './config-preview.js';
import * as CB from './config-build-check.js';
import { rowPrint, noteTried } from './config-row-print.js';   // MW.1760
import * as PU from './part-units.js';
import { massText } from './drawing-mass.js';
import { t } from './i18n.js';

export const previewKey = (part, row) => CB.stampOf(part, row) + '|' + (part.material?.density ?? '') + '|' + JSON.stringify(part.sizeUnits || null);

const sizeWords = (s) => s.map((x) => PU.show(x)).join(' × ') + (PU.markOf() && PU.markOf() !== 'mm' ? ' ' + PU.markOf() : ' mm');
const volWords = (mm3) => (PU.isInches() ? (mm3 / 16387.064).toFixed(3) + ' in³' : mm3 >= 1e6 ? (mm3 / 1000).toFixed(0) + ' cm³' : mm3 >= 1000 ? (mm3 / 1000).toFixed(2) + ' cm³' : mm3.toFixed(0) + ' mm³');   // i18n-ignore: unit marks
const massWords = (g) => massText({ g }, { inch: PU.isInches() });

/** The picture of the preview: the saved SVG text drawn with the page's ink (not the file's fixed dark). */
function picture(svg, label) {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  if (!doc || doc.nodeName !== 'svg') return null;
  doc.removeAttribute('width');
  doc.setAttribute('role', 'img');
  doc.setAttribute('aria-label', label);
  doc.querySelectorAll('[stroke]').forEach((n) => n.setAttribute('stroke', 'currentColor'));
  doc.querySelector('title')?.remove();
  return document.importNode(doc, true);
}

export function previewCard({ el, part, row, regen, build, cache, onTried = null }) {
  const key = previewKey(part, row);
  const card = el('div', { className: 'pc-cprev', role: 'region', 'aria-live': 'polite', 'aria-label': t('cprev.region', { name: row.name }), dataset: { configPreview: row.name } });
  const draw = (r) => {
    card.replaceChildren();
    if (!r.ok) { card.append(el('p', { className: 'pc-perr', dataset: { previewFail: row.name } }, t('cprev.fails', { why: (r.feature ? r.feature + ': ' : '') + r.message }))); return; }
    const now = CP.readingOf(part, regen), then = { size: r.size, volume: r.volume, mass: r.mass };
    const rows = CP.differences(now, then);
    const words = { size: [sizeWords, 'cprev.size'], volume: [volWords, 'cprev.volume'], mass: [massWords, 'cprev.mass'] };
    const lines = rows.map((d) => {
      const [f, k] = words[d.key];
      const a = f(d.then), b = f(d.now);
      return el('li', { dataset: { previewLine: d.key, same: d.same ? '1' : '0' } }, el('span', { className: 'pc-cprev-k' }, t(k)), ' ', el('strong', {}, a), ' ', el('span', { className: 'pc-muted' }, d.same ? t('cprev.same') : t('cprev.now', { value: b })));
    });
    const pic = r.svg ? picture(r.svg, t('cprev.picture', { name: row.name })) : null;
    card.append(...[
      el('div', { className: 'pc-cprev-body' }, pic ? el('div', { className: 'pc-cprev-pic', dataset: { previewPicture: '' } }, pic) : null, el('ul', { className: 'pc-cprev-list' }, ...lines)),
      r.off.length ? el('p', { className: 'pc-muted', dataset: { previewOff: '' } }, t('cprev.off', { list: r.off.join(', ') })) : null,
      r.adjusted.length ? el('p', { className: 'pc-muted', dataset: { previewAdjusted: '' } }, r.adjusted.join(' ')) : null,
      el('p', { className: 'pc-muted' }, t('cprev.note'))].filter(Boolean));
  };
  if (cache.has(key)) { draw(cache.get(key)); return card; }
  card.append(el('p', { className: 'pc-muted', dataset: { previewBusy: row.name } }, t('cprev.building')));
  let print = null;
  try { print = rowPrint(part, row); } catch { /* the mark is a help */ }
  CP.previewRow(part, row, { build }).then((r) => { cache.set(key, r); if (print) { noteTried(part, row, r, print); onTried?.(); } if (card.isConnected) draw(r); }, (e) => { if (card.isConnected) draw({ ok: false, message: e?.message || String(e), feature: '' }); });
  return card;
}
