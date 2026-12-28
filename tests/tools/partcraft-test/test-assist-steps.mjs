#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-assist-steps.mjs — 0.16 MW.1166: partcraft/dev/assist-steps.js, the steps an assistant made with the part before each: the order,
 * the 50-step and byte caps and what is counted as dropped, a preview or a person's script leaving no row, a script run folded into one
 * step, a new part emptying the list, the file's bytes untouched, the two tools, and the time it takes on a part of 200 features.
 *   node tools/partcraft-test/test-assist-steps.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { partModules } from '../cli/headless/part.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dev = (f) => import(pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev', f)).href);
const m = await partModules();
const I = await dev('i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/lang/en.json'), 'utf8')) });
const S = await dev('sketch.js'), A = await dev('assist-steps.js'), RP = await dev('restore-pc.js');
const P = m.P;

let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log('  ok   ' + msg); } else { fail++; console.log('  FAIL ' + msg + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); } };

const part = P.newPart('Block');
const bs = S.newSketch(); S.addRect(bs, [0, 0], [100, 60]);
const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: bs });
const ex = P.addFeature(part, 'extrude', { sketch: sk.id, op: 'add', end: 'blind', depth: 5 });
const hist = new P.History();
const commit = (label, fn) => { hist.push(part, label); return fn(); };
const steps = A.createSteps({ doc: () => part });
const track = A.createTracker(steps, { part: () => part, undoTop: () => hist.undoStack.at(-1) ?? null, inStack: (e) => hist.undoStack.includes(e), skip: (c) => c.tool === 'restore_point_add' });
const wrapped = track.wrap(commit);
const feature = () => part.features.find((f) => f.id === ex.id);
const depth = () => feature().depth;
const call = async (info, fn) => { const log = {}; await track.run({ who: 'Helper', tool: 'param_set', ...info, log }, fn); await Promise.all(track.flush(log)); };
const set = (d, extra = {}) => call(extra, async () => wrapped('Assistant: set depth ' + d, () => { feature().depth = d; }));

console.log('\n== steps, order, what is left out');
await set(10); await set(20); await set(30);
ok(steps.list().map((s) => s.did).join() === 'set depth 30,set depth 20,set depth 10', 'newest first, without the "Assistant: " prefix', steps.list().map((s) => s.did));
ok(steps.list().every((s) => s.who === 'Helper'), 'each row has the assistant\'s name');
ok(steps.size > 0 && !!steps.get(steps.list()[0].id).z, 'the states are packed after the call');
const bytes = P.toJSON(part);
await call({ preview: true }, async () => wrapped('Assistant: preview', () => {}));
await call({ person: true }, async () => wrapped('Script', () => {}));
await call({ tool: 'restore_point_add' }, async () => wrapped('Assistant: add restore point x', () => {}));
wrapped('By hand', () => {});
ok(steps.list().length === 3, 'a preview, a person\'s script, a restore point and a hand edit add no row');
await call({}, async () => { wrapped('Assistant: taken back', () => { feature().depth = 99; }); hist.undo(part); });
ok(steps.list().length === 3 && depth() === 30, 'a change that was taken back adds no row');
ok(P.toJSON(part).includes('"depth": 30') || P.toJSON(part).includes('"depth":30'), 'the part is as it was');
ok(P.toJSON(part).includes('"assistSteps"') && !RP.snapshotText(part).includes('assistSteps'), 'the list is in the part file, never in a state of the part');
ok(P.readPart(P.toJSON(part)).assistSteps.rows.length === 3, 'and is read back with the file');

console.log('\n== the state before, later changes by hand, going back');
const oldest = steps.list()[2], middle = steps.list()[1];
ok(JSON.parse(await steps.textOf(steps.get(oldest.id))).features.find((f) => f.id === ex.id).depth === 5, 'the oldest step holds the part as it was at the start');
// here the preview and the person's script are not taken back, so they count with the hand edit; the restore point the assistant added does not
ok(steps.laterByHand(middle.id) === 0, 'nothing changed by hand since', steps.laterByHand(middle.id));
feature().depth = 31;
ok(steps.laterByHand(middle.id) === 1, 'a change by hand is seen from the text of the part');
feature().depth = 30;

