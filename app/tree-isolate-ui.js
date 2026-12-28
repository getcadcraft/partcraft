/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tree-isolate-ui.js — MW.1274: the Isolate button above a part's tree, the line under it, and the state while isolated.
 * The state is kept here, beside the part and never in it (not saved, not an undo step). tree-isolate.js says what stays.
 */
import { isolatePlan } from './tree-isolate.js';
import { el, swapChildren } from './ui-util.js';
import { t } from './i18n.js';

export function createIsolate({ ST, tree, status, apply }) {
  let picked = null;   // { features: [], planes: [] } while isolated
  const bar = el('div', { className: 'pc-isolate', hidden: true, dataset: { isolateBar: '' } });
  tree.before(bar);

  const inPart = () => ST.mode === 'model' || ST.mode === 'pick' || ST.mode === 'sketch';
  /** What a row, or the selection, stands for. */
  function selection(id) {
    const many = ST.hsel?.length > 1 ? ST.hsel : null;
    if (id) return { features: many?.includes(id) ? [...many] : [id], planes: [] };
    if (many) return { features: [...many], planes: [] };
    if (ST.sel?.kind === 'feature') return { features: [ST.sel.id], planes: [] };
    if (ST.sel?.kind === 'plane') return { features: [], planes: [ST.sel.name] };
    return { features: [], planes: [] };
  }
  function start(want = selection()) {
    if (ST.mode !== 'model' || !ST.regen) return;
    if (!isolatePlan(ST.part, ST.regen, want).count) { status(t('mw1274.isolate.nothing')); return; }
    picked = want;
    apply();
    status(t('mw1274.isolate.on'));
  }
  function off(quiet) {
    if (!picked) return false;
    picked = null;
    apply();
    if (!quiet) status(t('mw1274.isolate.off'));
    return true;
  }
  /** → what stays on screen now, or null when not isolated. A drawing or an assembly ends it. */
  function plan() {
    if (picked && !inPart()) picked = null;
    // Undo or Delete took away every step picked: an empty view would explain nothing, so Isolate ends
    if (picked && !picked.planes.length && !picked.features.some((id) => ST.part.features.some((f) => f.id === id))) picked = null;
    return picked && ST.regen ? isolatePlan(ST.part, ST.regen, picked) : null;
  }
  /** Redraw the button and its line (with the tree). */
  function render() {
    const now = plan();
    bar.hidden = ST.mode !== 'model' || (!now && !ST.part.features.length);
    if (bar.hidden) return;
    // the panel's title bar stays over the top of its scrolling: the button sticks just under it
    const panel = bar.closest('.pc-panel'), title = panel && [...panel.children].find((c) => !c.contains(bar) && /sticky|absolute/.test(getComputedStyle(c).position));
    bar.style.top = (title ? title.offsetHeight : 0) + 'px';
    const want = selection();
    const button = now
      ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc is-primary', 'aria-pressed': 'true', 'aria-label': t('mw1274.isolate.leave'), dataset: { isolate: 'off' }, onclick: () => off() },
        t('mw1274.isolate'), ' ', el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }))
      : el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', 'aria-pressed': 'false', disabled: !want.features.length && !want.planes.length, dataset: { isolate: 'on' }, onclick: () => start() },
        el('i', { className: 'bi bi-eye', 'aria-hidden': 'true' }), ' ', t('mw1274.isolate'));
    swapChildren(bar, [button, now ? el('p', { className: 'pc-note', role: 'status', dataset: { isolateLine: String(now.count) } }, t('mw1274.isolate.shown', { n: now.count })) : null].filter(Boolean));
  }
  /** A menu with Isolate alone, for a row that has no menu of its own (a folder, a base plane). */
  async function menu(e, name, want, more = []) {
    if (ST.mode !== 'model') return;
    e.preventDefault();
    const anchor = el('span', { style: `position:fixed;left:${e.clientX}px;top:${e.clientY}px;width:0;height:0` });
    document.body.append(anchor);
    const { openMenu } = await import('/assets/js/app-workspace-popout.js');
    const m = openMenu(anchor, name, [[t('mw1274.isolate'), 'bi-eye', () => start(want)], ...more]);
    m.onClose = () => setTimeout(() => anchor.remove(), 500);
  }

  return { start, off, plan, render, menu, selection, get on() { return !!picked; } };
}
