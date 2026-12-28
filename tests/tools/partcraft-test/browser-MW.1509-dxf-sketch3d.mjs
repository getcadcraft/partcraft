#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-MW.1509-dxf-sketch3d.mjs — on /lab/partcraft, real clicks: Open DXF with Keep heights as a 3D sketch (lengths and
 * heights as in the file, a dragged corner, Along Z and a dimension, the arc's radius, one Undo), a circle swept along its 3D
 * polyline, save / reopen / edit; the same file as curves; a file of 3000 lines; the Arc and Circle tools.
// gpu-with: public_html/assets/apps/partcraft/dev
 * MW.1693, the picture of the curves (not part of the plain run): ONLY=1693 PART=1|2|3 node tools/partcraft-test/browser-MW.1509-dxf-sketch3d.mjs
 *   tools/gpu-remote/run.sh --session mw1509 --lab --timeout 600 -- tools/partcraft-test/browser-MW.1509-dxf-sketch3d.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
import * as F from './dxf-sketch3d-file.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/mw1509/shots'), exact: false });
const { page, ok, pc } = h;
const J = (v) => JSON.stringify(v);
const settle = async () => { await h.built(); await page.waitForTimeout(400); };
const addons = (on) => pc((v) => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': v }; localStorage.setItem(k, JSON.stringify(p)); }, on);
const fresh = async () => { await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); await window.partcraft.openText(P.toJSON(P.newPart('Heights')), 'Heights.partcraft.json'); }); await settle(); };
const openDxf = async (name, text) => {
  await page.click('[data-import-menu] > summary');
  const chooser = page.waitForEvent('filechooser');
  await page.click('[data-cmd="import-dxf"]');
  await (await chooser).setFiles({ name, mimeType: 'image/vnd.dxf', buffer: Buffer.from(text) });
  await page.waitForSelector('dialog[open] [data-dxf-import]');
};
const dlg = (sel) => page.$eval('dialog[open] ' + sel, (e) => e.textContent).catch(() => null);
const addDxf = async () => { await page.click('dialog[open] button[data-key="ok"]'); await page.waitForTimeout(1500); await settle(); };
const features = () => pc(() => window.partcraft.part.features.map((f) => ({ id: f.id, type: f.type, name: f.name })));
const sketch = () => pc(() => { const s = window.partcraft.sketch3d.sketch || window.partcraft.part.features.find((x) => x.type === 'sketch3d').sketch3d; return JSON.parse(JSON.stringify(s)); });
const at = async (p) => { const [x, y] = await pc((q) => window.partcraft.sketch3d.screen(q), p); const box = await page.locator('[data-s3d-layer]').boundingBox(); return [box.x + x, box.y + y]; };
const clickAt = async (p, mods = []) => { const [x, y] = await at(p); for (const m of mods) await page.keyboard.down(m); await page.mouse.move(x, y, { steps: 2 }); await page.mouse.click(x, y); for (const m of mods) await page.keyboard.up(m); await page.waitForTimeout(80); };
const free = async () => Number(await page.getAttribute('[data-s3d-panel] [data-s3d-free]', 'data-s3d-free'));
const P = (s, id) => { const p = s.points.find((q) => q.id === id); return [p.x, p.y, p.z]; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const lerp = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const edit = async () => { const f = (await features()).find((x) => x.type === 'sketch3d'); await page.dblclick(`.pc-tree [data-id="${f.id}"]`); await page.waitForSelector('[data-s3d-panel]'); await page.waitForTimeout(300); };
const arcPoint = (id, k) => pc(async ([i, t]) => { const S = await import('/assets/apps/partcraft/dev/sketch3d.js'); const c = S.curveNurbs(window.partcraft.sketch3d.sketch, i); const q = S.curvePoints(c, 40); return q[Math.round((q.length - 1) * t)]; }, [id, k]);
/** Click a line near one of a few places along it until exactly that line is picked. */
async function pickLine(s, l, add = false) {
  for (const k of [0.5, 0.35, 0.65, 0.2, 0.8]) {
    await clickAt(lerp(P(s, l.a), P(s, l.b), k), add ? ['Shift'] : []);
    const col = await page.getAttribute(`[data-s3d-layer] [data-line="${l.id}"]`, 'stroke');
    if (/orange/.test(col)) return true;
  }
  return false;
}
/** Click along an arc or a circle until exactly it is picked. */
async function pickRound(id, add = false) {
  for (const k of [0.5, 0.3, 0.7, 0.2, 0.8, 0.4, 0.6]) {
    await clickAt(await arcPoint(id, k), add ? ['Shift'] : []);
    const col = await page.getAttribute(`[data-s3d-layer] [data-arc="${id}"], [data-s3d-layer] [data-circle="${id}"]`, 'stroke');
    if (/orange/.test(col)) return true;
  }
  return false;
}
const value = async () => Number(await page.inputValue('[data-s3d-value]'));
/** Zoom out until every point of the sketch is right of the floating panel and inside the view. */
async function clear() {
  const box = await page.locator('[data-s3d-layer]').boundingBox();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.55);
  for (let i = 0; i < 14; i++) {
    const s = await sketch(), pts = [];
    for (const p of s.points) pts.push(await at([p.x, p.y, p.z]));
    if (pts.every(([x, y]) => x > box.x + 340 && x < box.x + box.width - 30 && y > box.y + 30 && y < box.y + box.height - 30)) return true;
    await page.mouse.wheel(0, 120); await page.waitForTimeout(200);
  }
  return false;
}

