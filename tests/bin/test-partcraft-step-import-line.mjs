#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-step-import-line.mjs — MW.1816: Import in the Surfaces workspace says what came in from a STEP file and what did not
 * (nurbs-ui/panel.js, convert/exact.js, nurbs/step.js lostIn; DOM-free but for a small stand-in): solids, faces and curves, faces not
 * read, faces that do not close, solids that share a face, solids to check. And how far a bound may lie off its face (step.js).
 *   node bin/test-partcraft-step-import-line.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'public_html/assets/apps/partcraft/dev');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, what, detail = '') => { if (c) { pass++; if (VERBOSE) console.log('  ok    ' + what); } else { fail++; console.log('  FAIL  ' + what + (detail !== '' ? ' — ' + detail : '')); } };

const load = (f) => import(pathToFileURL(path.join(APP, f)).href);
const N = await load('nurbs/index.js');
const { Session } = await load('nurbs-ui/session.js');
const { construct: K, curve: C, trim: T, solid: B, doc: D, step: ST } = N;

// ---- how far a bound may lie off its surface
const patch = (x, y) => K.planarPatch([[0, 0, 0], [x, 0, 0], [x, y, 0], [0, y, 0]]);
const bound = (s, pts, z = 0) => ST.trimFromLoops(s, [{ pts3: pts.map(([x, y]) => [x, y, z]), reverse: false, outer: true }]);
const area = (t, whole) => (t ? T.uvArea(t) * whole : whole);   // a flat patch: its parameters run evenly over it
{
  const s = patch(20, 20), square = [[5, 5], [15, 5], [15, 15], [5, 15]], near = area(bound(s, square, 0.02), 400);
  ok(Math.abs(near - 100) < 1e-3, 'a bound 0.02 mm off a small face still cuts it (fitted edges lie that far off)', near);
  ok(bound(s, square, 0.5) === null, 'one 0.5 mm off does not lie on it');
}

