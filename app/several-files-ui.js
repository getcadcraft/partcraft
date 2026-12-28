/* SPDX-License-Identifier: Apache-2.0 */
/**
 * several-files-ui.js — MW.382: File > Several files. Pick part and assembly files, a folder or a zip; then one parts list
 * over all of them, or every ticked format written for all of them. Each design is read and built off screen, one at a time,
 * and let go: the open document is not touched. The work is several-files.js (DOM-free). Our own design.
 *
 *   openSeveralFiles({ ST, status, download, exact, ready, root, settings, fileHost })
 */
import { meshUnitPref } from './export-mesh.js';   // 0.16 MW.1714: the unit of mesh files
import { el } from './ui-util.js';
import { t, locale } from './i18n.js';
import { filePicker } from './file-pick.js';
import * as SF from './several-files.js';
import * as A from './assembly.js';
import * as P from './part.js';
import * as X from './export.js';
import { facePref, faceNames, nameByPlace } from './step-face-names.js';   // MW.1378
import { inStepUnit } from './step-unit.js';   // MW.1740
import * as G from './gdt.js';
import { regenerate } from './kernel.js';
import { solveSketch } from './solver.js';
import { prepare as prepareAddonFeatures } from './addon-features.js';
import { krnAddon, krnKernel, krnStep } from './krn-host.js';
import { outSet, exportCopies } from './asm-out.js';
import { exportBodies, exportRegen, bodyMesh, referenceMesh } from './bodies.js';
import { inlaysOf } from './emboss.js';
import { assemblyMesh, assembly3mf } from './asm-drawing.js';
import { mountAsmDrawing } from './asm-drawing-ui.js';
import { meshViews, composeSheets, partHoles, toPdf, addReferenceLines } from './drawing.js';
import { withFaces } from './drawing-views.js';
import { dimModel } from './drawing-dims.js';
import { partMass, asmMass } from './drawing-mass.js';
import { compactMesh, bodyPlace, uncutFor, hatchOf } from './drawing-cut.js';
import { threadNotes } from './threads.js';
import { flatFromRegen } from './sheet-unfold.js';
import { orderBends, startsSheet } from './sheetmetal.js';
import { loadWords } from './drawing-lang.js';
import { mountStamp } from './drawing-stamp-ui.js';
import { stampOf } from './drawing-follow.js';

