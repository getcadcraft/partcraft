/* SPDX-License-Identifier: Apache-2.0 */
/**
 * nest-ui.js — Nest flat parts on sheets (0.6 LC.17, session `lc-make`): Export › Nest flat parts on sheets…, and the
 * sheet metal panel's Flat pattern › Nest on sheets…. The engine is the shared one (nest/nest.js, a copy of the repo's
 * lib/nest written only by tools/nest/sync.mjs); this file is the dialog and the few DOM-free helpers it needs.
 *
 *   flatToPart(flat, name, qty) → { name, loops, qty } | null   a flat pattern (sheet-flat.js) as a nesting part: its outline
 *     with every hole and relief (loopsFromSegs → partsFromLoops; the largest outline when the pieces make several)
 *   outlineParts(dxfText, base) → { parts: [{ name, loops, qty }], notes: [words], scale }   closed outlines of a DXF (a
 *     CadCraft drawing saved as DXF, any cutter file), in mm (inches, cm and m converted; no units said = mm, noted)
 *   readQuote(raw) → { price, speed, pierce } ('' = not given) · summary(job, quote) adds cut length, pierces, scrap, cost and cut time
 *   GRAINS ('', 'along', 'across') → the engine's grain angle · TURNS · readSettings(raw) → settings (numbers clamped)
 *   runNest(parts, settings) → the engine's result · summary(result, settings) → [[label, value]] rows
 *   openNest(ctx, parts) → Promise   the dialog; ctx = { ask, el, btn, download(text, name, type), fileBase(), status }
 * Units are mm (PartCraft's). Parts keep their bends' direction only when they are not mirrored, so mirroring is off unless
 * asked for (a flat pattern laid mirrored bends the other way).
 */
import { nest, nestDxf, readOutlines, loopsFromSegs, partsFromLoops, regionArea, flatten } from './nest/nest.js';
import { nestWithStock, applyJob, stockCsv, stockFromCsv, newStock, jobReport } from './nest/nest-stock.js';
import { nestFigures, nestQuote } from './nest/nest-cost.js';
import { t } from './i18n.js';

export const GRAINS = { '': null, along: 0, across: Math.PI / 2 };
export const TURNS = [0, 180, 90, 45, 15];
export const DEFAULTS = { kind: 'plate', w: 2500, h: 1250, count: 0, margin: 10, spacing: 5, step: 90, mirror: false, material: '', thickness: 0, useStock: true, saveRemnants: true };
const clamp = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

export function readSettings(raw = {}) {
  const s = { ...DEFAULTS, ...raw };
  return {
    kind: s.kind === 'roll' ? 'roll' : 'plate',
    w: clamp(s.w, 1, 1e6, DEFAULTS.w), h: clamp(s.h, 1, 1e6, DEFAULTS.h),
    count: Math.floor(clamp(s.count, 0, 9999, 0)),
    margin: clamp(s.margin, 0, 1e4, DEFAULTS.margin), spacing: clamp(s.spacing, 0, 1e4, DEFAULTS.spacing),
    step: TURNS.includes(Number(s.step)) ? Number(s.step) : DEFAULTS.step, mirror: !!s.mirror,
    material: String(s.material ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80), thickness: clamp(s.thickness, 0, 1e4, 0),
    useStock: s.useStock !== false, saveRemnants: s.saveRemnants !== false,   // 0.7 SU.755: the offcut stock (nest/nest-stock.js)
  };
}

/** The person's plate price, cutting speed (mm a minute) and pierce time (seconds); '' = not given. Nothing has a default. */
export function readQuote(raw) {
  const v = (x, hi) => (x === '' || x === null || x === undefined || !(Number(x) >= 0) ? '' : Math.min(hi, Number(x)));
  return { price: v(raw?.price, 1e9), speed: v(raw?.speed, 1e7) || '', pierce: v(raw?.pierce, 1e5) };
}
const QUOTE_KEY = 'partcraft.nest.quote';
const loadQuote = () => { try { return readQuote(JSON.parse(localStorage.getItem(QUOTE_KEY) || '{}')); } catch { return readQuote(); } };
const saveQuote = (q) => { try { localStorage.setItem(QUOTE_KEY, JSON.stringify(q)); } catch { /* not remembered */ } };

