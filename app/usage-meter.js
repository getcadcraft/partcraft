/* SPDX-License-Identifier: Apache-2.0 */
/**
 * usage-meter.js — 0.16 MW.1593: how full the undo history and the browser storage are. Pure data and arithmetic (no DOM);
 * usage-meter-ui.js draws it. The limits of the undo history come from the history itself (`limit`, `maxBytes`).
 */
export const YELLOW_AT = 0.6;   // yellow from here
export const RED_AT = 0.85;     // red above here
export const STORAGE_EVERY = 30000;   // ms: estimate() is not free
export const MAX_ROWS = 200;
export const BIG_MARKS = 3;

const clamp = (f) => (f > 1 ? 1 : f > 0 ? f : 0);

export const level = (f) => (f > RED_AT ? 'red' : f >= YELLOW_AT ? 'yellow' : 'green');

/** The fuller of steps and bytes, 0 to 1. */
export const undoFull = (steps, bytes, limit, maxBytes) => clamp(Math.max(limit > 0 ? steps / limit : 0, maxBytes > 0 ? bytes / maxBytes : 0));

/** 0 to 1, or null when the browser does not say. */
export const storageFull = (usage, quota) => (Number.isFinite(usage) && Number.isFinite(quota) && quota > 0 ? clamp(usage / quota) : null);

/** Decimal units, so that the history's 96e6 reads as 96 MB. */
export function sizeText(bytes, format = (n, digits) => n.toLocaleString(undefined, { maximumFractionDigits: digits })) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1000) return format(Math.round(n), 0) + ' B';
  if (n < 999500) return format(n / 1000, n < 10000 ? 1 : 0) + ' KB';
  if (n < 999950000) return format(n / 1e6, 1) + ' MB';
  return format(n / 1e9, 1) + ' GB';
}

/**
 * The rows of the step list, newest first: the redo steps (farthest first), then the undo steps with the current one on top.
 * `times` is how often Redo (kind 'redo') or Undo (kind 'undo') brings the document to that step; the current step has 0.
 * The three largest undo steps are marked. `total` is what the undo steps hold.
 */
export function stepList(undoStack, redoStack) {
  const redo = redoStack.map((s, j) => ({ kind: 'redo', times: redoStack.length - j, label: s.label, bytes: s.bytes, current: false, big: false }));
  const n = undoStack.length;
  const undo = [];
  for (let k = 0; k < n; k++) { const s = undoStack[n - 1 - k]; undo.push({ kind: 'undo', times: k, label: s.label, bytes: s.bytes, current: k === 0, big: false }); }
  for (const r of undo.filter((r) => r.bytes > 0).sort((a, b) => b.bytes - a.bytes).slice(0, BIG_MARKS)) r.big = true;
  let rows = redo.concat(undo);
  if (rows.length > MAX_ROWS) {   // the redo rows farthest from here are left out first
    const spare = Math.max(0, MAX_ROWS - undo.length);
    rows = redo.slice(redo.length - spare).concat(undo.slice(0, MAX_ROWS));
  }
  return { rows, count: n, redoCount: redo.length, total: undo.reduce((a, r) => a + r.bytes, 0) };
}
