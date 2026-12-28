#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1611.mjs — MW.1611 in /lab/partcraft: the help says what `run --fresh` and packs limit; a part a pack run wrote opens
 * with its steps; the Script workspace's save and load still work (cs-lib-io.js got the command line's file guard).
 *   Make the part first: partcraft run job.pcpack --out tmp/mw1611/packed.partcraft.json
 *   node tools/partcraft-test/browser-mw1611.mjs [--state file] [--out dir] [--script-only]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const a = cliArgs();
if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1611/shots');
const h = await startHarness({ ...a, exact: false });
const { page, ok, pc, shot, built } = h;
const scriptOnly = process.argv.includes('--script-only');
try {
  await h.open();
  if (!scriptOnly) {
  console.log('== help');
  for (let i = 0; i < 3 && await page.locator('dialog[data-autosave-dialog][open]').count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
  await page.click('[data-help-open]');
  await page.waitForFunction(() => { const p = document.querySelector('[data-help-panel]'); return p && !p.hidden && p.querySelector('.help-search'); }, null, { timeout: 30000 });
  await page.fill('[data-help-panel] .help-search', 'command line');
  const link = page.locator('[data-help-panel] .help-topic-title', { hasText: 'Scripts and the command line' }).first();
  await link.waitFor({ timeout: 20000 }); await link.click();
  await page.waitForFunction(() => document.querySelector('[data-help-panel] .help-body h2.help-h')?.textContent === 'Scripts and the command line', null, { timeout: 20000 });
  const body = await page.evaluate(() => document.querySelector('[data-help-panel] .help-body').textContent.replace(/\s+/g, ' '));
  ok(/Run someone else.s script safely/.test(body) && /not a container/.test(body), 'the section on limits is there and says it is not a container');
  ok(/run --fresh <script…>/.test(body) && /pack <script…> -o job\.pcpack/.test(body), 'the command table has run --fresh and pack');
  ok(/3 a script was stopped by a limit/.test(body), 'the exit codes have 3');
  await page.locator('[data-help-panel] .help-body h3, [data-help-panel] .help-body h2', { hasText: 'Run someone else' }).first().scrollIntoViewIfNeeded();
  await shot('1-help');

  console.log('== a part a pack wrote');
  await page.setInputFiles('input[data-file]', path.join(REPO, 'tmp/mw1611/packed.partcraft.json'));
  await page.waitForTimeout(1500);
  if (await page.locator('dialog[open] button[data-key="new"]').count()) await page.locator('dialog[open] button[data-key="new"]').click();
  await page.waitForFunction(() => window.partcraft.part?.features.length === 6 && window.partcraft.regen?.stats?.volume > 0, null, { timeout: 90000 });
  await built();
  const st = await pc(() => ({ types: window.partcraft.part.features.map((f) => f.type).join(), volume: window.partcraft.regen.stats.volume }));
  ok(st.types === 'sketch,extrude,sketch,hole,lpattern,fillet' && st.volume > 0, `six steps and a solid: ${st.types}, ${st.volume.toFixed(1)} mm3`);
  await shot('2-packed-part');
  }

  console.log('== Script workspace files');
  await page.selectOption('[data-ws-select]', 'script').catch(async () => { await pc(() => window.partcraft.setWorkspace('script')); });
  await page.waitForSelector('[data-cs-panel]', { timeout: 30000 });
  await page.selectOption('[data-cs-lang]', 'craft').catch(async () => { await page.selectOption('[data-cs-lang]', 'craftscript'); });
  await page.fill('[data-cs-editor]', "save('t.csv', [1 2 3]);\nx = load('t.csv')\n");
  const dl = page.waitForEvent('download', { timeout: 200000 }).catch(() => null);
  await page.focus('[data-cs-editor]'); await page.keyboard.press('F5');
  await page.waitForFunction(() => /Done in|line \d/i.test(document.querySelector('[data-cs-console]').textContent), null, { timeout: 200000 });
  const log = await pc(() => document.querySelector('[data-cs-console]').textContent);
  ok(/Done in/.test(log) && !/error/i.test(log), 'save and load run in the app: ' + log.slice(-200));
  ok(!!(await dl), 'the saved file comes as a download');
  await shot('3-script');
  ok(!h.problems.length, 'no console errors: ' + h.problems.join(' | '));
} catch (e) { await h.failed(e); }
await h.finish();
