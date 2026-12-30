#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-config-sources.mjs — 0.16 MW.1568 on the page (https://getcadcraft.com/lab/partcraft): wherever configurations show a
 * parameter, what it drives shows with it: the Configurations list (hover text; written when ticked; a renamed feature), an imported
 * part's generated names, the scaled size preview, the parameter sweep, the configuration table of a drawing (and its PDF and DXF),
 * the CSV export unchanged; no console errors.
 *   node tools/partcraft-test/browser-config-sources.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = path.resolve(HERE, '../../public_html/assets/apps/partcraft/dev') + '/';
const { state } = cliArgs();
const out = path.resolve(HERE, '../../tmp/shots/mw1568');
const h = await startHarness({ state, out, exact: true });
const { page, ok, pc, built, shot, tool, F } = h;

const wait = (ms = 250) => page.waitForTimeout(ms);
const save = async (fn) => { const [d] = await Promise.all([page.waitForEvent('download'), fn()]); const f = path.join(out, d.suggestedFilename()); await d.saveAs(f); return fs.readFileSync(f); };
const settled = async () => { await wait(150); await page.waitForFunction(() => window.partcraft.drawing?.sheet && window.partcraft.drawing.data && !window.partcraft.drawing.pending, null, { timeout: 30000 }); await wait(200); };
const cell = (row, name) => page.locator(`[data-config="${row}"] [data-cfg-param="${name}"]`);
const under = (row) => page.$$eval(`[data-config="${row}"] [data-cfg-param]`, (n) => n.map((x) => x.querySelector('.pc-cfgsrc')?.textContent ?? null));

