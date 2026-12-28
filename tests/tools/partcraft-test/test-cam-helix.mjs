#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-cam-helix.mjs — MW.1752: the helix helper (cam-helix.js), Bore milling and Thread milling (cam-bore.js): radii, pitch per
 * turn, direction, feed at the tool's centre, refusals, the part's own thread on a face, the file version and order by tool.
 * A 160 × 60 × 30 block: a 30 mm through hole, a 20 mm blind hole 15 deep, an M24 tapped hole and a 30 mm threaded boss.
 *   node tools/partcraft-test/test-cam-helix.mjs
 */
import fs from 'node:fs';
import './fixtures.mjs';

const ROOT = new URL('../../public_html/assets/', import.meta.url);
const DEV = new URL('apps/partcraft/dev/', ROOT).href;
const I = await import(DEV + 'i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL(DEV + 'lang/en.json'), 'utf8')) });
const [C, CP, T, B, S, P, BO, H, TH, ORD, CC] = await Promise.all(['cam.js', 'cam-paths.js', 'cam-tools.js', 'brep.js', 'sketch.js', 'part.js', 'cam-bore.js', 'cam-helix.js', 'threads.js', 'cam-order.js', 'cam-copy.js'].map((f) => import(DEV + f)));
const { default: init } = await import(new URL('vendor/replicad-opencascadejs/current/replicad_single.js', ROOT).href);
const oc = await init({ print: () => {}, printErr: () => {} });

let n = 0, bad = 0;
const ok = (c, what) => { n++; if (!c) { bad++; console.log('  FAIL ' + what); } };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const rad = (s) => Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1]);

// ---- the helper alone
{
  const moves = [];
  const Pth = { prim(p, z0, z1, f) { moves.push({ p, z0, z1, f }); } };
  const a = H.helix(Pth, { c: [0, 0], r: 5, z0: 1, z1: -5, turns: 6 / 2, ccw: true, f: 100 });
  ok(moves.length === 3 && moves.every((m) => near(m.p.sw, 2 * Math.PI)) && near(a, 6 * Math.PI), 'three turns counter-clockwise');
  ok(near(moves[0].z0 - moves[0].z1, 2) && near(moves[2].z1, -5), 'two down each turn, ends at the bottom');
  ok(near(H.feedAtCentre(600, 2, 4, true), 200) && near(H.feedAtCentre(600, 16, 4, false), 800) && near(H.feedAtCentre(600, 5, 5, true), 300), 'feed at the centre: slower inside, faster round a boss');
  ok(near(BO.minorDiameter(24, 3, true), 20.752404) && near(BO.minorDiameter(30, 2, false), 27.546262), 'minor diameters');
  const r = BO.boreRadii(14.9, 5, 5);
  ok(near(r[0], 4.5) && near(r[r.length - 1], 14.9) && r.every((x, i) => !i || (x > r[i - 1] && x - r[i - 1] <= 5 + 1e-9)) && BO.boreRadii(4, 5, 5).length === 1, `radii outward ${r}`);
}

// ---- the part
function block() {
  const part = P.newPart('Bores');
  const add = (sk, plane, depth, op, end = 'blind') => { const f = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: f.id, op, end, depth }); };
  const s1 = S.newSketch(); S.addRect(s1, [0, 0], [160, 60]);
  const e1 = add(s1, { kind: 'base', name: 'top' }, 30, 'add');
  const top = { kind: 'face', feature: e1.id, face: 'end' };
  const s2 = S.newSketch(); S.addCircle(s2, [25, 30], 15); add(s2, top, 30, 'cut', 'through');
  const s3 = S.newSketch(); S.addCircle(s3, [60, 30], 10); add(s3, top, 15, 'cut');
  const s4 = S.newSketch(); S.addPoint(s4, 95, 30);
  const sk4 = P.addFeature(part, 'sketch', { plane: top, sketch: s4 });
  const hole = P.addFeature(part, 'hole', { sketch: sk4.id, kind: 'tapped', size: 'M24', d: 21, through: true, depth: 30 });
  const s5 = S.newSketch(); S.addCircle(s5, [135, 30], 15); add(s5, top, 20, 'add');
  return { part, hole };
}
const { part, hole } = block();
let rg = B.regenerateBrep(part, oc);
const boss = rg.faces.find((f) => f.type === 'cylinder' && near(f.r, 15) && near(f.axis.o[0], 135));
ok(!!boss, 'the boss face');
const thr = P.addFeature(part, 'thread', { faces: [B.faceRef(boss)], form: 'iso', size: 'M30×2', length: null, flip: false, modelled: false, hand: 'right' });
rg = B.regenerateBrep(part, oc);
ok([...rg.results.values()].every((r) => r.status !== 'error'), 'the part builds ' + JSON.stringify([...rg.results.values()].filter((r) => r.status !== 'ok')));

