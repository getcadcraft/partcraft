/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ws-simulation.js — the Simulation workspace: linear static stress and natural frequencies of the part on a
 * voxel mesh of 8-node hexahedra (fea.js, mg.js, voxel.js; method and limits there and in the panel). The study
 * lives in `part.studies.simulation` (sim.js readSimStudy); solving runs in a compute worker (sim-worker.js:
 * simSolve) with progress and Stop; results stay on the page (not in the file) and plot as colours on the part
 * on a plot mesh (the part's mesh split finer, drawn over the part; deformed: displaced, the part hidden) with a
 * legend, a hover probe and a table. Mesh = Tetrahedral (default for new studies: tetmesh.js / tetfea.js quadratic tets,
 * solved by tet-worker.js tetSolve; the plot mesh is the tet mesh's own surface, with a "Show mesh" overlay) or Voxel.
 * Top level is DOM-free (Node imports it); the page is touched only in the hooks, through `host`.
 */
import { registerWorkspace } from './workspaces.js';
import { registerStudyReader } from './part.js';
import * as OM from './own-materials.js';
import { newSimStudy, readSimStudy, simJob, simCasesJob, takesLoadSets, MATERIALS, materialOf, autoSize, AUTO_ELEMENTS, LIMITS, mesherOf, tetAutoSize, hexAutoSize } from './sim.js';
import { readEnv, newEnv, PRESETS, PRESET_IDS } from './env/env.js';
import { estimate } from './voxel.js';
import { hasCases, studyForCase, caseList, shownCaseId, showCase, worstOfAll } from './sim-cases.js';   // MW.1799: several load cases
import { caseBlock } from './sim-cases-ui.js';
import { threadWords } from './pool.js';
import * as U from './sim-ui.js';
import * as TH from './sim-thermal-ui.js';   // thermal, thermal stress, buckling
import * as FU from './flow-ui.js';   // flow (laminar CFD): withFlow() runs the hooks while the study's kind is 'flow'
import * as AU from './sim-adapt-ui.js';   // tets: automatic refinement fields and convergence results, exact-surface row
import * as NF from './nas-ui.js';   // the study mesh as a NASTRAN file
import * as NU from './nlstudy-ui.js';   // 0.8 SU.891 (part_PART_3): kinds nonlinear + contact, the CalculiX deck and its results
import { exactWhy } from './exact-client.js';
import { readStudy as readDesignStudy } from './study/study.js';
import * as DZ from './study-ui.js';   // 0.8 EG.33: design studies
import * as BR from './break-ui.js';   // 0.8 EG.31: Break it
import { createLive } from './study/live.js';   // 0.8 EG.29: live analysis while you edit
import { t } from './i18n.js';
import { computeWorker } from './compute-worker.js';
import { reportBlock } from './sim-report-ui.js';   // MW.1763: Save report, Keep, Compare
import { snapshotOf, studyChanged } from './sim-report.js';
import { dot3 as dot } from './geom-vec.js';   // shared helpers (0.11 PERF.74)

registerStudyReader('simulation', (raw) => readSimStudy(raw));
registerStudyReader('design', (raw) => readDesignStudy(raw));   // EG.33: the design study (variants, metrics, limits, the pick)
registerStudyReader('environment', (raw) => readEnv(raw));   // EG.32: where the design lives (env/env.js); every solver reads it

const KEY = 'simulation';
const ctx = U.makeCtx(KEY, newSimStudy, readSimStudy);
ctx.onEdit = (host) => liveNudge(host);   // sim-ui.js edit(): a changed study restarts the live analysis
const S = { result: null, resultMesh: null, busy: false, progress: 0, worker: null, live: false, liveCtl: null, liveWorkers: {}, liveBusy: false, quality: null, qualityH: null, plot: 'vm', deformed: false, scale: null, mode: 0, error: null, problems: [], progressEl: null, probeEl: null, req: 0, showMesh: false,
  results: {}, view: 'case', picked: false, caseTotal: 0, worst: null };   // MW.1799: results per load case ('' = a study without cases)
const study = (host) => host.study(KEY);
const fresh = (host) => !!(S.result && host.regen && S.resultMesh === host.regen.mesh);

/** Where the design lives: a preset or typed numbers. "Not set" removes it (the old 9.81 m/s² and per-condition temperatures). */
function envBlock(host, K, el) {
  const env = host.study('environment') || null;
  const put = (v) => { const r = host.setStudy('environment', v, t('env.undo')) || host.renderPanel(); liveNudge(host); return r; };
  const names = { earth: t('env.earth'), moon: t('env.moon'), mars: t('env.mars'), orbit: t('env.orbit'), custom: t('env.custom') };
  const b = el('div', { className: 'pc-block', dataset: { simEnv: '1' } }, el('p', { className: 'pc-props-sub' }, t('env.title')));
  b.append(...K.field(t('env.world'), K.sel([['none', t('env.none')], ...PRESET_IDS.map((id) => [id, names[id]])], env ? env.preset : 'none',
    (v) => put(v === 'none' ? null : v === 'custom' ? { ...(env || newEnv('earth')), preset: 'custom' } : newEnv(v)), { simEnvPreset: '1' })));
  if (env) {
    const edit = (key, v) => { try { put(readEnv({ ...env, preset: env.preset === 'custom' ? 'custom' : env.preset, [key]: v })); } catch (e) { host.status(e.message); } };
    b.append(...K.field(t('env.g'), K.num(env.g, (v) => edit('g', v), { min: 0, max: 1000, data: { simEnvG: '1' } })),
      ...K.field(t('env.pressure'), K.num(env.pressure, (v) => edit('pressure', v), { min: 0, max: 1e9, data: { simEnvP: '1' } })),
      ...K.field(t('env.temperature'), K.num(env.temperature, (v) => edit('temperature', v), { min: -273.15, max: 1e4, data: { simEnvT: '1' } })));
    if (PRESETS[env.preset]) b.append(el('p', { className: 'pc-note' }, t('env.source', { source: PRESETS[env.preset].source })));
  }
  return b;
}

// ---------------------------------------------------------------- results per load case (MW.1799)

const envOf = (host) => host.study('environment') || null;
const manyCases = (st) => hasCases(st) && st.kind === 'static';
/** Keep a result under the case it solved. */
function store(id, r, mesh, solved) { S.results[id] = { r, mesh, solved }; }
const changedSince = (host, st, id, e) => studyChanged(e.solved, studyForCase(st, id), envOf(host));
/** The result of one case: its own, or one solved for exactly this set (a plain study's result becomes case 1's when a case is added). */
function entryOf(host, st, id) {
  const mine = S.results[id], mesh = host.regen?.mesh;
  if (mine && mine.mesh === mesh && !changedSince(host, st, id, mine)) return mine;
  const same = Object.values(S.results).find((e) => e.mesh === mesh && !changedSince(host, st, id, e));
  return same || (mine && mine.mesh === mesh ? mine : null);
}
/** Every case's entry, when all of them are solved on the part as it is (at least two). */
function allEntries(host, st) {
  if (!manyCases(st) || st.cases.length < 2) return null;
  const list = caseList(st).map((c) => ({ id: c.id, name: c.name, e: entryOf(host, st, c.id) }));
  return list.every((x) => x.e && x.e.r.kind === 'static') ? list : null;
}
function worstFor(list) {
  const key = list.map((x) => x.name);
  const w = S.worst;
  if (w && w.results.length === list.length && list.every((x, i) => w.results[i] === x.e.r && w.names[i] === x.name)) return w.value;
  const value = worstOfAll(list.map((x) => ({ id: x.id, name: x.name, result: x.e.r })));
  S.worst = { results: list.map((x) => x.e.r), names: key, value };
  return value;
}
/** Make S.result the one the study's shown case (or worst of all) asks for. A study that never had cases is left alone. */
function pick(host) {
  const st = study(host);
  if (!st || (!hasCases(st) && !S.picked)) return;
  S.picked = hasCases(st);
  const all = S.view === 'worst' ? allEntries(host, st) : null, w = all && worstFor(all);
  if (w) { S.result = w; S.resultMesh = all[0].e.mesh; S.solved = all[0].e.solved; return; }
  S.view = 'case';
  const e = entryOf(host, st, shownCaseId(st));
  S.result = e ? e.r : null; S.resultMesh = e ? e.mesh : null; S.solved = e ? e.solved : null;
}
/** Is any case in the shown result older than the study? */
function outOfDate(host, st) {
  if (!hasCases(st)) return false;
  if (S.result?.worst) return caseList(st).some((c) => { const e = entryOf(host, st, c.id); return !e || changedSince(host, st, c.id, e); });
  const e = entryOf(host, st, shownCaseId(st));
  return !!e && changedSince(host, st, shownCaseId(st), e);
}
const caseFlag = (host, st, id) => {
  const e = entryOf(host, st, id);
  if (e) return changedSince(host, st, id, e) ? t('study.cases.flag_old') : t('study.cases.flag_solved');
  return t('study.cases.flag_loads', { n: caseList(st).find((c) => c.id === id).loads.length });
};
/** Show another case: the study says which one, but choosing it is not an undo step. */
function switchCase(host, id) {
  const s = JSON.parse(JSON.stringify(study(host)));
  if (!showCase(s, id)) return;
  host.keepData(() => { host.part.studies[KEY] = readSimStudy(s); });
  S.view = 'case'; ctx.sel = null; ctx.picking = false;
  caseRedraw(host);
}
function caseRedraw(host) {
  pick(host); S.scale = null;
  plot(host); host.renderPanel(); liveNudge(host); host.refreshProblems?.();
}

// ---------------------------------------------------------------- solving

/** One variant's solve for a design study: a worker from a small pool (two at a time), the same op the Solve button would use. */
const DZ_POOL = [];
function dzSolver(host, st) {
  const op = opOf(st);
  return async (job) => {
    // i18n-ignore: worker thread name, seen only in developer tools
    const w = DZ_POOL.pop() || host.computeWorker(['sim-worker.js', 'thermal-worker.js', 'tet-worker.js', ...NU.worker()], { name: 'PartCraft design study', threads: true });
    const tr = [job.mesh.positions.buffer, job.mesh.indices.buffer]; if (job.mesh.triFace) tr.push(job.mesh.triFace.buffer);
    try { return await w.call(op, job, { transfer: tr }); } finally { DZ_POOL.push(w); }
  };
}

const opOf = (st) => NU.op(st) || (mesherOf(st) === 'hex' ? 'hexSolve' : mesherOf(st) === 'tet' && TH.opFor(st) !== 'thermoHistorySolve' ? 'tetSolve' : TH.opFor(st));

// ---------------------------------------------------------------- live analysis (EG.29)
// While the Live switch is on, a change to the part or the study starts a coarse solve (elements LIVE_COARSE × the study's size) at once and
// a refined one (the study's own size) after a quiet moment; study/live.js decides which result may be shown. A superseded solve's worker is
// terminated, so a stale answer stops costing time. Live is a view setting: it is not saved in the part.
const LIVE_COARSE = 4, LIVE_QUIET = 700, LIVE_KINDS = ['static', 'modal', 'thermal', 'buckling'];
const liveOk = (st) => !!st && LIVE_KINDS.includes(st.kind);
function liveStop(host) {
  if (S.liveCtl) S.liveCtl.stop();
  for (const q of Object.keys(S.liveWorkers)) { try { S.liveWorkers[q].terminate(); } catch (e) { /* already gone */ } }
  S.liveWorkers = {}; S.liveBusy = false;
}
function liveWorker(host, quality) {
  // i18n-ignore: worker thread name, seen only in developer tools
  return (S.liveWorkers[quality] = S.liveWorkers[quality] || host.computeWorker(['sim-worker.js', 'thermal-worker.js', 'tet-worker.js', ...NU.worker()], { name: 'PartCraft live analysis', threads: quality === 'refined' }));
}
/** The element size a level uses: the study's own (or the automatic one), times the level's factor. Adaptive refinement is for the refined level only. */
export function liveStudy(st, regen, factor) {
  const tet = mesherOf(st) === 'tet', hexm = mesherOf(st) === 'hex', vol = regen.stats.volume;
  const base = st.h || (tet ? tetAutoSize(vol) : hexm ? hexAutoSize(vol) : autoSize(vol, AUTO_ELEMENTS.simulation));
  return { ...st, h: base * factor, ...(factor > 1 ? { adaptive: null } : {}) };
}
function liveController(host) {
  return createLive({
    quiet: LIVE_QUIET, coarseFactor: LIVE_COARSE,
    solve: async ({ regen, st, env }, c) => {
      if (c.quality === 'refined' && S.liveWorkers.coarse) { try { S.liveWorkers.coarse.terminate(); } catch (e) { /* gone */ } delete S.liveWorkers.coarse; }
      const ls = liveStudy(st, regen, c.factor);
      const { job, problems } = simJob(ls, regen, { env });
      if (!job || problems.length) throw new Error(problems[0] || t('study.ws.nothing'));
      if (ls.kind === 'static') job.elements = true;   // MW.1800
      const tr = [job.mesh.positions.buffer, job.mesh.indices.buffer]; if (job.mesh.triFace) tr.push(job.mesh.triFace.buffer);
      S.liveBusy = true;
      const r = await liveWorker(host, c.quality).call(opOf(ls), job, { transfer: tr });
      return { r, h: ls.h, regen, solved: snapshotOf(st, env) };
    },
    onResult: ({ quality, result }) => {
      S.liveBusy = false;
      const { r, h, regen, solved } = result;
      S.solved = solved;
      S.result = r; S.resultMesh = regen.mesh; S.mode = Math.min(S.mode, (r.freqs || [0]).length - 1); S.scale = null; S.error = null;
      { const now = study(host); if (now) { store(shownCaseId(now), r, regen.mesh, snapshotOf(studyForCase(readSimStudy(solved.study), shownCaseId(now)), solved.env)); S.view = 'case'; } }
      S.quality = quality; S.qualityH = h;
      if (TH.handles(r)) TH.afterSolve(r, S);
      host.status(t(quality === 'coarse' ? 'live.status.coarse' : 'live.status.refined', { h: U.sig(h) }));
      plot(host); host.renderPanel();
    },
    onError: ({ error }) => { S.liveBusy = false; S.error = error && error.message ? error.message : String(error); host.status(t('study.ws.failed', { msg: S.error }), true); host.renderPanel(); },
  });
}
/** The part or the study changed: when Live is on and the study can be solved, start over. */
function liveChange(host) {
  if (!S.live || !S.liveCtl) return;
  const st = study(host);
  if (!liveOk(st) || !host.regen) return;
  const { problems } = simJob(st, host.regen, { check: true });
  if (problems.length) { S.liveCtl.stop(); host.status(problems[0]); return; }   // nothing to solve yet: the panel shows why
  for (const q of Object.keys(S.liveWorkers)) { try { S.liveWorkers[q].terminate(); } catch (e) { /* gone */ } }
  S.liveWorkers = {};
  S.liveCtl.change({ regen: host.regen, st, env: host.study('environment') || null });
}
const liveNudge = (host) => { if (S.live) liveChange(host); };
function setLive(host, on) {
  if (on === S.live) return;
  S.live = on;
  if (on) { S.req++; S.liveCtl = S.liveCtl || liveController(host); S.busy = false; liveChange(host); }
  else { liveStop(host); S.liveCtl = null; host.status(t('live.off')); }
  host.renderPanel();
}

/** Break it: tets only, so one op for the yield and the buckling solve; two at a time are never needed, one pooled worker. */
function breakSolver(host) {
  return async (job) => {
    // i18n-ignore: worker thread name, seen only in developer tools
    const w = DZ_POOL.pop() || host.computeWorker(['sim-worker.js', 'thermal-worker.js', 'tet-worker.js'], { name: 'PartCraft design study', threads: true });
    const tr = [job.mesh.positions.buffer, job.mesh.indices.buffer]; if (job.mesh.triFace) tr.push(job.mesh.triFace.buffer);
    try { return await w.call('tetSolve', job, { transfer: tr }); } finally { DZ_POOL.push(w); }
  };
}

/** MW.182: the tone when a long study ends, by the shared rule (app-busy.js soundJob); a missing or refused sound never changes the study. */
async function startSound() { try { return (await import('./app-busy.js')).soundJob(); } catch { return { end() {} }; } }

async function solve(host) {
  const st = study(host);
  if (!st) { host.status(t('study.ws.start_first')); return; }
  if (S.busy) return;
  const env = envOf(host), many = manyCases(st);
  const batch = many ? simCasesJob(st, host.regen, { env }) : simJob(st, host.regen, { env });
  const { job, problems } = batch;
  S.problems = problems;
  if (!job || problems.length) { host.status(problems[0] || t('study.ws.nothing')); host.renderPanel(); return; }
  const id = ++S.req, mesh = host.regen.mesh, solved = snapshotOf(studyForCase(st), env);
  if (st.kind === 'static') job.elements = true;   // MW.1800: the print stage's Infill from study reads the stress inside
  S.quality = null; S.view = 'case';
  S.caseTotal = many ? batch.ids.length : 0;
  S.busy = true; S.progress = 0; S.error = null; ctx.picking = false;
  host.renderPanel();
  host.status(st.kind === 'modal' ? t('study.ws.finding_modes') : many ? t('study.cases.solving', { n: batch.ids.length }) : t('study.ws.solving'), true);
  const snd = S.snd = await startSound();
  let outcome = 'done';
  try {
    S.worker = S.worker || host.computeWorker(['sim-worker.js', 'thermal-worker.js', 'tet-worker.js', ...NU.worker()], { name: 'PartCraft simulation', threads: true });
    const run = async (j, onProgress) => {
      const tr = [j.mesh.positions.buffer, j.mesh.indices.buffer]; if (j.mesh.triFace) tr.push(j.mesh.triFace.buffer);
      return S.worker.call(opOf(st), j, { transfer: tr, onProgress });
    };
    const progress = (v) => { S.progress = v; if (S.progressEl) S.progressEl.textContent = progressText(); };
    if (many) { await solveCases(host, st, batch, { env, mesh, id, run, progress }); return; }
    delete job.loadSets;
    const r = await run(job, progress);
    if (id !== S.req) return;
    S.result = r; S.resultMesh = mesh; S.solved = solved; S.mode = 0; S.scale = null; S.quality = null;
    store(shownCaseId(st), r, mesh, solved);
    if (TH.handles(r)) { TH.afterSolve(r, S); host.status(TH.statusText(r)); }
    else if (r.kind === 'modal') { S.deformed = true; host.status(t('study.ws.done_modal', { f: U.sig(r.freqs[0]), n: r.summary.elements.toLocaleString('en-US'), s: (r.ms / 1000).toFixed(1) })); }
    else if (r.nonlinear) host.status(NU.statusText(r), !r.nonlinear.converged);
    else host.status(t('study.ws.done_static', { vm: U.sig(r.maxVm.value), d: U.sig(r.maxDisp.value), sf: U.sig(r.minSafety), n: r.summary.elements.toLocaleString('en-US'), s: (r.ms / 1000).toFixed(1) }));
    if (r.adaptive) host.status(t('study.ws.done_adaptive', { message: r.adaptive.message, n: r.summary.elements.toLocaleString('en-US') }));
  } catch (e) {
    if (id !== S.req) return;
    const msg = e && e.message ? e.message : String(e);
    S.error = msg === 'Stopped.' ? null : msg;
    outcome = msg === 'Stopped.' ? 'stopped' : 'thrown';
    host.status(msg === 'Stopped.' ? t('study.ws.stopped') : t('study.ws.failed', { msg }), msg !== 'Stopped.');   // i18n-ignore: 'Stopped.' is the worker client's cancel message, compared
  } finally {
    snd.end(outcome);
    if (S.snd === snd) S.snd = null;
    if (id === S.req) { S.busy = false; plot(host); host.renderAll(); host.refreshProblems?.(); }
  }
}
/** Every load case on one mesh: in one worker call where the worker takes them, else one case after another (the same mesh: meshing repeats exactly). */
async function solveCases(host, st, batch, { env, mesh, id, run, progress }) {
  const { job, ids } = batch, n = ids.length;
  const put = (i, r) => store(ids[i], r, mesh, snapshotOf(studyForCase(st, ids[i]), env));
  if (takesLoadSets(opOf(st), job)) {
    const out = await run(job, progress);
    if (id !== S.req) return;
    out.caseResults.forEach((r, i) => put(i, r));
  } else {
    for (let i = 0; i < n; i++) {
      const one = simJob(st, host.regen, { env, caseId: ids[i] }).job;
      one.elements = true;
      const r = await run(one, (v) => progress((i + v) / n));
      if (id !== S.req) return;
      if (TH.handles(r)) TH.afterSolve(r, S);
      put(i, r);
    }
  }
  S.mode = 0; S.scale = null; S.picked = true; pick(host);
  const all = allEntries(host, st), w = all && worstFor(all);
  if (w) host.status(t('study.cases.done', { n, vm: U.sig(w.maxVm.value), a: w.maxVm.case, d: U.sig(w.maxDisp.value), b: w.maxDisp.case, sf: U.sig(w.minSafety), c: w.safetyCase }));
  else if (S.result) host.status(t('study.ws.done_static', { vm: U.sig(S.result.maxVm.value), d: U.sig(S.result.maxDisp.value), sf: U.sig(S.result.minSafety), n: S.result.summary.elements.toLocaleString('en-US'), s: (S.result.ms / 1000).toFixed(1) }));
}
function stop(host) {
  if (!S.busy) return;
  S.req++;
  S.snd?.end('stopped');
  if (S.worker) { S.worker.terminate(); S.worker = null; }
  S.busy = false;
  host.status(t('study.ws.stopped'));
  host.renderAll();
}
const progressText = () => (S.caseTotal > 1 ? t('study.cases.working', { i: Math.min(S.caseTotal, Math.floor(S.progress * S.caseTotal) + 1), n: S.caseTotal, pct: Math.round(100 * S.progress) }) : t('study.ws.working', { n: Math.round(100 * S.progress) }));

// ---------------------------------------------------------------- plots

function field(host) {
  const r = S.result;
  if (!r) return null;
  if (TH.handles(r)) return TH.field(r, S);
  if (r.kind === 'modal') {
    const u = r.shapes[S.mode], nv = u.length / 3, mag = new Float32Array(nv);
    for (let v = 0; v < nv; v++) mag[v] = Math.hypot(u[3 * v], u[3 * v + 1], u[3 * v + 2]);
    return { values: mag, lo: 0, hi: 1, unit: t('study.ws.unit_relative'), title: t('study.ws.mode_shape', { n: S.mode + 1, f: U.sig(r.freqs[S.mode]) }), u, rev: false };
  }
  const v = r.vertex;
  if (r.worst) {   // MW.1799: stress, safety factor and movement only; the movement picture is of the largest of any case
    if (S.plot === 'disp') return { values: v.disp, lo: 0, hi: r.maxDisp.value || 1, unit: 'mm', title: t('study.cases.plot.disp') };
    if (S.plot === 'safety') return { values: Float32Array.from(v.vm, (x) => (x > 0 ? Math.min(r.material.yield / x, 100) : 100)), lo: 0, hi: 5, unit: t('study.ws.unit_safety', { y: U.sig(r.material.yield) }), title: t('study.cases.plot.safety'), rev: true };
    return { values: v.vm, lo: 0, hi: r.maxVm.value || 1, unit: 'MPa', title: t('study.cases.plot.vm') };
  }
  const nf = NU.field(r, S.plot, range); if (nf) return nf;   // plastic strain; CalculiX results without stresses
  if (S.plot === 's1' && v.s1) return range(v.s1, 'MPa', t('study.ws.plot.s1'), v.u);
  if (S.plot === 's3' && v.s3) return range(v.s3, 'MPa', t('study.ws.plot.s3'), v.u);
  if (S.plot === 'strain' && v.strain) return range(v.strain, 'mm/mm', t('study.ws.plot.strain_vm'), v.u);
  if (S.plot === 'disp') { let hi = 0; for (const x of v.disp) hi = Math.max(hi, x); return { values: v.disp, lo: 0, hi: hi || 1, unit: 'mm', title: t('study.ws.plot.disp'), u: v.u }; }
  if (S.plot === 'safety') {
    const y = r.material.yield, sf = Float32Array.from(v.vm, (s) => (s > 0 ? Math.min(y / s, 100) : 100));
    return { values: sf, lo: 0, hi: 5, unit: t('study.ws.unit_safety', { y: U.sig(y) }), title: t('study.ws.plot.safety'), u: v.u, rev: true };
  }
  return { values: v.vm, lo: 0, hi: r.maxVm.value || 1, unit: 'MPa', title: t('study.ws.plot.vm'), u: v.u };
}
const range = (values, unit, title, u) => { let lo = Infinity, hi = -Infinity; for (const x of values) { if (x < lo) lo = x; if (x > hi) hi = x; } if (!(hi > lo)) hi = lo + 1; return { values, lo, hi, unit, title, u }; };
function autoScale(host, f) {
  const rg = host.regen, bb = rg.stats.bbox, diag = Math.hypot(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]);
  let m = 0; for (let i = 0; i < f.u.length; i += 3) m = Math.max(m, Math.hypot(f.u[i], f.u[i + 1], f.u[i + 2]));
  if (!(m > 0)) return 1;
  const raw = 0.08 * diag / m, e = Math.floor(Math.log10(raw)), b = raw / 10 ** e;
  return +(([1, 2, 5, 10].find((s) => s >= b) || 10) * 10 ** e).toPrecision(2);
}
function plot(host) {
  const { view, THREE } = host;
  view.setOverlay('simulation-plot', null);
  view.setOverlay('simulation-mesh', null);
  pick(host);
  if (!fresh(host)) { view.setPartVisible(true); return; }
  const f = field(host), mesh = S.result.plotMesh;
  const col = U.colorsFor(f.values, f.lo, f.hi, f.rev);
  const def = S.deformed && !!f.u;   // a thermal plot has no displacement
  if (def && S.scale === null) S.scale = autoScale(host, f);
  const P = mesh.positions, pos = def ? new Float32Array(P.length) : Float32Array.from(P);
  if (def) for (let i = 0; i < P.length; i++) pos[i] = P[i] + S.scale * f.u[i];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
  geo.computeVertexNormals();
  // undeformed: drawn over the part (which stays visible and pickable, with its edges); deformed: the part hidden
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  m.userData.simPlot = def ? 'deformed' : 'plot';
  view.setPartVisible(!def);
  view.setOverlay('simulation-plot', m);
  // the tet mesh's element edges over the plot (moved with it when deformed)
  view.setOverlay('simulation-mesh', null);
  if (S.showMesh && mesh.lines) {
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    lg.setIndex(new THREE.BufferAttribute(mesh.lines, 1));
    const ls = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x1b2430, transparent: true, opacity: 0.55, depthTest: true }));
    ls.renderOrder = 12; ls.userData.simMesh = 'lines';
    view.setOverlay('simulation-mesh', ls);
  }
}

