#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-part-talk-asm.mjs — 0.16 MW.1448: the conversations kept with the parts of an assembly, in /lab/partcraft (mesh kernel).
 * The assistant's calls go as MCP messages through the window's own assistant channel.
 *   PC_EXACT=0 node tools/partcraft-test/browser-part-talk-asm.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';
import { readFileSync } from 'node:fs';   // MW.1502

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { ok, page, pc, built, shot } = h;

const call = (name, args = {}) => pc(async ([name, args]) => {
  const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'mw1448', { name: 'Helper', version: '1' });
  if (r.error) return { isError: true, text: r.error.message };
  return { isError: !!r.result.isError, text: r.result.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), data: r.result.structuredContent };
}, [name, args]);
const allow = () => pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit', 'interface'] }));
const cmd = (c) => pc((c) => document.querySelector('[data-cmd="' + c + '"]').click(), c);
const groups = () => page.$$eval('[data-talk] [data-talk-group]', (a) => a.map((g) => g.dataset.talkGroup));

/** A box part with the tick as given; with a turn when `asked`, handed in through the assistant's tool. → the part's JSON */
async function makePart(name, keep, asked) {
  await pc(async ([name]) => {
    const { P, S } = window.partcraft;
    const part = P.newPart(name);
    const sk = S.newSketch(); S.addRect(sk, [0, 0], [40, 30]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth: 5 });
    await window.partcraft.openText(P.toJSON(part), name + '.partcraft.json');
  }, [name]);
  await built();
  if (keep) {
    await pc(() => { window.partcraft.part.talk = { keep: true, turns: [] }; });
    const e = await call('feature_edit', { feature: 'Extrude1', inputs: { depth: 8 } });
    ok(!e.isError, name + ': a step ' + e.text.slice(0, 150));
    const r = await call('conversation_keep', { asked, answered: 'Done for ' + name + '.' });
    ok(!r.isError && r.data.steps_under_it === 1, name + ': a turn with its step ' + r.text.slice(0, 150));
  }
  return pc(() => window.partcraft.P.toJSON(window.partcraft.part));
}

