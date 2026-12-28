/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * rough-tools.js — 0.16 MW.1598: an assistant shows a rough, see-through sketch of what it means to build, before it builds, and
 * the person says Looks right or Change it (DOM-free). The sketch is never part of the part: no undo step, nothing saved or exported.
 *
 *   ROUGH_TOOL_DEFS: [{ name, group: 'read', untrusted, title, description, inputSchema, exec(ctx, args, client) }]
 *   ctx = { store, check?() (throws when the window cannot show one now), sig?() (which file is in front), signal? }
 *   createRoughStore() → { current(), show(sketch, sig), ok(), change(words), remove(why), stale(sig), holdWords(), takeNotice(),
 *                          read(), subscribe(fn) }
 *   checkSketch(args) → { title, shapes, sizes }   (throws in words)
 *   shapeMesh(shape)  → { positions: number[], indices: number[], lines: number[] }  (lines: pairs of points)
 *   sketchBox(sketch) → { min, max }
 *
 * The title, the size words and the person's reply are words from outside: cleaned, cut to a length, shown as text only.
 * A hold: after the person says Change it, holdWords() is non-empty until read() has given their words once; the window refuses
 * every tool that would change the part meanwhile (agents.js). A Remove with no words leaves one notice for the next change tool.
 */
export const TITLE_MAX = 80, SHAPES_MAX = 60, SIZES_MAX = 20, POINTS_MAX = 200, NOTE_MAX = 500, WAIT_MAX = 60, SIZE_TEXT_MAX = 60;
const LIMIT = 1e9, SEGMENTS = 48;
const bad = (m) => { throw new Error(m); };

/** Words from outside: no control or direction characters, one space between words, at most `max` characters. */
export function cleanWords(raw, max) {
  return String(raw ?? '').replace(/[\u0000-\u001f\u007f\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

const num = (v, what) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= LIMIT ? v : bad(what + ' must be a finite number (in mm).'));
const point = (v, what, n = 3) => {
  if (!Array.isArray(v) || v.length !== n) bad(what + ' must be ' + n + ' numbers, ' + (n === 3 ? '[x, y, z]' : '[u, v]') + '.');
  return v.map((x) => num(x, what));
};
const same = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);

// ---------------------------------------------------------------- outlines
const area2 = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function crossesItself(P) {
  const n = P.length;
  const hit = (a, b, c, d) => {
    const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  };
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    if (hit(P[i], P[(i + 1) % n], P[j], P[(j + 1) % n])) return true;
  }
  return false;
}

