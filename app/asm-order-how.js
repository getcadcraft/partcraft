/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-order-how.js — 0.16 MW.1635: how the pieces of each build step go together (DOM-free; test-asm-order.mjs).
 * It reads the step's screws and the holes on their line, then the features of the step's pieces and of the pieces they go onto
 * that lie where they meet, then the joint's type. A person's own choice (step.how) wins. It says nothing the model does not.
 *
 *   howOf(asm, builds, step, { world, prior }) → { kind, text, tools: [string], warnings: [string], from }
 *       prior: the instance ids already in place (default: every other piece); from: 'screws' | 'feature' | 'joint' | 'none' | 'choice'
 *   howSteps(asm, builds, steps, { world }) → Map(step → howOf) for every step of the walk, sub-assemblies' own steps included
 */
import * as V from './vec.js';
import { findFasteners } from './asm-fasteners.js';
import { roundsOf, roundsOnLine } from './fastener-stack.js';
import { frames, fastenerMap, buildOrder, reconcile } from './asm-order.js';
import { stepLabel, subName } from './asm-order-manual.js';
import { HOW_CHOICES } from './asm-order-read.js';
import { clipFacts } from './hardware.js';
import { snapFacts } from './boxlid-closures.js';
import { CAP_DEFAULTS } from './boxlid-caps.js';
import { howWords as W } from './asm-order-how-words.js';

export { HOW_CHOICES };

/** Pin and hole diameters that differ by no more than this are a press fit (mm: a hole this much wider, or tighter by up to PRESS_TIGHT). */
export const PRESS_GAP = 0.1, PRESS_TIGHT = 0.5;
const NEAR = 0.6;   // mm: pieces or features this close are where the two meet
const MOVING = new Set(['revolute', 'slider', 'cylindrical', 'planar', 'ball', 'pinslot']);

// ---------------------------------------------------------------- where things are

const worldBox = (lo, hi, m) => {
  const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => V.applyMat(m, [k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]]));
  return { min: [0, 1, 2].map((c) => Math.min(...pts.map((p) => p[c]))), max: [0, 1, 2].map((c) => Math.max(...pts.map((p) => p[c]))) };
};
const meets = (a, b, gap = NEAR) => !!a && !!b && [0, 1, 2].every((c) => a.min[c] <= b.max[c] + gap && b.min[c] <= a.max[c] + gap);

const featCache = new WeakMap();
/** Each feature's box in the part's own space, from the triangles it made. */
function featureBoxes(build) {
  let out = featCache.get(build);
  if (out) return out;
  out = new Map();
  const mesh = build?.mesh;
  if (mesh?.featIds && mesh.triFeature) {
    const P = mesh.positions, I = mesh.indices;
    for (let t = 0; t < mesh.triFeature.length; t++) {
      const id = mesh.featIds[mesh.triFeature[t]];
      if (!id) continue;
      let b = out.get(id);
      if (!b) out.set(id, (b = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }));
      for (let j = 0; j < 3; j++) for (let a = 0; a < 3; a++) { const x = P[I[t * 3 + j] * 3 + a]; if (x < b.lo[a]) b.lo[a] = x; if (x > b.hi[a]) b.hi[a] = x; }
    }
  }
  featCache.set(build, out);
  return out;
}

