#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-decimal-comma.mjs — MW.1746: a decimal comma typed in a size box is read as a decimal when the app's
 * language writes one (assets/apps/partcraft/dev/decimal-comma.js), ";" between the values of a list, the point kept for
 * scripts and files. No library needed.
 *
 *   node bin/test-partcraft-decimal-comma.mjs [--verbose]
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (f) => import(pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev', f)));

const I = await load('i18n.js');
const DC = await load('decimal-comma.js');
const PU = await load('part-units.js');
const { readSize } = await load('typed-size.js');
const { parseCoord, readValues } = await load('sketch-coords.js');
const { parseFactors: factorList } = await load('config-scale.js');

let pass = 0, fail = 0;
const VERBOSE = process.argv.includes('--verbose');
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lang = (locale) => I.init({ locale, strings: {} });
const reads = (text) => { const r = PU.read(DC.typed(text), 'length'); return r.ok ? r.value : null; };

// ── which languages ──
ok(['de', 'fr', 'es-ES', 'pt-BR', 'nl', 'pl', 'ru'].every((l) => DC.writesComma(l)), 'German, French, Spanish (Spain), Portuguese, Dutch, Polish and Russian write 2,5');
ok(['en', 'es-MX', 'ja', 'zh-Hans', 'en-XA'].every((l) => !DC.writesComma(l)), 'English, Mexican Spanish, Japanese and Chinese write 2.5');

// ── one number with one comma ──
lang('de');
for (const [text, value] of [['2,5', 2.5], [' 2,5 ', 2.5], [',5', 0.5], ['-2,5', -2.5], ['12,5 mm', 12.5], ['2,5in', 63.5], ['2,5 cm', 25], ['⌀12,5', 12.5], ['R2,5', 2.5], ['1,5e2', 150], ['1,000', 1]]) ok(reads(text) === value, `${JSON.stringify(text)} is read as ${value}`);
ok(DC.typed('= 2,5') === '= 2.5' && DC.typed('width = 2,5') === 'width = 2.5', 'after "=" and "name =" too');
for (const text of ['10, 20', '1,2,3', '1.000,5', '2,', '2, 5', 'max(2,5)', '=min(width,5)', '2,5+1', '2,5<45', 'a,1', '10;20', '']) ok(DC.typed(text) === text, `${JSON.stringify(text)} is left as typed`);
ok(!readSize('2,5').ok, 'the shared size reader still reads a point only: scripts, files and the assistant tools keep the point');

lang('en');
ok(DC.typed('2,5') === '2,5' && reads('2,5') === null, 'in English nothing changes');
lang('de');
DC.useSetting(() => false);
ok(!DC.active() && DC.typed('2,5') === '2,5', 'the setting switches the rule off');
DC.useSetting(() => undefined);
ok(DC.active(), 'the rule is on unless it was switched off');

// ── several values in one box ──
ok(eq(DC.listParts('10;20'), ['10', '20']) && eq(DC.listParts('2,5; -3,5'), ['2.5', '-3.5']), '";" separates the values, each may have a decimal comma');
ok(eq(DC.listParts('2,5 3'), ['2.5', '3']) && eq(DC.listParts('10, 20'), ['10', '20']) && eq(DC.listParts('10,20'), ['10.20']) && eq(DC.listParts('2,5 mm; 3 mm'), ['2.5 mm', '3 mm']), 'a space or ", " still separates; "10,20" is one number here');
const xy = (text) => parseCoord(DC.pointText(text), [1, 1])?.xy;
ok(eq(xy('2,5; 3'), [2.5, 3]) && eq(xy('2,5 3,5'), [2.5, 3.5]) && eq(xy('10, 20'), [10, 20]) && eq(xy('@2,5;-3'), [3.5, -2]) && eq(xy('2,5<0'), [2.5, 0])
  && eq(xy('10; ,5'), [10, 0.5]) && eq(xy(',5; 3'), [0.5, 3]), 'typed points: "x; y", "@dx; dy" and "d<a" with decimal commas, a number may open with one');
ok(xy('10,20') === undefined, '"10,20" is not a point where 10,20 is a number');
ok(DC.namesPoint('10;20') && DC.namesPoint('10, 20') && DC.namesPoint('5<45') && !DC.namesPoint('2,5') && !DC.namesPoint('25'), 'a size box holds a point for "10;20", one number for "2,5"');
ok(eq(readValues('point', ['10,20'], [0, 0]).values, [[10, 20]]), 'sketch-coords.js itself is unchanged: the assistant types "10,20" as x and y in any language');
ok(DC.commaRows('0 0\n1,5 2,5\n10, 20') === '0 0\n1.5 2.5\n10, 20' && DC.commaRows('2,5; 3') === '2.5; 3', 'a typed table: each value on its own, the lines kept');
ok(DC.commaRows('0,5, 360, 72') === '0.5, 360, 72' && DC.commaRows('2,5, 10') === '2.5, 10' && DC.commaRows('0,4, 0,6') === '0.4, 0.6', 'a comma number before ", " is one value, not two');
ok(DC.commaRows('max( 2,5 )') === 'max( 2,5 )' && DC.commaRows('atan2(1, 2) 1,5') === 'atan2(1, 2) 1.5' && DC.commaRows('(\n1,5') === '(\n1.5', 'the commas of a function inside brackets are left');
ok(DC.shownList('2,3') === '2; 3' && DC.commaRows(DC.shownList('2,3')) === '2; 3' && DC.shownList('2.5, 3.5') === '2.5; 3.5', 'a list saved with commas shows ";", so it is not read as one number');
ok(eq(factorList(DC.listParts('0,5 0,75, 1,5; 2').join(' ')).factors, [0.5, 0.75, 1.5, 2]), 'the scale factors box');
ok(eq(DC.listParts('0,4, 0,6,'), ['0.4', '0.6']) && eq(DC.listParts('0,4;'), ['0.4']), 'a comma or ";" left at the end of a list is not part of the last number');
ok(DC.says('Points') === 'Points ' + I.t('app.input.semicolon') && DC.says('Points') !== 'Points', 'a list box says ";" goes between the values');
lang('en');
ok(eq(DC.listParts('10,20'), ['10', '20']) && eq(xy('10,20'), [10, 20]) && DC.namesPoint('10,20'), 'in English "10,20" stays two values');
ok(DC.commaRows('1,5 2') === '1,5 2' && DC.says('Points') === 'Points' && DC.shownList('2,3') === '2,3' && !DC.unclearRow?.('0,0, 10'), 'and tables, saved lists and labels are as before, and no row of points is unclear');

// ── the boxes (a stand-in for the few things mount() uses) ──
class Input {
  #value = ''; #attrs = {}; #on = {}; #type = 'text';
  tagName = 'INPUT'; style = { width: '' }; offsetWidth = 120; clientWidth = 117; readOnly = false; min = ''; max = ''; step = '';
  sel = [0, 0];   // the caret, or what is selected
  constructor(type, attrs = {}) { this.type = type; this.#attrs = { ...attrs }; }
  get type() { return this.#type; }
  set type(v) { if (this.#type === 'number' && v !== 'number') this.sel = [0, 0]; this.#type = v; }   // as a browser: a caret that could not be read starts over
  get value() { return this.#value; }
  set value(v) { this.#value = this.type === 'number' && !/^-?(\d+|\d*\.\d+)([eE][-+]?\d+)?$/.test(v) ? '' : String(v); }
  type_(text) { this.#value = text; }   // what a keyboard would put there
  raw() { return this.#value; }   // what the box shows
  getAttribute(n) { return this.#attrs[n] ?? null; }
  hasAttribute(n) { return n in this.#attrs; }
  setAttribute(n, v) { this.#attrs[n] = v; }
  removeAttribute(n) { delete this.#attrs[n]; }
  get selectionStart() { return this.sel[0]; }
  get selectionEnd() { return this.sel[1]; }
  select() { this.sel = [0, this.#value.length]; }
  setSelectionRange(a, b) { if (this.type === 'number') throw new Error('a number box has no caret to set'); this.sel = [a, b]; }
  dispatchEvent(e) { this.heard?.(e); this.fire(e.type); }   // heard: what the page's listeners get of it
  listeners(t) { return this.#on[t]?.size || 0; }
  addEventListener(t, f) { (this.#on[t] ||= new Set()).add(f); }
  removeEventListener(t, f) { this.#on[t]?.delete(f); }
  fire(t, e = {}) { for (const f of [...(this.#on[t] || [])]) f({ target: this, ...e }); }
  ownerDocument = { activeElement: null, defaultView: { Event, getComputedStyle: () => ({ direction: 'ltr', paddingRight: '12px' }) } };
}
// an English browser, whatever this machine is set to
const attach = (opts = { browserComma: false }) => { const h = {}; DC.mount({ addEventListener: (t, f) => { h[t] = f; } }, opts); return h; };
const handlers = attach();
const marked = new Input('text', { 'data-comma': '' });
const focus = (el) => handlers.focusin({ target: el });
const press = (el, key) => { let stopped = false; el.fire(key.type, { ...key.event, preventDefault: () => { stopped = true; } }); return stopped; };

lang('de');
{
  const box = new Input('number'); box.value = '10'; box.min = '0';
  focus(box);
  ok(box.type === 'text' && box.value === '10' && box.getAttribute('inputmode') === 'decimal', 'a number box takes text while it has the focus');
  box.type_('2,5');
  ok(box.value === '2.5' && box.valueAsNumber === 2.5 && !box.validity.badInput, '"2,5" reads as 2.5, not as 25');
  box.type_('abc');
  ok(box.value === '' && Number.isNaN(box.valueAsNumber) && box.validity.badInput, 'text that is no number reads as "" with badInput, as in a number box');
  const refused = (data) => press(box, { type: 'beforeinput', event: { data } });
  ok(refused('a') && refused('°') && refused('10mm') && !refused('2') && !refused(',') && !refused(' 2,5 ') && !refused(null), 'and, as a number box, it takes no letters or unit signs');
  box.type_('12,5'); box.fire('focusout');
  ok(box.type === 'number' && box.value === '12.5' && box.getAttribute('inputmode') === null && box.style.width === '', 'a number box again when the focus leaves, holding 12.5');
}
{
  const box = new Input('number'); box.value = '1';
  handlers.pointerdown({ target: box, offsetX: 115 });   // on its own arrows
  focus(box); box.ownerDocument.activeElement = box;
  handlers.input?.({ target: box }); handlers.pointerup({ target: box });   // the arrow steps
  ok(box.type === 'number', 'a click on the box\'s own arrows leaves it a number box');
  let stopped = false;
  handlers.keydown({ target: box, key: '7', preventDefault: () => { stopped = true; } });
  ok(!stopped && box.type === 'text', 'typing a number then makes it a text box, and the key types itself, so change follows');
  const tapped = new Input('number'); tapped.value = '1';
  handlers.pointerdown({ target: tapped, offsetX: 115, pointerType: 'touch' }); focus(tapped);
  ok(tapped.type === 'text', 'a tap on the right of a box is not a press on arrows');
}
{
  const box = new Input('number'); box.value = '25';
  handlers.pointerdown({ target: box, offsetX: 87 });   // 30 px from the edge, inside the padding, where the arrows are
  focus(box); box.ownerDocument.activeElement = box;
  handlers.input?.({ target: box }); handlers.pointerup({ target: box });
  ok(box.type === 'number', 'a press on the arrows, which sit inside the padding, leaves a number box');
  box.ownerDocument.activeElement = box;
  handlers.pointerdown({ target: box, offsetX: 10 });
  ok(box.type === 'text' && box.value === '25', 'a press in its text then makes it a text box');
  handlers.pointerup();
  box.ownerDocument.activeElement = null; box.fire('focusout'); focus(box);
  ok(box.type === 'text' && box.listeners('mouseup') === 0, 'focus without a press leaves no click to be swallowed, and the arrows are forgotten');
  box.fire('focusout'); handlers.pointerdown({ target: box, offsetX: 10 }); focus(box);
  ok(box.listeners('mouseup') === 1, 'focus by a press keeps the selection through its mouseup');
}
{
  const box = new Input('number'); box.value = '2.5';
  attach({ browserComma: true }).focusin({ target: box });
  ok(box.type === 'number', 'a browser that shows 2,5 in its number boxes keeps them');
  const panel = attach();   // the document and a panel both listen until the panel moves to its own window
  focus(box); panel.focusin({ target: box });
  box.type_('3,5'); box.fire('focusout');
  ok(box.type === 'number' && box.value === '3.5', 'two listeners on one box do no harm');
}
{
  const size = new Input('text', { inputmode: 'decimal' }), name = new Input('text');
  focus(size); size.type_('2,5'); focus(name); name.type_('2,5');
  ok(size.value === '2.5' && name.value === '2,5', 'a size box reads 2.5; a name box keeps what was typed');
}
{
  focus(marked); marked.type_('max(2,5)');
  const formula = marked.value;
  marked.type_('2,5');
  const number = marked.value;
  marked.removeAttribute('data-comma');
  ok(formula === 'max(2,5)' && number === '2.5' && marked.value === '2,5', 'a number-or-formula box: the formula keeps its comma; a box whose mark is taken off reads as typed');
  const area = new Input('textarea', { 'data-comma-rows': '' });
  area.tagName = 'TEXTAREA';
  focus(area); area.type_('1,5 2\n3 4,5'); handlers.change({ target: area });
  const line = new Input('text', { 'data-comma-rows': '' });
  focus(line);
  ok(area.value === '1.5 2\n3 4.5' && line.title === I.t('app.input.semicolon') && !area.title, 'a marked list box is rewritten with points when it changes; a one-line box says ";", a text area keeps its own words');
}
lang('en');
{
  const box = new Input('number'); box.value = '10';
  focus(box);
  ok(box.type === 'number', 'in English a number box is left alone');
}

const attempt = (f) => { try { return f(); } catch { return false; } };   // a check whose part is not there fails, the rest still run
const numberBox = (value) => { const box = new Input('number'); box.value = value; return box; };
lang('de');

// ── a press beside the arrows of a number box, where nothing steps: typing goes on from the caret, not over the whole value ──
// the pointer goes down, the box takes the focus, the browser puts its caret there (right of the text), an arrow may step, it goes up
const click = (box, offsetX, steps = false) => {
  handlers.pointerdown({ target: box, offsetX, clientX: offsetX, clientY: 0 });
  if (box.ownerDocument.activeElement !== box) { box.ownerDocument.activeElement = box; focus(box); }
  box.sel = [box.raw().length, box.raw().length];
  if (steps) handlers.input?.({ target: box });
  handlers.pointerup?.({ target: box, clientX: offsetX, clientY: 0 });
};
// keys as from a keyboard: the page's listener first, then what the box itself does with them
const keys = (box, ...all) => {
  for (const key of all) {
    let stopped = false;
    handlers.keydown({ target: box, key, preventDefault: () => { stopped = true; } });
    if (stopped) continue;
    const v = box.raw(), [a, b] = box.sel, from = key === 'Backspace' && a === b ? Math.max(0, a - 1) : a, put = key === 'Backspace' ? '' : key;
    box.type_(v.slice(0, from) + put + v.slice(b));
    box.sel = [from + put.length, from + put.length];
  }
};
for (const [start, typing, want] of [['125', ['Backspace', '6'], '126'], ['125', ['0'], '1250'], ['12', [',', '5'], '12.5']]) {
  const box = numberBox(start);
  click(box, 100);   // 17 px from the edge, where arrows could be
  keys(box, ...typing);
  ok(box.value === want, `"${start}", a press right of the text, then ${typing.join(' ')}: ${want}, not only what was typed (got ${JSON.stringify(box.value)})`);
}
{
  const box = numberBox('7');
  click(box, 115, true);
  const stayed = box.type === 'number';
  click(box, 100);
  ok(stayed && box.type === 'text' && eq(box.sel, [1, 1]), 'after a step by an arrow, a press beside the arrows gives a text box with the caret at the end');
  const away = numberBox('7');
  handlers.pointerdown({ target: away, offsetX: 100 }); handlers.pointerup?.({ target: away });
  ok(away.type === 'number', 'a press there that gives the box no focus changes nothing');
  const unheard = numberBox('8');
  handlers.pointerdown({ target: unheard, offsetX: 115 }); focus(unheard);   // on its arrows, and the release is not heard here
  handlers.keydown({ target: unheard, key: 'Tab' });
  focus(unheard);   // back again by the keyboard
  ok(unheard.type === 'text', 'a press whose release went unheard is forgotten at the next key');
}
// a drag from there selects in the number box, which a change to a text box would drop: it stays a number box, as after an arrow
const drag = (box, [dx, dy]) => {
  handlers.pointerdown({ target: box, offsetX: 100, clientX: 100, clientY: 50 });
  box.ownerDocument.activeElement = box; focus(box);
  handlers.pointerup({ target: box, clientX: 100 + dx, clientY: 50 + dy });
};
{
  const whole = numberBox('125'), up = numberBox('125');
  drag(whole, [-60, 0]); drag(up, [0, -30]);
  ok(whole.type === 'number' && up.type === 'number' && whole.listeners('mouseup') === 0, 'a drag from beside the arrows leaves the number box, and with it what is selected');
  keys(whole, '5', '0');
  ok(whole.value === '50', `dragged over "125", then 5 0: 50, not 12550 (got ${JSON.stringify(whole.value)})`);
  const shaky = numberBox('125');
  drag(shaky, [2, 2]);
  keys(shaky, '0');
  ok(shaky.value === '1250' && shaky.listeners('mouseup') === 1, 'a press that only trembles is not a drag: the caret is at the end, and its mouseup leaves it there');
}
// after a step by an arrow, a press on the number changes the box's type under the pointer, which leaves the caret at the start
{
  const repress = (meanwhile) => {
    const box = numberBox('126');
    click(box, 115, true);
    handlers.pointerdown({ target: box, offsetX: 10, clientX: 10, clientY: 0 });
    box.ownerDocument.caretPositionFromPoint = () => ({ offsetNode: box, offset: 2 });   // the pointer is after "12"
    meanwhile?.(box);
    handlers.pointerup({ target: box, clientX: 10, clientY: 0 });
    return box;
  };
  const box = repress();
  keys(box, '9');
  ok(box.value === '1296', `after a step by an arrow, a press after "12", then 9: 1296, not 9126 (got ${JSON.stringify(box.value)})`);
  ok(eq(repress((el) => { el.sel = [1, 3]; }).sel, [1, 3]), 'what a drag has selected by then is kept');
  ok(attempt(() => repress((el) => { el.ownerDocument.activeElement = null; el.fire('focusout'); }).type === 'number'),
    'a box the focus left during the press is a number box again, and no caret is set in it');
}
lang('en');
{
  const box = numberBox('10');
  click(box, 100);
  ok(box.type === 'number', 'in English a click beside the arrows leaves a number box too');
}
lang('de');

// ── an assistant's typing tool (host.js ui_type: focus, value, input, change, Enter) is read as written ──
const other = new Input('text');
const person = (type = 'keydown') => handlers[type]?.({ target: other, isTrusted: true, key: 'a', preventDefault() {} });
const script = (el, text) => {
  el.ownerDocument.activeElement = el; focus(el);
  el.value = text;
  handlers.input?.({ target: el, isTrusted: false });
  handlers.change({ target: el });
  handlers.keydown({ target: el, key: 'Enter', isTrusted: false, preventDefault() {} });
};
{
  const size = new Input('text', { inputmode: 'decimal' }), num = numberBox('1');
  script(size, '10,20');
  ok(size.value === '10,20' && DC.namesPoint(size.value) && eq(xy(size.value), [10, 20]), 'what a script types into a size box is read as written: "10,20" is x and y');
  script(size, '1,000'); script(num, '1,000');
  ok(size.value === '1,000' && num.value === '', 'so is "1,000"; a number box takes no comma from a script, as before');
  await new Promise((r) => setTimeout(r, 0));
  handlers.pointerdown({ target: other, isTrusted: false });
  ok(size.value === '1,000' && eq(DC.listParts('10,20'), ['10', '20']) && DC.commaRows('1,000') === '1,000' && reads('1,000') === null && reads('2,5') === 2.5,
    'also for what reads that text later (a timer, a dialog as it closes); other text keeps the rule');
  for (const type of ['keydown', 'pointerdown', 'input']) {
    script(size, '10,20'); person(type);
    ok(size.value === '10.20', `after a person's ${type} the rule holds again`);
  }
  // a person fills one box of a form, a script fills the next one and presses Enter: the person's box is still read by the rule
  const mine = new Input('text', { inputmode: 'decimal' }), myNumber = numberBox('1');
  for (const [el, text] of [[mine, '2,5'], [myNumber, '3,5']]) { el.ownerDocument.activeElement = el; focus(el); el.type_(text); handlers.input?.({ target: el, isTrusted: true }); }
  script(size, '10,20');
  ok(mine.value === '2.5' && myNumber.value === '3.5' && size.value === '10,20', 'what a person typed is read by the rule also while a script fills another box');
  script(mine, '1,000');
  ok(mine.value === '1,000', 'until a script types into that box too');
  person();
}
{
  // partcraft.js's size boxes with no parameter (numInput) take "12,5" where the browser writes 1,5, in every language of the app
  const box = new Input('text', { inputmode: 'decimal', 'data-pc-num': '' });
  const gives = () => DC.boxComma(box, box.value);
  for (const [code, name] of [['de', 'German'], ['en', 'English']]) {
    lang(code);
    ok(attempt(() => {
      const left = ['10,20', '1,000', '12,5'].every((s) => { script(box, s); return gives() === s; });
      person();
      box.type_('12,5'); handlers.input?.({ target: box, isTrusted: true });
      script(new Input('text'), '12,5');   // the same text, typed elsewhere by a script
      const read = gives() === '12.5';
      person();
      return left && read;
    }), `such a box, the app in ${name}: an assistant's comma number is left as written, a person's is a decimal`);
  }
  DC.useSetting(() => false);
  ok(attempt(() => DC.boxComma(box, '12,5') === '12,5'), 'with the setting off it is left too');
  DC.useSetting(() => true);
  lang('de');
}
{
  // a list is often converted from its text alone, at any later time: what a person typed is not split by a script typing elsewhere
  const personTypes = (el, text) => { el.ownerDocument.activeElement = el; focus(el); el.type_(text); handlers.input?.({ target: el, isTrusted: true }); };
  const textArea = (attrs) => { const el = new Input('textarea', attrs); el.tagName = 'TEXTAREA'; return el; };
  const factors = new Input('text'), nozzles = new Input('text'), sweep = new Input('text'), point = new Input('text'), cam = textArea();
  for (const [el, text] of [[factors, '1,5; 2'], [nozzles, '0,4; 0,6'], [sweep, '1,5; 2,5'], [point, '2,5; 3'], [cam, '0 0\n180 2,5']]) personTypes(el, text);
  script(new Input('text'), '{base} x{factor}');
  ok(eq(factorList(DC.listParts(factors.value).join(' ')).factors, [1.5, 2]) && eq(DC.listParts(nozzles.value, /[;,\s]+/), ['0.4', '0.6']),
    'the scale factors and nozzle sizes a person typed are not split at their commas when a script types into another box');
  ok(DC.commaRows(sweep.value) === '1.5; 2.5' && DC.commaRows(cam.value) === '0 0\n180 2.5' && eq(xy(point.value), [2.5, 3]) && DC.commasAsPoints(point.value) === '2.5; 3',
    'nor are a sweep list, a typed table and typed points');
  // the same text as a script typed: a box the person typed into still goes by the rule, and so does each value of a list
  const size = new Input('text', { inputmode: 'decimal' }), num = numberBox('1'), row = new Input('text', { 'data-comma-rows': '' }), table = textArea({ 'data-comma-rows': '' });
  personTypes(size, '2,5'); personTypes(num, '4,5'); personTypes(row, '3,5 4'); personTypes(table, '1,5 2');
  for (const text of ['2,5', '4,5', '3,5 4', '1,5 2']) script(new Input('text'), text);
  handlers.change({ target: table });
  ok(size.value === '2.5' && num.value === '4.5' && row.value === '3.5 4' && table.raw() === '1.5 2', 'a box a person typed into keeps the rule when a script has typed the same text elsewhere');
  const written = new Input('text', { 'data-comma-rows': '' });
  script(written, '5,5 6');
  ok(written.value === '5,5 6', 'a one-line list box a script typed into reads as written');
  ok(eq(DC.listParts('2,5; 3'), ['2.5', '3']) && DC.commaRows('2,5 3') === '2.5 3', 'a value in a list is not taken for what a script typed');
  // what a script typed, by every reader; a person's next action ends that
  const list = new Input('text');
  for (const text of ['3,5; 4', '2;3', '6,5']) script(list, text);
  ok(eq(DC.listParts('3,5; 4'), ['3', '5', '4']) && DC.commaRows('3,5; 4') === '3,5; 4' && DC.commasAsPoints('3,5; 4') === '3,5; 4' && DC.pointText('2;3') === '2;3' && !DC.namesPoint('2;3') && DC.typed('6,5') === '6,5',
    'a list, a point and a number a script typed are read as written by every reader');
  person();
  ok(eq(DC.listParts('3,5; 4'), ['3.5', '4']) && DC.pointText('2;3') === '2 3' && DC.typed('6,5') === '6.5', 'and by the rule again after a person\'s key');
}
{
  // what does not count as a script typing
  const step = numberBox('1');
  step.ownerDocument.createElement = () => { const p = { value: '', stepUp() { p.value = String(Number(p.value) + 1); } }; return p; };
  step.heard = (e) => handlers[e.type]?.({ target: step, isTrusted: e.isTrusted });
  step.ownerDocument.activeElement = step; focus(step);
  step.fire('keydown', { key: 'ArrowUp', preventDefault() {} });
  ok(step.value === '2' && DC.typed('2,5') === '2.5', 'a step by the arrow keys, which sends the box\'s events itself');
  const far = new Input('text', { 'data-comma': '' });
  focus(far); far.value = '2,5'; handlers.input?.({ target: far, isTrusted: false });
  ok(far.value === '2.5', 'an input the app sends for a box that has no focus');
}
{
  // the name list of an expression box writes what a person picked and sends "input" itself (expr-complete.js)
  const { attach: nameList } = await load('expr-complete.js');
  const node = () => ({ style: {}, dataset: {}, classList: { toggle() {} }, children: [], setAttribute() {}, removeAttribute() {}, addEventListener() {}, remove() {}, append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; } });
  const box = new Input('text', { 'data-comma': '' });
  Object.assign(box.ownerDocument, { createElement: node, body: node() });
  box.ownerDocument.defaultView.MutationObserver = class { observe() {} disconnect() {} };
  box.getBoundingClientRect = () => ({ left: 0, bottom: 0, width: 100 });
  box.heard = (e) => handlers.input?.({ target: box, isTrusted: e.isTrusted, ccPicked: e.ccPicked });
  nameList(box, { entries: () => [{ name: 'width', kind: 'parameter', insert: 'width', value: 5 }] });
  box.ownerDocument.activeElement = box; focus(box);
  box.type_('2,5; wi'); box.sel = [7, 7];
  box.fire('input');
  box.fire('keydown', { key: 'Tab', preventDefault() {}, stopImmediatePropagation() {} });
  ok(box.value === '2,5; width' && DC.commaRows(box.value) === '2.5; width', 'a name a person picks from the list of an expression box');
}
person();

// ── the Surfaces panel (nurbs-ui/ does not import the reader): the real panel on a stand-in page ──
{
  class Elem {
    #value = ''; nodeType = 1; attrs = {}; on = {}; kids = []; dataset = {}; textContent = ''; title = '';
    constructor(tag) { this.tagName = tag.toUpperCase(); }
    get type() { return this.attrs.type || ''; }
    get value() { return this.#value; }
    set value(v) { this.#value = String(v); }
    setAttribute(n, v) { this.attrs[n] = String(v); if (n === 'value') this.#value = String(v); }
    getAttribute(n) { return this.attrs[n] ?? null; }
    hasAttribute(n) { return n in this.attrs; }
    addEventListener(t, f) { (this.on[t] ||= []).push(f); }
    append(...c) { this.kids.push(...c); }
    replaceChildren(...c) { this.kids = [...c]; }
    all() { return [this, ...this.kids.flatMap((k) => (k.all ? k.all() : [k]))]; }
    querySelector() { return null; }
  }
  globalThis.document = { createElement: (tag) => new Elem(tag), createTextNode: (text) => ({ nodeType: 3, textContent: text }) };
  const N = await load('nurbs/index.js');
  const { Session } = await load('nurbs-ui/session.js');
  const { mountSurfacesPanel } = await load('nurbs-ui/panel.js');
  const open = (command) => {
    const session = new Session(N), page = new Elem('div');
    session.start(command);
    // the words as surfaces-pc.js hands them to the panel
    mountSurfacesPanel(page, { t: (k) => DC.pointWords?.(k, k) ?? k, session, view: { mode: 'shaded', cvs: false, comb: false, iso: 0 }, setView() {}, print() {} });
    return { session, find: (pred) => page.all().find(pred) };
  };
  // as in the page: mount()'s listener on the way down, then the box's own
  const send = (el, type) => { const event = { target: el }; handlers[type]?.(event); for (const f of el.on[type] || []) f(event); };
  const points = (text, { scripted = false } = {}) => {
    const { session, find } = open('curve.points');
    const area = find((e) => e.tagName === 'TEXTAREA');
    area.value = text;
    if (scripted) { area.ownerDocument = { activeElement: area }; handlers.input?.({ target: area, isTrusted: false }); }
    send(area, 'change');
    if (scripted) person();
    return { at: session.points, error: find((e) => e.textContent.startsWith('nurbs.ui.err.points'))?.textContent };
  };
  const read = (text, at, opts) => { const got = points(text, opts); ok(!got.error && eq(got.at, at), `points ${JSON.stringify(text)} are read as ${JSON.stringify(at)}${opts ? ' from a script' : ''}`); };
  lang('de');
  read('0, 0, 0\n50, 0, 10', [[0, 0, 0], [50, 0, 10]]);
  read('0,5 360\n1,5 2 0', [[0.5, 360, 0], [1.5, 2, 0]]);
  read('0,5, 1,5\n10, 20', [[0.5, 1.5, 0], [10, 20, 0]]);
  for (const text of ['0,0, 10\n5,0, 10', '0, 0,10\n5 0 0', '1,2, 0; 5 0 0', '10,20, 0\n5 0 0']) {
    const got = points(text);
    ok(!!got.error && !got.at?.length, `points ${JSON.stringify(text)} could be three numbers or two: refused, not taken as two`);
  }
  read('0,0, 10\n5,0, 10', [[0, 0, 10], [5, 0, 10]], { scripted: true });
  const hint = I.t('app.input.point_spaces');
  ok(!!open('curve.points').find((e) => e.textContent === 'nurbs.ui.points.label ' + hint) && points('0,0, 10\n5,0, 10').error === 'nurbs.ui.err.points ' + hint,
    'the label and the error of the points box say that spaces part the numbers of a point');
  ok(attempt(() => DC.pointWords('nurbs.ui.opt.tol', 'Tolerance') === 'Tolerance' && DC.pointWords('nurbs.ui.err.points', 'x') !== 'x'), 'only they do');
  // the named numbers of a curve from formulas, as they are typed (the preview) and as they are stored
  {
    const { session, find } = open('curve.formula');
    const names = find((e) => e.dataset?.nurbsOpt === 'names');
    focus(names);
    names.value = 'r = 2,5; k = max(1,3)';
    for (const f of names.on.input || []) f({ target: names });
    const preview = session.opts.names;
    send(names, 'change');
    ok(attempt(() => [preview, session.opts.names].every((s) => eq(N.formula.parseNames(s), { r: 2.5, k: 3 }))), 'named numbers of a curve from formulas read a decimal comma, in the preview too; the commas of a function stay');
  }
  // unevenly spaced numbers that were three numbers before are refused now, never read as other ones
  ok(open('surface.extrude').session.setOption('dir', DC.commaRows('0,0, 1'))?.key === 'nurbs.ui.err.vec3', 'a vector box holding "0,0, 1" is refused');
  lang('en');
  read('0,0, 10\n5,0, 10', [[0, 0, 10], [5, 0, 10]]);
  ok(!!open('curve.points').find((e) => e.textContent === 'nurbs.ui.points.label'), 'in English the label is as before');
}

// ── a sum is not one number; a unit may hold "/"; feet with inches ──
lang('de');
ok(['2,5m-1m', '2,5m/2', '2,5m-1', '2,5m+1m', "2,5'-6\""].every((s) => DC.typed(s) === s), 'a sum is left as typed, whatever its signs');
ok(['2,5 m/s', '2,5 g/cm3', '2,5 kg/m^3', '2,5 N/mm²', '2,5m2', '2,5 cm^3'].every((s) => DC.typed(s) === s.replace(',', '.')), 'a unit with "/", "^", 2 or 3 is still read');
ok([["5' 6,5\"", 1689.1], ['5ft 6,5in', 1689.1], ["2,5' 6\"", 914.4], ["2,5'6\"", 914.4]].every(([s, mm]) => Math.abs(reads(s) - mm) < 1e-6), 'feet with inches: 5\' 6,5" and 2,5\' 6"');
ok(["12',10'", "5' 6,5 m-1", "1'-6,5\""].every((s) => DC.typed(s) === s), 'two values, or a subtraction, are left as typed');

// ── number boxes: the keypad, the space, valueAsNumber ──
for (const [min, want] of [['', null], ['-90', null], ['0', 'decimal'], ['5', 'decimal']]) {
  const box = numberBox('1'); box.min = min; focus(box);
  ok(box.getAttribute('inputmode') === want, `min "${min}": ${want ? 'the decimal keypad' : 'the whole keyboard, which has a minus'}`);
}
{
  const box = new Input('number', { inputmode: 'decimal' }); box.value = '1'; box.min = '-90'; focus(box);
  const on = box.getAttribute('inputmode'); box.fire('focusout');
  ok(on === 'decimal' && box.getAttribute('inputmode') === 'decimal', 'a number box that sets a keypad of its own keeps it, whatever it takes');
}
{
  const box = numberBox('1'); focus(box);
  const refused = (data) => press(box, { type: 'beforeinput', event: { data } });
  ok(refused(' ') && refused('1 000') && !refused(' 2,5 '), 'no space within a number: "1 000" is not taken; a pasted " 2,5 " is');
  ok(attempt(() => { box.valueAsNumber = 7; const seven = box.value; box.valueAsNumber = NaN; return seven === '7' && box.value === '' && box.raw() === ''; }), 'valueAsNumber can be set, as on a number box');
}

console.log(`\ntest-partcraft-decimal-comma: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
