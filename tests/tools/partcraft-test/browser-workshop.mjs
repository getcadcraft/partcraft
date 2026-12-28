#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d tools/gpu-remote
/**
 * browser-workshop.mjs — 0.16 MW.1776 at https://getcadcraft.com/lab/partcraft: My workshop. Tick a 3D printer linked to a set-up
 * printer and a 400 × 300 laser with 3 mm plywood; the Ask box carries the sentence only when something is ticked;
 * workshop_get and workshop_fit answer; a renamed printer shows "not found"; export, clear, import gives the same record.
 *   tools/gpu-remote/run.sh --session mw1776 --lab -- tools/partcraft-test/browser-workshop.mjs
 */
import fs from 'node:fs';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addCookies([{ name: 'cc_lang', value: 'en', url: BASE }]);
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off');
  localStorage.setItem('cadcraft.assistants.partcraft', JSON.stringify({ enabled: true, groups: ['read', 'edit'] }));
  if (!localStorage.getItem('partcraft.printlists')) localStorage.setItem('partcraft.printlists', JSON.stringify({ printers: [{ name: 'Desk printer', bed: [256, 256, 256], nozzles: [0.4] }], materials: [] })); } catch { /* no storage */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
page.on('console', (m) => { if (m.type() === 'error' && !/429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const T = (ms = 300) => page.waitForTimeout(ms);
const B = '[data-workshop-block]';
const record = () => page.evaluate(() => localStorage.getItem('partcraft.workshop'));
const ready = async () => { await page.waitForFunction(() => window.partcraft && window.partcraft.regen && window.ccAsk, null, { timeout: 60000 }); await page.evaluate(() => window.partcraft.built()); await T(500); };
const props = async () => { await page.evaluate(() => window.partcraft.selectFeature(null)); await page.locator(B).waitFor(); };
/** A question through the Ask box with a stand-in engine: what system text it was sent, and the tools' answers. */
const ask = (calls) => page.evaluate(async (calls) => {
  const out = { results: [] };
  let done; const wait = new Promise((r) => { done = r; });
  window.ccAsk.setEngine({ name: 'stand-in', kind: 'local', ask: async ({ system, tools, callTool }) => {
    out.system = system || ''; out.tools = tools.map((t) => t.name).filter((n) => /workshop/.test(n)); out.n = tools.length; out.some = tools.slice(0, 6).map((t) => t.name);
    for (const [name, args] of calls) { const r = await callTool(name, args); out.results.push({ name, text: String(r.text), isError: r.isError }); }
    done(); return { ok: true, text: 'done', history: [] };
  } });
  window.ccAsk.ask('question ' + Math.random());
  await Promise.race([wait, new Promise((_, no) => setTimeout(() => no(new Error('no answer')), 30000))]);
  return out;
}, calls);
const data = (r) => { const s = r.text; return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)); };
const SENTENCE = 'call workshop_get before you design';

try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
  await ready();
  await props();
  ok(await page.locator(B + ' [data-ws-tick]').count() === 8, 'eight ticks under New designs');
  ok(await page.locator(B + ' [data-ws-tool]').count() === 0 && await record() === null, 'empty by default: no rows, nothing kept');
  let a = await ask([['workshop_get', {}]]);
  ok([...a.tools].sort().join() === 'workshop_fit,workshop_get', 'the two tools are offered: ' + a.tools);
  ok(!a.system.includes(SENTENCE), 'nothing ticked: no sentence in the Ask box request');
  ok(data(a.results[0]).set === false, 'nothing ticked: workshop_get says none');

  await props();
  await page.check(B + ' [data-ws-tick="printer"]');
  await page.selectOption(B + ' [data-ws-link="printer"]', 'Desk printer');
  ok(/256 × 256 × 256 mm/.test(await page.textContent(B + ' [data-ws-size="linked"]')), 'linked printer: its size is read');
  await page.check(B + ' [data-ws-tick="laser"]');
  await page.fill(B + ' [data-ws-axis="laser:x"]', '400'); await page.press(B + ' [data-ws-axis="laser:x"]', 'Tab');
  await page.fill(B + ' [data-ws-axis="laser:y"]', '300'); await page.press(B + ' [data-ws-axis="laser:y"]', 'Tab');
  await page.click(B + ' [data-ws-mat-add]');
  const M = B + ' [data-ws-material="0"] ';
  for (const [k, v] of [['name', 'Plywood'], ['thickness', '3'], ['w', '600'], ['l', '400'], ['count', '4']]) { await page.fill(M + `[data-ws-mat="${k}"]`, v); await page.press(M + `[data-ws-mat="${k}"]`, 'Tab'); }
  fs.mkdirSync('tmp', { recursive: true });
  await page.locator(B).screenshot({ path: 'tmp/mw1776-panel.png' });
  const made = JSON.parse(await record());
  ok(made.tools.length === 2 && made.materials[0].thickness === 3 && made.tools[1].size.x === 400, 'the record is kept: ' + JSON.stringify(made).slice(0, 200));

  // a 500 mm long part, then a 200 × 100 × 3 plate
  a = await ask([['workshop_get', {}], ['sketch_add', { plane: 'top', entities: [{ type: 'rect', corner: [0, 0], width: 500, height: 20 }] }], ['feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 10 } }], ['workshop_fit', { tool: 'printer' }]]);
  ok(a.system.includes(SENTENCE), 'ticked: the Ask box request carries the sentence');
  const g = data(a.results[0]);
  ok(g.set && g.tools.map((t) => t.kind + ':' + t.size.x).join() === 'printer:256,laser:400' && g.materials[0].name === 'Plywood', 'workshop_get: both machines with sizes and the plywood');
  let f = data(a.results[3]);
  ok(f.fits === false && /500/.test(f.reason) && /256 × 256 × 256/.test(f.reason), '500 mm part on the printer: no, with the sizes: ' + (f.reason || a.results[3].text));
  a = await ask([['undo', { steps: 2 }], ['sketch_add', { plane: 'top', name: 'Plate', entities: [{ type: 'rect', corner: [0, 0], width: 200, height: 100 }] }], ['feature_add', { kind: 'extrude', inputs: { sketch: 'Plate', depth: 3 } }], ['workshop_fit', { tool: 'laser' }]]);
  f = data(a.results[3]);
  ok(f.fits === true && f.material === 'Plywood', 'the 200 × 100 × 3 plate fits the laser with the plywood: ' + a.results[3].text.slice(0, 200));

  // rename the printer: not found, the typed size
  await page.evaluate(() => { const l = JSON.parse(localStorage.getItem('partcraft.printlists')); l.printers[0].name = 'Shed printer'; localStorage.setItem('partcraft.printlists', JSON.stringify(l)); });
  await page.reload({ waitUntil: 'networkidle' });
  await ready(); await props();
  ok(/Desk printer.*not found/.test(await page.textContent(B + ' [data-ws-size="missing"]')), 'renamed printer: the row says not found');
  ok(await page.inputValue(B + ' [data-ws-axis="printer:x"]') === '256', 'and uses the typed size');
  await page.locator(B + ' [data-ws-tool="printer"]').screenshot({ path: 'tmp/mw1776-missing.png' });

  // export, clear, import
  const before = await record();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click(B + ' [data-ws-export]')]);
  ok(dl.suggestedFilename() === 'partcraft-workshop.json', 'exported as ' + dl.suggestedFilename());
  const file = 'tmp/partcraft-workshop.json';
  await dl.saveAs(file);
  await page.evaluate(() => localStorage.removeItem('partcraft.workshop'));
  await page.reload({ waitUntil: 'networkidle' }); await ready(); await props();
  ok(await page.locator(B + ' [data-ws-tool]').count() === 0, 'cleared');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click(B + ' [data-ws-import]')]);
  await fc.setFiles(file);
  await page.locator(B + ' [data-ws-tool]').first().waitFor();
  ok(await record() === before, 'import: the same record');
  await page.uncheck(B + ' [data-ws-tick="printer"]'); await page.uncheck(B + ' [data-ws-tick="laser"]');
  a = await ask([]);
  ok(!a.system.includes(SENTENCE), 'all unticked: the sentence is gone');

  // a narrow window: the block must not spill sideways
  await page.check(B + ' [data-ws-tick="laser"]');
  ok(await page.evaluate((s) => { const b = document.querySelector(s); return [...b.querySelectorAll('input,select,button')].every((e) => e.getBoundingClientRect().right <= b.getBoundingClientRect().right + 1); }, B), 'every control stays inside the panel');
  ok(!(await page.evaluate((s) => document.querySelector(s).textContent, B)).match(/\bws\./), 'no untranslated key shows');
  ok(!problems.length, 'no page errors' + (problems.length ? ': ' + problems.slice(0, 4).join(' | ') : ''));
} catch (e) {
  ok(false, 'stopped: ' + e.message);
  console.log(problems.slice(0, 6).join('\n'));
  await page.screenshot({ path: 'tmp/mw1776-stop.png' }).catch(() => {});
} finally {
  await browser.close();
}
console.log(`browser-workshop: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
