// MW.1669: a script builds a whole sub-assembly (parts, joints), and builds it again keeping ids. node tools/partcraft-test/test-asm-generated.mjs
import fs from 'node:fs';
const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url).href;
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL(DEV + 'lang/en.json'), 'utf8')) });
const { makeRuntime } = await import(DEV + 'cs-all.js');
const G = await import(DEV + 'asm-gen.js');
const A = await import(DEV + 'assembly.js');
const S = await import(DEV + 'asm-sub.js');
const K = await import(DEV + 'kernel.js');
const BOM = await import(DEV + 'bom.js');
let passed = 0, failed = 0;
const ok = (c, m) => { if (c) passed++; else { failed++; console.log('FAIL: ' + m); } };

const rt = makeRuntime({});
const engine = { run: (source, o) => rt.run(source, o) };
const script = (n) => fs.readFileSync(new URL(DEV + 'subassemblies/' + n), 'utf8');
const run = async (text, values = {}, lang = 'craft') => G.runScript(engine, { lang, text, values });
const opts = (r, text, gid = null, lang = 'craft') => ({ lang, text, title: 'Wardrobe', values: r.values, gid });

const examples = {
  'wardrobe.craft': [{}, { width: 1200, drawers: 2, doors: 3 }, { width: 600, height: 2400, drawers: 0, shelves: 5, doors: 1 }],
  'shelf-unit.craft': [{}, { width: 1800, shelves: 10 }, { height: 400, shelves: 1 }],
  'hinged-lid-frame.craft': [{}, { width: 1200, open: 100 }, { width: 100, depth: 100, height: 30, wall: 5, open: 0 }],
};
let M = null;
try { M = await (await import(new URL('../../public_html/assets/vendor/manifold-3d/current/manifold.js', import.meta.url).href)).default(); M.setup?.(); } catch (e) { console.log('(no mesh kernel here: ' + e.message.slice(0, 80) + ')'); }
for (const [file, sets] of Object.entries(examples)) for (const set of sets) {
  const text = script(file), r = await run(text, set);
  ok(r.ok, `${file} ${JSON.stringify(set)} runs: ${r.error?.message} line ${r.error?.line}`);
  if (!r.ok) continue;
  const asm = A.newAssembly('T');
  try {
    const made = G.applyRecord(asm, r.record, opts(r, text));
    const again = A.readAssembly(A.toJSON(asm));
    ok(again.subs[0].gen?.text === text && again.version === 43, `${file}: saved and read back with its recipe (version ${again.version})`);
    ok(!G.changedByHand(again, again.subs[0].id), `${file}: as built, nothing changed by hand`);
    if (M) {
      const builds = new Map(Object.entries(asm.parts).map(([pid, p]) => [pid, K.regenerate(p.part, M, { checkpoints: false })]));
      const bad = [...builds].filter(([, b]) => [...b.results.values()].some((x) => x.error || x.status === 'error'));
      ok(!bad.length, `${file}: every part builds`);
      const pl = A.placeAll(asm, builds);
      const probs = pl.problems.filter((p) => !p.free);
      ok(!probs.length, `${file}: no joint problems: ${probs.map((p) => p.message).join('; ')}`);
      // at rest every part stands where the script put it
      const off = r.record.parts.filter((p) => { const id = asm.subs[0].map.insts[made.group.gen.ids.insts[p.key]]; const want = G.placeMatrix(r.record.places[p.key]); const j = r.record.joints.find((q) => q.b === p.key && q.value); return !j && pl.world.get(id).some((v, i) => Math.abs(v - want[i]) > 1e-6); });
      ok(!off.length, `${file} ${JSON.stringify(set)}: parts stand where placed: ${off.map((p) => p.key)}`);
    }
  } catch (e) { ok(false, `${file} ${JSON.stringify(set)}: ${e.message}`); }
}

