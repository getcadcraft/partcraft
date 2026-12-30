#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: light
/**
 * MW.1742: a .3dm opened with exact surfaces keeps its layers, its colors and its hidden objects. They reach the part's Surfaces set,
 * stay through the list's import, eyes and file, go with a solid that is baked into the part, and are written again into a .3dm.
 * Without a browser: the list is drawn by the panel into a stand-in page; the adapter (surfaces-pc.js) runs with the vendored
 * three.js and a stand-in for the panel.
 * The reading checks use fixtures/showcase/3dm-sampler.3dm, a file another library wrote (layers "Red", "Hidden" (switched off)
 * and "Red::Child"; a box on the hidden layer; blocks with parts on it). The writing checks build their file here with write3dm.
 *   node bin/test-partcraft-3dm-layers.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import * as nodeModule from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/partcraft/dev');
const app = (p) => import(pathToFileURL(path.join(APP, p)).href);
const vendor = (p) => pathToFileURL(path.join(ROOT, 'public_html/assets/vendor', p)).href;
let pass = 0, fail = 0;
const ok = (c, what, d) => { if (c) pass++; else { fail++; console.log('  FAIL  ' + what + (d !== undefined ? ' - ' + JSON.stringify(d)?.slice(0, 300) : '')); } };
/** A part of the test that cannot even run (the code is not there) is one failure; the rest still run. */
const section = async (name, f) => { try { await f(); } catch (e) { ok(false, name + ': ' + (e && e.message)); } };

// for surfaces-pc.js alone: 'three' is the vendored file (the page's import map does this) and the panel only keeps what it is handed
const THREE_URL = vendor('three/current/three.module.js');
const PANEL_URL = 'data:text/javascript,' + encodeURIComponent('export const mountSurfacesPanel = (box, host) => { globalThis.ccTestPanel = host; return { refresh() {}, dispose() {} }; };');
if (nodeModule.registerHooks) nodeModule.registerHooks({ resolve: (spec, context, next) => (spec === 'three' ? { url: THREE_URL, shortCircuit: true } : spec === './nurbs-ui/panel.js' && context.parentURL?.endsWith('/surfaces-pc.js') ? { url: PANEL_URL, shortCircuit: true } : next(spec, context)) });
else nodeModule.register('data:text/javascript,' + encodeURIComponent('let to; export const initialize = (d) => { to = d; }; export const resolve = (s, c, next) => (s === "three" ? { url: to.three, shortCircuit: true } : s === "./nurbs-ui/panel.js" && c.parentURL?.endsWith("/surfaces-pc.js") ? { url: to.panel, shortCircuit: true } : next(s, c));'), { data: { three: THREE_URL, panel: PANEL_URL } });

const I = await app('i18n.js');
I.init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const N = await app('nurbs/index.js');
const G = await app('3dm/geom.js');
const { read3dm } = await app('3dm/index.js');
const { write3dm } = await app('3dm/write.js');
const { Session } = await app('nurbs-ui/session.js');
const { report3dm } = await app('nurbs-ui/panel.js');
const P = await app('part.js');
const K = await app('kernel.js');
const MI = await app('meshimport.js');

const sampler = new Uint8Array(fs.readFileSync(path.join(ROOT, 'fixtures/showcase/3dm-sampler.3dm')));
const D = N.doc;
const named = (doc, name) => doc.items.filter((i) => i.name === name);
const convert = (change) => { const m = read3dm(sampler); if (change) change(m); return N.from3dm.from3dm(m, G); };

await section('reading', () => {
  const { doc, report } = convert();
  const L = doc.layers || [];
  ok(L.map((l) => l.name).join() === 'Red,Hidden,Child', 'the layers come along', L);
  ok(L[0].color === '#c81e1e' && L[1].color === '#1e1ec8', 'with their colors', L);
  ok(L[1].hidden === true && !L[0].hidden && L[2].parent === 0 && D.layerPath(doc, 2) === 'Red::Child', 'the switched-off layer stays off and the child sits under its parent', L);
  const box = named(doc, 'Box');
  ok(box.length === 6 && box.every((i) => i.layer === 1 && D.itemHidden(doc, i) && !i.hidden), 'the box on the switched-off layer is there, hidden by its layer', box.length);
  ok(report.hidden === 5 && report.failed === 0, 'the report counts what came in hidden', report);
  ok(named(doc, 'Sphere').every((i) => D.itemColor(doc, i) === '#c81e1e' && !i.color && !D.itemHidden(doc, i)), 'by layer: the layer\'s color shows');
  ok(named(doc, 'Meshed box').every((i) => i.color === '#c87814') && named(doc, 'By material').every((i) => i.color === '#b48c3c'), 'by object and by material: its own color');
  const words = report3dm(I.t, report, 'a.3dm');
  ok(words.includes('brought in hidden: 5.') && words.includes('Hidden objects left out: 2.') && !words.includes('open the file as a mesh'), 'the status line: five came in hidden; the two meshes on the switched-off layer are left out, without the advice to open the file as a mesh', words);
  // with that layer on, one of the two meshes shows: opening the file as a mesh gets that one only
  const on = convert((m) => { m.layers[1].visible = true; }).report, said = report3dm(I.t, on, 'a.3dm');
  ok(on.meshes === 1 && on.hiddenMeshes === 1 && said.includes('open the file as a mesh to get them): 1.') && said.includes('Hidden objects left out: 1.'), 'the advice counts the meshes that show', said);
});

