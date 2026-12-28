#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: fixtures/step-reader
// time-limit: 900
/**
 * browser-step-open-exact.mjs — 0.17: Open on a STEP file, on the lab page with Exact Solids on. The triangle reader draws the
 * body; the exact reader reads the same file, and when its solid passes its check and agrees with the triangles the exact faces
 * are kept with the body, so the part builds on the exact kernel. A solid with free-form faces stays triangles, and says so.
 *   node tools/partcraft-test/browser-step-open-exact.mjs [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FIX = path.join(REPO, 'fixtures/step-reader'), TRUTH = JSON.parse(fs.readFileSync(path.join(FIX, 'truth.json'), 'utf8')).files;
const args = cliArgs();
if (!process.argv.includes('--out')) args.out = path.join(REPO, 'tmp/shots/partcraft-step-open-exact');
fs.mkdirSync(args.out, { recursive: true });
const h = await startHarness({ ...args, exact: false, width: 1280, height: 800 });
const { page, ctx, ok, pc, built, shot, nearRel } = h;
const settle = async () => { await built(); await page.waitForTimeout(500); await built(); };
const regen = () => pc(() => { const g = window.partcraft.regen; return { vol: g.stats?.volume, fallback: g.krn ? g.krn.fallback || null : 'no krn', method: g.krn?.method || null, engine: g.krn?.engine || null }; });

/** Opens one fixture with the dialog's Open button; answers the dialog's sentence, the status line and the build. */
async function openFile(name) {
  await h.open('/lab/partcraft?workspace=pro-cad1');
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }).catch(() => {});
  await page.setInputFiles('[data-file]', path.join(FIX, 'occ', name + '.step'));
  await page.waitForSelector('[data-step-facts]', { timeout: 150000 });
  const facts = (await page.textContent('[data-step-facts]')).trim();
  await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction((n) => new RegExp(n + '\\.step is a |From ' + n).test(document.querySelector('[data-status]')?.textContent || ''), name, { timeout: 150000 }).catch(async () => { console.log('    status: ' + JSON.stringify(await page.evaluate(() => ({ status: document.querySelector('[data-status]')?.textContent, busy: document.querySelector('[data-busy-text]')?.textContent, dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.textContent.slice(0, 300)) })))); console.log('    problems: ' + h.problems.join(' | ')); throw new Error('the file did not open'); });
  const line = (await h.statusText()).trim();
  await settle(); await page.waitForTimeout(1500); await settle();
  return { facts, line, ...(await regen()) };
}

try {
  await ctx.addInitScript(() => { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-addons:partcraft', JSON.stringify({ on: { 'exact-solids': true } })); });

  console.log('\n== a swept solid (two cylinders, a torus, two planes) another kernel wrote');
  {
    const r = await openFile('occ_sweep_bend'), want = TRUTH.occ_sweep_bend.volume;
    ok(!/not in this build/.test(r.facts) && /exact faces are kept/.test(r.facts), 'the dialog says what Open does: ' + r.facts);
    ok(/exact solid is kept|exact solids are kept/.test(r.line), 'the status line says the exact solid is kept: ' + r.line);
    ok(r.fallback === null && r.method === 'exact' && nearRel(r.vol, want, 1e-9), `the part builds on the exact kernel at the file's volume: ${r.method} ${JSON.stringify(r.fallback)} ${r.engine} ${r.vol} (${want})`);
    await shot('sweep-bend');
  }
  console.log('\n== a cone to its apex');
  {
    const r = await openFile('occ_cone_apex'), want = TRUTH.occ_cone_apex.volume;
    ok(r.fallback === null && r.method === 'exact' && nearRel(r.vol, want, 1e-9), `exact at the file's volume: ${r.method} ${JSON.stringify(r.fallback)} ${r.vol} (${want}) — ${r.line}`);
  }
  console.log('\n== a box with a void');
  {
    const r = await openFile('occ_box_void'), want = TRUTH.occ_box_void.volume;
    ok(r.fallback === null && r.method === 'exact' && nearRel(r.vol, want, 1e-9), `exact at the file's volume (the void taken out): ${r.method} ${JSON.stringify(r.fallback)} ${r.vol} (${want}) — ${r.line}`);
  }
  console.log('\n== a loft (free-form faces): triangles, and it says so');
  {
    const r = await openFile('occ_loft'), want = TRUTH.occ_loft.reread.volume;
    ok(/triangles/.test(r.line) && !/exact solid is kept/.test(r.line), 'the status line says the body is triangles and why: ' + r.line);
    ok(r.method !== 'exact' && nearRel(r.vol, want, 1e-2), `not called exact, within 1 % of the file's volume: ${r.method} ${r.vol} (${want})`);
    await shot('loft');
  }
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
