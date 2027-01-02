/* SPDX-License-Identifier: Apache-2.0 */
/**
 * features-ui.js: partcraft.js's 6 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountFeatures(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { chamferSizes } from './largest-fit.js';   // MW.1712
import * as P from './part.js';
import { traySeed } from './tray-ui.js';   // 0.16 MW.1728
import { MERGE_TYPES } from './directface.js';   // 0.16 MW.921
import * as S from './sketch.js';
import { DESIGN_TYPES } from './design-ui.js';
import { sectionKeys, keepLines } from './loft-match.js';   // MW.1770: matching lines follow their sections
import { SURFACE_TYPES } from './surface-ui.js';
import { BODY_TYPES } from './bodies-ui.js';
import { SHEET_TYPES, sheetNeedsEdge, placeRip } from './sheet-ui.js';
import { RIB_TYPES } from './rib-ui.js';
import { WELD_TYPES } from './weld-ui.js';
import { GEN_TYPES } from './gen-ui.js';
import { t } from './i18n.js';
import { memberDisplay as SECTION_NAME } from './weldment.js';
import { faceRef } from './brep.js';
import { resizeholeStart } from './resizehole.js';   // 0.15 MW.811
import { takesRound as fullRound } from './offsetturn-mesh.js';   // MW.1392, ORS4.27
import { wordsOfFace } from './directface-mesh.js';
import { blendAt, blendBesideEdge } from './reblend.js';   // 0.16 MW.1353
import { rimOfEdge } from './scaleface.js';   // 0.16 MW.1331
import * as V from './vec.js';
import { PARAM_FIELDS } from './params-part.js';
import { planeFrame } from './kernel.js';
import { placeOf } from './emboss.js';   // 0.13 ORS4.26
import { PERFORATE_DEFAULTS } from './cellgrid.js';   // 0.14 MW.144
import { KEEP_ID } from './keep-place.js';
import { sheetOf } from './sheetmetal.js';

export function mountFeatures(ctx) {
  const { ST, ui, editor, status, exact, named, exactWhy, built, commit, showMarks, startPick, exitSketch, renderAll, ask } = ctx;

  // ---------------------------------------------------------------- features
  function chooseSketch(need) {
    if (ST.mode === 'sketch') { const id = ST.editing; exitSketch(); return id; }
    if (ST.sel?.kind === 'feature') { const f = P.featureById(ST.part, ST.sel.id); if (f?.type === 'sketch') return f.id; }
    const used = new Set(ST.part.features.filter((f) => typeof f.sketch === 'string').map((f) => f.sketch));
    const built = ST.part.features.slice(0, P.builtCount(ST.part));
    const cands = built.filter((f) => f.type === 'sketch' && !used.has(f.id) && ST.regen?.results.get(f.id)?.status === 'ok');
    const ok = cands.filter((f) => (need === 'points' ? S.loosePoints(f.sketch).length : f.sketch.entities.some((e) => e.type !== 'point' && !e.construction)));
    return ok.length ? ok[ok.length - 1].id : null;
  }

  function newFeature(type, props) {
    const had = ST.part.features.length;
    start(type, props);
    if (ST.restart?.type === type && ST.part.features.length > had) ST.restart = null;   // 0.16 MW.1496: the numbers were used
  }

  function start(type, props) {
    const locked = ctx.shapeLockWhy?.(type);   // 0.15 MW.678: a tool that reshapes, on a shape-locked body
    if (locked) { status(locked, true); return; }
    if (ST.keep?.takes(type, props)) return;   // 0.15 MW.468: Keep placing is ticked: clicks on faces make the pieces (any other tool ends a run)
    if (type === 'sheetflatcut') { if (ST.mode === 'sketch') exitSketch(); built().then(() => ctx.SH.cutOnFlat()); return; }   // MW.1523: a sketch on the flat first
    const label = P.FEATURE_LABELS[type];   // the feature's name (part.js), also the undo step's label
    // 0.16 MW.1263: started again (again.js): the last one's numbers (not for another kind of shape, gear or part)
    const again = ST.restart?.type === type && (!props.kind || !ST.restart.props.kind || props.kind === ST.restart.props.kind);
    if (again) props = { ...ST.restart.props, ...props };
    if (type === 'outlines') {   // 0.14 MW.387: Solid from outlines: the selected sketch and the newest other, else the newest two built sketches
      const okSk = (g) => g && g.type === 'sketch' && ST.regen?.results.get(g.id)?.status === 'ok' && g.sketch.entities.some((e) => e.type !== 'point' && !e.construction);
      const cands = ST.part.features.slice(0, P.builtCount(ST.part)).filter(okSk);
      if (ST.mode === 'sketch') exitSketch();
      const selId = ST.sel?.kind === 'feature' && okSk(P.featureById(ST.part, ST.sel.id)) ? ST.sel.id : null;   // the selected sketch leads, the newest other one joins it; else the newest two (the third is picked in Properties)
      const ids = selId ? [selId, ...cands.map((g) => g.id).filter((x) => x !== selId).slice(-1)] : cands.map((g) => g.id).slice(-2);
      if (ids.length < 2) { status(t('outlines.status.need')); return; }
      const f = commit(label, () => P.addFeature(ST.part, type, { sketches: ids }));
      ST.sel = { kind: 'feature', id: f.id }; ST.pick = null; ST.multi = []; ST.view?.setHighlight(null);
      renderAll();
      built().then(() => {
        const r = ST.regen.results.get(f.id);
        status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : t('outlines.status.added', { name: f.name, n: ids.length }));
        if (ST.regen?.mesh && ST.mode === 'model') ST.view.fit();
      });
      return;
    }
    if (type === 'tabslot') {   // 0.15 MW.753: Tab and slot: a face of plate A, then the face of plate B it stands on
      const picks = (ST.multi.length ? ST.multi : ST.pick ? [ST.pick] : []).filter((m) => m.kind === 'face');
      const refs = picks.map((m) => { const fi = m.info ?? ST.regen?.faces?.[m.face]; return m.ref?.name ? m.ref : fi?.name ? faceRef(fi) : null; }).filter(Boolean);
      if (!ST.regen?.mesh || refs.length !== 2) { status(t('tabslot.status.pick_two')); return; }
      const f = commit(label, () => P.addFeature(ST.part, type, { faces: refs }));
      ST.sel = { kind: 'feature', id: f.id }; ST.pick = null; ST.multi = []; ST.view.setHighlight(null); showMarks();
      renderAll();
      built().then(() => {
        const r = ST.regen.results.get(f.id);
        status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : t('app.feature.added', { name: f.name }));
      });
      return;
    }
    if (type === 'lipgroove') {   // 0.14 MW.148: Lip and groove: the picked flat rim face
      const pk = ST.pick?.kind === 'face' && ST.pick.flat && ST.pick.ref ? ST.pick : null;
      const fi = ST.pick?.kind === 'face' ? (ST.pick.info ?? ST.regen?.faces?.[ST.pick.face]) : null;
      if (!ST.regen?.mesh || !(pk?.ref?.name || fi?.name)) { status(t('lipgroove.status.pick_rim')); return; }
      const f = commit(label, () => P.addFeature(ST.part, type, { faces: [pk?.ref?.name ? pk.ref : faceRef(fi)] }));
      ST.sel = { kind: 'feature', id: f.id }; ST.pick = null; ST.multi = []; ST.view.setHighlight(null); showMarks();
      renderAll();
      built().then(() => {
        const r = ST.regen.results.get(f.id);
        status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : t('app.feature.added', { name: f.name }));
      });
      return;
    }
    if (type === 'boxlid') {   // 0.13 MW.21: Box and lid (typed sizes), or Lid from opening (the picked flat rim face)
      const mode = props.mode === 'opening' ? 'opening' : 'sizes';
      const sp = { mode };
      const pk = ST.pick?.kind === 'face' && ST.pick.flat && ST.pick.ref ? ST.pick : null;
      if (mode === 'opening') {
        const nm = pk?.ref?.name || (ST.pick?.kind === 'face' ? (ST.pick.info?.name ?? ST.regen?.faces?.[ST.pick.face]?.name) : null);
        if (!ST.regen?.mesh || !nm) { status(t('boxlid.status.pick_rim')); return; }
        const fi = ST.pick.info ?? ST.regen.faces?.[ST.pick.face];
        sp.faces = [pk?.ref?.name ? pk.ref : faceRef(fi)];
      } else if (pk) {
        sp.plane = pk.ref;
        const fr = planeFrame(pk.ref, ST.regen, ST.part);
        if (fr && pk.point) sp.at = V.toPlane(fr, pk.point).map((x) => +x.toFixed(3));
      }
      const f = commit(t('ui.tb.fmore.boxlid_' + mode), () => P.addFeature(ST.part, type, sp));
      ST.sel = { kind: 'feature', id: f.id }; ST.pick = null; ST.multi = []; ST.view.setHighlight(null); showMarks();
      renderAll();
      built().then(() => {
        const r = ST.regen.results.get(f.id);
        status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : t('app.feature.added', { name: f.name }));
        if (ST.regen?.mesh && ST.mode === 'model') ST.view.fit();
      });
      return;
    }
    if (type === 'cutter') {   // 0.13 MW.56: Cutter from outline: the outlines are a sketch (the one being edited, the one selected, else the newest with a closed outline)
      const okSk = (g) => g && g.type === 'sketch' && ST.regen?.results.get(g.id)?.status === 'ok' && (g.sketch.entities.some((e) => e.type !== 'point' && !e.construction) || g.sketch.texts?.length);
      const cands = ST.part.features.slice(0, P.builtCount(ST.part)).filter(okSk);
      const sel = ST.sel?.kind === 'feature' ? P.featureById(ST.part, ST.sel.id) : null;
      const sk = (ST.mode === 'sketch' && ST.editing && okSk(P.featureById(ST.part, ST.editing)) ? ST.editing : null) || (sel && okSk(sel) ? sel.id : null) || cands[cands.length - 1]?.id;
      if (!sk) { status(t('cutter.status.need_sketch')); return; }
      if (ST.mode === 'sketch') exitSketch();
      const f = commit(label, () => P.addFeature(ST.part, type, { sketch: sk }));
      ST.sel = { kind: 'feature', id: f.id }; ST.pick = null; ST.multi = []; ST.view?.setHighlight(null);
      renderAll();
      built().then(() => {
        const r = ST.regen.results.get(f.id);
        status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : t('cutter.status.added', { name: f.name }));
        if (ST.regen?.mesh && ST.mode === 'model') ST.view.fit();
      });
      return;
    }
    if (type === 'kerfbend') {   // 0.14 MW.184: Kerf bend: cut into the picked flat face
      if (!ST.regen?.mesh) { status(t('app.feature.build_solid_first')); return; }
      const fi = ST.pick?.kind === 'face' ? (ST.pick.info ?? ST.regen?.faces?.[ST.pick.face]) : null;
      if (!(fi && fi.type === 'plane' && fi.name)) { status(t('kerfbend.status.pick')); return; }
      const sp = { ...props, faces: [ST.pick.ref?.name ? ST.pick.ref : faceRef(fi)] };
      const f = commit(label, () => P.addFeature(ST.part, type, sp));
      ST.sel = { kind: 'feature', id: f.id }; ST.pick = null; ST.multi = []; ST.view.setHighlight(null); showMarks();
      renderAll();
      built().then(() => {
        const r = ST.regen.results.get(f.id);
        status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : t('app.feature.added', { name: f.name }));
      });
      return;
    }
    if (type === 'cellgrid') {   // 0.13 MW.27: Cell grid: the outline is the picked flat face, else a sketch (the one being edited, the one selected, else the newest unused)
      const perforate = props?.sheet === true;   // 0.14 MW.144: Sheet metal › Perforate: the picked face of the sheet, else the selected sketch
      if (perforate && !sheetOf(ST.part, P.builtCount(ST.part))) { status(t('sheet.err.no_base')); return; }
      if (!ST.regen?.mesh && ST.mode !== 'sketch') { status(t('app.feature.build_solid_first')); return; }
      const sp = perforate ? PERFORATE_DEFAULTS() : {};
      const fi = ST.pick?.kind === 'face' ? (ST.pick.info ?? ST.regen?.faces?.[ST.pick.face]) : null;
      if (fi && !perforate && (fi.type === 'cone' || fi.type === 'torus')) { status(t(fi.type === 'cone' ? 'cellgrid.err.face_cone' : 'cellgrid.err.face_curved')); return; }   // 0.14 MW.293
      if (fi && (fi.type === 'plane' || (fi.type === 'cylinder' && !perforate)) && fi.name) { /* 0.14 MW.293: a round wall too */ sp.faces = [ST.pick.ref?.name ? ST.pick.ref : faceRef(fi)]; sp.sketch = null; }
      else {
        const chosen = ST.sel?.kind === 'feature' && P.featureById(ST.part, ST.sel.id)?.type === 'sketch';
        const sk = !perforate || chosen || ST.mode === 'sketch' ? chooseSketch('profile') : null;
        if (!sk) { status(t(perforate ? 'sheet.perforate.pick' : 'cellgrid.status.pick')); return; }
        if (perforate && ST.mode === 'sketch') exitSketch();
        sp.sketch = sk;
      }
      const f = commit(perforate ? t('sheet.menu.perforate') : label, () => P.addFeature(ST.part, type, sp));
      ST.sel = { kind: 'feature', id: f.id }; ST.pick = null; ST.multi = []; ST.view.setHighlight(null); showMarks();
      renderAll();
      built().then(() => {
        const r = ST.regen.results.get(f.id);
        status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : t('cellgrid.status.added', { name: f.name, n: r?.info?.cells ?? 0 }));
      });
      return;
    }
    // 0.14 MW.268: a ready shape chosen with no face picked, on a part with a solid, waits for a click (shape-place-ui.js)
    if (type === 'shape' && !props.plane && ST.pick?.kind !== 'face' && ST.placing?.start(props)) return;
    if (type === 'qrcode' || type === 'braille') {   // 0.15 MW.648 / 0.16 MW.1234: a QR code or braille goes on the picked flat face, centred where it was clicked
      const pk = ST.pick?.kind === 'face' ? ST.pick : null;
      if (!pk || !ST.regen?.mesh) { status(type === 'braille' ? t('braille.status.pick') : t('qrcode.status.pick')); return; }
      if (!pk.flat || !pk.ref) { status(type === 'braille' ? t('braille.err.curved') : t('qrcode.err.curved'), true); return; }
      const fr = planeFrame(pk.ref, ST.regen, ST.part), sp = { ...props, plane: pk.ref };
      if (fr && pk.point) sp.at = V.toPlane(fr, pk.point).map((x) => +x.toFixed(3));
      const f = commit(label, () => P.addFeature(ST.part, type, sp));
      ST.sel = { kind: 'feature', id: f.id }; ST.pick = null; ST.multi = []; ST.view.setHighlight(null); showMarks();
      renderAll();
      built().then(() => { const r = ST.regen.results.get(f.id); status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : t('app.feature.added', { name: f.name })); });
      return;
    }
    if (type === 'shape' || type === 'gear' || type === 'hardware') {   // 0.13 MW.17 / MW.18: a ready shape needs no sketch: it goes on the picked flat face (at the picked point), else the top plane
      const sp = { ...props };
      if (type === 'hardware' && props.kind === 'seatpad') {   // 0.14 MW.525: a seating pad needs a point on any face (flat or curved); the wall is found again by a ray on every rebuild
        const wp = ST.pick?.kind === 'face' && ST.pick.point && ST.pick.normal ? ST.pick : null;
        if (!wp || !ST.regen?.mesh) { status(t('hardware.status.seat_pick')); return; }
        sp.wallAt = wp.point.map((x) => +x.toFixed(4)); sp.wallDir = V.norm(wp.normal).map((x) => +x.toFixed(6));
      }
      if (type === 'hardware' && props.kind === 'tray') Object.assign(sp, traySeed(ST.part, ST.regen, ST.pick, ST.sel));   // 0.16 MW.1728: a picked rim face, else a box step
      const pk = type === 'hardware' && (props.kind === 'seatpad' || props.kind === 'tray') ? null : ST.pick?.kind === 'face' && ST.pick.flat && ST.pick.ref ? ST.pick : null;
      if (pk) {
        sp.plane = pk.ref;
        const fr = planeFrame(pk.ref, ST.regen, ST.part);
        if (fr && pk.point) sp.at = V.toPlane(fr, pk.point).map((x) => +x.toFixed(3));
      }
      if (type === 'hardware' && props.kind === 'cleat' && pk) { sp.side = 'part'; sp.op = 'add'; }   // 0.15 MW.645: both strips on a face would fuse the wall strip to the part
      const kindLabel = t((type === 'gear' ? 'ui.tb.fmore.gear_' : type === 'hardware' ? 'ui.tb.fmore.hardware_' : 'ui.tb.fmore.shape_') + sp.kind);
      const first = !ST.regen?.mesh;
      const f = commit(kindLabel, () => P.addFeature(ST.part, type, sp));
      ST.sel = { kind: 'feature', id: f.id }; ST.pick = null; ST.multi = []; ST.view.setHighlight(null); showMarks();
      renderAll();
      built().then(() => {
        const r = ST.regen.results.get(f.id);
        status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : t('app.feature.added', { name: f.name }));
        if (first && ST.regen?.mesh && ST.mode === 'model') ST.view.fit();
      });
      return;
    }
    if ((DESIGN_TYPES.has(type) && type !== 'draft') || SURFACE_TYPES.has(type) || BODY_TYPES.has(type) || SHEET_TYPES.has(type) || RIB_TYPES.has(type) || WELD_TYPES.has(type) || GEN_TYPES.has(type)) {
      // reference geometry, sweep, loft: made from the selection, finished in the panel (design-ui.js)
      const dp = GEN_TYPES.has(type) ? ctx.GU.create() : WELD_TYPES.has(type) ? ctx.WU.create() : RIB_TYPES.has(type) ? ctx.RB.create() : SHEET_TYPES.has(type) ? ctx.SH.create(type) : BODY_TYPES.has(type) ? ctx.BUI.create(type) : SURFACE_TYPES.has(type) ? ctx.SUI.create(type) : ctx.DUI.create(type);
      if (!dp) return;
      if (type === 'combine' && !props.__apply && ctx.BUI.previewOn()) {   // 0.16 MW.1152: the menu path shows a preview first; Apply makes the step below (scripts, assistant tools and the Code view add it at once)
        ctx.BUI.startDraft({ ...dp, ...props }, label, (final) => newFeature('combine', { ...final, __apply: true }));
        return;
      }
      if (props.__apply) { props = { ...props }; delete props.__apply; ctx.BUI.clearDraft?.(); }
      const f = commit(label, () => { const g = P.addFeature(ST.part, type, { ...dp, ...props }); placeRip(ST.part, g, ST.regen); return g; });   // MW.277: placeRip
      ST.sel = { kind: 'feature', id: f.id }; ST.pick = null; ST.multi = []; ST.view.setHighlight(null); showMarks();
      if (SHEET_TYPES.has(type) && sheetNeedsEdge(f)) { renderAll(); ctx.SH.pickEdge(f); return; }   // no edge picked yet: wait for one
      renderAll();
      if (type === 'generated') { built().then(() => ctx.GU.run(f)); return; }   // 0.8 CE.3: a new Generated body runs its script at once
      if (type === 'rib') { built().then(() => ctx.RB.afterBuild(f)).then((flipped) => { if (!flipped) { const r = ST.regen.results.get(f.id); status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : t('rib.ui.added', { name: f.name })); } }); return; }
      built().then(() => {
        const r = ST.regen.results.get(f.id);
        if (r?.status === 'error') status(t('app.feature.error', { name: f.name, error: r.message }));
        else if (type === 'separate') status(r?.count > 0 ? t('ui.bodies.separate.made', { name: f.name, n: r.count }) : r?.warning || t('app.feature.added_refs', { name: f.name }));   // 0.16 MW.1207
        else if (type === 'member') status(t('weld.ui.added', { name: f.name, n: f.segs.length, section: SECTION_NAME(f.section) }));   // D7.50
        else status(t('app.feature.added_refs', { name: f.name }));
      });
      return;
    }
    if (ctx.PICKERS.has(type)) {
      if (!ST.useExact && !(ctx.PICK_ON_MESH.has(type) && named())) { status(exactWhy(label, exact.state === 'loading' ? t('app.feature.needs_exact_loading', { what: label }) : t('app.feature.needs_exact_off', { what: label }))); return; }
      if (!ST.regen?.mesh) { status(t('app.feature.build_solid_first')); return; }
      const want = ctx.FACE_PICKERS.has(type) ? 'face' : 'edge';
      let onSketch = false;
      const picked = [...ST.multi, ...(ST.pick && !ST.multi.length ? [ST.pick] : [])].filter((m) => m.kind === want && (m.ref || ((type === 'knurl' || type === 'emboss' || type === 'dome' || type === 'scaleface' || type === 'moveface' || type === 'splitface' || type === 'resizehole' || type === 'reblend' || type === 'offsetface' || type === 'mergefaces') && m.info?.name)) && (want === 'edge' || m.ref?.name || m.info?.name))
          .filter((m) => type !== 'resizehole' || (m.info?.type ?? ST.regen?.faces?.[m.face]?.type) === 'cylinder')   // 0.15 MW.811: a round wall
          .filter((m) => (type !== 'thread' && type !== 'knurl' && type !== 'emboss' && type !== 'dome' && type !== 'scaleface' && type !== 'moveface') || (type === 'scaleface' ? ['plane', 'cylinder', 'cone'].includes(m.info?.type ?? ST.regen?.faces?.[m.face]?.type) : type === 'moveface' ? true : type === 'dome' ? (m.info?.type ?? ST.regen?.faces?.[m.face]?.type) === 'plane' : type === 'emboss' ? ['plane', 'cylinder', 'cone', 'sphere', 'torus', 'other'].includes(m.info?.type ?? ST.regen?.faces?.[m.face]?.type) : (m.info?.type ?? ST.regen?.faces?.[m.face]?.type) === 'cylinder'));
      if (type === 'scaleface') picked.splice(1);   // 0.14 MW.400: one face a step (Move face takes several, MW.1494)
      if (type === 'scaleface' && !picked.length) {   // 0.16 MW.1331: a selected rim (circle edge): its wall, that end only
        const m = [...ST.multi, ...(ST.pick && !ST.multi.length ? [ST.pick] : [])].find((x) => x.kind === 'edge');
        const rim = m && rimOfEdge(ST.regen.edges?.[m.edge] ?? m.info, ST.regen.faces);
        if (rim) { picked.push({ kind: 'face', info: rim.face }); props = { end: rim.end, ...props }; }
      }
      if (type === 'splitface') {   // 0.15 MW.820: flat faces only; the sketch in hand (open or selected) is the cutter
        const flat = picked.filter((m) => (m.info?.type ?? ST.regen?.faces?.[m.face]?.type) === 'plane'); picked.length = 0; picked.push(...flat);
        const sel = ST.sel?.kind === 'feature' ? P.featureById(ST.part, ST.sel.id) : null;
        if (sel?.type === 'sketch') props = { tool: { kind: 'sketch' }, sketch: sel.id, ...props };
      }
      if (type === 'mergefaces') { const can = picked.filter((m) => MERGE_TYPES.has(m.info?.type ?? ST.regen?.faces?.[m.face]?.type)); picked.length = 0; picked.push(...can); }   // 0.15 ORS4.27
      if (type === 'offsetface') {   // MW.1392: flat faces and full round walls; any other picked face stops the command in words
        const kind = (m) => m.info?.type ?? ST.regen?.faces?.[m.face]?.type;
        const no = picked.find((m) => kind(m) !== 'plane' && !fullRound(ST.regen.faces, ST.regen.mesh, m.face));
        if (no) { status(t('offsetface.err.round_kind', { face: wordsOfFace(ST.part, no.info?.name || ST.regen.faces[no.face]?.name || '') }) + ' ' + t('offsetface.ui.flatten_hint'), true); return; }
        ST.offsetArm = picked.find((m) => kind(m) === 'cylinder')?.point || null;   // where the arrow stands on a round wall
        const small = Math.min(...picked.filter((m) => kind(m) !== 'plane').map((m) => { const fc = ST.regen.faces[m.face]; return fc?.r || fc?.surf?.r || 2; }));   // ORS4.27: a ball's or a tube's own radius; a cone has none
        if (small < Infinity) props = { distance: +Math.min(1, small / 2).toFixed(6), ...props };   // a round wall starts small: 5 would close most holes
      }
      if (type === 'moveface' && picked.some((m) => (m.info?.type ?? ST.regen?.faces?.[m.face]?.type) !== 'plane')) props = { dir: { v: [0, 0, 0] }, curved: true, ...props };   // 0.16 MW.1672: a curved face starts By X, Y, Z
      if (type === 'mergefaces') props = { all: picked.length < 2, ...props };   // 0.15 ORS4.27: fewer than two picked: every seam of the body (or part)
      if (type === 'reblend') {   // 0.16 MW.1353: rounds and chamfers; a selected side edge means the face it borders
        const round = picked.filter((m) => blendAt(ST.regen, m.face).kind);
        picked.length = 0; picked.push(...round);
        for (const m of [...ST.multi, ...(ST.pick && !ST.multi.length ? [ST.pick] : [])]) {
          const hit = m.kind === 'edge' && m.edge !== undefined ? blendBesideEdge(ST.regen, m.edge) : null;
          if (hit && !picked.some((x) => x.face === hit.face)) picked.push({ kind: 'face', face: hit.face, info: ST.regen.faces[hit.face] });
        }
        const first = picked[0] && blendAt(ST.regen, picked[0].face);
        if (first) props = { kind: first.kind, size: first.size, ...props };
      }
      if (type === 'resizehole') { picked.splice(1); if (picked[0]) props = { ...resizeholeStart(picked[0].info ?? ST.regen?.faces?.[picked[0].face]), ...props }; }   // 0.15 MW.811: it starts at the size it has
      props = ctx.FACE_PICKERS.has(type)
        ? { faces: picked.map((m) => (m.ref?.name ? m.ref : faceRef(m.info))), ...props }
        : { edges: picked.map((m) => m.ref), ...props };
      if (type === 'emboss') {   // 0.13 ORS4.26: the pattern is a sketch with a profile (the one being edited, the one selected, else the newest); round faces wrap, flat ones project
        const built = ST.part.features.slice(0, P.builtCount(ST.part)).filter((g) => g.type === 'sketch' && g.sketch.entities.some((e) => e.type !== 'point' && !e.construction) || (g.type === 'sketch' && g.sketch.texts?.length));
        const sk = chooseSketch('profile') || built[built.length - 1]?.id;
        if (!sk) { status(t('app.feature.need_sketch')); return; }
        props = { sketch: sk, ...props };
        const place = ST.part.features.find((g) => g.id === sk)?.plane;
        if (place?.kind === 'round') { props = { ...props, faces: [{ ...place.face }], method: 'wrap', centre: false }; picked.length = 0; onSketch = true; }   // MW.1526: face and place come from the sketch
        const first = picked[0], fi = first?.info ?? ST.regen?.faces?.[first?.face];
        if (fi && (fi.type === 'sphere' || fi.type === 'torus')) props.method = 'wrap';   // 0.14 MW.364: laid from the sketch centre; no placement angle from the click
        if (fi && fi.type === 'other') { props.method = 'wrap'; if (first.point) props.spot = first.point.map((x) => +x.toFixed(6)); }   // MW.944: laid from the clicked point
        if (fi && (fi.type === 'cylinder' || fi.type === 'cone')) {
          props.method = 'wrap';
          if (first.point) { const pl = placeOf(fi, first.point); props.angle = +pl.angle.toFixed(3); }   // the click sets the angle; the height stays centred
        }
      }
      if (type === 'draft') {   // MW.1652: edges picked first make a parting line; edges with faces, fixed edges
        const edges = [...ST.multi, ...(ST.pick && !ST.multi.length ? [ST.pick] : [])].filter((m) => m.kind === 'edge' && m.ref).map((m) => m.ref);
        if (edges.length) { props = { ...props, edges, kind: picked.length ? 'fixed' : 'parting', ...(picked.length ? {} : { sides: 'both' }) }; picked.push(...edges.map(() => ({ kind: 'edge' }))); }
      }
      const f = commit(label, () => P.addFeature(ST.part, type, props));
      ST.multi = []; ST.pick = null; ST.view.setHighlight(null);
      ST.sel = { kind: 'feature', id: f.id };
      if (!picked.length && !onSketch && type !== 'defeature' && type !== 'mergefaces') { startPick(f.id); return; }   // (a new Defeature already finds features by size: picking is optional)
      renderAll();
      built().then(() => { const r = ST.regen.results.get(f.id); status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : t(want === 'edge' ? 'app.feature.added_edges' : 'app.feature.added_faces', { name: f.name, n: onSketch ? 1 : picked.length })); });
      return;
    }
    if (type === 'extrude' || type === 'revolve' || type === 'hole') {
      const sk = chooseSketch(type === 'hole' ? 'points' : 'profile');
      if (!sk) { status(type === 'hole' ? t('app.feature.need_point_sketch') : t('app.feature.need_sketch')); return; }
      props = { sketch: sk, ...props };
      if (type === 'hole') {
        // drill a body that is there: through all when the sketch sits on a face
        if (!again) props.through = true;
      }
    } else {
      const seedFrom = ST.sel?.kind === 'feature' ? P.featureById(ST.part, ST.sel.id) : null;
      const built = ST.part.features.slice(0, P.builtCount(ST.part)).filter((f) => ctx.SOLID.has(f.type) && ST.regen?.results.get(f.id)?.status === 'ok');
      if (type === 'mirror' && !built.length) { status(t('app.feature.build_solid_first')); return; }
      const seed = seedFrom && ctx.SOLID.has(seedFrom.type) ? seedFrom : built[built.length - 1];
      if (!seed && type !== 'mirror') { status(t('app.feature.build_feature_first')); return; }
      if (type === 'mirror') {
        props = { seeds: seedFrom && ctx.SOLID.has(seedFrom.type) ? [seedFrom.id] : 'body', ...props };
        if (ST.pick?.kind === 'face' && ST.pick.flat) props.plane = ST.pick.ref;
      } else props = { seeds: [seed.id], ...props };
      // 0.16 MW.1329: a picked face on a body with no history (every step an opened solid): repeat those faces, not the whole solid
      const pickedFaces = [...ST.multi, ...(ST.pick && !ST.multi.length ? [ST.pick] : [])].filter((m) => m.kind === 'face' && (m.ref?.name || m.info?.name));
      const onFaces = (type === 'lpattern' || type === 'cpattern') && pickedFaces.length && built.every((g) => g.type === 'import');
      if (onFaces) props = { ...props, seeds: [], faces: pickedFaces.map((m) => (m.ref?.name ? m.ref : faceRef(m.info))) };
      if (type === 'pointpattern') {   // 0.14 MW.540: the latest sketch that holds points (not one a hole already uses)
        const sk = chooseSketch('points');
        if (sk) props.sketch = sk;
      }
      if (type === 'cpattern') {
        const rev = [...built].reverse().find((f) => f.type === 'revolve');
        if (rev && !(again && props.axis)) props.axis = { kind: 'axis', feature: rev.id };
      }
      if (ST.pick?.kind === 'edge' && (type === 'lpattern' || type === 'cpattern')) {
        const d = V.norm(V.sub(ST.pick.b, ST.pick.a));
        props[type === 'lpattern' ? 'dir' : 'axis'] = { kind: 'fixed', o: ST.pick.a, d };
      }
    }
    const first = !ST.regen?.mesh;
    const f = commit(label, () => P.addFeature(ST.part, type, props));
    ST.sel = { kind: 'feature', id: f.id };
    ST.pick = null; ST.view.setHighlight(null);
    renderAll();
    built().then(() => {
      const r = ST.regen.results.get(f.id);
      const what = PARAM_FIELDS[type]?.[ctx.MAIN_NUMBER[type]]?.label;
      status(r?.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : what ? t('app.feature.added_type', { name: f.name, what }) : t('app.feature.added', { name: f.name }));
      if (first && ST.regen?.mesh && ST.mode === 'model') ST.view.fit();   // the first solid fills the view (0.5 usability pass)
    });
  }

  /** `after(result)` (0.16 MW.1232) runs once the part has rebuilt, instead of the usual line for a feature in error. */
  function setFeature(id, label, fn, after) {
    if (id === KEEP_ID) { ST.keep?.edit(fn); return; }   // 0.15 MW.468: the next piece's sizes: no undo step, nothing placed changes
    commit(label, () => { const f = P.featureById(ST.part, id); if (f) { const lofted = f.type === 'loft' && f.match && sectionKeys(f); fn(f); if (lofted) keepLines(f, lofted);   /* MW.1770 */ if (f.asSaved !== undefined && f.asSaved !== chamferSizes(f)) { delete f.asSaved; f.room = true; } } });   // MW.1712: once its size is edited, a chamfer follows the rule for good
    built().then(() => { const r = ST.regen.results.get(id); if (after) after(r); else if (r?.status === 'error') status(t('app.feature.error', { name: P.featureById(ST.part, id).name, error: r.message })); });
  }

  async function deleteSelected() {
    if (ST.mode === 'sketch') { editor.deleteSelection(); return; }
    if (ST.sel?.kind !== 'feature') { status(t('app.feature.select_to_delete')); return; }
    const f = P.featureById(ST.part, ST.sel.id);
    if (!f) return;
    if (f.linked && !f.linkGone) { status(ST.bodyLinks.readOnly(f), true); return; }   // 0.16: the link is deleted whole (its row in the history)
    const deps = new Set();
    const walk = (id) => { for (const g of P.dependents(ST.part, id)) if (!deps.has(g.id)) { deps.add(g.id); walk(g.id); } };
    walk(f.id);
    if (deps.size) {
      const names = [...deps].map((id) => P.featureById(ST.part, id).name).join(', ');
      const ch = await ask({ title: t('app.feature.delete_title', { name: f.name }), text: t('app.feature.delete_deps', { n: deps.size, names, name: f.name }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['delete', t('app.btn.delete_all'), 'pc-btn btn-plot btn-danger btn-xs-cc is-primary']] });
      if (ch !== 'delete') return;
    }
    const names = commit(t('app.undo.delete'), () => P.deleteFeatures(ST.part, [f.id], true));
    ST.sel = null;
    renderAll();
    status(t('app.feature.deleted', { names: names.join(', ') }));
  }

  function moveSelected(delta) {
    if (ST.sel?.kind !== 'feature') return;
    const i = P.indexOf(ST.part, ST.sel.id);
    const can = P.canMove(ST.part, ST.sel.id, i + delta);
    if (!can.ok) { status(can.reason); return; }
    commit(t('app.undo.reorder'), () => P.moveFeature(ST.part, ST.sel.id, i + delta));
    status(t(delta < 0 ? 'app.feature.moved_up' : 'app.feature.moved_down', { name: P.featureById(ST.part, ST.sel.id).name }));
    setTimeout(() => ui.tree.querySelector(`[data-id="${ST.sel.id}"]`)?.focus(), 0);
  }

  function rollTo(n) { commit(t('app.undo.roll_back'), () => { ST.part.rollback = n >= ST.part.features.length ? null : n; }); }

  return { newFeature, setFeature, deleteSelected, moveSelected, rollTo };
}