await section('hidden objects and blocks', () => {
  const only = (m, name) => m.objects.filter((o) => o.attrs.name === name);
  const a = convert((m) => { only(m, 'Sphere')[0].attrs.visible = false; only(m, 'Circle')[0].attrs.mode = 1; });
  ok(named(a.doc, 'Sphere').length === 1 && named(a.doc, 'Sphere')[0].hidden === true, 'a hidden surface comes in hidden', named(a.doc, 'Sphere'));
  ok(named(a.doc, 'Circle').length === 1 && named(a.doc, 'Circle')[0].hidden === true && a.report.curves === 11, 'a hidden curve comes in hidden', a.report);
  ok(a.report.hidden === 7, 'both are counted', a.report);
  // a hidden block placement hides what it places; by parent takes the placement's color
  const b = convert((m) => {
    const inBlock = new Set([...m.blocks.values()].flatMap((x) => x.objects));
    for (const o of m.objects) {
      if (o.geom.cls === 'instanceRef' && !inBlock.has(o.attrs.id)) Object.assign(o.attrs, { visible: false, colorSource: 1, color: [1, 2, 3, 0] });
      if (inBlock.has(o.attrs.id)) Object.assign(o.attrs, { colorSource: 3, layer: 0 });
    }
  });
  const placed = b.doc.items.filter((i) => i.color === '#010203');
  ok(placed.length > 0 && placed.every((i) => i.hidden === true), 'what a hidden block places is hidden, and "by parent" takes the block\'s color', placed.length);
  const plain = convert();
  ok(b.doc.items.length === plain.doc.items.length, 'nothing is left out either way', [b.doc.items.length, plain.doc.items.length]);
});

await section('the doc, untrusted', () => {
  const curve = { deg: 1, knots: [0, 0, 1, 1], cvs: [[0, 0, 0], [1, 0, 0]] };
  const d = D.cleanDoc({ format: D.FORMAT, version: 1, unit: 'mm', links: [],
    layers: [{ name: 'A\u0007', color: 'red', parent: 1 }, { name: 'B', color: '#ABCDEF', parent: 0, hidden: 'yes' }, null],
    items: [{ id: 'c1', kind: 'curve', curve, layer: 9, color: 'url(x)' }, { id: 'c2', kind: 'curve', curve, layer: 1, color: '#00FF00' }] });
  ok(d.layers.length === 3 && d.layers[0].name === 'A' && !('color' in d.layers[0]) && d.layers[1].color === '#abcdef' && !d.layers[1].hidden, 'bad layer fields are cleaned', d.layers);
  ok(d.items[0].layer === undefined && d.items[0].color === undefined && d.items[1].layer === 1 && d.items[1].color === '#00ff00', 'a layer that is not there and a bad color are dropped', d.items);
  ok(D.layerHidden(d, 0) === false && D.layerPath(d, 0) === 'B::A', 'layers that name each other as parents do not loop', D.layerPath(d, 0));
  ok(!('layers' in D.cleanDoc(D.newDoc())), 'a set with no layers is written as before');
});

await section('the list: import, eyes, the file', () => {
  const S = new Session(N);
  const { doc } = convert();
  S.importDoc(doc);
  const count = (f) => S.doc.items.filter(f).length;
  ok(S.doc.layers?.length === 3 && named(S.doc, 'Box').every((i) => i.layer === 1) && named(S.doc, 'Meshed box')[0].color === '#c87814', 'import keeps layers and colors', S.doc.layers);
  S.importDoc(doc);
  ok(S.doc.layers.length === 3, 'the same file again joins the same layers', S.doc.layers);
  const other = D.cleanDoc({ ...doc, layers: doc.layers.map((l) => (l.name === 'Red' ? { ...l, color: '#000001' } : l)) });
  S.importDoc(other);
  ok(S.doc.layers.map((l) => l.name).join() === 'Red,Hidden,Child,Red (2),Child' && S.doc.layers[0].color === '#c81e1e', 'a layer that differs comes in beside the one there', S.doc.layers);
  S.undo(); S.undo();
  const shown = () => count((i) => !D.itemHidden(S.doc, i)), was = shown();
  ok(S.setLayerHidden(1, false) && shown() > was && named(S.doc, 'Box').every((i) => !D.itemHidden(S.doc, i)), 'the layer\'s eye shows what is on it', [was, shown()]);
  ok(S.setLayerHidden(0, true) && D.layerHidden(S.doc, 2), 'a layer off takes the layers under it');
  S.undo();
  const solid = S.doc.solids.find((b) => b.name === 'Box');
  ok(S.setSolidHidden(solid.id, true) && named(S.doc, 'Box').every((i) => i.hidden === true), 'the solid\'s eye hides all its faces');
  S.setSolidHidden(solid.id, false);
  ok(named(S.doc, 'Box').every((i) => !('hidden' in i)), 'and shows them again');
  const back = D.fromJSON(D.toJSON(S.doc));
  ok(JSON.stringify(back.layers) === JSON.stringify(S.doc.layers) && back.items.every((it, k) => it.layer === S.doc.items[k].layer && it.color === S.doc.items[k].color && it.hidden === S.doc.items[k].hidden), 'saved and opened again, nothing is lost');
});