/** The result under the pointer: a ray on the plot overlay, the value interpolated in its triangle. */
function probe(host, ev) {
  if (!S.probeEl || !fresh(host) || !ev) return;
  const ov = host.view.overlays && host.view.overlays.get('simulation-plot');
  const h = ov ? host.view.ray(ev.clientX, ev.clientY).intersectObject(ov, false)[0] : null;
  if (!h) { S.probeEl.textContent = t('study.ws.probe_hint'); return; }
  const mesh = S.result.plotMesh, tri = h.faceIndex, g = ov.geometry.attributes.position, I = mesh.indices, P = mesh.positions;
  const a = [0, 1, 2].map((k) => I[3 * tri + k]);
  const w = bary(a.map((i) => [g.getX(i), g.getY(i), g.getZ(i)]), h.point.toArray());
  const val = (arr) => w[0] * arr[a[0]] + w[1] * arr[a[1]] + w[2] * arr[a[2]];
  const p = [0, 1, 2].map((c) => w[0] * P[3 * a[0] + c] + w[1] * P[3 * a[1] + c] + w[2] * P[3 * a[2] + c]);
  const r = S.result, at = t('study.ws.probe_at', { xyz: p.map((v) => U.fmt(v, 2)).join(', ') });
  if (TH.handles(r)) { S.probeEl.textContent = TH.probeText(r, S, val, at); return; }
  if (r.worst) {
    const st = study(host), list = st && allEntries(host, st);
    if (!list) return;
    const top = (key) => list.reduce((best, x) => { const v = val(x.e.r.vertex[key]); return !best || v > best.v ? { v, name: x.name } : best; }, null);
    const s = top('vm'), d = top('disp');
    S.probeEl.textContent = t('study.cases.probe', { vm: U.sig(s.v), a: s.name, sf: s.v > 0 ? U.sig(r.material.yield / s.v) : t('study.ws.over_100'), d: U.sig(d.v), b: d.name, at });
    S.probeEl.dataset.simWorstVm = String(s.v); S.probeEl.dataset.simWorstCase = s.name;
    return;
  }
  if (r.kind === 'modal') { S.probeEl.textContent = t('study.ws.probe_modal', { a: U.fmt(val(field(host).values), 3), at }); return; }
  const vm = val(r.vertex.vm), d = val(r.vertex.disp);
  const sf = vm > 0 ? U.sig(r.material.yield / vm) : t('study.ws.over_100');
  S.probeEl.textContent = r.vertex.s1 ? t('study.ws.probe_static_principal', { vm: U.sig(vm), s1: U.sig(val(r.vertex.s1)), s3: U.sig(val(r.vertex.s3)), e: U.sig(val(r.vertex.strain)), d: U.sig(d), sf, at })
    : t('study.ws.probe_static', { vm: U.sig(vm), d: U.sig(d), sf, at });
}
function bary(a, p) {
  const e0 = a[1].map((c, k) => c - a[0][k]), e1 = a[2].map((c, k) => c - a[0][k]), e2 = p.map((c, k) => c - a[0][k]);
  const d00 = dot(e0, e0), d01 = dot(e0, e1), d11 = dot(e1, e1), d20 = dot(e2, e0), d21 = dot(e2, e1), den = d00 * d11 - d01 * d01 || 1;
  const w1 = (d11 * d20 - d01 * d21) / den, w2 = (d00 * d21 - d01 * d20) / den;
  return [1 - w1 - w2, w1, w2];
}

