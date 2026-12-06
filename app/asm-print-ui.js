/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-print-ui.js — 0.13 MW.62: Export › Parts for printing… (the window; the work is in asm-print-plate.js).
 *
 *   openPartsForPrinting(ctx, { baseName, buildFor }) → Promise<{ pick: partKey } | { done: true } | null>
 *       ctx = the assembly tools' context (el, ask, status, download, asm, commitAsm). `pick` asks the caller to let the user click a
 *       face of that part, then open the window again (the window is modal, so the click happens with it closed).
 *   setDownFromFace(asm, entry, worldNormal, worldMatrix) → the face normal in the part's own axes (a 16-number column-major matrix)
 */
import { t } from './i18n.js';
import { zipStored } from './print3d.js';
import * as PL from './asm-print-plate.js';

const f1 = (v) => String(Math.round(v * 10) / 10);
const clamp = (v, lo, hi, dflt) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt);
const safe = (s) => String(s || 'plates').replace(/[^\p{L}\p{N}._ -]+/gu, '_').trim().slice(0, 80) || 'plates';
const svgEl = (tag, attrs = {}) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };

/** A picked face's world normal → the part's own axes (rotation part of a column-major matrix, transposed). */
export function setDownFromFace(worldNormal, m) {
  const n = worldNormal, d = [0, 1, 2].map((i) => m[i * 4] * n[0] + m[i * 4 + 1] * n[1] + m[i * 4 + 2] * n[2]);
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  return d.map((v) => v / l);
}

/** The plan for the settings: what lies how, on which plate. Pure of the DOM; used by the window and by the browser check. */
export function planFor(asm, buildPart) {
  const pr = { ...PL.PRINT_DEFAULTS(), ...(asm.print || {}) }, entries = PL.printParts(asm, { buildPart }).filter((e) => e.mesh && e.mesh.indices?.length);
  const rows = entries.map((e) => {
    const cfg = pr.parts?.[e.key] || {}, sug = PL.suggestDown(e.mesh), down = cfg.down || sug.down, turns = cfg.turns || 0;
    const mesh = PL.orientMesh(e.mesh, PL.downRot(down, turns)), box = PL.boxOf(mesh);
    return { e, key: e.key, name: e.name, count: e.count, skip: !!cfg.skip, picked: !!cfg.down, down, turns, reason: cfg.down ? t('mw62.reason.picked') : sug.reason, mesh, box };
  });
  const placed = rows.filter((r) => !r.skip), copies = pr.copies === 'one' ? 1 : null;
  const lay = PL.layPlates(placed.map((r) => ({ id: r.key, w: r.box.w, d: r.box.d, count: copies || r.count })), { bedW: pr.bed[0], bedD: pr.bed[1], gap: pr.gap, edge: 0 });
  const by = new Map(rows.map((r) => [r.key, r]));
  return { print: pr, rows, plates: lay.plates, tooBig: lay.tooBig.map((k) => by.get(k)), by, copyCount: lay.plates.reduce((s, p) => s + p.length, 0) };
}

/** The files for a plan: [{ name, data, type }] (one 3MF, or a zip). */
export function filesFor(plan, base, format) {
  if (format === 'stl') {
    const rows = plan.rows.filter((r) => !r.skip && !plan.tooBig.includes(r));
    return { name: safe(base) + ' - parts.zip', data: PL.partsZip(rows.map((r) => ({ name: r.name, mesh: r.mesh }))), type: 'application/zip' };
  }
  const plates = plan.plates.map((items, k) => PL.plate3mf(items.map((it) => {
    const r = plan.by.get(it.id), m = it.turned ? PL.orientMesh(r.e.mesh, PL.downRot(r.down, r.turns), 1) : r.mesh;
    return { name: r.count > 1 && plan.print.copies !== 'one' ? r.name + ' ' + it.copy : r.name, mesh: m, x: it.x, y: it.y };
  }), { name: safe(base) + (plan.plates.length > 1 ? ' plate ' + (k + 1) : '') }));
  if (plates.length === 1) return { name: safe(base) + '.3mf', data: plates[0], type: 'model/3mf' };
  return { name: safe(base) + ' - plates.zip', data: zipStored(plates.map((d, k) => ({ name: safe(base) + ' plate ' + (k + 1) + '.3mf', data: d }))), type: 'application/zip' };
}

