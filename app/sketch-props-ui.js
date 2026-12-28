/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-props-ui.js: props-ui.js's 2 bindings for this topic, moved out of mountProps() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountSketchProps(ctx) is called once by mountProps(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountProps() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { picList, picByName } from './picture-params.js';   // 0.15 MW.690
import { svgFromPicture } from './sketch-draw-shapes.js';
import { t } from './i18n.js';
import * as S from './sketch.js';
import { alignMany } from './sketch-align.js';   // MW.1554
import { shapeBlocks, textBlocks, fillBlock } from './sketch-entry-ui.js';   // ORS4.20; 0.13 MW.7
import { el } from './ui-util.js';
import * as CB from './sketch-comb.js';   // 0.14 MW.535
import { flipCurves } from './sketch-flip.js';   // MW.653

export function mountSketchProps(mc) {
  const { selectInput, numInput, status, renderProps, commit, built, editingFeature, describeC, tokens, editor, constraintList, numericEntry, exitSketch, entityName, check, ctx } = mc;

  function sketchDimsBlock(sf, title = t('app.dims.driving')) {
    const dims = sf.sketch.constraints.filter((c) => S.CONSTRAINTS[c.type].dim && !c.driven);   // ORS4.20: reference dimensions drive nothing
    if (!dims.length) return null;
    const rows = dims.map((c) => {
      const label = S.CONSTRAINTS[c.type].label + (c.type === 'angle' ? ' (°)' : '');
      const i = numInput(c.value, (v) => {
        if ((c.type === 'radius' || c.type === 'diameter' || c.type === 'arclength') && v <= 0) { status(t(c.type === 'arclength' ? 'model.sketch.arclength_zero' : 'app.dims.radius_positive')); renderProps(); return; }
        if (c.type === 'angle' && v > 180) { status(t('app.dims.angle_range')); renderProps(); return; }
        if (c.side && !(v > 0)) { status(t('model.sketch.edge_zero')); renderProps(); return; }   // MW.719
        commit(t('app.undo.change_dimension'), () => { const k = sf.sketch.constraints.find((q) => q.id === c.id); if (k) k.value = v; });
        built().then(() => { const r = ctx.regen.results.get(sf.id); if (r?.status === 'error') status(t('app.feature.error', { name: sf.name, error: r.message })); });
      }, { min: 0, key: sf.id + '.' + c.id });
      i.setAttribute('aria-label', label + ' ' + c.id);
      return el('div', { className: 'pc-dimrow' }, el('label', { htmlFor: i.id }, label), i);
    });
    return el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('app.dims.title', { title, name: sf.name })), el('div', { className: 'pc-checks' }, ...rows));
  }

  // ---- 0.15 MW.719: Center / Near edge / Far edge for each circle end of the selected dimension
  function edgeBlock(sk, id) {
    const c = sk.constraints.find((k) => k.id === id);
    const m = c && S.matchSig(sk, c.type, c.refs);
    if (!m || !S.isEdgeDim(c.type, m.sig)) return null;
    const rows = m.refs.map((ref, i) => {
      if (m.sig[i] !== 'R') return null;
      const now = c.side?.[i] || 'center', name = entityName(sk, ref);
      const btns = S.SIDES.map((s) => ctx.btn(t('model.sketch.edge.' + s + '_button'), () => {
        if (s === now) return;
        // an equation would put its own number back and move the geometry
        if (editor.host.equationOn?.(id)) { status(t('app.sketch.edge.has_equation')); return; }
        editor.runTool(t('app.sketch.edge.op'), (w) => S.setSides(w, w.constraints.find((k) => k.id === id), m.refs.map((_, j) => (j === i ? s : c.side?.[j] || 'center'))));
        renderProps();
      }, s === now ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { 'aria-pressed': String(s === now), 'data-edge': s, 'data-edge-end': String(i) }));
      return el('div', { role: 'group', 'aria-label': t('app.sketch.edge.of', { name }) }, el('p', { className: 'pc-note', style: 'margin:.3rem 0 .2rem' }, t('app.sketch.edge.of', { name })), el('div', { className: 'pc-actions' }, ...btns));
    }).filter(Boolean);
    return el('div', { className: 'pc-block', 'data-edge-block': '' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, S.describe(c, (v) => String(+v.toFixed(4)))), ...rows);
  }

  // ---- 0.14 MW.535: the curvature comb of this sketch: switch, radius limit, tooth length and density (the last two are the part's, shared with the Surfaces panel comb)
  function combBlock(f) {
    const cm = f.sketch.comb || { on: false };
    const view = CB.cleanView(ctx.part.combView);
    const slider = (label, key, [min, max, step], shown) => {
      const id = 'pc-comb-' + key, i = el('input', { type: 'range', id, min: String(min), max: String(max), step: String(step), value: String(view[key]), 'data-comb-slider': key });
      const out = el('output', { htmlFor: id }, shown(view[key]));
      i.addEventListener('input', () => { editor.combOverride = { ...view, [key]: Number(i.value) }; out.textContent = shown(Number(i.value)); editor.draw(); ctx.surfacesRedraw?.(); });
      i.addEventListener('change', () => { const v = CB.cleanView({ ...view, [key]: Number(i.value) }); editor.combOverride = null; ctx.commitView(t('app.undo.comb_settings'), () => { ctx.part.combView = v; }); editor.draw(); ctx.surfacesRedraw?.(); renderProps(); });
      return el('div', { className: 'pc-dimrow' }, el('label', { htmlFor: id }, label), i, out);
    };
    const on = el('input', { type: 'checkbox', id: 'pc-comb-on', checked: !!cm.on, 'data-comb-on': '' });
    on.addEventListener('change', () => editor.toggleComb(on.checked));
    const rows = [el('label', { className: 'pc-check', htmlFor: 'pc-comb-on' }, on, ' ', t('app.sketch.comb.show'))];
    if (cm.on) {
      const lim = ctx.textInput(cm.limit ? String(cm.limit) : '', (txt) => {
        const v = txt === '' ? null : Number(txt.replace(',', '.'));
        if (txt !== '' && !(v > 0 && v < 1e7)) { status(t('app.sketch.comb.limit_bad')); renderProps(); return; }
        ctx.commitView(t('app.undo.comb_limit'), () => { const s = f.sketch; s.comb = { on: true, ...(v ? { limit: v } : {}) }; });
        editor.draw(); renderProps();
      }, { max: 12, placeholder: t('app.sketch.comb.limit_off'), attrs: { 'data-comb-limit': '', inputMode: 'decimal' } });
      rows.push(el('div', { className: 'pc-dimrow' }, el('label', { htmlFor: lim.id }, t('app.sketch.comb.limit')), lim));
      rows.push(slider(t('app.sketch.comb.len'), 'len', [0.02, 0.5, 0.01], (v) => Math.round(v * 100) + ' %'));
      rows.push(slider(t('app.sketch.comb.dens'), 'dens', [8, 256, 1], (v) => String(Math.round(v))));
      const r = editor.combInfo;
      if (r && r.curves.length) rows.push(el('p', { className: 'pc-note', 'data-comb-note': '' }, cm.limit ? t('app.sketch.comb.note_limit', { r: CB.radiusText(r.rMin), n: r.broken, limit: CB.radiusText(cm.limit) }) : t('app.sketch.comb.note', { r: CB.radiusText(r.rMin) })));
      else rows.push(el('p', { className: 'pc-note' }, t('app.sketch.comb.none')));
    }
    return el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('app.sketch.comb.title')), el('div', { className: 'pc-checks' }, ...rows));
  }

  // ---- MW.653: Flip curve on the selected arcs and splines
  function flip(ids) {
    const f = editingFeature();
    if (!f) return;
    const trial = S.clone(f.sketch), r = flipCurves(trial, ids);
    if (!r.flipped.length) { status(t('app.sketch.flip_none.' + (r.skipped[0]?.why || 'kind'))); return; }   // i18n-keys: app.sketch.flip_none.closed app.sketch.flip_none.straight app.sketch.flip_none.copy app.sketch.flip_none.kind
    const before = S.clone(f.sketch);
    editor.host.commit(t('app.undo.flip_curve'), (sk) => { flipCurves(sk, ids); });
    status(r.dropped.length ? t('app.sketch.flip_dropped', { list: r.dropped.map((c) => describeC(before, c.id)).join(', ') }) : t('app.sketch.flip_done'), !!r.dropped.length);
  }

  // ---- 0.15 MW.690: insert a picture parameter's drawing; the curves then follow its choice
  function pictureBlock(f) {
    const pics = picList(ctx.part), linked = f.sketch.pictures || [];
    if (editor.host.blockEdit?.() || (!pics.length && !linked.length)) return null;
    const rows = [el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('picparam.sketch_title'))];
    if (pics.length) {
      const pick = selectInput(pics.map((p) => [p.name, p.name]), pics[0].name, () => {});
      pick.dataset.picInsertName = ''; pick.setAttribute('aria-label', t('picparam.sketch_title'));
      rows.push(el('div', { className: 'pc-actions' }, pick, ctx.btn(t('picparam.insert'), () => svgFromPicture(editor, ctx.part, pick.value), 'pc-btn btn-line btn-xs-cc', { 'data-pic-insert': '' })));
    }
    linked.forEach((slot, i) => rows.push(el('div', { className: 'pc-actions' }, el('span', {}, t('picparam.linked', { name: slot.param })),
      ctx.btn(t('picparam.unlink'), () => { editor.runTool(t('picparam.undo.unlink'), (sk) => { sk.pictures.splice(i, 1); if (!sk.pictures.length) delete sk.pictures; return {}; }, () => t('picparam.unlinked')); renderProps(); }, 'pc-btn btn-line btn-xs-cc', { 'data-pic-unlink': String(i) }))));
    return el('div', { className: 'pc-block' }, ...rows);
  }

  // ---- sketch panel
  function sketchProps() {
    const f = editingFeature();
    if (!f) return [];
    const sk = f.sketch;
    const out = [];
    const s = ctx.lastSolve;
    if (s) {
      const bad = [...new Set([...s.conflicts, ...s.redundant])];
      const text = s.status === 'over' ? t(s.conflicts.length ? 'app.sketch.msg_over_conflict' : 'app.sketch.msg_over_redundant', { list: bad.map((id) => describeC(sk, id)).join(', ') })
        : s.status === 'full' ? t('app.sketch.msg_full') : s.status === 'empty' ? t('app.sketch.msg_empty') : t('app.sketch.msg_under', { n: s.dof });
      out.push(ctx.msg(text, s.status === 'over' ? 'is-error' : s.status === 'full' ? 'is-ok' : ''));
    }
    const legend = el('div', { className: 'pc-legend' });
    const T = tokens();
    for (const [c, l] of [[T.under, t('app.sketch.legend_under')], [T.full, t('app.sketch.state_full')], [T.over, t('app.sketch.state_over')], [T.sel, t('app.sketch.legend_selected')]]) legend.append(el('span', {}, el('i', { style: 'background:' + c }), l));
    out.push(legend);
    // 0.16 MW.1251: the Rectangle tool's option
    if (editor.tool === 'rect') out.push(el('div', { className: 'pc-block', dataset: { rectOptions: '' } }, check(t('ui.sketch.rect.free'), !!editor.rectFree, (on) => { editor.rectFree = on; }), el('p', { className: 'pc-note' }, t('ui.sketch.rect.free_note'))));
    if (editor.tool === 'lpattern' && editor.toolSel.length) out.push(fillBlock({ sk, editor, field: ctx.field, status, renderProps, last: (editor.fillLast ||= {}) }));   // 0.15 MW.738
    const picked = [...editor.sel];
    const ents = picked.filter((id) => S.byId(sk, id));
    const textIds = picked.filter((id) => (sk.texts || []).some((x) => x.id === id));   // 0.13 MW.7
    const cons = picked.filter((id) => sk.constraints.some((c) => c.id === id));
    if (ents.length) {
      const names = ents.map((id) => entityName(sk, id));
      out.push(el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('app.sketch.selected', { names: names.join(', ') }))));
      const app = S.applicable(sk, ents);
      const rel = app.filter((ty) => S.RELATIONS.includes(ty));
      if (alignMany(sk, ents)) rel.unshift(...['horizontal', 'vertical'].filter((ty) => !rel.includes(ty)));   // MW.1554: three or more points, or several lines
      const dims = app.filter((ty) => S.DIMENSIONS.includes(ty));
      if (rel.length) out.push(el('div', { className: 'pc-actions' }, ...rel.map((ty) => ctx.btn(S.CONSTRAINTS[ty].glyph + ' ' + S.CONSTRAINTS[ty].label, () => editor.addRelation(ty, ents)))));
      if (dims.length) out.push(el('div', { className: 'pc-actions', style: 'margin-top:.4rem' }, ...dims.map((ty) => ctx.btn(S.CONSTRAINTS[ty].label, () => { editor.addRelation(ty, ents); const c = editingFeature().sketch.constraints.at(-1); if (c && c.type === ty) editor.editDimension(c.id); }))));
      if (!rel.length && !dims.length) out.push(el('p', { className: 'pc-note' }, t('app.sketch.no_relation_fits')));
      const geoActions = [];
      if (ents.some((id) => { const e = S.byId(sk, id); return e && e.type !== 'point' && !e.derived; })) geoActions.push(ctx.btn(t('app.sketch.construction_toggle'), () => editor.toggleConstruction()));
      const curved = ents.filter((id) => ['arc', 'spline'].includes(S.byId(sk, id)?.type) && !S.byId(sk, id).derived);
      if (curved.length) geoActions.push(ctx.btn(t('app.sketch.flip_curve'), () => flip(curved), 'pc-btn btn-line btn-xs-cc', { title: t('app.sketch.flip_curve.title'), 'data-flip-curve': '' }));   // MW.653
      geoActions.push(ctx.btn(t('app.btn.delete'), () => editor.deleteSelection(), 'pc-btn btn-line btn-danger btn-xs-cc is-danger'));
      out.push(el('div', { className: 'pc-actions', style: 'margin-top:.6rem' }, ...geoActions));
      const mine = sk.constraints.filter((c) => ents.some((id) => c.refs.includes(id)));
      out.push(...shapeBlocks({ sk, ids: ents.filter((id) => !S.byId(sk, id).derived), editor, numInput, renderProps, status }));   // ORS4.20: linked pattern, spline shape, conic rho
      if (textIds.length) out.push(...textBlocks({ sk, ids: textIds, editor, numInput, selectInput, textLink: (rid, field) => ctx.textLink?.(f.id, rid, field) }));
      if (mine.length) out.push(constraintList(sk, mine, t('app.sketch.relations_on_selection')));
    } else if (textIds.length) {
      out.push(...textBlocks({ sk, ids: textIds, editor, numInput, selectInput, textLink: (rid, field) => ctx.textLink?.(f.id, rid, field) }));
    } else if (cons.length) {
      out.push(el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('app.sketch.selected_relations_n', { n: cons.length })), el('div', { className: 'pc-actions' }, ctx.btn(t('app.btn.delete'), () => editor.deleteSelection(), 'pc-btn btn-line btn-danger btn-xs-cc is-danger'))));
      out.push(constraintList(sk, sk.constraints.filter((c) => cons.includes(c.id)), ''));
      const eb = cons.length === 1 ? edgeBlock(sk, cons[0]) : null;   // MW.719
      if (eb) out.push(eb);
    } else {
      out.push(el('p', { className: 'pc-note' }, t('app.sketch.panel_note')));
      if (sk.constraints.length) out.push(constraintList(sk, sk.constraints, t('app.sketch.relations_dims')));
    }
    out.push(combBlock(f));
    { const pb = pictureBlock(f); if (pb) out.push(pb); }   // 0.15 MW.690
    out.push(numericEntry());
    out.push(el('div', { className: 'pc-block pc-actions' }, ctx.btn(t('app.sketch.exit'), () => exitSketch({ offer: true }), 'pc-btn btn-plot btn-xs-cc is-primary'), ctx.btn(t('app.sketch.fit'), () => editor.fit()), ctx.btn(t('app.btn.export_dxf'), () => ctx.exportDxf(f))));
    return out;
  }

  return { sketchDimsBlock, sketchProps };
}
