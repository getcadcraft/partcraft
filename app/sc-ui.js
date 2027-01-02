/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sc-ui.js — Open a .sc or .solidcraft design (0.12 ORS4.46): reads it (sc-part.js), makes the stored bodies ready on
 * several workers, shows each as it arrives, then says exactly what came and what did not, and opens the result as a new,
 * unsaved assembly (each body its own part, with its name and color) or as one part. Loaded on first use (files-ui.js).
 *
 *   openScFile(ctx, file)   ctx = { ST, ui, status, ask, ready, openText, download, rebuild, renderAll, closeAssembly,
 *       exitSketch }
 *   reportLines(design, summary, extra) → [[heading key, [text]]]   (the dialog and the saved report)
 */
import * as P from './part.js';
import * as A from './assembly.js';
import { reportFromLists } from './open-report.js';
import { el } from './ui-util.js';
import { busy as card } from './app-busy.js';   // 0.16: Stop while the file opens
import { orStopped } from './open-stop.js';
import { carded, isStopped } from './open-read.js';
import { t, has } from './i18n.js';
import { buildAll, planAssembly, planOnePart, partFromBody, importBodies, summary, bodyColor } from './sc-part.js';
import { buildBody } from './sc/build.js';
import { MAX_FILE } from './sc/read.js';

const MAX_LINES = 60;
const say = (why) => (!why ? '' : has(why.key) ? t(why.key, why.vars || {}) : t('ccsc.err.other', { code: why.key }));
const mm = (x) => (x >= 0.1 ? x.toFixed(2) : x.toPrecision(2));

// ---------------------------------------------------------------- the workers

/** The page is cross-origin isolated, which a worker started from a plain address is not (the server sends it no such
 *  header): started from a blob that imports the module, it takes the page's own policy. */
function startWorker() {
  const url = URL.createObjectURL(new Blob(['import ' + JSON.stringify(new URL('./sc-worker.js', import.meta.url).href) + ';'], { type: 'text/javascript' }));
  const w = new Worker(url, { type: 'module', name: 'PartCraft design reader' });   // i18n-ignore: worker name (developer tools)
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return w;
}

function pool() {
  const n = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
  const workers = [], idle = [], waiting = [];
  let seq = 0, broken = false;
  const give = (w) => { const next = waiting.shift(); if (next) next(w); else idle.push(w); };
  try {
    for (let i = 0; i < n; i++) workers.push(startWorker());
  } catch { broken = true; }
  const starts = workers.map((w) => new Promise((res, rej) => {
    w.onmessage = (e) => { if (e.data.ready) { idle.push(w); res(); } };
    w.onerror = () => rej(new Error('worker'));
  }));
  const ready = broken ? Promise.resolve(false) : Promise.all(starts).then(() => true, () => false);
  return {
    lanes: broken ? 1 : n,
    ready,
    async run(bytes, matrix, quality) {
      if (!(await ready)) { await new Promise((r) => setTimeout(r, 0)); return buildBody(bytes, { matrix, quality }); }   // no workers: on this thread
      const w = idle.pop() || await new Promise((res) => waiting.push(res));
      const copy = bytes.slice().buffer, id = ++seq;
      const out = await new Promise((res) => {
        const timer = setTimeout(() => { w.terminate(); res({ dead: true, result: { error: { code: 'ccsc.err.timeout' } } }); }, 180000);
        w.onmessage = (e) => { if (e.data.id === id) { clearTimeout(timer); res(e.data); } };
        w.onerror = () => { clearTimeout(timer); res({ dead: true, result: { error: { code: 'ccsc.err.worker' } } }); };
        w.postMessage({ id, bytes: copy, matrix, quality }, [copy]);
      });
      if (out.dead) { const fresh = startWorker(); workers.push(fresh); fresh.onmessage = (e) => { if (e.data.ready) give(fresh); }; }
      else give(w);
      return out.result;
    },
    close() { for (const w of workers) w.terminate(); },
  };
}

// ---------------------------------------------------------------- the picture while bodies arrive

