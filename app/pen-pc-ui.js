/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pen-pc-ui.js — the page side of pen-pc.js (0.16 MW.1664): Settings › PartCraft › Pen, the box a pen drags over empty space
 * of the 3D view, and holding the pen still for the right-click menu.
 *   mountPen({ dlg, settings, save(patch), view, canPick(), onBox(rect, add), surfaces() }) → { sync(), holding() }
 *   holding() is true while a pen press is being watched: the app's own held-click list stays shut
 */
import { PEN_SHAKE, HOLD_MIN, HOLD_MAX, holdStill, isPen, penNoTurn } from './pen-pc.js';
import { pw } from './pen-words.js';

const touches = () => navigator.maxTouchPoints || 0;
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.append(...kids);
  return e;
};

function mountSettings(dlg, settings, save) {
  const after = dlg?.querySelector('[data-pc-move]');
  if (!after) return () => {};
  const never = el('input', { type: 'checkbox', name: 'pcPenNever' }), hold = el('input', { type: 'checkbox', name: 'pcPenHold' });
  const secs = el('input', { type: 'number', class: 'field-cc', id: 'pcPenHoldSecs', name: 'pcPenHoldSecs', min: HOLD_MIN / 1000, max: HOLD_MAX / 1000, step: '0.1', inputmode: 'decimal', style: 'width:6rem' });
  const shake = el('select', { class: 'select-cc', id: 'pcPenShake', name: 'pcPenShake' }, ...PEN_SHAKE.map((v) => el('option', { value: v }, pw('pen.shake.' + v))));
  const hint = (text) => el('p', { class: 'shell-hint-text' }, text);
  const buttons = mountButtons(dlg);
  const box = el('fieldset', { class: 'shell-set', 'data-sec-group': 'view', 'data-pc-pen': '' },
    el('legend', {}, pw('pen.group')),
    el('label', { class: 'shell-check' }, never, ' ' + pw('pen.never')), hint(pw('pen.never.hint')), ...buttons.nodes,
    el('label', { class: 'shell-check' }, hold, ' ' + pw('pen.hold')),
    el('div', { class: 'shell-row' }, el('label', { for: 'pcPenHoldSecs' }, pw('pen.after')), secs, el('span', {}, pw('pen.seconds'))),
    el('div', { class: 'shell-row' }, el('label', { for: 'pcPenShake' }, pw('pen.shake')), shake), hint(pw('pen.shake.hint')));
  after.after(box);
  box.addEventListener('change', (e) => {
    if (e.target === never) save({ penTurn: never.checked ? 'never' : 'as-mouse' });
    else if (e.target === hold) save({ penHold: hold.checked });
    else if (e.target === secs) { const s = Number(secs.value); if (secs.value !== '' && Number.isFinite(s)) save({ penHoldMs: Math.round(Math.min(HOLD_MAX, Math.max(HOLD_MIN, s * 1000))) }); else sync(); }
    else if (e.target === shake) save({ penShake: shake.value });
  });
  function sync() {
    never.checked = penNoTurn(settings, touches());
    hold.checked = !!settings.penHold;
    secs.value = String(settings.penHoldMs / 1000);
    secs.disabled = !settings.penHold;
    shake.value = settings.penShake;
    buttons.sync();
  }
  sync();
  return sync;
}

