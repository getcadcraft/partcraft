#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-ask-rollback.mjs — 0.16 MW.1803: partcraft/dev/ask-stop.js with the real part history: the mark, what is marked as the assistant's, the roll
 * back as one step Redo holds, a person's step in between, another file, a running call that is waited for, a late change refused, one cancelled call
 * of an outside assistant, the note's words, and the program runner's Stop.
 *   node tools/partcraft-test/test-ask-rollback.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { partModules } from '../cli/headless/part.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dev = (f) => import(pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev', f)).href);
const { P } = await partModules();
const I = await dev('i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/lang/en.json'), 'utf8')) });
const { createAskStop, stopNote } = await dev('ask-stop.js');
const { runInWorker } = await dev('program-run.js');

let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log('  ok   ' + msg); } else { fail++; console.log('  FAIL ' + msg + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); } };
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

function rig() {
  const part = P.newPart('Block');
  const hist = new P.History();
  const state = { doc: 't1', builds: 0 }, forgot = [];
  const AS = createAskStop({ docId: () => state.doc, stopBuild: () => { state.builds++; }, waitMs: 300, forget: (e) => forgot.push(e),
    histories: { part: { stack: () => hist.undoStack, rollback: (n) => { const len = hist.undoStack.length; hist.squash(part, n, 'stopped'); hist.undo(part); return hist.undoStack.length === len - n; } } } });
  const commit = (label, fn) => { hist.push(part, label); fn(); };
  const byHand = (name) => commit('hand ' + name, () => { part.name = name; });
  const byAssistant = (mat) => AS.mutate(() => commit('Assistant: ' + mat, () => { part.parameters = [...(part.parameters || []), { name: mat, expr: '1' }]; }));
  const names = () => (part.parameters || []).map((p) => p.name).join();
  return { part, hist, state, forgot, AS, byHand, byAssistant, names, commit };
}
const tool = (AS, run, group = 'edit') => AS.tool({ name: 'x', group, run }).run;

