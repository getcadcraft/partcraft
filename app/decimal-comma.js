/* SPDX-License-Identifier: Apache-2.0 */
/**
 * decimal-comma.js — a decimal comma typed in a size box is read as a decimal (MW.1746). A shared reader for typed boxes.
 * The rule holds when the app's language writes decimals with a comma and the setting is on. It does not change how values are shown.
 * Files, scripts and the assistant tools never come here: they keep the point.
 *
 *   writesComma(lang)      does the language write 2,5 for two and a half
 *   useSetting(() => on)   the app's setting
 *   active()               the rule holds now
 *   typed(text)            "2,5" → "2.5": one number with one comma, with or without a unit; anything else as typed
 *   takesNumber(el)        a number box, or a text box marked inputmode decimal or numeric, data-pc-num or data-comma
 *   listParts(text, sep)   a list typed in one box: ";" (or a space) between comma numbers when the rule holds, else split by `sep`
 *   commasAsPoints(text)   in typed points: a comma between two digits is a decimal mark
 *   pointText(text)        one typed point "x; y", "@dx; dy" or "d<a" → as sketch-coords.js reads it
 *   namesPoint(text)       does a size box hold a point rather than one number
 *   commaRows(text)        a typed table or list, its values apart by spaces, ";" or ", ": each one through typed(); what is in brackets stays
 *   shownList(text)        a saved list, whose commas are separators, as the box shows it when the rule holds
 *   says(label)            the label of a box that takes several values, saying ";" goes between them
 *   mount(where)           every <input> that takes a number, in a document or a panel, reads through typed(); a list box marked
 *                          data-comma-rows is rewritten with points when it changes, for a module that cannot import this one (nurbs-ui/)
 */
import { locale, t } from './i18n.js';

export function writesComma(lang = locale()) {
  try { return new Intl.NumberFormat(lang).formatToParts(1.5).some((p) => p.type === 'decimal' && p.value === ','); }
  catch { return false; }
}
let setting = () => true;
export const useSetting = (read) => { setting = read; };
export const enabled = () => setting() !== false;
export const active = () => enabled() && writesComma();