/** A result (mm, Z up) as the view's mesh (Y up, 32-bit for the graphics card only). */
function viewMesh(r) {
  const turn = (a) => { if (!a) return null; const o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { o[i] = a[i]; o[i + 1] = a[i + 2]; o[i + 2] = -a[i + 1]; } return o; };
  return { positions: turn(r.positions), indices: r.indices, cornerNormals: turn(r.cornerNormals), ...(r.segEdge?.length ? { edgeSegs: turn(r.edgeSegs), segEdge: r.segEdge } : {}) };
}
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function preview(ST) {
  const items = [];
  let drawnAt = 0, cost = 0, spent = 0, first = null, timer = null, done = false;
  const paint = async (frame) => {
    const t0 = performance.now();
    ST.view.setInstances(items.slice());
    if (first === null || frame) ST.view.view('iso');
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));   // let it paint
    drawnAt = performance.now(); cost = drawnAt - t0; spent += cost;
    if (first === null) first = drawnAt;
  };
  return {
    get firstAt() { return first; },
    get spent() { return spent; },
    add(i, body, r) { if (!body.hidden && r && !r.error && r.indices.length) items.push({ id: 'sc' + i, data: viewMesh(r), matrix: IDENT, color: bodyColor(body, r) }); },
    /** Ask for a redraw soon; drawing takes no more than about a fifth of the time. */
    soon() {
      if (timer || done || !items.length) return;
      const wait = first === null ? 0 : Math.max(0, drawnAt + Math.max(400, cost * 4) - performance.now());
      timer = setTimeout(async () => { if (!done) await paint(false); timer = null; }, wait);
    },
    async finish() { done = true; clearTimeout(timer); if (items.length) await paint(true); },
  };
}

// ---------------------------------------------------------------- what to say

function featureLines(design) {
  return design.features.map((f) => t(f.suppressed ? 'ccsc.row.feature_off' : 'ccsc.row.feature', { name: f.name, type: f.type }));
}

export function reportLines(design, s, { left = [], times = null } = {}) {
  const bodies = [t('ccsc.row.bodies', { inFile: s.inFile, decoded: s.decoded, closed: s.closed }), t('ccsc.row.faces', { faces: s.faces, failed: s.facesFailed })];
  if (s.hidden) bodies.push(t('ccsc.row.hidden', { n: s.hidden }));
  bodies.push(t('ccsc.row.colors', { n: s.colored }));
  const fid = [];
  if (s.chordMax) fid.push(t('ccsc.row.tolerance', { min: mm(s.chordMin), max: mm(s.chordMax), deg: +s.angle.toFixed(1), tris: s.triangles.toLocaleString('en-US') }));
  fid.push(t('ccsc.row.exact_kept'), t('ccsc.row.gap', { gap: s.gap.toExponential(1) }));
  if (s.over) fid.push(t('ccsc.row.over', { n: s.over }));
  if (s.capped) fid.push(t('ccsc.row.capped', { n: s.capped }));
  const bad = [...s.bad.map((b) => t('ccsc.row.left', { name: b.name, why: say(b.why) })), ...left.filter((l) => !s.bad.some((b) => b.name === l.name) && l.why.key !== 'ccsc.why.hidden').map((l) => t('ccsc.row.left', { name: l.name, why: say(l.why) }))];
  const notes = design.notes.map(say);
  const unmatched = design.bodies.reduce((a, b) => a + (b.unmatchedFaceColors || 0), 0);
  if (s.faceColors) notes.push(t('ccsc.note.face_colors', { n: s.faceColors }));
  if (unmatched) notes.push(t('ccsc.note.face_colors_lost', { n: unmatched }));
  if (design.bodies.some((b) => b.opacity < 1)) notes.push(t('ccsc.note.opacity'));
  notes.push(t('ccsc.note.history', { n: design.features.length }));
  const out = [['ccsc.ui.bodies', bodies], ['ccsc.ui.left', bad], ['ccsc.ui.fidelity', fid], ['ccsc.ui.notes', notes]];
  if (times) out.push(['ccsc.ui.speed', [t('ccsc.row.speed', { first: times.first.toFixed(2), all: times.all.toFixed(2), workers: times.workers })]]);
  return out;
}

