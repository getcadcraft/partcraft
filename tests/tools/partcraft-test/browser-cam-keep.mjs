#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-cam-keep.mjs — keeping offcuts (cam-paths.js keepMiddle, the 3D roughing distance, the list of blocks) at /lab/partcraft:
 * the fields in the panel, a through window pocketed with its middle kept, a wide groove, 3D roughing near the part only, the
 * smallest block from a typed list, no console errors.
 *   tools/gpu-remote/run.sh --session cam8 --lab -- tools/partcraft-test/browser-cam-keep.mjs
 */
// gpu-with: public_html/assets/apps/partcraft/dev
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function run(h) {
  const { page, ok, pc, built, shot } = h;
  await import('./fixtures.mjs');
  const S = await import(new URL('../../public_html/assets/apps/partcraft/dev/sketch.js', import.meta.url).href), P = await import(new URL('../../public_html/assets/apps/partcraft/dev/part.js', import.meta.url).href);
  const D = await import(new URL('../../public_html/assets/apps/partcraft/dev/cam-2d.js', import.meta.url).href);
  const study = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.part.studies.manufacture)));
  const setStudy = (src, arg) => pc(([src, arg]) => { const st = JSON.parse(JSON.stringify(window.partcraft.part.studies.manufacture)); new Function('st', 'arg', src)(st, arg); window.partcraft.host.setStudy('manufacture', st, 'test'); }, [src, arg]);
  const simulate = async () => {
    await h.tool('manufacture-simulate');
    await page.waitForTimeout(600);
    await page.waitForFunction(() => !!document.querySelector('[data-mgouges]') && !/Generating/.test(document.querySelector('[data-mprogram]')?.textContent || ''), null, { timeout: 120000 });
  };
  const tab = (name) => page.click(`[data-mtab="${name}"]`);
  const selectOp = async (i) => { await tab('ops'); await page.locator('[data-mop]').nth(i).click(); await page.waitForTimeout(250); };
  const set = async (sel, v) => { await page.fill(sel, String(v)); await page.press(sel, 'Tab'); await page.waitForTimeout(200); };
  const text = () => page.evaluate(() => document.body.innerText);

  // a 100 x 60 x 10 plate with a 60 x 30 window right through it
  const part = P.newPart('Keep the offcut');
  const s1 = S.newSketch(); S.addRect(s1, [0, 0], [100, 60]);
  const f1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s1 });
  const e1 = P.addFeature(part, 'extrude', { sketch: f1.id, op: 'add', end: 'blind', depth: 10 });
  const s2 = S.newSketch(); S.addRect(s2, [20, 15], [80, 45]);
  const f2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: s2 });
  P.addFeature(part, 'extrude', { sketch: f2.id, op: 'cut', end: 'blind', depth: 10 });
  const loop = D.loopsOf(s2).loops[0].id;
  await pc(() => window.partcraft.exactReady());
  await pc((t) => window.partcraft.openText(t, 'Keep.partcraft.json'), JSON.stringify(part));
  await built();
  await page.selectOption('[data-workspace]', 'manufacture');
  await page.waitForFunction(() => window.partcraft.workspace === 'manufacture');
  await page.click('[data-mnew]');
  await page.waitForFunction(() => !!window.partcraft.part.studies?.manufacture);

  console.log('\n== a pocket that keeps its middle');
  await h.tool('manufacture-pocket');
  await page.waitForSelector('[data-mparam="middle"]');
  await page.click('[data-mpick]');
  await setStudy("st.ops[0].geo.sketch = { id: arg.f, loops: [arg.l], side: {}, use: {}, depth: null };", { f: f2.id, l: loop });
  await selectOp(0);
  ok((await page.locator('[data-mparam="grooveWidth"], [data-mparam="tabs"]').count()) === 0, 'clearing: no tab or groove fields');
  await page.selectOption('[data-mparam="middle"]', 'keep');
  await page.waitForSelector('[data-mkeepnote]');
  for (const k of ['tabs', 'tabWidth', 'tabHeight', 'grooveWidth', 'grooveStep', 'minMiddle']) ok((await page.locator(`[data-mparam="${k}"]`).count()) === 1, 'field ' + k);
  await simulate(); await selectOp(0);
  let t = await text();
  ok(/Kept as offcut/i.test(t), 'the panel shows what is kept');
  ok(!/mfg\.[a-z_]+\./.test(t), 'no raw label key');
  await set('[data-mparam="grooveWidth"]', 1.5);
  await set('[data-mparam="grooveStep"]', 1);
  await simulate(); await selectOp(0);
  const p = (await study()).ops[0].params;
  ok(p.middle === 'keep' && p.grooveWidth === 1.5 && p.grooveStep === 1, 'the settings are kept');
  ok(/Kept as offcut/i.test(await text()), 'wide groove built');
  await shot('keep-pocket');

  console.log('\n== 3D roughing near the part only');
  await tab('setup');
  await set('[data-mstockside]', 30);
  await setStudy("st.setup.stock.bottom = 3;");
  await h.tool('manufacture-more');
  await page.click('[data-madd="rough3d"]');
  await page.waitForSelector('[data-mparam="keepBeyond"]');
  ok((await page.locator('[data-mkeepbeyondnote]').count()) === 1, 'its note');
  await set('[data-mparam="keepBeyond"]', 14);
  await simulate(); await selectOp(1);
  ok(/Kept as offcut/i.test(await text()), 'roughing shows what is kept');
  await shot('keep-rough');

  console.log('\n== the smallest block');
  await tab('setup');
  await page.fill('[data-mblocks="list"]', '300 x 200 x 50\n180 x 130 x 20\n50 x 50 x 50');
  await page.press('[data-mblocks="list"]', 'Tab');
  await page.click('[data-mblocks="use"]');
  await page.waitForTimeout(400);
  const st = (await study()).setup.stock;
  ok(st.mode === 'fixed' && JSON.stringify(st.size) === '[180,130,20]', 'the smallest that fits: ' + JSON.stringify(st.size));
  await shot('keep-blocks');
  ok(h.problems.length === 0, 'CAM.8: no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness({ ...cliArgs(), exact: false });
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