// ---- the status line after Import
class El {
  constructor(tag) { this.nodeType = 1; this.tagName = tag; this.children = []; this.dataset = {}; this.attrs = {}; this.listeners = {}; this.value = undefined; }
  set textContent(t) { this.text = String(t); this.children = []; }
  get textContent() { return this.children.length ? this.children.map((c) => c.textContent).join('') : this.text || ''; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'value') this.value = String(v); }
  addEventListener(k, f) { this.listeners[k] = f; }
  append(...c) { this.children.push(...c); }
  replaceChildren(...c) { this.children = c; }
  remove() {}
  querySelector() { return null; }
  find(pred) { if (pred(this)) return this; for (const c of this.children) { const hit = c.find?.(pred); if (hit) return hit; } return null; }
}
globalThis.document = { createElement: (t) => new El(t), createTextNode: (t) => ({ nodeType: 3, textContent: String(t) }) };
const words = JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8'));
const t = (k, v = {}) => (typeof words[k] === 'string' ? words[k].replace(/\{(\w+)\}/g, (m, n) => (n in v ? String(v[n]) : m)) : '«' + k + '»');
const { mountSurfacesPanel, exactLine } = await load('nurbs-ui/panel.js');
const { exactFromEngine } = await load('convert/exact.js');
/** The panel's Import… with this file: { line (what the status line says), doc }. */
async function imported(text) {
  const lines = [], el = new El('div');
  let panel = null;
  const session = new Session(N, { doc: D.newDoc(), onChange: () => panel?.refresh() });
  panel = mountSurfacesPanel(el, { t, session, view: { mode: 'shaded', cvs: false }, setView() {}, collecting() {}, base: () => 'm', print: (x) => lines.push(x), open: async () => ({ name: 'p.step', text }) });
  await el.find((e) => e.listeners.click && e.textContent.includes(t('nurbs.ui.import')))?.listeners.click({});
  return { line: lines.at(-1) || el.textContent, doc: session.doc };
}
const report = (solids, faces, left, more = '') => t('nurbs.ui.exact.report', { file: 'p.step', solids: t('nurbs.ui.exact.solids_' + (solids === 1 ? 'one' : 'other'), { n: solids }), faces: t('nurbs.ui.exact.faces_other', { n: faces }), left }) + more;
const box = B.box(D.newDoc(), { size: [100, 60, 40] }).doc, whole = ST.writeStep(box, { name: 'p' });
const unread = whole.replace(/=PLANE\(/, '=OFFSET_SURFACE(');   // one face on a surface that is not read
/** The same file with the plane of its first face 1 mm out of place: every face reads, and they do not close. */
const apart = (() => { const ax = /=PLANE\('',#(\d+)\)/.exec(whole)[1], p = new RegExp('#' + ax + "=AXIS2_PLACEMENT_3D\\('',#(\\d+),#(\\d+),").exec(whole), pt = (id, kind) => new RegExp('#' + id + '=' + kind + "\\('',\\(([^)]*)\\)\\);").exec(whole), o = pt(p[1], 'CARTESIAN_POINT'), z = pt(p[2], 'DIRECTION')[1].split(',').map(Number); return whole.replace(o[0], o[0].replace(o[1], o[1].split(',').map((x, k) => (Number(x) + z[k]).toFixed(3)).join(','))); })();
const none = t('nurbs.ui.exact.left_none'), notClosed = t('nurbs.ui.exact.left_open', { n: 1 });
let r = await imported(whole);
ok(r.line === report(1, 6, none) && B.solids(r.doc).length === 1, 'Import: a solid and its faces, nothing left out', r.line);
r = await imported(unread);
ok(r.line === report(0, 5, t('nurbs.ui.exact.left_unread', { n: 1 }) + '; ' + notClosed) && B.solids(r.doc).length === 0, 'Import: a face that would not read is said, and that the rest is no solid', r.line);
r = await imported(apart);
ok(r.line === report(0, 6, notClosed) && D.surfaces(r.doc).length === 6 && B.solids(r.doc).length === 0, 'Import: faces that do not close are said, and kept as separate faces', r.line);
const twice = whole.replace(/#\d+=MANIFOLD_SOLID_BREP\('[^']*',(#\d+)\);/, (m, shell) => m + "\n#999999=MANIFOLD_SOLID_BREP('two'," + shell + ');');   // two solids that name the same faces
r = await imported(twice);
ok(r.line === report(1, 6, t('nurbs.ui.exact.left_limit_apart', { n: 1 })) && B.solids(r.doc).length === 1, 'Import: a second solid of the same faces is said, and not as faces that do not close', r.line);
const line = C.line([0, 0, 0], [10, 0, 0]);
r = await imported(ST.writeStep(D.add(box, 'curve', line).doc, { name: 'p' }));
ok(r.line === report(1, 6, none, ' ' + t('nurbs.ui.exact.curves', { n: 1 })) && D.curves(r.doc).length === 1, 'Import: curves are counted beside the faces', r.line);
r = await imported(ST.writeStep(D.add(D.newDoc(), 'curve', line).doc, { name: 'p' }));
ok(r.line === t('nurbs.ui.imported', { n: 1, file: 'p.step' }), 'Import: a file of curves only', r.line);
// a file of a solid none of whose faces reads, and a curve: the curve comes in, and the line says what did not
const mixed = ST.writeStep(D.add(box, 'curve', line).doc, { name: 'p' });
r = await imported(mixed.replace(/=PLANE\(/g, '=OFFSET_SURFACE('));
ok(r.line === report(0, 0, t('nurbs.ui.exact.left_unread', { n: 6 }), ' ' + t('nurbs.ui.exact.curves', { n: 1 })), 'Import: a curve beside a solid that did not read at all: its faces are said', r.line);
const odd = mixed.replace(/(GEOMETRIC_CURVE_SET\('[^']*',\()/, '$1#999998,').replace(/\n(#\d+=GEOMETRIC_CURVE_SET)/, "\n#999998=PARABOLA('',$,5.);\n$1");
r = await imported(odd);
ok(odd.includes('PARABOLA') && r.line === report(1, 6, t('nurbs.ui.exact.left_curves', { n: 1 }), ' ' + t('nurbs.ui.exact.curves', { n: 1 })), 'Import: a curve that would not read is said', r.line);
{
  const { solids, ...plain } = box, bare = { ...plain, solids: solids.map(({ brep, ...b }) => b) }, id = solids[0].id, at = (why) => ST.lostIn?.(bare, { faces: { file: 6, read: 6 }, dropped: [], checks: { [id]: { ok: false, why } } });
  ok(at('volume')?.odd === 1 && at('volume').open === 0 && at('topology').odd === 0, 'a solid that closes, but whose faces and edges do not agree, is one to check', JSON.stringify(at('volume')));
  ok(exactLine(t, { solids: 1, faces: 6, items: 6, left: [], open: 0, odd: 1 }, 'p.step') === report(1, 6, none, ' ' + t('nurbs.ui.exact.odd', { n: 1 })), 'and the line says so', exactLine(t, { solids: 1, faces: 6, items: 6, left: [], open: 0, odd: 1 }, 'p.step'));
}
for (const [what, text, open, solids] of [['whole', whole, 0, 1], ['with a face that does not read', unread, 1, 0], ['that does not close', apart, 1, 0], ['named by two solids', twice, 0, 1]]) {
  const q = await exactFromEngine({ name: 'p.step', text });
  ok(q.open === open && q.solids === solids, `opening a STEP file with exact surfaces, a box ${what}: ${solids} solid, ${open} left open`, JSON.stringify({ open: q.open, solids: q.solids }));
}
{   // `left` counts faces (PartCraft's open report adds it up as such): a solid that shares its faces and a curve have counts of their own
  const q = await exactFromEngine({ name: 'p.step', text: twice }), c = await exactFromEngine({ name: 'p.step', text: odd });
  ok(q.apart === 1 && !q.left.length && c.curves === 1 && !c.left.length, 'opening: neither is counted among the faces left out', JSON.stringify([q.apart, q.left, c.curves, c.left]));
  ok(exactLine(t, c, 'p.step') === report(1, 6, t('nurbs.ui.exact.left_curves', { n: 1 }), ' ' + t('nurbs.ui.exact.curves', { n: 1 })), 'and the line says the curve that would not read', exactLine(t, c, 'p.step'));
}
const used = ['nurbs.ui.exact.curves', 'nurbs.ui.exact.odd', 'nurbs.ui.exact.left_limit_apart', 'nurbs.ui.exact.left_curves'];
ok(used.every((k) => typeof words[k] === 'string' && words['@context'][k]), 'en.json has the new words and their notes');

console.log('partcraft STEP import line: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
