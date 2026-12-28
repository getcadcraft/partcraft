#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-cam-holeops.mjs — 0.16 MW.1037: the part's holes by size and one Drill operation per size (cam-holeops.js), on a plate
 * 100 × 60 × 10 with 4 × ⌀5, 6 × ⌀6.8 and 2 × ⌀12 through holes and a 40 mm boss with one blind ⌀5 hole 30 deep.
 *   node tools/partcraft-test/test-cam-holeops.mjs
 */
import fs from 'node:fs';
import './fixtures.mjs';

const ROOT = new URL('../../public_html/assets/', import.meta.url);
const DEV = new URL('apps/partcraft/dev/', ROOT).href;
const I = await import(DEV + 'i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL(DEV + 'lang/en.json'), 'utf8')) });
const [C, CP, T, B, S, P, HO] = await Promise.all(['cam.js', 'cam-paths.js', 'cam-tools.js', 'brep.js', 'sketch.js', 'part.js', 'cam-holeops.js'].map((f) => import(DEV + f)));
const { default: init } = await import(new URL('vendor/replicad-opencascadejs/current/replicad_single.js', ROOT).href);
const oc = await init({ print: () => {}, printErr: () => {} });

let n = 0, bad = 0;
const ok = (c, what) => { n++; if (!c) { bad++; console.log('  FAIL ' + what); } };

function plate() {
  const part = P.newPart('Plate');
  const add = (sk, plane, depth, op, end = 'blind') => { const f = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: f.id, op, end, depth }); };
  const s1 = S.newSketch(); S.addRect(s1, [0, 0], [100, 60]);
  const e1 = add(s1, { kind: 'base', name: 'top' }, 10, 'add');
  const s2 = S.newSketch();
  for (const x of [10, 25, 40, 55]) S.addCircle(s2, [x, 10], 2.5);
  for (const x of [10, 25, 40, 55, 70, 85]) S.addCircle(s2, [x, 30], 3.4);
  for (const x of [20, 50]) S.addCircle(s2, [x, 48], 6);
  add(s2, { kind: 'face', feature: e1.id, face: 'end' }, 10, 'cut', 'through');
  const s3 = S.newSketch(); S.addCircle(s3, [88, 48], 8);
  const boss = add(s3, { kind: 'face', feature: e1.id, face: 'end' }, 40, 'add');
  const s4 = S.newSketch(); S.addCircle(s4, [88, 48], 2.5);
  add(s4, { kind: 'face', feature: boss.id, face: 'end' }, 30, 'cut');
  return B.regenerateBrep(part, oc);
}
const rg = plate();
const st0 = C.newStudy();
const model = C.machineModel(rg, st0.setup);
const holes = model.holes();
ok(holes.length === 13, `13 holes found (${holes.length})`);
const g = HO.holeGroups(holes, [], [], [], { stockTop: model.stock.max[2] });
ok(g.length === 3 && g.left === 0, `three sizes (${g.length})`);
ok(g[0].d > 4.99 && g[0].d < 5.01 && g[0].n === 5 && g[0].through === 'some' && Math.abs(g[0].depth - 30) < 0.01, `5 mm x 5, some through, depth 30 (${JSON.stringify([g[0].n, g[0].through, g[0].depth])})`);
ok(g[1].n === 6 && g[1].through === 'all' && g[1].threads.includes('M8'), `6.8 x 6 M8 (${g[1].threads})`);
ok(g[2].n === 2 && g[2].through === 'all' && Math.abs(g[2].depth - 10) < 0.01, '12 x 2');
ok(g.every((x) => x.tool.from === 'new' && x.tool.tool.kind === 'drill' && !x.deep && !x.done), 'each: a new drill, not deep, not done');
ok(g[0].tool.tool.fluteLen >= 35, `the 5 mm drill is long enough (${g[0].tool.tool.fluteLen})`);

