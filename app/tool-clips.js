/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tool-clips.js — the player of the sketch tool pictures (scripts: tool-clips-data.js). It draws into an inline SVG with the
 * sketch view's own colors (CSS variables, so a picture follows the look), moves the pointer from click to click, rings each
 * click, shows a keycap for a key or a typed number, holds the result and starts again. One animation frame loop for all
 * pictures on screen, only while one is shown and the tab is visible. Reduced motion: the finished shape with numbered click marks.
 * The pure half (timeline, stateAt) has no DOM so Node tests it.
 */
export const W = 160, H = 100, MOVE = 800, PAUSE = 450, KEYHOLD = 900, HOLD = 1400;
const PRESS = (s) => s.do === 'click' || s.do === 'drag';

/** The times of a script: each step's start (pointer sets off) and event (its shapes appear). */
export function timeline(clip) {
  let t = 300, from = [W * 0.75, H * 0.92];
  const steps = clip.steps.map((s) => {
    const moving = s.do === 'click' || s.do === 'move' || s.do === 'drag';
    const start = t, origin = from;
    let pressAt = null, event;
    if (s.do === 'drag') { pressAt = start + MOVE * 0.6; event = pressAt + MOVE * 1.4; from = s.at; }
    else if (moving) { event = start + MOVE; from = s.at; }
    else event = start + KEYHOLD * 0.5;
    t = event + (moving ? PAUSE : KEYHOLD * 0.7);
    return { s, start, event, pressAt, origin };
  });
  return { steps, total: t + HOLD };
}

/** The shapes that exist after the first n steps. */
export function shapesAfter(clip, n) {
  let list = [...clip.given];
  for (const s of clip.steps.slice(0, n)) {
    if (s.off?.length) list = list.filter((q) => !q.id || !s.off.includes(q.id));
    list.push(...(s.add || []));
  }
  return list;
}

const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - ((-2 * u + 2) ** 2) / 2);
const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];

/** What a picture shows at time t (ms into one loop). */
export function stateAt(clip, t, line = timeline(clip)) {
  const { steps, total } = line;
  const at = ((t % total) + total) % total;
  let done = 0;
  while (done < steps.length && steps[done].event <= at) done++;
  const next = steps[done];
  let pointer = done ? (steps[done - 1].s.at || steps[done - 1].origin) : [W * 0.75, H * 0.92];
  let pre = [], key = null, drag = null;
  if (next && at >= next.start) {
    const s = next.s;
    pre = s.pre || [];
    if (s.do === 'drag') {
      if (at < next.pressAt) pointer = mix(next.origin, s.from, ease((at - next.start) / (next.pressAt - next.start)));
      else { drag = ease((at - next.pressAt) / (next.event - next.pressAt)); pointer = mix(s.from, s.at, drag); }
    } else if (s.do === 'click' || s.do === 'move') pointer = mix(next.origin, s.at, ease((at - next.start) / (next.event - next.start)));
    else key = s.key;
  }
  const last = done ? steps[done - 1] : null;
  if (!key && last && (last.s.do === 'key' || last.s.do === 'type') && at - last.event < KEYHOLD * 0.5) key = last.s.key;
  const ring = last && PRESS(last.s) && at - last.event < 420 ? { at: last.s.at, u: (at - last.event) / 420 } : null;
  // the words shown: the step on its way, else the last one done
  const words = next && at >= next.start ? next.s.say : last ? last.s.say : steps[0].s.say;
  return { shapes: shapesAfter(clip, done), pre, pointer, key, ring, words, done, drag };
}

// ---------------------------------------------------------------- drawing
const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs, parent) => {
  const n = document.createElementNS(NS, name);
  for (const k in attrs) if (attrs[k] !== undefined) n.setAttribute(k, attrs[k]);
  if (parent) parent.append(n);
  return n;
};
const f = (v) => Math.round(v * 100) / 100;
const pt = (x, y, r, a) => [x + r * Math.cos(a * Math.PI / 180), y - r * Math.sin(a * Math.PI / 180)];
/** A Catmull-Rom curve through the points (x, y, x, y, …) as an SVG path. */
function splinePath(p) {
  const q = [];
  for (let i = 0; i < p.length; i += 2) q.push([p[i], p[i + 1]]);
  let d = `M${f(q[0][0])} ${f(q[0][1])}`;
  for (let i = 0; i < q.length - 1; i++) {
    const a = q[i - 1] || q[i], b = q[i], c = q[i + 1], e = q[i + 2] || c;
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return d;
}
function arcPath(x, y, rx, ry, a0, a1) {
  const n = Math.max(8, Math.ceil(Math.abs(a1 - a0) / 6));
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
    d += (i ? 'L' : 'M') + f(x + rx * Math.cos(a)) + ' ' + f(y - ry * Math.sin(a));
  }
  return d;
}
const linePath = (p, close) => { let d = ''; for (let i = 0; i < p.length; i += 2) d += (i ? 'L' : 'M') + f(p[i]) + ' ' + f(p[i + 1]); return d + (close ? 'Z' : ''); };

