#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-cam-deburr.mjs — PartCraft's Deburr (cam-deburr.js, MW.1783): the signed angle on a box, a pocket and a wedge; what a
 * chamfer mill and a ball can reach; on a level edge the tool stands where the Chamfer operation puts it (a square boss); the
 * path on a sloped edge changes height; beside a wall it is trimmed; the simulation reports no gouge; the file version.
 *   node tools/partcraft-test/test-cam-deburr.mjs   (or runCamDeburrTests() from test-cam.mjs)
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deburrBlock, deburrBoss } from './fixtures-deburr.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

export async function runCamDeburrTests({ ok, section, near, oc = null }) {
  const C = await import(DEV + 'cam.js');
  const CP = await import(DEV + 'cam-paths.js');
  const CS = await import(DEV + 'cam-sim.js');
  const D = await import(DEV + 'cam-deburr.js');
  const B = await import(DEV + 'brep.js');
  const S = await import(DEV + 'sketch.js');
  const P = await import(DEV + 'part.js');
  const T = await import(DEV + 'cam-tools.js');
  if (!oc) {
    const { default: init } = await import(path.join(REPO, 'public_html/assets/vendor/replicad-opencascadejs/current/replicad_single.js'));
    oc = await init({ print: () => {}, printErr: () => {} });
  }
  const study = (tool = 'ch90', params = {}, type = 'deburr', geo = undefined) => {
    const st = C.newStudy();
    st.setup.stock = { ...st.setup.stock, side: 2, top: 0, bottom: 0 };
    st.ops = [C.newOp(type, { id: 'd', tool, params, ...(geo ? { geo } : {}) })];
    return st;
  };
  const run = (rg, st) => {
    const model = C.machineModel(rg, st.setup), sim = new CS.Sim(model, { cell: 0.2 });
    const prog = CP.generateProgram(C.readStudy(JSON.parse(JSON.stringify(st))), rg, { sim, model });
    return { res: prog.paths[0], model, sim };
  };
  const feeds = (moves) => moves.filter((m) => m.k === 'feed').map((m) => m.p);
  const ch = T.starterLibrary().find((x) => x.id === 'ch90');

  section('Deburr: a square boss, against the Chamfer operation');
  {
    const boss = deburrBoss(P, S), rg = B.regenerateBrep(boss, oc);
    const model = C.machineModel(rg, study().setup);
    const cutter = D.deburrCutter(ch, { breakWidth: 0.5, tipOffset: 0.5 });
    const f = D.findDeburr(model, { cutter, width: 0.5, limit: 30 });
    ok(f.edges.length === 8 && f.skipped.under === 4 && f.skipped.vertical === 8, `boss on a plate: 4 boss top + 4 plate top edges; 4 underside and 8 upright skipped (${f.edges.length}, ${JSON.stringify(f.skipped)})`);
    ok(f.edges.every((e) => near(e.angle, 90, 1e-6)), 'every one of them turns 90° outward (the boss foot, an inside corner, is not taken)');
    const top = model.faces.findIndex((x) => x.n && x.n[2] > 0.99 && near(x.o[2], model.top, 1e-6));
    const a = run(rg, study('ch90', { breakWidth: 0.5 })), b = run(rg, study('ch90', { width: 0.5 }, 'chamfer', { faces: [B.faceRef(rg.faces[top])] }));
    ok(!a.res.error && !b.res.error, 'both operations made paths ' + (a.res.error || b.res.error || ''));
    const z = model.top - 0.5 - 0.5, off = 0.5;
    const onBoss = feeds(a.res.moves).filter((p) => Math.abs(p[2] - z) < 1e-6);
    const ch0 = feeds(b.res.moves).filter((p) => Math.abs(p[2] - z) < 1e-6);
    ok(onBoss.length > 8 && ch0.length > 0, `tool tip at top − width − tip offset (${z.toFixed(3)}) in both`);
    const bb = (pts) => [0, 1].flatMap((k) => [Math.min(...pts.map((p) => p[k])), Math.max(...pts.map((p) => p[k]))]);
    ok(bb(onBoss).every((v, k) => near(v, bb(ch0)[k], 1e-6)), `the same outline: ${bb(onBoss).map((v) => v.toFixed(3))} / ${bb(ch0).map((v) => v.toFixed(3))} (offset ${off})`);
    ok(a.res.sim.gouges === 0 && a.res.sim.removed > 0, `simulation: ${a.res.sim.removed.toFixed(1)} mm³ removed, gouge cells ${a.res.sim.gouges}`);
  }

  section('Deburr: a block with a pocket, a boss, two holes, a sloped face and a filleted edge');
  {
    const part = deburrBlock(P, S, B, oc), rg = B.regenerateBrep(part, oc);
    const model = C.machineModel(rg, study().setup);
    const names = (k) => rg.edges[k].faces;
    const cutter = D.deburrCutter(ch, { breakWidth: 0.2, tipOffset: 0.5 });
    const f = D.findDeburr(model, { cutter, width: 0.2, limit: 30 });
    const taken = new Set(f.edges.map((e) => e.i));
    const flatZ = (k) => [model.edges[k].a[2], model.edges[k].at[2], model.edges[k].b[2]];
    const sloped = f.edges.filter((e) => Math.max(...e.line.map((p) => p[2])) - Math.min(...e.line.map((p) => p[2])) > 1);
    ok(sloped.length >= 2, `edges of the sloped face that run up and down are found (${sloped.length})`);
    ok(f.skipped.under > 0 && f.skipped.vertical > 0, `underside and upright edges are counted: ${JSON.stringify(f.skipped)}`);
    const holes = f.edges.filter((e) => model.edges[e.i].type === 'circle' && e.line.length > 20 && names(e.i).length === 2 && Math.abs(e.angle - 90) < 0.5);
    ok(holes.length >= 2, `the hole rims are found (${holes.length})`);
    const noHoles = D.findDeburr(model, { cutter, width: 0.2, limit: 30, holes: false });
    ok(noHoles.edges.length <= f.edges.length - 2, `without "also edges of holes" fewer edges (${noHoles.edges.length} < ${f.edges.length})`);
    const floor = rg.faces.findIndex((x, i) => model.faces[i].n && model.faces[i].n[2] > 0.99 && Math.abs(model.faces[i].o[2] - (model.top - 16)) < 1e-6);
    ok(floor >= 0 && ![...taken].some((k) => flatZ(k).every((v) => Math.abs(v - model.faces[floor].o[2]) < 1e-6) && names(k).includes(rg.faces[floor].name)), 'the pocket floor’s inside corners are not taken');
    const round = rg.faces.filter((x) => x.type === 'cylinder').find((x) => Math.abs(x.r - 3) < 1e-6);
    ok(!!round && ![...taken].some((k) => names(k).includes(round.name) && rg.edges[k].type === 'line'), 'the filleted edge’s smooth joins are not taken');
    const a = run(rg, study());
    ok(!a.res.error, 'a path ' + (a.res.error || ''));
    const d = a.res.info.deburr;
    ok(d.chains > 3 && d.edges === f.edges.length && d.trimmed > 0, `facts: ${JSON.stringify({ edges: d.edges, chains: d.chains, trimmed: d.trimmed, skipped: d.skipped })}`);
    ok(a.res.sim.gouges === 0 && a.res.sim.removed > 0, `simulation: ${a.res.sim.removed.toFixed(1)} mm³ removed, gouge cells ${a.res.sim.gouges}`);
    let ramp = false;
    for (let i = 1; i < a.res.moves.length; i++) { const p = a.res.moves[i - 1], q = a.res.moves[i]; if (q.k === 'feed' && Math.abs(q.p[2] - p.p[2]) > 0.05 && Math.hypot(q.p[0] - p.p[0], q.p[1] - p.p[1]) > 0.5) ramp = true; }
    ok(ramp, 'the path follows a sloped edge up or down');
    const st1 = study(); st1.setup.stock.top = 1;
    const w = run(rg, st1);
    ok(!w.res.error && w.res.sim.rapidCuts === 0 && w.res.sim.gouges === 0, `1 mm of stock left on top: fast moves through stock ${w.res.sim && w.res.sim.rapidCuts}`);
    // beside the boss wall (3 mm from the long edge) the path along that edge stops and starts again
    const wall = model.faces.filter((x) => x.n && Math.abs(x.n[1]) > 0.99).map((x) => x.o[1]).sort((p, q) => q - p);
    const rimY = wall[0], along = a.res.moves.filter((m) => m.k === 'feed' && m.p[1] > rimY && Math.abs(m.p[2] - (model.top - 8 - 0.2 - 0.5)) < 1e-6).map((m) => m.p[0]);
    ok(along.some((x) => x < 58) && !along.some((x) => x > 63 && x < 83), `beside the boss the back edge is left: tool positions there at x ${along.map((x) => x.toFixed(1)).join(' ')}`);
    // a ball cutter gives a path too
    const b = run(rg, study('bm6'));
    ok(!b.res.error && b.res.info.deburr.chains > 0 && b.res.sim.gouges === 0, `ball Ø6: ${b.res.error || b.res.info.deburr.edges + ' edges, gouge cells ' + b.res.sim.gouges}`);
    // leave one chain out
    const k = a.res.info.deburr.edgeIds[0];
    const ids = D.chainOfEdge(model, ch, C.newOp('deburr', {}).params, k);
    const c = run(rg, study('ch90', {}, 'deburr', { faces: [], edges: ids.map((i) => B.edgeRef(rg.edges[i])) }));
    ok(!c.res.error && c.res.info.deburr.left === ids.length && c.res.info.deburr.edges === d.edges - ids.length, `a chain of ${ids.length} left out: ${c.res.error || c.res.info.deburr.edges + ' edges'}`);
    ok(P.fileVersion({ ...part, studies: { manufacture: study() } }) === P.VERSION || P.fileVersion({ ...part, studies: { manufacture: study() } }) >= 271, 'a file with Deburr takes the new version');
    ok(P.fileVersion(part) < 271, 'a file without it keeps its version');
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let bad = 0, good = 0;
  const ok = (c, m) => { if (c) good++; else bad++; console.log((c ? '  ok ' : '  FAIL ') + m); };
  await runCamDeburrTests({ ok, section: (s) => console.log(s), near: (a, b, e) => Math.abs(a - b) <= e });
  console.log(`${good} passed, ${bad} failed`);
  process.exit(bad ? 1 : 0);
}