// ---------------------------------------------------------------- panel

function renderPanel(host, box) {
  const { el } = host;
  const K = U.kit(host);
  const st = study(host);
  S.progressEl = null; S.probeEl = null;
  pick(host);
  if (!st) {
    box.append(el('div', { className: 'pc-block' },
      el('p', { className: 'pc-note' }, t('study.ws.intro')),
      el('div', { className: 'pc-actions' }, K.btn(t('study.ws.new_study'), () => { U.edit(host, ctx, t('study.ws.new_study_undo'), () => {}); host.renderPanel(); }, 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { simNew: '1' } }))));
    U.marks(host, ctx);
    return t('study.ws.heading');
  }
  const rg = host.regen, mat = materialOf(st.material);
  const OWN = OM.loadCards(), partCard = host.part?.material?.card || null;   // own-materials.js: a card can be picked wherever a built-in is
  const set = (label, fn) => U.edit(host, ctx, label, fn);
  const LIBS = OM.shelf.libs, named = typeof st.material === 'object' && !OWN.some((c) => c.name === st.material.name && OM.studyMatches(st.material, c)) ? OM.findStudyCard(st.material) : null;   // MW.777: folder libraries
  const g = el('div', { className: 'pc-props' },
    el('p', { className: 'pc-props-sub' }, t('study.ws.study')),
    ...K.field(t('study.ui.type'), K.sel([...FU.KINDS, ...NU.KINDS], st.kind, (v) => set(t('study.ws.study_type'), (s) => { s.kind = v; NU.ensure(s); }), { simKind: '1' })),
    ...K.field(t('study.ws.material'), K.sel([...MATERIALS.map((m) => [m.id, m.name]), ...OWN.map((c, i) => ['c' + i, c.name]), ...(partCard && !OWN.some((c) => c.name === partCard.name) ? [['part', partCard.name]] : []), ...(typeof st.material === 'object' ? [['custom', st.material.name]] : [])], typeof st.material === 'string' ? st.material : (OWN.findIndex((c) => c.name === st.material.name) >= 0 ? 'c' + OWN.findIndex((c) => c.name === st.material.name) : 'custom'), (v) => { if (v === 'custom') return; const f = /^f(\d+):(\d+)$/.exec(v), card = f ? LIBS[f[1]].cards[f[2]] : v === 'part' ? partCard : v[0] === 'c' && /^c\d+$/.test(v) ? OWN[Number(v.slice(1))] : null; OM.shelf.picked = f ? LIBS[f[1]].key : null; set(t('study.ws.material'), (s) => { s.material = card ? OM.studyMaterial(card) : v; }); }, { simMaterial: '1' })),
    el('span', { className: 'k' }, t('study.ws.properties')), el('span', { className: 'v' }, ['thermal', 'static', 'buckling'].includes(st.kind) ? t('study.ws.props_thermal', { E: U.sig(mat.E / 1000), nu: mat.nu, density: mat.density, yield: mat.yield, thermal: TH.thermalProps(mat) }) : t('study.ws.props', { E: U.sig(mat.E / 1000), nu: mat.nu, density: mat.density, yield: mat.yield })));
  const matPick = g.querySelector('[data-sim-material]');
  LIBS.forEach((l, li) => { if (l.cards.length) matPick.append(el('optgroup', { label: OM.libTitle(l) }, ...l.cards.map((c, ci) => el('option', { value: 'f' + li + ':' + ci }, c.name)))); });
  if (named) matPick.value = 'f' + LIBS.findIndex((l) => l.key === named.lib) + ':' + named.i;
  TH.studyFields(host, K, st, set, g);
  NU.studyFields(host, K, st, set, g);
  if (st.kind === 'modal' || st.kind === 'buckling') g.append(...K.field(st.kind === 'buckling' ? t('study.ws.load_factors') : t('study.ws.modes'), K.num(st.modes, (v) => { if (!Number.isInteger(v)) { host.status(t('study.ws.whole_modes')); return; } set(t('study.ws.modes'), (s) => { s.modes = v; }); }, { min: 1, max: 10 })));
  const tet = mesherOf(st) === 'tet', hexm = mesherOf(st) === 'hex';
  if (st.kind !== 'flow') g.append(...K.field(t('study.ws.mesh'), K.sel([['tet', t('study.ws.mesher_tet')], ...(st.kind === 'static' ? [['hex', t('study.ws.mesher_hex')]] : []), ['voxel', t('study.ws.mesher_voxel')]], tet ? 'tet' : hexm ? 'hex' : 'voxel', (v) => set(t('study.ws.mesh_type'), (s) => { s.mesher = v; }), { simMesher: '1' })));
  const autoH = rg && rg.stats ? (tet ? tetAutoSize(rg.stats.volume) : hexm ? hexAutoSize(rg.stats.volume) : autoSize(rg.stats.volume, AUTO_ELEMENTS.simulation)) : null;
  g.append(...K.field(t('study.ws.element_size_mm'), K.num(st.h, (v) => set(t('study.ws.element_size'), (s) => { s.h = v; }), { min: 0.01, max: 1000, nullable: true, data: { simSize: '1' } })));
  const h = st.h || autoH;
  if (tet && rg && rg.stats && h) {
    const n = Math.round(12 * rg.stats.volume / h ** 3), over = n > LIMITS.tetElements;
    g.append(el('span', { className: 'k' }, t('study.ws.mesh_size')), el('span', { className: 'v' + (over ? ' is-bad' : ''), dataset: { simEstimate: String(n) } }, meshEst(st.h ? null : h, t('study.ws.est_tet', { n: n.toLocaleString('en-US') }), over ? LIMITS.tetElements : null)));
    g.append(K.check(t('study.ws.refine_curved'), st.refineCurved !== false, (v) => set(t('study.ws.refine_curved_undo'), (s) => { s.refineCurved = v; }), { dataset: { simRefineCurved: '1' } }));
    AU.fields(host, K, st, set, g);
  }
  if (hexm && rg && rg.stats && h) {
    const n = Math.round(2 * rg.stats.volume / h ** 3), over = n > LIMITS.hexElements;
    g.append(el('span', { className: 'k' }, t('study.ws.mesh_size')), el('span', { className: 'v' + (over ? ' is-bad' : ''), dataset: { simEstimate: String(n) } }, meshEst(st.h ? null : h, t('study.ws.est_hex', { n: n.toLocaleString('en-US') }), over ? LIMITS.hexElements : null)));
  }
  if (!tet && !hexm && rg && rg.stats && h) {
    const e = estimate(rg.stats.volume, rg.stats.bbox, h);
    const over = e.elements > LIMITS.simElements;
    g.append(el('span', { className: 'k' }, t('study.ws.mesh')), el('span', { className: 'v' + (over ? ' is-bad' : ''), dataset: { simEstimate: String(e.elements) } }, meshEst(st.h ? null : h, t('study.ws.est_voxel', { n: e.elements.toLocaleString('en-US'), mem: U.memText(e.bytes) }), over ? LIMITS.simElements : null)));
  }
  if (hexm) g.append(el('span', { className: 'k' }, t('study.ws.element')), el('span', { className: 'v' }, t('study.ws.elem_hex20')));
  else if (!tet) g.append(...K.field(t('study.ws.element'), K.sel([['h8i', t('study.ws.elem_h8i')], ['h8', t('study.ws.elem_h8')]], st.elem, (v) => set(t('study.ws.element_type'), (s) => { s.elem = v; }))));
  else g.append(el('span', { className: 'k' }, t('study.ws.element')), el('span', { className: 'v' }, t('study.ws.elem_tet10')));
  box.append(el('div', { className: 'pc-block' }, g));
  // EG.32: the environment (gravity, ambient pressure, ambient temperature) every solver reads; saved in the part (studies.environment)
  box.append(envBlock(host, K, el));
  // MW.1799: the load cases, above the loads they hold (the kinds that use loads; any kind once there are cases)
  if (['static', 'buckling', 'nonlinear', 'contact'].includes(st.kind) || hasCases(st)) box.append(caseBlock(host, ctx, K, el, st, { flag: (id) => caseFlag(host, st, id), show: (id) => switchCase(host, id), changed: () => caseRedraw(host), busy: S.busy }));
  // supports and loads
  const addOpts = [...TH.addOptions(st), ...NU.addOptions(st)];
  let addType = addOpts[0][0];
  box.append(el('div', { className: 'pc-block' }, el('div', { className: 'pc-actions' },
    K.sel(addOpts, addType, (v) => { addType = v; }, { simAddType: '1' }),
    K.btn(t('study.ws.add'), () => U.addItem(host, ctx, NU.kindOfType(addType) || TH.kindOfType(addType), addType), 'pc-btn btn-line btn-xs-cc', { dataset: { simAdd: '1' } }))));
  U.renderItems(host, ctx, box, K, [...TH.itemKinds(st), ...NU.itemKinds(st)]);
  // solve
  const sb = el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub' }, t('study.ws.solve')));
  const { problems } = manyCases(st) ? simCasesJob(st, rg, { check: true }) : simJob(st, rg, { check: true });
  for (const p of S.busy ? [] : problems) sb.append(el('div', { className: 'pc-msg' }, el('p', {}, p)));
  if (S.error) sb.append(el('div', { className: 'pc-msg is-error' }, el('p', {}, S.error)));
  sb.append(el('div', { className: 'pc-actions' },
    K.btn(t('study.ws.solve'), () => solve(host), 'pc-btn btn-plot btn-xs-cc is-primary', { disabled: S.busy || problems.length > 0, dataset: { simSolve: '1' } }),
    K.btn(t('study.ws.stop'), () => stop(host), 'pc-btn btn-line btn-danger btn-xs-cc', { disabled: !S.busy, dataset: { simStop: '1' } })));
  if (S.busy) { S.progressEl = el('p', { className: 'pc-note', dataset: { simProgress: '1' }, role: 'status' }, progressText()); sb.append(S.progressEl); }
  if (liveOk(st)) {   // EG.29
    sb.append(K.check(t('live.switch'), S.live, (v) => setLive(host, v), { dataset: { simLive: '1' } }));
    if (S.live) sb.append(el('p', { className: 'pc-note', dataset: { simLiveNote: S.quality || (S.liveBusy ? 'solving' : 'waiting') }, role: 'status' },
      S.quality ? t(S.quality === 'coarse' ? 'live.state.coarse' : 'live.state.refined', { h: U.sig(S.qualityH) }) : t(S.liveBusy ? 'live.state.solving' : 'live.state.waiting')));
    else sb.append(el('p', { className: 'pc-note' }, t('live.note', { n: LIVE_COARSE })));
  }
  box.append(sb);
  box.append(NF.meshBlock(host, K, el, st, () => U.study(host, ctx)));
  box.append(NU.ccxBlock(host, K, el, st));   // SU.891: a CalculiX deck out, its results back
  if (st.kind === 'static' || st.kind === 'buckling') box.append(BR.block(host, K, el, st, breakSolver(host)));   // EG.31
  box.append(DZ.block(host, K, el, st, () => dzSolver(host, st)));   // EG.33
  if (S.result) renderResults(host, box, K);
  else if (hasCases(st) && Object.values(S.results).some((e) => e.mesh === host.regen?.mesh)) box.append(el('div', { className: 'pc-block', dataset: { simResults: '0' } }, el('p', { className: 'pc-props-sub' }, t('study.ws.results')), el('p', { className: 'pc-note' }, t('study.cases.not_solved', { name: caseList(st).find((c) => c.id === shownCaseId(st)).name }))));
  { const rb = reportBlock(host, K, el, () => reportSource(host), fresh(host)); if (rb) box.append(rb); }   // MW.1763
  if (tet) box.append(el('div', { className: 'pc-block' }, el('p', { className: 'pc-note', dataset: { simMethodTet: '1' } }, t('study.ws.tet_note') + (TH.methodNote(st) ? ' ' + TH.methodNote(st) : ' ' + t('study.ws.reactions_balance') + TH.staticNote(st)) + ' ' + t('study.ws.lab_check'))));
  else box.append(el('div', { className: 'pc-block' }, el('p', { className: 'pc-note' }, TH.methodNote(st) || t('study.ws.voxel_note') + ' ' + t('study.ws.reactions_balance') + TH.staticNote(st) + ' ' + t('study.ws.lab_check'))));
  U.marks(host, ctx);
  return t('study.ws.heading');
}

