/* SPDX-License-Identifier: Apache-2.0 */
/**
 * edit-ui.js: partcraft.js's 6 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountEdit(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import * as C from './clipboard.js';
import * as P from './part.js';
import * as V from './vec.js';
import * as WS from './workspaces.js';
import * as S from './sketch.js';
import { t } from './i18n.js';
import { looseOf } from './sketch-loose.js';   // 0.14 MW.539
import { makeSysClip, leftOutWords } from './sketch-sysclip-ui.js';   // MW.1322: curves to and from 2D drawings

export function mountEdit(ctx) {
  const { ST, ui, editor, status, editingFeature, built, commit, sketchCommit, showMarks, deleteSelected, announcePick, renderProps, renderAll, updateTools, editState, readStoredClip, focusStage } = ctx;

  window.addEventListener('storage', (e) => { if (e.key === C.STORAGE_KEY) { ST.clip = readStoredClip(); updateTools(); } });
  const outside = makeSysClip();   // MW.1322
  function setClip(c) {
    ST.clip = c;
    outside.noteCopy();
    try { localStorage.setItem(C.STORAGE_KEY, JSON.stringify(c)); } catch { /* too big (a STEP inside) or a private window: this tab keeps it */ }
    updateTools();
  }

  /** Where a pasted / duplicated part goes: beside every part (keeping the copy's own turn), or exactly in place. */
  async function pastePlace(c, inPlace) {
    if (inPlace) return [...c.place];
    let build = null;
    const same = (p) => P.toJSON({ ...P.readPart(p), workedSeconds: undefined });   // MW.1760: the time worked is no difference
    const want = same(c.part);
    for (const [pid, p] of Object.entries(ST.asm.parts)) if (ST.asmBuilds.get(pid)?.stats && same(p.part) === want) build = ST.asmBuilds.get(pid);
    if (!build) build = await ctx.buildPart(P.readPart(c.part));
    let minX = 0;
    if (build?.stats) {
      minX = Infinity;
      const b = build.stats.bbox;
      for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) minX = Math.min(minX, V.applyMat(c.place, [x, y, z])[0]);
    }
    return V.matMul(V.translation([ctx.placeBeside() + 20 - minX, 0, 0]), c.place);
  }

  /** 0.14 MW.539: Select free points / Select surplus relations (a sketch only; one rank pass, no second solver). */
  function selectLoose(cmd) {
    if (ST.mode !== 'sketch' || ST.ws !== WS.DESIGN || !editingFeature()) { status(t('app.sketch.loose.need_sketch')); return; }
    const f = editingFeature(), r = looseOf(f.sketch);
    if (r.tooBig) { status(t('app.sketch.loose.too_big')); return; }
    editor.setTool('select');
    if (cmd === 'select-free') {
      editor.sel = new Set(r.free);
      status(r.free.length ? t('app.sketch.loose.free', { n: r.spots, m: r.dof }) : t('app.sketch.loose.defined'));
    } else {
      editor.sel = new Set(r.surplus);
      status(r.surplus.length ? t('app.sketch.loose.surplus', { n: r.redundant.filter((c) => !r.conflicts.includes(c)).length, m: r.conflicts.length }) : t('app.sketch.loose.no_surplus'));
    }
    editor.draw(); renderProps(); updateTools();
  }

  async function editAct(cmd) {
    if (cmd === 'select-free' || cmd === 'select-surplus') return selectLoose(cmd);
    const st = editState()[cmd];
    if (!st.ok) { status(st.why); return; }
    for (const d of ui.tools.querySelectorAll('details[open]')) d.open = false;
    if (ST.ws !== WS.DESIGN) { ctx.wsCall('command', cmd, ctx.host); return; }
    if (ST.mode === 'drawing' || ST.asmDraw?.active) {   // ORS4.13 (a part's sheet) and ORS4.14 (an assembly's)
      ctx.drawingEdit(cmd); updateTools();
      return;
    }
    if (ST.mode === 'sketch') return sketchEdit(cmd);
    if (ST.mode === 'assembly') return asmEdit(cmd);
    return modelEdit(cmd);
  }

  function sketchEdit(cmd) {
    const f = editingFeature();
    const ents = () => [...editor.sel].filter((id) => id !== S.ORIGIN && (f.sketch.entities.some((e) => e.id === id) || f.sketch.texts?.some((x) => x.id === id)));   // 0.13 MW.7: texts too
    if (cmd === 'copy' || cmd === 'cut') {
      const c = C.copySketch(f.sketch, ents());
      setClip(c);
      const written = outside.write(c);   // MW.1322: inside the key or click, so the browser allows it
      const addRefusal = () => written.then((line) => { if (line) status(said + ' ' + line); });
      let said = '';
      const drop = c.dropped ? t('app.clip.will_drop', { n: c.dropped }) : '';
      if (cmd === 'cut') {
        const ids = ents();
        sketchCommit(t('app.undo.cut'), (sk) => S.removeEntities(sk, ids));
        editor.sel.clear(); editor.draw(); updateTools();
        said = t('app.clip.sketch_cut', { what: C.describeClip(c), dropped: drop });
      } else said = t('app.clip.sketch_copied', { what: C.describeClip(c), relations: c.sketch.constraints.length ? t('app.clip.sketch_with_relations', { n: c.sketch.constraints.length }) : '', dropped: drop });
      status(said); addRefusal();
      focusStage();
      return;
    }
    if (cmd === 'paste') { pasteNewest(f.id); return; }
    if (cmd === 'paste-in-place') {
      let made = null;
      sketchCommit(t('app.undo.paste_in_place'), (sk) => { made = C.pasteSketch(sk, ST.clip, [0, 0]); });
      editor.setTool('select');
      editor.sel = new Set(made.ids);
      editor.draw(); renderProps(); updateTools();
      status(t('app.clip.sketch_pasted_in_place', { what: C.describeClip(ST.clip), dropped: ST.clip.dropped ? t('app.clip.sketch_dropped', { n: ST.clip.dropped }) : '' }));
      focusStage();
      return;
    }
    if (cmd === 'duplicate') { editor.startPaste(C.copySketch(f.sketch, ents()), t('app.undo.duplicate')); updateTools(); focusStage(); return; }
    if (cmd === 'delete') { editor.deleteSelection(); return; }
    if (cmd === 'select-all') { editor.setTool('select'); editor.sel = new Set(f.sketch.entities.map((e) => e.id)); editor.draw(); renderProps(); updateTools(); status(t('app.sketch.selected_n', { n: f.sketch.entities.length })); return; }
    if (cmd === 'select-none') { editor.setTool('select'); editor.sel.clear(); editor.draw(); renderProps(); updateTools(); }
  }

  /** MW.1322: Paste in a sketch takes the newer of PartCraft's own copy and what a drawing put on the system clipboard. */
  let reading = false;
  async function pasteNewest(id) {
    if (reading) return;
    reading = true;
    let r;
    try { r = await outside.read(); } finally { reading = false; }
    if (ST.mode !== 'sketch' || editingFeature()?.id !== id) return;   // the sketch was left while the browser asked
    const sys = r.sys, start = (clip, after) => {
      editor.startPaste(clip, t('app.undo.paste'));
      if (after) status(t('ui.sketch.paste.where') + ' ' + after);
      updateTools(); focusStage();
    };
    const trouble = r.refused ? t('app.sysclip.unreachable') : sys?.error ? t(sys.error === 'big' ? 'app.sysclip.too_big' : 'app.sysclip.unreadable') : '';
    if (sys && !sys.error && outside.newer(sys, ST.clip)) {
      const left = leftOutWords(sys.left);
      if (!sys.clip) { status(t('app.sysclip.nothing') + (left ? ' ' + left + '.' : '')); focusStage(); return; }
      start({ ...sys.clip, note: left }, left ? left + '.' : '');
      return;
    }
    if (ST.clip?.kind === 'sketch') { start(ST.clip, trouble); return; }
    const why = ST.clip ? t(ST.clip.kind === 'instance' ? 'app.edit.clip_part_to_asm' : 'app.edit.clip_features_exit_sketch', { what: C.describeClip(ST.clip) }) : t('app.edit.nothing_to_paste_sketch');
    status(why + (trouble ? ' ' + trouble : ''));
    focusStage();
  }

  async function modelEdit(cmd) {
    const group = groupIds();   // ORS4.35: several history steps picked with Shift / Ctrl+click
    if (cmd === 'delete') return deleteSelected();
    if (cmd === 'copy' && ST.sel?.kind === 'imported') return ctx.imported.copy();   // a sketch of the imported history
    if (cmd === 'select-none') { ST.pick = null; ST.sel = null; ST.multi = []; ST.pendingSketch = false; showMarks(); ST.view.setHighlight(null); ST.view.setPlaneState(null, null); renderAll(); announcePick(); return; }
    if (cmd === 'paste' || cmd === 'paste-in-place') {
      let out = null;
      try { out = commit(cmd === 'paste' ? t('app.undo.paste') : t('app.undo.paste_in_place'), () => C.pasteFeatures(ST.part, ST.clip)); } catch (err) { status(t('app.clip.paste_failed', { error: err.message })); return; }
      selectPasted(out);
      renderAll();
      await built();
      const names = out.features.map((g) => g.name).join(t('app.edge.and_sep'));
      status((ST.clip.from && ST.clip.from !== ST.part.name ? t('app.clip.features_pasted_from', { names, from: ST.clip.from }) : t('app.clip.features_pasted', { names })) + (out.note ? ' ' + out.note : '') + ' ' + pasteEnd(out), true);
      return;
    }
    let c;
    try { c = group.length > 1 ? C.copyFeatures(ST.part, group) : C.copyFeature(ST.part, ST.sel.id); } catch (err) { status(err.message); return; }
    if (cmd === 'copy') { setClip(c); status(t('app.clip.feature_copied', { what: C.describeClip(c) })); return; }
    if (cmd === 'cut') { setClip(c); if (group.length > 1) await ctx.deleteSteps(group); else await deleteSelected(); return; }
    if (cmd === 'duplicate') {
      const out = commit(t('app.undo.duplicate'), () => C.pasteFeatures(ST.part, c));
      selectPasted(out);
      renderAll();
      await built();
      status(t('app.clip.feature_duplicated', { names: out.features.map((g) => g.name).join(t('app.edge.and_sep')) }) + (out.note ? ' ' + out.note : '') + (out.waiting.length ? ' ' + pasteEnd(out) : ''), true);
    }
  }

  /** The history steps picked together, when the selection is still that group; else []. */
  function groupIds() {
    const ids = ST.hsel || [];
    return ids.length > 1 && ST.sel?.kind === 'feature' && ids.includes(ST.sel.id) ? [...ids] : [];
  }
  /** After a paste: the first step that waits for edges or faces is selected (its panel has Pick), else the last one; a pasted group stays picked together. */
  function selectPasted(out) {
    ST.sel = { kind: 'feature', id: (out.waiting[0] || out.features[out.features.length - 1]).id };
    ST.hsel = out.features.length > 2 ? out.features.map((g) => g.id) : [];
    ST.pick = null; ST.multi = [];
  }
  /** The end of a paste message: what waits for edges or faces, else the first error, else where to change it. */
  function pasteEnd(out) {
    const by = (type) => out.waiting.filter((g) => (type === 'faces') === (g.type === 'shell')).map((g) => g.name);
    const said = ['edges', 'faces'].map((k) => (by(k).length ? t('app.clip.waiting_' + k, { names: by(k).join(t('app.edge.and_sep')) }) : '')).filter(Boolean);
    const waits = new Set(out.waiting.map((g) => g.id));
    const bad = out.features.filter((g) => !waits.has(g.id)).map((g) => ST.regen.results.get(g.id)).find((r) => r?.status === 'error');
    if (bad) said.push(bad.message);
    return said.length ? said.join(' ') : t('app.clip.change_on_right');
  }

  async function asmEdit(cmd) {
    if (cmd === 'delete') return ctx.asmDelete();
    if (cmd === 'select-none') { ST.asmSel = null; ST.jointPick = null; renderAll(); ctx.highlightAsm(); return; }
    if (cmd === 'copy' || cmd === 'cut') {
      const c = C.copyInstance(ST.asm, ST.asmSel.id);
      setClip(c);
      if (cmd === 'cut') { await ctx.asmDelete(); return; }
      status(t('app.clip.part_copied', { name: ctx.instById(ST.asmSel.id).name }));
      return;
    }
    const inPlace = cmd === 'paste-in-place';
    const c = cmd === 'duplicate' ? C.copyInstance(ST.asm, ST.asmSel.id) : ST.clip;
    let place;
    try { place = await pastePlace(c, inPlace); } catch (err) { status(t('app.clip.paste_failed', { error: err.message })); return; }
    if (ST.mode !== 'assembly' || !ST.asm) return;
    let inst;
    try { inst = ctx.commitAsm({ duplicate: () => t('app.undo.duplicate'), paste: () => t('app.undo.paste'), 'paste-in-place': () => t('app.undo.paste_in_place') }[cmd](), () => C.pasteInstance(ST.asm, c, place)); } catch (err) { status(t('app.clip.paste_failed', { error: err.message })); return; }
    ST.asmSel = { kind: 'inst', id: inst.id };
    renderAll(); ctx.highlightAsm();
    status(t(inPlace ? (cmd === 'duplicate' ? 'app.clip.part_duplicated_in_place' : 'app.clip.part_pasted_in_place') : (cmd === 'duplicate' ? 'app.clip.part_duplicated' : 'app.clip.part_pasted'), { name: inst.name }));
  }

  return { editAct, modelEdit, setClip };
}