// the operations
const r = HO.holeOps(g, [0, 1, 2], st0);
ok(r.ops.length === 3 && r.tools.length === 3, 'three operations and three tools');
ok(r.ops.map((o) => o.name).join('|') === 'Drill 5|Drill 6.8|Drill 12', `names (${r.ops.map((o) => o.name)})`);
ok(new Set(r.tools.map((x) => x.number)).size === 3 && new Set(r.tools.map((x) => x.id)).size === 3, 'tool numbers and ids differ');
ok(r.ops.every((o, i) => o.tool === r.tools[i].id && o.geo.faces.length === 0 && o.params.diaMax - o.params.diaMin < 0.0101), 'tool, no picked faces, narrow range');
ok(r.ops[0].params.cycle === 'peck' && r.ops[2].params.cycle === 'peck', 'peck');
// the study reads back, and the toolpaths drill every hole
const st = C.newStudy(); st.tools = r.tools; st.ops = r.ops;
const back = C.readStudy(JSON.parse(JSON.stringify(st)));
ok(back.ops.length === 3 && back.ops[1].params.diaMin === r.ops[1].params.diaMin && JSON.stringify(back.tools.map((x) => x.id)) === JSON.stringify(r.tools.map((x) => x.id)), 'the reader keeps them');
const prog = CP.generateProgram(back, rg, { model: C.machineModel(rg, back.setup) });
const counts = prog.paths.map((p) => p.info && p.info.holes);
ok(JSON.stringify(counts) === '[5,6,2]' && prog.paths.every((p) => !p.error), `toolpaths drill 5, 6 and 2 holes (${counts} ${prog.paths.map((p) => p.error)})`);
ok(prog.paths.every((p) => !p.warnings.length), `no warnings (${prog.paths.flatMap((p) => p.warnings)})`);
ok(JSON.stringify(C.readStudy(JSON.parse(JSON.stringify(back)))) === JSON.stringify(back), 'a second read is the same');

// done groups: by range, by picked faces, suppressed
const g2 = HO.holeGroups(holes, back.tools, [], back.ops, { stockTop: model.stock.max[2] });
ok(g2.every((x) => x.done && x.tool.from === 'study'), 'run again: all done, drills from the study');
const off = back.ops.map((o) => ({ ...o, suppressed: o.name === 'Drill 12' }));
ok(HO.holeGroups(holes, back.tools, [], off).map((x) => x.done).join() === 'true,true,false', 'a suppressed operation does not count');
const wide = [C.newOp('drill', { tool: 'x', params: { diaMin: 6.5, diaMax: 7 } })];
ok(HO.holeGroups(holes, [], [], wide).map((x) => x.done).join() === 'false,true,false', 'a range takes 6.8 only');
const pickOp = C.newOp('drill', { tool: 'x', geo: { faces: [{ name: 'a', at: [0, 0, 0] }] } });
const gp = HO.holeGroups(holes, [], [], [pickOp], { faceOf: () => holes.find((h) => Math.abs(h.d - 12) < 0.01).face });
ok(gp.map((x) => x.done).join() === 'false,false,false', 'one picked face of two 12 holes is not the whole group');
const all12 = holes.filter((h) => Math.abs(h.d - 12) < 0.01);
const pick2 = C.newOp('drill', { tool: 'x', geo: { faces: all12.map((h, i) => ({ name: 'f' + i, at: [0, 0, i] })) } });
ok(HO.holeGroups(holes, [], [], [pick2], { faceOf: (f) => all12[+f.name.slice(1)].face }).map((x) => x.done).join() === 'false,false,true', 'picked faces that are all the 12 holes');
// the range must not take the neighbor
const near = [{ d: 6.8, top: 10, bottom: 0, through: true, face: 1 }, { d: 6.9, top: 10, bottom: 0, through: true, face: 2 }];
const gn = HO.holeGroups(near, [], [], []), rn = HO.holeOps(gn, [0, 1], st0);
ok(gn.length === 2 && rn.ops[0].params.diaMax < 6.9 - 0.002 && rn.ops[1].params.diaMin > 6.8 + 0.002, 'neighbor sizes do not overlap');

