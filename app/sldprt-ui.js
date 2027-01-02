/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sldprt-ui.js — Open a .sldprt or .sldasm file (0.12 ORS4.17): reads it (sldprt-part.js), shows what comes and what does
 * not, and opens the result as a new, unsaved part or assembly. For an assembly the dialog asks for the part files it
 * names. Loaded on first use (files-ui.js openFile).
 *
 *   openSwFile({ ST, ui, status, ask, ready, openText, download, fileHost }, file)
 *   reportRows(report) → { bodies, parts, missing, features, left, notes }: [text]   (also the saved text report)
 */
import * as P from './part.js';
import { reportFromLists } from './open-report.js';
import * as A from './assembly.js';
import { el } from './ui-util.js';
import { carded, isStopped } from './open-read.js';   // 0.16: Stop while the file opens
import { busy as card } from './app-busy.js';
import { orStopped, painted } from './open-stop.js';
import { t } from './i18n.js';
import { planPart, planAssembly, stem } from './sldprt-part.js';

const MAX_LINES = 80;
export const MAX_FILE = 400 * 1024 * 1024;

/** An error or a note in the person's language. */
const say = (why) => {
  if (!why) return '';
  const vars = { ...(why.vars || {}) };
  if (vars.why !== undefined) vars.why = vars.why ? say(vars.why) : '';
  return t(why.key, vars);
};
export const errorText = (err) => {
  if (!err?.code) return String(err?.message || err);
  const vars = { ...(err.params || err.vars || {}) };
  if (vars.why !== undefined) vars.why = vars.why ? say(vars.why) : '';
  // the details of a read that stopped in the geometry data are for a bug report, not for the sentence
  return t(String(err.code).startsWith('ccsw.err.xt_') ? 'ccsw.err.geometry_data' : err.code, vars);
};

export function reportRows(report) {
  const f = report.file;
  const about = [t(f.saved ? 'ccsw.row.about' : 'ccsw.row.about_undated', { format: f.format ?? '?', saved: f.saved || '' })];
  if (f.config) about.push(t('ccsw.row.config', { name: f.config, n: f.configs }));
  const bodies = report.bodies.map((b) => (b.how === 'shape'
    ? t('ccsw.row.body', { n: b.n, faces: b.faces, triangles: b.triangles })
    : t('ccsw.row.body_left', { n: b.n, why: say(b.why) })));
  const parts = report.parts.map((p) => (p.why
    ? t('ccsw.row.part_left', { file: p.file, why: say(p.why) })
    : t('ccsw.row.part', { file: p.file, bodies: p.bodies, placed: p.placed })));
  if (report.kind === 'assembly') parts.unshift(t('ccsw.row.placed', { placed: report.placed, total: report.total }));
  const missing = report.missing.slice();
  const features = report.features.map((x) => (x.dims.length
    ? t('ccsw.row.feature_dims', { name: x.name, type: x.type, dims: x.dims.map((d) => `${d.name} = ${d.value}`).join(', ') })
    : t('ccsw.row.feature', { name: x.name, type: x.type })));
  const found = report.sketches || [];
  const sketches = found.map((s) => (!s.read ? t('ccsw.row.sketch_left', { name: s.name })
    : t(s.splines ? 'ccsw.row.sketch_splines' : 'ccsw.row.sketch', { name: s.name, lines: s.lines, circles: s.circles, arcs: s.arcs, splines: s.splines })));
  if (found.length) sketches.unshift(t('ccsw.row.sketches_total', { n: found.filter((s) => s.read).length, m: found.length }));
  const KIND = { spline: 'ccsw.kind.spline', ellipse: 'ccsw.kind.ellipse', parabola: 'ccsw.kind.parabola', text: 'ccsw.kind.text' };
  if (report.skipped?.length) sketches.push(t('ccsw.row.kinds', { kinds: report.skipped.map((k) => t(KIND[k])).join(', ') }));
  const left = report.left.map((l) => t('ccsw.row.left', { name: l.name, why: say(l.why) }));
  const notes = report.notes.map(say);
  notes.push(t(report.kind === 'assembly' ? 'ccsw.note.always_asm' : report.features.length ? 'ccsw.note.always_history' : 'ccsw.note.always'));
  return { about, bodies, parts, missing, features, sketches, left, notes };
}

