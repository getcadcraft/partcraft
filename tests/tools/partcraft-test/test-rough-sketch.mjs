#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-rough-sketch.mjs — 0.16 MW.1598: an assistant's rough sketch: shape checks, the mesh of each kind, the state and the hold (no browser). */
const PC = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url);
const R = await import(new URL('rough-tools.js', PC));
const { guardRough } = await import(new URL('agents.js', PC));
let pass = 0, fail = 0;
const ok = (c, what) => { if (c) pass++; else { fail++; console.log('FAIL ' + what); } };
const throws = (fn, re, what) => { try { fn(); ok(false, what + ' (not refused)'); } catch (e) { ok(re.test(e.message), what + ': ' + e.message); } };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
const box = { box: { min: [0, 0, 0], max: [80, 50, 30] } };
const cyl = { cylinder: { from: [40, 25, 0], to: [40, 25, 30], r: 10 }, hole: true };
const sk = (shapes, more = {}) => ({ title: 'Box', shapes, ...more });

// checks
const good = R.checkSketch(sk([box, cyl], { sizes: [{ from: [0, 0, 0], to: [80, 0, 0], text: '80 mm' }] }));
ok(good.shapes.length === 2 && good.shapes[1].hole && good.sizes[0].text === '80 mm', 'a good sketch');
ok(R.checkSketch({ title: ' a\u0000\u202e b ' + 'x'.repeat(200), shapes: [box] }).title.length === 80, 'title cleaned and cut');
throws(() => R.checkSketch(sk(Array(61).fill(box))), /at most 60/, '61 shapes');
ok(R.checkSketch(sk(Array(60).fill(box))).shapes.length === 60, '60 shapes');
for (const bad of [NaN, Infinity, '1', null]) throws(() => R.checkSketch(sk([{ box: { min: [bad, 0, 0], max: [1, 1, 1] } }])), /finite number/, 'point ' + String(bad));
throws(() => R.checkSketch({ title: '', shapes: [box] }), /title/, 'no title');
throws(() => R.checkSketch(sk([])), /at least one/, 'no shapes');
throws(() => R.checkSketch(sk([{ ...box, ...cyl }])), /exactly one/, 'two kinds in one');
throws(() => R.checkSketch(sk([{ box: { min: [0, 0, 0], max: [0, 1, 1] } }])), /larger/, 'flat box');
throws(() => R.checkSketch(sk([{ cylinder: { from: [0, 0, 0], to: [0, 0, 0], r: 1 } }])), /same point/, 'no length');
throws(() => R.checkSketch(sk([{ cylinder: { from: [0, 0, 0], to: [0, 0, 1], r: 0 } }])), /radius/, 'no radius');
throws(() => R.checkSketch(sk([{ prism: { outline: [[0, 0], [10, 10], [10, 0], [0, 10]], plane: 'xy', from: 0, to: 5 } }])), /crosses|no area/, 'bow tie');
throws(() => R.checkSketch(sk([{ prism: { outline: [[0, 0], [1, 0]], plane: 'xy', from: 0, to: 5 } }])), /3 to 200/, 'two points');
throws(() => R.checkSketch(sk([{ line: { points: Array(201).fill([0, 0, 0]) } }])), /2 to 200/, '201 points');
throws(() => R.checkSketch(sk([box], { sizes: Array(21).fill({ from: [0, 0, 0], to: [1, 0, 0], text: 'a' }) })), /at most 20/, '21 sizes');

// meshes
const mesh = (s) => R.shapeMesh(R.checkSketch(sk([s])).shapes[0]);
const b = mesh(box);
ok(b.indices.length === 36 && near(R.meshVolume(b), 120000) && b.lines.length === 12 * 6, 'box: 12 triangles, its volume, 12 edges');
const c = mesh(cyl), poly = 0.5 * 48 * 100 * Math.sin(2 * Math.PI / 48) * 30;
ok(near(R.meshVolume(c), poly), 'cylinder volume ' + R.meshVolume(c) + ' ' + poly);
const L = [[0, 0], [30, 0], [30, 10], [20, 10], [10, 10], [10, 25], [0, 25]];   // an L with a point in the middle of a side
for (const plane of ['xy', 'xz', 'yz']) for (const [outline, from, to] of [[L, 0, 7], [[...L].reverse(), 7, 0]]) {
  const m = mesh({ prism: { outline, plane, from, to } });
  ok(near(R.meshVolume(m), 450 * 7), 'prism ' + plane + ' volume ' + R.meshVolume(m));
  const edges = new Map();
  for (let i = 0; i < m.indices.length; i += 3) for (let k = 0; k < 3; k++) { const e = m.indices[i + k] + '>' + m.indices[i + (k + 1) % 3]; edges.set(e, (edges.get(e) || 0) + 1); }
  ok([...edges].every(([e, n]) => n === 1 && edges.get(e.split('>').reverse().join('>')) === 1), 'prism ' + plane + ' is closed');
}
const ln = mesh({ line: { points: [[0, 0, 0], [1, 0, 0], [1, 1, 0]] } });
ok(!ln.indices.length && ln.lines.length === 12, 'line: two segments');
ok(JSON.stringify(R.sketchBox(good)) === JSON.stringify({ min: [0, 0, 0], max: [80, 50, 30] }), 'box of the sketch');