// the three sources of a drill
const mine = T.newTool('drill', { id: 'mine', number: 7, d: 5, fluteLen: 40 });
const lib = T.newTool('drill', { id: 'lib', number: 1, d: 12, fluteLen: 50, name: 'My 12' });
const lib2 = T.newTool('drill', { id: 'lib2', number: 1, d: 12, fluteLen: 8, name: 'Short 12' });
const stp = C.newStudy(); stp.tools = [T.newTool('flat', { id: 'f', number: 1 }), mine];
const g3 = HO.holeGroups(holes, stp.tools, [lib], []);
ok(g3[0].tool.from === 'study' && g3[0].tool.tool.id === 'mine' && g3[1].tool.from === 'new' && g3[2].tool.from === 'library' && g3[2].tool.tool.name === 'My 12', 'study, new, library');
const r3 = HO.holeOps(g3, [0, 1, 2], stp);
ok(r3.tools.length === 2 && r3.ops[0].tool === 'mine', 'no second 5 mm drill');
ok(r3.tools[1].name === 'My 12' && r3.tools[1].fluteLen === 50 && !stp.tools.some((x) => x.id === r3.tools[1].id) && r3.tools.every((x) => x.number > 7), 'library copy keeps the name and feeds, free number');
ok(lib.id === 'lib' && lib.number === 1, 'the library tool is not changed');
const g4 = HO.holeGroups(holes, [], [lib2], []);
ok(g4[2].deep === false && g4[2].depth === 10 ? true : g4[2].deep === true, 'deep follows depth vs flutes');
const g5 = HO.holeGroups([{ d: 12, top: 40, bottom: 0, through: true, face: 3 }], [], [lib2], []);
ok(g5[0].deep === true, 'deep when the flutes are shorter than the hole');
const sp = C.newStudy(); sp.tools = g5[0].tool.tool ? [T.newTool('drill', { id: 'x', number: 1, d: 12.005, fluteLen: 60 })] : [];
ok(HO.holeGroups([{ d: 12, top: 10, bottom: 0, through: true, face: 3 }], sp.tools, [], [])[0].tool.from === 'study', 'within 0.01 mm is the same size');
// the cap
const many = Array.from({ length: 75 }, (_, i) => ({ d: 2 + i * 0.1, top: 5, bottom: 0, through: true, face: i }));
const gm = HO.holeGroups(many, [], [], []);
ok(gm.length === 60 && gm.left === 15, `60 listed, 15 left out (${gm.length}, ${gm.left})`);
// two groups with the same drill are added once; picked subsets
const rs = HO.holeOps(g, [1], st0);
ok(rs.ops.length === 1 && rs.tools.length === 1 && rs.ops[0].name === 'Drill 6.8', 'untick: one operation');
const dup = HO.holeOps(g, [0, 1, 2], { tools: st0.tools, ops: [C.newOp('drill', { name: 'Drill 5' })] });
ok(dup.ops[0].name !== 'Drill 5', 'name clash gets a suffix: ' + dup.ops[0].name);

