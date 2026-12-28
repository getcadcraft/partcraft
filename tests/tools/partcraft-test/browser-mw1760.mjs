#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1760.mjs — 0.16 MW.1760 on /lab/partcraft: configuration rows not tried since the last change are marked (real clicks on
 * Check all, Apply, Update, Preview, Variant pack), and the time worked on a part and an assembly (the Settings switch, the two rows in
 * Properties, idle and hidden window, Save and reopen, undo, Clear total). About 7 minutes, nearly all of it waiting.
 *   tools/gpu-remote/run.sh --session mw1760 --lab --timeout 900 -- tools/partcraft-test/browser-mw1760.mjs
 */
import { startHarness, cliArgs } from './browser-harness.mjs';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = cliArgs();
const out = process.argv.includes('--out') ? args.out : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tmp/shots/mw1760');
const h = await startHarness({ state: args.state, out });
const { page, ctx, ok, pc, shot, built } = h;
const wait = (ms = 250) => page.waitForTimeout(ms);
const noDialogs = () => pc(() => document.querySelectorAll('[data-autosave-dialog]').forEach((d) => { d.close(); d.remove(); }));
try {
  await ctx.addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
  await h.open();
  await pc(() => window.partcraft.exactReady());

  console.log('\n== (a) four rows, one of which cannot build');
  // a block: the sketch is anchored for one part, left free for the second (the solver's route must not count either way)
  const make = (anchored) => pc(async (anch) => {
    const { P, S } = window.partcraft, PR = await import('/assets/apps/partcraft/dev/params.js');
    const part = P.newPart(anch ? 'Block' : 'Free block'), sk = S.newSketch();
    const r = S.addRect(sk, [0, 0], [40, 30]);
    if (anch) S.addConstraint(sk, 'coincident', [sk.entities.find((e) => e.id === r.lines[0]).p1, 'O']);
    const w = S.addConstraint(sk, 'distance', [r.lines[0]], 40), d = S.addConstraint(sk, 'distance', [r.lines[1]], 30);
    const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    const ex = P.addFeature(part, 'extrude', { sketch: f.id, op: 'add', end: 'blind', depth: 20 });
    part.params = PR.emptyParams();
    for (const [n, v] of [['width', '40'], ['height', '20'], ['r', '2'], ['deep', '30']]) PR.setVar(part.params, n, v);
    part.params.links = [{ target: `${f.id}.${w.id || w}`, expr: 'width' }, { target: `${f.id}.${d.id || d}`, expr: 'deep' }, { target: `${ex.id}.depth`, expr: 'height' }];
    return { json: P.toJSON(part), ex: ex.id };
  }, anchored);
  const open = async (text, name) => { await pc(([t, n]) => window.partcraft.openText(t, n), [text, name]); await built(); await noDialogs(); };
  const withFillet = async (anchored) => {
    const a = await make(anchored);
    await open(a.json, 'Block.partcraft.json');
    return pc(async (j) => {
      const { P } = window.partcraft, part = JSON.parse(j);
      const e = window.partcraft.regen.edges.find((x) => x.type === 'line' && Math.abs(x.a[1] - x.b[1]) > 9);
      const fl = P.addFeature(part, 'fillet', { edges: [{ faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)) }], r: 2 });
      part.params.links.push({ target: `${fl.id}.r`, expr: 'r' });
      part.configs = { rows: [['One', 40, 20, 2], ['Two', 60, 25, 2], ['Three', 50, 20, 3], ['Bad', 30, 20, 100]].map(([name, width, height, r]) => ({ name, values: { width, height, r } })), active: null };
      return JSON.stringify(part);
    }, a.json);
  };
  const untried = () => pc(() => [...document.querySelectorAll('[data-config-untried]')].map((n) => n.dataset.configUntried).join());
  const noBuild = () => pc(() => [...document.querySelectorAll('[data-config-no-build]')].map((n) => n.dataset.configNoBuild).join());
  const count = () => pc(() => document.querySelector('[data-configs-untried]')?.dataset.configsUntried || '0');
  const settle = async (want, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end && await untried() !== want) await wait(200); await wait(400); return untried(); };
  const setVar = async (name, v) => { const i = page.locator(`[data-var="${name}"] td:nth-child(2) input`); await i.fill(v); await i.press('Enter'); await wait(300); await built(); };
  const checkAll = async () => { await page.click('[data-configs-check-all]'); };
  const apply = async (n) => { await page.click(`[data-config-apply="${n}"]`); await wait(600); await built(); };

  const onlyTime = process.argv.includes('only=time');   // rerun the second half alone
  for (const anchored of onlyTime ? [] : [true, false]) {
    console.log(`\n-- sketch ${anchored ? 'anchored at the origin' : 'free'}`);
    await open(await withFillet(anchored), 'Block.partcraft.json');
    await page.click('#pc-tab-params');
    await page.waitForSelector('[data-config-untried]');
    ok(await untried() === 'One,Two,Three,Bad' && await count() === '4' && await noBuild() === '', 'after opening: all four "not tried", count 4');
    if (anchored) await shot('mw1760-1-opened');
    await checkAll();
    ok(await settle('') === '' && await count() === '0', 'Check all clears them');
    ok(await noBuild() === 'Bad', 'the failing row says "Does not build", not "not tried": ' + await noBuild());
    await apply('Two');
    ok(await settle('') === '' && await noBuild() === 'Bad', 'Apply row 2: no mark; got "' + await untried() + '"');
    await apply('One');
    ok(await settle('') === '' && await noBuild() === 'Bad', 'back to row 1: no mark; got "' + await untried() + '"');
    await setVar('deep', '35');
    ok(await settle('One,Two,Three,Bad') === 'One,Two,Three,Bad' && await noBuild() === '', 'a dimension all rows use marks all: ' + await untried());
    if (anchored) await shot('mw1760-2-changed');
    await checkAll();
    ok(await settle('') === '', 'Check all again');
  }

  if (!onlyTime) {
  console.log('\n-- one row only; Update, Preview, Variant pack, rename');
  await apply('Three'); await setVar('r', '4');
  await page.click('[data-config-update="Three"]'); await wait(800); await built();
  ok(await settle('') === '', 'Update row 3 builds it: no mark; got "' + await untried() + '"');
  await page.evaluate(() => window.partcraft.run('undo')); await wait(600); await built();
  ok(await settle('Three') === 'Three', 'undoing that Update changes row 3 only, and only row 3 is marked: ' + await untried());
  await shot('mw1760-3-row3');
  await page.click('[data-config-preview-btn="Three"]');
  await page.waitForSelector('[data-config-preview="Three"] [data-preview-picture]', { timeout: 30000 });
  ok(await settle('') === '', 'Preview tries the row');
  await page.click('[data-config-preview-btn="Three"]');
  const name = page.locator('[data-config-name="Two"]');
  await name.fill('Second'); await name.press('Enter'); await wait(800);
  ok(await settle('') === '', 'renaming a row does not mark it: ' + await untried());
  await setVar('deep', '30');
  ok((await settle('One,Second,Three,Bad')) === 'One,Second,Three,Bad', 'changed again: all marked');
  await page.click('[data-variant-pack-open]');
  await page.waitForSelector('dialog[open] [data-variant-pack]', { timeout: 30000 });
  for (const f of ['step', 'ifc', 'dwg']) await page.locator(`dialog[open] [data-variant-format="${f}"]`).uncheck();
  const [pack] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('dialog[open] button[data-key="make"]')]);
  await pack.path();
  await page.locator('dialog[open] button[data-key="cancel"]').click({ timeout: 10000 }).catch(() => {});
  ok(await settle('') === '' && await noBuild() === 'Bad', 'Variant pack tries the rows it builds: ' + await untried());

  }

  console.log('\n== (b) time worked, setting off');
  const json = (await make(true)).json;
  await open(json, 'Timed.partcraft.json');
  await page.click('#pc-tab-props');
  await wait(1500);
  ok(await page.locator('[data-work-visit]').count() === 0 && await page.locator('[data-work-total]').count() === 0, 'no time rows');
  const save = async () => {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), pc(() => window.partcraft.run('save'))]);
    const text = fs.readFileSync(await dl.path(), 'utf8'); await wait(500);
    return { text, j: JSON.parse(text) };
  };
  ok((await save()).j.workedSeconds === undefined, 'nothing in the saved file');

  console.log('\n== setting on');
  await page.click('[data-settings-open]');
  await page.click('[data-settings-tab="app"]');
  // the Settings sections show one at a time: the nav entry named like the legend of the fieldset holding the switch
  const legend = await pc(() => document.querySelector('input[name="pcTimeWorked"]').closest('fieldset').querySelector('legend').textContent.trim());
  await page.locator('dialog[data-app-settings] .shell-sec-nav button', { hasText: new RegExp('^' + legend + '$') }).click();
  await page.check('input[name="pcTimeWorked"]');
  await shot('mw1760-4-settings');
  await page.click('dialog[data-app-settings] button[type="submit"].btn-plot'); await wait(500);
  if (process.argv.includes('only=setting')) {   // where the switch sits, and the row marks in the panel, for a look
    await open(await withFillet(true), 'Block.partcraft.json'); await page.click('#pc-tab-params'); await page.waitForSelector('[data-config-untried]');
    await page.locator('[data-configs-untried]').evaluate((n) => n.scrollIntoView({ block: 'start' })); await shot('mw1760-7-marks');
    ok(await count() === '4' && h.problems.length === 0, 'marks shown, no console errors'); await h.finish();
  }
  await page.click('#pc-tab-props');
  await page.waitForSelector('[data-work-visit]');
  const dirty = () => pc(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
  const work = async (s) => { for (let i = 0; i < s; i += 5) { await page.mouse.move(500 + (i % 50), 400); await wait(5000); } };
  const visit = () => page.textContent('[data-work-visit]'), total = () => page.textContent('[data-work-total]');
  const before = await visit();
  await work(75);
  const after = await visit();
  ok(before.trim() === '0 h 0 min' && after.trim() === '0 h 1 min', `This visit rises while working: "${before}" then "${after}"`);
  ok(!(await dirty()), 'waiting does not make the part changed');
  await shot('mw1760-5-rows');
  const s1 = (await save()).j.workedSeconds;
  ok(s1 >= 70 && s1 <= 110, 'Save writes the total: ' + s1 + ' s');

  console.log('\n-- idle two minutes');
  await page.mouse.move(520, 420);
  await wait(165000);
  const s2 = (await save()).j.workedSeconds;
  ok(s2 - s1 >= 110 && s2 - s1 <= 130, `165 s without input add about 120: ${s2 - s1}`);

  console.log('\n-- another tab is shown');
  await pc(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); });
  await work(30);
  const s3 = (await save()).j.workedSeconds;
  ok(s3 - s2 <= 3, 'nothing while the page is hidden: ' + (s3 - s2));
  await pc(() => { delete document.visibilityState; });

  console.log('\n-- save, reopen, undo, clear');
  await pc(() => window.partcraft.commit('Rename', () => { window.partcraft.part.name = 'Renamed'; })); await wait(300);
  await work(10);
  const saved = await save();
  ok(saved.j.workedSeconds > s3, 'later work is added: ' + saved.j.workedSeconds);
  await pc(() => window.partcraft.run('undo')); await wait(800); await built();
  const held = await pc(() => window.partcraft.part.workedSeconds);
  ok(await pc(() => window.partcraft.part.name) !== 'Renamed' && held === saved.j.workedSeconds, 'undo after Save does not lower the total: ' + held);
  await open(saved.text, 'Renamed.partcraft.json');
  await page.click('#pc-tab-props'); await page.waitForSelector('[data-work-total]');
  const want = `0 h ${Math.floor(saved.j.workedSeconds / 60)} min`;
  ok((await total()).trim() === want && (await visit()).trim() === '0 h 0 min', `reopened: Total "${await total()}" (file ${saved.j.workedSeconds} s), This visit 0`);
  await page.click('[data-work-clear]');
  await page.waitForSelector('dialog[open] button[data-key="clear"]');
  await page.click('dialog[open] button[data-key="clear"]'); await wait(800);
  ok((await total()).trim() === '0 h 0 min' && await dirty(), 'Clear total: zero, and the part is changed');
  ok(!((await save()).j.workedSeconds > 15), 'and the saved file is near zero');

  console.log('\n== an assembly');
  const asm = await pc(async () => { const A = await import('/assets/apps/partcraft/dev/assembly.js'); const a = A.newAssembly('Frame'); A.insertPart(a, window.partcraft.part, 'Block'); return A.toJSON(a); });
  await pc(([t]) => window.partcraft.openText(t, 'Frame.partcraft-asm.json'), [asm]); await wait(1500); await noDialogs();
  await page.click('#pc-tab-props');
  await page.waitForSelector('[data-work-visit]', { timeout: 20000 });
  await work(65);
  ok((await visit()).trim() === '0 h 1 min', 'the assembly counts its own time: ' + await visit());
  await shot('mw1760-6-assembly');
  const a1 = await save();
  ok(a1.j.format === 'partcraft-assembly' && a1.j.workedSeconds >= 60 && a1.j.workedSeconds <= 100, 'Save writes it: ' + a1.j.workedSeconds);
  await pc(([t]) => window.partcraft.openText(t, 'Frame.partcraft-asm.json'), [a1.text]); await wait(1500); await noDialogs();
  await page.click('#pc-tab-props'); await page.waitForSelector('[data-work-total]');
  ok((await total()).trim() === '0 h 1 min', 'reopened: ' + await total());

  ok(h.problems.length === 0, 'no console errors: ' + h.problems.slice(0, 5).join(' | '));
} catch (e) { await h.failed(e); }
await h.finish();