export function flatToPart(flat, name, qty = 1) {
  if (!flat?.segs?.length) return null;
  const { loops } = loopsFromSegs(flat.segs, 1e-4);
  const parts = partsFromLoops(loops);
  if (!parts.length) return null;
  parts.sort((a, b) => regionArea(b.loops) - regionArea(a.loops));
  return { name, loops: parts[0].loops, qty: Math.max(1, Math.floor(qty)), grain: '' };
}

const SCALE = { mm: 1, '': 1, in: 25.4, cm: 10, m: 1000 };
export function outlineParts(text, base = 'Part') {
  const r = readOutlines(text);
  const k = SCALE[r.units] ?? 1;
  const notes = [];
  if (!r.units) notes.push(t('nest.dxf.no_units'));
  else if (k !== 1) notes.push(t('nest.dxf.units', { units: t('nest.unit.' + r.units) }));
  for (const n of r.notes) {
    const [kind, what, count] = n.split(':');
    if (kind === 'open') notes.push(t('nest.dxf.open', { n: +what }));
    else if (kind === 'skipped') notes.push(t('nest.dxf.skipped', { kind: what, n: +count }));
  }
  const parts = r.parts.map((p, i) => ({ name: base + ' ' + (i + 1), loops: p.loops.map((l) => l.map((q) => ({ x: q.x * k, y: q.y * k, ...(q.b ? { b: q.b } : {}) }))), qty: 1, grain: '' }));
  return { parts, notes, scale: k };
}

export function runNest(parts, settings, opts = {}) {
  const s = readSettings(settings);
  const sheet = s.kind === 'roll' ? { h: s.h, margin: s.margin } : { w: s.w, h: s.h, margin: s.margin, count: s.count > 0 ? s.count : Infinity };
  const list = parts.filter((p) => p.qty > 0).map((p, i) => ({ id: 'n' + i, name: p.name, loops: p.loops, qty: p.qty, grain: GRAINS[p.grain || ''] ?? null, turn: true, mirror: s.mirror }));
  // with a stock list (plates only; a roll leaves no remnant): remnants first, then new plates; the job is a nest() result
  if (opts.stock && s.kind === 'plate' && (s.useStock || s.saveRemnants)) {
    const result = nestWithStock(list, opts.stock, sheet, { spacing: s.spacing, step: s.step, timeLimit: opts.timeLimit ?? 4000, tries: opts.tries, material: s.material, thickness: s.thickness, useStock: s.useStock });
    return { result, sheet, settings: s, stocked: true };
  }
  const L = globalThis.ccAboutLog, job = L?.step?.(L.word('shell.actlog.step.job.done', { name: L.word('shell.actlog.step.nest') }));   // MW.1481: Help > Activity log
  const result = nest(list, sheet, { spacing: s.spacing, step: s.step, timeLimit: opts.timeLimit ?? 4000, tries: opts.tries });
  job?.end();
  return { result, sheet, settings: s };
}

const fmt = (v, dp = 1) => String(+Number(v).toFixed(dp));
export function summary({ result, sheet, settings, stocked }, quote = {}) {
  const rows = [];
  if (settings.kind === 'roll') rows.push([t('nest.r.length'), t('nest.r.mm', { v: fmt(result.length) })]);
  else rows.push([t('nest.r.sheets'), String(result.sheets.length)], [t('nest.r.last'), t('nest.r.mm', { v: fmt(result.sheets.at(-1)?.used || 0) })]);
  rows.push([t('nest.r.placed'), String(result.placed.length)], [t('nest.r.efficiency'), t('nest.r.pct', { v: fmt(result.efficiency * 100) })]);
  if (result.unplaced.length) {
    const names = [...new Set(result.unplaced.map((u) => u.name))];
    rows.push([t('nest.r.unplaced'), t('nest.r.unplaced_v', { n: result.unplaced.length, names: names.join(', ') })]);
  }
  const f = nestFigures(result, sheet || { w: settings.kind === 'roll' ? Infinity : settings.w, h: settings.h }, { keep: !!stocked && settings.saveRemnants });
  rows.push([t('nest.r.cut'), t('nest.r.mm', { v: fmt(f.cutLength) })], [t('nest.r.pierces'), String(f.pierces)], [t('nest.r.scrap'), t('nest.r.pct', { v: fmt(f.scrapPct) })]);
  if (f.keptArea > 0) rows.push([t('nest.r.kept'), t('nest.r.pct', { v: fmt(f.keptPct) })]);
  const given = readQuote(quote), q = nestQuote(f, given);
  if (q.cost !== null) rows.push([t('nest.r.cost'), t('nest.r.cost_v', { n: f.newPlates, price: given.price.toFixed(2), cost: q.cost.toFixed(2) })]);
  if (q.timeMin !== null) rows.push([t('nest.r.time'), q.pierceMin === null ? t('nest.r.time_cut', { min: fmt(q.cutMin) }) : t('nest.r.time_v', { min: fmt(q.timeMin), cut: fmt(q.cutMin), pierce: fmt(q.pierceMin) })]);
  return rows;
}

