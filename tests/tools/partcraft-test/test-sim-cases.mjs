// MW.1799: several load cases in one Simulation study. node tools/partcraft-test/test-sim-cases.mjs
import assert from 'node:assert/strict';
const PC = '../../public_html/assets/apps/partcraft/dev/';
const { readSimStudy, newSimStudy, simJob, simCasesJob, takesLoadSets } = await import(PC + 'sim.js');
const C = await import(PC + 'sim-cases.js');
const { fileVersion, VERSION } = await import(PC + 'part.js');
const { solveStudy, solveStudyCases } = await import(PC + 'fea.js');
const { tetSolve } = await import(PC + 'tet-worker.js');
const { hexSolve } = await import(PC + 'hex-worker.js');
const { simSolve } = await import(PC + 'sim-worker.js');
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok', name); };

// ---- a 60 x 10 x 10 mm bar, box mesh, faces: 0 = -x (held), 1 = +x (tip)
const L = 60, W = 10, H = 10;
function box() {
  const P = [], I = [], tf = [];
  const seen = new Map(), vid = (p) => { const key = p.join(); if (!seen.has(key)) { seen.set(key, P.length / 3); P.push(...p); } return seen.get(key); };
  const quad = (f, ...q) => { const [a, b, c, d] = q.map(vid); I.push(a, b, c, a, c, d); tf.push(f, f); };
  quad(0, [0, 0, 0], [0, 0, W], [0, H, W], [0, H, 0]);
  quad(1, [L, 0, 0], [L, H, 0], [L, H, W], [L, 0, W]);
  quad(2, [0, 0, 0], [L, 0, 0], [L, 0, W], [0, 0, W]);
  quad(3, [0, H, 0], [0, H, W], [L, H, W], [L, H, 0]);
  quad(4, [0, 0, 0], [0, H, 0], [L, H, 0], [L, 0, 0]);
  quad(5, [0, 0, W], [L, 0, W], [L, H, W], [0, H, W]);
  return { positions: Float32Array.from(P), indices: Uint32Array.from(I), triFace: Int32Array.from(tf) };
}
const faceRec = [[0, H / 2, W / 2, -1, 0, 0, H * W], [L, H / 2, W / 2, 1, 0, 0, H * W], [L / 2, 0, W / 2, 0, -1, 0, L * W], [L / 2, H, W / 2, 0, 1, 0, L * W], [L / 2, H / 2, 0, 0, 0, -1, L * H], [L / 2, H / 2, W, 0, 0, 1, L * H]]
  .map(([x, y, z, nx, ny, nz, area], i) => ({ name: 'f1.side:' + i, at: [x, y, z], type: 'plane', n: [nx, ny, nz], o: [x, y, z], area }));
const regen = { exact: true, faces: faceRec, mesh: box(), stats: { volume: L * W * H, bbox: { min: [0, 0, 0], max: [L, H, W] } } };
const ref = (i) => ({ name: faceRec[i].name, at: faceRec[i].at.slice() });

const plain = () => readSimStudy({ ...newSimStudy(), h: 5, seq: 2, constraints: [{ id: 'c1', type: 'fixed', faces: [ref(0)] }], loads: [{ id: 'l2', type: 'force', faces: [ref(1)], total: 100, dir: [0, -1, 0] }] });
const two = () => {
  const s = plain();
  C.addCase(s);
  s.seq++; s.loads = [{ id: 'l' + s.seq, type: 'force', faces: [ref(1)], total: 250, dir: [0, 0, 1] }];
  return readSimStudy(s);
};