const study = C.newStudy();
const model = C.machineModel(rg, study.setup);
const round = (x, r) => model.faceIndex(B.faceRef(rg.faces.find((f, i) => { const h = model.cylinderInfo(i); return h && near(h.r, r, 1e-3) && near(model.toM(f.axis.o)[0], model.toM([x, 30, 0])[0], 1e-3); })));
const holesM = model.holes();
const rf = (cx, r) => B.faceRef(rg.faces.find((f) => f.type === 'cylinder' && near(f.r, r, 0.02) && near(f.axis.o[0], cx, 1e-3)));
const h30 = rf(25, 15), h20 = rf(60, 10), hTap = B.faceRef(rg.faces.find((f) => f.type === 'cylinder' && near(f.axis.o[0], 95, 1e-3))), hBoss = rf(135, 15);
const info = (ref) => model.cylinderInfo(model.faceIndex(ref));
ok(info(h30).hole && info(h30).through && info(h20).hole && !info(h20).through && info(hTap).hole && !info(hBoss).hole, 'holes and boss told apart');

// ---- the part's own thread on a face
const thTap = BO.threadForRound(info(hTap), rg.threads, part.features, model.toM);
const thBoss = BO.threadForRound(info(hBoss), rg.threads, part.features, model.toM);
ok(thTap && thTap.diameter === 24 && thTap.pitch === 3 && thTap.hand === 'right' && thTap.length > 20, 'tapped hole: M24 × 3 ' + JSON.stringify(thTap));
ok(thBoss && thBoss.diameter === 30 && thBoss.pitch === 2 && near(thBoss.length, 20, 0.01), 'boss thread: M30 × 2 ' + JSON.stringify(thBoss));
ok(BO.threadForRound(info(h30), rg.threads, part.features, model.toM) === null, 'a plain hole has no thread');

// ---- the operations
study.tools.push(T.newTool('flat', { id: 'em10', number: 8, d: 10, fluteLen: 35 }), T.newTool('flat', { id: 'em20', number: 9, d: 20, fluteLen: 35 }),
  T.newTool('threadmill', { id: 'tm12', number: 10, d: 12, fluteLen: 35 }), T.newTool('threadmill', { id: 'tm3', number: 11, d: 16, fluteLen: 15, pitch: 3, rows: 5 }));
const run = (type, tool, faces, params = {}) => {
  const st = structuredClone(study);
  st.ops = [C.newOp(type, { id: 'o1', tool, name: 'o', geo: { faces, edges: [] }, params: { ...C.defaultParams(type), ...params } })];
  const prog = CP.generateProgram(st, rg);
  const p = prog.paths[0];
  return { p, segs: p.error ? [] : CP.segments([p]) };
};
const arcsAbout = (segs, ref) => { const c = info(ref).c; return segs.filter((s) => s.k === 'arc' && near(s.c[0], c[0], 1e-4) && near(s.c[1], c[1], 1e-4)); };

