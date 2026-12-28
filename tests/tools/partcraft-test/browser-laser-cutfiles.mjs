#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-laser-cutfiles.mjs — MW.1176 in /lab/partcraft and /lab/cadcraft: the Cut check's Kerf, and Check files… (several DXF files,
 * and in PartCraft STEP files, read on their own). The STEP files in laser-cutfiles/ are this app's own export, made by
 * `node tools/partcraft-test/test-plate-outline.mjs --write tools/partcraft-test/laser-cutfiles`.
 *   node tools/partcraft-test/browser-laser-cutfiles.mjs [--out dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), 'laser-cutfiles');
const h = await startHarness({ ...cliArgs(), exact: false });
const { page, ok } = h;
const P = (pairs) => pairs.map(([c, v]) => c + '\n' + v).join('\n');
const poly = (x, y, w, hh) => [[0, 'LWPOLYLINE'], [8, '0'], [90, 4], [70, 1], [10, x], [20, y], [10, x + w], [20, y], [10, x + w], [20, y + hh], [10, x], [20, y + hh]];
const dxfText = (ents) => P([[0, 'SECTION'], [2, 'HEADER'], [9, '$INSUNITS'], [70, 4], [0, 'ENDSEC'], [0, 'SECTION'], [2, 'ENTITIES'], ...ents, [0, 'ENDSEC'], [0, 'EOF']]) + '\n';
const job = dxfText([...poly(0, 0, 100, 60), [0, 'CIRCLE'], [8, '0'], [10, 15], [20, 30], [40, 1.5], ...poly(30, 20, 20, 2), ...poly(60, 10, 10, 10), ...poly(70.8, 10, 10, 10), ...poly(60, 40, 10, 10), ...poly(70.15, 40, 10, 10)]);
fs.mkdirSync(h.OUT, { recursive: true });
const file = (name, text) => { const p = path.join(h.OUT, name); fs.writeFileSync(p, text); return p; };
const jobDxf = file('Gaps.dxf', job);
const broken = file('broken.step', 'this is not a STEP file\n');
const named = file('=sum.dxf', dxfText(poly(0, 0, 100, 60)));
const many = Array.from({ length: 20 }, (_, i) => file('many-' + (i + 1) + '.dxf', job));
const step = (n) => path.join(FIX, n + '.step');
const T = (ms) => page.waitForTimeout(ms);
const rows = (sel) => page.$$eval(sel + ' tbody tr', (l) => l.map((r) => [...r.cells].map((c) => c.textContent.trim()).join('|')));
const download = async (sel) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(sel)]); return fs.readFileSync(await d.path(), 'utf8'); };
const redIn = (sel) => page.$eval(sel, (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 190 && d[i + 1] < 40 && d[i + 2] < 40 && d[i + 3] > 200) n++; return n; });

async function makeRules(R) {
  const q = (k) => `${R}[data-lp-check] [data-lp="ck-${k}"]`;
  const fill = async (k, v) => { await page.fill(q(k), String(v)); await page.keyboard.press('Tab'); await T(120); };
  await page.click(q('new')); await T(300);
  await fill('name', 'kerf test'); await fill('thickness', 3);
  for (const [k, v] of [['kerf', '0.2'], ['minHole', 3.1], ['minSlot', 2], ['minBridge', 0.7]]) await fill(k, v);
  return { q, fill };
}

