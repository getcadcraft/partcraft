#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-asm-order.mjs — 0.16 MW.1588: the build order of an assembly (asm-order.js), mesh kernel.
 * A base, two posts joined to it, a plate joined to the posts and four screws through the plate (found from the shapes, a hole
 * set, or rigid joints alone), washers and nuts, a sub-assembly, an unjoined part, a loose screw, and a changed order.
 *   node tools/partcraft-test/test-asm-order.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

export async function makeOrderKit(M) {
  const I18N = await import(DEV + 'i18n.js');
  I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
  const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), A = await import(DEV + 'assembly.js');
  const SP = await import(DEV + 'stdparts.js'), V = await import(DEV + 'vec.js'), O = await import(DEV + 'asm-order.js'), F = await import(DEV + 'fastener-stack.js');
  const prism = (name, w, d, h, holes = []) => {
    const part = P.newPart(name);
    const sk = S.newSketch(); S.addRect(sk, [-w / 2, -d / 2], [w / 2, d / 2]);
    for (const [x, y, r] of holes) S.addCircle(sk, [x, y], r);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: h });
    return part;
  };
  const buildsOf = (asm) => new Map(Object.entries(asm.parts).map(([pid, p]) => [pid, K.regenerate(P.readPart(p.part), M, { checkpoints: false })]));
  const at = (x, y, z) => V.translation([x, y, z]);
  const end = (inst, o, up) => ({ inst, plane: { kind: 'fixed', o, n: [0, up ? 1 : -1, 0] }, at: o });
  const holes4 = [[-30, -5], [-30, 5], [30, -5], [30, 5]];
  /** base 100 × 30 × 10, posts 12 × 20 × 40 at x = ±30, plate 100 × 30 × 5 on the posts, screws through it. */
  function table({ screws = 'shape', sub = false } = {}) {
    const asm = A.newAssembly('Table');
    const base = A.insertPart(asm, prism('base', 100, 30, 10));
    const postPart = prism('post', 12, 20, 40, [[0, -5, 1.25], [0, 5, 1.25]]);
    const post1 = A.insertPart(asm, postPart), post2 = A.insertPart(asm, null, { pid: post1.part });
    const plate = A.insertPart(asm, prism('plate', 100, 30, 5, holes4.map(([x, y]) => [x, y, 1.7])));
    A.addJoint(asm, 'rigid', end(base.id, [-30, 10, 0], true), end(post1.id, [0, 0, 0], false));
    A.addJoint(asm, 'rigid', end(base.id, [30, 10, 0], true), end(post2.id, [0, 0, 0], false));
    A.addJoint(asm, 'rigid', end(post1.id, [0, 40, 0], true), end(plate.id, [-30, 0, 0], false));
    A.addJoint(asm, 'rigid', end(post2.id, [0, 40, 0], true), end(plate.id, [30, 0, 0], false));
    const screwPart = SP.makeTemplate('iso4017', 'M3');
    const fasteners = [];
    let spid = null;
    for (const [x, z] of holes4) {
      const s = A.insertPart(asm, spid ? null : screwPart, { pid: spid, place: at(x, 55, z) });
      spid = s.part; fasteners.push(s);
    }
    if (screws === 'joints') fasteners.forEach((s, k) => A.addJoint(asm, 'rigid', end(plate.id, [holes4[k][0], 5, holes4[k][1]], true), end(s.id, [0, 0, 0], false)));
    if (screws === 'holeset') {
      asm.holeSets = [{ id: 'h' + asm.seq++, inst: plate.id, repeat: null, items: [{ insts: fasteners.map((s) => s.id), rel: fasteners.map((s, k) => at(holes4[k][0], 5, holes4[k][1])), sig: '' }] }];
      for (const s of fasteners) s.hs = asm.holeSets[0].id;
    }
    return { asm, base, post1, post2, plate, fasteners };
  }
  return { A, V, O, F, K, P, SP, prism, buildsOf, table, at, end };
}

