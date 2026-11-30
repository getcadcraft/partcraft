/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-entry-ui.js — the sketch panel's forms (ORS4.20): "Add by coordinates" (lines, rectangles, circles, points, arcs,
 * ellipses, conics and splines from typed x, y, @dx, dy and d<angle: sketch-coords.js; works without a pointer), and the
 * settings of what is selected: a linked pattern, a control spline's degree and weights, a conic's rho.
 */
import * as S from './sketch.js';
import * as SX from './sketch-coords.js';
import * as LK from './sketch-link.js';
import * as CV from './sketch-curves.js';
import { analyze } from './solver.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { fmt } from './vec.js';

const HINT = { point: '0, 0', points: '0, 0; @10, 5; @10<-30', size: '10', angle: '90', rho: '0.5' };

/** The "Add by coordinates" block. h: { ST, selectInput, field, renderProps, sketchCommit, status, editingFeature, editor }. */
export function numericEntry(h) {
  const { ST, selectInput, field, renderProps, sketchCommit, status, editingFeature, editor } = h;
  if (!SX.KINDS[ST.numKind]) ST.numKind = 'line';
  const kind = selectInput(Object.keys(SX.KINDS).map((k) => [k, t('app.num.' + k)]), ST.numKind, (v) => { ST.numKind = v; renderProps(); });
  const inputs = SX.KINDS[ST.numKind].map(([key, type], i) => {
    const inp = el('input', { type: 'text', className: 'pc-input', id: 'pc-num-' + i, autocomplete: 'off', placeholder: HINT[type] });
    return [t('app.num.field.' + key), inp];
  });
  const add = () => {
    const f = editingFeature();
    if (!f) return;
    const kindNow = ST.numKind;
    const last = ST.typedLast?.id === f.id ? ST.typedLast.at : SX.lastPointOf(f.sketch);
    const r = SX.readValues(kindNow, inputs.map(([, inp]) => inp.value), last);
    if (r.bad !== undefined) { status(t('app.num.bad_field', { field: inputs[r.bad][0] })); inputs[r.bad][1].focus(); return; }
    try {
      let done = null;
      sketchCommit(t('app.num.undo', { what: t('app.num.' + kindNow) }), (sk) => { done = SX.addTyped(sk, kindNow, r.values, { join: editor.autoRelations }); });
      if (done) { ST.typedLast = { id: f.id, at: done.last }; editor.lastPt = [...done.last]; }
      status(t('app.num.added', { what: t('app.num.' + kindNow), x: fmt(done.last[0], 3), y: fmt(done.last[1], 3) }));
    } catch (err) { status(err.message); }
  };
  const form = el('form', { className: 'pc-props', dataset: { numForm: '' }, onsubmit: (e) => { e.preventDefault(); add(); } },
    ...field(t('app.num.add'), kind), ...inputs.flatMap(([label, inp]) => field(label, inp)),
    el('span'), el('button', { type: 'submit', className: 'pc-btn' }, t('app.num.add')));
  return el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('app.num.title')), form, el('p', { className: 'pc-note' }, t('app.num.note')));
}

/** The linked pattern any of these entities belongs to (as an original or a copy). */
export function patternsOf(sk, ids) {
  const hit = new Set(ids);
  return (sk.patterns || []).filter((p) => p.items.some((id) => hit.has(id)) || p.rows.some((row) => row.some((id) => hit.has(id))));
}

/** Make a dimension a reference (driven) one, or driving again. Refused, in words, when driving would over-define. */
export function toggleDriven(editor, id) {
  const c = editor.sk.constraints.find((k) => k.id === id);
  if (!c || !S.CONSTRAINTS[c.type].dim) return;
  const toDriven = !c.driven;
  editor.runTool(t(toDriven ? 'app.sketch.op.make_reference' : 'app.sketch.op.make_driving'), (sk) => {
    const k = sk.constraints.find((q) => q.id === id);
    if (toDriven) k.driven = true;
    else {
      delete k.driven;
      if (analyze(sk).redundant.includes(id)) { k.driven = true; throw new Error(t('app.sketch.cannot_drive')); }
    }
    return null;
  }, () => t(toDriven ? 'app.sketch.made_reference' : 'app.sketch.made_driving'));
}

