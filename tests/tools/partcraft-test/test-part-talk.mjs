// MW.1447: the conversation kept with the part (part-talk.js, talk-tools.js, assist-steps onKept, restore points). Node, no browser.
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev');
const imp = (f) => import(pathToFileURL(path.join(DEV, f)).href);
const TK = await imp('part-talk.js');
const { TALK_TOOL_DEFS, OFF_REASON } = await imp('talk-tools.js');
const P = await imp('part.js');
const RP = await imp('restore-pc.js');
const AS = await imp('assist-steps.js');

let ok = 0, bad = 0;
const test = async (name, fn) => { try { await fn(); ok++; } catch (e) { bad++; console.log('FAIL', name, '\n ', e.message); } };
const step = (label, extra = {}) => ({ label, tool: 'feature_add', at: '2026-12-23T08:00:00.000Z', ...extra });

await test('a part without the key is read and written byte for byte as before', () => {
  const a = P.toJSON(P.newPart());
  const part = P.readPart(a);
  assert.equal(part.talk, undefined);
  assert.equal(P.toJSON(part), a);
  assert.equal(P.toJSON(P.readPart({ ...JSON.parse(a), talk: { keep: false, turns: [] } })), a);
});

await test('the tick and the turns are kept through save and open', () => {
  const part = P.newPart();
  TK.setKeep(part, true);
  assert.deepEqual(P.readPart(P.toJSON(part)).talk, { keep: true, turns: [] });
  const t = TK.addTurn(part, { who: 'Helper', asked: 'add a hole\nin the middle', answered: 'Done.', steps: [step('Hole 6 mm', { point: 'pabc1' })] });
  const back = P.readPart(P.toJSON(part)).talk;
  assert.equal(back.turns.length, 1);
  assert.deepEqual(back.turns[0], t);
  assert.equal(back.turns[0].asked, 'add a hole\nin the middle');
  TK.setKeep(part, false);
  assert.equal(part.talk.keep, false);
  assert.equal(part.talk.turns.length, 1);
  TK.clearTalk(part);
  assert.equal(part.talk, undefined);
});

await test('cleaning and limits', () => {
  assert.equal(TK.cleanTalk(null), null);
  assert.equal(TK.cleanTalk({ keep: 'yes', turns: 'x' }), null);
  const long = TK.cleanTalk({ keep: true, turns: [{ who: 'a\u202eb' + 'x'.repeat(99), asked: 'y'.repeat(9000), answered: 'ok\u0000', steps: [{ label: 'L'.repeat(900), point: '<b>' }, { nope: 1 }, ...Array.from({ length: 70 }, (_, i) => step('s' + i))] }, { asked: '' }, 7] });
  assert.equal(long.turns.length, 1);
  const t = long.turns[0];
  assert.equal(t.asked.length, 8000);
  assert.ok(t.asked.endsWith(TK.CUT));
  assert.equal(t.answered, 'ok ');
  assert.ok(t.who.length <= 40 && !t.who.includes('\u202e'));
  assert.equal(t.steps.length, 50);
  assert.equal(t.steps.at(-1).label, 's69');
  assert.ok(!t.steps.some((s) => s.point));
  const many = TK.cleanTalk({ keep: true, dropped: 3, turns: Array.from({ length: 2005 }, (_, i) => ({ id: 't1', asked: 'n' + i })) });
  assert.equal(many.turns.length, 2000);
  assert.equal(many.dropped, 8);
  assert.equal(new Set(many.turns.map((x) => x.id)).size, 2000);
  assert.equal(many.turns[0].asked, 'n5');
  const part = { talk: many };
  TK.addTurn(part, { asked: 'one more' });
  assert.equal(part.talk.turns.length, 2000);
  assert.equal(part.talk.dropped, 9);
});

await test('add, steps, find, remove, text', () => {
  const part = P.newPart();
  TK.setKeep(part, true);
  assert.equal(TK.addTurn(part, {}), null);
  const a = TK.addTurn(part, { who: 'H', asked: 'Add a 6 mm hole', answered: 'Added it', at: 0 });
  const b = TK.addTurn(part, { who: 'H', asked: 'Make it bigger', answered: 'Now 8 MM', at: 1000 });
  TK.addSteps(part, a.id, [step('Hole1 added')]);
  assert.deepEqual(TK.findTurns(part, '8 mm').map((x) => x.id), [b.id]);
  assert.deepEqual(TK.findTurns(part, 'hole ADD').map((x) => x.id), [a.id]);
  assert.equal(TK.findTurns(part, '  ').length, 2);
  const text = TK.talkText(part, { title: 'T' });
  assert.ok(text.indexOf('Add a 6 mm hole') < text.indexOf('Make it bigger'));
  assert.ok(text.includes('- Hole1 added') && text.startsWith('T\n'));
  assert.ok(TK.removeTurn(part, a.id));
  assert.ok(!TK.removeTurn(part, 'tnone'));
  assert.equal(part.talk.turns.length, 1);
});