/** The class of a shape says its look; the colors are in the style below. */
const cls = (s) => 'tcl-shape' + (s.d ? ' tcl-dash' : '') + (s.k ? ' tcl-cons' : '') + (s.g ? ' tcl-ghost' : '') + (s.h ? ' tcl-pick' : '');

export function drawShape(g, s) {
  const p = s.p, c = cls(s);
  switch (s.t) {
    case 'l': el('path', { class: c, d: linePath(p) }, g); break;
    case 'c': el('circle', { class: c, cx: p[0], cy: p[1], r: p[2] }, g); break;
    case 'a': el('path', { class: c, d: arcPath(p[0], p[1], p[2], p[2], p[3], p[4]) }, g); break;
    case 'e': el('path', { class: c, d: arcPath(p[0], p[1], p[2], p[3], ...(s.arc || [0, 360])) }, g); break;
    case 's': el('path', { class: c, d: splinePath(p) }, g); break;
    case 'q': el('path', { class: c, d: `M${p[0]} ${p[1]}Q${p[2]} ${p[3]} ${p[4]} ${p[5]}` }, g); break;
    case 'pl': el('path', { class: c, d: linePath(p, s.z) }, g); break;
    case 'pt': el('circle', { class: 'tcl-point' + (s.h ? ' tcl-pick' : ''), cx: p[0], cy: p[1], r: s.h ? 3 : 2 }, g); break;
    case 'dim': {
      el('path', { class: 'tcl-dim', d: linePath(p) }, g);
      const tx = el('text', { class: 'tcl-text', x: f((p[0] + p[2]) / 2), y: f((p[1] + p[3]) / 2 - 3), 'text-anchor': 'middle' }, g);
      tx.textContent = s.v; break;
    }
    case 'tx': { const tx = el('text', { class: 'tcl-text', x: p[0], y: p[1] }, g); tx.textContent = s.v; break; }
    case 'part': el('path', { class: 'tcl-part', d: linePath(p, true) }, g); break;
    case 'card': {
      el('rect', { class: 'tcl-card', x: p[0], y: p[1], width: p[2], height: p[3], rx: 3 }, g);
      s.v.forEach((v, i) => { const tx = el('text', { class: 'tcl-text', x: p[0] + 5, y: p[1] + 11 + i * 10 }, g); tx.textContent = v; });
      break;
    }
    default: break;
  }
}

export const CLIP_CSS = `
.tcl{display:block;width:100%;height:auto;background:var(--sheet-2,#fff);border:1px solid var(--grid-major,#b8c2cc);border-radius:6px}
.tcl-grid{stroke:var(--grid-major,#b8c2cc);stroke-width:.4;opacity:.45;fill:none}
.tcl-shape{stroke:var(--layer-blue,#2f6fd6);stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round}
.tcl-dash{stroke-dasharray:4 3;stroke-width:1.3}
.tcl-cons{stroke:var(--ink-2,#5b6570);stroke-dasharray:8 3 2 3;stroke-width:1.2}
.tcl-pick{stroke:var(--layer-orange,#d9822b);fill:none}
.tcl-ghost{stroke:var(--layer-red,#c0392b);stroke-width:2.8;stroke-dasharray:none}
.tcl-point{fill:var(--layer-blue,#2f6fd6);stroke:none}
.tcl-point.tcl-pick{fill:var(--layer-orange,#d9822b)}
.tcl-dim{stroke:var(--ink,#1d232b);stroke-width:.8;fill:none}
.tcl-text{fill:var(--ink,#1d232b);font:8px var(--font,system-ui,sans-serif)}
.tcl-part{fill:var(--ink-2,#5b6570);fill-opacity:.16;stroke:var(--ink-2,#5b6570);stroke-width:.8}
.tcl-card{fill:var(--sheet-2,#fff);stroke:var(--ink-2,#5b6570);stroke-width:1}
.tcl-arrow{fill:var(--ink,#1d232b);stroke:var(--sheet-2,#fff);stroke-width:.8}
.tcl-ring{fill:none;stroke:var(--layer-orange,#d9822b);stroke-width:1.5}
.tcl-keyrect{fill:var(--sheet-2,#fff);stroke:var(--ink,#1d232b);stroke-width:1}
.tcl-mark{fill:var(--layer-orange,#d9822b)}
.tcl-marktext{fill:#fff;font:bold 6.5px var(--font,system-ui,sans-serif)}
`;
function needStyle() {
  if (document.getElementById('tool-clips-css')) return;
  const s = document.createElement('style');
  s.id = 'tool-clips-css'; s.textContent = CLIP_CSS;
  document.head.append(s);
}

