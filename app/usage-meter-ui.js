/* SPDX-License-Identifier: Apache-2.0 */
/**
 * usage-meter-ui.js — 0.16 MW.1593: the chip in the status bar (two bars: undo history, browser storage), its tooltip and the card
 * that lists the undo steps with their sizes. View state only: nothing goes into the part file.
 */
import { el } from './ui-util.js';
import { level, undoFull, storageFull, sizeText, stepList, STORAGE_EVERY } from './usage-meter.js';
import { tu, registerUsageWords } from './usage-meter-words.js';

/**
 * @param {object} o
 * @param {Element} o.root  the app's root; @param {Element} o.before  the chip is put in front of this status bar element
 * @param {Function} o.hist  () → the History in use; @param {Function} o.doc  () → the document it is of, or null
 * @param {Function} o.enabled  () → the setting; @param {Function} o.go  (isUndo, times) → false when it could not
 * @param {Function} o.confirmClear  (title, text, yes, no) → Promise<boolean>; @param {Function} o.cleared  after clearing
 * @param {Function} o.say  (message, keep)
 */
export function mountUsageMeter(o) {
  registerUsageWords();
  // Test only, never a setting: ?usagesteps=20 measures the steps against 20 (the history itself keeps its own limit).
  const testSteps = Number(new URLSearchParams(location.search).get('usagesteps')) || 0;
  const bars = { undo: el('i', {}), storage: el('i', {}) };
  const half = (k) => el('span', { className: 'pc-usage-bar', dataset: { half: k }, 'aria-hidden': 'true' }, bars[k]);
  const undoBar = half('undo'), storageBar = half('storage');
  const chip = el('button', { type: 'button', className: 'pc-chip pc-usage', dataset: { usage: '1' }, 'aria-haspopup': 'dialog', 'aria-expanded': 'false', hidden: true },
    el('span', { className: 'pc-usage-word' }, tu('mw1593.chip')), el('span', { className: 'pc-usage-bars' }, undoBar, storageBar));
  o.before.parentNode.insertBefore(chip, o.before);
  const tipUndo = el('div', {}), tipStore = el('div', {});
  const tip = el('div', { className: 'pc-usage-tip', role: 'tooltip', id: 'pc-usage-tip', hidden: true }, tipUndo, tipStore);
  o.root.append(tip);
  chip.setAttribute('aria-describedby', tip.id);

  let store = { state: 'wait' }, asked = 0, asking = false, again = false, timer = 0, card = null;
  const warned = { undo: false, storage: false };

  const limits = () => { const h = o.hist(); return { h, limit: testSteps || h.limit, maxBytes: h.maxBytes }; };
  /** The newest step stays open while it is being made: take what it has changed so far before reading. */
  function settled() {
    const { h, limit, maxBytes } = limits(), doc = o.doc();
    if (doc && h.undoStack[h.undoStack.length - 1]?.open) h.settle(doc);
    return { h, limit, maxBytes };
  }

  function paint() {
    const { h, limit, maxBytes } = settled();
    const n = h.undoStack.length, bytes = h.bytes, fu = undoFull(n, bytes, limit, maxBytes);
    const fs = store.state === 'ok' ? storageFull(store.usage, store.quota) : null;
    const set = (bar, i, f) => { i.style.width = f == null ? '0%' : Math.max(f * 100, f > 0 ? 6 : 0).toFixed(1) + '%'; bar.dataset.level = f == null ? 'none' : level(f); };
    set(undoBar, bars.undo, fu);
    set(storageBar, bars.storage, fs);
    tipUndo.textContent = tu('mw1593.tip_undo', { n, max: limit, used: sizeText(bytes), limit: sizeText(maxBytes) });
    tipStore.textContent = store.state === 'ok' ? tu('mw1593.tip_storage', { used: sizeText(store.usage), quota: sizeText(store.quota) })
      : tu(store.state === 'none' ? 'mw1593.tip_nostorage' : 'mw1593.tip_wait');
    chip.setAttribute('aria-label', tipUndo.textContent + ' (' + tu('mw1593.' + level(fu)) + '). ' + tipStore.textContent + (fs == null ? '' : ' (' + tu('mw1593.' + level(fs)) + ')'));
    chip.dataset.steps = String(n); chip.dataset.bytes = String(bytes);
    if (store.state === 'ok') { chip.dataset.used = String(store.usage); chip.dataset.quota = String(store.quota); }
    for (const [k, f] of [['undo', fu], ['storage', fs]]) if (o.enabled() && f != null && level(f) === 'red' && !warned[k]) { warned[k] = true; o.say(tu('mw1593.red_' + k)); }
    if (card) fillCard();
  }

  /** Ask the browser how full its storage is: at most every 30 s, and at once after a save or autosave (`now`). */
  function storage(now = false) {
    if (!o.enabled()) return;
    if (asking) { again ||= now; return; }
    if (!now && asked && Date.now() - asked < STORAGE_EVERY) return;
    if (!navigator.storage?.estimate) { store = { state: 'none' }; return; }
    asked = Date.now(); asking = true;
    navigator.storage.estimate().then((e) => {
      store = storageFull(e?.usage, e?.quota) == null ? { state: 'none' } : { state: 'ok', usage: e.usage, quota: e.quota };
    }, () => { store = { state: 'none' }; }).then(() => {
      asking = false;
      if (o.enabled()) paint();
      if (again) { again = false; storage(true); }
    });
  }

  /** After a history change (and whenever the toolbar is redrawn): a moment later, once. Nothing while the setting is off. */
  function sync() {
    const on = o.enabled();
    chip.hidden = !on;
    if (!on) tip.hidden = true;
    if (!on && !card) { clearTimeout(timer); timer = 0; return; }
    if (timer) return;
    timer = setTimeout(() => { timer = 0; storage(); paint(); }, 250);
  }

  function place(box) {
    const r = (chip.hidden ? o.before : chip).getBoundingClientRect();
    box.style.bottom = Math.max(4, window.innerHeight - r.top + 6) + 'px';
    box.style.right = Math.max(4, Math.min(window.innerWidth - r.right, window.innerWidth - box.offsetWidth - 4)) + 'px';
  }
  const showTip = () => { if (card || chip.hidden) return; storage(); paint(); tip.hidden = false; place(tip); };
  const hideTip = () => { tip.hidden = true; };
  chip.addEventListener('pointerenter', showTip);
  chip.addEventListener('focus', showTip);
  chip.addEventListener('pointerleave', hideTip);
  chip.addEventListener('blur', hideTip);
  chip.addEventListener('click', () => { if (card) close(); else open(); });
  chip.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();   // the button's own click, not an app shortcut
    if (e.key === 'Escape') hideTip();
  });

  function fillCard() {
    const { h } = settled(), list = stepList(h.undoStack, h.redoStack), box = card.querySelector('[data-usage-rows]');
    const had = box.contains(document.activeElement), scroll = box.scrollTop;
    box.replaceChildren(...(list.rows.length ? list.rows.map((r) => el('li', {}, el('button', {
      type: 'button', className: 'pc-usage-row' + (r.kind === 'redo' ? ' is-redo' : '') + (r.current ? ' is-current' : '') + (r.big ? ' is-big' : ''),
      title: r.current ? '' : tu(r.kind === 'redo' ? 'mw1593.go_redo' : 'mw1593.go'), 'aria-current': r.current ? 'step' : null,
      dataset: { kind: r.kind, times: String(r.times), bytes: String(r.bytes) } },
    el('span', { className: 'pc-usage-label' }, r.label || ''),
    r.current ? el('span', { className: 'pc-usage-mark' }, tu('mw1593.now')) : null,
    r.kind === 'redo' ? el('span', { className: 'pc-usage-mark' }, tu('mw1593.redo')) : null,
    r.big ? el('span', { className: 'pc-usage-mark is-big' }, tu('mw1593.big')) : null,
    el('span', { className: 'pc-usage-size' }, tu('mw1593.about', { size: sizeText(r.bytes) }))))) : [el('li', { className: 'pc-note' }, tu('mw1593.none'))]));
    const total = card.querySelector('[data-usage-total]');
    total.textContent = tu(list.count === 1 ? 'mw1593.total_one' : 'mw1593.total', { n: list.count, size: sizeText(list.total) });
    total.dataset.bytes = String(list.total); total.dataset.steps = String(list.count);
    card.querySelector('[data-usage-clear]').disabled = !list.count && !list.redoCount;
    box.scrollTop = scroll;
    if (had) (box.querySelector('.is-current') || card.querySelector('[data-usage-close]')).focus();
  }

  function outside(e) { if (card && !card.contains(e.target) && !chip.contains(e.target) && !e.target.closest?.('dialog')) close(false); }

  function open() {
    hideTip();
    if (card) return;
    card = el('div', { className: 'pc-usage-card', role: 'dialog', 'aria-labelledby': 'pc-usage-h' },
      el('h2', { className: 'pc-h', id: 'pc-usage-h' }, tu('mw1593.title')),
      el('ol', { className: 'pc-usage-rows', dataset: { usageRows: '1' } }),
      el('p', { className: 'pc-usage-total', dataset: { usageTotal: '1' } }),
      el('div', { className: 'pc-usage-foot' },
        el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc', dataset: { usageClear: '1' } }, tu('mw1593.clear')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { usageClose: '1' } }, tu('mw1593.close'))));
    card.addEventListener('click', async (e) => {
      const row = e.target.closest('button.pc-usage-row');
      if (row) {
        const times = Number(row.dataset.times);
        if (times && o.go(row.dataset.kind === 'undo', times) !== false) paint();
        return;
      }
      if (e.target.closest('[data-usage-close]')) { close(); return; }
      if (!e.target.closest('[data-usage-clear]')) return;
      const h = o.hist();
      if (!(await o.confirmClear(tu('mw1593.clear_title'), tu('mw1593.clear_text'), tu('mw1593.clear'))) || h !== o.hist()) return;
      h.clear();
      warned.undo = false;
      o.cleared();
      o.say(tu('mw1593.cleared'));
      paint();
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
    });
    o.root.append(card);
    chip.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', outside, true);
    storage(); paint();
    place(card);
    (card.querySelector('.is-current') || card.querySelector('[data-usage-close]')).focus();
  }

  function close(focus = true) {
    if (!card) return;
    document.removeEventListener('pointerdown', outside, true);
    card.remove(); card = null;
    chip.setAttribute('aria-expanded', 'false');
    if (focus && !chip.hidden) { chip.focus(); hideTip(); }
  }

  sync();
  return { sync, open, close, saved: () => storage(true) };
}
