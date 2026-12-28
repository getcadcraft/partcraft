/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — DOM-free: a clock and a number, no words for a person. */
/**
 * work-time.js — MW.1760: the time worked on a part or an assembly. DOM-free.
 *
 * The running time is kept here, beside the document, never on it (a change to the document would make it "changed", an undo step and an
 * autosave). The document holds only the total its file holds, `workedSeconds`; a save writes that plus the time since (stamped), and
 * the new total is taken onto the document only after the save succeeded (commit).
 *
 *   createWorkClock({ now() → ms, doc() → the shown document or null, on() → the setting, visible() → the window is seen })
 *     .activity()          pointer or key input
 *     .tick()              call about once a second
 *     .visitMs(doc)        time counted on this document since the page was opened
 *     .totalMs(doc)        what the file holds plus what has not been saved yet
 *     .take(doc)           → snapshot { seconds, ms } for one save, or null (setting off)
 *     .stamped(doc, snap)  → the object to write (the document itself when there is no snapshot)
 *     .commit(doc, snap)   the save succeeded
 *     .clear(doc)          the total starts again from zero
 *     .move(from, to)      the same document is now another object
 */
export const IDLE_MS = 120000;
export const WORKED_MAX = 360000000;   // 100 000 hours, in seconds
const STEP_MAX = 5000;   // a slept or throttled machine never adds more than this for one tick

export const cleanWorked = (v) => (Number.isInteger(v) && v >= 1 && v <= WORKED_MAX ? v : 0);

export function createWorkClock({ now, doc, on, visible }) {
  const times = new WeakMap();   // document → { visit, pending } in ms
  const of = (d) => { let x = times.get(d); if (!x) times.set(d, x = { visit: 0, pending: 0 }); return x; };
  let lastInput = -Infinity, lastTick = null;
  const totalMs = (d) => cleanWorked(d?.workedSeconds) * 1000 + (times.get(d)?.pending || 0);
  return {
    activity() { lastInput = now(); },
    tick() {
      const at = now(), from = lastTick;
      lastTick = at;
      if (from === null || !on() || !visible()) return 0;
      const d = doc();
      const add = Math.min(STEP_MAX, Math.max(0, Math.min(at, lastInput + IDLE_MS) - from));
      if (!d || !add) return 0;
      const x = of(d);
      x.visit += add; x.pending += add;
      return add;
    },
    visitMs: (d) => times.get(d)?.visit || 0,
    totalMs,
    take(d) {
      if (!on() || !d) return null;
      const base = cleanWorked(d.workedSeconds), whole = Math.floor((times.get(d)?.pending || 0) / 1000);
      return { seconds: Math.min(WORKED_MAX, base + whole), ms: whole * 1000 };
    },
    stamped: (d, snap) => (snap && snap.seconds ? { ...d, workedSeconds: snap.seconds } : d),
    commit(d, snap) {
      if (!snap) return;
      if (snap.seconds) d.workedSeconds = snap.seconds;
      const x = times.get(d);
      if (x) x.pending = Math.max(0, x.pending - snap.ms);
    },
    clear(d) {
      delete d.workedSeconds;
      const x = times.get(d);
      if (x) x.pending = 0;
    },
    move(from, to) {
      if (!from || !to || from === to) return;
      const x = times.get(from);
      if (x) { times.set(to, x); times.delete(from); }
    },
  };
}

/** Whole minutes of a span → { h, m }. */
export function hoursMinutes(ms) {
  const min = Math.floor(Math.max(0, ms) / 60000);
  return { h: Math.floor(min / 60), m: min % 60 };
}
