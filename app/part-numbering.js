/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-numbering.js — the part numbers of an assembly, given from one scheme (0.14 MW.170; DOM-free).
 *
 *   asm.numbering = { prefix, digits, next, suffix, auto }   saved with the assembly; absent = no scheme (no file version
 *       change: an older PartCraft opens the file and drops the key). prefix and suffix ≤ 20 characters, digits 1–8,
 *       next a whole number from 0, auto = parts added from then on are numbered at once.
 *
 * A part's number is the one typed in the assembly, else its own Part number field (bom.js bomRows). Numbers are compared as
 * whole strings without regard to case, and a number a part already has is never given again. A number longer than the
 * 40 characters a part number may have is not given at all (cut short it could repeat).
 */
import { standardText } from './part-props.js';

export const MAX_AFFIX = 20, MAX_DIGITS = 8, MAX_NUMBER = 40, MAX_NEXT = 1e15;
export const NUMBERING_DEFAULTS = () => ({ prefix: '', digits: 4, next: 1, suffix: '', auto: false });

const affix = (s) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, MAX_AFFIX) : '');

/** asm.numbering of an untrusted file → a clean scheme, or null. A bad value takes its default. */
export function readNumbering(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (!['prefix', 'digits', 'next', 'suffix', 'auto'].some((k) => raw[k] !== undefined)) return null;
  const d = NUMBERING_DEFAULTS();
  return {
    prefix: affix(raw.prefix),
    digits: Number.isInteger(raw.digits) && raw.digits >= 1 && raw.digits <= MAX_DIGITS ? raw.digits : d.digits,
    next: Number.isInteger(raw.next) && raw.next >= 0 && raw.next <= MAX_NEXT ? raw.next : d.next,
    suffix: affix(raw.suffix),
    auto: raw.auto === true,
  };
}

/** Number n in the scheme. More digits than asked for are written in full. Spaces at the ends are not part of a number. */
export const formatNumber = (s, n) => (s.prefix + String(n).padStart(s.digits, '0') + s.suffix).trim();

/** The number a part has: typed in the assembly, else its own Part number field. */
export const numberOf = (p) => p.number || standardText(p.part, 'number').slice(0, MAX_NUMBER);

/** Every number in use, lower case. A part's own field counts too, even under a typed number. */
export function usedNumbers(asm) {
  const used = new Set();
  for (const p of Object.values(asm.parts)) {
    for (const v of [p.number, standardText(p.part, 'number').slice(0, MAX_NUMBER)]) if (v) used.add(v.toLowerCase());
  }
  return used;
}

/** The next free number from `from` → { number, n }, or null when it would be too long. */
function free(scheme, used, from) {
  // at most used.size numbers can be taken, so one of used.size + 1 tries is free
  for (let n = from, tries = 0; tries <= used.size; n++, tries++) {
    const number = formatNumber(scheme, n);
    if (number.length > MAX_NUMBER || n > MAX_NEXT) return null;
    if (!used.has(number.toLowerCase())) return { number, n };
  }
  return null;
}

/** What nextNumber would answer, changing nothing (the example in the Numbering window). */
export function peekNumber(asm, scheme = asm.numbering) {
  return scheme ? free(scheme, usedNumbers(asm), scheme.next)?.number ?? null : null;
}

/** The next free number of the assembly's scheme, moving `next` past it; null without a scheme or room. */
export function nextNumber(asm, used = usedNumbers(asm)) {
  const s = asm.numbering;
  if (!s) return null;
  const got = free(s, used, s.next);
  if (!got) return null;
  s.next = got.n + 1;
  used.add(got.number.toLowerCase());
  return got.number;
}

/** Number the parts of `pids` that have none, in that order → [{ pid, number }]. */
export function giveNumbers(asm, pids) {
  const used = usedNumbers(asm), given = [];
  for (const pid of pids) {
    const p = asm.parts[pid];
    if (!p || numberOf(p)) continue;
    const number = nextNumber(asm, used);
    if (number === null) break;
    p.number = number;
    given.push({ pid, number });
  }
  return given;
}

/** The parts of `pids` still without a number. */
export const unnumbered = (asm, pids) => pids.filter((pid) => asm.parts[pid] && !numberOf(asm.parts[pid]));

/**
 * With `auto` on: number the parts that were not there before an edit (`had` = the part ids before it). Parts that came in
 * as part of a sub-assembly are left: their file holds their numbers, and an update of it would put them back.
 */
export function numberNewParts(asm, had) {
  if (!asm.numbering?.auto) return [];
  const own = new Set(asm.instances.filter((i) => !i.sub).map((i) => i.part));
  return giveNumbers(asm, Object.keys(asm.parts).filter((pid) => !had.has(pid) && own.has(pid)));
}

/** The ids of the rows (bom.js bomRows) whose number another part has too. */
export function sharedNumbers(rows) {
  const by = new Map();
  for (const r of rows) if (r.number) by.set(r.number.toLowerCase(), [...(by.get(r.number.toLowerCase()) || []), r.pid]);
  return new Set([...by.values()].filter((v) => v.length > 1).flat());
}