function context(asm, builds, world) {
  const byId = new Map(asm.instances.map((i) => [i.id, i]));
  const fast = fastenerMap(asm, builds);
  const placeOf = (id) => world.get(id) || byId.get(id).place;
  const boxes = new Map();
  const box = (id) => {
    if (!boxes.has(id)) {
      const b = builds.get(byId.get(id).part)?.stats?.bbox;
      boxes.set(id, b ? worldBox(b.min, b.max, placeOf(id)) : null);
    }
    return boxes.get(id);
  };
  const part = (id) => asm.parts[byId.get(id).part]?.part || { features: [] };
  const build = (id) => builds.get(byId.get(id).part);
  let std = null;
  const known = () => (std ||= new Set(findFasteners(asm, builds).filter((r) => r.known).map((r) => r.pid)));
  return { asm, byId, fast, placeOf, box, part, build, known };
}
const features = (C, id) => (C.part(id).features || []).filter((f) => !f.suppressed);
/** The features of piece `a` of a kind that lie where it meets piece `b`. */
function meeting(C, a, b, test) {
  const mine = features(C, a).filter(test);
  if (!mine.length) return [];
  const boxes = featureBoxes(C.build(a));
  const other = C.box(b);
  return mine.filter((f) => { const x = boxes.get(f.id); return x ? meets(worldBox(x.lo, x.hi, C.placeOf(a)), other) : meets(C.box(a), other); });
}

// ---------------------------------------------------------------- screws

/** A screw's own line: the narrowest round surface of its shape. */
function screwLine(C, id) {
  const rounds = roundsOf(C.build(id));
  if (!rounds.length) return null;
  const q = rounds.reduce((a, b) => (b.r < a.r ? b : a)), m = C.placeOf(id);
  return { o: V.applyMat(m, q.o), d: V.norm(V.applyDir(m, q.d)) };
}
const offLine = (p, o, d) => { const v = V.sub(p, o); return V.len(V.sub(v, V.mul(d, V.dot(v, d)))); };

/** The kinds of the holes on one screw's line in the pieces it passes through. */
function holesOnLine(C, screw, pieces) {
  const found = new Set(), line = screwLine(C, screw);
  if (!line) return found;
  for (const p of pieces) {
    const b = C.build(p), m = C.placeOf(p);
    if (!b?.holeAxes || !meets(C.box(p), C.box(screw))) continue;
    for (const f of features(C, p)) {
      if (f.type !== 'hole') continue;
      const on = (b.holeAxes.get(f.id) || []).some((h) => Math.abs(V.dot(V.norm(V.applyDir(m, h.d)), line.d)) > 1 - 1e-6 && offLine(V.applyMat(m, h.o), line.o, line.d) <= 0.2);
      if (on) found.add(f.kind || 'simple');
    }
    // a thread on a hole (a Thread feature) counts as tapped
    for (const th of b.threads?.values?.() || []) for (const z of th.list || []) {
      if (z.external === true || !z.o || !z.d) continue;
      if (Math.abs(V.dot(V.norm(V.applyDir(m, z.d)), line.d)) > 1 - 1e-6 && offLine(V.applyMat(m, z.o), line.o, line.d) <= 0.2) found.add('tapped');
    }
  }
  return found;
}

const HEX = ['iso4017', 'iso4014', 'asme-hex-bolt', 'iso4032', 'asme-hex-nut', 'print-screw', 'print-nut'];
/** The wrench a standard hex screw or nut takes (its across-flats size `s` in the part's own size record), or null. */
function wrenchOf(C, id) {
  const part = C.part(id), std = part.stdPart;
  if (std ? !HEX.includes(std.family) : !C.known().has(C.byId.get(id).part)) return null;
  const s = Number(part.params?.vars?.find((v) => v.name === 's')?.expr);
  return Number.isFinite(s) && s > 0 ? +s.toFixed(2) : null;
}

