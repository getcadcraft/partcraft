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
ok(eq(xy('2,5; 3'), [2.5, 3]) && eq(xy('2,5 3,5'), [2.5, 3.5]) && eq(xy('10, 20'), [10, 20]) && eq(xy('@2,5;-3'), [3.5, -2]) && eq(xy('2,5<0'), [2.5, 0]), 'typed points: "x; y", "@dx; dy" and "d<a" with decimal commas');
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
ok(DC.commaRows('1,5 2') === '1,5 2' && DC.says('Points') === 'Points' && DC.shownList('2,3') === '2,3', 'and tables, saved lists and labels are as before');

// ── the boxes (a stand-in for the few things mount() uses) ──
class Input {
  #value = ''; #attrs = {}; #on = {};
  tagName = 'INPUT'; type = 'text'; style = { width: '' }; offsetWidth = 120; clientWidth = 117; readOnly = false; min = ''; max = ''; step = '';
  constructor(type, attrs = {}) { this.type = type; this.#attrs = { ...attrs }; }
  get value() { return this.#value; }
  set value(v) { this.#value = this.type === 'number' && !/^-?(\d+|\d*\.\d+)([eE][-+]?\d+)?$/.test(v) ? '' : String(v); }
  type_(text) { this.#value = text; }   // what a keyboard would put there
  getAttribute(n) { return this.#attrs[n] ?? null; }
  hasAttribute(n) { return n in this.#attrs; }
  setAttribute(n, v) { this.#attrs[n] = v; }
  removeAttribute(n) { delete this.#attrs[n]; }
  select() {}
  setSelectionRange() {}
  dispatchEvent(e) { this.fire(e.type); }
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
  const box = new Input('number'); box.value = '10';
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
  focus(box);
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
  focus(box);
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

console.log(`\ntest-partcraft-decimal-comma: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
