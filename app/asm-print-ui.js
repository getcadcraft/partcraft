/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-print-ui.js — 0.13 MW.62: Export › Parts for printing… (the window; the work is in asm-print-plate.js).
 *
 *   openPartsForPrinting(ctx, { baseName, buildFor }) → Promise<{ pick: partKey } | { done: true } | null>
 *       ctx = the assembly tools' context (el, ask, status, download, asm, commitAsm). `pick` asks the caller to let the user click a
 *       face of that part, then open the window again (the window is modal, so the click happens with it closed).
 *   openBodiesForPrinting(ctx, { baseName, bodies }) → the same zip for a part with several bodies (0.14 MW.215)
 *   planFor(asm, buildPart): plates are made for each printer, then each material. A part's printer is the one chosen for it in the
 *       window, else the assembly's, else the one its own file keeps for Check for 3D printing, else none (the typed bed).
 *   setDownFromFace(asm, entry, worldNormal, worldMatrix) → the face normal in the part's own axes (a 16-number column-major matrix)
 */
import { t, locale } from './i18n.js';
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit
import { zipStored } from './print3d.js';
import * as PL from './asm-print-plate.js';
import { exportCopies } from './asm-out.js';
import { compactMesh } from './export.js';
import * as LM from './print-lists.js';   // 0.14 MW.369
import { layAll, wayOf, DRAWN_DOWN } from './print-orient.js';   // 0.16 MW.1437: Lay all down
import { wayPicker } from './print-lay-words.js';

export const f1 = (v) => String(Math.round(v * 10) / 10);
export const clamp = (v, lo, hi, dflt) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt);
export const safe = (s) => String(s || 'plates').replace(/[^\p{L}\p{N}._ -]+/gu, '_').trim().slice(0, 80) || 'plates';
export const svgEl = (tag, attrs = {}) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };

/** A picked face's world normal → the part's own axes (rotation part of a column-major matrix, transposed). */
export function setDownFromFace(worldNormal, m) {
  const n = worldNormal, d = [0, 1, 2].map((i) => m[i * 4] * n[0] + m[i * 4 + 1] * n[1] + m[i * 4 + 2] * n[2]);
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  return d.map((v) => v / l);
}

/** The plan for the settings: what lies how, on which plate. Pure of the DOM; used by the window and by the browser check. */
let fillPart = null;   // 0.16 MW.1113: the part that fills one plate (window only: never written to the file, which keeps 'placed' | 'one')
export const fillKey = () => fillPart;
export const setFill = (k) => { fillPart = k || null; };

