/* MW.1686: program_run — one program builds or changes a part, with a report, checks, limits and a trial run. Node, no window (mesh kernel).
 * Run: node tools/partcraft-test/test-program-run.mjs */
import assert from 'node:assert/strict';
import { PartSession } from '../cli/headless/part.mjs';
import { programRun, runInProcess } from '../../public_html/assets/apps/partcraft/dev/program-run.js';
import { scriptPart, massOf } from '../../public_html/assets/apps/partcraft/dev/agents.js';
import { measureOf } from '../../public_html/assets/apps/partcraft/dev/look-tools.js';

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

const env = (s, extra = {}) => ({ prefix: 'Assistant: ', part: () => s.part, regen: () => s.regen(), built: async () => {},
  commit: (l, fn) => { s.hist.push(s.part, l); return fn(); }, undoDepth: () => s.hist.undoStack.length,
  squash: (k, l) => s.hist.squash(s.part, k, l), relabelUndo: (l) => { const e = s.hist.undoStack.at(-1); if (e) e.label = l; },
  undo: () => { s.undo(1, { any: true }); }, dropRedo: () => { s.hist.redoStack.length = 0; },
  holdRedo: () => { const r = s.hist.redoStack.slice(); return () => { s.hist.redoStack.length = 0; s.hist.redoStack.push(...r); }; },
  run: (src, o) => { const { model, params } = scriptPart(s.part, s.regen()); return runInProcess(src, { ...o, part: model || undefined, params }); }, ...extra });
const text = (s) => new TextDecoder().decode(s.save());

const PLATE = (range) => `const w = 80, d = 30, t = 6, count = 6;
const sk = part.sketch('top'); sk.rect(0, 0, w, d);
const plate = part.extrude(sk, t, { name: 'Plate' });
const pitch = (w - 12) / (count - 1);
const at: [number, number][] = [];
for (let i = 0; i < count; i++) at.push([6 + i * pitch, d / 2]);
part.hole({ on: plate, face: 'end', at, diameter: 5 });
part.expect.bodies(1);
part.expect.volume(${range});
part.expect.size('x', 79.9, 80.1, 'Plate');
part.expect.noFailedStep();
print('pitch', pitch);
return { pitch };
`;

// (a) a loop, a plate and a row of 6 holes, the checks hold; one Undo removes it all
const s = await PartSession.blank('P');
const empty = text(s);
const a = await programRun(env(s), { source: PLATE('13000, 14400') });
ok(a.ok && !a.undone, JSON.stringify(a));
ok(a.steps.length === 4 && a.steps.every((x) => x.change === 'added'), 'four steps listed');
ok(a.bodies.length === 1 && a.bodies[0].closed && a.bodies[0].volume > 13000 && a.bodies[0].volume < 14400, 'one closed body in range');
ok(a.checks.length === 4 && a.checks.every((c) => c.ok), 'checks pass');
ok(a.printed[0] === 'pitch 13.6' && a.value.pitch === 13.6, 'printed and value');
ok(s.hist.undoStack.length === 1 && s.hist.undoStack[0].label === 'Assistant: program (4 steps)', 'one undo step');
const built = text(s);
s.undo(1, { any: true });
ok(s.part.features.length === 0 && text(s) === empty, 'one Undo removes all of it');

// (b) a volume range that cannot hold: the check is named with both numbers, nothing kept
const b = await programRun(env(s), { source: PLATE('1, 2') });
ok(!b.ok && b.undone, 'refused');
const bad = b.checks.find((c) => !c.ok);
ok(bad.check === 'volume' && bad.expected === 'between 1 and 2' && bad.found > 13000 && bad.line === 9, JSON.stringify(bad));
ok(text(s) === empty && s.hist.undoStack.length === 0, 'nothing kept');

// (c) two type errors, with their lines; nothing kept
const c = await programRun(env(s), { source: "const a = 1;\nconst b = 2;\nconst x: number = 'one';\nconst d = 4;\nconst e = 5;\nconst f = 6;\npart.extrude(1, 2);\n" });
ok(!c.ok && c.undone && c.errors.some((e) => e.line === 3) && c.errors.some((e) => e.line === 7), JSON.stringify(c.errors));
ok(text(s) === empty, 'nothing kept');
// a run-time error carries its line
const r = await programRun(env(s), { source: "const k = 2;\nif (k > 1) throw new Error('boom ' + k);\n" });
ok(!r.ok && r.errors[0].line === 2 && /boom 2/.test(r.errors[0].message), JSON.stringify(r.errors));