await test('steps are held and go under the next turn of the same assistant, else become a turn after the wait', () => {
  const timers = new Map(); let n = 0, writes = 0;
  const run = () => { for (const [k, f] of [...timers]) { timers.delete(k); f(); } };
  const hold = TK.createHold({ write: (p, fn) => { writes++; fn(); }, setTimer: (f) => { timers.set(++n, f); return n; }, clearTimer: (h) => timers.delete(h) });
  const part = P.newPart();
  hold.step(part, 'H', step('off'));
  assert.equal(hold.pending(part), 0);
  TK.setKeep(part, true);
  hold.step(part, 'H', step('one'));
  hold.step(part, 'Other', step('theirs'));
  const t = hold.handIn(part, { who: 'H', asked: 'q', answered: 'a' });
  assert.deepEqual(t.steps.map((s) => s.label), ['one']);
  assert.equal(hold.pending(part), 1);
  assert.equal(timers.size, 1);
  run();
  const other = part.talk.turns.at(-1);
  assert.deepEqual([other.who, other.asked, other.answered, other.steps.map((s) => s.label)], ['Other', '', '', ['theirs']]);
  // saved in between: the steps are in the file at once, and the turn handed in later fills that turn
  hold.step(part, 'H', step('two'));
  hold.flush(part);
  assert.equal(part.talk.turns.length, 3);
  assert.equal(P.readPart(P.toJSON(part)).talk.turns.at(-1).steps[0].label, 'two');
  hold.step(part, 'H', step('three'));
  const full = hold.handIn(part, { who: 'H', asked: 'q2', answered: 'a2' });
  assert.equal(part.talk.turns.length, 3);
  assert.deepEqual([full.asked, full.steps.map((s) => s.label)], ['q2', ['two', 'three']]);
  assert.equal(timers.size, 0);
  hold.step(part, 'H', step('gone'));
  hold.drop(part);
  run();
  assert.equal(part.talk.turns.length, 3);
  assert.ok(writes > 0);
});

await test('restore points hold no conversation and going back keeps it', async () => {
  const part = P.newPart();
  TK.setKeep(part, true);
  TK.addTurn(part, { asked: 'SECRET-WORDS' });
  assert.ok(!RP.snapshotText(part).includes('SECRET-WORDS'));
  const before = RP.snapshotText(part);
  TK.addTurn(part, { asked: 'later' });
  RP.putBack(part, before);
  assert.equal(part.talk.turns.length, 2);
  const h = new P.History();
  h.push(part, 'rename'); part.name = 'Other';
  h.adopt(part, () => TK.addTurn(part, { asked: 'third' }));
  h.undo(part);
  assert.equal(part.talk.turns.length, 3);
  assert.notEqual(part.name, 'Other');
  h.redo(part);
  assert.equal(part.talk.turns.length, 3);
});

await test('the tracker tells of each kept step', async () => {
  const seen = [], stack = [], part = P.newPart();
  const tr = AS.createTracker(AS.createSteps(), { part: () => part, undoTop: () => stack.at(-1) ?? null, inStack: (e) => stack.includes(e) });
  tr.onKept((s) => seen.push(s));
  const commit = tr.wrap((label, fn) => { stack.push({ label }); fn(); });
  const log = {};
  await tr.run({ who: 'H', tool: 'x', log }, async () => commit('Assistant: add Hole1', () => {}));
  await Promise.all(tr.flush(log));
  assert.equal(seen.length, 1);
  assert.deepEqual([seen[0].who, seen[0].did, seen[0].tool, typeof seen[0].id], ['H', 'add Hole1', 'x', 'string']);
});

