/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-kind-ui.js — 0.15 MW.392: New asks Part, Assembly, or Part and assembly; File > Design kind changes it; a small icon
 * in the recent files and Documents lists. The question stands in the start hint of the new empty part, so it blocks nothing:
 * the part is already there, and starting to work answers it with "Part". Rules and storage: design-kind.js.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import * as K from './design-kind.js';

const ICONS = { part: 'bi-box', assembly: 'bi-boxes', both: 'bi-box-seam' };

export function mountDesignKind({ ST, hist, asmHist, status, ask, ready, renderAll, exitSketch, leaveDrawing, endPick, closeAssembly, backToAssembly, enterAssembly, startAssembly }) {
  const store = (() => { try { return window.localStorage; } catch { return null; } })() || { getItem: () => null, setItem: () => {} };
  const label = (k) => t('mw392.kind.' + k);
  const icon = (k) => el('i', { className: 'bi ' + ICONS[k] + ' pc-kind-icon', role: 'img', title: label(k), 'aria-label': label(k) });
  let card = null, alone = null, watch = null;
  const drop = () => { watch?.disconnect(); watch = null; (alone || card)?.remove(); card = alone = null; };

  const current = () => (ST.asm && (ST.mode === 'assembly' || ST.editPartOf) ? K.asmKind(ST.asm) : K.partKind(ST.part));

  async function emptyAssembly(kind) {
    await ready;
    if (!(await startAssembly(kind))) return false;
    status(t('mw392.status.empty_asm'));
    return true;
  }

  /** The new part's kind, as picked on the card (or taken without asking). A new design is not "changed" by it. */
  async function choose(kind) {
    drop();
    if (kind === 'assembly') { await emptyAssembly(kind); return; }
    K.mark(ST.part, kind);
    renderAll();
    status(t('mw392.status.new.' + kind));
  }

  function showCard() {
    drop();
    const hint = document.querySelector('[data-hint]');
    if (!hint) return;
    const prefs = K.readPrefs(store);
    const skip = el('input', { type: 'checkbox', dataset: { kindSkip: '' } });
    const buttons = K.KINDS.map((k) => el('button', { type: 'button', className: 'pc-kind-choice ' + (k === prefs.kind ? 'btn-plot is-primary' : 'btn-line'), 'aria-pressed': String(k === prefs.kind), dataset: { kindChoice: k },
      onclick: () => { K.writePrefs(store, { kind: k, ask: !skip.checked }); syncSetting(); choose(k); } },
    el('i', { className: 'bi ' + ICONS[k], 'aria-hidden': 'true' }), el('span', { className: 'pc-kind-text' }, el('strong', {}, label(k)), el('span', {}, t('mw392.about.' + k)))));
    card = el('div', { className: 'pc-kind-ask', role: 'group', 'aria-label': t('mw392.ask.title'), dataset: { kindAsk: '' },
      onkeydown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); drop(); } } },
    el('p', { className: 'pc-hint-h' }, t('mw392.ask.title')), ...buttons,
    el('label', { className: 'pc-kind-skip' }, skip, ' ', t('mw392.ask.skip')));
    // Someone who turned the start hint off is still asked: the question then stands in a box of its own, in the same place.
    if (hint.hasAttribute('data-hint-dismissed')) { alone = el('div', { className: 'pc-hint', dataset: { kindAlone: '' } }, card); hint.after(alone); } else hint.prepend(card);
    watch = new MutationObserver(() => { if (hint.hidden) drop(); });   // the hint steps aside for a sketch or a drawing: so does this
    watch.observe(hint, { attributes: true, attributeFilter: ['hidden'] });
    buttons[K.KINDS.indexOf(prefs.kind)].focus({ preventScroll: true });
  }

  /** File > New: the new part is made as always, then the question (or the remembered answer, when not asking). */
  async function onNew(newPart) {
    if (!(await newPart())) return;
    const prefs = K.readPrefs(store);
    if (prefs.ask) showCard(); else await choose(prefs.kind);
  }

  // ---- File > Design kind: change it later; nothing is deleted
  async function change(kind) {
    if (ST.editPartOf) backToAssembly();
    if (ST.mode === 'sketch') exitSketch();
    if (ST.mode === 'pick') endPick();
    if (ST.mode === 'drawing') leaveDrawing();
    drop();
    const inAsm = ST.mode === 'assembly' && !!ST.asm;
    if (inAsm && kind !== 'part') {
      if (K.asmKind(ST.asm) !== kind) { asmHist.push(ST.asm, t('mw392.undo')); K.mark(ST.asm, kind); ST.asmDirty = true; renderAll(); }
    } else if (inAsm) {
      if (ST.asm.instances.length) { status(t('mw392.status.asm_has_parts'), true); return false; }
      if (!(await closeAssembly())) return false;
      if (ST.part.designKind) { hist.push(ST.part, t('mw392.undo')); K.mark(ST.part, 'part'); ST.dirty = true; renderAll(); }
    } else if (kind === 'assembly') {
      if (!ST.part.features.length) { if (!(await emptyAssembly(kind))) return false; } else {   // a part with work in it goes into the assembly; it stays as it is
        await ready; await enterAssembly(); if (ST.mode !== 'assembly') return false;
        if (K.mark(ST.asm, kind)) { ST.asmDirty = true; renderAll(); }   // the assembly made from a "both" part would be "both"; Assembly was picked
      }
    } else if (K.partKind(ST.part) !== kind) { hist.push(ST.part, t('mw392.undo')); K.mark(ST.part, kind); ST.dirty = true; renderAll(); }
    status(t('mw392.status.changed', { kind: label(kind) }));
    return true;
  }

  async function openDialog() {
    const now = current();
    const held = ST.asm && (ST.mode === 'assembly' || ST.editPartOf) && ST.asm.instances.length > 0;
    const radios = K.KINDS.map((k) => { const r = el('input', { type: 'radio', name: 'pc-kind', value: k, disabled: held && k === 'part' }); r.checked = k === now; return r; });
    const body = el('div', { dataset: { kindDialog: '' } },
      ...K.KINDS.map((k, i) => el('label', { className: 'pc-kind-row' }, radios[i], el('i', { className: 'bi ' + ICONS[k], 'aria-hidden': 'true' }), el('span', { className: 'pc-kind-text' }, el('strong', {}, label(k)), el('span', {}, t('mw392.about.' + k))))),
      el('p', { className: 'pc-note' }, t(held ? 'mw392.dialog.held' : 'mw392.dialog.note')));
    const key = await ask({ title: t('mw392.dialog.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    const picked = radios.find((r) => r.checked)?.value;
    if (key === 'ok' && picked && picked !== now) await change(picked);
  }

  // ---- the lists. The recent list is the shell's: its rows are redrawn by it, so the icon is put on after each redraw.
  function decorate() {
    for (const row of document.querySelectorAll('[data-recent-files] [data-recent]')) {
      const name = row.querySelector('.shell-recent-name')?.textContent, i = row.querySelector('.shell-recent-open i.bi');
      const k = name && K.kindOfName(store, name);
      if (!k || !i || i.dataset.kind === k) continue;
      i.className = 'bi ' + ICONS[k] + ' pc-kind-icon';
      i.dataset.kind = k;
      i.removeAttribute('aria-hidden');
      i.setAttribute('role', 'img'); i.setAttribute('aria-label', label(k)); i.title = label(k);
    }
  }
  for (const root of document.querySelectorAll('[data-recent-files]')) new MutationObserver(decorate).observe(root, { childList: true, subtree: true });
  decorate();
  /** A file opened or saved: remember what it is, by its name, and redraw the icons. */
  const note = (name, kind) => { K.noteKind(store, name, kind); document.querySelectorAll('[data-recent] [data-kind]').forEach((i) => delete i.dataset.kind); decorate(); };
  /** For the Documents list: the icon of a file by its path ('part' or 'assembly' by name; 'both' once it was opened or saved here). */
  const fileIcon = (path) => { const k = K.kindOfName(store, String(path).split('/').pop()); return k ? icon(k) : null; };

  // ---- Settings > PartCraft: ask again (or not)
  const box = document.querySelector('input[name="pcNewAsk"]');
  function syncSetting() { if (box) box.checked = K.readPrefs(store).ask; }
  syncSetting();
  box?.addEventListener('change', () => K.writePrefs(store, { ...K.readPrefs(store), ask: box.checked }));
  const dlg = box?.closest('dialog');
  dlg?.addEventListener('cc-settings-reset', () => { K.writePrefs(store, { ...K.readPrefs(store), ask: true }); syncSetting(); });
  if (dlg) new MutationObserver(syncSetting).observe(dlg, { attributes: true, attributeFilter: ['open'] });

  // any other document, or work on this one, takes the question down
  for (const h of [hist, asmHist]) for (const m of ['clear', 'push']) { const was = h[m].bind(h); h[m] = (...a) => { drop(); return was(...a); }; }

  return { onNew, openDialog, change, note, fileIcon, current, drop };
}
