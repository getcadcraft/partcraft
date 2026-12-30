/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-turn.js — how PartCraft's 3D view turns (0.14 MW.185): the stored choices, the turning maths and the sets of mouse
 * buttons. DOM-free, import-free; view3d.js applies it, partcraft.js stores it (localStorage "partcraft.settings").
 *
 *   cleanView(v, base)     the view choices of a stored object, anything missing or wrong taken from base (VIEW_DEFAULTS)
 *   mouseMap(prefs, profileOrbit3d, orbitButton)
 *                          → { orbit3d { left, middle, right }, chords { 'middle+right': action … }, middleClick, shiftPan }
 *                          the same shape as the mouse profile's orbit3d (input-mouse.js), with chords and clicks added
 *   chordAction(map, buttons)   the action for the buttons held (PointerEvent.buttons)
 *   describe(map)          { turn: [parts], pan: [parts], zoom: [parts], middleClick } — the words are the app's
 *   dragTurn(prev, next, size, speed)   free turning: one pointer step → a rotation vector in screen axes (x right,
 *                          y up, z towards the viewer; the length is the angle in radians, applied to the model)
 *   qFromVector, qMul, qRotate, qSnap   quaternions [x, y, z, w]
 *   holdShift(P, c0, c1)   0.14 MW.467 (turn about the selection): the camera moved from c0 to c1 = {pos, right, up} turning about its
 *                          own target; the world vector to move it by so that the point P stays where it was on screen
 *   levelKey(ev)           0.16 MW.1249: the keys of LEVEL_KEY are down (free turning: the view stays level while they are)
 *   snapAngle(a, stepDeg)  a (radians) to the nearest multiple of the step; step 0 = as it is
 */

export const SETS = ['partcraft', 'right', 'middle', 'both', 'click', 'own', 'touchpad'];   // MW.1778: 'touchpad'
export const ACTIONS = ['orbit', 'pan', 'zoom', 'none'];
export const STEPS = [0, 5, 10, 15, 30, 45, 90];
export const ROLL_STEPS = [5, 10, 15, 30, 45, 90];   // MW.664: Alt+Left / Alt+Right
export const SPEED_MIN = 0.25, SPEED_MAX = 4;

/** 0.16 MW.1249: held while turning freely, the view stays level. Shift + Alt: no set of mouse buttons uses Alt. */
export const LEVEL_KEY = Object.freeze({ shift: true, alt: true });
export const levelKey = (ev) => !!ev && !!ev.shiftKey === LEVEL_KEY.shift && !!ev.altKey === LEVEL_KEY.alt && !ev.ctrlKey && !ev.metaKey;

export const VIEW_DEFAULTS = Object.freeze({
  turnStyle: 'upright', turnSpeed: 1, panSpeed: 1, zoomSpeed: 1,
  mouseSet: 'partcraft', ownButtons: Object.freeze({ left: 'orbit', middle: 'pan', right: 'pan' }),
  touchTwo: 'pan', turnStep: 15, rollStep: 15, aboutSel: false, fineStep: 1,
  autoPad: false,   // MW.1778: use the Touchpad set while a touchpad is in use (mouseSet itself is never changed)
});

export function cleanView(v, base = VIEW_DEFAULTS) {
  const o = v && typeof v === 'object' ? v : {};
  const speed = (x, d) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(SPEED_MAX, Math.max(SPEED_MIN, x)) : d);
  const own = o.ownButtons && typeof o.ownButtons === 'object' ? o.ownButtons : {};
  const act = (k) => (ACTIONS.includes(own[k]) ? own[k] : base.ownButtons[k]);
  return {
    turnStyle: o.turnStyle === 'free' || o.turnStyle === 'upright' ? o.turnStyle : base.turnStyle,
    turnSpeed: speed(o.turnSpeed, base.turnSpeed),
    panSpeed: speed(o.panSpeed, base.panSpeed),
    zoomSpeed: speed(o.zoomSpeed, base.zoomSpeed),
    mouseSet: SETS.includes(o.mouseSet) ? o.mouseSet : base.mouseSet,
    ownButtons: { left: act('left'), middle: act('middle'), right: act('right') },
    touchTwo: o.touchTwo === 'turn' || o.touchTwo === 'pan' ? o.touchTwo : base.touchTwo,
    turnStep: STEPS.includes(o.turnStep) ? o.turnStep : base.turnStep,
    rollStep: ROLL_STEPS.includes(o.rollStep) ? o.rollStep : base.rollStep,
    aboutSel: typeof o.aboutSel === 'boolean' ? o.aboutSel : base.aboutSel,   // 0.14 MW.467: turn about the middle of the selection
    fineStep: typeof o.fineStep === 'number' && o.fineStep >= 0.1 && o.fineStep <= 5 ? o.fineStep : base.fineStep,   // MW.1692: the Alt + Shift + arrow turn
    autoPad: typeof o.autoPad === 'boolean' ? o.autoPad : base.autoPad,
  };
}

