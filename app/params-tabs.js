/* SPDX-License-Identifier: Apache-2.0 */
/**
 * params-tabs.js — the two tabs at the head of PartCraft's Parameters panel (0.16 MW.1386): Your parameters and Model sizes.
 *
 *   tabState(text)                 the saved state from its stored text: { order: [two tab names], open: a tab name }
 *   loadTabs() / saveTabs(state)   the same, in this browser's storage (one key); no storage is no error
 *   swapped(order, name, delta)    the order with `name` moved by delta places (-1 or 1), or null when it cannot move
 *
 *   const strip = tabStrip({ el, t, state, counts, ids, pick(name), move(name, delta) })
 *        the tablist: counts = { yours, sizes } while a search is on (else null); ids = { name: { tab, panel } };
 *        arrows, Home and End move between the tabs; Alt with an arrow, or a drag onto the other tab, changes the order.
 */
export const TABS = ['yours', 'sizes'];
export const TABS_KEY = 'partcraft.paramTabs';
const DRAG = 'text/x-pc-ptab';   // i18n-ignore: the drag data's type

export function tabState(text) {
  let s = null;
  try { s = JSON.parse(text); } catch { /* nothing saved, or not ours */ }
  const given = Array.isArray(s?.order) ? s.order.filter((x, i, a) => TABS.includes(x) && a.indexOf(x) === i) : [];
  return { order: [...given, ...TABS.filter((x) => !given.includes(x))], open: TABS.includes(s?.open) ? s.open : TABS[0] };
}

export function loadTabs() {
  try { return tabState(localStorage.getItem(TABS_KEY)); } catch { return tabState(null); }
}

export function saveTabs(state) {
  try { localStorage.setItem(TABS_KEY, JSON.stringify({ order: state.order, open: state.open })); } catch { /* private window: kept until it closes */ }
}

export function swapped(order, name, delta) {
  const i = order.indexOf(name), j = i + delta;
  if (i < 0 || j < 0 || j >= order.length) return null;
  const out = [...order];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export function tabStrip({ el, t, state, counts, ids, pick, move }) {
  const word = { yours: t('parmtabs.yours'), sizes: t('msz.title') };
  const list = el('div', { className: 'pc-tabs pc-psubtabs', role: 'tablist', 'aria-label': t('parmtabs.aria'), dataset: { pstabs: '' } });
  for (const name of state.order) {
    const on = state.open === name;
    const tab = el('button', { type: 'button', className: 'pc-tab', role: 'tab', id: ids[name].tab, 'aria-selected': String(on), 'aria-controls': ids[name].panel, tabIndex: on ? 0 : -1,
      draggable: true, title: t('parmtabs.reorder'), dataset: { pstab: name } }, counts ? t('parmtabs.count', { tab: word[name], n: counts[name] }) : word[name]);
    tab.addEventListener('click', () => pick(name));
    tab.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey) return;
      const order = state.order, i = order.indexOf(name), n = order.length;
      const side = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (e.altKey) {
        if (!side) return;
        e.preventDefault(); e.stopPropagation();   // also keeps the browser's Back and Forward out of it
        move(name, side);
        return;
      }
      const j = side ? (i + side + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
      if (j >= 0) { e.preventDefault(); e.stopPropagation(); pick(order[j]); }
    });
    tab.addEventListener('dragstart', (e) => { e.dataTransfer.setData(DRAG, name); e.dataTransfer.effectAllowed = 'move'; });
    const mine = (e) => e.dataTransfer?.types.includes(DRAG);
    tab.addEventListener('dragover', (e) => { if (mine(e)) { e.preventDefault(); e.stopPropagation(); tab.classList.add('is-drop'); } });
    tab.addEventListener('dragleave', (e) => { if (!tab.contains(e.relatedTarget)) tab.classList.remove('is-drop'); });
    tab.addEventListener('drop', (e) => {
      tab.classList.remove('is-drop');
      if (!mine(e)) return;
      e.preventDefault(); e.stopPropagation();
      const from = e.dataTransfer.getData(DRAG);
      if (from !== name && state.order.includes(from)) move(from, state.order.indexOf(name) - state.order.indexOf(from));
    });
    list.append(tab);
  }
  return list;
}