// (d) an endless loop is stopped at the time limit
const t0 = Date.now();
const d = await programRun(env(s), { source: "part.sketch('top').rect(0,0,5,5);\nlet i = 0;\nwhile (true) { i++; }\n", time_limit_s: 2 });
ok(!d.ok && d.undone && d.timed_out && /time limit of 2 s/.test(d.errors[0].message), JSON.stringify(d));
ok(Date.now() - t0 < 30000 && text(s) === empty, 'stopped, nothing kept');

// (e) preview: the full report, nothing kept, Redo kept
await programRun(env(s), { source: PLATE('13000, 14400') });
s.undo(1, { any: true });
const redo = s.hist.redoStack.length;
const e = await programRun(env(s), { source: PLATE('13000, 14400'), preview: true });
ok(e.ok && e.undone && e.preview && e.steps.length === 4 && e.bodies.length === 1 && e.checks.every((x) => x.ok), JSON.stringify(e));
ok(text(s) === empty && s.hist.undoStack.length === 0 && s.hist.redoStack.length === redo, 'nothing kept, redo untouched');

// (f) a program that changes existing steps: a parameter and a feature value
const f0 = await programRun(env(s), { source: "part.params.add('w', 40);\nconst sk = part.sketch('top'); sk.rect(0, 0, 40, 20);\npart.extrude(sk, 5, { name: 'Block', equations: { depth: 'w / 8' } });\n" });
ok(f0.ok, JSON.stringify(f0));
const f = await programRun(env(s), { source: "part.param('w').set(80);\npart.expect.parameter('w', 79, 81);\npart.expect.volume(7999, 8001);\n" });
ok(f.ok && f.steps.some((x) => x.name === 'Block' && x.change === 'changed'), JSON.stringify(f));
const g = await programRun(env(s), { source: "part.step('Block', 'extrude').set({ depth: 7 }, { equations: { depth: null } });\n" });
ok(g.ok && g.steps.some((x) => x.name === 'Block' && x.change === 'changed'), JSON.stringify(g));
ok(Math.abs(g.bodies[0].volume - massOf(s.part, s.regen()).volume) < 1e-3, 'volume as mass properties measures it');
// the existing measure tool afterwards: the end faces are 40 × 20 = 800 mm² and stand 7 mm apart, and area × distance is the volume in the report
const names = s.regen().faces.map((x) => x?.name).filter(Boolean);
const top = measureOf(s.regen(), names.find((x) => /end/i.test(x)), names.find((x) => /start/i.test(x)));
ok(Math.abs(top.a.area * top.between.distance - g.bodies[0].volume) < 1e-3, 'the measure tool agrees: ' + JSON.stringify([names, top]));

// a failed step keeps nothing and says which; more than 200 steps says the number; values; checks alone
const beforeBad = text(s);
const h = await programRun(env(s), { source: "part.hole({ on: part.step('Block'), face: 'nothing', at: [[1,1]], diameter: 3 });\n" });
ok(!h.ok && h.undone && h.step_errors.length >= 1 && text(s) === beforeBad, JSON.stringify(h));
const many = await programRun(env(s), { source: "for (let i = 0; i < 201; i++) part.params.add('p' + i, 1);\n" });
ok(!many.ok && /200/.test(many.errors[0].message) && text(s) === beforeBad, JSON.stringify(many.errors));
const v = await programRun(env(s), { source: "declare const size: number;\nreturn size * 2;\n", values: { size: 21 } });
ok(v.ok && v.value === 42 && !v.undo, JSON.stringify(v));
const only = await programRun(env(s), { source: "part.expect.bodies(2);\n" });
ok(!only.ok && only.checks[0].found === 1 && text(s) === beforeBad, JSON.stringify(only));
await assert.rejects(() => programRun(env(s, { mode: () => 'assembly' }), { source: 'print(1)' }), /assembly/); n++;
await assert.rejects(() => programRun(env(s, { mode: () => 'sketch' }), { source: 'print(1)' }), /sketch/); n++;
ok(built.length > empty.length, 'sanity');
console.log('test-program-run: ' + n + ' checks passed');