export function openSeveralFiles(ctx) {
  const { ST, status, download, exact, settings } = ctx;
  const enc = new TextEncoder();

  // ---------------------------------------------------------------- building a design off screen
  async function build(part) {
    prepareAddonFeatures(part);
    if (ST.useExact) return exact.call('regen', { part });
    if (!ST.krnBroken && krnAddon()) return krnKernel().call('regen', { part });
    for (const f of part.features) if (f.type === 'sketch') solveSketch(f.sketch);
    return regenerate(part, ST.M, { checkpoints: false });
  }
  const place = (asm, builds) => A.placeAll(asm, builds).world;

  /** The assembly as its exports take it: reference bodies and parts left out by a configuration are not written. */
  function written(design) {
    const { asm, world } = design, builds = new Map(design.builds), gone = outSet(asm);
    for (const [pid, p] of Object.entries(asm.parts)) {
      const b = builds.get(pid);
      if (b?.faceBody) builds.set(pid, exportRegen(p.part, b, { includeReference: false, hidden: false }));
    }
    const instances = asm.instances.filter((i) => !gone.has(i.id) && world.get(i.id) && builds.get(i.part)?.mesh?.indices.length);
    if (!instances.length) throw new Error(t('several.err.no_solid'));
    // MW.1479: As saved view (the choice kept in that assembly's file)
    const held = exportCopies({ ...asm, instances });
    if (!held.instances.length) throw new Error(t('several.err.no_solid'));
    // MW.782: the design's assembly cuts are made in the copies they name
    const cut = ST.cuts.split(held, builds, world, design.builds);
    return { asm: cut.a, builds: cut.builds, world, cuts: cut.n };
  }
  const wholeMesh = (w) => assemblyMesh(w.asm.instances.map((i) => ({ mesh: w.builds.get(i.part).mesh, matrix: w.world.get(i.id) })));
  function partMesh(design) {
    const out = exportBodies(design.part, design.regen, { includeReference: false });
    if (out.none || !out.mesh?.indices?.length) throw new Error(t('several.err.no_solid'));
    return out.mesh;
  }

  // ---------------------------------------------------------------- the writers: the same ones the single exports call
  /** MW.1378: an exact writer's text with the faces named, when the tick is on. */
  const namedStep = (text, part, regen) => (facePref.get().names && regen?.mesh ? nameByPlace(text, regen, faceNames(part, regen).labels).text : text);

  async function step(d) {   // MW.1740: each file in its own part's or assembly's unit
    const r = await stepInMm(d), doc = d.kind === 'assembly' ? d.asm : d.part;
    return { ...r, files: r.files.map((f) => ({ ...f, data: inStepUnit(f.data, doc) })) };
  }
  async function stepInMm(d) {
    if (d.kind === 'assembly') {
      const w = written(d);
      if (ST.useExact && !w.cuts) {
        const r = await exact.call('asmStep', { name: d.asm.name, schema: 'AP242', items: w.asm.instances.map((i) => ({ part: w.asm.parts[i.part].part, matrix: w.world.get(i.id) })) });
        return { files: [{ data: r.text }], note: t('several.step.exact') };
      }
      const solids = w.asm.instances.map((i) => ({ name: i.name, color: /^#[0-9a-f]{6}$/i.test(i.color || '') ? i.color : null, ...assemblyMesh([{ mesh: w.builds.get(i.part).mesh, matrix: w.world.get(i.id) }]) }));
      return { files: [{ data: X.stepFaceted(null, d.name, { solids }).text }], note: t('several.step.asm_faceted') };
    }
    const part = d.part, choice = { includeReference: false };
    const refs = exportBodies(part, d.regen, choice);
    if (refs.none) throw new Error(t('several.err.no_solid'));
    let said = '';
    const addon = !ST.useExact && d.regen.krn && !d.regen.krn.fallback ? krnAddon() : null;
    if (addon) {
      try {
        const r = await krnStep(part, part.name, null, refs.skip);
        if (r.ok) return { files: [{ data: namedStep(r.text, part, d.regen) }], note: t('several.step.exact') };
      } catch { /* the mesh kernel's writer below */ }
      said = t('several.step.fallback') + ' ';
    }
    if (ST.useExact) { const { text } = await exact.call('step', { part, schema: 'AP242' }); return { files: [{ data: namedStep(text, part, d.regen) }], note: t('several.step.exact') }; }
    const SE = await import('./step-exact.js');
    const shown = exportRegen(part, d.regen, choice);
    const out = SE.stepExact(shown, part.name, { schema: 'AP242', segments: part.resolution || 64, faceNames: facePref.get().names ? faceNames(part, shown).labels : null });   // MW.1378
    return { files: [{ data: out.text }], note: said + (out.counts.faceted ? t('several.step.mesh_part', { n: out.counts.faceted, total: out.counts.faces }) : t('several.step.mesh')) };
  }

  async function stl(d) {
    const mesh = d.kind === 'assembly' ? wholeMesh(written(d)) : partMesh(d);
    return { files: [{ data: X.stlBinary(mesh, d.name, { unit: meshUnitPref.get() }) }] };
  }

  async function threeMf(d) {
    const colors = await import('./print-colors-choice.js'), EM = await import('./export-mesh.js');
    if (d.kind === 'assembly') {
      const w = written(d);
      const parts = new Map(Object.entries(w.asm.parts).filter(([pid]) => w.builds.get(pid)?.mesh?.indices.length).map(([pid, p]) => [pid, { name: p.name, mesh: w.builds.get(pid).mesh, color: EM.chosenColor(p.part), see: EM.seeThroughMesh(p.part, w.builds.get(pid), w.builds.get(pid).mesh) }]));
      const items = w.asm.instances.map((i) => ({ pid: i.part, name: i.name, matrix: w.world.get(i.id), color: i.color }));
      const c = await colors.chooseColors3mf({ el, t, colors: items.map((i) => (/^#[0-9a-f]{6}$/i.test(i.color || '') ? i.color : parts.get(i.pid)?.color)), quiet: true });
      for (const i of items) i.color = c.of(/^#[0-9a-f]{6}$/i.test(i.color || '') ? i.color : parts.get(i.pid)?.color);
      for (const p of parts.values()) p.color = c.of(p.color);
      if (c.oneColor) for (const p of parts.values()) p.see = null;
      return { files: [{ data: assembly3mf(d.asm.name, parts, items, c.names, c.filaments, meshUnitPref.get(), { one: colors.asmAsOne() }) }] };
    }
    const mesh = partMesh(d), name = d.name;
    const own = (await import('./threemf-part.js')).part3mf(d.part, d.regen, mesh);   // MW.1359
    const picked = await colors.partColors3mf({ el, t, mesh: own.mesh, name, objects: EM.threeMfBodies({ ...d.part, printObjects: undefined }, d.regen, own.mesh, name, inlaysOf(d.part, d.regen)), bodies: () => EM.threeMfObjects(d.part, d.regen, own.mesh, name, inlaysOf(d.part, d.regen), true), together: { get: () => d.part.printObjects, set: () => {} }, quiet: true, design: { get: () => d.part.filaments } });   // 0.15 MW.796: the part's own numbers
    return { files: [{ data: X.threeMf(own.mesh, name, { ...picked, ...own.options(), unit: meshUnitPref.get() }) }] };
  }

  const drawingOf = (d) => (d.kind === 'assembly' ? d.asm.drawing : d.part.drawing);

  async function flatOf(d) {
    const fl = ST.useExact ? await exact.call('sheetFlat', { part: d.part }) : flatFromRegen(d.part, d.regen);
    const start = d.part.features.find((f) => startsSheet(f) && !f.suppressed);
    return fl?.bends ? { ...fl, bends: orderBends(fl.bends, start?.bendOrder) } : fl;
  }

  /** The sheets of a design's drawing, composed as the drawing editor's PDF button composes them. → { sheets, data } */
  async function sheetsOf(d) {
    const drawing = drawingOf(d);
    await loadWords(drawing.language);
    if (d.kind === 'assembly') {
      const session = mountAsmDrawing({ asm: d.asm, asmBuilds: d.builds, asmPlace: { world: d.world }, M: ST.M }, {});
      if (!session.ready()) throw new Error(t('several.err.no_solid'));
      const data = session.views(drawing), info = session.info(drawing);
      return { data, sheets: composeSheets(data, { name: d.asm.name, drawing, annotate: G.annotateWith(d.asm), material: '', holes: null, model: null, asm: info, mass: asmMass(info.bom) }) };
    }
    const { part, regen } = d;
    let data;
    if (ST.useExact) data = await exact.call('drawing', { part, drawing: { section: drawing.section, views: withFaces(drawing, regen.faces).views, breakouts: drawing.breakouts, ...(drawing.cut ? { cut: drawing.cut } : {}) } });
    else {
      const shown = exportBodies(part, regen, { hidden: false });
      const pieces = drawing.cut && shown.kept.length >= 2 ? shown.kept.map((b) => { const bm = bodyMesh(regen, b.id); return bm && { ...compactMesh(bm), part: b.id }; }).filter(Boolean) : [];
      const bodyWise = pieces.length >= 2;
      const mesh = bodyWise ? { ...shown.mesh, pieces, cut: (viewId) => uncutFor(drawing.cut, viewId) } : shown.mesh;
      data = { ...addReferenceLines(meshViews(mesh, { M: ST.M, section: drawing.section, drawing, faces: regen.faces, faceBody: regen.faceBody }), referenceMesh(part, regen), drawing, regen.faceBody), ...(bodyWise ? { bodies: pieces.map((p) => ({ id: p.part, place: bodyPlace(p.part) })) } : {}), threads: threadNotes(regen.threads) };
    }
    if ((drawing.views || []).some((v) => v.type === 'flat')) {
      try { data.flat = await flatOf(d); } catch (e) { data.flat = null; data.flatError = e?.message || String(e); }
    }
    const holes = partHoles(part, regen), bodies = data.bodies;
    const hatchFor = bodies && drawing.cut ? (id) => hatchOf(drawing.cut, id, bodyPlace(id)) : null;
    return { data, sheets: composeSheets(data, { name: part.name, drawing, annotate: G.annotateWith(part), material: part.material?.name, holes, model: dimModel(part, regen, holes), mass: partMass(part, regen, exportBodies), hatchFor }) };
  }

  /** The stamp a single export writes into a part's drawing (an assembly drawing carries none). */
  function stamped(d, made, format) {
    if (d.kind === 'assembly') return made.sheets;
    return mountStamp({ ctx: { part: d.part, asm: null }, el, status, root: ctx.root, settings, drawingOf: () => d.part.drawing, followStamp: stampOf }).apply(made.sheets, made.data, format);
  }

  async function pdf(d) {
    if (!drawingOf(d)) return { skip: t('several.skip.no_drawing') };
    const made = await sheetsOf(d);
    return { files: [{ data: (await toPdf(stamped(d, made, 'pdf'))).bytes }] };
  }

  async function dxf(d) {
    if (!drawingOf(d)) return { skip: t('several.skip.no_drawing') };
    const made = await sheetsOf(d), sheets = stamped(d, made, 'dxf');
    const M = await import('./drawing-dxf.js');
    return { files: sheets.map((q, i) => ({ data: M.sheetDxf(q, { title: d.name }), sheet: sheets.length > 1 ? t('several.sheet_n', { n: i + 1 }) : '' })) };
  }

  async function flat(d) {
    if (d.kind !== 'part' || !d.part.features.some((f) => startsSheet(f) && !f.suppressed)) return { skip: t('several.skip.not_sheet') };
    const fl = await flatOf(d);
    const fmt = (v) => String(+v.toFixed(3));
    const note = (b) => b.roll ? t('sheet.roll.mark', { r: fmt(b.r) }) : t((b.up ? 'sheet.flat.note_up' : 'sheet.flat.note_down') + (b.no ? '_n' : ''), { no: b.no, angle: fmt(b.angle), r: fmt(b.r) });
    return { files: [{ data: X.dxfFlat(fl, note).text }] };
  }

  const writers = { step, '3mf': threeMf, stl, pdf, dxf, flat };

  // ---------------------------------------------------------------- the window
  const labels = { step: 'STEP', '3mf': '3MF', stl: 'STL', pdf: t('several.format.pdf'), dxf: t('several.format.dxf'), flat: t('several.format.flat') };
  let files = [], running = false, stop = false, table = null, results = null, words = {}, sort = { col: null, dir: 1 };

  const dlg = el('dialog', { className: 'pc-dialog pc-dialog-wide', 'aria-labelledby': 'pc-sv-h', dataset: { severalFiles: '' } });
  const summary = el('p', { className: 'pc-note', dataset: { svSummary: '' }, 'aria-live': 'polite' });
  const rowsEl = el('ul', { className: 'pc-sb-rows list-unstyled', dataset: { svRows: '' } });
  const tableBox = el('div', { className: 'table-responsive', dataset: { svTable: '' } });
  const bar = el('div', { className: 'progress', role: 'progressbar', 'aria-label': t('several.progress_label'), hidden: true }, el('div', { className: 'progress-bar', style: 'width:0%' }));
  const subChk = el('input', { type: 'checkbox', checked: true, dataset: { svSub: '' } });

  const pick = filePicker({ accept: '.json,.zip', keep: SF.keepName, host: () => ctx.fileHost, folderId: 'partcraft-several-files', recurse: () => subChk.checked,
    buttons: { files: t('several.pick_files'), folder: t('several.pick_folder') },
    dataset: { files: 'svPickFiles', folder: 'svPickFolder', filesInput: 'svFiles', folderInput: 'svFolderInput' },
    onList: (list) => addFiles(list), onEmptyFolder: () => { summary.textContent = t('several.folder_empty'); } });

  const fmtChecks = SF.FORMATS.map((k) => ({ k, i: el('input', { type: 'checkbox', checked: k === 'step' || k === '3mf' || k === 'pdf', dataset: { svFormat: k } }) }));
  const pattern = el('input', { type: 'text', className: 'form-control', value: SF.DEFAULT_PATTERN, maxLength: 200, dataset: { svPattern: '' }, 'aria-describedby': 'pc-sv-pattern-help', spellcheck: false });
  const canFolder = !!ctx.fileHost?.pickFolder && (ctx.fileHost.kind === 'desktop' || typeof window.showDirectoryPicker === 'function');
  const toZip = el('input', { type: 'radio', name: 'pc-sv-out', checked: true, dataset: { svOut: 'zip' } });
  const toFolder = el('input', { type: 'radio', name: 'pc-sv-out', disabled: !canFolder, dataset: { svOut: 'folder' } });
  const radio = (input, label) => el('label', { className: 'pc-check' }, input, label);

  const button = (key, label, cls, hidden = false) => el('button', { type: 'button', className: cls, hidden, dataset: { key, ['sv' + key[0].toUpperCase() + key.slice(1)]: '' } }, label);
  const bClose = button('close', t('app.btn.close'), 'pc-btn btn-line btn-xs-cc');
  const bStop = button('stop', t('app.btn.cancel'), 'pc-btn btn-line btn-danger btn-xs-cc', true);
  const bReport = button('report', t('several.save_report'), 'pc-btn btn-line btn-xs-cc', true);
  const bCsv = button('csv', t('several.save_csv'), 'pc-btn btn-line btn-xs-cc', true);
  const bList = button('list', t('several.parts_list'), 'pc-btn btn-line btn-xs-cc');
  const bExport = button('export', t('several.export_all'), 'pc-btn btn-plot btn-xs-cc is-primary');

  const ticked = () => files.filter((f) => f.on);
  const refresh = () => {
    bList.disabled = bExport.disabled = running || !ticked().length;
    for (const n of [pick.bFiles, pick.bFolder, subChk, pattern, toZip, ...fmtChecks.map((c) => c.i)]) n.disabled = running;
    toFolder.disabled = running || !canFolder;
    bClose.hidden = running; bStop.hidden = !running;
  };

  function drawRows() {
    rowsEl.replaceChildren();
    if (!files.length) rowsEl.append(el('li', { className: 'pc-muted' }, t('several.none_picked')));
    for (const f of files) {
      const box = el('input', { type: 'checkbox', checked: f.on, disabled: running, dataset: { svTick: f.name } });
      box.addEventListener('change', () => { f.on = box.checked; refresh(); });
      const r = f.result;
      const li = el('li', { className: 'pc-sb-row' + (r ? ' st-' + r.state : ''), dataset: { svRow: f.name, kind: f.kind, state: r?.state || '' } },
        el('label', { className: 'pc-check' }, box, el('strong', {}, f.name), ' ', el('span', { className: 'pc-muted' }, t('several.kind.' + f.kind) + (r ? ' · ' + t('several.state.' + (words[r.state] || r.state)) : ''))));
      if (r?.lines.length) li.append(el('ul', { className: 'pc-muted', dataset: { svWhy: '' } }, ...r.lines.slice(0, 40).map((x) => el('li', {}, x))));
      rowsEl.append(li);
    }
  }

  async function addFiles(list) {
    const got = await SF.expandDesigns(list);
    for (const f of got.files) if (!files.some((x) => x.name === f.name)) files.push({ ...f, on: true, result: null });
    table = null; results = null; tableBox.replaceChildren(); bCsv.hidden = true; bReport.hidden = true;
    summary.textContent = t('several.picked', { n: files.length }) + (got.others ? ' ' + t('several.others', { n: got.others }) : '');
    drawRows(); refresh();
  }

  function drawTable() {
    tableBox.replaceChildren();
    if (!table) return;
    const num = (v) => (v === null ? '' : v.toLocaleString(locale() === 'en-XA' ? 'en' : locale(), { maximumFractionDigits: 3 }));
    const cols = [
      ['number', t('several.col.number'), (r) => r.number], ['name', t('several.col.name'), (r) => r.name], ['material', t('several.col.material'), (r) => r.material],
      ['massEach', t('several.col.mass_each'), (r) => r.massEach, true], ...table.labels.map((l, k) => ['d' + k, l, (r) => r.per[k], true]),
      ['qty', t('several.col.total'), (r) => r.qty, true], ['usedIn', t('several.col.used_in'), (r) => r.usedIn.join('; ')],
    ];
    const by = cols.find((c) => c[0] === sort.col);
    const rows = by ? [...table.rows].sort((a, b) => {
      const x = by[2](a), y = by[2](b);
      return sort.dir * (by[3] ? (x ?? -Infinity) - (y ?? -Infinity) : String(x).localeCompare(String(y), undefined, { numeric: true }));
    }) : table.rows;
    const head = cols.map(([id, label, , isNum]) => {
      const b = el('button', { type: 'button', className: 'pc-linkbtn', dataset: { svSort: id } }, label);
      b.addEventListener('click', () => { sort = { col: id, dir: sort.col === id ? -sort.dir : 1 }; drawTable(); tableBox.querySelector('[data-sv-sort="' + id + '"]')?.focus(); });
      return el('th', { scope: 'col', className: isNum ? 'text-end' : '', 'aria-sort': sort.col === id ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none' }, b, sort.col === id ? el('i', { className: 'bi ' + (sort.dir > 0 ? 'bi-caret-up-fill' : 'bi-caret-down-fill'), 'aria-hidden': 'true' }) : '');
    });
    const body = rows.map((r) => el('tr', { dataset: { svPart: r.name } }, ...cols.map(([, , get, isNum]) => { const v = get(r); return el('td', { className: isNum ? 'text-end' : '' }, isNum ? num(v) : v); })));
    tableBox.append(el('table', { className: 'table table-sm' },
      el('caption', {}, t('several.table_caption', { parts: table.rows.length, qty: table.qty, mass: table.mass === null ? t('several.mass_unknown') : num(table.mass) + ' g' })),
      el('thead', {}, el('tr', {}, ...head)), el('tbody', {}, ...body)));
  }

  /** One run over the ticked files. `work(design)` does the thing with each design. */
  async function run(work, doneKey, stateWords = {}) {
    running = true; stop = false; results = null; words = stateWords; bar.hidden = false; bReport.hidden = true;
    for (const f of files) f.result = f.on ? { state: 'waiting', lines: [] } : null;
    const list = ticked(), fill = bar.firstElementChild;
    fill.style.width = '0%'; refresh(); drawRows();
    await ctx.ready;
    let at = 0;
    const res = await SF.runFiles(list, async (f) => {
      const text = new TextDecoder().decode(await f.bytes());
      const design = await SF.loadDesign(text, f.name, { build, place });
      return work(design);
    }, {
      shouldStop: () => stop,
      pause: () => new Promise((r) => setTimeout(r, 20)),   // the page paints the progress between two builds
      onState: (i, state, all) => {
        list[i].result = { state, lines: state === 'working' ? [] : all[i].lines };
        if (state !== 'working') at = i + 1;
        fill.style.width = Math.round((at / list.length) * 100) + '%';
        summary.textContent = t('several.working', { n: i + 1, total: list.length, name: list[i].name });
        drawRows();
        rowsEl.children[files.indexOf(list[i])]?.scrollIntoView({ block: 'nearest' });
      },
    });
    res.forEach((r, i) => { list[i].result = { state: r.state, lines: r.lines }; });
    running = false; bar.hidden = true; bStop.disabled = false; results = res;
    const c = (s) => res.filter((r) => r.state === s).length;
    summary.textContent = t(doneKey, { done: c('done'), warnings: c('warning'), failed: c('failed'), notrun: c('notrun') }) + (stop && c('notrun') ? ' ' + t('several.cancelled') : '');
    bReport.hidden = false;
    drawRows(); refresh();
  }

  let lastRun = null;
  async function partsList() {
    const designs = [];
    table = null; bCsv.hidden = true; drawTable();
    await run(async (d) => {
      const items = SF.partsOf(d), left = SF.leftOutOf(d);
      designs.push({ label: d.name, items });
      return { warnings: d.warnings, lines: left ? [t('several.left_out', { n: left })] : [] };
    }, 'several.list_done');
    table = designs.length ? SF.combineParts(designs) : null;
    if (table) { bCsv.hidden = false; drawTable(); }
    lastRun = { title: t('several.report.list'), extra: [summary.textContent] };
    status(summary.textContent);
  }

  async function exportAll() {
    const formats = fmtChecks.filter((c) => c.i.checked).map((c) => c.k);
    if (!formats.length) { summary.textContent = t('several.no_format'); return; }
    const asFolder = toFolder.checked;
    let folder = null;
    const used = new Set(), zip = [];
    if (asFolder) {
      try { folder = await ctx.fileHost.pickFolder({ write: true, id: 'partcraft-several-out' }); } catch { folder = null; }
      if (!folder) { summary.textContent = t('several.no_folder'); return; }
      for (const n of await folder.list({ depth: 1 })) used.add(n.toLowerCase());   // nothing already there is written over
    }
    const put = async (name, data) => {
      const bytes = typeof data === 'string' ? enc.encode(data) : data;
      if (folder) await folder.write(name, bytes); else zip.push({ name, data: bytes });
    };
    const pat = pattern.value.trim() || SF.DEFAULT_PATTERN;
    table = null; bCsv.hidden = true; drawTable();
    await run(async (d) => {
      const r = await SF.exportDesign(d, { formats, pattern: pat, used, writers, put });
      return {
        failed: !r.written.length && r.failed.length > 0,
        warnings: [...d.warnings, ...r.failed, ...(r.written.length ? [] : r.skipped.map((x) => t('several.skipped', { what: x })))],   // a skipped format alone is no warning
        lines: [...(r.written.length ? [t('several.written', { files: r.written.join(', ') }), ...r.skipped.map((x) => t('several.skipped', { what: x }))] : []), ...r.notes],
      };
    }, 'several.export_done', { done: 'written', warning: 'written_warning' });
    let where = '';
    if (folder) where = t('several.in_folder', { name: folder.name });
    else if (zip.length) {
      const name = 'designs-export.zip';   // i18n-ignore: a file name
      download(X.zipStored(zip), name, 'application/zip');
      where = t('several.in_zip', { name, n: zip.length });
    } else where = t('several.nothing_written');
    summary.textContent += ' ' + where;
    lastRun = { title: t('several.report.export'), extra: [summary.textContent] };
    status(summary.textContent);
  }

  bList.addEventListener('click', partsList);
  bExport.addEventListener('click', exportAll);
  bStop.addEventListener('click', () => { stop = true; bStop.disabled = true; summary.textContent = t('several.stopping'); });
  bCsv.addEventListener('click', () => { if (table) download(enc.encode(SF.combinedCsv(table)), 'parts-list-several-files.csv', 'text/csv'); });   // i18n-ignore: a file name
  bReport.addEventListener('click', () => { if (results && lastRun) download(enc.encode(SF.reportText(lastRun.title, results, lastRun.extra, words)), 'several-files-report.txt', 'text/plain'); });   // i18n-ignore: a file name
  bClose.addEventListener('click', () => dlg.close());
  dlg.addEventListener('cancel', (e) => { if (running) e.preventDefault(); });
  dlg.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  dlg.addEventListener('drop', async (e) => { e.preventDefault(); e.stopPropagation(); if (!running) await addFiles(pick.fromDrop(e.dataTransfer?.files)); });
  dlg.addEventListener('close', () => { stop = true; dlg.remove(); });

  dlg.append(
    el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-sv-h' }, t('several.title'))),
    el('div', { className: 'pc-dialog-text' },
      el('p', { className: 'pc-note' }, t('several.intro')),
      el('div', { className: 'd-flex flex-wrap gap-2 mb-2 align-items-center' }, pick.bFiles, pick.bFolder, radio(subChk, t('several.subfolders')), pick.filesIn, pick.folderIn),
      el('p', { className: 'pc-props-sub' }, t('several.formats')),
      el('div', { className: 'd-flex flex-wrap gap-3 mb-2' }, ...fmtChecks.map((c) => radio(c.i, labels[c.k]))),
      el('label', { className: 'pc-mesh-row' }, el('span', {}, t('several.pattern')), pattern),
      el('p', { className: 'pc-muted', id: 'pc-sv-pattern-help' }, t('several.pattern_help', { name: '{name}', config: '{config}', rev: '{rev}', format: '{format}' })),
      el('div', { className: 'd-flex flex-wrap gap-3 mb-2' }, radio(toZip, t('several.to_zip')), radio(toFolder, t('several.to_folder'))),
      bar, summary, rowsEl, tableBox),
    el('div', { className: 'pc-dialog-foot' }, bClose, bStop, bReport, bCsv, bList, bExport));
  ctx.root.append(dlg);
  drawRows(); refresh();
  dlg.showModal();
  return dlg;
}
