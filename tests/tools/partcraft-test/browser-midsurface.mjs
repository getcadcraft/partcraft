#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-midsurface.mjs — MW.1328 on the page as it ships: https://getcadcraft.com/lab/partcraft (the mesh kernel).
 * Opens the fixture parts (an open box, a block, a plate with crossing ribs, a STEP sheet bracket with two bends), opens Midsurface
 * from Features > More, reads the lists, ticks, saves the joints as CSV, builds, checks the surfaces, Undo, the follow after an edit,
 * and save and open.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const fx = (n) => path.join(HERE, 'fixtures', 'mw1328-' + n);
const { state } = cliArgs();
const OUT = path.join(REPO, 'tmp/mw1328-shots');
fs.mkdirSync(OUT, { recursive: true });
const h = await startHarness({ state, out: OUT, exact: false });
const { page, ok, pc, built, shot } = h;
const settle = async () => { await built(); await page.waitForTimeout(300); await built(); };

const openFile = async (file) => {
  await page.setInputFiles('[data-file]', file);
  if (/\.step$/i.test(file)) await page.waitForSelector('dialog[open] button[data-key="new"]', { timeout: 30000 });
  await page.waitForTimeout(600);
  for (let i = 0; i < 3 && await page.locator('dialog[open] button[data-key]').count(); i++) {
    const keys = await page.locator('dialog[open] button[data-key]').evaluateAll((b) => b.map((x) => x.dataset.key));
    const key = ['new', 'discard'].find((k) => keys.includes(k));
    if (!key) break;
    await page.click(`dialog[open] button[data-key="${key}"]`);
    await page.waitForTimeout(600);
  }
  await settle();
};
const openPanel = async () => {
  await pc(() => window.partcraft.setWorkspace('design'));
  const b = page.locator('.pc-tools [data-cmd="midsurface"]').first();
  if (await b.isVisible()) await b.click();
  else {
    const more = page.locator('.pc-tools .pc-more, .pc-tools details, .pc-tools [data-more]').filter({ has: page.locator('[data-cmd="midsurface"]') }).first();
    await more.locator('summary, button').first().click();
    await b.click();
  }
  await page.waitForSelector('[data-midsurface]');
};
const rows = () => page.locator('[data-midsurface] [data-mid-row]').count();
const joints = () => page.locator('[data-midsurface] [data-mid-joint]').evaluateAll((r) => r.map((x) => x.dataset.midJointKind).sort().join(''));
const tab = (id) => page.click(`[data-midsurface] [data-mid-tab="${id}"]`);
const snap = () => pc(() => { const d = window.partcraft.surfaces.snapshot(); return d ? { surfaces: d.items.filter((i) => i.kind === 'surface').length, solids: (d.solids || []).map((s) => ({ name: s.name, n: s.faces.length })), z: d.items.filter((i) => i.kind === 'surface').map((i) => i.surface.cvs.flat().map((p) => Math.min(9999, p[2]))) } : { surfaces: 0, solids: [], z: [] }; });

