/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-flats.js — 0.16 MW.1768: finishing of every flat floor of the part, with nothing to pick (DOM-free).
 *
 *   floorArea(model, face, d) → {z, loops, core, open}   where the tool centre may go on floor `face`, d = tool radius + wall stock
 *   opFlats(op, ctx, P)                                   (registered in cam-paths.js)
 *
 * A floor is a flat face looking up the tool axis. Its outline is split into wall sides (the part rises just outside: the
 * tool centre stays d away) and open sides (the part falls away or ends: the centre goes up to the edge, so the tool runs
 * over it by half its width). Passes follow the allowed area inward. A floor the tool cannot reach from above is left
 * out and named in the operation's note. Flat and bull-nose end mills.
 */
import * as O from './cam-offset.js';
import { Dropper, finishHeights } from './cam-finish.js';
import { t } from './i18n.js';

const hyp = Math.hypot;
const left = (v) => [-v[1], v[0]];

/** Just outside a floor's outline at parameter u of prim p (outer loops run counter-clockwise, holes clockwise). */
const outside = (p, u, off) => { const q = O.pointAt(p, u), tg = O.tangentAt(p, u); return [q[0] + tg[1] * off, q[1] - tg[0] * off]; };

/** Split prim p where `good(u)` changes → [{prim, good}]. */
function splitWhere(p, good, ds) {
  const L = O.lengthOf(p), n = Math.max(3, Math.min(2000, Math.ceil(L / ds)));
  const at = (k) => (k + 0.5) / n;
  const cuts = [], flags = [good(at(0))];
  for (let k = 1; k < n; k++) {
    const g = good(at(k));
    if (g === flags[flags.length - 1]) continue;
    let a = at(k - 1), b = at(k);
    for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (good(m) === g) b = m; else a = m; }
    cuts.push((a + b) / 2); flags.push(g);
  }
  if (!cuts.length) return [{ prim: p, good: flags[0] }];
  const ends = [0, ...cuts, 1], out = [];
  for (let i = 0; i + 1 < ends.length; i++) if ((ends[i + 1] - ends[i]) * L > 1e-6) out.push({ prim: O.subPrim(p, ends[i], ends[i + 1]), good: flags[i] });
  return out;
}

export function floorArea(model, face, d) {
  const { z, loops } = model.faceLoops(face);
  const rise = z + Math.max(model.tol * 4, 0.005);
  const walls = [], open = [];
  for (const loop of loops) for (const p of loop) {
    for (const s of splitWhere(p, (u) => { const q = outside(p, u, 0.05); return model.heightAt(q[0], q[1]) > rise; }, 0.5)) (s.good ? walls : open).push(s.prim);
  }
  if (!walls.length) return { z, loops, core: loops, open };
  const raw = [...open];
  const corners = [];
  for (const p of walls) {
    if (p.k === 'L') { const n0 = left(O.tangentAt(p, 0)); raw.push(O.line([p.s[0] + n0[0] * d, p.s[1] + n0[1] * d], [p.e[0] + n0[0] * d, p.e[1] + n0[1] * d])); }
    else { const r = p.sw > 0 ? p.r - d : p.r + d; if (r > 1e-9) raw.push(O.arc(p.c, r, p.a0, p.sw)); }
    for (const v of [p.s, p.e]) if (!corners.some((c) => O.dist(c, v) < 1e-6)) corners.push(v);
  }
  for (const c of corners) raw.push(O.circle(c, d, false));
  const kept = [], mids = [];
  for (const piece of O.splitAll(raw)) {
    if (O.lengthOf(piece) < 1e-6) continue;
    const m = O.pointAt(piece, 0.5);
    if (O.distToLoops(m, [walls], d - 1e-6) < d - 1e-6) continue;
    if (!open.some((p) => O.distToPrim(m, p) < 1e-6) && !O.inside(loops, m)) continue;
    if (mids.some((q) => O.dist(q, m) < 1e-5)) continue;
    mids.push(m); kept.push(piece);
  }
  const core = O.chain(kept).filter((l) => l.length && Math.abs(O.loopArea(l)) > 1e-6);
  return { z, loops, core, open };
}

