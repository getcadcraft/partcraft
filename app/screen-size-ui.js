/* SPDX-License-Identifier: Apache-2.0 */
/**
 * screen-size-ui.js — View › Actual size (MW.1220): 1 mm of the part is 1 mm on the screen. The card that sets the screen (a
 * bank card held against a bar, or a ruler), the line in Settings › PartCraft, the status note. The numbers are
 * screen-size.js; view3d.js zooms the camera. The setting belongs to the screen: it is kept in this browser only.
 *   mountActualSize({ ST, root, editor, settingsDlg, statusEl, status, el, t }) → { go(), sync() }
 */
import * as SS from './screen-size.js';

const RULER_PX = 378;   // the marked length of the ruler way (about 100 mm at 96 px per inch)

const screenNow = () => ({ width: window.screen.width, height: window.screen.height, dpr: window.devicePixelRatio || 1 });

export function mountActualSize({ ST, root, editor, settingsDlg, statusEl, status, el, t }) {
  let visit = null;   // what this visit holds when storage is closed (private window)
  const read = () => { try { return SS.clean(JSON.parse(localStorage.getItem(SS.STORE_KEY) || 'null')); } catch { return SS.clean(visit); } };
  const write = (store) => { visit = store; try { localStorage.setItem(SS.STORE_KEY, JSON.stringify(store)); } catch { /* kept for this visit */ } };
  const now = () => SS.pxPerMm(read(), screenNow());
  let note = '';

  function apply() {
    if (ST.mode === 'drawing' || ST.asmDraw?.active) { status(t('actualsize.not_on_sheet'), true); return; }
    const { value, set } = now();
    const mmPerUnit = 1;   // model units are millimeters; a part shown in inches is stored in millimeters too
    if (ST.mode === 'sketch') { editor.setView({ ...editor.view, s: value * mmPerUnit }); ST.view.markActual(value * mmPerUnit); }
    else ST.view.actualSize(value, mmPerUnit);
    note = t(set ? 'actualsize.status' : 'actualsize.status_unset');
    status(note, true);
  }
  ST.view.onActualEnd = () => { if (note && statusEl.textContent === note) status(''); note = ''; };

  async function go() {
    if (ST.mode === 'drawing' || ST.asmDraw?.active) { apply(); return; }
    const store = read();
    if (!SS.entryFor(store, screenNow())) {
      const v = await card();
      write(v ? SS.put(read(), screenNow(), v) : SS.skip(read(), screenNow()));
      sync();
    }
    apply();
  }

  /** The card. -> CSS px per mm, or null for Not now (and Esc). */
  function card() {
    return new Promise((done) => {
      let way = 'card', width = Math.round(now().value * SS.CARD_MM), result = null;
      const bar = el('div', { className: 'pc-as-bar' });
      const handle = el('button', { type: 'button', className: 'pc-as-handle', role: 'slider', 'aria-label': t('actualsize.handle'), 'data-as-handle': '' });
      const track = el('div', { className: 'pc-as-track' }, bar, handle);
      const cardBox = el('div', { 'data-as-card': '' }, el('p', { className: 'pc-dialog-text' }, t('actualsize.card_how')), track);
      const rule = el('div', { className: 'pc-as-rule', 'data-as-rule': '' });
      const mm = el('input', { type: 'number', className: 'input-cc pc-as-mm', min: '1', step: 'any', inputMode: 'decimal', id: 'pc-as-mm' });
      const rulerBox = el('div', { hidden: true }, el('p', { className: 'pc-dialog-text' }, t('actualsize.ruler_how')), rule,
        el('label', { className: 'pc-as-label', htmlFor: 'pc-as-mm' }, t('actualsize.ruler_mm'), mm));
      const bad = el('p', { className: 'pc-dialog-text pc-as-bad', role: 'alert', hidden: true }, t('actualsize.bad'));
      const tabs = ['card', 'ruler'].map((w) => el('label', {}, el('input', { type: 'radio', name: 'pcActualWay', value: w, checked: w === way }), ' ' + t('actualsize.way_' + w)));
      const use = el('button', { type: 'button', className: 'btn-solid btn-sm-cc', dataset: { as: 'use' } }, t('actualsize.use'));
      const later = el('button', { type: 'button', className: 'btn-line btn-sm-cc', dataset: { as: 'later' } }, t('actualsize.not_now'));
      const dlg = el('dialog', { className: 'pc-dialog pc-dialog-wide pc-as', 'aria-labelledby': 'pc-as-h' },
        el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-as-h' }, t('actualsize.title'))),
        el('p', { className: 'pc-dialog-text' }, t('actualsize.intro')),
        el('div', { className: 'pc-as-ways', role: 'radiogroup', 'aria-label': t('actualsize.title') }, ...tabs),
        cardBox, rulerBox, bad,
        el('p', { className: 'pc-dialog-text pc-as-note' }, t('actualsize.stays')),
        el('div', { className: 'pc-dialog-foot' }, later, use));

      const room = () => Math.max(60, track.clientWidth - 24);
      const setWidth = (w) => {
        width = Math.round(Math.min(room(), Math.max(Math.ceil(SS.CARD_MM * SS.MIN_PX_PER_MM), w)));
        bar.style.width = width + 'px';
        handle.style.left = width + 'px';
        handle.setAttribute('aria-valuenow', String(width));
        handle.setAttribute('aria-valuetext', t('actualsize.width_px', { n: width }));
      };
      let drag = null;
      handle.addEventListener('pointerdown', (e) => { e.preventDefault(); handle.focus(); handle.setPointerCapture(e.pointerId); drag = { x: e.clientX, w: width }; });
      handle.addEventListener('pointermove', (e) => { if (drag) setWidth(drag.w + e.clientX - drag.x); });
      for (const ev of ['pointerup', 'pointercancel']) handle.addEventListener(ev, () => { drag = null; });
      handle.addEventListener('keydown', (e) => {
        const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
        if (!d) return;
        e.preventDefault(); e.stopPropagation();
        setWidth(width + d * (e.shiftKey ? 10 : 1));
      });
      let rulerPx = RULER_PX;
      dlg.addEventListener('change', (e) => {
        if (e.target.name !== 'pcActualWay') return;
        way = e.target.value;
        cardBox.hidden = way !== 'card'; rulerBox.hidden = way !== 'ruler'; bad.hidden = true;
        if (way === 'ruler') { rulerPx = Math.min(RULER_PX, rulerBox.clientWidth || RULER_PX); rule.style.width = rulerPx + 'px'; }
      });
      const accept = () => {
        const v = way === 'card' ? SS.fromCard(width) : SS.fromRuler(rulerPx, Number(mm.value));
        if (v === null) { bad.hidden = false; (way === 'card' ? handle : mm).focus(); return; }
        result = v; dlg.close();
      };
      use.addEventListener('click', accept);
      later.addEventListener('click', () => dlg.close());
      mm.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); accept(); } });
      const back = document.activeElement;
      dlg.addEventListener('keydown', (e) => e.stopPropagation());   // the app's single-key commands stay out of the card
      dlg.addEventListener('close', () => { dlg.remove(); if (back?.isConnected) back.focus?.({ preventScroll: true }); done(result); });
      root.append(dlg);
      dlg.showModal();
      setWidth(width);
      handle.focus();
    });
  }

  // ---- Settings › PartCraft › Screen size for Actual size
  const box = settingsDlg?.querySelector('[data-pc-actualsize]');
  function sync() {
    if (!box) return;
    const { value, set } = now();
    box.querySelector('[data-as-value]').textContent = set ? t('actualsize.ppi', { n: Math.round(value * 25.4 * 10) / 10 }) : t('actualsize.not_set');
    box.querySelector('[data-as-forget]').disabled = !SS.entryFor(read(), screenNow());
  }
  box?.addEventListener('click', async (e) => {
    if (e.target.closest('[data-as-set]')) {
      const v = await card();
      if (v) { write(SS.put(read(), screenNow(), v)); status(t('actualsize.saved')); }
      sync();
    } else if (e.target.closest('[data-as-forget]')) { write(SS.forget(read(), screenNow())); status(t('actualsize.forgotten')); sync(); }
  });
  if (settingsDlg && box) new MutationObserver(() => { if (settingsDlg.open) sync(); }).observe(settingsDlg, { attributes: true, attributeFilter: ['open'] });
  sync();
  return { go, sync };
}