ok('a study without cases reads as before', () => { const s = plain(); assert.equal(s.cases, undefined); assert.equal(s.caseShown, undefined); assert.equal(C.studyForCase(s), s); });
ok('adding the first case keeps the loads as case 1', () => {
  const s = two();
  assert.equal(s.cases.length, 2); assert.equal(s.cases[0].loads[0].total, 100); assert.equal(s.cases[1].loads[0].total, 250);
  assert.equal(s.caseShown, s.cases[1].id); assert.deepEqual(s.loads, s.cases[1].loads);
});
ok('study.loads is the shown case: showing and editing', () => {
  const s = two();
  C.showCase(s, s.cases[0].id); assert.equal(s.loads[0].total, 100);
  s.loads[0].total = 120; const r = readSimStudy(s);
  assert.equal(r.cases[0].loads[0].total, 120); assert.equal(r.cases[1].loads[0].total, 250);
});
ok('the helper gives a plain one-case study', () => {
  const s = two(), a = C.studyForCase(s, s.cases[0].id);
  assert.equal(a.cases, undefined); assert.equal(a.caseShown, undefined); assert.equal(a.loads[0].total, 100);
  assert.throws(() => C.studyForCase(s, 'lc99'));
});
ok('duplicate, rename, delete, limits', () => {
  const s = two();
  C.addCase(s, { from: s.cases[0].id });
  assert.equal(s.cases.length, 3); assert.equal(s.cases[1].loads[0].total, 100); assert.notEqual(s.cases[1].loads[0].id, s.cases[0].loads[0].id);
  assert.ok(C.renameCase(s, s.caseShown, '  Side  ')); assert.equal(C.caseName(s, s.caseShown), 'Side'); assert.ok(!C.renameCase(s, s.caseShown, ' '));
  assert.ok(C.removeCase(s, s.caseShown)); assert.equal(s.cases.length, 2); assert.deepEqual(s.loads, s.cases.find((c) => c.id === s.caseShown).loads);
  assert.ok(C.removeCase(s, s.cases[0].id)); assert.ok(!C.removeCase(s, s.cases[0].id));
  for (let i = 0; i < 20; i++) C.addCase(s);
  assert.equal(s.cases.length, C.CASE_LIMITS.cases);
});
ok('bad cases are refused', () => {
  const s = two();
  assert.throws(() => readSimStudy({ ...s, cases: [] })); assert.throws(() => readSimStudy({ ...s, caseShown: 'lc99' }));
  assert.throws(() => readSimStudy({ ...s, cases: [s.cases[0], s.cases[0]] })); assert.throws(() => readSimStudy({ ...s, cases: Array.from({ length: 13 }, (_, i) => ({ id: 'lc' + i, name: 'n' + i, loads: [] })), caseShown: 'lc0' }));
});
ok('file version: raised only with cases', () => {
  const base = { features: [], studies: { simulation: plain() } };
  const before = fileVersion(base);
  assert.ok(before < 10);
  const with2 = fileVersion({ features: [], studies: { simulation: two() } });
  assert.ok(with2 > before && with2 >= 271 && with2 <= VERSION);
  assert.equal(fileVersion({ features: [] }), fileVersion({ features: [], studies: undefined }));
});
ok('jobs: one per case, loads never summed, problems named', () => {
  const s = two(), b = simCasesJob(s, regen);
  assert.deepEqual(b.problems, []); assert.equal(b.job.loadSets.length, 2); assert.equal(b.job.loadSets[0].loads[0].total, 100);
  assert.equal(b.job.bcs.loads.length, 1);
  assert.equal(simJob(s, regen).job.bcs.loads[0].total, 250);   // the shown one
  assert.equal(simJob(s, regen, { caseId: s.cases[0].id }).job.bcs.loads[0].total, 100);
  C.addCase(s, { name: 'Empty' }); const e = simCasesJob(readSimStudy(s), regen);
  assert.equal(e.problems.length, 1); assert.match(e.problems[0], /Empty|study\.cases\.problem/);
});

