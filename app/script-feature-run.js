/* SPDX-License-Identifier: Apache-2.0 */
/**
 * script-feature-run.js — the page's runner for script steps (0.14 MW.434; DOM-free, Node tests inject the engine).
 * One sealed worker of its own (the same cs-worker.js the Script workspace uses; never the kernel worker). Each run starts from an
 * empty workspace, is stopped at the time limit, and only the shown triangle meshes come back, bounded in size.
 *
 *   const runner = makeRunner({ makeWorker, paramsOf: () => ({ width: 100 }), onSettled });
 *   await planRuns(part, runner.run, { params })      // script-feature.js
 *   runner.ensure(part, { upTo, onDone })               // the page: start the runs a rebuild needs, call onDone(changed) after
 */
import { createEngine } from './cs-client.js';
import { needsRun, planRuns, meshesFromDisplays, parseDeclared, valuesFor, sourceFor, toolsFrom } from './script-feature.js';
import { cleanOut } from './addon-features.js';
import { t } from './i18n.js';

export const WORKER_MODULES = ['cs-worker.js'];
const MAX_NODES = 3_000_000, MAX_SHOWN = 600;
export const PREVIEW_MS = 400;   // the live preview's time limit (a run over it is dropped); the setting in the code

export function makeRunner({ makeWorker, paramsOf = () => ({}), engineFor = null, timeoutMs = 20000, onNote = () => {} } = {}) {
  let eng = null, busy = false, again = null, shown = [], warm = false, pvRun = false, pvSeq = 0, pvWait = null;
  const engine = () => (eng ||= (engineFor ? engineFor() : createEngine({ makeWorker, onNote, onDisplay: (d) => { if (shown.length < MAX_SHOWN) shown.push(d); } })));
  /** runner(source, { lang, timeoutMs }) → { ok, error?, meshes? } for planRuns */
  async function run(source, { lang, timeoutMs: ms = timeoutMs, typeCheck }) {
    const e = engine();
    shown = [];
    let timer, timedOut = false;
    const stop = new Promise((ok) => { timer = setTimeout(() => { timedOut = true; e.stop(); ok(null); }, ms); });
    let r;
    try {
      r = await Promise.race([e.run(source, { lang, params: paramsOf(), ...(typeCheck === false ? { typeCheck } : {}) }), stop]);
      if (!timedOut) await e.clear().catch(() => {});
    } catch (err) { r = { ok: false, error: { message: String(err && err.message || err), line: 0 } }; }
    clearTimeout(timer);
    warm = !(timedOut || !r);   // a stopped worker starts cold: its start-up must not be charged to a preview
    if (timedOut || !r) return { ok: false, timeout: true };
    if (!r.ok) return { ok: false, error: r.error };
    const meshes = meshesFromDisplays(shown);
    let n = 0; for (const m of meshes) n += m.nodes.length / 3;
    if (n > MAX_NODES) return { ok: false, error: { message: t('scriptfeat.run.too_many_points'), line: 0 } };
    return { ok: true, meshes };
  }
  /** Run what a rebuild needs; one pass at a time (a request made during a pass is run after it). */
  async function ensure(part, { upTo = null, onDone = () => {} } = {}) {
    if (busy || pvRun) { again = { part, upTo, onDone }; return; }
    busy = true;
    try {
      const params = paramsOf();
      if (needsRun(part, { params, upTo })) {
        const r = await planRuns(part, run, { params, timeoutMs, upTo });
        if (r.changed) onDone(true);
      }
    } finally { busy = false; }
    if (again) { const a = again; again = null; ensure(a.part, a); }
    else drain();
  }
  /**
   * The live preview: run `f`'s script with `values` (the dragged value over the step's own) under a short limit and the flag
   * `preview`; → { ok, out } | { skipped: 'timeout'|'too_much'|'busy' } | { error } | { stale: true }. It never writes the step: the
   * page shows `out` and puts the step's own back on release. Only the newest request runs; an older one answers { stale: true }.
   */
  function preview(f, values, { timeoutMs: ms = PREVIEW_MS } = {}) {
    const mine = ++pvSeq;
    if (pvWait) pvWait.done({ stale: true });
    return new Promise((done) => { pvWait = { f, values, ms, mine, done }; drain(); });
  }
  /** The value was let go: a waiting preview is dropped and one running is stopped, so the full run does not queue behind it. */
  function cancelPreview() {
    pvSeq++;
    if (pvWait) { pvWait.done({ stale: true }); pvWait = null; }
    if (pvRun && eng) eng.stop();
  }
  async function drain() {
    if (pvRun || busy || !pvWait) return;   // after a pass or the running preview, the newest waiting one goes
    const w = pvWait; pvWait = null; pvRun = true;
    let res;
    try {
      const p = parseDeclared(w.f.script.lang, w.f.script.text);
      if (!p.ok) res = { error: { code: p.code, line: p.line } };
      else {
        let cold = null;
        if (!warm) { const w0 = await run(w.f.script.lang === 'ts' ? 'const x = 1\n' : 'x = 1\n', { lang: w.f.script.lang, timeoutMs: 20000, typeCheck: false }); if (!w0.ok) cold = { skipped: 'timeout' }; }   // start the worker first, outside the preview's limit
        if (cold || w.mine !== pvSeq) res = cold && w.mine === pvSeq ? cold : { stale: true };
        else {
          const r = await run(sourceFor(w.f.script.lang, w.f.script.text, valuesFor(p.inputs, w.values), { preview: true }), { lang: w.f.script.lang, timeoutMs: w.ms, typeCheck: false });   // MW.932: only a value changed; the run on release checks
          if (w.mine !== pvSeq) res = { stale: true };
          else if (r.timeout) res = { skipped: 'timeout' };
          else if (!r.ok) res = { error: r.error || { message: '', line: 0 } };
          else if (!r.meshes.length) res = { skipped: 'no_shape' };
          else {
            try { res = { ok: true, out: JSON.parse(JSON.stringify(cleanOut(toolsFrom(r.meshes, w.f.script.op)))) }; } catch { res = { skipped: 'too_much' }; }
          }
        }
      }
    } catch (e) { res = { error: { message: String(e && e.message || e).slice(0, 300), line: 0 } }; }
    pvRun = false;
    w.done(res);
    if (again) { const a = again; again = null; ensure(a.part, a); } else drain();
  }
  const info = () => engine().info();   // the part tools the sandbox allows ({ builtins: [{ name, args, doc }] }): the editor's completion
  const needed = (part, upTo = null) => needsRun(part, { params: paramsOf(), upTo });
  return { run, ensure, preview, cancelPreview, info, needed, get busy() { return busy || pvRun; }, stop: () => { if (eng) eng.stop(); } };
}

