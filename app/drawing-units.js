/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-units.js (0.14 MW.256): the unit a drawing and Measure show lengths in. DOM-free. Everything stays millimeters;
 * only the words change (display-units.js fmtShop).
 *
 *   units = { unit: 'mm' | 'in' | 'ftin', style?: 'fraction', step?: 2..64, dual?: true }
 *
 * 0.15 MW.620: a drawing also takes 'cm' and 'm'; the part and Measure also take 'ft' (decimal feet) and 'own', a unit the
 * person named (0.15 MW.745: a drawing takes these two as well): { unit: 'own', name, mark, mm (millimeters in one) }.
 *
 * drawing.units is the choice for every sheet of a drawing (absent = millimeters); a dimension's own `units` replaces it
 * for that dimension. part.measureUnits / assembly.measureUnits is Measure's choice (absent = the drawing's).
 * `dual` adds the other unit in square brackets (inches beside millimeters, millimeters beside inches).
 */
import { fmtShop, onStep, FRACTION_STEPS, INCH } from './display-units.js';

export { FRACTION_STEPS };
/** The choices a person is offered. */
export const CHOICES = ['mm', 'cm', 'm', 'ft', 'in', 'infrac', 'ftin'];   // 0.15 MW.745: a sheet takes decimal feet too, and a unit of one's own ('own')
export const isInch = (u) => !!u && (u.unit === 'in' || u.unit === 'ftin');
/** 0.15 MW.620: the plain decimal units beside millimeters: cm, m, decimal feet and a unit of one's own. */
export const PICK_MM = Object.freeze({ cm: 10, m: 1000, ft: 304.8 });
/** Millimeters in one of a plain decimal unit, else 0 (millimeters, inches, feet and inches). */
export const perOf = (u) => (!u ? 0 : u.unit === 'own' ? u.mm || 0 : PICK_MM[u.unit] || 0);
export const isMetricPick = (u) => perOf(u) > 0;
export const markFor = (u) => (!u ? 'mm' : u.unit === 'own' ? u.mark : u.unit);
export const MEASURE_CHOICES = ['mm', 'cm', 'm', 'ft', 'in', 'infrac', 'ftin'];
export const OWN_MM = Object.freeze([0.001, 1e6]);
/** A named unit checked and tidied → { name, mark, mm }, or null. */
export function readOwnUnit(v) {
  if (!v || typeof v !== 'object') return null;
  const clean = (s, n) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n) : '');
  const name = clean(v.name, 24), mark = clean(v.mark, 8), mm = Number(v.mm);
  return name && mark && mm >= OWN_MM[0] && mm <= OWN_MM[1] ? { name, mark, mm } : null;
}
const isFraction = (u) => isInch(u) && u.style === 'fraction';

/** A saved units object checked and tidied → a new object, or null when it is not one. */
export function readUnits(v, metric = false) {   // metric (0.15 MW.620): the decimal places of the part's unit count too (never a drawing's)
  if (!v || typeof v !== 'object' || !['mm', 'cm', 'm', 'ft', 'in', 'ftin', 'own'].includes(v.unit)) return null;
  if (v.style !== undefined && v.style !== 'decimal' && v.style !== 'fraction') return null;
  if (v.step !== undefined && !FRACTION_STEPS.includes(v.step)) return null;
  const own = v.unit === 'own' ? readOwnUnit(v) : null;
  if (v.unit === 'own' && !own) return null;
  const out = { unit: v.unit, ...own };
  if ((v.unit === 'in' || v.unit === 'ftin') && v.style === 'fraction') { out.style = 'fraction'; out.step = v.step || 16; }
  if (v.dual === true) out.dual = true;
  if (metric && Number.isInteger(v.places) && v.places >= 0 && v.places <= 4) out.places = v.places;   // 0.15 MW.620: decimal places kept with the part's unit (absent = as before)
  return out;
}
export const choiceOf = (u) => (!u || u.unit === 'mm' ? 'mm' : perOf(u) || u.unit === 'own' ? u.unit : u.unit === 'ftin' ? 'ftin' : u.style === 'fraction' ? 'infrac' : 'in');
export function unitsFor(choice, step = 16, dual = false, own = null) {
  const base = choice === 'own' && readOwnUnit(own) ? { unit: 'own', ...readOwnUnit(own) } : PICK_MM[choice] ? { unit: choice } : choice === 'in' ? { unit: 'in' } : choice === 'infrac' ? { unit: 'in', style: 'fraction', step } : choice === 'ftin' ? { unit: 'ftin', style: 'fraction', step } : { unit: 'mm' };
  return dual ? { ...base, dual: true } : base;
}
/** Plain millimeters, as every drawing was before: null; else the units. */
export const plain = (u) => (u && (u.unit !== 'mm' || u.dual) ? u : null);
/** Does this drawing show anything other than plain millimeters? (An older PartCraft would print millimeters.) */
export const drawingUsesUnits = (d) => !!(d && (plain(d.units) || d.dims?.some((m) => plain(m.units))));
/** 0.15 MW.620: centimeters or meters on a sheet or a dimension? (An older PartCraft refuses such a drawing, so the file says it is newer.) */
export const drawingUsesMetric = (d) => { const metric = (u) => u?.unit === 'cm' || u?.unit === 'm'; return !!d && (metric(d.units) || !!d.dims?.some((m) => metric(m.units)) || !!d.sheets?.some((s) => metric(s.units) || s.dims?.some((m) => metric(m.units)))); };
/** 0.15 MW.745: decimal feet or a named unit on a sheet or a dimension? (An older PartCraft refuses such a drawing.) */
export const drawingUsesFeetOwn = (d) => { const has = (u) => u?.unit === 'ft' || u?.unit === 'own'; return !!d && (has(d.units) || !!d.dims?.some((m) => has(m.units)) || !!d.sheets?.some((s) => has(s.units) || s.dims?.some((m) => has(m.units)))); };
/** A dimension's units → { units (null = plain millimeters), mark (its unit is not the sheet's family: say which) }. */
export function unitsOfDim(drawing, m) {
  const sheet = drawing?.units || null, own = m?.units || null, u = own || sheet;
  const family = (x) => (isInch(x) ? 'in' : x?.unit || 'mm');   // 0.15 MW.620: a cm figure on an mm sheet names its unit too
  const mark = !!own && family(own) !== family(sheet);
  return { units: mark ? u : plain(u), mark };   // a millimeter figure among inches is converted to nothing, but still named
}

