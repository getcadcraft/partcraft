/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program or a script; the words a person reads are in restore-pc-ui.js. */
/**
 * assist-steps.js — 0.16 MW.1166: the steps an assistant made on the part, with the part as it was before each (DOM-free).
 *
 *   0.16 MW.1512: kept with the file (assist-record.js): up to 400 steps and 12,000,000 packed characters, older ones dropped oldest
 *   first and counted. A state is assist-pack.js snap(): large pieces kept once; a row is a difference against the state of the row
 *   after it when that is smaller, with a whole one every 25 rows.
 *
 *   createSteps({ doc(), adopt(doc, fn), maxSteps, maxBytes }) → { note(step) → Promise, list(), get(id), textOf(row), laterByHand(id),
 *                                           forget(entry), sync(doc), setMax(bytes), clear(), onChange(fn) → off, dropped, size }
 *     note({ at, who, label, tool, text, entry, doc, refs, keep, h, k, within })   entry = the undo step it made (only its identity)
 *   createTracker(steps, { part(), undoTop(), inStack(entry), skip(call) }) → { run(call, fn), wrap(commit), flush(log), forget(entry) }
 *     call = { who, tool, person, preview, log }: what the running tool call is; flush(log) keeps the steps of that call that are still
 *     on the undo stack (a preview or a taken-back change leaves no row).
 *   STEP_TOOL_DEFS: assistant_steps_list (read), assistant_step_back (edit). ctx = { prefix, steps, part(), built(), commit(label, fn), check() }
 */
import * as RP from './restore-pc.js';
import { snap, inflate, diff, patch, hashOf } from './assist-pack.js';   // 0.16 MW.1512

export const LIMITS = { maxSteps: 400, maxBytes: 12e6, whole: 25 };
export const PREFIX = 'Assistant: ';
/** This window's run: rows of another one are "from an earlier session". */
export const SESSION = Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);

/** A name is words from outside: one line, no control or direction characters, at most 40 characters. */
export const cleanName = (s) => Array.from(String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 40).join('').trim();
/** What a step did: its undo label without the "Assistant: " in front. */
export const didOf = (label) => { const s = String(label ?? ''); return s.startsWith(PREFIX) ? s.slice(PREFIX.length) : s; };

/**
 * The list lives on its document (doc.assistSteps, assist-record.js), so it goes with the file and with the file's tab. doc() = the
 * document whose list is open; adopt(doc, fn) makes a change to it that is no undo step.
 */
