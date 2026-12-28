/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: stage kinds and face names (identifiers). */
/**
 * hole-stages.js — the stages of a hole, mouth first (DOM-free): countersink, counterbore, nut pocket, seat, bore, thread and the
 * far side; one stepped bore made by several steps; and which holes are alike.
 *
 *   stepSpans(step) → [{ x0, x1 (from the step's own mouth), w (width), kind, d, angle?, thread? }] in places along the step's axis
 *   profile(spans) → [{ kind, d, depth, from, angle?, thread?, threadDepth?, hand?, through? }]   the widest cut at each place
 *   alike(a, b) → the two stage lists agree        letters(rows) → ['A', 'A', 'B', …]
 *   compareStages(a, b) → [{ a, b, diff: [{ what: 'kind'|'dia'|'depth'|'angle'|'thread'|'hand', by? }] }]   a or b null = that hole lacks it
 */
import { sinkDepth } from './hole-far.js';

export const LEN_TOL = 0.01, ANGLE_TOL = 0.1;
const NOISE = 0.005;   // mesh points are 32-bit: shorter pieces are not stages

/**
 * One step's cuts in its own mouth-first places. s = { f (the hole feature, or null for a thread on a bore), dia (drawn bore),
 * length (mouth to the far end), through, thread: { name, hand, from, to } | null, far: { type, d, depth|angle, at (where it starts) } | null }.
 */
export function stepSpans(s) {
  const f = s.f, out = [], bore = f?.kind === 'insert' ? 'insert' : f?.kind === 'rivetnut' ? 'rivetnut' : 'bore';
  const add = (x0, x1, kind, d, extra = {}) => { if (x1 - x0 > NOISE) out.push({ x0, x1, w: d, kind, d, through: s.through, ...extra }); };
  const L = s.length;
  let at = 0;
  if (f?.kind === 'cbore') { add(0, Math.min(f.cboreDepth, L), 'cbore', f.cboreD); at = f.cboreDepth; }
  else if (f?.kind === 'csink') { const hc = sinkDepth(f.csinkD, s.dia, f.csinkAngle); add(0, s.through ? Math.min(hc, L) : hc, 'csink', f.csinkD, { angle: f.csinkAngle }); at = hc; }
  else if (f?.kind === 'nut') {
    const sink = f.nutSink > 0 ? f.nutSink : 0;
    add(0, Math.min(sink, L), bore, s.dia);
    add(sink, Math.min(sink + f.nutDepth, L), 'nut', f.nutAF);
    at = sink + f.nutDepth;
  }
  // the bore, cut in two or three by the thread's run
  const th = s.thread, cuts = [at, L];
  if (th) for (const v of [th.from, th.to]) if (v > at + NOISE && v < L - NOISE) cuts.push(v);
  cuts.sort((a, b) => a - b);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const x0 = cuts[i], x1 = cuts[i + 1], mid = (x0 + x1) / 2;
    if (th && mid > th.from && mid < th.to) add(x0, x1, 'thread', s.dia, { thread: th.name, hand: th.hand, threadDepth: x1 - x0 });
    else add(x0, x1, bore, s.dia);
  }
  if (s.far) {
    const far = s.far, depth = far.type === 'cbore' ? far.depth : sinkDepth(far.d, s.dia, far.angle);
    const x0 = Math.max(0, far.at), x1 = Math.max(x0 + depth, far.type === 'cbore' ? L : x0 + depth);
    add(x0, Math.min(x1, L), far.type === 'cbore' ? 'fcbore' : 'fcsink', far.d, far.type === 'csink' ? { angle: far.angle } : {});
  }
  return out;
}

