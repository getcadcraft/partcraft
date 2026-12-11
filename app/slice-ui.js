/* SPDX-License-Identifier: Apache-2.0 */
/**
 * slice-ui.js (0.14 MW.279): the Slice choice of the Measure tool. The math is slice-query.js; measure-ui.js holds the card.
 *
 *   createSlice(ctx) → { node() (the card's body, rebuilt), marks(group), pickFace({ n, c } | null), picking, stopPicking(),
 *                        reset(), result }
 *   ctx = { el, THREE, status(msg, keep), mesh() → { positions, indices } | null, units(), download(bytes, name, type),
 *           fileBase(), changed() (redraw the outlines) }
 * A base plane's height is the model coordinate along it (top: Y). A picked face's is the depth below that face.
 */
import * as Q from './slice-query.js';
import * as ME from './measure.js';
import * as DU from './drawing-units.js';
import { sectionRange } from './section.js';
import { dxfLoops } from './export.js';
import { svgText } from './outline-svg.js';
import { t } from './i18n.js';

export function createSlice(ctx) {
  const { el, THREE } = ctx;
  const st = { base: 'top', face: null, height: null, picking: false, result: null, table: null, from: null, to: null, step: null, rows: null, mesh: null };
  let cache = null, results = null, field = null, slider = null, tableBox = null, frame = 0;

  const factor = () => (DU.isInch(ctx.units()) ? 25.4 : 1);
  const symbol = () => (factor() === 1 ? 'mm' : 'in');
  const shown = (mm) => String(Number((mm / factor()).toFixed(4)) + 0);
  const typed = (text) => { const s = String(text).trim().replace(',', '.'); return s === '' ? NaN : Number(s) * factor(); };
  const exact = (v) => String(Number(v.toPrecision(12)) + 0);

  const normal = () => (st.base === 'face' ? st.face.n : Q.SLICE_PLANES[st.base]);
  const planeC = (h) => (st.base === 'face' ? st.face.c - h : h);
  /** [lowest, highest] height that still meets the part. */
  function range() {
    const P = ctx.mesh()?.positions;
    if (!P?.length) return [0, 0];
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < min[k]) min[k] = P[i]; if (P[i] > max[k]) max[k] = P[i]; }
    const [lo, hi] = sectionRange({ min, max }, normal());
    return st.base === 'face' ? [st.face.c - hi, st.face.c - lo] : [lo, hi];
  }
  function cutter() {
    const mesh = ctx.mesh(), n = normal();
    if (!mesh) return null;
    if (cache?.mesh !== mesh.positions || cache.key !== String(n)) cache = { mesh: mesh.positions, key: String(n), at: Q.slicer(mesh, n) };
    return cache.at;
  }
  function middle() {
    const [lo, hi] = range();
    // seven digits: a mesh's corners carry 32-bit noise, which is not a height anyone means
    st.height = Number(((lo + hi) / 2).toPrecision(7));
    st.from = Number(lo.toPrecision(7)); st.to = Number(hi.toPrecision(7)); st.step = Number(((hi - lo) / 4).toPrecision(7)) || 1;
    st.rows = null;
  }

  function compute() {
    const at = cutter();
    st.result = at && Number.isFinite(st.height) ? at(planeC(st.height)) : null;
  }
  function showResults() {
    if (!results) return;
    const r = st.result, u = ctx.units(), kids = [];
    if (!r) kids.push(el('p', { className: 'pc-note' }, t('slice.err.no_solid')));
    else {
      if (!r.loops.length) kids.push(el('p', { className: 'pc-note', 'data-slice-none': '' }, t('slice.none')));
      else {
        const dl = el('dl', { className: 'pc-dl pc-measure-dl' });
        for (const [key, label, value] of [['area', t('slice.row.area'), ME.areaWords(r.area, u)], ['perimeter', t('slice.row.perimeter'), ME.lengthWords(r.perimeter, u)],
          ['pieces', t('slice.row.pieces'), String(r.pieces)], ['holes', t('slice.row.holes'), String(r.holes)],
          ['size', t('slice.row.size'), r.size.map((v) => ME.lengthWords(v, u)).join(' × ')], ['centroid', t('slice.row.centroid'), r.centroid.map((v) => ME.lengthWords(v, u)).join(', ')]]) {
          dl.append(el('dt', {}, label), el('dd', { 'data-slice-value': key }, value));
        }
        kids.push(dl);
      }
      if (r.open) kids.push(el('p', { className: 'pc-note text-warning', 'data-slice-open': String(r.open) }, t('slice.open', { n: r.open })));
      if (r.nudged) kids.push(el('p', { className: 'pc-note', 'data-slice-nudged': '' }, t('slice.nudged')));
      kids.push(el('p', { className: 'pc-note' }, t('slice.mesh')));
    }
    results.replaceChildren(...kids);
    for (const b of results.parentElement?.querySelectorAll('[data-slice-save]') || []) b.disabled = !r?.loops.length;
  }
  function update() { compute(); showResults(); ctx.changed(); }

  // ---------------------------------------------------------------- saving
  function save(kind) {
    const r = st.result;
    if (!r?.loops.length) return;
    const name = ctx.fileBase() + '-slice.' + kind;
    if (kind === 'dxf') ctx.download(dxfLoops(r.loops).text, name, 'image/vnd.dxf');
    else {
      const paths = r.loops.map((l) => ({ closed: true, group: signed(l) < 0 ? 'inner' : 'outer', segs: l.map((a, i) => ({ k: 'line', a, b: l[(i + 1) % l.length] })) }));
      ctx.download(svgText(paths, { title: ctx.fileBase() }), name, 'image/svg+xml');
    }
    ctx.status(t('slice.saved', { file: name }));
  }
  const signed = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + (p[0] - l[0][0]) * (q[1] - l[0][1]) - (q[0] - l[0][0]) * (p[1] - l[0][1]); }, 0);

  // ---------------------------------------------------------------- the heights table
  const columns = () => [t('slice.col.height', { unit: symbol() }), t('slice.col.area', { unit: symbol() + '²' }), t('slice.col.perimeter', { unit: symbol() }), t('slice.col.pieces'), t('slice.col.holes'), t('slice.col.open')];
  const cells = (row) => { const k = factor(); return [exact(row.height / k), exact(row.area / (k * k)), exact(row.perimeter / k), String(row.pieces), String(row.holes), String(row.open)]; };
  function makeTable() {
    try {
      const at = cutter();
      if (!at) throw new Error(t('slice.err.no_solid'));
      st.rows = Q.sliceHeights(st.from, st.to, st.step).map((height) => { const r = at(planeC(height)); return { height, area: r.area, perimeter: r.perimeter, pieces: r.pieces, holes: r.holes, open: r.open }; });
      ctx.status(t('slice.made', { n: st.rows.length }));
    } catch (err) { st.rows = null; ctx.status(err.message, true); }
    showTable();
  }
  function showTable() {
    if (!tableBox) return;
    if (!st.rows) { tableBox.replaceChildren(); return; }
    const short = (v, i) => (i < 3 ? String(Number(Number(v).toFixed(3)) + 0) : v);
    const table = el('table', { className: 'pc-slice-table', 'data-slice-table': '' },
      el('thead', {}, el('tr', {}, ...columns().map((c) => el('th', { scope: 'col' }, c)))),
      el('tbody', {}, ...st.rows.map((row) => el('tr', {}, ...cells(row).map((v, i) => el('td', {}, short(v, i)))))));
    const text = (sep, quote) => [columns().map(quote), ...st.rows.map(cells)].map((r) => r.join(sep)).join('\r\n') + '\r\n';
    const copy = async () => { try { await navigator.clipboard.writeText(text('\t', (c) => c)); ctx.status(t('ui.measure.copied')); } catch { ctx.status(t('ui.measure.copy_refused')); } };
    tableBox.replaceChildren(el('div', { className: 'pc-slice-scroll' }, table),
      el('div', { className: 'pc-actions' },
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-slice-copy': '', onclick: copy }, t('ui.measure.copy')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-slice-csv': '', onclick: () => { const name = ctx.fileBase() + '-heights.csv'; ctx.download(text(',', (c) => '"' + c.replace(/"/g, '""') + '"'), name, 'text/csv'); ctx.status(t('slice.saved', { file: name })); } }, t('slice.csv'))));
  }

  // ---------------------------------------------------------------- the card's body
  function node() {
    const mesh = ctx.mesh();
    if (mesh?.positions !== st.mesh) { st.mesh = mesh?.positions; st.rows = null; }
    if (st.height === null && mesh) middle();
    const [lo, hi] = st.height === null ? [0, 0] : range();
    const select = el('select', { className: 'pc-select', 'aria-label': t('section.plane'), 'data-slice-plane': '' },
      ...Object.keys(Q.SLICE_PLANES).map((k) => el('option', { value: k }, t('section.base.' + k))),   // i18n-keys: section.base.front section.base.top section.base.right
      st.face ? el('option', { value: 'face' }, t('section.base.face')) : null);
    select.value = st.base;
    select.addEventListener('change', () => { st.base = select.value; st.picking = false; middle(); redraw('[data-slice-plane]'); });
    const pick = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-slice-pick': '', 'aria-pressed': String(st.picking), onclick: () => { st.picking = !st.picking; ctx.status(st.picking ? t('slice.pick.hint') : '', st.picking); redraw('[data-slice-pick]'); } }, t('section.pick'));
    const label = t(st.base === 'face' ? 'slice.depth' : 'slice.height', { unit: symbol() });
    field = el('input', { className: 'pc-input', type: 'text', inputMode: 'decimal', 'aria-label': label, 'data-slice-height': '' });
    field.value = st.height === null ? '' : shown(st.height);
    const commit = () => {
      const v = typed(field.value);
      if (!Number.isFinite(v)) { ctx.status(t('slice.err.height'), true); field.value = shown(st.height); return; }
      if (field.value === shown(st.height)) return;
      st.height = v; slider.value = String(v); update();
    };
    field.addEventListener('change', commit);
    field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
    slider = el('input', { type: 'range', className: 'pc-slice-slider', 'aria-label': t('slice.slider'), min: String(lo), max: String(hi), step: String((hi - lo) / 200 || 1), 'data-slice-slider': '' });
    slider.value = String(st.height ?? 0);
    slider.addEventListener('input', () => {
      st.height = Number(Number(slider.value).toPrecision(7)); field.value = shown(st.height);
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; update(); });
    });
    results = el('div', { 'data-slice-results': '', 'aria-live': 'polite' });
    const heightsInput = (key, text) => {
      const i = el('input', { className: 'pc-input', type: 'text', inputMode: 'decimal', ['data-slice-' + key]: '' });
      i.value = st[key] === null ? '' : shown(st[key]);
      i.addEventListener('input', () => { st[key] = typed(i.value); st.rows = null; showTable(); });
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); makeTable(); } });
      return el('label', {}, el('span', {}, text), i);
    };
    tableBox = el('div', {});
    const out = el('div', { 'data-slice': '' },
      el('div', { className: 'pc-measure-mat' }, el('span', {}, t('section.plane')), select, pick),
      st.picking ? el('p', { className: 'pc-note' }, t('slice.pick.hint')) : null,
      el('label', { className: 'pc-measure-mat' }, el('span', {}, label), field),
      slider, results,
      el('div', { className: 'pc-actions' },
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-slice-save': 'dxf', onclick: () => save('dxf') }, t('slice.dxf')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-slice-save': 'svg', onclick: () => save('svg') }, t('slice.svg'))),
      el('p', { className: 'pc-note' }, t('slice.save.note')),
      el('p', { className: 'pc-stab-head' }, el('strong', {}, t('slice.table'))),
      el('div', { className: 'pc-slice-steps' }, heightsInput('from', t('slice.from')), heightsInput('to', t('slice.to')), heightsInput('step', t('slice.step')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-slice-make': '', onclick: makeTable }, t('slice.make'))),
      tableBox);
    compute(); showResults(); showTable();
    return out;
  }
  let host = null;
  /** Rebuild in place, keeping the keyboard on the control that asked. */
  function redraw(focus) {
    const old = host;
    if (!old?.isConnected) return;
    host = node();
    old.replaceWith(host);
    if (focus) host.querySelector(focus)?.focus();
    ctx.changed();
  }

  function marks(g, color) {
    const r = st.result;
    if (!r) return;
    for (const l of r.loops) {
      const line = new THREE.LineLoop(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(l.flatMap((p) => Q.toWorld(r.frame, p)), 3)), new THREE.LineBasicMaterial({ color, depthTest: false }));
      line.renderOrder = 12; g.add(line);
    }
  }

  return {
    node: () => (host = node()), marks,
    get picking() { return st.picking; }, get result() { return st.result; }, state: st,
    stopPicking: () => { st.picking = false; ctx.status(''); redraw('[data-slice-pick]'); },
    /** A flat face's plane { n (outward), c }, or null when what was clicked is not flat. */
    pickFace(face) {
      if (!face) { ctx.status(t('section.need_flat'), true); return; }
      st.face = face; st.base = 'face'; st.picking = false;
      const [, hi] = range();
      st.height = Number((hi / 2).toPrecision(7)); st.from = 0; st.to = Number(hi.toPrecision(7)); st.step = Number((hi / 4).toPrecision(7)) || 1; st.rows = null;
      ctx.status('');
      redraw('[data-slice-height]');
    },
    reset: () => { Object.assign(st, { base: 'top', face: null, height: null, picking: false, result: null, rows: null, mesh: null }); cache = null; host = null; },
  };
}