await section('the list on screen', async () => {
  // the real panel, with just enough of a page to draw into
  class El {
    constructor(tag) { this.tag = tag; this.nodeType = 1; this.kids = []; this.dataset = {}; this.attrs = {}; this.style = {}; this.on = {}; this.textContent = ''; }
    addEventListener(k, f) { this.on[k] = f; }
    setAttribute(k, v) { this.attrs[k] = v; }
    append(...c) { this.kids.push(...c); }
    replaceChildren(...c) { this.kids = c; }
    querySelector() { return null; }
  }
  globalThis.document = { createElement: (tag) => new El(tag), createTextNode: (textContent) => ({ nodeType: 3, textContent }) };
  try {
    const { mountSurfacesPanel } = await app('nurbs-ui/panel.js');
    const box = new El('div'), saved = [], said = [];
    let panel = null;
    const S = new Session(N, { onChange: () => panel?.refresh() });
    panel = mountSurfacesPanel(box, { t: I.t, session: S, view: {}, setView() {}, base: () => 'sampler', print: (text) => said.push(text),
      save: (name, data) => saved.push({ name, data }), threedmOut: async (objects, userText, layers) => write3dm({ objects, userText, layers }) });
    S.importDoc(convert().doc);
    const all = (e, out = []) => { if (e?.nodeType === 1) { out.push(e); for (const k of e.kids) all(k, out); } return out; };
    const button = (key, value) => all(box).find((e) => e.dataset[key] === value);
    const rows = all(box).find((e) => e.dataset.nurbsItems !== undefined).kids;
    let layer = null, under = true;
    for (const r of rows) {
      if (r.dataset.nurbsLayer !== undefined) layer = Number(r.dataset.nurbsLayer);
      else under = under && S.doc.items.find((i) => i.id === r.dataset.nurbsItem).layer === layer;
    }
    const heads = rows.filter((r) => r.dataset.nurbsLayer !== undefined).map((r) => r.dataset.nurbsLayer);
    ok(heads.join() === '0,2,1' && under && rows.length === heads.length + S.doc.items.length, 'the items are listed under their layers, a sub-layer after its parent', [heads, under, rows.length]);
    ok(['0', '1', '2'].every((i) => button('nurbsLayerHide', i)) && button('nurbsLayerHide', '1').attrs['aria-label'] === I.t('nurbs.ui.layer.show', { name: 'Hidden' }), 'each layer has its eye', button('nurbsLayerHide', '1')?.attrs);
    // the export buttons: STEP says what was hidden, .3dm keeps the layers
    const hidden = S.doc.items.filter((i) => D.itemHidden(S.doc, i)).length;
    button('nurbsExport', 'step').on.click();
    ok(hidden === 30 && said.at(-1).includes(I.t('nurbs.ui.exported_hidden', { n: hidden })), 'STEP… holds the hidden ones too, and says how many', said.at(-1));
    button('nurbsExport', '3dm').on.click();
    await new Promise((done) => setTimeout(done, 50));
    const m = saved.length === 2 ? read3dm(saved[1].data) : null;
    ok(saved[1]?.name === 'sampler.3dm' && m.layers.map((l) => l.name).join() === 'Red,Hidden,Child' && m.layers[1].visible === false, '.3dm… writes the layers', [saved.map((s) => s.name), m?.layers.map((l) => l.name)]);
    button('nurbsLayerHide', '1').on.click();
    ok(named(S.doc, 'Box').every((i) => !D.itemHidden(S.doc, i)), 'the eye switches the layer on');
    ok(S.doc.solids.every((b) => button('nurbsSolidHide', b.id)), 'each solid has its eye');
    const solid = S.doc.solids.find((b) => b.name === 'Meshed box');
    button('nurbsSolidHide', solid.id).on.click();
    ok(named(S.doc, 'Meshed box').every((i) => i.hidden === true), 'which hides the solid');
    button('nurbsSolidHide', solid.id).on.click();
    ok(named(S.doc, 'Meshed box').every((i) => !i.hidden), 'and shows it again');
    // layers nested thousands deep are listed, one inside the other
    const deep = new Session(N), line = D.add(D.newDoc(), 'curve', { deg: 1, knots: [0, 0, 1, 1], cvs: [[0, 0, 0], [10, 0, 0]] }).doc;
    deep.importDoc({ ...line, layers: Array.from({ length: 5000 }, (_, i) => ({ name: 'n' + i, ...(i ? { parent: i - 1 } : {}) })), items: line.items.map((i) => ({ ...i, layer: 4999 })) });
    const other = new El('div');
    mountSurfacesPanel(other, { t: I.t, session: deep, view: {}, setView() {}, base: () => 'deep', print() {}, save() {} });
    const list = all(other).find((e) => e.dataset.nurbsItems !== undefined).kids;
    ok(list.length === 5001 && list[0].dataset.nurbsLayer === '0' && list[4999].dataset.nurbsLayer === '4999' && list[5000].dataset.nurbsItem === deep.doc.items[0].id, '5,000 layers, each inside the one before', list.length);
  } finally { delete globalThis.document; }
});

await section('a .3dm saved again', () => {
  const S = new Session(N);
  S.importDoc(convert().doc);
  const sphere = named(S.doc, 'Sphere')[0];
  S.setHidden(sphere.id, true);
  const box = S.doc.solids.find((b) => b.name === 'Box');
  const own = named(S.doc, 'Meshed box')[0];
  const lone = D.add(S.doc, 'curve', named(S.doc, 'Circle')[0].curve, { name: 'No layer' });
  const out = N.to3dm.to3dm(lone.doc);
  const bytes = write3dm({ application: 'test', objects: out.objects, layers: out.layers });
  const m = read3dm(bytes);
  ok(m.layers.map((l) => l.name).join() === 'Red,Hidden,Child,Default' && m.unreadable === 0, 'the layers are written, and one for what had none', m.layers.map((l) => l.name));
  ok(m.layers[1].visible === false && m.layers[0].visible === true && m.layers[2].path === 'Red::Child' && m.layers[0].color.slice(0, 3).join() === '200,30,30', 'off, parent and color', m.layers);
  const obj = (name) => m.objects.filter((o) => o.attrs.name === name);
  ok(obj('Sphere').length === 1 && obj('Sphere')[0].attrs.visible === false && obj('Sphere')[0].attrs.mode === 1, 'a hidden object is written hidden', obj('Sphere')[0]?.attrs);
  ok(obj('Box').length === 1 && obj('Box')[0].attrs.layer === 1 && obj('Box')[0].attrs.visible === true && box.faces.length === 6, 'what only its layer hides stays visible on that layer', obj('Box')[0]?.attrs);
  ok(own.color === '#c87814' && obj('Meshed box')[0].attrs.colorSource === 1 && obj('Meshed box')[0].attrs.color.slice(0, 3).join() === '200,120,20', 'an own color is written by object');
  const again = N.from3dm.from3dm(m, G).doc;
  const hiddenNames = (d) => [...new Set(d.items.filter((i) => D.itemHidden(d, i)).map((i) => i.name))].sort().join();
  ok(hiddenNames(again) === hiddenNames(lone.doc), 'read again, the same things are hidden', [hiddenNames(again), hiddenNames(lone.doc)]);
  ok(D.itemColor(again, named(again, 'Cylinder')[0]) === '#c81e1e' && named(again, 'Meshed box')[0].color === '#c87814', 'and show in the same colors');
});

