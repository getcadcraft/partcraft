/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ask-stop.js — 0.16 MW.1803: Stop ends the step the assistant is running and puts the part back as it was before the question,
 * with one Redo to bring the steps back (DOM-free; tools/partcraft-test/test-ask-rollback.mjs).
 *
 *   createAskStop({ docId(), histories: { key: { stack() → [entries], rollback(n) → done } }, forget(entry), stopBuild(), built(), waitMs, settleMs })
 *     mutate(fn)        a change made for the assistant: the undo steps it adds are marked as the assistant's; refused once stopped
 *     follow(fn)        a step the app adds by itself after one (marked when the step under it is)
 *     tool(def)         a tool definition → the same, with a signal that Stop aborts
 *     start(id)         a question begins: the newest step of each history and the file in front are noted
 *     stop(id, { cancelled }) → Promise<null | { undone, refused?: 'file' | 'person' | 'history' | 'failed', saved }>
 *
 * A history's entries are told apart by identity, so a full history that dropped its oldest step still counts right.
 */
export const STOPPED_MESSAGE = 'The person stopped this question; nothing more may be changed.';   // i18n-ignore: read by the assistant

/** `run()` until it answers or `signal` aborts; then `end()` (the worker is ended, so its own answer may never come) and a stopped result. */
export async function untilStopped(signal, end, run) {
  if (signal?.aborted) return { ok: false, stopped: true, error: { message: STOPPED_MESSAGE, line: 0 } };
  if (!signal) return run();
  let on;
  const gone = new Promise((done) => { on = () => { try { end(); } catch { /* already gone */ } done({ ok: false, stopped: true, error: { message: STOPPED_MESSAGE, line: 0 } }); }; signal.addEventListener('abort', on, { once: true }); });
  const p = Promise.resolve(run());
  p.catch(() => {});
  try { return await Promise.race([p, gone]); } finally { signal.removeEventListener('abort', on); }
}