{
  const { p, segs } = run('bore', 'em10', [h30], { pitch: 2, stepover: 0.5 });
  ok(!p.error && !p.warnings.length, 'bore 30: ' + (p.error || p.warnings.join(' ')));
  const a = arcsAbout(segs, h30), radii = [...new Set(a.map((s) => +rad(s).toFixed(3)))];
  ok(near(Math.max(...radii), 10) && radii.length >= 3, `the wall is reached at centre radius 10 by several helices ${radii}`);
  ok(a.some((s) => near(rad(s), 9.9, 1e-6) && s.a[2] - s.b[2] > 0.5), 'the helix goes down, leaving the finish allowance');
  const z = info(h30).bottom - 1;
  ok(near(Math.min(...segs.map((s) => s.b[2])), z, 1e-6), 'through: past the bottom by the breakthrough');
  const fin = a.filter((s) => near(rad(s), 10, 1e-6));
  ok(fin.length === 2 && fin.every((s) => near(s.a[2], z) && near(s.b[2], z) && s.sw > 0), 'finish pass: one flat full circle at full depth, climb = counter-clockwise');
  ok(near(fin[0].f, p.speeds.feed * 10 / 15, 1e-6), 'feed at the centre for that circle');
  const turns = a.filter((s) => near(rad(s), 4.5, 1e-6) && s.a[2] - s.b[2] > 1e-6);
  ok(turns.every((s) => (s.a[2] - s.b[2]) * (2 * Math.PI / Math.abs(s.sw)) <= 2 + 1e-6), '2 mm each turn');
  ok(run('bore', 'em10', [h30], { climb: false }).segs.filter((s) => s.k === 'arc').every((s) => s.sw < 0), 'conventional is clockwise');
  const sp = run('bore', 'em10', [h30], { springPass: true });
  ok(arcsAbout(sp.segs, h30).filter((s) => near(rad(s), 10, 1e-6)).length === 4, 'spring pass repeats the circle');
  const sim = CP.generateProgram({ ...structuredClone(study), ops: [C.newOp('bore', { id: 'o1', tool: 'em10', geo: { faces: [h30, h20], edges: [] }, params: C.defaultParams('bore') })] }, rg);
  ok(!sim.paths[0].error && !sim.paths[0].noSim, 'bore 30 and 20 together, simulated');
  const b = run('bore', 'em10', [h20]).segs;
  ok(near(Math.min(...b.map((s) => s.b[2])), info(h20).bottom, 1e-6), 'blind: ends at the bottom');
  ok(/20 mm cutter is too wide for a 20 mm hole/.test(run('bore', 'em20', [h20]).p.error || ''), 'a 20 mm cutter in a 20 mm hole is refused: ' + run('bore', 'em20', [h20]).p.error);
  ok(/smaller than/.test(run('bore', 'em10', [h30], { diameter: 25 }).p.error || ''), 'a bore smaller than the hole is refused');
  ok(!!run('bore', 'em10', [hBoss]).p.error, 'bore refuses a boss');
}
{
  const P3 = { diameter: thTap.diameter, pitch: 3, length: thTap.length, passes: 1 };
  const { p, segs } = run('threadmill', 'tm12', [hTap], P3);
  ok(!p.error && p.noSim, 'thread in the M24 hole, left out of the stock picture: ' + p.error);
  const a = arcsAbout(segs, hTap).filter((s) => near(rad(s), 6, 1e-6));
  const turns = a.reduce((s, x) => s + Math.abs(x.sw), 0) / (2 * Math.PI);
  ok(near(turns, thTap.length / 3, 1e-6), `single point: depth / pitch turns (${turns})`);
  ok(a.every((s) => near((s.b[2] - s.a[2]) * (2 * Math.PI / Math.abs(s.sw)), 3, 1e-6) && s.sw > 0), 'right hand climb: counter-clockwise and upward, 3 mm a turn, edge at radius 12');
  const L = arcsAbout(run('threadmill', 'tm12', [hTap], { ...P3, hand: 'left' }).segs, hTap).filter((s) => near(rad(s), 6, 1e-6));
  ok(L.every((s) => s.sw > 0 && s.b[2] < s.a[2]), 'left hand climb: the other way in Z');
  const V = arcsAbout(run('threadmill', 'tm12', [hTap], { ...P3, climb: false }).segs, hTap).filter((s) => near(rad(s), 6, 1e-6));
  ok(V.every((s) => s.sw < 0 && s.b[2] < s.a[2]), 'right hand conventional: clockwise and downward');
  const two = arcsAbout(run('threadmill', 'tm12', [hTap], { ...P3, passes: 3, springPass: true }).segs, hTap);
  const radii = [...new Set(two.map((s) => +rad(s).toFixed(4)))].filter((r) => r > 3.1);
  ok(radii.length === 3 && near(Math.max(...radii), 6) && near(two.filter((s) => near(rad(s), 6, 1e-6)).reduce((s, x) => s + Math.abs(x.sw), 0) / (2 * Math.PI), 2 * thTap.length / 3, 1e-6), `three passes and a spring pass ${radii}`);
  const multi = run('threadmill', 'tm3', [hTap], { ...P3, length: 24 });
  const m = arcsAbout(multi.segs, hTap).filter((s) => near(rad(s), 4, 1e-6));
  ok(!multi.p.error && near(m.reduce((s, x) => s + Math.abs(x.sw), 0) / (2 * Math.PI), 2, 1e-6), 'a five-row cutter: one turn at each of two stations ' + multi.p.error);
  ok(/pitch/.test(run('threadmill', 'tm3', [hTap], { ...P3, pitch: 2 }).p.error || ''), 'a 3 mm comb refuses a 2 mm thread');
  ok(/does not fit/.test(run('threadmill', 'tm12', [hTap], { ...P3, diameter: 24, pitch: 3 }).p.error || '') === false, '12 mm cutter fits');
  study.tools.push(T.newTool('threadmill', { id: 'big', number: 12, d: 21, fluteLen: 35 }));
  ok(/does not fit/.test(run('threadmill', 'big', [hTap], P3).p.error || ''), 'a 21 mm cutter does not fit the minor diameter');
  ok(/pitch/.test(run('threadmill', 'tm12', [hTap], { diameter: 0, pitch: 0 }).p.error || ''), 'no size typed is refused');
  const bs = run('threadmill', 'tm12', [hBoss], { diameter: 30, pitch: 2, length: 20, passes: 1 });
  const o = arcsAbout(bs.segs, hBoss), rOut = BO.minorDiameter(30, 2, false) / 2 + 6;
  const main = o.filter((s) => near(rad(s), rOut, 1e-6));
  ok(!bs.p.error && main.length > 0 && main.every((s) => s.sw < 0 && s.b[2] < s.a[2]), 'boss: outside at the minor diameter, climb = clockwise, downward ' + bs.p.error);
  ok(near(main[0].f, bs.p.speeds.feed * rOut / (rOut - 6), 1e-6), 'the centre goes faster round a boss');
}