/** MW.1707: what the pen's three buttons do, in words, and the way to the one place they are chosen (Input devices). */
function buttonWords(action) {
  if (action === 'off') return pw('pen.buttons.off');
  if (action === 'view:fit') return pw('pen.buttons.fit');
  if (typeof action !== 'string' || !action.startsWith('cmd:')) return pw('pen.buttons.app');
  const id = action.slice(4), item = window.ccInput?.paletteItems?.().find((x) => x.id === 'input:' + id);
  return item?.label || id;
}
function mountButtons(dlg) {
  const line = el('p', { class: 'shell-hint-text', 'data-pc-pen-buttons': '' });
  const go = el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-pc-pen-choose': '' }, pw('pen.buttons.choose'));
  const box = el('div', { class: 'shell-btns', 'data-pc-pen-choices': '' }, go);
  go.addEventListener('click', () => window.ccShellDevices?.showCard?.('pen'));
  let wired = false;
  const sync = () => {
    const D = window.ccShellDevices;
    line.hidden = box.hidden = !D?.showCard;
    if (!D) return;
    if (!wired) { wired = true; D.on(() => { if (dlg.open) sync(); }); }
    const p = D.prefs().pen;
    line.textContent = pw('pen.buttons', { side: buttonWords(p.side), second: buttonWords(p.barrel2), eraser: buttonWords(p.eraser) });
  };
  window.addEventListener('cc-devices-ready', sync);
  new MutationObserver(() => { if (dlg.open) sync(); }).observe(dlg, { attributes: true, attributeFilter: ['open'] });
  return { nodes: [line, box], sync };
}

/** A pen drag over empty space of the 3D view draws a box; on release the faces wholly inside it are picked. */
function mountBox(view, settings, canPick, onBox) {
  const cv = view?.canvas;
  if (!cv) return;
  let at = null, mark = null;
  const drop = () => { at = null; mark?.remove(); mark = null; };
  const rectOf = (e) => ({ x0: Math.min(at.x, e.clientX), y0: Math.min(at.y, e.clientY), x1: Math.max(at.x, e.clientX), y1: Math.max(at.y, e.clientY) });
  cv.addEventListener('pointerdown', (e) => {
    drop();
    if (!isPen(e) || e.button !== 0 || !penNoTurn(settings, touches()) || view.sketchFrame || !view.controls.enabled || !canPick()) return;
    if (view.pickAt(e.clientX, e.clientY, { planes: false })) return;   // on a face, edge or point it picks or drags as a mouse does
    at = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!at || e.pointerId !== at.id) return;
    if (!view.controls.enabled || !(e.buttons & 1)) return drop();   // a handle took the drag, or the pen lifted elsewhere
    if (!mark) {
      if (Math.hypot(e.clientX - at.x, e.clientY - at.y) <= 4) return;
      mark = el('div', { 'data-pc-penbox': '', 'aria-hidden': 'true', style: 'position:fixed;pointer-events:none;z-index:5;border:1px dashed var(--layer-blue,#2f6fd6);background:color-mix(in srgb,var(--layer-blue,#2f6fd6) 12%,transparent)' });
      document.body.append(mark);
    }
    const r = rectOf(e);
    Object.assign(mark.style, { left: r.x0 + 'px', top: r.y0 + 'px', width: (r.x1 - r.x0) + 'px', height: (r.y1 - r.y0) + 'px' });
  });
  cv.addEventListener('pointerup', (e) => {
    if (!at || e.pointerId !== at.id) return;
    const r = mark && rectOf(e), add = e.shiftKey || e.ctrlKey || e.metaKey;
    drop();
    if (r) onBox(r, add);
  });
  cv.addEventListener('pointercancel', drop);
}

