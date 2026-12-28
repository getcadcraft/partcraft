/* SPDX-License-Identifier: Apache-2.0 */
/**
 * body-steps-ui.js: the steps under each body in the Bodies list (0.16 MW.1336). A switch above the list (off by default, kept in
 * the app's settings) gives every body row a disclosure arrow; open, the row lists the body's steps in build order, and a last row
 * holds the steps on no body. A step row looks, selects, edits and has the right-click menu of its row in the history (the host
 * hands those in from tree-ui.js and step-look.js). The lists are drawn only for opened rows, and again with every history redraw.
 *
 *   const B = mountBodySteps({ ST, t, el, isOn, setOn, stepMarks, pickStep, editStep, historyRow, menu })
 *   B.switchRow()   the switch's row, or null when this build cannot say which steps made which body
 *   B.attach(ul)    put the arrows and lists on a body list just built (switch off: it is left as it was)
 *   B.refresh()     the history was drawn: bring every body list on the page up to date
 *   B.pinned()      a step picked from the list is still the selection: the classic panel keeps the list under it
 */
import { bodyLists, knowsBodies } from './history-folders.js';
import { dependsOn } from './part.js';

const REST = '*rest';

export function mountBodySteps({ ST, t, el, isOn, setOn, stepMarks, pickStep, editStep, historyRow, menu, rowKey }) {
  const open = new Set(), memory = new Map(), wired = new WeakSet();
  let picked = null, lastClick = { key: '', at: 0 }, wantFocus = '', scrollTimer = 0;
  const known = () => knowsBodies(ST.regen?.results);
  const lists = () => bodyLists(ST.part, ST.regen?.results, (ST.regen?.bodies || []).map((b) => b.id), dependsOn, memory);
  const feature = (id) => ST.part.features.find((f) => String(f.id) === String(id));
  const keyOf = (body, step) => body + '|' + (step ?? '');
  const byKey = (root, key) => root.querySelector(`[data-bs-key="${CSS.escape(key)}"]`);
  const selected = (id) => (ST.sel?.kind === 'feature' && ST.sel.id === id) || !!ST.hsel?.includes(id);

  function switchRow() {
    if (!known()) return null;
    const box = el('input', { type: 'checkbox', checked: isOn(), dataset: { bodyStepsSwitch: '' } });
    box.addEventListener('change', () => { setOn(box.checked); refresh(); });
    return el('div', { className: 'pc-actions' }, el('label', { className: 'pc-check' }, box, ' ' + t('bodies.under.switch')));
  }

  function twist(body, name) {
    const on = open.has(body), label = t(on ? 'bodies.under.close' : 'bodies.under.open', { name });
    return el('button', { type: 'button', className: 'pc-fbtn pc-btwist', title: label, 'aria-label': label, 'aria-expanded': String(on), dataset: { bodyTwist: body, bsKey: keyOf(body) },
      onclick: (e) => { e.stopPropagation(); toggle(body); } }, el('i', { className: 'bi bi-chevron-' + (on ? 'down' : 'right'), 'aria-hidden': 'true' }));   // i18n-ignore: icon class name
  }
  function toggle(body) {
    if (open.has(body)) open.delete(body); else open.add(body);
    wantFocus = keyOf(body);
    refresh();
  }

  /** The nearest box around `node` that scrolls. */
  function scroller(node) {
    for (let p = node?.parentElement; p; p = p.parentElement) if (p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
    return null;
  }
  /** Show the step's row in the history; the Bodies list itself is not moved when it sits in another box. */
  function showInHistory(id) {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => historyRow(id)?.scrollIntoView({ block: 'nearest' }), 500);   // after the time of a second click, so the row under the pointer stays put for it
  }
  /** Do `change` (it redraws the panels), then put the row the person is on back where it was on screen, with the focus. */
  function keepPlace(node, key, change) {
    const top = node.getBoundingClientRect().top;
    wantFocus = key;
    change();
    const back = () => {
      const now = byKey(document, key);
      if (!now) return;
      const box = scroller(now);
      if (box) box.scrollTop += now.getBoundingClientRect().top - top;
      if (wantFocus === key && (!document.activeElement || document.activeElement === document.body)) now.focus({ preventScroll: true });
    };
    back();
    requestAnimationFrame(() => requestAnimationFrame(back));
  }

  function choose(id, node, key) {
    picked = id;
    keepPlace(node, key, () => pickStep(id));
    showInHistory(id);
  }
  function edit(id) {
    picked = id;
    clearTimeout(scrollTimer);
    historyRow(id)?.scrollIntoView({ block: 'nearest' });
    wantFocus = '';
    editStep(id);
  }
  function onStepClick(e, id, key) {
    e.stopPropagation();
    const now = performance.now(), again = lastClick.key === key && now - lastClick.at < 500;
    lastClick = again ? { key: '', at: 0 } : { key, at: now };
    if (again) edit(id); else choose(id, e.currentTarget, key);
  }

  function stepRow(body, f, m) {
    const key = keyOf(body, f.id);
    const b = el('button', { type: 'button', className: ['pc-node', 'pc-bstep', ...m.classes].filter(Boolean).join(' '), title: m.title, dataset: { stepRow: f.id, bsKey: key }, 'aria-current': selected(f.id) ? 'true' : null,
      onclick: (e) => onStepClick(e, f.id, key),
      oncontextmenu: (e) => { e.preventDefault(); e.stopPropagation(); menu(e, f.id); } },
      el('i', { className: 'bi bi-' + m.icon, 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, f.name), el('span', { className: 'pc-node-flag' }, m.flag));   // i18n-ignore: icon class name
    return b;
  }
  /** Fill (or keep) the list of one row. It is drawn again only when something it shows changed, so the focus stays. */
  function fill(li, body, ids) {
    let box = li.querySelector(':scope > [data-body-step-list]');
    const rows = ids.map((id) => { const f = feature(id); return [f, stepMarks(f)]; });
    const sig = JSON.stringify(rows.map(([f, m]) => [f.id, f.name, m.classes, m.flag, m.icon, m.title, selected(f.id)]));
    if (box && box.dataset.sig === sig) return;
    const had = box?.contains(document.activeElement) ? document.activeElement.dataset.bsKey : '';
    const next = el('div', { className: 'pc-bsteps', role: 'group', dataset: { bodyStepList: body, sig } },
      ...(rows.length ? rows.map(([f, m]) => stepRow(body, f, m)) : [el('p', { className: 'pc-note' }, t('bodies.under.none'))]));
    if (box) box.replaceWith(next); else li.append(next);
    if (had) byKey(next, had)?.focus({ preventScroll: true });
  }

  function onKey(e) {
    const b = e.target.closest('[data-bs-key]');
    if (!b) return;
    const all = [...e.currentTarget.querySelectorAll('[data-bs-key]')], i = all.indexOf(b), body = b.dataset.bodyTwist;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const go = (to) => { e.preventDefault(); e.stopPropagation(); if (to) { wantFocus = to.dataset.bsKey; to.focus(); } };
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') go(all[Math.max(0, Math.min(all.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]);
    else if (e.key === 'Home' || e.key === 'End') go(all[e.key === 'Home' ? 0 : all.length - 1]);   // 0.16 MW.1542: one rule for every list that opens
    else if (body && ((e.key === 'ArrowRight' && !open.has(body)) || (e.key === 'ArrowLeft' && open.has(body)))) {
      e.preventDefault(); e.stopPropagation(); toggle(body);
    } else if (body && e.key === 'ArrowRight') go(all[i + 1]?.dataset.stepRow ? all[i + 1] : null);
    else if (b.dataset.stepRow && e.key === 'ArrowLeft') go(b.closest('li')?.querySelector(':scope > [data-body-twist]'));
    else if (b.dataset.stepRow && e.key === 'F2') {
      e.preventDefault(); e.stopPropagation();
      const f = feature(b.dataset.stepRow);
      if (f) rowKey(f.id, b, e.shiftKey);
    } else if (e.key === 'Enter' && b.dataset.stepRow) {
      e.preventDefault(); e.stopPropagation();
      const f = feature(b.dataset.stepRow);
      if (f) edit(f.id);
    }
  }

  function apply(ul, L) {
    const on = isOn() && known() && ST.mode !== 'assembly';
    if (!wired.has(ul)) { wired.add(ul); ul.addEventListener('keydown', onKey); }
    const live = new Set((ST.regen?.bodies || []).map((b) => b.id));
    for (const li of ul.querySelectorAll(':scope > li[data-body-row]')) {
      const body = li.dataset.bodyRow;
      let arrow = li.querySelector(':scope > [data-body-twist]');
      const list = li.querySelector(':scope > [data-body-step-list]');
      if (!on || !live.has(body)) { arrow?.remove(); list?.remove(); continue; }
      const name = li.querySelector('[data-body-name]')?.value || body;
      if (!arrow || arrow.getAttribute('aria-expanded') !== String(open.has(body))) {
        const next = twist(body, name), had = arrow && arrow === document.activeElement;
        if (arrow) arrow.replaceWith(next); else li.prepend(next);
        if (had) next.focus({ preventScroll: true });
      }
      if (open.has(body)) fill(li, body, L().of(body)); else list?.remove();
    }
    let rest = ul.querySelector(':scope > li[data-body-rest]');
    const ids = on ? L().rest() : [];
    if (!ids.length) { rest?.remove(); return; }
    if (!rest) { rest = el('li', { dataset: { bodyRest: '' } }, el('span', { className: 'grow' }, t('bodies.under.rest'))); ul.append(rest); } else if (ul.lastElementChild !== rest) ul.append(rest);
    const arrow = rest.querySelector(':scope > [data-body-twist]');
    if (!arrow || arrow.getAttribute('aria-expanded') !== String(open.has(REST))) {
      const next = twist(REST, t('bodies.under.rest')), had = arrow && arrow === document.activeElement;
      if (arrow) arrow.replaceWith(next); else rest.prepend(next);
      if (had) next.focus({ preventScroll: true });
    }
    if (open.has(REST)) fill(rest, REST, ids); else rest.querySelector(':scope > [data-body-step-list]')?.remove();
  }
  const once = () => { let L = null; return () => (L ||= lists()); };
  function attach(ul) {
    try { apply(ul, once()); } catch (e) { console.error(e); }   // a part built only part way: show what there is
    if (wantFocus) requestAnimationFrame(() => { if (!document.activeElement || document.activeElement === document.body) byKey(ul, wantFocus)?.focus({ preventScroll: true }); });
  }
  function refresh() {
    const L = once();
    if (isOn() && known()) { try { L(); } catch (e) { console.error(e); } }   // remember what each step built, open or not
    for (const ul of document.querySelectorAll('[data-body-list]')) { try { apply(ul, L); } catch (e) { console.error(e); } }
  }

  // only while the panel shows that step (selected or being edited): the part's own panel has the list already
  const pinned = () => isOn() && picked !== null && ((ST.mode === 'model' && ST.sel?.kind === 'feature' && ST.sel.id === picked) || (ST.mode === 'pick' && ST.editing === picked));
  return { switchRow, attach, refresh, pinned };
}