try {
  console.log('\n== (a) an open box, 2 mm');
  await openFile(fx('box.partcraft.json'));
  const vol = await pc(() => window.partcraft.regen.stats.volume);
  await openPanel();
  ok(!/null|undefined/.test(await page.textContent('[data-midsurface]')), 'no stray words in the panel');
  ok(await rows() === 5, '5 wall pairs listed (' + await rows() + ')');
  const cells = await page.locator('[data-midsurface] [data-mid-row] td:nth-child(3)').allTextContents();
  ok(cells.every((c) => c === '2'), 'all 2 mm: ' + cells.join(','));
  ok(await page.getAttribute('[data-mid-max]', 'placeholder') === '2', 'the greatest thickness found from the part: 2');
  await page.hover('[data-midsurface] [data-mid-row="1"] td:nth-child(2)');
  ok(await pc(() => window.partcraft.view3d.overlays.has('midsurface')), 'pointing at a row lights its faces');
  await shot('mw1328-box-walls');
  await tab('joints');
  ok(await joints() === 'LLLLLLLL', '8 joints, all L (' + await joints() + ')');
  const angles = await page.locator('[data-midsurface] [data-mid-joint] td:nth-child(2)').allTextContents();
  ok(angles.every((a) => a === '90°'), 'all at 90°');
  await page.click('[data-midsurface] [data-mid-joint="1"]');
  await shot('mw1328-box-joint-zoom');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-midsurface] [data-mid-csv]')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8').trim().split('\r\n');
  ok(csv.length === 9 && csv[1].startsWith('L,90,'), `${dl.suggestedFilename()}: ${csv.length - 1} joints; ${csv[1]}`);
  await tab('walls');
  await page.click('[data-midsurface] [data-mid-tick="1"]');
  await tab('joints');
  ok(await joints() === 'LLLLL', 'one side wall unticked: its 3 joints go, 5 stay (' + await joints() + ')');
  await tab('walls');
  await page.fill('[data-mid-under]', '2');
  await page.click('[data-midsurface] [data-mid-under-go]');
  ok(await page.locator('[data-midsurface] [data-mid-tick]:checked').count() === 5, 'All under 2 ticks all five');
  await page.click('[data-midsurface] [data-mid-build]');
  await settle();
  ok(await pc(() => window.partcraft.workspace) === 'surfaces', 'Build shows the Surfaces workspace');
  let s = await snap();
  ok(s.surfaces === 5 && s.solids.length === 1 && s.solids[0].name === 'Midsurface' && s.solids[0].n === 5, `one body named Midsurface of 5 faces (${JSON.stringify(s.solids)}, ${s.surfaces})`);
  const msg = await h.statusText();
  ok(/8 joints/.test(msg) && /17852/.test(msg), 'status: ' + msg);
  ok(await pc(() => window.partcraft.regen.stats.volume) === vol, 'the solid is untouched');
  ok(await pc(() => window.partcraft.view3d.displayStyle) === 'see', 'the part is shown see-through: the surface inside shows');
  await page.waitForTimeout(400);
  await shot('mw1328-box-built');
  // Undo in the Surfaces panel, then Redo
  await page.click('[data-nurbs-panel] [data-nurbs-undo]');
  await settle();
  ok((await snap()).surfaces === 0, 'Undo takes the body out');
  await page.click('[data-nurbs-panel] [data-nurbs-redo]');
  await settle();
  ok((await snap()).surfaces === 5, 'Redo puts it back');

  console.log('\n== save, open, and the follow after an edit');
  const saved = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return window.partcraft.part.studies; });
  ok(saved?.midsurface?.pairs.length === 5 && saved.midsurface.items.length === 5, 'the ticked pairs are kept by face name: ' + JSON.stringify(saved?.midsurface?.pairs?.[0]));
  await pc(() => { window.partcraft.setWorkspace('design'); window.shadedAfter = window.partcraft.view3d.displayStyle; window.partcraft.commit('thicker', () => { window.partcraft.part.features.find((f) => f.type === 'shell').t = 3; }); });
  await settle();
  await pc(() => window.partcraft.setWorkspace('surfaces'));
  await settle();
  s = await snap();
  ok(await pc(() => window.shadedAfter) !== 'see', 'leaving Surfaces shows the part as before');
  const zs = s.z.filter((z) => Math.max(...z) - Math.min(...z) < 1e-6).map((z) => z[0]);   // the floor: the face that lies at one height
  ok(s.surfaces === 5 && zs.length === 1 && Math.abs(zs[0] - 1.5) < 1e-6, `walls 3 mm now: the body was built again, the floor at z ${zs[0]} (${s.surfaces} faces): ${await h.statusText()}`);
  const text = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
  ok(/"midsurface"/.test(text) && /Midsurface/.test(text), 'the file holds the body and the record');
  const again = path.join(OUT, 'mw1328-again.partcraft.json');
  fs.writeFileSync(again, text);
  await openFile(fx('block.partcraft.json'));

  console.log('\n== (d) a solid block');
  await openPanel();
  ok(await rows() === 0 && /solid block/.test(await page.textContent('[data-mid-none]')), 'no pairs, said in words');
  ok(await page.locator('[data-mid-build]').isDisabled(), 'Build is off');
  await shot('mw1328-block');
  await page.click('[data-midsurface] [data-mid-close]');

  await openFile(again);
  ok((await snap()).surfaces === 5, 'the saved file opens with its Midsurface');

  console.log('\n== (b) a plate with two crossing ribs');
  await openFile(fx('ribs.partcraft.json'));
  await openPanel();
  ok(await rows() === 3, '3 walls (' + await rows() + ')');
  await tab('joints');
  ok(await joints() === 'TTX', 'joints T, T, X (' + await joints() + ')');
  await page.click('[data-midsurface] [data-mid-build]');
  await settle();
  s = await snap();
  ok(s.surfaces === 3, 'a body of 3 faces (' + s.surfaces + ')');
  await shot('mw1328-ribs-built');

  console.log('\n== (e) an opened STEP sheet bracket with two bends');
  await openFile(fx('bracket.step'));
  await openPanel();
  const kinds = await page.locator('[data-midsurface] [data-mid-row]').evaluateAll((r) => r.map((x) => x.dataset.midKind).sort().join(','));
  ok(kinds === 'flat,flat,flat,round,round', 'three flat walls and two bends (' + kinds + ')');
  await shot('mw1328-bracket-walls');
  await page.click('[data-midsurface] [data-mid-build]');
  await settle();
  s = await snap();
  ok(s.surfaces === 5, 'a body of 5 faces (' + s.surfaces + ')');
  const m2 = await h.statusText();
  ok(/4537/.test(m2) && !/left open/i.test(m2), 'joined: ' + m2);
  await shot('mw1328-bracket-built');
  await page.keyboard.press('Escape');
  ok(h.problems.length === 0, 'no console errors: ' + h.problems.slice(0, 4).join(' | '));
} catch (e) { await h.failed(e); }
await h.finish();
