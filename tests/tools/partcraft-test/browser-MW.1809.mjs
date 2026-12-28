#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-MW.1809.mjs — in /lab/partcraft: Help opens The part file format; its version table ends at the version the lab
 * build writes; the example file of the topic, saved as .partcraft.json, opens and builds a plate with a hole; the part
 * saved from the lab is written to <out>/saved.partcraft.json for `partcraft schema --check`.
 *   tools/gpu-remote/run.sh --session mw1809 --lab -- tools/partcraft-test/browser-MW.1809.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

export async function run(h) {
  const { page, ok, pc, built, shot, OUT } = h;
  const P = '[data-help-panel]';
  await page.click('[data-help-open]');
  await page.waitForSelector(P + ' .help-search', { timeout: 30000 });
  await page.fill(P + ' .help-search', 'part file format');
  await page.locator(P + ' .help-topic-title', { hasText: 'The part file format' }).first().click();
  await page.waitForFunction(() => document.querySelector('[data-help-panel] .help-body h2.help-h')?.textContent === 'The part file format', null, { timeout: 30000 });
  ok(true, 'Help opens The part file format');
  const got = await pc(async () => {
    const body = document.querySelector('[data-help-panel] .help-body');
    const tables = [...body.querySelectorAll('table')];
    const version = tables.find((t) => t.querySelector('th')?.textContent.trim() === 'Version');
    const rows = [...version.querySelectorAll('tr')].filter((r) => r.querySelector('td'));
    const steps = tables.find((t) => t.textContent.includes('Fields and defaults'));
    const M = await import('/assets/apps/partcraft/dev/part.js');
    return { last: rows.at(-1).querySelector('td').textContent.trim(), rows: rows.length, writes: M.VERSION, kinds: [...steps.querySelectorAll('tr')].filter((r) => r.querySelector('td')).length, all: Object.keys(M.FEATURE_LABELS).length, example: [...body.querySelectorAll('pre')].at(-1).textContent };
  });
  ok(got.last === String(got.writes), `the version table ends at ${got.last}; this build's VERSION is ${got.writes} (${got.rows} lines)`);
  ok(got.kinds === got.all, `the step table has ${got.kinds} of ${got.all} kinds`);
  await page.locator(P + ' .help-body pre').last().scrollIntoViewIfNeeded();
  await shot('mw1809-1-help-example');

  const file = path.join(OUT, 'plate.partcraft.json');
  fs.writeFileSync(file, got.example);
  // the app's Open file input (what File › Open fills)
  await page.click('[data-help-open]').catch(() => {});
  await page.setInputFiles('input[data-file]', file);
  await page.waitForTimeout(800);
  for (const b of await page.$$('dialog[open] .pc-btn.is-primary')) await b.click();
  await page.waitForFunction(() => window.partcraft.part.name === 'Plate with a hole', null, { timeout: 30000 });
  await built();
  const res = await pc(async () => {
    const app = window.partcraft;
    await app.built();
    const M = await import('/assets/apps/partcraft/dev/part.js');
    return { types: app.part.features.map((f) => f.type).join(), text: M.toJSON(app.part), status: document.querySelector('[data-status]')?.textContent };
  });
  ok(res.types === 'sketch,extrude,sketch,hole', `the example opens: ${res.types}; status: ${res.status}`);
  fs.writeFileSync(path.join(OUT, 'saved.partcraft.json'), res.text);
  await page.waitForTimeout(1500);
  await shot('mw1809-2-plate');
  ok(!h.problems.length, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const h = await startHarness(cliArgs());
  try { await run(h); } catch (e) { await h.failed(e); }
  await h.finish();
}