/** A mesh estimate: `text` (about n …), prefixed when the size is automatic (autoH mm) and warned when over `max` elements. */
function meshEst(autoH, text, max) {
  const s = autoH === null ? text : t('study.ws.est_auto', { h: U.fmt(autoH), text });
  return max === null ? s : t('study.ws.est_over', { text: s, max: max.toLocaleString('en-US') });
}
function renderResults(host, box, K) {
  const { el } = host;
  const r = S.result, ok = fresh(host);
  const b = el('div', { className: 'pc-block', dataset: { simResults: '1' } }, el('p', { className: 'pc-props-sub' }, t('study.ws.results')));
  if (!ok) { b.append(el('div', { className: 'pc-msg' }, el('p', {}, t('study.ws.stale')))); box.append(b); return; }
  if (S.quality) b.append(el('p', { className: 'pc-note', dataset: { simLiveQuality: S.quality } }, t(S.quality === 'coarse' ? 'live.result.coarse' : 'live.result.refined', { h: U.sig(S.qualityH) })));
  if (TH.handles(r)) { TH.renderResults(host, b, K, r, S, { plot: () => plot(host), autoScale: (f) => autoScale(host, f), study: study(host) }); AU.results(host, b, r); box.append(b); return; }
  const cs = study(host);
  if (manyCases(cs)) b.append(...caseResultsHead(host, K, cs));
  if (r.worst && !['vm', 'disp', 'safety'].includes(S.plot)) S.plot = 'vm';
  const f = field(host);
  const ctl = el('div', { className: 'pc-props' });
  if (r.worst) ctl.append(...K.field(t('study.ws.show'), K.sel([['vm', t('study.ws.plot.vm')], ['disp', t('study.ws.plot.disp')], ['safety', t('study.ws.plot.safety')]], S.plot, (v) => { S.plot = v; plot(host); host.renderPanel(); }, { simPlot: '1' })));
  else if (r.kind === 'static') ctl.append(...K.field(t('study.ws.show'), K.sel([['vm', t('study.ws.plot.vm')], ...(r.vertex.s1 ? [['s1', t('study.ws.plot.s1')], ['s3', t('study.ws.plot.s3')], ['strain', t('study.ws.plot.strain')]] : []), ...NU.plotOptions(r), ['disp', t('study.ws.plot.disp')], ['safety', t('study.ws.plot.safety')]], S.plot, (v) => { S.plot = v; plot(host); host.renderPanel(); }, { simPlot: '1' })));
  else ctl.append(...K.field(t('study.ws.mode'), K.sel(r.freqs.map((fq, i) => [String(i), t('study.ws.mode_option', { n: i + 1, f: U.sig(fq) })]), String(S.mode), (v) => { S.mode = Number(v); S.scale = null; plot(host); host.renderPanel(); }, { simMode: '1' })));
  if (r.history) TH.historyControls(host, ctl, r, S, () => plot(host));   // a transient thermal load: time slider + peak chart
  if (!r.worst) ctl.append(K.check(t('study.ws.deformed'), S.deformed, (v) => { S.deformed = v; plot(host); host.renderPanel(); }, { dataset: { simDeformed: '1' } }));
  if (r.plotMesh.lines) ctl.append(K.check(t('study.ws.show_mesh'), S.showMesh, (v) => { S.showMesh = v; plot(host); }, { dataset: { simShowMesh: '1' } }));
  if (S.deformed && !r.worst) ctl.append(...K.field(t('study.ws.scale'), K.num(S.scale ?? autoScale(host, f), (v) => { S.scale = v; plot(host); }, { min: 0, max: 1e9, data: { simScale: '1' } })));
  b.append(ctl, U.legend(host, f));
  S.probeEl = el('p', { className: 'pc-note', dataset: { simProbe: '1' }, 'aria-live': 'polite' }, t('study.ws.probe_hint'));
  b.append(S.probeEl);
  const dl = el('dl', { className: 'pc-dl', dataset: { simTable: '1' } });
  const add = (k, v, data) => dl.append(el('dt', {}, k), el('dd', data ? { dataset: data } : {}, v));
  const s = r.summary, xyz = (p) => `(${p.map((v) => U.fmt(v, 2)).join(', ')})`;
  if (r.worst) {
    add(t('study.ws.row.max_vm'), t('study.cases.row.stress', { v: U.sig(r.maxVm.value), at: xyz(r.maxVm.at), name: r.maxVm.case }), { simMaxVm: String(r.maxVm.value), simMaxVmCase: r.maxVm.case });
    add(t('study.ws.row.max_disp'), t('study.cases.row.disp', { v: U.sig(r.maxDisp.value), at: xyz(r.maxDisp.at), name: r.maxDisp.case }), { simMaxDisp: String(r.maxDisp.value) });
    add(t('study.ws.row.min_safety'), t('study.cases.row.safety', { v: U.sig(r.minSafety), y: r.material.yield, name: r.safetyCase }), { simSafety: String(r.minSafety) });
    add(t('study.ws.mesh'), t('study.ws.row.mesh_value', { mesh: U.meshWords(s), n: s.dofs.toLocaleString('en-US') }));
    b.append(dl, el('p', { className: 'pc-note' }, t('study.cases.worst_note')));
    box.append(b);
    return;
  }
  if (r.kind === 'static') {
    add(t('study.ws.row.max_vm'), t('study.ws.row.mpa_at', { v: U.sig(r.maxVm.value), at: xyz(r.maxVm.at) }), { simMaxVm: String(r.maxVm.value) });
    // i18n-ignore: a number and its unit
    add(s.mesher === 'tet' || s.mesher === 'hex' ? t('study.ws.row.max_elem_tet') : t('study.ws.row.max_elem_voxel'), `${U.sig(r.maxVmElem.value)} MPa`);
    add(t('study.ws.row.max_disp'), t('study.ws.row.mm_at', { v: U.sig(r.maxDisp.value), at: xyz(r.maxDisp.at) }), { simMaxDisp: String(r.maxDisp.value) });
    add(t('study.ws.row.min_safety'), t('study.ws.row.safety_value', { v: U.sig(r.minSafety), y: r.material.yield }), { simSafety: String(r.minSafety) });
    {   // own-materials.js: a card of the person's: its name, where its values came from, and which stiffness was used
      const sm = study(host)?.material;
      if (sm && typeof sm === 'object' && sm.name === r.material.name) {
        add(t('study.ws.row.material'), sm.name, { simMaterialName: sm.name });
        if (sm.sources) add(t('study.ws.row.sources'), sm.sources, { simMaterialSources: '1' });
        if (sm.studied) add(t('study.ws.row.studied'), sm.studied, { simMaterialStudied: '1' });
      }
    }
    add(t('study.ws.row.applied'), `${r.loadTotal.map((v) => U.sig(v)).join(', ')} N`);
    add(t('study.ws.row.reactions'), `${r.reaction.map((v) => U.sig(v)).join(', ')} N`, { simReaction: r.reaction.join(',') });
    const st = study(host);
    (r.groupReactions || []).forEach((g, i) => { const c = st.constraints[i]; if (c) add(`  ${U.itemName('constraints', c)}`, `${g.map((v) => U.sig(v)).join(', ')} N`); });
    TH.staticRows(r, add);
    NU.rows(r, add);
    if (r.vertex.s1) add(t('study.ws.row.principal_range'), t('study.ws.row.mpa_range', { lo: U.sig(r.minS3), hi: U.sig(r.maxS1) }));
    if (r.errorPct !== undefined && r.errorPct !== null) add(t('study.ws.row.error'), t('study.ws.row.error_value', { v: U.sig(r.errorPct) }), { simErrorPct: String(r.errorPct) });
    add(t('study.ws.row.solver'), r.threads ? t('study.ws.row.solver_threads', { n: r.iterations, res: r.residual.toExponential(1), s: (r.ms / 1000).toFixed(1), threads: threadWords(r.threads, s.mesher === 'tet' ? t('study.ws.tet_one_thread') : '') }) : t('study.ws.row.solver_value', { n: r.iterations, res: r.residual.toExponential(1), s: (r.ms / 1000).toFixed(1) }), { simThreads: String(r.threads ? r.threads.used : 1) });
  } else {
    // i18n-ignore: a number and its unit
    r.freqs.forEach((fq, i) => add(t('study.ws.row.mode_n', { n: i + 1 }), `${U.sig(fq)} Hz`, i === 0 ? { simF1: String(fq) } : null));
    add(t('study.ws.row.time'), r.threads ? t('study.ws.row.time_threads', { s: (r.ms / 1000).toFixed(1), threads: threadWords(r.threads, s.mesher === 'tet' ? t('study.ws.tet_one_thread') : '') }) : `${(r.ms / 1000).toFixed(1)} s`, { simThreads: String(r.threads ? r.threads.used : 1) });
  }
  add(t('study.ws.mesh'), t('study.ws.row.mesh_value', { mesh: U.meshWords(s), n: s.dofs.toLocaleString('en-US') }));
  if (s.hexQuality) add(t('study.ws.row.hex_quality'), t('study.ws.row.hex_quality_value', { method: t('study.ws.hex_method_' + s.method), sj: U.fmt(s.hexQuality.minScaledJacobian, 2), mean: U.fmt(s.hexQuality.meanScaledJacobian, 2), lo: U.fmt(s.hexQuality.minAngle, 1), hi: U.fmt(s.hexQuality.maxAngle, 1), aspect: U.fmt(s.hexQuality.maxAspect, 2), dev: U.fmt(s.maxSurfaceDeviation, 3) }), { simHexQuality: String(s.hexQuality.minScaledJacobian), simHexMethod: s.method });
  if (s.quality) add(t('study.ws.row.quality'), t('study.ws.row.quality_value', { lo: U.fmt(s.quality.minDihedral, 1), hi: U.fmt(s.quality.maxDihedral, 1), aspect: U.fmt(s.quality.maxAspect, 2), mean: U.fmt(s.quality.meanAspect, 2) }), { simQuality: String(s.quality.minDihedral) });
  add(t('study.ws.row.volume_mass'), t('study.ws.row.volume_mass_value', { v: U.sig(s.volume), g: U.sig(s.mass * 1000), exact: U.sig(host.regen.stats.volume) }));
  AU.exactRow(s, add);
  b.append(dl);
  const bolts = NU.boltTable(el, r); if (bolts) b.append(bolts);   // MW.420
  AU.results(host, b, r);
  if (r.kind === 'static') b.append(el('p', { className: 'pc-note' }, s.mesher === 'tet' ? t('study.ws.note_static_tet') : s.mesher === 'hex' ? t('study.ws.note_static_hex') : t('study.ws.note_static_voxel')));
  else b.append(el('p', { className: 'pc-note' }, (s.mesher === 'tet' ? t('study.ws.note_modal_tet') : t('study.ws.note_modal_voxel')) + ' ' + t('study.ws.note_modal_shapes')));
  box.append(b);
}

