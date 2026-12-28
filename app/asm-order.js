/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-order.js — the build order of an assembly, worked out from its joints and screws (DOM-free).
 * It follows the joints; it does not check that a piece has a free path to its place.
 *
 *   buildOrder(asm, builds, { world, M }) → { steps, loose: [ids], info }
 *     step = { adds: [instance ids], fasteners: [{ inst, kind, name, out: [x,y,z], len }], onto: instance id|null,
 *              dir: [x,y,z] (the way the piece comes in), dirs?: {inst: dir}, joint?: id, sub?: group id, inner?: [steps],
 *              guess?: true (no joint reaches it), loose?: true (screws whose pieces were not found) }
 *   reconcile(saved, fresh, asm) → { steps, added, removed }   an order the person changed, brought up to date
 *   frames(steps) → the walk-through: sub-assemblies' own steps come before the step that puts them on
 *   readOrder(raw, instIds) → a clean stored order or null (untrusted; asm-order-read.js, which assembly.js reads files with)
 */
import * as A from './assembly.js';
import * as V from './vec.js';
import { findFasteners, MAYBE } from './asm-fasteners.js';
import { heldTies } from './asm-groups.js';
import { measureStack, roundsOnLine, roundsOf, worldRound } from './fastener-stack.js';
import { MAX_STEPS } from './asm-order-read.js';
export { MAX_STEPS, readOrder, HOW_CHOICES } from './asm-order-read.js';

export const UP = [0, 1, 0];
const TOL = 0.05;

const cmpName = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });

function boxOf(build, W) {
  const b = build?.stats?.bbox;
  if (!b) { const p = [W[12], W[13], W[14]]; return { min: p, max: [...p] }; }
  const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => V.applyMat(W, [k & 1 ? b.max[0] : b.min[0], k & 2 ? b.max[1] : b.min[1], k & 4 ? b.max[2] : b.min[2]]));
  return { min: [0, 1, 2].map((c) => Math.min(...pts.map((p) => p[c]))), max: [0, 1, 2].map((c) => Math.max(...pts.map((p) => p[c]))) };
}
const centre = (b) => V.mul(V.add(b.min, b.max), 0.5);
/** The extent of a box along the unit vector d: [lo, hi]. */
export function spanAlong(box, d) {
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < 8; k++) {
    const x = V.dot([k & 1 ? box.max[0] : box.min[0], k & 2 ? box.max[1] : box.min[1], k & 4 ? box.max[2] : box.min[2]], d);
    lo = Math.min(lo, x); hi = Math.max(hi, x);
  }
  return [lo, hi];
}

/** Which instances are fasteners → Map(inst id → { kind, name }). Marked, placed by PartCraft as a standard part, or shaped like one. */
export function fastenerMap(asm, builds) {
  const byPart = new Map(findFasteners(asm, builds).filter((r) => r.mark || r.known || r.sure >= MAYBE).map((r) => [r.pid, r.kind]));
  const out = new Map();
  for (const i of asm.instances) {
    const kind = byPart.get(i.part);
    if (kind) out.set(i.id, { kind, name: asm.parts[i.part].number || asm.parts[i.part].name });
  }
  return out;
}

/** A fastener's own line in the world: { o, d (unit), r, box, lo, hi (extent along d from o) } or null. */
function axisOf(build, W) {
  const rounds = roundsOf(build);
  if (!rounds.length) return null;
  const q = rounds.reduce((a, b) => (b.r < a.r ? b : a));
  const w = worldRound(q, W);
  const box = boxOf(build, W), base = V.dot(w.o, w.d), [a, b] = spanAlong(box, w.d);
  return { o: w.o, d: w.d, r: q.r, box, lo: a - base, hi: b - base };
}
const offLine = (p, o, d) => { const v = V.sub(p, o); return V.len(V.sub(v, V.mul(d, V.dot(v, d)))); };