export function createSteps({ doc = null, adopt = (d, fn) => fn(), maxSteps = LIMITS.maxSteps, maxBytes = LIMITS.maxBytes, pack = RP.RC.packSnapshot, unpack = RP.RC.unpackSnapshot } = {}) {
  const own = {}, front = () => doc?.() || own;
  const mem = new WeakMap();     // row → { text (until packed), entry (the undo step it made) }
  const blobs = new Map();       // the large pieces seen in this window (hash → string)
  const inDoc = new WeakMap();   // document → the pieces it held when last looked: those are not written again
  const listeners = new Set();
  let chain = Promise.resolve(), seq = 0;
  const changed = () => { for (const fn of listeners) { try { fn(); } catch { /* a window that went away */ } } };
  const then = (job) => { const run = chain.then(job, job); chain = run.catch(() => {}); return run; };
  const rowsOf = (d) => d.assistSteps?.rows || [];
  const extra = (r) => { let m = mem.get(r); if (!m) { m = { text: null, entry: null }; mem.set(r, m); } return m; };
  const where = (id) => { const d = front(), rows = rowsOf(d), i = rows.findIndex((r) => r.id === String(id)); return { d, rows, i }; };

  /** The pieces the rows need and the document no longer holds, and the characters the list takes. */
  const needed = (d) => { const have = inDoc.get(d), out = new Set(); for (const r of rowsOf(d)) for (const h of r.r || []) if (!have?.has(h)) out.add(h); return out; };
  const sizeOf = (d) => { const rec = d.assistSteps; if (!rec) return 0; let n = rec.rows.reduce((m, r) => m + (r.z ? r.z.length : extra(r).text?.length || 0), 0); for (const h of needed(d)) n += rec.blobs?.[h]?.length || 0; return n; };
  function trim(d) {
    const rec = d.assistSteps; if (!rec) return 0;
    const n = rec.rows.length;
    while (rec.rows.length > maxSteps) { rec.rows.shift(); rec.dropped++; }
    while (rec.rows.length && sizeOf(d) > maxBytes) { rec.rows.shift(); rec.dropped++; }
    return n - rec.rows.length;
  }
  /** The record's own pieces are what the rows need and the document does not hold. */
  async function keepPieces(d) {
    const rec = d.assistSteps; if (!rec) return;
    const want = needed(d), out = {};
    for (const h of want) { const z = rec.blobs?.[h] || (blobs.has(h) ? await pack(blobs.get(h)) : null); if (z) out[h] = z; }
    adopt(d, () => { if (Object.keys(out).length) rec.blobs = out; else delete rec.blobs; });
  }
  /** Row i's state before (the text of assist-pack.snap). */
  async function stripped(rows, i) {
    const full = async (r) => extra(r).text ?? await unpack(r.z);
    let j = i; while (rows[j]?.d && j < rows.length - 1) j++;
    let text = await full(rows[j]);
    for (let k = j - 1; k >= i; k--) text = patch(text, await unpack(rows[k].z));
    return text;
  }
  /** Take one row out; the row before it may be a difference against it, so it is made whole first. */
  async function drop(d, row) {
    const rows = rowsOf(d), i = rows.indexOf(row);
    if (i < 0) return;
    if (i > 0 && rows[i - 1].d) { const prev = rows[i - 1], text = await stripped(rows, i - 1); prev.z = await pack(text); delete prev.d; }
    const at = rowsOf(d).indexOf(row);
    if (at >= 0) adopt(d, () => { d.assistSteps.rows.splice(at, 1); if (!d.assistSteps.rows.length && !d.assistSteps.dropped) delete d.assistSteps; });
  }
  const view = (r) => ({ id: r.id, at: r.at, who: r.who, did: r.did, tool: r.tool, earlier: r.s !== SESSION, ...(r.k ? { k: r.k } : {}), ...(r.in ? { in: r.in } : {}) });

  return {
    /** Add one step. The text is packed after this returns, so the call that made the step does not wait. */
    note({ at = Date.now(), who = '', label, tool = '', text, entry = null, doc: of = null, refs = null, keep = null, h = '', k = '', within = '' }) {
      const d = of || front(), had = rowsOf(d);
      const row = { id: 's' + Date.now().toString(36) + (++seq).toString(36) + Math.floor(Math.random() * 1296).toString(36), at, who: cleanName(who), did: didOf(label), tool, s: SESSION, n: had.length ? had.at(-1).n + 1 : 1, b: hashOf(text), h, z: null };
      if (refs?.size) { row.r = [...refs.keys()]; for (const [key, v] of refs) blobs.set(key, v); }
      if (keep) inDoc.set(d, new Set(keep.keys()));
      if (k) row.k = k;
      if (within) row.in = String(within).slice(0, 80);
      mem.set(row, { text, entry });
      adopt(d, () => { d.assistSteps ||= { v: 1, dropped: 0, rows: [] }; d.assistSteps.rows.push(row); });
      changed();
      return then(async () => {
        try {
          const z = await pack(text);
          const rows = rowsOf(d), i = rows.indexOf(row);
          if (i >= 0) {
            row.z = z;
            const prev = rows[i - 1];
            if (prev && prev.z && !prev.d && prev.n % LIMITS.whole !== 0) {
              const was = extra(prev).text ?? await unpack(prev.z), dd = diff(text, was);
              if (dd) { const small = await pack(dd); if (small.length < prev.z.length) { prev.z = small; prev.d = 1; } }
              extra(prev).text = null;
            }
            extra(row).text = null;
          }
          await keepPieces(d);
          if (trim(d)) await keepPieces(d);
          adopt(d, () => {});
          changed();
        } catch { /* kept unpacked: still usable */ }
      });
    },
    list: (of = null) => rowsOf(of || front()).map(view).reverse(),
    get(id) { const { rows, i } = where(id); return i < 0 ? null : rows[i]; },
    /** The part (or assembly) before the step, as saved text. */
    async textOf(row) {
      await chain;
      const d = front(), rows = rowsOf(d), i = rows.indexOf(row);
      if (i < 0) throw new Error('That step is no longer kept.');
      const text = await stripped(rows, i);
      const have = new Map();
      if (row.r?.some((h) => !blobs.has(h))) { for (const [h, v] of snap(d).refs) have.set(h, v); for (const h of row.r) if (!blobs.has(h) && !have.has(h) && d.assistSteps.blobs?.[h]) have.set(h, await unpack(d.assistSteps.blobs[h])); }
      const whole = inflate(text, (h) => blobs.get(h) ?? have.get(h));
      JSON.parse(whole);
      return whole;
    },
    /** How often the file was changed by hand since this step: between it and the steps after it, and since the last one. */
    laterByHand(id, of = null) {
      const { d, rows, i } = where(id);
      if (i < 0) return 0;
      let n = 0;
      for (let j = i + 1; j < rows.length; j++) if (rows[j - 1].h && rows[j].b !== rows[j - 1].h) n++;
      const last = rows.at(-1).h;
      if (last && hashOf(snap(of || d).text) !== last) n++;
      return n;
    },
    /** An undo step was folded into an older one (a script run is one step): its row goes, the older one keeps the state before the run. */
    forget(entry) { const d = front(); for (const r of rowsOf(d).filter((x) => extra(x).entry === entry)) then(() => drop(d, r)).then(changed); },
    /** A step's name changed (the folded run reads as the script). */
    rename(entry, label) { for (const r of rowsOf(front())) if (extra(r).entry === entry) r.did = didOf(label); changed(); },
    /** Before the document is written: the pieces it no longer holds go into its record. */
    sync(d = front()) {
      if (!d.assistSteps) return chain;
      return then(async () => { inDoc.set(d, new Set(snap(d).refs.keys())); await keepPieces(d); if (trim(d)) { await keepPieces(d); changed(); } });
    },
    setMax(bytes) { maxBytes = bytes; const d = front(); if (!d.assistSteps) return chain; return then(async () => { await keepPieces(d); if (trim(d)) await keepPieces(d); adopt(d, () => {}); changed(); }); },
    settled: () => chain,
    clear() { const d = front(); adopt(d, () => { delete d.assistSteps; }); changed(); },
    refresh: changed,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    get dropped() { return front().assistSteps?.dropped || 0; },
    get size() { return sizeOf(front()); },
    get maxBytes() { return maxBytes; },
  };
}

