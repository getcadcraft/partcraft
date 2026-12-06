/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-text-stencil.js — stencil bridges on sketch text (0.13 MW.37; DOM-free, 64-bit maths, no dependency).
 *
 * A letter with an inside (o, a, b, d, e, 8 …) cut through a plate drops its middle out. A bridge is a strip of the typed width
 * across the letter's stroke, from the inside to the outside, that is left as material: the letter outline then goes round the
 * strip, so outer outline and inside become ONE loop (one bridge) or two loops (two bridges, the stroke in two pieces).
 *
 *   text record: stencil = { width, count: 1 | 2, angle, height? }   (absent = off)
 *     width   the bar's width, mm, measured across the bar
 *     count   bars per inside: 1 (where the stroke is thinnest, on the better side) or 2 (one on each side)
 *     angle   degrees: the direction the bars run, in the text's own frame (0 = up and down, 90 = sideways)
 *     height  the bar's height from the far side of a Cut, mm (empty = the whole thickness), see the Cut in brep.js
 *
 *   stencilLoops(flatLoops, { width, count, angle }) → { loops, bars, bridged, skipped, reasons }
 *     loops  flat loops [[x0, y0, x1, y1 …] …] (outer outlines counter-clockwise, no holes left where a bridge was made)
 *     bars   the bars themselves (strip ∩ letter) as flat loops, counter-clockwise, for a bar height shorter than the plate
 *     bridged / skipped   insides bridged / left as they are (each with a plain reason in `reasons`)
 */

const r4 = (v) => Math.round(v * 1e4) / 1e4;
const SAMPLES = 41, TRIES = 8;

function area(p) { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; }

function inside(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

/** Does the closed loop cross itself (proper crossings; touching ends are not counted)? */
export function selfCrossing(p) {
  const n = p.length, o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = p[j], d = p[(j + 1) % n];
      const o1 = o(a, b, c), o2 = o(a, b, d), o3 = o(c, d, a), o4 = o(c, d, b);
      if (((o1 > 1e-9 && o2 < -1e-9) || (o1 < -1e-9 && o2 > 1e-9)) && ((o3 > 1e-9 && o4 < -1e-9) || (o3 < -1e-9 && o4 > 1e-9))) return true;
    }
  }
  return false;
}

/** Crossings of the line u = u0 with a loop: [{ seg, t, v }] (half-open rule, so a vertex counts once). */
function cross(loop, u0) {
  const out = [];
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length];
    if ((a[0] < u0) === (b[0] < u0)) continue;
    const t = (u0 - a[0]) / (b[0] - a[0]);
    out.push({ seg: i, t, v: a[1] + t * (b[1] - a[1]) });
  }
  return out;
}

/** Best candidate bar position on one side (sg = +1 or -1) for hole H of family `fam` (outer first): [{ s, cost, ... }]. */
function candidates(hole, fam, sg, w) {
  let u0 = Infinity, u1 = -Infinity;
  for (const q of hole) { u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); }
  if (!(u1 - u0 > w)) return null;
  const list = [];
  const probe = (u) => {
    const h = cross(hole, u).sort((a, b) => sg * b.v - sg * a.v)[0];
    if (!h) return null;
    let best = null;
    fam.forEach((loop, k) => { for (const c of cross(loop, u)) if (sg * c.v > sg * h.v + 1e-9 && (!best || sg * c.v < sg * best.c.v)) best = { c, k }; });
    if (!best || best.k !== 0) return null;   // the first thing beyond the inside must be the letter's own outline
    return { h, o: best.c, d: sg * (best.c.v - h.v) };
  };
  for (let i = 0; i < SAMPLES; i++) {
    const s = u0 + w / 2 + (u1 - u0 - w) * (i + 0.5) / SAMPLES;
    const a = probe(s - w / 2), m = probe(s), b = probe(s + w / 2);
    if (!a || !m || !b) continue;
    list.push({ s, cost: Math.max(a.d, m.d, b.d) + 1e-4 * Math.abs(s - (u0 + u1) / 2), u1: s - w / 2, u2: s + w / 2, sg });
  }
  return list.sort((x, y) => x.cost - y.cost);
}

