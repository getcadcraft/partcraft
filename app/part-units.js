/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-units.js — the unit a part shows and takes sizes in (0.14 MW.358). DOM-free. Everything stays millimeters inside;
 * this is the one funnel the size boxes, the sketch dimension box and its labels, and the parameter list go through.
 *
 *   0.15 MW.620: unit 'ft' (decimal feet) and 'own' ({ name, mark, mm }) too; part.sketchGrid = { step (mm), every } (sketch-grid.js)
 *   part.sizeUnits = { unit: 'mm' | 'cm' | 'm' | 'ft' | 'in' | 'ftin' | 'own', style?: 'fraction', step?: 2..64 }   (absent = millimeters; no file version:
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
import { readUnits, plain, PICK_MM, perOf, markFor } from './drawing-units.js';
import { readGrid } from './sketch-grid.js';

let active = null, activePlaces = null;   // activePlaces: 0.15 MW.620, decimal places kept with the part (null = as before); a millimeter part may carry it too
export const useUnits = (u) => { const r = readUnits(u, true); active = plain(r); activePlaces = r && r.places !== undefined ? r.places : null; return active; };
export const places = () => activePlaces;
let grid = null;   // 0.15 MW.620: the part's own grid spacing
export const use = (part) => { grid = readGrid(part?.sketchGrid); return useUnits(part?.sizeUnits); };
export const ownGrid = () => grid;
export const current = () => active;
export const isInches = (u = active) => !!u && (u.unit === 'in' || u.unit === 'ftin');
export const isMetric = (u = active) => perOf(u) > 0;   // 0.15 MW.620: a plain decimal unit: cm, m, decimal feet or one's own
/** Millimeters in one of the part's units (1 for millimeters), exact: 10 and 1000, 25.4 for inches. */
export const perUnit = (u = active) => (!u || u.unit === 'mm' ? 1 : perOf(u) || INCH);
/** The unit's mark: mm, cm, m, ft, in or one's own (feet-inches carries its own). */
export const markOf = (u = active) => (!u || u.unit === 'mm' ? 'mm' : u.unit === 'ftin' ? '' : markFor(u));

/** FX.1206: a field label written "(mm)" follows the part's unit: "Depth (mm)" → "Depth (cm)", "(in)", "(ft-in)". Millimeters stay as written. */
export function unitLabel(label, u = active) {
  if (!u || u.unit === 'mm' || typeof label !== 'string') return label;
  const mark = u.unit === 'ftin' ? 'ft-in' : markFor(u);
  return label.replace(/\(mm(?=[\s,)])/g, '(' + mark);
}

/** The unit keys the number pad shows for a box of this kind (numpad.js, data-numpad-units). */
export function padUnits(kind = 'length', u = active) {
  if (kind === 'angle') return '°';
  if (kind !== 'length') return '';
  if (!u || u.unit === 'mm') return 'mm in';
  if (u.unit === 'ft' || u.unit === 'ftin') return '\' "';
  return u.unit === 'in' ? 'in mm' : u.unit === 'own' ? u.mark : u.unit + ' mm';
}

/** A number for a size box. A length in inches is decimal (up to 4 places, trailing zeros trimmed) or a fraction. */
export function show(mm, kind = 'length', u = active) {
  if (!Number.isFinite(mm)) return '';
  const pl = u ? u.places : activePlaces;   // 0.15 MW.620: set places show padded (2.540); absent = trimmed as before
  if (kind !== 'length' || !u) return pl !== undefined && pl !== null && kind === 'length' ? mm.toFixed(pl) : String(Number(mm.toFixed(6)));
  if (pl !== undefined && pl !== null && !(u.style === 'fraction')) return u.unit === 'ftin' ? fmtShop(mm, { unit: 'ftin', dec: pl }) : (mm / perUnit(u)).toFixed(pl);
  if (u.unit === 'cm' || u.unit === 'm') return String(Number((mm / PICK_MM[u.unit]).toPrecision(12)) + 0);   // exact: ten or a thousand millimeters, no 0.30000000000000004
  if (isMetric(u)) return String(Number((mm / perOf(u)).toFixed(u.unit === 'ft' ? 6 : 8)) + 0);   // decimal feet, one's own unit
  // a fraction is the nearest step; the part keeps its exact size until the box is edited
  if (u.style === 'fraction') return fmtShop(mm, { unit: u.unit, style: 'fraction', step: u.step });
  return u.unit === 'ftin' ? fmtShop(mm, { unit: 'ftin', dec: 3 }) : decimal(mm);
}
const decimal = (mm) => String(Number((mm / INCH).toFixed(4)));

/** 0.15 MW.620: "2 hand" typed in a length box of a unit of one's own → "2" (the mark is not an equation's word). */
export function unmark(t, kind = 'length', u = active) {
  if (u?.unit !== 'own' || kind !== 'length' || !t.toLowerCase().endsWith(u.mark.toLowerCase())) return t;
  const rest = t.slice(0, -u.mark.length).trim();
  return /[0-9.)]$/.test(rest) ? rest : t;
}
/** Typed text → { ok, value (mm), why }. */
export function read(text, kind = 'length', u = active) {
  const t = unmark(String(text ?? '').trim(), kind, u);
  if (!u || kind !== 'length') return readSize(t, { kind });
  return readSize(t, { kind, bare: perUnit(u) });
}