console.log('\n== Stop puts the question back, one Redo brings it');
{
  const r = rig(); r.byHand('Mine');
  r.AS.start('q1');
  for (const n of ['a', 'b', 'c', 'd']) await tool(r.AS, async () => r.byAssistant(n))({}, {});
  const res = await r.AS.stop('q1', { cancelled: true });
  ok(res.undone === 4 && !res.refused, 'four steps undone', res);
  ok(r.names() === '' && r.part.name === 'Mine' && r.hist.undoStack.length === 1, 'the part is as before the question; the step before stays', r.names());
  ok(r.forgot.length === 4, 'the list of the assistant\'s steps is told to forget them');
  ok(r.hist.redoStack.length === 1, 'one Redo step');
  r.hist.redo(r.part); ok(r.names() === 'a,b,c,d', 'Redo once brings all four back', r.names());
  r.hist.undo(r.part); ok(r.names() === '', 'Undo takes them away again', r.names());
  ok(stopNote(res, I.t) === 'Stopped. 4 steps by the assistant were undone. Redo brings them back.', 'the note', stopNote(res, I.t));
}
console.log('\n== a normal end keeps the steps and their Redo');
{
  const r = rig(); r.AS.start('q'); r.byAssistant('a'); r.byAssistant('b');
  ok((await r.AS.stop('q', { cancelled: false })) === null && r.hist.undoStack.length === 2, 'nothing is touched');
  r.hist.undo(r.part); r.hist.redo(r.part); ok(r.names() === 'a,b', 'Undo and Redo as before');
  ok((await r.AS.stop('q', { cancelled: true })) === null, 'the question is forgotten once it ended');
}
console.log('\n== the person\'s own step, another file, a gone history');
{
  const r = rig(); r.AS.start('q'); r.byAssistant('a'); r.byHand('Hole'); r.byAssistant('b');
  const res = await r.AS.stop('q', { cancelled: true });
  ok(res.refused === 'person' && res.undone === 0 && r.hist.undoStack.length === 3 && r.names() === 'a,b' && r.part.name === 'Hole', 'nothing is undone', res);
  ok(/Nothing was undone: you changed the part yourself/.test(stopNote(res, I.t)), 'and it says why');
}
{
  const r = rig(); r.AS.start('q'); r.byAssistant('a'); r.state.doc = 't2';
  const res = await r.AS.stop('q', { cancelled: true });
  ok(res.refused === 'file' && r.names() === 'a', 'another file in front: nothing undone', res);
}
{
  const r = rig(); r.byHand('one'); r.AS.start('q'); r.hist.undo(r.part); r.byAssistant('a');
  const res = await r.AS.stop('q', { cancelled: true });
  ok(res.refused === 'history' || res.refused === 'person', 'the person undid an earlier step meanwhile: nothing undone', res);
}
{
  const r = rig(); r.AS.start('q');
  const res = await r.AS.stop('q', { cancelled: true });
  ok(res.undone === 0 && stopNote(res, I.t) === null, 'nothing was done: nothing to say');
}
console.log('\n== the running call settles first; a change after Stop does not land');
{
  const r = rig(); r.AS.start('q'); r.byAssistant('a');
  let late = null, seen = false;
  const running = tool(r.AS, async (a, ctx) => { ctx.signal.addEventListener('abort', () => { seen = true; }); await tick(60); try { r.byAssistant('late'); } catch (e) { late = e.message; } return {}; })({}, {});
  const res = await r.AS.stop('q', { cancelled: true });
  await running;
  ok(seen && r.state.builds > 0, 'the call\'s signal is aborted and the build is ended');
  ok(/stopped/.test(late || ''), 'its change is refused', late);
  ok(res.undone === 1 && r.names() === '', 'the step before it is rolled back', res);
  r.byAssistant('next'); ok(r.names() === 'next', 'a later call changes the part again');
}
{
  const r = rig(); r.AS.start('q');
  let release;
  const running = tool(r.AS, async () => { await new Promise((ok2) => { release = ok2; }); return r.byAssistant('slow'); })({}, {}).catch((e) => e.message);
  await tick();
  const res = await r.AS.stop('q', { cancelled: true });
  release();
  ok(res.undone === 0 && /stopped/.test(await running) && r.names() === '', 'a call that outlasts the wait still cannot land');
}
console.log('\n== saved files; an outside assistant that cancels one call');
{
  const r = rig(); r.AS.start('q'); r.byAssistant('a');
  await tool(r.AS, async () => ({}), 'save')({}, {});
  const res = await r.AS.stop('q', { cancelled: true });
  ok(res.saved && /1 step by the assistant was undone\. Redo brings it back\. A file was saved during the question; it was not changed back\./.test(stopNote(res, I.t)), 'the saved file is said', stopNote(res, I.t));
}
{
  const r = rig(); r.AS.start('q');
  await r.AS.tool({ name: 'restore_point_add', group: 'edit', run: async () => r.byAssistant('point') }).run({}, {});
  const res = await r.AS.stop('q', { cancelled: true });
  ok(res.undone === 0 && res.saved && r.names() === 'point', 'a restore point added during the question is not taken back', res);
}
{
  const r = rig(); r.byAssistant('kept');
  const ac = new AbortController();
  const p = tool(r.AS, async () => { r.byAssistant('cancelled'); await tick(30); return {}; })({}, { signal: ac.signal });
  await tick(); ac.abort(); await p;
  ok(r.names() === 'kept' && r.hist.redoStack.length === 1, 'only that call\'s step is undone, and Redo holds it', r.names());
  ok(tool(r.AS, 1) && r.AS.tool({ name: 'r', group: 'read', run: 1 }).run === 1, 'read tools are left alone');
}
console.log('\n== the program runner stops');
{
  let ended = 0;
  const engine = { check: async () => ({ ok: true }), run: () => new Promise(() => {}), stop: () => { ended++; } };
  const ac = new AbortController(), t0 = Date.now();
  setTimeout(() => ac.abort(), 30);
  const res = await runInWorker(engine, 'x', { signal: ac.signal, timeLimitMs: 60000, prints: [] });
  ok(res.stopped && ended === 1 && Date.now() - t0 < 1000, 'the worker is ended at once', res);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