// one number with one comma: after "name =" or "=", a ⌀ or R, a sign; a unit mark after it. "10, 20", "1,2,3" and "max(2,5)" are not.
const ONE = /^\s*(?:(?:[A-Za-z_]\w*\s*)?=\s*)?(?:[⌀Øø]\s*|[Rr]\s*(?=[\d,]))?[-+−]?\s*(?:\d+)?,\d+(?:[eE][-+]?\d+)?(?:\s*[A-Za-zµ°%"'′″”’][A-Za-zµ°%"'′″”’²³·./^\d-]*)?\s*$/;
const FLOAT = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/;
export const typed = (text) => (active() && ONE.test(text) ? String(text).replace(',', '.') : String(text ?? ''));

export function listParts(text, sep = /[\s,;]+/) {
  let s = String(text ?? '').trim();
  if (!active()) return s.split(sep);
  s = s.replace(/[\s,;]+$/, '');   // "0,4, 0,6," ends a list, not a number
  // "2,5; 3", "2,5 3" and "10, 20" are numbers one by one; "1,2,3" stays a list by commas
  const words = s.split(/\s*;\s*|\s*,\s+|\s+/).filter(Boolean);
  if (words.every((w) => ONE.test(w) || FLOAT.test(w))) return words.map(typed);
  return s.includes(';') ? s.split(';').map((p) => typed(p.trim())) : s.split(sep);   // "2,5 mm; 3 mm"
}
export const commasAsPoints = (text) => (active() ? String(text ?? '').replace(/(\d),(?=\d)/g, '$1.') : String(text ?? ''));
export const pointText = (text) => (active() ? commasAsPoints(text).replace(/;/g, ' ').trim() : String(text ?? ''));
export const namesPoint = (text) => /[,<@#]/.test(typed(text)) || (active() && String(text).includes(';'));
export function commaRows(text) {
  let depth = 0;   // inside brackets a comma may part a function's arguments: max( 2,5 )
  return String(text ?? '').replace(/[()\n]|[^\s;()]+/g, (w) => {
    if (w === '(') depth++; else if (w === ')') depth--; else if (w === '\n') depth = 0;
    else if (depth <= 0) return w.endsWith(',') ? typed(w.slice(0, -1)) + ',' : typed(w);   // "0,5, 360"
    return w;
  });
}
export const shownList = (text) => (active() ? String(text ?? '').replace(/\s*,\s*/g, '; ') : String(text ?? ''));
export const says = (label) => (active() ? `${label} ${t('app.input.semicolon')}` : label);

// ── the boxes ──
// A number box (<input type="number">) cannot be typed with a comma: an English browser drops it, so "2,5" becomes 25.
// While it has the focus it is a text box that answers like a number box; it is a number box again when the focus leaves.
const native = (el) => Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value');
const routed = new WeakSet();

const isNumberBox = (el) => el?.tagName === 'INPUT' && el.type === 'number';
// a browser set to a comma language shows 2,5 in its number boxes and takes the comma: those are left alone
const browserTakesComma = () => new Intl.NumberFormat().format(1.5).includes(',');
// data-comma marks a box that takes a number or a formula: it keeps the whole keyboard on a touch screen
const isTextSizeBox = (el) => el?.tagName === 'INPUT' && el.type === 'text'
  && (/^(?:decimal|numeric)$/.test(el.getAttribute('inputmode') || '') || el.hasAttribute('data-pc-num') || el.hasAttribute('data-comma'));
export const takesNumber = (el) => isNumberBox(el) || isTextSizeBox(el);

/** A text box: its value is read through typed(); what it shows stays as typed. */
function routeText(el) {
  if (routed.has(el)) return;
  routed.add(el);
  const d = native(el);
  const get = () => { const raw = d.get.call(el); return isTextSizeBox(el) ? typed(raw) : raw; };   // the mark may be taken off again
  Object.defineProperty(el, 'value', { configurable: true, get, set: (v) => d.set.call(el, v) });
}

/** One arrow press, by the box's own step, min and max (a text box has no arrows of its own). */
function stepped(el, up) {
  const p = el.ownerDocument.createElement('input');
  p.type = 'number';
  p.min = el.min; p.max = el.max; p.step = el.step === 'any' ? '' : el.step;
  p.value = el.value || '0';
  if (up) p.stepUp(); else p.stepDown();
  return p.value;
}

function numberAsText(el) {
  const d = native(el), inputmode = el.getAttribute('inputmode'), width = el.style.width, px = el.offsetWidth;
  el.type = 'text';
  if (!inputmode) el.setAttribute('inputmode', 'decimal');
  if (px) el.style.width = px + 'px';   // style sheets size number boxes by their type
  const read = () => { const s = typed(d.get.call(el)).trim(); return FLOAT.test(s) ? s : ''; };   // as a number box: "" when it is no number
  Object.defineProperties(el, {
    value: { configurable: true, get: read, set: (v) => d.set.call(el, v) },
    valueAsNumber: { configurable: true, get: () => (read() === '' ? NaN : Number(read())) },
    validity: { configurable: true, get: () => { const bad = d.get.call(el).trim() !== '' && read() === ''; return { badInput: bad, valid: !bad }; } },
  });
  const key = (e) => {
    if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || el.readOnly) return;
    e.preventDefault();
    d.set.call(el, stepped(el, e.key === 'ArrowUp'));
    fire(el, 'input'); fire(el, 'change');
  };
  // as a number box, it takes no letters or signs of a unit
  const only = (e) => { const s = e.data ?? e.dataTransfer?.getData('text/plain'); if (s && /[^\d.,eE+\-\s]/.test(s)) e.preventDefault(); };
  const leave = () => {
    if (el.ownerDocument.activeElement === el) return;   // the window lost the focus, not the box
    const raw = d.get.call(el), v = read();
    if (v === '' && raw.trim() !== '') return;   // not a number: keep what was typed in view, and read it as none
    el.removeEventListener('focusout', leave);
    el.removeEventListener('keydown', key);
    el.removeEventListener('beforeinput', only);
    delete el.value; delete el.valueAsNumber; delete el.validity;
    el.type = 'number';
    d.set.call(el, v === '' ? '' : String(Number(v)) === v ? v : String(Number(v)));
    if (inputmode === null) el.removeAttribute('inputmode');
    el.style.width = width;
    routed.delete(el);
  };
  routed.add(el);
  el.addEventListener('keydown', key);
  el.addEventListener('beforeinput', only);
  el.addEventListener('focusout', leave);
}

const fire = (el, type) => el.dispatchEvent(new (el.ownerDocument.defaultView.Event)(type, { bubbles: true }));

/** Route every box of a document, or of a panel that can move to its own window, when it takes the focus. */
export function mount(where, { browserComma = browserTakesComma() } = {}) {
  let onArrows = null;   // the number box whose own arrows were pressed: it stays as it is
  let pressed = null;    // the box under the pointer press that is giving the focus
  const asNumber = (el) => active() && !browserComma && isNumberBox(el) && !el.readOnly;
  where.addEventListener('pointerdown', (e) => {
    const el = e.target;
    onArrows = pressed = null;
    if (!isNumberBox(el)) return;
    pressed = el;
    const s = el.ownerDocument.defaultView.getComputedStyle(el), rtl = s.direction === 'rtl';
    // the arrows sit inside the padding and are under 20 px wide; offsetX and clientWidth both count from the padding's edge
    const zone = (parseFloat(rtl ? s.paddingLeft : s.paddingRight) || 0) + 20;
    const finger = e.pointerType === 'touch' || e.pointerType === 'pen';   // a tap meets no arrows
    if (!finger && (rtl ? e.offsetX < zone : e.offsetX > el.clientWidth - zone)) onArrows = el;
    else if (el.ownerDocument.activeElement === el && asNumber(el)) numberAsText(el);   // pressed again after its arrows: the press places the caret
  }, true);
  where.addEventListener('pointerup', () => { pressed = null; }, true);
  // after its arrows the box is still a number box, with no caret to be read: typing a number starts it again, as after Tab
  where.addEventListener('keydown', (e) => {
    const el = e.target;
    if (!/^[\d.,-]$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey || !asNumber(el)) return;
    numberAsText(el);
    el.select();   // the key then types over it by itself, so input and change follow as for any typing
  }, true);
  // before the box's own handler reads it
  where.addEventListener('change', (e) => {
    const el = e.target;
    if (!active() || !el?.hasAttribute?.('data-comma-rows')) return;
    const rows = commaRows(el.value);
    if (rows !== el.value) el.value = rows;
  }, true);
  where.addEventListener('focusin', (e) => {
    const el = e.target, arrows = onArrows === el, byPointer = pressed === el;
    onArrows = pressed = null;
    if (!active()) return;
    // a text area says in its own words that a line is one row
    if (el?.tagName === 'INPUT' && el.hasAttribute('data-comma-rows') && !el.title) el.title = t('app.input.semicolon');
    if (isNumberBox(el)) {
      if (arrows || browserComma || routed.has(el)) return;
      numberAsText(el);
      el.select();   // a change of type drops the caret at the start
      if (byPointer) el.addEventListener('mouseup', (m) => m.preventDefault(), { once: true });
    } else if (isTextSizeBox(el)) routeText(el);
  }, true);
}