export function planFor(asm, buildPart, fill = fillPart) {
  const pr = { ...PL.PRINT_DEFAULTS(), ...(asm.print || {}) }, entries = PL.printParts(asm, { buildPart, extras: true }).filter((e) => e.mesh && e.mesh.indices?.length);
  const rows = entries.map((e) => {
    const cfg = pr.parts?.[e.key] || {}, sug = PL.suggestDown(e.mesh), own = cfg.down || asm.parts[e.key]?.part?.print?.down || null /* 0.16: the part's Lay it down */, down = own || sug.down, turns = cfg.turns || 0;
    const mesh = PL.orientMesh(e.mesh, PL.downRot(down, turns)), box = PL.boxOf(mesh);
    return { e, key: e.key, name: e.name, count: e.count, placed: e.placed, extra: e.extra, skip: !!cfg.skip, picked: !!cfg.down, down, turns, reason: cfg.down && cfg.auto ? t('mw1437.reason.laid') : own ? t('mw62.reason.picked') : sug.reason, mesh, box,
      hand: cfg.down ? !cfg.auto : !!own /* chosen by a person, not by Lay all down */ };
  });
  const fillRow = fill ? rows.find((r) => r.key === fill) : null;   // MW.1113
  const placed = fillRow ? [fillRow] : rows.filter((r) => !r.skip), copies = pr.copies === 'one' ? 1 : null;
  // 0.14 MW.369: a part prints in its own material, else the assembly's; one set of plates for each material
  for (const r of rows) { r.material = pr.parts?.[r.key]?.material || pr.choice?.material || null; r.volume = PL.meshVolumeOf(r.mesh); }
  // 0.15 MW.847: and on its own printer, else the assembly's, else the one its own file keeps; one set of plates for each printer
  const shared = pr.choice?.printer || null;
  for (const r of rows) {
    const chosen = pr.parts?.[r.key]?.printer || null;
    r.filePrinter = LM.cleanPrinter(asm.parts[r.key]?.part?.printChoice?.printer);
    let own = chosen || (shared ? null : r.filePrinter);
    if (own && shared && own.name.toLowerCase() === shared.name.toLowerCase()) own = null;   // the assembly's printer, with the typed bed
    r.printer = own || shared;
    r.bed = own ? [own.bed[0], own.shape === 'round' ? own.bed[0] : own.bed[1]] : pr.bed;
  }
  const by = new Map(rows.map((r) => [r.key, r]));
  const onPrinter = new Map();
  for (const r of placed) { const k = (r.printer ? r.printer.name.toLowerCase() : '') + '|' + r.bed.join('x'); if (!onPrinter.has(k)) onPrinter.set(k, []); onPrinter.get(k).push(r); }
  const plates = [], plateMaterial = [], platePrinter = [], plateBed = [], tooBig = [], tooBigOn = [];
  for (const list of onPrinter.values()) {
    const { bed, printer } = list[0], out = [];
    for (const g of LM.groupByMaterial(list.map((r) => ({ id: r.key, material: r.material })), pr.choice)) {
      if (fillRow) {   // one plate of one part, on its own printer's bed (a round bed is filled inside its largest square)
        const [bw, bd] = bed, round = !!printer && printer.shape === 'round', edge = round ? (bw - bw / Math.SQRT2) / 2 : 0;
        const f = PL.fillPlate({ w: fillRow.box.w, d: fillRow.box.d }, { bedW: bw, bedD: bd, gap: pr.gap, edge, most: 2000 });
        fillRow.fit = f.items.length; fillRow.round = round;
        if (f.items.length) { plates.push(f.items.map((it) => ({ id: fillRow.key, ...it }))); plateMaterial.push(g.material); platePrinter.push(printer); plateBed.push(bed); } else out.push(fillRow.key);
        continue;
      }
      const lay = PL.layPlates(g.items.map((it) => { const r = by.get(it.id); return { id: r.key, w: r.box.w, d: r.box.d, count: copies || r.count }; }), { bedW: bed[0], bedD: bed[1], gap: pr.gap, edge: 0 });
      for (const p of lay.plates) { plates.push(p); plateMaterial.push(g.material); platePrinter.push(printer); plateBed.push(bed); }
      out.push(...lay.tooBig);
    }
    if (out.length) { tooBig.push(...out); tooBigOn.push({ bed, printer, keys: out }); }
  }
  // higher than the printer of a part can print: said, not left out (the plates are laid by width and depth)
  const tall = placed.filter((r) => r.printer && r.box.h > r.printer.bed[2] + 0.01);
  // weight and cost per material, over the copies that go on the plates
  const perMaterial = new Map();
  for (const r of placed) { if (tooBig.includes(r.key)) continue; const k = r.material ? r.material.name.toLowerCase() : ''; const e = perMaterial.get(k) || { material: r.material, volume: 0 }; e.volume += r.volume * (fillRow ? (r.fit || 0) : copies || r.count); perMaterial.set(k, e); }
  const weights = [...perMaterial.values()].map((e) => ({ ...e, ...(e.material ? LM.massAndCost(e.volume, e.material) : { grams: null, cost: null }) }));
  return { print: pr, fill: fillRow ? fillRow.key : null, rows, plates, plateMaterial, platePrinter, plateBed, weights, tooBig: tooBig.map((k) => by.get(k)), tooBigOn: tooBigOn.map((g) => ({ bed: g.bed, printer: g.printer, rows: g.keys.map((k) => by.get(k)) })), tall, by, copyCount: plates.reduce((s, p) => s + p.length, 0) };
}

/** The files for a plan: { name, data, type } (plates: one 3MF or a zip of them; one file per part: a zip). */
export function filesFor(plan, base, format, layout = format === 'stl' ? 'parts' : 'plates') {
  if (layout === 'parts') {
    const rows = plan.rows.filter((r) => !r.skip && !plan.tooBig.includes(r));
    const parts = rows.map((r) => ({ name: r.name, mesh: r.mesh, count: plan.print.copies === 'one' ? 1 : r.count, color: r.e.color, size: r.box }));
    return { name: safe(base) + ' - parts.zip', data: PL.partsZip(parts, format), type: 'application/zip' };
  }
  const several = new Set(plan.plateMaterial.map((m) => (m ? m.name : ''))).size > 1;   // 0.14 MW.369: one plate set for each material
  // 0.15 MW.847: a plate of a named printer says so in its file name and title
  const tag = (k) => (plan.platePrinter[k] ? ' ' + safe(plan.platePrinter[k].name) : '') + (plan.plateMaterial[k] && several ? ' ' + safe(plan.plateMaterial[k].name) : '');
  const plates = plan.plates.map((items, k) => PL.plate3mf(items.map((it) => {
    const r = plan.by.get(it.id), m = it.turned ? PL.orientMesh(r.e.mesh, PL.downRot(r.down, r.turns), 1) : r.mesh;
    return { name: plan.fill || (r.count > 1 && plan.print.copies !== 'one') ? r.name + ' ' + it.copy : r.name, mesh: m, x: it.x, y: it.y };
  }), { name: safe(base) + tag(k) + (plan.plates.length > 1 ? ' plate ' + (k + 1) : '') }));
  if (plates.length === 1) return { name: safe(base) + tag(0) + '.3mf', data: plates[0], type: 'model/3mf' };
  return { name: safe(base) + ' - plates.zip', data: zipStored(plates.map((d, k) => ({ name: safe(base) + tag(k) + ' plate ' + (k + 1) + '.3mf', data: d }))), type: 'application/zip' };
}