// ---- update keeps ids, lost keys, outside joints
const text = script('wardrobe.craft');
const r1 = await run(text);
const asm = A.newAssembly('U');
const { newPart, addFeature } = await import(DEV + 'part.js');
const post = G.partFromRecord({ key: 'post', name: 'Post', bodies: [{ kind: 'box', at: [0, 0, 0], size: [20, 20, 20] }] });
const outside = A.insertPart(asm, post);
const g = G.applyRecord(asm, r1.record, opts(r1, text)).group;
const idOf = (key, kind = 'insts') => asm.subs.find((x) => x.id === g.id).map[kind][asm.subs.find((x) => x.id === g.id).gen.ids[kind][key]];
const ids1 = Object.fromEntries(['side-left', 'drawer-1', 'drawer-3', 'door-1', 'shelf-1'].map((k) => [k, idOf(k)]));
const hinge1 = idOf('hinge-1', 'joints');
const face = (inst, o, n) => ({ inst, plane: { kind: 'fixed', o, n, x: [0, 0, 1] }, at: o });
const hand = A.addJoint(asm, 'rigid', face(ids1['side-left'], [0, 100, 0], [1, 0, 0]), face(outside.id, [20, 0, 0], [-1, 0, 0]));
const toDrawer = A.addJoint(asm, 'rigid', face(ids1['drawer-3'], [0, 0, 0], [1, 0, 0]), face(A.insertPart(asm, post, { pid: outside.part }).id, [20, 0, 0], [-1, 0, 0]));
const rows = BOM.bomRows(asm, new Map());
const qty = (n) => rows.find((x) => x.name === n)?.qty;
ok(qty('Side') === 2 && qty('Drawer') === 3 && qty('Door') === 2 && qty('Shelf') === 3, 'the parts list counts equal boards as one line: ' + rows.map((x) => x.name + '×' + x.qty).join(', '));
ok(!G.changedByHand(asm, g.id), 'a joint made from outside is not a change inside');
const r2 = await run(text, { width: 1200, drawers: 4 });
const lost2 = G.lostBy(asm, r2.record, opts(r2, text, g.id));
ok(lost2.length === 0, 'wider with a drawer more loses nothing: ' + lost2);
const u = G.applyRecord(asm, r2.record, opts(r2, text, g.id));
ok(Object.entries(ids1).every(([k, v]) => idOf(k) === v) && idOf('hinge-1', 'joints') === hinge1, 'keys that stay keep their ids');
ok(asm.joints.some((j) => j.id === hand.id) && u.lostJoints.length === 0 && idOf('drawer-4'), 'the hand-made joint stays; the new drawer is there');
ok(asm.subs.length === 1 && !G.changedByHand(asm, g.id), 'one group still, and as built');
const r3 = await run(text, { width: 1200, drawers: 2 });
const lost3 = G.lostBy(asm, r3.record, opts(r3, text, g.id));
ok(lost3.length === 1 && lost3[0] === toDrawer.name, 'the dialog can say which outside joint goes: ' + lost3);
const u3 = G.applyRecord(asm, r3.record, opts(r3, text, g.id));
ok(u3.lostJoints.length === 1 && !idOf('drawer-3') && asm.joints.some((j) => j.id === hand.id), 'a key that is gone removes its part and the joint to it');
// hand edits
asm.subs[0].ties[Object.keys(asm.subs[0].ties)[0]][12] += 5;
ok(G.changedByHand(asm, g.id), 'a board moved by hand is seen');
G.applyRecord(asm, r3.record, opts(r3, text, g.id));
ok(!G.changedByHand(asm, g.id), 'building again puts it back');
const pid = asm.instances.find((i) => i.id === idOf('side-left')).part;
asm.parts[pid].part.features[1].depth += 1;
ok(G.changedByHand(asm, g.id), 'an edited part is seen');
G.breakLink(asm, g.id);
ok(!asm.subs[0].gen && A.readAssembly(A.toJSON(asm)).version < 43, 'Break link leaves an ordinary sub-assembly');

