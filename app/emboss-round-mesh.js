/* SPDX-License-Identifier: Apache-2.0 */
/**
 * emboss-round-mesh.js — 0.14 MW.364: the Emboss tool for a sphere, a torus and a chain of smooth flat and cylinder faces, on the mesh kernel.
 * Each returns the same thing the flat and wrap cases of emboss-mesh.js do: { m (the closed tool), op ('add' | 'cut'), surfs, info }.
 * The pattern is a slab in its own plane, cut fine enough for the Curves setting (refineToLength), then every vertex is moved by the map
 * (emboss-round.js) to the surface plus its distance along the normal: a closed manifold by construction.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { upFlip, angleGap, refAxes } from './emboss.js';
import { outlineRegion, cutToOutline } from './emboss-outline.js';   // MW.1510
import { t } from './i18n.js';
import { SPHERE_LIMIT, turn, sphereSpot, sphereFrame, sphereMap, sphereStretch, torusSpot, torusMap, torusStretch, torusTangent,
  segLen, segStart, segEnd, stripMap, sectionBasis } from './emboss-round.js';

const TAU = 2 * Math.PI;
const chordOf = (r, res) => Math.max(0.02, Math.min(2 * r * Math.sin(Math.PI / res), 5));

/** The pattern's loops: moved so its middle (or the sketch origin) is at 0, turned by the Angle (sphere, torus), and a box of them. */
function laid(env, turnBy) {
  const { loops, ox, oy } = env;
  const out = loops.map((l) => l.map(([x, y]) => { const p = turnBy ? turn(x - ox, y - oy, turnBy) : [x - ox, y - oy]; return p; }));
  return out;
}
function outSign(env, centreOf) {   // +1 when the material is inside the face (the normals point away from `centreOf(p)`), else -1
  let out = 0;
  for (const ti of env.tris) {
    const q = [0, 1, 2].map((k) => env.vert(ti, k)), c = V.mul(V.add(V.add(q[0], q[1]), q[2]), 1 / 3), nr = V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0]));
    const rad = V.sub(c, centreOf(c));
    out += V.dot(nr, rad) / Math.max(1e-30, V.len(rad));
  }
  return out > 0 ? 1 : -1;
}
function build(env, lp, mapAt, rMean, surfs, region) {
  const { f, M, T, res, raised, fail } = env;
  const sag = rMean * (1 - Math.cos(Math.PI / res));
  const eps = Math.min(0.5 * f.depth, 2 * sag + 0.02 + 0.02 * f.depth);
  const zlo = raised ? -eps : -f.depth, zhi = raised ? f.depth : eps;
  let m0 = T(T(new M.CrossSection(lp, 'EvenOdd')).extrude(zhi - zlo));
  m0 = T(T(m0.translate([0, 0, zlo])).refineToLength(region.chord));
  const m = T(m0.warp((p) => { const q = mapAt(p[0], p[1], p[2]); p[0] = q[0]; p[1] = q[1]; p[2] = q[2]; }));
  if (m.isEmpty() || m.status() !== 'NoError' || !(m.volume() > 0)) fail(t('emboss.err.not_solid'));
  return { m, op: raised ? 'add' : 'cut', surfs };
}
const box = (lp) => { let ua = Infinity, ub = -Infinity, va = Infinity, vb = -Infinity; for (const l of lp) for (const [x, y] of l) { ua = Math.min(ua, x); ub = Math.max(ub, x); va = Math.min(va, y); vb = Math.max(vb, y); } return { ua, ub, va, vb }; };