/** Triangles (index triples into P) of a simple polygon, counter-clockwise, by clipping ears. */
export function triangulate(P) {
  const idx = P.map((_, i) => i);
  if (area2(P) < 0) idx.reverse();
  const out = [];
  let guard = idx.length * idx.length + 10;
  while (idx.length > 3 && guard-- > 0) {
    let cut = -1, flat = -1;
    for (let i = 0; i < idx.length; i++) {
      const a = P[idx[(i + idx.length - 1) % idx.length]], b = P[idx[i]], c = P[idx[(i + 1) % idx.length]];
      const turn = cross(a, b, c);
      if (Math.abs(turn) <= 1e-12) { if (flat < 0) flat = i; continue; }
      if (turn < 0) continue;
      let inside = false;
      for (const k of idx) {
        const p = P[k];
        if (same(p, a) || same(p, b) || same(p, c)) continue;
        if (cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0) { inside = true; break; }
      }
      if (!inside) { cut = i; break; }
    }
    const i = cut >= 0 ? cut : flat;
    if (i < 0) break;
    const n = idx.length;
    out.push([idx[(i + n - 1) % n], idx[i], idx[(i + 1) % n]]);   // a flat corner adds a flat triangle, which keeps the solid closed
    idx.splice(i, 1);
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}

// ---------------------------------------------------------------- checking
function checkShape(s, i) {
  const at = 'Shape ' + (i + 1);
  if (!s || typeof s !== 'object' || Array.isArray(s)) bad(at + ' is not a shape.');
  const kinds = ['box', 'cylinder', 'prism', 'line'].filter((k) => s[k] !== undefined);
  if (kinds.length !== 1) bad(at + ' must be exactly one of box, cylinder, prism or line.');
  const kind = kinds[0], v = s[kind], hole = s.hole === true;
  if (!v || typeof v !== 'object') bad(at + ': ' + kind + ' is not an object.');
  if (kind === 'box') {
    const min = point(v.min, at + ' box min'), max = point(v.max, at + ' box max');
    if (!min.every((x, k) => max[k] - x > 1e-9)) bad(at + ': each number of box max must be larger than box min.');
    return { kind, hole, min, max };
  }
  if (kind === 'cylinder') {
    const from = point(v.from, at + ' cylinder from'), to = point(v.to, at + ' cylinder to'), r = num(v.r, at + ' cylinder r');
    if (!(r > 1e-9)) bad(at + ': the cylinder radius r must be larger than 0.');
    if (same(from, to)) bad(at + ': the cylinder from and to are the same point.');
    return { kind, hole, from, to, r };
  }
  if (kind === 'line') {
    if (!Array.isArray(v.points) || v.points.length < 2 || v.points.length > POINTS_MAX) bad(at + ': a line takes 2 to ' + POINTS_MAX + ' points.');
    return { kind, hole, points: v.points.map((p) => point(p, at + ' line point')) };
  }
  if (!Array.isArray(v.outline) || v.outline.length < 3 || v.outline.length > POINTS_MAX) bad(at + ': a prism outline takes 3 to ' + POINTS_MAX + ' points.');
  const outline = v.outline.map((p) => point(p, at + ' outline point', 2));
  if (!['xy', 'xz', 'yz'].includes(v.plane)) bad(at + ': the prism plane must be xy, xz or yz.');
  const from = num(v.from, at + ' prism from'), to = num(v.to, at + ' prism to');
  if (Math.abs(to - from) <= 1e-9) bad(at + ': the prism from and to are the same.');
  if (crossesItself(outline) || Math.abs(area2(outline)) <= 1e-9) bad(at + ': the outline crosses itself or has no area.');
  return { kind, hole, outline, plane: v.plane, from, to };
}

export function checkSketch(a) {
  const title = cleanWords(a?.title, TITLE_MAX) || bad('Give the sketch a title.');
  if (!Array.isArray(a.shapes) || !a.shapes.length) bad('Give at least one shape.');
  if (a.shapes.length > SHAPES_MAX) bad('A rough sketch takes at most ' + SHAPES_MAX + ' shapes (' + a.shapes.length + ' were given). Draw it rougher.');
  const shapes = a.shapes.map(checkShape);
  const list = a.sizes === undefined ? [] : a.sizes;
  if (!Array.isArray(list) || list.length > SIZES_MAX) bad('sizes takes at most ' + SIZES_MAX + ' size lines.');
  const sizes = list.map((s, i) => {
    const at = 'Size ' + (i + 1);
    const from = point(s?.from, at + ' from'), to = point(s?.to, at + ' to');
    return { from, to, text: cleanWords(s?.text, SIZE_TEXT_MAX) || bad(at + ' needs its words (text).') };
  });
  return { title, shapes, sizes };
}

// ---------------------------------------------------------------- meshes
const volume = (P, I) => {
  let v = 0;
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => P.slice(I[i + k] * 3, I[i + k] * 3 + 3));
    v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return v;
};
export const meshVolume = (m) => volume(m.positions, m.indices);

/** A closed solid from two matching rings and the triangles of the ring (indices into it). */
function loftRings(a, b, caps) {
  const n = a.length, positions = [...a, ...b].flat(), indices = [], lines = [];
  for (const [i, j, k] of caps) indices.push(i, k, j, n + i, n + j, n + k);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    indices.push(i, j, n + j, i, n + j, n + i);
    lines.push(...a[i], ...a[j], ...b[i], ...b[j]);
  }
  if (volume(positions, indices) < 0) for (let i = 0; i < indices.length; i += 3) { const t = indices[i + 1]; indices[i + 1] = indices[i + 2]; indices[i + 2] = t; }
  return { positions, indices, lines };
}

export function shapeMesh(s) {
  if (s.kind === 'line') {
    const lines = [];
    for (let i = 1; i < s.points.length; i++) lines.push(...s.points[i - 1], ...s.points[i]);
    return { positions: [], indices: [], lines };
  }
  if (s.kind === 'box') {
    const [x0, y0, z0] = s.min, [x1, y1, z1] = s.max;
    const a = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], b = a.map((p) => [p[0], p[1], z1]);
    const m = loftRings(a, b, [[0, 1, 2], [0, 2, 3]]);
    for (let i = 0; i < 4; i++) m.lines.push(...a[i], ...b[i]);
    return m;
  }
  if (s.kind === 'cylinder') {
    const d = s.to.map((x, k) => x - s.from[k]), len = Math.hypot(...d), n = d.map((x) => x / len);
    const seed = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
    const vx = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const u = unit(vx(n, seed)), w = vx(n, u);
    const ring = (c) => Array.from({ length: SEGMENTS }, (_, i) => {
      const t = 2 * Math.PI * i / SEGMENTS;
      return c.map((x, k) => x + s.r * (Math.cos(t) * u[k] + Math.sin(t) * w[k]));
    });
    const a = ring(s.from), b = ring(s.to);
    const m = loftRings(a, b, Array.from({ length: SEGMENTS - 2 }, (_, i) => [0, i + 1, i + 2]));
    for (let i = 0; i < SEGMENTS; i += SEGMENTS / 4) m.lines.push(...a[i], ...b[i]);
    return m;
  }
  const put = (p, w) => (s.plane === 'xy' ? [p[0], p[1], w] : s.plane === 'xz' ? [p[0], w, p[1]] : [w, p[0], p[1]]);
  // the sides and the two ends must turn the same way: the outline counter-clockwise, the lower end first
  const outline = area2(s.outline) < 0 ? [...s.outline].reverse() : s.outline;
  const a = outline.map((p) => put(p, Math.min(s.from, s.to))), b = outline.map((p) => put(p, Math.max(s.from, s.to)));
  const m = loftRings(a, b, triangulate(outline));
  for (let i = 0; i < a.length; i++) m.lines.push(...a[i], ...b[i]);
  return m;
}