await test('the tools: off says where the tick is, keep, list, state', async () => {
  const part = P.newPart();
  const ctx = { part: () => part, handIn: async (d) => TK.addTurn(part, d) };
  const tool = Object.fromEntries(TALK_TOOL_DEFS.map((d) => [d.name, d]));
  await assert.rejects(tool.conversation_keep.exec(ctx, { asked: 'a', answered: 'b' }, 'H'), (e) => e.message === OFF_REASON && /Settings › Assistants/.test(e.message));
  assert.equal(part.talk, undefined);
  assert.deepEqual(await tool.conversation_state.exec(ctx, {}), { on: false, turns: 0, dropped: 0 });
  TK.setKeep(part, true);
  await assert.rejects(tool.conversation_keep.exec(ctx, { asked: ' ', answered: '' }, 'H'));
  for (let i = 0; i < 25; i++) await tool.conversation_keep.exec(ctx, { asked: 'q' + i, answered: 'a' }, 'H');
  const l = await tool.conversation_list.exec(ctx, {});
  assert.deepEqual([l.count, l.from, l.turns.length, l.turns.at(-1).asked, l.turns[0].assistant], [25, 5, 20, 'q24', 'H']);
  assert.equal((await tool.conversation_list.exec(ctx, { find: 'q7' })).turns.length, 1);
  assert.equal((await tool.conversation_list.exec(ctx, { from: 0, limit: 2 })).turns[1].asked, 'q1');
  assert.deepEqual(TALK_TOOL_DEFS.map((d) => d.group), ['edit', 'read', 'read', 'read']);
});

await test('findAcross (MW.1448): the same part placed twice once, sub-assembly places, unloaded, newest first, limits', () => {
  const mk = (name, keep, ...turns) => { const p = P.newPart(name); if (keep) TK.setKeep(p, true); for (const [asked, at] of turns) TK.addTurn(p, { asked, answered: 'ok', at }); return p; };
  const bracket = mk('Bracket', true, ['8 mm hole because of the M8 bolt', '2026-12-23T08:00:00Z']);
  const plate = mk('Plate', true, ['thicker plate', '2026-12-23T09:00:00Z']);
  const block = mk('Block', false);
  const items = [{ name: 'Bracket', path: '', part: bracket }, { name: 'Bracket', path: 'Gearbox / Lid', part: bracket }, { name: 'Plate', path: 'Gearbox / Lid / Inner / Deep', part: plate }, { name: 'Block', path: '', part: block }];
  const r = TK.findAcross(items, 'm8');
  assert.deepEqual([r.found, r.hits[0].partName, r.hits[0].placed, r.hits[0].paths, r.parts, r.withTalk, r.turns], [1, 'Bracket', 2, ['', 'Gearbox / Lid'], 3, 2, 2]);
  assert.deepEqual(TK.findAcross(items, '').hits.map((h) => h.partName), ['Plate', 'Bracket']);
  assert.equal(TK.findAcross(items, '').hits[0].path, 'Gearbox / Lid / Inner / Deep');
  const none = TK.findAcross(items, 'zebra');
  assert.deepEqual([none.hits.length, none.parts, none.withTalk], [0, 3, 2]);
  assert.deepEqual(TK.findAcross(items, '', { part: 'plat' }).hits.map((h) => h.partName), ['Plate']);
  // two definitions of one file (two configurations) are one part; a part with no loaded copy is not read
  const twin = TK.findAcross([...items, { name: 'Bracket', path: '', part: P.readPart(P.toJSON(bracket)) }], 'm8');
  assert.deepEqual([twin.found, twin.parts, twin.hits[0].placed], [1, 3, 3]);
  const un = TK.findAcross(items.map((i) => (i.part === plate ? { ...i, unread: true } : i)), '');
  assert.deepEqual([un.found, un.parts, un.withTalk, un.notRead], [1, 3, 1, 1]);
  const many = mk('Many', true); for (let i = 0; i < 130; i++) TK.addTurn(many, { asked: 'q' + i, answered: 'a', at: '2026-12-23T08:00:00Z' });
  const m = [{ name: 'Many', path: '', part: many }];
  assert.deepEqual([TK.findAcross(m).hits.length, TK.findAcross(m).hits[0].turn.asked, TK.findAcross(m, '', { limit: 1000 }).hits.length, TK.findAcross(m).found], [20, 'q129', 100, 130]);
});