export async function openPartsForPrinting(ctx, { baseName, buildPart }) {
  const { el } = ctx, asm = () => ctx.asm;
  if (!PL.printParts(asm(), { buildPart }).length) { ctx.status(t('mw62.none')); return null; }
  let format = '3mf';
  const set = (label, fn) => ctx.commitAsm(label, () => { const a = asm(); a.print = { ...PL.PRINT_DEFAULTS(), ...(a.print || {}), parts: { ...(a.print?.parts || {}) } }; fn(a.print); });
  const setPart = (key, fn) => set(t('mw62.undo'), (p) => { const c = { ...(p.parts[key] || {}) }; fn(c); if (c.turns === 0) delete c.turns; if (!c.down && !c.turns && !c.skip) delete p.parts[key]; else p.parts[key] = c; });
  const body = el('div', { className: 'pc-form', dataset: { ppWindow: '1' } });
  const num = (label, attr, value, apply) => {   // made once: the window re-draws the list and the plates, never the field being typed in
    const i = el('input', { type: 'number', className: 'pc-input', value: String(value), step: 'any', inputMode: 'decimal', dataset: { [attr]: '' } });
    i.addEventListener('change', () => { apply(Number(i.value)); i.value = String(asm().print.bed ? (attr === 'ppGap' ? asm().print.gap : attr === 'ppBedW' ? asm().print.bed[0] : asm().print.bed[1]) : value); render(); });
    return el('label', { className: 'pc-field' }, el('span', {}, label), i);
  };
  const sel = (label, attr, opts, value, apply) => {
    const s = el('select', { className: 'pc-select', dataset: { [attr]: '' } }, ...opts.map(([v, l]) => el('option', { value: v, selected: v === value }, l)));
    s.addEventListener('change', () => { apply(s.value); render(); });
    return el('label', { className: 'pc-field' }, el('span', {}, label), s);
  };
  const start = planFor(asm(), buildPart).print;
  const listBox = el('div'), tooBigBox = el('div'), prev = el('div', { className: 'pc-pp-plates', style: 'display:flex;flex-wrap:wrap;gap:8px' }), summary = el('p', { className: 'pc-note', role: 'status', dataset: { ppSummary: '' } });
  body.append(el('p', { className: 'pc-note' }, t('mw62.intro')), listBox,
    num(t('mw62.bed_w'), 'ppBedW', start.bed[0], (v) => set(t('mw62.undo'), (p) => { p.bed = [clamp(v, 10, 5000, p.bed[0]), p.bed[1]]; })),
    num(t('mw62.bed_d'), 'ppBedD', start.bed[1], (v) => set(t('mw62.undo'), (p) => { p.bed = [p.bed[0], clamp(v, 10, 5000, p.bed[1])]; })),
    num(t('mw62.gap'), 'ppGap', start.gap, (v) => set(t('mw62.undo'), (p) => { p.gap = clamp(v, 0, 100, p.gap); })),
    sel(t('mw62.copies'), 'ppCopies', [['placed', t('mw62.copies.placed')], ['one', t('mw62.copies.one')]], start.copies, (v) => set(t('mw62.undo'), (p) => { p.copies = v; })),
    sel(t('mw62.format'), 'ppFormat', [['3mf', t('mw62.format.3mf')], ['stl', t('mw62.format.stl')]], format, (v) => { format = v; }),
    tooBigBox, prev, summary);
  // The list is built once and updated in place: a field that is left (and so fires its change) must not replace the button being pressed.
  let plan = planFor(asm(), buildPart);
  const rowEls = new Map();
  const table = el('table', { className: 'pc-table', dataset: { ppList: '' } },
    el('thead', {}, el('tr', {}, ...['mw62.col.use', 'mw62.col.part', 'mw62.col.count', 'mw62.col.size', 'mw62.col.how'].map((k) => el('th', {}, t(k))))));
  const tb = el('tbody');
  for (const r0 of plan.rows) {
    const key = r0.key, cur = () => plan.by.get(key);
    const use = el('input', { type: 'checkbox', dataset: { ppSkip: key }, 'aria-label': t('mw62.col.use') });
    use.addEventListener('change', () => { setPart(key, (c) => { if (use.checked) delete c.skip; else c.skip = true; }); render(); });
    const bt = (label, attr, fn) => { const b = el('button', { type: 'button', className: 'pc-btn', dataset: { [attr]: key } }, label); b.addEventListener('click', fn); return b; };
    const size = el('td'), why = el('span', { className: 'pc-note', dataset: { ppReason: key } });
    const tr = el('tr', { dataset: { ppRow: key } }, el('td', {}, use), el('td', {}, r0.name), el('td', {}, String(r0.count)), size,
      el('td', {}, why, bt(t('mw62.turn'), 'ppTurn', () => { setPart(key, (c) => { c.turns = ((c.turns || 0) + 1) % 4; }); render(); }),
        bt(t('mw62.flip'), 'ppFlip', () => { const d = cur().down; setPart(key, (c) => { c.down = d.map((v) => (v === 0 ? 0 : -v)); }); render(); }),
        bt(t('mw62.pick'), 'ppPick', () => { pickKey = key; body.closest('dialog')?.querySelector('button[data-key="pick"]')?.click(); })));
    rowEls.set(key, { tr, use, size, why });
    tb.append(tr);
  }
  table.append(tb); listBox.replaceChildren(table);
  function render() {
    plan = planFor(asm(), buildPart);
    const pr = plan.print;
    for (const r of plan.rows) {
      const e = rowEls.get(r.key); if (!e) continue;
      e.use.checked = !r.skip;
      e.size.textContent = f1(r.box.w) + ' × ' + f1(r.box.d) + ' × ' + f1(r.box.h) + (plan.tooBig.includes(r) ? ' ' + t('mw62.too_big_mark') : '');
      e.why.textContent = r.reason + ' ';
      e.tr.dataset.ppDown = r.down.map((v) => v.toFixed(3)).join(','); e.tr.dataset.ppH = String(+r.box.h.toFixed(3));
    }
    tooBigBox.replaceChildren(...(plan.tooBig.length ? [el('p', { className: 'pc-note', dataset: { ppTooBig: plan.tooBig.map((r) => r.key).join(',') } }, t('mw62.too_big', { names: plan.tooBig.map((r) => r.name).join(', '), w: pr.bed[0], d: pr.bed[1] }))] : []));
    prev.dataset.ppPlates = String(plan.plates.length);
    prev.replaceChildren();
    plan.plates.forEach((items, k) => {
      const svg = svgEl('svg', { viewBox: `0 0 ${pr.bed[0]} ${pr.bed[1]}`, width: 150, height: Math.max(40, Math.round(150 * pr.bed[1] / pr.bed[0])), 'data-pp-plate': String(k + 1), role: 'img', 'aria-label': t('mw62.plate', { n: k + 1 }) });
      svg.append(svgEl('rect', { x: 0, y: 0, width: pr.bed[0], height: pr.bed[1], fill: 'none', stroke: 'currentColor', 'stroke-width': Math.max(pr.bed[0], pr.bed[1]) / 150 }));
      for (const it of items) {
        const r = plan.by.get(it.id), w = it.turned ? r.box.d : r.box.w, d = it.turned ? r.box.w : r.box.d;
        svg.append(svgEl('rect', { x: it.x, y: pr.bed[1] - it.y - d, width: w, height: d, fill: 'currentColor', 'fill-opacity': 0.25, stroke: 'currentColor', 'stroke-width': Math.max(pr.bed[0], pr.bed[1]) / 300, 'data-pp-item': it.id, 'data-pp-copy': it.copy }));
      }
      prev.append(el('figure', { style: 'margin:0' }, svg, el('figcaption', { className: 'pc-note' }, t('mw62.plate', { n: k + 1 }))));
    });
    summary.textContent = t('mw62.summary', { parts: plan.rows.filter((r) => !r.skip && !plan.tooBig.includes(r)).length, copies: plan.copyCount, plates: plan.plates.length });
    const dl = body.closest('dialog')?.querySelector('button[data-key="download"]');
    if (dl) dl.disabled = !plan.copyCount;
  }
  let pickKey = null;
  render();
  const answer = ctx.ask({ title: t('mw62.title'), body, wide: true, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn'], ['pick', '', 'pc-btn'], ['download', t('mw62.download'), 'pc-btn is-primary']] });
  queueMicrotask(() => { const d = body.closest('dialog'); const pk = d?.querySelector('button[data-key="pick"]'); if (pk) pk.hidden = true; const dl = d?.querySelector('button[data-key="download"]'); if (dl) dl.disabled = !planFor(asm(), buildPart).copyCount; });
  const key = await answer;
  if (key === 'pick' && pickKey) return { pick: pickKey };
  if (key !== 'download') return null;
  const fin = planFor(asm(), buildPart);
  if (!fin.copyCount) { ctx.status(t('mw62.nothing')); return null; }
  const f = filesFor(fin, baseName, format);
  ctx.download(f.data, f.name, f.type);
  ctx.status(t('mw62.done', { file: f.name, parts: fin.rows.filter((r) => !r.skip && !fin.tooBig.includes(r)).length, copies: fin.copyCount, plates: fin.plates.length }) + (fin.tooBig.length ? ' ' + t('mw62.too_big', { names: fin.tooBig.map((r) => r.name).join(', '), w: fin.print.bed[0], d: fin.print.bed[1] }) : ''));
  return { done: true, file: f.name };
}
