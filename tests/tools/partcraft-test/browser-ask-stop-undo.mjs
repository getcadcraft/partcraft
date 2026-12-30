#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-ask-stop-undo.mjs — 0.16 MW.1803: Stop in the Ask box ends the running step and puts the part back, on https://getcadcraft.com/lab/partcraft.
 * A scripted engine stands for the model (no AI is called); it calls the app's real tools. Cases: four steps then an endless script (Stop: script ends,
 * part back, one Redo brings all four), a hole added by hand meanwhile (nothing undone, said why), a long build of one step, a long program,
 * a normal end, an outside assistant's cancelled call, a tab change, and an assembly.
 *   tools/gpu-remote/run.sh --session mw1803 --lab -- tools/partcraft-test/browser-ask-stop-undo.mjs [ip=<server>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

// an assembly with an exploded view, made with the app's own modules
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev') + path.sep;
const A = await import(pathToFileURL(DEV + 'assembly.js').href);
const EXP = await import(pathToFileURL(DEV + 'explode.js').href);
const { crankAssembly } = await import('./fixtures-mw67.mjs');
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700) + ')' : '')); } };
fs.mkdirSync('tmp/mw1803', { recursive: true });
// ip=<the server holding this lab>: the workstation's Chrome goes there when the public name resolves elsewhere
const ip = process.argv.find((x) => x.startsWith('ip='))?.slice(3);
const browser = await launch(ip ? { args: ['--host-resolver-rules=MAP getcadcraft.com ' + ip, '--ignore-certificate-errors'] } : {});
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cadcraft.assistants.partcraft', JSON.stringify({ enabled: true, groups: ['read', 'edit'] })); } catch (e) { /* */ } });
const page = await ctx.newPage(); const errs = [];
page.on('console', (m) => { if (m.type() === 'error') console.log('  [console] ' + m.text().slice(0, 250)); });
page.on('pageerror', (e) => { errs.push(e.message); console.log('  [pageerror] ' + e.message.slice(0, 200)); });

const open = async () => {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.partcraft && window.ccAsk && window.ccAsk.state().attached, null, { timeout: 60000 }).catch(async (e) => { console.log('  not ready: ' + await page.evaluate(() => JSON.stringify({ url: location.href, title: document.title, pc: !!window.partcraft, ask: window.ccAsk ? window.ccAsk.state() : null }))); throw e; });
  await page.evaluate(() => window.partcraft.ready);
  await page.getByRole('button', { name: 'Not now' }).click({ timeout: 3000 }).catch(() => {});
  await page.evaluate(() => {
    window.ccAsk.open();
    // the stand-in model: runs window.__plan(call) and notes each tool's answer
    window.__log = [];
    window.ccAsk.setEngine({ name: 'Stand-in model', kind: 'byok', ask: async ({ callTool }) => {
      const call = async (name, args = {}) => { const t0 = performance.now(); window.__at = name; const r = await callTool(name, args); window.__log.push({ name, isError: !!r.isError, text: String(r.text).slice(0, 300), end: performance.now(), ms: performance.now() - t0 }); return r; };
      await window.__plan(call);
      return { ok: true, text: 'Done.', history: [] };
    } });
  });
};
const send = async (text) => { await page.evaluate(() => { window.__log = []; window.__at = ''; }); await page.fill('#cct-ask [data-k="input"]', text); await page.click('#cct-ask [data-k="send"]'); };
const stop = async () => { const t = await page.evaluate(() => performance.now()); await page.click('#cct-ask [data-k="cancel"]'); return t; };
const note = async () => { await page.waitForFunction(() => { const e = document.querySelector('#cct-ask .cct-ask-item [data-k="stopped"]'); return e && e.textContent !== 'Stopped.'; }, null, { timeout: 40000 }).catch(() => {}); return page.evaluate(() => document.querySelector('#cct-ask .cct-ask-item [data-k="stopped"]')?.textContent || ''); };
const state = () => page.evaluate(() => { const p = window.partcraft; return { depth: p.undoDepth, features: p.part.features.map((f) => f.type), volume: +(p.regen?.stats?.volume || 0).toFixed(1) }; });
const built = () => page.evaluate(() => window.partcraft.built());
const key = async (k) => { await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press(k); await page.waitForTimeout(400); await built(); };
const basePart = () => page.evaluate(async () => {
  const { P, S } = window.partcraft, part = P.newPart('Stop');
  const s = S.newSketch(); S.addRect(s, [-40, -40], [-20, -20]);
  P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s }).id, depth: 4 });
  await window.partcraft.built(); await window.partcraft.openText(P.toJSON(part), 'Stop.partcraft.json'); await window.partcraft.built();
});
const FOUR = async (call) => {
  await call('sketch_add', { plane: 'top', name: 'Plate', entities: [{ type: 'rect', corner: [0, 0], width: 60, height: 40 }] });
  await call('feature_add', { kind: 'extrude', inputs: { sketch: 'Plate', op: 'add', end: 'blind', depth: 10 } });
  const e = await call('edges_list', {});
  const id = (/"(?:handle|id)":\s*"(E\d+)"/.exec(e.text) || [])[1] || 'E1';
  await call('feature_add', { kind: 'fillet', inputs: { edges: [id], r: 1.5 } });
  await call('sketch_add', { plane: 'top', name: 'Marks', entities: [{ type: 'circle', center: [30, 20], radius: 4 }] });
};
const LOOP = { source: 'let n = 0; while (true) { n = n + 1; }', language: 'ts', budget: 1e11 };