/** Insert the strip's crossing points into a loop; returns { pts, at: { tag: index } }. */
function withCuts(loop, cuts) {
  const sorted = cuts.slice().sort((a, b) => a.seg - b.seg || a.t - b.t);
  const pts = [], at = {};
  let k = 0;
  for (let i = 0; i < loop.length; i++) {
    pts.push(loop[i]);
    while (k < sorted.length && sorted[k].seg === i) { at[sorted[k].tag] = pts.length; pts.push([sorted[k].u, sorted[k].v]); k++; }
  }
  return { pts, at };
}

/** The arc of a loop from index i to index j (going forward, both included). */
function arc(pts, i, j) { const out = []; for (let k = i; ; k = (k + 1) % pts.length) { out.push(pts[k]); if (k === j) break; } return out; }

/**
 * Cut the strips (each { u1, u2, sg, hole crossings, outer crossings }) through outer O and hole H.
 * Returns { loops, bars } or null when the pieces do not come out as simple closed loops.
 */
function build(O, H, strips) {
  const oc = [], hc = [];
  strips.forEach((st, n) => {
    for (const [e, u] of [[1, st.u1], [2, st.u2]]) {
      oc.push({ ...st['o' + e], tag: n + ':' + e, u, v: st['o' + e].v });
      hc.push({ ...st['h' + e], tag: n + ':' + e, u, v: st['h' + e].v });
    }
  });
  const A = withCuts(O, oc), B = withCuts(H, hc);
  // arcs between consecutive cut points of a loop, kept or removed (a removed arc lies wholly inside its strip)
  const pieces = (L, ob) => {
    const idx = Object.entries(L.at).map(([tag, i]) => ({ tag, i })).sort((a, b) => a.i - b.i), res = [];
    for (let k = 0; k < idx.length; k++) {
      const a = idx[k], b = idx[(k + 1) % idx.length];
      const pts = arc(L.pts, a.i, b.i);
      const strip = strips[+a.tag.split(':')[0]];
      const gone = a.tag.split(':')[0] === b.tag.split(':')[0] && pts.slice(1, -1).every((q) => q[0] >= strip.u1 - 1e-9 && q[0] <= strip.u2 + 1e-9) && pts.length > 1;
      res.push({ from: a.tag, to: b.tag, pts, gone, strip: +a.tag.split(':')[0], ob });
    }
    return res;
  };
  const po = pieces(A, 'o'), ph = pieces(B, 'h');
  for (const [pp, nn] of [[po, strips.length], [ph, strips.length]]) if (pp.filter((x) => x.gone).length !== nn || pp.length !== nn * 2) return null;
  const keptO = po.filter((x) => !x.gone), keptH = ph.filter((x) => !x.gone);
  const loops = [], used = new Set();
  for (const start of keptO) {
    if (used.has(start)) continue;
    let cur = start, pts = [];
    for (let guard = 0; guard < 8; guard++) {
      used.add(cur);
      pts = pts.concat(cur.pts);
      const nextH = keptH.find((x) => x.from === cur.to);
      if (!nextH) return null;
      pts = pts.concat(nextH.pts);
      const nextO = keptO.find((x) => x.from === nextH.to);
      if (!nextO) return null;
      cur = nextO;
      if (cur === start) break;
    }
    if (cur !== start) return null;
    // drop repeated neighbours
    pts = pts.filter((q, i) => { const p = pts[(i + pts.length - 1) % pts.length]; return Math.abs(q[0] - p[0]) > 1e-9 || Math.abs(q[1] - p[1]) > 1e-9; });
    if (pts.length < 3 || area(pts) <= 0 || selfCrossing(pts)) return null;
    loops.push(pts);
  }
  if (used.size !== keptO.length) return null;
  const bars = strips.map((_, n) => {
    const ro = po.find((x) => x.gone && x.strip === n), rh = ph.find((x) => x.gone && x.strip === n);
    return ro.pts.concat(ro.to === rh.from ? rh.pts : rh.pts.slice().reverse());
  });
  return { loops, bars };
}

/**
 * Bridge every inside of the loops. `loops` are flat (outer counter-clockwise, holes clockwise).
 * opts: { width > 0, count 1 | 2, angle degrees }.
 */