// ------------------------------------------------------------------------------------------------ the dialog

const SVG = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };

function preview({ result, sheet, settings }) {
  const shapes = result.sheetShapes || null;
  const n = Math.max(1, result.sheets.length);
  const dims = Array.from({ length: n }, (_, s) => ({ w: shapes?.[s]?.w ?? (settings.kind === 'roll' ? Math.max(result.length, 1) : sheet.w), h: shapes?.[s]?.h ?? sheet.h }));
  const W = Math.max(...dims.map((d) => d.w)), H = Math.max(...dims.map((d) => d.h)), gap = H * 0.08;
  const total = dims.reduce((a, d) => a + d.h + gap, 0);
  const svg = svgEl('svg', { viewBox: `${-gap / 2} ${-gap / 2} ${W + gap} ${total}`, class: 'pc-flat-svg pc-nest-svg', role: 'img', 'data-nest-svg': '1' });
  svg.setAttribute('aria-label', t('nest.preview_label', { n, w: fmt(W, 0), h: fmt(H, 0) }));
  let top = 0;
  for (let s = 0; s < n; s++) {
    const { w, h } = dims[s], oy = top + h;   // sheet s, y up
    const outline = shapes?.[s]?.loops;
    if (outline) svg.append(svgEl('path', { d: outline.map((l) => 'M' + flatten(l, H / 2000).map((q) => fmt(q.x, 3) + ' ' + fmt(oy - q.y, 3)).join('L') + 'Z').join(''), class: 'pc-nest-sheet', 'fill-rule': 'evenodd' }));
    else svg.append(svgEl('rect', { x: 0, y: top, width: w, height: h, class: 'pc-nest-sheet' }));
    const d = [];
    for (const p of result.placed) if (p.sheet === s) for (const l of p.loops) { const f = flatten(l, H / 2000); d.push('M' + f.map((q) => fmt(q.x, 3) + ' ' + fmt(oy - q.y, 3)).join('L') + 'Z'); }
    if (d.length) svg.append(svgEl('path', { d: d.join(''), class: 'pc-flat-cut pc-nest-part', 'fill-rule': 'evenodd' }));
    top += h + gap;
  }
  return svg;
}

