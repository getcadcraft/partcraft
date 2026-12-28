/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-turn-ui.js — Settings › PartCraft › Moving the view (0.14 MW.185; the fields are in settings.inc, the rules in
 * view-turn.js). partcraft.js keeps the values with its other settings.
 *   mountViewSettings({ dlg, t, settings, view, save(patch), status }) → { sync() }
 */
import { VIEW_DEFAULTS, cleanView, describe } from './view-turn.js';

const BTN = {
  left: 'viewturn.btn.left', middle: 'viewturn.btn.middle', right: 'viewturn.btn.right', wheel: 'viewturn.btn.wheel',
  'shift+middle': 'viewturn.btn.shift_middle', 'middle+right': 'viewturn.btn.middle_right', 'left+middle': 'viewturn.btn.left_middle',
  swipe: 'viewturn.btn.swipe', 'shift+swipe': 'viewturn.btn.shift_swipe', pinch: 'viewturn.btn.pinch',   // MW.1778
};

/** The set of mouse buttons in use, in words. */
export function mapWords(map, t) {
  const d = describe(map);
  const list = (a) => (a.length ? a.map((k) => t(BTN[k])).join(', ') : t('viewturn.line.none'));
  const out = [t('viewturn.line.turn', { list: list(d.turn) }), t('viewturn.line.pan', { list: list(d.pan) }), t('viewturn.line.zoom', { list: list(d.zoom) })];
  if (d.middleClick === 'center') out.push(t('viewturn.line.center'));
  return out.join(' ');
}

export function mountViewSettings({ dlg, t, settings, view, save, status }) {
  const box = dlg?.querySelector('[data-pc-move]');
  if (!box) return { sync() {} };
  const all = (name) => box.querySelectorAll(`[name="${name}"]`);
  const one = (name) => box.querySelector(`[name="${name}"]`);
  const SPEEDS = { pcTurnSpeed: 'turnSpeed', pcPanSpeed: 'panSpeed', pcZoomSpeed: 'zoomSpeed' };
  const RADIOS = { pcTurnStyle: 'turnStyle', pcTouchTwo: 'touchTwo' };

  function showSpeed(name) {
    const f = one(name), out = box.querySelector(`[data-pc-speed="${name}"]`);
    if (out) out.textContent = t('viewturn.times', { n: Number(f.value) });
  }
  function sync() {
    for (const [name, k] of Object.entries(RADIOS)) all(name).forEach((r) => { r.checked = r.value === settings[k]; });
    for (const [name, k] of Object.entries(SPEEDS)) { one(name).value = String(settings[k]); showSpeed(name); }
    one('pcMouseSet').value = settings.mouseSet;
    one('pcTurnStep').value = String(settings.turnStep);
    one('pcRollStep').value = String(settings.rollStep);   // MW.664
    one('pcAboutSel').checked = !!settings.aboutSel;
    // MW.1778: with Scrolling fixed to Mouse wheel nothing is detected: the tick is greyed and says why
    one('pcAutoPad').checked = !!settings.autoPad;
    one('pcAutoPad').disabled = settings.scroll === 'mouse';
    box.querySelector('[data-pc-autopad-off]').hidden = settings.scroll !== 'mouse';
    one('pcFineStep').value = String(settings.fineStep);   // MW.1692
    box.querySelector('[data-pc-own]').hidden = settings.mouseSet !== 'own';
    for (const b of ['left', 'middle', 'right']) one('pcOwn_' + b).value = settings.ownButtons[b];
    box.querySelector('[data-pc-map-words]').textContent = mapWords(view.map, t);
    // the Left / Middle choice above belongs to the PartCraft set: greyed out, and says why, while another set is chosen
    const old = dlg.querySelector('[data-pc-settings]'), other = settings.mouseSet !== 'partcraft' && settings.mouseSet !== 'touchpad';   // the Touchpad set keeps its buttons
    if (old) old.disabled = other;
    box.querySelector('[data-pc-old-off]').hidden = !other;
  }
  const keep = (patch) => save(cleanView({ ...settings, ...patch }, settings));

  box.addEventListener('input', (e) => {
    const k = SPEEDS[e.target.name];
    if (!k) return;
    showSpeed(e.target.name);
    keep({ [k]: Number(e.target.value) });
  });
  box.addEventListener('change', (e) => {
    const tg = e.target;
    if (RADIOS[tg.name]) {
      keep({ [RADIOS[tg.name]]: tg.value });
      if (tg.name === 'pcTurnStyle') status(t(tg.value === 'free' ? 'viewturn.status.free' : 'viewturn.status.upright'));
    } else if (tg.name === 'pcMouseSet') { keep({ mouseSet: tg.value }); status(mapWords(view.map, t)); }
    else if (tg.name === 'pcTurnStep') keep({ turnStep: Number(tg.value) });
    else if (tg.name === 'pcRollStep') keep({ rollStep: Number(tg.value) });
    else if (tg.name === 'pcFineStep') { keep({ fineStep: Number(tg.value) }); tg.value = String(settings.fineStep); }   // MW.1692: a value out of range keeps the old one
    else if (tg.name === 'pcAboutSel') { keep({ aboutSel: tg.checked }); status(t(tg.checked ? 'viewturn.status.about_sel' : 'viewturn.status.about_view')); }
    else if (tg.name === 'pcAutoPad') { keep({ autoPad: tg.checked }); status(t(tg.checked ? 'viewturn.status.autopad_on' : 'viewturn.status.autopad_off')); }
    else if (tg.name.startsWith('pcOwn_')) keep({ ownButtons: { ...settings.ownButtons, [tg.name.slice(6)]: tg.value } });
  });
  box.addEventListener('click', (e) => {
    if (!e.target.closest?.('[data-pc-move-reset]')) return;
    save(cleanView(null, VIEW_DEFAULTS));
    status(t('viewturn.status.reset'));
  });
  return { sync };
}
