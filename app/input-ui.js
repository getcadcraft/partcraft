/* SPDX-License-Identifier: Apache-2.0 */
/**
 * input-ui.js: partcraft.js's 1 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountInput(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { t } from './i18n.js';
import { active as commaRule } from './decimal-comma.js';   // MW.1746
import * as WS from './workspaces.js';
import * as P from './part.js';
import { createFineTurn, cleanStep } from './fine-turn.js';   // MW.1692

export function mountInput(ctx) {
  const { ST, $, ui, touch, editor, status, showMarks, endPick, startSketch, exitSketch, show3DSketches, deleteSelected, paramsUI, DUI, BUI, SH, renderProps, syncPlanes, renderAll, updateTools, run, undoRedo, editAct, highlightAsm, asmStartJoint, asmDelete, drawingTool, composeShow, leaveDrawing, deleteNote, commitDrawing, savePart, host, wsCall, viewKey, drawingNudge, printDrawing } = ctx;

  // ---------------------------------------------------------------- keys
  // ---------------------------------------------------------------- touch (0.4 S.8)
  // Shown once a finger touches the page, hidden again by a mouse: Add (sticky Shift for sketch selections), Done (finish a
  // line chain, a right-click's job) and Esc (the Esc key, sent to the view in use). A long press does Done / Add for one tap.
  function showTouchBar() {
    const bar = $('[data-touchbar]');
    if (!bar) return;
    bar.hidden = !touch.on;
    if (!touch.on) return;
    const inSk = ST.mode === 'sketch';
    const btn = (k) => bar.querySelector(`[data-touch="${k}"]`);
    btn('add').hidden = !(inSk && editor.tool === 'select');
    if (btn('add').hidden && touch.add) touch.add = false;
    btn('add').setAttribute('aria-pressed', String(touch.add));
    btn('done').hidden = !(inSk && editor.tool !== 'select' && editor.step);
    // 0.14 MW.185: Step turns the view in steps while it is pressed (what Shift does while a mouse turns)
    const step = btn('step');
    if (step) {
      step.hidden = inSk || ST.mode === 'drawing' || !(ST.view?.prefs.turnStep > 0);
      step.setAttribute('aria-pressed', String(!!ST.view?.stepOn));
    }
  }
  document.addEventListener('pointerdown', (e) => {
    const on = e.pointerType === 'touch' ? true : e.pointerType === 'mouse' ? false : touch.on;
    if (on === touch.on) return;
    touch.on = on;
    if (!on) { touch.add = false; if (ST.view) ST.view.stepOn = false; }
    showTouchBar();
    if (on) status(t('touch.long_press'));
  }, true);
  // the editor's step changes on taps that call no updateTools: keep Done in step while a finger is in use
  for (const ev of ['pointerup', 'pointercancel']) ui.sk.addEventListener(ev, () => { if (touch.on) setTimeout(showTouchBar, 0); });
  $('[data-touchbar]')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-touch]');
    if (!b) return;
    const k = b.dataset.touch;
    if (k === 'add') { touch.add = !touch.add; showTouchBar(); return; }
    if (k === 'step') { ST.view.stepOn = !ST.view.stepOn; showTouchBar(); return; }
    if (k === 'done') { if (ST.mode === 'sketch' && editor.step) editor.finishStep(); showTouchBar(); updateTools(); return; }
    if (k === 'esc') {
      const target = ST.mode === 'sketch' ? ui.sk : ST.mode === 'drawing' ? (ui.sheet.querySelector('svg') || ui.sheet) : ui.gl;
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
      setTimeout(showTouchBar, 0);
    }
  });

  // MW.1692: the fine turn: an exact angle whatever the turn speed; a held view (MW.1249) refuses it as it does the mouse
  const fine = createFineTurn({
    step: () => cleanStep(ST.view?.prefs.fineStep),
    turn(dir, deg) {
      const v = ST.view;
      if (!v || ST.mode === 'drawing' || ST.asmDraw?.active || v.sketchFrame || v.turnRefused()) return false;
      v.orbitBy(dir === 'left' ? deg : dir === 'right' ? -deg : 0, dir === 'up' ? deg : dir === 'down' ? -deg : 0);
      return true;
    },
  });
  ST.fineTurn = fine;
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented) return;
    const tgt = e.target;
    const typing = tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.tagName === 'SELECT' || tgt.isContentEditable);
    if (document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const noText = tgt?.type === 'range';   // 0.14 MW.177: a slider has no text to undo
      if (k === 'z' && !e.shiftKey) { if (typing && !noText && tgt !== ui.dimInput) return; e.preventDefault(); undoRedo(true); return; }
      if (k === 'y' || (k === 'z' && e.shiftKey)) { if (typing && !noText && tgt !== ui.dimInput) return; e.preventDefault(); undoRedo(false); return; }
      if (k === 's') { e.preventDefault(); if (ST.ws !== WS.DESIGN && wsCall('command', 'save', host) === true) return; savePart(); return; }
      if (k === 'o') { e.preventDefault(); run('open'); return; }
      if (k === 'p' && !e.shiftKey) { e.preventDefault(); if (!e.repeat) printDrawing(); return; }   // MW.1011: the drawing, never the app page
      const EDIT_KEYS = { c: 'copy', x: 'cut', v: e.shiftKey ? 'paste-in-place' : 'paste', d: 'duplicate', a: 'select-all' };
      if (EDIT_KEYS[k]) {
        if (typing) return;   // text fields keep their own copy and paste
        // text selected on the page (outside the views) is copied by the browser as usual
        const txt = String(window.getSelection?.() || '');
        if ((k === 'c' || k === 'x') && txt.trim() && tgt !== ui.gl && tgt !== ui.sk) return;
        e.preventDefault();
        editAct(EDIT_KEYS[k]);
      }
      return;
    }
    if (typing) return;
    // 0.5 usability pass: with a feature selected, typing a number starts editing its main value (an Extrude's depth, a Hole's
    // diameter …) in the panel; Enter sets it. Digits are no shortcut anywhere else
    if ((/^[0-9.]$/.test(e.key) || (e.key === ',' && commaRule())) && !e.altKey && ST.mode === 'model' && ST.ws === WS.DESIGN && ST.sel?.kind === 'feature') {
      const f = P.featureById(ST.part, ST.sel.id), main = f && ctx.MAIN_NUMBER[f.type];
      const inp = main && ui.props.querySelector(`[data-param-key="${f.id}.${main}"]`);
      if (inp && !inp.disabled) {
        e.preventDefault(); inp.focus(); inp.value = e.key; inp.setSelectionRange(1, 1); status(t('app.feature.type_main', { name: f.name }));
        // FX.252: the box now belongs to the shared property grid, which sets a value on "change". A browser sends no "change" on Enter for a
        // value put there by code (the first digit), so a single typed digit was never set. Enter in this box now says "change" itself.
        if (!inp.ccEnterSets) { inp.ccEnterSets = true; inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); inp.dispatchEvent(new Event('change', { bubbles: true })); } }); }
        return;
      }
    }
    // 0.14 MW.160: Alt+1 … Alt+4 go to the first four saved views (by the key's place, so a Mac's Option+1 works too)
    const saved = e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && /^Digit([1-4])$/.exec(e.code || '');
    if (saved && ST.mode !== 'sketch' && ST.mode !== 'drawing') { e.preventDefault(); run('view-saved-' + saved[1]); return; }
    // MW.1692: Alt+Shift+arrow turns the view a degree; in the 3D view Alt+Up / Alt+Down do too (Alt+Left / Right stay Roll; the feature list keeps its Alt+Up / Down)
    const turnView = ST.mode !== 'drawing' && !ST.asmDraw?.active && (ST.mode !== 'sketch' || !!ST.skKeep?.kept);
    if (turnView && e.altKey && !e.ctrlKey && !e.metaKey && e.key.startsWith('Arrow') && !tgt?.closest?.('.pc-tree')
      && (e.shiftKey || (tgt === ui.gl && (e.key === 'ArrowUp' || e.key === 'ArrowDown')))) { e.preventDefault(); fine.start(e.key.slice(5).toLowerCase(), e); return; }
    // MW.664: Home goes to the home view; Alt+Left / Alt+Right roll the view (preventDefault keeps the browser from going Back)
    const look = !e.ctrlKey && !e.metaKey && !e.shiftKey && ST.mode !== 'sketch' && ST.mode !== 'drawing' && !ST.asmDraw?.active;
    if (look && e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !tgt?.closest?.('.pc-tree')) { e.preventDefault(); run(e.key === 'ArrowLeft' ? 'view-roll-left' : 'view-roll-right'); return; }
    if (look && !e.altKey && e.key === 'Home' && !tgt?.closest?.('[role="menu"], [role="listbox"], [role="tree"], [role="grid"], [role="tablist"], [role="toolbar"], .pc-tree, [data-help-panel]')) { e.preventDefault(); run('view-home'); return; }
    if (tgt && tgt.closest && tgt.closest('.pc-tree') && (e.altKey || e.key.startsWith('Arrow'))) return;
    if (ST.stackup?.active && ST.stackup.keydown(e)) { e.preventDefault(); return; }
    if (ST.motion?.active && ST.motion.keydown(e)) { e.preventDefault(); return; }
    if (ST.asmClear?.active && ST.asmClear.keydown(e)) { e.preventDefault(); return; }
    if (ST.asmNear?.active && ST.asmNear.keydown(e)) { e.preventDefault(); return; }   // 0.16 MW.1196
    if (ST.clashView?.active && ST.clashView.keydown(e)) { e.preventDefault(); return; }   // MW.1266: Isolate, then the chosen overlap
    if (ST.contactStudy?.active && ST.contactStudy.keydown(e)) { e.preventDefault(); return; }
    if (ST.measure?.active && ST.measure.keydown(e)) { e.preventDefault(); return; }
    if (ST.spots?.picking && ST.spots.keydown(e)) { e.preventDefault(); return; }   // 0.14 MW.270
    if (ST.annot?.picking && ST.annot.keydown(e)) { e.preventDefault(); return; }   // 0.14 MW.405
    if (!typing && ST.annot?.selectedKey && ST.mode === 'model' && ST.annot.selectedKey(e)) { e.preventDefault(); return; }   // 0.14 MW.456: P cycles the plane of the selected dimension
    if ((ST.notes?.cmdActive || ST.notes?.state?.box) && ST.notes.keydown(e)) { e.preventDefault(); return; }   // MW.700: a kept note's picture opened from the panel closes on Esc too
    if (ST.section?.active && ST.section.keydown(e)) { e.preventDefault(); return; }
    if (ST.compare?.active && ST.compare.keydown(e)) { e.preventDefault(); return; }   // 0.14 MW.147
    if (ST.draft?.active && ST.draft.keydown(e)) { e.preventDefault(); return; }
    if (ST.mode === 'assembly' && !ST.asmDraw?.active && ST.asmTools?.keydown(e)) { e.preventDefault(); return; }
    if (ST.ws !== WS.DESIGN) {
      if (wsCall('keydown', e, host) === true) { e.preventDefault(); return; }
      if (e.key === 'Delete' || e.key === 'Backspace' || (k === 's' && !e.altKey && !e.shiftKey)) return;   // Design's keys
    }
    if (k === 'm' && !e.altKey && !e.shiftKey && ST.mode === 'model' && ST.ws === WS.DESIGN && !ST.asmDraw?.active && !ST.measure?.active && ST.sel?.kind === 'feature' && P.featureById(ST.part, ST.sel.id)?.type === 'sketch') { e.preventDefault(); if (!ST.skPlace?.active) run('sketch-place'); return; }   // MW.1584: M moves the selected sketch
    if (k === 'm' && !e.altKey && !e.shiftKey && ST.mode !== 'sketch' && ST.mode !== 'drawing' && !ST.asmDraw?.active) { e.preventDefault(); run('view-measure'); return; }
    if (k === 'x' && !e.altKey && !e.shiftKey && ST.mode !== 'sketch' && ST.mode !== 'drawing' && !ST.asmDraw?.active) { e.preventDefault(); run('view-section'); return; }
    if (ST.mode === 'drawing' || ST.asmDraw?.active) {   // ORS4.14: an assembly drawing takes the sheet's keys
      if (viewKey(e)) { e.preventDefault(); return; }   // ORS4.12: the selected view (arrows move it, Delete, Escape)
      if (e.key === 'Escape') { e.preventDefault(); if (ST.drawingState.tool) drawingTool(ST.drawingState.tool); else if (ST.drawingState.sel) { ST.drawingState.sel = null; ST.drawingState.also = []; composeShow(); renderProps(); } else leaveDrawing(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && ST.drawingState.sel) { e.preventDefault(); deleteNote(); return; }
      if (ST.drawingState.sel && !e.shiftKey && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
        ctx.drawingNudge(dx, dy);   // ORS4.11: dimensions too; ORS4.13: every sheet thing, and several at once
        return;
      }
      if (k === 'f' && !e.altKey) { e.preventDefault(); ST.sheetView.fit(); return; }
      return;
    }
    if (ST.mode === 'pick') {
      if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); endPick(); return; }
      if (k === 'f' && !e.altKey) { e.preventDefault(); ST.view.fit(); return; }
      if (tgt === ui.gl && e.key.startsWith('Arrow')) { e.preventDefault(); const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0; if (e.shiftKey) ST.view.panBy(-dx * 0.1, -dy * 0.1); else ST.view.orbitBy(-dx * 15, dy * 15); }
      return;
    }
    if (ST.mode === 'sketch') {
      if (ST.skView?.key(e)) { e.preventDefault(); return; }   // MW.1594: Shift+W Preview, Shift+P Presentation
      if (editor.key(e)) { e.preventDefault(); updateTools(); return; }
      if (ST.skKeep?.kept && e.key.startsWith('Arrow') && (e.target === ui.sk || e.target === ui.gl || e.target === document.body)) {   // MW.1429: the view kept, the arrows turn it (Shift: move)
        e.preventDefault();
        const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
        if (e.shiftKey) ST.view.panBy(-dx * 0.1, -dy * 0.1); else ST.view.orbitBy(-dx * 15, dy * 15);
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); if (ST.skView?.escape()) return; exitSketch({ offer: true }); return; }
      if (k === 'f' && !e.shiftKey) { e.preventDefault(); editor.fit(); }
      return;
    }
    if (ST.mode === 'assembly') {
      if (e.key === 'Escape') { if (ST.jointPick) { const again = ST.jointPick.repick; ST.jointPick = null; highlightAsm(); renderAll(); status(t(again ? 'mw181.pick_left' : 'app.joint.cancelled')); } else if (ST.asmSel) { ST.asmSel = null; renderAll(); highlightAsm(); } else if (ST.view.held) ST.viewHold.release(); return; }
      if (e.key === 'Delete' || (e.key === 'Backspace' && ST.asmSel)) { e.preventDefault(); asmDelete(); return; }
      if (k === 'f' && !e.altKey) { e.preventDefault(); ST.view.fit(); return; }
      if (e.key === 'Enter' && ST.jointPick?.center && ST.center.enter()) { e.preventDefault(); return; }   // 0.14 MW.395: one face is enough
      if (k === 'j') { e.preventDefault(); asmStartJoint(); return; }
    }
    if (e.key === 'Escape') {
      if (BUI.endStep()) return;   // 0.14 MW.175: stepping through bodies puts the display back
      if (ST.handles?.cancel() || ST.rimHandles?.cancel()) return;   // a handle being dragged goes back (0.6 PU.2)
      if (ST.pathPick?.cancel()) return;   // MW.1571
      if (DUI.cancel()) { show3DSketches(); return; }
      if (SH.cancel()) return;
      if (BUI.cancel()) return;
      if (ST.escStop?.()) { e.preventDefault(); return; }   // 0.16 MW.1349: a bare Esc during a long build presses Stop
      if (ST.pendingSketch) { ST.pendingSketch = false; status(''); syncPlanes(); updateTools(); return; }
      if (ST.mode === 'model' && ST.isolate?.off()) return;   // MW.1274: Esc leaves Isolate first
      if (ST.pick || ST.sel || ST.multi.length) { ST.pick = null; ST.sel = null; ST.multi = []; showMarks(); ST.view.setHighlight(null); ST.view.setPlaneState(null, null); renderAll(); }
      else if (ST.view.held) ST.viewHold.release();   // 0.16 MW.1249: Esc lets the view go only when nothing else took it
      return;
    }
    if (e.key === 'Delete' || (e.key === 'Backspace' && ST.sel)) { e.preventDefault(); deleteSelected(); return; }
    if (paramsUI.key(e)) { e.preventDefault(); return; }   // [ ] End: rollback bar back / forward / to the end
    if (k === 'f' && !e.altKey) { e.preventDefault(); ST.view.fit(); return; }
    // 0.14 MW.175: N / Shift+N look at one body at a time; H hides or shows it, only while stepping
    if (k === 'n' && !e.altKey && ST.mode === 'model' && ST.ws === WS.DESIGN) { e.preventDefault(); run(e.shiftKey ? 'view-body-prev' : 'view-body-next'); return; }
    if (k === 'h' && !e.altKey && !e.shiftKey && ST.bodyFocus) { e.preventDefault(); BUI.hideFocus(); return; }
    if (tgt === ui.gl && e.key.startsWith('Arrow')) {
      e.preventDefault();
      const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
      if (e.shiftKey) ST.view.panBy(-dx * 0.1, -dy * 0.1); else ST.view.orbitBy(-dx * 15, dy * 15);
      return;
    }
    if (tgt === ui.gl && (e.key === '+' || e.key === '=' || e.key === '-')) { e.preventDefault(); ST.view.zoomBy(e.key === '-' ? 1 / 1.25 : 1.25); return; }
    if (k === 's' && !e.altKey && !e.shiftKey) { e.preventDefault(); startSketch(); }
  });

  return { showTouchBar };
}