export async function openNest(ctx, parts0 = []) {
  const { el, btn, ask } = ctx;
  const parts = parts0.map((p) => ({ ...p }));
  let settings = readSettings();
  let last = null;
  let stock = ctx.getStock?.() || newStock();   // 0.7 SU.755: the offcut stock, saved with the part or assembly file
  let committed = false;
  let quote = loadQuote();
  const body = el('div', { className: 'pc-nest', dataset: { nest: '1' } });
  const listBox = el('div', { className: 'pc-nest-parts' });
  const notesBox = el('div', { className: 'pc-nest-notes', 'aria-live': 'polite' });
  const outBox = el('div', { className: 'pc-nest-out', 'aria-live': 'polite' });
  let uid = 0;
  const id = () => 'pc-nest-' + (++uid);
  const num = (value, onchange, attrs = {}) => { const i = el('input', { type: 'number', className: 'pc-input', value: String(value), id: id(), ...attrs }); i.addEventListener('change', () => onchange(i.value)); return i; };
  const labelled = (label, input) => el('label', { className: 'pc-nest-field', htmlFor: input.id }, el('span', {}, label), input);
  const select = (opts, value, onchange) => { const s = el('select', { className: 'pc-select', id: id() }, ...opts.map(([v, l]) => el('option', { value: v, selected: String(v) === String(value) }, l))); s.addEventListener('change', () => onchange(s.value)); return s; };

  function renderParts() {
    listBox.replaceChildren();
    if (!parts.length) { listBox.append(el('p', { className: 'pc-props-sub' }, t('nest.parts.none'))); return; }
    const rows = parts.map((p, i) => el('tr', { dataset: { nestPart: String(i) } },
      el('td', {}, p.name),
      el('td', {}, num(p.qty, (v) => { p.qty = Math.floor(clamp(v, 0, 999, 1)); }, { min: 0, max: 999, step: 1, 'aria-label': t('nest.parts.qty_of', { name: p.name }), dataset: { nestQty: String(i) } })),
      el('td', {}, select([['', t('nest.grain.none')], ['along', t('nest.grain.along')], ['across', t('nest.grain.across')]], p.grain || '', (v) => { p.grain = v; })),
      el('td', {}, btn(t('nest.parts.remove'), () => { parts.splice(i, 1); renderParts(); }, 'pc-btn btn-line btn-danger btn-xs-cc', { title: t('nest.parts.remove_title', { name: p.name }) }))));
    listBox.append(el('table', { className: 'pc-bom pc-nest-table' },
      el('thead', {}, el('tr', {}, el('th', {}, t('nest.parts.name')), el('th', {}, t('nest.parts.qty')), el('th', {}, t('nest.parts.grain')), el('th', {}, ''))),
      el('tbody', {}, ...rows)));
  }

  const fileIn = el('input', { type: 'file', accept: '.dxf', hidden: true, dataset: { nestFile: '1' } });
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files?.[0];
    fileIn.value = '';
    if (!f) return;
    let text;
    try { text = await f.text(); } catch (e) { notesBox.replaceChildren(el('p', {}, e.message)); return; }
    const base = f.name.replace(/\.dxf$/i, '');
    const r = outlineParts(text, base);
    parts.push(...r.parts);
    notesBox.replaceChildren(el('p', {}, t('nest.dxf.added', { n: r.parts.length, name: f.name })), ...r.notes.map((n) => el('p', {}, n)));
    renderParts();
  });

  const sheetBox = el('div', { className: 'pc-nest-sheetbox' });
  function renderSheet() {
    const s = settings, set = (k) => (v) => { settings = readSettings({ ...settings, [k]: v }); renderSheet(); };
    sheetBox.replaceChildren(
      labelled(t('nest.sheet.kind'), select([['plate', t('nest.sheet.plate')], ['roll', t('nest.sheet.roll')]], s.kind, set('kind'))),
      ...(s.kind === 'plate' ? [labelled(t('nest.sheet.w'), num(s.w, set('w'), { min: 1, dataset: { nestW: '1' } }))] : []),
      labelled(t(s.kind === 'plate' ? 'nest.sheet.h' : 'nest.sheet.roll_w'), num(s.h, set('h'), { min: 1, dataset: { nestH: '1' } })),
      ...(s.kind === 'plate' ? [labelled(t('nest.sheet.count'), num(s.count, set('count'), { min: 0, step: 1, title: t('nest.sheet.count_title') }))] : []),
      labelled(t('nest.sheet.margin'), num(s.margin, set('margin'), { min: 0 })),
      labelled(t('nest.sheet.spacing'), num(s.spacing, set('spacing'), { min: 0, dataset: { nestSpacing: '1' } })),
      labelled(t('nest.sheet.turns'), select(TURNS.map((d) => [d, d ? t('nest.turns.step', { d }) : t('nest.turns.none')]), s.step, set('step'))),
      el('label', { className: 'pc-check' }, (() => { const i = el('input', { type: 'checkbox', checked: s.mirror }); i.addEventListener('change', () => { settings = readSettings({ ...settings, mirror: i.checked }); }); return i; })(), t('nest.sheet.mirror')),
      ...(s.kind === 'plate' ? [stockFields()] : [el('p', { className: 'pc-props-sub', dataset: { nestStockRoll: '1' } }, t('nest.stock.roll'))]));
  }

  const check = (label, key) => el('label', { className: 'pc-check' }, (() => { const i = el('input', { type: 'checkbox', checked: settings[key], dataset: { nestStock: key } }); i.addEventListener('change', () => { settings = readSettings({ ...settings, [key]: i.checked }); }); return i; })(), label);
  function stockFields() {
    const text = el('input', { type: 'text', className: 'pc-input', value: settings.material, maxLength: 80, id: id(), dataset: { nestStock: 'material' } });
    text.addEventListener('change', () => { settings = readSettings({ ...settings, material: text.value }); });
    return el('fieldset', { className: 'pc-nest-stock' }, el('legend', {}, t('nest.stock.h')),
      labelled(t('nest.stock.material'), text),
      labelled(t('nest.stock.thickness'), num(settings.thickness, (v) => { settings = readSettings({ ...settings, thickness: v }); renderSheet(); }, { min: 0, step: 'any', dataset: { nestStock: 'thickness' } })),
      check(t('nest.stock.use'), 'useStock'), check(t('nest.stock.save'), 'saveRemnants'));
  }

  const today = () => new Date().toISOString().slice(0, 10);
  function commit() {
    if (!last?.stocked || committed) return;
    const done = applyJob(stock, last.result, { name: ctx.fileBase() + ' ' + today(), date: today(), material: settings.material, thickness: settings.thickness, saveRemnants: settings.saveRemnants });
    stock = done.stock; committed = true;
    ctx.setStock?.(stock);
    ctx.status(t('nest.stock.committed', { used: done.used.length, added: done.added.length }));
    renderOut(); renderStock();
  }

  // cost and time: the person's own numbers, shown in the facts as soon as they are typed (no new nest needed)
  const quoteBox = el('div', { className: 'pc-nest-sheetbox', dataset: { nestQuoteBox: '1' } }, ...[['price', 'nest.quote.price'], ['speed', 'nest.quote.speed'], ['pierce', 'nest.quote.pierce']].map(([key, label]) =>
    labelled(t(label), num(quote[key], (v) => { quote = readQuote({ ...quote, [key]: v }); saveQuote(quote); renderOut(); }, { min: 0, step: 'any', dataset: { nestQuote: key } }))));

  const csvIn = el('input', { type: 'file', accept: '.csv,text/csv', hidden: true, dataset: { nestCsvFile: '1' } });
  csvIn.addEventListener('change', async () => {
    const f = csvIn.files?.[0];
    csvIn.value = '';
    if (!f) return;
    let text;
    try { text = await f.text(); } catch (e) { notesBox.replaceChildren(el('p', {}, e.message)); return; }
    const r = stockFromCsv(text, stock);
    if (r.added || r.updated) {
      stock = r.stock; ctx.setStock?.(stock);
      if (last?.stocked && !committed) last = null;   // the layout was nested on the old list
    }
    ctx.status(t('nest.stock.imported', { added: r.added, updated: r.updated, renumbered: r.renumbered, bad: r.bad }));
    renderOut(); renderStock();
  });
  const importBtn = () => btn(t('nest.stock.import'), () => csvIn.click(), 'pc-btn btn-line btn-xs-cc', { dataset: { nestStockImport: '1' }, title: t('nest.stock.import_title') });

  const stockBox = el('div', { className: 'pc-nest-stocklist', dataset: { nestStockList: '1' } });
  function renderStock() {
    stockBox.replaceChildren();
    if (!stock.items.length) { stockBox.append(el('p', { className: 'pc-props-sub' }, t('nest.stock.list')), el('p', { className: 'pc-muted' }, t('nest.stock.empty')), el('div', { className: 'pc-actions' }, importBtn())); return; }
    const rows = stock.items.map((it) => {
      const sel = select([['available', t('nest.stock.status-available')], ['used', t('nest.stock.status-used')], ['scrap', t('nest.stock.status-scrap')]], it.status, (v) => { it.status = v; if (v !== 'used') it.usedIn = ''; ctx.setStock?.(stock); });
      sel.setAttribute('aria-label', t('nest.stock.status-of', { id: it.id }));
      return el('tr', { dataset: { stockItem: it.id } }, el('td', {}, it.id), el('td', {}, sel),
        el('td', {}, [it.material, it.thickness ? fmt(it.thickness, 2) + ' mm' : ''].filter(Boolean).join(' ')),
        el('td', {}, t('nest.stock.size', { w: fmt(it.w, 0), h: fmt(it.h, 0) })), el('td', {}, fmt(it.area / 100, 0) + ' cm²'),
        el('td', {}, it.source?.job || ''), el('td', {}, it.usedIn || ''));
    });
    stockBox.append(el('p', { className: 'pc-props-sub' }, t('nest.stock.list')),
      el('table', { className: 'pc-bom pc-nest-table' },
        el('thead', {}, el('tr', {}, ...['number', 'status', 'material', 'size', 'area', 'job', 'used'].map((k) => el('th', {}, k === 'material' ? t('nest.stock.material') : t('nest.stock.col-' + k))))),
        el('tbody', {}, ...rows)),
      el('div', { className: 'pc-actions' }, btn(t('nest.stock.csv'), () => ctx.download(stockCsv(stock), t('nest.stock.csv_file', { name: ctx.fileBase() }), 'text/csv'), 'pc-btn btn-line btn-xs-cc', { dataset: { nestStockCsv: '1' } }), importBtn()));
  }

  function renderOut() {
    outBox.replaceChildren();
    if (!last) return;
    const dl = el('dl', { className: 'pc-dl', dataset: { nestFacts: '1' } });
    for (const [k, v] of summary(last, quote)) dl.append(el('dt', {}, k), el('dd', {}, v));
    const rep = last.stocked ? stockReport() : [];
    outBox.append(preview(last), dl, ...rep, el('div', { className: 'pc-actions' }, ...(last.stocked && !committed ? [btn(t('nest.stock.commit'), commit, 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { nestStockCommit: '1' } })] : []), btn(t('nest.dxf.save'), () => {
      const text = nestDxf(last.result, last.sheet, { units: 'mm' });
      ctx.download(text, t('nest.dxf.file', { name: ctx.fileBase() }), 'application/dxf');
    }, 'pc-btn btn-line btn-xs-cc', { dataset: { nestDxf: '1' }, title: t('nest.dxf.save_title') })));
  }

  function stockReport() {
    const rows = jobReport(last.result), used = rows.filter((r) => r.kind === 'used').map((r) => r.id), left = rows.filter((r) => r.kind === 'left');
    const list = (a) => a.join(', ');
    return [el('p', { dataset: { nestStockUsed: '1' } }, used.length ? t('nest.stock.used', { list: list(used) }) : t('nest.stock.none-used')),
      ...(left.length ? [el('p', { dataset: { nestStockLeft: '1' } }, t('nest.stock.left', { n: left.length, list: list(left.map((r) => (r.id || t('nest.stock.size', { w: fmt(r.w, 0), h: fmt(r.h, 0) })))) }))] : [])];
  }

  const go = () => {
    if (!parts.some((p) => p.qty > 0)) { notesBox.replaceChildren(el('p', {}, t('nest.parts.none'))); return; }
    ctx.status(t('nest.busy'), true);
    committed = false;
    try { last = runNest(parts, settings, { stock }); } catch (e) { last = null; notesBox.replaceChildren(el('p', {}, e.message)); }
    ctx.status(last ? t('nest.done', { n: last.result.placed.length, pct: fmt(last.result.efficiency * 100) }) : '');
    renderOut();
  };

  body.append(
    el('p', { className: 'pc-props-sub' }, t('nest.intro')),
    listBox,
    el('div', { className: 'pc-actions' }, btn(t('nest.dxf.add'), () => fileIn.click(), 'pc-btn btn-line btn-xs-cc', { dataset: { nestAdd: '1' }, title: t('nest.dxf.add_title') }), fileIn),
    notesBox,
    el('p', { className: 'pc-props-sub' }, t('nest.sheet.title')),
    sheetBox,
    el('p', { className: 'pc-props-sub' }, t('nest.quote.title')),
    quoteBox,
    el('div', { className: 'pc-actions' }, btn(t('nest.run'), go, 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { nestRun: '1' } })),
    outBox,
    stockBox,
    csvIn);
  renderParts(); renderSheet(); renderStock();
  await ask({ title: t('nest.title'), body, buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-line btn-xs-cc']] });
}