const formatOptions = (layout) => (layout === 'parts' ? PL.PART_FORMATS.map((f) => [f, t('mw215.format.' + f)]) : [['3mf', t('mw62.format.3mf')]]);
let kept = null;

export async function openPartsForPrinting(ctx, { baseName, buildPart }) {
  const { el } = ctx, asm = () => ctx.asm;
  const shown = () => exportCopies(asm());   // MW.1479: the plan and the files hold the copies of the chosen saved view; settings are kept in the assembly
  if (!PL.printParts(shown(), { buildPart, extras: true }).length) { ctx.status(t('mw62.none')); return null; }
  // Layout and format stay as chosen while the window is closed for Pick the face.
  let layout = kept?.layout || 'plates', format = kept?.format || '3mf';
  if (!kept) setFill(null);   // MW.1113: the one-part plate is a window choice, not kept in the file
  const runs = kept?.runs || new Map();   // MW.1437: the ranked ways of each part, once Lay all down has run
  kept = null;
  const set = (label, fn) => ctx.commitAsm(label, () => { const a = asm(); a.print = { ...PL.PRINT_DEFAULTS(), ...(a.print || {}), parts: { ...(a.print?.parts || {}) } }; fn(a.print); });
  const setPart = (key, fn) => set(t('mw62.undo'), (p) => { const c = { ...(p.parts[key] || {}) }; fn(c); if (c.turns === 0) delete c.turns; if (!c.down && !c.turns && !c.skip && !c.material && !c.printer && !c.extra) delete p.parts[key]; else p.parts[key] = c; });
  const body = el('div', { className: 'pc-form', dataset: { ppWindow: '1' } });
  const num = (label, attr, value, apply) => {   // made once: the window re-draws the list and the plates, never the field being typed in
    const i = el('input', { type: 'number', className: 'pc-input', value: String(value), step: 'any', inputMode: 'decimal', dataset: { [attr]: '' } });
    PU.boxFor(i, value);
    i.addEventListener('change', () => { apply(PU.boxMm(i.value)); i.value = PU.boxText(asm().print.bed ? (attr === 'ppGap' ? asm().print.gap : attr === 'ppBedW' ? asm().print.bed[0] : asm().print.bed[1]) : value); render(); });
    return el('label', { className: 'pc-field' }, el('span', {}, PU.words(label)), i);
  };
  const sel = (label, attr, opts, value, apply) => {
    const s = el('select', { className: 'pc-select', dataset: { [attr]: '' } }, ...opts.map(([v, l]) => el('option', { value: v, selected: v === value }, l)));
    s.addEventListener('change', () => { apply(s.value); render(); });
    return el('label', { className: 'pc-field' }, el('span', {}, label), s);
  };
  const start = planFor(shown(), buildPart).print;
  const fills = [];   // the printer column, redrawn when the assembly's printer changes
  const listBox = el('div'), tooBigBox = el('div'), prev = el('div', { className: 'pc-pp-plates', style: 'display:flex;flex-wrap:wrap;gap:8px' }), summary = el('p', { className: 'pc-note', role: 'status', dataset: { ppSummary: '' } });
  const gapField = num(t('mw62.gap'), 'ppGap', start.gap, (v) => set(t('mw62.undo'), (p) => { p.gap = clamp(v, 0, 100, p.gap); }));
  const formatField = sel(t('mw62.format'), 'ppFormat', formatOptions(layout), format, (v) => { format = v; });
  const layoutField = sel(t('mw215.layout'), 'ppLayout', [['plates', t('mw215.layout.plates')], ['parts', t('mw215.layout.parts')]], layout, (v) => {
    layout = v;
    const opts = formatOptions(layout);
    if (!opts.some(([f]) => f === format)) format = opts[0][0];
    formatField.querySelector('select').replaceChildren(...opts.map(([f, l]) => el('option', { value: f, selected: f === format }, l)));
  });
  const partsNote = el('p', { className: 'pc-note', dataset: { ppPartsNote: '' } }, t('mw215.parts_note'));
  // 0.14 MW.369: the printer and material of the assembly (copies are kept in the file), a part's own material in the list below
  const lists = LM.loadLists(), keptNow = () => asm().print?.choice || null;
  const opt = (v, l, sel) => el('option', { value: v, selected: !!sel }, l);
  const inList = (arr, k) => k && arr.some((x) => x.name.toLowerCase() === k.name.toLowerCase());
  const printerSel = el('select', { className: 'pc-select', dataset: { ppPrinter: '' } });
  const materialSel = el('select', { className: 'pc-select', dataset: { ppMaterial: '' } });
  const fillChoice = () => {
    const k = keptNow();
    printerSel.replaceChildren(opt('', t('pcc.none'), !k?.printer), ...lists.printers.map((p) => opt(p.name, p.name, k?.printer?.name.toLowerCase() === p.name.toLowerCase())), ...(k?.printer && !inList(lists.printers, k.printer) ? [opt(k.printer.name, t('pcc.kept_only', { name: k.printer.name }), true)] : []));
    materialSel.replaceChildren(opt('', t('pcc.none'), !k?.material), ...lists.materials.map((m) => opt(m.name, m.name, k?.material?.name.toLowerCase() === m.name.toLowerCase())), ...(k?.material && !inList(lists.materials, k.material) ? [opt(k.material.name, t('pcc.kept_only', { name: k.material.name }), true)] : []));
  };
  const useChoice = () => {
    const k = keptNow() || {}, fresh = LM.keepChoice(lists, { printer: printerSel.value, nozzle: k.nozzle, material: materialSel.value });
    if (printerSel.value && !fresh.printer && k.printer?.name.toLowerCase() === printerSel.value.toLowerCase()) { fresh.printer = k.printer; fresh.nozzle = k.nozzle; }
    if (materialSel.value && !fresh.material && k.material?.name.toLowerCase() === materialSel.value.toLowerCase()) fresh.material = k.material;
    if (k.settings) fresh.settings = k.settings;   // MW.788
    for (const key of ['more', 'extras', 'light', 'study']) if (k[key]) fresh[key] = k[key];   // MW.1640, MW.1359
    set(t('pcc.undo'), (p) => { if (Object.keys(fresh).length) p.choice = fresh; else delete p.choice; if (fresh.printer) p.bed = [fresh.printer.bed[0], fresh.printer.shape === 'round' ? fresh.printer.bed[0] : fresh.printer.bed[1]]; });
    const pr = asm().print;
    body.querySelector('[data-pp-bed-w]').value = String(pr.bed[0]); body.querySelector('[data-pp-bed-d]').value = String(pr.bed[1]);
    fillChoice(); fills.forEach((f) => f()); render();
  };
  printerSel.addEventListener('change', useChoice); materialSel.addEventListener('change', useChoice);
  fillChoice();
  const weightBox = el('div', { dataset: { ppWeights: '' } });
  const whichSel = el('select', { className: 'pc-select', dataset: { ppFillPart: '' } });
  whichSel.addEventListener('change', () => { setFill(whichSel.value); render(); });
  const whichField = el('label', { className: 'pc-field' }, el('span', {}, t('mw1113.which')), whichSel);
  // MW.1437: Lay all down, above the list
  const handTick = el('input', { type: 'checkbox', dataset: { ppLayHand: '' } });
  const layBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { ppLayAll: '' } }, t('mw1437.lay_all'));
  const stopBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', hidden: true, dataset: { ppLayStop: '' } }, t('mw1437.stop'));
  const progress = el('span', { className: 'pc-note', role: 'status', dataset: { ppLayProgress: '' } });
  let running = false, stop = false;
  stopBtn.addEventListener('click', () => { stop = true; });
  layBtn.addEventListener('click', async () => {
    if (running) return;
    running = true; stop = false; layBtn.disabled = true; stopBtn.hidden = false;
    const all = handTick.checked;
    try {
      const items = plan.rows.map((r) => ({ key: r.key, name: r.name, mesh: r.e.mesh, current: r.down, picked: r.hand, angle: asm().parts[r.key]?.part?.print?.supportAngle ?? 45 }));
      const done = await layAll(items, { all, stopped: () => stop || !body.isConnected, progress: (i, n, name) => { progress.textContent = t('mw1437.progress', { i: i + 1, n, name }); } });
      if (!body.isConnected) return;
      if (!done) { progress.textContent = t('mw1437.stopped'); return; }
      for (const d of done) runs.set(d.key, d);
      const changes = done.filter((d) => !d.kept && !d.tooLarge).map((d) => ({ key: d.key, down: d.best, auto: true }));
      if (changes.length) set(t('mw1437.undo'), (p) => PL.setDowns(p, changes));   // one Undo step for every part
      progress.textContent = t('mw1437.done', { n: changes.length, kept: done.filter((d) => d.kept).length, large: done.filter((d) => d.tooLarge).length });
      render();
    } finally { running = false; layBtn.disabled = false; stopBtn.hidden = true; }
  });
  const layBar = el('div', { className: 'pc-field' }, el('span', {}, layBtn, ' ', stopBtn), el('label', { className: 'pc-check' }, handTick, t('mw1437.hand')), progress);
  body.append(el('p', { className: 'pc-note' }, t('mw62.intro')), layBar, listBox,
    el('label', { className: 'pc-field' }, el('span', {}, t('pcc.printer')), printerSel), el('label', { className: 'pc-field' }, el('span', {}, t('pcc.material')), materialSel),
    ...(lists.printers.length ? [] : [el('p', { className: 'pc-note', dataset: { ppNoPrinters: '' } }, t('pcc.empty_lists'))]),
    el('p', { className: 'pc-note' }, t('mw847.bed_note')),
    num(t('mw62.bed_w'), 'ppBedW', start.bed[0], (v) => set(t('mw62.undo'), (p) => { p.bed = [clamp(v, 10, 5000, p.bed[0]), p.bed[1]]; })),
    num(t('mw62.bed_d'), 'ppBedD', start.bed[1], (v) => set(t('mw62.undo'), (p) => { p.bed = [p.bed[0], clamp(v, 10, 5000, p.bed[1])]; })),
    gapField,
    sel(t('mw62.copies'), 'ppCopies', [['placed', t('mw62.copies.placed')], ['one', t('mw62.copies.one')], ['fill', t('mw1113.copies.fill')]], fillKey() ? 'fill' : start.copies, (v) => {
      if (v === 'fill') { if (!fillKey()) setFill(plan.rows[0]?.key); } else { setFill(null); set(t('mw62.undo'), (p) => { p.copies = v; }); }
    }),
    whichField,
    layoutField, formatField, partsNote,
    tooBigBox, prev, weightBox, summary);
  // The list is built once and updated in place: a field that is left (and so fires its change) must not replace the button being pressed.
  let plan = planFor(shown(), buildPart);
  const rowEls = new Map();
  const table = el('table', { className: 'pc-table', dataset: { ppList: '' } },
    el('thead', {}, el('tr', {}, ...['mw62.col.use', 'mw62.col.part', 'mw62.col.count', 'mw62.col.size', 'pcc.printer', 'pcc.col.material', 'mw62.col.how'].map((k) => el('th', {}, PU.words(t(k)))))));
  const tb = el('tbody');
  let built = '';   // the parts the list was made for: a part with extras only leaves it when they are cleared (MW.1388)
  const keysOf = () => plan.rows.map((r) => r.key).join();
  const buildRows = () => {
  built = keysOf(); rowEls.clear(); fills.length = 0; tb.replaceChildren();
  for (const r0 of plan.rows) {
    const key = r0.key, cur = () => plan.by.get(key);
    const use = el('input', { type: 'checkbox', dataset: { ppSkip: key }, 'aria-label': t('mw62.col.use') });
    use.addEventListener('change', () => { setPart(key, (c) => { if (use.checked) delete c.skip; else c.skip = true; }); render(); });
    const bt = (label, attr, fn) => { const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { [attr]: key } }, label); b.addEventListener('click', fn); return b; };
    const matSel = el('select', { className: 'pc-select', dataset: { ppPartMaterial: key } });
    const fillMat = () => { const own = asm().print?.parts?.[key]?.material || null; matSel.replaceChildren(opt('', t('pcc.body.same'), !own), ...lists.materials.map((m) => opt(m.name, m.name, own?.name.toLowerCase() === m.name.toLowerCase())), ...(own && !inList(lists.materials, own) ? [opt(own.name, t('pcc.kept_only', { name: own.name }), true)] : [])); };
    fillMat();
    matSel.addEventListener('change', () => { const m = lists.materials.find((x) => x.name === matSel.value) || asm().print?.parts?.[key]?.material; setPart(key, (c) => { if (!matSel.value) delete c.material; else if (m) c.material = { ...m }; }); render(); });
    const prSel = el('select', { className: 'pc-select', dataset: { ppPartPrinter: key }, 'aria-label': t('mw847.part_printer', { name: r0.name }) });
    const fillPr = () => {
      const own = asm().print?.parts?.[key]?.printer || null, shared = asm().print?.choice?.printer || null, file = cur().filePrinter;
      const same = shared ? t('mw847.same_named', { name: shared.name }) : file ? t('mw847.file_named', { name: file.name }) : t('mw847.same');
      prSel.replaceChildren(opt('', same, !own), ...lists.printers.map((p) => opt(p.name, p.name, own?.name.toLowerCase() === p.name.toLowerCase())), ...(own && !inList(lists.printers, own) ? [opt(own.name, t('pcc.kept_only', { name: own.name }), true)] : []));
    };
    fillPr(); fills.push(fillPr);
    prSel.addEventListener('change', () => { const p = lists.printers.find((x) => x.name === prSel.value) || asm().print?.parts?.[key]?.printer; setPart(key, (c) => { if (!prSel.value) delete c.printer; else if (p) c.printer = { ...p }; }); render(); });
    // MW.1388: placed copies, and beside them a box for the extras printed on top of them
    const placedOut = el('span', { dataset: { ppPlaced: key } });
    const extraBox = el('input', { type: 'number', className: 'pc-input', min: '0', max: String(PL.EXTRA_MAX), step: '1', inputMode: 'numeric', style: 'width:4.5em', dataset: { ppExtra: key }, 'aria-label': t('mw1388.extra_for', { name: r0.name }) });
    extraBox.addEventListener('change', () => { if (!cur()) return;   // its row already left the list
      const e = cur().e, n = Math.min(PL.EXTRA_MAX, Math.max(0, Math.floor(Number(extraBox.value) || 0))); if (n !== e.extra) ctx.commitAsm(t('mw1388.undo'), () => PL.setExtra(asm(), e.pids, key, n)); render(); });   // unchanged: no undo step
    const size = el('td'), why = el('span', { className: 'pc-note', dataset: { ppReason: key } }), lay = el('div', { dataset: { ppWayBox: key } });
    const tr = el('tr', { dataset: { ppRow: key } }, el('td', {}, use), el('td', {}, r0.name), el('td', {}, placedOut, el('label', { className: 'pc-note', style: 'display:block;white-space:nowrap' }, t('mw1388.extra'), ' ', extraBox)), size, el('td', {}, prSel), el('td', {}, matSel),
      el('td', {}, why, bt(t('mw62.turn'), 'ppTurn', () => { setPart(key, (c) => { c.turns = ((c.turns || 0) + 1) % 4; }); render(); }),
        bt(t('mw62.flip'), 'ppFlip', () => { const d = cur().down; setPart(key, (c) => { c.down = d.map((v) => (v === 0 ? 0 : -v)); }); render(); }),
        bt(t('mw62.pick'), 'ppPick', () => { pickKey = key; body.closest('dialog')?.querySelector('button[data-key="pick"]')?.click(); }), lay));
    rowEls.set(key, { tr, use, size, why, lay, placedOut, extraBox });
    tb.append(tr);
  }
  };
  buildRows();
  table.append(tb); listBox.replaceChildren(table);
  function render() {
    plan = planFor(shown(), buildPart);
    const pr = plan.print;
    if (keysOf() !== built) buildRows();
    whichField.hidden = !fillKey();
    if (fillKey()) whichSel.replaceChildren(...plan.rows.map((r) => opt(r.key, r.name, r.key === fillKey())));
    for (const r of plan.rows) {
      const e = rowEls.get(r.key); if (!e) continue;
      e.use.checked = !r.skip;
      e.placedOut.textContent = t('mw1388.placed', { n: r.placed });
      e.extraBox.value = r.extra ? String(r.extra) : '';
      e.size.textContent = f1(r.box.w) + ' × ' + f1(r.box.d) + ' × ' + f1(r.box.h) + (plan.tooBig.includes(r) ? ' ' + t('mw62.too_big_mark') : '');
      e.why.textContent = r.reason + ' ';
      drawWay(e.lay, r);
      e.tr.dataset.ppDown = r.down.map((v) => v.toFixed(3)).join(','); e.tr.dataset.ppH = String(+r.box.h.toFixed(3));
    }
    const tooBigText = (g) => PU.say(t, 'mw62.too_big', { names: g.rows.map((r) => r.name).join(', '), w: g.bed[0], d: g.bed[1] }, { w: 'len', d: 'len' }) + (g.printer ? ' ' + t('mw847.printer_is', { name: g.printer.name }) : '');
    tooBigBox.replaceChildren(...(plan.tooBig.length ? [el('div', { dataset: { ppTooBig: plan.tooBig.map((r) => r.key).join(',') } }, ...plan.tooBigOn.map((g) => el('p', { className: 'pc-note' }, tooBigText(g))))] : []),
      ...(plan.tall.length ? [el('p', { className: 'pc-note', dataset: { ppTall: plan.tall.map((r) => r.key).join(',') } }, t('mw847.tall', { names: plan.tall.map((r) => r.name + ' (' + r.printer.name + ')').join(', ') }))] : []));
    prev.dataset.ppPlates = String(plan.plates.length);
    prev.dataset.ppPlateMaterials = plan.plateMaterial.map((m) => (m ? m.name : '')).join('|');
    weightBox.replaceChildren(...(plan.weights.some((w) => w.material) ? [el('table', { className: 'pc-table', dataset: { ppWeightRows: String(plan.weights.length) } },
      el('thead', {}, el('tr', {}, ...['pcc.col.material', 'pcc.col.volume', 'pcc.col.weight', 'pcc.col.cost'].map((k) => el('th', {}, t(k))))),
      el('tbody', {}, ...plan.weights.map((w) => el('tr', { dataset: { ppWeight: w.material ? w.material.name : '' } }, el('td', {}, w.material ? w.material.name : t('pcc.none')), el('td', {}, f1(w.volume / 1000) + ' cm³'), el('td', {}, w.grams === null ? '–' : f1(w.grams) + ' g'), el('td', {}, w.cost === null ? '–' : String(Math.round(w.cost * 100) / 100)))))), el('p', { className: 'pc-note' }, t('pcc.weight_how'))] : []));
    prev.replaceChildren();
    plan.plates.forEach((items, k) => {
      const bed = plan.plateBed[k], printer = plan.platePrinter[k];
      // 0.15 MW.847: a heading for each printer's plates, when a plate has a named printer
      const same = (j) => plan.platePrinter[j]?.name === printer?.name && plan.plateBed[j].join() === bed.join();
      if (plan.platePrinter.some(Boolean) && (k === 0 || !same(k - 1))) prev.append(el('h4', { className: 'pc-note', style: 'flex-basis:100%;margin:4px 0 0;font-weight:600', dataset: { ppGroup: printer ? printer.name : '' } },
        PU.say(t, 'mw847.group', { name: printer ? printer.name : t('mw847.group_none'), w: bed[0], d: bed[1], n: plan.plates.filter((_, j) => same(j)).length }, { w: 'len', d: 'len' })));
      const svg = svgEl('svg', { viewBox: `0 0 ${bed[0]} ${bed[1]}`, width: 150, height: Math.max(40, Math.round(150 * bed[1] / bed[0])), 'data-pp-plate': String(k + 1), role: 'img', 'aria-label': t('mw62.plate', { n: k + 1 }) });
      svg.append(svgEl('rect', { x: 0, y: 0, width: bed[0], height: bed[1], fill: 'none', stroke: 'currentColor', 'stroke-width': Math.max(bed[0], bed[1]) / 150 }));
      for (const it of items) {
        const r = plan.by.get(it.id), w = it.turned ? r.box.d : r.box.w, d = it.turned ? r.box.w : r.box.d;
        svg.append(svgEl('rect', { x: it.x, y: bed[1] - it.y - d, width: w, height: d, fill: 'currentColor', 'fill-opacity': 0.25, stroke: 'currentColor', 'stroke-width': Math.max(bed[0], bed[1]) / 300, 'data-pp-item': it.id, 'data-pp-copy': it.copy }));
      }
      prev.append(el('figure', { style: 'margin:0' }, svg, el('figcaption', { className: 'pc-note' }, t('mw62.plate', { n: k + 1 }) + (printer ? ' · ' + printer.name : '') + (plan.plateMaterial[k] ? ' · ' + plan.plateMaterial[k].name : ''))));
    });
    const each = layout === 'parts', files = plan.rows.filter((r) => !r.skip && !plan.tooBig.includes(r)).length;
    gapField.hidden = each; prev.hidden = each; partsNote.hidden = !each;
    prev.style.display = each ? 'none' : 'flex';
    summary.textContent = plan.fill && !each ? t('mw1113.fill_summary', { name: plan.by.get(plan.fill).name, n: plan.copyCount })
      : each ? t('mw215.summary', { parts: files, copies: plan.copyCount })
      : t('mw62.summary', { parts: files, copies: plan.copyCount, plates: plan.plates.length });
    const dl = body.closest('dialog')?.querySelector('button[data-key="download"]');
    if (dl) dl.disabled = !plan.copyCount;
  }
  let pickKey = null;
  /** MW.1437: the way chosen for one part after Lay all down, and the list to choose another. */
  function drawWay(box, r) {
    const run = runs.get(r.key);
    if (!run) { box.replaceChildren(); return; }
    if (run.tooLarge) { box.replaceChildren(el('p', { className: 'pc-note', dataset: { ppWayLarge: r.key } }, t('mw1437.too_large'))); return; }
    const num = (v, p = 1) => v.toLocaleString(locale() === 'en-XA' ? 'en' : locale(), { maximumFractionDigits: p });
    const pick = wayPicker({ el, t, num, ways: run.ways, down: r.down, label: t('mw1437.way_of', { name: r.name }), choose: (down) => { setPart(r.key, (c) => { c.down = [...down]; delete c.auto; }); render(); } });
    pick.select.dataset.ppWay = r.key;
    const now = wayOf(run.ways, r.down);
    box.replaceChildren(pick.select, el('p', { className: 'pc-note', dataset: { ppWayWords: r.key, ppWaySupport: now ? String(Math.round(now.support)) : '' } }, pick.words, r.hand ? el('strong', { dataset: { ppWayHand: r.key } }, ' ' + t('mw1437.by_hand')) : ''));
  }
  render();
  const answer = ctx.ask({ title: t('mw62.title'), body, wide: true, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['pick', '', 'pc-btn btn-line btn-xs-cc'], ['download', t('mw62.download'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  queueMicrotask(() => { const d = body.closest('dialog'); const pk = d?.querySelector('button[data-key="pick"]'); if (pk) pk.hidden = true; const dl = d?.querySelector('button[data-key="download"]'); if (dl) dl.disabled = !planFor(shown(), buildPart).copyCount; });
  const key = await answer;
  if (key === 'pick' && pickKey) { kept = { layout, format, runs }; return { pick: pickKey }; }
  if (key !== 'download') return null;
  const fin = planFor(shown(), buildPart);
  if (!fin.copyCount) { ctx.status(t('mw62.nothing')); return null; }
  const f = filesFor(fin, baseName, format, layout);
  ctx.download(f.data, f.name, f.type);
  if (layout === 'plates' && ctx.commitAsm && asm().print?.plates !== fin.plates.length) set(t('mw1490.undo.plates'), (p) => { p.plates = fin.plates.length; });   // 0.16 MW.1490: the file list counts them
  const counts = { file: f.name, parts: fin.rows.filter((r) => !r.skip && !fin.tooBig.includes(r)).length, copies: fin.copyCount, plates: fin.plates.length };
  ctx.status((layout === 'parts' ? t('mw215.done.' + (format === 'glb' ? 'glb' : 'mm'), counts) : t('mw62.done', counts)) + fin.tooBigOn.map((g) => ' ' + t('mw62.too_big', { names: g.rows.map((r) => r.name).join(', '), w: g.bed[0], d: g.bed[1] })).join(''));
  return { done: true, file: f.name };
}

/**
 * 0.14 MW.215: one file per body of a single part, in a zip. `bodies` [{ name, color, mesh }] in the part's axes (Y up);
 * every body stays where it is modeled (turned Z up), so the files fit together again.
 */
export function bodiesZip(bodies, base, format) {
  const parts = bodies.map((b) => {
    let m = compactMesh(b.mesh);
    if (b.down) {   // MW.1437: this body turned its own way and set on the bed (Z up, from 0,0,0)
      const laid = PL.orientMesh(m, PL.downRot(b.down));
      return { name: b.name, color: b.color, count: 1, size: PL.boxOf(laid), mesh: laid };
    }
    const P = m.positions, pos = new Float32Array(P.length), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i += 3) {
      pos[i] = P[i]; pos[i + 1] = -P[i + 2]; pos[i + 2] = P[i + 1];
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); }
    }
    return { name: b.name, color: b.color, count: 1, size: { w: hi[0] - lo[0], d: hi[1] - lo[1], h: hi[2] - lo[2] }, mesh: { positions: pos, indices: m.indices } };
  });
  return { name: safe(base) + ' - parts.zip', data: PL.partsZip(parts, format), type: 'application/zip' };
}

