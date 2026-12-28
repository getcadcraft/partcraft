/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tree-keys.js — 0.16 MW.1542: one keyboard rule for every list whose rows open (the history, an assembly's Parts, the Spots folder,
 * the parts list), and the box that renames a row where it stands.
 *
 *   treeKey(e, box)   Up · Down · Left · Right · Home · End on a row of `box` → true when the key was taken
 *   renameInRow(o)    an input over a row's name: Enter (or leaving it) keeps, Esc leaves, an empty name is refused
 *
 * A row is a `button.pc-node`. It opens when it says `aria-expanded`, or when the fold arrow beside it does (`data-twist`,
 * `data-bom-fold`). A row is inside the nearest row above it that sits less deep (its `--depth`, or the groups around it).
 */
import { el } from './ui-util.js';

const FOLD = ':scope > [data-twist], :scope > [data-bom-fold]';
const KEYS = ['folder', 'family', 'sub', 'pattern', 'rigid', 'spotsFolder', 'spotItem', 'annotFolder', 'pmiFolder', 'connectorsFolder', 'importedFolder', 'bomRow', 'inst', 'id'];
const rowsOf = (box) => [...box.querySelectorAll('button.pc-node')].filter((b) => !b.closest('[hidden]'));
const foldOf = (row) => row.parentElement.querySelector(FOLD);
const openOf = (row) => row.getAttribute('aria-expanded') ?? foldOf(row)?.getAttribute('aria-expanded') ?? null;

function depthOf(row) {
  const li = row.closest('.pc-asm-row');
  if (li) return parseInt(li.style.getPropertyValue('--depth'), 10) || 0;
  let n = 0;
  for (let p = row.parentElement; p; p = p.parentElement) if (p.classList.contains('pc-fgroup')) n++;
  return n;
}

/** A selector that finds this row again after the list is drawn anew; '' when the row has no name of its own. */
export function rowSelector(row) {
  const k = KEYS.find((x) => row.dataset[x] !== undefined);
  return k ? `button.pc-node[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${CSS.escape(row.dataset[k])}"]` : '';
}

/** Open or close a row, the focus staying on it, though the list (or the panel around it) is drawn again. */
function toggle(row, box) {
  const sel = rowSelector(row), tree = box.matches('[data-bom-tree-view]');
  (foldOf(row) || row).click();
  if (!sel) return;
  const back = () => { const now = box.isConnected ? box.querySelector(sel) : document.querySelector((tree ? '[data-bom-tree-view] ' : '') + sel); if (now && document.activeElement !== now) now.focus(); };
  back();
  setTimeout(back, 0);   // a folder asks for the focus itself, a moment later
}

export function treeKey(e, box) {
  const row = e.target.closest('button.pc-node');
  if (!row || e.altKey || e.ctrlKey || e.metaKey) return false;
  const key = e.key;
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return false;
  e.preventDefault();
  const rows = rowsOf(box), i = rows.indexOf(row);
  if (i < 0) return true;
  if (key === 'Home') rows[0].focus();
  else if (key === 'End') rows[rows.length - 1].focus();
  else if (key === 'ArrowUp' || key === 'ArrowDown') rows[Math.max(0, Math.min(rows.length - 1, i + (key === 'ArrowDown' ? 1 : -1)))].focus();
  else if (key === 'ArrowRight') {
    const open = openOf(row);
    if (open === 'false') toggle(row, box);
    else if (open === 'true' && rows[i + 1] && depthOf(rows[i + 1]) > depthOf(row)) rows[i + 1].focus();
  } else if (openOf(row) === 'true' && !foldOf(row)?.disabled) toggle(row, box);
  else {
    const d = depthOf(row);
    for (let k = i - 1; k >= 0; k--) if (depthOf(rows[k]) < d) { rows[k].focus(); break; }
  }
  return true;
}

/**
 * o = { row, name, max, label, apply(newName), refocus(), empty() }. The input takes the row's place until it is done. `apply` runs
 * only for a new, non-empty name; `empty` says why nothing changed; `refocus` puts the focus back on the row.
 */
export function renameInRow({ row, name, max, label, apply, refocus, empty }) {
  if (!row || row.parentElement.querySelector(':scope > .pc-row-rename')) return null;
  const inp = el('input', { type: 'text', className: 'pc-input pc-node-edit pc-row-rename', value: name, maxLength: max, autocomplete: 'off', spellcheck: false, 'aria-label': label });
  let done = false;
  const finish = (keep, back) => {
    if (done) return;
    done = true;
    const v = inp.value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
    inp.remove(); row.hidden = false;
    if (keep && !v) empty?.();
    else if (keep && v !== name) apply(v);
    if (back) refocus?.();
  };
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();   // a letter typed here runs no command of the app or of the list
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); finish(true, true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false, true); }
  });
  for (const type of ['click', 'dblclick', 'contextmenu']) inp.addEventListener(type, (e) => e.stopPropagation());
  inp.addEventListener('blur', () => finish(true, false));   // the person went somewhere else: the focus goes with them
  row.after(inp); row.hidden = true;
  inp.focus(); inp.select();
  return inp;
}