/** Fasteners that sit on one line and touch one another, or are joined to one another → arrays of ids. */
function stacksOf(asm, ids, axes) {
  const root = new Map(ids.map((i) => [i, i]));
  const find = (i) => { while (root.get(i) !== i) i = root.get(i); return i; };
  const join = (a, b) => root.set(find(a), find(b));
  for (const j of asm.joints) if (root.has(j.a.inst) && root.has(j.b.inst)) join(j.a.inst, j.b.inst);
  for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) {
    const a = axes.get(ids[x]), b = axes.get(ids[y]);
    if (!a || !b || Math.abs(V.dot(a.d, b.d)) < 1 - 1e-6 || offLine(b.o, a.o, a.d) > TOL) continue;
    const [a0, a1] = spanAlong(a.box, a.d), [b0, b1] = spanAlong(b.box, a.d);
    // a screw reaches its nut through the pieces between them: the same line and overlapping or touching extents
    if (b0 <= a1 + TOL && b1 >= a0 - TOL) join(ids[x], ids[y]);
  }
  const out = new Map();
  for (const i of ids) { const r = find(i); (out.get(r) || out.set(r, []).get(r)).push(i); }
  return [...out.values()];
}

/** The pieces a screw's line goes through, from the shapes: the holed parts on it, then the stack measured there. */
function measuredPieces(asm, builds, world, screw, ax, isFast) {
  const holed = [];
  const [lo, hi] = spanAlong(ax.box, ax.d);
  const base = V.dot(ax.o, ax.d);
  for (const i of asm.instances) {
    if (isFast.has(i.id) || !builds.get(i.part)?.mesh || !world.get(i.id)) continue;
    const r = roundsOnLine(builds.get(i.part), world.get(i.id), ax.o, ax.d).filter((q) => q.inner && base + q.s1 >= lo - TOL && base + q.s0 <= hi + TOL);
    if (r.length) holed.push({ i, r });
  }
  if (!holed.length) return { ids: [], holed: false };
  // the head is the wider end of the screw
  const n = headDirection(builds.get(asm.instances.find((x) => x.id === screw).part), world.get(screw), ax);
  const nb = V.dot(ax.o, n);
  const flip = V.dot(n, ax.d) < 0;
  const top = (h) => Math.max(...h.r.map((q) => (flip ? -q.s0 : q.s1)));
  const first = [...holed].sort((a, b) => top(b) - top(a))[0];
  const hr = first.r.reduce((a, b) => (b.r < a.r ? b : a));
  const s = top(first);
  const ids = new Set(holed.map((h) => h.i.id));
  try {
    const got = measureStack(asm, builds, world, { inst: first.i.id, o: ax.o, n, r: hr.r, s });
    const [a, b] = spanAlong(ax.box, n);
    for (const L of got.layers || []) if (!isFast.has(L.inst) && nb + L.top >= a - TOL && nb + L.bottom <= b + TOL) ids.add(L.inst);
  } catch { /* the holed parts still stand */ }
  return { ids: [...ids], holed: true };
}

