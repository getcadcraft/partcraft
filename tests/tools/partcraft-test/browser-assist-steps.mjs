#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-assist-steps.mjs — 0.16 MW.1166: the steps of the assistant in /lab/partcraft (mesh kernel). The assistant sets a depth three times
 * and adds a restore point; File > Restore points lists three rows; Look at the oldest, Go back to before the middle one (one undo step, Undo);
 * hand edits and the confirm; the two tools; a preview leaves no row; another part empties the list; the file keeps none of it.
 *   PC_EXACT=0 node tools/partcraft-test/browser-assist-steps.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { ok, page, pc, built, shot } = h;

const call = (name, args = {}) => pc(async ([name, args]) => {
  const r = await Promise.race([new Promise((res) => setTimeout(() => res({ error: { message: 'no answer in 40 s: ' + document.querySelector('dialog[open]')?.textContent?.slice(0, 200) } }), 40000)), window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'mw1166', { name: 'Helper <b>bot</b> with a very long name that must be cut off', version: '1' })]);
  if (r.error) return { isError: true, text: r.error.message };
  return { isError: !!r.result.isError, text: r.result.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), data: r.result.structuredContent };
}, [name, args]);
const depth = () => pc(() => window.partcraft.part.features.find((f) => f.type === 'extrude').depth);
const undo = () => pc(() => window.partcraft.undoDepth);
const openWin = async () => { await pc(() => document.querySelector('[data-cmd="restore-points"]').click()); await page.waitForSelector('dialog[data-restore-dialog][open]'); };
const dids = () => page.$$eval('dialog[data-restore-dialog] [data-assist-step-did]', (n) => n.map((x) => x.textContent));
const rowBtn = (i, what) => page.locator('dialog[data-restore-dialog] [data-assist-step]').nth(i).locator('[data-assist-step-' + what + ']');
const steps = () => page.$$eval('dialog[data-restore-dialog] [data-assist-step]', (n) => n.length);
const openBlock = async () => {
  await pc(async () => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Block');
    const sk = S.newSketch(); S.addRect(sk, [0, 0], [60, 40]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth: 5 });
    await window.partcraft.openText(P.toJSON(part), 'Block.partcraft.json');
  });
  await built();
};

