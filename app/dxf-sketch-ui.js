/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dxf-sketch-ui.js — "Open a DXF as a sketch" (0.12 DC.125, session cmp-partcraft): the dialog over dxf-sketch.js.
 * File > Open DXF (or Open on a .dxf, or a .dxf dropped on the stage): the file's facts, the plane to put the sketch on, the unit
 * (the file's, or one you pick), the layers, how close ends must be to join; a live summary says what comes in and whether the
 * curves close into loops Extrude can use. "Add as a sketch" adds one Sketch feature to the open part, one undo step.
 * 0.15, heights: a file whose z values differ is offered "Keep heights": the lines then come in as curves in space in the part's
 * Surfaces set (dxf-space.js), one Surfaces undo step. A file all at one height can have its flat sketch on a plane at that height.
 * MW.1693: with Keep heights the window also shows a picture of the curves of the same result (dxf-space-view.js).
 * mountDxfSketch(mc) is called once by init().
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import * as P from './part.js';
import { reportFromDxf, reportFromLists } from './open-report.js';
import * as V from './vec.js';
import * as PU from './part-units.js';
import { picWords } from './dxf-space-words.js';

export function mountDxfSketch(mc) {
  const { ST, ui, status, ask, commit, built, renderAll, exitSketch, endPick, download, addCurves } = mc;
  let busy = false;

  /** `read` (MW.1075): a drawing already read by the caller ({ model, binary, size, format: 'DWG' }), so the file is not read twice. */
  async function importDxf(f, read) {
    if (busy) return;
    if (ST.mode === 'assembly' || ST.mode === 'drawing') { status(t('dxf.sk.mode_blocked'), true); return; }
    busy = true;
    try { await run(f, read); } finally { busy = false; }
  }

  async function run(f, read) {
    const DS = await import('./dxf-sketch.js');
    const SP = await import('./dxf-space.js');
    const PL = await import('./dxf-space-lines.js');
    const { mountSpaceView } = await import('./dxf-space-view.js');
    const { LIMITS } = await import('./sketch3d.js');
    let model, binary, size = 0;
    const isDwg = !!(read && read.format === 'DWG');
    try {
      if (read && read.model) {
        if ((read.size || 0) > 200 * 1024 * 1024) throw Object.assign(new Error('big'), { code: 'dxf.sk.too_big' });
        ({ model, binary } = read); size = read.size || 0;
      } else {
      const bytes = f.bytes ? await f.bytes() : new Uint8Array(await f.arrayBuffer());
      if (bytes.length > 200 * 1024 * 1024) throw Object.assign(new Error('big'), { code: 'dxf.sk.too_big' });
      size = bytes.length;
      ({ model, binary } = DS.dxfModelOf(bytes));
      }
    } catch (err) {
      await ST.refuseOpen?.(f);   // Owner 2026-11-28: a file this app could not open leaves Recent files (host.recent.refused)
      await ask({ log: 'error', title: t('dxf.sk.cannot_open', { name: f.name }), text: err && err.code && /^dxf\.sk\./.test(err.code) ? t(err.code) : String(err && err.message ? err.message : err), buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      return;
    }
    const info = DS.describeDxf(model);
    const flat = ST.pick && ST.pick.kind === 'face' && ST.pick.flat ? ST.pick.ref : null;
    const refPlane = ST.sel && ST.sel.kind === 'feature' && P.featureById(ST.part, ST.sel.id)?.type === 'plane' && ST.regen?.refGeom?.get(ST.sel.id) ? { kind: 'ref', feature: ST.sel.id } : null;
    const planes = [['front', { kind: 'base', name: 'front' }], ['top', { kind: 'base', name: 'top' }], ['right', { kind: 'base', name: 'right' }]];
    const choices = new Map(planes.map(([k, v]) => [k, v]));
    if (flat) choices.set('face', flat);
    if (refPlane) choices.set('ref', refPlane);
    const heights = SP.fileHeights(model);
    const level = !heights.varies && Math.abs(heights.min) > 1e-9 ? heights.min : null;   // one height, not 0 (file units)
    if (level !== null) choices.set('height', null);
    const o = { keep: false, as: 'sketch', hold: false, origin: 'file', unit: 'auto', join: 0.01, openToConstruction: false, plane: flat ? 'face' : refPlane ? 'ref' : 'front', layers: new Set(info.layers.filter((l) => !l.hidden).map((l) => l.name)) };
    let result = null;
    const summary = el('div', { className: 'pc-dxf-summary', id: 'pc-dxf-summary', dataset: { dxfSummary: '' }, 'aria-live': 'polite' });
    let view = null, timer = 0;
    const picBox = el('div', { className: 'pc-dxf-picbox' });
    const unitMm = () => (o.unit !== 'auto' ? DS.unitByKey(o.unit) : info.unit.mm) || 1;
    const planeLabel = (k) => (k === 'height' ? t('dxf.sp.plane_height', { z: ctxF3(level * unitMm()) }) : k === 'face' ? t('dxf.sk.plane_face') : k === 'ref' ? t('dxf.sk.plane_ref') : V.PLANE_NAMES[k]);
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

    const originRow = sel(t('dxf.sk.origin'), [['file', t('dxf.sk.origin_file')], ['center', t('dxf.sk.origin_center')], ['corner', t('dxf.sk.origin_corner')]], 'origin', 'dxfOrigin');
    const planeRow = sel(t('dxf.sk.plane'), [...choices.keys()].map((k) => [k, k === 'height' ? '' : planeLabel(k)]), 'plane', 'dxfPlane');
    const openRow = el('label', { className: 'form-check' }, openBox, ' ', t('dxf.sk.open_to_construction'));
    const keepBox = heights.varies ? el('input', { type: 'checkbox', dataset: { dxfKeepHeights: '' } }) : null;
    keepBox?.addEventListener('change', () => { o.keep = keepBox.checked; refresh(); });
    // 0.16 MW.1509: with Keep heights, a 3D sketch (the default) or curves in Surfaces
    const holdBox = el('input', { type: 'checkbox', dataset: { dxfHold: '' } });
    holdBox.addEventListener('change', () => { o.hold = holdBox.checked; refresh(); });
    const holdRow = el('label', { className: 'form-check' }, holdBox, ' ', t('dxf.s3.hold'));
    const asRow = !keepBox ? null : el('div', { className: 'ms-3', dataset: { dxfAsRow: '' }, role: 'radiogroup', ariaLabel: t('dxf.sp.keep'), hidden: true },
      ...[['sketch', t('dxf.s3.as_sketch')], ['curves', t('dxf.s3.as_curves')]].map(([v, l]) => {
        const r = el('input', { type: 'radio', name: 'pc-dxf-as', className: 'form-check-input', value: v, checked: v === o.as, dataset: { dxfAs: v } });
        r.addEventListener('change', () => { if (r.checked) { o.as = v; refresh(); } });
        return el('label', { className: 'form-check' }, r, ' ', l);
      }), holdRow);
    const asSketch = () => o.keep && o.as === 'sketch';
    const keepNote = el('p', { className: 'pc-muted', dataset: { dxfKeepNote: '' } });
    let dialog = null;
    /** The dialog's head and main button say what will be added. */
    const words = () => {
      planeRow.hidden = openRow.hidden = originRow.hidden = o.keep;   // Keep heights: the curves stay where the file has them
      const h = dialog?.querySelector('#pc-ask-h'), b = dialog?.querySelector('button[data-key="ok"]');
      if (h) h.textContent = t(asSketch() ? 'dxf.s3.title' : o.keep ? 'dxf.sp.title' : 'dxf.sk.title', { name: f.name });
      if (b) { b.textContent = t(asSketch() ? 'dxf.s3.add' : o.keep ? 'dxf.sp.add' : 'dxf.sk.add'); b.disabled = false; }
      if (asRow) { asRow.hidden = !o.keep; holdRow.hidden = !asSketch(); }
      keepNote.textContent = t(o.keep && o.as === 'curves' ? 'dxf.sp.keep_note' : 'dxf.s3.keep_note');
    };
    const bitsOf = (m) => ['line', 'polyline', 'arc', 'circle', 'ellipse', 'spline'].filter((k) => m[k]).map((k) => t((k === 'polyline' || k === 'ellipse' ? 'dxf.sp.n_' : 'dxf.sk.n_') + k + 's', { n: m[k] }));
    const noteLine = (n) => el('p', { className: 'pc-muted', dataset: { dxfNote: n.key } }, t(n.key, { ...n.vars, dev: n.vars.dev !== undefined ? n.vars.dev.toPrecision(2) : '' }));

    function refreshSpace() {
      try { result = SP.importCurves(model, { unit: o.unit, layers: [...o.layers], join: o.join }); }
      catch (err) { result = null; summary.replaceChildren(el('p', { className: 'text-danger' }, String(err && err.message ? err.message : err))); return; }
      const r = result.report, lines = [], bits = bitsOf(r.made);
      lines.push(el('p', { dataset: { dxfMade: '' } }, bits.length ? t('dxf.sp.comes_in', { what: bits.join(', '), n: r.total }) : t('dxf.sp.nothing')));
      if (r.over) {
        lines.push(el('p', { className: 'text-danger', dataset: { dxfOver: '' } }, t(r.over.key, r.over.vars)));
        const b = dialog?.querySelector('button[data-key="ok"]');
        if (b) b.disabled = true;
      }
      if (r.joined) lines.push(el('p', { className: 'pc-muted', dataset: { dxfJoined: '' } }, t('dxf.sp.joined', { n: r.joined })));
      if (r.heights) lines.push(el('p', { dataset: { dxfHeights: '' } }, t('dxf.sp.heights', { min: ctxF3(r.heights.min), max: ctxF3(r.heights.max) })));
      const skipped = Object.entries(r.skipped);
      if (skipped.length) lines.push(el('p', { className: 'pc-muted', dataset: { dxfSkipped: '' } }, t('dxf.sp.skipped', { what: skipped.map(([k, n]) => n + ' ' + k).join(', ') })));
      for (const n of r.notes) lines.push(noteLine(n));
      lines.push(el('p', { className: 'pc-muted', dataset: { dxfLimit: '' } }, t('dxf.sp.limit', { max: SP.MAX_SPACE_CURVES })));
      summary.replaceChildren(...lines);
    }

    function refreshSketch() {
      try { result = SP.importSketch3d(model, { unit: o.unit, layers: [...o.layers], join: o.join, hold: o.hold }); }
      catch (err) { result = null; summary.replaceChildren(el('p', { className: 'text-danger' }, String(err && err.message ? err.message : err))); return; }
      const r = result.report, lines = [];
      if (r.over) {
        lines.push(el('p', { className: 'text-danger', dataset: { dxfOver: '' } }, t(r.over.key, r.over.vars)));
        const b = dialog?.querySelector('button[data-key="ok"]');
        if (b) b.disabled = true;
      } else {
        const bits = bitsOf(r.made);
        lines.push(el('p', { dataset: { dxfMade: '' } }, bits.length ? t('dxf.s3.comes_in', { what: bits.join(', '), n: r.points }) : t('dxf.s3.nothing')));
        if (r.joined) lines.push(el('p', { className: 'pc-muted', dataset: { dxfJoined: '' } }, t('dxf.s3.joined', { n: r.joined })));
        if (r.heights) lines.push(el('p', { dataset: { dxfHeights: '' } }, t('dxf.sp.heights', { min: ctxF3(r.heights.min), max: ctxF3(r.heights.max) })));
        if (r.fitted) lines.push(el('p', { className: 'pc-muted', dataset: { dxfFitted: '' } }, t('dxf.s3.fitted', { curves: r.fitted.curves, n: r.fitted.pieces, tol: r.fitted.tol, dev: +r.fitted.dev.toPrecision(2) })));
        r.free = freeValues(result.sketch, o.hold);
        lines.push(el('p', { dataset: { dxfFree: String(r.free) } }, t('dxf.s3.free', { n: r.free })));
      }
      const skipped = Object.entries(r.skipped);
      if (skipped.length) lines.push(el('p', { className: 'pc-muted', dataset: { dxfSkipped: '' } }, t('dxf.sp.skipped', { what: skipped.map(([k, n]) => n + ' ' + k).join(', ') })));
      for (const n of r.notes) lines.push(noteLine(n));
      summary.replaceChildren(...lines);
    }
    /** Three to a point, less one for each arc's plane and ends, three more for each circle's radius and plane; held: what points do not hold. */
    const freeValues = (sk, held) => {
      const arcs = sk.arcs || [], circles = sk.circles?.length || 0;
      if (!held) return 3 * sk.points.length - arcs.length + 3 * circles;
      const at = new Map(sk.points.map((p) => [p.id, [p.x, p.y, p.z]]));
      // a half circle's two ends and center are in line: they leave its plane free to turn
      const half = arcs.filter((a) => { const c = at.get(a.c), u = V.sub(at.get(a.a), c), v = V.sub(at.get(a.b), c); return V.len(V.cross(u, v)) <= 1e-9 * V.len(u) * V.len(v); }).length;
      return 3 * circles + half;
    };

    /** MW.1693: the picture, drawn from the same `result` the summary was written from. */
    function drawPicture() {
      timer = 0;
      if (!o.keep || !result) { view?.hide(); return; }
      if (!view) {
        view = mountSpaceView({ label: picWords('dxf.sp.pic_label'), describedBy: 'pc-dxf-summary' });
        picBox.append(view.node);
      }
      const r = result.report, sketch = asSketch();
      let lines, over = null;
      if (r.over) {   // too many to add: the first ones, as they were read
        lines = PL.curveLines(SP.firstCurves(model, { unit: o.unit, layers: [...o.layers] }, sketch ? LIMITS.lines : SP.MAX_SPACE_CURVES));
        over = picWords('dxf.sp.pic_over', { n: lines.length });
      } else lines = sketch ? PL.sketchLines(result.sketch) : PL.curveLines(result.curves);
      const b = PL.boundsOf(lines), h = r.heights || (b && { min: b.min[2], max: b.max[2] });
      const len = (v) => PU.label(v) ?? ctxF3(v) + ' mm';
      view.show({ lines, over, low: h ? picWords('dxf.sp.pic_low', { v: len(h.min) }) : '', high: h ? picWords('dxf.sp.pic_high', { v: len(h.max) }) : '' });
    }
    /** Drawn a moment after the last change, so typing stays quick. */
    function picture() {
      clearTimeout(timer);
      if (!o.keep) { view?.hide(); return; }
      timer = setTimeout(drawPicture, 150);
    }

    function refresh() {
      words();
      const atHeight = planeRow.querySelector('option[value="height"]');
      if (atHeight) atHeight.textContent = planeLabel('height');
      picture();
      if (asSketch()) { refreshSketch(); return; }
      if (o.keep) { refreshSpace(); return; }
      try { result = DS.importSketch(model, { unit: o.unit, layers: [...o.layers], join: o.join, openToConstruction: o.openToConstruction, origin: o.origin }); }
      catch (err) { result = null; summary.replaceChildren(el('p', { className: 'text-danger' }, String(err && err.message ? err.message : err))); return; }
      const r = result.report, m = r.made, lines = [];
      const bits = [];
      if (m.line) bits.push(t('dxf.sk.n_lines', { n: m.line }));
      if (m.arc) bits.push(t('dxf.sk.n_arcs', { n: m.arc }));
      if (m.circle) bits.push(t('dxf.sk.n_circles', { n: m.circle }));
      if (m.spline) bits.push(t('dxf.sk.n_splines', { n: m.spline }));
      if (m.point) bits.push(t('dxf.sk.n_points', { n: m.point }));
      if (level !== null) lines.push(el('p', { dataset: { dxfLevel: '' } }, t('dxf.sp.constant', { z: ctxF3(level * unitMm()) })));
      lines.push(el('p', { dataset: { dxfMade: '' } }, bits.length ? t('dxf.sk.comes_in', { what: bits.join(', ') }) : t('dxf.sk.nothing')));
      if (r.size) lines.push(el('p', { className: 'pc-muted', dataset: { dxfSize: '' } }, t('dxf.sk.size', { w: ctxF3(r.size.w), h: ctxF3(r.size.h) })));
      const skipped = Object.entries(r.skipped);
      if (skipped.length) lines.push(el('p', { className: 'pc-muted', dataset: { dxfSkipped: '' } }, t('dxf.sk.skipped', { what: skipped.map(([k, n]) => n + ' ' + k).join(', ') })));
      lines.push(el('p', { className: r.ready ? 'text-success' : 'text-warning', dataset: { dxfLoops: r.ready ? 'ready' : 'open' } },
        r.ready ? t('dxf.sk.loops_ready', { n: r.loops }) : bits.length ? t('dxf.sk.loops_open', { n: r.open.length }) : ''));
      if (r.shift && (r.shift.x !== 0 || r.shift.y !== 0)) lines.push(el('p', { className: 'pc-muted', dataset: { dxfShift: '' } }, t('dxf.sk.shift', { x: ctxF3(r.shift.x), y: ctxF3(r.shift.y) })));
      if (r.moved) lines.push(el('p', { className: 'pc-muted' }, t('dxf.sk.moved', { n: r.moved })));
      for (const n of r.notes) lines.push(noteLine(n));
      summary.replaceChildren(...lines);
    }
    const ctxF3 = (v) => String(+v.toFixed(3));
    // MW.1693: with a file that has heights, the picture stands beside the choices and the summary (above them when narrow)
    const rest = [
      el('div', { className: 'pc-mesh-picks' },
        planeRow,
        sel(t('dxf.sk.unit'), unitOpts, 'unit', 'dxfUnit'),
        originRow,
        el('label', { className: 'pc-mesh-row' }, el('span', {}, t('dxf.sk.join')), joinIn),
        openRow),
      info.layers.length > 1 ? el('details', { open: info.layers.length <= 8 }, el('summary', {}, t('dxf.sk.layers', { n: info.layers.length })), layerBox) : null,
      summary];
    const body = el('div', { className: 'pc-mesh', dataset: { dxfImport: '' } },
      el('p', { dataset: { dxfFacts: '' } }, t(isDwg ? 'dxf.sk.facts_dwg' : 'dxf.sk.facts', { version: info.version || '?', kind: binary ? t('dxf.sk.binary') : t('dxf.sk.text'), n: Object.values(info.counts).reduce((a, b) => a + b, 0), layers: info.layers.length })),
      keepBox ? el('label', { className: 'form-check' }, keepBox, ' ', t('dxf.sp.keep')) : null,
      asRow,
      keepBox ? keepNote : null,
      ...(keepBox ? [el('div', { className: 'pc-dxf-piclay' }, picBox, el('div', { className: 'pc-dxf-rest' }, ...rest.filter(Boolean)))] : rest.filter(Boolean)));
    refresh();
    const asked = ask({ title: t('dxf.sk.title', { name: f.name }), body, wide: true, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('dxf.sk.add'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    dialog = body.closest('dialog');
    words();
    const choice = await asked;
    clearTimeout(timer);
    view?.dispose();   // no WebGL context is left behind, however the window was closed
    if (choice !== 'ok' || !result) return;
    if (asSketch()) { await addSketch3d(f, { result, info, size, o, format: isDwg ? 'DWG' : 'DXF' }); return; }
    if (o.keep) { await addSpace(f, { result, info, size, o, format: isDwg ? 'DWG' : 'DXF' }); return; }
    if (!Object.values(result.report.made).some((n) => n)) { status(t('dxf.sk.nothing'), true); return; }
    if (ST.mode === 'sketch') exitSketch();
    if (ST.mode === 'pick') endPick();
    const plane = choices.get(o.plane);
    const sk = result.sketch, rep = result.report;
    const feat = commit(t('dxf.sk.undo'), () => {
      let on = plane;
      if (o.plane === 'height') {   // a plane parallel to Front at the file's one height, then the sketch on it
        const pl = P.addFeature(ST.part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'front' }], d: level * unitMm(), angle: 30, axis: null, points: [], face: null, edge: null, flip: false });
        on = { kind: 'ref', feature: pl.id };
      }
      return P.addFeature(ST.part, 'sketch', { plane: on, sketch: sk });
    });
    ST.sel = { kind: 'feature', id: feat.id };
    ST.dirty = true;
    await built();
    renderAll();
    status(rep.ready ? t('dxf.sk.done_ready', { name: feat.name, file: f.name, n: rep.loops }) : t('dxf.sk.done_open', { name: feat.name, file: f.name }), true);
    // 0.15 MW.391: the Open report: what came into the sketch, what was skipped, the layers left off
    const r = reportFromDxf({ format: isDwg ? 'DWG' : 'DXF', name: f.name, size, info, rep, off: info.layers.filter((l) => !o.layers.has(l.name)), unit: o.unit, t });
    await (await import('./open-report-ui.js')).keepOpenReport({ ST, ask, download, status }, r);
  }

  /** Keep heights, as a 3D sketch (MW.1509): one step of the part. */
  async function addSketch3d(f, { result, info, size, o, format }) {
    const { sketch, report: rep } = result;
    if (rep.over) { status(t(rep.over.key, rep.over.vars), true); return; }
    if (!sketch.lines.length && !sketch.arcs?.length && !sketch.circles?.length && !sketch.splines?.length) { status(t('dxf.s3.nothing'), true); return; }
    if (ST.mode === 'sketch') exitSketch();
    if (ST.mode === 'pick') endPick();
    const feat = commit(t('dxf.s3.undo'), () => P.addFeature(ST.part, 'sketch3d', { sketch3d: sketch }));
    ST.sel = { kind: 'feature', id: feat.id };
    ST.dirty = true;
    await built();
    renderAll();
    frameCurves([{ curve: { cvs: sketch.points.map((p) => [p.x, p.y, p.z]) } }]);
    status(t('dxf.s3.done', { name: feat.name, file: f.name }), true);
    const skipped = Object.entries(rep.skipped);
    const report = reportFromLists({ format, version: info.version || '', name: f.name, size, unit: o.unit === 'auto' ? info.unit.key || null : o.unit }, {
      counts: { lines: rep.made.line, arcs: rep.made.arc, circles: rep.made.circle, splines: rep.made.spline },
      warnings: skipped.length ? [t('dxf.sp.skipped', { what: skipped.map(([k, n]) => n + ' ' + k).join(', ') })] : [],
      notes: [...info.layers.filter((l) => !o.layers.has(l.name)).map((l) => t('openreport.layer_off', { name: l.name, n: l.count })), ...rep.notes.map((n) => t(n.key, n.vars)),
        ...(rep.fitted ? [t('dxf.s3.fitted', { curves: rep.fitted.curves, n: rep.fitted.pieces, tol: rep.fitted.tol, dev: +rep.fitted.dev.toPrecision(2) })] : []),
        ...(o.unit === 'auto' && !info.unit.key ? [t('openreport.nounit')] : [])], noCheck: true });
    await (await import('./open-report-ui.js')).keepOpenReport({ ST, ask, download, status }, report);
  }

  /** Keep heights: the curves join the part's Surfaces set as one step of its own history, and Surfaces opens. */
  async function addSpace(f, { result, info, size, o, format = 'DXF' }) {
    const { curves, report: rep } = result;
    if (rep.over) { status(t(rep.over.key, rep.over.vars), true); return; }
    if (!curves.length) { status(t('dxf.sp.nothing'), true); return; }
    const N = await import('./nurbs/index.js');
    const have = ST.part.studies?.nurbs?.items || [];
    const room = N.doc.CAPS.items - have.length;
    if (curves.length > room) { status(t('dxf.sp.doc_full', { room, n: curves.length }), true); return; }
    if (ST.mode === 'sketch') exitSketch();
    if (ST.mode === 'pick') endPick();
    const set = { ...N.doc.newDoc(), items: curves.map((c, i) => ({ id: 'd' + (i + 1), name: c.name, kind: 'curve', curve: c.curve })) };
    const r = addCurves(set, t('dxf.sp.undo'));
    if (!r.ok) { status(t(r.error.key, r.error.vars), true); return; }
    frameCurves(curves);
    renderAll();
    status(t('dxf.sp.done', { file: f.name, n: curves.length }), true);
    const skipped = Object.entries(rep.skipped);
    const report = reportFromLists({ format, version: info.version || '', name: f.name, size, unit: o.unit === 'auto' ? info.unit.key || null : o.unit }, {
      counts: { curves: curves.length, lines: rep.made.line, polylines: rep.made.polyline, arcs: rep.made.arc, circles: rep.made.circle, ellipses: rep.made.ellipse, splines: rep.made.spline },
      warnings: skipped.length ? [t('dxf.sp.skipped', { what: skipped.map(([k, n]) => n + ' ' + k).join(', ') })] : [],
      notes: [...info.layers.filter((l) => !o.layers.has(l.name)).map((l) => t('openreport.layer_off', { name: l.name, n: l.count })), ...rep.notes.map((n) => t(n.key, n.vars)),
        ...(o.unit === 'auto' && !info.unit.key ? [t('openreport.nounit')] : [])], noCheck: true });
    await (await import('./open-report-ui.js')).keepOpenReport({ ST, ask, download, status }, report);
  }

  /** Turn the view to take in the new curves (with the part), keeping the direction looked from. */
  function frameCurves(curves) {
    const view = ST.view, old = view.extraBox, b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (const c of curves) for (const p of c.curve.cvs) for (let k = 0; k < 3; k++) { b.min[k] = Math.min(b.min[k], p[k]); b.max[k] = Math.max(b.max[k], p[k]); }
    view.setExtraBounds(b);
    view.fit();
    view.extraBox = old;
  }

  return { importDxf };
}
