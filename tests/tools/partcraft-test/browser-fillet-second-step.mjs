#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** browser-fillet-second-step.mjs — MW.1660: the STEP written by browser-fillet-second.mjs --exact, opened again in the app: one curved face, not facets. */
import { startHarness, cliArgs } from './browser-harness.mjs';
const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: true });
const { page, ok, pc, built, shot } = h;
try {
  await page.setInputFiles('[data-file]', out + '/fs-fillet.step');
  const t0 = Date.now();
  for (;;) {
    const n = await pc(() => window.partcraft.regen?.faces?.length || 0);
    if (n || Date.now() - t0 > 100000) break;
    const d = await page.$('dialog[open]');
    if (d) { console.log('  dialog: ' + (await d.textContent()).slice(0, 200)); const b = await d.$('button[data-key="discard"]') || await d.$('button.is-primary'); if (b) await b.click(); }
    await page.waitForTimeout(2000);
  }
  await built(); await page.waitForTimeout(800);
  const back = await pc(() => { const r = window.partcraft.regen; return { types: r.faces.map((x) => x.type), vol: r.stats?.volume, feats: window.partcraft.part.features.map((f) => f.type), status: document.querySelector('[data-status]').textContent }; });
  const curved = back.types.filter((x) => x !== 'plane').length;
  ok(back.types.length === 7 && curved === 1 && Math.abs(64000 - back.vol - 160) < 0.5, `STEP opened again: ${back.types.length} faces, ${curved} curved (${back.types.join(',')}), ${(64000 - back.vol).toFixed(3)} mm³ off (${back.feats.join(',')}) ${back.status}`);
  await shot('fs-x2-reopened');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
