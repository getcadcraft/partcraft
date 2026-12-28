/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-color-ui.js — the right-click menu that colors a sketch (0.14 MW.162; the model is sketch-color.js). Opened from a sketch's
 * row in the history (also Shift+F10 / the menu key) and by a right click on a shown sketch's lines in the 3D view. A right drag
 * still pans; with the marking menu on the right button, the view's right click stays the marking menu's.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { SWATCHES, colorTargets, setColor } from './sketch-color.js';
import { setSketchNoPick } from './nopick.js';   // 0.14 MW.551

export function mountSketchColor({ ST, ui, status, commitView, canUse, viewTaken }) {
  const doc = ui.tree.ownerDocument, win = doc.defaultView;
  let menu = null, back = null;

  function close(refocus = false) {
    if (!menu) return;
    menu.remove(); menu = null;
    win.removeEventListener('pointerdown', outside, true);
    win.removeEventListener('blur', onBlur);
    if (refocus) back?.()?.focus();
  }
  const outside = (e) => { if (menu && !menu.contains(e.target)) close(); };
  // the system's color window takes the focus away: the menu must outlive that
  const onBlur = () => { if (!menu?.querySelector('input:focus')) close(); };

  function apply(ids, color) {
    close(true);
    if (!setColor(ST.part.features, ids, color, true)) return;
    commitView(t('skcolor.undo'), () => setColor(ST.part.features, ids, color));
    back?.()?.focus();
    // a sketch a feature uses is not drawn in the model, and a selected one is drawn in the selection color
    const used = new Set(ST.part.features.map((f) => f.sketch).filter((s) => typeof s === 'string'));
    const note = color === null ? 'skcolor.status.usual'
      : ids.every((id) => used.has(id)) ? 'skcolor.status.used'
        : ids.some((id) => ST.sel?.kind === 'feature' && ST.sel.id === id) ? 'skcolor.status.selected' : 'skcolor.status.set';
    status(t(note, { n: ids.length }));
  }

  /** 0.14 MW.551: Not pickable (the sketch stays drawn; clicks and hovering go through it). One undo step. */
  function applyNoPick(ids, on) {
    close(true);
    if (!setSketchNoPick(ST.part.features, ids, on, true)) return;
    commitView(t(on ? 'nopick.undo.set' : 'nopick.undo.clear'), () => setSketchNoPick(ST.part.features, ids, on));
    back?.()?.focus();
    status(t(on ? 'nopick.sk.status_on' : 'nopick.sk.status_off', { n: ids.length }));
  }

  function open(id, x, y) {
    close();
    const ids = colorTargets(ST.part.features, id, ST.hsel || []);
    if (!ids.length) return false;
    const picked = ST.part.features.filter((f) => ids.includes(f.id));
    const now = picked.every((f) => f.color === picked[0].color) ? picked[0].color || null : undefined;
    const allNoPick = picked.every((f) => f.nopick === true);
    const title = ids.length > 1 ? t('skcolor.title_many', { n: ids.length }) : t('skcolor.title', { name: picked[0].name });
    const swatch = ([key, color]) => el('button', {
      type: 'button', role: 'menuitemradio', className: 'pc-skc-swatch', 'aria-checked': String(now === color), 'aria-label': t('skcolor.name.' + key),
      title: t('skcolor.name.' + key), style: 'background:' + color, dataset: { skColor: color }, onclick: () => apply(ids, color),
    });
    const other = el('input', { type: 'color', value: now || SWATCHES[4][1], dataset: { skOther: '1' }, onchange: (e) => apply(ids, e.target.value) });
    const row = back?.();   // MW.1542: asked on the sketch's row in the history (not in the 3D view): Rename is here too
    menu = el('div', { className: 'pc-skc-menu', role: 'menu', 'aria-label': title },
      el('div', { className: 'pc-skc-head' }, title),
      el('div', { className: 'pc-skc-grid', role: 'group', 'aria-label': t('skcolor.grid') }, ...SWATCHES.map(swatch)),
      el('label', { className: 'pc-skc-item pc-skc-other' }, el('span', {}, t('skcolor.other')), other),
      el('button', { type: 'button', role: 'menuitem', className: 'pc-skc-item', dataset: { skUsual: '1' }, disabled: picked.every((f) => !f.color), onclick: () => apply(ids, null) }, t('skcolor.usual')),
      el('button', { type: 'button', role: 'menuitemcheckbox', className: 'pc-skc-item', 'aria-checked': String(allNoPick), dataset: { skNoPick: '1' }, title: t('nopick.sk.title'), onclick: () => applyNoPick(ids, !allNoPick) }, t('nopick.check')),
      row?.matches?.('.pc-node') && ST.renameRow && ST.mode === 'model' ? el('button', { type: 'button', role: 'menuitem', className: 'pc-skc-item', dataset: { skRename: '1' }, onclick: () => { close(false); ST.renameRow(id, back?.()); } }, t('mw1542.rename')) : null,
      // MW.1274: a sketch's row opens this menu, so Isolate is here too
      ST.isolate && ST.mode === 'model' ? el('button', { type: 'button', role: 'menuitem', className: 'pc-skc-item', dataset: { skIsolate: '1' }, onclick: () => { const want = ST.isolate.selection(id); close(true); ST.isolate.start(want); } }, t('mw1274.isolate')) : null,
      // 0.16 MW.1318: a sketch's Needs and used by is here for the same reason
      ST.links && ST.mode === 'model' ? el('button', { type: 'button', role: 'menuitem', className: 'pc-skc-item', dataset: { skLinks: '1' }, onclick: () => { close(true); ST.links.open(id); } }, t('mw1318.menu')) : null);
    menu.addEventListener('contextmenu', (e) => e.preventDefault());
    menu.addEventListener('keydown', (e) => {
      e.stopPropagation();   // the app's own keys (Esc, Delete, arrows) are not for what is under the menu
      if (e.key === 'Escape') { e.preventDefault(); close(true); return; }
      if (e.key === 'Tab') { close(true); return; }
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 4, ArrowUp: -4 }[e.key];
      if (!step) return;
      e.preventDefault();
      const all = [...menu.querySelectorAll('.pc-skc-swatch, input, button.pc-skc-item:not(:disabled)')], i = all.indexOf(doc.activeElement);
      const to = i < SWATCHES.length ? (i + step >= SWATCHES.length ? SWATCHES.length : Math.max(0, i + step)) : i + Math.sign(step);
      all[Math.max(0, Math.min(all.length - 1, to))]?.focus();
    });
    doc.body.append(menu);
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.max(4, Math.min(x, win.innerWidth - r.width - 4)) + 'px';
    menu.style.top = Math.max(4, Math.min(y, win.innerHeight - r.height - 4)) + 'px';
    win.addEventListener('pointerdown', outside, true);
    win.addEventListener('blur', onBlur);
    (menu.querySelector('[aria-checked="true"]') || menu.querySelector('.pc-skc-swatch')).focus();
    return true;
  }

  // ---- the history: a sketch's row
  ui.tree.addEventListener('contextmenu', (e) => {
    const row = e.target.closest?.('.pc-node[data-id]');
    if (!row || !canUse()) return;
    const id = row.dataset.id;
    if (ST.part.features.find((f) => f.id === id)?.type !== 'sketch') return;
    e.preventDefault();
    const b = row.getBoundingClientRect(), keys = !e.clientX && !e.clientY;
    back = () => ui.tree.querySelector(`.pc-node[data-id="${id}"]`);
    open(id, keys ? b.left + 24 : e.clientX, keys ? b.bottom : e.clientY);
  });

  // ---- the 3D view: a right click (no drag) on a shown sketch's lines
  let press = null;
  ui.gl.addEventListener('pointerdown', (e) => { press = e.button === 2 && e.pointerType !== 'touch' ? { x: e.clientX, y: e.clientY } : null; });
  ui.gl.addEventListener('pointerup', (e) => {
    const p = press;
    press = null;
    if (!p || e.button !== 2 || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4 || !canUse() || viewTaken() || ST.pendingSketch) return;
    const id = ST.view.sketchAt(e.clientX, e.clientY);
    if (!id) return;
    back = () => ui.gl;
    open(id, e.clientX, e.clientY);
  });

  return { open, close, isOpen: () => !!menu };
}