// ---- the doors swing outward to their limit and the drawers slide out
if (M) {
  const d = A.newAssembly('Swing');
  const gg = G.applyRecord(d, r1.record, opts(r1, text)).group;
  const builds = new Map(Object.entries(d.parts).map(([p, q]) => [p, K.regenerate(q.part, M, { checkpoints: false })]));
  const at = (key) => gg.map.insts[gg.gen.ids.insts[key]];
  const jt = (key) => d.joints.find((j) => j.id === gg.map.joints[gg.gen.ids.joints[key]]);
  const mid = (key, p) => { const w = A.placeAll(d, builds).world.get(at(key)); return [w[0] * p[0] + w[4] * p[1] + w[8] * p[2] + w[12], w[2] * p[0] + w[6] * p[1] + w[10] * p[2] + w[14]]; };
  for (const [key, hinge, x] of [['door-1', 'hinge-1', 249], ['door-2', 'hinge-2', 250]]) {
    const z0 = mid(key, [x, 500, 9])[1];
    jt(hinge).angle = 90;
    ok(mid(key, [x, 500, 9])[1] > z0 + 150, key + ' swings toward the front: ' + z0 + ' → ' + mid(key, [x, 500, 9])[1]);
    jt(hinge).angle = 500;
    ok(A.jointValue(jt(hinge)) === 110, key + ' stops at 110°');
    jt(hinge).angle = 0;
  }
  const z0 = mid('drawer-2', [0, 0, 0])[1];
  jt('slide-2').offset = 1000;
  ok(Math.abs(mid('drawer-2', [0, 0, 0])[1] - z0 - 480) < 1e-6, 'a drawer slides out to its travel (480): ' + (mid('drawer-2', [0, 0, 0])[1] - z0));
}
// ---- a door of a sub-assembly that stands free beside other parts can still be pulled
if (M) {
  const D = await import(DEV + 'asm-drag-solve.js');
  const d = A.newAssembly('Free');
  A.insertPart(d, post);
  const gg = G.applyRecord(d, r1.record, opts(r1, text)).group;
  const builds = new Map(Object.entries(d.parts).map(([p, q]) => [p, K.regenerate(q.part, M, { checkpoints: false })]));
  const door = gg.map.insts[gg.gen.ids.insts['door-1']];
  const w = A.placeAll(d, builds).world.get(door);
  const local = [440, 900, 18], at = [0, 1, 2].map((k) => w[k] * local[0] + w[4 + k] * local[1] + w[8 + k] * local[2] + w[12 + k]);
  const res = D.solveDrag(d, builds, { inst: door, local, target: [at[0] - 300, at[1], at[2] + 300] });
  ok(!res.error && [...res.values.values()].some((v) => v.angle > 20), 'a free generated sub-assembly: the door follows a pull ' + JSON.stringify([...res.values]) + (res.error || ''));
}
// ---- errors name the line
const bad = await run(text.replace("asm_place('side-left', [x0 0 z0]);", "asm_place('nothing', [x0 0 z0]);"));
ok(!bad.ok && bad.error.line > 0 && /nothing/.test(bad.error.message), 'a failing script names its line: ' + bad.error?.line + ' ' + bad.error?.message);
const tooMany = await run(text, { height: 1200, drawers: 6 });
ok(!tooMany.ok && /drawers/.test(tooMany.error.message), 'the script can refuse values: ' + tooMany.error?.message);
ok(!(await run('x = 1')).ok, 'a script with no parts is refused');