/**
 * asm = { doc(), stack() } (0.16 MW.1502): the open assembly and its undo stack. Every step a changing call leaves there, whatever
 * route made it, is told to onKept with asm: the assembly (for the conversation only: no saved state, no row in the list).
 */
export function createTracker(steps, { part, undoTop, inStack, skip = () => false, asm = null, kind = () => '', within = () => '' }) {
  const active = [];
  let pending = [];
  let asmPending = [];
  let befores = new WeakMap();   // 0.16 MW.1512: assembly undo step → the assembly before it
  let kept = null;   // 0.16 MW.1447: told of each step that is kept (the conversation puts it under its turn)
  const whole = (s) => { try { return inflate(s.text, (h) => s.refs.get(h)); } catch { return ''; } };
  const tell = (row, full) => { try { kept?.(Object.defineProperty(row, 'text', { get: full, enumerable: true, configurable: true })); } catch { /* never breaks a step */ } };
  const acts = (c) => !!c && !c.person && !c.preview;
  return {
    async run(call, fn) {
      active.push(call);
      const doc = asm && call.edit && acts(call) ? asm.doc() : null;
      const had = doc ? new Set(asm.stack()) : null, at = Date.now();
      try { return await fn(); } finally {
        const i = active.lastIndexOf(call); if (i >= 0) active.splice(i, 1);
        if (doc && asm.doc() === doc) {
          for (const entry of asm.stack()) if (!had.has(entry) && !asmPending.some((p) => p.entry === entry)) asmPending.push({ entry, doc, at, who: call.who, tool: call.tool, log: call.log });
        }
      }
    },
    wrap(commit) {
      return (label, fn) => {
        const call = active[active.length - 1];
        // not the assistant's: a person's own script, a preview, or a call that does not change the shape
        if (!acts(call) || skip(call)) return commit(label, fn);
        const doc = part(), before = snap(doc), top = undoTop(), at = Date.now(), k = kind(), inName = within();
        const r = commit(label, fn);
        const entry = undoTop();
        if (entry && entry !== top) pending.push({ entry, label, doc, before, at, k, inName, who: call.who, tool: call.tool, log: call.log });
        return r;
      };
    },
    /** A call is over: keep its steps that are still there. Returns promises of the packing. */
    flush(log) {
      const mine = pending.filter((p) => p.log === log);
      pending = pending.filter((p) => p.log !== log);
      // a step made by the window's own command tools (ui_run, ui_press, ui_type) is claimed when that call is over
      const claims = (p) => p.log === log || (p.log === null && /^ui_/.test(log?.tool || ''));
      const inAsm = asmPending.filter(claims);
      asmPending = asmPending.filter((p) => !claims(p));
      const done = [];
      const live = mine.filter((p) => inStack(p.entry));
      let after = null;
      for (let i = 0; i < live.length; i++) {
        const p = live[i], next = live[i + 1];
        const then = next && next.doc === p.doc ? next.before : (after = snap(p.doc));
        const label = p.entry.label ?? p.label;
        done.push(steps.note({ at: p.at, who: p.who, label, tool: p.tool, text: p.before.text, refs: p.before.refs, keep: then.refs, h: hashOf(then.text), entry: p.entry, doc: p.doc, k: p.k, within: p.inName }));
        tell({ at: p.at, who: p.who, did: didOf(label), tool: p.tool, id: steps.list(p.doc)[0]?.id }, () => whole(p.before));
      }
      // an assembly call is one row, with the assembly as it was before its first step
      const there = inAsm.filter((p) => p.doc === asm.doc() && asm.stack().includes(p.entry));   // else taken back, or another assembly now
      const first = there.find((p) => befores.has(p.entry));
      let id;
      if (first) {
        const before = befores.get(first.entry), now = snap(first.doc), label = there.at(-1).entry.label ?? first.entry.label;
        if (now.text !== before.text) {
          done.push(steps.note({ at: first.at, who: first.who || cleanName(log?.client), label, tool: first.tool || log?.tool, text: before.text, refs: before.refs, keep: now.refs, h: hashOf(now.text), entry: there.at(-1).entry, doc: first.doc, k: 'a' }));
          id = steps.list(first.doc)[0]?.id;
        }
      }
      for (const p of there) tell({ at: p.at, who: p.who || cleanName(log?.client), did: didOf(p.entry.label), tool: p.tool || log?.tool, asm: p.doc, ...(p === first ? { id } : {}) }, () => undefined);
      return done;
    },
    /** An assembly undo step was just opened (before anything changed): note the assembly, and the step when no wrapped tool is on it. */
    asmPushed(acting) {
      if (!asm) return;
      const call = active[active.length - 1];
      if (call ? !acts(call) : !acting) return;
      const doc = asm.doc(), entry = asm.stack().at(-1);
      if (!doc || !entry) return;
      try { befores.set(entry, snap(doc)); } catch { /* a state that cannot be written: the step is told, not listed */ }
      if (!call && !asmPending.some((p) => p.entry === entry)) asmPending.push({ entry, doc, at: Date.now(), who: '', tool: '', log: null });
    },
    /** A script run's assembly steps became one (entry): it keeps the state before the first of them. */
    asmSquashed(old, entry) {
      if (!entry) return;
      const b = old.map((e) => befores.get(e)).find(Boolean);
      if (b) befores.set(entry, b);
      const i = asmPending.findIndex((p) => old.includes(p.entry));
      if (i < 0) return;
      const first = asmPending[i];
      asmPending = asmPending.filter((p) => !old.includes(p.entry));
      asmPending.push({ ...first, entry });
    },
    forget(entry) { pending = pending.filter((p) => p.entry !== entry); steps.forget(entry); },
    rename(entry, label) { steps.rename(entry, label); },
    onKept(fn) { kept = fn; },
    clear() { pending = []; asmPending = []; befores = new WeakMap(); steps.clear(); },
  };
}

