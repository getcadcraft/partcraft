/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-pack-ui.js — 0.14 MW.442: Export › Pack in a volume… (the window; the work is in asm-pack3d.js, run in a worker).
 *
 *   packEntries(asm, buildPart) → [{ key, name, count, color, mesh (print axes) }]   the different parts of an assembly (same rules as Parts for printing)
 *   bodyEntries(bodies) → the same for the bodies of one part ([{ name, color, mesh }], the part's own axes)
 *   openPackInVolume(ctx, { baseName, entries, keep }) → Promise<{ kept: true } | null>
 *       ctx = { el, ask, status, download, computeWorker?, asm? }; keep = { get() → saved pack | null, set(pack) } (assembly file) or null
 *   packFiles(pk, entries, base, format) → { name, data, type }   one 3MF or STL with every placed part once
 *   packCsv(pk, entries) → text (a packing list: part, copy, position, size, turning)
 */
import { t } from './i18n.js';
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit
import * as PL from './asm-print-plate.js';
import * as K from './asm-pack3d.js';
import { stlBinary } from './print3d.js';
import { readMeshFile, repairMesh } from './meshimport.js';

const f1 = (v) => String(Math.round(v * 10) / 10);
const clamp = (v, lo, hi, dflt) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt);
const safe = (s) => String(s || 'packing').replace(/[^\p{L}\p{N}._ -]+/gu, '_').trim().slice(0, 80) || 'packing';
const svgEl = (tag, attrs = {}) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };
const num6 = (v) => String(Number(v.toPrecision(10)));
const csvCell = (s) => { const x = String(s); return /[",\r\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };

export function packEntries(asm, buildPart) {
  return PL.printParts(asm, { buildPart }).filter((e) => e.mesh && e.mesh.indices?.length).map((e) => ({ key: e.key, name: e.name, count: e.count, color: e.color, mesh: K.zUpMesh(e.mesh) }));
}
export function bodyEntries(bodies) {
  return bodies.map((b, i) => ({ key: 'b' + (i + 1), name: b.name, count: 1, color: b.color, mesh: K.zUpMesh(b.mesh) }));
}

/** The placed parts as meshes at their places (print axes, mm), in the order of the packer. */
const placedMeshes = (pk, by) => pk.placed.map((q) => ({ q, e: by.get(q.id), mesh: pk.meshOf(q) }));
const label = (e, q, many) => (many.get(q.id) > 1 ? e.name + ' ' + q.copy : e.name);

export function packFiles(pk, entries, base, format = '3mf') {
  const by = new Map(entries.map((e) => [e.key, e])), many = new Map();
  for (const q of pk.placed) many.set(q.id, (many.get(q.id) || 0) + 1);
  const list = placedMeshes(pk, by);
  if (format === 'stl') {
    const pos = [], idx = []; let o = 0;
    for (const { mesh } of list) { for (let i = 0; i < mesh.positions.length; i++) pos.push(mesh.positions[i]); for (let i = 0; i < mesh.indices.length; i++) idx.push(mesh.indices[i] + o); o += mesh.positions.length / 3; }
    return { name: safe(base) + '.stl', data: stlBinary({ positions: Float32Array.from(pos), indices: Uint32Array.from(idx) }, safe(base)), type: 'model/stl' };
  }
  const objs = list.map(({ q, e, mesh }) => ({ name: label(e, q, many), mesh, x: 0, y: 0 }));
  return { name: safe(base) + '.3mf', data: PL.plate3mf(objs, { name: safe(base) }), type: 'model/3mf' };
}

export function packCsv(pk, entries) {
  const by = new Map(entries.map((e) => [e.key, e])), rows = [t('mw442.csv.head')];
  for (const q of pk.placed) {
    const e = by.get(q.id), R = pk.rots[q.rot];
    rows.push([csvCell(e ? e.name : q.id), q.copy, num6(q.lo[0]), num6(q.lo[1]), num6(q.lo[2]), num6(q.hi[0] - q.lo[0]), num6(q.hi[1] - q.lo[1]), num6(q.hi[2] - q.lo[2]), csvCell(R.map((v) => (Math.abs(v) < 1e-9 ? 0 : Math.round(v * 1e6) / 1e6)).join(' '))].join(','));
  }
  return rows.join('\r\n') + '\r\n';
}

const TURN_LABEL = { none: 'mw442.turn.none', up: 'mw442.turn.up', all: 'mw442.turn.all' };
const TIME_MS = 60000;

export async function openPackInVolume(ctx, { baseName, entries, keep = null }) {
  const { el } = ctx;
  if (!entries.length) { ctx.status(t('mw442.none')); return null; }
  const by = new Map(entries.map((e) => [e.key, e])), meshes = new Map(entries.map((e) => [e.key, e.mesh]));
  const saved = keep?.get() ? K.readPack(keep.get(), new Set(entries.map((e) => e.key))) : null;
  const S = saved || K.PACK_DEFAULTS();
  for (const e of entries) if (S.counts[e.key] === undefined) S.counts[e.key] = e.count;
  const optsOf = () => ({ box: S.box, gap: S.gap, turn: S.turn, tighten: true });
  let pk = saved && saved.placed.length ? K.restorePacker(optsOf(), meshes, saved.placed) : null, notFitted = [], sel = -1, changed = false, run = null;
  if (pk) {   // a kept arrangement reopened: what the counts ask for and the packing does not hold is not fitted
    const have = new Set(pk.placed.map((q) => q.id + '#' + q.copy));
    for (const e of entries) for (let c = 1; c <= (S.counts[e.key] || 0); c++) if (!have.has(e.key + '#' + c)) notFitted.push({ id: e.key, copy: c, reason: 'full' });
  }

  const body = el('div', { className: 'pc-form', dataset: { pkWindow: '1' } });
  const field = (labelText, attr, value, apply) => {
    const i = el('input', { type: 'number', className: 'pc-input', value: String(value), step: 'any', inputMode: 'decimal', dataset: { [attr]: '' } });
    i.addEventListener('change', () => { apply(PU.boxMm(i.value)); });
    PU.boxFor(i, value);
    return { wrap: el('label', { className: 'pc-field' }, el('span', {}, PU.words(labelText)), i), input: i };
  };
  const bw = field(t('mw442.box_w'), 'pkBoxW', S.box[0], (v) => { S.box[0] = clamp(v, 1, 5000, S.box[0]); bw.input.value = PU.boxText(S.box[0]); stale(); });
  const bd = field(t('mw442.box_d'), 'pkBoxD', S.box[1], (v) => { S.box[1] = clamp(v, 1, 5000, S.box[1]); bd.input.value = PU.boxText(S.box[1]); stale(); });
  const bh = field(t('mw442.box_h'), 'pkBoxH', S.box[2], (v) => { S.box[2] = clamp(v, 1, 5000, S.box[2]); bh.input.value = PU.boxText(S.box[2]); stale(); });
  const gp = field(t('mw442.gap'), 'pkGap', S.gap, (v) => { S.gap = clamp(v, 0, 500, S.gap); gp.input.value = PU.boxText(S.gap); stale(); });
  const turn = el('select', { className: 'pc-select', dataset: { pkTurn: '' } }, ...K.TURN_MODES.map((m) => el('option', { value: m, selected: m === S.turn }, t(TURN_LABEL[m]))));
  turn.addEventListener('change', () => { S.turn = turn.value; stale(); });
  const turnField = el('label', { className: 'pc-field' }, el('span', {}, t('mw442.turn')), turn);

  const table = el('table', { className: 'pc-table', dataset: { pkList: '' } }, el('thead', {}, el('tr', {}, ...['mw442.col.part', 'mw442.col.copies', 'mw442.col.size'].map((k) => el('th', {}, PU.words(t(k)))))));
  const tb = el('tbody'); table.append(tb);
  const addRow = (e) => {
    const i = el('input', { type: 'number', className: 'pc-input', min: '0', max: '10000', step: '1', value: String(S.counts[e.key]), dataset: { pkCopies: e.key }, 'aria-label': t('mw442.col.copies') });
    i.addEventListener('change', () => { S.counts[e.key] = Math.round(clamp(Number(i.value), 0, 10000, S.counts[e.key])); i.value = String(S.counts[e.key]); stale(); });
    const sz = K.orient(e.mesh, K.rotationsFor('none')[0]).size;
    tb.append(el('tr', { dataset: { pkRow: e.key } }, el('td', {}, e.name), el('td', {}, i), el('td', {}, sz.slice(0, 3).map((v) => PU.num(v, 'len', PU.current(), 1)).join(' × '))));
  };
  for (const e of entries) addRow(e);
  // 0.14 MW.442: the printer's build volume as the box, and STL / OBJ / 3MF files added as parts (their own axes, Z up, in mm; kept in this window only)
  const bedNow = () => { const b = ctx.bed ? ctx.bed() : null; return Array.isArray(b) && b.length >= 2 && b.slice(0, 3).every((v) => Number.isFinite(v) && v > 0) ? b : null; };
  const bedBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { pkBed: '' } }, t('mw442.use_bed'));
  bedBtn.addEventListener('click', () => {
    const b = bedNow();
    if (!b) { ctx.status(t('mw442.no_bed'), true); return; }
    S.box = [clamp(b[0], 1, 5000, S.box[0]), clamp(b[1], 1, 5000, S.box[1]), clamp(b[2] ?? S.box[2], 1, 5000, S.box[2])];
    bw.input.value = PU.boxText(S.box[0]); bd.input.value = PU.boxText(S.box[1]); bh.input.value = PU.boxText(S.box[2]); stale(); ctx.status(PU.say(t, 'mw442.bed_used', { x: S.box[0], y: S.box[1], z: S.box[2] }, { x: 'len', y: 'len', z: 'len' }));
  });
  const fileIn = el('input', { type: 'file', accept: '.stl,.obj,.3mf', multiple: true, hidden: true, dataset: { pkFile: '' } });
  const fileBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { pkAddFile: '' } }, t('mw442.add_files'));
  const fileMsg = el('p', { className: 'pc-note', role: 'status', dataset: { pkFileMsg: '' } });
  let fileNo = 0;
  fileBtn.addEventListener('click', () => fileIn.click());
  fileIn.addEventListener('change', async () => {
    const said = [];
    for (const f of [...fileIn.files]) {
      try {
        const r = await readMeshFile(new Uint8Array(await f.arrayBuffer()), f.name), m = repairMesh({ positions: r.positions, indices: r.indices });
        const k = r.unit && r.unit !== 'mm' ? ({ um: 0.001, cm: 10, m: 1000, in: 25.4, ft: 304.8 })[r.unit] || 1 : 1;
        const pos = Float32Array.from(m.positions, (v) => v * k), idx = Uint32Array.from(m.indices);
        if (!idx.length) throw new Error(t('mw442.file_empty'));
        const e = { key: 'f' + (++fileNo), name: f.name.replace(/\.[^.]+$/, '').slice(0, 60), count: 1, color: null, mesh: { positions: pos, indices: idx }, file: true };
        entries.push(e); by.set(e.key, e); meshes.set(e.key, e.mesh); S.counts[e.key] = 1; addRow(e);
        fillSel.append(el('option', { value: e.key }, e.name));
        said.push(t('mw442.file_added', { name: e.name, n: idx.length / 3 }));
      } catch (err) { said.push(t('mw442.file_bad', { name: f.name, why: String(err && (err.code ? t(err.code, err.vars || {}) : err.message) || err) })); }
    }
    fileIn.value = ''; fileMsg.textContent = said.join(' '); stale();
  });
  const packBtn = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc', dataset: { pkRun: '' } }, t('mw442.pack'));
  const stopBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { pkStop: '' }, hidden: true }, t('mw442.cancel_run'));
  const progress = el('p', { className: 'pc-note', role: 'status', dataset: { pkProgress: '' } });
  const fillSel = el('select', { className: 'pc-select', dataset: { pkFillPart: '' } }, ...entries.map((e) => el('option', { value: e.key, selected: e.key === S.fill }, e.name)));
  const fillBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { pkFill: '' } }, t('mw442.fill'));
  const summary = el('p', { className: 'pc-note', role: 'status', dataset: { pkSummary: '' } }), nofitBox = el('p', { className: 'pc-note', dataset: { pkNotFitted: '' } }), badBox = el('p', { className: 'pc-note', dataset: { pkBad: '' } });
  const views = el('div', { style: 'display:flex;flex-wrap:wrap;gap:12px' }), selBox = el('div', { className: 'pc-form', dataset: { pkSel: '' } });
  const side = el('p', { className: 'pc-note' }, t('mw442.side_effect'));
  const mkBtn = (txt, attr, fn) => { const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { [attr]: '' } }, txt); b.addEventListener('click', fn); return b; };
  const saveBtns = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px' },
    mkBtn(t('mw442.save_3mf'), 'pkSave3mf', () => out('3mf')), mkBtn(t('mw442.save_stl'), 'pkSaveStl', () => out('stl')), mkBtn(t('mw442.save_csv'), 'pkSaveCsv', () => csvOut()));
  body.append(el('p', { className: 'pc-note' }, t('mw442.intro')), table, el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, fileBtn, fileIn), fileMsg, bw.wrap, bd.wrap, bh.wrap, bedBtn, gp.wrap, turnField, el('p', { className: 'pc-note' }, t('mw442.time_note', { s: TIME_MS / 1000 })),
    el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, packBtn, stopBtn, fillSel, fillBtn), progress, summary, nofitBox, badBox, views, selBox, saveBtns, side);

  const out = (format) => {
    if (!pk || !pk.placed.length) { ctx.status(t('mw442.nothing')); return; }
    const f = packFiles(pk, entries, baseName, format); ctx.download(f.data, f.name, f.type);
    ctx.status(t('mw442.done', { file: f.name, n: pk.placed.length }));
  };
  const csvOut = () => {
    if (!pk || !pk.placed.length) { ctx.status(t('mw442.nothing')); return; }
    const name = safe(baseName) + ' - packing list.csv'; ctx.download(new TextEncoder().encode(packCsv(pk, entries)), name, 'text/csv');
    ctx.status(t('mw442.done', { file: name, n: pk.placed.length }));
  };
  const stale = () => { if (pk) { progress.textContent = t('mw442.stale'); } changed = true; };

  const whyText = (r) => t('mw442.reason.' + r);
  const colorOf = (e) => (e && e.color) || '#8899aa';
  function refresh() {
    const bad = pk ? K.violations(pk) : [], badSet = new Set(bad);
    const placed = pk ? pk.placed : [], B = S.box, vol = placed.reduce((s, q) => s + q.volume, 0), height = placed.reduce((m, q) => Math.max(m, q.hi[2]), 0);
    summary.textContent = pk ? PU.say(t, 'mw442.summary', { fit: placed.length, no: notFitted.length, h: f1(height), pct: f1(100 * vol / (B[0] * B[1] * B[2])) }, { h: 'len' }) : '';
    summary.dataset.pkFit = String(placed.length); summary.dataset.pkNo = String(notFitted.length); summary.dataset.pkHeight = height.toFixed(3); summary.dataset.pkPct = (100 * vol / (B[0] * B[1] * B[2])).toFixed(3);
    const groups = new Map(); for (const n of notFitted) { const k = n.id + '|' + n.reason; groups.set(k, (groups.get(k) || 0) + 1); }
    nofitBox.textContent = notFitted.length ? t('mw442.nofit', { list: [...groups].map(([k, n]) => t('mw442.nofit.item', { name: by.get(k.split('|')[0])?.name || k, n, why: whyText(k.split('|')[1]) })).join('; ') }) : '';
    badBox.dataset.pkBadCount = String(bad.length);
    badBox.textContent = !pk ? '' : bad.length ? t('mw442.bad', { list: bad.slice(0, 12).map((i) => { const q = placed[i]; return (by.get(q.id)?.name || q.id) + ' ' + q.copy; }).join(', ') + (bad.length > 12 ? ' …' : '') }) : t('mw442.bad_none');
    views.replaceChildren();
    if (pk) {
      const top = svgEl('svg', { viewBox: `0 0 ${B[0]} ${B[1]}`, width: 300, height: Math.max(60, Math.round(300 * B[1] / B[0])), role: 'img', 'aria-label': t('mw442.view_top'), 'data-pk-view': 'top', style: 'touch-action:none' });
      const front = svgEl('svg', { viewBox: `0 0 ${B[0]} ${B[2]}`, width: 300, height: Math.max(60, Math.round(300 * B[2] / B[0])), role: 'img', 'aria-label': t('mw442.view_front'), 'data-pk-view': 'front' });
      const sw = Math.max(B[0], B[1], B[2]) / 300;
      for (const s of [top, front]) s.append(svgEl('rect', { x: 0, y: 0, width: s === top ? B[0] : B[0], height: s === top ? B[1] : B[2], fill: 'none', stroke: 'currentColor', 'stroke-width': sw * 2 }));
      const order = placed.map((q, i) => i).sort((a, b) => placed[a].lo[2] - placed[b].lo[2]);
      for (const i of order) {
        const q = placed[i], e = by.get(q.id), isBad = badSet.has(i), col = isBad ? '#d33' : colorOf(e);
        const common = { fill: col, 'fill-opacity': 0.55, stroke: isBad ? '#d33' : 'currentColor', 'stroke-width': sw, 'data-pk-item': i, 'data-pk-id': q.id, 'data-pk-copy': q.copy, 'data-pk-bad': isBad ? '1' : '0', style: 'cursor:grab' };
        const r1 = svgEl('rect', { ...common, x: q.lo[0], y: B[1] - q.hi[1], width: q.hi[0] - q.lo[0], height: q.hi[1] - q.lo[1] });
        const r2 = svgEl('rect', { ...common, x: q.lo[0], y: B[2] - q.hi[2], width: q.hi[0] - q.lo[0], height: q.hi[2] - q.lo[2], style: '' });
        if (i === sel) { r1.setAttribute('stroke-width', sw * 3); r2.setAttribute('stroke-width', sw * 3); }
        r1.addEventListener('pointerdown', (ev) => startDrag(ev, i, top)); r2.addEventListener('click', () => select(i));
        top.append(r1); front.append(r2);
      }
      views.append(el('figure', { style: 'margin:0' }, top, el('figcaption', { className: 'pc-note' }, t('mw442.view_top'))), el('figure', { style: 'margin:0' }, front, el('figcaption', { className: 'pc-note' }, t('mw442.view_front'))));
    }
    drawSel();
    const dl = body.closest('dialog');
    for (const b of saveBtns.querySelectorAll('button')) b.disabled = !pk || !placed.length;
    fillBtn.disabled = !pk;
    void dl;
  }
  let drawn = null;
  function drawSel() {
    const q = pk && sel >= 0 ? pk.placed[sel] : null;
    if (!q) { drawn = null; selBox.replaceChildren(el('p', { className: 'pc-note' }, t('mw442.sel_none'))); return; }
    const e = by.get(q.id);
    if (drawn === sel) {   // the same part: the fields change in place (a field that has focus is never replaced)
      for (const [attr, ax] of [['pkX', 0], ['pkY', 1], ['pkZ', 2]]) { const i = selBox.querySelector('[data-' + attr.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()) + ']'); if (i && document.activeElement !== i) i.value = PU.boxText(+q.lo[ax].toFixed(3)); }
      return;
    }
    drawn = sel; selBox.dataset.pkSel = String(sel);
    const mk = (lab, attr, ax) => {
      const i = el('input', { type: 'number', className: 'pc-input', step: 'any', value: String(+q.lo[ax].toFixed(3)), dataset: { [attr]: '' } });
      PU.boxFor(i, +q.lo[ax].toFixed(3));
      i.addEventListener('change', () => { const cur = pk.placed[sel], lo = cur.lo.slice(); lo[ax] = clamp(PU.boxMm(i.value), -1e5, 1e5, lo[ax]); K.movePlaced(pk, sel, { lo }); changed = true; refresh(); });
      return el('label', { className: 'pc-field' }, el('span', {}, PU.words(lab)), i);
    };
    const turnBtn = mkBtn(t('mw442.turn_btn'), 'pkTurn', () => { K.movePlaced(pk, sel, { rot: -1 }); changed = true; refresh(); });
    selBox.replaceChildren(el('p', { className: 'pc-note' }, t('mw442.sel', { name: e?.name || q.id, copy: q.copy })), mk(t('mw442.x'), 'pkX', 0), mk(t('mw442.y'), 'pkY', 1), mk(t('mw442.z'), 'pkZ', 2), turnBtn);
  }
  function select(i) { sel = i; refresh(); }
  function startDrag(ev, i, svg) {
    ev.preventDefault();
    const q = pk.placed[i], start = q.lo.slice(), pt = (x, y) => { const m = svg.getScreenCTM().inverse(), p = svg.createSVGPoint(); p.x = x; p.y = y; return p.matrixTransform(m); };
    const p0 = pt(ev.clientX, ev.clientY); let moved = false; const target = ev.currentTarget; target.setPointerCapture?.(ev.pointerId); sel = i;
    const mv = (e2) => {
      const p = pt(e2.clientX, e2.clientY), dx = p.x - p0.x, dy = -(p.y - p0.y);
      if (!moved && Math.hypot(dx, dy) < 0.5) return; moved = true; changed = true;
      K.movePlaced(pk, i, { lo: [start[0] + dx, start[1] + dy, start[2]] });
      // quick feedback without rebuilding the node being dragged
      const bad = new Set(K.violations(pk));
      for (const r of svg.querySelectorAll('[data-pk-item]')) { const k = Number(r.dataset.pkItem), qq = pk.placed[k], b = bad.has(k); r.dataset.pkBad = b ? '1' : '0'; r.setAttribute('fill', b ? '#d33' : colorOf(by.get(qq.id))); r.setAttribute('stroke', b ? '#d33' : 'currentColor'); if (k === i) { r.setAttribute('x', qq.lo[0]); r.setAttribute('y', S.box[1] - qq.hi[1]); } }
    };
    const up = () => { target.removeEventListener('pointermove', mv); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up); refresh(); };
    target.addEventListener('pointermove', mv); target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up);
  }

  const pieces = () => { const l = []; for (const e of entries) for (let c = 1; c <= (S.counts[e.key] || 0); c++) l.push({ id: e.key, copy: c, mesh: e.mesh }); return l; };
  const fromPlaced = (placed) => K.restorePacker(optsOf(), meshes, placed.map((q) => ({ id: q.id, copy: q.copy, rot: q.rot, pos: q.pos })));
  async function doPack() {
    if (run) return;
    const list = pieces();
    if (!list.length) { ctx.status(t('mw442.nothing')); return; }
    packBtn.disabled = true; stopBtn.hidden = false; sel = -1;
    let last = null, cell = 0, result = null, stopped = false;
    const opts = { ...optsOf(), timeMs: TIME_MS };
    try {
      if (ctx.computeWorker) {
        const w = ctx.computeWorker(['asm-pack-ops.js'], { name: 'PartCraft packing' });   // i18n-ignore: a worker's name for developer tools
        run = { cancel: () => { stopped = true; w.terminate(); } };
        const args = { pieces: list.map((p) => ({ id: p.id, copy: p.copy, positions: p.mesh.positions, indices: p.mesh.indices })), opts };
        try { result = await w.call('packVolume', args, { onProgress: (v) => { last = v; cell = v.cell; progress.textContent = t('mw442.running', { done: v.done, total: v.total }); } }); }
        catch (err) { if (!stopped) throw err; }
        w.terminate();
      } else {
        let n = 0; const t0 = Date.now(); run = { cancel: () => { stopped = true; } };
        const r = K.packVolume(list, { ...opts, now: () => Date.now(), stop: () => (++n % 8 === 0 ? stopped : stopped), onProgress: (done, total) => { progress.textContent = t('mw442.running', { done, total }); } });
        void t0; result = { placed: r.placed.map((q) => ({ id: q.id, copy: q.copy, rot: q.rot, pos: q.pos })), notFitted: r.notFitted, cell: r.cell };
      }
    } catch (err) { progress.textContent = t('mw442.worker_failed', { why: String(err && err.message || err) }); packBtn.disabled = false; stopBtn.hidden = true; run = null; return; }
    if (!result && last) result = { placed: last.placed, notFitted: [], cell };
    if (!result) result = { placed: [], notFitted: [], cell: 0 };
    const placedKeys = new Set(result.placed.map((q) => q.id + '#' + q.copy));
    notFitted = stopped && !result.notFitted.length ? list.filter((p) => !placedKeys.has(p.id + '#' + p.copy)).map((p) => ({ id: p.id, copy: p.copy, reason: 'time' })) : result.notFitted;
    pk = K.restorePacker(optsOf(), meshes, result.placed, result.cell);
    changed = true; run = null; packBtn.disabled = false; stopBtn.hidden = true; progress.textContent = stopped ? t('mw442.stopped') : '';
    refresh();
  }
  packBtn.addEventListener('click', doPack);
  stopBtn.addEventListener('click', () => run?.cancel());
  fillBtn.addEventListener('click', () => {
    if (!pk || !by.has(fillSel.value)) return;
    const id = fillSel.value, e = by.get(id), next = pk.placed.reduce((m, q) => (q.id === id ? Math.max(m, q.copy) : m), 0) + 1;
    K.fillWith(pk, { id, mesh: e.mesh }, next);
    S.fill = id; S.counts[id] = pk.placed.filter((q) => q.id === id).length; notFitted = notFitted.filter((n) => n.id !== id); changed = true;
    const ci = body.querySelector(`[data-pk-copies="${id}"]`); if (ci) ci.value = String(S.counts[id]);
    refresh();
  });
  refresh();
  const key = await ctx.ask({ title: t('mw442.title'), body, wide: true, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['keep', t('mw442.keep'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  run?.cancel();
  if (key !== 'keep') return null;
  if (keep && (changed || !saved)) {
    const fk = new Set(entries.filter((e) => e.file).map((e) => e.key));   // parts added from files are not in the assembly file
    keep.set({ box: S.box.slice(), gap: S.gap, turn: S.turn, counts: Object.fromEntries(Object.entries(S.counts).filter(([k]) => !fk.has(k))), fill: fk.has(S.fill) ? undefined : S.fill, placed: pk ? pk.placed.filter((q) => !fk.has(q.id)).map((q) => ({ id: q.id, copy: q.copy, rot: q.rot, pos: q.lo.slice() })) : [] });
  }
  return { kept: true };
}