/** A click or drag step's mark in the still picture. */
export const marksOf = (clip) => clip.steps.filter(PRESS).map((s, i) => ({ n: i + 1, at: s.at }));

function frame(svg) {
  svg.textContent = '';
  const grid = el('path', { class: 'tcl-grid' }, svg);
  let d = '';
  for (let x = 20; x < W; x += 20) d += `M${x} 0V${H}`;
  for (let y = 20; y < H; y += 20) d += `M0 ${y}H${W}`;
  grid.setAttribute('d', d);
  return el('g', {}, svg);
}

/** Draw clip at time t; reduced = the still form. */
export function drawClip(svg, clip, { t = 0, reduced = false, line } = {}) {
  const g = frame(svg);
  if (reduced) {
    const all = shapesAfter(clip, clip.steps.length);
    for (const s of all) drawShape(g, s);
    const seen = [];
    for (const m of marksOf(clip)) {
      let [x, y] = m.at;
      while (seen.some((q) => Math.hypot(q[0] - x, q[1] - y) < 9)) x = x + 9 > W - 5 ? x - 9 : x + 9;
      seen.push([x, y]);
      el('circle', { class: 'tcl-mark', cx: x, cy: y, r: 4.5 }, g);
      const tx = el('text', { class: 'tcl-marktext', x, y: y + 2.3, 'text-anchor': 'middle' }, g);
      tx.textContent = m.n;
    }
    return { done: clip.steps.length };
  }
  const st = stateAt(clip, t, line);
  for (const s of st.shapes) drawShape(g, s);
  for (const s of st.pre) drawShape(g, { ...s, d: 1 });
  if (st.ring) el('circle', { class: 'tcl-ring', cx: st.ring.at[0], cy: st.ring.at[1], r: f(2 + 8 * st.ring.u), opacity: f(1 - st.ring.u) }, g);
  if (st.key) {
    const w = Math.max(16, String(st.key).length * 5 + 10);
    el('rect', { class: 'tcl-keyrect', x: W - w - 6, y: H - 20, width: w, height: 15, rx: 3 }, g);
    const tx = el('text', { class: 'tcl-text', x: W - 6 - w / 2, y: H - 9.5, 'text-anchor': 'middle' }, g);
    tx.textContent = st.key;
  }
  const [x, y] = st.pointer;
  el('path', { class: 'tcl-arrow', d: `M${f(x)} ${f(y)}v11l3-2.6 2.2 5 2.4-1.1-2.2-4.9h4z` }, g);
  return st;
}

// ---------------------------------------------------------------- playing
const playing = new Map();   // svg → { clip, line, start }
let raf = 0;
const now = () => performance.now();
function tick() {
  raf = 0;
  for (const [svg, p] of playing) {
    if (!svg.isConnected) { playing.delete(svg); continue; }
    drawClip(svg, p.clip, { t: now() - p.start, line: p.line });
  }
  schedule();
}
function schedule() {
  if (!raf && playing.size && !document.hidden) raf = requestAnimationFrame(tick);
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else schedule();
  });
}

/**
 * Show one picture in `svg`. { t } draws that moment and does not play; { reduced } draws the still form; otherwise it plays
 * until stopClip(svg) or the svg leaves the page. `label` is the text alternative.
 */
export function playClip(svg, clip, { t, reduced = false, label = '' } = {}) {
  needStyle();
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'tcl');
  svg.setAttribute('role', 'img');
  if (label) svg.setAttribute('aria-label', label);
  svg.dataset.clip = clip.id;
  stopClip(svg);
  if (reduced || t !== undefined) { drawClip(svg, clip, { t: t || 0, reduced }); return; }
  const line = timeline(clip);
  playing.set(svg, { clip, line, start: now() });
  drawClip(svg, clip, { t: 0, line });
  schedule();
}

export function stopClip(svg) {
  playing.delete(svg);
  if (!playing.size && raf) { cancelAnimationFrame(raf); raf = 0; }
}
export const playingCount = () => playing.size;
