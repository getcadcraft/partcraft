/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dxf-sketch-ui.js — "Open a DXF as a sketch" (0.12 DC.125, session cmp-partcraft): the dialog over dxf-sketch.js.
 * File > Open DXF (or Open on a .dxf, or a .dxf dropped on the stage): the file's facts, the plane to put the sketch on, the unit
 * (the file's, or one you pick), the layers, how close ends must be to join; a live summary says what comes in and whether the
 * curves close into loops Extrude can use. "Add as a sketch" adds one Sketch feature to the open part, one undo step.
 * mountDxfSketch(mc) is called once by init().
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import * as P from './part.js';
import * as V from './vec.js';

export function mountDxfSketch(mc) {
  const { ST, ui, status, ask, commit, built, renderAll, exitSketch, endPick } = mc;
  let busy = false;

  async function importDxf(f) {
    if (busy) return;
    if (ST.mode === 'assembly' || ST.mode === 'drawing') { status(t('dxf.sk.mode_blocked'), true); return; }
    busy = true;
    try { await run(f); } finally { busy = false; }
  }

  async function run(f) {
    const DS = await import('./dxf-sketch.js');
    let model, binary;
    try {
      const bytes = f.bytes ? await f.bytes() : new Uint8Array(await f.arrayBuffer());
      if (bytes.length > 200 * 1024 * 1024) throw Object.assign(new Error('big'), { code: 'dxf.sk.too_big' });
      ({ model, binary } = DS.dxfModelOf(bytes));
    } catch (err) {
      await ST.refuseOpen?.(f);   // Owner 2026-11-28: a file this app could not open leaves Recent files (host.recent.refused)
      await ask({ title: t('dxf.sk.cannot_open', { name: f.name }), text: err && err.code && /^dxf\.sk\./.test(err.code) ? t(err.code) : String(err && err.message ? err.message : err), buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      return;
    }
    const info = DS.describeDxf(model);
    const flat = ST.pick && ST.pick.kind === 'face' && ST.pick.flat ? ST.pick.ref : null;
    const refPlane = ST.sel && ST.sel.kind === 'feature' && P.featureById(ST.part, ST.sel.id)?.type === 'plane' && ST.regen?.refGeom?.get(ST.sel.id) ? { kind: 'ref', feature: ST.sel.id } : null;
    const planes = [['front', { kind: 'base', name: 'front' }], ['top', { kind: 'base', name: 'top' }], ['right', { kind: 'base', name: 'right' }]];
    const choices = new Map(planes.map(([k, v]) => [k, v]));
    if (flat) choices.set('face', flat);
    if (refPlane) choices.set('ref', refPlane);
    const o = { unit: 'auto', join: 0.01, openToConstruction: false, plane: flat ? 'face' : refPlane ? 'ref' : 'front', layers: new Set(info.layers.filter((l) => !l.hidden).map((l) => l.name)) };
    let result = null;
    const summary = el('div', { className: 'pc-dxf-summary', dataset: { dxfSummary: '' }, 'aria-live': 'polite' });
    const planeLabel = (k) => (k === 'face' ? t('dxf.sk.plane_face') : k === 'ref' ? t('dxf.sk.plane_ref') : V.PLANE_NAMES[k]);
    const sel = (label, options, key, attr) => {
      const s = el('select', { className: 'pc-input', 'aria-label': label, dataset: { [attr]: '' } }, ...options.map(([v, l]) => el('option', { value: v, selected: v === o[key] }, l)));
      s.addEventListener('change', () => { o[key] = s.value; refresh(); });
      return el('label', { className: 'pc-mesh-row' }, el('span', {}, label), s);
    };
    const unitFile = info.unit.key ? t('dxf.sk.unit_file', { unit: t('dxf.sk.unit.' + info.unit.key) }) : t('dxf.sk.unit_none');
    const unitOpts = [['auto', unitFile], ...Object.keys(DS.UNIT_KEYS).map((u) => [u, t('dxf.sk.unit.' + u)])];
    const joinIn = el('input', { type: 'number', className: 'pc-input', min: 0, step: 'any', value: o.join, 'aria-label': t('dxf.sk.join'), dataset: { dxfJoin: '' } });
    joinIn.addEventListener('input', () => { const v = parseFloat(joinIn.value); o.join = Number.isFinite(v) && v >= 0 ? v : 0.01; refresh(); });
    const openBox = el('input', { type: 'checkbox', dataset: { dxfOpenConstruction: '' } });
    openBox.addEventListener('change', () => { o.openToConstruction = openBox.checked; refresh(); });
    const layerBox = el('div', { className: 'pc-dxf-layers', dataset: { dxfLayers: '' } },
      ...info.layers.map((l) => {
        const cb = el('input', { type: 'checkbox', checked: o.layers.has(l.name), dataset: { dxfLayer: l.name } });
        cb.addEventListener('change', () => { if (cb.checked) o.layers.add(l.name); else o.layers.delete(l.name); refresh(); });
        return el('label', { className: 'form-check' }, cb, ' ', l.name, ' ', el('span', { className: 'pc-muted' }, '(' + l.count + (l.hidden ? ', ' + t('dxf.sk.layer_hidden') : '') + ')'));
      }));

    function refresh() {
      try { result = DS.importSketch(model, { unit: o.unit, layers: [...o.layers], join: o.join, openToConstruction: o.openToConstruction }); }
      catch (err) { result = null; summary.replaceChildren(el('p', { className: 'text-danger' }, String(err && err.message ? err.message : err))); return; }
      const r = result.report, m = r.made, lines = [];
      const bits = [];
      if (m.line) bits.push(t('dxf.sk.n_lines', { n: m.line }));
      if (m.arc) bits.push(t('dxf.sk.n_arcs', { n: m.arc }));
      if (m.circle) bits.push(t('dxf.sk.n_circles', { n: m.circle }));
      if (m.spline) bits.push(t('dxf.sk.n_splines', { n: m.spline }));
      if (m.point) bits.push(t('dxf.sk.n_points', { n: m.point }));
      lines.push(el('p', { dataset: { dxfMade: '' } }, bits.length ? t('dxf.sk.comes_in', { what: bits.join(', ') }) : t('dxf.sk.nothing')));
      if (r.size) lines.push(el('p', { className: 'pc-muted', dataset: { dxfSize: '' } }, t('dxf.sk.size', { w: ctxF3(r.size.w), h: ctxF3(r.size.h) })));
      const skipped = Object.entries(r.skipped);
      if (skipped.length) lines.push(el('p', { className: 'pc-muted', dataset: { dxfSkipped: '' } }, t('dxf.sk.skipped', { what: skipped.map(([k, n]) => n + ' ' + k).join(', ') })));
      lines.push(el('p', { className: r.ready ? 'text-success' : 'text-warning', dataset: { dxfLoops: r.ready ? 'ready' : 'open' } },
        r.ready ? t('dxf.sk.loops_ready', { n: r.loops }) : bits.length ? t('dxf.sk.loops_open', { n: r.open.length }) : ''));
      if (r.moved) lines.push(el('p', { className: 'pc-muted' }, t('dxf.sk.moved', { n: r.moved })));
      for (const n of r.notes) lines.push(el('p', { className: 'pc-muted', dataset: { dxfNote: n.key } }, t(n.key, { ...n.vars, dev: n.vars.dev !== undefined ? n.vars.dev.toPrecision(2) : '' })));
      summary.replaceChildren(...lines);
    }
    const ctxF3 = (v) => String(+v.toFixed(3));
    const body = el('div', { className: 'pc-mesh', dataset: { dxfImport: '' } },
      el('p', { dataset: { dxfFacts: '' } }, t('dxf.sk.facts', { version: info.version || '?', kind: binary ? t('dxf.sk.binary') : t('dxf.sk.text'), n: Object.values(info.counts).reduce((a, b) => a + b, 0), layers: info.layers.length })),
      el('div', { className: 'pc-mesh-picks' },
        sel(t('dxf.sk.plane'), [...choices.keys()].map((k) => [k, planeLabel(k)]), 'plane', 'dxfPlane'),
        sel(t('dxf.sk.unit'), unitOpts, 'unit', 'dxfUnit'),
        el('label', { className: 'pc-mesh-row' }, el('span', {}, t('dxf.sk.join')), joinIn),
        el('label', { className: 'form-check' }, openBox, ' ', t('dxf.sk.open_to_construction'))),
      info.layers.length > 1 ? el('details', { open: info.layers.length <= 8 }, el('summary', {}, t('dxf.sk.layers', { n: info.layers.length })), layerBox) : null,
      summary);
    refresh();
    const choice = await ask({ title: t('dxf.sk.title', { name: f.name }), body, wide: true, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('dxf.sk.add'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (choice !== 'ok' || !result) return;
    if (!Object.values(result.report.made).some((n) => n)) { status(t('dxf.sk.nothing'), true); return; }
    if (ST.mode === 'sketch') exitSketch();
    if (ST.mode === 'pick') endPick();
    const plane = choices.get(o.plane);
    const sk = result.sketch, rep = result.report;
    const feat = commit(t('dxf.sk.undo'), () => P.addFeature(ST.part, 'sketch', { plane, sketch: sk }));
    ST.sel = { kind: 'feature', id: feat.id };
    ST.dirty = true;
    await built();
    renderAll();
    status(rep.ready ? t('dxf.sk.done_ready', { name: feat.name, file: f.name, n: rep.loops }) : t('dxf.sk.done_open', { name: feat.name, file: f.name }), true);
  }

  return { importDxf };
}