/** MW.1510: Cut off at the face edges on a sphere or a torus: the pattern cut to the face's real outline. o: what outlineRegion takes. */
function trimmed(env, lp, o) {
  const { f, M, T, ref, raised, fail, area } = env;
  if (f.trim !== true) return { lp, area, extra: {} };
  const b = box(lp), region = outlineRegion({ loops: env.outline(), ...o, box: o.box(b) });
  if (!region) fail(t('emboss.err.outline', { face: ref.name }));
  const got = cutToOutline(M, T, lp, region).area();
  if (!(got > 1e-9 * Math.max(1, area))) fail(t('emboss.err.trim_off', { face: ref.name }));
  if (!(got < area * (1 - 1e-9))) return { lp, area, extra: {} };
  const cut = cutToOutline(M, T, lp, region, raised ? -0.02 : 0.01).toPolygons();
  if (!cut.length) fail(t('emboss.err.trim_off', { face: ref.name }));
  return { lp: cut, area: got, extra: { kept: got / area } };
}

/** A sphere: distances and directions from the point nearest the sketch centre along its normal are kept. */
export function sphereTool(env) {
  const { f, fc, ref, i, frame, fail, raised } = env;
  const c = fc.surf.c, r = fc.surf.r;
  if (outSign(env, () => c) < 0) fail(t('emboss.err.round_inside', { face: ref.name }));
  let lp = laid(env, f.angle || 0);
  const pw = V.toWorld(frame, env.ox, env.oy), P0 = sphereSpot(c, r, pw, frame.n);
  const xh = V.sub(V.toWorld(frame, 1, 0), V.toWorld(frame, 0, 0)), fr = sphereFrame(c, P0, xh);
  const back = (p) => {   // the sphere's map the other way: a point of the sphere to (u, v)
    const q = V.mul(V.sub(p, c), 1 / r), a = Math.acos(Math.max(-1, Math.min(1, V.dot(q, fr.N)))), x = V.dot(q, fr.ex), y = V.dot(q, fr.ey), l = Math.hypot(x, y);
    return l > 1e-12 ? [r * a * x / l, r * a * y / l] : [r * a, 0];
  };
  const tr = trimmed(env, lp, { param: back, aPer: null, toXY: (a, s) => [a, s], box: (b) => ({ a0: b.ua, a1: b.ub, s0: b.va, s1: b.vb }) });
  lp = tr.lp;
  const st = sphereStretch(lp, r), deg = st.reach * 180 / Math.PI;
  if (st.reach > SPHERE_LIMIT + 1e-9) fail(t('emboss.err.sphere_reach', { face: ref.name, reach: String(+deg.toFixed(1)) }));
  const map = sphereMap(c, r, fr), bx = box(lp);
  const topT = raised ? f.depth : -f.depth, nm = `${f.id}.${raised ? 'top' : 'floor'}:${i}`;
  const tool = build(env, lp, (u, v, tt) => map.at(u, v, tt), r, [MF.sphere(nm, c, r + topT), MF.other(`${f.id}.wall:${i}`)], { chord: chordOf(r, env.res) });   // i18n-ignore: mesh face-group identifier
  tool.info = { face: ref.name, method: 'sphere', area: tr.area, ...tr.extra, expected: null, stretch: +st.pct.toFixed(3), reach: +deg.toFixed(2), width: bx.ub - bx.ua, height: bx.vb - bx.va, facets: tool.m.numTri() };
  return tool;
}