await test('conversation_find (MW.1448): the open part, or the placed parts of an assembly', async () => {
  const tool = Object.fromEntries(TALK_TOOL_DEFS.map((d) => [d.name, d]));
  assert.equal(tool.conversation_find.group, 'read');
  const part = P.newPart('Bracket'); TK.setKeep(part, true); TK.addTurn(part, { asked: 'M8 bolt', answered: 'ok' });
  const before = P.toJSON(part);
  const alone = await tool.conversation_find.exec({ part: () => part }, { find: 'm8' });
  assert.deepEqual([alone.searched, alone.found, alone.hits[0].part, alone.hits[0].placed_times], ['part', 1, 'Bracket', undefined]);
  const asm = await tool.conversation_find.exec({ part: () => part, items: () => [{ name: 'Bracket', path: '', part }, { name: 'Bracket', path: '', part }, { name: 'Other', path: '', part: P.newPart('Other') }] }, { find: 'M8' });
  assert.deepEqual([asm.searched, asm.found, asm.hits[0].placed_times, asm.parts], ['assembly', 1, 2, { total: 2, keep_a_conversation: 1, keep_none: 1, not_loaded: 0 }]);
  assert.equal(P.toJSON(part), before);
});

// ---- 0.16 MW.1502: an assembly keeps a conversation of its own; sub-assemblies carry their file's
const A = await imp('assembly.js');
const SUB = await imp('asm-sub.js');
const GK = await imp('asm-geo-key.js');
const box = (name) => { const p = P.newPart(name); return p; };
const fileAsm = (name, partName, asked) => { const a = A.newAssembly(name); A.insertPart(a, box(partName)); if (asked) a.talk = { keep: true, turns: [] }, TK.addTurn(a, { asked, answered: 'ok', at: '2026-12-23T08:00:00Z' }); return a; };

await test('asm.talk: absent stays absent, kept through save, open, undo and redo; a part\'s talk is no shape change', () => {
  const a = fileAsm('Top', 'Base');
  const bytes = A.toJSON(A.readAssembly(A.toJSON(a)));
  assert.equal(A.readAssembly(bytes).talk, undefined);
  assert.equal(A.toJSON(A.readAssembly(JSON.stringify({ ...JSON.parse(bytes), talk: { keep: false, turns: [] } }))), bytes);
  const hist = new P.History();
  hist.push(a, 'Rename'); a.name = 'Renamed';
  hist.adopt(a, () => { TK.setKeep(a, true); TK.addTurn(a, { asked: 'why the cover clears', answered: 'ok', steps: [step('Insert')] }); });
  assert.equal(A.readAssembly(A.toJSON(a)).talk.turns[0].steps[0].label, 'Insert');
  assert.equal(hist.undoStack.length, 1);
  hist.undo(a); assert.deepEqual([a.name, a.talk.turns.length], ['Top', 1]);
  hist.redo(a); assert.deepEqual([a.name, a.talk.turns.length], ['Renamed', 1]);
  const part = P.newPart('x'), key = GK.geoKey(part);
  TK.setKeep(part, true); TK.addTurn(part, { asked: 'q', answered: 'a' });
  assert.equal(GK.geoKey(part), key);
});

await test('sub-assemblies carry their file\'s conversation: insert, nest, save, update, extract, copy, dissolve', () => {
  const inner = fileAsm('Inner', 'Pin', 'inner reason');
  const mid = fileAsm('Mid', 'Plate', 'mid cover');
  SUB.insertSub(mid, inner);
  const top = fileAsm('Top', 'Base');
  const g = SUB.insertSub(top, mid);
  assert.deepEqual(top.subs.map((x) => x.talk?.turns[0].asked), ['mid cover', 'inner reason']);
  const back = A.readAssembly(A.toJSON(top));
  assert.deepEqual(back.subs.map((x) => x.talk?.turns[0].asked), ['mid cover', 'inner reason']);
  const out = SUB.extractSub(back, g.id);
  assert.equal(out.talk.turns[0].asked, 'mid cover');
  assert.equal(A.readAssembly(A.toJSON(out)).subs[0].talk.turns[0].asked, 'inner reason');
  const newer = A.readAssembly(A.toJSON(mid)); TK.addTurn(newer, { asked: 'later', answered: 'ok' });
  assert.equal(SUB.sameTalk(back, g.id, newer), false);
  SUB.updateSub(back, g.id, newer);
  assert.deepEqual(SUB.subById(back, g.id).talk.turns.map((x) => x.asked), ['mid cover', 'later']);
  assert.equal(SUB.sameTalk(back, g.id, newer), true);
  const copy = SUB.copySub(back, g.id);
  assert.equal(copy.talk.turns.length, 2);
  const info = { name: back.name, own: back, subs: back.subs.filter((x) => x.talk).map((x) => ({ name: x.name, path: x.name, holder: x })) };
  const rows = TK.assemblyRows(info).subs;
  assert.deepEqual(rows.map((r) => r.placed), [2, 2], 'two occurrences of one file are searched once');
  assert.equal(TK.findInAssembly(info, [], 'cover').found, 1);
  SUB.dissolveSub(back, copy.id, new Map());
  assert.equal(SUB.subById(back, copy.id), null);
  assert.equal(TK.assemblyRows({ own: back, subs: back.subs.map((x) => ({ name: x.name, path: '', holder: x })) }).subs.find((r) => r.holder.talk.turns[0].asked === 'mid cover').placed, 1);
});

