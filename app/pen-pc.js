/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pen-pc.js — what PartCraft does differently with a pen (0.16 MW.1664). DOM-free, import-free; the caller gives the time.
 *
 *   PEN_DEFAULTS                the four settings; penTurn '' = not chosen: the device decides (penNoTurn)
 *   cleanPen(v, base)           the pen settings of a stored object, anything missing or wrong taken from base
 *   penNoTurn(prefs, touches)   true when a pen press must not turn the view (touches = navigator.maxTouchPoints)
 *   isPen(e)
 *   holdStill({ ms, slop })     → { down(s), move(s), up(), second(), cancel(), check(t), progress(t), active() }
 *                                 check(t) is true exactly once, when the pen has stayed within slop px for ms
 *   shake(o)                    → { push(s), reset() }   push is true once when the last samples are a quick back and forth
 *   shakeAllows(setting, pointerType)
 *   boxFaces(...)               the faces wholly inside a box dragged on screen
 * Samples are { x, y, t } (CSS px, ms).
 */
export const PEN_TURN = ['', 'never', 'as-mouse'];
export const PEN_SHAKE = ['off', 'pen', 'both'];
export const HOLD_MIN = 400, HOLD_MAX = 1500, HOLD_SLOP = 8;
export const PEN_DEFAULTS = Object.freeze({ penTurn: '', penHold: false, penHoldMs: 600, penShake: 'pen' });

export function cleanPen(v, base = PEN_DEFAULTS) {
  const o = v && typeof v === 'object' ? v : {};
  const ms = typeof o.penHoldMs === 'number' && Number.isFinite(o.penHoldMs) ? Math.round(Math.min(HOLD_MAX, Math.max(HOLD_MIN, o.penHoldMs))) : base.penHoldMs;
  return {
    penTurn: PEN_TURN.includes(o.penTurn) ? o.penTurn : base.penTurn,
    penHold: typeof o.penHold === 'boolean' ? o.penHold : base.penHold,
    penHoldMs: ms,
    penShake: PEN_SHAKE.includes(o.penShake) ? o.penShake : base.penShake,
  };
}

export const isPen = (e) => !!e && e.pointerType === 'pen';

export function penNoTurn(prefs, touches = 0) {
  if (prefs?.penTurn === 'never') return true;
  if (prefs?.penTurn === 'as-mouse') return false;
  return touches > 0;   // fingers can turn the view
}

export function holdStill({ ms = 600, slop = HOLD_SLOP } = {}) {
  let at = null;   // the press being watched
  const end = () => { at = null; };
  return {
    down(s) { at = { x: s.x, y: s.y, t: s.t }; },
    move(s) { if (at && Math.hypot(s.x - at.x, s.y - at.y) > slop) end(); },
    up: end,
    second: end,   // another pointer came down
    cancel: end,
    check(t) { if (!at || t - at.t < ms) return false; end(); return true; },
    progress(t) { return at ? Math.min(1, Math.max(0, (t - at.t) / ms)) : 0; },
    active: () => !!at,
  };
}

export const shakeAllows = (setting, pointerType) => (pointerType === 'pen' ? setting === 'pen' || setting === 'both' : pointerType === 'mouse' && setting === 'both');

/** The quick back and forth: `reversals` or more turns along the main axis of the last `window` ms, each stroke minTravel to
 *  maxTravel px, ending near where it began (net under half the path). After it fires: `rest` ms and a still stretch first. */
