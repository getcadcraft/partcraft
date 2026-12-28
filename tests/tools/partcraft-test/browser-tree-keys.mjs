#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 240
/**
 * browser-tree-keys.mjs — 0.16 MW.1542 on https://getcadcraft.com/lab/partcraft: Right, Left, Home and End on every list whose rows open
 * (a history folder, the Spots folder, the steps under a body, an assembly with a sub-assembly, the parts list), and renaming in the row
 * (F2, Shift+F2, the row's menu; Esc; an empty name; one Undo; the name box and the saved file).
 *   node tools/partcraft-test/browser-tree-keys.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });   // Exact Solids is turned on as a person has it: the add-on
const { page, ctx, ok, pc, shot } = h;
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const U = pathToFileURL(DEV).href;
const I = await import(U + '/i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + '/lang/en.json', 'utf8')) });
const A = await import(U + '/assembly.js'), P = await import(U + '/part.js'), S = await import(U + '/sketch.js'), V = await import(U + '/vec.js'), SUB = await import(U + '/asm-sub.js');

const settle = async () => { await h.built(); await page.waitForTimeout(350); await h.built(); };
const key = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(120); };
/** What has the focus, as a short word. */
const at = () => pc(() => { const a = document.activeElement; if (!a) return ''; const d = a.dataset; const k = ['folder', 'spotsFolder', 'spotItem', 'family', 'sub', 'rigid', 'inst', 'bomRow', 'bodyTwist', 'stepRow', 'bodyRow', 'id', 'plane', 'joint', 'state'].find((x) => d[x] !== undefined); return (k ? k + ':' + d[k] : a.tagName) + (a.classList.contains('pc-row-rename') ? ' rename=' + a.value : ''); });
const is = async (want, m) => { const got = await at(); ok(got === want, `${m}: ${got}${got === want ? '' : ' (wanted ' + want + ')'}`); };
const focus = async (sel) => { await page.locator(sel).first().focus(); };
const depth = () => pc(() => window.partcraft.undoDepth);
const box = () => page.locator('.pc-row-rename');
const rename = async (name) => { await box().fill(name); await key('Enter'); await settle(); };
const undo = async () => { await page.locator('.pc-tree .pc-node').first().focus(); await page.keyboard.press('Control+z'); await settle(); };
const nameOf = (id) => pc((i) => window.partcraft.part.features.find((f) => f.id === i)?.name, id);

const part = P.newPart('Keys');
const sk = (x) => { const s = S.newSketch(); S.addRect(s, [x, 0], [x + 30, 20]); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s }); };
const s1 = sk(0), e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 10 });
const s2 = sk(100), e2 = P.addFeature(part, 'extrude', { sketch: s2.id, depth: 8, op: 'new' });
const spot = P.addFeature(part, 'point', { name: 'Spot A', mode: 'xyz', p: [5, 5, 10], spot: { on: { kind: 'face', ref: { name: e1.id + '.end', at: [15, 10, 10] } }, tol: 0.01 } });
part.folders = [{ id: 'd1', name: 'Base', first: s1.id, last: e1.id, open: false }];