await test('the conversation tools in an assembly: keep, list, state and find (assembly, sub, part, in that order)', async () => {
  const tool = Object.fromEntries(TALK_TOOL_DEFS.map((d) => [d.name, d]));
  const sub = fileAsm('Lid', 'Cap', 'the cover sits flush');
  const asm = fileAsm('Top', 'Base');
  const g = SUB.insertSub(asm, sub);
  const part = P.newPart('Bracket'); TK.setKeep(part, true); TK.addTurn(part, { asked: 'cover hole', answered: 'ok' });
  const info = () => ({ name: asm.name, own: asm, subs: [{ name: g.name, path: g.name, holder: g }] });
  const ctx = { part: () => asm, assembly: info, items: () => [{ name: 'Bracket', path: '', part }], handIn: async (d) => TK.addTurn(asm, d) };
  await assert.rejects(() => tool.conversation_keep.exec(ctx, { asked: 'x', answered: 'y' }, 'H'), /this assembly/);
  TK.setKeep(asm, true);
  const kept = await tool.conversation_keep.exec(ctx, { asked: 'move it so the cover clears', answered: 'moved' }, 'H');
  assert.deepEqual([kept.kept, kept.of, kept.turns], [true, 'assembly', 1]);
  assert.equal((await tool.conversation_state.exec(ctx)).of, 'assembly');
  assert.deepEqual([(await tool.conversation_list.exec(ctx, {})).of, (await tool.conversation_list.exec(ctx, {})).count], ['assembly', 1]);
  const r = await tool.conversation_find.exec(ctx, { find: 'cover' });
  assert.deepEqual([r.found, r.hits.map((h) => h.in), r.hits[1].path, r.hits[2].part], [3, ['assembly', 'sub', 'part'], g.name, 'Bracket']);
  assert.deepEqual((await tool.conversation_find.exec(ctx, { find: 'cover', where: 'assembly' })).hits.map((h) => h.in), ['assembly', 'sub']);
  assert.deepEqual((await tool.conversation_find.exec(ctx, { find: 'cover', part: 'brack' })).hits.map((h) => h.in), ['part']);
  assert.equal(TK.placeName(['A<1>', 'A<1> / B<1>']), 'A<1> / B<1>');
});

await test('assembly steps made during a changing call are told once; a read call, a taken-back step and a person are not', async () => {
  const doc = {}, stack = [], told = [];
  const tr = AS.createTracker(AS.createSteps(), { part: () => null, undoTop: () => null, inStack: () => false, asm: { doc: () => doc, stack: () => stack } });
  tr.onKept((s) => told.push(s));
  const log = {};
  await tr.run({ who: 'H', tool: 'assembly_group', edit: true, log }, async () => { stack.push({ label: 'Assistant: Group' }); });
  tr.flush(log);
  await tr.run({ who: 'H', tool: 'assembly_describe', edit: false, log }, async () => { stack.push({ label: 'by hand' }); });
  tr.flush(log);
  await tr.run({ who: 'H', tool: 'x', edit: true, log }, async () => { stack.push({ label: 'gone' }); stack.pop(); });
  tr.flush(log);
  stack.push({ label: 'person' }); tr.asmPushed(false); tr.flush({ tool: 'ui_run' });
  stack.push({ label: 'Insert copy' }); tr.asmPushed(true); tr.flush({ tool: 'ui_run', client: 'H' });
  assert.deepEqual(told.map((s) => [s.did, s.tool, s.who, s.asm === doc]), [['Group', 'assembly_group', 'H', true], ['Insert copy', 'ui_run', 'H', true]]);
});

console.log(`${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
