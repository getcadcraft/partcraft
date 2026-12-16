/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-overview-ui.js — 0.15 MW.758: Export › Print overview (time and material)… (the window; the work is in print-overview.js).
 *
 *   openPrintOverview(ctx, { baseName, mode: 'assembly' | 'part', entries() → [entry], print: asm.print | null, choice }) → Promise<void>
 *       ctx = { el, ask, status, download }. The slicing is the 3D Print add-on's (window.ccPartPrint); without it the window
 *       is offered after the add-on is added. Nothing here changes the design.
 */
import { t } from './i18n.js';
import * as PU from './part-units.js';
import * as LM from './print-lists.js';
import * as O from './print-overview.js';

const ADDON = 'print3d';
const DESIGN_HEIGHT = 250;   // Parts for printing keeps a bed's width and depth only; the option's name says the height taken
let kept = null;   // the choices of this session, so a second look starts as the last one was

async function printAddon(ctx) {
  if (window.ccPartPrint) return window.ccPartPrint;
  const loader = window.ccAddons?.loader, entry = loader?.list().find((a) => a.id === ADDON && a.state !== 'refused');
  if (!entry) { ctx.status(t('mw758.no_addon')); return null; }
  if (entry.state === 'active') { ctx.status(t('mw758.addon_old')); return null; }
  const key = await ctx.ask({ title: t('mw758.add.title'), text: t('mw758.add.text'), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['add', t('mw758.add.button'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (key !== 'add') return null;
  await loader.setEnabled(ADDON, true);
  if (!window.ccPartPrint) ctx.status(t('mw758.addon_old'));
  return window.ccPartPrint || null;
}

/** A small picture of the part as it lies on the bed: its triangles seen from above and in front, far ones first. */
function thumbnail(mesh, color) {
  const size = 56, c = document.createElement('canvas');
  c.width = c.height = size * 2; c.style.width = c.style.height = size + 'px';
  const g = c.getContext('2d');
  if (!mesh || !g) return c;
  const P = mesh.positions, I = mesh.indices, n = P.length / 3, X = new Float64Array(n), Y = new Float64Array(n), D = new Float64Array(n);
  const a = Math.SQRT1_2, ce = Math.cos(0.6), se = Math.sin(0.6);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const u = (P[i * 3] - P[i * 3 + 1]) * a, v = (P[i * 3] + P[i * 3 + 1]) * a, z = P[i * 3 + 2];
    X[i] = u; Y[i] = -(z * ce + v * se); D[i] = v * ce - z * se;
    x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); y0 = Math.min(y0, Y[i]); y1 = Math.max(y1, Y[i]);
  }
  const k = (size * 2 - 8) / Math.max(x1 - x0, y1 - y0, 1e-9), ox = size - ((x0 + x1) / 2) * k, oy = size - ((y0 + y1) / 2) * k;
  const faces = [];
  for (let f = 0; f < I.length; f += 3) faces.push([f, D[I[f]] + D[I[f + 1]] + D[I[f + 2]]]);
  faces.sort((p, q) => q[1] - p[1]);
  const rgb = /^#[0-9a-f]{6}$/i.test(color || '') ? [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) : [143, 163, 184];
  for (const [f] of faces) {
    const i = I[f], j = I[f + 1], l = I[f + 2];
    const ux = P[j * 3] - P[i * 3], uy = P[j * 3 + 1] - P[i * 3 + 1], uz = P[j * 3 + 2] - P[i * 3 + 2], vx = P[l * 3] - P[i * 3], vy = P[l * 3 + 1] - P[i * 3 + 1], vz = P[l * 3 + 2] - P[i * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, len = Math.hypot(nx, ny, nz) || 1;
    const lit = 0.55 + 0.45 * Math.abs((-0.3 * nx - 0.5 * ny + 0.8 * nz) / len);
    g.fillStyle = g.strokeStyle = 'rgb(' + rgb.map((v) => Math.round(v * lit)).join(',') + ')';
    g.beginPath(); g.moveTo(ox + X[i] * k, oy + Y[i] * k); g.lineTo(ox + X[j] * k, oy + Y[j] * k); g.lineTo(ox + X[l] * k, oy + Y[l] * k); g.closePath(); g.fill(); g.stroke();
  }
  return c;
}

export async function openPrintOverview(ctx, { baseName, mode, entries, print = null, choice = null }) {
  const list = entries();
  if (!list.length) { ctx.status(t('mw758.none')); return; }
  const addon = await printAddon(ctx);
  if (!addon) return;
  const { el } = ctx, profiles = await addon.profiles();
  const lists = LM.loadLists(), pick = print?.choice || choice || null;
  const opt = (v, label, on) => el('option', { value: v, selected: !!on }, label);

  // ---- printers: the design's own, the person's lists, the slicer's
  const printers = new Map();
  const listed = (p, nozzle) => ({ name: p.name, bed: p.bed.slice(), shape: p.shape, nozzle: nozzle ?? p.nozzle });
  const designBed = pick?.printer ? null : print?.bed ? { name: t('mw758.printer.bed', { w: PU.num(print.bed[0]), d: PU.num(print.bed[1]), h: PU.num(DESIGN_HEIGHT) }), bed: [print.bed[0], print.bed[1], DESIGN_HEIGHT], shape: 'rect' } : null;
  if (pick?.printer && pick.printer.kind !== 'resin') printers.set('design', listed(pick.printer, pick.nozzle));
  if (designBed) printers.set('design', designBed);
  for (const p of lists.printers) if (p.kind !== 'resin' && p.name.toLowerCase() !== printers.get('design')?.name.toLowerCase()) printers.set('list:' + p.name, listed(p));
  for (const p of profiles.printers) printers.set('slicer:' + p.id, { id: p.id, name: p.label, bed: p.bed.slice(), shape: 'rect' });

  // ---- materials: the design's own, the person's lists, the four the slicer knows
  const materials = new Map();
  if (pick?.material && pick.material.kind !== 'resin') materials.set('design', pick.material);
  for (const m of lists.materials) if (m.kind !== 'resin' && m.name.toLowerCase() !== materials.get('design')?.name.toLowerCase()) materials.set('list:' + m.name, m);
  for (const m of O.BUILT_IN) materials.set('built:' + m.id, m);

  const was = kept || {};
  const chosen = (map, key, fallback) => (map.has(key) ? key : map.has('design') ? 'design' : map.has(fallback) ? fallback : map.keys().next().value);
  const start = {
    printer: chosen(printers, was.printer, 'slicer:medium'), material: chosen(materials, was.material, 'built:pla'),
    quality: was.quality || 'normal', infill: was.infill ?? 15, supports: !!was.supports,
  };
  const printerSel = el('select', { className: 'pc-select', dataset: { poPrinter: '' } }, ...[...printers].map(([k, p]) => opt(k, p.name, k === start.printer)));
  const materialSel = el('select', { className: 'pc-select', dataset: { poMaterial: '' } }, ...[...materials].map(([k, m]) => opt(k, m.name, k === start.material)));
  const qualitySel = el('select', { className: 'pc-select', dataset: { poQuality: '' } }, ...profiles.qualities.map((q) => opt(q.id, q.label, q.id === start.quality)));
  const infillBox = el('input', { type: 'number', className: 'pc-input', min: '0', max: '100', step: '1', value: String(start.infill), inputMode: 'numeric', dataset: { poInfill: '' } });
  const supportsBox = el('input', { type: 'checkbox', checked: start.supports, dataset: { poSupports: '' } });
  const field = (label, input) => el('label', { className: 'pc-field' }, el('span', {}, label), input);
  const settings = () => {
    const v = Number(infillBox.value);
    return { printer: printerSel.value, material: materialSel.value, quality: qualitySel.value, infill: infillBox.value !== '' && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 15, supports: supportsBox.checked };
  };

  const workBtn = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { poWork: '' } }, t('mw758.work'));
  const cancelBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', hidden: true, dataset: { poCancel: '' } }, t('mw758.cancel'));
  const csvBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', disabled: true, dataset: { poCsv: '' } }, t('mw758.csv'));
  const bar = el('progress', { max: '1', value: '0', hidden: true, style: 'width:100%', dataset: { poBar: '' } });
  const say = el('p', { className: 'pc-note', role: 'status', dataset: { poStatus: '' } });
  const out = el('div', { style: 'overflow:auto', dataset: { poOut: '' } });
  const body = el('div', { className: 'pc-form', dataset: { poWindow: mode } },
    el('p', { className: 'pc-note' }, t(mode === 'assembly' ? 'mw758.intro.asm' : 'mw758.intro.part')),
    field(t('pcc.printer'), printerSel), field(t('pcc.material'), materialSel), field(t('mw758.quality'), qualitySel),
    field(t('mw758.infill'), infillBox), field(t('mw758.supports'), supportsBox),
    el('p', { className: 'pc-note' }, t('mw758.keeps')),
    el('div', { className: 'pc-actions' }, workBtn, cancelBtn, csvBtn), bar, say, out);

  let running = null, lines = null;
  const stale = () => { if (!lines || running) return; csvBtn.disabled = true; out.dataset.poStale = '1'; out.style.opacity = '0.55'; say.textContent = t('mw758.stale'); };
  for (const input of [printerSel, materialSel, qualitySel, infillBox, supportsBox]) { input.addEventListener('change', stale); input.addEventListener('input', stale); }

  const size = (s) => (s ? s.map((v) => PU.num(v, 'len', PU.current(), 1)).join(' × ') : '–');
  const money = (v) => (v === null ? '–' : v.toFixed(2));
  const note = (r) => (r.status === 'too_big' ? t('mw758.row.too_big') : r.status === 'skipped' ? t('mw758.row.skipped') : r.status === 'failed' ? t('mw758.row.' + r.why) : r.overhang ? t('mw758.row.overhang') : '');
  const HEAD = ['mw758.col.part', 'mw758.col.count', 'mw758.col.material', 'mw758.col.size', 'mw758.col.time', 'mw758.col.grams', 'mw758.col.cost', 'mw758.col.time_all', 'mw758.col.grams_all', 'mw758.col.cost_all', 'mw758.col.note'];
  const texts = (r) => {
    const ok = r.status === 'ok';
    return [r.name, String(r.count), r.material, size(r.size),
      ok ? O.clock(r.seconds) : '–', ok ? r.grams.toFixed(1) : '–', ok ? money(r.cost) : '–',
      ok ? O.clock(r.seconds * r.count) : '–', ok ? (r.grams * r.count).toFixed(1) : '–', ok && r.cost !== null ? money(r.cost * r.count) : '–', note(r)];
  };

  function show(rows) {
    const sum = O.totals(rows), head = HEAD.map((k) => PU.words(t(k)));
    const foot = [t('mw758.total'), String(sum.copies), '', '', '', '', '', O.clock(sum.seconds), sum.grams.toFixed(1), money(sum.cost), ''];
    const left = sum.left.length ? t('mw758.left', { n: sum.left.length, names: sum.left.map((r) => r.name).join(', ') }) : '';
    const noCost = sum.costMissing && sum.cost !== null ? t('mw758.cost_partial', { n: sum.costMissing }) : '';
    const table = el('table', { className: 'pc-table', dataset: { poTable: '' } },
      el('thead', {}, el('tr', {}, el('th', {}, ''), ...head.map((h) => el('th', {}, h)))),
      el('tbody', {}, ...rows.map((r) => el('tr', { dataset: { poRow: r.key, poState: r.status, poSeconds: r.seconds ?? '', poGrams: r.grams ?? '', poCount: r.count } },
        el('td', {}, thumbnail(r.mesh, r.color)), ...texts(r).map((v) => el('td', {}, v))))),
      el('tfoot', {}, el('tr', { dataset: { poTotal: '', poSeconds: sum.seconds, poGrams: sum.grams } }, el('td', {}, ''), ...foot.map((v) => el('th', {}, v)))));
    out.replaceChildren(table, ...[left, noCost].filter(Boolean).map((x) => el('p', { className: 'pc-note', dataset: { poLeft: '' } }, x)), el('p', { className: 'pc-note' }, t('mw758.how')));
    lines = [head, ...rows.map(texts), foot, ...[left, noCost].filter(Boolean).map((x) => [x])];
  }

  async function work() {
    if (running) return;
    const s = settings(), ctl = new AbortController();
    kept = s; running = ctl;
    infillBox.value = String(s.infill);
    workBtn.disabled = true; csvBtn.disabled = true; cancelBtn.hidden = false; bar.hidden = false; bar.value = 0;
    for (const input of [printerSel, materialSel, qualitySel, infillBox, supportsBox]) input.disabled = true;
    try {
      const rows = await O.workOut(entries(), {
        printer: printers.get(s.printer), material: materials.get(s.material), settings: s, slice: addon.slice, signal: ctl.signal,
        onStep: (p) => {
          bar.value = (p.i + (p.layers ? p.layer / p.layers : 0)) / p.n;
          say.textContent = t('mw758.progress', { i: p.i + 1, n: p.n, name: p.name });
        },
      });
      if (ctl.signal.aborted) throw new DOMException('aborted', 'AbortError');
      delete out.dataset.poStale; out.style.opacity = '';
      show(rows);
      say.textContent = t('mw758.done', { n: rows.length });
      csvBtn.disabled = false;
    } catch (err) {
      if (err?.name !== 'AbortError') { console.error(err); say.textContent = t('mw758.failed'); }
      else say.textContent = t('mw758.cancelled');
      if (lines) { out.dataset.poStale = '1'; out.style.opacity = '0.55'; }
    } finally {
      running = null; workBtn.disabled = false; cancelBtn.hidden = true; bar.hidden = true;
      for (const input of [printerSel, materialSel, qualitySel, infillBox, supportsBox]) input.disabled = false;
    }
  }
  workBtn.addEventListener('click', work);
  cancelBtn.addEventListener('click', () => running?.abort());
  csvBtn.addEventListener('click', () => {
    if (!lines) return;
    const file = (String(baseName || 'parts').replace(/[^\p{L}\p{N}._ -]+/gu, '_').trim().slice(0, 80) || 'parts') + ' - print overview.csv';   // i18n-ignore: download file name
    ctx.download(O.csvText(lines), file, 'text/csv');
    say.textContent = t('mw758.saved', { file });
  });

  const answer = ctx.ask({ title: t('mw758.title'), body, wide: true, buttons: [['cancel', t('mw758.close'), 'pc-btn btn-line btn-xs-cc']] });
  queueMicrotask(() => { workBtn.focus(); work(); });
  await answer;
  running?.abort();   // closing the window stops the slicing
}