await section('black, and no color at all', () => {
  const black = convert((m) => { for (const o of m.objects) if (o.attrs.name === 'Sphere') Object.assign(o.attrs, { colorSource: 1, color: null }); });
  ok(named(black.doc, 'Sphere').every((i) => i.color === '#000000'), 'black by object (not written in the record) is black, not the layer\'s color', named(black.doc, 'Sphere')[0]?.color);
  // a set with no layers and no colors, saved and opened again, is still without them
  const doc = D.add(D.newDoc(), 'curve', { deg: 1, knots: [0, 0, 1, 1], cvs: [[0, 0, 0], [10, 0, 0]] }, { name: 'L' }).doc;
  const again = (d) => { const out = N.to3dm.to3dm(d); return N.from3dm.from3dm(read3dm(write3dm({ objects: out.objects, layers: out.layers })), G).doc; };
  const one = again(doc);
  ok(!one.layers && one.items.length === 1 && D.itemColor(one, one.items[0]) === null, 'no layers, no color: nothing turns black', [one.layers, one.items[0]?.color]);
  // beside real layers the stand-in layer comes back, still without a color
  const S = new Session(N);
  S.importDoc(convert().doc);
  const two = again(D.add(S.doc, 'curve', doc.items[0].curve, { name: 'Loose' }).doc), loose = named(two, 'Loose')[0];
  ok(two.layers[loose.layer].name === 'Default' && !two.layers[loose.layer].color && D.itemColor(two, loose) === null, 'the added "Default" layer has no color of its own', two.layers[loose.layer]);
});

await section('files saved before, deep and crowded layers', () => {
  const line = { deg: 1, knots: [0, 0, 1, 1], cvs: [[0, 0, 0], [10, 0, 0]] };
  const doc = D.add(D.newDoc(), 'curve', line, { name: 'L' }).doc;
  const m = read3dm(write3dm({ objects: N.to3dm.to3dm(doc).objects, layers: [{ name: 'Default', color: [0, 0, 0] }] }));
  // as the writer marked it before this change
  m.layers[0].id = '4D573934-0001-4CC0-9D00-000000000001';
  const old = N.from3dm.from3dm(m, G).doc;
  ok(!old.layers && D.itemColor(old, old.items[0]) === null, 'a file saved before does not open black', [old.layers, old.items[0]?.color]);
  const real = N.from3dm.from3dm(read3dm(write3dm({ objects: N.to3dm.to3dm(doc).objects, layers: [{ name: 'Default', color: [0, 0, 0] }] })), G).doc;
  ok(real.layers?.[0].color === '#000000', 'a black "Default" layer written now stays black', real.layers);
  const walls = N.from3dm.from3dm(read3dm(write3dm({ objects: N.to3dm.to3dm(doc).objects, layers: [{ name: 'Walls' }] })), G).doc;
  ok(walls.layers?.[0].name === 'Walls', 'a lone layer with a name of its own is kept', walls.layers);
  const deep = Array.from({ length: 70 }, (_, i) => ({ name: 'n' + i, ...(i ? { parent: i - 1 } : { hidden: true }) }));
  const far = N.from3dm.from3dm(read3dm(write3dm({ objects: N.to3dm.to3dm(doc).objects.map((o) => ({ ...o, layer: 69 })), layers: deep })), G).doc;
  ok(D.itemHidden(far, far.items[0]), 'seventy layers under one that is off: still hidden');
  const S = new Session(N);
  const many = { ...doc, layers: Array.from({ length: 5000 }, (_, i) => ({ name: 'A', color: '#' + (i + 1).toString(16).padStart(6, '0') })) };
  const t0 = performance.now();
  S.importDoc(many);
  ok(S.doc.layers.length === 5000 && new Set(S.doc.layers.map((l) => l.name)).size === 5000 && performance.now() - t0 < 20000, '5,000 layers of one name merge in good time', Math.round(performance.now() - t0));
  S.importDoc(many);
  ok(S.doc.layers.length === 5000, 'and the same again adds none', S.doc.layers.length);
  const loop = new Session(N);
  loop.importDoc({ ...doc, items: doc.items.map((i) => ({ ...i, layer: 1 })), layers: [{ name: 'A', parent: 1, hidden: true }, { name: 'B', parent: 0 }] });
  ok(D.itemHidden(loop.doc, loop.doc.items[0]), 'layers that name each other as parents do not switch on what was off', loop.doc.layers);
});

const { default: Module } = await import(vendor('manifold-3d/current/manifold.js'));
const M = await Module();
M.setup();

