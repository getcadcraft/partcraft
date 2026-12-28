#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-hole-inspect.mjs — Inspect holes on the lab page as it ships (the mesh kernel): the plate's seven holes with sizes and
 * depths, a click that highlights a row's hole, Save as CSV with the same rows, the mirrored body's copies with the hand the model
 * has (cosmetic: the callout's; modeled: left, with the words). Parts: holes-inspect-parts.json (inspectPlate, test-holetable.mjs).
 *   node tools/partcraft-test/browser-hole-inspect.mjs [--state file] [--out dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export async function run(h) {
  const { page, ok, pc, built, shot } = h;
  const parts = JSON.parse(fs.readFileSync(path.join(HERE, 'holes-inspect-parts.json'), 'utf8'));
  const load = async (k) => { await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), JSON.stringify(parts[k])); await built(); await page.waitForTimeout(500); };
  const table = () => page.$$eval('[data-hole-row]', (rows) => rows.map((r) => [...r.cells].map((c) => c.firstChild?.textContent ?? '')));
  const open = async () => {
    const item = page.locator('.pc-tools [data-cmd="view-holes"]').first();
    if (!(await item.isVisible())) await page.locator('[data-views-menu] summary').first().click();
    await item.click();
    await page.waitForSelector('[data-holes]', { timeout: 20000 });
  };
  // the harness already leaves 429 (the shared lab's request limit) out of the console errors: each is named and counted here
  let limited = 0;
  page.on('response', (r) => { if (r.status() === 429) { limited++; console.log('  note: 429 ' + r.url()); } });
  console.log('\n== Inspect holes');
  // the shared test sign-in may hold a layout another run chose (one without this menu): start this page on the standard one
  const found = await page.evaluate(() => JSON.stringify({ all: localStorage.getItem('cc-workspace'), app: localStorage.getItem('cc-workspace-app'), drawn: window.ccWorkspaceEngine?.layout ?? null }));
  console.log('  note: layout found ' + found);
  await page.addInitScript(() => { try { localStorage.removeItem('cc-workspace'); localStorage.removeItem('cc-workspace-app'); } catch { /* no storage */ } });
  await h.open();
  if ((await page.evaluate(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await page.waitForTimeout(300); }
  await load('cos');
  await open();
  const rows = await table();
  const got = rows.map((r) => r.slice(1, 7).join(' | '));
  const want = ['Plain | 6 | 7 | - | - | -', '2 stages | 6.6 | Through | - | - | -', 'Tapped | 6.8 | Through | - | M8×1.25 | Right', ...Array(4).fill('Plain | 5 | Through | - | - | -')];
  ok(JSON.stringify(got) === JSON.stringify(want), `seven rows with sizes and depths: ${JSON.stringify(got)}`);
  const heads = await page.$$eval('.pc-holes-table:not(.pc-holes-sub) th', (l) => l.map((x) => x.textContent));
  ok(heads.join() === 'No.,Kind,Diameter (mm),Depth (mm),Far side,Thread,Hand,Same as', `headings: ${heads.join()}`);
  await shot('holes-list');
  await page.click('[data-hole-row="2"]');
  const marks = () => page.evaluate(() => (window.partcraft.view3d.marks || []).map((m) => (m.isInstancedMesh ? 'rings:' + m.count : 'faces:' + m.geometry.attributes.position.count / 3)));
  const two = await marks();
  ok((await page.getAttribute('[data-hole-row="2"]', 'aria-selected')) === 'true' && two.length === 2 && two[0] === 'rings:96' && /^faces:[1-9]/.test(two[1]), `a click on row 2 highlights the counterbore: ${two.join(' ')}`);
  await shot('holes-row-2');
  await page.keyboard.press('ArrowDown');
  ok((await page.getAttribute('[data-hole-row="3"]', 'aria-selected')) === 'true', 'the arrow key moves to row 3');
  const dl = page.waitForEvent('download');
  await page.click('[data-holes-csv]');
  const d = await dl, file = path.join(h.OUT, d.suggestedFilename());
  await d.saveAs(file);
  const text = fs.readFileSync(file, 'utf8'), lines = text.replace(/^﻿/, '').trim().split('\r\n');
  ok(/ - holes\.csv$/.test(d.suggestedFilename()) && text.startsWith('﻿') && lines.length === 8 && lines[0].startsWith('No.,Kind,Diameter (mm),Depth (mm),Far side,Thread,Hand,Note,Stages,Same as,Stage 1: Kind,Stage 1: Diameter (mm),Stage 1: Depth (mm),Stage 1: From (mm),Stage 2: Kind'), `CSV ${d.suggestedFilename()}: header and 7 rows`);
  ok(/^3,Tapped,6\.8,Through,'?-,M8×1\.25,Right,/.test(lines[3]) && /^2,Counterbore ⌀11 × 6,6\.6,Through/.test(lines[2]) && lines[1].startsWith('1,Plain,6,7,'), `the same rows: ${lines.slice(1, 4).join(' / ')}`);

  // ---------------------------------------------------------------- stages, one stepped bore from several steps, Same as, compare
  const same = () => page.$$eval('[data-hole-same]', (l) => l.map((x) => x.textContent).join(''));
  const stages = (n) => page.$$eval(`[data-hole-stages="${n}"] [data-hole-stage]`, (l) => l.map((r) => [...r.cells].map((c) => c.textContent).join(' | ')));
  await load('stepped');
  let t1 = await table();
  await page.click('[data-hole-open="1"]');
  let st = await stages(1);
  ok(t1.length === 1 && t1[0][1] === '4 stages' && JSON.stringify(st) === JSON.stringify(['Countersink 90° | 14 | 1.5 | 0', 'Counterbore | 11 | 4.5 | 1.5', 'Thread M8×1.25, Right | 6.8 | 3 | 6', 'Bore | 6.8 | 1 | 9']), `(a) one row, ${t1[0]?.[1]}: ${st.join(' / ')}`);
  ok((await page.getAttribute('[data-hole-kind]', 'title')).startsWith('Tapped') && (await page.textContent('[data-hole-steps]')) === 'Hole1 + Hole2 + Hole3', 'the old Kind text is the hover text, the three steps are named');
  await shot('holes-stepped');
  await load('two');
  t1 = await table();
  await page.click('[data-holes-open-all]');
  st = await stages(1);
  await page.click('[data-hole-row="1"]');
  ok(t1.length === 1 && JSON.stringify(st) === JSON.stringify(['Bore | 12 | 10 | 0', 'Bore | 6 | Through (12) | 10']) && (await page.textContent('[data-hole-steps]')) === 'Hole1 + Hole2', `(b) ⌀12 × 10 then ⌀6 through: one row (${st.join(' / ')})`);
  const ext = await page.evaluate(() => { const m = window.partcraft.view3d.marks.find((x) => x.isInstancedMesh); return m ? m.count : 0; });
  ok(ext === 96 && (await marks()).length === 2, `both steps highlighted (${(await marks()).join(' ')})`);
  await shot('holes-two-steps');
  await page.click('[data-holes-close-all]');
  ok((await page.$('[data-hole-stages]')) === null, 'Close all closes the stage lines');
  await load('alike');
  ok((await table()).length === 5 && (await same()) === 'AAAAB', `(c) Same as ${await same()}`);
  await page.click('[data-hole-row="1"]');
  await page.click('[data-hole-row="5"]', { modifiers: ['Control'] });
  const diff = await page.$$eval('[data-compare-stage]', (l) => l.map((r) => r.getAttribute('data-compare-stage') + ': ' + r.cells[2].textContent));
  ok(JSON.stringify(diff) === JSON.stringify(['differs: Depth +0.5 mm', 'same: Same']), `two selected: ${diff.join(' / ')}`);
  ok((await marks())[0] === 'rings:192' && (await page.$$('[data-hole-row][aria-selected="true"]')).length === 2, `both highlighted (${(await marks()).join(' ')})`);
  await shot('holes-compare');
  await page.focus('[data-hole-row="5"]');
  await page.keyboard.press('Control+Space');
  ok((await page.$('[data-holes-compare]')) === null, 'Ctrl+Space drops the second hole');
  await page.focus('[data-hole-open="2"]');
  await page.keyboard.press('Enter');
  ok((await stages(2)).length === 2 && (await page.getAttribute('[data-hole-open="2"]', 'aria-expanded')) === 'true', 'the arrow opens from the keyboard');
  const dl2 = page.waitForEvent('download');
  await page.click('[data-holes-csv]');
  const d2 = await dl2, file2 = path.join(h.OUT, 'alike-' + d2.suggestedFilename());
  await d2.saveAs(file2);
  const csv = fs.readFileSync(file2, 'utf8').trim().split('\r\n');
  ok(csv.length === 6 && /,2,A,Counterbore,11,4,0,Bore,6\.6,Through \(12\),4$/.test(csv[1]) && /,2,B,Counterbore,11,4\.5,0,Bore,6\.6,Through \(12\),4\.5$/.test(csv[5]), `CSV stage columns: ${csv[1]} // ${csv[5]}`);
  await load('walls');
  ok((await table()).length === 2 && (await same()) === 'AA', `(d) opposite walls: ${(await table()).length} rows`);

  await load('cosMirror');
  let all = await table(), taps = all.filter((r) => r[1] === 'Tapped');
  ok(all.length === 14 && taps.length === 2 && taps.every((r) => r[5] === 'M8×1.25' && r[6] === 'Right'), `mirrored body: 14 rows, both M8 with their hand (${all.length}; ${taps.map((r) => r[6]).join()})`);
  await load('modMirror');
  taps = (await table()).filter((r) => r[1] === 'Tapped');
  const notes = await page.$$eval('[data-hole-note]', (l) => l.map((x) => x.textContent));
  ok(taps.length === 2 && taps.map((r) => r[6]).sort().join() === 'Left,Right' && notes.includes('The thread in the model is left-hand, but its callout reads right-hand.'), `modeled thread mirrored: ${taps.map((r) => r[6]).join()} ${notes.join(' / ')}`);
  const left = await page.$$eval('[data-hole-row]', (l) => l.find((r) => /Left/.test(r.textContent))?.dataset.holeRow);
  await page.click(`[data-hole-row="${left}"]`);
  await shot('holes-mirrored-left');
  ok((await marks()).length === 2, 'the mirrored copy highlights');
  // the plate alone: the card says there are no holes, and names the holes it never lists
  parts.bare = { ...parts.cos, features: parts.cos.features.slice(0, 2) };
  await load('bare');
  const said = await page.$$eval('[data-holes-empty], [data-holes-not-listed]', (l) => l.map((x) => x.textContent));
  ok((await table()).length === 0 && said[0] === 'This part has no holes made by Hole or Thread.' && /sketch cut or an imported file, are not listed/.test(said[1]) && await page.isDisabled('[data-holes-csv]'), `no holes: ${said.join(' / ')}`);
  await page.click('[data-holes-close]');
  ok((await page.$('[data-holes]')) === null && (await marks()).length === 0, 'Close removes the card and the highlight');
  console.log(`  note: ${limited} answers with status 429 set aside`);
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const args = cliArgs();
  if (!process.argv.includes('--out')) args.out = path.join(HERE, '../../tmp/shots/partcraft-hole-inspect');
  const h = await startHarness({ ...args, exact: false });
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
