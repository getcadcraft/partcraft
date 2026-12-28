#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-form-cancel.mjs — MW.1394: Cancel beside Finish on the Form toolbar, the bar over the view (New / Reopened and the
 * form's name), and the Form tab of the ribbon layout. Imported by browser-form.mjs; runs alone too.
 *   tools/gpu-remote/run.sh --session mw1394 --lab --timeout 600 -- tools/partcraft-test/browser-form-cancel.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function run(h) {
  const { ok } = h;
  // its own clean page: the sections before this one in browser-form.mjs leave the most files open, and one more would be refused
  const page = await h.ctx.newPage();
  page.on('pageerror', (e) => h.problems.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) h.problems.push('console: ' + m.text()); });
  await page.goto(h.BASE + '/lab/partcraft', { waitUntil: 'load' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  await page.evaluate(() => window.partcraft.exactReady());
  const pc = (fn, a) => page.evaluate(fn, a);
  const built = () => page.evaluate(() => window.partcraft.built());
  const tool = (cmd) => page.click(`.pc-tools [data-cmd="${cmd}"]`);
  const shot = async (name) => { await page.waitForTimeout(150); await page.screenshot({ path: path.join(h.OUT, name + '.png') }); };
  const choose = async (id) => { await page.selectOption('[data-workspace]', id); await page.waitForFunction((id) => window.partcraft.workspace === id, id); };
  const screen = (p) => pc((p) => { const { view, host } = window.partcraft; const r = view.canvas.getBoundingClientRect(); const v = new host.THREE.Vector3(...p).project(view.camera); return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; }, p);
  const bar = () => pc(() => { const b = document.querySelector('[data-form-bar]'); return { shown: !b.hidden && b.getClientRects().length > 0, chip: b.querySelector('[data-form-state]').textContent, name: b.querySelector('[data-form-name]').textContent }; });
  const dialog = () => page.locator('dialog.pc-dialog[open]').count();
  const yes = () => page.locator('dialog[open] .is-primary, .modal.show .is-primary, [role=dialog] .is-primary').first().click();
  const study = () => pc(() => window.partcraft.part.studies?.form || null);
  const rows = () => page.evaluate(() => new Set([...document.querySelectorAll('.pc-tools [role=group]')].filter((g) => !g.hidden).map((g) => g.offsetTop)).size);
  const depth = () => pc(() => window.partcraft.hist.undoStack.length);
  const vol = () => pc(() => window.partcraft.regen.stats.volume);

  console.log('\n== form: Cancel on the toolbar and the bar over the view (MW.1394)');
  await choose('design');
  await pc(() => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 3, name: 'CancelTest', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'CancelTest.partcraft.json'));
  await pc(() => window.partcraft.exactReady());
  await choose('form');
  ok(!(await bar()).shown && await page.locator('.pc-tools [data-cmd="form-cancel"]').isDisabled(), 'no form yet: no bar, Cancel is off');

  // a new form: Cancel asks; No keeps it, Yes throws it away
  await tool('form-box');
  await page.waitForFunction(() => window.partcraft.part.studies?.form?.cage?.faces.length === 24);
  let b = await bar();
  ok(b.shown && b.chip === 'New' && b.name === 'Form1', `a new form: the bar says ${b.chip} · ${b.name}`);
  ok(await rows() === 1, 'the toolbar is one row at 1440 px with Cancel beside Finish');
  ok(await page.evaluate(() => { const c = document.querySelector('.pc-tools [data-cmd="form-cancel"]'), f = document.querySelector('.pc-tools [data-cmd="form-finish"]'); return c.parentElement === f.parentElement && f.nextElementSibling === c; }), 'Cancel is the button after Finish');
  await shot('form-new-bar');
  await tool('form-cancel');
  await page.waitForSelector('dialog.pc-dialog[open]');
  ok(/Discard this form/.test(await page.textContent('dialog.pc-dialog[open]')), 'Cancel on a new form asks the Discard question');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  ok(await dialog() === 0 && !!(await study())?.cage && (await bar()).shown, 'saying no keeps the cage');
  await tool('form-cancel');
  await page.waitForSelector('dialog.pc-dialog[open]');
  await yes();
  await page.waitForFunction(() => !window.partcraft.part.studies?.form);
  ok(!(await bar()).shown && await pc(() => window.partcraft.part.features.length === 0), 'yes throws it away; the bar is gone and the part has no feature');

  // a reopened form: double-click a face it made, move a point, Cancel
  await tool('form-box');
  await page.waitForFunction(() => window.partcraft.part.studies?.form?.cage?.faces.length === 24);
  await tool('form-finish');
  await page.waitForFunction(() => window.partcraft.workspace === 'design');
  await built();
  ok(!(await bar()).shown, 'after Finish the bar is gone');
  const V0 = await vol(), d0 = await depth();
  const cage0 = await pc(() => JSON.stringify(window.partcraft.part.features.find((f) => f.type === 'form').cage));
  await pc(() => window.partcraft.view.view('iso'));
  await page.waitForTimeout(500);
  const top = await pc(() => { const m = window.partcraft.regen.mesh.positions; let y = -Infinity; for (let i = 1; i < m.length; i += 3) y = Math.max(y, m[i]); return y; });
  const at = await screen([12, top, 12]);   // the middle of a patch: [0, top, 0] is where patch edges meet
  await page.mouse.dblclick(at[0], at[1]);
  await page.waitForFunction(() => window.partcraft.workspace === 'form' && window.partcraft.part.studies?.form?.editing, null, { timeout: 10000 });
  b = await bar();
  ok(b.shown && b.chip === 'Reopened' && b.name === 'Form1', `double-click on a face of the form: the bar says ${b.chip} · ${b.name}`);
  ok(await page.locator('.pc-tools [data-cmd="form-finish"]').isEnabled() && await page.locator('.pc-tools [data-cmd="form-cancel"]').isEnabled(), 'the toolbar shows Finish and Cancel');
  await page.waitForTimeout(500);
  const s = await study();
  const vi = s.cage.verts.findIndex((p) => p.every((x) => x > 49));
  const q = await screen(s.cage.verts[vi]);
  await page.mouse.click(q[0], q[1]);
  await page.waitForTimeout(200);
  const up = await screen([s.cage.verts[vi][0], s.cage.verts[vi][1] + 20, s.cage.verts[vi][2]]);
  await page.mouse.move(up[0], up[1]);
  await page.mouse.down();
  for (let k = 1; k <= 10; k++) await page.mouse.move(up[0], up[1] - 5 * k);
  await page.mouse.up();
  await page.waitForTimeout(200);
  ok((await study()).cage.verts[vi][1] > s.cage.verts[vi][1] + 3, 'a point moved');
  await shot('form-reopened-moved');
  await tool('form-cancel');
  await page.waitForSelector('dialog.pc-dialog[open]');
  ok(/Cancel this edit/.test(await page.textContent('dialog.pc-dialog[open]')), 'Cancel after a change asks first');
  await yes();
  await page.waitForFunction(() => window.partcraft.workspace === 'design');
  await built();
  const after = await pc(() => ({ cage: JSON.stringify(window.partcraft.part.features.find((f) => f.type === 'form').cage), study: !!window.partcraft.part.studies?.form }));
  ok(after.cage === cage0 && !after.study && Math.abs(await vol() - V0) < 1e-6 && await depth() === d0, `the body is as before (${(await vol()).toFixed(1)} mm³) and no undo step was added (${await depth()} = ${d0})`);
  ok(!(await bar()).shown, 'the bar is gone');
  ok(await pc(() => !!window.partcraft.view.mesh.visible), 'the body is shown again');

  // the ribbon layout: the Form tab comes forward in the Form workspace and goes back on leaving
  console.log('\n== form: the Form tab of the ribbon layout (MW.1394)');
  const r = await h.ctx.newPage();
  r.on('pageerror', (e) => h.problems.push('pageerror: ' + e.message));
  await r.addInitScript(() => { try { localStorage.setItem('cc-workspace', 'docked'); } catch { /* no storage */ } });
  await r.goto(h.BASE + '/lab/partcraft?workspace=docked', { waitUntil: 'load' });
  await r.waitForFunction(() => window.partcraft && window.partcraft.regen && document.querySelector('.ws-ribbon-tabs [data-ws-tab]'), null, { timeout: 60000 });
  await r.evaluate(() => window.partcraft.exactReady());
  const front = () => r.evaluate(() => document.querySelector('.ws-ribbon-tabs [data-ws-tab][aria-selected="true"]')?.textContent.trim());
  const settle = () => r.waitForTimeout(700);
  await r.evaluate(() => window.partcraft.setWorkspace('design'));
  await settle();
  const before = await front();
  await r.evaluate(() => window.partcraft.setWorkspace('form'));
  await settle();
  ok(await front() === 'Form', `entering Form brings the Form tab forward (was ${before})`);
  await r.click('.ws-ribbon [data-ws-command="form.box"]:visible').catch((e) => h.problems.push('ribbon Form box: ' + e.message.split('\n')[0]));
  await r.waitForFunction(() => window.partcraft.part.studies?.form?.cage, null, { timeout: 10000 }).catch(() => {});
  await settle();
  const tools = await r.evaluate(() => [...document.querySelectorAll('.ws-ribbon .ws-tool')].filter((x) => x.offsetWidth > 0).map((x) => x.getAttribute('data-ws-command')));
  ok(tools.includes('form.finish') && tools.includes('form.cancel'), 'the Form tab holds the Form tools: ' + tools.join(', '));
  await r.screenshot({ path: path.join(h.OUT, 'form-ribbon-tab.png') });
  await r.click('.ws-ribbon [data-ws-command="form.finish"]:visible').catch((e) => h.problems.push('ribbon Finish: ' + e.message.split('\n')[0]));
  await r.waitForFunction(() => window.partcraft.workspace === 'design', null, { timeout: 10000 }).catch(() => {});
  await settle();
  const now = await front();
  ok(now && now !== 'Form', `after Finish the Form tab is no longer in front (now ${now})`);
  const studies = await r.evaluate(() => [...document.querySelectorAll('.ws-ribbon-tabs [data-ws-tab]')].map((x) => x.textContent.trim()));
  ok(studies.includes('Studies') && studies.includes('Form'), 'the tabs: ' + studies.join(', '));
  await r.screenshot({ path: path.join(h.OUT, 'form-ribbon-after.png') });
  await r.close();
  await page.close();
  await h.page.bringToFront();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness(cliArgs());
  try { await run(h); ok0(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
function ok0(h) { h.ok(h.problems.length === 0, 'form cancel: no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : '')); }