// ---- the other languages
const lua = `-- input n = 2 in 1..4 step 1
cs.asm_part('base', 'Base') cs.asm_box('base', {0, 0, 0}, {100, 10, 100})
for i = 1, n do
  local k = 'arm-' .. i
  cs.asm_part(k, 'Arm') cs.asm_box(k, {0, 0, 0}, {50, 5, 10}) cs.asm_place(k, {0, 10 + i * 10, 0})
  cs.asm_joint('hinge', 'h-' .. i, 'base', k, 'at', {0, 10 + i * 10, 0}, 'axis', {0, 1, 0}, 'min', 0, 'max', 90)
end`;
const py = `def part(n=2):
    cs.asm_part('base', 'Base')
    cs.asm_box('base', [0, 0, 0], [100, 10, 100])
    for i in range(int(n)):
        k = 'arm-' + str(i)
        cs.asm_part(k, 'Arm')
        cs.asm_box(k, [0, 0, 0], [50, 5, 10])
        cs.asm_place(k, [0, 20 + i * 10, 0])
        cs.asm_joint('hinge', 'h-' + str(i), 'base', k, 'at', [0, 20 + i * 10, 0], 'axis', [0, 1, 0])
`;
const ts = `// input n = 2 in 1..4
asm_part('base', 'Base'); asm_box('base', [0, 0, 0], [100, 10, 100]);
for (let i = 0; i < n; i++) { const k = 'arm-' + i; asm_part(k, 'Arm'); asm_box(k, [0, 0, 0], [50, 5, 10]); asm_place(k, [0, 20 + i * 10, 0]); asm_joint('hinge', 'h-' + i, 'base', k, 'at', 'top front', 'atB', 'bottom'); }`;
for (const [lang, src] of [['lua', lua], ['python', py], ['ts', ts]]) {
  const r = await G.runScript(engine, { lang, text: src, values: { n: 3 } });
  ok(r.ok && r.record.parts.length === 4 && r.record.joints.length === 3, `${lang}: ${r.ok ? r.record.parts.length + ' parts' : r.error.message + ' line ' + r.error.line}`);
  if (r.ok) { try { G.applyRecord(A.newAssembly('L'), r.record, { lang, text: src, title: 'x', values: r.values }); ok(true, ''); } catch (e) { ok(false, lang + ': ' + e.message); } }
}
// ---- the assistant tools (they run in the open window; here with the Node runtime in place of the worker)
{
  const { GEN_TOOL_DEFS: D } = await import(DEV + 'asm-gen-tools.js');
  let live = A.newAssembly('Tools'), commits = 0;
  const ctx = { prefix: 'Assistant: ', asm: async () => live, liveAsm: () => live, commit: (l, fn) => { commits++; fn(); }, engine: () => ({ run: (s, o) => rt.run(s, o), stop() {} }), shipped: async (n) => script(n + '.craft') };
  await D[0].preview(ctx, { script: 'wardrobe' });
  ok(!live.instances.length && !commits, 'assembly_generate preview changes nothing');
  const a = await D[0].exec(ctx, { script: 'wardrobe', values: { drawers: 1 }, at: [100, 0, 0] });
  const b = await D[1].exec(ctx, { sub: a.sub.name, values: { drawers: 2, width: 1400 } });
  ok(commits === 2 && b.sub.id === a.sub.id && b.sub.parts === a.sub.parts + 1 && b.values.width === 1400 && b.values.doors === 2, 'assembly_generate then assembly_generated_set: one step each, the same group');
  const no = await D[1].exec(ctx, { sub: a.sub.id, values: { drawers: 99 } }).then(() => '', (e) => e.message);
  ok(/drawers=99/.test(no) && commits === 2, 'a value out of range is refused: ' + no);
  live.subs[0].ties[Object.keys(live.subs[0].ties)[0]][12] += 3;
  const hand = await D[1].exec(ctx, { sub: a.sub.id, values: { width: 900 } }).then(() => '', (e) => e.message);
  ok(/by hand/.test(hand), 'hand edits are not overwritten without discard_hand_edits');
}
// ---- the command line's values
ok(G.valuesFromText('craft', script('wardrobe.craft'), { drawers: '2' }).values.drawers === 2, 'command line values are typed by the declarations');
// ---- TypeScript: the part calls after asm_part are that part's history
if (M) {
  const src = `// input n = 2 in 1..3
for (let i = 0; i < n; i++) {
  const k = 'plate-' + i;
  asm_part(k, 'Plate');
  const s = part.sketch('front'); s.rect(0, 0, 100, 60); part.extrude(s, 8);
  asm_place(k, [0, 0, i * 30]);
}
asm_part('pin', 'Pin'); asm_box('pin', [0, 0, 0], [10, 10, 40]);
asm_joint('slider', 'pin-slide', 'plate-0', 'pin', 'at', 'front', 'axis', [0, 0, 1], 'min', 0, 'max', 20);
`;
  const r = await G.runScript(engine, { lang: 'ts', text: src, values: {}, kernel: M });
  ok(r.ok, 'ts part calls run: ' + r.error?.message + ' line ' + r.error?.line);
  if (r.ok) {
    const d = A.newAssembly('TS'); const g2 = G.applyRecord(d, r.record, { lang: 'ts', text: src, title: 'ts', values: r.values }).group;
    const plate = d.parts[d.instances[0].part].part;
    ok(plate.features.map((f) => f.type).join() === 'sketch,extrude' && Object.keys(d.parts).length === 2 && d.joints.length === 1, 'the plate has its sketch and extrude, both plates one part: ' + plate.features.map((f) => f.type) + ' ' + Object.keys(d.parts).length);
    const r2 = await G.runScript(engine, { lang: 'ts', text: src, values: { n: 3 }, kernel: M });
    const u = G.applyRecord(d, r2.record, { lang: 'ts', text: src, title: 'ts', values: r2.values, gid: g2.id });
    ok(u.added === 1 && !G.changedByHand(d, g2.id), 'built again with one plate more');
  }
}
console.log(`test-asm-generated: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