const notFound = [];
/** A 404 is judged by its address (the console line has none): /lab/host.json is asked for by every lab page and is not there. */
// (three.js also logs the context this test refuses on purpose, for the flat drawing)
const problems1693 = () => [...h.problems.filter((x) => !/status of 404|Error creating WebGL context/.test(x)), ...notFound];
/** MW.1693: the picture of the curves in Open DXF with Keep heights. */
async function picture() {
  const { dxf, LINE, MAIN_TEXT } = F;
  page.on('response', (r) => { if (r.status() === 404) { console.log('  404 ' + r.url()); if (!/\/host\.json$/.test(r.url())) notFound.push(r.url()); } });
  // every WebGL context the picture ever made, to see that none is left behind; `__noGl` refuses the picture one
  await pc(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    window.__ctx = [];
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      const mine = this.hasAttribute('data-dxf-pic-view') && /webgl/.test(type);
      if (mine && window.__noGl) return null;
      const c = get.call(this, type, ...rest);
      if (mine && c && !window.__ctx.includes(c)) window.__ctx.push(c);
      return c;
    };
  });
  const drawn = () => page.waitForTimeout(500);
  const pic = () => pc(() => { const c = document.querySelector('dialog[open] [data-dxf-pic-view]'), n = document.querySelector('dialog[open] [data-dxf-pic]'); return n && !n.hidden && c?.picture ? { ...c.picture(), list: Number(n.dataset.curves), low: n.querySelector('[data-dxf-pic-low]').textContent, high: n.querySelector('[data-dxf-pic-high]').textContent } : null; });
  const counted = async () => { const m = await dlg('[data-dxf-made]'); const c = /making (\d+) curve/.exec(m); if (c) return Number(c[1]); return [...m.matchAll(/(\d+) (?:line|arc|circle|spline)s?\b/g)].reduce((n, x) => n + Number(x[1]), 0); };
  const range = async () => { const m = /Heights from ([-\d.]+) to ([-\d.]+) mm/.exec(await dlg('[data-dxf-heights]')); return m ? [Number(m[1]), Number(m[2])] : null; };
  const boxClose = (a, b) => { const d = dist(a.min, a.max); return [...a.min, ...a.max].every((v, i) => Math.abs(v - [...b.min, ...b.max][i]) <= 0.001 * d); };
  const keep = () => page.check('dialog[open] [data-dxf-keep-heights]');
  const cancel = async () => { await page.click('dialog[open] button[data-key="cancel"]'); await page.waitForTimeout(150); };
  let v = null, r = null;
  const released = () => pc(() => ({ made: window.__ctx.length, live: window.__ctx.filter((c) => !c.isContextLost()).length, canvases: document.querySelectorAll('[data-dxf-pic-view]').length }));
  const warnings = [];
  page.on('console', (m) => { if (/WebGL context|context lost|Too many active/i.test(m.text()) && !/forceContextLoss|Context Lost\.$/.test(m.text())) warnings.push(m.text()); });

  if (!['2', '3'].includes(process.env.PART)) {   // PART=1, 2, 3: a third each, for a loaded server
  await openDxf('scan.dxf', MAIN_TEXT);
  await drawn();
  ok(await pic() === null, 'no picture before Keep heights is ticked');
  await keep(); await drawn();
  v = await pic(); r = await range(); const n = await counted();
  ok(v && n === 18 && v.curves === n && v.list === n, `(a) ${n} in the summary, ${v?.curves} drawn`);
  ok(v.low === `Lowest ${r[0]} mm` && v.high === `Highest ${r[1]} mm` && Math.abs(v.box.min[2] - r[0]) < 1e-3 && Math.abs(v.box.max[2] - r[1]) < 1e-3, '(a) ' + v.low + ' / ' + v.high + ' = ' + J(r));
  await h.shot('mw1693-picture');
  await page.uncheck('dialog[open] [data-dxf-layer="RING"]'); await drawn();
  v = await pic();
  ok(await counted() === n - 1 && v.curves === n - 1, `(b) RING unticked: ${await counted()} in the summary, ${v.curves} drawn`);
  await page.check('dialog[open] [data-dxf-layer="RING"]');
  await page.check('dialog[open] [data-dxf-as="curves"]'); await drawn();
  v = await pic(); const nc = await counted(); r = await range();
  ok(nc > 0 && nc < n && v.curves === nc && v.high === `Highest ${r[1]} mm`, `(c) loose curves: ${nc} in the summary, ${v.curves} drawn, ${v.high}`);
  await page.check('dialog[open] [data-dxf-as="sketch"]'); await drawn();
  // (d) turn, fit again, keys, wheel
  const at0 = (await pic()).camera;
  const cbox = await page.locator('dialog[open] [data-dxf-pic-view]').boundingBox();
  const mid = [cbox.x + cbox.width / 2, cbox.y + cbox.height / 2];
  await page.mouse.move(...mid); await page.mouse.down(); await page.mouse.move(mid[0] + 60, mid[1] + 20, { steps: 6 }); await page.mouse.up(); await drawn();
  const at1 = (await pic()).camera;
  ok(dist(at0, at1) > 1, '(d) a drag turns the camera by ' + dist(at0, at1).toFixed(1));
  await page.uncheck('dialog[open] [data-dxf-layer="RING"]'); await drawn();
  await page.check('dialog[open] [data-dxf-layer="RING"]'); await drawn();
  await page.mouse.dblclick(...mid); await drawn();
  ok(dist(at0, (await pic()).camera) < 1e-6, '(d) double-click fits it again');
  await page.focus('dialog[open] [data-dxf-pic-view]'); await page.keyboard.press('ArrowLeft'); await drawn();
  const at2 = (await pic()).camera;
  ok(dist(at0, at2) > 1, 'an arrow key turns it');
  await page.mouse.move(...mid); await page.mouse.wheel(0, 240); await drawn();
  ok(dist(at2, (await pic()).camera) > 1, 'the wheel zooms');
  await page.fill('dialog[open] [data-dxf-join]', '0.02'); await drawn();
  const at3 = (await pic()).camera;
  await page.fill('dialog[open] [data-dxf-join]', '0.01'); await drawn();
  ok(dist(at3, (await pic()).camera) < 1e-6, 'the camera is kept across a redraw');
  await page.mouse.dblclick(...mid); await drawn();
  // (e) what arrives has the box of the picture
  const shown = (await pic()).box;
  await addDxf();
  const got = await pc(async () => {
    const S = await import('/assets/apps/partcraft/dev/sketch3d.js');
    const k = window.partcraft.part.features.find((x) => x.type === 'sketch3d').sketch3d, b = { min: [1e99, 1e99, 1e99], max: [-1e99, -1e99, -1e99] };
    const take = (p) => p.forEach((x, i) => { b.min[i] = Math.min(b.min[i], x); b.max[i] = Math.max(b.max[i], x); });
    const centers = new Set([...(k.arcs || []), ...(k.circles || [])].map((e) => e.c));
    for (const p of k.points) if (!centers.has(p.id)) take([p.x, p.y, p.z]);
    for (const e of [...(k.arcs || []), ...(k.circles || [])]) S.curvePoints(S.curveNurbs(k, e.id), 400).forEach(take);
    return b;
  });
  ok(boxClose(shown, got), '(e) the sketch has the box of the picture: ' + J(shown) + ' ' + J(got));
  const one = await released();
  ok(one.made === 1 && one.live === 0 && one.canvases === 0, '(e) one context for the whole window, released on Add: ' + J(one));
  await fresh();
  await openDxf('scan.dxf', MAIN_TEXT); await keep(); await page.check('dialog[open] [data-dxf-as="curves"]'); await drawn();
  const shownC = (await pic()).box;
  await addDxf();
  const gotC = await pc(async () => {
    const N = await import('/assets/apps/partcraft/dev/nurbs/index.js'), b = { min: [1e99, 1e99, 1e99], max: [-1e99, -1e99, -1e99] };
    for (const it of window.partcraft.part.studies.nurbs.items) for (const p of N.curve.tessellate(it.curve, { tol: 1e-4 }).points) p.forEach((x, i) => { b.min[i] = Math.min(b.min[i], x); b.max[i] = Math.max(b.max[i], x); });
    return b;
  });
  ok(boxClose(shownC, gotC), '(e) the curves have the box of the picture: ' + J(shownC) + ' ' + J(gotC));
  if (process.env.PART === '1') return;
  }
  // (f) Cancel and Escape, twenty times
  await h.open(); await fresh();
  await pc(() => { const get = HTMLCanvasElement.prototype.getContext; window.__ctx = []; HTMLCanvasElement.prototype.getContext = function (type, ...rest) { const mine = this.hasAttribute('data-dxf-pic-view') && /webgl/.test(type); if (mine && window.__noGl) return null; const x = get.call(this, type, ...rest); if (mine && x && !window.__ctx.includes(x)) window.__ctx.push(x); return x; }; });
  const openFile = async (name, text) => { await page.setInputFiles('[data-file]', { name, mimeType: 'application/octet-stream', buffer: Buffer.from(text) }); await page.waitForSelector('dialog[open] [data-dxf-import]'); };
  // inside the page, so twenty windows do not each wait for the test's round trips on a loaded server; Escape and Cancel by turns
  // (a key press from the page cannot close a modal window, so Escape is pressed from here every second time)
  const openOne = () => pc(async (text) => {
    const input = document.querySelector('[data-file]'), dt = new DataTransfer();
    dt.items.add(new File([text], 'scan.dxf', { type: 'application/octet-stream' }));
    input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
    const until = async (f) => { for (let k = 0; k < 2400; k++) { const v = f(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } throw new Error('timed out'); };
    (await until(() => document.querySelector('dialog[open] [data-dxf-keep-heights]'))).click();
    await until(() => document.querySelector('dialog[open] [data-dxf-pic]:not([hidden])'));
  }, MAIN_TEXT);
  const times = process.env.PART === '3' ? 0 : 4;   // whole windows are slow on a loaded server: the twenty are on the picture itself, below
  for (let i = 0; i < times; i++) {
    console.log('  window ' + i);
    await openOne();
    if (i % 2) await page.keyboard.press('Escape'); else await pc(() => document.querySelector('dialog[open] button[data-key="cancel"]').click());
    await pc(async () => { while (document.querySelector('dialog[open], [data-dxf-pic-view]')) await new Promise((r) => setTimeout(r, 50)); });   // the close handler removes it a task later
  }
  if (process.env.PART !== '3') {
  const c = await released();
  ok(c.made === 4 && c.live === 0 && c.canvases === 0, '(f) 4 windows closed by Cancel and Escape, no context left: ' + J(c));
  // twenty times over: the picture the window mounts, shown and released as the window does it
  const twenty = await pc(async () => {
    const V = await import('/assets/apps/partcraft/dev/dxf-space-view.js'), before = window.__ctx.length;
    for (let i = 0; i < 20; i++) {
      const v = V.mountSpaceView({ label: 'x' });
      document.body.append(v.node);
      v.show({ lines: [{ kind: 'line', pts: [[0, 0, 0], [10, 10, 5]] }], low: '', high: '', over: null });
      await new Promise((r) => requestAnimationFrame(r));
      v.dispose(); v.node.remove();
    }
    const made = window.__ctx.slice(before);
    return { made: made.length, live: made.filter((x) => !x.isContextLost()).length };
  });
  ok(twenty.made === 20 && twenty.live === 0, '(f) 20 pictures shown and released, no context left: ' + J(twenty));
  ok((await features()).length === 0, '(f) Cancel adds nothing');
  ok(!warnings.length, 'no lost-context warning: ' + J(warnings.slice(0, 2)));
  if (process.env.PART === '2') return;
  }
  // (g) a DWG with heights
  const Fx = await import('./dwg3d-fixture.mjs');
  const m = Fx.model();
  const line = (a, b) => ({ layer: '0', color: { index: 256 }, linetype: 'ByLayer', lineweight: -1, type: 'LINE', start: { x: a[0], y: a[1], z: a[2] }, end: { x: b[0], y: b[1], z: b[2] } });
  m.blocks[0].entities = [line([0, 0, 0], [50, 0, 0]), line([50, 0, 0], [50, 30, 12]), line([0, 40, 30], [20, 40, 30])];
  await page.setInputFiles('[data-file]', { name: 'heights.dwg', mimeType: 'application/octet-stream', buffer: Buffer.from(Fx.dwgBytes(m)) });
  await page.click('dialog[open] button[data-key="sketch"]', { timeout: 90000 });   // the drawing window's "Open as a sketch" leads to the same window
  await page.waitForSelector('dialog[open] [data-dxf-import]', { timeout: 90000 });
  await keep(); await drawn();
  v = await pic(); r = await range();
  ok(v && v.curves === 3 && await counted() === 3 && v.low === `Lowest ${r[0]} mm` && v.high === `Highest ${r[1]} mm` && r[1] === 30, '(g) a DWG: ' + J(v && [v.curves, v.low, v.high]));
  await cancel();
  // (h) a flat file
  await openDxf('flat.dxf', dxf(4, LINE('A', [0, 0, 0], [30, 0, 0])));
  ok(await page.$('dialog[open] [data-dxf-keep-heights]') === null && await page.$('dialog[open] [data-dxf-pic]') === null, '(h) a flat file: no Keep heights, no picture');
  await cancel();
  // too many, and no second WebGL view
  await openDxf('many.dxf', dxf(4, Array.from({ length: 1500 }, (_, i) => LINE('L', [i * 3, 0, i], [i * 3 + 1, 0, i])).flat()));
  await keep(); await page.check('dialog[open] [data-dxf-as="curves"]'); await drawn();
  v = await pic();
  ok(v.curves === 1000 && /showing the first 1000\./.test(await dlg('[data-dxf-pic-over]')) && await page.isDisabled('dialog[open] button[data-key="ok"]'), 'over the limit: the first 1000, Add disabled');
  await cancel();
  await pc(() => { window.__noGl = true; });
  await openDxf('scan.dxf', MAIN_TEXT); await keep(); await drawn();
  const flat = await pc(() => ({ curves: document.querySelectorAll('dialog[open] [data-dxf-pic-svg] [data-curve]').length, note: document.querySelector('dialog[open] [data-dxf-pic-flat]')?.textContent, hidden: document.querySelector('dialog[open] [data-dxf-pic-flat]')?.hidden }));
  ok(flat.curves === 18 && !flat.hidden && /drawn flat/.test(flat.note), 'without WebGL: a flat drawing of ' + flat.curves + ' curves, and it says so');
  await h.shot('mw1693-flat');
  await cancel();
  await pc(() => { window.__noGl = false; });
}

