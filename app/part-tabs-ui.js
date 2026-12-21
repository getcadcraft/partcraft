/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-tabs-ui.js: the strip of tabs above the 3D view (part-tabs.js is the list). Shown from the second tab on.
 *
 *   const strip = mountPartTabs({ nav, stage, tabs, t, info, switchTo, close })   // partcraft.js, once
 *   strip.render();   // after the list, a name or an unsaved mark changed
 *
 * `info(entry)` gives { name, dirty, title } for a tab. Drag a tab to move it (5 px starts, Esc puts it back); a tab is a
 * button in a tablist with arrow keys; the list scrolls sideways when the strip is full.
 */
export function mountPartTabs({ nav, stage, tabs, t, info, switchTo, close }) {
  if (!nav) return { render() {}, scrollToFront() {} };
  nav.setAttribute('aria-label', t('ptabs.label'));
  const list = document.createElement('div');
  list.className = 'pc-ptab-list'; list.setAttribute('role', 'tablist'); list.setAttribute('aria-orientation', 'horizontal');
  nav.replaceChildren(list);
  let drag = null;

  function render() {
    const show = tabs.shown;
    nav.hidden = !show;
    stage.classList.toggle('has-ptabs', show);
    if (!show) { list.replaceChildren(); return; }
    list.replaceChildren(...tabs.list.map((e) => {
      const f = info(e), on = e.id === tabs.active;
      const wrap = document.createElement('div');
      wrap.className = 'pc-ptab-wrap' + (on ? ' is-on' : ''); wrap.dataset.ptab = e.id;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pc-ptab'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1; b.title = f.title || f.name; b.dataset.ptabOpen = e.id;
      const name = document.createElement('span'); name.className = 'pc-ptab-name'; name.textContent = f.name;
      b.append(name);
      if (f.dirty) { const d = document.createElement('span'); d.className = 'pc-ptab-dirty'; d.dataset.ptabDirty = ''; d.setAttribute('role', 'img'); d.setAttribute('aria-label', t('ptabs.unsaved')); d.title = t('ptabs.unsaved'); d.textContent = '●'; b.append(d); }
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'pc-ptab-x'; x.tabIndex = -1; x.dataset.ptabClose = e.id;
      x.setAttribute('aria-label', t('ptabs.close', { name: f.name })); x.title = t('ptabs.close', { name: f.name });
      x.innerHTML = '<i class="bi bi-x-lg" aria-hidden="true"></i>';
      wrap.append(b, x);
      return wrap;
    }));
    scrollToFront();
  }
  function scrollToFront() { list.querySelector('.is-on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }

  list.addEventListener('click', (e) => {
    if (justDragged) return;
    const x = e.target.closest('[data-ptab-close]');
    if (x) { close(x.dataset.ptabClose); return; }
    const b = e.target.closest('[data-ptab-open]');
    if (b) switchTo(b.dataset.ptabOpen);
  });
  // a middle click closes, as in a browser
  list.addEventListener('auxclick', (e) => { if (e.button !== 1) return; const w = e.target.closest('[data-ptab]'); if (w) { e.preventDefault(); close(w.dataset.ptab); } });
  list.addEventListener('keydown', (e) => {
    const b = e.target.closest('[data-ptab-open]');
    if (!b) return;
    const id = b.dataset.ptabOpen, i = tabs.index(id);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const n = tabs.list[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.list.length) % tabs.list.length];
      Promise.resolve(switchTo(n.id)).then(() => list.querySelector(`[data-ptab-open="${n.id}"]`)?.focus());
    } else if (e.key === 'Delete' || (e.key === 'w' && e.ctrlKey)) { e.preventDefault(); close(id); }
  });

  // drag a tab to a new place: 5 px starts it, Esc puts it back
  list.addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('[data-ptab-close]')) return;
    const w = e.target.closest('[data-ptab]');
    if (!w) return;
    drag = { id: w.dataset.ptab, w, x0: e.clientX, from: tabs.index(w.dataset.ptab), moved: false, to: -1, pid: e.pointerId };
  });
  let justDragged = false;
  const stop = (apply) => {
    if (!drag) return;
    const d = drag; drag = null;
    list.classList.remove('is-reordering');
    for (const w of list.children) { w.style.transform = ''; w.classList.remove('is-dragging'); }
    if (!d.moved) return;
    justDragged = true; setTimeout(() => { justDragged = false; }, 0);   // the click that ends a drag is not a tab change
    if (apply && d.to >= 0 && tabs.move(d.id, d.to)) render();
  };
  list.addEventListener('pointermove', (e) => {
    if (!drag || !drag.w) return;
    const dx = e.clientX - drag.x0;
    if (!drag.moved) { if (Math.abs(dx) < 5) return; drag.moved = true; list.classList.add('is-reordering'); drag.w.classList.add('is-dragging'); try { list.setPointerCapture(drag.pid); } catch { /* no capture: the drag still follows the pointer over the strip */ } }
    drag.w.style.transform = `translateX(${dx}px)`;
    const mid = drag.w.getBoundingClientRect().left + drag.w.offsetWidth / 2;
    drag.to = [...list.children].filter((w) => w !== drag.w && w.getBoundingClientRect().left + w.offsetWidth / 2 < mid).length;
  });
  list.addEventListener('pointerup', () => stop(true));
  list.addEventListener('pointercancel', () => stop(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag?.moved) { e.preventDefault(); stop(false); } }, true);
  return { render, scrollToFront };
}