await open();
console.log('  ' + await machine(page));
await basePart();
const before = await state();

console.log('== four steps, then an endless script, Stop');
await page.evaluate(([f, l]) => { const four = eval('(' + f + ')'); window.__plan = async (call) => { await four(call); await call('script_run', l); }; }, [FOUR.toString(), LOOP]);
await send('Make a plate with a fillet, then check it.');
await page.waitForFunction(() => window.__at === 'script_run', null, { timeout: 90000 });
await page.waitForTimeout(1500);
const mid = await state();
ok(mid.depth === before.depth + 4, 'the four steps are there while the script runs', { before, mid, log: await page.evaluate(() => window.__log) });
let t = await stop();
let said = await note(); await built();
const scriptEnd = await page.evaluate(() => window.__log.find((x) => x.name === 'script_run'));
ok(scriptEnd && scriptEnd.end - t < 1000, 'the script ended within a second of Stop', scriptEnd && { after: scriptEnd.end - t, text: scriptEnd.text });
const back = await state();
ok(back.depth === before.depth && back.features.join() === before.features.join() && back.volume === before.volume, 'the tree shows none of the four steps', { before, back });
ok(said === 'Stopped. 4 steps by the assistant were undone. Redo brings them back.', 'the message gives the count', said);
const sr = await page.evaluate(() => document.querySelector('#cct-ask [data-k="sr"]').textContent);
ok(sr === said, 'a screen reader is told the same', sr);
await page.screenshot({ path: 'tmp/mw1803/stopped.png' });
await key('Control+y');
const re = await state();
ok(re.depth === before.depth + 1 && re.features.length === before.features.length + 4, 'Redo once brings all four back', re);
await key('Control+z');
ok((await state()).features.join() === before.features.join(), 'Undo takes them away again');
const steps = await page.evaluate(async () => (await window.partcraft.ready, window.ccAssist?.control ? (await window.ccAssist.control.person.call('assistant_steps_list', {})).structuredContent?.count : null));
ok(!steps, 'the list of the assistant\'s steps holds no undone row', steps);

console.log('== a hole added by hand while the assistant works');
await basePart();
const b2 = await state();
await send('Make a plate again.');
await page.waitForFunction(() => window.__at === 'script_run', null, { timeout: 90000 });
await page.waitForTimeout(500);
await page.evaluate(() => { const p = window.partcraft, P = p.P; p.commit('Hole', () => { const s = p.S.newSketch(); p.S.addPoint ? p.S.addPoint(s, [10, 10]) : p.S.addCircle(s, [10, 10], 2); P.addFeature(p.part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s, name: 'By hand' }); }); });
await built();
const hand = await state();
await stop(); said = await note(); await built();
ok((await state()).features.join() === hand.features.join() && hand.depth === b2.depth + 5, 'Stop undoes nothing', { hand, now: await state() });
ok(said === 'Stopped. Nothing was undone: you changed the part yourself while the assistant was working. Undo takes steps back one at a time.', 'and says why', said);

console.log('== a normal end is left as before');
await basePart();
const b3 = await state();
await page.evaluate((f) => { window.__plan = eval('(' + f + ')'); }, FOUR.toString());
await send('Make a plate, nothing else.');
await page.waitForFunction(() => document.querySelector('#cct-ask .cct-ask-item')?.dataset.state === 'answered', null, { timeout: 90000 });
const done = await state();
ok(done.depth === b3.depth + 4, 'each step stays its own undo step, as before this change', { b3, done });
await key('Control+z'); await key('Control+y');
ok((await state()).features.join() === done.features.join(), 'Undo and Redo work after it');

