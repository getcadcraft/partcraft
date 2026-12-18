/* SPDX-License-Identifier: Apache-2.0 */
/**
 * open-report-ui.js — the Open report window (MW.391).
 *   showOpenReport({ ask, el, download, view, status, f3 }, report)   counts on top, the items (a click on one with a place marks it
 *       on the part), Save as text, Save as JSON; resolves when the window is closed
 *   markPlace({ view }, where, size)                                  a cross at the place in the view (null clears it)
 *   needsWindow(report)                                               true when there is at least one warning or error
 *   keepOpenReport({ ST, ask, download, status }, report)             after a reader made or changed the part: keeps the report with it,
 *       adds what did not build and the size of the result, and shows the window when there is a warning
 * Text from a file is escaped by the module (open-report.js) and set with textContent here.
 */
import * as THREE from 'three';
import { t } from './i18n.js';
import { reportText, reportJson, hasProblems, markerSegments, countText, addItem, levelText } from './open-report.js';
import { el as makeEl } from './ui-util.js';

const OVERLAY = 'openreport';
export const needsWindow = (r) => { const p = hasProblems(r); return p.errors + p.warnings > 0; };

export function markPlace({ view }, where, size = 1) {
  if (!view || !view.setOverlay) return;
  if (!where) { view.setOverlay(OVERLAY, null); return; }
  const pts = [];
  for (const s of markerSegments(where, size)) pts.push(new THREE.Vector3(s[0], s[1], s[2]), new THREE.Vector3(s[3], s[4], s[5]));
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xff3a1f, depthTest: false, transparent: true }));
  lines.renderOrder = 20;
  view.setOverlay(OVERLAY, lines);
}

export async function showOpenReport(ctx, r) {
  const { ask, el, download, view, status } = ctx;
  const p = hasProblems(r);
  const size = view && view.size ? view.size * 0.03 : 1;
  const counts = Object.entries(r.counts);
  const body = el('div', { className: 'pc-open-report', dataset: { openReport: '' } },
    el('p', { dataset: { orHead: '' } }, t('openreport.head', { format: r.format, version: r.version ? ' ' + r.version : '', name: r.name })),
    r.level ? el('p', { dataset: { orLevelLine: r.level } }, levelText(r, t)) : null,
    el('p', { dataset: { orCounts: '' } }, counts.length ? counts.map(countText).join(', ') : t('openreport.nocounts')),
    el('p', { dataset: { orCheck: '' } }, r.check.none ? t('openreport.check.none') : t('openreport.check', { closed: r.check.closed, open: r.check.open, edges: r.check.openEdges, flipped: r.check.flipped })),
    el('p', { dataset: { orTotals: '' } }, t('openreport.totals', { errors: p.errors, warnings: p.warnings })),
    el('ul', { dataset: { orItems: '' } }, ...(r.items.length ? r.items : [{ level: 'note', text: t('openreport.nothing'), code: '' }]).map((i) => {
      const label = `${t('openreport.level.' + i.level)}: ${i.text}`;
      if (!i.where) return el('li', { dataset: { orLevel: i.level } }, label);
      const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { orShow: '' }, title: t('openreport.show') }, label);
      b.addEventListener('click', () => { markPlace(ctx, i.where, size); status?.(t('openreport.marked'), true); });
      return el('li', { dataset: { orLevel: i.level } }, b);
    })));
  const base = (r.name || 'part').replace(/\.[^.]*$/, '').replace(/[^\w.-]+/g, '_').slice(0, 80) || 'part';
  for (;;) {
    const pick = await ask({ title: t('openreport.title'), body, buttons: [['text', t('openreport.save_text'), 'pc-btn btn-line btn-xs-cc'], ['json', t('openreport.save_json'), 'pc-btn btn-line btn-xs-cc'], ['cancel', t('app.btn.close'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (pick === 'text') download(reportText(r), base + '-open-report.txt', 'text/plain');
    else if (pick === 'json') download(reportJson(r), base + '-open-report.json', 'application/json');
    else return;
  }
}

/** For the readers that build the part themselves (designs, drawings, boards). An assembly keeps no report. */
export async function keepOpenReport({ ST, ask, download, status }, r) {
  if (!ST.part || ST.mode === 'assembly') return;
  for (const f of ST.part.features || []) {
    const got = ST.regen?.results?.get(f.id);
    if (got?.status === 'error') addItem(r, 'error', 'check.failed', t('app.feature.error', { name: f.name, error: got.message || '' }));
  }
  const P = r.check.none ? null : ST.regen?.mesh?.positions;
  if (P && P.length) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { if (P[i + k] < lo[k]) lo[k] = P[i + k]; if (P[i + k] > hi[k]) hi[k] = P[i + k]; }
    r.check.box = [hi[0] - lo[0], hi[2] - lo[2], hi[1] - lo[1]];   // the view is Y up, the part Z up
  }
  ST.part.openReport = r;
  ST.view?.setOverlay?.('openreport', null);
  if (needsWindow(r)) await showOpenReport({ ask, el: makeEl, download, view: ST.view, status }, r);
}