/** Blocks for what is selected: linked patterns, a control spline's shape, a conic's rho. */
export function shapeBlocks({ sk, ids, editor, numInput, renderProps, status }) {
  const out = [];
  const sub = (text) => el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, text);
  const row = (label, input) => { input.setAttribute('aria-label', label); return el('div', { className: 'pc-dimrow' }, el('label', { htmlFor: input.id }, label), input); };
  const run = (label, fn, done) => { editor.runTool(label, fn, done || (() => t('ui.sketch.done', { what: label }))); renderProps(); editor.draw(); };
  for (const pat of patternsOf(sk, ids).slice(0, 4)) {
    const change = (changes) => run(t('app.sketch.op.pattern_change'), (s2) => { LK.setPattern(s2, pat.id, changes); return null; });
    const rows = [row(t('app.sketch.pattern.count'), numInput(pat.count, (v) => change({ count: Math.round(v) }), { min: 2 }))];
    if (pat.kind === 'linear') rows.push(row(t('app.sketch.pattern.step_x'), numInput(pat.step[0], (v) => change({ step: [v, pat.step[1]] }))), row(t('app.sketch.pattern.step_y'), numInput(pat.step[1], (v) => change({ step: [pat.step[0], v] }))));
    if (pat.kind === 'circular') rows.push(row(t('app.sketch.pattern.angle'), numInput(pat.angle, (v) => change({ angle: v }), { min: 0 })));
    if (pat.kind === 'curve') {
      const inp = numInput(pat.spacing ?? 0, (v) => change({ spacing: v > 0 ? v : null }), { min: 0 });
      rows.push(row(t('app.sketch.pattern.spacing'), inp));
      const tick = (label, on, key) => { const box = el('input', { type: 'checkbox', checked: on, dataset: { patternFlag: key } }); box.addEventListener('change', () => change({ [key]: box.checked })); return el('label', { className: 'pc-check' }, box, label); };
      rows.push(tick(t('app.sketch.pattern.align'), pat.align, 'align'), tick(t('app.sketch.pattern.reverse'), pat.rev, 'rev'));
    }
    out.push(el('div', { className: 'pc-block', dataset: { pattern: pat.id } }, sub(t('app.sketch.pattern.title.' + pat.kind)), el('div', { className: 'pc-checks' }, ...rows),
      el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn', onclick: () => run(t('app.sketch.op.unlink'), (s2) => { LK.unlinkPattern(s2, pat.id); return null; }, () => t('app.sketch.unlinked')) }, t('app.sketch.pattern.unlink')))));
  }
  const picked = ids.map((id) => S.byId(sk, id)).filter(Boolean);
  // a control spline: its degree, and the weight of each of its picked control points (or all, in order)
  const splines = sk.entities.filter((e) => e.type === 'spline' && e.kind === 'control' && (ids.includes(e.id) || e.pts.some((p) => ids.includes(p))));
  if (splines.length === 1) {
    const e = splines[0];
    const shape = (deg, w) => run(t('app.sketch.op.spline_shape'), (s2) => { S.setSplineShape(S.byId(s2, e.id), deg, w); S.splineCurve(s2, S.byId(s2, e.id)); return null; });
    const rows = [row(t('app.sketch.spline.degree'), numInput(e.deg || 3, (v) => shape(v, undefined), { min: 1 }))];
    const w = () => (e.w ? e.w.slice() : e.pts.map(() => 1));
    const chosen = e.pts.map((p, i) => [p, i]).filter(([p]) => ids.includes(p));
    for (const [, i] of (chosen.length ? chosen : e.pts.map((p, i) => [p, i])).slice(0, 24)) {
      rows.push(row(t('app.sketch.spline.weight', { n: i + 1 }), numInput(w()[i], (v) => { const next = w(); next[i] = v; shape(undefined, next); }, { min: 0 })));
    }
    const eff = Math.min(e.deg || 3, e.pts.length - 1);
    out.push(el('div', { className: 'pc-block', dataset: { splineShape: e.id } }, sub(t('app.sketch.spline.title', { id: e.id })), el('div', { className: 'pc-checks' }, ...rows),
      eff < (e.deg || 3) ? el('p', { className: 'pc-note' }, t('app.sketch.spline.degree_limited', { n: e.pts.length, deg: eff })) : null));
  }
  if (picked.length === 1 && picked[0].type === 'conic') {
    const e = picked[0];
    const inp = numInput(e.rho, (v) => {
      if (!(v >= CV.RHO_MIN && v <= CV.RHO_MAX)) { status(t('model.sketch.conic_rho')); renderProps(); return; }
      run(t('app.sketch.op.conic_rho'), (s2) => { S.byId(s2, e.id).rho = v; return null; });
    }, { min: 0 });
    out.push(el('div', { className: 'pc-block', dataset: { conic: e.id } }, sub(t('app.sketch.conic.title', { kind: t('ui.sketch.conic.kind.' + CV.conicKind(e.rho)) })), el('div', { className: 'pc-checks' }, row(t('app.sketch.conic.rho'), inp))));
  }
  return out;
}