try {
  await h.built();
  await page.evaluate(() => localStorage.removeItem('cc-laser-rules'));
  const before = await page.evaluate(() => JSON.stringify(window.partcraft.part));
  await page.click('[data-export-menu] > summary');
  await page.click('[data-export-menu] [data-cmd="export-laser"]');
  await page.waitForSelector('dialog [data-laser]');
  const D = 'dialog ';
  ok(await page.locator(D + '[data-lp="ck-files"]').count() === 1, 'Check files… is in the PartCraft panel, with nothing in the job');
  await page.setInputFiles(D + '[data-laser-file]', jobDxf);
  await page.waitForSelector(D + '[data-lp-layer="CUT"]');
  await page.selectOption(D + '[data-lp-layer="CUT"] [data-lp="mode"]', 'cut'); await T(300);
  const { q, fill } = await makeRules(D);
  ok(await page.inputValue(q('kerf')) === '0.2', 'the Kerf box holds 0.2');
  await page.click(q('run')); await T(500);
  let list = await rows(D + '[data-lp-cklist]');
  ok(list.join(' ; ') === 'Hole too small|2.2|3.1|CUT ; Burned through|0.15|0.2|CUT ; Bridge too narrow|0.6|0.7|CUT', 'goals 2 and 3 in the job: the 0.8 bridge reads 0.6, the 0.15 gap burns through, the 3 hole passes: ' + list.join(' ; '));
  await page.click(D + '[data-lp-finding="kerf-closes"]'); await T(300);
  ok(await redIn(D + '[data-lp-ckview]') > 100, 'the burned place is marked in the close-up');
  await h.shot('cutfiles-1-kerf');
  const csv = await download(q('csv'));
  ok(/Burned through,0\.15,0\.2,CUT/.test(csv), 'the CSV carries the new kind');
  const rules = JSON.parse(await download(q('save')));
  ok(rules.sets[0].kerf === 0.2 && rules.version === 1, 'the rule file carries the kerf, version 1');
  await fill('kerf', '');
  await page.click(q('run')); await T(400);
  list = await rows(D + '[data-lp-cklist]');
  ok(list.join(' ; ') === 'Hole too small|3|3.1|CUT ; Hole too small|2|3.1|CUT ; Bridge too narrow|0.15|0.7|CUT', 'kerf blank: the sizes as drawn: ' + list.join(' ; '));
  await fill('kerf', '0.2');

  // check files
  await fill('thickness', 5);
  const F = D + '[data-lp-ckfresults] ';
  await page.setInputFiles(q('many'), [step('plate-holes'), step('pocket'), step('bent-bracket'), step('two-bodies'), broken, named, jobDxf]);
  await page.waitForSelector(F + '[data-lp="ck-fcsv"]:not([disabled])', { timeout: 30000 });
  const table = await rows(F + '[data-lp-ckfiles]');
  console.log('    ' + table.join('\n    '));
  ok(table[0] === 'plate-holes.step|plate, 3 thick|1', 'the flat STEP plate: plate, 3 thick, one finding (the slot; the round 3 hole passes at 3.1 with a 0.2 kerf)');
  ok(/^pocket\.step\|not one sheet of even thickness\|–$/.test(table[1]), 'the block with a pocket is not one sheet of even thickness (MW.1467)');
  ok(/^bent-bracket\.step\|bent part, 2 thick, bends: 1\|\d+$/.test(table[2]), 'the bent bracket is read as a bent part (MW.1467)');
  ok(table[3].startsWith('two-bodies.step – ') && table[4].startsWith('two-bodies.step – ') && table[3] !== table[4] && table[3].includes('plate, 2 thick'), 'two bodies, a row each');
  ok(/^broken\.step\|.*broken\.step.*\|–$/.test(table[5]), 'a file that cannot be read gives the reader\'s reason');
  ok(table[6] === '=sum.dxf|drawing|0' && table[7] === 'Gaps.dxf|drawing|3', 'DXF files: nothing found, and the three of the job');
  await page.click(F + '[data-lp="ck-file-0"]'); await T(300);
  const found = await rows(F + '[data-lp-ckflist]');
  ok(found.length === 1 && found[0].startsWith('Hole too small|2.2|3.1'), 'a click lists the plate\'s findings: ' + found.join(' ; '));
  ok(/3 mm.*5 mm/.test(await page.textContent(F + '[data-lp-ckfthick]')), 'the file and the rule set differ in thickness: a line says both');
  await page.click(F + '[data-lp="ck-frow-0"]'); await T(300);
  ok(await redIn(F + '[data-lp-ckfview]') > 100, 'the small picture marks the place');
  await page.locator(F + '[data-lp-ckfdetail]').scrollIntoViewIfNeeded();
  await h.shot('cutfiles-2-files');
  const all = await download(F + '[data-lp="ck-fcsv"]');
  ok(/^﻿?File,Finding,Value \(mm\),Limit \(mm\),X \(mm\),Y \(mm\)\r\n/.test(all) && /plate-holes\.step,Hole too small,2\.2,3\.1,/.test(all) && /\r\n'=sum\.dxf,Nothing found,,,,/.test(all) && /Gaps\.dxf,Burned through,0\.15,0\.2,/.test(all) && /pocket\.step,not one sheet of even thickness/.test(all), 'one CSV for all; a name that reads as a formula is written as text');
  await page.setInputFiles(q('many'), many);
  await page.waitForSelector(F + '[data-lp-ckfprogress]');
  ok(/Checking file \d+ of 20/.test(await page.textContent(F + '[data-lp-ckfprogress]')), 'twenty files: a progress line');
  await T(250);
  await page.click(F + '[data-lp="ck-fstop"]');
  await page.waitForSelector(F + '[data-lp="ck-fcsv"]:not([disabled])', { timeout: 30000 });
  const n = (await rows(F + '[data-lp-ckfiles]')).length, msg = await page.textContent(F + '[data-lp-ckfmsg]');
  ok(n > 0 && n < 20 && msg.includes(`Stopped: ${n} of 20`), `Stop stops after the file in hand (${n} of 20): ${msg}`);
  await fill('minBridge', '0.5');
  ok((await page.locator(F + '[data-lp-ckfiles]').count()) === 0, 'editing a limit clears the files list');
  await page.click('dialog button[data-key="cancel"]');
  const after = await page.evaluate(() => window.partcraft.part);
  ok(after.features.length === JSON.parse(before).features.length && after.name === JSON.parse(before).name, 'checking files put nothing into the open part');

  // CadCraft: DXF files only
  await page.goto(h.BASE + '/lab/cadcraft?space=paper', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.cadcraft);
  await page.evaluate(() => { localStorage.removeItem('cc-laser-rules'); window.cadcraft.engine.text('LASER'); });
  const R = '[data-laser-panel] ';
  await page.waitForSelector(R + '[data-lp-check]');
  const c = await makeRules(R);
  const was = await page.evaluate(() => [window.cadcraft.doc.entities?.length ?? 0, window.cadcraft.doc.layers.size]);
  ok(await page.getAttribute(c.q('many'), 'accept') === '.dxf', 'CadCraft takes DXF files');
  const G = R + '[data-lp-ckfresults] ';
  await page.setInputFiles(c.q('many'), [jobDxf, file('junk.dxf', 'junk\n')]);
  await page.waitForSelector(G + '[data-lp="ck-fcsv"]:not([disabled])', { timeout: 30000 });
  const cad = await rows(G + '[data-lp-ckfiles]');
  console.log('    ' + cad.join('\n    '));
  ok(cad[0] === 'Gaps.dxf|drawing|3', 'the DXF has the same three findings in CadCraft');
  await page.click(G + '[data-lp="ck-file-0"]'); await T(300);
  ok((await rows(G + '[data-lp-ckflist]')).join(' ; ').includes('Burned through|0.15|0.2'), 'and lists them');
  ok(JSON.stringify(await page.evaluate(() => [window.cadcraft.doc.entities?.length ?? 0, window.cadcraft.doc.layers.size])) === JSON.stringify(was), 'the open drawing is not changed');
  await page.locator(G + '[data-lp-ckfview]').scrollIntoViewIfNeeded();
  await h.shot('cutfiles-3-cadcraft');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
