#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-quick-measure.mjs — 0.16 MW.1574 on https://getcadcraft.com/lab/partcraft, by real clicks and keys: Quick measure
 * on a 40 × 25 × 12 block with a 10 mm hole and one rounded corner: the three switches (the Measure card, the Views menu, the
 * command search), a straight edge, the hole's edge, the fillet's arc, three edges with their total, a turned view, inches,
 * a reload, the label over the plate beside it, copying a label and nothing while a sketch is edited.
 *   node tools/partcraft-test/browser-quick-measure.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1574/shots'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
await ctx.addCookies([...labCookie(), { name: 'cc_lang', value: 'en', domain: 'getcadcraft.com', path: '/', secure: true }]);
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-workspace', 'standard'); localStorage.removeItem('cc-workspace-app'); localStorage.setItem('cc-hint-closed:partcraft', '1'); } catch { /* no storage */ } });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() !== 'error' || /\/api\/(library|account)\//.test(m.location()?.url || '') || /status of 429/.test(m.text())) return; problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const wait = (ms = 300) => page.waitForTimeout(ms);
const settle = async () => { await pc(() => window.partcraft.built()); await wait(350); await pc(() => window.partcraft.built()); };
const noRecover = async () => { await wait(600); await pc(() => document.querySelector('dialog[data-autosave-dialog]')?.close()); };
const shot = async (n) => { await wait(250); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const still = async () => {
  let last = '';
  for (let i = 0; i < 40; i++) {
    const now = await pc(() => { const c = window.partcraft.view.camera; return [...c.position.toArray(), ...c.quaternion.toArray(), c.zoom].map((v) => v.toFixed(5)).join(); });
    if (now === last) return;
    last = now; await wait(200);
  }
};
const openPart = async (kind) => {
  await pc(async (kind) => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('T'), sk = S.newSketch();
    if (kind === 'block') { S.addRect(sk, [0, 0], [40, 25]); S.addCircle(sk, [20, 12.5], 5); }
    else S.addRect(sk, [0, 10], [20, 30]);   // on the front plane: a box raised 10 over the plate
    const sf = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: kind === 'block' ? 'top' : 'front' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: sf.id, depth: kind === 'block' ? 12 : 20 });
    window.partcraft.openText(P.toJSON(part), 'T.partcraft.json');
  }, kind);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await settle(); await noRecover();
  if (kind === 'block') {   // round one upright corner: its two ends become arc edges
    await pc(async () => {
      const P = await import('/assets/apps/partcraft/dev/part.js'), B = await import('/assets/apps/partcraft/dev/brep.js');
      const r = window.partcraft.regen, part = JSON.parse(P.toJSON(window.partcraft.part));
      const up = r.edges.filter((e) => e.type === 'line' && Math.abs(e.a[0] - e.b[0]) < 1e-6 && Math.abs(e.a[2] - e.b[2]) < 1e-6);
      up.sort((a, b) => (b.a[0] + b.a[2]) - (a.a[0] + a.a[2]));   // the corner nearest the iso view
      P.addFeature(part, 'fillet', { edges: [B.edgeRef(up[0])], r: 3 });
      window.partcraft.openText(P.toJSON(part), 'T.partcraft.json');
    });
    if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
    await settle(); await noRecover();
  }
  await pc(() => document.querySelector('[data-measure-close]')?.click());
  await view('iso');
};
const view = async (name) => { await pc((n) => { window.partcraft.view.view(n); window.partcraft.view.fit(); }, name); await still(); await wait(); };
/** A screen point on a visible edge that is picked there: kind 'long' (a straight 40), 'hole', 'arc', 'short' (straight, not 40). */
const spot = async (kind, not = []) => pc(([kind, not]) => {
  const { view, regen } = window.partcraft, cam = view.camera, r = view.canvas.getBoundingClientRect(), S = regen.mesh.edgeSegs, E = regen.mesh.segEdge;
  const want = { long: (e) => e.type === 'line' && Math.abs(e.len - 40) < 0.01, hole: (e) => e.type === 'circle' && Math.abs(e.len - 10 * Math.PI) < 0.05, arc: (e) => e.type === 'circle' && Math.abs(e.len - 1.5 * Math.PI) < 0.05, short: (e) => e.type === 'line' && Math.abs(e.len - 40) > 1 && e.len > 8, any: (e) => e.type === 'line' }[kind];
  for (let i = 0; i < regen.edges.length; i++) {
    if (not.includes(i) || !want(regen.edges[i])) continue;
    for (const u of [0.3, 0.7, 0.5, 0.15, 0.85]) for (let k = 0; k < E.length; k++) {
      if (E[k] !== i) continue;
      const v = cam.position.clone().set(...[0, 1, 2].map((c) => S[k * 6 + c] + u * (S[k * 6 + 3 + c] - S[k * 6 + c]))).project(cam);
      const x = r.left + (v.x + 1) / 2 * r.width, y = r.top + (1 - v.y) / 2 * r.height;
      const h = view.pickAt(x, y);
      if (h?.kind === 'edge' && h.edge === i && document.elementFromPoint(x, y) === view.canvas) return { x, y, i };
    }
  }
  return null;
}, [kind, not]);
const pickEdge = async (kind, { shift = false, not = [] } = {}) => {
  await still();
  const p = await spot(kind, not);
  if (!p) { ok(false, 'no visible edge of kind ' + kind); return null; }
  await page.mouse.move(p.x, p.y);
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.click(p.x, p.y);
  if (shift) await page.keyboard.up('Shift');
  await wait(450);
  return p.i;
};
const nothing = async () => { const p = await pc(() => { const b = window.partcraft.view.canvas.getBoundingClientRect(); return [b.right - 60, b.bottom - 60]; }); await page.mouse.click(...p); await wait(400); };
const labels = () => pc(() => [...document.querySelectorAll('[data-quick-measure]')].filter((n) => !n.hidden).map((n) => n.textContent));
/** Each edge label near its edge's middle, not lying on the edge, and no two labels (nor the plate's) on each other. */
const placed = (indices) => pc((indices) => {
  const { view, regen } = window.partcraft, cam = view.camera, r = view.canvas.getBoundingClientRect();
  const scr = (p) => { const v = cam.position.clone().set(...p).project(cam); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; };
  const boxes = [...document.querySelectorAll('[data-quick-measure], [data-plate-height]')].filter((n) => !n.hidden).map((n) => n.getBoundingClientRect());
  const edge = [...document.querySelectorAll('[data-quick-measure]:not([data-quick-total])')].map((n) => n.getBoundingClientRect());
  const apart = boxes.every((a, i) => boxes.every((b, j) => i >= j || a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5));
  const off = indices.map((i, k) => { const b = edge[k], at = scr(regen.edges[i].at); return { near: Math.round(Math.hypot(b.x + b.width / 2 - at[0], b.y + b.height / 2 - at[1])), covers: at[0] >= b.left && at[0] <= b.right && at[1] >= b.top && at[1] <= b.bottom }; });
  return { apart, off };
}, indices);
const good = (p) => p.apart && p.off.every((o) => o.near < 110 && !o.covers);
const measureCard = async () => { if (!(await page.$('[data-measure]'))) { await page.focus('.pc-stage canvas'); await page.keyboard.press('m'); } await page.waitForSelector('[data-measure]'); };
const menuItem = '[data-cmd="view-quick-measure"]';
const fromMenu = async () => { await page.click('[data-views-menu] summary'); await page.click(`[data-views-menu] ${menuItem}`); await wait(400); };
const ticked = () => pc((s) => [...document.querySelectorAll(s)].map((b) => b.getAttribute('aria-checked')).join(), menuItem);
const fromSearch = async (words) => { await page.keyboard.press('Control+k'); await wait(); await page.keyboard.type(words); await wait(400); await page.keyboard.press('Enter'); await wait(500); };
const setting = () => pc(() => JSON.parse(localStorage.getItem('partcraft.settings') || '{}').quickMeasure);
const boot = async () => { await page.waitForFunction(() => window.partcraft?.view, null, { timeout: 60000 }); await settle(); await noRecover(); };

