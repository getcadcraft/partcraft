#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-part-talk.mjs — 0.16 MW.1447: the conversation kept with the part, in /lab/partcraft (mesh kernel). The person's steps are
 * clicks; the assistant's calls go as MCP messages through the window's own assistant channel, as a connected assistant's do.
 *   PC_EXACT=0 node tools/partcraft-test/browser-part-talk.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { ok, page, ctx, pc, built, shot } = h;

const call = (name, args = {}) => pc(async ([name, args]) => {
  const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'mw1447', { name: 'Helper <b>x</b>', version: '1' });
  if (r.error) return { isError: true, text: r.error.message };
  return { isError: !!r.result.isError, text: r.result.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), data: r.result.structuredContent };
}, [name, args]);
const talk = () => pc(() => (window.partcraft.part.talk ? JSON.parse(JSON.stringify(window.partcraft.part.talk)) : null));
const file = () => pc(() => window.partcraft.P.toJSON(window.partcraft.part));
const undoDepth = () => pc(() => window.partcraft.undoDepth);
const holeD = () => pc(() => window.partcraft.part.features.find((f) => f.type === 'hole').d);
const allow = () => pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit'] }));
const cmd = (c) => pc((c) => document.querySelector('[data-cmd="' + c + '"]').click(), c);
const turns = () => page.$$('[data-talk] [data-talk-turn]').then((a) => a.length);
const download = async (fn) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), fn()]); return { name: d.suggestedFilename(), text: fs.readFileSync(await d.path(), 'utf8') }; };
/** Settings › Assistants, as a person reaches it. */
const openTick = async () => {
  await page.click('[data-settings-open]');
  await pc(() => {
    const card = document.querySelector('[data-assistants-settings]'), pane = card.closest('[data-settings-pane]');
    const tab = pane && document.querySelector('[data-settings-tab="' + pane.getAttribute('data-settings-pane') + '"]');
    tab?.click();
    const set = card.querySelector('fieldset');
    [...document.querySelectorAll('dialog[open] button')].find((b) => b.ccSet && (b.ccSet === set || b.ccSet.contains(set) || set.contains(b.ccSet)))?.click();
  });
  await page.waitForSelector('[data-talk-keep]', { state: 'visible' });
};
const closeSettings = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(200); };

