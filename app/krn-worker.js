/* SPDX-License-Identifier: Apache-2.0 */
/**
 * krn-worker.js — the exact kernel of the Exact Solids add-on, off the page's main thread (0.12 KRN.1 phase 3). Started by
 * exact-client.js (ExactKernel with `root: 'krn-worker.js'`) as a module worker, the same seam brep-worker.js sits behind, with the
 * same messages. There is no OpenCascade here: the part is built through the kernel contract (kernel/, lib/kernel) by krn-build.js —
 * our own `nurbs` engine (cc-nurbs, nurbs/) for sketch profiles, extrudes, revolves, holes, patterns and mirrors, and the `smlib`
 * engine (kernel-smlib/ + the WebAssembly module in assets/vendor/smlib, fetched only when a fillet, chamfer or shell asks for it).
 *
 * Messages in:  { id, op, args }   ops: init { smlibUrl, manifoldUrl } · regen { part, upTo } · step { part, name } · brep { part } (0.13 MW.3)
 *               · verify { part, upTo, budget } · i18nInit (worker-i18n.js)
 * Messages out: { id, ok: true, result, heap } | { id, ok: false, error } | { id, progress }
 *
 * regen → the mesh kernel's result shape (krn-build.js) + `krn`:
 *   { engine: 'nurbs' | 'smlib', method: 'exact' | 'approximate', why?, measure, smlib (the WebAssembly engine is loaded), ms }
 *   or, when the contract cannot build the part, the MESH kernel's own rebuild of the whole part with
 *   krn = { engine: 'mesh', fallback: { feature, why, vars } }: the page says so in words; nothing approximate is called exact.
 * verify → the measure of the part as the last rebuild left it, taken the way the benchmark runs take it (the engines' measure with
 *   verify: SMLib's own integral of a solid with fitted geometry is handed out only when a second, differently laid out copy gives the
 *   same number). regen answers at once with the plain integral and says stats.measured.pending; the page asks this afterwards and
 *   shows the number as not yet checked until the answer is here. → { ok, bodies: [{ id, ok, volume, area, centroid, why? }], ms }
 * The smlib engine is made with a spare instance (createSmlibEngine spare: true): a WebAssembly trap in one operation is then a
 *   refusal of that operation (cause `engine_crash`, worded by the add-on) and the very next call works, on the spare.
 * clear → every solid the worker holds is freed (krn-build.js keeps checkpoints of the history between rebuilds)
 * step → { ok: true, text, method, curves, engine, fitted, edgeDev, fittedEdges } from the kernel's own solid (the contract's toStep: true surfaces and true edge
 *   curves), or { ok: false, why, vars } when that solid cannot be written (the page then writes its mesh-kernel STEP and says so).
 */
import * as N from './nurbs/index.js';
import * as KRN from './kernel/index.js';
import { createNurbsEngine } from './kernel/engine-nurbs.js';
import { createSmlibEngine } from './kernel-smlib/index.js';
import { buildExact, clearCheckpoints, freeBuild, Fallback } from './krn-build.js';
import { stepOfBuild, linkedLeft } from './krn-step.js';
import { FEATURE_LABELS } from './part.js';
import { regenerate } from './kernel.js';
import { Y_TO_Z } from './brep.js';
import { rowMajor, Refuse, mergeTopo } from './krn-tools.js';
import { OPS as EXTRA } from './worker-ops.js';
import './worker-i18n.js';   // the page's language for messages made here

let K = null, urls = null, smlib = null, M = null, loadingM = null, smlibMs = null;

function setup({ smlibUrl, manifoldUrl }) {
  urls = { smlibUrl, manifoldUrl };
  const reg = KRN.createRegistry();
  reg.register(createNurbsEngine(N));
  K = {
    N, reg, manifold,   // 0.15: Boundary fill asks which spaces surfaces close off
    /** The smlib engine: registered and its WebAssembly fetched on the first call, never before. */
    async smlib() {
      if (!smlib) smlib = reg.register(createSmlibEngine({ nurbs: N, spare: true, load: () => import(urls.smlibUrl).then((m) => m.default()) }));
      if (!smlib.loaded) { const t0 = performance.now(); await smlib.ready(); smlibMs = Math.round(performance.now() - t0); }
      else smlib.ready().catch(() => {});   // a spare that took over after a trap: the next spare loads behind the build
      return smlib;
    },
  };
}
/** The mesh engine for a fallback rebuild: loaded only when one is needed. */
async function manifold() {
  if (M) return M;
  if (!loadingM) loadingM = import(urls.manifoldUrl).then(async (mod) => { const m = await mod.default(); m.setup(); M = m; return m; }).finally(() => { loadingM = null; });
  return loadingM;
}
/** One part, or some of its steps, built on the mesh kernel: a body the exact kernel cannot build, or a step of linked bodies (MW.1508). */
const mesher = async () => { const mm = await manifold(); return (p) => regenerate(p, mm, { checkpoints: false }); };
// Solids stay alive between rebuilds (0.12 phase 3c): krn-build.js keeps checkpoints of the feature history and frees a solid when
// the last checkpoint that names it goes. Everything is freed here when a part falls back to the mesh kernel (its checkpoints are of
// no use to the next rebuild's first features only if they changed, but a fallback rebuild must not leave two kernels' memory held)
// and when the page stops the worker (the add-on switched off: krn-host.js krnDrop).
const freeAll = () => { clearCheckpoints(); try { K.reg.get('nurbs').dispose(); } catch { /* nothing held */ } try { if (smlib && smlib.loaded) smlib.dispose(); } catch { /* nothing held */ } };