/** A torus: lengths kept round the tube ('tube') or along the ring ('ring') at the pattern's middle line. */
export function torusTool(env) {
  const { f, fc, ref, i, frame, fail, raised } = env;
  const T3 = { c: fc.surf.c, d: V.norm(fc.surf.d), R: fc.surf.R, r: fc.surf.r };
  const tubeCentre = (p) => { const v = V.sub(p, T3.c), rad = V.sub(v, V.mul(T3.d, V.dot(v, T3.d))), l = V.len(rad) || 1; return V.add(T3.c, V.mul(rad, T3.R / l)); };
  if (outSign(env, tubeCentre) < 0) fail(t('emboss.err.round_inside', { face: ref.name }));
  const way = f.way === 'ring' ? 'ring' : 'tube';
  let lp = laid(env, f.angle || 0);
  const pw = V.toWorld(frame, env.ox, env.oy), sp = torusSpot(T3, pw);
  const xh = V.sub(V.toWorld(frame, 1, 0), V.toWorld(frame, 0, 0)), tg = torusTangent(T3, way, sp.theta, sp.psi);
  const sx = V.dot(xh, tg) < 0 ? -1 : 1;
  const map = torusMap(T3, way, sp.theta, sp.psi, sx);
  // the face's own angles, from the placement point: a round the ring, s round the tube (mm)
  const { X0, Y0 } = refAxes(T3.d), wrapPi = (x) => x - TAU * Math.round(x / TAU);
  const back = (p) => {
    const v = V.sub(p, T3.c), h = V.dot(v, T3.d), rad = V.sub(v, V.mul(T3.d, h));
    return [wrapPi(Math.atan2(V.dot(rad, Y0), V.dot(rad, X0)) - sp.theta), wrapPi(Math.atan2(h, V.len(rad) - T3.R) - sp.psi) * T3.r];
  };
  const ring = way === 'ring';
  const tr = trimmed(env, lp, { param: back, aPer: TAU, sPer: TAU * T3.r, aScale: map.rho0,
    toXY: ring ? (a, s) => [sx * a * map.rho0, sx * s] : (a, s) => [sx * s, -sx * a * map.rho0],
    box: (b) => {
      const q = [[b.ua, b.va], [b.ub, b.vb]].map(([u, v]) => (ring ? [sx * u / map.rho0, sx * v] : [-sx * v / map.rho0, sx * u]));
      return { a0: Math.min(q[0][0], q[1][0]), a1: Math.max(q[0][0], q[1][0]), s0: Math.min(q[0][1], q[1][1]), s1: Math.max(q[0][1], q[1][1]) };
    } });
  lp = tr.lp;
  const st = torusStretch(T3, map, lp), bx = box(lp);
  const whole = way === 'ring' ? [st.ring, st.tube] : [st.ring, st.tube];
  if (!(whole[0] < TAU - 1e-9) || !(whole[1] < TAU - 1e-9)) fail(t('emboss.err.torus_wide', { face: ref.name }));
  const topT = raised ? f.depth : -f.depth, nm = `${f.id}.${raised ? 'top' : 'floor'}:${i}`;
  const tool = build(env, lp, (u, v, tt) => map.at(u, v, tt), T3.r, [MF.torus(nm, T3.c, T3.d, T3.R, T3.r + topT), MF.other(`${f.id}.wall:${i}`)], { chord: chordOf(T3.r, env.res) });   // i18n-ignore: mesh face-group identifier
  tool.info = { face: ref.name, method: 'torus', way, area: tr.area, ...tr.extra, expected: null, stretch: +st.pct.toFixed(3), width: bx.ub - bx.ua, height: bx.vb - bx.va, facets: tool.m.numTri() };
  return tool;
}