console.log('== a long build of one step');
await open();
await page.evaluate(async () => {
  const { P, S } = window.partcraft, part = P.newPart('Stop');
  const s = S.newSketch(); S.addCircle(s, [0, 0], 3);
  P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }).id, depth: 8 });
  await window.partcraft.built(); await window.partcraft.openText(P.toJSON(part), 'Stop.partcraft.json'); await window.partcraft.built();
});
const b4 = await state();
await page.evaluate(() => { window.__plan = async (call) => { await call('feature_add', { kind: 'lpattern', inputs: { seeds: [window.partcraft.part.features[1].id], count: 900, spacing: 8, dir: 'x' } }); }; });
await send('Pattern the post many times.');
const shown = await page.waitForSelector('[data-stop-build]:not([hidden])', { timeout: 60000 }).then(() => true, () => false);
ok(shown, 'the build runs long (the status line shows its own Stop)', await page.evaluate(() => window.__log));
await stop(); said = await note(); await built();
await page.waitForTimeout(1500); await built();
const a4 = await state();
ok(a4.depth === b4.depth && a4.features.join() === b4.features.join() && a4.volume === b4.volume, 'the part is as before the question', { b4, a4 });
ok(!(await page.locator('[data-retry-stopped]').count()), 'and no step is marked stopped');
ok(/Stopped\./.test(said), 'the message', said);

console.log('== a long program');
await basePart();
const b5 = await state();
await page.evaluate(() => { window.__plan = async (call) => { await call('program_run', { source: 'let n = 0; while (true) { n = n + 1; }', time_limit_s: 120 }); }; });
await send('Run a long program.');
await page.waitForFunction(() => window.__at === 'program_run', null, { timeout: 60000 });
await page.waitForTimeout(3000);
t = await stop(); await page.waitForFunction(() => window.__log.some((x) => x.name === 'program_run'), null, { timeout: 20000 }).catch(() => {});
const prog = await page.evaluate(() => window.__log.find((x) => x.name === 'program_run'));
ok(prog && prog.end - t < 1000, 'the program ended within a second of Stop', prog && { after: prog.end - t, text: prog.text });
await page.waitForTimeout(500);
ok((await state()).features.join() === b5.features.join(), 'the part is unchanged');
ok((await page.evaluate(() => document.querySelector('#cct-ask .cct-ask-item [data-k="stopped"]')?.textContent)) === 'Stopped.', 'nothing was done, so the line is just "Stopped."');

console.log('== a restore point added during the question stays');
await basePart();
await page.evaluate(() => { window.__gate = null; window.__plan = async (call) => { await call('sketch_add', { plane: 'top', name: 'Temp', entities: [{ type: 'circle', center: [5, 5], radius: 2 }] }); await call('restore_point_add', { name: 'During' }); await new Promise((r) => { window.__gate = r; }); }; });
const b7 = await state();
await send('Keep a restore point.');
await page.waitForFunction(() => window.__gate, null, { timeout: 60000 });
await stop(); said = await note(); await page.waitForTimeout(500); await built();
const pts = await page.evaluate(async () => (await window.ccAssist.control.call('restore_points_list', {}, {})).structuredContent);
ok((await state()).features.join() === b7.features.join() && JSON.stringify(pts).includes('During'), 'the sketch is taken back, the restore point is still there', { pts, log: await page.evaluate(() => window.__log) });
ok(said === 'Stopped. 1 step by the assistant was undone. Redo brings it back. A file was saved during the question; it was not changed back.', 'and the box says so', said);

console.log('== an outside assistant cancels one call (no question)');
await basePart();
const b6 = await state();
const out = await page.evaluate(async () => {
  const c = window.ccAssist.control, ac = new AbortController();
  await c.call('sketch_add', { plane: 'top', name: 'Kept', entities: [{ type: 'circle', center: [0, 0], radius: 3 }] }, { client: { name: 'Stand-in' } });
  const p = c.call('script_run', { source: 'let n = 0; while (true) { n = n + 1; }', language: 'ts', budget: 1e11 }, { client: { name: 'Stand-in' } }, { signal: ac.signal });
  await new Promise((r) => setTimeout(r, 1500)); const t0 = performance.now(); ac.abort(); await p; return { ms: performance.now() - t0 };
});
ok(out.ms < 1000 && (await state()).depth === b6.depth + 1, 'the cancelled call ends; the call before it stays', { out, b6, now: await state() });

console.log('== a program that finishes is as before');
await basePart();
const ran = await page.evaluate(async () => (await window.ccAssist.control.call('program_run', { source: "const sk = part.sketch('top'); sk.rect(0, 0, 20, 10);\npart.extrude(sk, 5, { name: 'Plate' });\n" }, {})).structuredContent);
ok(ran?.ok === true && (await state()).features.length === 4, 'program_run builds its steps', ran);