// ---- file, order, copy
{
  const st = structuredClone(study);
  st.ops = [C.newOp('threadmill', { id: 'o1', tool: 'tm3', geo: { faces: [hTap], edges: [] }, params: { ...C.defaultParams('threadmill'), diameter: 24, pitch: 3 } })];
  const back = C.readStudy(JSON.parse(JSON.stringify(st)));
  ok(back.ops[0].params.diameter === 24 && back.tools.find((x) => x.id === 'tm3').rows === 5 && back.tools.find((x) => x.id === 'tm3').pitch === 3, 'the study reads back');
  const withOp = { ...part, studies: { manufacture: st } };
  ok(P.fileVersion(withOp) === P.VERSION || P.usesBoreThread(withOp), 'a part with these says the new version');
  ok(P.fileVersion({ ...part, studies: { manufacture: C.newStudy() } }) < P.fileVersion(withOp), 'a part without them keeps its old version');
  const ops = [{ id: 'a', type: 'drill', tool: 'x', geo: { faces: [{ name: 'h' }] } }, { id: 'b', type: 'pocket', tool: 'y', geo: { faces: [] } }, { id: 'c', type: 'drill', tool: 'x', geo: { faces: [] } }, { id: 'd', type: 'bore', tool: 'y', geo: { faces: [{ name: 'h' }] } }];
  const order = ORD.orderByTool(ops).order.map((o) => o.id);
  ok(order.indexOf('d') > order.indexOf('a') && order.indexOf('d') > order.indexOf('c'), 'order by tool: the bore stays after its drills ' + order);
  const from = C.newOp('bore', { id: 'f', tool: 'em10', params: { ...C.defaultParams('bore'), pitch: 2 } }), to = C.newOp('threadmill', { id: 't', tool: null, params: { ...C.defaultParams('threadmill'), pitch: 3 } });
  CC.copySettings(from, to, { tools: study.tools, suits: () => false });
  ok(to.params.pitch === 3, 'copying settings keeps a thread pitch');
  ok(T.sameTool(study.tools.find((x) => x.id === 'tm3'), study.tools.find((x) => x.id === 'tm3')) && !T.sameTool(study.tools.find((x) => x.id === 'tm3'), { ...study.tools.find((x) => x.id === 'tm3'), pitch: 2 }), 'thread mills differ by pitch');
}