/** Unit vector along the fastener's line toward its wider end (a screw's head). */
function headDirection(build, W, ax) {
  const P = build.mesh.positions;
  let lo = Infinity, hi = -Infinity;
  const pts = [];
  for (let k = 0; k < P.length; k += 3) {
    const p = V.applyMat(W, [P[k], P[k + 1], P[k + 2]]);
    const h = V.dot(V.sub(p, ax.o), ax.d);
    pts.push([h, offLine(p, ax.o, ax.d)]);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  const eps = (hi - lo) * 0.02 + 1e-6;
  const wide = (at) => Math.max(0, ...pts.filter(([h]) => Math.abs(h - at) <= eps).map(([, r]) => r));
  return wide(hi) >= wide(lo) ? ax.d : V.mul(ax.d, -1);
}

/** The mate normal of a joint's end on the parent, in world axes (as assembly.js jointTree). */
function normalOf(asm, builds, world, end) {
  try {
    const inst = asm.instances.find((i) => i.id === end.inst);
    const F = A.mateFrame(end, builds.get(inst.part), asm.parts[inst.part].part);
    return V.norm(V.applyDir(world.get(end.inst), [F[8], F[9], F[10]]));
  } catch { return UP; }
}

export function buildOrder(asm, builds, { world = null, M = null } = {}) {
  if (!asm.instances.length) return { steps: [], loose: [], info: new Map() };
  world ||= A.placeAll(asm, builds).world;
  const out = A.freeIds(asm);
  const gone = new Set(asm.instances.filter((i) => i.out).map((i) => i.id));
  const insts = asm.instances.filter((i) => !gone.has(i.id));
  const byId = new Map(insts.map((i) => [i.id, i]));
  const fast = fastenerMap(asm, builds);
  const boxes = new Map(insts.map((i) => [i.id, boxOf(builds.get(i.part), world.get(i.id) || i.place)]));
  const axes = new Map();
  for (const id of fast.keys()) if (byId.has(id) && builds.get(byId.get(id).part)?.mesh) axes.set(id, axisOf(builds.get(byId.get(id).part), world.get(id) || byId.get(id).place));

  // ---- what each fastener holds
  const links = new Map(insts.map((i) => [i.id, []]));   // inst → [{ to, joint, end (the other's end) }]
  for (const j of asm.joints) {
    if (!links.has(j.a.inst) || !links.has(j.b.inst)) continue;
    links.get(j.a.inst).push({ to: j.b.inst, joint: j, end: j.b });
    links.get(j.b.inst).push({ to: j.a.inst, joint: j, end: j.a });
  }
  /** Pieces joined to a fastener, going on through other fasteners. */
  const joinedPieces = (id) => {
    const seen = new Set([id]), found = new Set(), todo = [id];
    while (todo.length) for (const l of links.get(todo.pop())) {
      if (seen.has(l.to)) continue;
      seen.add(l.to);
      if (fast.has(l.to)) todo.push(l.to); else found.add(l.to);
    }
    return [...found];
  };
  const fids = [...fast.keys()].filter((id) => byId.has(id));
  const stacks = stacksOf(asm, fids, axes);
  const held = new Map();   // fastener id → [piece ids]
  const headOut = new Map();   // fastener id → the way it is pulled out
  for (const stack of stacks) {
    const pieces = new Set();
    const screws = stack.filter((id) => fast.get(id).kind === 'screw' && axes.get(id));
    let n = null, mid = null;
    for (const id of screws) {
      const ax = axes.get(id);
      const set = (asm.holeSets || []).find((s) => s.items.some((i) => i.insts.includes(id)));
      if (set && byId.has(set.inst)) pieces.add(set.inst);
      const got = measuredPieces(asm, builds, world, id, ax, fast);
      for (const p of got.ids) pieces.add(p);
      n = headDirection(builds.get(byId.get(id).part), world.get(id), ax);
    }
    if (!pieces.size) for (const id of stack) for (const p of joinedPieces(id)) pieces.add(p);
    if (!pieces.size && M) {
      const pairs = stack.flatMap((f) => insts.filter((i) => !fast.has(i.id)).map((i) => [f, i.id]));
      try {
        for (const r of A.interference(asm, builds, world, M, { touch: true, pairs })) {
          if (r.kind !== 'touch' && r.kind !== 'thread' && r.kind !== 'thread-depth' && r.kind !== 'overlap') continue;
          for (const [f, p] of [[r.a, r.b], [r.b, r.a]]) if (stack.includes(f) && byId.has(p) && !fast.has(p)) pieces.add(p);
        }
      } catch { /* no contacts: the fastener stays loose */ }
    }
    // the middle of the whole stack along its line: what lies above it comes off upward, what lies below downward
    const ref = n || axes.get(stack.find((id) => axes.get(id)))?.d || null;
    if (ref) { const spans = stack.filter((id) => axes.get(id)).map((id) => spanAlong(axes.get(id).box, ref)); mid = (Math.min(...spans.map((s) => s[0])) + Math.max(...spans.map((s) => s[1]))) / 2; }
    for (const id of stack) {
      held.set(id, [...pieces].filter((p) => byId.has(p) && !gone.has(p)));
      let dir = ref || UP;
      if (ref && fast.get(id).kind !== 'screw') {
        const c = V.dot(centre(boxes.get(id)), ref);
        const solo = !n && held.get(id).length;
        const at = solo ? held.get(id).reduce((s, p) => s + V.dot(centre(boxes.get(p)), ref), 0) / held.get(id).length : mid;
        dir = c >= at - 1e-9 ? ref : V.mul(ref, -1);
      }
      headOut.set(id, dir);
    }
  }
  const fastenerRec = (id) => {
    const dir = headOut.get(id) || UP, [lo, hi] = spanAlong(boxes.get(id), dir);
    return { inst: id, kind: fast.get(id).kind, name: fast.get(id).name, out: dir, len: hi - lo };
  };

  // ---- levels: the pieces and sub-assemblies of one group, in the order the joints give
  const subsOf = (gid) => (asm.subs || []).filter((g) => (g.parent || null) === gid);
  const groupChain = (inst) => {   // [outermost … own group]
    const chain = [];
    for (let g = inst.sub ? (asm.subs || []).find((x) => x.id === inst.sub) : null, k = 0; g && k < 20; g = g.parent ? asm.subs.find((x) => x.id === g.parent) : null, k++) chain.unshift(g.id);
    return chain;
  };
  const chains = new Map(insts.map((i) => [i.id, groupChain(i)]));
  const loose = [];

  function level(gid, depth) {
    // unit of an instance at this level: itself, or the child group it lies in
    const unitOf = (id) => {
      const c = chains.get(id);
      if (!c) return null;
      if (gid === null) return c.length ? 'g:' + c[0] : id;
      const k = c.indexOf(gid);
      if (k < 0) return null;
      return c.length > k + 1 ? 'g:' + c[k + 1] : id;
    };
    const units = new Map();   // unit → member ids
    for (const i of insts) { const u = unitOf(i.id); if (u) (units.get(u) || units.set(u, []).get(u)).push(i.id); }
    const isFastUnit = (u) => !u.startsWith('g:') && fast.has(u);
    const pieceUnits = [...units.keys()].filter((u) => !isFastUnit(u));
    const unitBox = (u) => units.get(u).map((id) => boxes.get(id)).reduce((a, b) => ({ min: [0, 1, 2].map((c) => Math.min(a.min[c], b.min[c])), max: [0, 1, 2].map((c) => Math.max(a.max[c], b.max[c])) }));
    const unitName = (u) => (u.startsWith('g:') ? asm.subs.find((g) => g.id === u.slice(2))?.name || u : byId.get(u).name);
    // unit graph: direct joints (and rigid groups), then through fasteners
    const near = new Map([...units.keys()].map((u) => [u, []]));
    for (const [id, list] of links) {
      const u = unitOf(id);
      if (!u) continue;
      for (const l of list) { const w = unitOf(l.to); if (w && w !== u) near.get(u).push({ to: w, joint: l.joint, from: id, at: l.to }); }
    }
    for (const x of heldTies(asm)) {   // rigid groups and the ties inside a sub-assembly
      const a = unitOf(x.a), b = unitOf(x.b);
      if (a && b && a !== b) { near.get(a)?.push({ to: b, joint: null }); near.get(b)?.push({ to: a, joint: null }); }
    }
    const childrenOf = (u) => {
      const found = new Map(), seen = new Set([u]), todo = [u];
      while (todo.length) {
        const cur = todo.shift();
        for (const l of near.get(cur)) {
          if (isFastUnit(l.to)) { if (!seen.has(l.to)) { seen.add(l.to); todo.push(l.to); } continue; }
          if (l.to === u) continue;
          if (!found.has(l.to) || (!found.get(l.to).joint && cur === u)) found.set(l.to, cur === u ? l : { to: l.to, joint: null });
        }
      }
      return [...found.values()];
    };
    const first = gid === null ? unitOf(insts[0].id) : unitOf(asm.subs.find((g) => g.id === gid)?.root) || pieceUnits[0];
    const order = [];   // [{ unit, parent, joint, dir }]
    const placed = new Set();
    const queue = [];
    const put = (e) => { placed.add(e.unit); order.push(e); queue.push(e.unit); };
    const down = V.mul(UP, -1);
    if (first && !isFastUnit(first)) put({ unit: first, parent: null, joint: null, dir: down });
    while (queue.length) {
      const u = queue.shift();
      const kids = childrenOf(u).filter((l) => !placed.has(l.to))
        .sort((a, b) => unitBox(a.to).min[1] - unitBox(b.to).min[1] || cmpName(unitName(a.to), unitName(b.to)));
      for (const l of kids) {
        let dir = down;
        if (l.joint) dir = V.mul(normalOf(asm, builds, world, l.joint.a.inst === l.from ? l.joint.a : l.joint.b), -1);
        put({ unit: l.to, parent: u, joint: l.joint, dir, from: l.from });
      }
    }
    // copies made by a pattern, a mirror or a hole set, and parts held by a placement, follow what they repeat
    const source = (u) => {
      if (u.startsWith('g:')) return null;
      const i = byId.get(u);
      if (i.pat) return asm.patterns?.find((p) => p.id === i.pat)?.source;
      if (i.mir) return asm.mirrors?.find((m) => m.id === i.mir)?.source;
      return null;
    };
    for (const u of pieceUnits) {
      const s = source(u);
      if (!s || placed.has(u)) continue;
      const k = order.findIndex((e) => e.unit === unitOf(s));
      if (k < 0) continue;
      placed.add(u);
      order.splice(k + 1, 0, { unit: u, parent: order[k].parent, joint: order[k].joint, dir: order[k].dir });
    }
    for (const u of pieceUnits.filter((x) => !placed.has(x)).sort((a, b) => cmpName(unitName(a), unitName(b)))) {
      placed.add(u);
      order.push({ unit: u, parent: null, joint: null, dir: down, guess: units.get(u).every((id) => out.has(id)) });
    }
    // steps
    const steps = [];
    for (const e of order) {
      if (e.unit.startsWith('g:')) {
        const g = e.unit.slice(2);
        steps.push({ adds: units.get(e.unit), fasteners: [], onto: e.parent ? units.get(e.parent)[0] : null, dir: e.dir, joint: e.joint?.id, sub: g, inner: depth < 12 ? level(g, depth + 1) : [], unit: e.unit, ...(e.guess ? { guess: true } : {}) });
        continue;
      }
      const part = JSON.stringify(asm.parts[byId.get(e.unit).part].part);
      const last = steps[steps.length - 1];
      if (last && !last.sub && e.parent && last.parentUnit === e.parent && last.jointType === (e.joint?.type || null) && !!last.guess === !!e.guess && last.partKey === part) {
        last.adds.push(e.unit);
        if (V.len(V.sub(e.dir, last.dir)) > 1e-6) (last.dirs ||= {})[e.unit] = e.dir;
        continue;
      }
      steps.push({ adds: [e.unit], fasteners: [], onto: e.parent ? (e.joint ? (e.joint.a.inst === e.from ? e.joint.a.inst : e.joint.b.inst) : units.get(e.parent)[0]) : null,
        dir: e.dir, joint: e.joint?.id, parentUnit: e.parent, jointType: e.joint?.type || null, partKey: part, ...(e.guess ? { guess: true } : {}) });
    }
    // fasteners of this level: the step of the last piece they hold
    const stepOfUnit = new Map();
    steps.forEach((s, k) => { if (s.sub) stepOfUnit.set(s.unit, k); else for (const id of s.adds) stepOfUnit.set(id, k); });
    const lost = [];
    for (const u of units.keys()) {
      if (!isFastUnit(u)) continue;
      const ks = (held.get(u) || []).map((p) => stepOfUnit.get(unitOf(p))).filter((k) => k !== undefined);
      if (ks.length) steps[Math.max(...ks)].fasteners.push(fastenerRec(u));
      else if (!(held.get(u) || []).length) lost.push(u);
    }
    if (lost.length) { loose.push(...lost); steps.push({ adds: [], fasteners: lost.map(fastenerRec), onto: null, dir: down, loose: true }); }
    for (const s of steps) {
      s.fasteners.sort((a, b) => ({ washer: 0, screw: 1, nut: 2 }[a.kind] - { washer: 0, screw: 1, nut: 2 }[b.kind]) || cmpName(byId.get(a.inst).name, byId.get(b.inst).name));
      delete s.unit; delete s.parentUnit; delete s.jointType; delete s.partKey;
    }
    return steps;
  }

  const steps = level(null, 0);
  // a fastener whose pieces all lie at other levels (held pieces inside a sub-assembly it is not part of) is counted above
  const info = new Map();
  const walk = (list) => { for (const s of list) { for (const f of s.fasteners) info.set(f.inst, { ...f, fastener: true }); for (const id of s.adds) if (!s.sub) info.set(id, { inst: id, dir: s.dirs?.[id] || s.dir, onto: s.onto, guess: !!s.guess }); if (s.inner) walk(s.inner); } };
  walk(steps);
  return { steps, loose, info };
}

// ---------------------------------------------------------------- the person's own order

/** The order as it is kept in the file. */
export const storedOrder = (steps) => ({
  edited: true,
  steps: steps.map((s) => ({
    adds: [...s.adds], fasteners: s.fasteners.map((f) => f.inst),
    ...(s.sub ? { sub: s.sub } : {}), ...(s.loose ? { loose: true } : {}), ...(s.title ? { title: s.title } : {}), ...(s.note ? { note: s.note } : {}), ...(s.how ? { how: s.how } : {}),
  })),
});

/** The kept order with the parts as they are now: removed ones drop out, new ones go at the end. */
export function reconcile(saved, fresh, asm) {
  const have = new Set(fresh.info.keys());
  const subStep = new Map(fresh.steps.filter((s) => s.sub).map((s) => [s.sub, s]));
  for (const s of fresh.steps) if (s.sub) for (const id of s.adds) have.add(id);
  const taken = new Set();
  let removed = 0;
  const steps = [];
  for (const s of saved.steps) {
    const mark = (id) => (have.has(id) && !taken.has(id) ? (taken.add(id), true) : false);
    const extra = { ...(s.title ? { title: s.title } : {}), ...(s.note ? { note: s.note } : {}), ...(s.how ? { how: s.how } : {}) };
    removed += [...s.adds, ...s.fasteners].filter((id) => !asm.instances.some((i) => i.id === id)).length;
    if (s.sub && subStep.has(s.sub)) {
      const now = subStep.get(s.sub);
      for (const id of now.adds) taken.add(id);
      const fasteners = s.fasteners.filter(mark).map((id) => fresh.info.get(id)).filter(Boolean);
      steps.push({ ...now, fasteners, ...extra });
      continue;
    }
    const adds = s.adds.filter(mark);
    const fasteners = s.fasteners.filter(mark).map((id) => ({ ...(fresh.info.get(id) || { inst: id, out: UP, len: 1 }), inst: id }));
    if (!adds.length && !fasteners.length) continue;
    const at = fresh.info.get(adds[0]);
    const dirs = {};
    for (const id of adds) { const d = fresh.info.get(id)?.dir; if (d) dirs[id] = d; }
    steps.push({ adds, fasteners, onto: at?.onto || null, dir: at?.dir || [0, -1, 0], dirs, ...(s.loose ? { loose: true } : {}), ...(at?.guess ? { guess: true } : {}), ...extra });
  }
  // what is new since: the fresh steps, cut down to the new pieces
  const added = [];
  for (const s of fresh.steps) {
    const adds = s.sub ? (s.adds.every((id) => !taken.has(id)) ? s.adds : []) : s.adds.filter((id) => !taken.has(id));
    const fasteners = s.fasteners.filter((f) => !taken.has(f.inst));
    if (!adds.length && !fasteners.length) continue;
    added.push(...adds, ...fasteners.map((f) => f.inst));
    for (const id of [...adds, ...fasteners.map((f) => f.inst)]) taken.add(id);
    steps.push({ ...s, adds, fasteners, added: true });
  }
  // parts that joined a sub-assembly since are inside its step already
  return { steps, added: added.length, removed };
}

/** The steps in the order they are walked: a sub-assembly's own steps first, then the step that puts it on. */
export function frames(steps) {
  const out = [];
  const walk = (list, depth, top, sub) => {
    const before = [];
    list.forEach((s, k) => {
      const t = top === null ? k : top;
      if (s.sub) walk(s.inner || [], depth + 1, t, s.sub);
      out.push({ step: s, top: t, inner: depth > 0, sub, depth, prior: [...before] });
      before.push(...s.adds, ...s.fasteners.map((f) => f.inst));
    });
  };
  walk(steps, 0, null, null);
  return out;
}

/** Warnings for a changed order: a step that comes before the piece it sits on → [{ step: index, onto: instance id }]. */
export function outOfOrder(steps) {
  const at = new Map();
  steps.forEach((s, k) => { for (const id of s.adds) at.set(id, k); });
  return steps.map((s, k) => ({ step: k, onto: s.onto, at: at.get(s.onto) })).filter((x) => x.onto && x.at !== undefined && x.at > x.step).map(({ step, onto }) => ({ step, onto }));
}

/** How far a piece is drawn pulled out: 1.25 × its own extent along the way it comes in (plus a small gap). */
export function pullOf(box, dir) {
  const [lo, hi] = spanAlong(box, dir);
  const size = V.len(V.sub(box.max, box.min));
  return 1.25 * (hi - lo) + size * 0.05;
}

/**
 * Where the step's pieces are drawn at t (0 = pulled out, 1 = in place) → Map(inst → [dx,dy,dz]). Pieces slide in during the first
 * part of t, their fasteners after them.
 */
export function walkOffsets(step, boxes, t) {
  const out = new Map();
  const hasF = step.fasteners.length > 0, hasP = step.adds.length > 0;
  const split = hasF && hasP ? 0.6 : hasP ? 1 : 0;
  const p = split ? Math.min(1, t / split) : 1;
  const f = split < 1 ? Math.max(0, Math.min(1, (t - split) / (1 - split))) : 0;
  const all = step.adds.map((id) => boxes.get(id)).filter(Boolean);
  let shared = null;
  if (step.sub && all.length) {   // a sub-assembly moves as one piece
    const box = all.reduce((a, b) => ({ min: [0, 1, 2].map((c) => Math.min(a.min[c], b.min[c])), max: [0, 1, 2].map((c) => Math.max(a.max[c], b.max[c])) }));
    shared = V.mul(step.dir, -pullOf(box, step.dir) * (1 - p));
  }
  const pieces = [];
  for (const id of step.adds) {
    const box = boxes.get(id);
    if (!box) continue;
    const dir = step.dirs?.[id] || step.dir || [0, -1, 0];
    const o = shared || V.mul(dir, -pullOf(box, dir) * (1 - p));
    out.set(id, o);
    pieces.push(o);
  }
  for (const x of step.fasteners) {
    const box = boxes.get(x.inst);
    if (!box) continue;
    const own = V.mul(x.out, pullOf(box, x.out) * (1 - f));
    // it rides above the piece it goes through, when that piece comes from the same side
    const ride = pieces.find((o) => V.dot(o, x.out) > 1e-9);
    out.set(x.inst, ride ? V.add(own, ride) : own);
  }
  return out;
}

export const boxesOf = (asm, builds, world) => new Map(asm.instances.map((i) => [i.id, boxOf(builds.get(i.part), world.get(i.id) || i.place)]));