/** Holding the pen still: the press is dropped and the events a right-click sends are sent at that point. */
function mountHold(settings, surfaces) {
  const ours = new WeakSet();   // the events sent here
  let watch = null, fired = null, eatClicks = 0;
  const stopAll = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };

  function clear() {
    if (!watch) return;
    clearTimeout(watch.timer); watch.ring?.remove(); watch = null;
  }
  function ringAt(x, y, ms) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'), c = document.createElementNS(NS, 'circle');
    svg.setAttribute('viewBox', '0 0 44 44'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('data-pc-penring', '');
    svg.style.cssText = `position:fixed;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;pointer-events:none;z-index:2000;transform:rotate(-90deg)`;
    for (const [k, v] of Object.entries({ cx: 22, cy: 22, r: 18, fill: 'none', 'stroke-width': 3, 'stroke-dasharray': 113.1, 'stroke-dashoffset': 113.1 })) c.setAttribute(k, String(v));
    c.style.stroke = 'var(--layer-blue,#2f6fd6)';
    svg.append(c);
    document.body.append(svg);
    c.animate?.([{ strokeDashoffset: 113.1 }, { strokeDashoffset: 0 }], { duration: ms, fill: 'forwards' });
    return svg;
  }
  function send(target, Type, type, init) {
    const ev = new Type(type, { bubbles: true, cancelable: true, composed: true, view: window, ...init });
    ours.add(ev);
    ev.ccMade = true;   // MW.1707: the shell must not take this for a press of the pen's side button (app-phone.js, app-pen.js)
    target.dispatchEvent(ev);
  }
  function fire() {
    const w = watch;
    if (!w) return;
    if (!w.hold.check(performance.now())) { w.timer = setTimeout(fire, 15); return; }
    clear();
    // the press itself may have redrawn what was under it (a drawing sheet does): then what is there now
    if (!w.target.isConnected) w.target = document.elementFromPoint(w.x, w.y);
    if (!w.target) return;
    fired = { id: w.id };
    const at = { clientX: w.x, clientY: w.y, screenX: w.sx, screenY: w.sy };
    const p = { ...at, pointerId: w.id, pointerType: 'pen', isPrimary: true };
    send(w.target, PointerEvent, 'pointercancel', { ...p, button: -1, buttons: 0 });   // the press in progress is dropped
    send(w.target, PointerEvent, 'pointerdown', { ...p, button: 2, buttons: 2 });
    send(w.target, MouseEvent, 'contextmenu', { ...at, button: 2, buttons: 2 });
    send(w.target, PointerEvent, 'pointerup', { ...p, button: 2, buttons: 0 });
    try { navigator.vibrate?.(12); } catch { /* not allowed */ }
  }

  const on = (type, fn) => window.addEventListener(type, (e) => { if (!ours.has(e)) fn(e); }, { capture: true });
  on('pointerdown', (e) => {
    if (fired && e.pointerId === fired.id) fired = null;   // the lift was missed
    if (watch && e.pointerId !== watch.id) { watch.hold.second(); clear(); return; }
    clear();
    if (!settings.penHold || !isPen(e) || e.button !== 0 || !(e.target instanceof Element)) return;
    if (!surfaces().some((s) => s && s.contains(e.target))) return;
    const ms = settings.penHoldMs, hold = holdStill({ ms });
    hold.down({ x: e.clientX, y: e.clientY, t: performance.now() });
    watch = { id: e.pointerId, target: e.target, x: e.clientX, y: e.clientY, sx: e.screenX, sy: e.screenY, hold, ring: ringAt(e.clientX, e.clientY, ms), timer: setTimeout(fire, ms) };
  });
  on('pointermove', (e) => {
    if (fired && e.pointerId === fired.id) { if (e.buttons & 1) stopAll(e); else fired = null; return; }
    if (!watch || e.pointerId !== watch.id) return;
    watch.hold.move({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (!watch.hold.active()) clear();
  });
  for (const type of ['pointerup', 'pointercancel']) on(type, (e) => {
    if (fired && e.pointerId === fired.id) { fired = null; eatClicks = performance.now() + 400; stopAll(e); return; }
    if (watch && e.pointerId === watch.id) clear();
  });
  // a browser that opens its own menu for a held pen must not open a second one
  on('contextmenu', (e) => { if (fired || (watch && e.button !== 2)) stopAll(e); });
  for (const type of ['click', 'dblclick']) on(type, (e) => { if (performance.now() < eatClicks) { eatClicks = 0; stopAll(e); } });
  return () => !!watch;
}

export function mountPen({ dlg, settings, save, view, canPick, onBox, surfaces }) {
  const sync = mountSettings(dlg, settings, save);
  mountBox(view, settings, canPick, onBox);
  const holding = mountHold(settings, surfaces);
  return { sync, holding };
}