/** The segments of the section of every flat and cylinder face whose lines run along d: { fi, seg, h0, h1, name, type }. */
function sections(env, d, sec) {
  const { B, I, vert, triFace } = env, out = new Map();
  const p2 = (p) => [V.dot(p, sec.e1), V.dot(p, sec.e2)];
  const byFace = new Map();
  for (let ti = 0; ti < I.length / 3; ti++) { const fi = triFace[ti]; if (!byFace.has(fi)) byFace.set(fi, []); byFace.get(fi).push(ti); }
  for (const [fi, tris] of byFace) {
    const fc = B.faces[fi];
    if (fc.type !== 'plane' && fc.type !== 'cylinder') continue;
    const vs = []; let h0 = Infinity, h1 = -Infinity;
    for (const ti of tris) for (let k = 0; k < 3; k++) { const p = vert(ti, k); vs.push(p2(p)); const h = V.dot(p, d); h0 = Math.min(h0, h); h1 = Math.max(h1, h); }
    if (fc.type === 'plane') {
      let nn = [0, 0, 0];
      for (const ti of tris) { const a = vert(ti, 0), b = vert(ti, 1), c = vert(ti, 2); nn = V.add(nn, V.cross(V.sub(b, a), V.sub(c, a))); }
      const n = V.norm(nn);
      if (Math.abs(V.dot(n, d)) > 1e-6) continue;
      const n2 = [V.dot(n, sec.e1), V.dot(n, sec.e2)], tv = [-n2[1], n2[0]];
      let a = null, b = null, lo = Infinity, hi = -Infinity;
      for (const q of vs) { const s = q[0] * tv[0] + q[1] * tv[1]; if (s < lo) { lo = s; a = q; } if (s > hi) { hi = s; b = q; } }
      out.set(fi, { fi, seg: { kind: 'line', a, b, n: n2 }, h0, h1, name: fc.name, type: 'plane' });
    } else {
      const ax = fc.axis, ad = V.norm(ax.d);
      if (V.len(V.cross(ad, d)) > 1e-6) continue;
      const c2 = p2(ax.o), ang = vs.map((q) => Math.atan2(q[1] - c2[1], q[0] - c2[0]));
      const gp = angleGap(ang), span = TAU - gp.gap;
      if (gp.gap < 0.2) continue;   // a whole cylinder: no ends to join
      const sg = outSign({ ...env, tris }, (p) => V.add(ax.o, V.mul(ad, V.dot(V.sub(p, ax.o), ad))));
      const seg = sg > 0 ? { kind: 'arc', c: c2, r: fc.r, phi0: gp.start, dphi: span, sigma: 1 } : { kind: 'arc', c: c2, r: fc.r, phi0: gp.start + span, dphi: -span, sigma: -1 };
      out.set(fi, { fi, seg, h0, h1, name: fc.name, type: 'cylinder' });
    }
  }
  return out;
}
const near = (p, q, tol) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol;
const tangentTo = (n1, n2) => n1[0] * n2[0] + n1[1] * n2[1] > Math.cos(0.01) * Math.hypot(...n1) * Math.hypot(...n2);

/**
 * A tangent chain: the picked face and its smooth neighbours (flat, cylinder), unrolled into one strip. Returns the tool, or null when the picked
 * flat face has no smooth neighbour (the plain flat Emboss then applies). A chain that does not unroll, runs out, or closes on itself is refused.
 */