const tools = Object.fromEntries(A.STEP_TOOL_DEFS.map((d) => [d.name, d]));
const ctx = { prefix: 'Assistant: ', steps, part: () => part, built: async () => {}, commit: wrapped, check: () => {} };
const listed = await tools.assistant_steps_list.exec(ctx, {});
ok(listed.count === 3 && listed.dropped === 0 && listed.steps[1].id === middle.id && listed.steps[1].did === 'set depth 20', 'assistant_steps_list gives the rows with ids');
const n = hist.undoStack.length;
await call({ tool: 'assistant_step_back' }, () => tools.assistant_step_back.exec(ctx, { id: middle.id }));
ok(depth() === 10 && hist.undoStack.length === n + 1 && hist.undoStack.at(-1).label === 'Assistant: Back to before: set depth 20', 'assistant_step_back: depth 10, one undo step', [depth(), hist.undoStack.at(-1).label]);
hist.undo(part);
ok(depth() === 30, 'Undo gives depth 30 back');
let refused = ''; try { await tools.assistant_step_back.exec(ctx, { id: 'gone' }); } catch (e) { refused = e.message; }
ok(/no step "gone"/.test(refused), 'an id that is gone is refused in words', refused);

console.log('\n== a script run folded into one step');
steps.clear();
const d0 = hist.undoStack.length, before = depth();
await call({ tool: 'script_step' }, async () => { wrapped('Assistant: a', () => { feature().depth = 41; }); wrapped('Assistant: b', () => { feature().depth = 42; }); wrapped('Assistant: c', () => { feature().depth = 43; });
  for (let k = hist.undoStack.length - d0; k > 1; k--) { track.forget(hist.undoStack.at(-1)); hist.undoStack.pop(); }
  hist.undoStack.at(-1).label = 'Assistant: run script'; track.rename(hist.undoStack.at(-1), 'Assistant: run script'); });
await steps.settled();
ok(steps.list().length === 1 && steps.list()[0].did === 'run script', 'one row, named as the run', steps.list());
ok(JSON.parse(await steps.textOf(steps.get(steps.list()[0].id))).features.find((f) => f.id === ex.id).depth === before, 'with the state before the whole run');
track.clear();
ok(steps.list().length === 0 && steps.dropped === 0, 'another part empties the list');

console.log('\n== the caps');
const s50 = A.createSteps();
for (let i = 0; i < 403; i++) s50.note({ label: 'Assistant: n' + i, text: '{}' });
await s50.settled();
ok(s50.list().length === 400 && s50.dropped === 3 && s50.list()[0].did === 'n402' && s50.list().at(-1).did === 'n3', '400 steps kept, the oldest 3 dropped and counted', [s50.list().length, s50.dropped]);
const sb = A.createSteps({ maxBytes: 250, pack: async (t) => t, unpack: async (z) => z });
for (let i = 0; i < 4; i++) await sb.note({ label: 'b' + i, text: '"' + String(i).repeat(98) + '"' });
ok(sb.list().map((s) => s.did).join() === 'b3,b2' && sb.dropped === 2 && sb.size <= 250, 'the size cap drops the oldest first', [sb.list().map((s) => s.did), sb.size]);
await sb.setMax(120);
ok(sb.list().length === 1 && sb.dropped === 3, 'a smaller cap drops more', [sb.list().length, sb.dropped]);
ok(A.cleanName('<b>A\u202e very long assistant name that goes on and on and on</b>').length <= 40 && !/\u202e/.test(A.cleanName('a\u202eb')), 'a name is cut to 40 characters, direction marks out');

console.log('\n== differences: every state of a 300-step run comes back exactly, after a save and reopen too');
{
  const PK = await dev('assist-pack.js');
  let doc = P.readPart(P.toJSON(part)); delete doc.assistSteps;
  const st = A.createSteps({ doc: () => doc });
  const wrote = [];
  for (let i = 0; i < 300; i++) {
    const before = PK.snap(doc), e = doc.features.find((f) => f.id === ex.id);
    wrote.push(before.text);
    if (i % 7 === 0) P.addFeature(doc, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: S.newSketch() });
    if (i % 31 === 30) P.deleteFeatures(doc, [doc.features.at(-1).id]);
    e.depth = 5 + (i % 40);
    const after = PK.snap(doc);
    st.note({ label: 'Assistant: n' + i, text: before.text, refs: before.refs, keep: after.refs, h: PK.hashOf(after.text) });
  }
  await st.settled();
  const rows = doc.assistSteps.rows;
  let gap = 0, run = 0; for (const r of rows) { run = r.d ? run + 1 : 0; gap = Math.max(gap, run); }
  ok(rows.filter((r) => r.d).length > 250 && gap <= 25 && !rows.at(-1).d, 'most rows are differences, never more than 25 in a run', [rows.filter((r) => r.d).length, gap]);
  const check = async (label) => {
    let same = 0; const list = st.list().reverse();
    for (let i = 0; i < list.length; i++) if (await st.textOf(st.get(list[i].id)) === wrote[i]) same++;
    ok(same === 300, label, same);
  };
  await check('300 of 300 states rebuilt exactly');
  console.log('  list: ' + st.size + ' characters packed for 300 states of ' + wrote.at(-1).length + ' characters');
  doc = P.readPart(P.toJSON(doc));
  await check('the same after the file is saved and read again');
  ok(st.list().every((r) => !r.earlier), 'rows of this window are not "from an earlier session"');
  doc.assistSteps.rows[0].s = 'before';
  ok(st.list().at(-1).earlier === true, 'a row of another window is');
  // a part and its list are one document: another document has its own list, and coming back finds it (tabs)
  const first = doc; doc = P.newPart('Other');
  ok(st.list().length === 0, 'another part has its own, empty, list');
  doc = first;
  ok(st.list().length === 300, 'and the first one still has its list');
  ok(P.readPart(JSON.stringify({ ...JSON.parse(P.toJSON(doc)), assistSteps: { v: 1, rows: [{ id: 'x', at: 1, z: '<bad>' }] } })).assistSteps === undefined, 'a list that does not read is left out');
}