await page.goto(BASE + '/lab/partcraft', { waitUntil: 'domcontentloaded' });
await boot();
if ((await ticked()).includes('true')) await fromMenu();   // the shared test account may have left it on

console.log('== 1. off: no length label');
await openPart('block');
await pickEdge('long');
ok((await labels()).length === 0, 'off: a selected edge has no label');
ok((await ticked()) === 'false', 'off: the Views menu entry is not ticked');
await nothing();

console.log('== 2. switched on from the Measure card');
await measureCard();
ok(await pc(() => document.querySelector('[data-measure-quick]')?.closest('label')?.textContent === 'Quick measure: show the length of a selected edge' && !document.querySelector('[data-measure-quick]').checked), 'the card has the box, clear');
await page.check('[data-measure-quick]'); await wait(400);
ok((await ticked()) === 'true' && (await setting()) === true, 'the Views menu entry is ticked and the setting kept');
let i = await pickEdge('long');
ok((await labels()).join('|') === '40 mm', 'card open, the 40 edge picked: ' + (await labels()).join('|'));
await shot('1-card');
await page.click('[data-measure-close]'); await wait(400);
ok((await labels()).length === 0, 'Measure closed (its picks go): no label');

console.log('== 3. the view selection: a straight edge, the hole, the fillet arc');
i = await pickEdge('long');
ok((await labels()).join('|') === '40 mm', 'selected 40 edge: ' + (await labels()).join('|'));
let p = await placed([i]); ok(good(p), 'beside its edge, not on it ' + JSON.stringify(p));
await shot('2-long');
i = await pickEdge('hole');
ok((await labels()).join('|') === '31.42 mm · Ø10 mm', 'hole edge: ' + (await labels()).join('|'));
p = await placed([i]); ok(good(p), 'placed ' + JSON.stringify(p));
await shot('3-hole');
i = await pickEdge('arc');
ok((await labels()).join('|') === '4.71 mm · R3 mm', 'fillet arc: ' + (await labels()).join('|'));
await shot('4-arc');

