/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-units.js (0.14 MW.256): the unit a drawing and Measure show lengths in. DOM-free. Everything stays millimeters;
 * only the words change (display-units.js fmtShop).
 *
 *   units = { unit: 'mm' | 'in' | 'ftin', style?: 'fraction', step?: 2..64, dual?: true }
 *
 * drawing.units is the choice for every sheet of a drawing (absent = millimeters); a dimension's own `units` replaces it
 * for that dimension. part.measureUnits / assembly.measureUnits is Measure's choice (absent = the drawing's).
 * `dual` adds the other unit in square brackets (inches beside millimeters, millimeters beside inches).
 */
import { fmtShop, onStep, FRACTION_STEPS, INCH } from './display-units.js';

export { FRACTION_STEPS };
/** The choices a person is offered. */
export const CHOICES = ['mm', 'in', 'infrac', 'ftin'];
export const isInch = (u) => !!u && (u.unit === 'in' || u.unit === 'ftin');
/** 0.15 MW.620: centimeters and meters, for a part and Measure only (a drawing keeps mm, in and ft-in). */
export const isMetricPick = (u) => !!u && (u.unit === 'cm' || u.unit === 'm');
export const PICK_MM = Object.freeze({ cm: 10, m: 1000 });
export const MEASURE_CHOICES = ['mm', 'cm', 'm', 'in', 'infrac', 'ftin'];
const isFraction = (u) => isInch(u) && u.style === 'fraction';

/** A saved units object checked and tidied → a new object, or null when it is not one. */
export function readUnits(v, metric = false) {   // metric (0.15 MW.620): cm and m also count (the part's unit and Measure's, never a drawing's)
  if (!v || typeof v !== 'object' || !(['mm', 'in', 'ftin'].includes(v.unit) || (metric && (v.unit === 'cm' || v.unit === 'm')))) return null;
  if (v.style !== undefined && v.style !== 'decimal' && v.style !== 'fraction') return null;
  if (v.step !== undefined && !FRACTION_STEPS.includes(v.step)) return null;
  const out = { unit: v.unit };
  if (v.unit !== 'mm' && v.unit !== 'cm' && v.unit !== 'm' && v.style === 'fraction') { out.style = 'fraction'; out.step = v.step || 16; }
  if (v.dual === true) out.dual = true;
  if (metric && Number.isInteger(v.places) && v.places >= 0 && v.places <= 4) out.places = v.places;   // 0.15 MW.620: decimal places kept with the part's unit (absent = as before)
  return out;
}
export const choiceOf = (u) => (!u || u.unit === 'mm' ? 'mm' : u.unit === 'cm' || u.unit === 'm' ? u.unit : u.unit === 'ftin' ? 'ftin' : u.style === 'fraction' ? 'infrac' : 'in');
export function unitsFor(choice, step = 16, dual = false) {
  const base = choice === 'cm' || choice === 'm' ? { unit: choice } : choice === 'in' ? { unit: 'in' } : choice === 'infrac' ? { unit: 'in', style: 'fraction', step } : choice === 'ftin' ? { unit: 'ftin', style: 'fraction', step } : { unit: 'mm' };
  return dual ? { ...base, dual: true } : base;
}
/** Plain millimeters, as every drawing was before: null; else the units. */
export const plain = (u) => (u && (u.unit !== 'mm' || u.dual) ? u : null);
/** Does this drawing show anything other than plain millimeters? (An older PartCraft would print millimeters.) */
export const drawingUsesUnits = (d) => !!(d && (plain(d.units) || d.dims?.some((m) => plain(m.units))));
/** A dimension's units → { units (null = plain millimeters), mark (its unit is not the sheet's family: say which) }. */
export function unitsOfDim(drawing, m) {
  const sheet = drawing?.units || null, own = m?.units || null, u = own || sheet;
  const mark = !!own && isInch(own) !== isInch(sheet);
  return { units: mark ? u : plain(u), mark };   // a millimeter figure among inches is converted to nothing, but still named
}

const mmWords = (mm, dec) => fmtShop(mm, { unit: 'mm', dec });
const inWords = (mm, u, dec) => fmtShop(mm, { unit: u.unit, style: u.style, step: u.step, dec });
const isZero = (s) => !/[1-9]/.test(s);

/**
 * One length as a figure. opts: { dec (the dimension's own decimals), sym ('R', 'Ø'), mark (say the unit of a bare
 * number), exact (a fraction may not round it: used under a tolerance) }. → e.g. "Ø0.500 [Ø12.7]"
 */
export function figure(mm, u, { dec, sym = '', mark = false, exact = false } = {}) {
  if (!isInch(u)) {
    const main = sym + mmWords(mm, dec) + (mark ? ' mm' : '');
    return u?.dual ? main + ' [' + sym + fmtShop(mm, { unit: 'in' }) + ']' : main;
  }
  let words;
  if (isFraction(u) && exact && !onStep(mm, u.step)) words = fmtShop(mm, { unit: u.unit, dec: 4 }) + (u.unit === 'in' ? '"' : '');
  else words = inWords(mm, u, dec);
  if (mark && !isFraction(u)) words += '"';
  return u.dual ? sym + words + ' [' + sym + mmWords(mm) + ']' : sym + words;
}

/** MW.385: ASME writes an inch figure below one with no zero before the mark: "0.500" → ".500", "-0.25" → "-.25" (a longer number such as 10.5 is left). */
export const noLeadZero = (text) => String(text).replace(/(^|[^0-9.])0\.(?=[0-9])/g, '$1.');

/** A tolerance or a limit in inches: four decimals, three when the fourth is a zero, more when it would read zero. */
function tolInch(mm) {
  const v = mm / INCH;
  let s = v.toFixed(4);
  if (Math.abs(mm) > 1e-9 && isZero(s)) s = v.toFixed(6);
  return /\.\d{3}0$/.test(s) ? s.slice(0, -1) : s;
}
const trim = (v) => String(Number(v.toFixed(4)) + 0);
/** A size tolerance (always decimal, also beside fractions) → [primary words, words of the other unit or null]. */
export function tolWords(mm, u, { signed = false } = {}) {
  const sign = signed && mm > 5e-7 ? '+' : '';
  const zero = Math.abs(mm) < 5e-7;
  const inch = zero ? '0' : sign + tolInch(mm) + (isFraction(u) ? '"' : '');
  const metric = zero ? '0' : sign + trim(mm);
  return isInch(u) ? [inch, u.dual ? metric : null] : [metric, u?.dual ? inch : null];
}
/** The two limits of a toleranced size → [upper, lower], each with the other unit in brackets when dual. */
export function limitWords(hi, lo, u, sym = '') {
  const inch = (() => {
    let a = tolInch(hi), b = tolInch(lo);
    const n = Math.max(a.split('.')[1]?.length || 0, b.split('.')[1]?.length || 0);
    a = (hi / INCH).toFixed(n); b = (lo / INCH).toFixed(n);
    const q = isFraction(u) ? '"' : '';
    return [a + q, b + q];
  })();
  const metric = [trim(hi), trim(lo)];
  const [main, other] = isInch(u) ? [inch, metric] : [metric, inch];
  return main.map((w, i) => sym + w + (u?.dual ? ' [' + sym + other[i] + ']' : ''));
}

/** What a fraction rounded away: the length in decimal inches and millimeters, or null when the figure states it exactly. */
export function roundedFrom(mm, u) {
  if (!isFraction(u) || onStep(mm, u.step)) return null;
  return { inch: String(Number((mm / INCH).toFixed(5))), mm: String(Number(mm.toFixed(4))) };
}