await section('commands keep the look', () => {
  const S = new Session(N);
  S.importDoc(convert().doc);
  const look = { layer: 0, color: '#123456' };
  let d = D.add(D.newDoc(), 'curve', { deg: 1, knots: [0, 0, 1, 1], cvs: [[0, 0, 0], [10, 0, 0]] }).doc;
  d = { ...d, layers: S.doc.layers, items: d.items.map((i) => ({ ...i, ...look, hidden: true })) };
  const cut = N.tools.run(d, 'curve.split', { curves: [d.items[0].id], at: 0.5 }, {}).doc;
  ok(cut.items.length === 2 && cut.items.every((i) => i.layer === 0 && i.color === '#123456' && i.hidden === true), 'both halves of a split curve', cut.items.map((i) => [i.layer, i.color, i.hidden]));
  const a = N.solid.box(D.newDoc(), { size: [10, 10, 10] });
  const b = N.solid.box(a.doc, { size: [10, 10, 10], corner: [5, 5, 5] });
  const painted = { ...b.doc, layers: S.doc.layers, items: b.doc.items.map((i) => ({ ...i, ...(N.solid.solid(b.doc, a.id).faces.includes(i.id) ? look : { layer: 1 }) })) };
  const u = N.solid.boolean(null, painted, a.id, b.id, 'union');
  const faces = N.solid.facesOf(u.doc, u.id);
  ok(faces.some((i) => i.layer === 0 && i.color === '#123456') && faces.every((i) => !D.itemHidden(u.doc, i)), 'a Boolean keeps each face\'s color, and its result shows', faces.map((i) => [i.layer, i.color]));
  ok(faces.filter((i) => i.layer === undefined).every((i) => i.color === '#1e1ec8'), 'a face from a layer that is off keeps the color, not the layer', faces.map((i) => [i.layer, i.color]));
  // Thicken and Fillet, from a hidden surface and a hidden solid
  const dressed = (doc) => ({ ...doc, layers: S.doc.layers, items: doc.items.map((i) => ({ ...i, ...look, hidden: true })) });
  const kept = (doc, items) => items.length > 1 && items.every((i) => i.layer === 0 && i.color === '#123456' && !D.itemHidden(doc, i));
  const one = D.add(D.newDoc(), 'surface', a.doc.items[0].surface);
  const th = N.tools.run(dressed(one.doc), 'solid.thicken', { surface: one.id, thickness: 2 }, {});
  const made = th.ids.map((id) => D.item(th.doc, id));
  ok(kept(th.doc, made), 'Thicken keeps the color and the layer, and its result shows', made.map((i) => [i.layer, i.color, i.hidden]));
  const c = N.solid.box(D.newDoc(), { size: [20, 20, 20] });
  const sides = N.solid.solid(c.doc, c.id).faces;
  const round = N.tools.run(dressed(c.doc), 'solid.fillet', { a: sides[0], b: sides[2], radius: 3 }, { manifold: M });
  const rounded = N.solid.facesOf(round.doc, round.doc.solids.at(-1).id);
  ok(rounded.length === 7 && kept(round.doc, rounded), 'so does a Fillet, on all seven faces', rounded.map((i) => [i.layer, i.color, i.hidden]));

  // a round takes the look of a face it rounds. As on main, a face of the result with no color and no layer of its own then takes the body's
  // A (on "Red") and B (on "Blue", or on nothing) joined, then one edge of B's end rounded
  const mid = (f) => N.surface.point(f.surface, ...[N.surface.domainU(f.surface), N.surface.domainV(f.surface)].map(([x, y]) => (x + y) / 2));
  const facesAt = (doc, id) => { const list = N.solid.facesOf(doc, id); return (axis, v) => list.find((f) => Math.abs(mid(f)[axis] - v) < 1e-6).id; };
  const A = N.solid.box(D.newDoc(), { size: [20, 20, 10] });
  const AB = N.solid.box(A.doc, { size: [20, 10, 4], corner: [10, 5, 3] });
  const onA = new Set(N.solid.solid(AB.doc, A.id).faces);
  for (const [lookB, on] of [[{ layer: 1 }, 1], [{}, undefined]]) {
    const two = { ...AB.doc, layers: [{ name: 'Red', color: '#ff0000' }, { name: 'Blue', color: '#0000ff' }], items: AB.doc.items.map((i) => ({ ...i, ...(onA.has(i.id) ? { layer: 0 } : lookB) })) };
    const j = N.solid.boolean(null, two, A.id, AB.id, 'union'), at = facesAt(j.doc, j.id);
    for (const [cmd, args] of [['solid.fillet', { a: at(2, 7), b: at(0, 30), radius: 1 }], ['solid.fillet_edges', { faces: [at(2, 7), at(0, 30)], radius: 1 }]]) {
      const r = N.tools.run(j.doc, cmd, args, { manifold: M }), fs = N.solid.facesOf(r.doc, r.doc.solids.at(-1).id);
      const red = fs.filter((f) => f.layer === 0).length, blue = fs.filter((f) => f.layer === 1).length;
      ok(fs.length === 12 && fs.every((f) => !f.color) && (on === 1 ? red === 6 && blue === 6 : red === 12), cmd + (on === 1 ? ': each face keeps its layer, and the round takes that of the faces it rounds' : ': faces with no look of their own take the body\'s'), fs.map((f) => [f.layer, f.color]));
    }
  }
  // a concave round: an end cap lies in the face at that end and looks like it; where that face has no color, the cap takes the body's
  const floor = N.solid.box(D.newDoc(), { size: [20, 10, 5] });
  const wall = N.solid.box(floor.doc, { size: [5, 10, 16], corner: [0, 0, 4] });
  const L = N.tools.run(wall.doc, 'solid.union', { a: floor.id, b: wall.id }, { manifold: M }).doc;
  const at = facesAt(L, L.solids[0].id), green = at(2, 5), side = at(1, 0);
  const dyed = { ...L, items: L.items.map((i) => ({ ...i, ...(i.id === green ? { color: '#00ff00' } : i.id === side ? { color: '#ff0000' } : {}) })) };
  const inner = N.tools.run(dyed, 'solid.fillet', { a: green, b: at(0, 5), radius: 2 }, { manifold: M });
  const inPlane = (y, r = inner) => N.solid.facesOf(r.doc, r.doc.solids.at(-1).id).filter((f) => f.surface.cvs.every((row) => row.every((p) => Math.abs(p[1] - y) < 1e-6)));
  const looks = [inPlane(0), inPlane(10)].map((list) => list.map((f) => f.color || '-').join());
  ok(looks.join('|') === '#ff0000,#ff0000|#00ff00,#00ff00' && inner.report.fillet.face.every((id) => D.item(inner.doc, id).color === '#00ff00'), 'a concave round\'s end caps look like the faces they lie in, or the body', looks);
  // radius 0 at one end (t 0 is at y=10, t 1 at y=0): the round tapers out, and the cap there stops short of the end face
  for (const [t, short, want] of [[0, 9.2, '#ff0000,#ff0000|#00ff00|#00ff00'], [1, 0.8, '#ff0000|#00ff00,#00ff00|#00ff00']]) {
    const tapered = N.tools.run(dyed, 'solid.fillet', { a: green, b: at(0, 5), radius: 2, points: [{ t, radius: 0 }] }, { manifold: M });
    const got = [0, 10, short].map((y) => inPlane(y, tapered).map((f) => f.color || '-').join()).join('|');
    ok(got === want, 'where the round tapers out its cap looks like the round, radius 0 at t = ' + t, got);
  }
  // the spherical corner where three rounds meet looks like them
  const block = N.solid.box(D.newDoc(), { size: [100, 60, 40] }), of = facesAt(block.doc, block.id);
  const picked = [of(2, 40), of(1, 0), of(0, 100)];
  const red = { ...block.doc, items: block.doc.items.map((i) => (picked.includes(i.id) ? { ...i, color: '#ff0000' } : i)) };
  const three = N.tools.run(red, 'solid.fillet_edges', { faces: [picked[0], picked[1], picked[0], picked[2], picked[1], picked[2]], radius: 5 }, { manifold: M });
  const corner = three.report.corners[0], after = N.solid.facesOf(three.doc, three.doc.solids.at(-1).id);
  ok(corner.kind === 'sphere' && corner.face.length === 1 && D.item(three.doc, corner.face[0]).color === '#ff0000' && after.every((f) => f.color === '#ff0000'), 'and so does a spherical corner', after.map((f) => f.color || '-'));
});

