/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fcstd-ui.js — Open an .FCStd file (0.12 ORS4.5): reads it (fcstd-part.js), shows what comes and what does not, and
 * opens the result as a new, unsaved part. Loaded on first use (files-ui.js openFile).
 *
 *   openFcstdFile({ ST, ui, status, ask, ready, openText, download }, file)
 *   reportRows(report) → { bodies: [text], sketches: [text], left: [text], notes: [text] }   (also the saved text report)
 */
import * as P from './part.js';
import { reportFromLists } from './open-report.js';
import { el } from './ui-util.js';
import { carded, isStopped } from './open-read.js';   // 0.16: Stop while the file opens
import { busy as card } from './app-busy.js';
import { orStopped, painted } from './open-stop.js';
import { t } from './i18n.js';
import { planImport } from './fcstd-part.js';

const MAX_LINES = 60;

const say = (why) => {
  if (!why) return '';
  const vars = { ...(why.vars || {}) };
  if (vars.why) vars.why = say(vars.why);
  return t(why.key, vars);
};

export function reportRows(report) {
  const bodies = report.bodies.map((b) => {
    if (b.how === 'history') return t('ccfc.row.history', { name: b.name, n: report.history.steps.length, steps: report.history.steps.map((s) => s.name).join(', '), off: report.history.off.toFixed(3) });
    if (b.how === 'shape') return t('ccfc.row.shape', { name: b.name, n: b.triangles, why: say(b.why) });
    return t('ccfc.row.none', { name: b.name });
  });
  const s = report.sketches;
  const sketches = [t('ccfc.row.sketches', { brought: s.brought, found: s.found })];
  if (s.found) sketches.push(t('ccfc.row.relations', { kept: s.relations, left: s.relationsLeft }));
  if (s.curvesLeft) sketches.push(t('ccfc.row.curves_left', { n: s.curvesLeft }));
  if (s.external) sketches.push(t('ccfc.row.external', { n: s.external }));
  if (s.reference) sketches.push(t('ccfc.row.reference', { n: s.reference }));
  const left = report.left.map((l) => t('ccfc.row.left', { name: l.name, why: say(l.why) }));
  const notes = report.notes.map(say);
  notes.push(t('ccfc.note.always'));
  return { bodies, sketches, left, notes };
}

const SECTIONS = [['bodies', 'ccfc.ui.bodies'], ['sketches', 'ccfc.ui.sketches'], ['left', 'ccfc.ui.left'], ['notes', 'ccfc.ui.notes']];

const reportText = (name, rows) => [t('ccfc.ui.title', { name }), '', ...SECTIONS.flatMap(([k, h]) => (rows[k].length ? [t(h), ...rows[k].map((x) => '- ' + x), ''] : []))].join('\n');

/** The Open report of an opened .FCStd (MW.391; the command line prints it too, MW.950). */
export function fcstdOpenReport(file, report, rows = reportRows(report)) {
  const built = report.bodies.filter((b) => b.how === 'shape' || b.how === 'history');
  const sk = report.sketches, short = sk.curvesLeft || sk.relationsLeft || sk.brought < sk.found;
  return reportFromLists({ format: 'FCStd', name: file.name, size: file.size || 0, unit: 'mm' }, {
    counts: { bodies: built.length, sketches: sk.brought },
    warnings: [...report.bodies.map((b, i) => (b.how === 'shape' || b.how === 'history' ? null : rows.bodies[i])).filter(Boolean), ...rows.left, ...(short ? rows.sketches : [])],
    notes: [...report.bodies.map((b, i) => (b.how === 'shape' || b.how === 'history' ? rows.bodies[i] : null)).filter(Boolean), ...(short ? [] : rows.sketches), ...rows.notes], closed: built.length });
}