try {
  await ctx.addInitScript(() => { try { delete window.showSaveFilePicker; delete window.showOpenFilePicker; } catch { /* none */ } });
  await h.open();
  await allow();
  await pc(async () => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Plate');
    const sk = S.newSketch(); S.addRect(sk, [0, 0], [40, 30]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth: 5 });
    await window.partcraft.openText(P.toJSON(part), 'Plate.partcraft.json');
  });
  await built();

  console.log('\n== 1. tick off');
  let r = await call('conversation_keep', { asked: 'SECRET-off', answered: 'no' });
  ok(r.isError && /Settings › Assistants/.test(r.text) && /Keep the conversation with this part/.test(r.text), 'refused, and says where the tick is: ' + r.text);
  ok(!(await talk()) && !/"talk"/.test(await file()), 'the file has no talk key');
  r = await call('conversation_state');
  ok(r.data?.on === false && r.data.turns === 0, 'conversation_state: off');
  await cmd('view-conversation');
  ok(/Settings, Assistants/.test(await page.textContent('[data-talk-is-off]')), 'the panel says how to switch it on');
  await shot('talk-off');
  await cmd('view-conversation');

  console.log('\n== 2. tick on; a hole, then the turn');
  await openTick();
  ok(!(await page.isChecked('[data-talk-keep]')) && /travel/.test(await page.textContent('[data-talk-keep-note]')), 'off at first, with the line on what is kept');
  await page.check('[data-talk-keep]');
  await shot('talk-tick');
  await closeSettings();
  ok((await talk())?.keep === true && /"talk"/.test(await file()), 'the tick is in the part');
  r = await call('sketch_add', { plane: 'f2.end', entities: [{ type: 'point', at: [20, 15] }] });
  ok(!r.isError, 'sketch_add ' + r.text.slice(0, 200));
  r = await call('feature_add', { kind: 'hole', inputs: { sketch: 'Sketch2', kind: 'simple', d: 6, through: true } });
  ok(!r.isError && (await holeD()) === 6, 'feature_add hole 6 ' + r.text.slice(0, 200));
  const u = await undoDepth();
  r = await call('conversation_keep', { asked: 'add a 6 mm hole in the middle', answered: 'I added a 6 mm through hole in the middle. <img src=x onerror=window.__x=1>' });
  ok(!r.isError && r.data.steps_under_it === 2 && (await undoDepth()) === u, 'kept with its two steps, no undo step ' + r.text.slice(0, 200));
  const logged = await pc(() => JSON.stringify(window.partcraft.control.log));
  ok(!/middle|SECRET/.test(logged) && /conversation_keep/.test(logged), 'the activity log names the call and holds none of the words');
  await cmd('view-conversation');
  ok((await turns()) === 1 && (await page.$$('[data-talk-step]')).length === 2, 'the panel shows one turn with its steps');
  const panel = await page.textContent('[data-talk]');
  ok(/add a 6 mm hole in the middle/.test(panel) && /add hole/i.test(panel) && /Helper <b>x<\/b>/.test(panel) && await pc(() => !window.__x && !document.querySelector('[data-talk] img, [data-talk] b')), 'words shown as plain text, with who');

  console.log('\n== 3. a second turn; show the part before the change');
  r = await call('feature_edit', { feature: 'Hole1', inputs: { d: 8 } });
  ok(!r.isError && (await holeD()) === 8, 'feature_edit 8 ' + r.text.slice(0, 200));
  r = await call('conversation_keep', { asked: 'make the hole 8 mm', answered: 'Now 8 mm.' });
  ok(!r.isError && (await turns()) === 2, 'two turns');
  await shot('talk-panel');
  const before = await file();
  await page.locator('[data-talk-turn]').nth(1).locator('[data-talk-look]').first().click();
  await page.waitForSelector('[data-restore-look-leave]');
  const radius = await pc(() => {
    const g = window.partcraft.view.overlays.get('restore-look').children[0].geometry, p = g.attributes.position.array, pts = [];
    for (let i = 0; i < p.length; i += 3) pts.push([p[i], p[i + 2]]);
    const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    return Math.min(...pts.map((q) => Math.hypot(q[0] - cx, q[1] - cz)));
  });
  ok(Math.abs(radius - 3) < 0.01, 'the preview shows the 6 mm hole (radius ' + radius + ')');
  await shot('talk-look');
  await page.click('[data-restore-look-leave]');
  ok((await holeD()) === 8 && (await file()) === before, 'closing the preview leaves the part as it is');

  console.log('\n== 4. save, reload, open');
  const saved = await download(() => cmd('save'));
  ok(JSON.parse(saved.text).talk?.turns.length === 2, 'the saved file holds both turns');
  await h.open();
  await allow();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 15000 }), cmd('open')]);
  await chooser.setFiles({ name: 'Plate.partcraft.json', mimeType: 'application/json', buffer: Buffer.from(saved.text) });
  await page.waitForFunction(() => window.partcraft.part.talk?.turns.length === 2);
  await built();
  await cmd('view-conversation');
  ok((await turns()) === 2 && (await page.$$('[data-talk-step]')).length === 3, 'both turns and their steps are there');
  await page.fill('[data-talk-search]', '8 mm');
  ok((await turns()) === 1 && /make the hole 8 mm/.test(await page.textContent('[data-talk-list]')), 'search "8 mm" finds the second');
  ok(await pc(() => document.activeElement?.matches('[data-talk-search]')), 'typing stays in the search box');
  await page.fill('[data-talk-search]', '');
  const txt = await download(() => page.click('[data-talk-text]'));
  ok(/\.txt$/.test(txt.name) && txt.text.indexOf('add a 6 mm hole') > 0 && txt.text.indexOf('add a 6 mm hole') < txt.text.indexOf('make the hole 8 mm') && /^- /m.test(txt.text), 'Save as text gives both turns in order');
  r = await call('conversation_list', { find: '8 mm' });
  ok(!r.isError && r.data.count === 1, 'conversation_list find');

  console.log('\n== 3b. a step whose state a restore point holds keeps its button after reload');
  r = await call('restore_point_add', { name: 'at 8' });
  ok(!r.isError, 'restore_point_add ' + r.text.slice(0, 150));
  r = await call('param_set', { name: 'Extrude1.depth', value: 7 });
  r = await call('conversation_keep', { asked: 'thicker', answered: '7 mm thick' });
  const pt = (await talk()).turns.at(-1).steps[0];
  ok(!!pt.point, 'the step holds the restore point id ' + JSON.stringify(pt));
  ok(!/"z"\s*:/.test(JSON.stringify((await talk()))), 'no packed state in the record');
  const saved2 = await download(() => cmd('save'));
  await h.open();
  await allow();
  const [ch2] = await Promise.all([page.waitForEvent('filechooser', { timeout: 15000 }), cmd('open')]);
  await ch2.setFiles({ name: 'Plate.partcraft.json', mimeType: 'application/json', buffer: Buffer.from(saved2.text) });
  await page.waitForFunction(() => window.partcraft.part.talk?.turns.length === 3);
  await built();
  await cmd('view-conversation');
  ok((await page.$$('[data-talk-look]')).length === 1, 'after reload only the step with a restore point offers the preview');
  await page.click('[data-talk-look]');
  await page.waitForSelector('[data-restore-look-leave]');
  await page.click('[data-restore-look-leave]');

  console.log('\n== 5. steps with no turn handed in');
  await pc(() => { window.partcraft.talk.hold.waitFor = 600; });
  r = await call('param_set', { name: 'Extrude1.depth', value: 9 });
  ok((await talk()).turns.length === 3, 'held, not yet a turn');
  await page.waitForFunction(() => window.partcraft.part.talk.turns.length === 4, null, { timeout: 5000 });
  const own = (await talk()).turns.at(-1);
  ok(own.asked === '' && own.answered === '' && own.steps.length === 1, 'after the wait they are a turn of their own');
  await page.waitForTimeout(200);
  ok((await turns()) === 4, 'and the panel shows it');

  console.log('\n== 6. delete, a copy without, clear');
  const u2 = await undoDepth();
  await page.locator('[data-talk-turn]').nth(3).locator('[data-talk-delete]').click();
  ok((await turns()) === 3 && (await undoDepth()) === u2, 'Delete removes one turn; no undo step');
  await pc(async () => { document.querySelector('[data-cmd="undo"]').click(); await window.partcraft.built(); });
  ok((await talk()).turns.length === 3 && (await pc(() => window.partcraft.part.features.find((f) => f.type === 'extrude').depth)) === 7, 'Undo undoes the model step and leaves the conversation');
  const copy = await download(() => page.click('[data-talk-without]'));
  const a = JSON.parse(copy.text), b = JSON.parse(await file());
  ok(!('talk' in a) && !/add a 6 mm hole/.test(copy.text) && JSON.stringify(a.features) === JSON.stringify(b.features), 'the copy has no talk key and the same part');
  await page.click('[data-talk-clear]');
  await page.click('dialog button[data-key="clear"]');
  await page.waitForTimeout(300);
  ok((await turns()) === 0 && (await talk()).turns.length === 0 && /No turns yet/.test(await page.textContent('[data-talk]')), 'Clear empties the panel; the tick stays');
  await openTick();
  await page.uncheck('[data-talk-keep]');
  await closeSettings();
  ok(!(await talk()) && !/"talk"/.test(await file()), 'tick off with no turns: no key');
  ok(h.problems.filter((p) => !/favicon|Failed to load resource/.test(p)).length === 0, 'no page errors ' + JSON.stringify(h.problems.slice(0, 5)));
} catch (e) { await h.failed(e); }
await h.finish();
