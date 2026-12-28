#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 280
/**
 * browser-asm-generated.mjs — MW.1669 on https://getcadcraft.com/lab/partcraft: Insert > Generated sub-assembly > Wardrobe, the preview
 * following a value, the parts and joints, dragging a door and a drawer, a hand-made joint that stays through Edit values, the question
 * after a hand edit, a script error, save and reopen, Undo, Break link, the Code view.
 *   node tools/partcraft-test/browser-asm-generated.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
const { state, out } = cliArgs();
const PART = process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : '1';   // four parts: each stays inside one 300 s run
const KEPT = new URL('../../tmp/mw1669-room.json', import.meta.url);
const h = await startHarness({ state, out, exact: false, width: 1280, height: 760 });
const { page, ctx, pc, shot } = h;
const t0 = Date.now();
const ok = (c, m) => h.ok(c, m + '  [' + Math.round((Date.now() - t0) / 1000) + ' s]');
page.setDefaultTimeout(150000);
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const U = pathToFileURL(DEV).href;
const I = await import(U + '/i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + '/lang/en.json', 'utf8')) });
const A = await import(U + '/assembly.js'), P = await import(U + '/part.js'), S = await import(U + '/sketch.js'), V = await import(U + '/vec.js');
const post = P.newPart('Post'); { const sk = S.newSketch(); S.addRect(sk, [0, 0], [60, 60]); const s = P.addFeature(post, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); P.addFeature(post, 'extrude', { sketch: s.id, depth: 60 }); }
const start = A.newAssembly('Room'); const pi = A.insertPart(start, post); pi.place = V.translation([-1400, 0, 0]);

const wait = async () => { await pc(() => window.partcraft.asmBuilt()); await page.waitForTimeout(250); };
const dlg = page.locator('[data-gen-dialog]');
const idle = async () => { await page.waitForTimeout(900); await page.waitForFunction(() => { const b = document.querySelector('[data-gen-busy]'); return b && b.hidden && document.querySelector('[data-gen-note]').textContent; }, null, { timeout: 150000 }); await wait(); };
const count = () => pc(() => window.partcraft.asm.instances.length);
const names = () => pc(() => window.partcraft.asm.instances.map((i) => i.name));
const inst = (re) => pc((re) => window.partcraft.asm.instances.find((i) => new RegExp(re).test(i.name))?.id, re);
const worldOf = (id) => pc((id) => [...window.partcraft.asmPlace.world.get(id)], id);
const SCREEN = (p) => { const v = window.partcraft.view; v.camera.updateMatrixWorld(true); const V3 = v.camera.position.constructor; const q = new V3(p[0], p[1], p[2]).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; };
async function drag(from, to) {
  await page.mouse.move(from[0], from[1]); await page.mouse.down();
  for (let k = 1; k <= 20; k++) await page.mouse.move(from[0] + (to[0] - from[0]) * k / 20, from[1] + (to[1] - from[1]) * k / 20);
  await page.mouse.up(); await wait();
}
const jointOf = (name) => pc((n) => { const j = window.partcraft.asm.joints.find((x) => x.name.endsWith(n)); return j && { angle: j.angle, offset: j.offset, limits: j.limits }; }, name);
const groupRow = () => page.locator('.pc-tree [data-sub]').first();
const panel = async () => { await groupRow().click(); await page.waitForTimeout(300); };
const setValue = async (key, v) => { await page.fill(`[data-gen-value="${key}"]`, String(v)); };
const notNow = async () => { if (await page.getByText('Not now', { exact: true }).isVisible().catch(() => false)) await page.getByText('Not now', { exact: true }).click(); };
try {
  await ctx.addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
  await h.open();
  if (PART === '1') {
  await pc((t) => window.partcraft.openText(t, 'Room.partcraft-asm.json'), A.toJSON(start));
  await wait(); await notNow();

  console.log('\n== insert');
  await h.tool('asm-insert-gen');
  await dlg.waitFor();
  const sources = await page.$$eval('[data-gen-source] option', (o) => o.map((x) => x.textContent));
  ok(sources.join('|').startsWith('Wardrobe|Shelf unit|Frame with a hinged lid'), 'the dialog lists the shipped examples: ' + sources.join(', '));
  await idle();
  const keys = await page.$$eval('[data-gen-value]', (e) => e.map((x) => x.dataset.genValue));
  ok(keys.join() === 'width,height,depth,doors,drawers,shelves,thickness', 'the form has the declared values: ' + keys);
  const n3 = await count();
  ok(n3 > 10, 'the preview is in the view: ' + n3 + ' placed parts');
  await setValue('drawers', 4); await idle();
  ok(await count() === n3 + 1, 'drawers 3 → 4: the preview follows (' + await count() + ')');
  await shot('mw1669-1-preview');
  await page.click('[data-gen-cancel]'); await wait();
  ok(await count() === 1 && !(await pc(() => window.partcraft.asm.subs)), 'Cancel leaves nothing');

  await h.tool('asm-insert-gen'); await dlg.waitFor(); await idle();
  await setValue('drawers', 4); await idle();
  await page.click('[data-gen-ok]'); await dlg.waitFor({ state: 'detached' }); await wait();
  const all = await names();
  ok(await groupRow().count() === 1 && (await groupRow().textContent()).includes('Wardrobe<1>') && (await groupRow().textContent()).includes('script'), 'one sub-assembly in the tree, with the script mark');
  ok(all.filter((n) => /Drawer</.test(n)).length === 4 && all.filter((n) => /Door</.test(n)).length === 2, 'its parts: 4 drawers, 2 doors');
  const probs = await pc(() => window.partcraft.asmPlace.problems.filter((x) => !x.free).map((x) => x.message));
  ok(!probs.length, 'no joint problems: ' + probs.join('; '));
  await shot('mw1669-2-inserted');

  console.log('\n== drag a door and a drawer');
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(500);
  const dragPart = async (re, local, towards, joint, key) => {
    const id = await inst(re);
    const w = await worldOf(id);
    const p = [0, 1, 2].map((k) => w[k] * local[0] + w[4 + k] * local[1] + w[8 + k] * local[2] + w[12 + k]);
    const at = await pc(SCREEN, p);
    await page.mouse.click(at[0], at[1]); await page.waitForTimeout(400);   // a jointed part is dragged once it is selected
    const sel = await pc(() => window.partcraft.asmSel);
    console.log('    (clicked ' + re + ' at ' + at.map(Math.round) + ', selected ' + JSON.stringify(sel) + ', wanted ' + id + ')');
    const q = p.map((v, k) => v + towards[k]);
    await drag(await pc(SCREEN, p), await pc(SCREEN, q));
    return (await jointOf(joint))[key];
  };
  // door-1 hinges on its left: pull the free edge far forward and round
  let a = await dragPart('/ Door<1>$', [440, 900, 18], [-600, 0, 700], 'hinge-1', 'angle');
  ok(a > 20 && a <= 110 + 1e-9, 'door 1 swung open by dragging, within its limit: ' + a?.toFixed(2) + '°');
  a = await dragPart('/ Door<1>$', [440, 900, 18], [-1500, 0, -200], 'hinge-1', 'angle');
  ok(a <= 110 + 1e-9, 'dragged further it stops at 110°: ' + a?.toFixed(2));
  const off = await dragPart('/ Drawer<2>$', [480, 90, 558], [0, 0, 350], 'slide-2', 'offset');
  ok(off > 50 && off <= 480 + 1e-9, 'drawer 2 slid out by dragging: ' + off?.toFixed(1) + ' mm');
  await shot('mw1669-3-open');

  fs.writeFileSync(KEPT, await pc(() => window.partcraft.asmText()));
  } else if (PART === '2') {
  await pc((t) => window.partcraft.openText(t, 'Room.partcraft-asm.json'), fs.readFileSync(KEPT, 'utf8'));
  await wait(); await notNow();
  console.log('\n== a joint made by hand stays through Edit values');
  const hand = await pc(async () => {
    const A = await import('/assets/apps/partcraft/dev/assembly.js'), w = window.partcraft, asm = w.asm;
    const side = asm.instances.find((i) => /\/ Side<1>$/.test(i.name)), post = asm.instances.find((i) => /^Post/.test(i.name));
    const end = (inst, o, n) => ({ inst, plane: { kind: 'fixed', o, n, x: [0, 0, 1] }, at: [...o] });
    const j = A.addJoint(asm, 'rigid', end(side.id, [0, 100, 300], [-1, 0, 0]), end(post.id, [60, 30, 30], [1, 0, 0]));
    return { id: j.id, side: side.id };
  });
  await panel();
  ok(await page.locator('[data-gen-edit]').count() === 1 && await page.locator('[data-gen-break]').count() === 1, 'the group panel offers Edit values, Edit script, Break link');
  await page.click('[data-gen-edit]'); await dlg.waitFor(); await idle();
  await setValue('width', 1200); await setValue('drawers', 2); await idle();
  ok(await page.locator('[data-gen-lost]').isHidden(), 'nothing lost is warned about: the joint to the side stays');
  await page.click('[data-gen-ok]'); await dlg.waitFor({ state: 'detached' }); await wait();
  const after = await pc((h) => ({ joint: !!window.partcraft.asm.joints.find((j) => j.id === h.id), side: !!window.partcraft.asm.instances.find((i) => i.id === h.side), drawers: window.partcraft.asm.instances.filter((i) => /Drawer</.test(i.name)).length, values: window.partcraft.asm.subs[0].gen.values }), hand);
  ok(after.joint && after.side && after.drawers === 2 && after.values.width === 1200, 'rebuilt: 2 drawers, width 1200, the hand-made joint and the side kept');
  const bom = await pc(async () => { const B = await import('/assets/apps/partcraft/dev/bom.js'); return B.bomRows(window.partcraft.asm, window.partcraft.asmBuilds).map((r) => r.name + '×' + r.qty).join(', '); });
  ok(/Side×2/.test(bom) && /Drawer×2/.test(bom) && /Door×2/.test(bom), 'the parts list counts the boards: ' + bom);

  console.log('\n== undo');
  await page.keyboard.press('Control+z'); await wait();
  ok((await names()).filter((n) => /Drawer</.test(n)).length === 4 && (await pc(() => window.partcraft.asm.subs[0].gen.values.width)) === 1000, 'one Undo brings the old wardrobe back');
  await page.keyboard.press('Control+y'); await wait();
  ok((await names()).filter((n) => /Drawer</.test(n)).length === 2, 'Redo');

  fs.writeFileSync(KEPT, await pc(() => window.partcraft.asmText()));
  } else if (PART === '3') {
  await pc((t) => window.partcraft.openText(t, 'Room.partcraft-asm.json'), fs.readFileSync(KEPT, 'utf8'));
  await wait(); await notNow();
  console.log('\n== a board moved by hand');
  await pc(() => { const g = window.partcraft.asm.subs[0]; const id = Object.keys(g.ties).find((k) => /Shelf/.test(window.partcraft.asm.instances.find((i) => i.id === k).name)); g.ties[id][13] += 40; });
  await panel(); await page.click('[data-gen-edit]'); await page.waitForTimeout(500);
  ok(/changed by hand/i.test(await page.locator('dialog[open]').first().textContent()), 'Edit values asks first');
  await page.click('dialog[open] button[data-key="cancel"]'); await page.waitForTimeout(300);

  console.log('\n== a script with an error');
  await page.click('[data-gen-script-edit]'); await page.waitForTimeout(500);
  await page.click('dialog[open] button[data-key="again"]'); await dlg.waitFor(); await idle();
  const text = await page.inputValue('[data-gen-script]');
  await page.fill('[data-gen-script]', text.replace("asm_part('back', 'Back');", "asm_part('back', 'Back'); nonsense_call(1);"));
  await page.click('[data-gen-apply]'); await idle();
  const note = await page.textContent('[data-gen-note]');
  ok(/Line \d+/.test(note) && /nonsense_call/.test(note), 'the line is named: ' + note);
  await page.click('[data-gen-ok]'); await page.waitForTimeout(2500);
  ok(await dlg.count() === 1, 'OK does not take a failing script');
  await shot('mw1669-4-error');
  await page.click('[data-gen-cancel]'); await wait();
  ok((await names()).filter((n) => /Drawer</.test(n)).length === 2 && !/nonsense/.test(await pc(() => window.partcraft.asm.subs[0].gen.text)), 'the wardrobe stays');

  console.log('\n== save and reopen');
  const json = await pc(() => window.partcraft.asmText());
  ok(/"version": 43/.test(json) && /"gen"/.test(json), 'the file holds the recipe (version 43)');
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'Room.partcraft-asm.json'), json);
  await wait(); await notNow();
  await panel(); await page.click('[data-gen-edit]'); await page.waitForTimeout(500);
  if (await page.locator('dialog[open] button[data-key="again"]').count()) await page.click('dialog[open] button[data-key="again"]');
  await dlg.waitFor(); await idle();
  ok(await page.inputValue('[data-gen-value="width"]') === '1200', 'reopened: Edit values still works and shows the values');
  await setValue('drawers', 1); await idle(); await page.click('[data-gen-ok]'); await dlg.waitFor({ state: 'detached' }); await wait();
  ok((await names()).filter((n) => /Drawer</.test(n)).length === 1, 'and builds again');

  console.log('\n== tree menu, Code view, Break link');
  await groupRow().click({ button: 'right' }); await page.waitForTimeout(400);
  ok(await page.getByText('Edit script', { exact: true }).count() > 0 && await page.getByText('Break link', { exact: true }).count() > 0, 'the tree menu offers the three commands');
  await page.keyboard.press('Escape');
  await panel(); await page.click('[data-gen-break]'); await wait();
  ok(!(await pc(() => window.partcraft.asm.subs[0].gen)) && (await groupRow().textContent()).includes('Wardrobe') && !/script/.test(await groupRow().textContent()), 'Break link: an ordinary sub-assembly');

  console.log('\n== the other examples');
  for (const id of ['shelf-unit', 'hinged-lid-frame']) {
    const before = await count();
    await h.tool('asm-insert-gen'); await dlg.waitFor(); await idle();
    await page.selectOption('[data-gen-source]', id); await idle();
    await page.click('[data-gen-ok]'); await dlg.waitFor({ state: 'detached' }); await wait();
    ok(await count() > before + 4, id + ' inserted: ' + (await count() - before) + ' parts');
  }
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(500);
  await shot('mw1669-5-three');
  }
  if (PART === '3') {
    console.log('\n== the assistant tools in the window');
    await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit'] }));
    const call = (name, args) => pc(async ([name, args]) => (await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'mw1669', { name: 'Helper', version: '1' })).result, [name, args]);
    const before = await count();
    const made = await call('assembly_generate', { script: 'shelf-unit', values: { shelves: 2 } });
    ok(!made.isError && await count() === before + 6, 'assembly_generate puts a shelf unit in: ' + JSON.stringify(made.content?.[0]?.text).slice(0, 160));
    const name = await pc(() => window.partcraft.asm.subs.at(-1).name);
    const set = await call('assembly_generated_set', { sub: name, values: { shelves: 5 } });
    ok(!set.isError && await count() === before + 9, 'assembly_generated_set changes its values');
  }
  if (PART === '4') {
    console.log('\n== a TypeScript script file with part calls');
    await pc((t) => window.partcraft.openText(t, 'Room.partcraft-asm.json'), A.toJSON(start));
    await wait(); await notNow();
    fs.writeFileSync(new URL('../../tmp/mw1669-plates.ts', import.meta.url), "// input n = 2 in 1..4\nfor (let i = 0; i < n; i++) { const k = 'plate-' + i; asm_part(k, 'Plate'); const s = part.sketch('front'); s.rect(0, 0, 100, 60); part.extrude(s, 8); asm_place(k, [0, 0, i * 30]); }\n");
    await h.tool('asm-insert-gen'); await dlg.waitFor(); await idle();
    await page.setInputFiles('[data-gen-file]', path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tmp/mw1669-plates.ts'));
    await idle();
    await setValue('n', 3); await idle();
    ok(await count() === 4, 'the TypeScript file previews three plates: ' + await count() + ' · ' + await page.textContent('[data-gen-note]'));
    await page.click('[data-gen-ok]'); await dlg.waitFor({ state: 'detached' }); await wait();
    ok(await pc(() => window.partcraft.asm.parts[window.partcraft.asm.instances[1].part].part.features.map((f) => f.type).join()) === 'sketch,extrude', 'each plate has its sketch and extrude as history');
    console.log('\n== Code view');
    await page.click('.pc-tools [data-cmd="code-view"]'); await wait();
    const PANEL = '[data-asm-code-panel]';
    await page.waitForSelector(PANEL + ' textarea');
    await page.waitForTimeout(1500);
    const note = await page.textContent(PANEL + ' [data-code-note]');
    ok(/built by a script/.test(note), 'the Code view says the generated block cannot be edited: ' + note);
    const text = await page.inputValue(PANEL + ' textarea');
    ok(/^sub /m.test(text) && /end sub/.test(text), 'it is one block');
    const places = await pc(() => JSON.stringify(window.partcraft.asm.instances.map((i) => i.place)));
    const lines = text.split('\n'), k = lines.findIndex((l) => /^\s+(part|sketch|plate)/i.test(l) || /Plate/.test(l));
    lines.splice(k, 1);
    await page.fill(PANEL + ' textarea', lines.join('\n'));
    await page.press(PANEL + ' textarea', 'Control+Enter'); await page.waitForTimeout(2500);
    ok(await count() === 4 && places === await pc(() => JSON.stringify(window.partcraft.asm.instances.map((i) => i.place))), 'taking a part line out of the block is refused: ' + await page.textContent(PANEL + ' [data-code-note]'));
  }
  const errs = h.problems.filter((p) => !/favicon/.test(p));
  ok(!errs.length, 'no console errors: ' + errs.slice(0, 3).join(' | '));
} catch (e) { await h.failed(e); }
await h.finish();