try {
  await h.open();
  await allow();
  const bracket = await makePart('Bracket', true, '8 mm hole because of the M8 bolt');
  const plate = await makePart('Plate', true, 'make the plate thicker');
  const spacer = await makePart('Spacer', false);

  console.log('\n== 4. a part alone');
  await pc((t) => window.partcraft.openText(t, 'Bracket.partcraft.json'), bracket);
  await built();
  let r = await call('conversation_find', { find: 'M8' });
  ok(!r.isError && r.data.searched === 'part' && r.data.found === 1 && /M8 bolt/.test(r.data.hits[0].asked), 'conversation_find searches the part ' + r.text.slice(0, 200));

  console.log('\n== 1. the assembly: the bracket twice (one in a sub-assembly inside another)');
  const asmJson = await pc(([b, p, s]) => {
    const { P, A } = window.partcraft;
    const asm = A.newAssembly('Talk asm');
    const at = (x) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1];
    const a = A.insertPart(asm, P.readPart(JSON.parse(b)));
    A.insertPart(asm, null, { pid: a.part, place: at(60) });
    A.insertPart(asm, P.readPart(JSON.parse(p)), { place: at(120) });
    A.insertPart(asm, P.readPart(JSON.parse(s)), { place: at(180) });
    return A.toJSON(asm);
  }, [bracket, plate, spacer]);
  await pc((t) => window.partcraft.openText(t, 'TalkAsm.partcraft-asm.json'), asmJson);
  await pc(() => window.partcraft.asmBuilt()); await page.waitForTimeout(500);
  ok((await pc(() => window.partcraft.mode)) === 'assembly', 'the assembly is open');
  await pc(() => window.partcraft.view.fit());

  console.log('\n== 2. conversation_find');
  const before = await pc(() => JSON.stringify(window.partcraft.asm));
  r = await call('conversation_find', { find: 'M8' });
  const hit = r.data?.hits?.[0];
  ok(!r.isError && r.data.found === 1 && hit.part === 'Bracket' && hit.placed_times === 2 && /M8 bolt/.test(hit.asked) && hit.steps.length === 1, 'one hit, the bracket, placed twice, with its step ' + r.text.slice(0, 400));
  r = await call('conversation_find', { find: 'zebra' });
  ok(!r.isError && r.data.hits.length === 0 && r.data.parts.total === 3 && r.data.parts.keep_a_conversation === 2 && r.data.parts.keep_none === 1, 'no hits, 3 parts and 2 keep one ' + r.text.slice(0, 300));
  r = await call('conversation_find', { part: 'plat' });
  ok(r.data?.found === 1 && r.data.hits[0].part === 'Plate', 'the part filter');
  ok((await pc(() => JSON.stringify(window.partcraft.asm))) === before && !(await pc(() => window.partcraft.asmUndoDepth)), 'nothing changed, no undo step');

  console.log('\n== 3. the panel');
  // the Views menu in the View group, as a person reaches it
  await page.click('[data-views-menu] > summary >> visible=true');
  await page.click('[data-views-menu] [data-cmd="view-conversation"] >> visible=true');
  await page.waitForSelector('[data-talk] [data-talk-group]');
  const g = await groups();
  ok(g.length === 2 && g.includes('Bracket') && g.includes('Plate'), 'two groups ' + JSON.stringify(g));
  ok(/2 of 3/.test(await page.textContent('[data-talk-asm-count]')), 'the count line');
  ok(/placed 2 times/.test(await page.textContent('[data-talk-group="Bracket"]')), 'the bracket says it is placed twice');
  ok((await page.$$('[data-talk] [data-talk-delete], [data-talk] [data-talk-clear], [data-talk] [data-talk-look], [data-talk] [data-talk-without]')).length === 0, 'nothing can be deleted or changed from here');
  await shot('talk-asm');
  await page.fill('[data-talk-search]', 'M8');
  ok(JSON.stringify(await groups()) === '["Bracket"]' && await pc(() => document.activeElement?.matches('[data-talk-search]')), 'the search narrows to the bracket');
  await page.fill('[data-talk-search]', 'zebra');
  ok((await groups()).length === 0 && /No turn holds/.test(await page.textContent('[data-talk-none]')), 'no words found');
  await page.fill('[data-talk-search]', '');
  ok((await groups()).length === 2, 'both again');

  console.log('\n== a sub-assembly, and a copy that is not loaded');
  const subJson = await pc(([t]) => {
    const raw = JSON.parse(t);
    const plateInst = raw.instances[2];
    raw.subs = [{ id: 'g91', name: 'Gearbox', parent: null, root: plateInst.id, ties: {} }, { id: 'g92', name: 'Lid', parent: 'g91', root: plateInst.id, ties: {} }];
    plateInst.sub = 'g92';
    raw.instances[3].unloaded = true;
    raw.seq = 100;
    raw.version = window.partcraft.A.VERSION ?? raw.version;
    return JSON.stringify(raw);
  }, [asmJson]);
  // a file with an unloaded copy asks how to open it: not awaited, then answered "as saved"
  await pc((t) => { window.partcraft.openText(t, 'TalkSub.partcraft-asm.json'); }, subJson);
  await page.click('dialog[open] button[data-key="saved"]', { timeout: 15000 });
  await page.waitForFunction(() => window.partcraft.asm?.instances.some((i) => i.sub), null, { timeout: 15000 });
  await page.waitForTimeout(800);
  await pc(() => window.partcraft.asmBuilt());
  r = await call('conversation_find', { find: 'thicker' });
  ok(!r.isError && r.data.found === 1 && r.data.hits[0].in === 'part' && JSON.stringify(r.data.hits[0].places) === '["Gearbox / Lid"]', 'found two levels down, with its place ' + r.text.slice(0, 300));
  ok(r.data.parts.not_loaded === 1 && r.data.parts.total === 3, 'the unloaded copy is counted as not read ' + JSON.stringify(r.data.parts));
  ok(/Gearbox \/ Lid/.test(await page.textContent('[data-talk]')), 'the panel follows the opened assembly and names the place');
  await shot('talk-asm-sub');

  // ---- 0.16 MW.1502: the assembly keeps a conversation of its own, and the sub-assembly carries its file's
  console.log('\n== MW.1502: a sub-assembly file with its conversation');
  const download = async (action) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), action()]); return readFileSync(await d.path(), 'utf8'); };
  const openAsm = async (text, name) => { await pc(([t, n]) => { window.partcraft.openText(t, n); }, [text, name]); await page.waitForTimeout(1200); await page.waitForFunction(() => window.partcraft.mode === 'assembly', null, { timeout: 20000 }); await pc(() => window.partcraft.asmBuilt()); };
  const tickOn = () => pc(() => { const b = document.querySelector('[data-talk-keep]'); b.click(); return { checked: b.checked, disabled: b.disabled, label: b.parentElement.textContent, note: document.querySelector('[data-talk-keep-note]').textContent }; });
  const oneAsm = (partJson, name) => pc(([p, n]) => { const { P, A } = window.partcraft; const asm = A.newAssembly(n); A.insertPart(asm, P.readPart(JSON.parse(p))); return A.toJSON(asm); }, [partJson, name]);
  const cap = await makePart('Cap', false);
  await openAsm(await oneAsm(cap, 'Lid'), 'Lid.partcraft-asm.json');
  let tk = await tickOn();
  ok(tk.checked && !tk.disabled && /this assembly/.test(tk.label) && /assembly file/.test(tk.note), 'the tick is live in an assembly ' + JSON.stringify(tk));
  r = await call('conversation_keep', { asked: 'the cover sits flush on the lid', answered: 'Checked.' });
  ok(!r.isError && r.data.of === 'assembly', 'a turn kept in the sub-assembly file ' + r.text.slice(0, 200));
  const lidFile = await download(() => cmd('save'));
  ok(JSON.parse(lidFile).talk?.turns.length === 1, 'the saved file holds it');

  console.log('\n== MW.1502: an assembly of two parts and one sub-assembly');
  const covered = await makePart('Bracket', true, 'a cover hole in the bracket');
  const two = await pc(([b, p]) => { const { P, A } = window.partcraft; const asm = A.newAssembly('Box'); A.insertPart(asm, P.readPart(JSON.parse(b))); A.insertPart(asm, P.readPart(JSON.parse(p)), { place: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 60, 0, 0, 1] }); return A.toJSON(asm); }, [covered, plate]);
  await openAsm(two, 'Box.partcraft-asm.json');
  const chooser = page.waitForEvent('filechooser', { timeout: 15000 });
  await cmd('asm-insert-sub');
  await (await chooser).setFiles({ name: 'Lid.partcraft-asm.json', mimeType: 'application/json', buffer: Buffer.from(lidFile) });
  await page.click('dialog[open] button[data-key="copy"]', { timeout: 15000 });
  await page.waitForFunction(() => window.partcraft.asm?.subs?.length === 1, null, { timeout: 20000 });
  await pc(() => window.partcraft.asmBuilt());
  ok((await pc(() => window.partcraft.asm.subs[0].talk?.turns[0].asked)) === 'the cover sits flush on the lid', 'the sub-assembly brought its conversation');
  tk = await tickOn();
  ok(tk.checked, 'keeping is on for the box');
  const n0 = await pc(() => window.partcraft.asm.instances.length);
  r = await call('ui_run', { command: 'asm-insert-copy' });
  await page.waitForTimeout(800);
  ok(!r.isError && (await pc(() => window.partcraft.asm.instances.length)) > n0, 'the assistant inserts a copy ' + r.text.slice(0, 200));
  const n1 = await pc(() => window.partcraft.asm.instances.length);
  r = await call('conversation_keep', { asked: 'the bracket moves 5 mm outward so the cover clears', answered: 'Moved and inserted.' });
  ok(!r.isError && r.data.of === 'assembly' && r.data.steps_under_it === 1, 'the turn with its insert step ' + r.text.slice(0, 300));
  console.log('   step: ' + await pc(() => window.partcraft.asm.talk?.turns[0]?.steps[0]?.label));
  await cmd('undo'); await page.waitForTimeout(600);
  ok(await pc((n) => window.partcraft.asm.instances.length < n && window.partcraft.asm.talk?.turns.length === 1, n1), 'undo takes the insert back and keeps the conversation');
  await cmd('redo'); await page.waitForTimeout(600);
  const boxFile = await download(() => cmd('save'));
  await openAsm(boxFile, 'Box.partcraft-asm.json');
  const got = await pc(() => window.partcraft.asm.talk?.turns);
  ok(got?.length === 1 && /5 mm outward/.test(got[0].asked) && got[0].steps.length === 1, 'saved and reopened: the turn and its step');
  r = await call('conversation_list');
  ok(r.data?.of === 'assembly' && r.data.count === 1, 'conversation_list is the assembly\'s ' + r.text.slice(0, 200));
  r = await call('conversation_find', { find: 'cover' });
  const hits = r.data?.hits || [];
  ok(JSON.stringify(hits.map((x) => x.in)) === '["assembly","sub","part"]' && /Lid/.test(hits[1].path) && hits[2].part === 'Bracket', 'the assembly first, the sub-assembly with its path, then the part ' + r.text.slice(0, 700));
  r = await call('conversation_find', { find: 'cover', where: 'assembly' });
  ok(r.data?.found === 2, 'where: assembly leaves the parts out');

  console.log('\n== MW.1502: the panel');
  if (await page.$('[data-talk]')) await page.click('[data-talk-close]');
  await cmd('view-conversation');
  await page.waitForSelector('[data-talk] [data-talk-below] [data-talk-group]');
  ok((await page.$$('[data-talk-list] > [data-talk-turn]')).length === 1 && (await page.$$('[data-talk-list] [data-talk-delete]')).length === 1, 'the assembly\'s own turn on top, it can be deleted');
  ok((await groups()).length >= 2 && (await page.$$('[data-talk-below] [data-talk-delete]')).length === 0, 'sub-assembly and parts below, read only ' + JSON.stringify(await groups()));
  await shot('talk-asm-own');
  await page.fill('[data-talk-search]', 'flush');
  ok((await page.$$('[data-talk-list] > [data-talk-turn]')).length === 0 && (await groups()).length === 1, 'the search covers both lists');
  await page.fill('[data-talk-search]', '');
  const without = await download(() => page.click('[data-talk-without]'));
  ok(!/"talk"/.test(without), 'the copy without the conversation holds none');

  console.log('\n== MW.1502: extract the sub-assembly, then dissolve it');
  await page.click('[data-talk-close]');
  const gid = await pc(() => window.partcraft.asm.subs[0].id);
  await page.click('[data-sub="' + gid + '"] >> visible=true');
  const extracted = await download(() => page.click('[data-sub-save] >> visible=true'));
  ok(JSON.parse(extracted).talk?.turns[0].asked === 'the cover sits flush on the lid', 'the extracted file holds its conversation');
  await page.click('[data-sub-dissolve] >> visible=true');
  ok(/drops the conversation/.test(await page.textContent('dialog[open]')), 'dissolving says so first');
  const subsBefore = await pc(() => window.partcraft.asm.subs.length);
  await page.click('dialog[open] button[data-key="ok"]');   // the assistant's insert was a second copy of it
  await page.waitForFunction(([id]) => !(window.partcraft.asm.subs || []).some((g) => g.id === id), [gid], { timeout: 10000 });
  ok((await pc(() => (window.partcraft.asm.subs || []).length)) === subsBefore - 1, 'the dissolved group is gone, the other stays');
  ok((await pc(() => window.partcraft.asm.talk.turns.length)) === 1, 'the assembly keeps its own');

  // a dedicated assembly tool's step goes under the turn too, and a step undone by hand before the hand-in is still told
  const two2 = await pc(() => window.partcraft.asm.instances.slice(0, 2).map((i) => i.name));
  r = await call('assembly_group', { action: 'make', parts: two2 });
  ok(!r.isError, 'the assistant makes a rigid group ' + r.text.slice(0, 200));
  await cmd('undo'); await page.waitForTimeout(600);
  r = await call('conversation_keep', { asked: 'lock them together', answered: 'Grouped.' });
  ok(!r.isError && r.data.steps_under_it === 1, 'the group step is under its turn, after an undo ' + r.text.slice(0, 200));
  console.log('   step: ' + await pc(() => window.partcraft.asm.talk.turns.at(-1).steps[0]?.label));
  ok(h.problems.filter((p) => !/favicon|Failed to load resource/.test(p)).length === 0, 'no page errors ' + JSON.stringify(h.problems.slice(0, 5)));
} catch (e) { await h.failed(e); }
await h.finish();