const SECTIONS = [['about', 'ccsw.ui.about'], ['bodies', 'ccsw.ui.bodies'], ['missing', 'ccsw.ui.missing'], ['parts', 'ccsw.ui.parts'], ['left', 'ccsw.ui.left'], ['notes', 'ccsw.ui.notes'], ['features', 'ccsw.ui.features'], ['sketches', 'ccsw.ui.sketches']];

const reportText = (name, rows) => [t('ccsw.ui.title', { name }), '', ...SECTIONS.flatMap(([k, h]) => (rows[k].length ? [t(h), ...rows[k].map((x) => '- ' + x), ''] : []))].join('\n');

/** The Open report of a .sldprt or .sldasm (MW.391; the command line prints it too, MW.950). */
export function swOpenReport(file, report, rows = reportRows(report)) {
  const read = report.bodies.filter((b) => b.how === 'shape');
  const lost = report.bodies.map((b, i) => (b.how === 'shape' ? null : rows.bodies[i])).filter(Boolean);
  return reportFromLists({ format: 'SLDPRT', version: String(report.file.format ?? ''), name: file.name, size: file.size || 0, unit: 'mm' }, {
    counts: { bodies: read.length, faces: read.reduce((n, b) => n + b.faces, 0), triangles: read.reduce((n, b) => n + b.triangles, 0) },
    warnings: [...lost, ...report.parts.map((p, i) => (p.why ? rows.parts[i] : null)).filter(Boolean), ...rows.left, ...rows.missing],
    notes: [...rows.about, ...rows.notes, ...rows.sketches], closed: read.length });
}
async function keepSwReport(ctx, file, report, rows) {
  await (await import('./open-report-ui.js')).keepOpenReport(ctx, swOpenReport(file, report, rows));
}

const bytesOf = async (f) => (f.bytes ? f.bytes() : new Uint8Array(await f.arrayBuffer()));   // a host file (host.js) or a File