// state and hold, through the tools
const def = Object.fromEntries(R.ROUGH_TOOL_DEFS.map((d) => [d.name, d]));
ok(Object.keys(def).join() === 'rough_sketch_show,rough_sketch_answer,rough_sketch_clear' && R.ROUGH_TOOL_DEFS.every((d) => d.group === 'read'), 'the three tools, read group');
const store = R.createRoughStore();
let sig = 'a';
const ctx = { store, sig: () => sig };
const show = () => def.rough_sketch_show.exec(ctx, sk([box, cyl]));
const answer = (a = {}) => def.rough_sketch_answer.exec(ctx, a);
let calls = 0;
const change = guardRough({ name: 'x', group: 'edit', run: async () => ({ done: ++calls }) }, store);
ok((await answer()).state === 'removed', 'nothing shown yet');
const s1 = await show();
ok(s1.id && s1.shapes === 2 && s1.box.max[0] === 80, 'show returns id, shapes, box');
ok((await answer()).state === 'waiting', 'waiting');
await change.run({}); ok(calls === 1, 'nothing held while waiting');
store.change('make it taller');
for (let i = 0; i < 2; i++) { try { await change.run({}); ok(false, 'held'); } catch (e) { ok(/make it taller/.test(e.message) && /rough_sketch_answer/.test(e.message), 'held with the words: ' + e.message); } }
ok(calls === 1, 'the held tool did not run');
await change.run({}, { session: { person: true } }); await change.run({}, { session: { apply: true } });
ok(calls === 3, 'the person and Accept are not held');
const a1 = await answer();
ok(a1.state === 'change' && a1.note === 'make it taller', 'change with the words');
await change.run({}); ok(calls === 4, 'after it is read the call goes through');
const s2 = await show();
ok(s2.id !== s1.id && (await answer()).state === 'waiting', 'a second show replaces the first');
setTimeout(() => store.ok(), 30);
const t0 = Date.now();
ok((await answer({ wait: 5 })).state === 'ok' && Date.now() - t0 < 2000, 'wait returns when the person answers');
await change.run({}); ok(calls === 5, 'ok holds nothing');
await show(); store.remove('person');
ok((await answer()).state === 'removed', 'removed');
const n = await change.run({});
ok(n.done === 6 && /removed your rough sketch/.test(n.rough_sketch_notice), 'one notice after Remove');
ok(!(await change.run({})).rough_sketch_notice, 'only once');
await show(); store.change('thinner'); await show();
try { await change.run({}); ok(false, 'still held'); } catch (e) { ok(/thinner/.test(e.message), 'words not lost by a new show'); }
const a2 = await answer();
ok(a2.state === 'waiting' && a2.earlier_note === 'thinner', 'earlier words are returned');
await change.run({});
store.change('x'); sig = 'b';
const a3 = await answer();
ok(a3.state === 'removed' && !store.holdWords(), 'another file in front drops it');
await show(); ok((await def.rough_sketch_clear.exec(ctx, {})).removed && (await answer()).state === 'removed', 'clear');
await show(); const w = answer({ wait: 0.05 }); ok((await w).state === 'waiting', 'wait ends on time');
try { await def.rough_sketch_show.exec({ ...ctx, check: () => { throw new Error('A sketch is being edited.'); } }, sk([box])); ok(false, 'refused'); } catch (e) { ok(/sketch is being edited/.test(e.message), 'refused with a sketch open'); }

console.log('rough sketch: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