// ---- solvers: every case on one mesh equals the plain study of that case alone; worst of all is the larger of the two
for (const [mesher, solve] of [['voxel', simSolve], ['tet', tetSolve], ['hex', hexSolve]]) {
  const st = readSimStudy({ ...two(), mesher, h: mesher === 'voxel' ? 2.5 : 5 });
  const b = simCasesJob(st, regen);
  assert.ok(takesLoadSets(mesher === 'voxel' ? 'simSolve' : mesher === 'tet' ? 'tetSolve' : 'hexSolve', b.job));
  const out = solve(b.job);
  const alone = st.cases.map((c) => solve(simJob(st, regen, { caseId: c.id }).job));
  ok(mesher + ': each case equals the same study solved with only its load', () => {
    assert.equal(out.caseResults.length, 2);
    out.caseResults.forEach((r, i) => {
      assert.ok(Math.abs(r.maxVm.value - alone[i].maxVm.value) <= 1e-6 * alone[i].maxVm.value, `vm ${r.maxVm.value} ${alone[i].maxVm.value}`);
      assert.ok(Math.abs(r.maxDisp.value - alone[i].maxDisp.value) <= 1e-6 * alone[i].maxDisp.value);
      console.log(`     case ${i + 1}: ${r.maxVm.value.toPrecision(5)} MPa, ${r.maxDisp.value.toPrecision(5)} mm, SF ${r.minSafety.toPrecision(4)}`);
    });
    assert.equal(out.caseResults[0].plotMesh, out.caseResults[1].plotMesh);
  });
  ok(mesher + ': worst of all is the larger per point, with the case that gave it', () => {
    const w = C.worstOfAll(out.caseResults.map((result, i) => ({ id: st.cases[i].id, name: st.cases[i].name, result })));
    const [a, c] = out.caseResults.map((r) => r.vertex);
    for (let i = 0; i < w.vertex.vm.length; i++) {
      assert.equal(w.vertex.vm[i], Math.max(a.vm[i], c.vm[i])); assert.equal(w.vertex.vm[i], [a, c][w.vertex.vmCase[i]].vm[i]);
      assert.equal(w.vertex.disp[i], Math.max(a.disp[i], c.disp[i]));
    }
    assert.equal(w.maxVm.value, Math.max(...out.caseResults.map((r) => r.maxVm.value)));
    assert.equal(w.minSafety, Math.min(...out.caseResults.map((r) => r.minSafety)));
  });
}
ok('automatic refinement follows the first case and solves the others on that mesh', () => {
  const st = readSimStudy({ ...two(), mesher: 'tet', h: 6, adaptive: { target: 0.05, passes: 2 } });
  const out = tetSolve(simCasesJob(st, regen).job), [a, b] = out.caseResults;
  assert.equal(a.adaptive.passes.length, 2); assert.equal(b.adaptive, null);
  assert.equal(a.summary.elements, b.summary.elements);
  const alone = tetSolve(simJob(st, regen, { caseId: st.cases[0].id }).job);
  assert.ok(Math.abs(alone.maxVm.value - a.maxVm.value) <= 1e-6 * alone.maxVm.value);
});
// ---- report and assistant tools
const { registerStudyReader } = await import(PC + 'part.js');
registerStudyReader('simulation', (raw) => readSimStudy(raw));
const R = await import(PC + 'sim-report.js');
const { SIM_TOOL_DEFS } = await import(PC + 'sim-tools.js');
{
  const st = readSimStudy({ ...two(), mesher: 'voxel', h: 2.5 }), out = simSolve(simCasesJob(st, regen).job).caseResults;
  const cases = st.cases.map((c, i) => ({ name: c.name, study: C.studyForCase(st, c.id), result: out[i] }));
  const worst = C.worstOfAll(cases.map((c) => ({ name: c.name, result: c.result })));
  const data = R.reportData({ study: C.studyForCase(st), env: null, result: out[1], partName: 'Bar', date: 'd', cases, worst });
  const html = R.reportHtml(data);
  ok('report lists every case with its loads and peaks, and the worst table', () => {
    assert.equal(data.cases.length, 2); assert.equal(data.cases[0].lines.length, 1); assert.equal(data.worst.length, 3);
    assert.equal(data.numbers.length, 0); assert.ok(!data.conditions.some((g) => g.key === 'loads'));
    assert.equal((html.match(/data-r="case"/g) || []).length, 2); assert.match(html, /data-r="worst"/);
  });
  const part = { name: 'Bar', features: [], studies: { simulation: { ...plain(), mesher: 'voxel', h: 2.5 } } };
  const ctx = { prefix: '', part: () => part, regen: () => regen, built: async () => {}, change: (label, fn) => fn(), solve: async (op, job) => ({ simSolve, tetSolve, hexSolve })[op](job) };
  const tool = (name) => SIM_TOOL_DEFS.find((d) => d.name === name);
  await tool('study_setup').exec(ctx, { case: 'Side', loads: [{ type: 'force', faces: ['F1'], total_n: 250, direction: [0, 0, 1] }] });
  const d = await tool('study_describe').exec(ctx);
  const run = await tool('study_run').exec(ctx, { picture: false });
  const one = await tool('study_run').exec(ctx, { picture: false, case: 'Side' });
  ok('assistant tools: add a case, describe, run all and one', () => {
    assert.equal(d.study.load_cases.length, 2); assert.equal(d.ready, true, JSON.stringify(d.problems));
    assert.equal(run.cases.length, 2); assert.equal(run.worst.from_case_stress, 'Side');
    assert.equal(run.cases[1].results.max_von_mises_mpa, one.results.max_von_mises_mpa);
    assert.equal(run.worst.max_von_mises_mpa, one.results.max_von_mises_mpa);
  });
  await tool('study_setup').exec(ctx, { remove_case: 'Side' });
  ok('assistant tools: remove a case', () => assert.equal(part.studies.simulation.cases.length, 1));
}
console.log(`test-sim-cases: ${n} passed`);