export function stencilLoops(flat, opts) {
  const w = +opts.width, count = opts.count === 2 ? 2 : 1, a = (+opts.angle || 0) * Math.PI / 180;
  const res = { loops: [], bars: [], bridged: 0, skipped: 0, reasons: [] };
  const raw = flat.map((l) => { const p = []; for (let i = 0; i + 1 < l.length; i += 2) p.push([l[i], l[i + 1]]); return p; });
  const out = (L) => L.map((p) => p.flatMap(([u, v]) => [r4(u * Math.cos(a) - v * Math.sin(a)), r4(u * Math.sin(a) + v * Math.cos(a))]));   // (u, v) back to x, y
  if (!(w > 0) || !Number.isFinite(w)) { res.loops = flat.map((l) => l.slice()); res.reasons.push('width'); return res; }
  // (u, v) frame: u across the bars, v along them (a proper turn, so the winding stays)
  const cs = Math.cos(a), sn = Math.sin(a);
  const L = raw.map((p) => p.map(([x, y]) => [x * cs + y * sn, -x * sn + y * cs]));
  const ar = L.map(area);
  const outers = L.map((_, i) => i).filter((i) => ar[i] > 0), holes = L.map((_, i) => i).filter((i) => ar[i] < 0);
  const parent = new Map();
  for (const h of holes) {
    let best = -1;
    for (const o of outers) if (inside(L[h][0], L[o]) && (best < 0 || ar[o] < ar[best])) best = o;
    if (best >= 0) parent.set(h, best);
  }
  const finalLoops = [], bars = [], handled = new Set();
  const skip = (reason) => { res.skipped++; res.reasons.push(reason); };
  for (const h of holes) if (parent.get(h) === undefined) { skip('free'); handled.add(h); }
  for (const o of outers) {
    const mine = holes.filter((h) => parent.get(h) === o);
    const fam = [L[o], ...mine.map((h) => L[h])];
    let loops = [L[o]];
    for (const h of mine) {
      handled.add(h);
      if (holes.some((g) => g !== h && inside(L[o][0], L[g]))) { skip('island'); finalLoops.push(L[h]); continue; }   // an outline inside another inside: left as it is
      const made = bridgeOne(L, h, loops, fam, w, count);
      if (made === 'wide') { skip('wide'); finalLoops.push(L[h]); continue; }
      if (!made) { skip('nothing'); finalLoops.push(L[h]); continue; }
      loops = loops.filter((x) => x !== made.from).concat(made.loops);
      bars.push(...made.bars);
      res.bridged++;
    }
    finalLoops.push(...loops);
  }
  res.loops = out(finalLoops);
  res.bars = out(bars);
  return res;
}

/** Bridge one inside against the loop (of `loops`) that holds its outline. Returns { from, loops, bars }, 'wide', or null. */
function bridgeOne(L, h, loops, fam, w, count) {
  const sides = [];
  for (const sg of [1, -1]) {
    const c = candidates(L[h], fam, sg, w);
    if (c === null) return 'wide';
    if (c.length) sides.push(c);
  }
  if (!sides.length) return null;
  const plans = (count === 2 && sides.length === 2 ? [[sides[0], sides[1]]] : []).concat(sides.slice().sort((x, y) => x[0].cost - y[0].cost).map((s) => [s]));
  for (const plan of plans) {
    for (let t = 0; t < TRIES; t++) {
      const strips = [];
      for (const side of plan) {
        const c = side[Math.min(t, side.length - 1)];
        const hh = (u) => cross(L[h], u).sort((p, q) => c.sg * q.v - c.sg * p.v)[0];
        const oo = (u) => { const hv = hh(u).v; return loops.flatMap((lp) => cross(lp, u).map((x) => ({ ...x, lp }))).filter((q) => c.sg * q.v > c.sg * hv + 1e-9).sort((p, q) => c.sg * p.v - c.sg * q.v)[0]; };
        strips.push({ u1: c.u1, u2: c.u2, sg: c.sg, h1: hh(c.u1), h2: hh(c.u2), o1: oo(c.u1), o2: oo(c.u2) });
      }
      const lp = strips[0].o1 && strips[0].o1.lp;
      if (!lp || strips.some((s) => !s.o1 || !s.o2 || s.o1.lp !== lp || s.o2.lp !== lp)) continue;
      const made = build(lp, L[h], strips);
      if (made) return { from: lp, ...made };
    }
  }
  return null;
}