export async function openBodiesForPrinting(ctx, { baseName, bodies, left = 0, reference = 0 }) {
  const { el } = ctx;
  let format = 'stl';
  const s = el('select', { className: 'pc-select', dataset: { ppFormat: '' } }, ...formatOptions('parts').map(([v, l]) => el('option', { value: v }, l)));
  s.addEventListener('change', () => { format = s.value; });
  const body = el('div', { className: 'pc-form', dataset: { ppBodies: String(bodies.length) } },
    el('p', { className: 'pc-note', dataset: { ppBodiesNote: bodies.some((b) => b.down) ? 'each' : 'place' } }, t(bodies.some((b) => b.down) ? 'mw1437.bodies.intro' : 'mw215.bodies.intro', { n: bodies.length })),
    el('ul', {}, ...bodies.map((b) => el('li', {}, b.name))),
    el('label', { className: 'pc-field' }, el('span', {}, t('mw62.format')), s));
  const key = await ctx.ask({ title: t('mw62.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['download', t('mw62.download'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (key !== 'download') return null;
  const f = bodiesZip(bodies, baseName, format);
  ctx.download(f.data, f.name, f.type);
  ctx.status(t('mw215.bodies.done.' + (format === 'glb' ? 'glb' : 'mm'), { file: f.name, n: bodies.length }) + (left ? ' ' + t('app.export.hidden_left_out', { n: left }) : '') + (reference ? ' ' + t('refbody.left_out', { n: reference }) : ''));   // reference: 0.14 MW.248
  return { done: true, file: f.name };
}
