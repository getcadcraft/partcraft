#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-MW.1467-cut-check-bent.mjs — MW.1467 in /lab/partcraft and /lab/cadcraft: an L bracket made here and saved as STEP is
 * checked against the mild steel bending set; a stepped block; a flat DXF with a laser set; rule files between the two apps.
 * The other STEP files in laser-bentfiles/ are this app's own export, made by
 * `node tools/partcraft-test/test-bent-part.mjs --write tools/partcraft-test/laser-bentfiles`.
 *   tools/gpu-remote/run.sh --session mw1467 --lab -- tools/partcraft-test/browser-MW.1467-cut-check-bent.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), 'laser-bentfiles');
const h = await startHarness({ ...cliArgs(), exact: true });
const { page, ok } = h;
const T = (ms) => page.waitForTimeout(ms);
const P = (pairs) => pairs.map(([c, v]) => c + '\n' + v).join('\n');
const poly = (x, y, w, hh) => [[0, 'LWPOLYLINE'], [8, '0'], [90, 4], [70, 1], [10, x], [20, y], [10, x + w], [20, y], [10, x + w], [20, y + hh], [10, x], [20, y + hh]];
const job = P([[0, 'SECTION'], [2, 'HEADER'], [9, '$INSUNITS'], [70, 4], [0, 'ENDSEC'], [0, 'SECTION'], [2, 'ENTITIES'], ...poly(0, 0, 100, 60), [0, 'CIRCLE'], [8, '0'], [10, 15], [20, 30], [40, 0.75], ...poly(30, 20, 20, 1.5), ...poly(60, 10, 10, 10), ...poly(70.8, 10, 10, 10), [0, 'ENDSEC'], [0, 'EOF']]) + '\n';
fs.mkdirSync(h.OUT, { recursive: true });
const jobDxf = path.join(h.OUT, 'Flat.dxf');
fs.writeFileSync(jobDxf, job);
const rows = (sel) => page.$$eval(sel + ' tbody tr', (l) => l.map((r) => [...r.cells].map((c) => c.textContent.trim()).join('|')));
const download = async (sel) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(sel)]); return fs.readFileSync(await d.path(), 'utf8'); };
const redIn = (sel) => page.$eval(sel, (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 190 && d[i + 1] < 40 && d[i + 2] < 40 && d[i + 3] > 200) n++; return n; });

/** Opens the Laser panel of PartCraft. */
async function openPanel() {
  await page.click('[data-export-menu] > summary');
  await page.click('[data-export-menu] [data-cmd="export-laser"]');
  await page.waitForSelector('dialog [data-lp-check]');
}
/** Check files… in the panel of root R; waits for the list. */
async function checkFiles(R, list) {
  const F = R + '[data-lp-ckfresults] ';
  await page.setInputFiles(R + '[data-lp="ck-many"]', list);
  await page.waitForSelector(F + '[data-lp="ck-fcsv"]:not([disabled])', { timeout: 40000 });
  return rows(F + '[data-lp-ckfiles]');
}
async function startFrom(R, id, mm) {
  await page.selectOption(R + '[data-lp="ck-start"]', id); await T(250);
  await page.selectOption(R + '[data-lp="ck-start-t"]', String(mm));
  await page.click(R + '[data-lp="ck-start-add"]'); await T(350);
}
const fill = async (R, k, v) => { await page.fill(R + `[data-lp="ck-${k}"]`, String(v)); await page.keyboard.press('Tab'); await T(150); };
const openFile = async (R, i) => { await page.click(R + `[data-lp-ckfresults] [data-lp="ck-file-${i}"]`); await T(350); return (await page.locator(R + '[data-lp-ckflist]').count()) ? rows(R + '[data-lp-ckflist]') : []; };