// the ready sets: every set but 'partcraft' (today's: the style's buttons, else the Left / Middle choice), 'own' and
// 'touchpad' (MW.1778: the buttons of the PartCraft set; two-finger scroll turns, Shift + scroll pans, pinch zooms: map.pad)
const READY = {
  right: { orbit3d: { left: 'none', middle: 'pan', right: 'orbit' } },
  middle: { orbit3d: { left: 'none', middle: 'orbit', right: 'pan' }, shiftPan: 'middle' },
  both: { orbit3d: { left: 'none', middle: 'pan', right: 'pan' }, chords: { 'middle+right': 'orbit', 'left+middle': 'pan' } },
  click: { orbit3d: { left: 'none', middle: 'pan', right: 'orbit' }, middleClick: 'center' },
};

export function mouseMap(prefs, profileOrbit3d = null, orbitButton = 'left') {
  const set = SETS.includes(prefs?.mouseSet) ? prefs.mouseSet : 'partcraft';
  let m;
  if (set === 'own') m = { orbit3d: prefs.ownButtons };
  else if (READY[set]) m = READY[set];
  else if (profileOrbit3d) m = { orbit3d: profileOrbit3d };
  else if (orbitButton === 'middle') m = { orbit3d: { left: 'none', middle: 'orbit', right: 'pan' }, shiftPan: 'middle' };
  else m = { orbit3d: { left: 'orbit', middle: 'pan', right: 'pan' } };
  const o = m.orbit3d || {};
  return {
    orbit3d: { left: o.left || 'none', middle: o.middle || 'none', right: o.right || 'none' },
    chords: { ...(m.chords || {}) },
    middleClick: m.middleClick || 'none',
    shiftPan: m.shiftPan || null,
    pad: set === 'touchpad',
  };
}

const BITS = [['left', 1], ['middle', 4], ['right', 2]];   // PointerEvent.buttons
/** The action for the buttons held: a chord of the set, else the single button's; several without a chord → the first. */
export function chordAction(map, buttons) {
  const held = BITS.filter(([, bit]) => buttons & bit).map(([n]) => n);
  if (!held.length) return 'none';
  if (held.length > 1) {
    const hit = map.chords[held.join('+')];
    if (hit) return hit;
  }
  return map.orbit3d[held[0]] || 'none';
}

export function describe(map) {
  const out = { turn: [], pan: [], zoom: ['wheel'], middleClick: map.middleClick };
  const key = { orbit: 'turn', pan: 'pan', zoom: 'zoom' };
  for (const b of ['left', 'middle', 'right']) { const k = key[map.orbit3d[b]]; if (k) out[k].push(b); }
  if (map.shiftPan) out.pan.push('shift+' + map.shiftPan);
  if (map.pad) { out.turn.push('swipe'); out.pan.push('shift+swipe'); out.zoom = ['pinch']; }
  for (const [c, a] of Object.entries(map.chords)) if (key[a]) out[key[a]].push(c);
  return out;
}

// ---------------------------------------------------------------- touchpad or mouse in use (MW.1778)
/** PAD_COUNT touchpad-like wheel events within PAD_WITHIN ms switch to the Touchpad set; a large step that comes within
 *  SWIPE_GAP ms of touchpad movement is that swipe speeding up, not a mouse wheel. */
export const PAD_COUNT = 3, PAD_WITHIN = 2000, SWIPE_GAP = 150, MOUSE_STEP = 50;
export const padStart = () => ({ on: false, want: false, times: [], padAt: -Infinity });
/** A wheel event that is clearly a mouse wheel: lines or pages, or one large whole step straight up or down. */
export function mouseWheelLike(e) {
  if (e.deltaMode !== 0) return true;
  return e.deltaX === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= MOUSE_STEP;
}
/**
 * The switch rule. ev is { type: 'wheel', t (ms), down (a button or finger is down), pad (the scrolling detection takes it
 * for a touchpad), deltaX, deltaY, deltaMode } | { type: 'middle', t, down (another button is down) } | { type: 'up', t, down }.
 * → the next state, plus mouse: true when the event was a mouse's. state.on = use the Touchpad set; it changes only while
 * nothing is down (what was seen during a drag takes effect when the button is up).
 */
export function padStep(state, ev) {
  let { want, times, padAt } = state, mouse = false;
  if (ev.type === 'middle') mouse = true;
  else if (ev.type === 'wheel' && (ev.deltaX || ev.deltaY)) {
    if (mouseWheelLike(ev)) {
      if (ev.deltaMode === 0 && ev.t - padAt < SWIPE_GAP) padAt = ev.t;
      else mouse = true;
    } else if (ev.pad) {
      padAt = ev.t;
      times = [...times.filter((x) => ev.t - x <= PAD_WITHIN), ev.t].slice(-PAD_COUNT);
      if (times.length >= PAD_COUNT) want = true;
    }
  }
  if (mouse) { want = false; times = []; padAt = -Infinity; }
  return { on: ev.down ? state.on : want, want, times, padAt, mouse };
}

