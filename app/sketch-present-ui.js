/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-present-ui.js — 0.16 MW.1594: two ways to look at the open sketch. Both are view state for this page only: nothing
 * goes into the part file, and both end when the sketch closes.
 *
 *   Preview (Shift+W)       the bars and panels are not drawn; drawing goes on as before. Esc leaves it once no tool is
 *                           running and nothing is picked (input-ui.js asks escape()).
 *   Presentation (Shift+P)  only the lines and fills (sketch-present.js), full screen where the browser allows it. Look only:
 *                           pan, zoom and fit. Every other pointer, key, click and clipboard event is stopped here.
 *
 *   mountSketchModes({ root, stage, ST, editor, status, updateTools }) → { togglePreview, togglePresent, key, escape, sync }
 */
import { has, t } from './i18n.js';

const tr = (key, english) => (has(key) ? t(key) : english);   // English until the keys are in lang/en.json
const LOCKED = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'keydown', 'keyup', 'keypress', 'paste', 'cut', 'copy', 'drop', 'dragover'];
const BROWSER_KEYS = /^(F5|F11|F12|Tab)$/;

export function mountSketchModes({ root, stage, ST, editor, status, updateTools }) {
  let preview = false, present = null;   // present: what to come back to
  const leaveBtn = document.createElement('button');
  leaveBtn.type = 'button';
  leaveBtn.className = 'pc-btn btn-line btn-xs-cc pc-skview-exit';
  leaveBtn.dataset.skviewExit = '';
  leaveBtn.hidden = true;
  stage.append(leaveBtn);
  leaveBtn.addEventListener('click', () => { if (present) leavePresent(); else setPreview(false); focus(); });

  const focus = () => { editor.canvas.tabIndex = -1; editor.canvas.focus({ preventScroll: true }); };
  const canvasOnly = () => ST.mode === 'sketch';

  function paint() {
    root.classList.toggle('is-skpreview', preview && !present);
    root.classList.toggle('is-skpresent', !!present);
    leaveBtn.hidden = !preview && !present;
    const words = present ? tr('mw1594.present.leave', 'Leave presentation (Esc)') : tr('mw1594.preview.leave', 'Leave preview (Shift+W)');
    if (leaveBtn.textContent !== words) leaveBtn.textContent = words;
    for (const b of root.querySelectorAll('[data-cmd="view-sketch-preview"]')) b.setAttribute('aria-checked', String(preview));
    for (const b of root.querySelectorAll('[data-cmd="view-sketch-present"]')) b.setAttribute('aria-checked', String(!!present));
  }

  function setPreview(on) {
    if (on && !canvasOnly()) { status(tr('mw1594.needs_sketch', 'Open a sketch first: Preview and Presentation show the open sketch.')); return; }
    if (preview === on) return;
    preview = on;
    paint();
    editor.draw();
    status(on ? tr('mw1594.preview.on', 'Preview: the bars are hidden and you keep drawing. Shift+W brings them back.') : tr('mw1594.preview.off', 'Preview is off.'));
  }

  // ---- Presentation -------------------------------------------------------------------------------------------------
  const fingers = new Map();
  let last = null;   // the drag or pinch of the last pointer move: { d, m }

  const spot = () => { const p = [...fingers.values()]; return p.length > 1 ? { d: Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]), m: [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] } : p.length ? { d: 0, m: p[0] } : null; };

  function pan(dx, dy) {
    if (editor.map) { editor.host.keptPan(dx, dy); return; }
    const v = editor.view;
    editor.setView({ s: v.s, cx: v.cx - dx / v.s, cy: v.cy + dy / v.s });
  }

  function pointer(e) {
    if (e.type === 'pointerdown') {
      editor.canvas.setPointerCapture?.(e.pointerId);
      fingers.set(e.pointerId, editor.local(e));
      last = spot();
    } else if (e.type === 'pointermove') {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, editor.local(e));
      const now = spot();
      editor.syncMap();
      if (last) {
        pan(now.m[0] - last.m[0], now.m[1] - last.m[1]);
        if (now.d && last.d) editor.zoomAt(now.m[0], now.m[1], now.d / last.d);
      }
      last = now;
    } else if (e.type === 'pointerup' || e.type === 'pointercancel') {
      fingers.delete(e.pointerId);
      last = spot();
    } else if (e.type === 'dblclick') editor.fit();
  }

  function keyboard(e) {
    if (e.type !== 'keydown') return false;
    if (e.key === 'Escape' || (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'p')) { leavePresent(); focus(); return true; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'f') editor.fit();
    return false;
  }

  function lock(e) {
    const at = e.target;
    if (at === leaveBtn && !(e.type.startsWith('key') && e.key === 'Escape')) return;
    if (at?.closest?.('dialog[open]') && !((e.ctrlKey || e.metaKey) && e.key?.toLowerCase() === 'k')) return;   // a message asked for while looking
    if (e.type.startsWith('key')) {
      // the browser's own keys stay the browser's (reload, its full screen, Tab to the Leave button, close the tab)
      if (BROWSER_KEYS.test(e.key) || ((e.ctrlKey || e.metaKey) && /^[rwt+\-=0]$/i.test(e.key))) { e.stopImmediatePropagation(); return; }
      e.preventDefault();
      e.stopImmediatePropagation();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') for (const d of document.querySelectorAll('dialog[open]')) d.close();
      keyboard(e);
      return;
    }
    e.stopImmediatePropagation();
    if (e.type === 'pointerdown' || e.type === 'contextmenu' || e.type === 'mousedown' || e.type === 'drop' || e.type === 'dragover' || e.type === 'paste' || e.type === 'cut') e.preventDefault();
    if (at === editor.canvas) pointer(e);
  }

  /** Esc while the browser itself is in full screen never reaches the page: leaving full screen leaves Presentation. */
  function screenChanged() {
    if (!present) return;
    if (document.fullscreenElement) present.sawFull = true;
    else if (present.sawFull && !present.hadFull) leavePresent();
  }

  function enterPresent() {
    if (!canvasOnly()) { status(tr('mw1594.needs_sketch', 'Open a sketch first: Preview and Presentation show the open sketch.')); return; }
    if (present) return;
    editor.syncMap();
    present = {
      kept: !!editor.map,
      view: editor.map ? ST.view.saveCam() : { ...editor.view },
      screen: window.ccShellScreen?.mode() || 'normal',
      hadFull: !!document.fullscreenElement, sawFull: false,
    };
    editor.cancelLongPress();
    editor.longPress = null; editor.pointers.clear(); editor.pinch = null; editor.pan = null;
    fingers.clear(); last = null;
    editor.present = true;
    for (const type of LOCKED) window.addEventListener(type, lock, true);
    document.addEventListener('fullscreenchange', screenChanged);
    paint();
    window.ccShellScreen?.goTo('full');   // where the browser refuses, the page area is what is filled
    focus();
    editor.draw();
  }

  function leavePresent() {
    const was = present;
    if (!was) return;
    present = null;
    editor.present = false;
    fingers.clear(); last = null;
    for (const type of LOCKED) window.removeEventListener(type, lock, true);
    document.removeEventListener('fullscreenchange', screenChanged);
    paint();
    const screen = window.ccShellScreen;
    if (screen) {
      const back = () => { if (screen.mode() !== was.screen) screen.goTo(was.screen); };
      if (!was.hadFull && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().then(back, back);
      else back();
    }
    if (ST.mode === 'sketch') {
      if (was.kept) ST.view.restoreCam(was.view);
      else editor.setView(was.view);
      editor.mapSig = '';
      editor.draw();
    }
  }

  return {
    togglePreview: () => setPreview(!preview),
    togglePresent: () => (present ? leavePresent() : enterPresent()),
    /** The sketch's keys (input-ui.js). True when the key was one of ours. */
    key(e) {
      if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false;
      const k = e.key.toLowerCase();
      if (k === 'w') { setPreview(!preview); return true; }
      if (k === 'p') { enterPresent(); return true; }
      return false;
    },
    /** Esc nothing else took: leaves Preview. */
    escape() { if (!preview) return false; setPreview(false); return true; },
    /** Called as the tools are brought up to date: the menu entries show with a sketch open, and closing it ends both. */
    sync(inSketch) {
      if (!inSketch) { leavePresent(); preview = false; }
      for (const b of root.querySelectorAll('[data-cmd="view-sketch-preview"], [data-cmd="view-sketch-present"]')) b.hidden = !inSketch;
      paint();
    },
  };
}
