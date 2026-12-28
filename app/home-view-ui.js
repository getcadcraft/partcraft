/* SPDX-License-Identifier: Apache-2.0 */
/**
 * home-view-ui.js — the home view saved with a part or an assembly, and Roll / Level view (MW.664). The store is
 * named-views.js (doc.homeView), the turning maths view-turn.js; view3d.js reads and moves the camera.
 *
 *   const hv = mountHomeView(ctx);   // ctx: see below
 *   hv.show()      an opened file: its home view at once, else the isometric view fitted
 *   hv.go()        Home, and the house button on the view cube
 *   hv.set()       Set as home view (the camera as it is now);  hv.setFrom(id) a saved view;  hv.reset()
 *   hv.roll(±1)    one step of Settings › PartCraft › Roll step (+1 turns the picture clockwise);  hv.level()
 *   hv.sync()      the menu items and the house button's tooltip
 *
 * Setting and resetting the home view are undo steps; going there, rolling and levelling only move the camera.
 * A right-click on the view cube (or the Menu key on it) opens the same commands.
 */
import * as NV from './named-views.js';
import { rollUp, levelUp } from './view-turn.js';
import { reducedMotion } from './viewcube.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';

const MOVE_MS = 300;

export function mountHomeView(ctx) {
  const { ST, ui, asmHist, settings, renderAll, commitView, viewCube, status, notInDesign, viewFov, setViewFov } = ctx;
  const inAsm = () => ST.mode === 'assembly';
  const doc = () => (inAsm() ? ST.asm : ST.part);
  const usable = () => ST.mode !== 'sketch' && ST.mode !== 'drawing' && !ST.asmDraw?.active && !ST.view.sketchFrame;
  const refuse = () => { if (usable()) return false; status(t('homeview.model_only'), true); return true; };
  const ms = () => (reducedMotion() ? 0 : MOVE_MS);

  function show() {
    ST.view.releaseView();   // 0.16 MW.1249: a saved view ends a hold, without the turn back
    const cam = NV.homeCam(doc());
    if (cam) ST.view.moveTo(cam, 0); else ST.view.view('iso');
  }
  function go() {
    if (refuse()) return;
    ST.view.releaseView();
    const cam = NV.homeCam(doc());
    if (cam) ST.view.moveTo(cam, ms()); else ST.view.view('iso');
    status(t(cam ? 'homeview.status.went' : 'homeview.status.iso'));
  }

  /** One undo step that changes the home view only. */
  function edit(label, fn) {
    if (inAsm()) { asmHist.push(ST.asm, label); fn(); ST.asmDirty = true; renderAll(); } else commitView(label, fn);
    sync();
  }
  function set() {
    if (refuse() || notInDesign()) return;
    const cam = ST.view.camState();
    if (!NV.goodCam(cam)) return;
    edit(t('homeview.undo.set'), () => NV.setHomeCam(doc(), cam));
    status(t('homeview.status.set'), true);
  }
  function setFrom(id) {
    const view = NV.findView(doc(), id);
    if (!view || notInDesign()) return;
    edit(t('homeview.undo.set'), () => NV.setHomeView(doc(), id));
    status(t('homeview.status.set_view', { name: view.name }), true);
  }
  function reset() {
    if (refuse() || notInDesign()) return;
    if (!doc()?.homeView) { status(t('homeview.status.none')); return; }
    edit(t('homeview.undo.reset'), () => NV.clearHome(doc()));
    status(t('homeview.status.reset'), true);
  }

  /** The camera as it is, with another screen up. */
  function turnTo(state, up) {
    ST.view.moveTo({ ...state, up }, 0);
  }
  const frame = () => {
    const s = ST.view.camState();
    return { s, dir: s.target.map((x, i) => x - s.eye[i]) };
  };
  function roll(sign) {
    if (refuse()) return;
    const { s, dir } = frame(), deg = settings.rollStep;
    turnTo(s, rollUp(dir, s.up, sign * deg));
    status(t(sign > 0 ? 'homeview.status.rolled_cw' : 'homeview.status.rolled_ccw', { n: deg }));
  }
  function level() {
    if (refuse()) return;
    const { s, dir } = frame(), up = levelUp(dir);
    if (!up) { status(t('homeview.status.level_down'), true); return; }
    turnTo(s, up);
    status(t('homeview.status.level'));
  }

  // ---- the menu on the view cube
  let menu = null;
  const closeMenu = (refocus = false) => {
    if (!menu) return;
    menu.remove(); menu = null;
    document.removeEventListener('pointerdown', outside, true);
    if (refocus) viewCube.el.querySelector('svg')?.focus();
  };
  const outside = (e) => { if (menu && !menu.contains(e.target)) closeMenu(); };
  function openMenu(x, y) {
    closeMenu();
    if (!usable()) return;
    const item = (label, cmd, fn, disabled = false) => el('button', { type: 'button', role: 'menuitem', disabled, dataset: { homeAct: cmd }, onclick: () => { closeMenu(true); fn(); } }, label);
    menu = el('div', { className: 'pc-menu-list pc-cube-menu', role: 'menu', 'aria-label': t('homeview.menu') },
      item(t('homeview.go'), 'go', go),
      item(t('homeview.set'), 'set', set),
      item(t('homeview.reset'), 'reset', reset, !doc()?.homeView),
      el('hr', {}),
      fovField(),
      item(t('homeview.level'), 'level', level),
      ST.view.held ? item(t('input.cmd.view.release'), 'release', () => ST.viewHold?.release()) : item(t('input.cmd.view.hold'), 'hold', () => ST.viewHold?.hold()),
      doc()?.viewCubeBody ? item(t('viewfigure.back'), 'figureBack', () => { ST.viewFigure?.back(); renderAll(); }) : null);   // 0.16 MW.1249
    // the toolbar's menu look (.pc-menu-list), placed at the pointer and kept inside the window
    Object.assign(menu.style, { position: 'fixed', right: 'auto', top: '0', left: '0', display: 'flex', zIndex: '1080' });
    ui.tools.closest('[data-partcraft]')?.append(menu);
    if (!menu.isConnected) document.body.append(menu);
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.max(4, Math.min(x, window.innerWidth - r.width - 4)) + 'px';
    menu.style.top = Math.max(4, Math.min(y, window.innerHeight - r.height - 4)) + 'px';
    menu.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' && e.key !== 'Escape' && e.key !== 'Tab') { e.stopPropagation(); return; }   // the field of view box keeps its own keys
      const items = [...menu.querySelectorAll('button:not([disabled])')], i = items.indexOf(document.activeElement);
      const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
      if (to !== undefined) items[(to + items.length) % items.length]?.focus(); else if (e.key === 'Escape') closeMenu(true); else if (e.key === 'Tab') { closeMenu(); return; } else return;
      e.preventDefault(); e.stopPropagation();
    });
    document.addEventListener('pointerdown', outside, true);
    menu.querySelector('button')?.focus();
  }
  /** MW.1543: the Perspective view's field of view, typed (10 to 90 degrees). The part keeps its size at the turning point. */
  function fovField() {
    const input = el('input', { type: 'number', min: '10', max: '90', step: '1', value: String(viewFov()), className: 'form-control form-control-sm', dataset: { viewFov: '' } });
    input.style.width = '5em';
    input.addEventListener('change', () => { const n = input.value === '' ? viewFov() : Number(input.value); input.value = String(setViewFov(n)); });
    const label = el('label', { className: 'd-flex align-items-center justify-content-between gap-2 px-3 py-1 mb-0', title: t('viewlook.fov.tip') }, el('span', {}, t('viewlook.fov')), input);
    return label;
  }
  viewCube?.el.addEventListener('contextmenu', (e) => {
    e.preventDefault(); e.stopPropagation();
    const r = viewCube.el.getBoundingClientRect();
    openMenu(e.clientX || r.left, e.clientY || r.bottom);   // the Menu key has no pointer place
  });

  function sync() {
    const own = !!NV.homeCam(ST.mode === 'assembly' ? ST.asm : ST.part);
    const house = viewCube?.el.querySelector('[data-vc-home]');
    if (house) house.title = own ? t('homeview.cube.title') : t('viewcube.home.title');
  }

  sync();
  return { show, go, set, setFrom, reset, roll, level, sync };
}
