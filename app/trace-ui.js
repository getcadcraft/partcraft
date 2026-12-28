/* SPDX-License-Identifier: Apache-2.0 */
/**
 * trace-ui.js — kept motion paths in an assembly (0.14 MW.262): the curves in the view, the Traces group of the assembly tree and the
 * panel of a selected trace. The maths and the files are motion-trace.js (Node-tested).
 *
 *   createTraces(ctx) → { keep({ track, study, relativeTo }), draw(), clear(), curves(), treeItems(), panel(id) → { head, nodes } | null,
 *                         remove(id) }
 *   ctx = { el, btn, view, THREE, status(msg, keep), asm() → the assembly | null, builds(), M(), world() → where the parts are drawn,
 *           instName(id), commit(label, fn) (an assembly undo step), download(text, name, type), fileBase(), selected() → id | null,
 *           select(id | null) }   Lengths are written in the unit Measure answers in.
 */
import * as TR from './motion-trace.js';
import * as A from './assembly.js';
import { MAX_TRACES } from './motion-trace-read.js';
import { lengthWords } from './measure.js';
import { t } from './i18n.js';

const COLOR = '#c2187a', STALE = '#8a8f98';

export function createTraces(ctx) {
  const { el, btn, view, THREE } = ctx;
  let axis = '', curveInto = '';
  const drawingLength = (mm) => lengthWords(mm, ctx.asm()?.measureUnits || null);
  const list = () => ctx.asm()?.traces || [];
  const byId = (id) => list().find((x) => x.id === id) || null;
  const gone = (tr) => TR.missing(ctx.asm(), ctx.builds(), tr);
  const isStale = (tr) => !!(tr.stale || gone(tr));
  const why = (code) => t('trace.gone.' + (['joint', 'part', 'relative', 'face'].includes(code) ? code : 'run'));   // i18n-keys: trace.gone.joint trace.gone.part trace.gone.relative trace.gone.face trace.gone.run
  const message = (e) => (e instanceof TR.TraceError ? why(e.code) : e.message + (e.next?.length ? ' ' + e.next.join(' ') : ''));

  function clear() { view.setOverlay('traces', null); }

  function draw() {
    if (!ctx.asm() || !list().length) { if (view.overlays.has('traces')) clear(); return; }
    const g = new THREE.Group(), sel = ctx.selected();
    for (const tr of list()) {
      if (tr.hidden) continue;
      const pts = TR.worldPoints(tr, ctx.world());
      const stale = isStale(tr), color = stale ? STALE : COLOR;
      const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
      const size = tr.pts.length > 1 ? Math.max(1, TR.lengthOf(tr.pts)) : 1;
      const mat = stale ? new THREE.LineDashedMaterial({ color, depthTest: false, dashSize: size / 80, gapSize: size / 120 }) : new THREE.LineBasicMaterial({ color, depthTest: false });
      const line = new THREE.Line(geo, mat);
      if (stale) line.computeLineDistances();
      line.renderOrder = 9; line.userData.trace = tr.id; g.add(line);
      // the selected trace shows its points; a trace that is one point (it did not move) is a dot
      if (sel === tr.id || pts.length === 1) {
        const dots = new THREE.Points(geo.clone(), new THREE.PointsMaterial({ color, size: 6, sizeAttenuation: false, depthTest: false }));
        dots.renderOrder = 9; g.add(dots);
      }
    }
    view.setOverlay('traces', g.children.length ? g : null);
  }

  /** The visible traces as curves in world coordinates, for Measure. */
  const curves = () => (ctx.asm() ? list().filter((x) => !x.hidden).map((x) => ({ id: x.id, name: x.name, pts: TR.worldPoints(x, ctx.world()) })) : []);

  function keep({ track, study, relativeTo }) {
    const asm = ctx.asm();
    if (!asm) return null;
    if (list().length >= MAX_TRACES) { ctx.status(t('trace.full', { n: MAX_TRACES }), true); return null; }
    const base = relativeTo ? t('trace.name_from', { name: track.name, from: ctx.instName(relativeTo) }) : t('trace.name', { name: track.name });
    const used = new Set(list().map((x) => x.name));
    let name = base;
    for (let n = 2; used.has(name); n++) name = base + ' (' + n + ')';
    let tr;
    try { tr = TR.makeTrace(asm, ctx.builds(), ctx.M(), { track, study, relativeTo, name }); } catch (e) { ctx.status(message(e), true); return null; }
    ctx.commit(t('trace.undo.keep'), () => { (asm.traces ||= []).push(tr); });
    ctx.status(t('trace.kept', { name: tr.name, length: drawingLength(TR.lengthOf(tr.pts)) }), true);
    return tr;
  }

  function update(id, change = null) {
    const tr = byId(id);
    if (!tr) return;
    let err = null;
    ctx.commit(t('trace.undo.update'), () => {
      const x = byId(id);
      if (change) change(x);
      try { TR.updateTrace(ctx.asm(), ctx.builds(), ctx.M(), x); } catch (e) { err = e; }
    });
    ctx.status(err ? t('trace.not_updated', { name: tr.name, why: message(err) }) : t('trace.updated', { name: byId(id).name, length: drawingLength(TR.lengthOf(byId(id).pts)) }), true);
  }

  function toCurve(id, instId) {
    const tr = byId(id), asm = ctx.asm(), inst = asm?.instances.find((i) => i.id === instId);
    if (!tr || !inst) return;
    const m = ctx.world().get(inst.id);
    const name = tr.name + (tr.samples ? ' ' + t('ors443.trace.curve_from', { n: tr.samples }) : '');
    let made = null;
    try { made = TR.partWithCurve(asm.parts[inst.part].part, tr, ctx.world(), m, name.slice(0, 200)); } catch (e) { ctx.status(e instanceof TR.TraceError ? t('ors443.trace.curve_short') : e.message, true); return; }
    ctx.commit(t('ors443.undo.curve'), () => { ctx.asm().parts[inst.part].part = made.part; });
    ctx.status(t('ors443.trace.curve_done', { name: tr.name, part: asm.parts[inst.part].name }), true);
  }

  function remove(id) {
    const tr = byId(id);
    if (!tr) return;
    ctx.commit(t('trace.undo.delete'), () => { const a = ctx.asm(); a.traces = a.traces.filter((x) => x.id !== id); if (!a.traces.length) delete a.traces; });
    ctx.select(null);
    ctx.status(t('trace.deleted', { name: tr.name }));
  }

  function treeItems() {
    if (!list().length) return [];
    const out = [el('li', { role: 'none', className: 'pc-props-sub', dataset: { tracesHead: '' } }, t('trace.group'))];
    for (const tr of list()) {
      const stale = isStale(tr);
      const label = t(tr.hidden ? 'asm.tree.show' : 'asm.tree.hide', { name: tr.name });
      const eye = el('button', {
        type: 'button', className: 'pc-eye' + (tr.hidden ? ' is-off' : ''), dataset: { eye: tr.id }, title: label, 'aria-label': label, 'aria-pressed': String(!tr.hidden),
        onclick: () => ctx.commit(t('trace.undo.show'), () => { const x = byId(tr.id); if (x.hidden) delete x.hidden; else x.hidden = true; }),
      // i18n-ignore: icon class name
      }, el('i', { className: 'bi bi-' + (tr.hidden ? 'eye-slash' : 'eye'), 'aria-hidden': 'true' }));
      const node = el('button', {
        type: 'button', role: 'treeitem', className: 'pc-node' + (stale ? ' is-warn' : ''), dataset: { trace: tr.id, ...(stale ? { traceStale: '' } : {}) }, 'aria-selected': String(ctx.selected() === tr.id),
        title: stale ? why(gone(tr)) : tr.name, onclick: () => ctx.select(tr.id),
      // i18n-ignore: icon class name
      }, el('i', { className: 'bi bi-' + (stale ? 'exclamation-triangle' : 'bezier2'), 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, tr.name), el('span', { className: 'pc-node-flag' }, stale ? t('trace.flag_stale') : ''));
      out.push(el('li', { role: 'none', className: 'pc-asm-row' + (tr.hidden ? ' is-hidden' : ''), style: '--depth:0' }, el('span', { className: 'pc-twist' }), node, eye));
    }
    return out;
  }

  function panel(id) {
    const tr = byId(id);
    if (!tr) return null;
    const asm = ctx.asm(), stale = isStale(tr);
    const name = el('input', { type: 'text', className: 'pc-input', value: tr.name, maxLength: 80, id: 'pc-trace-name', dataset: { traceName: '' } });
    name.addEventListener('change', () => { const v = name.value.trim(); if (v && v !== tr.name) ctx.commit(t('trace.undo.rename'), () => { byId(id).name = v.slice(0, 80); }); else name.value = tr.name; });
    const from = el('select', { className: 'pc-select', id: 'pc-trace-from', dataset: { traceFrom: '' } }, el('option', { value: '' }, t('trace.from_fixed')),
      ...asm.instances.map((i) => el('option', { value: i.id }, i.name)),
      ...(tr.relativeTo && !asm.instances.some((i) => i.id === tr.relativeTo) ? [el('option', { value: tr.relativeTo }, t('trace.from_gone'))] : []));
    from.value = tr.relativeTo || '';
    from.addEventListener('change', () => update(id, (x) => { x.relativeTo = from.value || null; delete x.frame; }));
    const dl = el('dl', { className: 'pc-dl', dataset: { traceFacts: '' } });
    const add = (k, v, more = {}) => dl.append(el('dt', {}, k), el('dd', more, v));
    add(t('trace.f.length'), drawingLength(TR.lengthOf(tr.pts)), { dataset: { traceLength: String(TR.lengthOf(tr.pts)) } });
    add(t('trace.f.points'), String(tr.pts.length));
    if (tr.samples) add(t('ors443.trace.samples'), t('ors443.trace.samples_v', { n: tr.samples }), { dataset: { traceSamples: String(tr.samples) } });
    add(t('trace.f.time'), t('trace.f.seconds', { n: String(Number(tr.t[tr.t.length - 1].toFixed(3))) }));
    const axisSel = el('select', { className: 'pc-select', id: 'pc-trace-axis', dataset: { traceAxis: '' } }, el('option', { value: '' }, t('trace.axis_auto')), ...['x', 'y', 'z'].map((a) => el('option', { value: a }, a.toUpperCase())));
    axisSel.value = axis;
    axisSel.addEventListener('change', () => { axis = axisSel.value; });
    const file = (ext) => t('trace.file', { asm: ctx.fileBase(), name: tr.name }).replace(/[\\/:*?"<>|]+/g, '-') + ext;
    const save = (ext, make, type) => btn(t('trace.save.' + ext), () => ctx.download(make(byId(id)), file('.' + ext), type), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { traceSave: ext } });   // i18n-keys: trace.save.dxf trace.save.csv trace.save.svg
    const field = (label, input) => el('div', { className: 'pc-block' }, el('label', { htmlFor: input.id }, label), input);
    // 0.17 ORS4.43: the settings its path was made with, edited here; a change runs the study again
    const setting = (key, label, lo, hi, whole) => {
      const i = el('input', { type: 'number', className: 'pc-input', id: 'pc-trace-' + key, value: String(Number(tr.study[key].toFixed(6))), step: whole ? '1' : 'any', dataset: { traceSet: key } });
      i.addEventListener('change', () => {
        const v = parseFloat(i.value);
        if (!Number.isFinite(v) || v < lo || v > hi) { i.value = String(tr.study[key]); return; }
        update(id, (x) => { x.study = { ...x.study, [key]: whole ? Math.round(v) : v }; });
      });
      return field(label, i);
    };
    const unit = A.VALUE_UNIT[tr.study.key || A.dofOf(asm.joints.find((j) => j.id === tr.study.joint) || { type: 'revolute' })[0]] === 'deg' ? '°' : 'mm';
    const settings = asm.joints.some((j) => j.id === tr.study.joint) ? [
      setting('from', t('motion.from', { unit }), -1e6, 1e6), setting('to', t('motion.to', { unit }), -1e6, 1e6),
      setting('duration', t('motion.duration'), 0.001, 3600), setting('steps', t('motion.steps'), 1, 400, true),
    ] : [];
    // 0.17 ORS4.43: the path as a curve of one of the parts (reference geometry: a sweep or a path pattern follows it)
    const targets = asm.instances.filter((i) => !asm.parts[i.part]?.part?.mirrored);
    const into = el('select', { className: 'pc-select', id: 'pc-trace-into', dataset: { traceInto: '' } }, ...targets.map((i) => el('option', { value: i.id }, i.name)));
    into.value = targets.some((i) => i.id === (curveInto || tr.point.inst)) ? (curveInto || tr.point.inst) : targets[0]?.id || '';
    into.addEventListener('change', () => { curveInto = into.value; });
    const asCurve = () => btn(t('ors443.trace.curve'), () => toCurve(id, into.value), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { traceCurve: '' }, title: t('ors443.trace.curve_title') });
    return {
      head: tr.name,
      nodes: [
        ...(stale ? [el('p', { className: 'pc-note', role: 'alert', dataset: { traceWhy: gone(tr) || 'run' } }, why(gone(tr)))] : []),
        field(t('trace.f.name'), name), field(t('trace.f.from'), from), dl, ...settings,
        el('p', { className: 'pc-note' }, t('trace.note')),
        el('div', { className: 'pc-block pc-actions' }, btn(t('trace.update'), () => update(id), 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { traceUpdate: '' }, title: t('trace.update.title') }), btn(t('trace.delete'), () => remove(id), 'pc-btn btn-line btn-danger btn-xs-cc is-danger', { dataset: { traceDelete: '' } })),
        el('div', { className: 'pc-block pc-actions' }, save('dxf', (x) => TR.traceDxf(x, axis || null), 'application/dxf'), save('csv', TR.traceCsv, 'text/csv'), save('svg', (x) => TR.traceSvg(x, axis || null), 'image/svg+xml')),
        field(t('trace.f.axis'), axisSel),
        ...(targets.length ? [field(t('ors443.trace.into'), into), el('div', { className: 'pc-block pc-actions' }, asCurve())] : []),
      ],
    };
  }

  return { keep, draw, clear, curves, treeItems, panel, remove };
}
