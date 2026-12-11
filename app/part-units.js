/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-units.js — the unit a part shows and takes sizes in (0.14 MW.358). DOM-free. Everything stays millimeters inside;
 * this is the one funnel the size boxes, the sketch dimension box and its labels, and the parameter list go through.
 *
 *   part.sizeUnits = { unit: 'mm' | 'in' | 'ftin', style?: 'fraction', step?: 2..64 }   (absent = millimeters; no file version:
 *   it changes no geometry, an older reader ignores the key and shows millimeters)
 *
 *   use(part) / useUnits(u)   the unit the boxes follow now (the app calls it when a part is shown or its unit is changed)
 *   show(mm, kind)            a number for a box: kind 'length' in the unit (no marks in a decimal; a fraction carries "), others as is
 *   read(text, kind)          readSize with a bare number taken in the part's unit; a number with a unit is taken as typed
 *   label(mm)                 a length with its unit mark, for a dimension drawn on the sketch
 *   lastUnit() / rememberUnit(u)   the unit picked last, for a new part (kept by the caller in its settings)
 * Scripts and the assistant tools keep millimeters.
 */
import { readSize } from './typed-size.js';
import { fmtShop, INCH } from './display-units.js';
import { readUnits, plain } from './drawing-units.js';

let active = null;
export const useUnits = (u) => { active = plain(readUnits(u)); return active; };
export const use = (part) => useUnits(part?.sizeUnits);
export const current = () => active;
export const isInches = (u = active) => !!u && u.unit !== 'mm';

/** A number for a size box. A length in inches is decimal (up to 4 places, trailing zeros trimmed) or a fraction. */
export function show(mm, kind = 'length', u = active) {
  if (!Number.isFinite(mm)) return '';
  if (kind !== 'length' || !u) return String(Number(mm.toFixed(6)));
  // a fraction is the nearest step; the part keeps its exact size until the box is edited
  if (u.style === 'fraction') return fmtShop(mm, { unit: u.unit, style: 'fraction', step: u.step });
  return u.unit === 'ftin' ? fmtShop(mm, { unit: 'ftin', dec: 3 }) : decimal(mm);
}
const decimal = (mm) => String(Number((mm / INCH).toFixed(4)));

/** Typed text → { ok, value (mm), why }. */
export function read(text, kind = 'length', u = active) {
  const t = String(text ?? '').trim();
  if (!u || kind !== 'length') return readSize(t, { kind });
  return readSize(t, { kind, bare: INCH });
}

/** A length drawn on a sketch: inches carry ", millimeters stay as the number alone. */
export function label(mm, u = active) {
  if (!u) return null;
  const s = show(mm, 'length', u);
  return u.style === 'fraction' || u.unit === 'ftin' ? s : s + '"';
}

/** The unit's choices for the Part units box → a units object. */
export function unitsFor(choice, step = 16) {
  if (choice === 'in') return { unit: 'in' };
  if (choice === 'infrac') return { unit: 'in', style: 'fraction', step };
  if (choice === 'ftin') return { unit: 'ftin', style: 'fraction', step };
  return null;
}
export function choiceOf(u) { return !u || u.unit === 'mm' ? 'mm' : u.unit === 'ftin' ? 'ftin' : u.style === 'fraction' ? 'infrac' : 'in'; }

const KEY = 'partcraft.lastUnits';
/** The unit picked last in this browser (or Studio profile) → a units object, or null for millimeters. */
export function lastUnits() {
  try { const u = readUnits(JSON.parse(globalThis.localStorage?.getItem(KEY) || 'null')); return u && u.unit !== 'mm' ? u : null; } catch { return null; }
}
export function rememberUnits(u) {
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(u && u.unit !== 'mm' ? u : { unit: 'mm' })); } catch { /* private window: not kept */ }
}
/** A new part starts in the unit picked last. */
export function startIn(part) { const u = lastUnits(); if (u) part.sizeUnits = u; else delete part.sizeUnits; return part; }