export function shake({ window = 450, reversals = 3, minTravel = 6, maxTravel = 60, rest = 600, calm = 120 } = {}) {
  let pts = [], fired = -Infinity, settled = true, still = null;
  const reset = () => { pts = []; };

  function isShake() {
    const n = pts.length;
    if (n < 5) return false;
    let mx = 0, my = 0;
    for (const p of pts) { mx += p.x; my += p.y; }
    mx /= n; my /= n;
    let xx = 0, yy = 0, xy = 0;
    for (const p of pts) { const dx = p.x - mx, dy = p.y - my; xx += dx * dx; yy += dy * dy; xy += dx * dy; }
    const a = 0.5 * Math.atan2(2 * xy, xx - yy), ux = Math.cos(a), uy = Math.sin(a);
    // a zigzag is a line gone over: a circle or a loop spreads across the axis as much as along it
    const along = xx * ux * ux + 2 * xy * ux * uy + yy * uy * uy, across = xx + yy - along;
    if (across > along * 0.25) return false;
    const s = pts.map((p) => (p.x - mx) * ux + (p.y - my) * uy);
    // strokes between turning points, with 2 px of give so that jitter is not a turn
    const GIVE = Math.max(2, minTravel / 2);
    const turns = [0];
    let dir = 0, ext = 0;
    for (let i = 1; i < n; i++) {
      if (!dir) { if (Math.abs(s[i] - s[0]) >= GIVE) { dir = Math.sign(s[i] - s[0]); ext = i; } continue; }
      if ((s[i] - s[ext]) * dir >= 0) ext = i;
      else if ((s[ext] - s[i]) * dir >= GIVE) { turns.push(ext); dir = -dir; ext = i; }
    }
    turns.push(ext);
    const strokes = [];
    for (let i = 1; i < turns.length; i++) strokes.push(Math.abs(s[turns[i]] - s[turns[i - 1]]));
    // the latest run of strokes of the right size
    let k = strokes.length;
    while (k > 0 && strokes[k - 1] >= minTravel && strokes[k - 1] <= maxTravel) k--;
    if (strokes.length - k < reversals + 1) return false;
    let path = 0;
    const from = turns[k];
    for (let i = from + 1; i < n; i++) path += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    const net = Math.hypot(pts[n - 1].x - pts[from].x, pts[n - 1].y - pts[from].y);
    return net < path / 2;
  }

  return {
    reset,
    push(p) {
      const last = pts[pts.length - 1];
      // the calm stretch: a gap with no samples, or a while within a few px
      if (!settled) {
        if (last && p.t - last.t >= calm) settled = true;
        else if (!still || Math.hypot(p.x - still.x, p.y - still.y) > minTravel) still = { x: p.x, y: p.y, t: p.t };
        else if (p.t - still.t >= calm) settled = true;
        if (settled) pts = [];
      }
      pts.push({ x: p.x, y: p.y, t: p.t });
      while (pts.length && p.t - pts[0].t > window) pts.shift();
      if (!settled || p.t - fired < rest || !isShake()) return false;
      fired = p.t; settled = false; still = null; pts = [{ x: p.x, y: p.y, t: p.t }];
      return true;
    },
  };
}

const inside = (p, r) => p[0] >= r.x0 && p[0] <= r.x1 && p[1] >= r.y0 && p[1] <= r.y1;

/** The faces wholly inside the box that face the viewer somewhere. project(x, y, z) → [screenX, screenY]; screen y runs down, so a
 *  triangle turned towards the viewer (counter-clockwise in the model) has a negative cross product on screen. */
export function boxFaces(positions, indices, triFace, project, rect, skip = null) {
  const state = new Map();   // face → { in, front }
  const seen = new Map();
  const at = (i) => { let p = seen.get(i); if (!p) { p = project(positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]); seen.set(i, p); } return p; };
  for (let t = 0; t < triFace.length; t++) {
    const f = triFace[t];
    if (f === undefined || f < 0 || skip?.has(f)) continue;
    let s = state.get(f);
    if (!s) state.set(f, (s = { in: true, front: false }));
    if (!s.in) continue;
    const a = at(indices[3 * t]), b = at(indices[3 * t + 1]), c = at(indices[3 * t + 2]);
    if (!inside(a, rect) || !inside(b, rect) || !inside(c, rect)) { s.in = false; continue; }
    if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < -1e-9) s.front = true;
  }
  return [...state].filter(([, s]) => s.in && s.front).map(([f]) => f);
}