export function chainTool(env) {
  const { f, fc, ref, i, frame, fail, raised, B, fi } = env;
  if (fc.type !== 'plane' && fc.type !== 'cylinder') fail(t('emboss.err.chain_round', { face: ref.name }));
  // the direction d the lines run along: the picked cylinder's axis, or (a flat face) an axis of a cylinder that joins it smoothly
  const dirs = [];
  if (fc.type === 'cylinder') dirs.push(V.norm(fc.axis.d));
  else for (const g of B.faces) if (g.type === 'cylinder' && !dirs.some((x) => V.len(V.cross(x, V.norm(g.axis.d))) < 1e-6)) dirs.push(V.norm(g.axis.d));
  const tol = 1e-4 * Math.max(1, Math.hypot(...V.sub(env.bodyMax, env.bodyMin)));
  const lp0 = laid(env, 0), bx = box(lp0);
  for (let d of dirs) {
    if (upFlip(d)) d = V.mul(d, -1);
    const { e1, e2 } = sectionBasis(d), sec = { o: [0, 0, 0], e1, e2, d };
    const S = sections(env, d, sec), me = S.get(fi);
    if (!me) continue;
    const endsOf = (e) => ({ s: segStart(e.seg), e: segEnd(e.seg) });
    const nextOf = (e) => { const en = endsOf(e).e; for (const g of S.values()) { if (g === e) continue; const gs = endsOf(g).s; if (near(en.p, gs.p, tol) && tangentTo(en.n, gs.n)) return g; } return null; };
    const prevOf = (e) => { const st = endsOf(e).s; for (const g of S.values()) { if (g === e) continue; const ge = endsOf(g).e; if (near(st.p, ge.p, tol) && tangentTo(st.n, ge.n)) return g; } return null; };
    if (!nextOf(me) && !prevOf(me) && fc.type === 'plane') continue;
    // where the pattern is placed on the picked face: the point of its section nearest the sketch centre
    const pw = V.toWorld(frame, env.ox, env.oy), q = [V.dot(pw, e1), V.dot(pw, e2)], seg = me.seg, L = segLen(seg);
    let xl;
    if (seg.kind === 'line') { const dv = [seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]]; xl = Math.max(0, Math.min(L, ((q[0] - seg.a[0]) * dv[0] + (q[1] - seg.a[1]) * dv[1]) / L)); }
    else { const ph = Math.atan2(q[1] - seg.c[1], q[0] - seg.c[0]); let rel = ((seg.sigma * (ph - seg.phi0)) % TAU + TAU) % TAU; const span = Math.abs(seg.dphi); if (rel > span) rel = (rel - span) < (TAU - rel) ? span : 0; xl = rel * seg.r; }
    const h0 = V.dot(pw, d), need0 = -bx.ua, need1 = bx.ub, slack = 1e-6;   // how far the pattern reaches before and after the placement point (along the chain)
    const chain = [me];
    let ahead = L - xl, behind = xl, cur = me;
    while (ahead < need1 - slack) {
      const nx = nextOf(cur);
      if (!nx || chain.includes(nx)) { fail(t(nx ? 'emboss.err.chain_closed' : 'emboss.err.chain_end', { face: nx ? nx.name : cur.name })); }
      chain.push(nx); ahead += segLen(nx.seg); cur = nx;
    }
    cur = me;
    while (behind < need0 - slack) {
      const pv = prevOf(cur);
      if (!pv || chain.includes(pv)) { fail(t(pv ? 'emboss.err.chain_closed' : 'emboss.err.chain_end', { face: pv ? pv.name : cur.name })); }
      chain.unshift(pv); behind += segLen(pv.seg); cur = pv;
    }
    // does the chain end on a face that does not unroll (a cone, sphere or torus meeting it smoothly)?  (refused only when the pattern needs it)
    const segs = chain.map((e) => e.seg);
    let s0 = 0; for (const e of chain) { if (e === me) break; s0 += segLen(e.seg); }
    const sp = s0 + xl;
    let hlo = -Infinity, hhi = Infinity; for (const e of chain) { hlo = Math.max(hlo, e.h0); hhi = Math.min(hhi, e.h1); }
    const tolH = 1e-6 * Math.max(1, Math.abs(hlo), Math.abs(hhi)) + 1e-6;
    if (h0 + bx.va < hlo - tolH || h0 + bx.vb > hhi + tolH) fail(t('emboss.err.off_end', { face: ref.name }));
    const strip = stripMap(segs, sec);
    const lp = lp0;
    const arcs = segs.filter((s) => s.kind === 'arc'), rMin = arcs.length ? Math.min(...arcs.map((s) => s.r)) : 0;
    const topT = raised ? f.depth : -f.depth, nm = `${f.id}.${raised ? 'top' : 'floor'}:${i}`;
    const tool = build(env, lp, (u, v, tt) => strip.at(sp + u, h0 + v, tt), rMin, [MF.other(nm), MF.other(`${f.id}.wall:${i}`)], { chord: arcs.length ? chordOf(rMin, env.res) : 5 });   // i18n-ignore: mesh face-group identifier
    tool.info = { face: ref.name, method: 'chain', area: env.area, expected: null, faces: chain.map((e) => e.name), width: bx.ub - bx.ua, height: bx.vb - bx.va, facets: tool.m.numTri(), depth: topT };
    return tool;
  }
  if (fc.type === 'cylinder') fail(t('emboss.err.chain_round', { face: ref.name }));
  return null;
}