// ---------------------------------------------------------------- turning maths (64-bit)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The rim of the virtual ball, as fractions of half the view's smaller side: turning inside the first, rolling outside the second. */
export const RIM_FROM = 0.65, RIM_TO = 0.85;

export function dragTurn(prev, next, size, speed = 1) {
  const R = Math.max(1, Math.min(size.w, size.h) / 2), h = Math.max(1, size.h);
  const a = [prev[0] - size.w / 2, size.h / 2 - prev[1]], b = [next[0] - size.w / 2, size.h / 2 - next[1]];
  let dx = b[0] - a[0], dy = b[1] - a[1], roll = 0;
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, r = Math.hypot(mx, my);
  const w = smooth(RIM_FROM, RIM_TO, r / R);
  if (w > 0) {
    // near the rim the part of the drag that goes round the middle rolls; the part towards or away from it still tilts
    const tx = -my / r, ty = mx / r, along = dx * tx + dy * ty;
    dx -= w * along * tx; dy -= w * along * ty;
    roll = w * Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
  }
  const k = 2 * Math.PI / h * speed;   // the same rate as upright turning: the view's height is one full turn
  return [-dy * k, dx * k, roll * speed];
}

export function qFromVector(v) {
  const a = Math.hypot(v[0], v[1], v[2]);
  if (a < 1e-15) return [0, 0, 0, 1];
  const s = Math.sin(a / 2) / a;
  return [v[0] * s, v[1] * s, v[2] * s, Math.cos(a / 2)];
}
/** p after q (q is applied first), normalised. */
export function qMul(p, q) {
  const [ax, ay, az, aw] = p, [bx, by, bz, bw] = q;
  const r = [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
  const l = Math.hypot(r[0], r[1], r[2], r[3]);
  return r.map((x) => x / l);
}
export function qRotate(q, v) {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
}
export function snapAngle(a, stepDeg) {
  if (!(stepDeg > 0)) return a;
  const s = stepDeg * Math.PI / 180;
  return Math.round(a / s) * s;
}
/** The turn q with its angle snapped to the step, about the same axis. */
export function qSnap(q, stepDeg) {
  if (!(stepDeg > 0)) return q;
  const sign = q[3] < 0 ? -1 : 1, v = [q[0] * sign, q[1] * sign, q[2] * sign], s = Math.hypot(v[0], v[1], v[2]);
  if (s < 1e-15) return [0, 0, 0, 1];
  const a = snapAngle(2 * Math.atan2(s, q[3] * sign), stepDeg);
  return qFromVector(v.map((x) => x / s * a));
}

// ---------------------------------------------------------------- roll and level (MW.664). dir = from the eye towards the model
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
const flat = (v, d) => { const k = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; return [v[0] - k * d[0], v[1] - k * d[1], v[2] - k * d[2]]; };
/** The screen's up after rolling the picture by deg about the line of sight; positive = the picture turns clockwise. */
export function rollUp(dir, up, deg) {
  const d = unit(dir), u = unit(flat(up, d));
  const r = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];   // screen right
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return unit([0, 1, 2].map((i) => u[i] * c - r[i] * s));
}
/** Upright: the model's up (+Y) seen square to the line of sight, or null when looking straight down or up along it. */
export function levelUp(dir, modelUp = [0, 1, 0]) {
  const d = unit(dir), u = flat(unit(modelUp), d);
  return Math.hypot(u[0], u[1], u[2]) < 0.015 ? null : unit(u);   // within 0.86° of straight down or up: no level to speak of
}

/**
 * 0.14 MW.467: orthographic view turning about a point P that is not the view's target: let OrbitControls turn about its target,
 * then slide the camera across the view by how far P moved on screen. c = { pos, right, up } (world vectors; right, up unit).
 * The camera's direction is not changed, so a turn about P = a turn about the target + this slide.
 */
export function holdShift(P, c0, c1) {
  const loc = (c) => { const d = [P[0] - c.pos[0], P[1] - c.pos[1], P[2] - c.pos[2]]; return [d[0] * c.right[0] + d[1] * c.right[1] + d[2] * c.right[2], d[0] * c.up[0] + d[1] * c.up[1] + d[2] * c.up[2]]; };
  const a = loc(c0), b = loc(c1), dx = b[0] - a[0], dy = b[1] - a[1];
  return [0, 1, 2].map((i) => c1.right[i] * dx + c1.up[i] * dy);
}