// ---------------------------------------------------------------- the report and kept results (MW.1763)

/** MW.1799: the result switch (each case, worst of all), what is out of date, and each case's peaks side by side. */
function caseResultsHead(host, K, st) {
  const { el } = host;
  const list = caseList(st), all = allEntries(host, st);
  const opts = [...list.filter((c) => entryOf(host, st, c.id)).map((c) => [c.id, c.name]), ...(all ? [['*', t('study.cases.worst')]] : [])];
  const out = [el('div', { className: 'pc-props' }, ...K.field(t('study.cases.result'), K.sel(opts, S.view === 'worst' ? '*' : shownCaseId(st), (v) => {
    if (v === '*') { S.view = 'worst'; S.scale = null; plot(host); host.renderPanel(); } else if (v !== shownCaseId(st)) switchCase(host, v); else { S.view = 'case'; S.scale = null; plot(host); host.renderPanel(); }
  }, { simResultCase: '1' })))];
  if (outOfDate(host, st)) out.push(el('div', { className: 'pc-msg', dataset: { simCaseOld: '1' } }, el('p', {}, S.result.worst ? t('study.cases.stale_worst') : t('study.cases.stale', { name: list.find((c) => c.id === shownCaseId(st)).name }))));
  const rows = list.map((c) => {
    const e = entryOf(host, st, c.id);
    const cells = e && e.r.kind === 'static' ? [U.sig(e.r.maxVm.value), U.sig(e.r.maxDisp.value), U.sig(e.r.minSafety)] : ['–', '–', '–'];
    return el('tr', { dataset: { simCaseRow: c.name, simCaseVm: e?.r.maxVm ? String(e.r.maxVm.value) : '', simCaseStale: e && changedSince(host, st, c.id, e) ? '1' : '0' } }, el('th', { scope: 'row' }, c.name + (e && changedSince(host, st, c.id, e) ? ' · ' + t('study.cases.flag_old') : '')), ...cells.map((v) => el('td', {}, v)));
  });
  out.push(el('table', { className: 'pc-table', dataset: { simCaseTable: '1' }, style: 'width:100%;table-layout:fixed;font-size:.75rem;overflow-wrap:anywhere;text-align:start' }, el('thead', {}, el('tr', {}, el('th', {}, t('study.cases.col_case')), el('th', {}, t('study.cases.col_stress')), el('th', {}, t('study.cases.col_disp')), el('th', {}, t('study.cases.col_safety')))), el('tbody', {}, ...rows)));
  return out;
}

