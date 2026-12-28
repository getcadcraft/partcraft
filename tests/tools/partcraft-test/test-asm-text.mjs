#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// module: node
/**
 * test-asm-text.mjs — 0.16 MW.1425: an assembly as text (asm-text.js): the round trip on every joint kind, turned and moved
 * parts, two parts of one name, limits, each refused edit, and a merge that leaves patterns, states and studies byte for byte.
 *   node tools/partcraft-test/test-asm-text.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) pass++; else { fail++; console.log('  FAIL ' + msg + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); } };
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const A = await import(DEV + 'assembly.js'), T = await import(DEV + 'asm-text.js'), SC = await import(DEV + 'script.js');

const part = (name) => SC.scriptToPart(`pcscript 1
part "${name}"
sketch Base
  on top
  point p1 0, 0
  point p2 40, 0
  point p3 40, 30
  point p4 0, 30
  line l1 p1 p2
  line l2 p2 p3
  line l3 p3 p4
  line l4 p4 p1
extrude Extrude1
  sketch Base
  depth 10
`).part;
const top = (inst, asm) => ({ inst: inst.id, plane: { kind: 'face', feature: asm.parts[inst.part].part.features.find((f) => f.type === 'extrude').id, face: 'end' } });
const bottom = (inst, asm) => ({ inst: inst.id, plane: { kind: 'face', feature: asm.parts[inst.part].part.features.find((f) => f.type === 'extrude').id, face: 'start' } });
const J = (v) => JSON.stringify(v);
const strip = (a) => J({ ...a, parts: Object.keys(a.parts) });

function make() {
  const a = A.newAssembly('Rig');
  const base = A.insertPart(a, part('Block'));
  const arm = A.insertPart(a, part('Block'), { place: T.placeOf([50, 2.5, 0], [0, 0, 30]) });   // another part with the same name
  const car = A.insertPart(a, part('My "Carriage"'), { place: T.placeOf([100, 0, 0], [10, 20, -30]) });
  const extra = A.insertPart(a, null, { pid: car.part, place: T.placeOf([0, 80, 0], [0, 90, 0]) });
  return { a, base, arm, car, extra };
}
const run = (a, text, o) => T.textToAsm(text, a, o);
const same = (a, label, o) => { const r = run(a, T.asmToText(a, o), o); ok(r.asm && !r.changed && !r.notesChanged && strip(r.asm) === strip(a), 'round trip: ' + label, r.errors); };

// ---- round trip on every joint kind
for (const type of Object.keys(A.JOINT_TYPES)) {
  const { a, base, arm } = make();
  if (type === 'tangent') a.joints.push({ id: 'j' + a.seq++, name: 'Tangent1', type, a: { inst: arm.id, plane: { kind: 'round', name: 'f2:side.l1', at: [1, 2, 3] } }, b: top(base, a), angle: 0, offset: 0, pair: 'cp' });
  else A.addJoint(a, type, top(base, a), bottom(arm, a), { angle: 12.5, offset: 3, dx: 1, dy: 2, slide: 4, slotDir: 15, tiltX: 5, tiltY: 6, ox: 2 });
  same(a, type);
}
{
  const { a, base, arm, car, extra } = make();
  const r1 = A.addJoint(a, 'revolute', top(base, a), bottom(arm, a), { angle: 15 });
  r1.limits = { min: -90, max: 90 };
  const s = A.addJoint(a, 'slider', top(arm, a), { ...bottom(car, a), at: [1.25, 0.1 + 0.2, 0] }, { offset: 5 });
  s.limits = { min: 0, max: 40 };
  extra.hidden = true;
  same(a, 'limits, turned parts, two names, hidden');
  const text = T.asmToText(a);
  ok(text.split('\n').filter((l) => l.startsWith('part ')).length === 4 && text.split('\n').filter((l) => l.startsWith('joint ')).length === 2, 'four part lines, two joint lines', text);
  ok(!/matrix/.test(text), 'no matrix', text);
  ok(/of Block:2 /.test(text) && /of "My /.test(text), 'two parts of one name told apart', text);
  ok(/turn 10, 20, -30/.test(text) && /limit angle -90deg 90deg/.test(text), 'turns and limits written', text);

  // states, patterns, studies, drawings stay byte for byte
  a.states = [{ id: 's1', name: 'Open', joints: { [r1.id]: { angle: 40 } } }];
  a.motion = { joint: r1.id, from: 0, to: 30 };
  a.patterns = [{ id: 'pt9', name: 'P', source: extra.id, copies: [] }];
  a.addonData = { x: { deep: [1, 2, 3] } };
  const keep = J([a.states, a.motion, a.patterns, a.addonData]);
  const edit = (from, to, o) => { const x = text.replace(from, to); ok(x !== text, 'edit applies: ' + from); return run(a, x, o); };
  let r = edit('angle 15deg', 'angle 45deg');
  ok(r.asm?.joints[0].angle === 45 && r.changed && J([r.asm.states, r.asm.motion, r.asm.patterns, r.asm.addonData]) === keep, 'a new angle; the rest untouched', r.errors);
  ok(a.joints[0].angle === 15, 'the live assembly is not changed');
  ok(r.asm.parts[base.part] === a.parts[base.part], 'part bodies shared');

  delete a.states; delete a.motion; delete a.patterns; delete a.addonData;
  r = edit('part Block<1> of Block at 0, 0, 0 fixed', 'part Frame of Block at 0, 0, 0 fixed');
  ok(r.asm?.instances[0].name === 'Frame' && r.asm.joints[0].a.inst === base.id, 'rename a part; its joints follow', r.errors);
  r = edit('joint revolute Revolute1', 'joint revolute Hinge');
  ok(r.asm?.joints[0].name === 'Hinge' && r.asm.joints[0].id === r1.id, 'rename a joint', r.errors);
  const exLine = text.split('\n').find((l) => / hidden$/.test(l));
  r = edit(exLine, exLine.replace('at 0, 80, 0', 'at 0, 90, 5'));
  ok(r.asm && J(r.asm.instances[3].place.slice(12, 15)) === '[0,90,5]' && J(r.asm.instances[3].place.slice(0, 12)) === J(extra.place.slice(0, 12)), 'move a free part; its turn kept exactly', r.errors);
  r = edit(exLine, exLine.replace('turn 0, 90, 0', 'turn 0, 0, 45'));
  ok(r.asm && Math.abs(r.asm.instances[3].place[1] - Math.SQRT1_2) < 1e-12, 'turn a free part', r.errors);
  r = edit(exLine, exLine.replace(' hidden', ''));
  ok(r.asm && !('hidden' in r.asm.instances[3]), 'show a hidden part', r.errors);
  r = edit(exLine + '\n', '');
  ok(r.asm?.instances.length === 3, 'delete a free part', r.errors);
  const armLine = text.split('\n').find((l) => l.startsWith('part Block<1>:'.slice(0, 0) + 'part Block<1>') && /of Block:2/.test(l));
  r = edit(armLine + '\n', '');
  ok(r.asm?.instances.length === 3 && r.asm.joints.length === 0, 'delete a part: its joints go with it', r.errors);
  r = edit(text.split('\n').find((l) => l.startsWith('joint slider')) + '\n', '');
  ok(r.asm?.joints.length === 1, 'delete a joint', r.errors);
  r = run(a, text + exLine.replace(/^part .*? of /, 'part Third of ').replace('at 0, 80, 0', 'at 0, 0, 70').replace(' hidden', '') + '\n');
  ok(r.asm?.instances.length === 5 && r.asm.instances[4].name === 'Third' && r.asm.instances[4].part === car.part, 'add a copy of a part', r.errors);
  const rev = text.split('\n').find((l) => l.startsWith('joint revolute'));
  r = run(a, text + rev.replace('Revolute1', 'Revolute2').replace(/to \S+ on/, 'to Third on') + '\n');
  ok(!r.asm && r.errors[0].key === 'asmtext.err.no_part', 'a part name that does not exist', r.errors);
  const copyLine = exLine.replace(/^part .*? of /, 'part Third of ').replace(' hidden', '');
  const sl = text.split('\n').find((l) => l.startsWith('joint slider'));
  r = run(a, text + copyLine + '\n' + sl.replace('Slider1', 'Slider2').replace(/to "[^"]*"\S* on|to \S+ on/, 'to Third on') + '\n');
  ok(r.asm?.joints.length === 3 && r.asm.joints[2].name === 'Slider2' && r.asm.joints[2].b.at[1] === 0.1 + 0.2, 'a joint between two placed parts with ends the text shows', r.errors);
  // refused edits
  const refused = (from, to, key, label) => { const x = run(a, text.replace(from, to)); ok(!x.asm && x.errors.some((e) => e.key === 'asmtext.err.' + key), 'refused: ' + label, x.errors); };
  refused('angle 15deg', 'angle 120deg', 'limit_broken', 'a value past its limit');
  refused('limit angle -90deg 90deg', 'limit angle -10deg 10deg', 'limit_broken', 'a limit the value breaks');
  refused('limit angle -90deg 90deg', 'limit angle 90deg -90deg', 'limit_order', 'limits the wrong way round');
  refused('angle 15deg', 'angle 15mm', 'unit', 'a wrong unit');
  refused('angle 15deg', 'angle abc', 'number', 'not a number');
  refused('of Block:2 ', 'of Wheel ', 'new_part', 'a new part file');
  refused('from Block<1> on', 'from Nobody on', 'no_part', 'no such part');
  refused('joint revolute', 'joint hinge', 'kind', 'an unknown kind');
  refused('joint revolute', 'joint cylindrical', 'kind_change', 'a kind change');
  refused('Extrude1 end', 'Extrude1 start', 'ends_change', 'another face');
  refused('part Block<1> of Block at 0, 0, 0 fixed', 'part Block<1> of Block at 0, 0, 0', 'one_fixed', 'nothing fixed');
  refused('joint revolute', 'spline revolute', 'first_word', 'an unknown line');
  refused('fixed\n', 'fixed shiny\n', 'word', 'an unknown word');
  r = run(a, text.replace('at 0, 0, 0 fixed', 'at 5, 0, 0 fixed'));
  ok(!r.asm && r.errors[0].message, 'refused: moving the fixed part', r.errors);
  const joined = text.split('\n').find((l) => / joined$/.test(l));
  r = run(a, text.replace(joined, joined.replace(/at [-\d.]+,/, 'at 999,')));
  ok(!r.asm && r.errors[0].message, 'refused: moving a part its joints place', r.errors);
  // ground another part
  r = run(a, text.replace(' fixed', '').replace(exLine, exLine.replace(' hidden', ' fixed hidden')));
  ok(r.asm?.instances[0].id === extra.id, 'the fixed word grounds another part', r.errors);

  // comments: kept with their line, through a model change and a save and reopen
  const noted = text.replace('joint revolute', '# the hinge\njoint revolute') + '# end note\n';
  r = run(a, noted);
  ok(r.asm && !r.changed && r.notesChanged, 'a comment alone is a comment change', r.errors);
  const b = r.asm;
  b.instances[3].place = T.placeOf([1, 2, 3], [0, 0, 0]);
  ok(/# the hinge\njoint revolute/.test(T.asmToText(b)) && /# end note\n$/.test(T.asmToText(b)), 'comments stay after a mouse move', T.asmToText(b));
  delete b.patterns; delete b.states; delete b.motion; delete b.addonData;
  const back = A.readAssembly(A.toJSON(b));
  ok(T.asmToText(back) === T.asmToText(b), 'save and reopen: the same text', [T.asmToText(back), T.asmToText(b)]);
}
{
  const { a, extra } = make();
  extra.place = [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1];
  const text = T.asmToText(a);
  ok(/matrix 2 0 0 0 /.test(text), 'a place that is not a move and turn is written whole', text);
  same(a, 'matrix');
  for (const turn of [[30, 90, 0], [30, -90, 0], [-170, 45, 120]]) { const m = T.placeOf([1, 2, 3], turn), mt = T.moveTurn(m), m2 = T.placeOf(mt.at, mt.turn); ok(m.every((v, i) => Math.abs(v - m2[i]) < 1e-9), 'move and turn back to the same place ' + turn); }
}

// ---- 0.16 MW.1505: patterns, mirrored copies, hole sets and sub-assembly blocks
{
  const { default: Module } = await import(path.resolve(DEV, '../../../vendor/manifold-3d/current/manifold.js'));
  const M = await Module(); M.setup();
  const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
  const PAT = await import(DEV + 'asm-pattern.js'), MI = await import(DEV + 'asm-mirror.js'), HS = await import(DEV + 'asm-holeset.js'), F = await import(DEV + 'fastener-stack.js');
  const SUB = await import(DEV + 'asm-sub.js'), BM = await import(DEV + 'bom-marks.js');
  const cache = new Map();
  const buildsOf = (asm) => new Map(Object.entries(asm.parts).map(([pid, p]) => { const k = J(p.part); if (!cache.has(k)) cache.set(k, K.regenerate(P.readPart(p.part), M, { checkpoints: false })); return [pid, cache.get(k)]; }));
  const flange = () => {
    const f = P.newPart('Plate'), sk = S.newSketch();
    S.addCircle(sk, [0, 0], 60);
    const s1 = P.addFeature(f, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    const e = P.addFeature(f, 'extrude', { sketch: s1.id, depth: 10 });
    const hs = S.newSketch(); S.addPoint(hs, 45, 0);
    const s2 = P.addFeature(f, 'sketch', { plane: { kind: 'face', feature: e.id, face: 'end' }, sketch: hs });
    const h = P.addFeature(f, 'hole', { sketch: s2.id, kind: 'simple', d: 9, depth: 10, through: true });
    P.addFeature(f, 'cpattern', { seeds: [h.id], axis: { kind: 'world', axis: 'y' }, count: 4, angle: 360 });
    return f;
  };
  const rig = () => {
    const a = A.newAssembly('Rig');
    const plate = A.insertPart(a, flange()); plate.name = 'Plate';
    const arm = A.insertPart(a, part('Arm'), { place: T.placeOf([200, 0, 0], [0, 0, 0]) }); arm.name = 'Arm';
    const bolt = A.insertPart(a, part('Bolt'), { place: T.placeOf([0, 100, 0], [0, 0, 0]) }); bolt.name = 'Bolt';
    const src = A.newAssembly('Gearbox');
    const g1 = A.insertPart(src, part('Gear'));
    A.insertPart(src, null, { pid: g1.part, place: T.placeOf([60, 0, 0], [0, 0, 0]) });
    SUB.insertSub(a, src, { at: T.placeOf([0, 0, 200], [0, 0, 0]), linked: true, file: 'gearbox.pcasm.json' });
    BM.addEmptySub(a, null).name = 'Spare';
    PAT.addPattern(a, bolt.id, { kind: 'linear', count: 4, dir: [1, 0, 0], spacing: 60, name: 'Row1' });
    MI.addMirror(a, arm.id, { plane: { kind: 'face', inst: plate.id, plane: { kind: 'face', feature: a.parts[plate.part].part.features.find((f) => f.type === 'extrude').id, face: 'start' } } });
    MI.syncMirrors(a);
    let B = buildsOf(a), W = A.placeAll(a, B).world;
    const hole = F.holeAt(a, B, W, { inst: plate.id, point: [49.5, 10, 0], normal: [0, 1, 0] });
    const m = HS.matching(B.get(plate.part), plate, W, hole);
    HS.addHoleSet(a, B, W, { inst: plate.id, seed: m.seed, holes: m.by, name: 'H1' });
    B = buildsOf(a); const pl = A.placeAll(a, B); W = pl.world;
    return { a, B, W, plate, arm, bolt, o: () => ({ builds: buildsOf(a), world: A.placeAll(a, buildsOf(a)).world }) };
  };
  const R = rig(), o = { world: R.W, builds: R.B };
  const text = T.asmToText(R.a, o);
  if (process.argv.includes('--show')) console.log(text);
  ok(/^pattern linear Row1 of Bolt count 4 step 60mm along x$/m.test(text), 'pattern line', text);
  ok(/^mirror \S+|^mirror "[^"]*"/m.test(text) && /of Arm across Plate on Extrude1 start mode opposite$/m.test(text), 'mirror line', text);
  ok(/^holes H1 on Plate from "Hole1[^"]*" pattern head \S+ with auto/m.test(text), 'holes line', text);
  ok(/^sub Gearbox<1> of "gearbox.pcasm.json"\n {2}part [^\n]* root[^\n]*\n {2}part [^\n]*\n(?: {2}joint[^\n]*\n)*end sub$/m.test(text), 'sub block', text);
  ok(/^sub Spare\nend sub$/m.test(text), 'empty block', text);
  ok(!/Bolt #2/.test(text), 'copies are not lines', text);
  const rt = (t, a, label) => { const x = T.textToAsm(t, a, { world: A.placeAll(a, buildsOf(a)).world, builds: buildsOf(a) }); ok(x.asm && !x.changed && !x.notesChanged, 'round trip: ' + label, x.errors); };
  rt(text, R.a, 'patterns, mirror, hole set, blocks');
  const act = (from, to, label, base = R.a) => {
    const t0 = T.asmToText(base, { world: A.placeAll(base, buildsOf(base)).world, builds: buildsOf(base) });
    const t1 = typeof from === 'function' ? from(t0) : t0.replace(from, to);
    ok(t1 !== t0, 'edit applies: ' + label);
    const x = T.textToAsm(t1, base, { world: A.placeAll(base, buildsOf(base)).world, builds: buildsOf(base) });
    if (x.asm) { const b = A.readAssembly(A.toJSON(x.asm)); const t2 = T.asmToText(b, { world: A.placeAll(b, buildsOf(b)).world, builds: buildsOf(b) }); rt(t2, b, label); x.back = b; x.text = t2; }
    return x;
  };
  const refusedB = (from, to, key, label, base) => { const x = act(from, to, label, base); ok(!x.asm && x.errors.some((e) => e.key === 'asmtext.err.' + key), 'refused: ' + label, x.errors); };
  const bolts = (a) => a.instances.filter((i) => i.name.startsWith('Bolt')).length;
  let r = act('count 4 step', 'count 6 step', 'count 6');
  ok(r.asm && bolts(r.asm) === 6 && r.asm.patterns[0].id === R.a.patterns[0].id, 'two more bolts, the same pattern', r.errors);
  r = act('step 60mm along x', 'step 40mm along x and count 2 step 70mm along z skip 3', 'second direction and skip');
  ok(r.asm && bolts(r.asm) === 7 && J(r.asm.patterns[0].skip) === '[2]', 'grid with a place left out', r.errors);
  r = act(/^pattern linear.*$/m, 'pattern circular Ring1 of Bolt count 6 about z through 0, 0, 0 angle 180deg', 'linear to circular');
  ok(r.asm && r.asm.patterns[0].kind === 'circular' && r.asm.patterns[0].angle === 180 && bolts(r.asm) === 6, 'circular', r.errors);
  r = act(/^pattern linear.*$/m, 'pattern circular Ring1 of Bolt count 3 about Arm on Extrude1 end angle 360deg', 'axis from a face');
  ok(r.asm && Math.abs(r.asm.patterns[0].axisDir[1]) === 1, 'axis read from a face', r.errors);
  r = act(/^pattern linear.*\n/m, '', 'delete the pattern line');
  ok(r.asm && !r.asm.patterns && bolts(r.asm) === 1, 'pattern and copies gone', r.errors);
  r = act(/^mirror .*\n/m, '', 'delete the mirror line');
  ok(r.asm && !r.asm.mirrors && !r.asm.instances.some((i) => i.mir), 'mirrored copy gone', r.errors);
  r = act(/across Plate on Extrude1 start/, 'across yz offset -20mm', 'mirror plane change');
  ok(r.asm && r.asm.mirrors[0].plane.kind === 'base' && r.asm.mirrors[0].plane.offset === -20, 'new plane', r.errors);
  r = act((t0) => t0 + 'pattern linear Row2 of Arm count 3 step 50mm along z\n', null, 'a new pattern line');
  ok(r.asm && r.asm.patterns.length === 2, 'added', r.errors);
  refusedB(/^part Bolt .*\n/m, '', 'source_named', 'delete a source a line still names');
  const copyName = R.a.instances.find((i) => i.pat).name;
  refusedB((t0) => t0 + `joint revolute R9 from Plate on Extrude1 end to ${J(copyName)} on Extrude1 start\n`, null, 'copy_joint', 'a joint on a copy');
  // hole set
  const screws = (a) => (a.holeSets?.[0]?.items.length) || 0;
  ok(screws(R.a) === 4, 'four stacks', screws(R.a));
  r = act(/ with auto/, ' with M6', 'a size');
  ok(r.asm && r.asm.holeSets[0].opts.size === 'M6' && screws(r.asm) === 4, 'M6 in every hole', r.errors);
  const key = R.a.holeSets[0].items[1].key;
  r = act(/(holes H1 .*)$/m, `$1 skip ${J(key.replace(/^f\d+/, 'Hole1'))}`, 'leave one hole empty');
  ok(r.asm && screws(r.asm) === 3, 'three stacks', r.errors || r.asm?.holeSets[0].off);
  refusedB(/ with auto/, ' with M99', 'size', 'an unknown size');
  r = act(/^holes .*\n/m, '', 'delete the holes line');
  ok(r.asm && !r.asm.holeSets && !r.asm.instances.some((i) => i.hs), 'fasteners gone', r.errors);
  { const b = r.back; const x = act((t0) => t0 + 'holes H2 on Plate from Hole1 with auto\n', null, 'a new holes line', b); ok(x.asm && screws(x.asm) === 4, 'placed again', x.errors); }
  // blocks
  r = act('sub Spare', 'sub Later', 'rename an empty block');
  ok(r.asm?.emptySubs[0].name === 'Later', 'renamed', r.errors);
  r = act('sub Gearbox<1> of', 'sub Drive of', 'rename a linked block');
  ok(r.asm?.subs[0].name === 'Drive' && r.asm.instances.some((i) => i.name.startsWith('Drive / ')), 'renamed with its parts', r.errors);
  r = act((t0) => { const l = t0.split('\n').find((x) => x.startsWith('part Arm ')); return t0.replace(l + '\n', '').replace('sub Spare\n', 'sub Spare\n  ' + l + '\n'); }, null, 'arm into the empty block');
  ok(!r.asm && r.errors[0].message, 'a mirror source cannot move: the plan says why', r.errors);
  const noMirror = act(/^mirror .*\n/m, '', 'no mirror').back;
  r = act((t0) => { const l = t0.split('\n').find((x) => x.startsWith('part Arm ')); return t0.replace(l + '\n', '').replace('sub Spare\n', 'sub Spare\n  ' + l + '\n'); }, null, 'arm into the empty block', noMirror);
  ok(r.asm && !r.asm.emptySubs && r.asm.subs.length === 2 && r.asm.instances.find((i) => i.name === 'Spare / Arm')?.sub, 'arm is in Spare', r.errors || r.asm?.instances.map((i) => i.name));
  { const spare = r.back; const x = act((t0) => { const l = t0.split('\n').find((y) => y.startsWith('  part "Spare / Arm"')); return t0.replace(l + '\n', '').replace('sub Spare\n', l.trim().replace(' root', '') + '\nsub Spare\n'); }, null, 'the only part out', spare); ok(!x.asm && x.errors[0].message, 'the only part cannot leave', x.errors); }
  { const spare = r.back; const x = act((t0) => t0.replace('sub Spare\n', '').replace(/("Spare \/ Arm"[^\n]*) root\nend sub\n/, '$1\n'), null, 'header and end sub deleted', spare); ok(x.asm && x.asm.subs.length === 1 && x.asm.instances.some((i) => i.name === 'Arm' || i.name === 'Spare / Arm'), 'dissolved', x.errors); }
  r = act(/^sub Gearbox<1>[\s\S]*?^end sub\n/m, '', 'delete the block and its lines');
  ok(r.asm && !r.asm.subs && !r.asm.instances.some((i) => i.sub), 'removed', r.errors);
  r = act('sub Spare\nend sub\n', 'sub Spare\nend sub\nsub Extra\nend sub\n', 'a new empty block');
  ok(r.asm?.emptySubs.length === 2, 'added', r.errors);
  refusedB('sub Spare\nend sub\n', 'sub Spare\nend sub\nsub New of "x.pcasm.json"\nend sub\n', 'use_insert', 'a new linked block');
  refusedB(/(part "Gearbox<1> \/ [^\n]*)at 60,/, '$1at 61,', 'sub', 'a part in a linked block');
  r = act(' of "gearbox.pcasm.json"', '', 'unlink');
  ok(r.asm && !r.asm.subs[0].source.linked, 'unlinked', r.errors);
  { const x = act(/(part "Gearbox<1> \/ [^\n]*)at 60,/, '$1at 61,', 'move in an unlinked block', r.back); ok(x.asm, 'allowed once unlinked', x.errors); }
  refusedB('sub Spare\nend sub\n', 'sub Spare\n', 'open_sub', 'a block left open');
  // comments above every new kind of line survive save and reopen
  const noted = text.replace(/^pattern /m, '# p\npattern ').replace(/^mirror /m, '# m\nmirror ').replace(/^holes /m, '# h\nholes ').replace(/^sub Spare/m, '# s\nsub Spare').replace('sub Spare\nend sub', 'sub Spare\n# e\nend sub');
  const x = T.textToAsm(noted, R.a, o);
  ok(x.asm && x.notesChanged && !x.changed, 'comments only', x.errors);
  const reopened = A.readAssembly(A.toJSON(x.asm));
  ok(T.asmToText(reopened, { world: A.placeAll(reopened, buildsOf(reopened)).world }) === noted, 'kept through save and reopen', T.asmToText(reopened));
  // a chosen size and length, a repeated part, a path pattern, a symmetric mirrored copy, blocks moved, a hole that is gone
  r = act(/ with auto/, ' with "M8 x 30"', 'size and length');
  ok(r.asm && r.asm.holeSets[0].opts.size === 'M8' && r.asm.holeSets[0].opts.length === 30 && / with "M8 x 30"/.test(r.text), 'M8 x 30 written back', r.errors);
  refusedB(/ with auto/, ' with "M8 x 31"', 'length', 'a length that is not made');
  { const b = A.readAssembly(A.toJSON(R.a)); delete b.holeSets; b.instances = b.instances.filter((i) => !i.hs);
    const pin = A.insertPart(b, part('Pin')); pin.name = 'Pin';
    const h = HS.holesOf(buildsOf(b).get(b.instances[0].part))[0];
    pin.place = T.placeOf([h.o[0] - 20, 10, h.o[2] - 15], [0, 0, 0]);
    const plate = b.instances[0];
    A.addJoint(b, 'rigid' in A.JOINT_TYPES ? 'rigid' : 'fastened', top(plate, b), bottom(pin, b));
    const x = act((t0) => t0 + 'holes R1 on Plate repeat Pin\n', null, 'a repeat line', b);
    ok(x.asm && x.asm.holeSets?.[0]?.repeat?.source === pin.id && x.asm.instances.filter((i) => i.hs).length === 3, 'three more pins', x.errors);
    if (x.asm) { const y = act(/^holes R1 .*\n/m, '', 'delete the repeat', x.back); ok(y.asm && !y.asm.instances.some((i) => i.hs), 'pins gone', y.errors); } }
  { const b = A.readAssembly(A.toJSON(R.a)); const rail = P.newPart('Rail'), sk = S.newSketch();
    S.addLine(sk, [0, 0], [200, 0]);
    const path1 = P.addFeature(rail, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    const sk2 = S.newSketch(); S.addRect(sk2, [0, 20], [10, 30]); const s2 = P.addFeature(rail, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk2 }); P.addFeature(rail, 'extrude', { sketch: s2.id, depth: 5 });
    const ri = A.insertPart(b, rail, { place: T.placeOf([0, 300, 0], [0, 0, 0]) }); ri.name = 'Rail';
    const x = act((t0) => t0 + `pattern path P1 of Arm count 3 along Rail on ${path1.name} spacing step 40mm turn\n`, null, 'a path pattern line', b);
    ok(x.asm && x.asm.patterns.at(-1).kind === 'path' && x.asm.patterns.at(-1).turn === true && x.asm.patterns.at(-1).spacing === 40, 'path pattern', x.errors); }
  { const x = act(/mode opposite$/m, 'mode copy', 'a symmetric mirrored copy'); ok(x.asm && x.asm.mirrors[0].mode === 'same', 'mode copy', x.errors); }
  { const two = act('sub Spare\nend sub\n', 'sub Spare\nend sub\nsub Extra\nend sub\n', 'two blocks', noMirror).back;
    const filled = act((t0) => { const l = t0.split('\n').find((y) => y.startsWith('part Arm ')), p = t0.split('\n').find((y) => y.startsWith('part Plate ')); return t0.replace(l + '\n', '').replace('sub Spare\n', 'sub Spare\n  ' + l + '\n').replace('sub Extra\n', 'sub Extra\n  ' + l.replace('part Arm ', 'part Arm2 ') + '\n'); }, null, 'fill both', two);
    ok(filled.asm && filled.asm.subs.length === 3, 'both filled', filled.errors);
    if (filled.asm) {
      const nested = act((t0) => { const m = /^sub Extra\n[\s\S]*?^end sub\n/m.exec(t0)[0]; return t0.replace(m, '').replace('sub Spare\n', 'sub Spare\n' + m); }, null, 'a block into a block', filled.back);
      ok(nested.asm && nested.asm.subs.find((g) => g.name === 'Extra')?.parent === nested.asm.subs.find((g) => g.name === 'Spare').id, 'nested', nested.errors);
      const li = act((t0) => { const m = /^sub Extra\n[\s\S]*?^end sub\n/m.exec(t0)[0]; return t0.replace(m, '').replace('sub Gearbox<1> of "gearbox.pcasm.json"\n', (h) => h + m); }, null, 'a block into a linked block', filled.back);
      ok(!li.asm && li.errors[0].message, 'refused: into a linked block, in the plan\'s words', li.errors);
    } }
  { const b = A.readAssembly(A.toJSON(R.a)); b.holeSets[0].seed.key = b.holeSets[0].seed.key.replace(/^f\d+/, 'f999');
    const tx = T.asmToText(b, { builds: buildsOf(b), warn: () => 'gone' });
    ok(/^#! gone\nholes H1 /m.test(tx), 'a warning above a set whose hole is gone', tx);
    const y = T.textToAsm(tx, b, { builds: buildsOf(b), world: A.placeAll(b, buildsOf(b)).world });
    ok(y.asm && !y.notesChanged, 'the warning is not kept as a comment', y.errors); }
  // a mirrored sub-assembly
  { const b = A.readAssembly(A.toJSON(R.a)); const y = act((t0) => t0 + 'mirror M2 of sub Gearbox<1> across yz mode opposite\n', null, 'mirror a sub', b); ok(y.asm && y.asm.mirrors.filter((m) => m.set).length === 2, 'a set of two', y.errors); if (y.asm) { const z = act(/^mirror M.*\n/m, '', 'delete the set', y.back); ok(z.asm && z.asm.mirrors.length === 1, 'set deleted', z.errors); } }
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