/** The parts of a closed loop where `good(point)` holds → [{prims, closed}]. */
function goodRuns(loop, good, ds) {
  const parts = loop.flatMap((p) => splitWhere(p, (u) => good(O.pointAt(p, u)), ds));
  if (parts.every((x) => x.good)) return [{ prims: loop, closed: true }];
  const first = parts.findIndex((x) => !x.good);
  const runs = [];
  let cur = [];
  for (let i = 1; i <= parts.length; i++) {
    const x = parts[(first + i) % parts.length];
    if (x.good) cur.push(x.prim);
    else if (cur.length) { runs.push({ prims: cur, closed: false }); cur = []; }
  }
  return runs;
}

export function opFlats(op, ctx, P) {
  const { model, tool, sp } = ctx;
  const p = op.params;
  if (tool.kind !== 'flat' && tool.kind !== 'bull') throw new Error(t('mfg.flats.tool'));
  const D = tool.d, R = D / 2, d = R + p.leave;
  const h = finishHeights(op, ctx);
  const flatPart = tool.kind === 'bull' ? Math.max(D - 2 * tool.cornerR, 0.3 * D) : D;
  const step = p.stepover * flatPart;
  // a last look at every move against the whole model: the tool, a hair smaller than the wall room, must not be lifted
  const dr = new Dropper(model, { ...tool, d: Math.max(0.1, D + 2 * p.leave - 0.2) });
  const P3 = model.mesh.positions, I = model.mesh.indices, TF = model.mesh.triFace;
  const zText = (z) => String(+z.toFixed(3));
  let floors = [];
  model.faces.forEach((f, i) => {
    if (!model.isFloor(f)) return;
    const z = f.o[2];
    if (z < h.floor - model.tol) return;
    let covered = true;
    for (let k = 0; covered && k < TF.length; k++) {
      if (TF[k] !== i) continue;
      const a = I[k * 3] * 3, b = I[k * 3 + 1] * 3, c = I[k * 3 + 2] * 3;
      // the middle of the triangle and points near its corners: a floor partly open is kept
      for (const [u, v] of [[1 / 3, 1 / 3], [0.9, 0.05], [0.05, 0.9], [0.05, 0.05]]) {
        const x = P3[a] * (1 - u - v) + P3[b] * u + P3[c] * v, y = P3[a + 1] * (1 - u - v) + P3[b + 1] * u + P3[c + 1] * v;
        if (!(model.heightAt(x, y) > z + 0.01)) { covered = false; break; }
      }
    }
    floors.push({ i, z, covered });
  });
  floors.sort((a, b) => b.z - a.z);
  if (!floors.length) { ctx.warn(t('mfg.flats.none')); return; }
  const left_out = [], narrow = [], partly = [];
  let done = 0, passes = 0, deep = false;

  const clearAt = (q, z) => dr.tip(q[0], q[1]) <= z + 0.01;
  const clearLine = (a, b, z) => {
    const n = Math.max(1, Math.ceil(hyp(b[0] - a[0], b[1] - a[1]) / 0.5));
    for (let k = 0; k <= n; k++) if (!clearAt([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], z)) return false;
    return true;
  };

  /** Down to the start of a run: straight on at depth when close and clear, else in from an open side, else down a ramp. */
  const enter = (run, z, zc, area) => {
    const s = run.prims[0].s;
    if (P.pos && Math.abs(P.pos[2] - zc) < 1e-9) {
      const from = [P.pos[0], P.pos[1]], L = hyp(s[0] - from[0], s[1] - from[1]);
      if (L <= D && clearLine(from, s, z)) { P.feed(s[0], s[1], zc, sp.feed); return; }
    }
    const go = (q) => {
      if (P.pos) { P.rapidZ(h.retract); P.rapid(q[0], q[1], h.retract); } else { P.rapid(q[0], q[1], h.clearance); P.rapidZ(h.retract); }
    };
    const onOpen = area.open.find((e) => O.distToPrim(s, e) < 1e-5);
    if (onOpen) {
      const u = O.closestOnPrim(s, onOpen).t, out = outside(onOpen, u, R + p.leave + 1);
      // off the open side, past the floor: clear of the part, and nothing of the part higher than the floor on the way in
      if (!(model.heightAt(out[0], out[1]) > z - 0.01) && clearLine(out, s, z)) {
        go(out); P.rapidZ(Math.min(h.retract, zc + p.feedHeight)); P.feedZ(zc, sp.plunge); P.feed(s[0], s[1], zc, sp.feed);
        return;
      }
    }
    const L = O.loopLength(run.prims), zTop = Math.min(h.retract, zc + p.feedHeight);
    go(s); P.rapidZ(zTop);
    if (L < 0.5) { P.feedZ(zc, sp.plunge); return; }
    const need = (zTop - zc) / Math.tan((p.rampAngle * Math.PI) / 180);
    let laps = Math.max(1, Math.ceil(need / L - 1e-9));
    if (laps > 500) { P.feedZ(zc, sp.plunge); return; }
    if (!run.closed && laps % 2) laps++;   // there and back, so the ramp ends at the start
    const back = O.reverseLoop(run.prims);
    for (let k = 0; k < laps; k++) P.ramp(run.closed || !(k % 2) ? run.prims : back, zTop + ((zc - zTop) * k) / laps, zTop + ((zc - zTop) * (k + 1)) / laps, sp.ramp);
  };

  for (let at = 0; at < floors.length;) {
    let end = at;
    while (end < floors.length && floors[at].z - floors[end].z < model.tol) end++;
    const level = floors.slice(at, end);
    at = end;
    const ready = [];
    for (const f of level) {
      if (f.covered) { left_out.push(zText(f.z)); continue; }
      const area = floorArea(model, f.i, d);
      if (!area.core.length) { narrow.push(zText(f.z)); continue; }
      ready.push(area);
    }
    // the floors at one height, nearest next
    while (ready.length) {
      let bi = 0, bd = Infinity;
      if (P.pos) ready.forEach((a, k) => { for (const l of a.core) { const dd = hyp(l[0].s[0] - P.pos[0], l[0].s[1] - P.pos[1]); if (dd < bd) { bd = dd; bi = k; } } });
      const area = ready.splice(bi, 1)[0];
      const zc = area.z + p.leaveAxial;
      const levels = [area.core];
      for (let k = 1; k < 5000; k++) { const ls = O.offsetRegion(area.core, k * step); if (!ls.length) break; levels.push(ls); }
      // an open side: from the outside in; walls all round: from the middle out, the wall pass last
      const hasOpen = area.open.length && area.core.some((l) => l.some((q) => area.open.some((e) => O.distToPrim(O.pointAt(q, 0.5), e) < 1e-5)));
      if (!hasOpen) levels.reverse();
      let cut = 0, lost = false;
      for (const loops of levels) {
        const todo = loops.slice();
        while (todo.length) {
          let li = 0, ld = Infinity;
          if (P.pos) todo.forEach((l, k) => { const n = O.startNearest(l, [P.pos[0], P.pos[1]]).loop[0].s; const dd = hyp(n[0] - P.pos[0], n[1] - P.pos[1]); if (dd < ld) { ld = dd; li = k; } });
          let loop = todo.splice(li, 1)[0];
          if (P.pos) loop = O.startNearest(loop, [P.pos[0], P.pos[1]]).loop;
          const runs = goodRuns(loop, (q) => clearAt(q, area.z), 0.5);
          if (runs.length !== 1 || !runs[0].closed) lost = true;
          for (const run of runs) {
            if (O.loopLength(run.prims) < 0.01) continue;
            enter(run, area.z, zc, area);
            P.loop(run.prims, zc, sp.feed);
            cut++; passes++;
            const s = run.prims[0].s;
            if (ctx.stockAt(s[0], s[1], R) - zc > D * 0.5) deep = true;
          }
        }
      }
      if (!cut) left_out.push(zText(area.z));
      else { done++; if (lost) partly.push(zText(area.z)); }
    }
  }
  if (left_out.length) ctx.warn(t('mfg.flats.covered', { z: left_out.join(', ') }));
  if (narrow.length) ctx.warn(t('mfg.flats.narrow', { z: narrow.join(', ') }));
  if (partly.length) ctx.warn(t('mfg.flats.partly', { z: partly.join(', ') }));
  if (P.pos) P.rapidZ(h.clearance);
  if (deep) ctx.warn(t('mfg.finish.rough_first'));
  ctx.info.floors = done; ctx.info.passes = passes; ctx.info.stepover = step; ctx.info.leftOut = left_out.length + narrow.length;
}

export const FLAT_OPS = { flats: opFlats };
