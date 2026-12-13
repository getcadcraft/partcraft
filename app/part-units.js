/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-units.js — the unit a part shows and takes sizes in (0.14 MW.358). DOM-free. Everything stays millimeters inside;
 * this is the one funnel the size boxes, the sketch dimension box and its labels, and the parameter list go through.
 *
 *   part.sizeUnits = { unit: 'mm' | 'cm' | 'm' | 'in' | 'ftin', style?: 'fraction', step?: 2..64 }   (absent = millimeters; no file version:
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
import { readUnits, plain, PICK_MM } from './drawing-units.js';

let active = null, activePlaces = null;   // activePlaces: 0.15 MW.620, decimal places kept with the part (null = as before); a millimeter part may carry it too
export const useUnits = (u) => { const r = readUnits(u, true); active = plain(r); activePlaces = r && r.places !== undefined ? r.places : null; return active; };
export const places = () => activePlaces;
export const use = (part) => useUnits(part?.sizeUnits);
export const current = () => active;
export const isInches = (u = active) => !!u && (u.unit === 'in' || u.unit === 'ftin');
export const isMetric = (u = active) => !!u && PICK_MM[u.unit] > 0;   // 0.15 MW.620: centimeters or meters
/** Millimeters in one of the part's units (1 for millimeters), exact: 10 and 1000, 25.4 for inches. */
export const perUnit = (u = active) => (!u || u.unit === 'mm' ? 1 : PICK_MM[u.unit] || INCH);
/** The unit's mark: mm, cm, m, in (feet-inches carries its own). */
export const markOf = (u = active) => (!u || u.unit === 'mm' ? 'mm' : u.unit === 'ftin' ? '' : u.unit);

/** A number for a size box. A length in inches is decimal (up to 4 places, trailing zeros trimmed) or a fraction. */
export function show(mm, kind = 'length', u = active) {
  if (!Number.isFinite(mm)) return '';
  const pl = u ? u.places : activePlaces;   // 0.15 MW.620: set places show padded (2.540); absent = trimmed as before
  if (kind !== 'length' || !u) return pl !== undefined && pl !== null && kind === 'length' ? mm.toFixed(pl) : String(Number(mm.toFixed(6)));
  if (pl !== undefined && pl !== null && !(u.style === 'fraction')) return u.unit === 'ftin' ? fmtShop(mm, { unit: 'ftin', dec: pl }) : (mm / perUnit(u)).toFixed(pl);
  if (isMetric(u)) return String(Number((mm / PICK_MM[u.unit]).toPrecision(12)) + 0);   // exact: ten or a thousand millimeters, no 0.30000000000000004
  // a fraction is the nearest step; the part keeps its exact size until the box is edited
  if (u.style === 'fraction') return fmtShop(mm, { unit: u.unit, style: 'fraction', step: u.step });
  return u.unit === 'ftin' ? fmtShop(mm, { unit: 'ftin', dec: 3 }) : decimal(mm);
}
const decimal = (mm) => String(Number((mm / INCH).toFixed(4)));

/** Typed text → { ok, value (mm), why }. */
export function read(text, kind = 'length', u = active) {
  const t = String(text ?? '').trim();
  if (!u || kind !== 'length') return readSize(t, { kind });
  return readSize(t, { kind, bare: perUnit(u) });
}

/** A length drawn on a sketch: inches carry ", millimeters stay as the number alone. */
export function label(mm, u = active) {
  if (!u) return null;
  const s = show(mm, 'length', u);
  if (isMetric(u)) return s + ' ' + u.unit;
  return u.style === 'fraction' || u.unit === 'ftin' ? s : s + '"';
}

/** The unit's choices for the Part units box → a units object. */
export function unitsFor(choice, step = 16, places) {
  const pl = Number.isInteger(places) && places >= 0 && places <= 4 ? { places } : {};   // 0.15 MW.620
  if (choice === 'cm' || choice === 'm') return { unit: choice, ...pl };
  if (choice === 'in') return { unit: 'in', ...pl };
  if (choice === 'infrac') return { unit: 'in', style: 'fraction', step, ...pl };
  if (choice === 'ftin') return { unit: 'ftin', style: 'fraction', step, ...pl };
  return pl.places !== undefined ? { unit: 'mm', ...pl } : null;
}
export function choiceOf(u) { return !u || u.unit === 'mm' ? 'mm' : u.unit === 'cm' || u.unit === 'm' ? u.unit : u.unit === 'ftin' ? 'ftin' : u.style === 'fraction' ? 'infrac' : 'in'; }

const KEY = 'partcraft.lastUnits';
/** The unit picked last in this browser (or Studio profile) → a units object, or null for millimeters. */
export function lastUnits() {
  try { const u = readUnits(JSON.parse(globalThis.localStorage?.getItem(KEY) || 'null'), true); return u && (u.unit !== 'mm' || u.places !== undefined) ? u : null; } catch { return null; }
}
export function rememberUnits(u) {
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(u && (u.unit !== 'mm' || u.places !== undefined) ? u : { unit: 'mm' })); } catch { /* private window: not kept */ }
}
/** A new part starts in the unit picked last. */
export function startIn(part) { const u = lastUnits(); if (u) part.sizeUnits = u; else delete part.sizeUnits; return part; }