/** A length drawn on a sketch: inches carry ", millimeters stay as the number alone. */
export function label(mm, u = active) {
  if (!u) return null;
  const s = show(mm, 'length', u);
  if (isMetric(u)) return s + ' ' + markFor(u);
  return u.style === 'fraction' || u.unit === 'ftin' ? s : s + '"';
}

/** 0.15 MW.620: lengths (pow 1), areas (2) and volumes (3) of the facts and face panels, in the part's unit; millimeters as before
 *  (`plainMm` writes the number). Several values share one mark: "1 × 2 × 3 cm". */
export function measureWords(values, pow, plainMm, u = active) {
  const list = Array.isArray(values) ? values : [values], sup = ['', '', '²', '³'][pow];
  if (!u) return list.map(plainMm).join(' × ') + ' mm' + sup;
  const k = perUnit(u) ** pow, mark = u.unit === 'ftin' ? 'in' : markOf(u);
  const word = (v) => (pow === 1 && u.places !== undefined ? (v / k).toFixed(u.places) : String(Number((v / k).toPrecision(6)) + 0));
  return list.map(word).join(' × ') + ' ' + mark + sup;
}

/** The unit's choices for the Part units box → a units object. */
export function unitsFor(choice, step = 16, places, own = null) {
  const pl = Number.isInteger(places) && places >= 0 && places <= 4 ? { places } : {};   // 0.15 MW.620
  if (PICK_MM[choice]) return { unit: choice, ...pl };
  if (choice === 'own') return own ? { unit: 'own', name: own.name, mark: own.mark, mm: own.mm, ...pl } : null;
  if (choice === 'in') return { unit: 'in', ...pl };
  if (choice === 'infrac') return { unit: 'in', style: 'fraction', step, ...pl };
  if (choice === 'ftin') return { unit: 'ftin', style: 'fraction', step, ...pl };
  return pl.places !== undefined ? { unit: 'mm', ...pl } : null;
}
export function choiceOf(u) { return !u || u.unit === 'mm' ? 'mm' : perOf(u) || u.unit === 'own' ? u.unit : u.unit === 'ftin' ? 'ftin' : u.style === 'fraction' ? 'infrac' : 'in'; }