/** The import window's two later checks; ONLY=window runs them alone. */
async function importTail() {
  // ---- the same file as curves
  await fresh();
  await openDxf('scan.dxf', F.MAIN_TEXT);
  await page.check('dialog[open] [data-dxf-keep-heights]');
  await page.check('dialog[open] [data-dxf-as="curves"]');
  ok(/in the Surfaces workspace/.test(await dlg('[data-dxf-keep-note]')), 'with curves chosen the note is the earlier one');
  ok(/curves in space/.test(await dlg('[data-dxf-made]')) && !(await page.isVisible('dialog[open] [data-dxf-hold]')), await dlg('[data-dxf-made]'));
  await addDxf();
  const curves = await pc(() => (window.partcraft.part.studies?.nurbs?.items || []).length);
  ok(curves > 0 && (await features()).length === 0, 'As curves in Surfaces: ' + curves + ' curves and no 3D sketch');

  // ---- 3000 lines
  await fresh();
  const many = F.dxf(4, Array.from({ length: 3000 }, (_, i) => F.LINE('L', [i, i % 2 ? 5 : 0, i / 100], [i + 1, i % 2 ? 0 : 5, (i + 1) / 100])).flat());
  await openDxf('long.dxf', many);
  await page.check('dialog[open] [data-dxf-keep-heights]');
  const over = await dlg('[data-dxf-over]');
  ok(/3000 lines/.test(over || '') && !/[{}]/.test(over) && await page.isDisabled('dialog[open] button[data-key="ok"]'), 'refused for the sketch: ' + over);
  await page.check('dialog[open] [data-dxf-as="curves"]');
  ok(!(await page.isDisabled('dialog[open] button[data-key="ok"]')), 'the curves choice can be added');
  await addDxf();
  ok(await pc(() => (window.partcraft.part.studies?.nurbs?.items || []).length) === 1, 'and opens as one curve');
}

