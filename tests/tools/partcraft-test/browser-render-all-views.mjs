#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-render-all-views.mjs — MW.1281 lane 1 on /lab/partcraft: Render › Views: All standard views, as four pictures and as one
 * 2 × 2 sheet; the camera on screen stays; Stop after the second keeps two pictures.
 *   tools/gpu-remote/run.sh --session mw1281 --lab --timeout 600 -- tools/partcraft-test/browser-render-all-views.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const TMP = path.join(REPO, 'tmp/mw1281/views');
fs.mkdirSync(TMP, { recursive: true });

export async function run(h) {
  const { page, ok, pc, shot } = h;
  const state = (fn, a) => page.evaluate(`(${fn})(window.partcraft.WS.getWorkspace('render')._state, ${JSON.stringify(a ?? null)})`);
  const download = async (fn) => { const [d] = await Promise.all([page.waitForEvent('download'), fn()]); const f = path.join(TMP, d.suggestedFilename()); await d.saveAs(f); return f; };
  const say = () => page.textContent('[data-pcrender-say]').then((s) => (s || '').trim());
  const camera = () => pc(() => { const v = window.partcraft.view; return [...v.camera.position.toArray(), ...v.controls.target.toArray()].map((x) => x.toFixed(5)).join(); });
  const done = () => page.waitForFunction(() => { const S = window.partcraft.WS.getWorkspace('render')._state; return S.last && !S.running && document.querySelector('[data-pcrender-save]'); }, null, { timeout: 120000 });
  /** How far the drawn part reaches in a picture (share of its width and height), by difference from the corner's color. */
  const extents = (sel) => page.evaluate(async (s) => Promise.all([...document.querySelectorAll(s)].map(async (img) => {
    await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4;
      if (d[i] > 1.5 * d[i + 2]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }   // the red paint
    }
    return { w: c.width, h: c.height, box: [x0, x1, y0, y1] };
  })), sel);

  console.log('\n== MW.1281 the standard views');
  await pc(() => { try { localStorage.removeItem('cc-pc-render'); } catch { /* none */ } });
  await h.open();
  const json = await pc(() => {
    const { P, S } = window.partcraft; const part = P.newPart('Bar');
    const a = S.newSketch(); S.addRect(a, [-60, -12], [60, 12]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 40 });
    return P.toJSON(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Bar.partcraft.json'), json);
  await pc(() => window.partcraft.built());
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await page.selectOption('[data-workspace]', 'render');
  await page.waitForSelector('[data-pcrender-finish]');
  await page.selectOption('[data-pcrender-finish]', 'paint-gloss');
  await page.fill('[data-pcrender-color]', '#c01818');
  await page.waitForFunction(() => window.partcraft.part.studies?.render?.color === '#c01818');
  await page.selectOption('[data-pcrender-quality]', 'draft');
  await page.selectOption('[data-pcrender-lens]', 'parallel');
  await state((S) => { S.override = { w: 240, h: 160 }; });
  ok((await page.inputValue('[data-pcrender-views]')) === 'one' && !(await page.$('[data-pcrender-save-as]')), 'Views starts at This view; no Save as');
  await page.selectOption('[data-pcrender-views]', 'all');
  ok((await page.inputValue('[data-pcrender-save-as]')) === 'four' && !(await page.$('[data-pcrender-view-names]')), 'All standard views: Save as, Four pictures; no names tick');
  await shot('mw1281-1-panel');

  const before = await camera();
  await state((S) => { S.last = null; });
  await page.evaluate(() => { window.__says = []; new MutationObserver(() => { const t = document.querySelector('[data-pcrender-say]')?.textContent; if (t && window.__says.at(-1) !== t) window.__says.push(t); }).observe(document.body, { subtree: true, childList: true, characterData: true }); });
  await page.click('[data-pcrender-go]');
  await done();
  const says = await page.evaluate(() => window.__says);
  ok(says.some((s) => /Rendering 2 of 4: Top/.test(s)) && says.some((s) => /Rendering 4 of 4: Corner/.test(s)), 'progress: ' + says.filter((s) => / of 4/.test(s)).slice(0, 3).join(' | '));
  let last = await state((S) => S.last);
  ok(last.views.join() === 'front,top,right,corner' && !last.stopped, 'four views rendered in ' + (last.ms / 1000).toFixed(1) + ' s');
  ok((await page.$$('[data-pcrender-thumb]')).length === 4, 'the card shows four thumbnails: ' + (await say()));
  ok((await camera()) === before, 'the camera on screen did not move');
  await shot('mw1281-2-four');
  const zip = fs.readFileSync(await download(() => page.click('[data-pcrender-save]')));
  const names = []; for (let o = 0; o + 30 < zip.length && zip.readUInt32LE(o) === 0x04034b50; ) { const n = zip.readUInt16LE(o + 26), size = zip.readUInt32LE(o + 18); names.push(zip.toString('utf8', o + 30, o + 30 + n)); o += 30 + n + size; }
  ok(names.join() === 'Bar-front.png,Bar-top.png,Bar-right.png,Bar-corner.png', 'Save: one zip with ' + names.join(', '));
  await page.click('[data-pcrender-close]');

  await page.selectOption('[data-pcrender-save-as]', 'sheet');
  await state((S) => { S.last = null; });
  await page.click('[data-pcrender-go]');
  await done();
  const png = fs.readFileSync(await download(() => page.click('[data-pcrender-save]')));
  ok(png.readUInt32BE(16) === 482 && png.readUInt32BE(20) === 322, `the sheet is one PNG, ${png.readUInt32BE(16)} × ${png.readUInt32BE(20)} (two 240 × 160 and a 2 px gap): ` + (await say()));
  // one scale: cut the cells and compare the part's length (front, top and corner from the same bar)
  await page.evaluate(async () => {
    const img = document.querySelector('[data-pcrender-image]'); await img.decode();
    const at = { front: [0, 162], top: [0, 0], right: [242, 162], corner: [242, 0] };
    for (const [id, [x, y]] of Object.entries(at)) { const c = document.createElement('canvas'); c.width = 240; c.height = 160; c.getContext('2d').drawImage(img, x, y, 240, 160, 0, 0, 240, 160); const i = document.createElement('img'); i.src = c.toDataURL(); i.dataset.cell = id; i.hidden = true; document.body.append(i); }
  });
  const [front, top, right, corner] = await extents('[data-cell="front"], [data-cell="top"], [data-cell="right"], [data-cell="corner"]').then(async () => Promise.all(['front', 'top', 'right', 'corner'].map(async (id) => (await extents(`[data-cell="${id}"]`))[0])));
  const wide = (e) => e.box[1] - e.box[0] + 1, tall = (e) => e.box[3] - e.box[2] + 1;
  console.log(`    front ${wide(front)}×${tall(front)}, top ${wide(top)}×${tall(top)}, right ${wide(right)}×${tall(right)}, corner ${wide(corner)}×${tall(corner)} px (bar 120 × 40 × 24 mm)`);
  ok(Math.abs(wide(front) - wide(top)) <= 2 && Math.abs(wide(front) / wide(right) - 5) < 0.4 && Math.abs(tall(front) - wide(right) * 40 / 24) <= 3 && Math.abs(tall(top) - wide(right)) <= 2, 'one scale: the bar is as long in front and top, and the end view is its true size beside them');
  ok(Math.max(wide(front), wide(corner)) / 240 > 0.85 && wide(right) / 240 < 0.3, 'the largest view fits its cell, the end view stays small');
  await shot('mw1281-3-sheet');
  await page.click('[data-pcrender-close]');
  await page.check('[data-pcrender-view-names]');
  await state((S) => { S.last = null; });
  await page.click('[data-pcrender-go]');
  await done();
  const named = fs.readFileSync(await download(() => page.click('[data-pcrender-save]')));
  ok(!named.equals(png), 'Name each view writes the names on the sheet');
  fs.writeFileSync(path.join(TMP, 'sheet-named.png'), named);
  await shot('mw1281-4-sheet-named');
  await page.click('[data-pcrender-close]');

  console.log('\n== Stop after the second');
  await page.selectOption('[data-pcrender-quality]', 'good');
  await state((S) => { S.override = { w: 900, h: 600 }; S.last = null; });
  await page.evaluate(() => { const o = new MutationObserver(() => { if (/Rendering 3 of 4/.test(document.querySelector('[data-pcrender-say]')?.textContent || '')) { o.disconnect(); document.querySelector('[data-pcrender-stop]').click(); } }); o.observe(document.body, { subtree: true, childList: true, characterData: true }); });
  await page.click('[data-pcrender-go]');
  await done();
  last = await state((S) => S.last);
  ok(last.stopped && last.views.join() === 'front,top' && (await page.$$('[data-pcrender-thumb]')).length === 2 && /2 of 4/.test(await say()), 'two finished pictures kept: ' + (await say()));
  await shot('mw1281-5-stopped');
  const two = fs.readFileSync(await download(() => page.click('[data-pcrender-save]')));
  ok(two.includes('Bar-top.png') && !two.includes('Bar-right.png'), 'and they can be saved');
  await page.click('[data-pcrender-close]');
  await state((S) => { S.override = null; });
  await page.selectOption('[data-pcrender-views]', 'one');
  const bad = h.problems.filter((p) => !/GPU stall|WebGL.*performance|GL Driver Message|GPUsage|ReadPixels/i.test(p));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.slice(0, 6).join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const a = cliArgs();
  if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1281/shots');
  const h = await startHarness({ ...a, exact: false });
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