// ── 0.15 MW.745: lengths in the assembly's panels and in Manufacture. Stored values stay millimeters; these only convert words. ──
// kinds: 'len' | 'area' | 'vol' (the part's unit), 'feed' (mm/min and mm per tooth: inches when the part is in inches or feet,
// else millimeters as before), 'speed' (m/min → ft/min likewise), 'cm3' (volume written in cm³ → in³ likewise).
export const isImperial = (u = active) => !!u && (u.unit === 'in' || u.unit === 'ftin' || u.unit === 'ft');
export const isMm = (u = active) => !u || u.unit === 'mm';
const MARK_IN = (u) => (u.unit === 'ftin' ? 'in' : markOf(u));
function factorOf(kind, u) {
  if (kind === 'feed') return isImperial(u) ? INCH : 1;
  if (kind === 'speed') return isImperial(u) ? 0.3048 : 1;
  if (kind === 'cm3') return isImperial(u) ? 16.387064 : 1;
  if (kind === 'area') return perUnit(u) ** 2;
  if (kind === 'vol') return perUnit(u) ** 3;
  return perUnit(u);
}
/** One number of that kind, converted and written (no unit mark). Millimeters: written to `dp` places, trailing zeros trimmed. */
export function num(v, kind = 'len', u = active, dp = 3) {
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v ?? '');
  if (isMm(u)) return String(+n.toFixed(dp));
  const k = factorOf(kind, u);
  if (k === 1) return String(+n.toFixed(dp));
  if (kind === 'len' && u.places !== undefined) return (n / k).toFixed(u.places);
  return String(Number((n / k).toPrecision(6)) + 0);
}
// the unit words a sentence or a label carries: millimeters as the languages write them, and the three per-something forms
const WORD = /(?<![\p{L}])(cm³|m\/min|(?:mm|мм|مم)(?:\/min|\/tooth|²|³)?)(?![\p{L}])/gu;
function markFor2(word, u) {
  if (word === 'm/min') return isImperial(u) ? 'ft/min' : word;
  if (word === 'cm³') return isImperial(u) ? 'in³' : word;
  const tail = word.slice(2);
  if (tail === '/min' || tail === '/tooth') return isImperial(u) ? 'in' + tail : word;
  return MARK_IN(u) + tail;
}
/** A label or a sentence with no numbers of its own: "Feed (mm/min)" → "Feed (in/min)". */
export const words = (text, u = active) => (isMm(u) || typeof text !== 'string' ? text : text.replace(WORD, (w) => markFor2(w, u)));
/** A finished sentence with numbers before their unit ("12 × 8 mm", "0.5 mm/tooth"): both converted. Not for text that holds names. */
export function sentence(text, u = active) {
  if (isMm(u) || typeof text !== 'string') return text;
  const list = /(?<![\p{L}\p{N}_.])(-?\d+(?:\.\d+)?(?:\s*(?:×|,|–| to )\s*-?\d+(?:\.\d+)?)*)(\s*)(cm³|m\/min|(?:mm|мм|مم)(?:\/min|\/tooth|²|³)?)(?![\p{L}])/gu;
  return words(text.replace(list, (all, nums, gap, word) => {
    const kind = word === 'm/min' ? 'speed' : word === 'cm³' ? 'cm3' : /\/(min|tooth)$/.test(word) ? 'feed' : word.endsWith('²') ? 'area' : word.endsWith('³') ? 'vol' : 'len';
    return nums.replace(/-?\d+(?:\.\d+)?/g, (n) => num(n, kind, u)) + gap + markFor2(word, u);
  }), u);
}
/**
 * A language-file sentence with lengths in it: t(key, params) where `kinds` says which params are lengths ({ d: 'len' }).
 * The words around them are converted, names and other params are put in afterwards, so they are never touched.
 * A param may hold several numbers ("3 × 4"). Millimeters: exactly t(key, params).
 */
export function say(t, key, params = {}, kinds = {}, u = active) {
  if (isMm(u)) return t(key, params);
  const holes = {};
  for (const [k, v] of Object.entries(params)) holes[k] = kinds[k] || typeof v === 'string' ? '\u0001' + k + '\u0001' : v;
  const tpl = t(key, holes);
  if (!WORD.test(tpl)) { WORD.lastIndex = 0; return t(key, params); }   // a language with its own word for the millimeter keeps millimeters, number and word together
  WORD.lastIndex = 0;
  return words(tpl, u).replace(/\u0001(\w+)\u0001/g, (all, k) => (kinds[k] ? String(params[k]).replace(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/g, (n) => num(n, kinds[k], u, 12)) : params[k]));
}
/** A millimeter value for a number box that was a type="number" box: its text, and what typed text means (NaN when it is nothing). */
export function boxText(v, kind = 'len', u = active) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  if (isMm(u) || factorOf(kind, u) === 1) return String(v);
  if (kind !== 'len') return num(n, kind, u);
  const s = show(n, 'length', u);
  return n !== 0 && !/[1-9]/.test(s) ? num(n, kind, u) : s;
}
export function boxMm(text, kind = 'len', u = active) {
  const s = String(text ?? '').trim();
  if (isMm(u) || factorOf(kind, u) === 1) return Number(s);
  if (s === '') return NaN;
  if (kind === 'len') { const r = read(s, 'length', u); return r.ok ? r.value : NaN; }
  return Number((Number(s) * factorOf(kind, u)).toPrecision(15));
}
/** Make a type="number" box take the unit: text (so 1/4 and 2 in can be typed) when the unit is not millimeters. */
export function boxFor(input, v, kind = 'len', u = active) {
  if (!isMm(u) && factorOf(kind, u) !== 1) { input.type = 'text'; input.value = boxText(v, kind, u); input.inputMode = 'decimal'; input.dataset.unit = kind === 'len' ? MARK_IN(u) : markFor2(kind === 'speed' ? 'm/min' : 'mm/min', u); }
  return input;
}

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