/** The Open report of a .sc / .solidcraft design (MW.391; the command line prints it too, MW.950). */
export function scOpenReport(file, design, s, left = []) {
  const rows = Object.fromEntries(reportLines(design, s, { left }));
  return reportFromLists({ format: /\.solidcraft$/i.test(file.name) ? 'SOLIDCRAFT' : 'SC', name: file.name, size: file.size || 0, unit: 'mm' }, {
    counts: { bodies: design.bodies.length - left.length, faces: s.faces, colors: s.colored },
    warnings: rows['ccsc.ui.left'], notes: [...rows['ccsc.ui.fidelity'], ...rows['ccsc.ui.notes']], closed: s.closed });
}

const reportText = (name, design, lines) => [t('ccsc.ui.title', { name }), '', ...lines.flatMap(([h, rows]) => (rows.length ? [t(h), ...rows.map((x) => '- ' + x), ''] : [])), t('ccsc.ui.features'), ...featureLines(design).map((x) => '- ' + x), ''].join('\n');

const list = (key, rows, max = MAX_LINES) => {
  const shown = rows.slice(0, max);
  if (rows.length > max) shown.push(t('ccsc.ui.more', { n: rows.length - max }));
  return el('ul', {}, ...shown.map((x) => el('li', {}, x)));
};
const section = ([heading, rows]) => (rows.length ? el('section', { dataset: { scSection: heading.split('.').pop() } }, el('h3', { className: 'pc-h' }, t(heading)), list(heading, rows)) : null);
const featureBlock = (design) => (design.features.length ? el('details', { dataset: { scFeatures: String(design.features.length) } }, el('summary', {}, t('ccsc.ui.features_n', { n: design.features.length })), list('features', featureLines(design), 400)) : null);
// i18n-ignore: icon class name / download file name
const action = (key, icon, onclick, data) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { [data]: '' }, onclick }, el('i', { className: 'bi bi-' + icon, 'aria-hidden': 'true' }), ' ', t(key));

// ---------------------------------------------------------------- opening