/**
 * The page's side of the live preview: shows a preview run's shape as the step's body without touching its stamp (so no history
 * entry and no full run), and puts the step's own result back when the value is let go. live(id) → the step in the open part.
 */
export function makePreviewControl({ runner, live, rebuild = () => {}, hold = () => {} }) {
  let keep = null, token = 0;
  const restore = () => {
    if (!keep) return false;
    const { f, out, fail } = keep; keep = null;
    if (out) f.out = out; else delete f.out;
    if (fail) f.fail = fail; else delete f.fail;
    return true;
  };
  return {
    /** → { ok } | { skipped } | { error } | { stale } */
    async show(id, values, opts) {
      const my = ++token, f = live(id);
      if (!f) return { stale: true };
      const r = await runner.preview(f, values, opts);
      if (my !== token || live(id) !== f) return { stale: true };
      if (r.ok) {
        if (!keep || keep.f !== f) { restore(); keep = { f, out: f.out, fail: f.fail }; }
        f.out = r.out; delete f.fail;
        hold(true); rebuild();
        return { ok: true };
      }
      return r;
    },
    /** The value was let go (or the dialog closed): the step's own result is back; rebuilds when `again` and a preview was shown. */
    end({ again = false } = {}) { token++; hold(false); if (runner.cancelPreview) runner.cancelPreview(); const was = restore(); if (was && again) rebuild(); return was; },
    get showing() { return !!keep; },
  };
}
