/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sizes-on-click-ui.js (0.16 MW.1069): the value boxes of "Show sizes on click" that stand on the sketch plane of the feature
 * whose sizes are shown (ST.sizesFor). Placement and the rules are sizes-on-click.js; the arrows are handles.js.
 *   mountSizeLabels({ ST, settings, view, stage, t, fmt, dimInput(sf, id) })  → { sync, update }
 * A box shows the dimension as the sketch editor writes it; a click puts the plain number in it, Enter hands the text to the
 * panel's own box for that dimension (dimInput, props-ui.js: limits, =expression, undo label and rebuild are the panel's),
 * Esc puts it back. A reference (driven) dimension is shown in brackets and is read-only. The boxes take no clicks when hidden.
 */
import { THREE } from './view3d.js';
import * as P from './part.js';
import * as WS from './workspaces.js';
import * as PU from './part-units.js';
import { dimGeometry } from './sketchview.js';
import { dimLabels, sketchOf } from './sizes-on-click.js';

export function mountSizeLabels({ ST, getSettings, view, stage, t, dimInput, status, built, depth, undo }) {
  const settings = { get sizesOnClick() { return getSettings().sizesOnClick; } };   // read when used: the settings are made after the view
  let items = [];   // { el, d, sf }
  const pool = [];

  const plain = (d) => (d.type === 'angle' ? String(+Number(d.value).toFixed(3)) : PU.show(d.value, 'length'));

  function boxAt(i) {
    while (pool.length <= i) {
      const el = document.createElement('input'), slot = { el, item: null };
      Object.assign(el, { type: 'text', className: 'pc-input pc-handle-val pc-size-label', hidden: true, inputMode: 'decimal', autocomplete: 'off', spellcheck: false });
      el.dataset.sizeLabel = '';
      el.addEventListener('focus', () => { if (slot.item && !el.readOnly) { el.value = plain(slot.item.d); el.select(); } });
      el.addEventListener('keydown', (e) => {
        e.stopPropagation();
        const it = slot.item;
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          const v = el.value.trim();
          el.blur();
          if (it && !it.d.driven && v && v !== plain(it.d)) {
            const inp = dimInput(it.sf, it.d.id);   // the panel's own box for this dimension, made apart from the panel
            if (inp) {
              const d0 = depth();
              inp.value = v; inp.dispatchEvent(new Event('change', { bubbles: true }));
              refuseIfBroken(it, d0, v);
            }
          }
        } else if (e.key === 'Escape') { e.preventDefault(); el.blur(); }
      });
      el.addEventListener('blur', () => { if (slot.item) el.value = slot.item.d.text; });
      stage.append(el);
      pool.push(slot);
    }
    return pool[i];
  }

  /** A value the part cannot be built with: the step is taken back and the status line says why (nothing changes). */
  async function refuseIfBroken(it, d0, v) {
    await new Promise((r) => setTimeout(r, 120));
    await built(); await built();
    if (depth() <= d0) return;   // the panel's own limits refused it already: nothing was done
    const bad = [it.sf.id, ST.sizesFor].map((id) => ST.regen?.results.get(id)).find((r) => r?.status === 'error');
    if (!bad) return;
    undo();
    await built();
    status(t('mw1069.refused', { name: it.sf.name, v, reason: bad.message }), true);
  }

  /** The labels for ST.sizesFor's sketch (or none: option off, a sketch open, a command running, nothing picked). */
  function sync() {
    items = [];
    const on = settings.sizesOnClick && ST.sizesFor && ST.mode === 'model' && ST.ws === WS.DESIGN && !ST.editing && !ST.pendingSketch && ST.regen?.frames;
    if (on) {
      const f = P.featureById(ST.part, ST.sizesFor), sf = sketchOf(ST.part, f), frame = sf && ST.regen.frames.get(sf.id);
      if (sf && frame && ST.regen.results.get(sf.id)?.status === 'ok') {
        for (const d of dimLabels(sf.sketch, frame, dimGeometry)) items.push({ d, sf, pos: new THREE.Vector3(...d.pos) });
      }
    }
    items.forEach((it, i) => {
      const slot = boxAt(i), el = slot.el;
      slot.item = it;
      el.readOnly = it.d.driven;
      el.classList.toggle('is-driven', it.d.driven);
      if (document.activeElement !== el) el.value = it.d.text;
      el.dataset.sizeLabel = it.d.id;
      const name = t('mw1069.aria', { name: it.sf.name, what: it.d.text });
      el.setAttribute('aria-label', name);
      el.title = it.d.driven ? t('mw1069.driven') : name + '. ' + t('mw1069.title');
    });
    for (let i = items.length; i < pool.length; i++) { pool[i].item = null; pool[i].el.hidden = true; }
    update();
  }

  /** After the camera moves: each box sits at its dimension's place on screen. */
  function update() {
    if (!items.length) return;
    const r = view.canvas.getBoundingClientRect(), s = stage.getBoundingClientRect();
    items.forEach((it, i) => {
      const el = pool[i].el, p = it.pos.clone().project(view.camera);
      const x = (p.x + 1) / 2 * r.width + (r.left - s.left), y = (1 - p.y) / 2 * r.height + (r.top - s.top);
      el.hidden = !(p.z > -1 && p.z < 1 && x > -40 && y > -20 && x < s.width + 40 && y < s.height + 20);
      el.style.left = Math.round(Math.max(4, Math.min(x - (el.offsetWidth || 70) / 2, s.width - 80))) + 'px';
      el.style.top = Math.round(Math.max(4, Math.min(y - 12, s.height - 30))) + 'px';
    });
  }

  return { sync, update, get count() { return items.length; } };
}