try {
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); } catch { /* none */ } });
  await h.open(); await settle();
  await page.waitForFunction(() => window.ccExactSolids?.on, null, { timeout: 30000 }).catch(() => {});
  await settle(); await page.waitForTimeout(1500); await settle();
  await pc((t) => window.partcraft.openText(t, 'Keys.partcraft.json'), JSON.stringify(part)); await settle();
  await page.waitForSelector('.pc-tree [data-folder="d1"]', { timeout: 60000 });
  if (await page.getByText('Not now', { exact: true }).isVisible().catch(() => false)) await page.getByText('Not now', { exact: true }).click();

  console.log('\n== (a) a history folder with two steps');
  await focus('.pc-tree [data-folder="d1"]');
  await key('ArrowRight'); await page.waitForTimeout(200); await is('folder:d1', 'Right opens, focus stays');
  ok(await pc(() => window.partcraft.part.folders[0].open === true), 'the folder is open');
  await key('ArrowRight'); await is('id:' + s1.id, 'Right again: the first step inside');
  await key('ArrowDown'); await is('id:' + e1.id, 'Down');
  await key('ArrowDown'); await is('id:' + s2.id, 'Down leaves the folder');
  await key('ArrowUp'); await key('ArrowLeft'); await is('folder:d1', 'Left on a step inside: the folder');
  await key('ArrowLeft'); await page.waitForTimeout(200); await is('folder:d1', 'Left closes it, focus stays');
  ok(await pc(() => window.partcraft.part.folders[0].open === false), 'the folder is closed');
  await key('ArrowLeft'); await is('folder:d1', 'Left on a closed top row: stays');

  console.log('\n== (b) the Spots folder');
  await focus('.pc-tree [data-spots-folder]');
  await key('ArrowLeft'); await page.waitForTimeout(150); await is('spotsFolder:1', 'Left closes Spots');
  ok(await pc(() => document.querySelector('[data-spots-folder]').getAttribute('aria-expanded') === 'false'), 'closed');
  await key('ArrowDown'); ok((await at()) !== 'spotItem:' + spot.id, 'Down does not go into a closed folder: ' + await at());
  await focus('.pc-tree [data-spots-folder]');
  await key('ArrowRight'); await page.waitForTimeout(150); await is('spotsFolder:1', 'Right opens Spots');
  await key('ArrowRight'); await is('spotItem:' + spot.id, 'Right again: the spot');
  await key('ArrowLeft'); await is('spotsFolder:1', 'Left on the spot: the folder');

  console.log('\n== (c) Home and End');
  await key('Home'); await is('plane:front', 'Home: the first row');
  await key('End'); await is('spotItem:' + spot.id, 'End: the last row shown');

  console.log('\n== (d) F2 on a sketch and a spot (no number)');
  let d0 = await depth();
  await focus(`.pc-tree [data-id="${s2.id}"]`); await key('F2');
  await is(`INPUT rename=${s2.name}`, 'F2 on a sketch: a box in the row with the name');
  ok(await pc(() => { const i = document.activeElement; return i.selectionStart === 0 && i.selectionEnd === i.value.length; }), 'the old name is selected');
  await shot('mw1542-1-rename');
  await rename('Outline two');
  ok(await nameOf(s2.id) === 'Outline two' && await depth() === d0 + 1, 'renamed, one undo step');
  await is('id:' + s2.id, 'focus back on the row');
  await undo(); ok(await nameOf(s2.id) === s2.name, 'one Undo: the old name');
  await focus(`.pc-tree [data-spot-item="${spot.id}"]`); await key('F2'); await rename('Top mark');
  ok(await nameOf(spot.id) === 'Top mark', 'F2 on a spot renames it'); await is('spotItem:' + spot.id, 'focus on the spot row');

  console.log('\n== (e) F2 on an Extrude keeps the number; Shift+F2 renames');
  await focus(`.pc-tree [data-id="${e2.id}"]`); await key('F2'); await page.waitForTimeout(300);
  ok(await page.locator('.pc-node-edit:not(.pc-row-rename)').count() === 1 && await page.locator('.pc-node-edit').inputValue() === '8', 'F2: the number box with 8');
  await key('Escape'); await settle();
  await focus(`.pc-tree [data-id="${e2.id}"]`); await key('Shift+F2'); await is(`INPUT rename=${e2.name}`, 'Shift+F2: the name box in the row');
  d0 = await depth(); await rename('Lug block');
  ok(await nameOf(e2.id) === 'Lug block' && await depth() === d0 + 1, 'renamed'); await is('id:' + e2.id, 'focus on the row');
  await page.locator(`.pc-tree [data-id="${e2.id}"]`).click(); await settle();
  ok(await page.locator('#pc-feat-name, [data-props] input[type="text"]').evaluateAll((l) => l.some((x) => x.value === 'Lug block')), "the panel's name box shows it");
  const saved = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return JSON.stringify(window.partcraft.part); });
  ok(saved.includes('"Lug block"'), 'the saved part holds it');
  await undo(); ok(await nameOf(e2.id) === e2.name, 'one Undo: the old name');

  console.log('\n== (f) Esc and an empty name; the shortcuts stay quiet');
  d0 = await depth();
  await focus(`.pc-tree [data-id="${s2.id}"]`); await key('F2'); await page.keyboard.type('lsmf'); await key('Escape'); await settle();
  ok(await nameOf(s2.id) === s2.name && await depth() === d0, 'Esc leaves the name, no undo step'); await is('id:' + s2.id, 'focus on the row');
  await key('F2'); await box().fill('   '); await key('Enter'); await settle();
  ok(await nameOf(s2.id) === s2.name && await depth() === d0 && /cannot be empty/.test(await h.statusText()), 'empty name refused: ' + (await h.statusText()).trim());
  await focus('.pc-tree [data-folder="d1"]'); await key('F2'); await rename('Plate');
  ok(await pc(() => window.partcraft.part.folders[0].name === 'Plate'), 'F2 on a folder renames it as before'); await is('folder:d1', 'focus on the folder');

  console.log('\n== the right-click menu');
  await page.click(`.pc-tree [data-id="${s2.id}"]`, { button: 'right' }); await page.getByRole('menuitem', { name: 'Rename' }).click(); await page.waitForTimeout(400);
  await is(`INPUT rename=${s2.name}`, "a step's menu: Rename opens the box");
  await key('Escape');
  await page.click('.pc-tree [data-folder="d1"]', { button: 'right' }); await page.getByRole('menuitem', { name: 'Rename' }).click(); await page.waitForTimeout(400);
  await is('INPUT rename=Plate', "a folder's menu: Rename opens the box");
  await key('Escape'); await settle();

  console.log('\n== (d) a body row, and the steps under a body');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const bodies = await pc(() => (window.partcraft.regen.bodies || []).map((b) => b.id));
  ok(bodies.length === 2, 'two bodies: ' + bodies);
  const li = `[data-body-row="${bodies[0]}"]`;
  await page.waitForSelector(li, { timeout: 8000 });
  const nameBox = () => page.locator(`[data-body-name="${bodies[0]}"]`).first();
  const old = await nameBox().inputValue();
  d0 = await depth(); await focus(li); await key('F2'); await is(`INPUT rename=${old}`, 'F2 on a body row');
  await rename('Main block');
  ok(await nameBox().inputValue() === 'Main block' && await depth() === d0 + 1, 'the row shows it, one undo step');
  await is('bodyRow:' + bodies[0], 'focus on the body row');
  ok((await pc(() => JSON.stringify(window.partcraft.part))).includes('Main block'), 'the saved part holds it');
  await undo(); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await nameBox().inputValue() === old, 'one Undo: ' + old);
  const sw = page.locator('[data-body-steps-switch]').first();
  if (await sw.count()) {
    if (!await sw.isChecked()) await sw.check();
    await page.waitForTimeout(300);
    const tw = `[data-body-twist="${bodies[0]}"]`;
    await focus(tw); await key('ArrowRight'); await page.waitForTimeout(200); await is('bodyTwist:' + bodies[0], 'Right opens the steps under the body');
    await key('ArrowRight'); const first = await at(); ok(first.startsWith('stepRow:'), 'Right again: the first step: ' + first);
    await key('ArrowLeft'); await is('bodyTwist:' + bodies[0], 'Left on a step: the body');
    await key('End'); ok((await at()).startsWith('stepRow:') || (await at()).startsWith('bodyTwist:'), 'End: ' + await at());
    await key('Home'); await is('bodyTwist:' + bodies[0], 'Home: the first row');
    await key('ArrowRight'); const sid = (await at()).split(':')[1]; await key('F2'); await is(`INPUT rename=${await nameOf(sid)}`, 'F2 on a sketch under the body');
    await rename('Base outline'); ok(await nameOf(sid) === 'Base outline', 'renamed from the list under the body');
    await is('stepRow:' + sid, 'focus on that row');
    await key('ArrowLeft'); await key('ArrowLeft'); await page.waitForTimeout(200);
    ok(await pc((s) => document.querySelector(s)?.getAttribute('aria-expanded') === 'false', tw), 'Left closes the body');
    await sw.uncheck();
  } else ok(false, 'the steps-under-a-body switch is offered');

  console.log('\n== an assembly with a sub-assembly');
  const cube = (name) => { const p = P.newPart(name); const s = S.newSketch(); S.addRect(s, [0, 0], [10, 10]); const f = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }); P.addFeature(p, 'extrude', { sketch: f.id, depth: 5 }); return p; };
  const put = (asm, n, x) => { const i = A.insertPart(asm, cube(n)); i.name = n; i.place = V.translation([x, 0, 0]); asm.parts[i.part].name = n; return i; };
  const inner = A.newAssembly('Gearbox'); put(inner, 'Case', 0); put(inner, 'Shaft', 20);
  const asm = A.newAssembly('Machine'); const base = put(asm, 'Base', 0); put(asm, 'Lid', 40);
  SUB.insertSub(asm, A.readAssembly(A.toJSON(inner)), { at: V.translation([0, 60, 0]) });
  await pc((t) => window.partcraft.openText(t, 'Machine.partcraft-asm.json'), A.toJSON(asm));
  const wait = async () => { await pc(() => window.partcraft.asmBuilt()); await page.waitForTimeout(350); };
  await wait();
  if (await page.getByText('Don’t save', { exact: true }).isVisible().catch(() => false)) await page.getByText('Don’t save', { exact: true }).click();
  const sub = await pc(() => window.partcraft.asm.subs[0].id), members = await pc(() => window.partcraft.asm.instances.filter((i) => i.sub).map((i) => i.id));
  const subRow = `.pc-tree [data-sub="${sub}"]`;
  const opened = () => pc((s) => document.querySelector(s).getAttribute('aria-expanded') ?? document.querySelector(s).parentElement.querySelector('[data-twist]').getAttribute('aria-expanded'), subRow);
  await focus(subRow);
  if (await opened() === 'true') await key('ArrowLeft');
  ok(await opened() === 'false', 'the sub-assembly is closed'); await is('sub:' + sub, 'focus on it');
  await key('ArrowRight'); ok(await opened() === 'true', 'Right opens'); await is('sub:' + sub, 'focus stays');
  await key('ArrowRight'); await is('inst:' + members[0], 'Right again: the first part inside');
  await key('ArrowLeft'); await is('sub:' + sub, 'Left on a part inside: the sub-assembly');
  await key('ArrowLeft'); ok(await opened() === 'false', 'Left closes'); await is('sub:' + sub, 'focus stays');
  await key('Home'); await is('inst:' + base.id, 'Home: the first row');
  await key('End'); ok((await at()) !== 'inst:' + base.id, 'End: ' + await at());

  console.log('\n== (g) F2 on a part, a sub-assembly, a rigid group');
  await focus(`.pc-tree [data-inst="${base.id}"]`); await key('F2'); await is('INPUT rename=Base', 'F2 on a part');
  const inst = () => pc((i) => window.partcraft.asm.instances.find((x) => x.id === i).name, base.id);
  await box().fill('Bed'); await key('Enter'); await wait();
  ok(await inst() === 'Bed', 'renamed'); await is('inst:' + base.id, 'focus on the row');
  await page.locator(`.pc-tree [data-inst="${base.id}"]`).click(); await wait();
  ok(await page.locator('#pc-inst-name').inputValue() === 'Bed', "the panel's name box shows it");
  await page.locator(`.pc-tree [data-inst="${base.id}"]`).focus(); await page.keyboard.press('Control+z'); await wait();
  ok(await inst() === 'Base', 'one Undo: Base');
  await focus(subRow); await key('F2'); await box().fill('Drive'); await key('Enter'); await wait();
  ok(await pc(() => window.partcraft.asm.subs[0].name === 'Drive'), 'F2 renames a sub-assembly'); await is('sub:' + sub, 'focus on it');
  await page.click(`.pc-tree [data-inst="${base.id}"]`, { button: 'right' }); await page.getByRole('menuitem', { name: 'Rename' }).click(); await page.waitForTimeout(400);
  await is('INPUT rename=Base', "a part's menu: Rename"); await key('Escape'); await wait();
  await page.click(subRow, { button: 'right' }); await page.getByRole('menuitem', { name: 'Rename' }).click(); await page.waitForTimeout(400);
  await is('INPUT rename=Drive', "a sub-assembly's menu: Rename"); await key('Escape'); await wait();
  const rigid = await pc(async () => {
    const G = await import('/assets/apps/partcraft/dev/asm-groups.js'), w = window.partcraft;
    const ids = w.asm.instances.filter((i) => !i.sub).map((i) => i.id);
    w.commitAsm?.('group', () => {});
    return ids;
  });
  await page.click(`.pc-tree [data-inst="${rigid[0]}"]`, { button: 'right' }); await page.getByRole('menuitem', { name: /Rigid group|rigid/i }).first().click(); await wait();
  await page.locator(`[data-group-part="${rigid[1]}"]`).check(); await page.getByRole('button', { name: /Make .*group|Group 2/i }).first().click(); await wait();
  const g = await pc(() => window.partcraft.asm.groups?.[0]?.id);
  if (g) {
    await focus(`.pc-tree [data-rigid="${g}"]`); await key('F2'); await box().fill('Frame set'); await key('Enter'); await wait();
    ok(await pc(() => window.partcraft.asm.groups[0].name === 'Frame set'), 'F2 renames a rigid group'); await is('rigid:' + g, 'focus on it');
  } else ok(false, 'a rigid group was made');

  console.log('\n== (b) the parts list as a tree');
  await page.keyboard.press('Escape'); await wait();
  await page.selectOption('[data-bom-view] select, select[data-bom-view]', 'tree'); await page.waitForTimeout(500);
  const rows = await page.$$eval('[data-bom-tree-view] button.pc-node', (b) => b.map((x) => [x.dataset.bomRow, x.getAttribute('aria-expanded')]));
  const top = rows.find((r) => r[1] !== null);
  ok(!!top, 'a parts-list row with rows inside says aria-expanded: ' + JSON.stringify(rows));
  const row = `[data-bom-tree-view] button[data-bom-row="${top[0]}"]`;
  const bomOpen = () => pc((s) => document.querySelector(s).getAttribute('aria-expanded'), row);
  await focus(row);
  await key('ArrowLeft'); ok(await bomOpen() === 'false', 'Left closes'); await is('bomRow:' + top[0], 'focus stays');
  await key('ArrowRight'); ok(await bomOpen() === 'true', 'Right opens'); await is('bomRow:' + top[0], 'focus stays');
  await key('ArrowRight'); const inside = await at(); ok(inside.startsWith('bomRow:') && inside !== 'bomRow:' + top[0], 'Right again: the first row inside: ' + inside);
  await key('ArrowLeft'); await is('bomRow:' + top[0], 'Left on a row inside: the row that holds it');
  await key('Home'); await is('bomRow:' + rows[0][0], 'Home');
  await key('End'); ok((await at()).startsWith('bomRow:'), 'End: ' + await at());
  await shot('mw1542-2-bom');
  ok(h.problems.length === 0, 'no console errors ' + JSON.stringify(h.problems.slice(0, 4)));
} catch (e) { await h.failed(e); }
await h.finish();