// ---- PartCraft's own side: the adapter, the part, the bake ----
const SP = await app('surfaces-pc.js');
const ws = (await app('workspaces.js')).getWorkspace('surfaces');
const X = await app('exact-3dm.js');

// a stand-in for the page: elements are plain objects, a dialog is answered by the test, the part is built by the mesh kernel
const el = (tag, props, ...kids) => {
  const n = { tag, ...props, dataset: { ...props?.dataset }, kids: kids.flat().filter((k) => k !== null && k !== undefined && k !== false),
    addEventListener() {}, append(...c) { this.kids.push(...c); }, replaceChildren(...c) { this.kids = c; } };
  if (tag === 'select') n.value = (n.kids.find((o) => o.selected) || n.kids[0])?.value ?? '';
  return n;
};
const words = (n) => (typeof n === 'object' && n ? (n.kids || []).map(words).join(' ') : String(n ?? ''));
const find = (n, key) => (typeof n !== 'object' || !n ? null : n.dataset?.[key] !== undefined ? n : (n.kids || []).reduce((f, k) => f || find(k, key), null));
const host = {
  part: P.newPart('Opened'), P, workspace: 'surfaces', regen: null, el,
  commit: (label, fn) => fn(),
  built: async () => { host.regen = K.regenerate(host.part, M); },
  markDirty() {}, rebuild() {}, renderPanel() {},
  view: { camera: { position: { toArray: () => [200, 200, 200] } }, render() {}, setOverlay() {}, setMarks() {} },
};
/** Run a toolbar command of the Surfaces workspace and wait for what it shows first: its dialog, or a line in the status bar. */
const command = (cmd, answer = () => 'cancel') => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(cmd + ': neither a dialog nor a status line')), 30000);
  const done = (v) => { clearTimeout(timer); resolve(v); };
  let asked = null;
  host.ask = async ({ body }) => {
    asked = body;
    let key;
    try { key = answer(body); } catch (e) { clearTimeout(timer); reject(e); return 'cancel'; }   // the dialog is not what the test expects
    if (key === 'cancel') done({ body });
    return key;
  };
  host.status = (text) => done({ body: asked, text });
  ws.command(cmd, host);
});

await section('opened into a part', async () => {
  const opened = await X.exactFrom3dm(N, sampler);
  ok(SP.receive(host, opened.doc, 'Import').ok, 'Open with exact surfaces puts the set into the part');
  const set = host.part.studies?.nurbs;
  ok(set?.layers?.map((l) => l.name).join() === 'Red,Hidden,Child' && set.layers[1].hidden === true, 'the part\'s Surfaces set has the layers', set?.layers);
  ok(named(set, 'Box').every((i) => i.layer === 1) && named(set, 'Meshed box').every((i) => i.color === '#c87814'), 'and layers and colors on its objects');
  const back = P.readPart(JSON.stringify(host.part)).studies.nurbs;
  ok(JSON.stringify(back.layers) === JSON.stringify(set.layers) && back.items.length === set.items.length && back.items.every((i, k) => i.layer === set.items[k].layer && i.color === set.items[k].color && i.hidden === set.items[k].hidden), 'the part file keeps them');

  // what only its layer hides is hidden to the part's own tools too
  const F = await app('fill-surfaces.js');
  const shown = F.shownSurfaces(host.part);
  ok(shown.length === set.items.filter((i) => i.kind === 'surface' && !D.itemHidden(set, i)).length && shown.length < F.surfaceItems(host.part).length && !shown.some((i) => i.name === 'Box'), 'a new Boundary fill starts with the surfaces that show', [shown.length, F.surfaceItems(host.part).length]);
  const S = SP._state.session;
  const curves = () => SP.measureCurves().map((c) => c.id).join();
  const all = S.doc.items.filter((i) => i.kind === 'curve');
  ok(curves() === all.map((i) => i.id).join() && all.length === 11, 'Measure sees every curve that shows', curves());
  S.setLayerHidden(0, true);
  ok(curves() === '', 'and none of those on a layer switched off', curves());
  const none = await command('surfaces-fair');
  ok(none.text === I.t('hull.no_curves'), 'Fair takes none of them either', none);
  const float = await command('surfaces-float');
  ok(float.text === I.t('hull.float.none'), 'nor Float the surfaces on a layer that is off', float.text);
});

