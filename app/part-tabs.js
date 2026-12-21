/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-tabs.js: several parts and assemblies open in one window, one tab each (DOM-free).
 *
 * The list of tabs, which one is in front, the rules for opening, closing and moving, and the record a tab leaves behind
 * when another one comes to the front (`park`). The window's strip is part-tabs-ui.js; the work of putting a parked file
 * back on screen is partcraft.js (openText and openAssemblyText take the record).
 *
 * A parked file keeps what the file itself is: the part (or assembly) object with its own feature ids, its undo and redo
 * stacks (the history object, whole), the camera, the unsaved mark, the file it is saved to. Nothing of it stays in `ST`.
 */

/** The most tabs open at once: a limit of our own, so a long session cannot run the page out of memory. */
export const MAX_TABS = 12;

/** The record of the tab that is leaving the front. `live` hands over what is on screen now. */
export function park(live) {
  return {
    kind: live.kind, obj: live.obj, history: live.history, cam: live.cam ? JSON.parse(JSON.stringify(live.cam)) : null,
    dirty: !!live.dirty, saveTarget: live.saveTarget || null, docFile: live.docFile || null, asmFile: live.asmFile || null,
    vaultRef: live.vaultRef || null, name: live.name || '',
  };
}

/** A part that was only just made: nothing in it, never changed, no file behind it. Open reuses it instead of leaving it as a neighbor. */
export function pristine(s) {
  return s.kind === 'part' && (!s.dirty || s.fresh) && !s.saveTarget && !s.docFile && !s.vaultRef && !(s.features > 0) && !(s.undoSteps > 0);
}

export class TabList {
  constructor(max = MAX_TABS) { this.max = max; this.list = []; this.active = null; this.seq = 0; }
  get count() { return this.list.length; }
  /** The strip shows with two or more tabs. */
  get shown() { return this.list.length >= 2; }
  get full() { return this.list.length >= this.max; }
  get(id) { return this.list.find((e) => e.id === id) || null; }
  index(id) { return this.list.findIndex((e) => e.id === id); }
  front() { return this.get(this.active); }
  /** A new tab, put in front (after the one that was in front, as a browser does). null when the list is full. */
  add(kind, name = '') {
    if (this.full) return null;
    const e = { id: 't' + (++this.seq), kind, name, parked: null, rec: null };
    const at = this.index(this.active);
    this.list.splice(at < 0 ? this.list.length : at + 1, 0, e);
    this.active = e.id;
    return e;
  }
  /** Take a tab out. Returns the entry that should come to the front instead (the one to its right, else its left), or null when none is left. */
  remove(id) {
    const i = this.index(id);
    if (i < 0) return null;
    this.list.splice(i, 1);
    if (this.active !== id) return this.front();
    const next = this.list[Math.min(i, this.list.length - 1)] || null;
    this.active = next ? next.id : null;
    return next;
  }
  /** Drag: put the tab at a new place (index in the list after it is taken out). */
  move(id, to) {
    const i = this.index(id);
    if (i < 0) return false;
    const j = Math.max(0, Math.min(this.list.length - 1, to));
    if (i === j) return false;
    const [e] = this.list.splice(i, 1);
    this.list.splice(j, 0, e);
    return true;
  }
  /** Ctrl+Tab (by = 1) and Ctrl+Shift+Tab (by = -1): the id of the next tab, round the ends. */
  step(by) {
    const n = this.list.length;
    if (n < 2) return null;
    const i = this.index(this.active);
    return this.list[(((i < 0 ? 0 : i) + by) % n + n) % n].id;
  }
  /** Whether any tab but the one in front holds changes. */
  anyParkedDirty() { return this.list.some((e) => e.id !== this.active && e.parked?.dirty); }
}
