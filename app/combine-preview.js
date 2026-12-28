/* SPDX-License-Identifier: Apache-2.0 */
/**
 * combine-preview.js — 0.16 MW.1152: what a Combine (or a ready shape's Cut / Intersect) will join, cut away or keep, drawn before the
 * step is applied. DOM-free; works on triangle solids with the mesh kernel (manifold-3d). The exact result is the truth: this never feeds the build.
 *
 *   previewParts(M, target, tools, op, keep, opts) → { added, removed, kept, tooLarge?, empty?, tris }
 *       target, tools[i]  { positions, indices } (mm)
 *       op                'join' | 'cut' | 'intersect'
 *       added             Join: the tools outside the target.   removed: Cut: target ∩ tools; Intersect: target − (target ∩ tools)
 *       kept              Intersect: target ∩ every tool.        empty: the part that should have shown is nothing (a word for the panel)
 *       tooLarge          the triangles handed in are over the budget: nothing is computed ({ tooLarge: true, tris })
 *   previewCombine(M, targets[], tools, op, keep, opts) → { parts: [{ kind, positions, indices }], empty?, tooLarge?, tris }   (MW.1779)
 *       several targets: a cut or intersect shows each target's own result, a join folds the other targets in like tools;
 *       opts.keepTarget adds each target as an 'original' ghost; a tool that goes away is a 'tool' outline
 *   meshVolume(mesh) → mm³ (signed sum, so a solid reads positive)
 *   PREVIEW_BUDGET    triangles handed to the kernel in all (300,000: two 200,000-triangle bodies took 1.7 s in Node, so they get the plain see-through words; measured in tools/partcraft-test/test-combine-preview.mjs)
 *   PREVIEW_MIN_SHARE pieces smaller than this share of the smaller body are dropped (slivers of bodies that only touch)
 *   makeAsker(run, ms) a trailing-edge, newest-wins asker: ask(args) calls run at most every `ms`; an older answer is dropped
 */
export const PREVIEW_BUDGET = 300000;
export const PREVIEW_MIN_SHARE = 1e-6;
export const PREVIEW_MS = 150;

export function meshVolume(m) {
  if (!m || !m.indices) return 0;
  const P = m.positions, I = m.indices;
  let v = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    v += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
  }
  return v;
}
const triCount = (m) => (m?.indices ? m.indices.length / 3 : 0);

function toSolid(M, m, own) {
  const mesh = new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(m.positions), triVerts: Uint32Array.from(m.indices) });
  mesh.merge();
  const s = new M.Manifold(mesh);
  own.push(s);
  return s;
}
function fromSolid(s) {
  const g = s.getMesh();
  const n = g.numProp, out = new Float32Array((g.vertProperties.length / n) * 3);
  for (let i = 0; i < out.length / 3; i++) { out[3 * i] = g.vertProperties[i * n]; out[3 * i + 1] = g.vertProperties[i * n + 1]; out[3 * i + 2] = g.vertProperties[i * n + 2]; }
  return { positions: out, indices: Uint32Array.from(g.triVerts) };
}

export function previewParts(M, target, tools, op, keep = false, opts = {}) {
  const budget = opts.budget ?? PREVIEW_BUDGET;
  const tris = triCount(target) + tools.reduce((n, m) => n + triCount(m), 0);
  if (tris > budget) return { added: null, removed: null, kept: null, tooLarge: true, tris };
  const own = [];
  const grab = (s) => { own.push(s); return s; };
  try {
    const T = toSolid(M, target, own);
    const tl = tools.map((m) => toSolid(M, m, own));
    const smallest = Math.min(Math.abs(meshVolume(target)), ...tools.map((m) => Math.abs(meshVolume(m)))) || 0;
    const floor = smallest * (opts.share ?? PREVIEW_MIN_SHARE);
    const pick = (s) => { if (!s || s.isEmpty() || s.volume() <= Math.max(floor, 0)) return null; return fromSolid(s); };
    const union = (list) => list.length === 1 ? list[0] : grab(M.Manifold.union(list));
    const out = { added: null, removed: null, kept: null, tris };
    if (!tl.length) return { ...out, empty: true };
    const U = union(tl);
    if (op === 'join') out.added = pick(grab(U.subtract(T)));
    else if (op === 'cut') out.removed = pick(grab(T.intersect(U)));
    else {
      let I = T;
      for (const s of tl) I = grab(I.intersect(s));
      out.kept = pick(I);
      out.removed = pick(grab(T.subtract(I)));
    }
    out.empty = !(out.added || out.removed || out.kept);
    if (op === 'intersect' && !out.kept) out.empty = true;
    return out;
  } finally {
    for (const s of own) { try { s.delete(); } catch { /* already freed */ } }
  }
}

/** MW.1779: the preview of a Combine with one or more targets, as the parts the view draws. */
export function previewCombine(M, targets, tools, op, keep = false, opts = {}) {
  const tris = [...targets, ...tools].reduce((n, m) => n + triCount(m), 0);
  if (tris > (opts.budget ?? PREVIEW_BUDGET)) return { parts: [], tooLarge: true, tris };
  if (!targets.length || !tools.length) return { parts: [], empty: true, tris };
  const each = op === 'join' ? [previewParts(M, targets[0], [...targets.slice(1), ...tools], op, keep, { ...opts, budget: Infinity })]
    : targets.map((tg) => previewParts(M, tg, tools, op, keep, { ...opts, budget: Infinity }));
  const parts = [];
  for (const r of each) for (const kind of ['added', 'removed', 'kept']) if (r[kind]) parts.push({ kind, ...r[kind] });
  if (op !== 'join' && !keep) for (const m of tools) parts.push({ kind: 'tool', ...m });   // the tool goes away: a thin outline
  if (opts.keepTarget) for (const m of targets) parts.push({ kind: 'original', ...m });
  return { parts, tris, empty: op === 'intersect' ? each.some((r) => r.empty) : each.every((r) => r.empty) };
}

/** The newest ask wins: at most one run per `ms`, a late answer to an old ask is dropped (run may be async). */
export function makeAsker(run, ms = PREVIEW_MS, timers = { set: (f, d) => setTimeout(f, d), clear: (h) => clearTimeout(h), now: () => performance.now() }) {
  let seq = 0, handle = null, last = -Infinity, stopped = false;
  const fire = async (args, mine) => {
    last = timers.now();
    try { const r = await run(...args); if (mine === seq && !stopped) return r; } catch (e) { if (mine === seq && !stopped) throw e; }
    return undefined;
  };
  return {
    ask(...args) {
      seq++; stopped = false;
      const mine = seq;
      if (handle !== null) timers.clear(handle);
      const wait = Math.max(0, ms - (timers.now() - last));
      return new Promise((res, rej) => { handle = timers.set(() => { handle = null; fire(args, mine).then(res, rej); }, wait); });
    },
    stop() { stopped = true; seq++; if (handle !== null) { timers.clear(handle); handle = null; } },
  };
}