console.log('== 4. three edges and the total; turning the view');
await nothing();
const a = await pickEdge('long'), b = await pickEdge('short', { shift: true }), c = await pickEdge('hole', { shift: true });
const lens = await pc((ix) => ix.map((k) => window.partcraft.regen.edges[k].len), [a, b, c]);
ok(Math.abs(lens[0] - 40) < 1e-6 && Math.abs(lens[2] - 31.403) < 0.02, 'picked a 40 edge, another straight one and the hole');
const total = String(Math.round((lens[0] + lens[1] + 10 * Math.PI) * 100) / 100);
let l = await labels();
ok(l.length === 4 && l[0] === '40 mm' && l[2] === '31.42 mm · Ø10 mm' && l[3] === `3 edges, ${total} mm`, 'three labels and the total: ' + l.join(' | '));
p = await placed([a, b, c]); ok(good(p), 'placed ' + JSON.stringify(p));
await shot('5-three');
const where = () => pc(() => [...document.querySelectorAll('[data-quick-measure]')].map((n) => n.style.left + ',' + n.style.top).join(';'));
const before = await where();
const box = await pc(() => { const r = window.partcraft.view.canvas.getBoundingClientRect(); return [r.right - 200, r.top + 200]; });
await page.mouse.move(...box); await page.mouse.down(); await page.mouse.move(box[0] - 140, box[1] + 60, { steps: 10 }); await page.mouse.up(); await still(); await wait();
p = await placed([a, b, c]);
ok((await where()) !== before && (await labels()).length === 4 && good(p), 'turned by a drag: the labels stay at their edges ' + JSON.stringify(p));
await shot('6-turned');
// the text can be copied
await view('iso');
await pc(() => window.getSelection().removeAllRanges());
await page.locator('[data-quick-total]').click({ clickCount: 3 }); await page.keyboard.press('Control+c'); await wait();
const clip = await pc(() => navigator.clipboard.readText());
ok(clip.trim() === `3 edges, ${total} mm`, 'a label can be selected and copied: ' + JSON.stringify(clip));
ok((await labels()).length === 4, 'and the edges stay selected');
await pc(() => window.getSelection().removeAllRanges());
// the wheel over a label zooms the view
const dist = () => pc(() => { const v = window.partcraft.view.camera; return v.position.length() + v.zoom * 1000; });
const d0 = await dist(); const tb = await page.locator('[data-quick-total]').boundingBox();
await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2); await page.mouse.wheel(0, 240); await still();
ok((await dist()) !== d0, 'the wheel over a label still zooms');
await view('iso');
await nothing();
ok((await labels()).length === 0, 'selection cleared: the labels go');