function screwWays(C, step, pieces) {
  const of = (kind) => step.fasteners.filter((f) => C.byId.has(f.inst) && (C.fast.get(f.inst)?.kind || f.kind) === kind).map((f) => f.inst);
  const screws = of('screw'), nuts = of('nut'), washers = of('washer');
  if (!screws.length) return nuts.length || washers.length ? { text: W('mw1635.fasteners_only'), tools: toolsFor(C, nuts), warnings: [], kind: 'screws', screws: 0 } : null;
  const kinds = new Set();
  for (const s of screws) for (const k of holesOnLine(C, s, pieces)) kinds.add(k);
  const way = ['insert', 'rivetnut', 'selftap', 'nut', 'tapped'].find((k) => kinds.has(k));
  const key = way === 'nut' ? 'nutpocket' : way || (nuts.length ? 'nut' : 'plain');
  const n = screws.length, one = n === 1 ? '_1' : '';
  const text = [W('mw1635.screw.' + key + one, { n })];
  if (washers.length) text.push(washers.length === 1 ? W('mw1635.washer_1') : W('mw1635.washers', { n: washers.length }));
  if (kinds.has('csink')) text.push(W('mw1635.csink' + one));
  else if (kinds.has('cbore')) text.push(W('mw1635.cbore' + one));
  return { kind: 'screws', screws: n, text: text.join(' '), tools: toolsFor(C, [...screws, ...nuts]), warnings: key === 'selftap' ? [W('mw1635.warn.selftap')] : [] };
}
const toolsFor = (C, ids) => [...new Set(ids.map((id) => wrenchOf(C, id)).filter((s) => s !== null))].map((size) => W('mw1635.tool.wrench', { size }));

// ---------------------------------------------------------------- features where the two meet

/** Every (piece added, piece it goes onto) pair that lies together, and the joints between them. */
function pairsOf(C, step, prior) {
  const adds = step.adds.filter((id) => C.byId.has(id) && !C.fast.has(id));
  const before = prior.filter((id) => C.byId.has(id) && !C.fast.has(id) && !adds.includes(id));
  const joints = C.asm.joints.filter((j) => (adds.includes(j.a.inst) && before.includes(j.b.inst)) || (adds.includes(j.b.inst) && before.includes(j.a.inst)));
  const pairs = [], seen = new Set();
  const add = (a, b, joint) => { const k = a + ' ' + b; if (!seen.has(k)) { seen.add(k); pairs.push({ a, b, joint }); } else if (joint) pairs.find((p) => p.a === a && p.b === b).joint ||= joint; };
  for (const j of joints) add(...(adds.includes(j.a.inst) ? [j.a.inst, j.b.inst] : [j.b.inst, j.a.inst]), j);
  for (const a of adds) for (const b of before) if (meets(C.box(a), C.box(b))) add(a, b, null);
  return { adds, pairs };
}

const hw = (kind, extra = () => true) => (f) => f.type === 'hardware' && f.kind === kind && extra(f);
const lid = (...styles) => (f) => f.type === 'boxlid' && styles.includes(f.style);
/** Features of either piece of a pair where they meet → [{ f, on (the piece), pair }] without repeats. */
function found(C, pairs, test) {
  const out = [], seen = new Set();
  for (const p of pairs) for (const [on, other] of [[p.a, p.b], [p.b, p.a]]) for (const f of meeting(C, on, other, test)) {
    const k = on + ' ' + f.id;
    if (!seen.has(k)) { seen.add(k); out.push({ f, on, pair: p }); }
  }
  return out;
}

function snapWay(C, pairs) {
  const clips = found(C, pairs, hw('clip', (f) => f.catch === true));
  if (clips.length) {
    let over = false;
    for (const c of clips) { try { over ||= clipFacts(c.f).over; } catch { /* sizes that cannot be worked out warn about nothing */ } }
    return { kind: 'snap', text: W(clips.length === 1 ? 'mw1635.snap.clip_1' : 'mw1635.snap.clip', { n: clips.length }), warnings: over ? [W('mw1635.warn.clip')] : [] };
  }
  const lids = found(C, pairs, lid('snap'));
  if (lids.length) {
    let over = false;
    for (const x of lids) { try { over ||= snapFacts(x.f).over; } catch { /* as above */ } }
    return { kind: 'snap', text: W('mw1635.snap.lid'), warnings: over ? [W('mw1635.warn.clip')] : [] };
  }
  if (found(C, pairs, hw('hinge', (f) => f.mode === 'clickon')).length) return { kind: 'snap', text: W('mw1635.snap.hinge') };
  const lips = found(C, pairs, (f) => f.type === 'lipgroove');
  if (lips.some((x) => x.f.mode === 'lip' && lips.some((y) => y.f.mode === 'groove' && y.on !== x.on))) return { kind: 'snap', text: W('mw1635.snap.lip') };
  return null;
}