/** The box round the shapes (the size lines are not part of it). */
export function sketchBox(sketch) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const s of sketch.shapes) {
    const m = shapeMesh(s);
    for (const list of [m.positions, m.lines]) for (let i = 0; i < list.length; i++) { const k = i % 3; min[k] = Math.min(min[k], list[i]); max[k] = Math.max(max[k], list[i]); }
  }
  const tidy = (x) => +x.toFixed(6) + 0;
  return { min: min.map(tidy), max: max.map(tidy) };
}

// ---------------------------------------------------------------- the one sketch of a window
export function createRoughStore() {
  let cur = null, serial = 0, pending = null, notice = false;
  const subs = new Set();
  const tell = () => { for (const f of [...subs]) f(cur); };
  const open = () => !!cur && cur.state !== 'removed';
  const store = {
    current: () => cur,
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
    show(sketch, sig = null) {
      cur = { id: 'r' + (++serial), state: 'waiting', note: '', why: '', sig, ...sketch };
      notice = false;   // the assistant is redirecting itself already
      tell();
      return cur;
    },
    ok() { if (cur && cur.state === 'waiting') { cur.state = 'ok'; tell(); } },
    change(words) {
      const note = cleanWords(words, NOTE_MAX);
      if (!note || !cur || cur.state !== 'waiting') return false;
      cur.state = 'change'; cur.note = note; pending = { id: cur.id, note };
      tell();
      return true;
    },
    /** why: 'person' (Remove), 'cleared' (rough_sketch_clear), 'file' (another file or tab is in front). */
    remove(why = 'person') {
      if (why === 'file') { pending = null; notice = false; }
      if (!open()) return false;
      if (why === 'person' && !pending) notice = true;
      cur.state = 'removed'; cur.why = why;
      tell();
      return true;
    },
    /** The file in front is no longer the one the sketch was shown on. */
    stale(sig) { if (cur && cur.sig !== null && sig !== cur.sig && (open() || pending || notice)) { pending = null; notice = false; if (open()) store.remove('file'); } },
    /** Words the person has sent that the assistant has not read yet ('' = nothing is held). */
    holdWords: () => (pending ? pending.note : ''),
    /** The person's words for the sketch `id` are read: the hold ends. Returns words sent on an earlier sketch and not yet read. */
    read() {
      if (!pending) return '';
      const earlier = cur && pending.id === cur.id ? '' : pending.note;
      pending = null;
      return earlier;
    },
    /** True once after a Remove with no words. */
    takeNotice() { const n = notice; notice = false; return n; },
  };
  return store;
}

export const holdMessage = (words) => 'The person asked for a change to your rough sketch: "' + words + '". Read it with rough_sketch_answer.';
export const REMOVED_NOTICE = 'The person removed your rough sketch without a word. Ask them what they want before you go further, or show a new one.';

const MESSAGES = {
  waiting: 'The person has not answered yet.',
  ok: 'The person says it looks right.',
  change: 'The person asks for a change. note holds their own words.',
  removed: 'The sketch is gone.',
};
const GONE = { person: 'The person removed the sketch.', cleared: 'The sketch was cleared with rough_sketch_clear.', file: 'Another file or tab came to the front, so the sketch was dropped.' };

function answerOf(store) {
  const c = store.current();
  if (!c) return { id: null, state: 'removed', note: '', message: 'No rough sketch has been shown yet. rough_sketch_show draws one.' };
  const earlier = store.read();
  return { id: c.id, state: c.state, note: c.note, ...(c.note ? { note_from: 'the person' } : {}), message: c.state === 'removed' ? GONE[c.why] || MESSAGES.removed : MESSAGES[c.state],
    ...(earlier && earlier !== c.note ? { earlier_note: earlier } : {}) };
}

