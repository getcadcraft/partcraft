/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dwg3d-ui.js — Open a .dwg or .dxf with 3D content (MW.587): solids as bodies, faces and meshes as mesh bodies, blocks as parts of an assembly.
 * Reads the drawing (dwg3d.js over cc-dwg / the DXF reader / cc-acis), says what comes in and what is left out, asks the unit when the file
 * does not say, and opens the result as a new, unsaved part or assembly. Loaded on first use (files-ui.js openFile).
 *
 *   openDrawing3d({ ST, ui, status, ask, openText, importDxf }, file) → Promise<boolean>   false: a DXF with no 3D content (the caller opens it as a sketch)
 *   reportLines(report) → [text]       the note under Open (also the saved text)
 */
import * as P from './part.js';
import { reportFromLists } from './open-report.js';
import * as A from './assembly.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';
import * as D from './dwg3d.js';

const MAX_FILE = 300 * 1024 * 1024;
const UNIT_CHOICES = ['um', 'mm', 'cm', 'm', 'in', 'ft'];
const MM_OF = { um: 0.001, mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };
const bytesOf = async (f) => (f.bytes ? f.bytes() : new Uint8Array(await f.arrayBuffer()));   // a host file (host.js) or a File
const stem = (s) => String(s).replace(/\.(dwg|dxf)$/i, '').replace(/[\u0000-\u001f]/g, '').slice(0, 120) || 'Drawing';

const NOTE_VARS = (n) => ({ ...n.vars });
/** The note in words: numbers first, then what was left out. */
export function reportLines(r) {
  const out = [t('ccd3.facts', { solids: r.solids, mesh: r.meshBodies, parts: r.parts, placed: r.placed })];
  if (r.reference) out.push(t('ccd3.reference', { n: r.reference }));
  if (r.unread) out.push(t('ccd3.unread', { n: r.unread }));
  const left = Object.entries(r.left).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (left.length) out.push(t('ccd3.left', { list: left.map(([k, n]) => k + ' × ' + n).join(', ') }));
  const seen = new Set();
  for (const n of r.notes) { const s = t(n.key, NOTE_VARS(n)); if (!seen.has(s)) { seen.add(s); out.push(s); } }
  return out;
}

/** The Open report of the 3D content of a DWG or DXF (MW.391; the command line prints it too, MW.950). */
export function dwgOpenReport(file, model, r, unit) {
  const all = reportLines(r), left = Object.entries(r.left).filter(([, n]) => n > 0);
  const warnings = [...(r.unread ? [t('ccd3.unread', { n: r.unread })] : []), ...(left.length ? [t('ccd3.left', { list: left.sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' × ' + n).join(', ') })] : [])];
  return reportFromLists({ format: /\.dxf$/i.test(file.name) ? 'DXF' : 'DWG', version: model.header?.ACADVER || '', name: file.name, size: file.size || 0, unit },
    { counts: { bodies: r.solids + r.meshBodies, parts: r.parts }, warnings, notes: all.filter((x) => !warnings.includes(x)), closed: r.solids + r.meshBodies });
}

/** Is there any 3D content to read? (a DXF without is a sketch) */
export function has3d(model, extra) {
  if (extra && extra.solids.size) return true;
  for (const b of model.blocks || []) for (const e of b.entities || []) {
    if (e.type === '3DSOLID' || e.type === 'BODY' || e.type === 'REGION' || e.type === '3DFACE' || e.type === 'POLYLINE_PFACE' || e.type === 'POLYLINE_MESH' || e.type === 'MESH') return true;
  }
  return false;
}

/** MW.1075: does the drawing have flat curves a sketch can take (in its layers as they are chosen first)? */
export function hasFlatCurves(DS, model) {
  try {
    const names = DS.describeDxf(model).layers.map((l) => l.name);
    const m = DS.importSketch(model, { layers: names }).report.made;
    return m.line + m.arc + m.circle + m.spline + m.point > 0;
  } catch { return false; }
}

