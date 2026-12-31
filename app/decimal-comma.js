/* SPDX-License-Identifier: Apache-2.0 */
/**
 * decimal-comma.js — a decimal comma typed in a size box is read as a decimal (MW.1746). A shared reader for typed boxes.
 * The rule holds when the app's language writes decimals with a comma and the setting is on. It does not change how values are shown.
 * Files and scripts never come here: they keep the point. What an assistant's typing tool writes into a box does come here: that
 * text is read as written until a person's next key, press or input.
 *
 *   writesComma(lang)      does the language write 2,5 for two and a half
 *   useSetting(() => on)   the app's setting
 *   active()               the rule holds now
 *   typed(text)            "2,5" → "2.5": one number with one comma, with or without a unit; anything else as typed. This and the
 *                          other readers of a text below leave the text an assistant typed as written
 *   takesNumber(el)        a number box, or a text box marked inputmode decimal or numeric, data-pc-num or data-comma
 *   listParts(text, sep)   a list typed in one box: ";" (or a space) between comma numbers when the rule holds, else split by `sep`
 *   commasAsPoints(text)   in typed points: a comma between two digits, or one that opens a number, is a decimal mark
 *   pointText(text)        one typed point "x; y", "@dx; dy" or "d<a" → as sketch-coords.js reads it
 *   namesPoint(text)       does a size box hold a point rather than one number
 *   commaRows(text)        a typed table or list, its values apart by spaces, ";" or ", ": each one through typed(); what is in brackets stays
 *   unclearRow(text)       does a points box hold a row such as "0,0, 10", which could be three numbers or two
 *   shownList(text)        a saved list, whose commas are separators, as the box shows it when the rule holds
 *   says(label)            the label of a box that takes several values, saying ";" goes between them
 *   pointWords(key, words) the words of a points box (nurbs-ui/), with how to part the numbers of one point
 *   boxComma(el, text)     "12,5" → "12.5" for partcraft.js's size boxes that were number boxes, where the browser writes 1,5, in
 *                          every language of the app; an assistant's text is left as written
 *   mount(where)           every <input> that takes a number, in a document or a panel, reads through typed(). A module that cannot
 *                          import this one (nurbs-ui/) marks a list box data-comma-rows: it reads through commaRows() and is
 *                          rewritten with points when it changes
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
// An assistant's ui_type (host.js) sets a box and sends its events itself (see mount()). The text it wrote is read as written, also
// by what reads it later (a preview's timer, a dialog as it closes), until a person presses a key or the pointer, or types. A list
// is often converted from its text alone, without the box it came from, so the text is what is remembered: other text keeps the rule.
const scripted = new Set();
const reading = (text) => active() && !scripted.has(String(text ?? '').trim());
const byHand = new WeakSet();   // boxes holding what a person typed: they keep the rule also if a script has typed the same text

// one number with one comma: after "name =" or "=", a ⌀ or R, a sign; a unit after it, or feet and inches (5' 6,5" and 2,5' 6").
// "10, 20", "1,2,3" and "max(2,5)" are not, nor is a sum ("2,5+1", "2,5m-1m", "2,5m/2").
const LETTER = /[A-Za-zµ](?:[23](?!\d))?/.source;   // also the 2 or 3 of m2 and cm3
const SIGN = /[°%"'′″”’]/.source;
const UNIT = `(?:${LETTER}|${SIGN})(?:${LETTER}|${SIGN}|[²³·.]|/(?=[A-Za-zµ])|\\^-?\\d)*`;   // mm, °, m/s, kg/m^3, N/mm²
const FOOT = /\s*(?:['′’]|ft)\s*/.source, INCHES = /\d+(?:\.\d+)?\s*(?:["″”]|in)/.source;
const ONE = new RegExp(/^\s*(?:(?:[A-Za-z_]\w*\s*)?=\s*)?(?:[⌀Øø]\s*|[Rr]\s*(?=[\d,]))?[-+−]?\s*/.source
  + `(?:\\d+(?:\\.\\d+)?${FOOT}(?=\\d+,))?`   // the feet before inches with a comma; "12',10'" stays two values
  + /(?:\d+)?,\d+(?:[eE][-+]?\d+)?/.source
  + `(?:${FOOT}${INCHES}|\\s*${UNIT})?\\s*$`);
const FLOAT = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/;
const asPoint = (text) => (ONE.test(text) ? String(text).replace(',', '.') : String(text ?? ''));
export const typed = (text) => (reading(text) ? asPoint(text) : String(text ?? ''));
const boxReads = (el, text) => reading(text) || (active() && byHand.has(el));   // does what the box holds go by the rule
const inBox = (el, text) => (boxReads(el, text) ? asPoint(text) : text);
// partcraft.js's size boxes with no parameter behind them were number boxes. Where the browser writes 1,5 they still take "12,5",
// in every language of the app, so active() is not asked. An assistant's text is read as written there too.
export const boxComma = (el, text) => (enabled() && (byHand.has(el) || !scripted.has(text.trim())) && /^\s*-?\d+,\d+\s*$/.test(text) ? text.replace(',', '.') : text);

export function listParts(text, sep = /[\s,;]+/) {
  let s = String(text ?? '').trim();
  if (!reading(s)) return s.split(sep);
  s = s.replace(/[\s,;]+$/, '');   // "0,4, 0,6," ends a list, not a number
  // "2,5; 3", "2,5 3" and "10, 20" are numbers one by one; "1,2,3" stays a list by commas
  const words = s.split(/\s*;\s*|\s*,\s+|\s+/).filter(Boolean);
  if (words.every((w) => ONE.test(w) || FLOAT.test(w))) return words.map(asPoint);
  return s.includes(';') ? s.split(';').map((p) => asPoint(p.trim())) : s.split(sep);   // "2,5 mm; 3 mm"
}
// in a typed point a comma is a decimal mark between two digits, and where it opens a number: ",5", "@,5", "10; ,5", "-,5"
export const commasAsPoints = (text) => (reading(text) ? String(text ?? '').replace(/(\d),(?=\d)|(^|[\s;@#<+-]),(?=\d)/g, '$1$2.') : String(text ?? ''));
export const pointText = (text) => (reading(text) ? commasAsPoints(text).replace(/;/g, ' ').trim() : String(text ?? ''));
export const namesPoint = (text) => /[,<@#]/.test(typed(text)) || (reading(text) && String(text).includes(';'));
function rowsAsPoints(text) {
  let depth = 0;   // inside brackets a comma may part a function's arguments: max( 2,5 )
  return String(text ?? '').replace(/[()\n]|[^\s;()]+/g, (w) => {
    if (w === '(') depth++; else if (w === ')') depth--; else if (w === '\n') depth = 0;
    else if (depth <= 0) return w.endsWith(',') ? asPoint(w.slice(0, -1)) + ',' : asPoint(w);   // "0,5, 360"
    return w;
  });
}
export const commaRows = (text) => (reading(text) ? rowsAsPoints(text) : String(text ?? ''));
// In a points box two numbers are a point too. So "0,0, 10", the point 0 0 10 where every comma parts, must not pass as 0,0 and 10:
// a row holding ", " that is three numbers there and two by the rule is unclear.
export const unclearRow = (text) => active() && String(text ?? '').split(/[\n;]/).some((row) => {
  const count = (s) => s.split(/[\s,]+/).filter(Boolean).length;
  return /,(?:\s|$)/.test(row.trim()) && count(row) === 3 && count(rowsAsPoints(row)) === 2;
});
export const shownList = (text) => (active() ? String(text ?? '').replace(/\s*,\s*/g, '; ') : String(text ?? ''));
export const says = (label) => (active() ? `${label} ${t('app.input.semicolon')}` : label);
// a points box takes ";" between points, so its label and error say how the numbers of one point part (nurbs-ui/ gets its words
// from its host)
export const pointWords = (key, words) => (active() && ['nurbs.ui.points.label', 'nurbs.ui.err.points'].includes(key) ? `${words} ${t('app.input.point_spaces')}` : words);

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
// a one-line list box: it reads through commaRows() while it is typed in too (the preview of a curve from formulas)
const isListBox = (el) => el?.tagName === 'INPUT' && el.type === 'text' && el.hasAttribute('data-comma-rows');
export const takesNumber = (el) => isNumberBox(el) || isTextSizeBox(el);

/** A text box: its value is read as typed() reads it, a list box's as commaRows() does; what it shows stays as typed. */
function routeText(el) {
  if (routed.has(el)) return;
  routed.add(el);
  const d = native(el);
  const get = () => {
    const raw = d.get.call(el);
    if (isTextSizeBox(el)) return inBox(el, raw);   // a mark may be taken off again
    return isListBox(el) && boxReads(el, raw) ? rowsAsPoints(raw) : raw;
  };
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
  // the decimal keypad of some phones has no minus: only a box that takes no negative number gets it
  if (!inputmode && parseFloat(el.min) >= 0) el.setAttribute('inputmode', 'decimal');
  if (px) el.style.width = px + 'px';   // style sheets size number boxes by their type
  const read = () => { const s = inBox(el, d.get.call(el)).trim(); return FLOAT.test(s) ? s : ''; };   // as a number box: "" when it is no number
  Object.defineProperties(el, {
    value: { configurable: true, get: read, set: (v) => d.set.call(el, v) },
    valueAsNumber: { configurable: true, get: () => (read() === '' ? NaN : Number(read())), set: (n) => d.set.call(el, Number.isFinite(+n) ? String(+n) : '') },
    validity: { configurable: true, get: () => { const bad = d.get.call(el).trim() !== '' && read() === ''; return { badInput: bad, valid: !bad }; } },
  });
  const key = (e) => {
    if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || el.readOnly) return;
    e.preventDefault();
    d.set.call(el, stepped(el, e.key === 'ArrowUp'));
    fire(el, 'input'); fire(el, 'change');
  };
  // as a number box, it takes no letters, signs of a unit or spaces (a pasted number may have spaces round it)
  const only = (e) => { const s = e.data ?? e.dataTransfer?.getData('text/plain'); if (s && !/^\s*[\d.,eE+\-]+\s*$/.test(s)) e.preventDefault(); };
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
  let onArrows = null;   // the number box being pressed where its arrows are
  let start = [];   // where that press began
  let usedArrows = false;   // that press stepped the box, so it was on an arrow
  let pressed = null;    // the box under the pointer press that is giving the focus
  let turned = null;     // a box this press turned back into a text box
  const asNumber = (el) => active() && !browserComma && isNumberBox(el) && !el.readOnly;
  const byPerson = (e) => { if (e.isTrusted !== false) scripted.clear(); };
  where.addEventListener('pointerdown', (e) => {
    const el = e.target;
    byPerson(e);
    onArrows = pressed = turned = null;
    usedArrows = false;
    start = [e.clientX, e.clientY];
    if (!isNumberBox(el)) return;
    pressed = el;
    const s = el.ownerDocument.defaultView.getComputedStyle(el), rtl = s.direction === 'rtl';
    // the arrows sit inside the padding and are under 20 px wide; offsetX and clientWidth both count from the padding's edge
    const zone = (parseFloat(rtl ? s.paddingLeft : s.paddingRight) || 0) + 20;
    const finger = e.pointerType === 'touch' || e.pointerType === 'pen';   // a tap meets no arrows
    if (!finger && (rtl ? e.offsetX < zone : e.offsetX > el.clientWidth - zone)) onArrows = el;
    else if (el.ownerDocument.activeElement === el && asNumber(el)) { numberAsText(el); turned = el; }   // pressed again after its arrows
  }, true);
  where.addEventListener('pointerup', (e) => {
    // The type changed under that press, so the browser left the caret at the start: it goes where the pointer is. A drag has
    // selected by itself and keeps that. A box the focus has left meanwhile is a number box again.
    const again = turned;
    turned = null;
    if (again?.type === 'text' && again.selectionStart === again.selectionEnd) {
      const at = again.ownerDocument.caretPositionFromPoint?.(e.clientX, e.clientY);
      if (at?.offsetNode === again) again.setSelectionRange(at.offset, at.offset);
    }
    const el = onArrows, beside = !usedArrows;
    onArrows = pressed = null;
    // Nothing stepped: the press was beside the arrows and only put a caret, and a number box does not tell where. So that typing
    // goes on from a caret, not over the whole number with nothing selected to show it: a text box, the caret at the end. Not after
    // a drag: what it selected would be lost with the change of type, so the number box stays, typed over as after an arrow.
    if (!el || !beside || !asNumber(el) || el.ownerDocument.activeElement !== el || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 3) return;
    numberAsText(el);
    const end = native(el).get.call(el).length;
    el.setSelectionRange(end, end);
    el.addEventListener('mouseup', (m) => m.preventDefault(), { once: true });
  }, true);
  // after a step by its arrows the box is still a number box, with no caret to be read: typing a number starts it again, as after Tab
  where.addEventListener('keydown', (e) => {
    const el = e.target;
    byPerson(e);
    onArrows = null;
    if (!/^[\d.,-]$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey || !asNumber(el)) return;
    numberAsText(el);
    el.select();   // the key then types over it by itself, so input and change follow as for any typing
  }, true);
  // A script's "input" on the box with the focus is an assistant typing (host.js ui_type: value, input, change, Enter). Not so the one
  // from the name list of an expression box (expr-complete.js, a person's pick). A step by the arrow keys sends one too: it writes
  // digits only, which read the same either way.
  where.addEventListener('input', (e) => {
    const el = e.target;
    if (e.ccPicked) return;
    if (e.isTrusted === false) {
      if (el?.ownerDocument?.activeElement !== el) return;
      const d = native(el);   // an element that is no input or text area has none
      if (d?.get) scripted.add(String(d.get.call(el)).trim());
      byHand.delete(el);
      return;
    }
    scripted.clear();
    byHand.add(el);
    if (el === onArrows) usedArrows = true;
  }, true);
  // before the box's own handler reads it
  where.addEventListener('change', (e) => {
    const el = e.target;
    if (!el?.hasAttribute?.('data-comma-rows')) return;
    const d = native(el), was = d.get.call(el);
    if (!boxReads(el, was)) return;
    const rows = rowsAsPoints(was);
    if (unclearRow(was)) e.commaUnclear = true;   // nurbs-ui/panel.js takes no points from a row that could be two things
    if (rows !== was) d.set.call(el, rows);
  }, true);
  where.addEventListener('focusin', (e) => {
    const el = e.target, arrows = onArrows === el, byPointer = pressed === el;
    pressed = null;
    if (!active()) return;
    // a text area says in its own words that a line is one row
    if (el?.tagName === 'INPUT' && el.hasAttribute('data-comma-rows') && !el.title) el.title = t('app.input.semicolon');
    if (isNumberBox(el)) {
      if (arrows || browserComma || routed.has(el)) return;   // pressed at its arrows: the end of the press tells what to do
      numberAsText(el);
      el.select();   // a change of type drops the caret at the start
      if (byPointer) el.addEventListener('mouseup', (m) => m.preventDefault(), { once: true });
    } else if (isTextSizeBox(el) || isListBox(el)) routeText(el);
  }, true);
}