/** Waits until the person answers (or the sketch goes), `seconds` are over, or the request is cancelled. */
function answered(store, seconds, signal) {
  if (!(seconds > 0) || store.current()?.state !== 'waiting' || signal?.aborted) return Promise.resolve();
  const id = store.current().id;
  return new Promise((resolve) => {
    let off = null;
    const done = () => { clearTimeout(timer); off?.(); signal?.removeEventListener?.('abort', done); resolve(); };
    const timer = setTimeout(done, seconds * 1000);
    off = store.subscribe((c) => { if (!c || c.id !== id || c.state !== 'waiting') done(); });
    signal?.addEventListener?.('abort', done);
  });
}

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const P3 = { type: 'array', items: { type: 'number' } };
const needWindow = (ctx) => { if (!ctx.store) bad('A rough sketch needs a window with a view; this session has none.'); };

export const ROUGH_TOOL_DEFS = [
  { name: 'rough_sketch_show', group: 'read', untrusted: false, title: 'Show a rough sketch before building',
    description: 'Show the person a see-through rough sketch of what you mean to build, BEFORE you build a new part or make a large change, so they can redirect you early; then read their answer with rough_sketch_answer before the first step. Nothing in the part changes and there is no undo step. Give a title and 1 to ' + SHAPES_MAX + ' shapes, in mm in the part\'s coordinates (the assembly\'s in an assembly; model Y up). Each shape is one of: box {min:[x,y,z], max:[x,y,z]}, cylinder {from, to, r}, prism {outline:[[u,v],…] (3 to ' + POINTS_MAX + ' points), plane: "xy"|"xz"|"yz", from, to}, line {points (2 to ' + POINTS_MAX + ')}; "hole": true draws it as material taken away. sizes: up to ' + SIZES_MAX + ' of {from, to, text} drawn as size lines with their words. A new show replaces the one before. Returns the sketch id and its box.',
    inputSchema: obj({
      title: { type: 'string', maxLength: 400, description: 'Up to ' + TITLE_MAX + ' characters, shown on the bar.' },
      shapes: { type: 'array', items: { type: 'object', properties: {
        box: obj({ min: P3, max: P3 }, ['min', 'max']),
        cylinder: obj({ from: P3, to: P3, r: { type: 'number' } }, ['from', 'to', 'r']),
        prism: obj({ outline: { type: 'array', items: P3 }, plane: { type: 'string', enum: ['xy', 'xz', 'yz'] }, from: { type: 'number' }, to: { type: 'number' } }, ['outline', 'plane', 'from', 'to']),
        line: obj({ points: { type: 'array', items: P3 } }, ['points']),
        hole: { type: 'boolean' } }, additionalProperties: false } },
      sizes: { type: 'array', items: obj({ from: P3, to: P3, text: { type: 'string', maxLength: 400 } }, ['from', 'to', 'text']) },
    }, ['title', 'shapes']),
    exec: async (ctx, a) => {
      needWindow(ctx);
      ctx.check?.();
      const sketch = checkSketch(a);
      const shown = ctx.store.show(sketch, ctx.sig ? ctx.sig() : null);
      return { id: shown.id, shapes: sketch.shapes.length, sizes: sketch.sizes.length, box: sketchBox(sketch), part_changed: false,
        next: 'Read the person\'s answer with rough_sketch_answer before you build (wait up to ' + WAIT_MAX + ' seconds).' };
    } },
  { name: 'rough_sketch_answer', group: 'read', untrusted: false, title: 'What the person said about the rough sketch',
    description: 'The state of the newest rough sketch: waiting, ok (Looks right), change (note holds the person\'s own words) or removed. wait (0 to ' + WAIT_MAX + ' seconds) holds the reply until the person answers or the time is over. After the person asked for a change, tools that change the part are refused until this has returned their words once.',
    inputSchema: obj({ wait: { type: 'number', minimum: 0, maximum: WAIT_MAX, description: 'Seconds to wait for the person (default 0).' } }),
    exec: async (ctx, a) => {
      if (!ctx.store) return { id: null, state: 'removed', note: '', message: 'This session has no window with a view.' };
      if (ctx.sig) ctx.store.stale(ctx.sig());
      await answered(ctx.store, Math.min(WAIT_MAX, Math.max(0, Number(a?.wait) || 0)), ctx.signal);
      if (ctx.sig) ctx.store.stale(ctx.sig());
      ctx.signal?.throwIfAborted?.();   // a cancelled request has not read the words
      return answerOf(ctx.store);
    } },
  { name: 'rough_sketch_clear', group: 'read', untrusted: false, title: 'Take the rough sketch away',
    description: 'Remove your rough sketch from the view. Words the person sent about it that you have not read stay until rough_sketch_answer has returned them.',
    inputSchema: obj({}),
    exec: async (ctx) => {
      const removed = !!ctx.store?.remove('cleared');
      return { removed };
    } },
];
