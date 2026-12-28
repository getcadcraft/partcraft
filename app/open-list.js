/* SPDX-License-Identifier: Apache-2.0 */
/**
 * open-list.js: several chosen or dropped files opened one after another, each in its own tab (DOM-free; 0.16 MW.1556).
 * The work of opening one file is the caller's (files-ui.js): this is the order, the limit, the files already open and the report.
 *
 * runOpenList(files, d) with d:
 *   tabs()      false when the app has no tabs (inside another program): only the first file opens
 *   find(f)     -> Promise<tab id | null>: the open tab that holds this very file (handle or path); null when unknown
 *   room()      whether one more file fits
 *   open(f)     -> Promise<{ok, id, why}>: opens one file and waits for it
 *   show(id)    -> Promise: bring a tab to the front
 * -> {opened: [name], already: [name], failed: [{name, why}], full: [name], left: [name]}
 */
export async function runOpenList(files, d) {
  const r = { opened: [], already: [], failed: [], full: [], left: [] };
  const list = [...files].filter(Boolean);
  let first = null, old = null;
  for (let i = 0; i < list.length; i++) {
    const f = list[i], name = f.name || '';
    if (!d.tabs() && i > 0) { r.left.push(name); continue; }
    const at = d.tabs() ? await d.find(f) : null;
    if (at) { r.already.push(name); old = old || at; continue; }
    if (d.tabs() && !d.room()) { r.full.push(name); continue; }
    let got;
    try { got = await d.open(f); } catch (err) { got = { ok: false, why: String(err?.message || err) }; }
    if (got?.ok) { r.opened.push(name); first = first || got.id; } else r.failed.push({ name, why: got?.why || '' });
  }
  const front = first || old;
  if (front && d.tabs()) await d.show(front);
  return r;
}

/** The report as lines of words. `plain`: nothing but "n opened" to say, so one status line is enough. */
export function openListLines(r, t, max) {
  const lines = [];
  const names = (a) => a.join(', ');
  if (r.opened.length) lines.push(t('openlist.opened', { n: r.opened.length }));
  if (r.already.length) lines.push(t('openlist.already', { names: names(r.already) }));
  for (const f of r.failed) lines.push(f.why ? t('openlist.failed', { name: f.name, why: f.why }) : t('openlist.not_opened', { name: f.name }));
  if (r.full.length) lines.push(t('openlist.full', { n: max, names: names(r.full) }));
  if (r.left.length) lines.push(t('openlist.one_only', { names: names(r.left) }));
  return { lines, plain: lines.length === 1 && r.opened.length > 0 };
}