export async function openDrawing3d({ ST, ui, status, ask, openText, download, importDxf }, file) {
  const isDxf = /\.dxf$/i.test(file.name);
  const busy = async (text) => { ui.busy.hidden = false; ui.busyText.textContent = text; await new Promise((r) => setTimeout(r, 15)); };   // let the note paint
  const refuse = async (why) => {
    await ST.refuseOpen?.(file);   // a file this app could not open leaves Recent files
    status(t('ccd3.cannot', { name: file.name, why }), true);
    await ask({ title: t('app.file.cannot_open', { name: file.name }), text: why, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  };
  let model, extra = null, read, acis, flatOk = false, fileSize = 0;
  try {
    await busy(t('ccd3.reading', { name: file.name }));
    if ((file.size || 0) > MAX_FILE) throw Object.assign(new Error(), { code: 'ccd3.err.too_big' });
    const bytes = await bytesOf(file);
    fileSize = bytes.length;
    acis = await import('./acis/index.js');
    if (isDxf) {
      const DS = await import('./dxf-sketch.js');
      let r;
      try { r = DS.dxfModelOf(bytes); } catch (e) { throw Object.assign(new Error(), { code: e && e.code && /^dxf\.sk\./.test(e.code) ? e.code : 'ccd3.err.not_dxf' }); }
      model = r.model;
      extra = r.binary ? null : D.scan3dDxf(r.text);
    } else {
      const tag = new TextDecoder().decode(bytes.subarray(0, 6));
      if (!/^AC\d{4}$/.test(tag)) throw Object.assign(new Error(), { code: 'ccd3.err.not_dwg' });
      model = await (await import('./dwg/read-async.js')).readDwgAsync(bytes);
      if (!model.blocks || !model.blocks.length) throw Object.assign(new Error(), { code: 'ccd3.err.unreadable', vars: { why: model.report?.notes?.[0] || '' } });
    }
    if (isDxf && !has3d(model, extra)) { ui.busy.hidden = true; return false; }
    if (!isDxf && importDxf) {   // MW.1075: a DWG's flat curves open in the sketch dialog, with the model already read
      const DS = await import('./dxf-sketch.js');
      flatOk = hasFlatCurves(DS, model);
      if (flatOk && !has3d(model, null)) { ui.busy.hidden = true; await importDxf(file, { model, binary: false, size: bytes.length, format: 'DWG' }); return true; }
    }
    await busy(t('ccd3.working', { name: file.name }));
    read = D.gather(model, { acis, extra });
  } catch (err) {
    ui.busy.hidden = true;
    await refuse(err && err.code ? t(err.code, err.vars || {}) : String(err && err.message ? err.message : err));
    return true;
  } finally { ui.busy.hidden = true; }

  const fileUnit = D.unitOf(model);
  const base = stem(file.name);
  const first = D.plan(read, { name: base, unit: fileUnit ? fileUnit.mm : 1 });
  const result = first.assembly || first.part;
  const choice = { unit: fileUnit ? fileUnit.key : 'mm' };
  const unitOptions = fileUnit && !MM_OF[fileUnit.key] ? [fileUnit.key, ...UNIT_CHOICES] : UNIT_CHOICES;
  const mmOf = (k) => (MM_OF[k] ?? fileUnit?.mm ?? 1);
  const sel = el('select', { className: 'pc-input', 'aria-label': t('app.mesh.units'), dataset: { drawing3dUnit: '' } },
    ...unitOptions.map((k) => el('option', { value: k, selected: k === choice.unit }, t('dxf.sk.unit.' + k))));
  sel.addEventListener('change', () => { choice.unit = sel.value; });
  const lines = reportLines(first.report);
  const body = el('div', { className: 'pc-mesh', dataset: { drawing3d: result ? (first.assembly ? 'assembly' : 'part') : 'none' } },
    el('p', {}, t(result ? (first.assembly ? 'ccd3.lead_asm' : 'ccd3.lead_part') : 'ccd3.lead_none')),
    el('ul', { className: 'pc-mesh-report', dataset: { drawing3dNote: '' } }, ...lines.map((s) => el('li', {}, s))),
    result ? el('div', { className: 'pc-mesh-picks' },
      el('label', { className: 'pc-mesh-row' }, el('span', {}, t('app.mesh.units')), sel, fileUnit ? el('small', {}, t('app.mesh.units_from_file')) : el('small', {}, t('ccd3.unit_asked')))) : null);
  const buttons = [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']];
  if (importDxf && (isDxf || flatOk)) buttons.push(['sketch', t('ccd3.as_sketch'), 'pc-btn btn-line btn-xs-cc']);
  if (result) buttons.push(['open', t(first.assembly ? 'ccd3.open_asm' : 'ccd3.open'), 'pc-btn btn-plot btn-xs-cc is-primary']);
  const pick = await ask({ title: t('ccd3.title', { name: file.name }), body, buttons, wide: true });
  if (pick === 'sketch') { await (isDxf ? importDxf(file) : importDxf(file, { model, binary: false, size: fileSize, format: 'DWG' })); return true; }
  if (pick !== 'open' || !result) return true;
  let plan = first;
  if (mmOf(choice.unit) !== (fileUnit ? fileUnit.mm : 1)) plan = D.plan(read, { name: base, unit: mmOf(choice.unit) });
  ST.saveTarget = null;
  const r = plan.report;
  if (plan.assembly) {
    await openText(A.toJSON(plan.assembly), base + '.partcraft-asm.json');
    ST.asmDirty = true;   // a new assembly, not yet a file of its own
  } else {
    await openText(P.toJSON(plan.part), plan.part.name);
    ST.dirty = true;      // a new part, not yet a file of its own
  }
  const said = t('ccd3.opened', { name: file.name, solids: r.solids, mesh: r.meshBodies, parts: r.parts, placed: r.placed });
  if (!plan.assembly) {   // 0.15 MW.391: the same facts as one Open report, kept with the part (an assembly keeps none)
    const rp = dwgOpenReport(file, model, r, choice.unit);
    await (await import('./open-report-ui.js')).keepOpenReport({ ST, ask, download, status }, rp);
  }
  const left = Object.entries(r.left).filter(([, n]) => n > 0).map(([k, n]) => k + ' × ' + n).join(', ');
  status(said + (left ? ' ' + t('ccd3.left', { list: left }) : ''), true);
  return true;
}