const threadsOf = (C, id) => {
  const out = [], m = C.placeOf(id);
  for (const [fid, th] of C.build(id)?.threads || []) {
    if (!features(C, id).some((f) => f.id === fid)) continue;
    for (const z of th.list || []) if (z.o && z.d && z.r > 0) out.push({ z, o: V.applyMat(m, z.o), d: V.norm(V.applyDir(m, z.d)), r: z.major > 0 ? z.major / 2 : z.r });   // the nominal radius, inside or outside
  }
  return out;
};
/** A thread of each piece on one line, of one size, along the same stretch. */
function threadPair(C, pairs) {
  for (const p of pairs) {
    for (const x of threadsOf(C, p.a)) for (const y of threadsOf(C, p.b)) {
      if (Math.abs(V.dot(x.d, y.d)) < 1 - 1e-6 || offLine(y.o, x.o, x.d) > 0.2 || Math.abs(x.r - y.r) > 0.25) continue;
      const span = (t) => { const s = V.dot(V.sub(t.o, x.o), x.d), e = s + V.dot(t.d, x.d) * (t.z.depth > 0 && Number.isFinite(t.z.depth) ? t.z.depth : 1e6); return [Math.min(s, e), Math.max(s, e)]; };
      const [a0, a1] = span(x), [b0, b1] = span(y);
      if (b0 <= a1 + 1 && b1 >= a0 - 1) return { x, y };
    }
  }
  return null;
}
function threadWay(C, pairs) {
  if (found(C, pairs, lid('bayonet')).length) return { kind: 'thread', text: W('mw1635.thread.bayonet') };
  const cap = found(C, pairs, lid('screwcap'))[0];
  if (cap) return { kind: 'thread', text: W('mw1635.thread.cap', { turns: cap.f.turns ?? CAP_DEFAULTS.turns }) };
  if (found(C, pairs, lid('screw')).length) return { kind: 'thread', text: W('mw1635.thread.screwlid') };
  const t = threadPair(C, pairs);
  return t ? { kind: 'thread', text: W(t.x.z.hand === 'left' || t.y.z.hand === 'left' ? 'mw1635.thread.left' : 'mw1635.thread.on') } : null;
}

const modelled = (C, id) => features(C, id).some((f) => f.type !== 'import');
/** A pin or boss of one piece in a hole of the other whose diameters differ by no more than a press fit. */
function pinInHole(C, a, b) {
  const rounds = (id) => roundsOf(C.build(id)).map((q) => ({ q, o: V.applyMat(C.placeOf(id), q.o), d: V.norm(V.applyDir(C.placeOf(id), q.d)) }));
  for (const [pin, hole] of [[a, b], [b, a]]) {
    const holes = rounds(hole).filter((r) => r.q.inner);
    if (!holes.length) continue;
    for (const p of rounds(pin).filter((r) => !r.q.inner)) {
      for (const h of holes) {
        const diff = 2 * (h.q.r - p.q.r);
        if (diff > PRESS_GAP + 1e-6 || diff < -PRESS_TIGHT - 1e-6 || Math.abs(V.dot(p.d, h.d)) < 1 - 1e-6 || offLine(p.o, h.o, h.d) > 0.1) continue;
        const along = (r) => [r.q.t0, r.q.t1].map((s) => V.dot(V.sub(V.add(r.o, V.mul(r.d, s)), h.o), h.d)).sort((x, y) => x - y);
        const [p0, p1] = along(p), [h0, h1] = along(h);
        if (Math.min(p1, h1) - Math.max(p0, h0) > 0.3) return true;
      }
    }
  }
  return false;
}
function pressWay(C, pairs) {
  // a magnet: a round piece of the pocket's size sitting in another piece's magnet pocket
  for (const { a, b } of pairs) for (const [magnet, holder] of [[a, b], [b, a]]) {
    const bm = C.box(magnet);
    for (const f of meeting(C, holder, magnet, hw('magnetpocket'))) {
      const x = featureBoxes(C.build(holder)).get(f.id), size = bm && [0, 1, 2].map((c) => bm.max[c] - bm.min[c]).sort((p, q) => p - q);
      if (!x || !size) continue;
      const fb = worldBox(x.lo, x.hi, C.placeOf(holder));
      const inside = [0, 1, 2].every((c) => { const m = (bm.min[c] + bm.max[c]) / 2; return m >= fb.min[c] - NEAR && m <= fb.max[c] + NEAR; });
      if (inside && size[2] <= f.magnetD + 2 * PRESS_GAP + 1e-6 && size[0] <= f.magnetH + 2 * PRESS_GAP + 1e-6) return { kind: 'press', text: W('mw1635.press.magnet') };
    }
  }
  for (const p of pairs) {
    if (p.joint && MOVING.has(p.joint.type)) continue;   // the joint says it moves
    if (modelled(C, p.a) && modelled(C, p.b) && pinInHole(C, p.a, p.b)) return { kind: 'press', text: W('mw1635.press.pin') };
  }
  return null;
}