export async function runAsmOrderTests({ ok, section, M = null }) {
  if (!M) { const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')); M = await Module(); M.setup(); }
  const kit = await makeOrderKit(M);
  const { A, V, O, F, SP, prism, buildsOf, table, at, end } = kit;
  const run = (asm, opts) => { const builds = buildsOf(asm); const world = A.placeAll(asm, builds).world; return { builds, world, ...O.buildOrder(asm, builds, { world, M, ...opts }) }; };
  const names = (asm, ids) => ids.map((id) => asm.instances.find((i) => i.id === id).name.replace(/<\d+>$/, '')).join('+');
  const shape = (asm, steps) => steps.map((s) => names(asm, s.adds) + (s.fasteners.length ? '/' + s.fasteners.length : '') + (s.guess ? '?' : '') + (s.loose ? '!' : '') + (s.sub ? '{' + shape(asm, s.inner) + '}' : '')).join(' | ');
  const downward = (d) => d && V.len(V.sub(d, [0, -1, 0])) < 1e-6;

  section('MW.1588: the build order');
  {
    const t = table(), world = run(t.asm).world, x = (i) => world.get(i.id)[12], y = (i) => world.get(i.id)[13];
    ok(Math.abs(x(t.post1) + 30) < 1e-6 && Math.abs(x(t.post2) - 30) < 1e-6 && Math.abs(y(t.plate) - 50) < 1e-6 && Math.abs(x(t.plate)) < 1e-6, 'the test table stands as meant: posts at x = ∓30, plate on top at 50');
  }
  for (const way of ['shape', 'joints', 'holeset']) {
    const t = table({ screws: way });
    const r = run(t.asm);
    ok(shape(t.asm, r.steps) === 'base | post+post | plate/4', way + ': base, 2 x post, plate with 4 screws: ' + shape(t.asm, r.steps));
    ok(downward(r.steps[2].dir) && r.steps[2].fasteners.every((f) => f.kind === 'screw' && V.len(V.sub(f.out, [0, 1, 0])) < 1e-6), way + ': the plate comes down, the screws pull out upward');
    ok(JSON.stringify(run(t.asm).steps) === JSON.stringify(r.steps), way + ': the same input gives the same order');
  }

  // washers and nuts through two plates, placed by Fasten a hole
  {
    const asm = A.newAssembly('Lap');
    const low = A.insertPart(asm, prism('lower', 60, 30, 6, [[0, 0, 2.75]]));
    const up = A.insertPart(asm, prism('upper', 40, 30, 4, [[0, 0, 2.75]]));
    A.addJoint(asm, 'rigid', end(low.id, [0, 6, 0], true), end(up.id, [0, 0, 0], false));
    let builds = buildsOf(asm), world = A.placeAll(asm, builds).world;
    const hole = F.holeAt(asm, builds, world, { inst: up.id, point: [0, 4, 0], normal: [0, 1, 0] });
    const plan = F.planStack(asm, builds, world, hole, {});
    ok(plan.ok, 'the stack plan is complete ' + JSON.stringify([hole.error, plan.blocks]));
    F.placeStack(asm, builds, world, plan);
    const r = run(asm);
    ok(shape(asm, r.steps) === 'lower | upper/4', 'screw, two washers and the nut go with the upper plate: ' + shape(asm, r.steps));
    const kinds = r.steps[1]?.fasteners.map((f) => f.kind + (f.out[1] > 0 ? '+' : '-')).sort().join(' ');
    ok(kinds === 'nut- screw+ washer+ washer-', 'the head side comes off upward, the nut side downward: ' + kinds);
  }

  // a sub-assembly, an unjoined part, a loose screw
  {
    const t = table();
    const { asm, base } = t;
    const g = 'g' + asm.seq++;
    const b = A.insertPart(asm, prism('bracket', 20, 20, 4)), k = A.insertPart(asm, prism('knob', 8, 8, 8));
    A.addJoint(asm, 'rigid', end(base.id, [0, 10, 0], true), end(b.id, [0, 0, 0], false));
    A.addJoint(asm, 'rigid', end(b.id, [0, 4, 0], true), end(k.id, [0, 0, 0], false));
    b.sub = g; k.sub = g;
    asm.subs = [{ id: g, name: 'Handle', root: b.id, ties: {} }];
    A.insertPart(asm, prism('spare', 5, 5, 5), { place: at(200, 0, 0) });
    A.insertPart(asm, null, { pid: t.fasteners[0].part, place: at(-200, 0, 0) });
    const r = run(asm);
    const got = shape(asm, r.steps);
    ok(got === 'base | bracket+knob{bracket | knob} | post+post | plate/4 | spare? | /1!', 'sub-assembly one step with inner steps, unjoined part last with a note, loose screw in its own step: ' + got);
    ok(r.loose.length === 1, 'the loose screw is named');
    const fr = O.frames(r.steps);
    ok(fr.length === r.steps.length + 2 && fr[1].inner && fr[2].inner && fr[3].step.sub === g, 'the walk goes through the sub-assembly before putting it on');

    // a changed order: the second step below the third, then parts added and removed
    const edited = [r.steps[0], r.steps[2], r.steps[1], r.steps[3], r.steps[4], r.steps[5]];
    edited[1].title = 'Legs'; edited[1].note = 'Glue first';
    asm.order = O.storedOrder(edited);
    let back = A.readAssembly(A.toJSON(asm));
    ok(back.order?.steps.length === 6 && back.order.steps[1].title === 'Legs' && back.order.steps[1].note === 'Glue first' && JSON.parse(A.toJSON(asm)).version === 39, 'the changed order is saved with the assembly (version 39)');
    let now = O.reconcile(back.order, run(back), back);
    ok(shape(back, now.steps) === shape(asm, edited) && !now.added && !now.removed, 'and comes back the same: ' + shape(back, now.steps));
    ok(O.outOfOrder(now.steps).length === 0, 'the posts before the bracket: nothing out of order');
    const late = [now.steps[0], now.steps[3], now.steps[1], now.steps[2], now.steps[4], now.steps[5]];
    ok(O.outOfOrder(late).some((w) => w.step === 1), 'the plate before the posts gives a warning');
    const extra = A.insertPart(back, prism('cap', 4, 4, 4));
    A.addJoint(back, 'rigid', end(base.id, [45, 10, 0], true), end(extra.id, [0, 0, 0], false));
    now = O.reconcile(back.order, run(back), back);
    ok(now.added === 1 && names(back, now.steps.at(-1).adds) === 'cap' && now.steps.length === 7, 'a part added since goes on as a new last step: ' + shape(back, now.steps));
    A.removeInstance(back, extra.id);
    A.removeInstance(back, t.post1.id);
    now = O.reconcile(back.order, run(back), back);
    ok(now.removed === 1 && !now.steps.some((s) => s.adds.includes(t.post1.id)), 'a removed part drops from the changed order');
    // the manual made from the order
    const W = await import(DEV + 'ws-illustrate.js'), OM = await import(DEV + 'asm-order-manual.js'), MN = await import(DEV + 'illustrate/all.js'), IN = await import(DEV + 'illustrate/instructions.js'), PDF = await import(DEV + 'illustrate/pdf.js');
    const q = run(asm);
    const made = OM.orderManual(W.manualFromAssembly(asm, q.builds, q.world), asm, q.steps, O.boxesOf(asm, q.builds, q.world));
    const ins = made.m.instructions;
    ok(ins.steps.length === O.frames(q.steps).length && made.m.views.length === ins.steps.length, 'one view and one step for every step of the walk');
    const plateStep = ins.steps.find((s) => s.title === 'plate');
    const v = made.m.views.find((x) => x.id === plateStep.view);
    ok(plateStep.adds.length === 1 && plateStep.fasteners.length === 4 && Object.keys(v.moves).length === 5 && Object.values(v.insts).some((s) => s.hide), 'the plate step: plate and screws pulled out, later parts hidden');
    ok(MN.readManual(MN.toJSON(made.m, made.meshes)).m.instructions.steps.at(-1).fasteners.length === 1, 'the manual saves and reads back');
    const pages = IN.pages(made.m, made.meshes, { words: { page: (n) => 'p' + n, step: (n) => 'Step ' + n, warning: 'W', parts: 'Parts', added: 'Added', tools: 'T', partsList: 'List', coverLine: () => '' } });
    const pdf = await PDF.toPdf(pages, { title: 'x' });
    ok(pages.length === ins.steps.length + 2 && pdf.bytes.length > 1000, 'the PDF has a page per step, a cover and the parts list');
    delete back.order;
    ok(JSON.parse(A.toJSON(back)).version < 39, 'without a changed order the file keeps its earlier version');
  }
  await runHowTests({ ok, section, M, kit });
}

/** 0.16 MW.1635: how each step goes together, one small assembly per kind. */
export async function runHowTests({ ok, section, M, kit }) {
  const { A, V, O, K, P, F, SP, prism, buildsOf, table, at, end } = kit;
  const S = await import(DEV + 'sketch.js'), H = await import(DEV + 'asm-order-how.js'), MT = await import(DEV + 'motion-tools.js'), OM = await import(DEV + 'asm-order-manual.js'), W = await import(DEV + 'ws-illustrate.js');
  const go = (asm) => { const builds = buildsOf(asm); const world = A.placeAll(asm, builds).world; const r = O.buildOrder(asm, builds, { world, M }); return { builds, world, ...r, how: H.howSteps(asm, builds, r.steps, { world }) }; };
  const hows = (r) => r.steps.map((s) => r.how.get(s));
  const last = (asm) => hows(go(asm)).at(-1);
  const see = (asm, kind, re, msg) => { const h = last(asm); ok(h.kind === kind && re.test(h.text), msg + ': ' + h.kind + ' "' + h.text + '" ' + JSON.stringify([h.tools, h.warnings])); return h; };
  const broken = (asm) => [...buildsOf(asm).values()].flatMap((b) => [...(b.results?.values?.() || [])]).filter((r) => r.status === 'error').map((r) => r.message || r.error);

  section('MW.1635: screws');
  const screwed = (hole, { plateHole = {}, washers = false } = {}) => {
    const asm = A.newAssembly('S');
    const base = prism('base', 60, 30, 10);
    const sk = S.newSketch(); S.addPoint(sk, -15, 0); S.addPoint(sk, 15, 0);
    const s1 = P.addFeature(base, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(base, 'hole', { sketch: s1.id, reverse: true, through: true, size: 'M3', screw: 'M3', d: 3.4, ...hole });
    const b = A.insertPart(asm, base);
    const plate = prism('plate', 60, 30, 4, plateHole.kind ? [] : [[-15, 0, 1.7], [15, 0, 1.7]]);
    if (plateHole.kind) {
      const k = S.newSketch(); S.addPoint(k, -15, 0); S.addPoint(k, 15, 0);
      const s2 = P.addFeature(plate, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: k });
      P.addFeature(plate, 'hole', { sketch: s2.id, reverse: true, through: true, size: 'M3', d: 3.4, ...plateHole });
    }
    const p = A.insertPart(asm, plate);
    A.addJoint(asm, 'rigid', end(b.id, [0, 10, 0], true), end(p.id, [0, 0, 0], false));
    const screw = SP.makeTemplate('iso4017', 'M3');
    let spid = null;
    for (const x of [-15, 15]) { const sc = A.insertPart(asm, spid ? null : screw, { pid: spid, place: at(x, 14, 0) }); spid = sc.part; }
    return asm;
  };
  for (const [kind, re] of [['tapped', /tapped holes/], ['insert', /heat-set inserts/], ['selftap', /cut their own thread/], ['rivetnut', /rivet nuts/], ['nut', /nuts in their pockets/], ['simple', /nothing in the model says/]]) {
    const h = see(screwed({ kind }), 'screws', re, kind);
    ok(/2 screws/.test(h.text) && h.tools.join() === '8 mm wrench' && h.warnings.length === (kind === 'selftap' ? 1 : 0), kind + ': count, wrench, warning only for self-tapping');
  }
  see(screwed({ kind: 'tapped' }, { plateHole: { kind: 'cbore', cboreD: 7, cboreDepth: 2 } }), 'screws', /counterbores/, 'counterbored heads named');
  see(screwed({ kind: 'tapped' }, { plateHole: { kind: 'csink', csinkD: 7 } }), 'screws', /countersinks/, 'countersunk heads named');
  {
    const asm = A.newAssembly('Lap');
    const low = A.insertPart(asm, prism('lower', 60, 30, 6, [[0, 0, 2.75]])), up = A.insertPart(asm, prism('upper', 40, 30, 4, [[0, 0, 2.75]]));
    A.addJoint(asm, 'rigid', end(low.id, [0, 6, 0], true), end(up.id, [0, 0, 0], false));
    const builds = buildsOf(asm), world = A.placeAll(asm, builds).world;
    F.placeStack(asm, builds, world, F.planStack(asm, builds, world, F.holeAt(asm, builds, world, { inst: up.id, point: [0, 4, 0], normal: [0, 1, 0] }), {}));
    const h = see(asm, 'screws', /nut.*2 washers/, 'screw, washers and nut');
    ok(h.tools.length >= 1 && h.tools.every((x) => /mm wrench/.test(x)), 'the wrenches from the size records: ' + h.tools);
  }

  section('MW.1635: features');
  const two = (a, b, type = 'rigid', y = 10) => { const asm = A.newAssembly('F'); const x = A.insertPart(asm, a), z = A.insertPart(asm, b); A.addJoint(asm, type, end(x.id, [0, y, 0], true), end(z.id, [0, 0, 0], false)); return asm; };
  const withF = (part, type, props) => { P.addFeature(part, type, props); return part; };
  const boxlid = (props) => { const p = P.newPart('box'); P.addFeature(p, 'boxlid', { mode: 'sizes', length: 40, width: 40, height: 20, ...props }); return p; };
  for (const [style, kind, re] of [['snap', 'snap', /lid on until it clicks/], ['screwcap', 'thread', /turn it about/], ['bayonet', 'thread', /quarter turn/], ['screw', 'thread', /lid in/], ['slide', 'slide', /Slide the lid/]]) {
    const round = ['screwcap', 'bayonet', 'screw'].includes(style) ? { radius: 20 } : {};
    const asm = two(boxlid({ style, ...round }), prism('cap', 20, 20, 4), 'rigid', 20);
    ok(!broken(asm).length, style + ' builds ' + broken(asm));
    see(asm, kind, re, 'box and lid, ' + style);
  }
  see(two(withF(prism('base', 60, 30, 1), 'hardware', { kind: 'clip', catch: true, at: [-15, 0] }), prism('top', 60, 40, 4), 'rigid', 1), 'snap', /until the clip clicks/, 'one clip');
  {
    const base = withF(withF(prism('base', 90, 30, 1), 'hardware', { kind: 'clip', catch: true, at: [-30, 0] }), 'hardware', { kind: 'clip', catch: true, at: [20, 0], allow: 0.01 });
    const h = see(two(base, prism('top', 90, 40, 4), 'rigid', 1), 'snap', /until the 2 clips click/, 'two clips counted');
    ok(h.warnings.length === 1 && /bends past/.test(h.warnings[0]), 'a clip past its allowed strain warns');
  }
  {
    const cyl = (name, r, h, bore = 0) => { const part = P.newPart(name); const sk = S.newSketch(); S.addCircle(sk, [0, 0], r); if (bore) S.addCircle(sk, [0, 0], bore); const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s1.id, depth: h }); return part; };
    const faceNamed = (part, r) => K.regenerate(part, M).faces.find((f) => f.type === 'cylinder' && Math.abs(f.r - r) < 1e-3).name;
    const neck = cyl('neck', 4, 10), cap = cyl('cap', 8, 8, 3.4);
    P.addFeature(neck, 'thread', { faces: [{ name: faceNamed(neck, 4) }] });
    P.addFeature(cap, 'thread', { faces: [{ name: faceNamed(cap, 3.4) }] });
    const asm = A.newAssembly('T');
    const n = A.insertPart(asm, neck), c = A.insertPart(asm, cap);
    A.addJoint(asm, 'rigid', end(n.id, [0, 2, 0], true), end(c.id, [0, 0, 0], false));
    ok(!broken(asm).length, 'threads build ' + broken(asm));
    see(asm, 'thread', /Screw it on/, 'a thread on both pieces on one line');
    const holder = () => prism('holder', 30, 30, 10, [[0, 0, 2.5]]);
    const pinAsm = (r) => { const a = A.newAssembly('P'); const h = A.insertPart(a, holder()), p = A.insertPart(a, cyl('pin', r, 16)); A.addJoint(a, 'rigid', end(h.id, [0, 0, 0], false), end(p.id, [0, 0, 0], false)); const j = a.joints[0]; j.a = end(h.id, [0, 10, 0], true); j.b = end(p.id, [0, 8, 0], true); return a; };
    see(pinAsm(2.5), 'press', /press fit/, 'a pin in a hole of its size');
    see(pinAsm(2.2), 'none', /Nothing in the model/, 'a loose pin is not called a press fit');
    const mh = withF(prism('holder', 30, 30, 10), 'hardware', { kind: 'magnetpocket', plane: { kind: 'base', name: 'top' }, magnetD: 6, magnetH: 3, reverse: true });
    const mag = A.newAssembly('M');
    A.insertPart(mag, mh);
    const b = buildsOf(mag), box = (() => { const mesh = [...b.values()][0].mesh, fid = mesh.featIds.indexOf(Object.values(mag.parts)[0].part.features.at(-1).id); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; mesh.triFeature.forEach((f, t) => { if (f !== fid) return; for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { const x = mesh.positions[mesh.indices[t * 3 + j] * 3 + k]; lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); } }); return { lo, hi }; })();
    A.insertPart(mag, cyl('magnet', 3, 3), { place: at((box.lo[0] + box.hi[0]) / 2, box.lo[1], (box.lo[2] + box.hi[2]) / 2) });
    see(mag, 'press', /magnet into its pocket/, 'a magnet in its pocket');
  }
  see(two(prism('rail', 60, 20, 10), prism('carriage', 20, 20, 8), 'slider'), 'slide', /Slide it on/, 'a slider joint');
  see(two(prism('a', 30, 20, 10), prism('b', 30, 20, 4), 'revolute'), 'turn', /shaft; it turns/, 'a revolute joint');
  see(two(prism('a', 30, 20, 10), prism('b', 30, 20, 4), 'ball'), 'turn', /socket/, 'a ball joint');
  const hinge = (mode) => withF(prism('leaf', 80, 60, 3), 'hardware', { kind: 'hinge', mode, at: [0, 0] });
  see(two(hinge('separate'), prism('flap', 60, 25, 3), 'revolute', 3), 'hinge', /push the pin through/, 'a separate-pin hinge');
  see(two(hinge('inplace'), prism('flap', 60, 25, 3), 'rigid', 3), 'hinge', /printed in place/, 'a hinge printed in place');
  see(two(prism('a', 30, 20, 10), prism('b', 30, 20, 4)), 'none', /Nothing in the model holds/, 'nothing holds it');
  {
    const half = (name, mode) => { const part = prism(name, 40, 30, 8, [[0, 0, 10]]); const rim = K.regenerate(part, M).faces.find((f) => f.type === 'plane' && f.n?.[1] > 0.9); P.addFeature(part, 'lipgroove', { faces: [{ name: rim.name, at: rim.at || rim.o }], mode }); return part; };
    const flipped = (a, b) => { const asm = A.newAssembly('L'); const x = A.insertPart(asm, a), z = A.insertPart(asm, b); A.addJoint(asm, 'rigid', end(x.id, [0, 8, 0], true), end(z.id, [0, 8, 0], true)); return asm; };
    const lips = flipped(half('under', 'groove'), half('over', 'lip'));
    ok(!broken(lips).length, 'lip and groove build ' + broken(lips));
    see(lips, 'snap', /lip into the groove/, 'a lip and its groove');
    see(flipped(prism('u', 40, 30, 8), half('over', 'lip')), 'none', /Nothing/, 'a lip with no groove says nothing');
  }

  section('MW.1635: a chosen way, the file, the tool and the instructions');
  {
    const asm = two(prism('a', 30, 20, 10), prism('b', 30, 20, 4));
    const r = go(asm);
    ok(JSON.parse(A.toJSON(asm)).version < 39 && A.readAssembly(A.toJSON(asm)).order == null, 'a worked-out order leaves the file as before');
    r.steps[1].note = 'mine';
    asm.order = O.storedOrder(r.steps);
    ok(JSON.parse(A.toJSON(asm)).version === 39, 'a changed order without a choice stays version 39');
    r.steps[1].how = 'glue';
    asm.order = O.storedOrder(r.steps);
    const back = A.readAssembly(A.toJSON(asm));
    ok(JSON.parse(A.toJSON(asm)).version === 42 && back.order.steps[1].how === 'glue', 'the choice is saved (version 42) and read again');
    const q = go(back), now = O.reconcile(back.order, q, back);
    const how = H.howSteps(back, q.builds, now.steps, { world: q.world });
    ok(now.steps[1].how === 'glue' && how.get(now.steps[1]).text === 'Glue it in place.' && how.get(now.steps[1]).from === 'choice', 'Glue changes the line');
    const bad = JSON.parse(A.toJSON(asm)); bad.order.steps[1].how = '<img>';
    ok(!A.readAssembly(JSON.stringify(bad)).order.steps[1].how, 'an unknown choice in a file is dropped');
    const tool = MT.MOTION_TOOL_DEFS.find((d) => d.name === 'assembly_order');
    const out = await tool.exec({ asm: async () => back, builds: () => q.builds, manifold: () => M }, {});
    ok(tool.group === 'read' && out.total === 2 && out.steps[1].how === 'Glue it in place.' && out.steps[1].chosen === 'glue' && out.steps[1].pieces.length === 1 && out.steps[1].note === 'mine', 'assembly_order reads the same text');
    const s = screwed({ kind: 'selftap' }), v = go(s);
    const made = OM.orderManual(W.manualFromAssembly(s, v.builds, v.world), s, v.steps, O.boxesOf(s, v.builds, v.world), v.how);
    const step = made.m.instructions.steps.at(-1);
    ok(/^Fix it with 2 screws/.test(step.notes) && step.tools.join() === '8 mm wrench' && step.warnings.length === 1, 'the instruction step carries the line, the wrench and the warning');
    const t = table();
    ok(hows(go(t.asm)).map((h) => h.kind).join() === 'place,none,screws', 'the MW.1588 table: start, posts held by nothing, plate screwed: ' + hows(go(t.asm)).map((h) => h.kind).join());
  }
  section('MW.1766: a glued joint names the glue in the step');
  {
    const make = () => {
      const asm = A.newAssembly('G');
      const base = A.insertPart(asm, prism('base', 60, 40, 10, [[0, 0, 5]]));
      const post = A.insertPart(asm, (() => { const part = P.newPart('post'), sk = S.newSketch(); S.addCircle(sk, [0, 0], 5); const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s1.id, depth: 10 }); return part; })());
      const lid = A.insertPart(asm, prism('lid', 60, 40, 4, [[-20, 0, 1.7], [20, 0, 1.7]]));
      const j = A.addJoint(asm, 'rigid', end(base.id, [0, 0, 0], true), end(post.id, [0, 0, 0], false));
      A.addJoint(asm, 'rigid', end(base.id, [0, 10, 0], true), end(lid.id, [0, 0, 0], false));
      const screw = SP.makeTemplate('iso4017', 'M3');
      let pid = null;
      for (const x of [-20, 20]) pid = A.insertPart(asm, pid ? null : screw, { pid, place: at(x, 14, 0) }).part;
      return { asm, j, base, post, lid };
    };
    const { asm, j } = make();
    const plain = JSON.parse(A.toJSON(asm)).version;
    const before = hows(go(asm)).map((h) => h.text);
    ok(plain < 47, 'no mark: the file keeps its version (' + plain + ')');
    Object.assign(j, { glued: true, glue: 'wood glue', glueNote: 'clamp 30 minutes' });
    const r = go(asm), h = hows(r);
    ok(h[1].kind === 'glue' && h[1].text === 'Glue post to base: spread wood glue on the faces that meet. Note: clamp 30 minutes', 'step 2 is Glue: ' + h[1].text);
    ok(h[0].text === before[0] && h[2].text === before[2], 'the other steps say what they said');
    const back = A.readAssembly(A.toJSON(asm));
    ok(JSON.parse(A.toJSON(asm)).version === 47 && back.joints[0].glued && back.joints[0].glue === 'wood glue' && back.joints[0].glueNote === 'clamp 30 minutes', 'saved as version 47 and read again');
    r.steps[1].how = 'press';
    asm.order = O.storedOrder(r.steps);
    const b2 = A.readAssembly(A.toJSON(asm)), q = go(b2), now = O.reconcile(b2.order, q, b2);
    ok(H.howSteps(b2, q.builds, now.steps, { world: q.world }).get(now.steps[1]).text === 'Press it in.', 'a chosen Press fit wins');
    delete asm.order;
    const made = OM.orderManual(W.manualFromAssembly(asm, r.builds, r.world), asm, r.steps, O.boxesOf(asm, r.builds, r.world), r.how);
    ok(made.m.instructions.supplies?.join() === 'You need: wood glue (1 step)' && /^Glue post to base/.test(made.m.instructions.steps[1].notes), 'the instructions carry the glue: ' + made.m.instructions.supplies);
    const IN = await import(DEV + 'illustrate/instructions.js');
    const words = { page: (n) => 'p' + n, step: (n) => 'Step ' + n, warning: 'W', parts: 'Parts', added: 'Added', tools: 'Tools', partsList: 'Parts list', coverLine: () => 'cover' };
    const art = () => ({ items: [] });
    const pdf = IN.pages(made.m, made.meshes, { words, lineArt: art })[0].items.filter((i) => i.t === 'text').map((i) => i.text);
    const web = IN.html(made.m, made.meshes, { words, lineArt: art, svgText: () => '<svg></svg>' });
    ok(pdf.includes('You need: wood glue (1 step)') && web.includes('You need: wood glue (1 step)') && web.includes('spread wood glue'), 'PDF cover and web page name the glue');
    // screws and a glued joint say both, glue first
    Object.assign(asm.joints[1], { glued: true });
    delete j.glued;
    const both = hows(go(asm))[2];
    ok(both.kind === 'glue' && /^Glue lid to base: spread glue on the faces that meet\. Put the 2 screws through/.test(both.text) && both.tools.length === 1, 'screws and glue: ' + both.text);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let pass = 0, fail = 0;
  const verbose = process.argv.includes('--verbose');
  await runAsmOrderTests({ ok: (c, m) => { if (c) { pass++; if (verbose) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } }, section: (s) => console.log('\n== ' + s) });
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
