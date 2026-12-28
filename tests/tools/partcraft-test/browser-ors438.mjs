#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-ors438.mjs — ORS4.38 on /lab/partcraft: parameters are put in order by dragging a row onto another and with Alt + the arrow
 * keys on the grip; one Undo step each, no value changes, and a favorite stays first.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4-38 --lab --timeout 600 -- tools/partcraft-test/browser-ors438.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/ors438/shots'), exact: false });
const { page, ok, pc } = h;
try {
  const P = await import(pathToFileURL(DEV + 'part.js')), S = await import(pathToFileURL(DEV + 'sketch.js'));
  const { solveSketch } = await import(pathToFileURL(DEV + 'solver.js'));
  const part = P.newPart('Order'), sk = S.newSketch(); S.addRect(sk, [0, 0], [60, 40]); solveSketch(sk);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 });
  await pc((t) => window.partcraft.openText(t, 'Order.partcraft.json'), P.toJSON(part));
  await page.click('#pc-tab-params');
  const settle = () => page.waitForTimeout(150);
  for (const [n, e] of [['alpha', '1'], ['beta', '2'], ['gamma', 'alpha + beta']]) { await page.fill('[data-new-name]', n); await page.fill('[data-new-expr]', e); await page.press('[data-new-expr]', 'Enter'); await settle(); }
  const names = () => pc(() => window.partcraft.part.params.vars.map((v) => v.name).join());
  const shown = () => page.$$eval('tr[data-uses-of]', (rs) => rs.map((r) => r.dataset.usesOf).join());
  ok((await names()) === 'alpha,beta,gamma', 'three parameters: ' + await names());
  const undo0 = await pc(() => window.partcraft.undoDepth);
  await page.focus('[data-grip="gamma"]'); await page.keyboard.press('Alt+ArrowUp'); await settle();
  ok((await names()) === 'alpha,gamma,beta' && (await shown()) === 'alpha,gamma,beta', 'Alt+Up on the grip moves gamma up: ' + await names());
  ok(await page.evaluate(() => document.activeElement?.dataset.grip === 'gamma'), 'the keyboard stays on the moved grip');
  await page.keyboard.press('Alt+ArrowUp'); await settle();
  ok((await names()) === 'gamma,alpha,beta', 'again: ' + await names());
  ok((await pc(() => window.partcraft.undoDepth)) === undo0 + 2, 'each move is one undo step');
  await page.dragAndDrop('[data-grip="gamma"]', 'tr[data-param-row="beta"] input'); await settle();
  ok((await names()) === 'alpha,beta,gamma', 'dragging gamma onto beta puts it back below: ' + await names());
  ok(await pc(() => { const v = window.partcraft.part.params.vars.find((x) => x.name === 'gamma'); return v.expr === 'alpha + beta'; }), 'its expression is unchanged');
  ok(await page.$$eval('tr[data-param-row="gamma"] input', (is) => is.map((i) => i.value).includes('3')), 'and its value is still 3');
  await page.click('[data-fav="beta"]'); await settle();
  ok((await shown()) === 'beta,alpha,gamma', 'a favorite is listed first: ' + await shown());
  await page.focus('[data-grip="gamma"]'); await page.keyboard.press('Alt+ArrowUp'); await settle();
  ok((await shown()) === 'beta,gamma,alpha', 'gamma moves among the others, the favorite stays first: ' + await shown());
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z');
  await settle();
  ok((await shown()) === 'beta,alpha,gamma', 'Undo puts the order back: ' + await shown());
  await h.shot('ors438-order');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await h.finish();
} catch (e) { await h.failed(e); await h.finish(); }
