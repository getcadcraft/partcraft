/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-copies-ui.js — 0.16 MW.1113: Export › Several copies on a plate…: one part laid on the print bed as many times as fit,
 * or as many as are typed, saved as one 3MF. The count is in asm-print-plate.js (fillPlate); this is the window.
 *
 *   copiesPlan(mesh, set) → { box, bed, items, fit, shown, only, round, tooBig, tall, mesh, turnedMesh }   pure of the DOM
 *   copiesFile(plan, name, base) → { name, data, type }
 *   openPrintCopies(ctx, { baseName, name, mesh, printer }) → Promise<{ pick: true } | { done: true } | null>
 *       the window is modal, so Pick the face closes it (`pick`) and the caller opens it again; the settings are kept for the session only.
 * Nothing is written to the part. Lengths on screen follow the part's unit (part-units.js); the file stays in millimeters.
 */
import { t } from './i18n.js';
import * as PU from './part-units.js';
import * as PL from './asm-print-plate.js';
import * as LM from './print-lists.js';
import { f1, clamp, safe, svgEl, setDownFromFace } from './asm-print-ui.js';

export { setDownFromFace };
/** A picked face's normal (the part's own axes) goes down on the bed. */
export function setDown(n) { const l = Math.hypot(n[0], n[1], n[2]) || 1; SESSION.down = [n[0] / l, n[1] / l, n[2] / l]; }
const SESSION = { printer: null, bed: [220, 220], gap: 5, material: null, turns: 0, down: null, copies: 'fit', n: 12 };   // kept while the page is open
let keptFor = null;   // the part the face pick belongs to: a different part starts with its own face

/** The plate for the settings: set = { bed [w, d], round, gap, down, turns, copies 'fit' | 'n', n }. */
export function copiesPlan(mesh, set) {
  const sug = PL.suggestDown(mesh), down = set.down || sug.down, turns = set.turns || 0, rot = PL.downRot(down, turns);
  const lying = PL.orientMesh(mesh, rot), box = PL.boxOf(lying);
  let [bw, bd] = set.bed, edge = 0;
  if (set.round) { const dia = Math.min(bw, bd), side = dia / Math.SQRT2; bw = bd = dia; edge = (dia - side) / 2; }
  const full = PL.fillPlate({ w: box.w, d: box.d }, { bedW: bw, bedD: bd, gap: set.gap, edge, most: 2000 });
  const fit = full.items.length, want = set.copies === 'n' ? Math.max(1, Math.floor(set.n) || 1) : fit;
  const shown = Math.min(want, fit), items = full.items.slice(0, shown);
  const turnedMesh = items.some((i) => i.turned) ? PL.orientMesh(mesh, rot, 1) : null;
  return { box, down, turns, reason: set.down ? t('mw62.reason.picked') : sug.reason, bed: [bw, bd], edge, round: !!set.round, items, fit, shown, only: set.copies === 'n' && want > fit,
    tooBig: fit === 0, mesh: lying, turnedMesh, volume: PL.meshVolumeOf(lying), rows: new Set(items.map((i) => i.y)).size };
}

/** One 3MF, one object per copy named `<part> 1` … `<part> n`; the file is `<part> x<n>.3mf`. */
export function copiesFile(plan, name, base) {
  const objs = plan.items.map((it, k) => ({ name: name + ' ' + (k + 1), mesh: it.turned ? plan.turnedMesh : plan.mesh, x: it.x, y: it.y }));
  const data = PL.plate3mf(objs, { name: safe(base) + ' x' + objs.length });
  return { name: safe(base) + ' x' + objs.length + '.3mf', data, type: 'model/3mf' };
}