// ---- the cut measures to size in the stock simulation (a height map): radius of the cut in 36 directions, both bores
{
  const CS = await import(DEV + 'cam-sim.js');
  const st = structuredClone(study);
  st.ops = [C.newOp('bore', { id: 'o1', tool: 'em10', geo: { faces: [h30, h20], edges: [] }, params: C.defaultParams('bore') })];
  const sim = new CS.Sim(model, { cell: 0.25 });
  const prog = CP.generateProgram(st, rg, { sim, model });
  const top = model.stock.max[2];
  for (const [ref, r, what] of [[h30, 15, '30'], [h20, 10, '20']]) {
    const h = info(ref), depth = h.through ? h.bottom - 1 : h.bottom;
    let inside = true, outside = true;
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * 2 * Math.PI, at = (rr) => sim.maxIn(h.c[0] + rr * Math.cos(a), h.c[1] + rr * Math.sin(a), 0);
      if (!(at(r - 0.4) <= depth + 0.01)) inside = false;
      if (!(at(r + 0.4) >= top - 1e-6)) outside = false;
    }
    ok(inside, what + ' mm bore: cut to depth 0.4 mm inside its wall all round');
    ok(outside, what + ' mm bore: stock untouched 0.4 mm outside its wall');
    ok(sim.maxIn(h.c[0], h.c[1], 0) <= depth + 0.01, what + ' mm bore: no core left in the middle');
  }
  ok(prog.paths[0].sim.gouges === 0 && !prog.paths[0].sim.rapidCuts, 'no gouge, no rapid through stock');
}

// ---- the programs: helical arcs, and short lines where a post has none
{
  const PO = await import(DEV + 'cam-post.js');
  const st = structuredClone(study);
  st.ops = [C.newOp('bore', { id: 'o1', tool: 'em10', name: 'Bore', geo: { faces: [h30], edges: [] }, params: { ...C.defaultParams('bore'), pitch: 2 } }),
    C.newOp('threadmill', { id: 'o2', tool: 'tm12', name: 'Thread', geo: { faces: [hTap], edges: [] }, params: { ...C.defaultParams('threadmill'), diameter: 24, pitch: 3, passes: 1 } })];
  const prog = CP.generateProgram(st, rg);
  for (const post of ['grbl', 'fanuc', 'linuxcnc']) ok(/^(N\d+ )?G0?3 X[^\n]* Z-?[\d.]+/m.test(PO.post(prog, { post, name: 'b' }).text), post + ' writes G3 with Z');
  const H = PO.post(prog, { post: 'heidenhain', name: 'b' }).text;
  ok((H.match(/ L X/g) || []).length > 300 && !/ C X[^\n]* Z/.test(H), 'the post with lines only writes the helix as short lines');
}

console.log(`test-cam-helix: ${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