console.log('== another file tab comes to the front');
await basePart();
await page.evaluate((f) => { const four = eval('(' + f + ')'); window.__gate = null; window.__plan = async (call) => { await four(call); await new Promise((r) => { window.__gate = r; }); }; }, FOUR.toString());
await send('Then I change tabs.');
await page.waitForFunction(() => window.__gate, null, { timeout: 90000 });
const tabbed = await page.evaluate(async () => { const P = window.partcraft.P; await window.partcraft.openText(P.toJSON(P.newPart('Other')), 'Other.partcraft.json'); await window.partcraft.built(); return window.partcraft.part.name; });
await stop(); said = await note();
ok(tabbed === 'Stop', 'the app holds the tabs while a question of its own model runs', tabbed);
await page.evaluate(() => { window.ccAsk.box.cancel(window.ccAsk.box.questions().at(-1).id); window.ccAsk.open(); }); await built(); await page.waitForTimeout(1000);
// the other way a question runs (an outside assistant, which does not hold the tabs): the same two hooks
await basePart();
const other = await page.evaluate(async () => {
  const c = window.ccAssist.control, P = window.partcraft.P;
  c.questionStart('far'); await c.call('sketch_add', { plane: 'top', entities: [{ type: 'circle', center: [0, 0], radius: 3 }] }, { client: { name: 'Stand-in' } });
  await window.partcraft.openText(P.toJSON(P.newPart('Other')), 'Other.partcraft.json'); await window.partcraft.built();
  const r = await c.questionStop('far', { cancelled: true });
  return { name: window.partcraft.part.name, note: r?.note };
});
ok(other.name === 'Other' && /another file is in front now/.test(other.note), 'another file in front: nothing is undone, and it says so', other);

console.log('== an assembly');
await open();
const asm = await page.evaluate(async () => {
  await window.partcraft.openText(JSON.stringify({ format: 'partcraft-assembly', version: 1, name: 'Stop asm', seq: 1, instances: [], joints: [], views: [], parts: {} }), 'Stop.partcraft-asm.json');
  await window.partcraft.asmBuilt();
  const c = window.ccAssist.control;
  return (await c.call('app_info', {}, {})).structuredContent;
});
if (asm?.mode !== 'assembly') ok(false, 'an assembly opens', asm);
else {
  await page.evaluate(() => { window.__gate = null; window.__plan = async (call) => { await call('part_description', { description: 'from the assistant' }); await new Promise((r) => { window.__gate = r; }); }; });
  const read = () => page.evaluate(async () => (await window.ccAssist.control.call('part_description', {}, {})).structuredContent);
  const was = await read();
  await send('Describe the assembly.');
  await page.waitForFunction(() => window.__gate, null, { timeout: 60000 });
  const with1 = await read();
  await stop(); const asaid = await note(); await page.waitForTimeout(500);
  const now = await read();
  ok(JSON.stringify(now) === JSON.stringify(was) && JSON.stringify(with1) !== JSON.stringify(was), 'the assembly is as before the question', { was, with1, now });
  ok(asaid === 'Stopped. 1 step by the assistant was undone. Redo brings it back.', 'and the box says so', { asaid, log: await page.evaluate(() => window.__log) });
  await key('Control+y');
  ok(JSON.stringify(await read()) === JSON.stringify(with1), 'Redo brings it back in the assembly');
}

console.log('== the manual\'s animation goes back too');
await open();
const crank = crankAssembly(), ev = EXP.newView(crank.asm, 'Apart');
EXP.addStep(crank.asm, ev, [crank.asm.instances[1].id], [0, 0, 1], 40);
await page.evaluate((t) => window.partcraft.openText(t, 'Crank.partcraft-asm.json'), A.toJSON(crank.asm));
await page.waitForFunction((n) => window.partcraft.asm && window.partcraft.asmPlace?.world.size === n, crank.asm.instances.length, { timeout: 60000 });
await page.evaluate(() => window.partcraft.asmBuilt());
const ill = () => page.evaluate(() => { const S = window.partcraft.WS.getWorkspace('illustrate')?._state; const m = S?.doc?.m; return { undo: S?.doc?.undoStack.length ?? 0, anim: !!m?.anim }; });
await page.evaluate(() => { window.__gate = null; window.__plan = async (call) => { await call('animation_record_explode', { view: 'Apart', step: 2 }); await new Promise((r) => { window.__gate = r; }); }; });
await send('Animate the exploded view.');
await page.waitForFunction(() => window.__gate, null, { timeout: 90000 });
const animated = await ill();
await page.evaluate(() => window.ccAsk.open());
await stop(); const msaid = await note(); await page.waitForTimeout(500);
const gone = await ill();
ok(animated.anim && !gone.anim, 'the animation the assistant recorded is taken back', { animated, gone, log: await page.evaluate(() => window.__log) });
ok(msaid === 'Stopped. 1 step by the assistant was undone. Redo brings it back.', 'and the box says so', msaid);

console.log('\n' + pass + ' passed, ' + fail + ' failed; page errors: ' + errs.length);
await browser.close();
process.exit(fail ? 1 : 0);