export async function openSwFile({ ST, ui, status, ask, ready, openText, download, fileHost }, file) {
  const refuse = async (err) => {
    if (/\.sldprt$/i.test(file.name) && ST.engineOpen && await ST.engineOpen(file, { fallback: true })) return;   // 0.14 CVT.1: what this reader refuses, the conversion engine tries
    const why = errorText(err);
    status(t('ccsw.ui.cannot', { name: file.name, why }), true);
    await ST.refuseOpen?.(file);   // Owner 2026-11-28: a file this app could not open leaves Recent files (host.recent.refused)
    await ask({ log: 'error', title: t('app.file.cannot_open', { name: file.name }), text: why, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  };
  const base = stem(file.name);
  const files = new Map();                       // the part files chosen for an assembly, by lower-case name
  let doc;
  try {
  for (;;) {
    let plan;
    try {
      await ready;
      if (!ST.M) throw Object.assign(new Error(), { code: 'ccsw.err.no_kernel' });
      const planned = (d, job) => {
        const progress = (what) => { job.stage(t('ccsw.ui.working', { what })); return painted(); };
        return d.kind === 'assembly' ? planAssembly(d, { M: ST.M, name: base, files, progress }) : planPart(d, { M: ST.M, name: base, progress });
      };
      if (!doc) {   // 0.16: read off the page under the card; Stop drops the read, and the planning that needs the kernel
        const r = await carded(t, file, 'sw', {}, { after: (out, job) => planned(out.doc, job) });
        doc = r.out.doc; plan = r.after;
      } else plan = await card({ title: t('app.open.h', { name: file.name }) }, (job) => orStopped(job, planned(doc, job)));
    } catch (err) { if (isStopped(err)) { status(t('app.open.stopped', { name: file.name }), true); return; } await refuse(err); return; }
    const { report } = plan;
    const asm = doc.kind === 'assembly';
    const result = asm ? plan.assembly : plan.part;
    const rows = reportRows(report);
    const section = ([key, heading]) => {
      if (!rows[key].length) return null;
      const shown = rows[key].slice(0, MAX_LINES);
      if (rows[key].length > MAX_LINES) shown.push(t('ccsw.ui.more', { n: rows[key].length - MAX_LINES }));
      return el('section', { dataset: { sw: key } }, el('h3', { className: 'pc-h' }, t(heading)),
        key === 'features' ? el('p', { className: 'pc-muted' }, t('ccsw.ui.features_note')) : null,
        el('ul', {}, ...shown.map((x) => el('li', {}, x))));
    };
    // i18n-ignore: download file name
    const save = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { swSave: '' }, onclick: () => download(reportText(file.name, rows), base + ' - import report.txt', 'text/plain') }, el('i', { className: 'bi bi-download', 'aria-hidden': 'true' }), ' ', t('ccsw.ui.save_report'));
    const lead = !asm ? 'ccsw.ui.lead_part' : report.missing.length ? 'ccsw.ui.lead_asm_missing' : result ? 'ccsw.ui.lead_asm' : 'ccsw.ui.lead_asm_none';
    const body = el('div', { className: 'pc-mesh', dataset: { swReport: doc.kind } },
      el('p', {}, t(lead, { n: report.missing.length })),
      ...SECTIONS.map(section), el('p', {}, save));
    const buttons = [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']];
    if (asm && report.missing.length) buttons.push(['files', t('ccsw.ui.choose_files'), result ? 'pc-btn btn-line btn-xs-cc' : 'pc-btn btn-plot btn-xs-cc is-primary']);
    if (result) buttons.push(['open', t(asm ? 'ccsw.ui.open_asm' : 'ccsw.ui.open'), 'pc-btn btn-plot btn-xs-cc is-primary']);
    const choice = await ask({ title: t('ccsw.ui.title', { name: file.name }), body, buttons, wide: true });
    if (choice === 'files') {
      try {
        const chosen = await fileHost.openFile({ multiple: true, types: [{ description: 'SolidWorks parts', extensions: ['.sldprt', '.sldasm'] }] });   // i18n-ignore: a file type label the OS shows
        let total = [...files.values()].reduce((n, b) => n + b.length, 0);
        for (const f of chosen) {
          if (!/\.(sldprt|sldasm)$/i.test(f.name) || files.size >= 1000) continue;
          if (f.size > MAX_FILE || (total += f.size || 0) > MAX_FILE * 2) { status(t('ccsw.err.too_big'), true); break; }
          files.set(f.name.toLowerCase(), await bytesOf(f));
        }
      } catch (err) { status(errorText(err), true); }
      continue;
    }
    if (choice !== 'open') return;
    const was = asm ? ST.asm : ST.part;
    if (asm) {
      await openText(A.toJSON(result), base + '.partcraft-asm.json');
      if (ST.asm === was) return;                // refused, in words: what is in front is as it was
      ST.asmDirty = true;                        // a new assembly, not yet a file of its own
      status(t('ccsw.ui.opened_asm', { name: file.name, n: report.placed }), true);
    } else {
      await openText(P.toJSON(result), result.name);
      if (ST.part === was) return;
      ST.dirty = true;                           // a new part, not yet a file of its own
      status(t('ccsw.ui.opened', { name: file.name, n: result.features.length }), true);
      await keepSwReport({ ST, ask, download, status }, file, report, rows);
    }
    return;
  }
  } finally { doc?.dispose?.(); }
}