/** The result on screen as sim-report-ui.js takes it, or null when there is none for the part as it is. */
export function reportSource(host) {
  pick(host);
  if (!fresh(host) || !S.solved) return null;
  const r = S.result;
  const st = study(host);
  const warnings = simProblemsNow().map((p) => t(p.msg.key, p.msg.vars));
  if (r.kind === 'buckling') { if (!r.converged) warnings.push(t('study.thermal.msg.not_settled')); if (r.factors[0] < 1) warnings.push(t('study.thermal.msg.below_one', { l: U.sig(r.factors[0]) })); }
  const out = { result: r, study: S.solved.study, env: S.solved.env, coarse: S.quality === 'coarse', warnings, shots: (take, first) => shots(host, take, first) };
  if (!manyCases(st)) return { ...out, stale: studyChanged(S.solved, studyForCase(st), envOf(host)) };
  // MW.1799: the report lists every case with its loads and peaks, and the worst of all
  out.cases = caseList(st).map((c) => {
    const e = entryOf(host, st, c.id);
    return { name: c.name, study: e ? e.solved.study : studyForCase(st, c.id), result: e ? e.r : null, stale: !!e && changedSince(host, st, c.id, e) };
  });
  const all = allEntries(host, st);
  out.worst = all ? worstFor(all) : null;
  out.shownName = r.worst ? t('study.cases.worst') : caseList(st).find((c) => c.id === shownCaseId(st)).name;
  out.stale = outOfDate(host, st);
  return out;
}
/** Each result plot in turn: take(legend) draws it; the panel's own plot comes back. */
function shots(host, take, first) {
  const r = S.result;
  const keep = { plot: S.plot, mode: S.mode, deformed: S.deformed, scale: S.scale, showMesh: S.showMesh };
  const st = study(host);
  if (manyCases(st) && !first) return caseShots(host, take, st, keep);
  let list;
  if (r.kind === 'modal' || r.kind === 'buckling') list = (r.freqs || r.factors).slice(0, 6).map((v, i) => ({ mode: i, deformed: true }));
  else if (r.kind === 'thermal') list = ['temp', 'flux'].map((p) => ({ plot: p, deformed: false }));
  else list = (r.calculix && !r.calculix.stress ? ['disp'] : ['vm', 'disp', 'safety', ...NU.plotOptions(r).map(([id]) => id)]).map((p) => ({ plot: p, deformed: false }));
  const out = [];
  try {
    for (const one of first ? list.slice(0, 1) : list) {
      Object.assign(S, one, { scale: null, showMesh: false });
      plot(host);
      const f = field(host);
      if (f) out.push({ canvas: take({ title: f.title, unit: f.unit, lo: f.lo, hi: f.hi, rev: f.rev }), caption: f.title });
    }
  } finally {
    Object.assign(S, keep);
    plot(host);
  }
  return out;
}