function slideWay(C, pairs) {
  if (found(C, pairs, lid('slide', 'slideover')).length) return { kind: 'slide', text: W('mw1635.slide.lid') };
  if (pairs.some((p) => p.joint?.type === 'slider')) return { kind: 'slide', text: W('mw1635.slide.joint') };
  return null;
}

function hingeWay(C, adds, pairs) {
  const turning = pairs.filter((p) => p.joint?.type === 'revolute');
  if (turning.length && found(C, turning, hw('hinge', (f) => f.mode === 'separate')).length) return { kind: 'hinge', text: W('mw1635.hinge.pin') };
  const printed = hw('hinge', (f) => f.mode === 'inplace' || f.mode === 'living');
  if (found(C, pairs, printed).length || adds.some((id) => features(C, id).some(printed))) return { kind: 'hinge', text: W('mw1635.hinge.inplace') };
  return null;
}

function jointWay(pairs) {
  for (const p of pairs) if (p.joint && MOVING.has(p.joint.type) && p.joint.type !== 'slider') return { kind: 'turn', text: W('mw1635.joint.' + p.joint.type), from: 'joint' };
  for (const p of pairs) if (p.joint?.type === 'tangent') return { kind: 'place', text: W('mw1635.joint.tangent'), from: 'joint' };
  return null;
}

// ---------------------------------------------------------------- one step

const answer = (from, r) => ({ kind: r.kind, text: r.text, tools: r.tools || [], warnings: r.warnings || [], from: r.from || from });

/** MW.1766: the glued joints by which this step's new pieces meet the pieces already there, in words. */
function glueWay(C, step, prior) {
  const adds = new Set([...step.adds, ...step.fasteners.map((f) => f.inst)].filter((id) => C.byId.has(id)));
  const before = new Set(prior.filter((id) => C.byId.has(id) && !adds.has(id)));
  const nameOf = (id) => C.asm.parts[C.byId.get(id).part]?.name || C.byId.get(id).name;
  const lines = new Set(), glues = new Set();
  for (const j of C.asm.joints) {
    if (j.glued !== true) continue;
    const [a, b] = adds.has(j.a.inst) && before.has(j.b.inst) ? [j.a.inst, j.b.inst] : adds.has(j.b.inst) && before.has(j.a.inst) ? [j.b.inst, j.a.inst] : [];
    if (!a) continue;
    const same = nameOf(a) === nameOf(b);
    let line = W('mw1766.glue.step', { piece: same ? C.byId.get(a).name : nameOf(a), other: same ? C.byId.get(b).name : nameOf(b), glue: j.glue || W('mw1766.glue.word') });
    if (j.glueNote) line += ' ' + W('mw1766.glue.note', { note: j.glueNote });
    lines.add(line);
    glues.add(j.glue || '');
  }
  return lines.size ? { kind: 'glue', text: [...lines].join(' '), glues: [...glues], from: 'joint' } : null;
}