const OPS = {
  init(args) { if (!K) { setup(args); K.prefer = args.prefer || null; } return { ms: 0 }; },   // prefer: the engine picked in the status bar (a change restarts the worker)
  async regen({ part, upTo = null, tol = null }, ctx) {   // tol (0.15 MW.856): the chord tolerance of an export's build
    let last = 0;
    const progress = (f) => { const now = Date.now(); if (now - last > 160) { last = now; ctx.progress(f); } };
    const step = (id, n, count, phase) => ctx.progress({ step: id, n, count, ...(phase ? { phase } : {}) });   // 0.16 MW.1349: never held back, so Stop knows the step; phase 'display': the steps are built, the picture is being made
    try {
      const r = await buildExact(part, K, { upTo, progress, step, mesher, ...(tol ? { tol } : {}) });
      const sketches = {};
      for (const f of part.features) if (f.type === 'sketch') sketches[f.id] = f.sketch;
      delete r.solid; delete r.solids;
      if (smlibMs !== null) r.krn.smlibLoadMs = smlibMs;
      return { ...r, sketches };
    } catch (e) {
      if (!(e instanceof Fallback)) { freeAll(); throw e; }
      freeAll();
      const t0 = performance.now(), r = regenerate(part, await manifold(), { upTo, progress, step, checkpoints: false });
      const sketches = {};
      for (const f of part.features) if (f.type === 'sketch') sketches[f.id] = f.sketch;
      return { ...r, sketches, krn: { engine: 'mesh', method: 'mesh', fallback: { feature: e.feature, why: e.why, vars: e.vars || {} }, smlib: !!(smlib && smlib.loaded), ms: { build: performance.now() - t0, tables: 0 } } };
    }
  },
  /** The verified measure of the part the last rebuild built (its checkpoint: nothing is built again). `budget` (ms) is all the
   *  verification may take: a body it runs out on is answered `ok: false, why: 'time'`, like one whose two integrals disagree
   *  (`why: 'measure_unverified'`). The page then says the number is not verified; nothing here changes the part. */
  async verify({ part, upTo = null, budget = 10000 }) {
    let built = null;
    const t0 = performance.now();
    try {
      const r = built = await buildExact(part, K, { mesh: false, upTo, linker: mesher });
      const bodies = [];
      for (const sd of r.solids || []) {
        const en = K.reg.get(sd.engine), left = budget - (performance.now() - t0);
        try {
          if (!(left > 0)) { bodies.push({ id: sd.id, ok: false, why: 'time' }); continue; }
          const m = en.measure(sd.handle, sd.engine === 'smlib' ? { verify: true, verifyBudget: left } : {});
          bodies.push({ id: sd.id, ok: sd.engine === 'smlib' ? m.verified === true : m.method !== 'approximate', volume: m.volume, area: m.area, centroid: m.centroid || null, method: m.method, by: m.by || sd.engine });
        } catch (e) {
          const v = (e && e.vars) || {};
          if (!e || e.code !== 'krn.err.failed' || v.cause !== 'measure_unverified') throw e;
          bodies.push({ id: sd.id, ok: false, why: v.vars && v.vars.why === 'time' ? 'time' : 'measure_unverified' });
        }
      }
      return { ok: bodies.length > 0 && bodies.every((b) => b.ok), bodies, ms: performance.now() - t0 };
    } catch (e) {
      // the part does not build as it did (a fallback, a solid gone with a restarted engine): nothing is verified, and the page says so
      const v = (e && e.vars) || {};
      const why = e instanceof Fallback || e instanceof Refuse ? e.why : e && typeof e.code === 'string' ? String(v.cause || e.code.replace(/^krn\.err\./, '')) : null;
      if (why === null) throw e;
      return { ok: false, bodies: [], why, ms: performance.now() - t0 };
    } finally { freeBuild(K, built); }
  },
  /** Free every solid the worker holds (the checkpoints): a part closed, memory wanted back. The next rebuild starts from the first feature. */
  clear() { freeAll(); return { ok: true }; },
  /** The bodies a STEP or BREP file is written from, Z up, all in the nurbs engine: every body of the part, or just `body` (0.13 ORS4.45: one body alone). */
  async step({ part, name = 'Part', body = null, skip = [], motion = null, motions = null }) {
    let built = null;
    try {
      // the part as the last rebuild left it: with checkpoints this builds nothing again
      const r = built = await buildExact(part, K, { mesh: false, linker: mesher });
      return await stepOfBuild(K, r, { name, body, skip, motion, motions });
    } catch (e) {
      const v = (e && e.vars) || {};
      const why = e instanceof Fallback || e instanceof Refuse ? e.why : e && typeof e.why === 'string' && !e.code ? e.why : e && typeof e.code === 'string' ? (v.why || String(v.cause || e.code.replace(/^krn\.err\./, '')).replace(/^nurbs\.err\./, '')) : null;
      if (why === null) throw e;
      return { ok: false, why, vars: e instanceof Fallback ? { ...e.vars, feature: e.feature } : (v.vars || {}) };
    } finally { freeBuild(K, built); }
  },
  /** 0.13 MW.3: the part's own exact solid as plain topology (the contract's exportSolid 'krn.topo': planes, cylinders, cones, spheres and tori bounded by lines, circles and
   *  ellipses), Z up, for brep-file/from-topo.js and write.js. A solid the kernel holds with fitted edges or other surfaces does not write as topology: { ok: false, why }. */
  async brep({ part, skip = [] }) {
    const made = [];
    const E = K.reg.get('nurbs');
    let built = null;
    try {
      const r = built = await buildExact(part, K, { mesh: false, linker: mesher });
      if (linkedLeft(r, skip)) return { ok: false, why: 'feature_type', vars: { label: FEATURE_LABELS.import } };
      const kept = (r.solids || []).filter((x) => !skip.includes(x.id));
      if (!kept.length) return { ok: false, why: 'no_body', vars: {} };
      const topos = [];
      for (const sd of kept) {
        let h = sd.handle;
        if (sd.engine !== 'nurbs') { h = (await K.reg.transfer(h, 'nurbs', { prefer: ['krn.nurbs'] })).solid; made.push(h); }
        const up = E.transform(h, rowMajor(Y_TO_Z), { measure: false }).solid;
        made.push(up);
        const ex = E.exportSolid(up, { as: ['krn.topo'] });
        if (!ex['krn.topo']) return { ok: false, why: (ex.notes && ex.notes['krn.topo']) || 'no_topology', vars: {} };
        topos.push(ex['krn.topo']);
      }
      return { ok: true, topo: topos.length === 1 ? topos[0] : mergeTopo(topos), engine: kept.some((x) => x.engine === 'smlib') ? 'smlib' : 'nurbs' };
    } catch (e) {
      const v = (e && e.vars) || {};
      const why = e instanceof Fallback || e instanceof Refuse ? e.why : e && typeof e.why === 'string' && !e.code ? e.why : e && typeof e.code === 'string' ? (v.why || String(v.cause || e.code.replace(/^krn\.err\./, '')).replace(/^nurbs\.err\./, '')) : null;
      if (why === null) throw e;
      return { ok: false, why, vars: e instanceof Fallback ? { ...e.vars, feature: e.feature } : (v.vars || {}) };
    } finally { for (const h of made) { try { E.dispose(h); } catch { /* gone */ } } freeBuild(K, built); }
  },
};

self.onmessage = async (e) => {
  const { id, op, args } = e.data || {};
  try {
    const fn = OPS[op] || EXTRA[op];
    if (!fn) throw new Error('Unknown request ' + op);   // i18n-ignore: ops are sent by the app's own code
    if (op !== 'init' && op !== 'i18nInit' && !K) throw new Error('The exact kernel worker was not set up.');   // i18n-ignore: the page sends init first
    const transfer = new Set();
    const ctx = { progress: (v) => self.postMessage({ id, progress: v }), transfer: (...b) => b.forEach((x) => transfer.add(x)) };
    const result = await fn(args || {}, ctx);
    if (result && result.mesh) for (const v of Object.values(result.mesh)) if (ArrayBuffer.isView(v)) transfer.add(v.buffer);
    self.postMessage({ id, ok: true, result, heap: 0 }, [...transfer]);
  } catch (err) {
    self.postMessage({ id, ok: false, error: err && err.message ? err.message : String(err), heap: 0 });
  }
};
