/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dim-name-pick-ui.js (0.16 MW.1772): while a value box of a feature panel that takes parameters has the focus, the dimensions of
 * the feature's sketch (with "Sizes of all sketches": of every sketch) stand in the 3D view, and a click on one puts its name in
 * the box (dim-name-pick.js; nothing is made before the box is accepted). The sketch editor's own box is in sketchview.js.
 *   mountDimNamePick({ ST, view, stage, panel, root, t, status, params }) → { update, stop, get count }
 * The labels are shown whatever "Show sizes on click" says; its own boxes are hidden meanwhile and come back as they were.
 */
import { THREE } from './view3d.js';
import * as P from './part.js';
import * as PP from './params-part.js';
import * as WS from './workspaces.js';
import { dimGeometry } from './sketchview.js';
import { dimLabels, sketchOf } from './sizes-on-click.js';
import { insertName, dimOf } from './dim-name-pick.js';

export function mountDimNamePick({ ST, view, stage, panel, root, t, status, params }) {
  let box = null, hint = null, all = false, items = [];   // items: { el, key, pos }
  const layer = () => [hint, ...items.map((i) => i.el)];
  const ours = (n) => !!n && layer().some((x) => x === n || x?.contains(n));

  const ready = () => (ST.mode === 'model' || ST.mode === 'pick') && ST.ws === WS.DESIGN && !ST.editing && !!ST.regen?.frames;
  const sketches = () => (ST.part?.features || []).filter((f) => f.type === 'sketch' && f.sketch && !f.linked);
  const own = () => sketchOf(ST.part, P.featureById(ST.part, box.dataset.paramKey.split('.')[0]));
  const usable = (sf) => !!sf && !sf.linked && ST.regen.results.get(sf.id)?.status === 'ok' && !!ST.regen.frames.get(sf.id);
  const othersOf = (sf) => sf.sketch.constraints.some((c) => dimOf(ST.part, sf.id + '.' + c.id) && sf.id + '.' + c.id !== box.dataset.paramKey);

  function clearLabels() { for (const i of items) i.el.remove(); items = []; }

  function build() {
    clearLabels();
    const mine = own();
    for (const sf of all ? sketches() : [mine]) {
      if (!usable(sf)) continue;
      for (const d of dimLabels(sf.sketch, ST.regen.frames.get(sf.id), dimGeometry)) {
        const key = sf.id + '.' + d.id;
        if (key === box.dataset.paramKey) continue;
        const el = document.createElement('button');
        Object.assign(el, { type: 'button', tabIndex: -1, className: 'pc-input pc-handle-val pc-size-label pc-dim-pick' + (d.driven ? ' is-driven' : ''), textContent: d.text });
        el.dataset.dimPick = key;
        el.setAttribute('aria-label', t('dimpick.aria', { name: sf.name, what: d.text }));
        el.title = el.getAttribute('aria-label');
        el.addEventListener('pointerdown', (e) => e.preventDefault());   // the box keeps the focus
        el.addEventListener('click', (e) => { e.preventDefault(); pick(key); });
        stage.append(el);
        items.push({ el, key, pos: new THREE.Vector3(...d.pos) });
      }
    }
    update();
  }

  function pick(key) {
    if (!box?.isConnected) return;
    const r = params.pickDimName(box.dataset.paramKey, key);
    if (document.activeElement !== box) box.focus();
    if (!r.ok) { status(r.message, true); return; }
    insertName(box, r.name);
    status(t('dimpick.put', { name: r.name }));
  }

  function start(input) {
    if (input === box) return;
    stop();
    const key = input.dataset.paramKey;
    if (input.readOnly || input.disabled || !ready() || !PP.partAdapter.targets(ST.part).has(key)) return;
    box = input;
    const mine = own();
    if (!sketches().some((sf) => usable(sf) && othersOf(sf))) { box = null; return; }
    params.startPicks(key);
    hint = document.createElement('div');
    hint.className = 'pc-dim-hint is-panel';
    hint.dataset.dimHint = '';
    const words = document.createElement('span');
    words.textContent = t('dimpick.hint');
    const lab = document.createElement('label'), tick = document.createElement('input');
    tick.type = 'checkbox';
    tick.checked = all || !usable(mine);
    all = tick.checked;
    tick.dataset.dimAll = '';
    tick.addEventListener('change', () => { all = tick.checked; build(); box?.focus(); });
    lab.append(tick, ' ', t('dimpick.all'));
    hint.append(words, lab);
    hint.addEventListener('pointerdown', (e) => e.preventDefault());
    (box.ownerDocument === root.ownerDocument ? root : box.ownerDocument.body).append(hint);   // a popped-out panel is another window
    stage.classList.add('pc-dim-picking');
    build();
  }

  function stop() {
    if (!box && !hint) return;
    clearLabels();
    hint?.remove();
    hint = box = null;
    stage.classList.remove('pc-dim-picking');
  }

  /** After the camera moves or the panel scrolls: the labels at their places, the hint under the box. */
  function update() {
    if (!box) return;
    if (!box.isConnected || !ready()) { stop(); return; }
    const r = view.canvas.getBoundingClientRect(), s = stage.getBoundingClientRect();
    for (const it of items) {
      const p = it.pos.clone().project(view.camera);
      const x = (p.x + 1) / 2 * r.width + (r.left - s.left), y = (1 - p.y) / 2 * r.height + (r.top - s.top);
      it.el.hidden = !(p.z > -1 && p.z < 1 && x > -40 && y > -20 && x < s.width + 40 && y < s.height + 20);
      it.el.style.left = Math.round(Math.max(4, Math.min(x - (it.el.offsetWidth || 70) / 2, s.width - 80))) + 'px';
      it.el.style.top = Math.round(Math.max(4, Math.min(y - 12, s.height - 30))) + 'px';
    }
    const b = box.getBoundingClientRect(), win = box.ownerDocument.defaultView;
    hint.style.left = Math.round(Math.max(4, Math.min(b.left, win.innerWidth - hint.offsetWidth - 4))) + 'px';
    hint.style.top = Math.round(b.bottom + 3 + hint.offsetHeight > win.innerHeight ? b.top - hint.offsetHeight - 3 : b.bottom + 3) + 'px';
  }

  panel.addEventListener('focusin', (e) => { const i = e.target; if (i.matches?.('input[data-param-key]')) start(i); });
  panel.addEventListener('focusout', (e) => {
    if (e.target !== box || ours(e.relatedTarget)) return;
    setTimeout(() => { if (box && box.ownerDocument.activeElement !== box && !ours(box.ownerDocument.activeElement)) stop(); }, 0);
  });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape' && e.target === box) { params.startPicks(null); stop(); } }, true);
  panel.addEventListener('scroll', () => update(), true);

  return { update, stop, get count() { return items.length; } };
}