/** The union of the cuts: at every place the widest one wins (a thread beats a plain bore of the same size), mouth first. */
export function profile(spans) {
  if (!spans.length) return [];
  const xs = [...new Set(spans.flatMap((s) => [s.x0, s.x1]))].sort((a, b) => a - b);
  const rank = (s) => s.w + (s.kind === 'thread' ? 1e-4 : s.kind === 'fcbore' || s.kind === 'fcsink' ? 2e-4 : s.kind === 'bore' ? 0 : 1e-5);
  const pieces = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    if (xs[i + 1] - xs[i] <= NOISE) continue;
    const mid = (xs[i] + xs[i + 1]) / 2;
    let best = null;
    for (const s of spans) if (s.x0 < mid && s.x1 > mid && (!best || rank(s) > rank(best))) best = s;
    if (!best) continue;
    const last = pieces[pieces.length - 1];
    if (last && same(last.s, best) && Math.abs(last.x1 - xs[i]) <= NOISE) last.x1 = xs[i + 1];
    else pieces.push({ s: best, x0: xs[i], x1: xs[i + 1] });
  }
  const stages = pieces.map(({ s, x0, x1 }) => ({
    kind: s.kind, d: s.d, depth: x1 - x0, from: x0,
    ...(s.angle ? { angle: s.angle } : {}), ...(s.kind === 'thread' ? { thread: s.thread, hand: s.hand, threadDepth: x1 - x0 } : {}),
  }));
  // a through hole: its last stage that is not the far opening runs through
  let k = pieces.length - 1;
  while (k >= 0 && (pieces[k].s.kind === 'fcbore' || pieces[k].s.kind === 'fcsink')) k--;
  if (k >= 0 && pieces[k].s.through) stages[k].through = true;
  return stages;
}
// two pieces of one kind and size side by side (one bore cut by two steps) read as one stage
const same = (a, b) => a.kind === b.kind && Math.abs(a.d - b.d) <= LEN_TOL && a.angle === b.angle && a.thread === b.thread && a.hand === b.hand;

const near = (a, b, tol) => Math.abs(a - b) <= tol + 1e-9;
/** The differences between two stages (position is not one of them: `from` follows from the depths before it). */
function stageDiff(a, b) {
  const out = [];
  if (a.kind !== b.kind) out.push({ what: 'kind' });
  if (!near(a.d, b.d, LEN_TOL)) out.push({ what: 'dia', by: b.d - a.d });
  if (!near(a.depth, b.depth, LEN_TOL)) out.push({ what: 'depth', by: b.depth - a.depth });
  if (!near(a.angle || 0, b.angle || 0, ANGLE_TOL)) out.push({ what: 'angle', by: (b.angle || 0) - (a.angle || 0) });
  if ((a.thread || '') !== (b.thread || '')) out.push({ what: 'thread' });
  if ((a.hand || '') !== (b.hand || '')) out.push({ what: 'hand' });
  return out;
}

export const alike = (a, b) => a.length === b.length && a.every((s, i) => !stageDiff(s, b[i]).length && !!s.through === !!b[i].through);

const letter = (n) => (n < 26 ? '' : letter(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26));
/** One letter for each set of rows whose stages all agree with the set's first, in the order the sets appear. */
export function letters(rows) {
  const firsts = [];
  return rows.map((r) => {
    let k = firsts.findIndex((s) => alike(s, r.stages));
    if (k < 0) k = firsts.push(r.stages) - 1;
    return letter(k);
  });
}

/** Two stage lists paired in order, so that a stage one hole lacks stands alone (the pairing with most stages of one kind). */
export function compareStages(a, b) {
  const score = (i, j) => (a[i].kind === b[j].kind ? 10 - Math.min(5, stageDiff(a[i], b[j]).length) : -1);
  const T = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    T[i][j] = Math.max(T[i + 1][j], T[i][j + 1], score(i, j) > 0 ? score(i, j) + T[i + 1][j + 1] : -Infinity);
  const out = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && score(i, j) > 0 && T[i][j] === score(i, j) + T[i + 1][j + 1]) { out.push({ a: a[i], b: b[j], diff: stageDiff(a[i], b[j]) }); i++; j++; }
    else if (j >= b.length || (i < a.length && T[i][j] === T[i + 1][j])) out.push({ a: a[i++], b: null, diff: [] });
    else out.push({ a: null, b: b[j++], diff: [] });
  }
  return out;
}