try {
  // no system file picker in a test browser: the app falls back to a file input, which the test can feed
  await h.ctx.addInitScript(() => { try { delete window.showOpenFilePicker; delete window.showSaveFilePicker; } catch { /* none */ } });
  await addons(true);
  await h.open();
  await fresh();

  if (process.env.ONLY === 'window') { await importTail(); ok(!h.problems.filter((x) => !/status of 404/.test(x)).length, 'no console errors but the 404s of this lab'); await h.finish(); }
  // MW.1693: the picture's own checks, run by themselves (ONLY=1693, PART=1, 2 or 3 on a loaded server)
  if (process.env.ONLY === '1693') { await picture(); ok(!problems1693().length, 'no console errors: ' + J(problems1693().slice(0, 4))); await h.finish(); }

  // ---- the dialog
  await openDxf('scan.dxf', F.MAIN_TEXT);
  ok(!(await page.isVisible('dialog[open] [data-dxf-as="sketch"]')), 'the two choices wait for Keep heights');
  await page.check('dialog[open] [data-dxf-keep-heights]');
  ok(await page.isChecked('dialog[open] [data-dxf-as="sketch"]') && await page.isVisible('dialog[open] [data-dxf-hold]'), 'As a 3D sketch is the first choice, with Hold everything in place');
  ok(/in a 3D sketch or as curves/.test(await dlg('[data-dxf-keep-note]')), 'the note under the tick names both: ' + await dlg('[data-dxf-keep-note]'));
  const made = await dlg('[data-dxf-made]'), freeText = await dlg('[data-dxf-free]');
  ok(/16 lines, 1 arc, 1 circle/.test(made) && /17 points/.test(made), made);
  const n0 = Number(/(\d+) free/.exec(freeText || '')?.[1]);
  ok(n0 === 3 * 17 - 1 + 3, freeText);
  await h.shot('mw1509-dialog');
  await page.check('dialog[open] [data-dxf-hold]');
  ok(/: 3 free values/.test(await dlg('[data-dxf-free]')), 'held: ' + await dlg('[data-dxf-free]'));
  await page.uncheck('dialog[open] [data-dxf-hold]');
  await addDxf();
  let f = await features();
  ok(f.length === 1 && f[0].type === 'sketch3d' && f[0].name === 'Sketch3D1', 'one step Sketch3D1: ' + J(f));
  await page.keyboard.press('Control+z'); await settle();
  ok((await features()).length === 0, 'one Undo removes it');
  await page.keyboard.press('Control+y'); await settle();
  ok((await features()).length === 1, 'Redo brings it back');

  // ---- the file's lengths and heights, read in the 3D sketch
  await edit();
  await pc(() => window.partcraft.view.view('iso'));
  await page.waitForTimeout(700);
  ok(await clear(), 'the whole sketch is clear of the panel');
  let s = await sketch();
  ok(await free() === n0, 'the panel says the same free count: ' + await free());
  const fileLengths = [...[F.BOTTOM, F.TOP].flatMap((r) => r.map((p, i) => Math.hypot(r[(i + 1) % 4][0] - p[0], r[(i + 1) % 4][1] - p[1]))), ...F.BOTTOM.map((p, i) => dist([...p, 0], [...F.TOP[i], F.HEIGHT])), ...F.PATH.slice(1).map((p, i) => dist(p, F.PATH[i]))].sort((a, b) => a - b);
  const got = s.lines.map((l) => dist(P(s, l.a), P(s, l.b))).sort((a, b) => a - b);
  ok(got.length === 16 && got.every((v, i) => Math.abs(v - fileLengths[i]) < 1e-3), 'all sixteen lengths are those of the file');
  const zs = (z) => s.points.filter((p) => Math.abs(p.z - z) < 1e-3).length;
  ok(zs(25) === 4 && zs(40) === 1, 'heights 25 and 40: ' + J(s.points.map((p) => +p.z.toFixed(3))));
  const top = s.points.filter((p) => Math.abs(p.z - 25) < 1e-6).map((p) => p.id);
  const posts = s.lines.filter((l) => top.includes(l.a) !== top.includes(l.b));
  const sides = s.lines.filter((l) => top.includes(l.a) && top.includes(l.b));
  let read = 0;
  for (const l of [posts[0], posts[1], sides[0], sides[1]]) if (await pickLine(s, l) && Math.abs(await value() - dist(P(s, l.a), P(s, l.b))) < 1e-3) read++;
  ok(read === 4, 'the Length box reads picked lines: ' + read + ' of 4');
  await clickAt(P(s, top[0]));
  const reading = await page.textContent('[data-s3d-reading]').catch(() => '');
  ok(/z 25 mm/.test(reading), 'a picked corner reads its height: ' + reading);

  // ---- drag a corner of the top rectangle
  const corner = top[2];
  const before = await at(P(s, corner));
  await page.mouse.move(...before); await page.mouse.down(); await page.mouse.move(before[0] + 25, before[1] - 30, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(200);
  let t = await sketch();
  const meet = t.lines.filter((l) => l.a === corner || l.b === corner);
  ok(meet.length === 3 && dist(P(s, corner), P(t, corner)) > 1 && t.points.filter((p) => p.id !== corner && dist(P(s, p.id), P(t, p.id)) > 1e-6).length === 0, 'the corner moved and its three pieces follow');
  await page.keyboard.press('Control+z');
  s = await sketch();

  // ---- Along Z and Distance 25 on a joining line
  ok(await pickLine(s, posts[0]), 'a joining line is picked');
  await page.click('[data-s3d-rel="alongz"]'); await page.waitForTimeout(150);
  ok(await free() === n0 - 2, `Along Z takes two: ${n0} → ${await free()}`);
  s = await sketch();
  ok(await pickLine(s, posts[0]), 'picked again');
  await page.fill('[data-s3d-value]', '25'); await page.click('[data-s3d="dimension"]'); await page.waitForTimeout(150);
  ok(await free() === n0 - 3, `Distance 25 takes one: ${await free()}`);
  s = await sketch();
  const pl = s.lines.find((l) => l.id === posts[0].id);
  ok(Math.abs(dist(P(s, pl.a), P(s, pl.b)) - 25) < 1e-6 && Math.abs(P(s, pl.a)[0] - P(s, pl.b)[0]) < 1e-6, 'it is 25 long along Z');

  // ---- the arc's radius
  // seen square on (Front), the small arc is wide enough to click clear of its center point
  await pc(() => window.partcraft.view.view('front'));
  await page.waitForTimeout(700);
  await clear();
  ok(await pickRound('A1'), 'the arc is picked');
  ok(/Radius/.test(await page.locator('[data-s3d-value]').locator('xpath=..').textContent()) && Math.abs(await value() - 8) < 1e-6, 'the picked arc reads radius 8');
  await page.fill('[data-s3d-value]', '11'); await page.click('[data-s3d="dimension"]'); await page.waitForTimeout(200);
  s = await sketch();
  const arc = s.arcs[0], c = P(s, arc.c);
  ok(Math.abs(dist(P(s, arc.a), c) - 11) < 1e-6 && Math.abs(dist(P(s, arc.b), c) - 11) < 1e-6 && await free() === n0 - 4, 'radius 11, ends on it, free ' + await free());
  await h.shot('mw1509-sketch');

  // ---- everything but the polyline as construction, then the sweep
  const path3 = (l) => [l.a, l.b].every((id) => F.PATH.some((q) => dist(P(s, id), q) < 1e-6));
  await pc(() => window.partcraft.view.view('iso'));
  await page.waitForTimeout(700);
  await page.keyboard.press('Escape');
  await clear();
  const others = s.lines.filter((l) => !path3(l));
  ok(others.length === 12, 'twelve lines are not the polyline: ' + others.length);
  await page.keyboard.press('Escape');
  let first = true;
  for (const l of others) { await pickLine(s, l, !first); first = false; }
  await pc(() => window.partcraft.view.view('front'));
  await page.waitForTimeout(700);
  await clear();
  ok(await pickRound('A1', true) && await pickRound('O1', true), 'the arc and the circle are picked too');
  await page.click('[data-s3d="construction"]'); await page.waitForTimeout(150);
  s = await sketch();
  const solid = [...s.lines, ...(s.arcs || []), ...(s.circles || [])].filter((e) => !e.construction).map((e) => e.id);
  ok(solid.length === 4 && s.lines.filter(path3).every((l) => !l.construction), 'Construction leaves the four legs of the polyline: ' + J(solid));
  await page.click('[data-s3d="finish"]'); await settle(); await settle();
  await pc(async () => {
    const Pm = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const api = window.partcraft, sk = S.newSketch(); S.addCircle(sk, [60, 0], 3);
    api.commit('profile', () => {
      const prof = Pm.addFeature(api.part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
      const s3 = api.part.features.find((x) => x.type === 'sketch3d');
      Pm.addFeature(api.part, 'sweep', { sketch: prof.id, path: [{ sketch: s3.id }] });
    });
  });
  await settle(); await settle();
  const sweep = () => pc(() => { const x = window.partcraft.part.features.find((q) => q.type === 'sweep'), R = window.partcraft.regen, r = R.results.get(x.id); return { status: r.status, message: r.message || '', bodies: R.stats?.bodies, volume: R.stats?.volume, engine: R.krn?.engine || 'mesh' }; });
  let v = await sweep();
  ok(v.status === 'ok' && v.bodies === 1 && v.engine !== 'mesh' && v.volume > 2000, 'a 6 mm circle swept along the polyline builds one body: ' + J(v));
  await h.shot('mw1509-sweep');

  // ---- save, reopen, edit
  const saved = await pc(async () => { const Pm = await import('/assets/apps/partcraft/dev/part.js'); return Pm.toJSON(window.partcraft.part); });
  ok(JSON.parse(saved).version >= 210, 'the file says version ' + JSON.parse(saved).version);
  await pc(async (text) => { const Pm = await import('/assets/apps/partcraft/dev/part.js'); await window.partcraft.openText(Pm.toJSON(Pm.newPart('x')), 'x.partcraft.json'); await window.partcraft.openText(text, 'Heights.partcraft.json'); }, saved);
  await settle(); await settle();
  v = await sweep();
  ok(v.status === 'ok' && v.bodies === 1, 'reopened, it builds: ' + J(v));
  await edit();
  await clear();
  const rad = s.constraints.find((x) => x.type === 'radius').id;
  const field = page.locator(`[data-s3d-edit="${rad}"]`);
  await field.fill('9'); await field.press('Tab'); await page.waitForTimeout(200);
  await page.click('[data-s3d="finish"]'); await settle(); await settle();
  s = await pc(() => window.partcraft.part.features.find((x) => x.type === 'sketch3d').sketch3d);
  ok(Math.abs(dist(P(s, s.arcs[0].a), P(s, s.arcs[0].c)) - 9) < 1e-6, 'edited after reopening: radius 9');

  await importTail();

  // ---- the Arc and Circle tools (a fresh page: the last import left the Surfaces workspace open)
  await h.open();
  await fresh();
  // the reload offers to recover the unsaved parts of this run, and the tour: both float over the view
  const notNow = page.getByRole('button', { name: 'Not now' });
  if (await notNow.count()) await notNow.first().click();
  const tour = await page.getByRole('button', { name: 'Take the tour' }).boundingBox().catch(() => null);
  if (tour) { await page.mouse.click(732, 162); await page.waitForTimeout(400); }   // the card's own close cross, at the 1440 × 900 layout
  ok(!(await page.getByRole('button', { name: 'Take the tour' }).isVisible().catch(() => false)), 'the tour card is closed');
  await page.click('.pc-tools [data-cmd="sketch3d"]');
  await pc(() => window.partcraft.view.view('top'));
  await page.waitForTimeout(600);
  const box = await page.locator('[data-s3d-layer]').boundingBox();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6);
  for (let i = 0; i < 12; i++) { const pts = [await at([-40, 0, -40]), await at([40, 0, 40])]; if (pts.every(([x, y]) => x > box.x + 330 && x < box.x + box.width - 40 && y > box.y + 40 && y < box.y + box.height - 60)) break; await page.mouse.wheel(0, 120); await page.waitForTimeout(150); }
  ok(await page.isVisible('[data-s3d="arc"]') && await page.isVisible('[data-s3d="circle"]'), 'Arc and Circle are beside Line');
  await page.click('[data-s3d="arc"]');
  await clickAt([20, 0, 0], ['Alt']); await clickAt([-20, 0, 0], ['Alt']);
  await page.mouse.move(...await at([0, 0, 20]), { steps: 3 });
  ok(await page.locator('[data-s3d-layer] [data-pending="arc"]').count() === 1, 'the arc is previewed before the third click');
  await clickAt([0, 0, 20], ['Alt']);
  s = await sketch();
  ok(s.arcs?.length === 1 && Math.abs(dist(P(s, s.arcs[0].a), P(s, s.arcs[0].c)) - 20) < 0.5 && Math.abs(s.arcs[0].n[1]) > 0.999 && await free() === 8, 'an arc by three points, 8 free: ' + J(s.arcs));
  await page.click('[data-s3d="circle"]');
  await clickAt([0, 0, -30], ['Alt']);
  await page.keyboard.type('7'); await page.keyboard.press('Enter');
  s = await sketch();
  ok(s.circles?.length === 1 && Math.abs(s.circles[0].r - 7) < 1e-9 && await free() === 14, 'a circle of typed radius 7, 14 free: ' + J(s.circles));
  // a line from the arc's end, tangent to it; a line end on a quarter point of the circle
  await page.click('[data-s3d="line"]');
  await clickAt(P(s, s.arcs[0].a));
  await clickAt([30, 0, -12], ['Alt']);
  await page.keyboard.press('Escape');
  const q = await pc(async () => { const S = await import('/assets/apps/partcraft/dev/sketch3d.js'), A = await import('/assets/apps/partcraft/dev/sketch3d-arc.js'); const k = window.partcraft.sketch3d.sketch, g = S.curveGeometry(k, 'O1'); return A.quarters(g.c, g.n, g.r)[0]; });
  await clickAt(q); await clickAt([25, 0, -35], ['Alt']); await page.keyboard.press('Escape');
  s = await sketch();
  ok(s.constraints.some((x) => x.type === 'oncurve'), 'a line that starts on a quarter point is held on the circle');
  await page.click('[data-s3d="select"]');
  await pickLine(s, s.lines[0]);
  ok(await pickRound('A1', true), 'and the arc');
  const was = await free();
  await page.click('[data-s3d-rel="tangent"]'); await page.waitForTimeout(200);
  ok(await free() === was - 2, `Tangent at the shared end takes two: ${was} → ${await free()}`);
  await h.shot('mw1509-tools');
  await page.click('[data-s3d="finish"]'); await settle();
  ok((await features()).some((x) => x.type === 'sketch3d'), 'Finish adds the step');
  ok(!h.problems.length, 'no console errors: ' + J(h.problems.slice(0, 4)));
} catch (e) { await h.failed(e); }
await h.finish();