export async function openPrintCopies(ctx, { baseName, name, mesh, printer = null, key = '' }) {
  const { el } = ctx, S = SESSION;
  if (keptFor !== key) { S.down = null; S.turns = 0; keptFor = key; S.printer = printer ? printer.name : null; if (printer) S.bed = [printer.bed[0], printer.shape === 'round' ? printer.bed[0] : printer.bed[1]]; }
  const lists = LM.loadLists(), printers = [...lists.printers];
  if (printer && !printers.some((p) => p.name.toLowerCase() === printer.name.toLowerCase())) printers.push(printer);
  const printerOf = () => printers.find((p) => S.printer && p.name.toLowerCase() === S.printer.toLowerCase()) || null;
  const body = el('div', { className: 'pc-form', dataset: { pcWindow: '1' } });
  const opt = (v, l, on) => el('option', { value: v, selected: !!on }, l);
  const printerSel = el('select', { className: 'pc-select', dataset: { pcPrinter: '' } }, opt('', t('pcc.none'), !printerOf()), ...printers.map((p) => opt(p.name, p.name, printerOf() === p)));
  const materialSel = el('select', { className: 'pc-select', dataset: { pcMaterial: '' } }, opt('', t('pcc.none'), !S.material), ...lists.materials.map((m) => opt(m.name, m.name, S.material?.toLowerCase() === m.name.toLowerCase())));
  const num = (label, attr, get, apply) => {
    const i = el('input', { type: 'number', className: 'pc-input', step: 'any', inputMode: 'decimal', dataset: { [attr]: '' } });
    PU.boxFor(i, get());
    i.addEventListener('change', () => { apply(PU.boxMm(i.value)); i.value = PU.boxText(get()); render(); });
    return { field: el('label', { className: 'pc-field' }, el('span', {}, PU.words(label)), i), input: i };
  };
  const bw = num(t('mw62.bed_w'), 'pcBedW', () => S.bed[0], (v) => { S.bed = [clamp(v, 10, 5000, S.bed[0]), S.bed[1]]; });
  const bd = num(t('mw62.bed_d'), 'pcBedD', () => S.bed[1], (v) => { S.bed = [S.bed[0], clamp(v, 10, 5000, S.bed[1])]; });
  const gp = num(t('mw62.gap'), 'pcGap', () => S.gap, (v) => { S.gap = clamp(v, 0, 100, S.gap); });
  const copiesSel = el('select', { className: 'pc-select', dataset: { pcCopies: '' } }, opt('fit', t('mw1113.copies.fit'), S.copies === 'fit'), opt('n', t('mw1113.copies.n'), S.copies === 'n'));
  const nBox = el('input', { type: 'number', className: 'pc-input', min: '1', max: '2000', step: '1', value: String(S.n), dataset: { pcNumber: '' }, 'aria-label': t('mw1113.number') });
  const syncBed = () => { bw.input.value = PU.boxText(S.bed[0]); bd.input.value = PU.boxText(S.bed[1]); };
  printerSel.addEventListener('change', () => {
    S.printer = printerSel.value || null;
    const p = printerOf();
    if (p) { S.bed = [p.bed[0], p.shape === 'round' ? p.bed[0] : p.bed[1]]; syncBed(); }
    render();
  });
  materialSel.addEventListener('change', () => { S.material = materialSel.value || null; render(); });
  copiesSel.addEventListener('change', () => { S.copies = copiesSel.value; render(); });
  nBox.addEventListener('input', () => { const v = Math.floor(Number(nBox.value)); if (v >= 1) { S.n = Math.min(v, 100000); render(); } });
  const btn = (label, attr, fn) => { const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { [attr]: '' } }, label); b.addEventListener('click', fn); return b; };
  const why = el('span', { className: 'pc-note', dataset: { pcReason: '' } });
  let plan = null, pickNow = false;
  const flip = btn(t('mw62.flip'), 'pcFlip', () => { S.down = plan.down.map((v) => (v === 0 ? 0 : -v)); render(); });
  const turn = btn(t('mw62.turn'), 'pcTurn', () => { S.turns = ((S.turns || 0) + 1) % 4; render(); });
  const pick = btn(t('mw62.pick'), 'pcPick', () => { pickNow = true; body.closest('dialog')?.querySelector('button[data-key="pick"]')?.click(); });
  const notes = el('div', { dataset: { pcNotes: '' } }), prev = el('div', { className: 'pc-pp-plates' }), summary = el('p', { className: 'pc-note', role: 'status', dataset: { pcSummary: '' } });
  const weight = el('p', { className: 'pc-note', dataset: { pcWeight: '' } });
  body.append(el('p', { className: 'pc-note' }, t('mw1113.intro')),
    el('label', { className: 'pc-field' }, el('span', {}, t('pcc.printer')), printerSel), el('label', { className: 'pc-field' }, el('span', {}, t('pcc.material')), materialSel),
    ...(lists.printers.length ? [] : [el('p', { className: 'pc-note' }, t('pcc.empty_lists'))]),
    bw.field, bd.field, gp.field,
    el('div', { className: 'pc-field' }, el('span', {}, t('mw1113.down')), why, turn, flip, pick),
    el('div', { className: 'pc-field' }, el('span', {}, t('mw1113.copies')), copiesSel, nBox),
    notes, prev, weight, summary);
  function render() {
    const p = printerOf();
    plan = copiesPlan(mesh, { bed: S.bed, round: !!p && p.shape === 'round', gap: S.gap, down: S.down, turns: S.turns, copies: S.copies, n: S.n });
    const tall = p && plan.box.h > p.bed[2] + 0.01;
    nBox.hidden = S.copies !== 'n'; why.textContent = plan.reason + ' ';
    notes.replaceChildren(
      ...(plan.tooBig ? [el('p', { className: 'pc-note', dataset: { pcTooBig: '' } }, PU.say(t, 'mw62.too_big', { names: name, w: S.bed[0], d: S.bed[1] }, { w: 'len', d: 'len' }))] : []),
      ...(plan.only ? [el('p', { className: 'pc-note', dataset: { pcOnly: String(plan.fit) } }, t('mw1113.only', { fit: plan.fit }))] : []),
      ...(plan.round ? [el('p', { className: 'pc-note', dataset: { pcRound: '' } }, t('mw1113.round'))] : []),
      ...(tall ? [el('p', { className: 'pc-note', dataset: { pcTall: '' } }, PU.say(t, 'mw1113.tall', { h: plan.box.h, name: p.name }, { h: 'len' }))] : []));
    prev.dataset.pcCount = String(plan.shown);
    prev.replaceChildren();
    const [W, D] = plan.bed, svg = svgEl('svg', { viewBox: `0 0 ${W} ${D}`, width: 240, height: Math.max(40, Math.round(240 * D / W)), role: 'img', 'aria-label': t('mw62.plate', { n: 1 }), 'data-pc-plate': '1' });
    svg.append(svgEl(plan.round ? 'ellipse' : 'rect', plan.round ? { cx: W / 2, cy: D / 2, rx: W / 2, ry: D / 2, fill: 'none', stroke: 'currentColor', 'stroke-width': Math.max(W, D) / 150 } : { x: 0, y: 0, width: W, height: D, fill: 'none', stroke: 'currentColor', 'stroke-width': Math.max(W, D) / 150 }));
    for (const it of plan.items) {
      const w = it.turned ? plan.box.d : plan.box.w, d = it.turned ? plan.box.w : plan.box.d;
      svg.append(svgEl('rect', { x: it.x, y: D - it.y - d, width: w, height: d, fill: 'currentColor', 'fill-opacity': 0.25, stroke: 'currentColor', 'stroke-width': Math.max(W, D) / 300, 'data-pc-copy': it.copy, 'data-pc-turned': it.turned ? '1' : '0' }));
    }
    prev.append(svg);
    const m = lists.materials.find((x) => S.material && x.name.toLowerCase() === S.material.toLowerCase()), mc = m && plan.shown ? LM.massAndCost(plan.volume * plan.shown, m) : null;
    weight.hidden = !mc; weight.textContent = mc ? t('mw1113.weight', { g: f1(mc.grams), cost: String(Math.round(mc.cost * 100) / 100) }) : '';
    summary.textContent = plan.shown ? PU.say(t, 'mw1113.summary', { n: plan.shown, w: plan.bed[0], d: plan.bed[1], rows: plan.rows }, { w: 'len', d: 'len' }) : '';
    summary.dataset.pcShown = String(plan.shown);
    const dl = body.closest('dialog')?.querySelector('button[data-key="download"]');
    if (dl) dl.disabled = !plan.shown;
  }
  render();
  const answer = ctx.ask({ title: t('mw1113.title'), body, wide: true, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['pick', '', 'pc-btn btn-line btn-xs-cc'], ['download', t('mw62.download'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  queueMicrotask(() => { const d = body.closest('dialog'); const pk = d?.querySelector('button[data-key="pick"]'); if (pk) pk.hidden = true; render(); });
  const k = await answer;
  if (k === 'pick' && pickNow) return { pick: true };
  if (k !== 'download') return null;
  render();
  if (!plan.shown) { ctx.status(t('mw1113.nothing')); return null; }
  const f = copiesFile(plan, name, baseName);
  ctx.download(f.data, f.name, f.type);
  ctx.status(t('mw1113.done', { file: f.name, n: plan.shown }));
  return { done: true, file: f.name, copies: plan.shown };
}