try {
  const P = await import(pathToFileURL(DEV + 'part.js').href), S = await import(pathToFileURL(DEV + 'sketch.js').href);
  const part = P.newPart('Sources');
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: F.blockSketch(100, 50).sk });
  const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
  const sk = S.newSketch(); S.addPoint(sk, 50, 25);
  const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: sk });
  const h1 = P.addFeature(part, 'hole', { sketch: s2.id, d: 6 });
  part.params = { vars: [{ name: 'k', expr: '10' }, { name: 'w', expr: 'k * 2' }, { name: 'd', expr: '4' }], links: [{ target: e1.id + '.depth', expr: 'w' }, { target: h1.id + '.d', expr: 'd' }] };
  part.configs = { rows: [{ name: 'Small', values: { k: 8, w: 16, d: 3 } }, { name: 'Mid', values: { k: 10, w: 20, d: 4 } }, { name: 'Big', values: { k: 15, w: 30, d: 6 } }], active: null };
  await pc((t) => window.partcraft.openText(t, 'Sources.partcraft.json'), JSON.stringify(part)); await built();
  // a fillet on the edges between the sides, its radius driven by d too
  await pc(() => {
    const p = window.partcraft, P = p.P, id = p.part.features[1].id;
    const es = p.regen.edges.filter((e) => e.faces.every((f) => f.startsWith(id + '.side'))).map((e) => ({ faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)) }));
    p.commit('Fillet', () => { const f = P.addFeature(p.part, 'fillet', { edges: es, r: 4 }); p.part.params.links.push({ target: f.id + '.r', expr: 'd' }); });
  });
  await built();
  const names = await pc(() => window.partcraft.part.features.map((f) => f.name));
  const full = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));   // with the fillet
  ok((await pc(() => [...window.partcraft.regen.results.values()].every((r) => r.status === 'ok'))), 'the part builds: ' + names.join(', '));
  await page.click('#pc-tab-params');
  await page.waitForSelector('[data-configs] [data-cfg-param]');

  console.log('\n== (a) the configurations list');
  await page.evaluate(() => localStorage.removeItem('partcraft.configSources'));
  const plainText = await page.textContent('[data-config="Small"] .pc-prow-vals');
  ok(plainText === 'k 8, w 16, d 3', 'unticked the row reads as before: ' + plainText);
  ok(await cell('Small', 'w').getAttribute('title') === 'Extrude1 depth' || await cell('Small', 'w').getAttribute('data-bs-original-title') === 'Extrude1 depth', 'hover text of w is "Extrude1 depth"');
  await cell('Small', 'w').hover(); await wait(700);
  const tip = await page.evaluate(() => [...document.querySelectorAll('.tooltip, [role="tooltip"]')].filter((x) => x.offsetParent !== null || x.getClientRects().length).map((x) => x.textContent.trim()).filter(Boolean));
  console.log('    tooltip shown: ' + JSON.stringify(tip));
  await shot('1-hover');
  await page.check('[data-config-sources]'); await wait();
  const words = await under('Small');
  ok(words.join(' | ') === 'feeds w | Extrude1 depth | Hole1 diameter +1 more', 'ticked: ' + words.join(' | '));
  await shot('2-ticked');
  await h.open(); await pc(() => document.querySelectorAll('[data-autosave-dialog]').forEach((d) => { d.close?.(); d.remove(); }));
  const kept = await pc(() => localStorage.getItem('partcraft.configSources'));
  await pc((t) => window.partcraft.openText(t, 'Sources.partcraft.json'), full); await built(); await page.click('#pc-tab-params'); await page.waitForSelector('[data-config-sources]');
  ok(kept === '1' && await page.isChecked('[data-config-sources]'), 'the tick is kept on the computer');

  console.log('\n== (b) a renamed feature');
  const before = await pc(() => JSON.stringify(window.partcraft.part.configs));
  await pc(() => { const p = window.partcraft; p.commit('Rename', () => { p.part.features[1].name = 'Base'; }); }); await built(); await wait();
  const renamed = await under('Small');
  ok(renamed[1] === 'Base depth' && before === await pc(() => JSON.stringify(window.partcraft.part.configs)), 'the list says "Base depth", the configurations untouched: ' + renamed.join(' | '));
  await tool('undo'); await built(); await wait();

  console.log('\n== (d) scaled size preview and parameter sweep');
  await page.click('[data-scaled-open]'); await page.waitForSelector('dialog[open] [data-scaled-table]');
  const scaled = await page.$$eval('[data-scaled-table] [data-scaled-param-name]', (n) => n.map((x) => [x.dataset.scaledParamName, x.querySelector('.pc-cfgsrc').textContent, x.title || x.getAttribute('data-bs-original-title')]));
  const sm = Object.fromEntries(scaled.map(([n, a, b]) => [n, [a, b]]));
  ok(sm.d?.[0] === 'Hole1 diameter +1 more' && /^Hole1 diameter, Fillet\d* radius$/.test(sm.d?.[1]) && sm.k?.[0] === 'feeds w', 'the preview: ' + JSON.stringify(scaled));
  await shot('3-scaled');
  await page.click('dialog[open] button[data-key="cancel"]'); await wait();
  await page.click('[data-sweep-open]'); await page.waitForSelector('dialog[data-psweep][open]');
  await page.selectOption('[data-psw-param="0"]', 'd'); await page.selectOption('[data-psw-param="1"]', 'k');
  await page.fill('[data-psw-start="0"]', '3'); await page.fill('[data-psw-end="0"]', '5'); await page.fill('[data-psw-steps="0"]', '2');
  await page.fill('[data-psw-start="1"]', '10'); await page.fill('[data-psw-end="1"]', '20'); await page.fill('[data-psw-steps="1"]', '2');
  const picks = await page.$$eval('[data-psw-source]', (n) => n.map((x) => x.textContent));
  ok(picks.join(' | ') === 'Hole1 diameter +1 more | feeds w', 'beside each parameter picked: ' + picks.join(' | '));
  await page.click('[data-psw-run]');
  await page.waitForFunction(() => /Built \d+ of/.test(document.querySelector('[data-psw-progress]')?.textContent || ''), null, { timeout: 90000 });
  const heads = await page.$$eval('[data-psw-head-source]', (n) => n.map((x) => x.dataset.pswHeadSource + ': ' + x.textContent));
  ok(heads.join(' | ') === 'd: Hole1 diameter +1 more | k: feeds w', 'under the table\'s column names: ' + heads.join(' | '));
  await shot('4-sweep');
  await page.click('[data-psw-close]'); await wait();

  console.log('\n== (f) CSV of the configurations');
  const CF = await import(pathToFileURL(DEV + 'configs.js').href);
  const csv = await save(() => page.click('[data-table-export]'));
  const want = await pc(async () => { const C = await import('/assets/apps/partcraft/dev/configs.js'); return C.configsCsv.length; });
  const kept2 = await pc(() => JSON.parse(window.partcraft.P.toJSON(window.partcraft.part)));
  const lines = csv.toString('utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
  ok(CF && want >= 0 && /(^|,)k,w,d(,|$)/.test(lines[0]) && !/depth|diameter|feeds/i.test(csv.toString('utf8')) && kept2.configs.rows.length === 3, 'CSV: headers are the parameter names alone, no source words: ' + lines[0]);
  await page.uncheck('[data-config-sources]'); await wait();
  const csv2 = await save(() => page.click('[data-table-export]'));
  ok(csv.equals(csv2), 'byte-equal ticked and unticked');

  console.log('\n== (e) the configuration table of a drawing');
  await tool('drawing'); await settled();
  await page.click('[data-annot-menu] > summary'); await page.click('[data-annot-menu] [data-cmd="dr-table"]'); await wait();
  const toScreen = (x, y) => pc(([x, y]) => { const g = document.querySelector('[data-sheet] svg g').getScreenCTM(); const p = new DOMPoint(x, y).matrixTransform(g); return [p.x, p.y]; }, [x, y]);
  const p0 = await toScreen(60, 250); await page.mouse.click(p0[0], p0[1]);
  await page.selectOption('dialog[open] [data-table-kind]', 'configs');
  for (const n of ['k', 'd']) await page.check(`dialog[open] [data-table-param="${n}"]`);
  await page.click('dialog[open] button[data-key="make"]'); await wait(300); await settled();
  const item = () => pc(() => { const q = window.partcraft.drawing.sheet.items.find((x) => x.kind === 'table'); return { id: q.id, box: q.box }; });
  const svgWords = () => page.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent));
  if (!await page.$('[data-table-sources]')) { const b = (await item()).box, c = await toScreen(b[0] + 1, b[3] - 1); await page.mouse.click(c[0], c[1]); await wait(400); }
  const propsTab = async () => { await page.click('[data-tab="props"]'); await wait(); };
  await propsTab();
  await page.waitForSelector('[data-table-sources] input');
  const picture = () => page.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text, [data-sheet] svg path, [data-sheet] svg line')].map((n) => n.outerHTML).join('\n'));
  const off0 = await picture(), box0 = (await item()).box, w0 = await svgWords();
  ok(!await page.isChecked('[data-table-sources] input') && !w0.some((w) => /Hole1|feeds/.test(w)), 'off to start: no second line');
  await page.check('[data-table-sources] input'); await wait(400); await settled();
  const w1 = (await svgWords()).join(' ');
  ok(/feeds/.test(w1) && /Hole1/.test(w1) && /diameter/.test(w1) && /\+1/.test(w1) && /more/.test(w1) && (await item()).box[1] < box0[1], 'on: a second header line, the table taller');
  await shot('5-drawing-on');
  const pdf = await save(() => tool('dr-pdf'));
  let text = spawnSync('pdftotext', ['-layout', path.join(out, fs.readdirSync(out).find((f) => f.endsWith('.pdf'))), '-'], { encoding: 'utf8' }).stdout || '';
  if (!text) { let at = 0; for (;;) { const a = pdf.indexOf('stream\n', at); if (a < 0) break; const z = pdf.indexOf('\nendstream', a); try { text += zlib.inflateSync(pdf.subarray(a + 7, z)).toString('latin1'); } catch { text += pdf.subarray(a + 7, z).toString('latin1'); } at = z + 10; } }
  ok(['feeds', 'Hole1', 'diameter', '+1', 'more'].every((x) => text.includes(x)), 'the PDF carries the words as text');
  const dxf = (await save(() => tool('dr-dxf'))).toString('latin1');
  ok(['feeds', 'Hole1', 'diameter', 'more'].every((x) => dxf.includes(x)), 'the DXF too');
  if (!await page.$('[data-table-sources]')) { const b = (await item()).box, c = await toScreen(b[0] + 1, b[3] - 1); await page.mouse.click(c[0], c[1]); await wait(400); }
  await propsTab(); await page.uncheck('[data-table-sources] input'); await wait(400); await settled();
  ok(await picture() === off0 && JSON.stringify((await item()).box) === JSON.stringify(box0), 'off again: the sheet is drawn exactly as before');
  await page.check('[data-table-sources] input'); await wait(400); await settled();
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await pc(() => window.partcraft.leaveDrawing());
  await h.open(); await pc(() => document.querySelectorAll('[data-autosave-dialog]').forEach((d) => { d.close?.(); d.remove(); }));
  await pc((t) => window.partcraft.openText(t, 'Sources.partcraft.json'), saved); await built(); await tool('drawing'); await settled();
  ok(/Hole1/.test((await svgWords()).join(' ')), 'saved with the table: reopened with the line');
  await pc(() => window.partcraft.leaveDrawing()); await wait();

  console.log('\n== (c) an imported part with generated names');
  const fx = JSON.parse(fs.readFileSync(path.resolve(HERE, '../partcraft-sw/fixtures/ring-chamfer.cadcraft-sw.json'), 'utf8'));
  fx.equations = [{ lhs: 'D1@Sketch1', rhs: '"D2@Sketch1" * 2', raw: '"D1@Sketch1" = "D2@Sketch1" * 2' }];   // makes the importer name a parameter after the dimension
  await h.open(); await pc(() => document.querySelectorAll('[data-autosave-dialog]').forEach((d) => { d.close?.(); d.remove(); }));
  await pc((t) => { window.partcraft.openText(t, 'ring.cadcraft-sw.json'); }, JSON.stringify(fx));
  await wait(1500);
  for (let i = 0; i < 40; i++) {
    const b = await page.$('dialog[open] button[data-key="discard"], dialog[open] button[data-key="ok"]');
    if (b) await b.click();
    if (await pc(() => window.partcraft.part.params?.vars.some((v) => v.name === 'D2_Sketch1'))) break;
    await wait(500);
  }
  await page.$('dialog[open] button[data-key="ok"]').then((b) => b?.click()); await built();
  const made = await pc(() => window.partcraft.part.params?.vars.map((v) => v.name) || []);
  ok(made.includes('D2_Sketch1'), 'the import named a parameter: ' + made.join(', '));
  for (let i = 0; i < 10; i++) {   // the import's report
    await wait(600);
    const b = await page.$('dialog[open] .btn-plot, dialog[open] button[data-key]');
    if (!b) break;
    await b.click();
  }
  await page.click('#pc-tab-params'); await page.fill('[data-config-new]', 'As imported'); await page.click('[data-config-save]'); await page.waitForSelector('[data-config="As imported"]');
  const tit = await cell('As imported', 'D2_Sketch1').evaluate((n) => n.title || n.getAttribute('data-bs-original-title'));
  await page.check('[data-config-sources]'); await wait();
  const shown = await cell('As imported', 'D2_Sketch1').locator('.pc-cfgsrc').textContent();
  ok(/^Sketch1 D2 \(.+\)/.test(shown), `D2_Sketch1 shows its sketch and dimension: "${shown}" (hover "${tit}")`);
  await shot('6-imported');
  await page.uncheck('[data-config-sources]');

  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