console.log('\n== a large mesh is kept once');
{
  const PK = await dev('assist-pack.js');
  const doc = JSON.parse(P.toJSON(part)); delete doc.assistSteps;
  doc.features.push({ id: 'f999', type: 'import', name: 'Import1', mesh: { nv: 1, nt: 1, v: 'A'.repeat(100000), i: 'B'.repeat(100000) } });
  const a = PK.snap(doc);
  ok(a.refs.size === 2 && a.text.length < 5000, 'the mesh is a reference in the state', [a.refs.size, a.text.length]);
  ok(PK.inflate(a.text, (h) => a.refs.get(h)).includes('A'.repeat(100000)), 'and comes back');
  const st = A.createSteps({ doc: () => doc });
  await st.note({ label: 'Assistant: n', text: a.text, refs: a.refs, keep: a.refs, h: PK.hashOf(a.text) });
  ok(!doc.assistSteps.blobs && st.size < 5000, 'while the part has the mesh the list does not write it again', st.size);
  doc.features.pop(); await st.sync(doc);
  ok(Object.keys(doc.assistSteps.blobs || {}).length === 2, 'taken away from the part, it goes into the list\'s own record', Object.keys(doc.assistSteps.blobs || {}));
}

console.log('\n== an assembly and a drawing');
{
  const PK = await dev('assist-pack.js'), AS = await dev('assembly.js');
  const asm = AS.newAssembly('Frame'), body = JSON.parse(P.toJSON(part)); delete body.assistSteps;
  const stack = [];
  const track2 = A.createTracker(A.createSteps({ doc: () => asm }), { part: () => part, undoTop: () => null, inStack: () => false, asm: { doc: () => asm, stack: () => stack } });
  const st = A.createSteps({ doc: () => asm });
  const t2 = A.createTracker(st, { part: () => part, undoTop: () => null, inStack: () => false, asm: { doc: () => asm, stack: () => stack } });
  const push = (label, fn) => { stack.push({ label }); t2.asmPushed(true); fn(); };
  const run = async (label, fn) => { const log = {}; await t2.run({ who: 'H', tool: 'assembly_insert', edit: true, log }, async () => push(label, fn)); await Promise.all(t2.flush(log)); await st.settled(); };
  const empty = PK.snap(asm).text;
  await run('Assistant: insert', () => AS.insertPart(asm, P.readPart(JSON.stringify(body))));
  await run('Assistant: move', () => { asm.instances[0].place[3] = 7; });
  ok(st.list().length === 2 && st.list()[0].k === 'a', 'one row for each assembly call', st.list());
  ok(await st.textOf(st.get(st.list()[1].id)) === empty, 'the first row holds the assembly before the insert');
  ok(AS.readAssembly(await st.textOf(st.get(st.list()[0].id))).instances.length === 1, 'the second holds it with the part in');
  const d = A.createSteps();
  await d.note({ label: 'Assistant: add view', text: '{}', k: 'd', within: 'Frame' });
  ok(d.list()[0].k === 'd' && d.list()[0].in === 'Frame', 'a drawing row, with the assembly\'s name');
}

console.log('\n== time on a part of 200 features');
const big = P.newPart('Big');
for (let i = 0; i < 100; i++) { const k = S.newSketch(); S.addRect(k, [i, 0], [i + 1, 1]); const s = P.addFeature(big, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: k }); P.addFeature(big, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth: 1 + i }); }
let t0 = performance.now(); let text; for (let i = 0; i < 10; i++) text = RP.snapshotText(big);
const taken = (performance.now() - t0) / 10;
t0 = performance.now(); const z = await RP.RC.packSnapshot(text);
console.log(`  200 features: ${text.length} characters; taking the text ${taken.toFixed(1)} ms per call (in the call), packing ${(performance.now() - t0).toFixed(1)} ms to ${z.length} characters (after it)`);
ok(taken < 200, 'taking the text is quick');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
