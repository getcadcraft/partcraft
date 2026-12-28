/* SPDX-License-Identifier: Apache-2.0 */
/**
 * measure-points-ui.js — Points against a body, a choice of the Measure card (0.16 MW.1252). The math is measure-points.js.
 *
 *   createPoints(ctx) → { reset(), node() → the card's contents, pick(pk, h, x, y), marks(group, color), refresh(), rows(), state }
 *   ctx = { el, THREE, status(msg, keep), units() → drawing-units.js units or null, targets(), sketches() → [{ id, name,
 *           points: [world] }], project(p) → screen [x, y] or null, exact(target, faces, points) → Promise | null (the exact
 *           worker), download(text, name, type), fileBase(), changed() (draw the card again), marksChanged() }
 *   A click: the first chooses the body when more than one is there; after that a sketch point within 10 px, else what
 *   Measure snaps to (a corner, a midpoint, a center) or the spot on the face. Points keep the coordinates they were added
 *   with; the figures follow the body after a rebuild.
 */
import * as MP from './measure-points.js';
import * as ME from './measure.js';
import * as DU from './drawing-units.js';
import { csvCell } from './bom.js';
import { t } from './i18n.js';

export function createPoints(ctx) {
  const { el, THREE } = ctx;
  const st = { body: '', points: [], result: null, error: '', hover: -1, busy: false, seq: 0 };
  let shape = null;   // { build, key, s }: the body's mesh made ready once

  const choices = () => {
    const ts = ctx.targets(), out = [];
    for (const tg of ts) {
      if (tg.id) out.push({ key: tg.id, name: tg.name, target: tg, tris: null });   // a placed part of an assembly is one body
      else for (const b of MP.bodiesOf(tg.part, tg.build)) out.push({ key: b.id, name: b.name, target: tg, tris: b.tris });
    }
    return out;
  };
  const chosen = () => { const all = choices(); return all.find((c) => c.key === st.body) || (all.length === 1 ? all[0] : null); };

  // ---------------------------------------------------------------- units
  const per = () => { const u = ctx.units(); return DU.isMetricPick(u) ? DU.perOf(u) : DU.isInch(u) ? 25.4 : 1; };
  const mark = () => { const u = ctx.units(); return DU.isMetricPick(u) ? DU.markFor(u) : DU.isInch(u) ? 'in' : 'mm'; };
  const places = () => ctx.units()?.places ?? (mark() === 'in' ? 4 : mark() === 'm' ? 6 : 3);
  const num = (mm) => { const s = (mm / per()).toFixed(places()); return /^-[0.]+$/.test(s) ? s.slice(1) : s; };
  const at = (p) => p.map(num).join(', ');
  /** +12.500 mm, −8.000 mm, 0.000 mm: the sign, then the same writer as the other distances. */
  const signed = (d) => (d > 0 ? '+' : d < 0 ? '\u2212' : '') + ME.lengthWords(Math.abs(d), { ...(ctx.units() || { unit: 'mm' }), places: places() });
  const where = (r) => t(r.d === 0 ? 'measure.points.surface' : r.inside ? 'measure.points.inside' : 'measure.points.outside');

  // ---------------------------------------------------------------- the figures
  async function compute() {
    const seq = ++st.seq, body = chosen();
    st.error = ''; st.result = null; st.busy = false;
    if (!body || !st.points.length) { ctx.changed(); ctx.marksChanged(); return; }
    try {
      const { build, matrix } = body.target;
      if (!shape || shape.build !== build || shape.key !== body.key + String(matrix)) shape = { build, key: body.key + String(matrix), s: MP.bodyShape(build, { tris: body.tris, matrix }) };
      let exact = null;
      const asked = shape.s.closed && build.faces && build.mesh.triFace ? ctx.exact(body.target, MP.facesOf(build, body.tris), st.points) : null;
      if (asked) {
        st.busy = true; ctx.changed();
        try { exact = await asked; } catch (err) { ctx.status(t('ui.measure.exact_failed', { error: err.message }), true); }
        if (seq !== st.seq) return;
        st.busy = false;
      }
      st.result = MP.signedDistances(build, st.points, { shape: shape.s, exact });
    } catch (err) { st.error = err.message; st.busy = false; }
    st.hover = -1;
    ctx.changed(); ctx.marksChanged();
  }

  function add(points) {
    const room = MP.MAX_POINTS - st.points.length;
    if (points.length > room) ctx.status(t('measure.points.full', { n: MP.MAX_POINTS }), true);
    st.points.push(...points.slice(0, Math.max(0, room)).map((p) => [...p]));
    compute();
  }

  function pick(pk, h, x, y) {
    const all = choices();
    if (!chosen()) {   // the first click names the body
      let found = null;
      const tg = h?.inst ? all.find((c) => c.target.id === h.inst) : null;
      found = tg || all.find((c) => !c.target.id && c.tris && h?.tri !== undefined && c.tris.includes(h.tri)) || null;
      if (!found) { ctx.status(t('measure.points.pick_body'), true); return; }
      st.body = found.key; ctx.status(t('measure.points.pick_points'), true); compute();
      return;
    }
    let best = null;
    for (const sk of ctx.sketches()) for (const p of sk.points) {
      const s = ctx.project(p);
      const d = s ? Math.hypot(s[0] - x, s[1] - y) : Infinity;
      if (d <= 10 && (!best || d < best.d)) best = { d, p };
    }
    if (best) { add([best.p]); return; }
    if (pk && ME.isPointPick(pk)) { const M = pk.matrix, p = pk.local; add([M ? [0, 1, 2].map((k) => M[k] * p[0] + M[4 + k] * p[1] + M[8 + k] * p[2] + M[12 + k]) : p]); return; }
    ctx.status(t('measure.points.pick_points'), true);
  }

  // ---------------------------------------------------------------- what is shown
  function rows() {
    if (!st.result) return [];
    return st.result.map((r, i) => [String(i + 1), at(r.p), signed(r.d), where(r), at(r.near)]);
  }
  const head = () => [t('measure.points.col.n'), t('measure.points.col.at'), t('measure.points.col.distance'), t('measure.points.col.where'), t('measure.points.col.near')];
  async function copy() {
    const text = [head(), ...rows()].map((r) => r.join('\t')).join('\n');
    st.copied = text;
    try { await navigator.clipboard.writeText(text); ctx.status(t('ui.measure.copied')); } catch { ctx.status(t('ui.measure.copy_refused')); }
  }
  function csv() {
    const unit = mark(), col = (name) => t('measure.points.csv_unit', { name, unit });
    const lines = [[t('measure.points.col.n'), col('X'), col('Y'), col('Z'), col(t('measure.points.col.distance')), t('measure.points.col.where'), ...['X', 'Y', 'Z'].map((axis) => col(t('measure.points.csv_near', { axis }))), t('measure.points.csv_approx')].map((v) => csvCell(v)).join(',')];
    st.result.forEach((r, i) => lines.push([...[i + 1, ...r.p.map(num), num(r.d)].map((v) => csvCell(v, { text: false })), csvCell(where(r)), ...r.near.map(num).map((v) => csvCell(v, { text: false })), csvCell(t(r.approximate ? 'measure.points.csv_yes' : 'measure.points.csv_no'))].join(',')));
    return lines.join('\r\n') + '\r\n';
  }
  function save() {
    const name = ctx.fileBase() + ' - points.csv';
    st.saved = csv();
    ctx.download(st.saved, name, 'text/csv');
    ctx.status(t('measure.points.saved', { name }));
  }

  const btn = (label, attr, onclick, extra = {}) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', [attr]: '', onclick, ...extra }, label);
  const hover = (i) => { if (st.hover === i) return; st.hover = i; ctx.marksChanged(); };

  function node() {
    const all = choices(), body = chosen(), out = [];
    const sel = el('select', { className: 'pc-select', 'aria-label': t('measure.points.body'), 'data-points-body': '' },
      ...(all.length === 1 ? [] : [el('option', { value: '' }, t('measure.points.body_none'))]), ...all.map((c) => el('option', { value: c.key }, c.name || t('measure.points.body'))));
    sel.value = body?.key || '';
    sel.addEventListener('change', () => { st.body = sel.value; compute(); });
    out.push(el('label', { className: 'pc-measure-mat' }, el('span', {}, t('measure.points.body')), sel));
    out.push(el('p', { className: 'pc-note' }, t(body ? 'measure.points.pick_points' : 'measure.points.pick_body')));

    const boxes = ['x', 'y', 'z'].map((k) => el('input', { type: 'text', inputMode: 'decimal', className: 'pc-input', 'aria-label': k, placeholder: k, ['data-points-' + k]: '', value: st.typed?.[k] || '' }));
    const bad = el('p', { className: 'pc-perr', role: 'alert', 'data-points-bad': '' });
    const put = () => {
      const v = boxes.map((b) => Number(b.value.trim().replace(',', '.').replace('\u2212', '-')));
      if (boxes.some((b) => !b.value.trim()) || !v.every((n) => Number.isFinite(n) && Math.abs(n) <= 1e9)) { bad.textContent = t('measure.points.bad'); return; }
      st.typed = null;
      add([v.map((n) => n * per())]);
    };
    boxes.forEach((b, i) => {
      b.addEventListener('input', () => { st.typed = { ...(st.typed || {}), ['xyz'[i]]: b.value }; });
      b.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); put(); } });
    });
    out.push(el('div', { className: 'pc-points-type' }, el('span', {}, t('measure.points.type')), ...boxes, btn(t('measure.points.add'), 'data-points-add', put)),
      el('p', { className: 'pc-note' }, t('measure.points.type_unit', { unit: mark() })), bad);

    const sketches = ctx.sketches().filter((s) => s.points.length);
    if (sketches.length) {
      const sk = el('select', { className: 'pc-select', 'aria-label': t('measure.points.sketch'), 'data-points-sketch': '' }, el('option', { value: '' }, t('measure.points.sketch_pick')),
        ...sketches.map((s) => el('option', { value: s.id }, t('measure.points.sketch_option', { name: s.name, n: s.points.length }))));
      sk.addEventListener('change', () => { const s = sketches.find((x) => x.id === sk.value); if (s) add(s.points); });
      out.push(el('label', { className: 'pc-measure-mat' }, el('span', {}, t('measure.points.sketch')), sk));
    }

    if (st.busy) out.push(el('p', { className: 'pc-note' }, t('ui.measure.working')));
    else if (st.error) out.push(el('p', { className: 'pc-perr', role: 'alert', 'data-points-error': '' }, st.error));
    else if (!st.points.length) out.push(el('p', { className: 'pc-note' }, t('measure.points.empty')));
    else if (st.result) {
      const h = head();
      const trs = rows().map((r, i) => {
        const tr = el('tr', { 'data-points-row': String(i) }, ...r.map((v, k) => el('td', { 'data-points-cell': ['n', 'at', 'distance', 'where', 'near'][k] }, v)),
          el('td', {}, btn('\u00d7', 'data-points-remove', () => { st.points.splice(i, 1); compute(); }, { 'aria-label': t('measure.points.remove', { n: i + 1 }), title: t('measure.points.remove', { n: i + 1 }) })));
        tr.addEventListener('pointerenter', () => hover(i));
        tr.addEventListener('pointerleave', () => hover(-1));
        tr.addEventListener('focusin', () => hover(i));
        return tr;
      });
      out.push(el('div', { className: 'pc-points-wrap' }, el('table', { className: 'pc-points', 'data-points-table': '' },
        el('thead', {}, el('tr', {}, ...h.map((v) => el('th', { scope: 'col' }, v)), el('th', {}))), el('tbody', {}, ...trs))));
      if (st.result.some((r) => r.approximate)) out.push(el('p', { className: 'pc-note', 'data-points-approximate': '' }, t('measure.points.approximate')));
    }
    return out;
  }
  const actions = () => [
    btn(t('ui.measure.copy'), 'data-points-copy', copy, { disabled: !st.result }),
    btn(t('measure.points.csv'), 'data-points-csv', save, { disabled: !st.result }),
    btn(t('measure.points.clear'), 'data-points-clear', () => { st.points = []; compute(); }, { disabled: !st.points.length }),
  ];

  function marks(g, color) {
    const dots = (pts, c, size) => {
      const d = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)), new THREE.PointsMaterial({ color: c, size, sizeAttenuation: false, depthTest: false }));
      d.renderOrder = 11; g.add(d);
    };
    if (st.points.length) dots(st.points, color, 9);
    const r = st.result?.[st.hover];
    if (!r) return;
    const l = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...r.p, ...r.near], 3)), new THREE.LineBasicMaterial({ color, depthTest: false }));
    l.renderOrder = 12; g.add(l);
    dots([r.p, r.near], color, 12);
    g.userData.pointsLine = [r.p, r.near];
  }

  return {
    state: st, node, actions, pick, marks, rows, csv,
    reset: () => { st.seq++; st.body = ''; st.points = []; st.result = null; st.error = ''; st.hover = -1; st.busy = false; st.typed = null; shape = null; },
    refresh: () => { shape = null; if (st.body && !choices().some((c) => c.key === st.body)) st.body = ''; compute(); },
  };
}
