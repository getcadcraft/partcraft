/* SPDX-License-Identifier: Apache-2.0 */
/**
 * weld-order.js — the welding order of a Weld step's joints (DOM-free). A person orders the list; nothing is worked out.
 *
 * The step may carry `order`: joint keys (weld-joints.js, jointKey), written only once the person has moved a joint. The
 * welding order is the ticked joints named there, in that order, then the other ticked joints in the order they are found.
 * A key whose joint is gone is skipped, not dropped, so the joint takes its place again when it comes back.
 *
 * A joint here: { key, on } (on = ticked), as the rebuild lists them.
 */

/** The ticked joints in welding order. */
export function orderJoints(joints, order) {
  const on = new Map(joints.filter((j) => j.on).map((j) => [j.key, j]));
  const out = [];
  for (const key of order || []) {
    const j = on.get(key);
    if (j) { out.push(j); on.delete(key); }
  }
  for (const j of joints) if (on.has(j.key)) { out.push(j); on.delete(j.key); }
  return out;
}

/**
 * The new full `order` list after the ticked joint `key` moves one step (`by` = -1 earlier, 1 later), or null when it cannot
 * (not ticked, or already at that end). The joint changes places with its ticked neighbor; unticked and gone keys stay put.
 * `most` bounds the list: beyond it, the oldest keys of joints that are gone are let go.
 */
export function moveJoint(order, joints, key, by, most = 1000) {
  const seen = orderJoints(joints, order).map((j) => j.key);
  const at = seen.indexOf(key), to = at + Math.sign(by);
  if (at < 0 || to === at || to < 0 || to >= seen.length) return null;
  const full = [...new Set([...(order || []), ...joints.map((j) => j.key)])];
  const a = full.indexOf(key), b = full.indexOf(seen[to]);
  // the joints not yet named were added in the order they are found, so `full` still reads as the welding order stands
  [full[a], full[b]] = [full[b], full[a]];
  if (full.length <= most) return full;
  const here = new Set(joints.map((j) => j.key));
  let over = full.length - most;
  return full.filter((k) => here.has(k) || over-- <= 0);
}

// a cell a spreadsheet would read as a formula gets a leading apostrophe; quotes around commas, quotes and line breaks
function cell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

const COLUMNS = ['n', 'kind', 'a', 'b', 'length', 'size'];

/** The CSV of a welding order: `rows` = [{ n, kind, a, b, length, size, process? }] in order, `words` the same keys (column heads). */
export function orderCsv(rows, words) {
  const columns = rows.some((r) => r.process) ? [...COLUMNS, 'process'] : COLUMNS;   // 0.16: no empty column when no process is said
  const lines = [columns.map((k) => cell(words[k])).join(',')];
  for (const r of rows) lines.push(columns.map((k) => cell(r[k])).join(','));
  return lines.join('\r\n') + '\r\n';
}