const mmWords = (mm, dec) => fmtShop(mm, { unit: 'mm', dec });
/* 0.15 MW.620: a figure in cm, m, ft or a unit of one's own: the dimension's decimals, else trimmed (to 0.01 mm or finer). */
const AUTO_DP = { cm: 3, m: 5, ft: 4 };
const pickWords = (mm, u, dec) => { const v = mm / perOf(u); const s = dec !== undefined ? v.toFixed(dec) : String(Number(v.toFixed(AUTO_DP[u.unit] ?? 4))); return /^-[0.]+$/.test(s) ? s.slice(1) : s; };
const inWords = (mm, u, dec) => fmtShop(mm, { unit: u.unit, style: u.style, step: u.step, dec });
const isZero = (s) => !/[1-9]/.test(s);

/**
 * One length as a figure. opts: { dec (the dimension's own decimals), sym ('R', 'Ø'), mark (say the unit of a bare
 * number), exact (a fraction may not round it: used under a tolerance) }. → e.g. "Ø0.500 [Ø12.7]"
 */
export function figure(mm, u, { dec, sym = '', mark = false, exact = false } = {}) {
  if (perOf(u)) {
    const main = sym + pickWords(mm, u, dec) + (mark ? ' ' + markFor(u) : '');
    return u.dual ? main + ' [' + sym + fmtShop(mm, { unit: 'in' }) + ']' : main;
  }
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

/**
 * MW.385: how a drawing writes its figures. Each setting is its own key; absent = what the standard says (ISO figures as
 * they always were). → { level (text level in a break of the line), comma, trim (no zeros after the mark), asme (no zero
 * before the mark in inches) }. `appLang` is the app's language, for the decimal mark "by the language".
 */
export function dimRules(d, appLang = 'en') {
  const asme = d?.standard === 'asme';
  const level = d?.dimText ? d.dimText === 'level' : asme;
  return { level, comma: d?.decimal === 'comma' || (d?.decimal === 'lang' && commaLang(d.language || appLang)), trim: d?.zeros === 'trim', asme };
}
/** Does this language write a comma for the decimal mark? */
export function commaLang(code) { try { return new Intl.NumberFormat(code).format(1.5).includes(','); } catch { return false; } }
/** A figure (or a callout's words) written by those rules. Only digits next to a point change; typed words are never passed in. */
export function styleFigure(text, rules, inch = false) {
  let s = String(text);
  if (!rules) return s;
  if (rules.trim) s = s.replace(/(\d*\.\d*?)0+(?![\d])/g, '$1').replace(/(\d)\.(?![\d])/g, '$1');
  if (rules.asme && inch) s = noLeadZero(s);
  if (rules.comma) s = s.replace(/(\d)\.(?=\d)/g, '$1,').replace(/(^|[^\d.,])\.(?=\d)/g, '$1,');
  return s;
}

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
  const metric = zero ? '0' : sign + trim(perOf(u) ? mm / perOf(u) : mm);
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
  const metric = [hi, lo].map((v) => trim(perOf(u) ? v / perOf(u) : v));
  const [main, other] = isInch(u) ? [inch, metric] : [metric, inch];
  return main.map((w, i) => sym + w + (u?.dual ? ' [' + sym + other[i] + ']' : ''));
}

/** What a fraction rounded away: the length in decimal inches and millimeters, or null when the figure states it exactly. */
export function roundedFrom(mm, u) {
  if (!isFraction(u) || onStep(mm, u.step)) return null;
  return { inch: String(Number((mm / INCH).toFixed(5))), mm: String(Number(mm.toFixed(4))) };
}