/** MW.1799: the stress picture of each case, then the worst of all's stress and safety factor. */
function caseShots(host, take, st, keep) {
  const view = S.view, shown = shownCaseId(st), out = [];
  const shoot = (name, p) => {
    Object.assign(S, { plot: p, deformed: false, scale: null, showMesh: false });
    plot(host);
    const f = field(host);
    if (f) out.push({ canvas: take({ title: f.title, unit: f.unit, lo: f.lo, hi: f.hi, rev: f.rev }), caption: name + ': ' + f.title });
  };
  // the study says which case is shown, so it is switched in memory for each picture and put back
  const real = host.part.studies[KEY];
  try {
    for (const c of caseList(st)) {
      if (!entryOf(host, st, c.id)) continue;
      const s = JSON.parse(JSON.stringify(real)); showCase(s, c.id); host.part.studies[KEY] = readSimStudy(s);
      S.view = 'case';
      shoot(c.name, 'vm');
    }
    if (allEntries(host, st)) { S.view = 'worst'; shoot(t('study.cases.worst'), 'vm'); shoot(t('study.cases.worst'), 'safety'); }
  } finally {
    host.part.studies[KEY] = real;
    Object.assign(S, keep, { view });
    if (shownCaseId(study(host)) === shown) plot(host);
  }
  return out;
}

// ---------------------------------------------------------------- registration

// Labels, blurb and titles go in as language-file keys (they pass registerWorkspace's checks) and are then turned into
// getters on the stored definition, so t() runs when the toolbar or switcher is drawn, never at import.
function lazyLabels(ws) {
  const lazy = (o, f) => { const key = o[f]; Object.defineProperty(o, f, { get: () => t(key), enumerable: true, configurable: true }); };
  lazy(ws, 'label'); if (ws.blurb !== undefined) lazy(ws, 'blurb');
  for (const g of ws.groups) { lazy(g, 'label'); for (const it of g.items) { lazy(it, 'label'); lazy(it, 'title'); } }
  return ws;
}