try {
  await h.open();
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit'] }));
  await openBlock();

  console.log('\n== 0. before any assistant call');
  await openWin();
  ok(await page.textContent('[data-assist-steps-head]') === 'Steps of the assistant' && (await page.textContent('[data-assist-steps-note]')) === 'No assistant has changed this part.', 'the heading with its empty line');
  await page.click('[data-restore-close]');

  console.log('\n== 1. three param_set and a restore point');
  const name = (await call('params_list')).data;
  const u0 = await undo();
  for (const d of [10, 20, 30]) { const r = await call('param_set', { name: 'Extrude1.depth', value: d }); ok(!r.isError && (await depth()) === d, 'param_set depth ' + d, r.text?.slice(0, 200)); }
  const rp = await call('restore_point_add', { name: 'after three' });
  ok(!rp.isError && (await undo()) === u0 + 4, 'restore_point_add is one undo step', [await undo(), u0, rp.text?.slice(0, 100)]);
  const pv = await call('param_set', { name: 'Extrude1.depth', value: 77, preview: true });
  ok(!pv.isError && pv.data?.applied === false && (await depth()) === 30, 'a preview changes nothing', pv.text?.slice(0, 200));
  await openWin();
  const got = await dids();
  ok(got.length === 3 && got[0].includes('30') && got[2].includes('10') && !got.some((t) => /^Assistant:|restore point/.test(t)), 'three rows, newest first, no prefix, the restore point and the preview not listed', got);
  const when = await page.$$eval('[data-assist-step-when]', (n) => n.map((x) => ({ t: x.textContent, html: x.innerHTML })));
  ok(when.every((w) => /\d{2}:\d{2}/.test(w.t) && w.t.includes('Helper <b>bot</b>') && !w.html.includes('<b>')) && when[0].t.split(' · ').pop().length <= 40, 'each row: time and the assistant\'s name as plain text, cut to 40', when[0]);
  await shot('assist-steps-list');

  console.log('\n== 2. Look on the oldest row');
  const uL = await undo();
  await rowBtn(2, 'look').click();
  await page.waitForSelector('[data-restore-look-leave]');
  await page.waitForTimeout(400);
  const look = await pc(() => { const v = window.partcraft.view, o = v.overlays.get('restore-look'); const g = o && o.children[0].geometry; let top = -1e9, lo = 1e9; if (g) { const p = g.attributes.position.array; for (let i = 1; i < p.length; i += 3) { top = Math.max(top, p[i]); lo = Math.min(lo, p[i]); } } return { hidden: v.partVisible === false, height: top - lo }; });
  ok(look.hidden && Math.abs(look.height - 5) < 1e-6, 'the ghost is the part as it was at the start (5 high)', look);
  ok(/Looking at the part before/.test(await page.textContent('.pc-restore-look')) && /until you go back/.test(await h.statusText()), 'the banner and the status line say so');
  await shot('assist-steps-look');
  await page.click('[data-restore-look-leave]');
  ok(await pc(() => window.partcraft.view.partVisible === true && !window.partcraft.view.overlays.has('restore-look')) && (await undo()) === uL && (await depth()) === 30, 'Leave returns; nothing changed, no undo step');

  console.log('\n== 3. Go back to before the middle row, then Undo');
  await openWin();
  const uB = await undo();
  await rowBtn(1, 'back').click();
  await page.waitForSelector('dialog button[data-key="back"]');
  const q = await page.textContent('dialog:has(button[data-key="back"])');
  ok(!/later change/.test(q), 'no hand edits: the question does not mention any', q);
  await page.click('dialog button[data-key="back"]');
  await page.waitForFunction(() => !document.querySelector('dialog[data-restore-dialog][open]'));
  await built();
  const lab = await pc(() => window.partcraft.hist.undoStack.at(-1).label);
  ok((await depth()) === 10 && (await undo()) === uB + 1 && /^Back to before: .*20/.test(lab), 'depth 10, one undo step "Back to before: …"', [await depth(), lab]);
  await pc(async () => { document.querySelector('[data-cmd="undo"]').click(); await window.partcraft.built(); });
  ok((await depth()) === 30, 'Undo gives depth 30 back', await depth());
  await openWin();
  ok((await steps()) === 3, 'the three rows stay; going back is no row');
  ok(await pc(() => window.partcraft.part.addonData?.restorepoints?.list.length === 1), 'the restore point added by the assistant is kept');
  await page.click('[data-restore-close]');

  console.log('\n== 4. a hand edit between assistant steps');
  await pc(async () => { const { commit } = window.partcraft; commit('Extrude1 depth by hand', () => { window.partcraft.part.features.find((f) => f.type === 'extrude').depth = 44; }); await window.partcraft.built(); });
  await openWin();
  ok((await steps()) === 3 && JSON.stringify(await dids()) === JSON.stringify(got), 'the rows are unchanged');
  await rowBtn(1, 'back').click();
  await page.waitForSelector('dialog button[data-key="back"]');
  const q2 = await page.textContent('dialog:has(button[data-key="back"])');
  ok(/1 later change not made by an assistant/.test(q2), 'the question says one later hand change goes too', q2);
  await page.click('dialog button[data-key="back"]');
  await page.waitForFunction(() => !document.querySelector('dialog[data-restore-dialog][open]'));
  await built();
  ok((await depth()) === 10, 'going back takes the hand edit away', await depth());

  console.log('\n== 5. the tools');
  const list = await call('assistant_steps_list');
  ok(!list.isError && list.data.count === 3 && list.data.dropped === 0 && list.data.steps[0].did.includes('30') && list.data.steps.every((s) => s.id), 'assistant_steps_list: three, newest first, with ids', list.data);
  const uT = await undo();
  const back = await call('assistant_step_back', { id: list.data.steps[2].id });
  await built();
  ok(!back.isError && (await depth()) === 5 && (await undo()) === uT + 1, 'assistant_step_back: the start again, one undo step', [back.text?.slice(0, 200), await depth()]);
  const gone = await call('assistant_step_back', { id: 'nope' });
  ok(gone.isError && /no step "nope"/.test(gone.text), 'an id that is gone is refused in words', gone.text?.slice(0, 200));
  const pv2 = await call('assistant_step_back', { id: list.data.steps[0].id, preview: true });
  ok(!pv2.isError && (await depth()) === 5 && (await call('assistant_steps_list')).data.count === 4, 'a preview of it leaves nothing and adds no row', pv2.text?.slice(0, 150));

  const fileText = () => pc(async () => { await window.partcraft.assistSteps.settled(); return window.partcraft.P.toJSON(window.partcraft.part); });
  const rows = async () => (await call('assistant_steps_list')).data;

  console.log('\n== 6. 60 steps, kept with the file and per tab');
  await openBlock();
  for (let i = 0; i < 60; i++) await call('param_set', { name: 'Extrude1.depth', value: 6 + i });
  ok((await rows()).count === 60, 'all 60 listed');
  const file = await fileText();
  ok(/"assistSteps"/.test(file), 'the list is in the part file (' + file.length + ' characters)');
  await h.open();
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit'] }));
  await pc((t) => window.partcraft.openText(t, 'Block.partcraft.json'), file);
  await built();
  const after = await rows();
  ok(after.count === 60 && after.steps.every((s) => s.from === 'an earlier session'), 'after a reload and reopening the file: 60 listed, from an earlier session', after.count);
  await openWin();
  ok((await steps()) === 60 && (await page.textContent('[data-assist-steps-earlier]')) === 'From an earlier session', 'the window says From an earlier session');
  await shot('assist-steps-earlier');
  await rowBtn(53, 'look').click();   // step 7 (newest first)
  await page.waitForSelector('[data-restore-look-leave]');
  const hi = await pc(() => { const g = window.partcraft.view.overlays.get('restore-look').children[0].geometry; g.computeBoundingBox(); const b = g.boundingBox; return Math.min(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); });
  ok(Math.abs(hi - 11) < 1e-6, 'Look on step 7 shows the part before it (11 high)', hi);
  await page.click('[data-restore-look-leave]');
  const uR = await undo();
  await openWin();
  await rowBtn(30, 'back').click();   // step 30
  await page.click('dialog button[data-key="back"]');
  await page.waitForFunction(() => !document.querySelector('dialog[data-restore-dialog][open]'));
  await built();
  ok((await depth()) === 34 && (await undo()) === uR + 1, 'Go back to step 30: depth 34, one undo step', [await depth(), await undo(), uR]);
  await pc(async () => { document.querySelector('[data-cmd="undo"]').click(); await window.partcraft.built(); });
  ok((await depth()) === 65 && (await rows()).count === 60, 'one Undo gives it back; the list is still 60', await depth());

  await pc(async () => { const { P } = window.partcraft; await window.partcraft.openText(P.toJSON(P.newPart('Second')), 'Second.partcraft.json'); });
  await built();
  ok((await rows()).count === 0, 'a second tab has its own, empty, list');
  await page.locator('[data-ptabs] [role="tab"]').first().click();
  await page.waitForFunction(() => window.partcraft.part.name === 'Block');
  await built();
  ok((await rows()).count === 60, 'back on the first tab the list is there', (await rows()).count);

  console.log('\n== 7. a drawing with the sheet open');
  await openBlock();
  await call('drawing_make', {});
  await built();
  await pc(() => window.partcraft.enterDrawing());
  const n0 = (await rows()).count;
  const views = () => pc(() => document.querySelectorAll('[data-view-id], .pc-sheet svg g[data-view]').length);
  const va = await call('drawing_view_add', { kind: 'standard', std: 'back', at: [210, 140] });
  const desc = (await call('drawing_describe')).data;
  const da = await call('drawing_dimension_add', { view: desc.views[0].id, type: 'model', feature: 'Extrude1', field: 'depth' });
  const dr = await rows();
  ok(!va.isError && !da.isError && dr.count === n0 + 2 && dr.steps[0].of === 'drawing', 'add a view and a dimension: two rows', [va.text?.slice(0, 150), da.text?.slice(0, 150), dr.count, n0]);
  const svg = () => pc(() => Math.max(0, ...[...document.querySelectorAll('svg')].filter((x) => x.getBoundingClientRect().width > 500).map((x) => x.querySelectorAll('*').length)));
  const full = await svg();
  await openWin();
  ok(await page.locator('[data-restore-add]').isHidden(), 'on a sheet the window shows the steps, not restore points');
  await rowBtn(1, 'look').click();
  await page.waitForSelector('[data-restore-sheet-look]');
  await page.waitForTimeout(500);
  const old = await svg();
  console.log('    sheet elements', old, full);
  ok(old < full && /Looking at the sheet before/.test(await page.textContent('[data-restore-sheet-look]')), 'Look: the sheet without them, with its bar', [old, full]);
  await shot('assist-steps-sheet');
  await page.click('[data-restore-look-leave]');
  ok((await svg()) >= full * 0.98 && !(await page.$('[data-restore-sheet-look]')), 'Leave: the sheet as it is again', await svg());
  await openWin();
  await rowBtn(1, 'back').click();
  await page.click('dialog button[data-key="back"]');
  await page.waitForFunction(() => !document.querySelector('dialog[data-restore-dialog][open]'));
  await page.waitForTimeout(800);
  const desc2 = (await call('drawing_describe')).data;
  ok(desc2.views.length === desc.views.length - 1, 'Go back: the added view and dimension are gone', [desc2.views.length, desc.views.length]);
  await pc(() => window.partcraft.leaveDrawing());

  console.log('\n== 8. an assembly: insert, move, joint');
  const asmText = await pc(() => {
    const { P, S, A } = window.partcraft;
    const part = P.newPart('Bar'); const sk = S.newSketch(); S.addRect(sk, [0, 0], [40, 10]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth: 5 });
    const asm = A.newAssembly('Pair');
    A.insertPart(asm, part); A.insertPart(asm, null, { pid: Object.keys(asm.parts)[0], place: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 40, 0, 1] });
    const [g, o] = asm.instances, f = part.features[1].id;
    A.addJoint(asm, 'slider', { inst: g.id, plane: { kind: 'face', feature: f, face: 'end' } }, { inst: o.id, plane: { kind: 'face', feature: f, face: 'start' } });
    return A.toJSON(asm);
  });
  await pc((t) => window.partcraft.openText(t, 'Pair.partcraft-asm.json'), asmText);
  await page.waitForFunction(() => window.partcraft.mode === 'assembly');
  await pc(() => window.partcraft.asmBuilt());
  const insts = () => pc(() => window.partcraft.asm.instances.length);
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit', 'interface'] }));
  await pc(() => window.partcraft.asmSelect('inst', window.partcraft.asm.instances[1].id));
  const names = await pc(() => window.partcraft.asm.instances.map((i) => i.name));
  const c1 = await call('ui_run', { command: 'asm-insert-copy' });
  await pc(() => window.partcraft.asmBuilt());
  const c2 = await call('assembly_move_point', { part: names[1], to: [0, 0, 30] });
  const c3 = await call('assembly_joint_set', { joint: await pc(() => window.partcraft.asm.joints[0].id), value: 12 });
  await pc(() => window.partcraft.asmBuilt());
  const ar = await rows();
  console.log('    ', JSON.stringify([ar, c1.text?.slice(0, 200), c2.text?.slice(0, 200), c3.text?.slice(0, 300), await insts()]));
  ok(ar.count === 3 && ar.steps.every((s) => s.of === 'assembly'), 'three rows in the assembly', [ar.count, c1.text?.slice(0, 120), c2.text?.slice(0, 120), c3.text?.slice(0, 120), await insts()]);
  await openWin();
  for (let i = 0; i < Math.min(3, await steps()); i++) {
    await rowBtn(i, 'look').click();
    await page.waitForSelector('[data-restore-look-leave]');
    ok(await pc(() => window.partcraft.view.overlays.has('restore-look')), 'Look on assembly row ' + (i + 1));
    if (i === 0) await shot('assist-steps-asm-look');
    await page.click('[data-restore-look-leave]');
    await openWin();
  }
  const before = await insts();
  await rowBtn(2, 'back').click();
  await page.click('dialog button[data-key="back"]');
  await page.waitForFunction(() => !document.querySelector('dialog[data-restore-dialog][open]'));
  await pc(() => window.partcraft.asmBuilt());
  ok((await insts()) === before - 1, 'Go back on the insert: the copy is gone', [await insts(), before]);
  await pc(() => document.querySelector('[data-cmd="undo"]').click());
  ok((await insts()) === before, 'and one Undo brings it back', await insts());
  for (const i of [1, 2]) { const l = await rows(); const r = await call('assistant_step_back', { id: l.steps[i].id }); ok(!r.isError, 'assistant_step_back on assembly row ' + (i + 1), r.text?.slice(0, 150)); }

  console.log('\n== 8b. a part edited from the assembly: its steps carry the assembly\'s name');
  await pc(() => window.partcraft.asmSelect('inst', window.partcraft.asm.instances[0].id));
  await page.click('button:has-text("Edit part")');
  await page.waitForFunction(() => window.partcraft.mode === 'model');
  await built();
  const ep = await call('param_set', { name: 'Extrude1.depth', value: 9 });
  const er = await rows();
  ok(!ep.isError && er.count === 1 && er.steps[0].in_assembly === 'Pair', 'one row on the part, with the assembly\'s name', [ep.text?.slice(0, 150), er]);
  await openWin();
  ok(/in Pair/.test(await page.textContent('[data-assist-step-in]')) && await page.locator('[data-restore-add]').isHidden(), 'the window says "in Pair"');
  await page.click('[data-restore-close]');

  console.log('\n== 9. the cap set to 1 MB');
  await openBlock();
  for (let i = 0; i < 4; i++) await call('param_set', { name: 'Extrude1.depth', value: 6 + i });
  await openWin();
  await page.fill('[data-assist-steps-mb]', '1'); await page.press('[data-assist-steps-mb]', 'Tab');
  await page.waitForTimeout(400);
  const set1 = [await pc(() => window.partcraft.assistSteps.maxBytes), await steps(), await pc(() => JSON.parse(localStorage.getItem('partcraft.settings') || '{}').assistStepsMB)];
  ok(set1[0] === 1e6 && set1[2] === 1, 'the field sets the size to 1 MB, and it is kept: ' + JSON.stringify(set1));
  await page.click('[data-restore-close]');
  console.log('    a small cap stands in for 1 MB of steps of a small part');
  await pc(async () => { await window.partcraft.assistSteps.setMax(900); });
  await openWin();
  const said = await page.$eval('[data-assist-steps-dropped]', (x) => x.textContent).catch(() => '');
  ok(/older steps? (is|are) no longer kept/.test(said) && (await steps()) < 4, 'old steps drop and the list says how many', [said, await steps()]);
  await page.click('[data-assist-steps-clear]');
  ok((await steps()) === 0, 'Clear the list empties it');
  await page.click('[data-restore-close]');

  ok(h.problems.filter((p) => !/favicon|Failed to load resource/.test(p)).length === 0, 'no page errors', h.problems.slice(0, 5));
} catch (e) { await h.failed(e); }
await h.finish();