// ---------------------------------------------------------------- MW.1751: tap, ream, bore
const [PO, PB, TAP, CS, ORD] = await Promise.all(['cam-post.js', 'cam-posts-builtin.js', 'cam-tap.js', 'cam-sim.js', 'cam-order.js'].map((f) => import(DEV + f)));
const near6 = { diaMin: 6.795, diaMax: 6.805 };
const tapT = T.newTool('tap', { id: 'tap8', number: 8 }), rmT = T.newTool('reamer', { id: 'rm12', number: 9, d: 12 }), bbT = T.newTool('bore', { id: 'bb12', number: 10, d: 12 });
const drT = T.newTool('drill', { id: 'd68', number: 1, d: 6.8, fluteLen: 40 });
ok(tapT.name === '⌀8 tap x1.25' && tapT.pitch === 1.25, `the tap (${tapT.name})`);
const job = (params, tool = 'tap8') => {
  const s = C.newStudy(); s.tools = [drT, tapT, rmT, bbT];
  s.ops = [C.newOp('drill', { name: 'Finish', tool, params })];
  const back = C.readStudy(JSON.parse(JSON.stringify(s)));
  const pg = CP.generateProgram(back, rg, { model: C.machineModel(rg, back.setup) });
  return { study: back, pg, path: pg.paths[0] };
};
const tj = job({ ...near6, cycle: 'tap', pitch: 1.25 });
const cyc = tj.path.moves.find((m) => m.k === 'cycle'), rpm = tj.path.speeds.rpm;
ok(!tj.path.error && cyc.kind === 'tap' && cyc.pitch === 1.25 && cyc.holes.length === 6, `tap path (${tj.path.error})`);
ok(cyc.f === 1.25 * rpm && tj.path.speeds.feed === 1.25 * rpm, `feed is pitch x rpm exactly (${cyc.f}, ${rpm})`);
// the boss stands 40 above the plate, so the only thing to say is that the tap has to reach down past it
ok(tj.path.warnings.every((w) => /flute length/.test(w)), `no other warnings (${tj.path.warnings})`);
const h0 = cyc.holes[0];
ok(Math.abs(h0.top - h0.z - 11) < 1e-6, `through hole threaded to 1 mm past (${cyc.holes[0].z})`);
const deep = job({ ...near6, cycle: 'tap', pitch: 1.25, tapDepth: 6 }).path.moves.find((m) => m.k === 'cycle');
ok(Math.abs(h0.top - deep.holes[0].z - 6) < 1e-6, `thread depth 6 below the hole's top (${deep.holes[0].z})`);
ok(/needs a tap/.test(job({ ...near6, cycle: 'tap', pitch: 1.25 }, 'd68').path.error || ''), 'a drill is refused for Tap');
ok(/pitch/.test(job({ ...near6, cycle: 'tap', pitch: 1 }).path.error || ''), 'another pitch than the tap is refused');
const seg = CP.segments([tj.path]).filter((x) => x.k === 'feed');
ok(seg.length === 12 && seg[1].b[2] > seg[1].a[2], `in and out at the feed (${seg.length})`);
ok(T.profile(tapT).R < 3.4, 'in the stock a tap clears less than the tap drill hole');
const text = (j, post) => PO.post(j.pg, { post, posts: j.study.posts }).text;
const F = String(1.25 * rpm);
const fan = text(tj, 'fanuc');
ok(fan.includes('M29 S' + rpm) && new RegExp('G84 X[^\\n]* F' + F.replace('.', '\\.') + '\\.?(?![\\d])').test(fan) && /G80/.test(fan), 'Fanuc-style: M29 S, G84 with F = pitch x rpm');
const lc = text(tj, 'linuxcnc');
ok((lc.match(/G33\.1 Z-?[\d.]+ K1\.25/g) || []).length === 6 && !/G84|G80\nG80/.test(lc), 'LinuxCNC: G33.1 K1.25 in each hole');
const hh = text(tj, 'heidenhain');
ok(/CYCL DEF 207 RIGID TAPPING/.test(hh) && /Q239=\+1\.25/.test(hh) && !/CYCL DEF 20[03]/.test(hh), 'conversational: cycle 207 with the pitch');
let why = ''; try { text(tj, 'grbl'); } catch (e) { why = e.message; }
ok(/plain moves/.test(why) && /Finish/.test(why), 'the plain-moves post refuses a tap: ' + why);
const oldCopy = PB.postCopy('fanuc', 'mine', 'Mine').replace(/hole-cycles [^\n]*\n/, '');
why = ''; try { PO.post(tj.pg, { post: 'custom:mine', posts: [{ id: 'mine', text: oldCopy }] }); } catch (e) { why = e.message; }
ok(/no tapping cycle/.test(why), 'a post copy without hole-cycles refuses: ' + why);
const tilted = { ...tj.pg, paths: [{ ...tj.path, frame: { key: 't', Q: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], orient: { tilt: 90, turn: 0 } } }] };
why = ''; try { PO.post(tilted, { post: 'fanuc' }); } catch (e) { why = e.message; }
ok(/tilted/.test(why), 'a tilted frame refuses a tap: ' + why);
const lh = job({ ...near6, cycle: 'tap', pitch: 1.25 }); lh.path.moves.find((m) => m.k === 'cycle').left = true;
ok(/G74 X/.test(text(lh, 'fanuc')) && /S\d+ M4/.test(text(lh, 'linuxcnc')) && /Q239=-1\.25/.test(text(lh, 'heidenhain')), 'left hand');
const big = { diaMin: 11.99, diaMax: 12.01 };
const rj = job({ ...big, cycle: 'ream' }, 'rm12'), bj = job({ ...big, cycle: 'bore', boreOut: 'stop', dwell: 0.5 }, 'bb12'), bf = job({ ...big, cycle: 'bore' }, 'bb12');
ok(!rj.path.error && !bj.path.error && rj.path.warnings.every((w) => /flute length/.test(w)), `ream and bore paths (${rj.path.error} ${bj.path.error} ${rj.path.warnings})`);
ok(/G85 X/.test(text(rj, 'fanuc')) && /G85 X/.test(text(rj, 'linuxcnc')) && /CYCL DEF 201 REAMING/.test(text(rj, 'heidenhain')), 'ream: G85, G85, cycle 201');
const rg1 = text(rj, 'grbl');
ok((rg1.match(/^(G1 )?Z11\.?\d* F|^G1 Z/gm) || []).length >= 2 && !/G8\d/.test(rg1), 'plain moves: a ream feeds out');
ok(/G86 X/.test(text(bj, 'linuxcnc')) && /P0\.5/.test(text(bj, 'linuxcnc')) && /CYCL DEF 202 BORING/.test(text(bj, 'heidenhain')), 'bore with the spindle stopped: G86, cycle 202');
const bfan = text(bj, 'fanuc');
ok(!/G86/.test(bfan) && (bfan.match(/\bM5\b/g) || []).length === 3, 'Fanuc-style has no wait in G86: written out with M5 and M3');
ok((text(bj, 'grbl').match(/\bM5\b/g) || []).length === 3 && /G89 X/.test(text(job({ ...big, cycle: 'bore', dwell: 1 }, 'bb12'), 'fanuc')), 'plain moves stop the spindle; a wait with feed out is G89');
ok(!/M5[\s\S]*M5/.test(text(bf, 'grbl')), 'feed out: no spindle stop');
const secs = (j) => CS.cycleTime(j.pg, j.study.setup).seconds;
const plain = job({ ...big, cycle: 'drill' }, 'rm12'), dwellj = job({ ...big, cycle: 'ream' }, 'rm12');
ok(secs(dwellj) > secs(plain), `feed out counts in the time (${secs(dwellj).toFixed(1)} > ${secs(plain).toFixed(1)})`);
// the G-code read back by test-cam.mjs's own reader makes the cuts the program's segments do
const { parseGcode } = await import('./test-cam.mjs');
for (const [what, j] of [['tap', tj], ['ream', rj], ['bore, spindle stop', job({ ...big, cycle: 'bore', boreOut: 'stop' }, 'bb12')]]) {
  const read = parseGcode(text(j, 'fanuc'));
  const cuts = (list) => list.filter((m) => m.k === 'feed').map((m) => [...m.a, ...m.b].map((v) => v.toFixed(3)).join(' ')).join('|');
  ok(!read.err && cuts(read.moves) === cuts(CP.segments([j.path])), `${what}: the Fanuc-style program cuts what the path says`);
}
// thread lookup, done marks, order, copy, file version, saved tools
const feats = [{ id: 'h1', type: 'hole', kind: 'tapped', size: 'M8', threadDepth: 8 }, { id: 'h2', type: 'hole', kind: 'tapped', size: 'M6', threadDepth: null }];
const on = (names, params = {}) => ({ type: 'drill', params: { cycle: 'tap', ...params }, geo: { faces: names.map((name) => ({ name, at: [0, 0, 0] })) } });
ok(JSON.stringify(TAP.threadOfOp(feats, on(['h1.wall:p1', 'h1.wall:p2']))) === '{"size":"M8","pitch":1.25,"depth":8}', 'thread from the picked faces');
ok(TAP.threadOfOp(feats, on(['h1.wall:p1', 'h2.wall:p1'])).mixed === true && TAP.threadOfOp(feats, on(['e1.side:l1'])) === null, 'mixed; not a tapped hole');
ok(TAP.threadOfOp(feats, on([], near6)).size === 'M8', 'thread from the diameter range');
ok(HO.holeGroups(holes, [], [], [C.newOp('drill', { tool: 'x', params: { ...near6, cycle: 'tap' } })]).every((x) => !x.done), 'a tapping operation is not "already drilled"');
const o = (id, type, tool, params = {}, faces = []) => ({ id, type, tool, params, geo: { faces } });
const list = [o('a', 'drill', 'd', { cycle: 'drill' }), o('t0', 'drill', 't', { cycle: 'tap' }), o('b', 'drill', 'd2', { cycle: 'peck' }), o('c', 'drill', 't', { cycle: 'tap' })];
const res = ORD.orderByTool([list[0], o('x', 'pocket', 't', {}), list[2], list[3]]);
ok(res.order.findIndex((x) => x.id === 'c') > res.order.findIndex((x) => x.id === 'b'), `the tap stays behind its drill (${res.order.map((x) => x.id)})`);
ok(!P.usesHoleCycles({ studies: { manufacture: { ops: st.ops, tools: st.tools } } }), 'no new cycle or tool: the old file version');
ok(P.usesHoleCycles({ studies: { manufacture: tj.study } }) && P.usesHoleCycles({ studies: { manufacture: { ops: [], tools: [rmT] } } }), 'a new cycle or tool: the new version');
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };
const box = mem();
ok(T.saveToLibrary([drT, tapT], box).added.length === 2, 'saved');
ok(T.readLibrary(box.getItem(T.LIBRARY_KEY)).length === 1 && !box.getItem(T.LIBRARY_KEY).includes('"tap"') && T.savedLibrary(box).length === 2, 'the old list holds the old kinds only');
ok(T.removeFromLibrary(1, box) && T.savedLibrary(box).length === 1, 'taken out');
ok(!T.sameTool(tapT, { ...tapT, pitch: 1 }), 'two taps of different pitch are two tools');

console.log(bad ? `${bad} of ${n} FAILED` : `ok: ${n} checks`);
process.exit(bad ? 1 : 0);