export async function openScFile(ctx, file) {
  const { ST, ui, status, ask, ready, openText, download, rebuild, renderAll, closeAssembly, exitSketch } = ctx;
  const busy = async (text) => { ui.busy.hidden = false; ui.busyText.textContent = text; await new Promise((r) => setTimeout(r, 0)); };
  const refuse = async (err) => {
    const why = err && err.code ? say({ key: err.code, vars: err.vars }) : String(err && err.message ? err.message : err);
    status(t('ccsc.ui.cannot', { name: file.name, why }), true);
    await ST.refuseOpen?.(file);   // Owner 2026-11-28: a file this app could not open leaves Recent files (host.recent.refused)
    await ask({ log: 'error', title: t('app.file.cannot_open', { name: file.name }), text: why, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  };
  const base = file.name.replace(/\.(sc|solidcraft)$/i, '').replace(/[\u0000-\u001f]/g, '').slice(0, 100);
  const t0 = performance.now();
  let design;
  try {
    await busy(t('ccsc.ui.reading', { name: file.name }));
    await ready;
    if (!ST.M) throw new Error(t('ccsc.err.no_kernel'));
    if (file.size > MAX_FILE) throw Object.assign(new Error(), { code: 'ccsc.err.too_big', vars: { mb: Math.round(MAX_FILE / 1048576) } });
    ui.busy.hidden = true;
    design = (await carded(t, file, 'sc')).out.doc;   // 0.16: read off the page; Stop ends the read
  } catch (err) { ui.busy.hidden = true; if (isStopped(err)) { status(t('app.open.stopped', { name: file.name }), true); return; } await refuse(err); return; }
  const readS = (performance.now() - t0) / 1000;
  const name = design.name || base;
  if (!design.bodies.length) { ui.busy.hidden = true; await openUnsolved(ctx, file, design, name, busy); return; }

  if (ST.mode === 'assembly' && !(await closeAssembly())) { ui.busy.hidden = true; return; }
  if (ST.mode === 'sketch') exitSketch();
  const back = () => { ST.view.setInstances([]); ST.view.clearInstances(); ST.view.instMode = false; rebuild(); renderAll(); ST.view.view('iso'); };
  const workers = pool(), pic = preview(ST);
  let results;
  ui.busy.hidden = true;
  try {
    ST.view.setPlanesVisible(false);
    results = await card({ title: t('app.open.h', { name: file.name }), delayMs: (file.size || 0) < 1048576 ? 1500 : 300 }, async (job) => {
      job.stage(t('ccsc.ui.working', { done: 0, n: design.bodies.length }));
      return orStopped(job, buildAll(design, {
        run: workers.run, lanes: workers.lanes,
        onBody: (i, r, done) => { if (job.signal.aborted) return; pic.add(i, design.bodies[i], r); job.stage(t('ccsc.ui.working', { done, n: design.bodies.length })); pic.soon(); },
      }));
    });
    await pic.finish();
  } catch (err) { workers.close(); ui.busy.hidden = true; await pic.finish(); back(); if (isStopped(err)) { status(t('app.open.stopped', { name: file.name }), true); return; } await refuse(err); return; }
  workers.close();
  const times = { read: readS, compute: results.reduce((a, r) => a + (r?.ms || 0), 0) / 1000, draw: pic.spent / 1000, first: ((pic.firstAt ?? performance.now()) - t0) / 1000, all: (performance.now() - t0) / 1000, workers: (await workers.ready) ? workers.lanes : 0 };
  ui.busy.hidden = true;
  const s = summary(design, results);
  const lines = reportLines(design, s, { times });
  // i18n-ignore: icon class name / download file name
  const save = action('ccsc.ui.save_report', 'download', () => download(reportText(file.name, design, lines), base + ' - import report.txt', 'text/plain'), 'scSave');
  const step = action('ccsc.ui.save_step', 'box-arrow-down', async () => {
    const { writeStep } = await import('./sc/step.js');
    const out = writeStep(design, { name });
    download(out.text, base + '.step', 'model/step');
    status(t(out.skipped.length ? 'ccsc.ui.step_part' : 'ccsc.ui.step_done', { n: out.bodies, k: out.skipped.length }), true);
  }, 'scStep');
  const body = el('div', { className: 'pc-mesh', dataset: { scReport: '', scBodies: String(s.inFile), scClosed: String(s.closed), scFailed: String(s.facesFailed), scRead: times.read.toFixed(3), scCompute: times.compute.toFixed(3), scDraw: times.draw.toFixed(3), scFirst: times.first.toFixed(3), scAll: times.all.toFixed(3), scWorkers: String(times.workers), scTriangles: String(s.triangles) } },
    el('p', {}, t(s.bad.length ? 'ccsc.ui.lead_some' : 'ccsc.ui.lead_all', { n: s.closed, total: s.inFile })),
    ...lines.map(section), featureBlock(design), el('p', {}, save, ' ', step));
  const several = design.bodies.length > 1;
  const buttons = [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['part', t('ccsc.ui.as_part'), several ? 'pc-btn btn-line btn-xs-cc' : 'pc-btn btn-plot btn-xs-cc is-primary']];
  if (several) buttons.push(['asm', t('ccsc.ui.as_asm'), 'pc-btn btn-plot btn-xs-cc is-primary']);
  const choice = await ask({ title: t('ccsc.ui.title', { name: file.name }), body, buttons, wide: true });
  if (!['asm', 'part'].includes(choice)) { back(); return; }
  try {
    await busy(t('ccsc.ui.making'));
    let text, title, left = [];
    if (choice === 'part') {
      const plan = planOnePart(design, results, name, file.name);
      if (!plan.part.features.length) throw new Error(t('ccsc.err.nothing'));
      text = P.toJSON(plan.part); title = plan.part.name; left = plan.left;
    } else {
      const plan = planAssembly(design, results, name, file.name);
      if (!plan.asm.instances.length) throw new Error(t('ccsc.err.nothing'));
      text = A.toJSON(plan.asm); title = plan.asm.name; left = plan.left;
    }
    ui.busy.hidden = true;
    ST.view.clearInstances(); ST.view.instMode = false;
    const now = () => (choice === 'asm' ? ST.asm : ST.part), was = now();
    await openText(text, title);
    if (now() === was) { back(); return; }   // refused, in words: what is in front is as it was
    if (choice === 'asm') ST.asmDirty = true; else ST.dirty = true;   // new, not yet a file of its own
    const lost = left.filter((l) => l.why?.key !== 'ccsc.why.hidden').length;
    status(t(lost ? 'ccsc.ui.opened_some' : 'ccsc.ui.opened', { name: file.name, n: design.bodies.length - left.length, k: lost }), true);
    if (choice === 'part') {   // 0.15 MW.391: the same facts as one Open report, kept with the part (an assembly keeps none)
      const r = scOpenReport(file, design, s, left);
      await (await import('./open-report-ui.js')).keepOpenReport({ ST, ask, download, status }, r);
    }
  } catch (err) { ui.busy.hidden = true; back(); await refuse(err); }
}

/** A design with no saved solids: why, its feature list, and the files that were imported into it. */
async function openUnsolved(ctx, file, design, name, busy) {
  const { ST, ui, status, ask, openText, download } = ctx;
  const why = say(design.cache.why);
  const notes = [...design.notes.map(say), t('ccsc.note.no_rebuild')];
  if (design.imports.length) notes.unshift(t('ccsc.note.imports', { n: design.imports.length }));
  const lines = [['ccsc.ui.why', [why]], ['ccsc.ui.notes', notes]];
  const body = el('div', { className: 'pc-mesh', dataset: { scReport: 'unsolved', scImports: String(design.imports.length) } },
    el('p', {}, t('ccsc.ui.lead_none')), ...lines.map(section), featureBlock(design),
    // i18n-ignore: icon class name / download file name
    el('p', {}, action('ccsc.ui.save_report', 'download', () => download(reportText(file.name, design, lines), file.name.replace(/\.[^.]+$/, '') + ' - import report.txt', 'text/plain'), 'scSave')));
  const buttons = [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']];
  if (design.imports.length) buttons.push(['imports', t('ccsc.ui.open_imports'), 'pc-btn btn-plot btn-xs-cc is-primary']);
  status(t('ccsc.ui.no_solids', { name: file.name, why }), true);
  if (await ask({ title: t('ccsc.ui.title', { name: file.name }), body, buttons, wide: true }) !== 'imports') return;
  try {
    await busy(t('ccsc.ui.making'));
    const got = await importBodies(design);
    const asm = A.newAssembly(name);
    let skipped = got.left.length;
    for (const b of got.bodies.slice(0, 2000)) {
      const part = b.closed ? partFromBody(b.name, { positions: b.positions, indices: b.indices, closed: true }, file.name, false) : null;
      if (!part) { skipped++; continue; }
      const pid = 'p' + asm.seq++;
      asm.parts[pid] = { name: part.name, part: JSON.parse(P.toJSON(part)) };
      A.insertPart(asm, part, { pid }).name = part.name.slice(0, 80);
    }
    if (!asm.instances.length) throw new Error(t('ccsc.err.nothing'));
    ui.busy.hidden = true;
    const was = ST.asm;
    await openText(A.toJSON(asm), name);
    if (ST.asm === was) return;   // refused, in words: what is in front is as it was
    ST.asmDirty = true;
    status(t('ccsc.ui.opened_imports', { n: asm.instances.length, k: skipped }), true);
  } catch (err) { ui.busy.hidden = true; await ask({ log: 'error', title: t('app.file.cannot_open', { name: file.name }), text: String(err.message || err), buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] }); }
}
