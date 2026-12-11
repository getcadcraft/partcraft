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
import { needsRun, planRuns, meshesFromDisplays } from './script-feature.js';

export const WORKER_MODULES = ['cs-worker.js'];
const MAX_NODES = 3_000_000, MAX_SHOWN = 600;

export function makeRunner({ makeWorker, paramsOf = () => ({}), engineFor = null, timeoutMs = 20000 } = {}) {
  let eng = null, busy = false, again = null, shown = [];
  const engine = () => (eng ||= (engineFor ? engineFor() : createEngine({ makeWorker, onDisplay: (d) => { if (shown.length < MAX_SHOWN) shown.push(d); } })));
  /** runner(source, { lang, timeoutMs }) → { ok, error?, meshes? } for planRuns */
  async function run(source, { lang, timeoutMs: ms = timeoutMs }) {
    const e = engine();
    shown = [];
    let timer, timedOut = false;
    const stop = new Promise((ok) => { timer = setTimeout(() => { timedOut = true; e.stop(); ok(null); }, ms); });
    let r;
    try {
      r = await Promise.race([e.run(source, { lang, params: paramsOf() }), stop]);
      if (!timedOut) await e.clear().catch(() => {});
    } catch (err) { r = { ok: false, error: { message: String(err && err.message || err), line: 0 } }; }
    clearTimeout(timer);
    if (timedOut || !r) return { ok: false, timeout: true };
    if (!r.ok) return { ok: false, error: r.error };
    const meshes = meshesFromDisplays(shown);
    let n = 0; for (const m of meshes) n += m.nodes.length / 3;
    if (n > MAX_NODES) return { ok: false, error: { message: 'too many points', line: 0 } };
    return { ok: true, meshes };
  }
  /** Run what a rebuild needs; one pass at a time (a request made during a pass is run after it). */
  async function ensure(part, { upTo = null, onDone = () => {} } = {}) {
    if (busy) { again = { part, upTo, onDone }; return; }
    busy = true;
    try {
      const params = paramsOf();
      if (needsRun(part, { params, upTo })) {
        const r = await planRuns(part, run, { params, timeoutMs, upTo });
        if (r.changed) onDone(true);
      }
    } finally { busy = false; }
    if (again) { const a = again; again = null; ensure(a.part, a); }
  }
  const needed = (part, upTo = null) => needsRun(part, { params: paramsOf(), upTo });
  return { run, ensure, needed, get busy() { return busy; }, stop: () => { if (eng) eng.stop(); } };
}
