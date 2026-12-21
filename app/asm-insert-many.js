/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-insert-many.js — the DOM-free parts of Insert with several files at once (0.16 MW.1019): how many are taken, how a file
 * name reads in the status line, and the sentence at the end. The inserting itself is in assembly-ui.js.
 */
export const INSERT_MAX = 50;

/** The files taken, in the chooser's order, and how many are left out. */
export function splitBatch(files, max = INSERT_MAX) {
  const all = [...files];
  return { take: all.slice(0, max), left: Math.max(0, all.length - max) };
}

/** Text that came from a file (its name, a reader's message), cut to a sane length with no control characters. */
export function cut(s, max) {
  const c = Array.from(String(s ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim());
  return c.length > max ? c.slice(0, max - 1).join('') + '…' : c.join('');
}

/** A file name without the part or assembly ending, for the counter. */
export const partName = (file) => cut(String(file).replace(/(\.partcraft(-asm)?)?\.json$/i, ''), 40);

/** The status line at the end: what went in, what was skipped and why, what was over the limit. */
export function summary(t, { parts, subs, skipped, left }) {
  const out = [];
  if (parts || !subs) out.push(t('app.asm.many.parts', { n: parts }));
  if (subs) out.push(t('app.asm.many.subs', { n: subs }));
  if (skipped.length) out.push(t('app.asm.many.skipped', { list: skipped.map((s) => t('app.asm.many.skip_one', { file: cut(s.file, 60), why: cut(s.why, 160).replace(/[.\s]+$/, '') })).join('; ') }));
  if (left) out.push(t('app.asm.many.left_out', { n: left, max: INSERT_MAX }));
  return out.join(' ');
}
