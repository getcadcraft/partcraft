#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-clash-view.mjs — 0.16 MW.1266 on the page: three blocks, two 5 mm into each other, the third touching. Check the
 * parts for interference; the slab is drawn and the parts are paler; point at a row, choose it, Esc; Sort by; Isolate /
 * Show all / Esc; Draw overlaps; a kind shown after the check gets its slab; an exploded view; a moved part takes the slabs.
 *   node tools/partcraft-test/browser-clash-view.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, shot, F } = h;
const DEV = '../../public_html/assets/apps/partcraft/dev/';

try {
  console.log('\n== the overlaps of an interference check in the view (MW.1266)');
  const P = await import(DEV + 'part.js'), A = await import(DEV + 'assembly.js'), V = await import(DEV + 'vec.js');
  const block = P.newPart('Block');
  const ks = P.addFeature(block, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: F.blockSketch(20, 20).sk });
  P.addFeature(block, 'extrude', { sketch: ks.id, depth: 20 });
  const asm = A.newAssembly('Three blocks');
  const one = A.insertPart(asm, block);
  A.insertPart(asm, block, { pid: one.part, place: V.translation([15, 0, 0]) });
  A.insertPart(asm, block, { pid: one.part, place: V.translation([35, 0, 0]) });
  const [I1, I2, I3] = asm.instances.map((i) => i.id);
  const OV = I1 + '|' + I2, TC = I2 + '|' + I3, ids = (...l) => l.sort().join();
  await pc((t) => window.partcraft.openText(t, 'Three.partcraft-asm.json'), A.toJSON(asm));
  await pc(() => window.partcraft.asmBuilt());
  await h.tool('asm-check');
  await page.waitForSelector('[data-clash-block]');

  /** What the view draws: slabs (and how strong), lit parts, pale parts, drawn parts. */
  const seen = () => pc(() => {
    const v = window.partcraft.view3d, g = v.overlays.get('clash-slabs'), kids = g ? g.children : [];
    return {
      slabs: kids.filter((o) => o.userData.clashSlab).map((o) => ({ key: o.userData.clashSlab, lit: o.userData.lit, color: o.material.color.getHexString(), over: o.material.depthTest === false, tris: o.geometry.index.count / 3 })),
      parts: kids.filter((o) => o.userData.clashPart).map((o) => o.userData.clashPart).sort().join(),
      pale: (v.batches || []).every((b) => b.mesh.material.opacity < 1), full: (v.batches || []).every((b) => b.mesh.material.opacity === 1),
      drawn: v.instances.map((r) => r.id).sort().join(), target: v.controls.target.toArray().map((x) => +x.toFixed(2)).join(), half: +(v.viewHalf / v.camera.zoom).toFixed(2),
    };
  });
  const rows = () => page.evaluate(() => [...document.querySelectorAll('[data-clashes] li')].map((li) => li.dataset.clashKind + ' ' + li.dataset.clashPair));
  const pick = (kind) => page.locator(`[data-clashes] li[data-clash-kind="${kind}"] [data-clash-pick]`);
  const away = async () => { await page.mouse.move(5, 5); await pc(() => document.activeElement?.blur()); };

  let s = await seen(), r = await rows();
  ok(r.length === 2 && r[0] === 'overlap ' + OV && r[1] === 'touch ' + TC, 'the list: the overlap first, then the touching faces: ' + r.join(' | '));
  ok(s.slabs.length === 1 && s.slabs[0].key === OV && s.slabs[0].tris === 12 && s.slabs[0].over && s.pale, 'one slab (12 triangles) drawn over the parts, the parts paler: ' + JSON.stringify(s.slabs));
  console.log('  slab color #' + s.slabs[0].color);
  await shot('cv-1-checked');
  ok(await page.evaluate(() => [...document.querySelectorAll('[data-clashes] li')].every((li) => { const a = li.querySelector('[data-clash-pick]'), b = li.querySelector('[data-clash-hide]').getBoundingClientRect(); return a.getBoundingClientRect().right <= b.left + 1 && a.scrollWidth <= a.clientWidth + 1; })), 'the words of a result wrap beside "Hide this pair", not under it');

  await pick('overlap').hover();
  s = await seen();
  ok(s.slabs[0].lit && s.parts === ids(I1, I2), 'pointing at the overlap row lights the slab and its two parts');
  await shot('cv-2-hover');
  await pick('touch').hover();
  s = await seen();
  ok(!s.slabs[0].lit && s.parts === ids(I2, I3), 'pointing at the touching row lights its two parts; it has no slab');
  await away();
  s = await seen();
  ok(s.parts === '' && !s.slabs[0].lit, 'pointing away lets go');

  const before = await seen();
  await pick('overlap').click();
  await page.waitForTimeout(450);
  await away();
  s = await seen();
  ok((await pick('overlap').getAttribute('aria-pressed')) === 'true' && s.slabs[0].lit && s.parts === ids(I1, I2) && (s.target !== before.target || s.half !== before.half), `a click keeps it chosen and frames the two parts (view ${before.target} ±${before.half} → ${s.target} ±${s.half})`);
  await shot('cv-3-chosen');
  await pick('overlap').click();
  await away();
  s = await seen();
  ok((await pick('overlap').getAttribute('aria-pressed')) === 'false' && s.parts === '', 'a second click lets go');
  await pick('overlap').click();
  await page.keyboard.press('Escape');
  await away();
  ok((await pick('overlap').getAttribute('aria-pressed')) === 'false', 'Esc lets go');

  await page.selectOption('[data-clash-sort]', 'kind');
  ok((await rows()).join() === 'overlap ' + OV + ',touch ' + TC, 'Sort by Kind');
  await page.selectOption('[data-clash-sort]', 'name');
  ok((await rows()).join() === 'overlap ' + OV + ',touch ' + TC && (await page.inputValue('[data-clash-sort]')) === 'name', 'Sort by Part name, and the choice stays');
  await page.selectOption('[data-clash-sort]', 'vol');

  ok(await page.isDisabled('[data-clash-isolate]'), 'Isolate waits for a chosen row');
  await pick('overlap').click();
  await page.click('[data-clash-isolate]');
  await page.waitForTimeout(450);
  s = await seen();
  ok(s.drawn === ids(I1, I2) && (await page.textContent('[data-clash-isolate]')) === 'Show all' && s.slabs.length === 1 && s.pale, 'Isolate: only the two parts, the button reads Show all, the slab stays: ' + s.drawn);
  await shot('cv-4-isolated');
  await page.keyboard.press('Escape');
  s = await seen();
  ok(s.drawn === ids(I1, I2, I3) && (await page.textContent('[data-clash-isolate]')) === 'Isolate', 'Esc leaves Isolate');
  await page.click('[data-clash-isolate]');
  await page.click('[data-clash-isolate]');
  ok((await seen()).drawn === ids(I1, I2, I3), 'Show all brings the others back');
  await page.click('[data-clash-isolate]');
  await h.tool('asm-check');
  await page.waitForTimeout(100);
  s = await seen();
  ok(s.drawn === ids(I1, I2, I3) && (await pick('overlap').getAttribute('aria-pressed')) === 'false', 'a new check ends Isolate and the choice');
  ok((await pc(() => window.partcraft.asm.instances.every((i) => !i.hidden))) && (await pc(() => window.partcraft.asmDirty)) === false, 'none of it changed the file');

  await page.locator('[data-clash-draw] input').uncheck();
  s = await seen();
  ok(s.slabs.length === 0 && s.full, 'Draw overlaps off: no slabs, parts at full color');
  await pick('touch').hover();
  ok((await seen()).parts === ids(I2, I3), 'pointing still lights the parts');
  await away();
  await page.locator('[data-clash-draw] input').check();
  s = await seen();
  ok(s.slabs.length === 1 && s.pale, 'on again');

  await page.locator('[data-clash-kind-toggle="overlap"] input').uncheck();
  s = await seen();
  ok(s.slabs.length === 0 && s.full, 'a hidden kind draws nothing');
  await h.tool('asm-check');
  await page.locator('[data-clash-kind-toggle="overlap"] input').check();
  s = await seen();
  ok(s.slabs.length === 1 && s.slabs[0].tris === 12 && s.pale, 'a kind shown after the check gets its slab');
  await page.click('[data-clashes] li[data-clash-kind="overlap"] [data-clash-hide]');
  s = await seen();
  ok(s.slabs.length === 0 && s.full, 'Hide this pair draws nothing');
  await page.click('[data-clash-show-pairs]');
  ok((await seen()).slabs.length === 1, 'and shown again it is drawn');

  // move the third block (its Move box in the panel): the results are stale, so the slabs go with the list
  ok((await seen()).slabs.length === 1, 'the slab is there before the move');
  await page.click(`[data-inst="${I3}"]`);
  await page.locator('div.pc-props', { has: page.locator('[data-move-go]') }).locator('input').first().fill('2');
  await page.click('[data-move-go]');
  await page.waitForTimeout(600);
  s = await seen();
  ok((await pc(() => window.partcraft.clashes === null)) && s.slabs.length === 0 && s.full, 'moving a part drops the results and the slabs (moved to ' + await pc((id) => window.partcraft.asm.instances.find((i) => i.id === id).place[12], I3) + ')');
  await shot('cv-5-moved');

  await page.keyboard.press('Escape');   // the moved part is still selected: the list shows with nothing selected
  await h.tool('asm-check');
  await page.waitForSelector('[data-clash-block]');
  console.log('  after the move: ' + (await rows()).join(' | '));
  ok(await pc(() => window.partcraft.view3d.overlays.has('clash-slabs')), 'checked again: the results are drawn');
  await pc(() => window.partcraft.openText(JSON.stringify(window.partcraft.A.newAssembly('Empty')), 'Empty.partcraft-asm.json')).catch(() => {});
  await page.waitForTimeout(400);
  const discard = page.locator('dialog[open] button', { hasText: /Discard|Do not save/ });
  if (await discard.count()) await discard.first().click();
  await page.waitForTimeout(400);
  ok(await pc(() => !window.partcraft.view3d.overlays.has('clash-slabs')), 'another assembly: nothing of the result stays');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