function workedOut(C, step, prior) {
  const { adds, pairs } = pairsOf(C, step, prior);
  if (step.loose) return answer('none', { kind: 'none', text: '' });   // the step's own note says it
  const pieces = [...new Set([...adds, ...prior.filter((id) => C.byId.has(id) && !C.fast.has(id))])];
  const screws = screwWays(C, step, pieces);
  const glue = glueWay(C, step, prior);
  if (glue) return { ...answer('joint', screws ? { ...glue, text: glue.text + ' ' + screws.text, tools: screws.tools, warnings: screws.warnings } : glue), glues: glue.glues };
  if (screws) return answer('screws', screws);
  const f = snapWay(C, pairs) || threadWay(C, pairs) || pressWay(C, pairs) || slideWay(C, pairs) || hingeWay(C, adds, pairs);
  if (f) return answer('feature', f);
  const j = jointWay(pairs);
  if (j) return answer('joint', j);
  if (!prior.some((id) => C.byId.has(id))) return answer('none', { kind: 'place', text: W('mw1635.start') });
  return answer('none', { kind: 'none', text: W('mw1635.none') });
}

function chosen(C, step, auto) {
  const how = step.how;
  if (how === auto.kind) return auto;   // the model says the same: its fuller line stands
  if (how === 'screws') {
    const ids = step.fasteners.map((f) => f.inst).filter((id) => C.byId.has(id));
    const n = ids.filter((id) => C.fast.get(id)?.kind === 'screw').length;
    return { kind: how, text: W(n ? (n === 1 ? 'mw1635.pick.screws_1' : 'mw1635.pick.screws') : 'mw1635.pick.screws_any', { n }), tools: toolsFor(C, ids), warnings: [], from: 'choice' };
  }
  return { kind: how, text: W('mw1635.pick.' + how), tools: [], warnings: [], from: 'choice' };
}

function one(C, step, prior) {
  const auto = workedOut(C, step, prior);
  return HOW_CHOICES.includes(step.how) ? chosen(C, step, auto) : auto;
}

export function howOf(asm, builds, step, { world, prior = null } = {}) {
  return one(context(asm, builds, world), step, prior || asm.instances.filter((i) => !step.adds.includes(i.id)).map((i) => i.id));
}

export function howSteps(asm, builds, steps, { world } = {}) {
  const C = context(asm, builds, world);
  const out = new Map();
  for (const fr of frames(steps)) out.set(fr.step, one(C, fr.step, fr.prior));
  return out;
}

// ---------------------------------------------------------------- the order read back (the assistant tool assembly_order)

/** The build order as the Assemble view shows it (a changed order brought up to date), in names and words. Changes nothing. */
export function orderReport(asm, builds, { world, M = null } = {}) {
  const fresh = buildOrder(asm, builds, { world, M });
  const kept = asm.order?.edited ? reconcile(asm.order, fresh, asm) : null;
  const steps = kept ? kept.steps : fresh.steps;
  const how = howSteps(asm, builds, steps, { world });
  const name = (id) => asm.instances.find((i) => i.id === id)?.name || id;
  const walk = (list) => list.map((s, k) => {
    const h = how.get(s);
    return {
      step: k + 1, label: stepLabel(asm, s), pieces: s.adds.map(name), screws: s.fasteners.map((f) => name(f.inst)),
      ...(s.onto ? { onto: name(s.onto) } : {}), how: h.text, kind: h.kind, from: h.from, tools: h.tools, warnings: h.warnings,
      ...(s.how ? { chosen: s.how } : {}), ...(s.note ? { note: s.note } : {}), ...(s.guess ? { guess: true } : {}), ...(s.loose ? { loose: true } : {}),
      ...(s.sub ? { subassembly: subName(asm, s.sub), inner: walk(s.inner || []) } : {}),
    };
  });
  return { changedByHand: !!kept, steps: walk(steps) };
}