await section('fairing checks', async () => {
  const HULL = await app('hull/fair.js');
  const bent = D.add(D.newDoc(), 'curve', { deg: 3, knots: [0, 0, 0, 0, 1, 1, 1, 1], cvs: [[0, 0, 0], [10, 10, 0], [20, -10, 0], [30, 0, 0]] }, { name: 'S' }).doc;
  const on = (hidden) => HULL.fairProblems(N, { ...bent, layers: [{ name: 'Lines', ...(hidden ? { hidden: true } : {}) }], items: bent.items.map((i) => ({ ...i, layer: 0 })) }).length;
  ok(on(false) > 0 && on(true) === 0, 'Problems passes over a curve on a layer that is off', [on(false), on(true)]);
});

await section('float takes the surfaces that show', async () => {
  const box = N.solid.box(D.newDoc(), { size: [40, 20, 30] }).doc;
  const spare = { ...box.items[0].surface, cvs: box.items[0].surface.cvs.map((row) => row.map((p) => [p[0] + 500, p[1], p[2]])) };   // a face far away
  const off = D.add(box, 'surface', spare, { name: 'Spare' }).doc;
  SP._state.session.load({ ...off, layers: [{ name: 'Construction', hidden: true }], items: off.items.map((i) => (i.name === 'Spare' ? { ...i, layer: 0 } : i)) });
  const float = await command('surfaces-float');
  const said = words(float.body);
  ok(said.includes(I.t('hull.float.intro', { n: 6 })), 'six surfaces are counted', said.slice(0, 200));
  // the face far away is left out: taken in, it would be a flat opening closed with a lid of its own
  ok(!said.includes('do not close') && said.includes('Closed hull') && said.includes('0 flat opening(s) closed'), 'and only those six are joined: the hull closes, with nothing to cap', said.slice(-400));
});

const bake = async (solid, op = 'add') => {
  const r = await command('surfaces-bake', (body) => { find(body, 'bakeSolid').value = solid.id; find(body, 'bakeOp').value = op; return 'bake'; });
  return { ...r, feature: host.part.features.at(-1) };
};
const solidNamed = (name) => SP._state.session.doc.solids.find((b) => b.name === name);
const colours = () => [...new Set((host.regen.mesh.styles || []).map((s) => s.colour))].sort().join();
const styled = () => !!host.regen.mesh.triStyle && host.regen.mesh.triStyle.every((k) => k >= 0);

await section('baked into the part', async () => {
  SP._state.session.load(convert().doc);
  host.part = P.newPart('Baked');
  const a = await bake(solidNamed('Meshed box'));
  ok(a.feature.type === 'import' && a.feature.op === 'add' && !a.feature.suppressed && host.regen.results.get(a.feature.id).status === 'ok', 'a shown solid is baked as before', [a.feature.op, a.feature.suppressed, host.regen.results.get(a.feature.id)]);
  ok(a.feature.solids?.length === 1 && a.feature.solids[0].tris === a.feature.mesh.nt && a.feature.fcol?.p.join() === '#c87814', 'with its color, kept as an opened file keeps one', [a.feature.solids, a.feature.fcol]);
  ok(colours() === '#c87814' && styled(), 'every triangle of the built body has it', colours());
  ok(a.text.includes('baked into the part (Add to the part)'), 'the usual status line', a.text);
  const again = P.readPart(JSON.stringify(host.part));
  ok(JSON.stringify(again.features.at(-1).fcol) === JSON.stringify(a.feature.fcol) && K.regenerate(again, M).mesh.styles?.[0].colour === '#c87814', 'the part file keeps the color', again.features.at(-1).fcol);
  again.fileColours = false;
  ok(!K.regenerate(again, M).mesh.styles, '"Show the file\'s colors" turned off gives the part its own look again');

  const b = await bake(solidNamed('Box'));
  ok(b.feature.suppressed === true && host.regen.results.get(b.feature.id).status === 'suppressed', 'a hidden solid (its layer off) goes in as a suppressed step, not left out', [b.feature.suppressed, host.regen.results.get(b.feature.id)]);
  ok(b.text.includes('suppressed step') && !b.text.includes('did not build'), 'and the status line says so', b.text);
  ok(colours() === '#c87814', 'it is not in the body while suppressed', colours());
  ok(P.readPart(JSON.stringify(host.part)).features.at(-1).suppressed === true, 'the part file keeps it suppressed');
  delete b.feature.suppressed;
  host.regen = K.regenerate(host.part, M);
  ok(host.regen.results.get(b.feature.id).status === 'ok' && colours() === '#1e1ec8,#c87814', 'unsuppressed, it comes in with its layer\'s color', [host.regen.results.get(b.feature.id), colours()]);

  const c = await bake(solidNamed('Box'), 'cut');
  ok(c.feature.op === 'cut' && !c.feature.suppressed && !c.feature.solids && !c.feature.fcol && c.text.includes('Cut from the part'), 'a cut with a hidden solid is done, and carries no color', [c.feature.suppressed, !!c.feature.fcol, c.text]);
});

