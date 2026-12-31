#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-word-added.mjs — what the status line says after Add parameter. For a number: type =name into a number box. A word or a
 * choice is refused there, so for those it names the place that takes them: a sketch text's words, and its font too when every entry of
 * the choice is a font of the app. The advice is then followed in the same panel: the number box, and the lists of a sketch text.
 * The Parameters panel (params-panel.js), the part and the words are the app's own; the page and the undo step are stand-ins.
 *   node bin/test-partcraft-word-added.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(REPO, 'public_html/assets/apps/partcraft/dev');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, what, detail = '') => { if (c) { pass++; if (VERBOSE) console.log('  ok    ' + what); } else { fail++; console.log('  FAIL  ' + what + (detail ? ' — ' + detail : '')); } };
const done = () => { console.log(`partcraft word added: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };   // the app's timers would keep Node waiting
process.on('uncaughtException', (e) => { ok(false, 'uncaught error', String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); done(); });
process.on('unhandledRejection', (e) => { ok(false, 'unhandled rejection', String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); done(); });

// ---- a stand-in for the page: elements that keep their children, are found by a data attribute or a class and pass events on ----
const dataKey = (sel) => sel.match(/^\[data-([\w-]+)\]$/)?.[1].replace(/-(\w)/g, (m, c) => c.toUpperCase());
class El {
  constructor(tag = 'div') { Object.assign(this, { nodeType: 1, tagName: tag.toUpperCase(), className: '', children: [], dataset: {}, style: {}, attrs: {}, listeners: {}, hidden: false, disabled: false, parentElement: null, value: '', isConnected: true }); this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false }; }
  get ownerDocument() { return globalThis.document; }
  get textContent() { return this.children.map((c) => (c instanceof El ? c.textContent : String(c))).join(''); }
  set textContent(x) { this.children = [String(x)]; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'value') this.value = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  toggleAttribute() {}
  addEventListener(k, f) { (this.listeners[k] ||= []).push(f); }
  removeEventListener() {}
  append(...c) { this.children.push(...c); }
  prepend(...c) { this.children.unshift(...c); }
  replaceChildren(...c) { this.children = c; }
  after() {}
  before() {}
  remove() {}
  focus() {}
  blur() {}
  closest() { return null; }
  contains() { return false; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  *all() { for (const c of this.children) if (c instanceof El) { yield c; yield* c.all(); } }
  querySelectorAll(sel) { const k = dataKey(sel), c = sel.match(/^\.([\w-]+)$/)?.[1]; return k || c ? [...this.all()].filter((e) => (k ? k in e.dataset : e.className.split(' ').includes(c))) : []; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
  fire(type) { for (const f of this.listeners[type] || []) f({ type, target: this, key: '', preventDefault() {}, stopPropagation() {} }); }
}
const store = new Map();
Object.assign(globalThis, {
  window: globalThis,
  document: Object.assign(new El('html'), { head: new El('head'), body: new El('body'), documentElement: new El('html'), defaultView: globalThis, activeElement: null, createElement: (t) => new El(t), createElementNS: (n, t) => new El(t), createTextNode: (t) => String(t), getElementById: () => null }),
  location: { href: 'http://localhost/', search: '', hash: '', pathname: '/' },
  localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
  requestAnimationFrame: (f) => setTimeout(f, 0),
  MutationObserver: class { observe() {} disconnect() {} },
  addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true,
});

// 'three' is an import map entry on the page
const THREE = pathToFileURL(path.join(REPO, 'public_html/assets/vendor/three/current/')).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { return next(s === 'three' ? '${THREE}three.module.js' : s.startsWith('three/addons/') ? '${THREE}addons/' + s.slice(13) : s, c); }`));
const load = (f) => import(pathToFileURL(path.join(APP, f)).href);
const words = JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8'));
(await load('i18n.js')).init({ locale: 'en', strings: words });
const P = await load('part.js');
const S = await load('sketch.js');
const { mountParams } = await load('params-panel.js');