console.log('== 5. off from the Views menu, on from the command search');
await measureCard();
await pickEdge('long');
ok((await labels()).join() === '40 mm', 'on again with the card open');
await fromMenu();
ok((await labels()).length === 0 && (await ticked()) === 'false' && (await pc(() => !document.querySelector('[data-measure-quick]').checked)), 'Views menu off: labels gone, the card box clear');
await page.click('[data-measure-close]'); await wait();
await pickEdge('long');
await page.focus('.pc-stage canvas');
await fromSearch('quick measure');
ok((await setting()) === true && (await ticked()) === 'true' && (await labels()).join() === '40 mm', 'command search on: back ' + (await labels()).join());
await nothing();
await page.keyboard.press('Control+k'); await wait(); await page.keyboard.type('edge length'); await wait(400);
ok(await pc(() => [...document.querySelectorAll('[role="option"], [data-palette] li, dialog[open] li')].some((n) => n.offsetParent !== null && /Quick measure/.test(n.textContent))), 'found by "edge length" too');
await page.keyboard.press('Escape'); await wait();

console.log('== 6. a reload remembers it; inches');
await page.reload({ waitUntil: 'domcontentloaded' });
await boot();
ok((await ticked()) === 'true', 'after a reload the Views entry is ticked');
await openPart('block');
await pickEdge('long');
ok((await labels()).join() === '40 mm', 'and a selected edge is labelled');
await measureCard(); ok(await pc(() => document.querySelector('[data-measure-quick]').checked), 'the card box is ticked'); await page.click('[data-measure-close]'); await wait();
await page.selectOption('[data-unit-switch]', 'in'); await settle();
await pickEdge('long');
ok((await labels()).join() === '1.5748 in', 'in inches: ' + (await labels()).join());
await pickEdge('hole');
ok((await labels()).join() === '1.2368 in · Ø0.3937 in', 'the hole in inches: ' + (await labels()).join());
await shot('7-inches');
await page.selectOption('[data-unit-switch]', 'mm'); await settle();

console.log('== 7. with the height over the plate; in a sketch');
await openPart('raised');
await pickEdge('any');
await wait(300);
const plate = await pc(() => document.querySelector('[data-plate-height]')?.textContent || '');
ok(/mm above the plate$/.test(plate) && (await labels()).join() === '20 mm', `the plate label still shows beside it: ${plate} / ${(await labels()).join()}`);
const apart = await placed([]); ok(apart.apart, 'the two labels do not cover each other');
await shot('8-plate');
await pc(() => window.partcraft.editSketch(window.partcraft.part.features.find((f) => f.type === 'sketch').id));
await wait(1200);
ok((await pc(() => window.partcraft.mode)) === 'sketch' && (await labels()).length === 0, 'in a sketch being edited nothing is shown');
await shot('9-sketch');
if ((await ticked()).includes('true')) { await page.keyboard.press('Escape'); await pc(() => document.querySelector('[data-cmd="view-quick-measure"]').click()); }
ok(problems.length === 0, 'no page errors ' + problems.slice(0, 4).join(' / '));
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