export async function openFcstdFile({ ST, ui, status, ask, ready, openText, download }, file) {
  const refuse = async (err) => {
    if (ST.engineOpen && await ST.engineOpen(file, { fallback: true })) return;   // 0.14 CVT.1: what this reader refuses, the conversion engine tries
    const why = err && err.code ? t(err.code, err.vars) : String(err && err.message ? err.message : err);
    status(t('ccfc.ui.cannot', { name: file.name, why }), true);
    await ST.refuseOpen?.(file);   // Owner 2026-11-28: a file this app could not open leaves Recent files (host.recent.refused)
    await ask({ log: 'error', title: t('app.file.cannot_open', { name: file.name }), text: why, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  };
  const base = file.name.replace(/\.fcstd$/i, '').replace(/[\u0000-\u001f]/g, '').slice(0, 120);
  let history = true;
  let doc;
  try {
  for (;;) {
    let plan;
    try {
      await ready;
      if (!ST.M) throw new Error(t('ccfc.err.no_kernel'));
      const planned = (d, job) => planImport(d, { M: ST.M, name: base, history, progress: (what) => { job.stage(t('ccfc.ui.working', { what })); return painted(); } });
      if (!doc) {   // 0.16: read off the page under the card; Stop drops the read, and the planning that needs the kernel
        const r = await carded(t, file, 'fcstd', {}, { after: (out, job) => planned(out.doc, job) });
        doc = r.out.doc; plan = r.after;
      } else plan = await card({ title: t('app.open.h', { name: file.name }) }, (job) => orStopped(job, planned(doc, job)));
    } catch (err) { if (isStopped(err)) { status(t('app.open.stopped', { name: file.name }), true); return; } await refuse(err); return; }
    const { part, report } = plan;
    const rows = reportRows(report);
    const section = ([key, heading]) => {
      if (!rows[key].length) return null;
      const shown = rows[key].slice(0, MAX_LINES);
      if (rows[key].length > MAX_LINES) shown.push(t('ccfc.ui.more', { n: rows[key].length - MAX_LINES }));
      return el('section', { dataset: { fcstd: key } }, el('h3', { className: 'pc-h' }, t(heading)), el('ul', {}, ...shown.map((x) => el('li', {}, x))));
    };
    // i18n-ignore: download file name
    const save = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { fcstdSave: '' }, onclick: () => download(reportText(file.name, rows), base + ' - import report.txt', 'text/plain') }, el('i', { className: 'bi bi-download', 'aria-hidden': 'true' }), ' ', t('ccfc.ui.save_report'));
    const body = el('div', { className: 'pc-mesh', dataset: { fcstdReport: report.history ? 'history' : 'shapes' } },
      el('p', {}, t(report.history ? 'ccfc.ui.lead_history' : 'ccfc.ui.lead_shapes')),
      ...SECTIONS.map(section), el('p', {}, save));
    const buttons = [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']];
    if (report.history) buttons.push(['shapes', t('ccfc.ui.shapes_only'), 'pc-btn btn-line btn-xs-cc']);
    buttons.push(['open', t('ccfc.ui.open'), 'pc-btn btn-plot btn-xs-cc is-primary']);
    const choice = await ask({ title: t('ccfc.ui.title', { name: file.name }), body, buttons, wide: true });
    if (choice === 'shapes') { history = false; continue; }
    if (choice !== 'open') return;
    const was = ST.part;
    await openText(P.toJSON(part), part.name);
    if (ST.part === was) return;   // refused, in words: the part in front is as it was
    ST.dirty = true;   // a new part, not yet a file of its own
    status(t(report.history ? 'ccfc.ui.opened_history' : 'ccfc.ui.opened_shapes', { name: file.name, n: ST.part.features.length }), true);
    {   // 0.15 MW.391: the same facts as one Open report, kept with the part
      const r = fcstdOpenReport(file, report, rows);
      await (await import('./open-report-ui.js')).keepOpenReport({ ST, ask, download, status }, r);
    }
    return;
  }
  } finally { doc?.dispose?.(); }
}