// ---- a box with a sketch text on it, and the Parameters panel over it ----
const part = P.newPart('Plate'), sk = S.newSketch();
S.addRect(sk, [0, 0], [40, 20]);
sk.texts = [{ id: 't1', text: 'ACME', font: 'sans', size: 10, x: 0, y: 0, loops: [] }];
const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
const box = P.addFeature(part, 'extrude', { sketch: s.id, depth: 8 });
const root = new El(), panel = new El();
panel.dataset.params = ''; root.append(panel);
let said = '';
const pp = mountParams({
  root, part: () => part, status: (m) => { said = m; }, mode: () => 'model', fileBase: () => 'Plate', ask: async () => 'cancel',
  commit: (label, fn) => { fn(); pp.render(); return { ok: true }; }, change: (label, fn) => { fn(); return { ok: true }; }, adopt: (fn) => fn?.(),
  idle: () => true, alone: () => true, fresh: () => false, regen: () => null, built: async () => null, rebuild() {}, measured: () => null, buildPart: () => part, linksCard: () => null, download() {}, openText() {},
});
pp.render();
const find = (k) => panel.querySelector(`[data-${k}]`);
function add(name, kind, value) {
  said = '';
  find('new-name').value = name;
  find('new-kind').value = kind; find('new-kind').fire('change');
  find(kind === 'choice' ? 'new-choices' : 'new-expr').value = value;
  find('add-var').fire('click');
  return said;
}
/** What a sketch text's Words follow or Font follows list offers. */
const offers = (field) => [...pp.textLink(s.id, 't1', field)?.all() || []].filter((e) => e.tagName === 'OPTION').map((e) => e.value).filter(Boolean);
/** Type `=name` into the box's Depth, as the status line of a number says. */
async function typeInDepth(text) {
  const field = pp.numInput(box.depth, () => {}, {}, `${box.id}.depth`), i = [field, ...field.all()].find((e) => e.tagName === 'INPUT');
  said = ''; i.value = text; i.fire('change');
  await new Promise((r) => setTimeout(r, 0));
  return said;
}
const WORDS = words['param.link.words'], FONT = words['param.link.font'];

const n = add('w', 'number', '12');
ok(n === 'Added w = 12. Type =w into any number to drive it.', 'a number: type =w into any number', n);
const took = await typeInDepth('=w');
ok(part.params.links.some((l) => l.target === `${box.id}.depth` && l.expr === 'w'), 'and =w in the Depth box is taken', took);

const c = add('finish', 'choice', 'Matte\nGloss');
ok(/^Added finish = “Matte”\. /.test(c) && !/number|=finish/.test(c), 'a choice: no advice to type =finish into a number', c);
ok(c.includes('sketch text') && c.includes(`pick finish under “${WORDS}”`) && !c.includes(FONT), 'it names the list of a sketch text that takes it, and not the font: Matte is no font', c);
ok(offers('text').includes('finish'), `finish is in that list (${WORDS})`, offers('text').join());
const refused = await typeInDepth('=finish');
ok(/finish is a word, not a number/.test(refused) && !part.params.links.some((l) => l.expr.includes('finish')), '=finish in the Depth box is refused, as before', refused);

const w = add('label', 'word', 'BOLT 7');
ok(/^Added label = “BOLT 7”\. /.test(w) && !/number|=label/.test(w) && w.includes(`pick label under “${WORDS}”`) && !w.includes(FONT), 'a word: the words of a sketch text', w);

const f = add('face', 'choice', 'Sans\nSerif\nMono');
ok(f.includes(`pick face under “${WORDS}” or “${FONT}”`), 'a choice of fonts: the words or the font', f);
ok(offers('font').includes('face'), `face is in the ${FONT} list`, offers('font').join());

const long = add('long', 'word', 'x'.repeat(200));
ok(long.includes('“' + 'x'.repeat(60) + '”') && !long.includes('x'.repeat(61)), 'a long word is cut to 60 letters in the line, as when it is changed', long);
done();
