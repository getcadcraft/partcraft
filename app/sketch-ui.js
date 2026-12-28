/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-ui.js: partcraft.js's 8 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountSketch(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { polylines3d } from './path-runs.js';   // MW.1571
import * as BLK from './sketch-block.js';   // 0.15 MW.713
import * as P from './part.js';
import { t } from './i18n.js';
import { planeFrame } from './kernel.js';
import * as V from './vec.js';
import * as S from './sketch.js';
import * as TX from './sketch-text.js';
import { planeFacing } from './sketch-facing.js';   // MW.1351

import { roundRef, roundWords, roundView, roundPolyline, arcSteps } from './sketch-round-ui.js';   // MW.1526

export function mountSketch(ctx) {
  const { named, ST, ui, editor, tokens, status, currentFrame, rebuild, commit, endPick, renderAll, updateTools, focusStage, notInDesign } = ctx;
  let hidden = null;   // MW.1526: was the part shown, while a sketch on a round face hides it

  // ---------------------------------------------------------------- sketch mode
  function startSketch(how) {
    if ((!ST.M && !ST.useExact) || notInDesign()) return;
    ST.pendingReplane = null;
    if (how === 'replane') { replaneSketch(); return; }   // 0.13 ORS4.23
    if (how === 'replace') { replaceSketch(); return; }
    if (ST.mode === 'sketch' || ST.mode === 'drawing') return;
    if (ST.mode === 'pick') endPick();
    if (ST.sel?.kind === 'feature') {
      const f = P.featureById(ST.part, ST.sel.id);
      if (f?.type === 'sketch') { editSketch(f.id); return; }
      if (f?.type === 'plane' && ST.regen?.refGeom?.get(f.id)) { startSketchOn({ kind: 'ref', feature: f.id }); return; }
    }
    if (ST.pick?.kind === 'face') {
      if (!ST.pick.flat) {
        const round = named() ? roundRef(ST.pick) : null;   // MW.1526: a cylinder or a cone holds a sketch, laid flat
        if (round) startSketchOn(round); else sketchFacingView();   // MW.1351
        return;
      }
      startSketchOn(ST.pick.ref);
      return;
    }
    if (ST.sel?.kind === 'plane') { startSketchOn({ kind: 'base', name: ST.sel.name }); return; }
    ST.pendingSketch = true;
    ctx.syncPlanes();
    status(t('app.sketch.pick_plane'), true);
    updateTools();
  }

  /** MW.1351: a curved face cannot hold a sketch, so it opens on the main plane that faces you, and says which. */
  function sketchFacingView() {
    if (notInDesign()) return;
    const s = ST.view.camState();
    const name = planeFacing(s.eye.map((v, k) => v - s.target[k]));
    startSketchOn({ kind: 'base', name });
    if (ST.mode === 'sketch') status(t('app.sketch.curved_on_plane', { plane: V.PLANE_NAMES[name] }), true);
  }

  /** 0.13 ORS4.23: put an existing sketch on another plane or flat face. Its drawing keeps its own x, y; the features made
   *  from it follow it. The next plane or face picked is the new one (as for a new sketch); Esc stops. */
  function replaneSketch() {
    if (ST.mode === 'drawing') return;
    const id = ST.mode === 'sketch' ? ST.editing : ST.sel?.kind === 'feature' && P.featureById(ST.part, ST.sel.id)?.type === 'sketch' ? ST.sel.id : null;
    if (!id) { status(t('app.sketch.replane_pick_sketch')); return; }
    if (ST.mode === 'sketch') exitSketch();
    if (ST.mode === 'pick') endPick();
    ST.sel = { kind: 'feature', id };
    ST.pendingReplane = id;
    ST.pendingSketch = true;
    ctx.syncPlanes();
    status(t('app.sketch.replane_where', { name: P.featureById(ST.part, id).name }), true);
    updateTools();
  }

  /** The feature a plane or face reference leans on (null for a base plane or a fixed one). */
  const leansOn = (plane) => (plane && (plane.kind === 'ref' || plane.kind === 'face') ? plane.feature : plane?.feature ?? null);

  function replaneTo(id, plane) {
    ST.pendingSketch = false; ST.pendingReplane = null;
    const f = P.featureById(ST.part, id);
    if (!f) return;
    const at = P.indexOf(ST.part, id);
    const leans = new Set([leansOn(plane), ...P.dependsOn({ type: 'sketch', plane })].filter(Boolean));
    if ([...leans].some((on) => on === id || P.indexOf(ST.part, on) > at)) { status(t('app.sketch.replane_later', { name: f.name })); ctx.syncPlanes(); updateTools(); return; }
    const before = JSON.stringify(f.plane);
    if (JSON.stringify(plane) === before) { status(t('app.sketch.replane_same')); ctx.syncPlanes(); updateTools(); return; }
    if (ST.regen && !planeFrame(plane, ST.regen, ST.part)) { status(t('app.sketch.replane_failed', { name: f.name })); ctx.syncPlanes(); updateTools(); return; }
    commit(t('app.undo.replane'), () => { f.plane = JSON.parse(JSON.stringify(plane)); });
    ST.sel = { kind: 'feature', id };
    renderAll();
    status(t('app.sketch.replane_done', { name: f.name, plane: planeLabel(f.plane) }));
  }

  /** 0.13 ORS4.23: the features made from the open (or selected) sketch use another sketch instead. Only a sketch that comes
   *  before every one of them can take its place; the old sketch stays in the tree, unused, for you to delete or keep. */
  async function replaceSketch() {
    const id = ST.mode === 'sketch' ? ST.editing : ST.sel?.kind === 'feature' && P.featureById(ST.part, ST.sel.id)?.type === 'sketch' ? ST.sel.id : null;
    if (!id) { status(t('app.sketch.replace_pick_sketch')); return; }
    const old = P.featureById(ST.part, id);
    const users = ST.part.features.filter((f) => f.sketch === id);
    if (!users.length) { status(t('app.sketch.replace_unused', { name: old.name })); return; }
    const first = Math.min(...users.map((f) => P.indexOf(ST.part, f.id)));
    const can = ST.part.features.filter((f, i) => f.type === 'sketch' && f.id !== id && i < first).slice(-8);
    if (!can.length) { status(t('app.sketch.replace_none', { name: old.name })); return; }
    const pick = await ctx.ask({ title: t('app.sketch.replace_title', { name: old.name }), text: t('app.sketch.replace_text', { n: users.length, names: users.map((f) => f.name).join(', ') }),
      buttons: [...can.map((f) => ['s:' + f.id, f.name, 'pc-btn btn-line btn-xs-cc']), ['cancel', t('app.sketch.replace_cancel'), 'pc-btn btn-line btn-xs-cc']] });
    if (!pick || !pick.startsWith('s:')) return;
    const to = pick.slice(2), neu = P.featureById(ST.part, to);
    if (!neu) return;
    if (ST.mode === 'sketch') exitSketch();
    commit(t('app.undo.replace_sketch'), () => { for (const f of users) f.sketch = to; });
    const failing = users.filter((f) => ST.regen?.results.get(f.id)?.status === 'error').length;
    ST.sel = { kind: 'feature', id: users[0].id };
    renderAll();
    status(t(failing ? 'app.sketch.replace_done_failing' : 'app.sketch.replace_done', { n: users.length, name: neu.name, old: old.name, failing }));
  }

  function startSketchOn(plane) {
    if (ST.pendingSketch && ST.pendingReplane) { replaneTo(ST.pendingReplane, plane); return; }   // 0.13 ORS4.23
    ST.pendingSketch = false;
    const f = commit(t('app.undo.new_sketch'), () => P.addFeature(ST.part, 'sketch', { plane }));
    editSketch(f.id, true);
  }

  function editSketch(id, fresh = false) {
    const f = P.featureById(ST.part, id);
    if (!f || f.type !== 'sketch' || notInDesign()) return;
    if (f.linked) { status(ST.bodyLinks.readOnly(f), true); return; }   // 0.16: linked from another part file
    if (ST.regen?.results.get(id)?.status === 'skipped' || (ST.regen && !ST.regen.frames.get(id) && !planeFrame(f.plane, ST.regen, ST.part))) {
      status(t('app.sketch.cannot_open', { reason: ST.regen.results.get(id)?.message || t('app.sketch.plane_gone') }));
      return;
    }
    ST.section?.stop();   // a sketch is drawn on its plane: no cut
    ST.mode = 'sketch';
    ST.editing = id;
    ST.sel = { kind: 'feature', id };
    ST.pick = null; ST.view.setHighlight(null); ST.view.setHover(null);
    rebuild();
    const frame = currentFrame();
    if (!frame) { exitSketch(); status(t('app.sketch.no_plane')); return; }
    ui.sk.hidden = false;
    editor.active = true;
    editor.sel.clear();
    ST.view.setPlanesVisible(false);
    // start at the model's scale, centred on the model (or fitted to the sketch)
    const r = ui.sk.getBoundingClientRect();
    const size = ST.regen?.stats ? Math.max(...ST.regen.stats.bbox.max.map((v, i) => v - ST.regen.stats.bbox.min[i])) : 100;
    const c = ST.regen?.stats ? V.toPlane(frame, ST.regen.stats.bbox.min.map((v, i) => (v + ST.regen.stats.bbox.max[i]) / 2)) : [0, 0];
    editor.view = { cx: c[0], cy: c[1], s: Math.max(0.01, Math.min(r.width, r.height) / (size * 1.6 || 160)) };
    const keep = ST.skKeep.opening() && !frame.round;   // MW.1429: the view may stay as it is
    // MW.1526: a sketch on a round face is drawn on the face laid flat: the solid would only get in the way
    if (frame.round) { editor.view = roundView(frame.round, r.width, r.height); hidden = ST.view.partVisible; ST.view.setPartVisible(false); }
    if (keep) editor.map = null;
    else {
      if (!fresh && !frame.round && S.bounds(f.sketch)) editor.fit();
      ST.view.setSketch(frame, editor.view);
    }
    editor.setTool(fresh ? 'line' : 'select');
    ui.skBar.hidden = false;
    ui.skName.textContent = t('app.sketch.name_on', { name: f.name, plane: planeLabel(f.plane) });
    ui.hint.hidden = true;
    showSketchState();
    renderAll();
    focusStage();
    status(frame.round ? roundWords(frame.round) : fresh ? t('app.sketch.draw_profile') : t('app.sketch.editing', { name: f.name }), true);
  }

  function exitSketch(opts) {
    if (ST.mode !== 'sketch') return;
    const solved = ST.lastSolve;   // 0.14 MW.233: for the Fully define offer
    ST.blockEdit = null;   // 0.14 MW.334: leaving the sketch drops an unfinished block edit
    editor.hideInput();
    editor.active = false;
    editor.step = null;
    ui.sk.hidden = true;
    editor.draw();
    const id = ST.editing;
    ST.mode = 'model';
    ST.editing = null;
    ST.lastSolve = null;
    const leave = ST.skKeep.closing();   // MW.1429
    ST.view.setSketch(null);
    if (hidden !== null) { ST.view.setPartVisible(hidden); hidden = null; }   // MW.1526
    ui.skBar.hidden = true;
    ui.coords.textContent = '';
    ST.sel = id && P.featureById(ST.part, id) ? { kind: 'feature', id } : null;
    rebuild();
    if (!leave) ST.view.view('iso');
    renderAll();
    status('');
    if (opts?.offer && id) ST.define?.offer(id, solved);   // 0.14 MW.233: only when the person finishes the sketch
  }

  function showSketchState() {
    if (!ST.lastSolve) return;
    const s = ST.lastSolve;
    const word = { empty: () => t('app.sketch.state_empty'), under: () => t('app.sketch.state_under', { n: s.dof }), full: () => t('app.sketch.state_full'), over: () => t('app.sketch.state_over') }[s.status]?.();
    ui.skState.textContent = word;
    ui.skState.className = 'pc-chip is-' + (s.status === 'empty' ? 'under' : s.status);
  }

  function planeLabel(p) {
    if (!p) return '';
    if (p.kind === 'base') return V.PLANE_NAMES[p.name];
    if (p.kind === 'face') { const f = P.featureById(ST.part, p.feature); return t('app.plane.face_of', { name: f ? f.name : t('app.plane.deleted_feature') }); }
    if (p.kind === 'round') { const f = P.featureById(ST.part, p.feature); return t('app.plane.round_face_of', { name: f ? f.name : t('app.plane.deleted_feature') }); }   // MW.1526
    if (p.kind === 'ref') return P.featureById(ST.part, p.feature)?.name || t('app.plane.deleted_plane');
    return t('app.plane.fixed');
  }

  /** World polylines of a sketch (for showing it in the model). */
  function sketchPolylines(f, color, picked = false) {   // picked: drawn in the selection color, a text's own color gives way
    const frame = ST.regen?.frames.get(f.id);
    if (!frame) return [];
    const sk = BLK.withDerived(f.sketch), out = [];   // 0.15 MW.713: block copies are shown in 3D too
    const W = (p) => V.toWorld(frame, p[0], p[1]);
    const wrap = frame.round ? roundPolyline(frame.round) : null;   // MW.1526: on a round face the curves are laid on it
    const line = (flat) => (wrap ? wrap(flat) : flat.map(W));
    const steps = (r) => (wrap ? Math.max(64, arcSteps(r)) : 64);
    for (const e of sk.entities) {
      let pts = null;
      if (e.type === 'line') pts = [S.pointXY(sk, e.p1), S.pointXY(sk, e.p2)];
      else if (e.type === 'circle') { pts = S.tessCircle(S.pointXY(sk, e.c), e.r, steps(e.r)); pts.push(pts[0]); }
      else if (e.type === 'arc') pts = S.tessArc(sk, e, steps(S.arcAngles(sk, e).r));
      else if (S.isBSCurve(e)) { try { pts = S.tessCurve(sk, e, 128); } catch { pts = null; } }   // ORS4.20
      if (pts) out.push({ pts: line(pts), dashed: !!e.construction, color, curve: e.id });
    }
    for (const r of sk.texts || []) for (const loop of TX.textLoops(r)) out.push({ pts: line([...loop, loop[0]]), color: picked ? color : r.color || color });   // 0.13 MW.7; MW.1555: a text's own color
    for (const r of sk.texts || []) for (const l of TX.textStrokeLines(r)) out.push({ pts: line(l), color: picked ? color : r.color || color });   // 0.16 MW.1777
    for (const p of S.loosePoints(sk)) {
      const s = 0.01 * Math.max(10, ST.view.size);
      out.push({ pts: line([[p.x - s, p.y], [p.x + s, p.y]]), color }, { pts: line([[p.x, p.y - s], [p.x, p.y + s]]), color });
    }
    return out;
  }

  /** MW.1571: every curve of a 3D sketch (lines, arcs, circles, splines), so that it can be seen and clicked. */
  const sketch3dLines = (f, color) => polylines3d(ST.regen.results.get(f.id)?.sketch3d || f.sketch3d).map((l) => ({ pts: l.pts, color, dashed: l.construction, curve: l.id }));

  function show3DSketches() {
    // 0.14 MW.162: the open sketch keeps its defined-state colors; its own color is a dot beside its name
    const open = ST.mode === 'sketch' ? P.featureById(ST.part, ST.editing) : null;
    ui.skName.classList.toggle('has-color', !!open?.color);
    if (open?.color) ui.skName.style.setProperty('--pc-sk', open.color); else ui.skName.style.removeProperty('--pc-sk');
    if (ST.mode === 'sketch' || !ST.regen) {
      ST.view.setSketchLines([]);
      // 0.14 MW.360: while Project is the tool, the reference planes, axes and points are drawn so a click can take one
      ST.view.setRefs(ST.mode === 'sketch' && ST.regen && editor.tool === 'project' ? ctx.DUI.refsForView(null, ST.view.size).refs : []);
      return;
    }
    const used = new Set(ST.part.features.flatMap((f) => [f.sketch, f.profile]).filter((v) => typeof v === 'string'));
    const lines = [];
    const T = tokens();
    const iso = ST.isolate?.plan();   // MW.1274: isolated, the sketches and reference shapes picked are drawn (used or hidden too) and no others
    for (const f of ST.part.features) {
      if (f.type !== 'sketch' || (ST.skPlace?.id === f.id ? false : iso ? !iso.sketches.has(f.id) : f.hidden === true) || ST.regen.results.get(f.id)?.status !== 'ok') continue;   // 0.16 MW.1132: a hidden sketch is not drawn
      const selected = ST.sel?.kind === 'feature' && ST.sel.id === f.id;
      if (iso || selected || !used.has(f.id) || ST.skPlace?.id === f.id) lines.push(...sketchPolylines(f, selected ? T.sel : f.color, selected).map((l) => ({ ...l, sketch: f.id, nopick: f.nopick === true })));   // 0.14 MW.162: its own color; selected wins
    }
    // 0.16 MW.1469: 3D sketches as their lines (the one being edited is drawn by its tool)
    for (const f of ST.part.features) {
      if (f.type !== 'sketch3d' || (iso && !iso.sketches.has(f.id)) || ST.regen.results.get(f.id)?.status !== 'ok' || ST.sk3?.editing === f.id) continue;
      const selected = ST.sel?.kind === 'feature' && ST.sel.id === f.id;
      lines.push(...sketch3dLines(f, selected ? T.sel : undefined).map((l) => ({ ...l, sketch: f.id })));
    }
    // reference planes / axes / points and cosmetic threads (design-ui.js)
    const dv = ctx.DUI.refsForView(ST.sel?.kind === 'feature' ? ST.sel.id : null, ST.view.size);
    if (dv.regionSketch) { const sf = P.featureById(ST.part, dv.regionSketch); if (sf) lines.push(...sketchPolylines(sf, T.sel, true)); }
    if (!iso) lines.push(...dv.lines);   // MW.1274: thread lines belong to bodies that may be hidden
    lines.push(...(ctx.imported?.lines(T.sel) || []));   // the selected sketch of an opened file's history
    ST.view.setRefs([...dv.refs.filter((r) => !iso || iso.refs.has(r.id)), ...(ctx.SH?.refsForView() || [])]);   // 0.14 MW.137: a flange waiting for its point
    ST.pathPick?.viewLines(lines, (g) => (g.type === 'sketch' ? sketchPolylines(g, g.color) : sketch3dLines(g)), T.sel);   // MW.1571
    ST.view.setSketchLines(lines);
    ST.notes?.markers();   // MW.1710: a sketch note shows and hides with its sketch
  }

  return { startSketch, startSketchOn, sketchFacingView, editSketch, exitSketch, showSketchState, planeLabel, show3DSketches };
}
