#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-view-per-part.mjs — 0.16 MW.1272 in the lab, the assembly half: the front view's "Per part" fold (tangent edges part by
 * part; MW.1479: a hidden-line choice beside it, keyed by the placed copy) and Reset. The per body and saved view checks are browser-view-per-body.mjs.
 *   tools/gpu-remote/run.sh --session mw1272 --lab --timeout 400 -- tools/partcraft-test/browser-view-per-part.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const imp = (f) => import(pathToFileURL(DEV + f).href);
const a = cliArgs();
if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1272/shots-asm');
const I18N = await imp('i18n.js'); I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const A = await imp('assembly.js'), P = await imp('part.js'), S = await imp('sketch.js');
const rounded = (name) => {
  const part = P.newPart(name), sk = S.newSketch(), x0 = 0, x1 = 40, y0 = 0, y1 = 30, r = 6;
  S.addLine(sk, [x0 + r, y0], [x1 - r, y0]); S.addArc(sk, [x1 - r, y0 + r], [x1 - r, y0], [x1, y0 + r]);
  S.addLine(sk, [x1, y0 + r], [x1, y1 - r]); S.addArc(sk, [x1 - r, y1 - r], [x1, y1 - r], [x1 - r, y1]);
  S.addLine(sk, [x1 - r, y1], [x0 + r, y1]); S.addArc(sk, [x0 + r, y1 - r], [x0 + r, y1], [x0, y1 - r]);
  S.addLine(sk, [x0, y1 - r], [x0, y0 + r]); S.addArc(sk, [x0 + r, y0 + r], [x0, y0 + r], [x0 + r, y0]);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth: 20 });
  return part;
};
const asm = A.newAssembly('Pair');
const one = A.insertPart(asm, rounded('Left'));
const two = A.insertPart(asm, rounded('Right'));
two.place = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 60, 0, 0, 1];

const h = await startHarness({ ...a, exact: false });
const { page, ctx, ok, pc, shot } = h;
const wait = (ms = 250) => page.waitForTimeout(ms);
const settled = async () => { await wait(200); await page.waitForFunction(() => window.partcraft.drawing?.sheet && !window.partcraft.drawing.pending, null, { timeout: 40000 }); await wait(150); };
const thin = () => pc(() => { const sh = window.partcraft.drawing.sheet, m = sh.maps.front; return sh.strokes.filter((s) => s.tangent).flatMap((s) => s.segs).filter((g) => g[0] >= m.x - 0.01 && g[0] <= m.x + m.w + 0.01 && g[1] >= m.y - 0.01 && g[1] <= m.y + m.h + 0.01).length; });

try {
  console.log('\n== MW.1272: per part on an assembly drawing');
  await ctx.addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'Pair.partcraft-asm.json'), A.toJSON(asm));
  await pc(() => window.partcraft.asmBuilt()); await wait(500);
  await pc(() => { const d = document.querySelector('[data-autosave-dialog]'); if (d) { d.close(); d.remove(); } });
  await pc(() => window.partcraft.enterDrawing());
  await page.waitForFunction(() => window.partcraft.drawing?.sheet, null, { timeout: 60000 });
  await settled();
  await page.locator('[data-view-row="front"] button').first().click(); await settled();
  await page.selectOption('[data-props] [data-draw="view-tangent"]', 'thin'); await settled();
  const both = await thin();
  ok(both > 0, 'tangent edges thin in the front view: ' + both + ' pieces');
  ok((await page.textContent('[data-props] details[data-per-body="front"] summary')) === 'Per part', 'the fold lists parts');
  await page.click('[data-props] details[data-per-body="front"] summary');
  const ids = await page.locator('[data-props] [data-body-tangent]').evaluateAll((l) => l.map((x) => x.dataset.bodyTangent));
  ok(ids.length === 2 && await page.locator('[data-props] [data-body-hidden]').count() === 2, 'two copies, hidden and tangent edges each (MW.1479): ' + ids.join(', '));
  await page.selectOption(`[data-props] [data-body-tangent="${ids[0]}"]`, 'off'); await settled();
  const left = await thin();
  ok(left > 0 && left < both, `one part left out: ${both} -> ${left}`);
  await shot('1-per-part');
  await page.click('[data-props] [data-draw="per-body-reset"]'); await settled();
  ok(await thin() === both, 'Reset: every part as the view');
  const bad = h.problems.filter((p) => !/status of 429/.test(p));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
