/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-hold-ui.js — View › Hold this view / Release the view (0.16 MW.1249): the commands, the small lock on the view cube,
 * the words, and the view cube's own clicks and drags while the view is held. The rules are view-hold.js, the camera
 * view3d.js (holdView / releaseView).
 *
 *   const vh = mountViewHold({ ST, ui, viewCube, cubeOpts, status, updateTools })
 *   vh.hold()  vh.release()  vh.toggle()  vh.held
 *
 * The hold belongs to the view on screen: it is not saved with the part, and it is refused in the four-view layout.
 */
import * as VH from './view-hold.js';
import { faceOn, orbitView, reducedMotion } from './viewcube.js';
import { toApp } from './viewcube-three.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';

export function mountViewHold({ ST, ui, viewCube, cubeOpts, status, updateTools }) {
  const view = ST.view;
  const sideName = (side) => t('viewcube.face.' + side);
  const usable = () => ST.mode !== 'sketch' && ST.mode !== 'drawing' && !ST.asmDraw?.active && !view.sketchFrame && ST.ws?.id !== 'illustrate';
  const fourViews = () => !!ui.gl.parentElement?.classList.contains('vp3-four');
  let hinted = false;

  // the lock sits on the cube (a child of the cube's own box, so it moves and hides with it)
  const lock = el('span', { className: 'pc-view-lock', hidden: true, role: 'img' }, el('i', { className: 'bi bi-lock-fill', 'aria-hidden': 'true' }));
  Object.assign(lock.style, { position: 'absolute', left: '4px', bottom: '4px', lineHeight: '1', padding: '3px 4px', pointerEvents: 'auto',
    color: 'var(--action)', background: 'var(--sheet-2)', border: 'var(--pen-1, 1px) solid var(--line)', borderRadius: 'var(--radius, 2px)' });
  viewCube?.el.append(lock);

  function show() {
    const side = view.held?.side;
    lock.hidden = !side;
    if (side) {
      const words = t('viewhold.lock', { side: sideName(side) });
      lock.title = words; lock.setAttribute('aria-label', words);
    }
  }
  view.onHoldChange = () => { if (!view.held) hinted = false; show(); updateTools(); };
  const heldWords = () => t('viewhold.held', { side: sideName(view.held.side) });
  view.onHeldTurn = () => { if (!hinted) { hinted = true; status(heldWords(), true); } };

  function hold() {
    if (!usable()) { status(t('viewhold.model_only'), true); return false; }
    if (fourViews()) { status(t('viewhold.four_views'), true); return false; }
    if (view.held) { status(heldWords(), true); return true; }
    if (!view.holdView()) { status(t('viewhold.not_side'), true); return false; }
    hinted = false;
    status(heldWords(), true);
    return true;
  }
  function release() {
    if (!view.releaseView({ back: true, ms: reducedMotion() ? 0 : 300 })) { status(t('viewhold.not_held')); return false; }
    status(t('viewhold.released'), true);
    return true;
  }

  // ---- the view cube while held: another side (a face, a letter, an arrow) goes there and stays held; turning does not
  const setView = cubeOpts.setView;
  cubeOpts.setView = (v, o) => {
    if (view.held) {
      const side = VH.sideOfDir(toApp(v.dir, true));
      if (!side || !faceOn(v)) { view.turnRefused(); return; }
      view.heldTo(side);
    }
    setView.call(cubeOpts, v, o);
  };
  cubeOpts.onDrag = (dx, dy) => { if (!view.turnRefused()) cubeOpts.setView(orbitView(cubeOpts.getView(), dx, dy), { animate: false }); };

  return { hold, release, toggle: () => (view.held ? release() : hold()), get held() { return !!view.held; }, get usable() { return usable(); } };
}