export function createAskStop(env) {
  const mine = new WeakSet();          // undo entries made for the assistant
  const points = new WeakSet();        // those that only added a restore point: the point is a saved version and stays
  const active = new Set();            // the changing calls that run now: { ac, done }
  const questions = new Map();         // question id → { doc, tops, saved }
  let stopping = 0;
  const hists = () => Object.entries(env.histories);
  const topOf = (h) => { const s = h.stack(); return s.length ? s[s.length - 1] : null; };
  const tops = () => hists().map(([, h]) => topOf(h));

  /** The entries above `top` (null = all of them); null when `top` is no longer there. */
  function above(stack, top) {
    if (!top) return stack.slice();
    const i = stack.lastIndexOf(top);
    return i < 0 ? null : stack.slice(i + 1);
  }
  function tag(before) {
    hists().forEach(([, h], k) => { for (const e of above(h.stack(), before[k]) || (topOf(h) ? [topOf(h)] : [])) if (e && e !== before[k]) mine.add(e); });
  }
  const stopped = () => stopping > 0 || (active.size > 0 && [...active].every((c) => c.ac.signal.aborted));

  function mutate(fn) {
    if (stopped()) throw new Error(STOPPED_MESSAGE);
    const before = tops();
    let r;
    try { r = fn(); } catch (e) { tag(before); throw e; }
    if (r && typeof r.then === 'function') return r.finally(() => tag(before));
    tag(before);
    return r;
  }
  function follow(fn) {
    const before = tops(), ours = before.map((e) => !!e && mine.has(e));
    try { return fn(); } finally { hists().forEach(([, h], k) => { const e = topOf(h); if (ours[k] && e && e !== before[k]) mine.add(e); }); }
  }

  /** Forget the rows of these entries, then take them back as one step that Redo holds. */
  function takeBack(list) {
    let n = 0;
    // the animation's history first: putting the part back may change the workspace
    for (const [h, entries] of list) {
      if (entries.every((e) => points.has(e))) continue;
      for (const e of entries) env.forget?.(e);
      if (h.rollback(entries.length) === false) throw new Error('rollback');
      n += entries.filter((e) => !points.has(e)).length;
    }
    return n;
  }

  function tool(def) {
    if (!def || typeof def.run !== 'function' || def.group === 'read') return def;
    return { ...def, run: async (args, ctx) => {
      const ac = new AbortController(), outer = ctx?.signal;
      let settle;
      const call = { ac, done: new Promise((ok) => { settle = ok; }) };
      const abort = () => ac.abort();
      if (outer?.aborted) ac.abort(); else outer?.addEventListener('abort', abort, { once: true });
      const onAbort = () => { try { env.stopBuild?.(); } catch { /* no build to end */ } };
      ac.signal.addEventListener('abort', onAbort, { once: true });
      const before = tops();
      let ok = false;
      active.add(call);
      try {
        if (ac.signal.aborted) throw new Error(STOPPED_MESSAGE);
        const r = await def.run(args, { ...ctx, signal: ac.signal });
        ok = true;
        return r;
      } finally {
        active.delete(call);
        outer?.removeEventListener?.('abort', abort);
        ac.signal.removeEventListener('abort', onAbort);
        if (ok && !ac.signal.aborted && (def.group === 'save' || def.group === 'export') && !ctx?.preview) for (const q of questions.values()) q.saved = true;
        if (ok && def.name === 'restore_point_add' && !ctx?.preview) {
          hists().forEach(([, h], k) => { for (const e of above(h.stack(), before[k]) || []) if (mine.has(e)) points.add(e); });
          for (const q of questions.values()) q.saved = true;
        }
        // an outside assistant that cancels one call, with no question open: that call's own steps only
        if (ac.signal.aborted && !questions.size && !stopping) {
          try {
            await limited(env.built?.(), env.settleMs ?? 5000);
            const list = hists().map(([, h], k) => [h, above(h.stack(), before[k]) || []]);
            if (list.every(([, es]) => es.every((e) => mine.has(e)))) takeBack(list);
          } catch { /* the call's own answer stands */ }
        }
        settle();
      }
    } };
  }

  const limited = (p, ms) => {
    let timer;
    return Promise.race([Promise.resolve(p).catch(() => {}), new Promise((ok) => { timer = setTimeout(ok, ms); })]).finally(() => clearTimeout(timer));
  };

  function start(id) { questions.set(id, { doc: String(env.docId()), tops: tops(), saved: false }); }

  async function stop(id, { cancelled = false } = {}) {
    const q = questions.get(id);
    if (!q) return null;
    if (!cancelled) { questions.delete(id); return null; }
    stopping++;
    try {
      const running = [...active];
      for (const c of running) c.ac.abort();
      try { env.stopBuild?.(); } catch { /* no build */ }
      // the running call settles first (with a limit), so its change cannot land after the roll back
      await limited(Promise.all(running.map((c) => c.done)), env.waitMs ?? 15000);
      try { env.stopBuild?.(); } catch { /* a build the settling call began */ }
      await limited(env.built?.(), env.settleMs ?? 5000);
      const saved = q.saved;
      if (String(env.docId()) !== q.doc) return { undone: 0, refused: 'file', saved };
      const list = hists().map(([, h], k) => [h, above(h.stack(), q.tops[k])]);
      if (list.some(([, es]) => es && es.some((e) => !mine.has(e)))) return { undone: 0, refused: 'person', saved };
      if (list.some(([, es]) => !es)) return { undone: 0, refused: 'history', saved };
      try {
        const undone = takeBack(list);
        if (undone) await limited(env.built?.(), env.settleMs ?? 5000);
        return { undone, saved };
      } catch { return { undone: 0, refused: 'failed', saved }; }
    } finally { stopping--; questions.delete(id); }
  }

  return { mutate, follow, tool, start, stop, get running() { return active.size; } };
}

/** The line the Ask box shows after Stop; t = PartCraft's words. null = nothing to add to "Stopped.". */
export function stopNote(res, t) {
  if (!res) return null;
  const main = res.refused ? t('ask.stop.kept.' + res.refused) : res.undone === 1 ? t('ask.stop.undone_one') : res.undone > 1 ? t('ask.stop.undone', { n: res.undone }) : res.saved ? t('ask.stop.plain') : null;
  if (!main) return null;
  return res.saved ? main + ' ' + t('ask.stop.saved') : main;
}
