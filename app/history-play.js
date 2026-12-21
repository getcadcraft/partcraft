/* SPDX-License-Identifier: Apache-2.0 */
/**
 * history-play.js — Play the history step by step (0.16 ORS4.35; DOM-free, no imports).
 *
 * Plays a part's history from nothing built up to everything built, one step at a time, by moving the rollback bar. The app gives
 * the part, a way to move the bar and to say what happened; this file keeps the time and the rules.
 *
 *   createPlayer({ part(), setBar(n), delay (ms, default 700), setTimer, clearTimer, onState(state) }) → player
 *   player.toggle()   Play, or Stop when it is playing
 *   player.start()    begin: from the step the bar is at when the bar is somewhere inside the history (not at the end), else from nothing built
 *   player.stop()     stop where it is (the bar stays at that step; drag it, or Play again to carry on)
 *   player.playing()  true while it plays
 *   state: { playing, at, total, done, stopped } at every change; `at` is the number of steps built now
 *
 * The end of the history puts the bar back to "everything built" (rollback null), as it is for a part nobody rolled back.
 * Playing an empty history says so and does nothing.
 */
export const DELAY_MS = 700;

/** Steps built now: the rollback bar's place, or all of them. */
export const builtNow = (part) => {
  const n = part?.features?.length || 0;
  return part && part.rollback !== null && part.rollback !== undefined ? Math.max(0, Math.min(part.rollback, n)) : n;
};

export function createPlayer({ part, setBar, delay = DELAY_MS, setTimer = (f, ms) => setTimeout(f, ms), clearTimer = (h) => clearTimeout(h), onState = () => {} }) {
  let timer = null, on = false;
  const total = () => part()?.features?.length || 0;
  const say = (extra = {}) => onState({ playing: on, at: builtNow(part()), total: total(), done: false, stopped: false, ...extra });
  function tick() {
    timer = null;
    if (!on) return;
    const n = total(), at = builtNow(part());
    if (at >= n) { finish(); return; }
    setBar(at + 1);   // one more step built (the app sets null when that is the last one)
    if (builtNow(part()) >= n) { finish(); return; }
    say();
    timer = setTimer(tick, delay);
  }
  function finish() {
    on = false;
    if (timer !== null) { clearTimer(timer); timer = null; }
    if (builtNow(part()) < total() || part()?.rollback !== null) setBar(total());   // everything built
    say({ done: true });
  }
  return {
    playing: () => on,
    start() {
      const n = total();
      if (!n) { say({ empty: true }); return false; }
      if (on) return true;
      on = true;
      const at = builtNow(part());
      if (at >= n) setBar(0);   // from the end: back to nothing built, then forward
      say();
      timer = setTimer(tick, delay);
      return true;
    },
    stop() {
      if (!on) return false;
      on = false;
      if (timer !== null) { clearTimer(timer); timer = null; }
      say({ stopped: true });
      return true;
    },
    toggle() { return on ? (this.stop(), false) : this.start(); },
  };
}