await section('faces of two colors, and none', async () => {
  const doc = convert().doc;
  const faces = doc.solids.find((b) => b.name === 'Cylinder').faces;
  SP._state.session.load({ ...doc, items: doc.items.map((i) => (i.id === faces[0] ? { ...i, color: '#00aa55' } : i)) });
  host.part = P.newPart('Two');
  const two = await bake(solidNamed('Cylinder'));
  ok(two.feature.fcol && [...two.feature.fcol.p].sort().join() === '#00aa55,#c81e1e' && colours() === '#00aa55,#c81e1e' && styled(), 'each face keeps its own color', [two.feature.fcol?.p, colours()]);
  // which triangles are green: those of the face that was painted, after the mesh repair moved nothing
  const mesh = N.solid.mesh(SP._state.session.doc, solidNamed('Cylinder').id, { tol: 0.05 });
  let n = 0;
  for (let i = 0; i < two.feature.fcol.r.length; i += 2) if (two.feature.fcol.p[two.feature.fcol.r[i + 1]] === '#00aa55') n += two.feature.fcol.r[i];
  ok(n > 0 && n === Array.from(mesh.triFace).filter((f) => f === 0).length, 'as many green triangles as the painted face has', n);
  // a solid made here has no color: the step is written as before
  SP._state.session.load(N.solid.box(D.newDoc(), { size: [10, 10, 10] }).doc);
  host.part = P.newPart('Plain');
  const plain = await bake(SP._state.session.doc.solids[0]);
  ok(host.regen.results.get(plain.feature.id).status === 'ok' && !('solids' in plain.feature) && !('fcol' in plain.feature) && !('suppressed' in plain.feature), 'no color, nothing added to the step', Object.keys(plain.feature));
});

await section('the repair keeps the tags', () => {
  const box = N.solid.box(D.newDoc(), { size: [10, 10, 10] });
  const mesh = N.solid.mesh(box.doc, box.id, { tol: 0.05 });
  const tags = Int32Array.from(mesh.triFace);
  const kept = MI.repairMesh({ positions: mesh.positions, indices: mesh.indices, triTag: tags }, { tags: true });
  ok(kept.triTag && kept.triTag.length === kept.indices.length / 3 && !kept.round && [0, 1, 2, 3, 4, 5].every((f) => kept.triTag.includes(f)), 'with `tags` the triangles keep their numbers', kept.triTag);
  ok(!('triTag' in MI.repairMesh({ positions: mesh.positions, indices: mesh.indices, triTag: tags })), 'without it the answer is as before');
});

await section('saved from the panel', async () => {
  ws.renderPanel(host, {});
  const out = N.to3dm.to3dm(convert().doc);
  const m = read3dm(await globalThis.ccTestPanel.threedmOut(out.objects, out.userText, out.layers));
  ok(m.layers.map((l) => l.name).join() === 'Red,Hidden,Child' && m.layers[1].visible === false, 'PartCraft\'s .3dm… writes the layers', m.layers.map((l) => l.name));
});

await section('drawn', async () => {
  const { NurbsDisplay } = await app('nurbs-ui/display.js');
  // just enough of three.js for a shaded draw
  class Color { constructor(c) { this.c = c; } setHex(c) { this.c = c; } }
  class Obj { constructor(g, m) { this.geometry = g; this.material = m; this.userData = {}; this.children = []; this.visible = true; } add(o) { this.children.push(o); } remove(o) { this.children = this.children.filter((x) => x !== o); } }
  class Mat { constructor(o) { this.color = new Color(o.color); } dispose() {} }
  class Geo { constructor() { this.userData = {}; this.a = {}; } setAttribute(k, v) { this.a[k] = v; return this; } setIndex() {} dispose() {} }
  const T = { Group: Obj, Line: class extends Obj { get isLine() { return true; } }, Mesh: class extends Obj { get isMesh() { return true; } }, Points: Obj, LineBasicMaterial: Mat, MeshStandardMaterial: Mat, PointsMaterial: Mat, BufferGeometry: Geo, BufferAttribute: class { constructor(a) { this.array = a; } }, DoubleSide: 2 };
  const S = new Session(N);
  S.importDoc(convert().doc);
  const show = new NurbsDisplay(T, N, new Obj());
  show.draw(S.doc);
  const of = (name) => show.cache.get(named(S.doc, name)[0].id).obj;
  ok(of('Sphere').visible && of('Sphere').material.color.c === 0xc81e1e, 'a surface shows in its layer\'s color', of('Sphere').material.color.c);
  ok(of('Meshed box').material.color.c === 0xc87814 && of('Circle').material.color.c === 0xc81e1e, 'its own color, and curves too');
  ok(of('Square').material.color.c === 0x6b7280, 'black is drawn dark grey, so it shows on a dark ground', of('Square').material.color.c);
  ok(!of('Box').visible, 'what is on a layer that is off does not show');
  const was = of('Box');
  S.setLayerHidden(1, false); show.draw(S.doc);
  ok(of('Box') === was && was.visible, 'the layer switched on shows it, without building it again');
  // the curvature colors are scaled by the surfaces that show: a sphere of 100 mm beside one of 1 mm on a layer that is off
  const THREE = await import('three');
  let balls = N.solid.sphere(D.newDoc(), { radius: 100 }).doc;
  const big = balls.items.length;
  balls = N.solid.sphere(balls, { center: [300, 0, 0], radius: 1 }).doc;
  const small = { ...balls, layers: [{ name: 'Off', hidden: true }], items: balls.items.map((i, k) => (k < big ? i : { ...i, layer: 0 })) };
  const view = new NurbsDisplay(THREE, N, new THREE.Group());
  view.draw(small, { mode: 'curvature' });
  const off = view.range().max;
  view.draw({ ...small, layers: [{ name: 'Off' }] }, { mode: 'curvature' });
  ok(Math.abs(off - 1e-4) < 1e-6 && Math.abs(view.range().max - 1) < 1e-3, 'a hidden surface does not set the scale of the curvature colors', [off, view.range().max]);
});

// hardware.field.* are left out: main's slotpeg.js keeps those words itself
const absent = I.missing().filter((k) => !k.startsWith('hardware.field.'));
ok(absent.length === 0, 'every word asked for is in en.json', absent);
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