try {
  await h.built();
  await page.evaluate(() => localStorage.removeItem('cc-laser-rules'));
  if ((await page.evaluate(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await T(300); }
  console.log('\n== 1: an L bracket made in PartCraft, saved as STEP');
  const json = await page.evaluate(() => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Bracket');
    const sk = S.newSketch(); S.addRect(sk, [0, 0], [40, 30]);
    const ids = sk.entities.filter((e) => e.type === 'line').map((e) => e.id);
    S.addCircle(sk, [20, 25], 2);                                    // the hole's edge 3 mm from the side that gets the flange
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    const b = P.addFeature(part, 'sheetbase', { sketch: s1.id, t: 2, r: 1, k: 0.44 });
    P.addFeature(part, 'sheetflange', { edge: { faces: [b.id + '.end', b.id + '.side:' + ids[2]], at: [20, 30, 2] }, angle: 90, length: 15 });
    return JSON.stringify(part);
  });
  await page.evaluate((t) => window.partcraft.openText(t, 'Bracket.partcraft.json'), json);
  await h.built(); await page.evaluate(() => window.partcraft.exactReady()); await T(500);
  await page.click('[data-export-menu] > summary');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 40000 }), page.click('[data-export-menu] [data-cmd="export-step"]')]);
  const lStep = path.join(h.OUT, 'l-bracket.step');
  await dl.saveAs(lStep);
  ok(/^ISO-10303-21;/.test(fs.readFileSync(lStep, 'utf8')), 'the bracket is saved as STEP from the Export menu');

  console.log('\n== 2: checked with the mild steel bending set');
  await openPanel();
  const D = 'dialog ', F = D + '[data-lp-ckfresults] ';
  await startFrom(D, 'bend/mild-steel', 2);
  ok(/Bending, mild steel, 2 mm/.test(await page.$eval(D + '[data-lp="ck-set"]', (s) => s.selectedOptions[0].textContent)), 'Start from makes a rule set');
  ok(/edit for your shop/.test(await page.textContent(D + '[data-lp-cksource]')), 'it says the values are typical');
  ok(await page.locator(D + '[data-lp-ckbend] .lp-ck-help').count() === 10, 'every bend rule and the K-factor has a help line');
  await h.shot('mw1467-1-rules');
  let table = await checkFiles(D, [lStep, path.join(FIX, 'stepped.step')]);
  console.log('    ' + table.join('\n    '));
  ok(table[0] === 'l-bracket.step|bent part, 2 thick, bends: 1|2', 'thickness 2, one bend, two findings');
  ok(table[1] === 'stepped.step|not one sheet of even thickness|–', 'a stepped block is not one sheet of even thickness');
  let found = await openFile(D, 0);
  console.log('    ' + found.join('\n    '));
  ok(found[0] === 'Bend radius too small|1|2|bend 1', 'the radius: 1 under 2');
  ok(/^Hole too near a bend\|4\.4[78]\d*\|5\|bend 1$/.test(found[1] || ''), 'the hole with its measured distance to the bend line; the flange passes');
  ok(/40 × 47\.95\d* mm|47\.95\d* × 40 mm/.test(await page.textContent(F + '[data-lp-ckfflat]')), 'the flat size is said');
  await page.click(F + '[data-lp="ck-frow-1"]'); await T(400);
  ok(await redIn(F + '[data-lp-ckfview]') > 100, 'a click marks the place on the flat pattern');
  ok(await redIn(F + '[data-lp-ckfolded]') > 50, 'and on the folded part');
  await page.locator(F + '[data-lp-ckfolded]').scrollIntoViewIfNeeded();
  await h.shot('mw1467-2-found');
  const bendFile = path.join(h.OUT, 'bend-rules.json');
  fs.writeFileSync(bendFile, await download(D + '[data-lp="ck-save"]'));

  await fill(D, 'holeBend', 1);                                       // 1 × thickness + radius = 3
  table = await checkFiles(D, [lStep]);
  found = await openFile(D, 0);
  ok(found.length === 1 && found[0].startsWith('Bend radius too small'), 'the hole rule changed: the finding goes: ' + found.join(' ; '));
  await fill(D, 'minBendR', 0.5);
  table = await checkFiles(D, [lStep]);
  ok(table[0].endsWith('|0'), 'the radius rule changed too: nothing found: ' + table[0]);
  await page.setInputFiles(D + '[data-lp="ck-file"]', bendFile); await T(500);
  table = await checkFiles(D, [lStep]);
  ok(table[0].endsWith('|2'), 'the saved rule file loaded: the same two findings');
  table = await checkFiles(D, ['u-channel', 'z-bracket', 'taper'].map((n) => path.join(FIX, n + '.step')));
  console.log('    ' + table.join('\n    '));
  ok(/bends: 2\|/.test(table[0]) && /bends: 2\|/.test(table[1]) && /not one sheet of even thickness/.test(table[2]), 'a U, a Z and a tapered block');

  console.log('\n== 3: CadCraft, a flat DXF with a laser set');
  await page.click('dialog button[data-key="cancel"]');
  await page.goto(h.BASE + '/lab/cadcraft?space=paper', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.cadcraft);
  await page.evaluate(() => { localStorage.removeItem('cc-laser-rules'); window.cadcraft.engine.text('LASER'); });
  const R = '[data-laser-panel] ';
  await page.waitForSelector(R + '[data-lp-check]');
  ok(await page.locator(R + '[data-lp="ck-start"] option[value^="bend/"]').count() === 0 && await page.locator(R + '[data-lp-ckbend]').count() === 0, 'CadCraft offers the flat sets, and no bend rules');
  await page.click(R + '[data-lp="ck-new"]'); await T(300);
  await fill(R, 'name', 'typed'); await fill(R, 'thickness', 2);
  for (const [k, v] of [['kerf', 0.2], ['minHole', 2], ['minSlot', 2], ['minBridge', 2], ['minPart', 6], ['maxW', 3000], ['maxH', 1500]]) await fill(R, k, v);
  await checkFiles(R, [jobDxf]);
  const typed = await openFile(R, 0);
  console.log('    typed: ' + typed.join(' ; '));
  await startFrom(R, 'laser/mild-steel', 2);
  await checkFiles(R, [jobDxf]);
  const started = await openFile(R, 0);
  ok(started.length >= 3 && JSON.stringify(started) === JSON.stringify(typed), 'the laser set finds what the same numbers typed find: ' + started.join(' ; '));
  await h.shot('mw1467-3-cadcraft');
  const laserFile = path.join(h.OUT, 'laser-rules.json');
  fs.writeFileSync(laserFile, await download(R + '[data-lp="ck-save"]'));

  console.log('\n== 4: the rule file loaded in PartCraft');
  await h.open('/lab/partcraft');
  await page.evaluate(() => localStorage.removeItem('cc-laser-rules'));
  await openPanel();
  await page.setInputFiles(D + '[data-lp="ck-file"]', laserFile); await T(500);
  await checkFiles(D, [jobDxf]);
  const there = await openFile(D, 0);
  const bare = (l) => JSON.stringify(l.map((r) => r.split('|').slice(0, 3)));   // the layer column is each app's own name for a DXF's lines
  ok(there.length && bare(there) === bare(started), 'the same findings in the other app: ' + there.join(' ; '));
  await h.shot('mw1467-4-partcraft');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