lazyLabels(registerWorkspace(FU.withFlow({
  id: 'simulation',
  label: 'study.ws.heading',
  icon: 'activity',
  blurb: 'study.ws.reg.blurb',
  groups: [{ label: 'study.ws.study', items: [
    { cmd: 'simulation-fixed', icon: 'pin-angle', label: 'study.tb.fixed', title: 'study.ws.reg.fixed_title' },
    { cmd: 'simulation-force', icon: 'arrow-down', label: 'study.tb.force', title: 'study.ws.reg.force_title' },
    { cmd: 'simulation-pressure', icon: 'arrows-collapse', label: 'study.tb.pressure', title: 'study.ws.reg.pressure_title' },
    { cmd: 'simulation-solve', icon: 'play-fill', label: 'study.tb.solve', title: 'study.ws.reg.solve_title' },
  ] }],
  enter(host) {
    // onHover carries no pointer position; the deformed plot's probe needs one (its own raycast on the overlay)
    if (!S.onMove) S.onMove = (e) => { if (!ctx.picking) probe(host, e); };
    host.view.canvas.addEventListener('pointermove', S.onMove, { passive: true });
    U.drawMarkers(host, ctx, 'simulation'); plot(host);
  },
  exit(host) {
    if (S.onMove) host.view.canvas.removeEventListener('pointermove', S.onMove);
    S.req++;
    if (S.worker) { S.worker.terminate(); S.worker = null; }
    liveStop(host); S.live = false; S.liveCtl = null; BR.clear(host);
    S.busy = false; ctx.picking = false;
    host.view.setMarks(null);
  },
  command(cmd, host) {
    if (cmd === 'simulation-fixed') { U.addItem(host, ctx, 'constraints', 'fixed'); return true; }
    if (cmd === 'simulation-force') { U.addItem(host, ctx, 'loads', 'force'); return true; }
    if (cmd === 'simulation-pressure') { U.addItem(host, ctx, 'loads', 'pressure'); return true; }
    if (cmd === 'simulation-solve') { solve(host); return true; }
    return false;
  },
  renderPanel(host, box) { const h = renderPanel(host, box); U.drawMarkers(host, ctx, 'simulation'); return h; },
  onPick(hit, host) {
    if (ctx.picking) { if (NU.onPick(host, ctx, hit)) return; togglePick(host, hit); return; }
    if (hit && hit.kind === 'face' && !fresh(host)) host.status(t('study.ws.choose_item'));
  },
  onHover(hit, host) {
    if (ctx.picking) { U.hoverFace(host, hit); return; }
    host.view.setHover(null);
  },
  keydown(ev, host) {
    if (ev.key === 'Escape' && ctx.picking) { ctx.picking = false; host.status(t('study.ui.picking_done')); host.renderPanel(); return true; }
    return false;
  },
  toolState(cmd, host) {
    if (/^simulation-(fixed|force|pressure)$/.test(cmd) && !(host.regen?.exact || host.regen?.named)) return { ok: false, why: exactWhy(t('kernel.what.simulation'), t('study.ws.needs_exact')) };
    if (/^simulation-(fixed|force|pressure)$/.test(cmd) && study(host)?.kind === 'thermal') return { ok: false, why: t('study.ws.thermal_tools') };
    if (cmd === 'simulation-solve') {
      if (S.busy) return { ok: false, why: t('study.ws.solving_now') };
      const st = study(host);
      if (!st) return { ok: false, why: t('study.ws.start_first') };
      const { problems } = manyCases(st) ? simCasesJob(st, host.regen, { check: true }) : simJob(st, host.regen, { check: true });
      if (problems.length) return { ok: false, why: problems[0] };
    }
    return { ok: true };
  },
  rebuilt(host) { U.drawMarkers(host, ctx, 'simulation'); plot(host); liveChange(host); },
})));

function togglePick(host, hit) { U.togglePick(host, ctx, hit); }


/** SU.891: the shared Problems of the last nonlinear / contact result (partcraft.js hands them to the shell with the others). */
export const simProblemsNow = () => NU.problems(S.result);
NU.install(ctx, { show: (host, r) => { S.req++; S.solved = snapshotOf(studyForCase(study(host)), envOf(host)); S.view = 'case'; store(shownCaseId(study(host)), r, host.regen.mesh, S.solved); S.result = r; S.resultMesh = host.regen.mesh; S.mode = 0; S.scale = null; S.quality = null; S.plot = r.calculix && !r.calculix.stress ? 'disp' : 'vm'; plot(host); host.renderAll(); } });
// ---------------------------------------------------------------- MW.1800: the study as the print stage reads it (no workspace needed)

const printEnv = (pc) => pc.part?.studies?.environment || null;

/** → { state: 'ready' | 'assembly' | 'nostudy' | 'kind' | 'busy' | 'unsolved' | 'stale' | 'coarse' | 'solver', kind?, result?, study? } */
export function studyForPrint(pc) {
  if (pc.mode === 'assembly') return { state: 'assembly' };
  const raw = pc.part?.studies?.[KEY];
  if (!raw) return { state: 'nostudy' };
  const st = readSimStudy(raw);
  if (st.kind !== 'static') return { state: 'kind', kind: st.kind };
  if (S.busy) return { state: 'busy' };
  if (!pc.regen) return { state: 'unsolved' };
  if (hasCases(st)) return casesForPrint(pc, st);
  const r = S.result;
  if (!r) return { state: 'unsolved' };
  if (S.resultMesh !== pc.regen.mesh || (S.solved && studyChanged(S.solved, raw, printEnv(pc)))) return { state: 'stale' };
  if (r.kind !== 'static') return { state: 'unsolved' };
  if (S.quality === 'coarse') return { state: 'coarse' };
  if (!r.elements) return { state: 'solver' };
  return { state: 'ready', result: r, study: st, cases: 1 };
}

/** Load cases (MW.1799): every case solved on the part as it is, and each element's highest stress of any of them. */
function casesForPrint(pc, st) {
  const env = printEnv(pc), list = [];
  for (const c of caseList(st)) {
    const one = studyForCase(st, c.id), fits = (e) => !!e && e.mesh === pc.regen.mesh && !studyChanged(e.solved, one, env);
    const e = fits(S.results[c.id]) ? S.results[c.id] : Object.values(S.results).find(fits);
    if (!e) return { state: Object.keys(S.results).length ? 'stale' : 'unsolved' };
    list.push(e.r);
  }
  const first = list[0].elements;
  if (list.some((r) => r.kind !== 'static' || !r.elements || r.elements.vm.length !== first?.vm.length)) return { state: 'solver' };
  const vm = Float32Array.from(first.vm);
  for (const r of list) for (let i = 0; i < vm.length; i++) if (r.elements.vm[i] > vm[i]) vm[i] = r.elements.vm[i];
  return { state: 'ready', result: { material: list[0].material, elements: { centre: first.centre, size: first.size, vm } }, study: st, cases: list.length };
}

/** Solve the part's static study from outside the workspace; the result is the workspace's own, as if Solve had been pressed. */
export async function solveForPrint(pc, { onProgress, signal } = {}) {
  const raw = pc.part?.studies?.[KEY];
  if (!raw || S.busy) throw new Error(t(raw ? 'study.ws.solving_now' : 'study.ws.start_first'));
  const st = readSimStudy(raw), env = printEnv(pc), regen = pc.regen;
  const ids = hasCases(st) ? caseList(st).map((c) => c.id) : [''];
  const jobs = ids.map((cid) => simJob(st, regen, { env, ...(cid ? { caseId: cid } : {}) }));
  const bad = jobs.find((j) => !j.job || j.problems.length);
  if (bad) throw new Error(bad.problems[0] || t('study.ws.nothing'));
  const id = ++S.req;
  const w = computeWorker(['sim-worker.js', 'thermal-worker.js', 'tet-worker.js', ...NU.worker()], { name: 'PartCraft simulation', threads: true });   // i18n-ignore: worker thread name
  const stopped = () => w.terminate();
  signal?.addEventListener('abort', stopped, { once: true });
  S.busy = true; S.error = null;
  try {
    for (let i = 0; i < ids.length; i++) {
      const { job } = jobs[i];
      job.elements = true;
      const tr = [job.mesh.positions.buffer, job.mesh.indices.buffer]; if (job.mesh.triFace) tr.push(job.mesh.triFace.buffer);
      const r = await w.call(opOf(st), job, { transfer: tr, onProgress: (v) => onProgress?.((i + v) / ids.length) });
      if (signal?.aborted || id !== S.req) throw new Error(t('study.ws.stopped'));
      const solved = snapshotOf(ids[i] ? studyForCase(st, ids[i]) : raw, env);
      store(ids[i], r, regen.mesh, solved);
      if (ids[i] === shownCaseId(st)) { S.result = r; S.resultMesh = regen.mesh; S.solved = solved; S.mode = 0; S.scale = null; S.quality = null; S.view = 'case'; }
    }
  } finally { S.busy = false; signal?.removeEventListener('abort', stopped); w.terminate(); }
}
export const _state = S;   // tests
export const _ctx = ctx;