// ---- the tools
const bad = (m) => { throw new Error(m); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const row = (r) => ({ id: r.id, at: new Date(r.at).toISOString(), assistant: r.who, did: r.did, tool: r.tool, ...(r.earlier ? { from: 'an earlier session' } : {}), ...(r.in ? { in_assembly: r.in } : {}), ...(r.k === 'a' ? { of: 'assembly' } : r.k === 'd' ? { of: 'drawing' } : {}) });

export const STEP_TOOL_DEFS = [
  { name: 'assistant_steps_list', group: 'read', untrusted: true, title: 'List the steps of the assistant',
    description: 'The steps assistants made on the open part or assembly, newest first: id, time, the assistant, what it did. Only calls that made an undo step are listed. They are kept in the file.',
    inputSchema: obj({}),
    exec: async (ctx) => ({ count: ctx.steps.list().length, max: LIMITS.maxSteps, dropped: ctx.steps.dropped, note: ctx.steps.dropped ? ctx.steps.dropped + ' older steps are no longer kept' : undefined, steps: ctx.steps.list().map(row) }) },
  { name: 'assistant_step_back', group: 'edit', untrusted: true, rollbackPreview: true, title: 'Go back to before a step of the assistant',
    description: 'Put the part (or the assembly) back as it was before one of the steps from assistant_steps_list, in one undo step ("Back to before: <what it did>"). Later changes, the person\'s own included, are taken away with it (Undo brings them back). Give the step\'s id.',
    inputSchema: obj({ id: { type: 'string', minLength: 1, maxLength: 80, description: 'The step\'s id from assistant_steps_list.' } }, ['id']),
    exec: async (ctx, a) => {
      ctx.check?.();
      await ctx.built();
      const s = ctx.steps.get(a.id);
      if (!s) bad('There is no step "' + String(a.id).slice(0, 80) + '" any more. assistant_steps_list shows the ids.');
      let text; try { text = await ctx.steps.textOf(s); } catch { bad('The state before that step cannot be read.'); }
      const label = ctx.prefix + 'Back to before: ' + s.did;
      if (ctx.apply) await ctx.apply(label, text); else await ctx.commit(label, () => { RP.putBack(ctx.part(), text); });
      await ctx.built();
      return { back_to_before: row(s), undo: label };
    } },
];
