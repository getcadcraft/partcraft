/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-mesh.js — the sheet metal features on the mesh kernel (0.12 ORS4.3; DOM-free): installSheetMesh(FEATURES, lib) adds
 * sheetbase, sheetflange (straight and curved edges, any face of the sheet), sheetcontour, sheetmiter, sheethem, sheetjog,
 * sheetbend (a sketched bend), sheetcorner, sheetseam and sheetrip (0.14 MW.277) and sheetconvert. The solid is faceted like every mesh-kernel body; the sheet
 * itself is kept beside it in numbers (the "sheet state"), which is what sheet-unfold.js lays flat.
 *
 * The sheet state (ctx.sheetmetal: feature id → the whole sheet after that feature; never changed once stored):
 *   { baseId, kind: 'plate'|'bent'|'converted', t, r, k, table, pieces: [], flanges: { featureId: [bend piece id] }, notes: [] }
 * A sheet has two faces: A (the one the flat is seen from) and B, t apart, and A stays the same side of the metal everywhere.
 * Pieces (lengths in mm; every flat map is in the plane of the flat pattern):
 *   panel  { o, x, y, nB (unit, A → B), region: [loops of [a, b]], flat: { fo, fx, fy }, aUp, clips? }
 *          a point on face A is o + a·x + b·y; on face B that plus t·nB; flat = fo + a·fx + b·fy
 *   bend   { sec, r3 (the radius drawn), theta, aIsV, ba, s0, s1, fm, nseg, bendName, r (the bend's own radius), up, virtual? }
 *   cleg   the flat-free leg of a flange on a curved edge: as bend, plus length
 * sec says where a point lies in the bend's cross-section: s along the bend, u outward from the edge, v toward the side the
 * bend turns to. Straight: { o, e, u, v }. Curved edge: { arc: true, o (the arc's centre on face v), v, a0 (unit, to s = 0),
 * R, sg (+1: u points away from the centre) }, s then being an angle. Face v is v = 0, the other face v = −t; the bend's
 * axis lies at (u, v) = (0, r3). aIsV: face A is face v (the inner face).
 * fm maps (s, d = distance across the bend's flat strip) to the flat: straight fo + s·fs + d·fd; curved fc + (R + sg·d)·
 * (cos s·fa0 + sin s·fa1).
 *
 * A radius under 2 % of the thickness is drawn as 2 % (RMIN), so the two layers of a closed hem stay separate faces; the flat
 * uses the bend's own radius.
 */
import { joinByBend } from './sheet-join.js';
import { frameOf, wallReach, refusal, reachOf, maxRadius, rebendTools, applyTools, zoneIsClean, roundNames, BEND_MIN, BEND_MAX } from './sheet-rebend.js';
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { profile, pointXY, insideLoops } from './sketch.js';
import { bentProfile, sheetOf, bendOf, ownBendOf, lineChain, flangeLengthTo, upToLength, segmentPlan, segmentReliefs, bumpPlan, LIMITS } from './sheetmetal.js';
import { limitsOf, rowOf } from './sheet-limits.js';
import { findEdge, findFace } from './brep.js';
import { flangeOutline } from './sheet-profile.js';
import { formSizeProblem, formFootprint, formTools, FORM_MAX, TURNS } from './sheet-form.js';
import { formWords } from './sheet-form-words.js';   // 0.16 MW.1676
import { foldTool } from './sheet-foldmap.js';
import { gussetProblem, gussetPlaces, gussetTools, gussetShape, tangentAt, NO_GUSSET_BENDS } from './sheet-gusset.js';
import { t } from './i18n.js';
import { installSheetRoll, rollEnd } from './sheet-roll.js';   // 0.16 MW.1430: Contour roll
import { convertRound, installSheetFlatcut } from './sheet-flatcut.js';   // 0.16 MW.1523
import { installSheetProjcut } from './sheet-projcut.js';   // 0.16 MW.1801
import { loftProfile, buildLoft } from './sheet-loft.js';   // 0.16 MW.1431: Lofted sheet

export const RMIN = 0.02;   // of the thickness
const DEG = Math.PI / 180;
/** 0.14 MW.277: the narrowest rip or seam gap: it stays two edges in the solid, the flat and the DXF (never a joined slit). */
export const minGap = (th) => Math.max(RMIN * th, LIMITS.length[0]);

// ---------------------------------------------------------------- the maps (shared with sheet-unfold.js)
export const panelLocal = (p, q) => { const d = V.sub(q, p.o); return [V.dot(d, p.x), V.dot(d, p.y), V.dot(d, p.nB)]; };
export const panelPoint = (p, a, b, h = 0) => V.add(p.o, V.add(V.mul(p.x, a), V.add(V.mul(p.y, b), V.mul(p.nB, h))));
export const panelFlat = (p, a, b) => [p.flat.fo[0] + a * p.flat.fx[0] + b * p.flat.fy[0], p.flat.fo[1] + a * p.flat.fx[1] + b * p.flat.fy[1]];
const flatOf = (p, q) => { const [a, b] = panelLocal(p, q); return panelFlat(p, a, b); };
const linOf = (p, d) => { const a = V.dot(d, p.x), b = V.dot(d, p.y); return [a * p.flat.fx[0] + b * p.flat.fy[0], a * p.flat.fx[1] + b * p.flat.fy[1]]; };

/** (s, u, v) of a 3D point in a bend's section. */
export function secOf(sec, q) {
  if (!sec.arc) { const d = V.sub(q, sec.o); return [V.dot(d, sec.e), V.dot(d, sec.u), V.dot(d, sec.v)]; }
  const d = V.sub(q, sec.o), v = V.dot(d, sec.v), rad = V.sub(d, V.mul(sec.v, v)), rho = V.len(rad);
  let s = Math.atan2(V.dot(rad, V.cross(sec.v, sec.a0)), V.dot(rad, sec.a0));
  if (s < -1e-2) s += 2 * Math.PI;
  return [s, sec.sg * (rho - sec.R), v];
}
/** The unit vectors of the section's u and v at the along-position s. */
export function secDirs(sec, s) {
  if (!sec.arc) return [sec.u, sec.v];
  const rad = V.add(V.mul(sec.a0, Math.cos(s)), V.mul(V.cross(sec.v, sec.a0), Math.sin(s)));
  return [V.mul(rad, sec.sg), sec.v];
}
export function bendFlat(fm, s, d) {
  if (!fm.arc) return [fm.fo[0] + s * fm.fs[0] + d * fm.fd[0], fm.fo[1] + s * fm.fs[1] + d * fm.fd[1]];
  const rr = fm.R + fm.sg * d, c = Math.cos(s), k = Math.sin(s);
  return [fm.fc[0] + rr * (c * fm.fa0[0] + k * fm.fa1[0]), fm.fc[1] + rr * (c * fm.fa0[1] + k * fm.fa1[1])];
}
/** The radius of face A in a bend. */
export const faceARadius = (pc, th) => (pc.aIsV ? pc.r3 : pc.r3 + th);

// ---------------------------------------------------------------- small geometry
const rect = (a0, a1, b0, b1) => [[[a0, b0], [a1, b0], [a1, b1], [a0, b1]]];
const signedArea = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const ccw = (l) => (signedArea(l) < 0 ? [...l].reverse() : l);
/** Keep the part of each loop with na·a + nb·b ≤ c (Sutherland–Hodgman). */
export function clipLoops(loops, na, nb, c) {
  const out = [];
  for (const loop of loops) {
    const res = [];
    for (let i = 0; i < loop.length; i++) {
      const p = loop[i], q = loop[(i + 1) % loop.length], dp = na * p[0] + nb * p[1] - c, dq = na * q[0] + nb * q[1] - c;
      if (dp <= 0) res.push(p);
      if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) { const k = dp / (dp - dq); res.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
    }
    if (res.length >= 3 && Math.abs(signedArea(res)) > 1e-9) out.push(res);
  }
  return out;
}
/** A converted sharp corner's cut: the half-plane na·a + nb·b ≤ c is kept. A cut that has a run (ta·a + tb·b between t0 and t1) and a
 *  width w takes away only the band c < na·a + nb·b < c + w along that run (a tongue's hinge cuts the face along its own width, and
 *  the metal further on stays). → loops. */
export function clipKeep(loops, cl) {
  if (cl.ta === undefined) return clipLoops(loops, cl.na, cl.nb, cl.c);
  if (!(cl.w > 1e-9)) return loops;
  const beyond = clipLoops(loops, -cl.na, -cl.nb, -cl.c), band = clipLoops(beyond, cl.na, cl.nb, cl.c + cl.w);
  return [...clipLoops(loops, cl.na, cl.nb, cl.c), ...clipLoops(beyond, -cl.na, -cl.nb, -(cl.c + cl.w)), ...clipLoops(band, cl.ta, cl.tb, cl.t0), ...clipLoops(band, -cl.ta, -cl.tb, -cl.t1)];
}
const areaOfLoop = (l) => Math.abs(signedArea(l));
const areaOf = (loops) => loops.reduce((s, l) => s + Math.abs(signedArea(l)) * (insideLoops(loops.filter((x) => x !== l), l[0]) ? -1 : 1), 0);
export function nearLoops(loops, p, tol) {
  for (const l of loops) for (let i = 0; i < l.length; i++) {
    const a = l[i], b = l[(i + 1) % l.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    const k = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
    if (Math.hypot(p[0] - a[0] - dx * k, p[1] - a[1] - dy * k) <= tol) return true;
  }
  return false;
}

/** The section of an edge flange grown by d all round (axis still at (0, r3), starting at u = 0): what Trim to bend cuts away. */
function cutSection(r3, th, theta, L, nseg, d) {
  const at = (rad, psi) => [rad * Math.sin(psi), r3 - rad * Math.cos(psi)];
  const tan = [Math.cos(theta), Math.sin(theta)];
  const pts = [];
  for (let i = 0; i <= nseg; i++) pts.push(at(r3 - d, theta * i / nseg));
  for (const rad of [r3 - d, r3 + th + d]) { const p = at(rad, theta); pts.push([p[0] + tan[0] * (L + d), p[1] + tan[1] * (L + d)]); }
  for (let i = nseg; i >= 0; i--) pts.push(at(r3 + th + d, theta * i / nseg));
  return pts;
}

/** The section of an edge flange in (u, v): the bend about (0, r) and a flat leg L long, reaching eps back into the edge. */
function sectionPoly(r, th, theta, L, nseg, eps) {
  const at = (rad, psi) => [rad * Math.sin(psi), r - rad * Math.cos(psi)];
  const tan = [Math.cos(theta), Math.sin(theta)];
  const pts = [[-eps, 0]];
  for (let i = 0; i <= nseg; i++) pts.push(at(r, theta * i / nseg));
  if (L > 0) for (const rad of [r, r + th]) { const p = at(rad, theta); pts.push([p[0] + tan[0] * L, p[1] + tan[1] * L]); }
  for (let i = nseg; i >= 0; i--) pts.push(at(r + th, theta * i / nseg));
  pts.push([-eps, -th]);
  return pts;
}
const segCount = (theta, res) => Math.max(6, Math.ceil(Math.abs(theta) / (2 * Math.PI) * res));

export function installSheetMesh(FEATURES, lib) {
  const { fail, sketchOf, bodyFaces, pointOf, resolveDir } = lib;

  // ------------------------------------------------------------ the state
  /** The sheet as the features before f left it. */
  function stateFor(ctx, f) {
    const i = ctx.part.features.findIndex((x) => x.id === f.id);
    const base = sheetOf(ctx.part, i);
    if (!base) fail(t('sheet.err.no_base'));
    for (let j = i - 1; j >= 0; j--) {
      const id = ctx.part.features[j].id, st = ctx.sheetmetal.get(id);
      if (st && (st.baseId === base.id || st.absorbed?.includes(base.id)) && ctx.results.get(id)?.status === 'ok') return st;
    }
    return fail(t('sheet.err.no_base'));
  }
  /** A copy of the state to add to; ids of new pieces are <feature>:<n>. */
  function edit(st, f) {
    const next = { ...st, pieces: [...st.pieces], flanges: { ...st.flanges }, notes: [...st.notes] };
    let n = 0;
    next.add = (pc) => { const p = { id: `${f.id}:${n++}`, feat: f.id, ...pc }; next.pieces.push(p); return p; };
    next.note = (k) => { if (!next.notes.includes(k)) next.notes.push(k); };
    return next;
  }
  function store(ctx, f, st, warnings = []) {
    const { add, note, ...plain } = st;
    ctx.sheetmetal.set(f.id, plain);
    return warnings.length ? [...new Set(warnings)].join(' ') : undefined;
  }
  /** The allowance of a bend, saying it when the bend table has no row for it. */
  function allowance(st, theta, r, warnings, own) {
    const b = bendOf(st, theta, r, own);
    if (b.missing) {
      const msg = t('sheet.warn.no_row', { t: +st.t.toFixed(4), r: +r.toFixed(4), angle: +(theta / DEG).toFixed(3), k: st.k });
      warnings.push(msg);
    }
    return b;
  }

  // ------------------------------------------------------------ edges
  const sizeOf = (st) => Math.max(1, ...st.pieces.filter((p) => p.k === 'panel').flatMap((p) => p.region.flat().map((q) => Math.hypot(...q))), ...st.pieces.filter((p) => p.k === 'roll').map((p) => p.size));
  /** The panel that has the straight edge A–B on one of its faces, with v that face's outward normal and u out of the edge. */
  function panelAt(st, A, B, v, u) {
    const tol = 2e-4 * Math.max(1, sizeOf(st) / 100), mid = V.mul(V.add(A, B), 0.5);
    for (const p of st.pieces) {
      if (p.k !== 'panel' || Math.abs(Math.abs(V.dot(p.nB, v)) - 1) > 1e-5 || Math.abs(V.dot(p.nB, u)) > 1e-5) continue;
      const h = V.dot(v, p.nB) > 0 ? st.t : 0;
      const la = panelLocal(p, A), lb = panelLocal(p, B), lm = panelLocal(p, mid);
      if (Math.abs(la[2] - h) > tol || Math.abs(lb[2] - h) > tol) continue;
      const du = [V.dot(u, p.x), V.dot(u, p.y)], step = Math.max(10 * tol, 1e-3);
      const inside = insideLoops(p.region, [lm[0] - du[0] * step, lm[1] - du[1] * step]);
      const outside = !insideLoops(p.region, [lm[0] + du[0] * step, lm[1] + du[1] * step]);
      if (inside && outside && nearLoops(p.region, [lm[0], lm[1]], 20 * tol)) return p;
    }
    return null;
  }
  function pickedEdge(ctx, B, ref) {
    if (!ref) fail(t('sheet.err.pick_edge'));
    const i = findEdge(B.edges, ref);
    if (i < 0) fail(t('sheet.err.edge_gone', { a: lib.describeName(ctx.part, ref.faces[0]), b: lib.describeName(ctx.part, ref.faces[1]) }));
    return B.edges[i];
  }
  /** A straight edge of the sheet → { panel, A, B, e, u (out of the edge), v (the face the flange bends toward), len }. */
  function straightEdge(ctx, st, B, er, flip) {
    const tol = 1e-3 * Math.max(1, sizeOf(st) / 100);
    const end = rollEnd(st, er.a, er.b, tol);   // MW.1430: the straight end of a roll (its wall is curved: the tangent wall there)
    if (end) {
      if (flip) { const v = V.mul(end.v, -1); return { ...end, v, A: V.add(end.A, V.mul(v, st.t)), B: V.add(end.B, V.mul(v, st.t)) }; }
      return end;
    }
    const on = (fc, q) => Math.abs(V.dot(V.sub(q, fc.o), fc.n)) <= tol;
    const cands = B.faces.filter((fc) => fc.type === 'plane' && er.faces.includes(fc.name) && on(fc, er.a) && on(fc, er.b));
    for (const big of cands) for (const side of cands) {
      if (big === side || Math.abs(V.dot(big.n, side.n)) > 1e-4) continue;
      let v = V.norm(big.n);
      const e = V.norm(V.sub(er.b, er.a));
      const u0 = V.norm(V.cross(v, e)), u = V.dot(u0, side.n) < 0 ? V.mul(u0, -1) : u0;
      const panel = panelAt(st, er.a, er.b, v, u);
      if (!panel) continue;
      let A = er.a, Bp = er.b;
      if (flip) { v = V.mul(v, -1); A = V.add(A, V.mul(v, st.t)); Bp = V.add(Bp, V.mul(v, st.t)); }   // onto the other face
      return { panel, A, B: Bp, e, u, v, len: V.len(V.sub(er.b, er.a)) };
    }
    return fail(t('sheet.err.not_sheet', { t: +st.t.toFixed(4) }));
  }
  /** A curved (circular) edge of the sheet → { panel, c, a0, v, R, sg, phi, flip applied }. */
  function arcEdge(ctx, st, B, er, flip) {
    const circ = er.circ, tol = 2e-3 * Math.max(1, sizeOf(st) / 100);
    for (const p of st.pieces) {
      if (p.k !== 'panel' || Math.abs(Math.abs(V.dot(p.nB, circ.n)) - 1) > 1e-5) continue;
      const h = panelLocal(p, circ.c)[2];
      const onA = Math.abs(h) <= tol, onB = Math.abs(h - st.t) <= tol;
      if (!onA && !onB) continue;
      let v = V.mul(p.nB, onA ? -1 : 1);
      const radial = (q) => { const d = V.sub(q, circ.c); return V.norm(V.sub(d, V.mul(v, V.dot(d, v)))); };
      const rm = radial(er.at), probe = Math.max(10 * tol, circ.r * 2e-3);
      const at = (rr) => { const l = panelLocal(p, V.add(circ.c, V.mul(rm, rr))); return insideLoops(p.region, [l[0], l[1]]); };
      const inner = at(circ.r - probe), outer = at(circ.r + probe);
      if (inner === outer) continue;
      const sg = inner ? 1 : -1;
      let c = circ.c;
      if (flip) { v = V.mul(v, -1); c = V.add(c, V.mul(v, st.t)); }
      const closed = V.len(V.sub(er.a, er.b)) <= tol;
      let a0 = radial(er.a), phi = 2 * Math.PI;
      if (!closed) {
        const ang = (q, from) => { const r = radial(q); let x = Math.atan2(V.dot(r, V.cross(v, from)), V.dot(r, from)); if (x <= 0) x += 2 * Math.PI; return x; };
        if (ang(er.at, a0) < ang(er.b, a0)) phi = ang(er.b, a0);
        else { a0 = radial(er.b); phi = ang(er.a, a0); }
      }
      return { panel: p, c, a0, v, R: circ.r, sg, phi };
    }
    return fail(t('sheet.err.not_sheet', { t: +st.t.toFixed(4) }));
  }

  // ------------------------------------------------------------ solids
  /** The polygon (in the plane X, Y at o) extruded from z0 to z1 along w (a unit vector square to both, either way). */
  function prism(ctx, poly, X, Y, w, o, z0, z1) {
    const Z = V.cross(X, Y), same = V.dot(Z, w) > 0;
    const cs = ctx.T(new ctx.M.CrossSection([ccw(poly)], 'Positive'));
    const origin = V.add(o, V.mul(w, same ? z0 : z1));
    return ctx.T(ctx.T(cs.extrude(z1 - z0)).transform(V.basisMatrix(X, Y, Z, origin)));
  }

  /**
   * A section swept through whole-numbered stations 0 … steps: map(x, y, station) places a section point. The vertices are
   * computed in manifold's own 64-bit (warp), so they meet the faces they join, and the stations sit exactly where the unfold
   * expects them. A map that mirrors the section (flip) has the section's winding turned first.
   */
  function sweep(ctx, section, steps, map, flip) {
    const poly = ccw(flip ? section.map(([x, y]) => [-x, y]) : section);
    const cs = ctx.T(new ctx.M.CrossSection([poly], 'Positive'));
    const straight = ctx.T(cs.extrude(steps, steps - 1));
    const solid = ctx.T(straight.warp((p) => { const q = map(flip ? -p[0] : p[0], p[1], Math.round(p[2])); p[0] = q[0]; p[1] = q[1]; p[2] = q[2]; }));
    if (solid.status() !== 'NoError' || solid.isEmpty()) fail(t('sheet.err.build'));
    return solid;
  }

  /**
   * The solid of a mitred flange. Its ends are cut square to the sheet, as the flat blank is cut: at each distance along
   * the strip the end sits where the layer of the sheet that reaches least far meets the miter, so two mitred flanges close
   * on their inner faces and never run into each other. miter = [{ tan, off } | null for the start, … for the end].
   */
  function miterSolid(ctx, edge, { r3, th, theta, L, nseg, eps, ba }, miter) {
    const { S0, e, u, v, run } = edge;
    const tan = [Math.cos(theta), Math.sin(theta)];
    const stations = [{ at: [[-eps, 0], [-eps, -th]], reach: [0, 0] }];
    const push = (psi, w) => {
      const pts = [r3, r3 + th].map((rad) => [rad * Math.sin(psi) + tan[0] * w, r3 - rad * Math.cos(psi) + tan[1] * w]);
      stations.push({ at: pts, reach: pts.map((p) => p[0]), d: ba * psi / theta + w });
    };
    for (let i = 0; i <= nseg; i++) push(theta * i / nseg, 0);
    if (L > 0) push(theta, L);
    const ends = (st) => [0, 1].map((k) => {
      const mt = miter[k];
      // at an inside corner the two flanges also share one square of the blank: each may take it only up to its diagonal
      const reach = mt && mt.tan < 0 ? [...st.reach, st.d || 0] : st.reach;
      const over = mt ? Math.min(...reach.map((x) => x * mt.tan)) - mt.off : 0;
      return k ? run + over : -over;
    });
    const bounds = stations.map((st) => {
      const [lo, hi] = ends(st);
      if (!(hi - lo > 1e-6)) fail(t('sheet.miter.err.short'));
      return [lo, hi];
    });
    // the section is the unit square (along the edge, through the sheet); station i places it
    const place = (x, y, i) => {
      const s = bounds[i][0] + (bounds[i][1] - bounds[i][0]) * x, a = stations[i].at[0], b = stations[i].at[1];
      return V.add(S0, V.add(V.mul(e, s), V.add(V.mul(u, a[0] + (b[0] - a[0]) * y), V.mul(v, a[1] + (b[1] - a[1]) * y))));
    };
    // which way round: x along e, y from face v to the other face, stations along the strip (+u at the start)
    const flip = V.dot(V.cross(e, V.mul(v, -1)), u) < 0;
    return { solid: sweep(ctx, [[0, 0], [1, 0], [1, 1], [0, 1]], stations.length - 1, place, flip), bounds: bounds.slice(1) };
  }

  /**
   * One bend and its leg from a straight edge: the building block of the edge flange, the hem, the contour and miter flanges.
   * edge { panel, S0 (the edge's start on face v), e, u, v, run }; opts { theta, r, L, ext0, ext1, trims, tag, name }
   * → { tool, bend, leg, tip: { panel, S0, e, u, v, run } }
   */
  function attach(ctx, f, st, edge, { theta, r, L, miter = null, tag = '', name = f.name, outline = null }, warnings) {
    const { panel, S0, e, u, v, run } = edge, th = st.t;
    const r3 = Math.max(r, RMIN * th), res = ctx.part.resolution || 64, nseg = segCount(theta, res), eps = 2e-5 * Math.max(1, th);
    const own = ownBendOf(f), al = allowance(st, theta, r, warnings, own);
    const aIsV = V.dot(v, panel.nB) < 0;   // face A's outward normal is −nB
    const SA = aIsV ? S0 : V.sub(S0, V.mul(v, th));
    const sec = { o: S0, e, u, v };
    const fm = { fo: flatOf(panel, SA), fs: linOf(panel, e), fd: linOf(panel, u) };
    const sizes = { r3, th, theta, L: Math.max(0, L), nseg, eps, ba: al.ba };
    const cut = miter && (miter[0] || miter[1]) ? miterSolid(ctx, edge, sizes, miter) : null;
    // where the bend and the leg end along the edge: square at 0 and run, else where the miter puts them
    const mid1 = cut ? cut.bounds[nseg] : [0, run], last = cut ? cut.bounds[cut.bounds.length - 1] : [0, run];
    const s0 = cut ? Math.min(...cut.bounds.map((b) => b[0])) : 0, s1 = cut ? Math.max(...cut.bounds.map((b) => b[1])) : run;
    // the middle of the bend line, kept to this bend's own metal (a neighbour's can lie on the same line past the miter)
    const centre = cut ? [0, 1].map((k) => { const x = nseg / 2, a = cut.bounds[Math.floor(x)][k], b = cut.bounds[Math.ceil(x)][k]; return (a + b) / 2; }) : null;
    const up = aIsV === panel.aUp;
    const mid = V.add(S0, V.mul(e, run / 2));
    const bend = st.add({ k: 'bend', parent: panel.id, j: mid, sec, r3, r, theta, aIsV, ba: al.ba, deduction: al.deduction, from: al.from, ...(own?.k !== undefined ? { ownK: own.k } : {}), s0, s1, centre, fm, nseg, up, bendName: name, fid: f.id });
    const C = V.add(S0, V.mul(v, r3));
    const radial = V.sub(V.mul(u, Math.sin(theta)), V.mul(v, Math.cos(theta)));   // from the axis to the bend's end
    const tan = V.add(V.mul(u, Math.cos(theta)), V.mul(v, Math.sin(theta)));
    const RA = aIsV ? r3 : r3 + th;
    const legO = V.add(C, V.mul(radial, RA)), nB = V.mul(radial, aIsV ? 1 : -1);
    let leg = null;
    if (L > 1e-9) {
      leg = st.add({ k: 'panel', parent: bend.id, j: V.add(legO, V.mul(e, run / 2)), o: legO, x: e, y: tan, nB, region: [[[mid1[0], 0], [mid1[1], 0], [last[1], L], [last[0], L]]],
        flat: { fo: [fm.fo[0] + fm.fd[0] * al.ba, fm.fo[1] + fm.fd[1] * al.ba], fx: fm.fs, fy: fm.fd }, aUp: panel.aUp });
    }
    let legTool = null;
    if (outline) {   // the leg is the sketch's outline and holes, not a rectangle (L is 0: the solid above is the bend alone)
      bend.shaped = true;
      leg = st.add({ k: 'panel', parent: bend.id, j: V.add(legO, V.mul(e, run / 2)), o: legO, x: e, y: tan, nB, region: outline.loops.map((l) => l.map(([x, y]) => [x - outline.x0, y])),
        flat: { fo: [fm.fo[0] + fm.fd[0] * al.ba, fm.fo[1] + fm.fd[1] * al.ba], fx: fm.fs, fy: fm.fd }, aUp: panel.aUp });
      legTool = outlineLeg(ctx, f, st, outline, { o: V.add(C, V.mul(radial, r3)), x: e, y: tan, out: radial }, eps);
    }
    const Xs = V.cross(u, v);
    const solid = cut ? cut.solid : prism(ctx, sectionPoly(r3, th, theta, L, nseg, eps), u, v, Xs, S0, V.dot(Xs, e) > 0 ? 0 : -run, V.dot(Xs, e) > 0 ? run : -0);
    const Ie = V.add(C, V.mul(radial, r3)), Oe = V.add(C, V.mul(radial, r3 + th));
    const nm = (k) => `${f.id}.side:${k}${tag}`;   // i18n-ignore: a face name (identifier)
    const surfs = [
      MF.plane(nm('leg'), radial, Ie), MF.plane(nm('oleg'), radial, Oe), MF.plane(nm('tip'), tan, V.add(Ie, V.mul(tan, L))),
      MF.plane(nm('base'), u, V.sub(S0, V.mul(u, eps))),
      MF.plane(tag ? nm('start') : `${f.id}.start`, e, V.add(S0, V.mul(e, s0))), MF.plane(tag ? nm('end') : `${f.id}.end`, e, V.add(S0, V.mul(e, s1))),   // i18n-ignore: face names
      MF.cylinder(nm('iarc'), C, e, r3), MF.cylinder(nm('oarc'), C, e, r3 + th),
    ];
    const tool = { m: solid, op: 'add', surfs: outline ? surfs.filter((s) => ![nm('leg'), nm('oleg'), nm('tip')].includes(s.name)) : surfs };
    const tip = { panel: leg || panel, S0: V.add(Ie, V.mul(tan, L)), e, u: tan, v: V.mul(radial, -1), run };
    return { tool, legTool, bend, leg, tip, ba: al.ba };
  }

  /**
   * The flat leg as a sketch draws it: its outline and holes, through the sheet. at = { o (the inner face's corner where the
   * bend's run starts), x (along the edge), y (out from the bend), out (to the other face) }. The side on Y = 0 reaches eps
   * into the bend, so the two join.
   */
  function outlineLeg(ctx, f, st, outline, at, eps) {
    const th = st.t, { sk, loops, curves, x0 } = outline;
    const tol = 1e-6 * Math.max(1, sizeOf(st), outline.height);
    const Z = V.cross(at.x, at.y), same = V.dot(Z, at.out) > 0;
    const cs = ctx.T(new ctx.M.CrossSection(loops.map((l) => l.map(([x, y]) => [x - x0, Math.abs(y) <= tol ? -eps : y])), 'EvenOdd'));
    const m = ctx.T(ctx.T(cs.extrude(th)).transform(V.basisMatrix(at.x, at.y, Z, same ? at.o : V.add(at.o, V.mul(at.out, th)))));
    if (m.status() !== 'NoError' || m.isEmpty()) fail(t('sheet.err.build'));
    const to3 = ([x, y]) => V.add(at.o, V.add(V.mul(at.x, x - x0), V.mul(at.y, y)));
    const surfs = [MF.plane(`${f.id}.side:leg`, at.out, at.o), MF.plane(`${f.id}.side:oleg`, at.out, V.add(at.o, V.mul(at.out, th)))];   // i18n-ignore: face names
    for (const { id } of curves) {
      const e = sk.entities.find((x) => x.id === id);
      const nm = `${f.id}.side:${id}`;   // i18n-ignore: a face name (identifier)
      if (e?.type === 'line') {
        const a = to3(pointXY(sk, e.p1)), b = to3(pointXY(sk, e.p2));
        surfs.push(MF.span(MF.plane(nm, V.cross(V.sub(b, a), at.out), a), a, b));
      } else if (e?.type === 'circle' || e?.type === 'arc') {
        const c = pointXY(sk, e.c), s = e.type === 'arc' ? pointXY(sk, e.s) : null;
        surfs.push(MF.cylinder(nm, to3(c), at.out, s ? Math.hypot(s[0] - c[0], s[1] - c[1]) : e.r));
      } else surfs.push(MF.other(nm));
    }
    return { m, op: 'add', surfs };
  }

  /** A bend and leg along a circular edge. The leg stretches or shrinks the metal: its flat is measured radially. */
  function attachArc(ctx, f, st, edge, { theta, r, L }, warnings) {
    const { panel, c, a0, v, R, sg, phi } = edge, th = st.t;
    const r3 = Math.max(r, RMIN * th), res = ctx.part.resolution || 64, nseg = segCount(theta, res), eps = 2e-5 * Math.max(1, th);
    const own = ownBendOf(f), al = allowance(st, theta, r, warnings, own);
    const aIsV = V.dot(v, panel.nB) < 0;
    const poly = sectionPoly(r3, th, theta, L, nseg, eps).map(([pu, pv]) => [R + sg * pu, pv]);
    const rhoMin = Math.min(...poly.map((p) => p[0])), rhoMax = Math.max(...poly.map((p) => p[0]));
    if (!(rhoMin > 1e-6)) fail(t('sheet.err.arc_fit', { r: +R.toFixed(4) }));
    const a1 = V.cross(v, a0);
    const SA = V.add(V.add(c, V.mul(a0, R)), V.mul(v, aIsV ? 0 : -th));
    const cA = V.sub(SA, V.mul(a0, R));
    const fc = flatOf(panel, cA);
    const sec = { arc: true, o: c, v, a0, R, sg };
    const fm = { arc: true, fc, fa0: linOf(panel, a0), fa1: linOf(panel, a1), R, sg };
    const flatInner = R + sg * (al.ba + L);
    if (!(flatInner > 1e-6)) fail(t('sheet.err.arc_fit', { r: +R.toFixed(4) }));
    const up = aIsV === panel.aUp;
    const am = phi / 2, jm = V.add(c, V.mul(V.add(V.mul(a0, Math.cos(am)), V.mul(a1, Math.sin(am))), R));
    // segments round the arc: enough that a facet's sag stays under a tenth of the thickness
    const nArc = Math.min(720, Math.max(res, Math.ceil(Math.PI / Math.acos(Math.max(0, 1 - th / (10 * rhoMax))))));
    const common = { sec, r3, theta, aIsV, ba: al.ba, s0: 0, s1: phi, fm, nseg, nArc, up, r };
    const bend = st.add({ k: 'bend', parent: panel.id, j: jm, ...common, deduction: al.deduction, from: al.from, ...(own?.k !== undefined ? { ownK: own.k } : {}), bendName: f.name, fid: f.id });
    if (L > 1e-9) st.add({ k: 'cleg', parent: bend.id, j: jm, ...common, length: L });
    const full = phi >= 2 * Math.PI - 1e-9;
    const steps = Math.max(2, Math.ceil(nArc * phi / (2 * Math.PI) - 1e-9));
    // (radius, height, station) → space; (a0, v, a1) is left-handed, so the section is turned round
    const round = (from, to) => sweep(ctx, poly, to - from, (rho, h, i) => {
      const al2 = (from + i) === steps && full ? 0 : phi * (from + i) / steps;
      return V.add(V.add(c, V.mul(v, h)), V.add(V.mul(a0, rho * Math.cos(al2)), V.mul(a1, rho * Math.sin(al2))));
    }, true);
    const half = Math.floor(steps / 2);
    // a whole circle in two halves (one sweep's ends would lie on each other unjoined)
    const solid = full ? ctx.T(round(0, half).add(round(half, steps))) : round(0, steps);
    const nm = (k) => `${f.id}.side:${k}`;   // i18n-ignore: a face name (identifier)
    const at = (rad, psi, w = 0) => [R + sg * (rad * Math.sin(psi) + w * Math.cos(theta)), r3 - rad * Math.cos(psi) + w * Math.sin(theta)];
    /** The surface the straight line p → q of the (radius, height) section sweeps. */
    const swept = (name, p, q) => {
      if (Math.abs(q[1] - p[1]) <= 1e-9) return MF.plane(name, v, V.add(c, V.mul(v, p[1])));
      if (Math.abs(q[0] - p[0]) <= 1e-9) return MF.cylinder(name, c, v, p[0]);
      const slope = (q[0] - p[0]) / (q[1] - p[1]), za = p[1] - p[0] / slope;
      return MF.cone(name, V.add(c, V.mul(v, za)), slope > 0 ? v : V.mul(v, -1), Math.abs(slope));
    };
    const surfs = [
      ...(L > 1e-9 ? [swept(nm('leg'), at(r3, theta), at(r3, theta, L)), swept(nm('oleg'), at(r3 + th, theta), at(r3 + th, theta, L))] : []),
      swept(nm('tip'), at(r3, theta, L), at(r3 + th, theta, L)),
      swept(nm('base'), [R - sg * eps, 0], [R - sg * eps, -th]),
      MF.torus(nm('iarc'), V.add(c, V.mul(v, r3)), v, R, r3), MF.torus(nm('oarc'), V.add(c, V.mul(v, r3)), v, R, r3 + th),
      ...(full ? [] : [MF.plane(`${f.id}.start`, a1, c), MF.plane(`${f.id}.end`, V.add(V.mul(a0, -Math.sin(phi)), V.mul(a1, Math.cos(phi))), c)]),   // i18n-ignore: face names
    ];
    st.note('curved');
    warnings.push(t('sheet.warn.curved'));
    return { tool: { m: solid, op: 'add', surfs }, bend };
  }

  /** A rectangular bend relief beside an offset end: through the sheet, r + t deep into it. */
  function relief(ctx, f, st, ed, s0, s1, r, i) {
    if (!(s1 - s0 > 1e-6)) return null;
    const th = st.t, deep = r + th, over = 1e-3 * Math.max(1, deep);
    const { A, e, u, v } = ed, Z = V.cross(u, v);
    const m = prism(ctx, [[-deep, -th * 1.5], [over, -th * 1.5], [over, th * 0.5], [-deep, th * 0.5]], u, v, Z, A, V.dot(Z, e) > 0 ? s0 : -s1, V.dot(Z, e) > 0 ? s1 : -s0);
    const nm = `${f.id}.relief:${i}`;   // i18n-ignore: a face name (identifier)
    return { m, op: 'cut', surfs: [MF.plane(nm, u, V.sub(A, V.mul(u, deep))), MF.plane(nm, e, V.add(A, V.mul(e, s0))), MF.plane(nm, e, V.add(A, V.mul(e, s1)))] };
  }

  const offsetRun = (f, len) => {
    const [o0, o1] = f.offsets, run = len - o0 - o1;
    if (!(run > 1e-6)) fail(t('sheet.err.offsets', { len: +len.toFixed(4) }));
    return { o0, o1, run };
  };
  const needBody = (ctx) => { if (!ctx.hasBody()) fail(t('sheet.err.no_body')); return bodyFaces(ctx); };

  // ------------------------------------------------------------ the base flange
  function openChain(sk) {
    const lines = sk.entities.filter((x) => !x.construction && x.type !== 'point');
    if (!lines.length || lines.some((x) => x.type !== 'line')) return null;
    return lineChain(lines.map((x) => [pointXY(sk, x.p1), pointXY(sk, x.p2)]));
  }
  const newState = (f, kind, sheet) => ({ baseId: f.id, kind, t: sheet.t, r: sheet.r, k: sheet.k, table: sheet.table || null, pieces: [], flanges: {}, notes: [] });

  FEATURES.sheetbase = (f, ctx) => {
    const { sk, frame } = sketchOf(ctx, f.sketch);
    const res = ctx.part.resolution || 64;
    const pr = profile(sk, res);
    const dir = f.reverse ? -1 : 1;
    const st = edit(newState(f, 'plate', f), f);
    if (!pr.error && pr.loops.length) {
      // a plate: the extrude's own solid, names and sketch faces
      const out = FEATURES.extrude({ ...f, op: 'add', end: 'blind', depth: f.t, two: false, taper: 0, regions: null }, ctx);
      st.add({ k: 'panel', parent: null, o: frame.o, x: frame.x, y: frame.y, nB: V.mul(frame.n, dir), region: pr.loops, flat: { fo: [0, 0], fx: [1, 0], fy: [0, 1] }, aUp: !!f.reverse });
      store(ctx, f, st);
      return out;
    }
    const pts = openChain(sk);
    if (!pts) fail(pr.error && !/open/.test(pr.error) ? pr.error : t('sheet.err.profile'));
    st.kind = 'bent';
    const th = f.t, warnings = [];
    // the thickness goes inside the first bend (reverse: outside), whichever end the chain is walked from
    const turn = pts.length > 2 ? Math.sign((pts[1][0] - pts[0][0]) * (pts[2][1] - pts[1][1]) - (pts[1][1] - pts[0][1]) * (pts[2][0] - pts[1][0])) : 0;
    const side = dir * (turn || 1), r3 = Math.max(f.r, RMIN * th);
    let bp;
    try { bp = bentProfile(pts, { t: th, r: r3, side }); } catch (e) { fail(e.message); }
    const d2 = pts.slice(1).map((p, i) => { const l = Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]); return [(p[0] - pts[i][0]) / l, (p[1] - pts[i][1]) / l]; });
    const to3 = (p) => V.toWorld(frame, p[0], p[1]);
    const vec3 = (d) => V.add(V.mul(frame.x, d[0]), V.mul(frame.y, d[1]));
    // the straights as the bends' own radius makes them (the radius drawn differs only under RMIN)
    const setback = (b, r) => (b ? (side * Math.sign(b.theta) > 0 ? r + th : r) * Math.tan(Math.abs(b.theta) / 2) : 0);
    let X = 0, parent = null;
    bp.straights.forEach((s3, j) => {
      const len = Math.hypot(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]);
      const sT = len - setback(bp.bends[j - 1], f.r) - setback(bp.bends[j], f.r);
      const from = j ? setback(bp.bends[j - 1], r3) : 0;
      const o = to3([pts[j][0] + d2[j][0] * from, pts[j][1] + d2[j][1] * from]);
      const nB = vec3([-d2[j][1] * side, d2[j][0] * side]);
      if (s3 > 1e-9) parent = st.add({ k: 'panel', parent: parent?.id || null, j: V.add(o, V.mul(frame.n, f.depth / 2)), o, x: vec3(d2[j]), y: frame.n, nB, region: rect(0, s3, 0, f.depth), flat: { fo: [X, 0], fx: [sT / s3, 0], fy: [0, 1] }, aUp: true });
      X += sT;
      const b = bp.bends[j];
      if (!b) return;
      const theta = Math.abs(b.theta), al = allowance(st, theta, f.r, warnings);
      const start = V.add(o, V.mul(vec3(d2[j]), s3)), C = to3(b.c);
      const v = V.norm(V.sub(C, start)), aIsV = side * Math.sign(b.theta) <= 0;   // the drawn face is the inner one
      const onV = V.sub(C, V.mul(v, r3));
      parent = st.add({ k: 'bend', parent: parent?.id || null, j: V.add(start, V.mul(frame.n, f.depth / 2)), sec: { o: onV, e: frame.n, u: vec3(d2[j]), v }, r3, r: f.r, theta, aIsV, ba: al.ba, deduction: al.deduction, from: al.from,
        s0: 0, s1: f.depth, fm: { fo: [X, 0], fs: [0, 1], fd: [1, 0] }, nseg: segCount(theta, res), up: aIsV, bendName: `${f.name} ${j + 1}`, fid: f.id });   // i18n-ignore: a bend's name
      X += al.ba;
    });
    st.length = X;
    // the solid: the profile with its arcs faceted, extruded along the sketch's normal
    const loop = [], surfs = [];
    for (const sg of bp.loop.segs) {
      const nm = `${f.id}.side:${sg.id}`;   // i18n-ignore: a face name (identifier)
      if (sg.type === 'line') {
        loop.push(sg.a);
        const a = to3(sg.a), b = to3(sg.b);
        if (V.len(V.sub(b, a)) > 1e-9) surfs.push(MF.span(MF.plane(nm, V.cross(V.sub(b, a), frame.n), a), a, b));
      } else {
        const ang = (p) => Math.atan2(p[1] - sg.c[1], p[0] - sg.c[0]);
        const wrap = (x) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        const a0 = ang(sg.a), full = wrap(ang(sg.b) - a0), left = wrap(ang(sg.mid) - a0) < full;
        const sw = left ? full : full - 2 * Math.PI, n = segCount(sw, res);
        for (let i = 0; i < n; i++) { const x = a0 + sw * i / n; loop.push(i ? [sg.c[0] + sg.r * Math.cos(x), sg.c[1] + sg.r * Math.sin(x)] : sg.a); }
        surfs.push(MF.cylinder(nm, to3(sg.c), frame.n, sg.r));
      }
    }
    const cs = ctx.T(new ctx.M.CrossSection([ccw(loop)], 'Positive'));
    const tool = ctx.T(ctx.T(cs.extrude(f.depth)).transform(V.frameMatrix(frame)));
    const far = V.add(frame.o, V.mul(frame.n, f.depth));
    surfs.push(MF.plane(`${f.id}.start`, frame.n, frame.o), MF.plane(`${f.id}.end`, frame.n, far));   // i18n-ignore: face names
    ctx.candidates.set(f.id, [{ ref: { face: 'start' }, frame: V.frameFor(V.mul(frame.n, -1), frame.o) }, { ref: { face: 'end' }, frame: V.frameFor(frame.n, far) }]);
    const warning = store(ctx, f, st, warnings);
    return { tools: [{ m: tool, op: 'add', surfs }], warning };
  };

  // ------------------------------------------------------------ 0.14 MW.137: a flange that ends level with a point
  /** The picked point in part coordinates; a point that cannot be found fails with words. */
  function upPoint(ctx, ref) {
    const src = ref.kind === 'sketch' ? ref.sketch : ref.kind === 'ref' ? ref.feature : null;
    if (src) {
      const i = ctx.part.features.findIndex((x) => x.id === src), g = ctx.part.features[i];
      if (!g) fail(t(ref.kind === 'sketch' ? 'sheet.upto.why.sketch_gone' : 'sheet.upto.why.feature_gone'));
      if (ctx.results.get(src)?.status !== 'ok') fail(t('sheet.upto.why.not_built', { name: g.name }));
      if (ref.kind === 'sketch' && ref.entity !== 'O' && !pointXY(g.sketch, ref.entity)) fail(t('sheet.upto.why.point_gone', { name: g.name }));
    }
    return pointOf(ref, ctx);
  }
  /** The leg length of f: typed, or worked out from its point. `from(point)` → [legStart, legDir, point]. → upToLength() */
  const legLength = (ctx, f, from) => upToLength(f, () => flangeLengthTo(...from(upPoint(ctx, f.upTo)), f.upOffset || 0));
  /** Where the leg starts (on the inner face at the end of the bend) and runs, in (u, v) of the bend's section. */
  const legAt = (r3, theta) => ({ start: [r3 * Math.sin(theta), r3 - r3 * Math.cos(theta)], dir: [Math.cos(theta), Math.sin(theta)] });

  // ------------------------------------------------------------ edge flange (straight or curved edge)
  FEATURES.sheetflange = (f, ctx) => {
    const st = edit(stateFor(ctx, f), f);
    const B = needBody(ctx);
    const er = pickedEdge(ctx, B, f.edge);
    const warnings = [], theta = f.angle * DEG;
    if (er.type === 'circle') {
      if (f.profile) fail(t('sheet.prof.err.curved'));
      if (f.segments) fail(t('sheet.seg.err.curved'));
      if (f.offsets[0] > 1e-9 || f.offsets[1] > 1e-9) fail(t('sheet.err.arc_offsets'));
      const edge = arcEdge(ctx, st, B, er, f.flip);
      const at = legAt(Math.max(st.r, RMIN * st.t), theta);
      const up = legLength(ctx, f, (p) => {   // the section through the point: (out from the edge's circle, up from face v)
        const d = V.sub(p, edge.c), h = V.dot(d, edge.v), rho = V.len(V.sub(d, V.mul(edge.v, h)));
        return [[...at.start, 0], [...at.dir, 0], [edge.sg * (rho - edge.R), h, 0]];
      });
      if (up.note) warnings.push(up.note);
      const { tool } = attachArc(ctx, f, st, edge, { theta, r: st.r, L: up.L }, warnings);
      return { tools: [tool], warning: store(ctx, f, st, warnings), info: up.info };
    }
    if (er.type !== 'line') fail(t('sheet.err.straight_or_arc'));
    const ed = straightEdge(ctx, st, B, er, f.flip);
    if (f.profile) return profiled(ctx, f, st, ed, theta, warnings);
    if (f.segments) return segmented(ctx, f, st, ed, warnings);
    const { o0, o1, run } = offsetRun(f, ed.len);
    const tools = [];
    if (f.relief === 'rect') {   // 'slit' and 'none' cut nothing: a slit has no width (the flat draws it, sheet-unfold.js)
      const w = f.reliefWidth;
      if (o0 > 1e-9) tools.push(relief(ctx, f, st, ed, Math.max(0, o0 - w), o0, st.r, 0));
      if (o1 > 1e-9) tools.push(relief(ctx, f, st, ed, ed.len - o1, Math.min(ed.len, ed.len - o1 + w), st.r, 1));
    }
    const S0 = V.add(ed.A, V.mul(ed.e, o0));
    const at = legAt(Math.max(st.r, RMIN * st.t), theta);
    const up = legLength(ctx, f, (p) => {
      const W = ([a, b]) => V.add(V.mul(ed.u, a), V.mul(ed.v, b));
      return [V.add(S0, W(at.start)), W(at.dir), p];
    });
    if (up.note) warnings.push(up.note);
    const a = attach(ctx, f, st, { ...ed, S0, run }, { theta, r: st.r, L: up.L }, warnings);
    st.flanges[f.id] = [a.bend.id];
    a.bend.slitEnds = [o0 > 1e-9, o1 > 1e-9];
    return { tools: [...tools.filter(Boolean), a.tool], warning: store(ctx, f, st, warnings), info: { ...up.info, edgeLen: ed.len } };
  };
  /**
   * An edge flange whose leg is a sketch's outline and holes (sheet-profile.js): the outline's side on Y = 0 is the bend's run
   * (the offsets, the length and Up to are not used). X runs along the edge from its left end seen from inside the bend, so the
   * sketch reads the same way whichever way the mesh lists the edge.
   */
  function profiled(ctx, f, st, ed, theta, warnings) {
    if (f.segments) fail(t('sheet.prof.err.segments'));
    const { sk } = sketchOf(ctx, f.profile);
    let e = ed.e, A = ed.A;
    if (V.dot(V.cross(ed.u, ed.v), e) < 0) { e = V.mul(e, -1); A = ed.B; }
    let outline;
    try { outline = { ...flangeOutline(sk, ctx.part.resolution || 64, ed.len), sk }; } catch (err) { fail(err.message); }
    const { x0, x1 } = outline, eps = 1e-6 * Math.max(1, ed.len), o0 = x0 > eps ? x0 : 0, o1 = ed.len - x1 > eps ? ed.len - x1 : 0;
    const edge = { ...ed, A, e };
    const tools = [];
    if (f.relief === 'rect') {
      const w = f.reliefWidth;
      if (o0) tools.push(relief(ctx, f, st, edge, Math.max(0, o0 - w), o0, st.r, 0));
      if (o1) tools.push(relief(ctx, f, st, edge, ed.len - o1, Math.min(ed.len, ed.len - o1 + w), st.r, 1));
    }
    const a = attach(ctx, f, st, { ...edge, S0: V.add(A, V.mul(e, x0)), run: x1 - x0 }, { theta, r: st.r, L: 0, outline }, warnings);
    st.flanges[f.id] = [a.bend.id];
    a.bend.slitEnds = [!!o0, !!o1];
    return { tools: [...tools.filter(Boolean), a.tool, a.legTool], warning: store(ctx, f, st, warnings), info: { edgeLen: ed.len, run: x1 - x0, lengthUsed: outline.height } };
  }
  /** 0.15: an edge flange in segments, each with its own place, width, length and angle, reliefs between them. */
  function segmented(ctx, f, st, ed, warnings) {
    let order;
    try { order = segmentPlan(f.segments, ed.len, minGap(st.t)); } catch (e) { fail(e.message); }
    if (f.unfold === 'allowance' && f.segments.some((s) => Math.abs(s.angle - f.segments[0].angle) > 1e-9)) fail(t('sheet.ownbend.err.angles'));   // one length cannot fit two angles
    const tools = [], eps = 1e-6 * Math.max(1, ed.len);
    if (f.relief === 'rect') segmentReliefs(f.segments, order, ed.len, f.reliefWidth).forEach(([a, b], i) => tools.push(relief(ctx, f, st, ed, a, b, st.r, i)));
    const bends = [];
    for (const i of order) {
      const s = f.segments[i], run = Math.min(s.width, ed.len - s.start);
      const a = attach(ctx, f, st, { ...ed, S0: V.add(ed.A, V.mul(ed.e, s.start)), run }, { theta: s.angle * DEG, r: st.r, L: s.length, tag: i ? String(i + 1) : '', name: order.length > 1 ? `${f.name} ${i + 1}` : f.name }, warnings);   // i18n-ignore: a bend's name
      a.bend.slitEnds = [s.start > eps, ed.len - (s.start + run) > eps];
      bends.push(a.bend.id);
      tools.push(a.tool);
    }
    st.flanges[f.id] = bends;
    return { tools: tools.filter(Boolean), warning: store(ctx, f, st, warnings), info: { edgeLen: ed.len } };
  }

  // ------------------------------------------------------------ 0.15 MW.484: join two separate walls by a bend
  /** Every sheet as it stands before f: the last state of each, without the ones an earlier join took in. */
  function sheetsBefore(ctx, f) {
    const list = ctx.part.features, at = list.findIndex((x) => x.id === f.id), found = new Map(), taken = new Set();
    for (let j = at - 1; j >= 0; j--) {
      const id = list[j].id, st = ctx.sheetmetal.get(id);
      if (!st || ctx.results.get(id)?.status !== 'ok' || found.has(st.baseId) || taken.has(st.baseId)) continue;
      found.set(st.baseId, st);
      for (const b of st.absorbed || []) taken.add(b);
    }
    const order = (st) => list.findIndex((x) => x.id === st.baseId);
    return [...found.values()].sort((a, b) => order(a) - order(b));
  }
  /** A sheet seen from its other face: face A and face B change places; the flat coordinates stay. */
  const turnOver = (p, th) => (p.k === 'panel' ? { ...p, o: V.add(p.o, V.mul(p.nB, th)), nB: V.mul(p.nB, -1) } : { ...p, aIsV: !p.aIsV });
  /** The pieces of a sheet moved rigidly in the flat (turned or mirrored by lin, then shifted by at). */
  function moveFlat(pieces, at, lin, aUp) {
    const pt = (p) => { const q = lin(p); return [at[0] + q[0], at[1] + q[1]]; };
    const out = pieces.map((p) => {
      if (p.k === 'panel') return { ...p, aUp, flat: { fo: pt(p.flat.fo), fx: lin(p.flat.fx), fy: lin(p.flat.fy) } };
      const fm = p.fm.arc ? { ...p.fm, fc: pt(p.fm.fc), fa0: lin(p.fm.fa0), fa1: lin(p.fm.fa1) } : { fo: pt(p.fm.fo), fs: lin(p.fm.fs), fd: lin(p.fm.fd) };
      return { ...p, fm };
    });
    return out.map((p) => (p.k === 'panel' ? p : { ...p, up: p.aIsV === aUp }));
  }
  FEATURES.sheetjoin = (f, ctx) => {
    const sheets = sheetsBefore(ctx, f);
    if (sheets.length < 2) fail(t('sheet.join.err.one_sheet'));
    if ((f.edges || []).length < 2) fail(t('sheet.join.err.pick'));
    const B = needBody(ctx);
    const sides = f.edges.map((ref) => {
      const er = pickedEdge(ctx, B, ref);
      if (er.type !== 'line') fail(t('sheet.join.err.straight'));
      for (const st of sheets) {
        try { return { st, ed: straightEdge(ctx, st, B, er, false) }; } catch { /* not an edge of this sheet: try the next */ }
      }
      return fail(t('sheet.join.err.not_sheet'));
    });
    if (sides[0].st === sides[1].st) fail(t('sheet.join.err.same_sheet'));
    sides.sort((a, b) => sheets.indexOf(a.st) - sheets.indexOf(b.st));   // the earlier sheet stays where it is in the flat
    const [one, two] = sides, th = one.st.t, r = f.r ?? one.st.r, warnings = [];
    const e = one.ed.e, along = (p) => V.dot(p, e);
    const span = sides.map(({ ed }) => [along(ed.A), along(ed.B)].sort((a, b) => a - b));
    const lo = Math.max(span[0][0], span[1][0]), hi = Math.min(span[0][1], span[1][1]);
    /** What joinByBend needs of one wall: a point of its edge on face A, its direction, and the length a trim may take. */
    const wall = ({ st, ed }) => {
      const p = ed.panel, n = [V.dot(ed.u, p.x), V.dot(ed.u, p.y)], at = panelLocal(p, ed.A), edgeAt = n[0] * at[0] + n[1] * at[1];
      const len = edgeAt - Math.min(...p.region.flat().map((q) => n[0] * q[0] + n[1] * q[1]));
      return { p: V.dot(ed.v, p.nB) > 0 ? V.sub(ed.A, V.mul(p.nB, st.t)) : ed.A, dir: ed.u, nB: p.nB, edge: ed.e, t: st.t, len, n, edgeAt };
    };
    let w1 = wall(one), w2 = wall(two), turned = false;
    const sheet = { t: th, r, k: one.st.k, table: one.st.table };
    const geo = () => joinByBend(w1, w2, { ...sheet, r: Math.max(r, RMIN * th) });
    let g = geo();
    if (!g.ok && g.code === 'sides') {   // the second wall's face A is on the other side of the joined sheet
      turned = true;
      two.st = { ...two.st, pieces: two.st.pieces.map((p) => turnOver(p, two.st.t)) };
      two.ed = { ...two.ed, panel: turnOver(two.ed.panel, two.st.t) };
      w2 = wall(two);
      g = geo();
    }
    const n3 = (v) => +v.toFixed(3);
    if (!g.ok) fail(t('sheet.join.err.' + g.code, g.code === 'thickness' ? { a: n3(g.params.a), b: n3(g.params.b) } : g.code === 'too_short' ? { wall: g.params.wall, need: n3(g.params.need), have: n3(g.params.have) } : {}));
    if (!(hi - lo > 1e-6)) fail(t('sheet.join.err.no_overlap'));

    const eps = 2e-5 * Math.max(1, th), cuts = [], adds = [];
    /** A box beside a wall's edge: from x0 to x1 out from the edge, from s0 to s1 along the shared axis, through the wall. */
    const box = (ed, x0, x1, s0, s1, over) => {
      const Z = V.cross(ed.u, ed.v), a0 = s0 - along(ed.A), a1 = s1 - along(ed.A), sg = V.dot(Z, e) > 0 ? 1 : -1;
      return prism(ctx, [[x0, -th - over], [x1, -th - over], [x1, over], [x0, over]], ed.u, ed.v, Z, ed.A, Math.min(sg * a0, sg * a1), Math.max(sg * a0, sg * a1));
    };
    /** Trim or extend one wall to its tangent line → its pieces and the panel that now ends there. */
    const fit = ({ st, ed }, w, change, i) => {
      let pieces = st.pieces, end = ed.panel;
      const from = st.pieces.findIndex((p) => p.id === ed.panel.id);
      if (change < -1e-9) {
        const [s0, s1] = span[i], over = 1e-3 * Math.max(1, -change), p = ed.panel;
        const m = box(ed, change, over, s0 - 1e-4, s1 + 1e-4, over);
        cuts.push({ m, op: 'cut', surfs: [MF.plane(`${f.id}.trim:${i}`, ed.u, V.add(ed.A, V.mul(ed.u, change)))] });   // i18n-ignore: a face name (identifier)
        const t2 = [V.dot(e, p.x), V.dot(e, p.y)], o2 = along(p.o);
        end = { ...p, region: clipKeep(p.region, { na: w.n[0], nb: w.n[1], c: w.edgeAt + change, w: -change + 1e-6, ta: t2[0], tb: t2[1], t0: s0 - o2 - 1e-4, t1: s1 - o2 + 1e-4 }) };
        pieces = pieces.map((x, k) => (k === from ? end : x));
      } else if (change > 1e-9) {
        const p = ed.panel, corner = (s, x) => { const q = panelLocal(p, V.add(V.add(ed.A, V.mul(e, s - along(ed.A))), V.mul(ed.u, x))); return [q[0], q[1]]; };
        const q = V.add(ed.A, V.mul(e, (lo + hi) / 2 - along(ed.A)));
        adds.push({ m: box(ed, -eps, change, lo, hi, 0), op: 'add', surfs: [MF.plane(`${f.id}.side:ext${i}`, ed.v, ed.A), MF.plane(`${f.id}.side:oext${i}`, ed.v, V.sub(ed.A, V.mul(ed.v, th))),   // i18n-ignore: face names
          MF.plane(`${f.id}.side:exts${i}`, e, V.add(ed.A, V.mul(e, lo - along(ed.A)))), MF.plane(`${f.id}.side:exte${i}`, e, V.add(ed.A, V.mul(e, hi - along(ed.A))))] });   // i18n-ignore: face names
        end = { id: `${f.id}:e${i}`, feat: f.id, k: 'panel', parent: p.id, j: q, o: p.o, x: p.x, y: p.y, nB: p.nB, region: [ccw([corner(lo, 0), corner(hi, 0), corner(hi, change), corner(lo, change)])], flat: p.flat, aUp: p.aUp };
        pieces = [...pieces, end];
      }
      return { pieces, end };
    };
    const a = fit(one, w1, g.walls[0].change, 0), b = fit(two, w2, g.walls[1].change, 1);

    // the merged sheet, then the bend from wall one's new end
    const st = edit({ ...one.st, kind: one.st.kind === 'bent' || two.st.kind === 'bent' ? 'bent' : one.st.kind,
      pieces: a.pieces, flanges: { ...one.st.flanges, ...two.st.flanges }, notes: [...new Set([...one.st.notes, ...two.st.notes])],
      absorbed: [...(one.st.absorbed || []), two.st.baseId, ...(two.st.absorbed || [])] }, f);
    const atLo = (p) => V.add(p, V.mul(e, lo - along(p)));
    const v = g.up ? V.mul(w1.nB, -1) : w1.nB;
    const S0 = atLo(g.up ? g.tangents[0] : V.add(g.tangents[0], V.mul(w1.nB, th)));
    const made = attach(ctx, f, st, { panel: a.end, S0, e, u: one.ed.u, v, run: hi - lo }, { theta: g.theta, r, L: 0 }, warnings);
    // a hair of wall two reaching into the bend, so the two solids are one
    adds.push({ m: box(two.ed, g.walls[1].change - eps, g.walls[1].change + eps, lo, hi, 0), op: 'add', surfs: [] });

    // wall two's flat, laid against the far side of the bend
    const Q2 = atLo(g.tangents[1]), flat2 = flatOf(b.end, Q2), ax = linOf(b.end, e), ux = linOf(b.end, two.ed.u);
    const { fm } = made.bend;
    const lin = (d) => { const s = d[0] * ax[0] + d[1] * ax[1], x = d[0] * ux[0] + d[1] * ux[1]; return [fm.fs[0] * s - fm.fd[0] * x, fm.fs[1] * s - fm.fd[1] * x]; };
    const moved = lin(flat2);
    const target = [fm.fo[0] + fm.fd[0] * made.ba - moved[0], fm.fo[1] + fm.fd[1] * made.ba - moved[1]];
    st.pieces.push(...moveFlat(b.pieces, target, lin, a.end.aUp));
    const warning = store(ctx, f, st, warnings);
    return { tools: [...cuts, ...adds, made.tool], warning, info: { join: { angle: g.angle, r, changes: g.walls.map((x) => x.change), turned } } };
  };

  // ------------------------------------------------------------ hem
  FEATURES.sheethem = (f, ctx) => {
    const st = edit(stateFor(ctx, f), f);
    const B = needBody(ctx);
    const er = pickedEdge(ctx, B, f.edge);
    if (er.type !== 'line') fail(t('sheet.err.straight'));
    const ed = straightEdge(ctx, st, B, er, f.flip);
    const { o0, run } = offsetRun(f, ed.len);
    let theta = Math.PI, r = 0, L = f.length;
    if (f.hem === 'open') { if (!(f.gap > 1e-9)) fail(t('sheet.hem.err.gap')); r = f.gap / 2; }
    if (f.hem === 'teardrop' || f.hem === 'rolled') { if (!(f.r > 1e-9)) fail(t('sheet.hem.err.radius')); r = f.r; theta = f.angle * DEG; }
    if (f.hem === 'rolled') L = 0;
    if (f.hem === 'teardrop' && Math.sin(theta) < 0) {
      // the return runs back down towards the sheet: it must stop before it reaches it
      const max = (Math.max(r, RMIN * st.t) * (1 - Math.cos(theta)) - RMIN * st.t) / -Math.sin(theta);
      if (L > max + 1e-9) fail(t('sheet.hem.err.too_long', { max: +Math.max(0, max).toFixed(3) }));
    }
    const warnings = [];
    const a = attach(ctx, f, st, { ...ed, S0: V.add(ed.A, V.mul(ed.e, o0)), run }, { theta, r, L }, warnings);
    return { tools: [a.tool], warning: store(ctx, f, st, warnings) };
  };

  // ------------------------------------------------------------ contour flange
  FEATURES.sheetcontour = (f, ctx) => {
    const st = edit(stateFor(ctx, f), f);
    const { sk } = sketchOf(ctx, f.sketch);
    let pts = openChain(sk);
    if (!pts) fail(t('sheet.contour.err.chain'));
    if (Math.hypot(...pts[pts.length - 1]) < Math.hypot(...pts[0])) pts = [...pts].reverse();   // it starts at the end nearer the sketch origin
    const B = needBody(ctx);
    const er = pickedEdge(ctx, B, f.edge);
    if (er.type !== 'line') fail(t('sheet.err.straight'));
    const ed = straightEdge(ctx, st, B, er, f.flip);
    const { o0, run } = offsetRun(f, ed.len);
    const lines = pts.slice(1).map((p, i) => ({ len: Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), a: Math.atan2(p[1] - pts[i][1], p[0] - pts[i][0]) }));
    const norm = (x) => { while (x > Math.PI) x -= 2 * Math.PI; while (x <= -Math.PI) x += 2 * Math.PI; return x; };
    const turns = lines.map((l, i) => norm(i ? l.a - lines[i - 1].a : l.a));
    turns.forEach((x, i) => { if (Math.abs(x) < 1e-6 || Math.abs(Math.abs(x) - Math.PI) < 1e-6) fail(t(i ? 'sheet.contour.err.straight_on' : 'sheet.contour.err.first')); });
    const warnings = [], tools = [];
    // the drawn face starts as face v of the picked edge and stays the same side of the metal; `n` is its outward normal here
    let path = V.add(ed.A, V.mul(ed.e, o0)), n = ed.v, u = ed.u, panel = ed.panel;
    // the radius of the drawn face in each corner: its own when the bend turns toward it, r + t when it turns away
    const rPath = (x, r) => (x > 0 ? r : r + st.t);
    lines.forEach((l, i) => {
      const next = turns[i + 1];
      const own = i ? rPath(turns[i], st.r) * Math.tan(Math.abs(turns[i]) / 2) : 0;
      const end = next === undefined ? 0 : rPath(next, st.r) * Math.tan(Math.abs(next) / 2);
      const L = l.len - own - end;
      if (L < -1e-9) fail(t('sheet.err.short_leg', { n: i + 1, len: +l.len.toFixed(4), need: +(own + end).toFixed(4) }));
      const toward = turns[i] > 0;
      const v = toward ? n : V.mul(n, -1), S0 = toward ? path : V.sub(path, V.mul(n, st.t));
      const a = attach(ctx, f, st, { panel, S0, e: ed.e, u, v, run }, { theta: Math.abs(turns[i]), r: st.r, L: Math.max(0, L), tag: i ? String(i + 1) : '', name: lines.length > 1 ? `${f.name} ${i + 1}` : f.name }, warnings);   // i18n-ignore: a bend's name
      tools.push(a.tool);
      panel = a.tip.panel; u = a.tip.u;
      n = toward ? a.tip.v : V.mul(a.tip.v, -1);
      path = toward ? a.tip.S0 : V.sub(a.tip.S0, V.mul(a.tip.v, st.t));
    });
    return { tools, warning: store(ctx, f, st, warnings) };
  };

  // ------------------------------------------------------------ miter flange
  FEATURES.sheetmiter = (f, ctx) => {
    const st = edit(stateFor(ctx, f), f);
    if (!f.edges.length) fail(t('sheet.miter.err.pick'));
    const B = needBody(ctx);
    const edges = f.edges.map((ref) => {
      const er = pickedEdge(ctx, B, ref);
      if (er.type !== 'line') fail(t('sheet.err.straight'));
      return straightEdge(ctx, st, B, er, f.flip);
    });
    const first = edges[0], tol = 1e-3 * Math.max(1, sizeOf(st) / 100);
    if (edges.some((x) => x.panel.id !== first.panel.id || V.dot(x.v, first.v) < 0.9999)) fail(t('sheet.miter.err.one_face'));
    const theta = f.angle * DEG;
    const ends = edges.map((x) => [x.A, x.B]);
    const warnings = [], tools = [];
    edges.forEach((ed, i) => {
      const miter = [null, null];
      for (const end of [0, 1]) {
        const P = ends[i][end];
        const others = [];
        ends.forEach((o, j) => { if (j !== i) for (const k of [0, 1]) if (V.len(V.sub(o[k], P)) <= tol) others.push([j, k]); });
        if (others.length > 1) fail(t('sheet.miter.err.branch'));
        if (!others.length) continue;
        const [j, k] = others[0];
        const di = V.norm(V.sub(ends[i][1 - end], P)), dj = V.norm(V.sub(ends[j][1 - k], P));
        const turn = Math.PI - Math.acos(Math.max(-1, Math.min(1, V.dot(di, dj))));
        if (turn > 150 * DEG) fail(t('sheet.miter.err.sharp'));
        if (turn < 1e-6) continue;
        // convex (the outline turns away from the side the flanges stand on) or an inside corner, where the flanges shorten
        const sense = V.dot(dj, ed.u) < 0 ? 1 : -1;
        miter[end] = { tan: sense * Math.tan(turn / 2), off: f.gap / (2 * Math.cos(turn / 2)) };
      }
      // an edge's A end is the start of the run when e points from A to B
      const along = V.dot(V.sub(ed.B, ed.A), ed.e) > 0;
      const a = attach(ctx, f, st, { ...ed, S0: along ? ed.A : ed.B, run: ed.len }, { theta, r: st.r, L: f.length, miter: along ? miter : [miter[1], miter[0]], tag: i ? String(i + 1) : '', name: edges.length > 1 ? `${f.name} ${i + 1}` : f.name }, warnings);   // i18n-ignore: a bend's name
      tools.push(a.tool);
    });
    return { tools, warning: store(ctx, f, st, warnings) };
  };

  // ------------------------------------------------------------ walls (corner closure; 0.14 MW.277 corner seam and rip)
  /** Loops in a panel's own coordinates, extruded from height h0 to h1 along its nB. */
  function slab(ctx, p, section, h0, h1) {
    const Z = V.cross(p.x, p.y), same = V.dot(Z, p.nB) > 0;
    return ctx.T(ctx.T(section.extrude(h1 - h0)).transform(V.basisMatrix(p.x, p.y, Z, V.add(p.o, V.mul(p.nB, same ? h0 : h1)))));
  }
  /**
   * Move the end of a wall: the end runs from p0 to p1 (the panel's coordinates), u2 points out of it. ext > 0 adds that much
   * metal (and a piece of sheet for the flat), ext < 0 takes it off. → a tool, or null when nothing moves.
   */
  function growWall(ctx, f, st, panel, p0, p1, u2, ext, i) {
    if (Math.abs(ext) <= 1e-9) return null;
    const th = st.t, eps = 2e-5 * Math.max(1, th);
    const at = (p, d) => [p[0] + u2[0] * d, p[1] + u2[1] * d];
    const el = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), e2 = [(p1[0] - p0[0]) / el, (p1[1] - p0[1]) / el];
    const cut = ext < 0;
    const along = (p, d) => [p[0] + e2[0] * d, p[1] + e2[1] * d];
    const a = cut ? along(p0, -eps) : p0, b = cut ? along(p1, eps) : p1, lo = cut ? ext : -eps, hi = cut ? eps : ext;
    const section = ctx.T(new ctx.M.CrossSection([ccw([at(a, lo), at(a, hi), at(b, hi), at(b, lo)])], 'Positive'));
    const m = cut ? slab(ctx, panel, section, -eps, th + eps) : slab(ctx, panel, section, 0, th);
    const to3 = (p) => panelPoint(panel, p[0], p[1]);
    const dir3 = (d) => V.add(V.mul(panel.x, d[0]), V.mul(panel.y, d[1]));
    if (cut) {
      // the wall's own outline ends where the metal now does, so its new end edge can be picked
      const c = u2[0] * p0[0] + u2[1] * p0[1];
      if (panel.region.flat().every((q) => u2[0] * q[0] + u2[1] * q[1] <= c + 1e-6)) {
        st.pieces = st.pieces.map((p) => (p.id === panel.id ? { ...p, region: clipLoops(p.region, u2[0], u2[1], c + ext) } : p));
      }
    } else {
      st.add({ k: 'panel', parent: panel.id, j: to3([(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2]), o: panel.o, x: panel.x, y: panel.y, nB: panel.nB,
        region: [ccw([p0, at(p0, ext), at(p1, ext), p1])], flat: panel.flat, aUp: panel.aUp, ...(panel.clips ? { clips: panel.clips } : {}) });
    }
    const nm = (k) => `${f.id}.side:${k}${i}`;   // i18n-ignore: a face name (identifier)
    const surfs = [MF.plane(nm('leg'), panel.nB, panel.o), MF.plane(nm('oleg'), panel.nB, V.add(panel.o, V.mul(panel.nB, th))), MF.plane(nm('end'), dir3(u2), to3(at(p0, ext))),
      MF.plane(nm('tip'), dir3(e2), to3(p1)), MF.plane(nm('root'), dir3(e2), to3(p0))];
    return { m, op: cut ? 'cut' : 'add', surfs };
  }

  /** The panel a wall hangs from: a piece added by a closure or a seam stands for the wall it was added to. */
  function wallOf(st, p) {
    let w = p;
    for (let up = st.pieces.find((q) => q.id === w.parent); up && up.k === 'panel'; up = st.pieces.find((q) => q.id === w.parent)) w = up;
    return w;
  }
  /** Where a bend leaves the flat part P: { p (the panel's coordinates), d (unit) }, or null for a curved edge. */
  function hingeOn(bend, P) {
    if (bend.sec.arc) return null;
    let at = bend.sec.o;
    if (bend.parent !== P.id) at = V.add(V.add(at, V.mul(bend.sec.v, bend.r3)), V.mul(V.sub(V.mul(bend.sec.u, Math.sin(bend.theta)), V.mul(bend.sec.v, Math.cos(bend.theta))), bend.r3));   // the bend's far end
    const l = panelLocal(P, at), d = [V.dot(bend.sec.e, P.x), V.dot(bend.sec.e, P.y)], n = Math.hypot(...d);
    return { p: [l[0], l[1]], d: [d[0] / n, d[1] / n] };
  }
  /** The flat parts a wall is bent from: [{ bend, panel }]. */
  function bentFrom(st, wall) {
    const out = [];
    for (const b of st.pieces) {
      if (b.k !== 'bend') continue;
      if (b.id === wall.parent) { const P = st.pieces.find((p) => p.id === b.parent); if (P?.k === 'panel') out.push({ bend: b, panel: P }); }
      else if (b.parent === wall.id) { const P = st.pieces.find((p) => p.parent === b.id && p.k === 'panel'); if (P) out.push({ bend: b, panel: P }); }
    }
    return out;
  }
  /** The relief where the bends of two walls end: a hole or a square cut through the flat part they leave, centred where their bend lines cross. */
  function seamRelief(ctx, f, st, a, b) {
    const A = bentFrom(st, a), B = bentFrom(st, b);
    let hit = null;
    for (const x of A) for (const y of B) if (!hit && x.panel.id === y.panel.id) hit = { P: x.panel, h: [hingeOn(x.bend, x.panel), hingeOn(y.bend, y.panel)], r3: Math.max(x.bend.r3, y.bend.r3) };
    if (!hit || !hit.h[0] || !hit.h[1]) fail(t('sheet.seam.err.relief'));
    const [g, h] = hit.h, den = g.d[0] * h.d[1] - g.d[1] * h.d[0];
    if (Math.abs(den) < 1e-6) fail(t('sheet.seam.err.relief'));
    const k = ((h.p[0] - g.p[0]) * h.d[1] - (h.p[1] - g.p[1]) * h.d[0]) / den;
    const c = [g.p[0] + g.d[0] * k, g.p[1] + g.d[1] * k], half = f.size / 2, P = hit.P;
    const n = Math.max(16, ctx.part.resolution || 64), side = [-g.d[1], g.d[0]];
    const poly = f.relief === 'round' ? Array.from({ length: n }, (_, i) => [c[0] + half * Math.cos(2 * Math.PI * i / n), c[1] + half * Math.sin(2 * Math.PI * i / n)])
      : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [c[0] + half * (i * g.d[0] + j * side[0]), c[1] + half * (i * g.d[1] + j * side[1])]);
    const high = hit.r3 + 2 * st.t;   // through the flat part and the start of both bends
    const m = slab(ctx, P, ctx.T(new ctx.M.CrossSection([ccw(poly)], 'Positive')), -high, high);
    const nm = `${f.id}.relief:0`, c3 = panelPoint(P, c[0], c[1]);   // i18n-ignore: a face name (identifier)
    const dir3 = (d) => V.add(V.mul(P.x, d[0]), V.mul(P.y, d[1]));
    const surfs = f.relief === 'round' ? [MF.cylinder(nm, c3, P.nB, half)]
      : [g.d, side].flatMap((d) => [MF.plane(nm, dir3(d), V.add(c3, V.mul(dir3(d), half))), MF.plane(nm, dir3(d), V.sub(c3, V.mul(dir3(d), half)))]);
    return { m, op: 'cut', surfs };
  }
  /** The gap a rip or seam is built with: never under the narrowest, and it says so. */
  function gapFor(st_t, gap, warnings) {
    const min = minGap(st_t);
    if (gap === null || gap === undefined) return { g: min };
    if (gap >= min - 1e-12) return { g: gap };
    const under = { gap: +gap.toFixed(4), min: +min.toFixed(4) };
    warnings.push(t('sheet.gap.warn.under', under));
    return { g: min, under };
  }

  // ------------------------------------------------------------ 0.14 MW.277: corner seam between two walls
  FEATURES.sheetseam = (f, ctx) => {
    const st = edit(stateFor(ctx, f), f);
    if (f.edges.length !== 2) fail(t('sheet.seam.err.pick'));
    const B = needBody(ctx);
    const warnings = [], th = st.t, { g, under } = gapFor(th, f.gap, warnings);
    const ends = f.edges.map((ref) => {
      const er = pickedEdge(ctx, B, ref);
      if (er.type !== 'line') fail(t('sheet.err.straight'));
      const ed = straightEdge(ctx, st, B, er, false);
      return { ...ed, wall: wallOf(st, ed.panel) };
    });
    const [a, b] = ends;
    if (a.wall.id === b.wall.id) fail(t('sheet.seam.err.same'));
    const corner = V.cross(a.panel.nB, b.panel.nB);
    if (!(V.len(corner) > 0.1)) fail(t('sheet.seam.err.apart'));
    const d = V.norm(corner);
    const span = (x) => [V.dot(x.A, d), V.dot(x.B, d)].sort((p, q) => p - q);
    const [sa, sb] = [span(a), span(b)];
    if (ends.some((x) => Math.abs(V.dot(x.e, d)) < 0.999) || !(Math.min(sa[1], sb[1]) - Math.max(sa[0], sb[0]) > 1e-3)) fail(t('sheet.seam.err.apart'));
    // from each end, along the wall and out of it: how far to the near and to the far face of the other wall
    const reach = (x, y) => {
      const den = V.dot(x.u, y.panel.nB);
      if (Math.abs(den) < 0.1) fail(t('sheet.seam.err.apart'));
      return [0, th].map((h) => V.dot(V.sub(V.add(y.panel.o, V.mul(y.panel.nB, h)), x.A), y.panel.nB) / den).sort((p, q) => p - q);
    };
    const R = [reach(a, b), reach(b, a)];
    const far = 10 * (th + st.r) + g;
    if (R.some(([near]) => Math.abs(near) > far)) fail(t('sheet.seam.err.apart'));
    const ext = f.seam === 'first' ? [R[0][1], R[1][0] - g] : f.seam === 'second' ? [R[0][0] - g, R[1][1]] : [R[0][0] - g / Math.SQRT2, R[1][0] - g / Math.SQRT2];
    const tools = [];
    if (f.relief !== 'none') tools.push(seamRelief(ctx, f, st, a.wall, b.wall));
    // what is cut back goes first, so it cannot take metal the other wall was just given
    for (const i of [0, 1].sort((p, q) => ext[p] - ext[q])) {
      const x = ends[i], p = x.panel;
      const l0 = panelLocal(p, x.A), l1 = panelLocal(p, x.B), u2 = [V.dot(x.u, p.x), V.dot(x.u, p.y)];
      if (ext[i] < 0 && !p.region.flat().some((q) => u2[0] * (q[0] - l0[0]) + u2[1] * (q[1] - l0[1]) < ext[i] - 1e-6)) fail(t('sheet.seam.err.short'));
      tools.push(growWall(ctx, f, st, p, [l0[0], l0[1]], [l1[0], l1[1]], u2, ext[i], i));
    }
    return { tools: tools.filter(Boolean), warning: store(ctx, f, st, warnings), info: { gap: g, ...(under ? { gapUnder: under } : {}) } };
  };

  // ------------------------------------------------------------ 0.14 MW.277: rip
  /** A cut that would leave a piece of the part on its own is refused. */
  function keepsOne(ctx, m) {
    const count = (body) => body.decompose().map((x) => ctx.T(x)).length;
    if (count(ctx.T(ctx.body.subtract(m))) > count(ctx.body)) fail(t('sheet.rip.err.loose'));
  }
  /** The sheet as the features before f left it, or null when the part is still a plain solid there. */
  function stateBefore(ctx, f) {
    const i = ctx.part.features.findIndex((x) => x.id === f.id);
    const base = sheetOf(ctx.part, i);
    return base && ctx.results.get(base.id)?.status === 'ok' && ctx.sheetmetal.get(base.id) ? stateFor(ctx, f) : null;
  }
  /** The corner between two walls of a thin solid, cut along the middle of the angle (half the gap off each wall). */
  function ripCorner(ctx, f, B, er, warnings) {
    const F = solidFaces(B);
    const tol = 1e-3 * Math.max(1, V.len(V.sub(er.b, er.a)) / 100);
    const on = (fc, q) => Math.abs(V.dot(V.sub(q, fc.o), fc.n)) <= tol;
    const cands = B.faces.map((fc, i) => i).filter((i) => B.faces[i].type === 'plane' && er.faces.includes(B.faces[i].name) && on(B.faces[i], er.a) && on(B.faces[i], er.b));
    const e = V.norm(V.sub(er.b, er.a)), len = V.len(V.sub(er.b, er.a));
    /** The direction in face i from the edge into the face (null: the face has no triangle on this edge). */
    const into = (i) => {
      const off = (q) => { const d = V.sub(q, er.a); return V.sub(d, V.mul(e, V.dot(d, e))); };
      for (const q of F.trisOf[i]) {
        const ps = F.corners(q), onLine = ps.filter((p) => V.len(off(p)) <= tol && V.dot(V.sub(p, er.a), e) > -tol && V.dot(V.sub(p, er.a), e) < len + tol);
        if (onLine.length === 2) return V.norm(off(ps.find((p) => !onLine.includes(p))));
      }
      return null;
    };
    for (const i of cands) for (const j of cands) {
      if (j === i) continue;
      const n1 = F.normalOf(i), n2 = F.normalOf(j), c = V.dot(n1, n2), u2 = into(j);
      if (Math.abs(c) > 0.996 || !u2) continue;
      const thick = [...F.partners(i), ...F.partners(j)];
      if (!thick.length) continue;
      const th = Math.min(...thick);
      if (![i, j].every((k) => F.partners(k).some((x) => Math.abs(x - th) <= 2e-4 * Math.max(1, th)))) continue;
      // an inside corner is read from the outside corner behind it
      const outer = V.dot(u2, n1) < 0;
      const Q = outer ? er.a : V.sub(er.a, V.mul(V.add(n1, n2), th / (1 + c)));
      const m1 = outer ? n1 : V.mul(n1, -1), m2 = outer ? n2 : V.mul(n2, -1);
      const sum = V.add(m1, m2), cosHalf = V.len(sum) / 2, w = V.mul(V.norm(sum), -1), s = V.norm(V.cross(e, w));
      const { g, under } = gapFor(th, f.gap, warnings);
      const eps = 1e-3 * Math.max(1, th), tanHalf = Math.sqrt(Math.max(0, 1 - cosHalf * cosHalf)) / cosHalf;
      const depth = th / cosHalf + g / 2 * tanHalf + eps, over = th / cosHalf + g;
      const Z = V.cross(w, s), same = V.dot(Z, e) > 0;
      const cs = ctx.T(new ctx.M.CrossSection([[[-g - eps, -g / 2], [depth, -g / 2], [depth, g / 2], [-g - eps, g / 2]]], 'Positive'));
      const m = ctx.T(ctx.T(cs.extrude(len + 2 * over)).transform(V.basisMatrix(w, s, Z, V.add(Q, V.mul(e, same ? -over : len + over)))));
      keepsOne(ctx, m);
      const surfs = [-1, 1].map((k) => MF.plane(`${f.id}.side:rip${k < 0 ? 0 : 1}`, s, V.add(Q, V.mul(s, k * g / 2))));   // i18n-ignore: a face name (identifier)
      surfs.push(MF.plane(`${f.id}.side:end`, w, V.add(Q, V.mul(w, depth))));   // i18n-ignore: a face name (identifier)
      return { tools: [{ m, op: 'cut', surfs }], info: { gap: g, ...(under ? { gapUnder: under } : {}) } };
    }
    return fail(t('sheet.rip.err.not_corner'));
  }
  /** One wall of the sheet parted along the drawn line (carried right across it), half the gap off each side. */
  function ripLine(ctx, f, prev, warnings) {
    const st = edit(prev, f);
    const { panel, p, q } = lineOnPanel(ctx, f, st);
    const th = st.t, { g, under } = gapFor(th, f.gap, warnings), eps = 1e-3;
    const l0 = panelLocal(panel, p), l1 = panelLocal(panel, q);
    const dl = Math.hypot(l1[0] - l0[0], l1[1] - l0[1]), d = [(l1[0] - l0[0]) / dl, (l1[1] - l0[1]) / dl], n = [-d[1], d[0]], c = n[0] * l0[0] + n[1] * l0[1];
    let wall = panel.region;
    for (const cl of panel.clips || []) wall = clipLoops(wall, cl.na, cl.nb, cl.c);
    const sides = [[n[0], n[1], c - g / 2], [-n[0], -n[1], -c - g / 2]];
    if (sides.some(([na, nb, k]) => !clipLoops(wall, na, nb, k).length)) fail(t('sheet.rip.err.across'));
    const reach = 2 * Math.max(1, ...wall.flat().map((x) => Math.hypot(x[0] - l0[0], x[1] - l0[1]))) + g;
    const at = (s, k) => [l0[0] + d[0] * s + n[0] * k, l0[1] + d[1] * s + n[1] * k];
    const strip = ctx.T(new ctx.M.CrossSection([ccw([at(-reach, -g / 2), at(reach, -g / 2), at(reach, g / 2), at(-reach, g / 2)])], 'Positive'));
    const own = ctx.T(ctx.T(new ctx.M.CrossSection(wall, 'EvenOdd')).offset(eps, 'Miter'));
    const cut = ctx.T(own.intersect(strip));
    if (cut.isEmpty()) fail(t('sheet.rip.err.across'));
    const m = slab(ctx, panel, cut, -eps, th + eps);
    keepsOne(ctx, m);
    // the sheet: the wall is two flat parts now; what hung on it only beyond the gap hangs on the second
    const keep = clipLoops(panel.region, ...sides[0]), go = clipLoops(panel.region, ...sides[1]);
    const beyond = (pt) => { const l = panelLocal(panel, pt); return n[0] * l[0] + n[1] * l[1] > c; };
    st.pieces = st.pieces.map((x) => (x.id === panel.id ? { ...x, region: keep } : x));
    const { id: _id, feat: _by, ...rest } = panel;
    const second = st.add({ ...rest, region: go });
    st.pieces = st.pieces.map((x) => (x.parent === panel.id && x.id !== second.id && x.j && beyond(x.j) ? { ...x, parent: second.id } : x));
    const dir3 = V.add(V.mul(panel.x, d[0]), V.mul(panel.y, d[1])), n3 = V.add(V.mul(panel.x, n[0]), V.mul(panel.y, n[1]));
    const surfs = [-1, 1].map((k) => MF.plane(`${f.id}.side:rip${k < 0 ? 0 : 1}`, n3, V.add(panelPoint(panel, l0[0], l0[1]), V.mul(n3, k * g / 2))));   // i18n-ignore: a face name (identifier)
    surfs.push(MF.plane(`${f.id}.side:end`, dir3, panelPoint(panel, l0[0], l0[1])));   // i18n-ignore: a face name (identifier)
    return { tools: [{ m, op: 'cut', surfs }], warning: store(ctx, f, st, warnings), info: { gap: g, ...(under ? { gapUnder: under } : {}) } };
  }
  FEATURES.sheetrip = (f, ctx) => {
    const prev = stateBefore(ctx, f), warnings = [];
    if (f.sketch) {
      if (!prev) fail(t('sheet.err.no_base'));
      needBody(ctx);
      return ripLine(ctx, f, prev, warnings);
    }
    if (!f.edge) fail(t('sheet.rip.err.pick'));
    // in a sheet every wall hangs from one bend: parting two of them there would leave one on its own
    if (prev) fail(t('sheet.rip.err.on_sheet'));
    const B = needBody(ctx);
    const er = pickedEdge(ctx, B, f.edge);
    if (er.type !== 'line') fail(t('sheet.err.straight'));
    const out = ripCorner(ctx, f, B, er, warnings);
    return { ...out, warning: warnings.length ? warnings.join(' ') : undefined };
  };

  // ------------------------------------------------------------ 0.15: formed shapes (dimple, louver, bridge, round emboss)
  /** The places of a sketch: its points that no line, arc or circle uses. */
  function formPlaces(sk) {
    const used = new Set();
    for (const e of sk.entities) if (e.type !== 'point') for (const v of Object.values(e)) if (typeof v === 'string') used.add(v);
    return sk.entities.filter((e) => e.type === 'point' && !e.construction && !used.has(e.id));
  }
  /** The form of a panel that a straight line (the panel's own coordinates, carried right across the wall) crosses, or null. */
  function formAcross(panel, l0, l1, th) {
    const dl = Math.hypot(l1[0] - l0[0], l1[1] - l0[1]);
    if (!(dl > 1e-12)) return null;
    const n = [-(l1[1] - l0[1]) / dl, (l1[0] - l0[0]) / dl];
    for (const fm of panel.forms || []) {
      const d = fm.outline.map((q) => (q[0] - l0[0]) * n[0] + (q[1] - l0[1]) * n[1]);
      if (Math.min(...d) - th < 0 && Math.max(...d) + th > 0) return fm;
    }
    return null;
  }
  /** The bend beside a wall that lies nearest the world point q: { bend, d (mm from q to where the wall ends) } or null. */
  function nearestBend(st, panel, q) {
    let best = null;
    for (const b of st.pieces) {
      if (b.k !== 'bend' || b.virtual || b.sec.arc || (b.parent !== panel.id && panel.parent !== b.id)) continue;
      let d;
      if (b.parent === panel.id) d = Math.abs(V.dot(V.sub(q, b.sec.o), b.sec.u));
      else {
        const P = V.add(b.sec.o, V.add(V.mul(b.sec.u, b.r3 * Math.sin(b.theta)), V.mul(b.sec.v, b.r3 - b.r3 * Math.cos(b.theta))));
        d = Math.abs(V.dot(V.sub(q, P), V.add(V.mul(b.sec.u, Math.cos(b.theta)), V.mul(b.sec.v, Math.sin(b.theta)))));
      }
      if (!best || d < best.d) best = { bend: b, d };
    }
    return best;
  }

  // ------------------------------------------------------------ 0.16 MW.1676: a formed shape across a bend, and a form from a body
  /** The body of this part a punch was copied from, left out of the sheet: → the body without it, or null when there is none to leave out. */
  function withoutPunchBody(ctx, from) {
    if (!from) return null;
    const parts = ctx.body.decompose().map((m) => ctx.T(m));
    if (parts.length < 2) return null;
    const same = (b) => [0, 1, 2].every((k) => Math.abs(b.min[k] - from.min[k]) < 1e-2 && Math.abs(b.max[k] - from.max[k]) < 1e-2);
    const keep = parts.filter((m) => !same(m.boundingBox()));
    if (keep.length === parts.length || !keep.length) return null;
    return keep.length === 1 ? keep[0] : ctx.T(ctx.M.Manifold.union(keep));
  }
  const bendRef = (ref) => { const c = ref.lastIndexOf('.'); return [ref.slice(0, c), +ref.slice(c + 1)]; };
  const BEND_FORM_TYPES = new Set(['sheetflange', 'sheetmiter', 'sheetcontour', 'sheetbend', 'sheetconvert']);
  /** A bend's two walls when a shape may be pressed across it: [{ panel, from(s), dir, name }, …] (parent, leg), else null. */
  function bendWalls(ctx, st, bend) {
    const made = ctx.part.features.find((x) => x.id === bend.fid);
    if (bend.virtual || bend.sec.arc || !made || !BEND_FORM_TYPES.has(made.type)) return null;
    const parent = st.pieces.find((p) => p.id === bend.parent), leg = st.pieces.find((p) => p.k === 'panel' && p.parent === bend.id);
    if (parent?.k !== 'panel' || !leg) return null;
    const { o, e, u, v } = bend.sec, sin = Math.sin(bend.theta), cos = Math.cos(bend.theta);
    const edge0 = (s) => V.add(o, V.mul(e, s));
    const edge1 = (s) => V.add(edge0(s), V.add(V.mul(u, bend.r3 * sin), V.mul(v, bend.r3 * (1 - cos))));
    const named = (p) => ctx.part.features.find((x) => x.id === p.feat)?.name || made.name;
    return [{ panel: parent, from: edge0, dir: V.mul(u, -1), name: named(parent) }, { panel: leg, from: edge1, dir: V.add(V.mul(u, cos), V.mul(v, sin)), name: named(leg) }];
  }
  /** The triangles (as [a, b] corner triples) that fill the loops of a cross-section. */
  function fillOf(cs, M) {
    const loops = cs.toPolygons();
    if (!loops.length) return [];
    const flat = loops.flat();
    return M.triangulate(loops).map((tr) => [0, 1, 2].map((k) => [flat[tr[k]][0], flat[tr[k]][1]]));
  }
  const hullOf = (loops, M, T) => { const h = T(M.CrossSection.hull([T(new M.CrossSection(loops, 'Positive'))])); return h.toPolygons()[0].map((q) => [q[0], q[1]]); };
  /**
   * One shape pressed across a bend at `s` along it, its middle `d` across the flat strip. acc: { adds, cuts, forms (bend id → entries),
   * ghosts (panel id → entries), tools (cache) }. The shape is built flat (the wall's frame) and carried round by sheet-foldmap.js.
   */
  function pressOnBend(ctx, st, f, bend, s, d, i, tag, acc) {
    const th = st.t, res = ctx.part.resolution || 64, M = ctx.M, T = ctx.T, name = f.name;
    const n3 = (v) => +(+v).toFixed(3);
    const walls = bendWalls(ctx, st, bend);
    if (!walls) fail(formWords('sheet.form.err.bend_kind', { name }));
    const deg = bend.theta / DEG;
    if (!(deg >= 30 - 1e-6 && deg <= 150 + 1e-6)) fail(formWords('sheet.form.err.bend_angle', { name, angle: n3(deg) }));
    if (bend.r3 < 0.3 * th - 1e-9) fail(formWords('sheet.form.err.bend_tight', { name, min: n3(0.3 * th) }));
    const inside = f.flip === true;
    if (!acc.tools) { try { acc.tools = formTools(M, T, f, th, res, 0.04 * th); } catch (e) { fail(e.message); } }
    const ang = ((TURNS.includes(f.shape) ? f.angle : 0) * Math.PI) / 180, cos = Math.cos(ang), sin = Math.sin(ang);
    const { e, u, v } = bend.sec, sg = V.dot(e, V.cross(u, v)) > 0 ? 1 : -1, dirX = (inside ? 1 : -1) * sg;
    const turned = ([x, y]) => [x * cos - y * sin, x * sin + y * cos];
    const toStrip = (p) => { const [x, y] = turned(p); return [s + dirX * x, d + y]; };
    const fp = formFootprint({ ...f, angle: 0 }, [0, 0], res, th);
    const h = acc.tools.add.boundingBox().max[2] - th;
    if (inside && h > bend.r3 - 0.1 * th + 1e-6) fail(formWords('sheet.form.err.bend_deep', { name, have: n3(h), max: n3(bend.r3 - 0.1 * th) }));
    const loop = ccw(fp.loop.map(toStrip)), hull = hullOf([loop], M, T);
    const around = T(T(new M.CrossSection([ccw(hull)], 'Positive')).offset(th, 'Round', 2, Math.max(16, res / 2)));
    const ring = around.toPolygons()[0].map((q) => [q[0], q[1]]), ss = ring.map((q) => q[0]);
    if (Math.min(...ss) < bend.s0 - 1e-6 || Math.max(...ss) > bend.s1 + 1e-6) fail(formWords('sheet.form.err.bend_wide', { name, len: n3(bend.s1 - bend.s0) }));
    // the gussets and the other shapes on this bend
    const meets = (other) => T(around.intersect(T(new M.CrossSection([ccw(other)], 'Positive')))).area() > 1e-9;
    if ((bend.gussets || []).some((g) => Math.min(...ss) < g.s + g.width / 2 && Math.max(...ss) > g.s - g.width / 2)) fail(formWords('sheet.form.err.bend_other', { name }));
    if ([...(bend.forms || []), ...(acc.forms.get(bend.id) || [])].some((o) => meets(o.outline))) fail(formWords('sheet.form.err.bend_other', { name }));
    // the walls it runs onto are whole there
    walls.forEach((w, k) => {
      const part = k === 0 ? clipLoops([ring], 0, 1, 0) : clipLoops([ring], 0, -1, -bend.ba);
      if (!part.length) return;
      const at = ([a, b]) => { const l = panelLocal(w.panel, V.add(w.from(a), V.mul(w.dir, k === 0 ? -b : b - bend.ba))); return [l[0], l[1]]; };
      const onWall = ccw(part[0].map(at)), cs = T(new M.CrossSection([onWall], 'Positive'));
      let region = w.panel.region;
      for (const c of w.panel.clips || []) region = clipLoops(region, c.na, c.nb, c.c);
      const bad = () => fail(formWords('sheet.form.err.bend_wall', { name, wall: w.name }));
      if (T(cs.subtract(T(new M.CrossSection(region, 'EvenOdd')))).area() > 1e-5 * Math.max(1, cs.area())) bad();
      for (const o of [...(w.panel.forms || []).filter((o) => o.fid !== f.id), ...(acc.ghosts.get(w.panel.id) || []).filter((o) => o.id !== `${f.id}.${i}`)]) if (T(cs.intersect(T(new M.CrossSection([ccw(o.outline)], 'Positive')))).area() > 1e-9) bad();
      const slabM = slab(ctx, w.panel, cs, 0, th);
      if (T(ctx.body.intersect(slabM)).volume() < slabM.volume() * (1 - 5e-4)) bad();
      const list = acc.ghosts.get(w.panel.id) || [];
      list.push({ id: `${f.id}.${i}`, fid: f.id, name: tag, shape: f.shape, ghost: true, outline: onWall });
      acc.ghosts.set(w.panel.id, list);
    });
    // the tools: turned, moved across the strip, carried round
    const surfs = () => [MF.other(`${f.id}.form:${i}`)];   // i18n-ignore: a face name (identifier)
    for (const [key, list, op] of [['add', acc.adds, 'add'], ['cut', acc.cuts, 'cut'], ['slit', acc.cuts, 'cut'], ['cut2', acc.cuts, 'cut']]) {
      if (!acc.tools[key]) continue;
      const flatTool = T(T(acc.tools[key].rotate([0, 0, ang / DEG])).translate([0, d, 0]));
      const folded = foldTool(M, T, flatTool, bend, th, inside, (x) => s + dirX * x);
      if (folded.status() !== 'NoError' || folded.isEmpty()) fail(formWords('sheet.form.err.bend_wall', { name, wall: walls[0].name }));
      list.push({ m: folded, op, surfs: surfs() });
    }
    // what the flat pattern draws, in strip coordinates
    const seg = (sg2) => sg2.map(toStrip), middle = toStrip([0, 0]);
    let fill = around;
    const circle = (c, r) => T(M.CrossSection.circle(r, 64).translate(c));
    if (fp.hole) fill = T(fill.subtract(circle(toStrip(fp.hole.c), fp.hole.r)));
    let tris;
    if (fp.fill) { fill = T(fill.subtract(circle(middle, fp.circle.r))); tris = [...fillOf(fill, M), ...fp.fill.map((tr) => tr.map(toStrip))]; } else tris = fillOf(fill, M);
    const list = acc.forms.get(bend.id) || [];
    list.push({ id: `${f.id}.${i}`, fid: f.id, name: tag, shape: f.shape, s, d, angle: TURNS.includes(f.shape) ? f.angle : 0, up: bend.aIsV ? inside : !inside,
      outline: loop, strip: ring, fill: tris, circle: fp.circle ? { c: middle, r: fp.circle.r } : null,
      ...(fp.cuts ? { cuts: fp.cuts.map(seg) } : {}), ...(fp.marks ? { marks: fp.marks.map(seg) } : {}), ...(fp.tabs ? { tabs: fp.tabs.map(toStrip) } : {}), ...(fp.hole ? { hole: { r: fp.hole.r } } : {}) });
    acc.forms.set(bend.id, list);
  }
  /** The bend whose flat strip the world point w (on a wall's plane) falls on: { bend, s, d } or null. */
  function bendUnder(ctx, st, w, tol) {
    for (const bend of st.pieces) {
      if (bend.k !== 'bend' || !bendWalls(ctx, st, bend)) continue;
      const parent = st.pieces.find((p) => p.id === bend.parent), l = panelLocal(parent, w);
      if (!(Math.abs(l[2]) <= tol || Math.abs(l[2] - st.t) <= tol)) continue;
      const q = panelFlat(parent, l[0], l[1]), { fo, fs, fd } = bend.fm, dx = q[0] - fo[0], dy = q[1] - fo[1], det = fs[0] * fd[1] - fs[1] * fd[0];
      const s = (dx * fd[1] - dy * fd[0]) / det, d = (fs[0] * dy - fs[1] * dx) / det;
      if (d >= 0 && d <= bend.ba && s >= bend.s0 && s <= bend.s1) return { bend, s, d };
    }
    return null;
  }
  const withBendForms = (st, acc) => {
    st.pieces = st.pieces.map((p) => (acc.forms.has(p.id) ? { ...p, forms: [...(p.forms || []), ...acc.forms.get(p.id)] } : acc.ghosts.has(p.id) ? { ...p, forms: [...(p.forms || []), ...acc.ghosts.get(p.id)] } : p));
  };
  /** Place = On a bend: the shape at its distance along the bend, once or in a row. */
  function formOnBend(f, ctx, st) {
    needBody(ctx);
    const bad = formSizeProblem(f, st.t);
    if (bad) fail(bad);
    if (!f.bend) fail(formWords('sheet.form.err.bend_pick', { name: f.name }));
    const [fid, k] = bendRef(f.bend), bend = st.pieces.filter((p) => p.k === 'bend' && p.fid === fid)[k];
    if (!bend) fail(formWords('sheet.form.err.bend_gone', { name: f.name }));
    const count = f.count, acc = { adds: [], cuts: [], forms: new Map(), ghosts: new Map(), tools: null };
    for (let i = 0; i < count; i++) {
      const s = bend.s0 + (f.spacing === 'even' ? (count === 1 ? f.from : (bend.s1 - bend.s0) * (i + 1) / (count + 1)) : f.from + i * f.spacing);
      pressOnBend(ctx, st, f, bend, s, bend.ba / 2 + f.across, i, count > 1 ? `${f.name} ${i + 1}` : f.name, acc);
    }
    withBendForms(st, acc);
    const body = f.shape === 'body' ? withoutPunchBody(ctx, f.punch.from) : null;
    return { ...(body ? { body } : {}), tools: [...acc.adds, ...acc.cuts], warning: store(ctx, f, st), info: { forms: count } };
  }

  FEATURES.sheetform = (f, ctx) => {
    const st = edit(stateFor(ctx, f), f);
    if (f.place === 'bend') return formOnBend(f, ctx, st);
    needBody(ctx);
    const { sk, frame } = sketchOf(ctx, f.sketch);
    const th = st.t, res = ctx.part.resolution || 64, M = ctx.M, T = ctx.T;
    if (f.shape === 'own' && f.outline) {   // 0.16: the outline of a shape of your own: the one closed loop of another sketch, about that sketch's origin
      const o = sketchOf(ctx, f.outline), pr = profile(o.sk, res);
      if (pr.error || !pr.loops.length) fail(pr.error || t('sheet.form.err.own_none'));
      if (pr.loops.length > 1) fail(t('sheet.form.err.own_inner'));
      f = { ...f, loops: [pr.loops[0].map((q) => [q[0], q[1]])] };
    }
    const bad = formSizeProblem(f, th);
    if (bad) fail(bad);
    const places = formPlaces(sk);
    if (!places.length) fail(t('sheet.form.err.no_points'));
    if (places.length > FORM_MAX) fail(t('sheet.form.err.many', { max: FORM_MAX }));
    const tol = 1e-3 * Math.max(1, sizeOf(st) / 100);
    const toolsBy = new Map();   // a shape of your own is drawn as seen from the sketch's front: on the back it is mirrored, so the two sides have their own tools
    const toolsFor = (g, key) => {
      if (!toolsBy.has(key)) { try { toolsBy.set(key, formTools(M, T, g, th, res)); } catch (e) { fail(e.message); } }
      return toolsBy.get(key);
    };
    const adds = [], cuts = [];
    const made = new Map();   // panel id → the forms this feature put on it
    const onBends = { adds, cuts, forms: new Map(), ghosts: new Map(), tools: null };   // MW.1676: points that fall on a bend's flat strip
    const cs = (loops, rule = 'EvenOdd') => T(new M.CrossSection(loops, rule));
    for (let i = 0; i < places.length; i++) {
      const pl = places[i], tag = places.length > 1 ? `${f.name} ${i + 1}` : f.name;
      const w = V.toWorld(frame, pl.x, pl.y);
      let panel = null, onA = false;
      for (const pc of st.pieces) {
        if (pc.k !== 'panel' || Math.abs(Math.abs(V.dot(pc.nB, frame.n)) - 1) > 1e-5) continue;
        const l = panelLocal(pc, w), a = Math.abs(l[2]) <= tol, b = Math.abs(l[2] - th) <= tol;
        if ((a || b) && insideLoops(pc.region, [l[0], l[1]])) { panel = pc; onA = a; break; }
      }
      if (!panel) {
        const under = bendUnder(ctx, st, w, tol);
        if (!under) fail(t('sheet.form.err.off_wall', { n: i + 1, name: f.name }));
        pressOnBend(ctx, st, f, under.bend, under.s, under.d, i, tag, onBends);
        continue;
      }
      const raise = V.mul(panel.nB, (onA ? -1 : 1) * (f.flip ? -1 : 1));   // the side the shape stands out on
      const sgn = V.dot(raise, panel.nB) > 0 ? 1 : -1;
      const ang = ((TURNS.includes(f.shape) ? f.angle : 0) * Math.PI) / 180;
      // the form's +y is the sketch's +y turned by `angle` (a louver is open on that long side, whichever side it stands out on)
      const Y = V.norm(V.add(V.mul(frame.x, -Math.sin(ang)), V.mul(frame.y, Math.cos(ang)))), X = V.cross(Y, raise);
      const l0 = panelLocal(panel, w), centre = [l0[0], l0[1]];
      // the back face (the one the shape does not rise from) is where the tools start
      const origin = V.add(w, V.mul(panel.nB, sgn > 0 ? -l0[2] : th - l0[2]));
      const mirrored = f.shape === 'own' && V.dot(raise, frame.n) < 0;
      const fm = mirrored ? { ...f, loops: [[...f.loops[0]].reverse().map(([x, y]) => [-x, y])] } : f;
      const tools = toolsFor(fm, mirrored ? 'm' : 'p');
      const fp0 = formFootprint({ ...fm, angle: 0 }, [0, 0], res, th);
      const toPanel = ([x, y]) => { const l = panelLocal(panel, V.add(w, V.add(V.mul(X, x), V.mul(Y, y)))); return [l[0], l[1]]; };
      const loop = ccw(fp0.loop.map(toPanel));
      const fp = formFootprint(fm, [0, 0], res, th);
      const around = T(cs([loop]).offset(th, 'Round', 2, Math.max(16, res / 2)));
      // 1) the wall must be whole, clear of the edges and bends, within the footprint and the thickness
      let wall = panel.region;
      for (const c of panel.clips || []) wall = clipLoops(wall, c.na, c.nb, c.c);
      const wallCs = cs(wall);
      const outside = T(around.subtract(wallCs));
      if (outside.area() > 1e-6 * Math.max(1, around.area())) {
        const nb = nearestBend(st, panel, w);
        const need = fp.reach + th;
        if (nb && nb.d < need + 1e-6) fail(t('sheet.form.err.near_bend', { n: i + 1, name: f.name, bend: nb.bend.bendName, have: +nb.d.toFixed(3), need: +need.toFixed(3) }));
        fail(t('sheet.form.err.near_edge', { n: i + 1, name: f.name, need: +need.toFixed(3) }));
      }
      // 2) no other shape in the way (footprint plus the thickness)
      for (const o of [...(panel.forms || []), ...(made.get(panel.id) || []), ...(onBends.ghosts.get(panel.id) || [])]) {
        if (T(around.intersect(cs([ccw(o.outline)]))).area() > 1e-9) fail(t('sheet.form.err.other', { n: i + 1, name: f.name, other: o.name }));
      }
      // 3) and no hole or cut: the metal there is the whole wall
      const slabM = slab(ctx, panel, around, 0, th);
      const kept = T(ctx.body.intersect(slabM)).volume();
      if (kept < slabM.volume() * (1 - 2e-4)) fail(t('sheet.form.err.hole', { n: i + 1, name: f.name }));
      const mat = V.basisMatrix(X, Y, raise, origin);
      adds.push({ m: T(tools.add.transform(mat)), op: 'add', surfs: [MF.other(`${f.id}.form:${i}`)] });   // i18n-ignore: a face name (identifier)
      cuts.push({ m: T(tools.cut.transform(mat)), op: 'cut', surfs: [MF.other(`${f.id}.form:${i}`)] });   // i18n-ignore: a face name (identifier)
      for (const k of ['slit', 'cut2']) if (tools[k]) cuts.push({ m: T(tools[k].transform(mat)), op: 'cut', surfs: [MF.other(`${f.id}.form:${i}`)] });   // i18n-ignore: a face name (identifier)
      let bodyFill = null;
      if (f.shape === 'body') {   // MW.1676: what face A no longer shows: the punch's outline, and on the raised side the grown shell's too
        let area = cs([loop]);
        if (sgn < 0) area = T(M.CrossSection.union([area, ...T(tools.add.slice(th + 1e-5)).toPolygons().map((p) => cs([ccw(p.map(toPanel))]))]));
        bodyFill = fillOf(area, M);
      }
      const list = made.get(panel.id) || [];
      list.push({ ...(bodyFill ? { fill: bodyFill } : {}), id: `${f.id}.${i}`, fid: f.id, name: tag, shape: f.shape, centre, outline: loop, circle: fp.circle ? { c: centre, r: fp.circle.r } : null,
        angle: TURNS.includes(f.shape) ? f.angle : 0, up: sgn < 0,
        ...(fp0.cuts ? { cuts: fp0.cuts.map((sg) => sg.map(toPanel)) } : {}), ...(fp0.marks ? { marks: fp0.marks.map((sg) => sg.map(toPanel)) } : {}),
        ...(fp0.tabs ? { tabs: fp0.tabs.map(toPanel) } : {}), ...(fp0.fill ? { fill: fp0.fill.map((tr) => tr.map(toPanel)) } : {}), ...(fp0.hole ? { hole: { c: toPanel(fp0.hole.c), r: fp0.hole.r } } : {}) });
      made.set(panel.id, list);
    }
    st.pieces = st.pieces.map((p) => (made.has(p.id) ? { ...p, forms: [...(p.forms || []), ...made.get(p.id)] } : p));
    withBendForms(st, onBends);
    const body = f.shape === 'body' ? withoutPunchBody(ctx, f.punch.from) : null;
    return { ...(body ? { body } : {}), tools: [...adds, ...cuts], warning: store(ctx, f, st), info: { forms: places.length } };
  };

  // ------------------------------------------------------------ 0.16: a gusset pressed across a bend (sheet-gusset.js)
  /** How far a wall runs from p0 (the panel's coordinates) along the unit direction d before its outline, a hole or a clip ends it. */
  function wallRun(panel, p0, d) {
    let wall = panel.region;
    for (const c of panel.clips || []) wall = clipLoops(wall, c.na, c.nb, c.c);
    const q = [p0[0] + d[0] * 1e-4, p0[1] + d[1] * 1e-4];
    if (!insideLoops(wall, q)) return 0;
    let best = Infinity;
    for (const loop of wall) for (let i = 0; i < loop.length; i++) {
      const a = loop[i], b = loop[(i + 1) % loop.length], ex = b[0] - a[0], ey = b[1] - a[1], den = d[0] * ey - d[1] * ex;
      if (Math.abs(den) < 1e-12) continue;
      const wx = a[0] - q[0], wy = a[1] - q[1], u = (wx * ey - wy * ex) / den, v = (wx * d[1] - wy * d[0]) / den;
      if (u >= 0 && u < best && v >= -1e-9 && v <= 1 + 1e-9) best = u;
    }
    return best === Infinity ? 0 : best + 1e-4;
  }
  /** A bend's two walls for a gusset across [s - w/2, s + w/2]: { len, name, panel, K(x), dir } each, or null when the bend takes none. */
  function gussetWalls(ctx, st, bend, centres, width) {
    const made = ctx.part.features.find((x) => x.id === bend.fid);
    if (bend.virtual || bend.sec.arc || !made || NO_GUSSET_BENDS.includes(made.type)) return null;
    const parent = st.pieces.find((p) => p.id === bend.parent), leg = st.pieces.find((p) => p.k === 'panel' && p.parent === bend.id);
    if (parent?.k !== 'panel' || !leg) return null;
    const { o, e, u, v } = bend.sec, th = st.t;
    const sin = Math.sin(bend.theta), cos = Math.cos(bend.theta);
    const edge0 = (s) => V.add(o, V.mul(e, s));
    const edge1 = (s) => V.add(edge0(s), V.add(V.mul(u, bend.r3 * sin), V.mul(v, bend.r3 * (1 - cos))));
    const walls = [{ panel: parent, from: edge0, dir: V.mul(u, -1) }, { panel: leg, from: edge1, dir: V.add(V.mul(u, cos), V.mul(v, sin)) }];
    return walls.map((w) => {
      const d = [V.dot(w.dir, w.panel.x), V.dot(w.dir, w.panel.y)];
      let len = Infinity;
      for (const c of centres) for (const x of [-width / 2, 0, width / 2]) {
        // a place off the bend is refused by its own code, so it is measured at the nearest end
        const s = Math.max(bend.s0 + 1e-3, Math.min(bend.s1 - 1e-3, c + x));
        const l = panelLocal(w.panel, w.from(s));
        len = Math.min(len, wallRun(w.panel, [l[0], l[1]], d));
      }
      const feat = ctx.part.features.find((x) => x.id === w.panel.feat);
      return { ...w, d, th, len, name: feat?.name || made.name };
    });
  }
  const gussetWords = (name, b) => {
    const n = (v) => +(+v).toFixed(3);
    switch (b.code) {
      case 'kind': return t('sheet.gusset.err.kind', { name });
      case 'angle': return t('sheet.gusset.err.angle', { name, angle: n(b.angle) });
      case 'narrow': return t('sheet.gusset.err.narrow', { name, min: n(b.min) });
      case 'short': return t('sheet.gusset.err.short', { name, min: n(b.min) });
      case 'overlap': return t('sheet.gusset.err.overlap', { name, step: n(b.step), width: n(b.width) });
      case 'wide': return t('sheet.gusset.err.wide', { name, len: n(b.len) });
      default: return t('sheet.gusset.err.long', { name, wall: b.wall, max: n(b.max) });
    }
  };
  FEATURES.sheetgusset = (f, ctx) => {
    const st = edit(stateFor(ctx, f), f);
    needBody(ctx);
    if (!f.bend) fail(t('sheet.gusset.err.pick', { name: f.name }));
    const cut = f.bend.lastIndexOf('.'), fid = f.bend.slice(0, cut), k = +f.bend.slice(cut + 1);
    const bend = st.pieces.filter((p) => p.k === 'bend' && p.fid === fid)[k];
    if (!bend) fail(t('sheet.gusset.err.gone', { name: f.name }));
    const th = st.t, M = ctx.M, T = ctx.T;
    const centres = gussetPlaces(f, bend.s0, bend.s1);
    const walls = gussetWalls(ctx, st, bend, centres, f.width);
    const bad = gussetProblem({ r3: bend.r3, theta: bend.theta, s0: bend.s0, s1: bend.s1, walls }, f, th);
    if (bad) fail(gussetWords(f.name, bad));
    const { e, u, v, o } = bend.sec, x = V.cross(u, v);   // right-handed (the gusset is the same both ways along the bend)
    const tools = gussetTools(M, T, bend, f, th), tan = tangentAt(bend.r3, bend.theta);
    if ((bend.forms || []).some((o) => centres.some((c) => Math.min(...o.strip.map((q) => q[0])) < c + f.width / 2 && Math.max(...o.strip.map((q) => q[0])) > c - f.width / 2))) fail(formWords('sheet.form.err.bend_other', { name: f.name }));
    const adds = [], cuts = [];
    const list = [...(bend.gussets || [])];
    centres.forEach((c, i) => {
      if (list.some((g) => Math.abs(g.s - c) < (g.width + f.width) / 2 + 1e-6)) fail(t('sheet.gusset.err.other', { name: f.name }));
      // the walls under it are whole: no hole, no cut, no other shape
      for (const w of walls) {
        const at = (s, a) => { const l = panelLocal(w.panel, V.add(w.from(s), V.mul(w.dir, a))); return [l[0], l[1]]; };
        const lp = tools.shape.lp;
        const foot = ccw([at(c - f.width / 2, 0), at(c + f.width / 2, 0), at(c + f.width / 2, lp), at(c - f.width / 2, lp)]);
        const cs = T(new M.CrossSection([foot], 'Positive'));
        for (const o2 of w.panel.forms || []) if (T(cs.intersect(T(new M.CrossSection([ccw(o2.outline)], 'Positive')))).area() > 1e-9) fail(t('sheet.gusset.err.wall', { name: f.name, wall: w.name }));
        const slabM = slab(ctx, w.panel, cs, 0, th);
        if (T(ctx.body.intersect(slabM)).volume() < slabM.volume() * (1 - 2e-4)) fail(t('sheet.gusset.err.wall', { name: f.name, wall: w.name }));
      }
      const mat = V.basisMatrix(x, u, v, V.add(o, V.mul(e, c)));
      const surfs = () => [MF.other(`${f.id}.form:${i}`)];   // i18n-ignore: a face name (identifier)
      adds.push({ m: T(tools.add.transform(mat)), op: 'add', surfs: surfs() });
      cuts.push({ m: T(tools.cut.transform(mat)), op: 'cut', surfs: surfs() });
      list.push({ id: `${f.id}.${i}`, fid: f.id, name: centres.length > 1 ? `${f.name} ${i + 1}` : f.name, s: c, width: f.width, style: f.style, sinHalf: Math.sin(bend.theta / 2), H: tools.shape.H, edge: tools.shape.edge, lp: tan < f.reach ? tools.shape.lp : 0 });
    });
    st.pieces = st.pieces.map((p) => (p.id === bend.id ? { ...p, gussets: list } : p));
    return { tools: [...adds, ...cuts], warning: store(ctx, f, st), info: { gussets: centres.length, added: tools.shape.added } };
  };

  // ------------------------------------------------------------ corner closure
  FEATURES.sheetcorner = (f, ctx) => {
    const st = edit(stateFor(ctx, f), f);
    if (f.flanges.length !== 2 || f.flanges[0] === f.flanges[1]) fail(t('sheet.corner.err.pick'));
    // every wall of each flange (a flange in segments has several): the two that meet are the corner's
    const walls = f.flanges.map((id) => {
      const list = (st.flanges[id] || []).map((bid) => {
        const bend = st.pieces.find((p) => p.id === bid);
        const leg = bend && st.pieces.find((p) => p.parent === bend.id && p.k === 'panel');
        if (bend?.shaped) fail(t('sheet.prof.err.corner'));
        return bend && leg && !bend.sec.arc ? { bend, leg } : null;
      }).filter(Boolean);
      if (!list.length) fail(t('sheet.corner.err.edge_flanges'));
      return list;
    });
    const th = st.t, tol = 1e-3 * Math.max(1, sizeOf(st) / 100);
    let sides = null, corner = null;
    for (const x of walls[0]) for (const y of walls[1]) for (const sa of [x.bend.s0, x.bend.s1]) for (const sb of [y.bend.s0, y.bend.s1]) {
      const P = V.add(x.bend.sec.o, V.mul(x.bend.sec.e, sa)), Q = V.add(y.bend.sec.o, V.mul(y.bend.sec.e, sb));
      if (!corner && V.len(V.sub(P, Q)) <= tol) { sides = [x, y]; corner = { P, at: [sa, sb], end: [sa === x.bend.s1 ? 1 : -1, sb === y.bend.s1 ? 1 : -1] }; }
    }
    const [a, b] = sides || [walls[0][0], walls[1][0]], trim = f.corner === 'trim';
    if ((!trim && [a, b].some((s) => Math.abs(s.bend.theta - Math.PI / 2) > 1e-6)) || Math.abs(V.dot(a.bend.sec.e, b.bend.sec.e)) > 1e-6) fail(t(trim ? 'sheet.corner.err.trim_square' : 'sheet.corner.err.square'));
    if (V.dot(a.bend.sec.v, b.bend.sec.v) < 0.9999) fail(t('sheet.corner.err.same_side'));
    if (!corner) fail(t('sheet.corner.err.apart'));
    if (trim) return trimToBend(ctx, f, st, [a, b], corner);
    const r3 = a.bend.r3, outer = r3 + th, inner = r3 - f.gap;
    // overlap: the first leg covers the second's end; miter: both run to where their inner faces meet (a square cut)
    const mitred = r3 - f.gap / Math.SQRT2;
    const ext = f.corner === 'miter' ? [mitred, mitred] : f.corner === 'overlap' ? [outer, inner] : [inner, outer];
    if (ext.some((x) => !(x > 1e-6))) fail(t('sheet.corner.err.gap', { max: +r3.toFixed(3) }));
    const tools = sides.map((s, i) => {
      const { leg } = s, L = leg.region[0][2][1], from = corner.at[i];
      return growWall(ctx, f, st, leg, [from, 0], [from, L], [corner.end[i], 0], ext[i], i);
    });
    return { tools, warning: store(ctx, f, st) };
  };
  /**
   * 0.15: Trim to bend. Each of the two walls (its bend and its leg) is cut back, square to its own edge, to gap/√2 short of
   * the line where the other wall's bend starts (further where that wall leans back over the sheet): the two ends then stand
   * at least `gap` apart, exactly that for walls up to 90°. The walls meet at an outside corner (at an inside corner the
   * second flange's edge never reaches the first's, so the corner is refused as apart before this).
   */
  function trimToBend(ctx, f, st, sides, corner) {
    const th = st.t, c = f.gap / Math.SQRT2;
    const res = ctx.part.resolution || 64;
    const facts = sides.map(({ bend, leg }) => {
      const nseg = bend.nseg || segCount(bend.theta, res), L = leg.region[0][2][1];
      return { bend, leg, nseg, L, us: sectionPoly(bend.r3, th, bend.theta, L, nseg, 0).map((p) => p[0]) };
    });
    const tools = facts.map((w, i) => {
      const other = facts[1 - i], { bend, leg, nseg, L } = w, end = corner.end[i];
      const cut = c - Math.min(0, ...other.us);
      if (cut <= 1e-9) return null;   // no gap asked, and the walls already stop at each other's bends
      if (!(cut < bend.s1 - bend.s0 - 1e-6)) fail(t('sheet.corner.err.trim_short', { cut: +cut.toFixed(3) }));
      const from = corner.at[i], to = from - end * cut, over = 1e-3 * Math.max(1, th);
      st.pieces = st.pieces.map((p) => (p.id === bend.id ? { ...p, ...(end > 0 ? { s1: to } : { s0: to }) } : p.id === leg.id ? { ...p, region: clipLoops(p.region, end, 0, end * to) } : p));
      const grow = Math.min(bend.r3 / 4, 1e-3 * Math.max(1, th));
      const [z0, z1] = end > 0 ? [to, from + over] : [from - over, to];
      const m = prism(ctx, cutSection(bend.r3, th, bend.theta, L, nseg, grow), bend.sec.u, bend.sec.v, bend.sec.e, bend.sec.o, z0, z1);
      return { m, op: 'cut', surfs: [MF.plane(`${f.id}.side:end${i}`, bend.sec.e, V.add(bend.sec.o, V.mul(bend.sec.e, to)))] };   // i18n-ignore: a face name (identifier)
    });
    return { tools: tools.filter(Boolean), warning: store(ctx, f, st) };
  }

  // ------------------------------------------------------------ sketched bend and jog
  /** The one drawn line of a sketch and the flat part of the sheet it lies on → { panel, v (that face's outward normal), p, q, frame }. */
  function lineOnPanel(ctx, f, st) {
    const { sk, frame } = sketchOf(ctx, f.sketch);
    const lines = sk.entities.filter((x) => !x.construction && x.type !== 'point');
    if (lines.length !== 1 || lines[0].type !== 'line') fail(t('sheet.line.err.one'));
    const p = V.toWorld(frame, ...pointXY(sk, lines[0].p1)), q = V.toWorld(frame, ...pointXY(sk, lines[0].p2));
    if (!(V.len(V.sub(q, p)) > 1e-9)) fail(t('sheet.err.zero_line'));
    const tol = 1e-3 * Math.max(1, sizeOf(st) / 100);
    let hit = null;
    for (const pc of st.pieces) {
      if (pc.k !== 'panel' || Math.abs(Math.abs(V.dot(pc.nB, frame.n)) - 1) > 1e-5) continue;
      const h = panelLocal(pc, p)[2], onA = Math.abs(h) <= tol, onB = Math.abs(h - st.t) <= tol;
      if (!onA && !onB) continue;
      const inside = [0.5, 0.25, 0.75, 0.1, 0.9].some((k) => { const l = panelLocal(pc, V.add(p, V.mul(V.sub(q, p), k))); return insideLoops(pc.region, [l[0], l[1]]); });
      if (!inside) continue;
      hit = { panel: pc, v: V.mul(pc.nB, onA ? -1 : 1) };
      break;
    }
    if (!hit) fail(t('sheet.line.err.off'));
    const across = formAcross(hit.panel, panelLocal(hit.panel, p), panelLocal(hit.panel, q), st.t);   // 0.15: a formed shape in the way
    if (across) fail(t('sheet.form.err.across', { name: across.name }));
    return { ...hit, p, q, frame };
  }
  /** The one drawn line of a sketch lying on the sheet → { panel, P (a point of it on face v), q, dir, v, u (towards the side that moves) }. */
  function sheetLine(ctx, f, st) {
    const hit = lineOnPanel(ctx, f, st), { p, q } = hit;
    let { v } = hit, P = p;
    const dir = V.norm(V.sub(q, p));
    let u = V.norm(V.cross(v, dir));
    // which side moves: away from what the panel hangs on; on the first panel, the smaller side. Swap takes the other.
    const pc = hit.panel, d = (x) => V.dot(V.sub(x, p), u);
    let flip = false;
    if (pc.parent && pc.j) flip = d(pc.j) > 0;
    else {
      const l0 = panelLocal(pc, p), nu = [V.dot(u, pc.x), V.dot(u, pc.y)], c = nu[0] * l0[0] + nu[1] * l0[1];
      flip = areaOf(clipLoops(pc.region, -nu[0], -nu[1], -c)) > areaOf(clipLoops(pc.region, nu[0], nu[1], c)) + 1e-9;
    }
    if (f.swap) flip = !flip;
    if (flip) u = V.mul(u, -1);
    if (f.flip) { v = V.mul(v, -1); P = V.add(P, V.mul(v, st.t)); }
    return { panel: pc, P, v, u };
  }

  /** The strip d0 … d0 + len of the body across the line (splitBend's, and a whole row of small bends): the sheet must have
   *  straight sides over all of it, else `words()` is the refusal. → { e, S, box, cs (its section), sLo, sHi } */
  function stripAcross(ctx, st, line, d0, len, words) {
    const { M } = ctx, th = st.t, { panel, P, u, v } = line;
    const e = V.cross(u, v), S = V.add(P, V.mul(u, d0));
    const corners = panel.region.flat().map(([a, b]) => V.dot(V.sub(panelPoint(panel, a, b), P), e));
    const margin = 1e-3 * Math.max(1, th), sLo = Math.min(...corners) - margin, sHi = Math.max(...corners) + margin, slab = 1e-3 * Math.max(1, th);
    const body = ctx.body;
    if (!body) fail(t('sheet.err.no_body'));
    // local frame (X, Y, Z) = (height along v, along the line, across the bend)
    const toLocal = [v[0], e[0], u[0], 0, v[1], e[1], u[1], 0, v[2], e[2], u[2], 0, -V.dot(S, v), -V.dot(S, e), -V.dot(S, u), 1];
    const fromLocal = V.basisMatrix(v, e, u, S);
    const box = ctx.T(ctx.T(ctx.T(M.Manifold.cube([th + 2 * slab, sHi - sLo, len], false)).translate([-th - slab, sLo, 0])).transform(fromLocal));
    const strip = ctx.T(body.intersect(box));
    if (strip.isEmpty()) fail(t('sheet.line.err.crosses'));
    const local = ctx.T(strip.transform(toLocal));
    const cs = ctx.T(local.slice(len * 2e-3)), cs2 = ctx.T(local.slice(len * (1 - 2e-3)));
    const area = cs.area(), diff = ctx.T(cs.subtract(cs2)).area() + ctx.T(cs2.subtract(cs)).area();
    if (!(area > 1e-9) || diff > 1e-4 * area || Math.abs(local.volume() - area * len) > 1e-4 * area * len) fail(words());
    return { e, S, box, cs, sLo, sHi, fromLocal };
  }

  /**
   * Bend the sheet itself: the strip d0 … d0 + len across the line through P (on face v), measured along u, is rolled into
   * the bend; what lies beyond it turns with the bend's end. The metal is kept, so the flat does not change.
   */
  function splitBend(ctx, f, st, line, { d0, theta, r, al, name, tag }) {
    const { M } = ctx, th = st.t, { panel, P, u, v } = line;
    const r3 = Math.max(r, RMIN * th), len = al.ba, res = ctx.part.resolution || 64, nseg = segCount(theta, res);
    const { e, S, box, cs, sLo, sHi, fromLocal } = stripAcross(ctx, st, line, d0, len, () => t('sheet.line.err.straight_sides', { width: +len.toFixed(3) }));
    const body = ctx.body;
    const rest = ctx.T(body.subtract(box));
    const { fixed, moved } = bothSides(ctx, st, line, { rest, e, S, len, sLo, sHi });
    const C = V.add(S, V.mul(v, r3));
    const M4 = V.matMul(V.rotationAbout(C, e, theta / DEG), V.translation(V.mul(u, -len)));
    // the strip rolled about the axis, with a hair of straight metal at each end so the three pieces join
    const hair = 5e-5 * Math.max(1, th);
    const roll = (p) => {
      const h = p[0], s = p[1], psi = theta * p[2] / len;
      const q = V.add(V.add(C, V.mul(e, s)), V.mul(V.sub(V.mul(u, Math.sin(psi)), V.mul(v, Math.cos(psi))), r3 - h));
      p[0] = q[0]; p[1] = q[1]; p[2] = q[2];
    };
    const sector = ctx.T(ctx.T(cs.extrude(len, nseg - 1)).warp(roll));
    const stub0 = ctx.T(ctx.T(ctx.T(cs.extrude(hair)).translate([0, 0, -hair])).transform(fromLocal));
    const tan = V.add(V.mul(u, Math.cos(theta)), V.mul(v, Math.sin(theta))), nEnd = V.add(V.mul(v, Math.cos(theta)), V.mul(u, -Math.sin(theta)));
    const radial = V.mul(nEnd, -1);
    const stub1 = ctx.T(ctx.T(cs.extrude(hair)).transform(V.basisMatrix(nEnd, e, tan, V.add(C, V.mul(radial, r3)))));
    const bendM = ctx.T(ctx.T(M.Manifold.union([sector, stub0, stub1])).asOriginal());
    const nm = (k) => `${f.id}.side:${k}${tag}`;   // i18n-ignore: a face name (identifier)
    const bb = cs.bounds();
    const bendSurfs = [MF.cylinder(nm('iarc'), C, e, r3), MF.cylinder(nm('oarc'), C, e, r3 + th),
      MF.plane(nm('cap'), e, V.add(S, V.mul(e, bb.min[1]))), MF.plane(nm('cap'), e, V.add(S, V.mul(e, bb.max[1])))];
    ctx.toolSurfs.set(bendM.originalID(), bendSurfs);
    ctx.origin.set(bendM.originalID(), f.id);
    join(ctx, f, fixed, bendM, moved, M4);
    return splitState(f, st, line, { S, e, len, theta, r, r3, al, nseg, name, M4, bb });
  }

  /** What is left of the body with the strip taken out: the pieces that stay and the pieces beyond it, which turn. */
  function bothSides(ctx, st, line, { rest, e, S, len, sLo, sHi }) {
    const th = st.t, { u, v } = line;
    const comps = rest.decompose().map((m) => ctx.T(m));
    const fixed = [], moved = [];
    const tol = 2e-3 * Math.max(1, th);
    for (const m of comps) {
      const gm = m.getMesh(), np = gm.numProp;
      let near = false, farSide = false;
      for (let i = 0; i < gm.vertProperties.length; i += np) {
        const q = V.sub([gm.vertProperties[i], gm.vertProperties[i + 1], gm.vertProperties[i + 2]], S);
        const h = V.dot(q, v), s = V.dot(q, e), d = V.dot(q, u);
        if (h < -th - tol || h > tol || s < sLo - tol || s > sHi + tol) continue;
        if (Math.abs(d) <= tol) near = true;
        if (Math.abs(d - len) <= tol) farSide = true;
      }
      if (near && farSide) fail(t('sheet.line.err.loop'));
      (farSide ? moved : fixed).push(m);
    }
    if (!moved.length || !fixed.length) fail(t('sheet.line.err.crosses'));
    return { fixed, moved };
  }
  /** The fixed pieces, the bent metal and the turned pieces, one body again. */
  function join(ctx, f, fixed, bendM, moved, M4) {
    const { M } = ctx;
    // what turns: one body again under its own id, with its faces' surfaces turned along with it
    const movingOld = ctx.T(moved.length === 1 ? moved[0] : M.Manifold.compose(moved));
    const surfs = [];
    for (const id of new Set(movingOld.getMesh().runOriginalID)) surfs.push(...(ctx.toolSurfs.get(id) || []));
    const moving = ctx.T(ctx.T(movingOld.asOriginal()).transform(M4));
    ctx.toolSurfs.set(moving.originalID(), MF.moveSurfs(surfs, M4, ''));
    ctx.origin.set(moving.originalID(), f.id);
    const next = ctx.T(M.Manifold.union([...fixed, bendM, moving]));
    if (next.status() !== 'NoError' || next.isEmpty()) fail(t('sheet.err.build'));
    ctx.body = next;
  }
  /** The sheet's own record of one bend: the panel is cut in two at the strip, and everything hanging beyond it turns too. */
  function splitState(f, st, line, { S, e, len, theta, r, r3, al, nseg, name, M4, bb }) {
    const th = st.t, { panel, u, v } = line;
    // the sheet: the panel is cut in two at the strip, and everything hanging beyond it turns too
    const across = (pc) => { const nu = [V.dot(u, pc.x), V.dot(u, pc.y)], c0 = V.dot(V.sub(pc.o, S), u); return { nu, c0 }; };
    const { nu, c0 } = across(panel);
    const keepRegion = clipLoops(panel.region, nu[0], nu[1], -c0), goRegion = clipLoops(panel.region, -nu[0], -nu[1], c0 - len);
    if (!keepRegion.length || !goRegion.length) fail(t('sheet.line.err.crosses'));
    const isMoving = (pt) => V.dot(V.sub(pt, S), u) > len / 2;
    const links = new Map(st.pieces.map((p) => [p.id, []]));
    for (const p of st.pieces) if (p.parent && links.has(p.parent)) { links.get(p.parent).push([p.id, p.j]); links.get(p.id).push([p.parent, p.j]); }
    const turnSet = new Set(), walk = (id) => { if (id === panel.id || turnSet.has(id)) return; turnSet.add(id); for (const [n2] of links.get(id)) walk(n2); };
    const turnedNeighbours = (links.get(panel.id) || []).filter(([, j]) => j && isMoving(j)).map(([id]) => id);
    turnedNeighbours.forEach(walk);
    const pt = (q) => V.applyMat(M4, q), dr = (q) => V.applyDir(M4, q);
    const turned = (p) => ({ ...p, j: p.j && pt(p.j),
      ...(p.k === 'panel' ? { o: pt(p.o), x: dr(p.x), y: dr(p.y), nB: dr(p.nB) }
        : { sec: p.sec.arc ? { ...p.sec, o: pt(p.sec.o), v: dr(p.sec.v), a0: dr(p.sec.a0) } : { o: pt(p.sec.o), e: dr(p.sec.e), u: dr(p.sec.u), v: dr(p.sec.v) } }) });
    st.pieces = st.pieces.map((p) => (turnSet.has(p.id) ? turned(p) : p.id === panel.id ? { ...p, region: keepRegion } : p));
    const aIsV = V.dot(v, panel.nB) < 0;
    const SA = aIsV ? S : V.sub(S, V.mul(v, th));
    const sm = (bb.min[1] + bb.max[1]) / 2;
    const bend = st.add({ k: 'bend', parent: panel.id, j: V.add(S, V.mul(e, sm)), sec: { o: S, e, u, v }, r3, r, theta, aIsV, ba: len, deduction: al.deduction, from: al.from,
      s0: bb.min[1], s1: bb.max[1], fm: { fo: flatOf(panel, SA), fs: linOf(panel, e), fd: linOf(panel, u) }, nseg, up: aIsV === panel.aUp, bendName: name, fid: f.id });
    const { id: _cut, feat: _by, ...half } = turned({ ...panel, region: goRegion });
    const far = st.add({ ...half, parent: bend.id, j: pt(V.add(V.add(S, V.mul(e, sm)), V.mul(u, len))) });
    // what hung on the cut panel beyond the bend now hangs on the far half
    st.pieces = st.pieces.map((p) => (turnedNeighbours.includes(p.id) && p.parent === panel.id ? { ...p, parent: far.id } : p));
    if (panel.parent && turnedNeighbours.includes(panel.parent)) {
      // the side that turned holds what the panel hung on (Move the other side): the links through the bend turn round
      const was = panel.parent, wasJ = panel.j && pt(panel.j);
      const farJ = far.j, nearJ = bend.j;
      st.pieces = st.pieces.map((p) => (p.id === far.id ? { ...p, parent: was, j: wasJ }
        : p.id === bend.id ? { ...p, parent: far.id, j: farJ }
          : p.id === panel.id ? { ...p, parent: bend.id, j: nearJ } : p));
    }
    return { far: st.pieces.find((p) => p.id === far.id), M4 };
    }

  /**
   * 0.16: a row of n small bends with `straight` flat between their strips, the first strip starting at d0. The metal of
   * the whole row is made as one solid and joined once (joining bend by bend lets faces that lie on each other lose
   * slivers of metal); the sheet's record gets the bends one by one, as if made in turn.
   */
  function splitRow(ctx, f, st, line, { d0, width, straight, n, theta, r, al }) {
    const { M } = ctx, th = st.t, { u, v } = line;
    const r3 = Math.max(r, RMIN * th), len = al.ba, res = ctx.part.resolution || 64, nseg = segCount(theta, res);
    const { e, S, box, cs, sLo, sHi } = stripAcross(ctx, st, line, d0, width, () => t('sheet.bump.err.sides', { width: +width.toFixed(3) }));
    const { fixed, moved } = bothSides(ctx, st, line, { rest: ctx.T(ctx.body.subtract(box)), e, S, len: width, sLo, sHi });
    const tanAt = (a) => V.add(V.mul(u, Math.cos(a)), V.mul(v, Math.sin(a))), upAt = (a) => V.add(V.mul(v, Math.cos(a)), V.mul(u, -Math.sin(a)));
    const bb = cs.bounds(), hair = 5e-5 * Math.max(1, th), nm = (k) => `${f.id}.side:${k}`;   // i18n-ignore: a face name (identifier)
    const surfs = [MF.plane(nm('cap'), e, V.add(S, V.mul(e, bb.min[1]))), MF.plane(nm('cap'), e, V.add(S, V.mul(e, bb.max[1])))];
    // stations along face v: where it is and which way the sheet heads there (a hair of straight metal at each end)
    const stations = [{ o: V.sub(S, V.mul(u, hair)), a: 0 }];
    const steps = [];   // per bend: the turn that carries what lies beyond its strip
    let at = S, a = 0;
    for (let i = 0; i < n; i++) {
      const C = V.add(at, V.mul(upAt(a), r3)), tag = i ? String(i + 1) : '';
      for (let k = 0; k <= nseg; k++) stations.push({ o: V.sub(C, V.mul(upAt(a + theta * k / nseg), r3)), a: a + theta * k / nseg });
      surfs.push(MF.cylinder(nm('iarc' + tag), C, e, r3), MF.cylinder(nm('oarc' + tag), C, e, r3 + th));
      a += theta;
      at = V.sub(C, V.mul(upAt(a), r3));
      if (i < n - 1) {
        surfs.push(MF.plane(nm('iflat' + tag), upAt(a), at), MF.plane(nm('oflat' + tag), upAt(a), V.sub(at, V.mul(upAt(a), th))));
        at = V.add(at, V.mul(tanAt(a), straight));
      }
    }
    stations.push({ o: V.add(at, V.mul(tanAt(a), hair)), a });
    const last = stations.length - 1;
    const shape = (p) => {
      const h = p[0], s = p[1], w = stations[Math.round(p[2])], q = V.add(V.add(w.o, V.mul(e, s)), V.mul(upAt(w.a), h));
      p[0] = q[0]; p[1] = q[1]; p[2] = q[2];
    };
    const rowM = ctx.T(ctx.T(ctx.T(cs.extrude(last, last - 1)).warp(shape)).asOriginal());
    ctx.toolSurfs.set(rowM.originalID(), surfs);
    ctx.origin.set(rowM.originalID(), f.id);
    // the record, bend by bend; `all` is the turns made so far, one after another
    let here = line, from = d0, all = null;
    for (let i = 0; i < n; i++) {
      const P0 = V.add(here.P, V.mul(here.u, from)), e0 = V.cross(here.u, here.v);
      const C = V.add(P0, V.mul(here.v, r3)), M4 = V.matMul(V.rotationAbout(C, e0, theta / DEG), V.translation(V.mul(here.u, -len)));
      const far = splitState(f, st, here, { S: P0, e: e0, len, theta, r, r3, al, nseg, name: `${f.name} ${i + 1}`, M4, bb: cs.bounds() }).far;   // i18n-ignore: a bend's name
      all = all ? V.matMul(M4, all) : M4;
      here = { panel: far, P: V.applyMat(M4, V.add(P0, V.mul(here.u, len))), u: V.applyDir(M4, here.u), v: V.applyDir(M4, here.v) };
      from = straight;
    }
    join(ctx, f, fixed, rowM, moved, all);
  }

  const bendRadius = (f, st) => (f.r === null || f.r === undefined ? st.r : f.r);

  FEATURES.sheetbend = (f, ctx) => {
    const st = edit(stateFor(ctx, f), f);
    const line = sheetLine(ctx, f, st);
    const r = bendRadius(f, st), theta = f.angle * DEG, warnings = [];
    if (f.bump) return bumpRow(ctx, f, st, line, r, theta, warnings);
    const al = allowance(st, theta, r, warnings);
    splitBend(ctx, f, st, line, { d0: -al.ba / 2, theta, r, al, name: f.name, tag: '' });   // the drawn line is the middle of the bend
    return { warning: store(ctx, f, st, warnings) };
  };

  /** 0.16: the bend as a row of small bends (bumpPlan), centred on the drawn line, each with the sheet's own radius. */
  function bumpRow(ctx, f, st, line, r, total, warnings) {
    const th = st.t, minFlange = rowOf(limitsOf(ctx.part)).f * th;
    const plan = bumpPlan(f.angle, f.bump.radius, th, r, f.bump, { k: st.k, minFlange, allow: (a) => bendOf(st, a, r).ba });
    if (!plan.ok) {
      const words = { n: plan.n, strip: +plan.strip.toFixed(2), min: +minFlange.toFixed(2), max: plan.max, step: f.bump.step };
      fail(t(!plan.max ? 'sheet.bump.err.none' : plan.why === 'many' ? 'sheet.bump.err.step' : 'sheet.bump.err.flange', words));
    }
    const theta = total / plan.n, al = allowance(st, theta, r, warnings);
    const d0 = -(plan.n - 1) * plan.pitch / 2 - al.ba / 2, width = (plan.n - 1) * plan.pitch + al.ba;
    // the whole row first, and a little past it: a hole or a notch in it, or a sheet that ends inside it, refuses it whole
    stripAcross(ctx, st, line, d0, width + 0.01 * th, () => t('sheet.bump.err.sides', { width: +width.toFixed(3) }));
    splitRow(ctx, f, st, line, { d0, width, straight: plan.straight, n: plan.n, theta, r, al });
    return { warning: store(ctx, f, st, warnings) };
  }

  FEATURES.sheetjog = (f, ctx) => {
    const st = edit(stateFor(ctx, f), f);
    const line = sheetLine(ctx, f, st);
    const r = bendRadius(f, st), theta = f.angle * DEG, th = st.t, r3 = Math.max(r, RMIN * th), warnings = [];
    // offset (between the same faces) = (2r + t)(1 − cos θ) + straight·sin θ
    const straight = (f.offset - (2 * r3 + th) * (1 - Math.cos(theta))) / Math.sin(theta);
    if (straight < -1e-9) fail(t('sheet.jog.err.small', { min: +((2 * r3 + th) * (1 - Math.cos(theta))).toFixed(3) }));
    const al = allowance(st, theta, r, warnings);
    const one = splitBend(ctx, f, st, line, { d0: 0, theta, r, al, name: `${f.name} 1`, tag: '' });   // i18n-ignore: a bend's name
    const v2 = V.applyDir(one.M4, line.v), u2 = V.applyDir(one.M4, line.u);
    const P2 = V.sub(V.applyMat(one.M4, V.add(line.P, V.mul(line.u, al.ba))), V.mul(v2, th));
    splitBend(ctx, f, st, { panel: one.far, P: P2, u: u2, v: V.mul(v2, -1) }, { d0: Math.max(0, straight), theta, r, al, name: `${f.name} 2`, tag: '2' });   // i18n-ignore: a bend's name
    return { warning: store(ctx, f, st, warnings) };
  };

  // ------------------------------------------------------------ the faces of a solid (convert and rip)
  function solidFaces(B) {
    const P = B.mesh.positions, I = B.mesh.indices;
    const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
    const trisOf = B.faces.map(() => []);
    for (let q = 0; q < I.length / 3; q++) if (B.triFace[q] >= 0) trisOf[B.triFace[q]].push(q);
    const corners = (q) => [pt(I[q * 3]), pt(I[q * 3 + 1]), pt(I[q * 3 + 2])];
    const vertsOf = (fi) => trisOf[fi].flatMap(corners);
    const normalOf = (fi) => V.norm(B.faces[fi].n);
    const boxIn = (pts, X, Y) => { const a = pts.map((p) => V.dot(p, X)), b = pts.map((p) => V.dot(p, Y)); return [Math.min(...a), Math.max(...a), Math.min(...b), Math.max(...b)]; };
    /** Planar faces lying behind fi, facing the other way, that overlap it: → their distances. */
    const partners = (fi, ids = false) => {
      const F = B.faces[fi], n = normalOf(fi), X = V.norm(Math.abs(n[0]) < 0.9 ? V.cross(n, [1, 0, 0]) : V.cross(n, [0, 1, 0])), Y = V.cross(n, X);
      const mine = boxIn(vertsOf(fi), X, Y), out = [];
      B.faces.forEach((G, gi) => {
        if (G.type !== 'plane' || gi === fi || V.dot(normalOf(gi), n) > -0.99999) return;
        const d = V.dot(V.sub(F.o, G.o), n);
        if (!(d > 1e-6)) return;
        const o = boxIn(vertsOf(gi), X, Y);
        if (Math.min(mine[1], o[1]) - Math.max(mine[0], o[0]) > 1e-3 && Math.min(mine[3], o[3]) - Math.max(mine[2], o[2]) > 1e-3) out.push(ids ? [d, gi] : d);
      });
      return out;
    };
    return { I, pt, trisOf, corners, vertsOf, normalOf, partners };
  }

  // ------------------------------------------------------------ convert a solid
  function convertSolid(f, ctx, probe) {
    if (!f.face) fail(t('sheet.convert.err.pick'));
    const B = needBody(ctx);
    const { I, pt, trisOf, vertsOf, normalOf, partners } = solidFaces(B);
    const i0 = findFace(B.faces, f.face);
    if (i0 < 0) fail(t('sheet.convert.err.gone'));
    if (B.faces[i0].type !== 'plane') {   // MW.1523: a round shell (a tube or a cone) is one rolled piece
      f.round = true;   // marks the file for an older PartCraft (part.js)
      const st = edit(newState(f, 'converted', { t: 1, r: f.r, k: f.k, table: f.table || null }), f), warnings = [];
      let made;
      try { made = convertRound(f, ctx, { fail, allowance, segCount }, { B, solid: solidFaces(B), i0, st, warnings }); } catch (e) {console.log(e.stack);
        if (!e.roll) throw e;
        fail(t('sheet.roll.err.' + e.roll, e.params || {}));
      }
      if (probe) return null;
      ctx.candidates.set(f.id, []);
      const warning = store(ctx, f, st, warnings);
      return { tools: made.tools, warning, info: { sheet: { t: made.info.t, bends: 0, radii: [], sharp: 0, tongues: 0, collars: 0, holes: [] }, round: made.info } };
    }
    const first = partners(i0);
    if (!first.length) fail(t('sheet.convert.err.no_thickness'));
    let th = Math.min(...first);
    th = Math.abs(th - Math.round(th * 1e6) / 1e6) < 1e-7 ? Math.round(th * 1e6) / 1e6 : th;
    const same = (x) => Math.abs(x - th) <= 2e-4 * Math.max(1, th);
    const isSheet = (fi) => B.faces[fi].type === 'plane' && partners(fi).some(same);
    // which faces touch which, from the mesh
    const edgeMap = new Map();
    for (let q = 0; q < I.length / 3; q++) for (let k = 0; k < 3; k++) {
      const a = I[q * 3 + k], b = I[q * 3 + (k + 1) % 3], key = a < b ? a + ',' + b : b + ',' + a;
      let l = edgeMap.get(key); if (!l) edgeMap.set(key, l = { a, b, tris: [] }); l.tris.push(q);
    }
    const adj = B.faces.map(() => new Map());
    for (const { a, b, tris } of edgeMap.values()) {
      if (tris.length !== 2) continue;
      const x = B.triFace[tris[0]], y = B.triFace[tris[1]];
      if (x < 0 || y < 0 || x === y) continue;
      for (const [m, n] of [[x, y], [y, x]]) { if (!adj[m].has(n)) adj[m].set(n, []); adj[m].get(n).push([pt(a), pt(b)]); }
    }
    const sheet = { t: th, r: f.r, k: f.k, table: f.table || null };
    const st = edit(newState(f, 'converted', sheet), f);
    st.t = th;
    /** The outline of a face as loops in a panel's own coordinates. */
    const loopsOf = (fi, pc) => {
      const next = new Map(), seen = new Set();
      for (const q of trisOf[fi]) for (let k = 0; k < 3; k++) { const a = I[q * 3 + k], b = I[q * 3 + (k + 1) % 3]; seen.add(a + ',' + b); }
      for (const q of trisOf[fi]) for (let k = 0; k < 3; k++) { const a = I[q * 3 + k], b = I[q * 3 + (k + 1) % 3]; if (!seen.has(b + ',' + a)) { if (!next.has(a)) next.set(a, []); next.get(a).push(b); } }
      const loops = [];
      for (const start of next.keys()) {
        while (next.get(start)?.length) {
          const loop = [];
          let cur = start;
          for (let guard = 0; guard < 1e5; guard++) {
            const to = next.get(cur)?.pop();
            if (to === undefined) break;
            const l = panelLocal(pc, pt(cur)); loop.push([l[0], l[1]]);
            cur = to;
            if (cur === start) break;
          }
          if (loop.length >= 3) loops.push(loop);
        }
      }
      return loops;
    };
    const frame = V.frameFor(normalOf(i0), B.faces[i0].o);
    const root = st.add({ k: 'panel', parent: null, o: frame.o, x: frame.x, y: frame.y, nB: V.mul(frame.n, -1), region: [], flat: { fo: [0, 0], fx: [1, 0], fy: [0, 1] }, aUp: true, clips: [] });
    root.region = loopsOf(i0, root);
    if (!root.region.length) fail(t('sheet.convert.err.no_thickness'));
    const spans = root.region.flat();
    const wide = Math.min(Math.max(...spans.map((p) => p[0])) - Math.min(...spans.map((p) => p[0])), Math.max(...spans.map((p) => p[1])) - Math.min(...spans.map((p) => p[1])));
    if (th > wide / 2 + 1e-9) fail(t('sheet.convert.err.thick', { t: +th.toFixed(4) }));
    const done = new Map([[i0, root]]), usedRound = new Set(), queue = [i0], warnings = [];
    const mean = (pts) => V.mul(pts.reduce((s, p) => V.add(s, p), [0, 0, 0]), 1 / pts.length);
    let sharp = 0, count = 0, collars = 0;
    const radii = new Set();   // 0.17 ORS4.30: the inside radii of the solid's own bends (0 = a sharp corner)
    const lineThrough = (segs) => {
      const pts = segs.flat(), c = pts[0];
      let far = pts[1];
      for (const p of pts) if (V.len(V.sub(p, c)) > V.len(V.sub(far, c))) far = p;
      const e = V.norm(V.sub(far, c)), tol = 2e-3 * Math.max(1, th);
      return pts.every((p) => { const d = V.sub(p, c); return V.len(V.sub(d, V.mul(e, V.dot(d, e)))) <= tol; }) ? { c, e, pts } : null;
    };
    const from = new Map();   // face → the face it was reached from
    const tongueLegs = [];    // MW.628: the straight bends that start a leg (is it a tongue? asked once the walk is done)
    const holes = [];         // MW.628: the pre-pierced hole diameter of each collar
    const tolC = 2e-3 * Math.max(1, th);
    const coaxial = (H, G) => !!H.axis && !!G.axis && Math.abs(Math.abs(V.dot(V.norm(H.axis.d), V.norm(G.axis.d))) - 1) < 1e-6
      && V.len(V.sub(V.sub(H.axis.o, G.axis.o), V.mul(V.norm(G.axis.d), V.dot(V.sub(H.axis.o, G.axis.o), V.norm(G.axis.d))))) < tolC;
    /** MW.628: the round edge of a face (a hole's edge) that is the foot of a collar: a toroidal bend and a cylindrical wall of one thickness.
     *  The bend and its wall are kept as an arc bend and leg (like a flange on a round edge); the hole comes out smaller in the flat. */
    function collar(fi, gi, segs, PF, nF) {
      const G = B.faces[gi];
      if (!['torus', 'cylinder', 'cone'].includes(G.type) || !G.axis || usedRound.has(gi)) return false;
      const ax = V.norm(G.axis.d), Gr = G.type === 'torus' ? G.surf.r : G.r, GR = G.type === 'torus' ? G.surf.R : 0;
      const Hr = (H) => (H.type === 'torus' ? H.surf.r : H.r), HR = (H) => H.surf.R;
      if (Math.abs(Math.abs(V.dot(ax, nF)) - 1) > 1e-4) return false;
      const pts = segs.flat();
      const o = V.add(G.axis.o, V.mul(ax, V.dot(V.sub(pts[0], G.axis.o), ax)));
      const radial = (p) => V.sub(V.sub(p, o), V.mul(ax, V.dot(V.sub(p, o), ax)));
      const rho = pts.map((p) => V.len(radial(p))), R0 = rho.reduce((a, b) => a + b, 0) / rho.length;
      if (!(R0 > tolC) || rho.some((x) => Math.abs(x - R0) > 3 * tolC) || pts.some((p) => Math.abs(V.dot(V.sub(p, o), ax)) > tolC)) return false;
      let around = 0;   // the whole circle, not an arc of one
      for (const [a, b] of segs) { const ra = radial(a), rb = radial(b); around += Math.abs(Math.atan2(V.dot(V.cross(ra, rb), ax), V.dot(ra, rb))); }
      if (Math.abs(around - 2 * Math.PI) > 1e-2) return false;
      const hs = (fj) => { const h = vertsOf(fj).map((p) => V.dot(V.sub(p, PF.o), nF)); return [Math.min(...h), Math.max(...h)]; };
      const near = (x, y) => Math.abs(x - y) <= 3 * tolC;
      if (G.type !== 'torus') {
        const [lo, hi] = hs(gi);
        if (hi <= tolC && lo >= -th - tolC) return false;   // a plain hole through the sheet
        if (G.type === 'cone') fail(t('sheet.convert.err.collar_square'));
        // a straight wall right on the face (no bend): needs a radius to be laid flat
        const twin = B.faces.some((H) => H.type === 'cylinder' && coaxial(H, G) && (near(H.r, Gr - th) || near(H.r, Gr + th)));
        if (twin) fail(t('sheet.convert.err.collar_sharp'));
        return false;
      }
      const hc = V.dot(V.sub(G.axis.o, PF.o), nF), concave = hc > 0;
      if (!near(Math.abs(hc), Gr) || !near(GR, R0)) return false;
      const rIn = concave ? Gr : Gr - th;
      if (rIn < -tolC) return false;
      const twinR = concave ? Gr + th : Gr - th;
      const tori = B.faces.filter((H, k) => k !== gi && H.type === 'torus' && coaxial(H, G) && Math.abs(HR(H) - GR) <= 4 * th);
      if (!tori.some((H) => near(Hr(H), twinR) && near(HR(H), GR))) {
        if (!tori.length) return false;
        fail(t('sheet.convert.err.collar_wall', { x: +Math.abs(Hr(tori[0]) - Gr).toFixed(4), t: +th.toFixed(4) }));
      }
      const wallR = GR - Gr;
      const cyl = [...adj[gi].keys()].map((k) => B.faces[k]).filter((H) => H.type === 'cylinder' && coaxial(H, G));
      const W = cyl.find((H) => near(H.r, wallR));
      if (!W) {
        if ([...adj[gi].keys()].some((k) => B.faces[k].type === 'cone' && coaxial(B.faces[k], G))) fail(t('sheet.convert.err.collar_square'));
        return false;
      }
      const wi = B.faces.indexOf(W), [lo, hi] = hs(wi);
      if (!B.faces.some((H) => H.type === 'cylinder' && coaxial(H, G) && near(H.r, concave ? W.r - th : W.r + th))) {
        const o2 = B.faces.filter((H) => H !== W && H.type === 'cylinder' && coaxial(H, G) && Math.abs(H.r - W.r) <= 4 * th);
        if (o2.length) fail(t('sheet.convert.err.collar_wall', { x: +Math.abs(o2[0].r - W.r).toFixed(4), t: +th.toFixed(4) }));
        return false;
      }
      const L = Math.max(0, concave ? hi - Gr : hc - lo);
      if (concave ? hi < Gr - tolC : lo > hc + tolC) return false;
      const v = concave ? nF : V.mul(nF, -1), cV = concave ? o : V.sub(o, V.mul(nF, th));
      const a0 = V.norm(PF.x), a1 = V.cross(v, a0), theta = Math.PI / 2;
      const al = allowance(st, theta, rIn, warnings), r3 = Math.max(rIn, RMIN * th);
      const flatInner = R0 - (al.ba + L);
      if (!(flatInner > 1e-6)) fail(t('sheet.err.arc_fit', { r: +R0.toFixed(4) }));
      const cA = concave ? o : o, fc = flatOf(PF, cA);
      const sec = { arc: true, o: cV, v, a0, R: R0, sg: -1 };
      const fm = { arc: true, fc, fa0: linOf(PF, a0), fa1: linOf(PF, a1), R: R0, sg: -1 };
      const jm = V.add(cV, V.mul(a0, -R0));
      const common = { sec, r3, theta, aIsV: concave, ba: al.ba, s0: 0, s1: 2 * Math.PI, fm, nseg: segCount(theta, ctx.part.resolution || 64), nArc: Math.max(8, segs.length), up: concave === PF.aUp, r: rIn };
      collars++; usedRound.add(gi);
      if (probe) probe.collars.push(G.name, W.name, ...B.faces.filter((H) => H !== G && H !== W && coaxial(H, G)).map((H) => H.name));
      const bend = st.add({ k: 'bend', parent: PF.id, j: jm, ...common, deduction: al.deduction, from: al.from, bendName: `${f.name} c${collars}`, fid: f.id });   // i18n-ignore: a bend's name
      if (L > 1e-9) st.add({ k: 'cleg', parent: bend.id, j: jm, ...common, length: L });
      holes.push(2 * flatInner);
      return true;
    }
    while (queue.length) {
      const fi = queue.shift(), PF = done.get(fi), nF = V.mul(PF.nB, -1);
      for (const [gi, segs] of adj[fi]) {
        const G = B.faces[gi];
        const line = lineThrough(segs);
        if (!line) { collar(fi, gi, segs, PF, nF); continue; }   // MW.628: a round edge may be the foot of a collar
        let { c, e } = line;
        // u: in the plane of the panel, square to the edge, pointing off the panel
        let u = V.norm(V.cross(e, nF));
        const inFace = mean(trisOf[fi].filter((q) => [0, 1, 2].filter((k) => line.pts.some((p) => V.len(V.sub(p, pt(I[q * 3 + k]))) < 1e-4)).length === 2).flatMap((q) => [pt(I[q * 3]), pt(I[q * 3 + 1]), pt(I[q * 3 + 2])]));
        if (V.dot(V.sub(inFace, c), u) > 0) u = V.mul(u, -1);
        let hi = -1, theta = 0, aInner = false, rIn = f.r, startA = c, hC = c, G3 = null;
        if (G.type === 'cylinder' && Math.abs(V.dot(V.norm(G.axis.d), e)) > 0.9999 && !usedRound.has(gi)) {
          const axisAt = (q) => V.add(G.axis.o, V.mul(V.norm(G.axis.d), V.dot(V.sub(q, G.axis.o), V.norm(G.axis.d))));
          let sense = 0;
          for (const q of trisOf[gi]) { const a = pt(I[q * 3]), b = pt(I[q * 3 + 1]), d = pt(I[q * 3 + 2]), cr = V.cross(V.sub(b, a), V.sub(d, a)), m = mean([a, b, d]); sense += V.dot(cr, V.sub(m, axisAt(m))); }
          aInner = sense < 0;
          rIn = aInner ? G.r : G.r - th;
          const twin = B.faces.some((H2, k2) => k2 !== gi && H2.type === 'cylinder' && Math.abs(Math.abs(V.dot(V.norm(H2.axis.d), V.norm(G.axis.d))) - 1) < 1e-6 && V.len(V.sub(H2.axis.o, axisAt(H2.axis.o))) < 2e-3 && Math.abs(Math.abs(H2.r - G.r) - th) < 2e-3);
          // the axis is square to the face it leaves: a bend, not a rounded edge of the outline
          if (!twin || !(rIn > -1e-6) || Math.abs(Math.abs(V.dot(V.sub(c, axisAt(c)), nF)) - G.r) > 1e-3 * Math.max(1, G.r)) continue;
          rIn = Math.max(0, Math.round(rIn * 1e6) / 1e6);
          for (const [h2, s2] of adj[gi]) {
            if (h2 === fi || !isSheet(h2)) continue;
            const l2 = lineThrough(s2);
            if (l2 && Math.abs(V.dot(l2.e, e)) > 0.9999) { hi = h2; hC = l2.c; break; }
          }
          if (hi < 0) continue;
          theta = Math.acos(Math.max(-1, Math.min(1, V.dot(nF, normalOf(hi)))));
          G3 = gi;
        } else if (G.type === 'plane' && isSheet(gi)) {
          const angle = Math.acos(Math.max(-1, Math.min(1, V.dot(nF, normalOf(gi)))));
          if (angle < 0.5 * DEG || angle > 179 * DEG) continue;
          hi = gi; theta = angle;
        } else continue;
        if (done.has(hi)) {
          if (from.get(fi) !== hi && from.get(hi) !== fi) fail(t('sheet.convert.err.loop_rip'));   // reached twice by different ways: it closes on itself
          continue;
        }
        const nH = normalOf(hi);
        const hVerts = vertsOf(hi);
        // w: in the other face, square to the edge, pointing into it
        const hl = V.sub(hC, V.mul(e, V.dot(V.sub(hC, c), e)));
        let w = V.norm(V.cross(e, nH));
        if (V.dot(V.sub(mean(hVerts), hl), w) < 0) w = V.mul(w, -1);
        if (G3 === null) aInner = V.dot(w, nF) > 0;
        else usedRound.add(G3);
        const al = allowance(st, theta, rIn, warnings);
        const sb = G3 === null ? (aInner ? rIn : rIn + th) * Math.tan(theta / 2) : 0;
        if (G3 === null) { startA = V.sub(c, V.mul(u, sb)); sharp++; }
        const v = aInner ? nF : V.mul(nF, -1);
        const onV = aInner ? startA : V.sub(startA, V.mul(nF, th));
        const fm = { fo: flatOf(PF, startA), fs: linOf(PF, e), fd: linOf(PF, u) };
        const along = line.pts.map((p) => V.dot(V.sub(p, c), e)), s0 = Math.min(...along), s1 = Math.max(...along);
        count++;
        radii.add(+(G3 === null ? 0 : rIn).toFixed(3));
        const bend = st.add({ k: 'bend', parent: PF.id, j: V.add(startA, V.mul(e, (s0 + s1) / 2)), sec: { o: onV, e, u, v }, r3: G3 === null ? 0 : rIn, r: rIn, theta, aIsV: aInner, ba: al.ba, deduction: al.deduction, from: al.from,
          s0, s1, fm, nseg: segCount(theta, ctx.part.resolution || 64), up: aInner, bendName: `${f.name} ${count}`, fid: f.id, virtual: G3 === null, clipOf: PF.id });   // i18n-ignore: a bend's name
        if (probe) {   // MW.896: what a rebuild of this bend needs (the corner of the two faces, the walls, the extent along the axis)
          const eAbs = V.dot(c, e), dd = V.dot(V.sub(hC, c), nH) / V.dot(u, nH);
          const nameOf = (x) => B.faces[x]?.name || null;
          const partnerName = (x) => { const p = partners(x, true).find(([dist]) => same(dist)); return p ? nameOf(p[1]) : null; };
          const C0 = V.add(c, V.mul(u, dd));
          const capAt = (s) => {
            let best = null, bd = Infinity;
            B.faces.forEach((H, gj) => {
              if (H.type !== 'plane' || Math.abs(Math.abs(V.dot(normalOf(gj), e)) - 1) > 1e-5 || Math.abs(V.dot(H.o, e) - s) > 1e-4 * Math.max(1, Math.abs(s))) return;
              const dist = Math.min(...vertsOf(gj).map((p) => V.len(V.sub(p, C0))));
              if (dist < bd) { bd = dist; best = H.name; }
            });
            return best;
          };
          probe.bends.push({ id: bend.id, names: { F: nameOf(fi), H: nameOf(hi), G: G3 === null ? null : nameOf(G3), Gp: G3 === null ? null : nameOf(B.faces.findIndex((H2, k2) => k2 !== G3 && H2.type === 'cylinder' && coaxial(H2, B.faces[G3]) && Math.abs(Math.abs(H2.r - B.faces[G3].r) - th) < 2e-3)), Fp: partnerName(fi), Hp: partnerName(hi) }, C: C0, nF, nH, dF: V.mul(u, -1), dH: w, e, th, theta, aInner,
            r0: G3 === null ? 0 : rIn, ext: [eAbs + s0, eAbs + s1], vF: vertsOf(fi), vH: hVerts, tongue: false, capLo: capAt(eAbs + s0), capHi: capAt(eAbs + s1) });
        }
        if (G3 === null) {
          const lc = panelLocal(PF, c), nu = [V.dot(u, PF.x), V.dot(u, PF.y)];
          const ne = [V.dot(e, PF.x), V.dot(e, PF.y)], at0 = ne[0] * lc[0] + ne[1] * lc[1], slack = 1e-4 * Math.max(1, th);   // MW.628: only along the bend's own run
          PF.clips = [...PF.clips, { na: nu[0], nb: nu[1], c: nu[0] * lc[0] + nu[1] * lc[1] - sb, bend: bend.id, w: sb, ta: ne[0], tb: ne[1], t0: at0 + s0 - slack, t1: at0 + s1 + slack }];
        }
        const PH = st.add({ k: 'panel', parent: bend.id, j: bend.j, o: hl, x: e, y: w, nB: V.mul(nH, -1), region: [], aUp: true, clips: G3 === null ? [{ na: 0, nb: -1, c: -sb }] : [],
          flat: { fo: [fm.fo[0] + fm.fd[0] * (al.ba - sb), fm.fo[1] + fm.fd[1] * (al.ba - sb)], fx: fm.fs, fy: fm.fd } });
        PH.region = loopsOf(hi, PH);
        if (!PH.region.length || Math.max(...PH.region.flat().map((p) => p[1])) <= sb + 1e-6) fail(t('sheet.convert.err.short'));
        done.set(hi, PH); from.set(hi, fi); queue.push(hi);
        tongueLegs.push({ bend, PF, PH });
      }
    }
    if (sharp) st.note('sharp');
    // MW.628: a tongue is a leg joined by one bend whose other sides all border one opening of the face it hangs from (in the flat it lies back in it)
    let tongues = 0;
    for (const { bend, PF, PH } of tongueLegs) {
      const flatLoops = (pc) => pc.region.map((l) => l.map(([a, b]) => panelFlat(pc, a, b)));
      const open = flatLoops(PF).filter((l, i, all) => Math.abs(areaOfLoop(l)) < Math.max(...all.map((x) => Math.abs(areaOfLoop(x)))) - 1e-9);
      const foot = flatLoops(PH).flat();   // (the hinge itself may lie a setback back in the face when the corner is sharp)
      const tl = 1e-3 * Math.max(1, th);
      if (open.some((l) => foot.every((p) => insideLoops([l], p) || nearLoops([l], p, tl)))) { tongues++; const q = probe?.bends.find((x) => x.id === bend.id); if (q) q.tongue = true; }
    }
    if (probe) return null;
    ctx.candidates.set(f.id, []);
    const warning = store(ctx, f, st, warnings);
    return { warning, info: { sheet: { t: th, bends: count, radii: [...radii].sort((a, b) => a - b), sharp, tongues, collars, holes: holes.map((d) => +d.toFixed(4)) } } };
  }

  // ------------------------------------------------------------ MW.896: new inside radii for the bends of the solid, then the usual read
  const known = (x) => x !== null && x !== undefined;
  FEATURES.sheetconvert = (f, ctx) => {
    const picks = Array.isArray(f.bends) ? f.bends : [], all = known(f.bendR);
    if (!all && !picks.length) return convertSolid(f, ctx, null);   // nothing asked: the solid is read as it is and not touched
    const probe = { bends: [], collars: [] };
    convertSolid(f, ctx, probe);
    const B = needBody(ctx), same = (a, b) => Math.abs(a - b) <= 1e-6;
    const want = new Map();
    const byRound = (n) => {   // a round face this feature built earlier: named from its two walls
      const m = n.startsWith(`${f.id}.rb:`) ? /^.*\.rb:(.*)~(.*)\.[io]$/.exec(n) : null;
      return m ? probe.bends.find((q) => [q.names.F, q.names.H].sort().join('~') === `${m[1]}~${m[2]}`) || null : null;
    };
    if (all) for (const q of probe.bends) if (!q.tongue) want.set(q, f.bendR);
    for (const pk of picks) {
      const ref = pk.at || {};
      let hit = null;
      if (Array.isArray(ref.faces)) {
        const ei = findEdge(B.edges, ref);
        if (ei < 0) fail(t('sheet.rebend.err.gone'));
        const ns = B.edges[ei].faces;
        if (ns.some((n) => probe.collars.includes(n))) fail(t('sheet.rebend.err.collar'));
        hit = ns.map(byRound).find(Boolean) || probe.bends.find((q) => ns.every((n) => [q.names.F, q.names.H, q.names.G, q.names.Gp, q.names.Fp, q.names.Hp].includes(n)) && (q.names.G !== null || ns.includes(q.names.F) || ns.includes(q.names.Fp)));
      } else if (ref.name) {
        if (probe.collars.includes(ref.name)) fail(t('sheet.rebend.err.collar'));
        hit = byRound(ref.name) || probe.bends.find((q) => q.names.G === ref.name || q.names.Gp === ref.name);
      }
      if (!hit) fail(t('sheet.rebend.err.pick'));
      if (hit.tongue) fail(t('sheet.rebend.err.tongue'));
      want.set(hit, pk.r);
    }
    const jobs = [];
    for (const [q, r1] of want) {
      if (!(r1 >= RMIN * q.th)) fail(t('sheet.rebend.err.small', { r: +(RMIN * q.th).toFixed(4) }));
      if (same(r1, q.r0)) continue;
      const fr = frameOf(q);
      const bad = refusal(q, fr, r1, q.names, wallReach(fr, q.vF, q.dF), wallReach(fr, q.vH, q.dH));
      if (bad) fail(t(bad.key, bad.p));
      jobs.push({ q, r1, fr });
    }
    // two bends that share a wall: the two tangent lines must not cross (each bend at the radius it will have)
    const radius = (q) => (jobs.find((j) => j.q === q)?.r1 ?? q.r0);
    for (const a of jobs) for (const b of probe.bends) {
      if (a.q === b) continue;
      for (const [wa, da] of [[a.q.names.F, a.q.dF], [a.q.names.H, a.q.dH]]) {
        const side = b.names.F === wa ? b.dF : b.names.H === wa ? b.dH : null;
        if (!side) continue;
        const D = Math.abs(V.dot(V.sub(frameOf(b).Co, a.fr.Co), da));
        const room = D - reachOf(b.th, b.theta, radius(b)) - 1e-3 * Math.max(1, a.q.th);   // some flat is left between the two tangent lines
        if (reachOf(a.q.th, a.q.theta, a.r1) > room) fail(t('sheet.rebend.err.reach', { wall: wa, r: +Math.max(0, maxRadius(a.q.th, a.q.theta, room)).toFixed(4), x: +a.r1.toFixed(4) }));
      }
    }
    for (const { q, r1, fr } of jobs) {
      const Xz = Math.max(reachOf(q.th, q.theta, q.r0), reachOf(q.th, q.theta, r1));
      if (!zoneIsClean(ctx, q, fr, q.r0, Xz, q.ext)) fail(t('sheet.rebend.err.zone', { x: +Xz.toFixed(3) }));
    }
    const from = [];
    for (const { q, r1, fr } of jobs) {
      const inF = q.aInner ? q.names.F : q.names.Fp, outF = q.aInner ? q.names.Fp : q.names.F, inH = q.aInner ? q.names.H : q.names.Hp, outH = q.aInner ? q.names.Hp : q.names.H;
      const nm = { Fin: inF, Fout: outF, Hin: inH, Hout: outH, capLo: q.capLo, capHi: q.capHi, ...roundNames(f.id, q.names.F, q.names.H) };
      const tools = rebendTools(ctx, q, fr, q.r0, r1, nm, q.ext, ctx.part.resolution || 64);
      if (!applyTools(ctx, tools, f.id)) fail(t('sheet.rebend.err.build'));
      from.push(+q.r0.toFixed(4));
    }
    const out = convertSolid(f, ctx, null);
    out.info.sheet.rebuilt = jobs.length;
    out.info.sheet.from = [...new Set(from)].sort((a, b) => a - b);
    return out;
  };

  // ------------------------------------------------------------ 0.16 MW.1430: contour roll (sheet-roll.js)
  installSheetRoll(FEATURES, { fail, sketchOf, bodyFaces, resolveDir, stateFor, edit, store, newState, needBody, pickedEdge, straightEdge, relief, sweep, segCount, allowance, rmin: RMIN });

  // ------------------------------------------------------------ 0.16 MW.1523: cut on the flat (sheet-flatcut.js)
  installSheetFlatcut(FEATURES, { fail, stateFor, edit, store, sketchOf });
  installSheetProjcut(FEATURES, { fail, stateFor, edit, store, sketchOf, panelPoint, panelFlat, bendFlat, clipKeep, secDirs, RMIN });   // 0.16 MW.1801: Projected cut

  // ------------------------------------------------------------ 0.16 MW.1431: lofted sheet (sheet-loft.js)
  FEATURES.sheetloft = (f, ctx) => {
    const one = sketchOf(ctx, f.a), two = sketchOf(ctx, f.b);
    const warnings = [], res = ctx.part.resolution || 64, st = edit(newState(f, 'bent', f), f);
    let built;
    try {
      built = buildLoft(loftProfile(one.sk, one.frame, f.tol), loftProfile(two.sk, two.frame, f.tol), {
        id: f.id, tol: f.tol, t: f.t, r: Math.max(f.r, RMIN * f.t), reverse: f.reverse, formed: f.output === 'formed', seam: f.seam,
        startA: f.startA, startB: f.startB, flipB: f.flipB, relief: f.reliefWidth, allow: (theta) => allowance(st, theta, f.r, warnings), segCount: (theta) => segCount(theta, res) });
    } catch (e) {
      if (!e.loft) throw e;
      fail(t('sheet.loft.err.' + e.loft, e.params));
    }
    let parent = null;
    built.panels.forEach((p, i) => {
      parent = st.add({ k: 'panel', parent: parent?.id || null, ...p, aUp: true });
      const b = built.bends.findIndex((x) => x.facet === i);
      if (b < 0) return;
      const { facet, al, j, ...bend } = built.bends[b];
      parent = st.add({ k: 'bend', parent: parent.id, j, ...bend, r: f.r, deduction: al.deduction, from: al.from, up: bend.aIsV, bendName: `${f.name} ${b + 1}`, fid: f.id });   // i18n-ignore: a bend's name
    });
    if (f.output === 'formed') st.note('formed');
    // the wall as one closed mesh: every triangle names its surface (manifold's faceID), as a body made from a mesh does
    const oid = ctx.M.Manifold.reserveIDs(1), triVerts = Uint32Array.from(built.tris.flat());
    let m;
    try { m = ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp: 3, vertProperties: Float32Array.from(built.verts.flat()), triVerts, faceID: Uint32Array.from(built.faceID), runIndex: new Uint32Array([0, triVerts.length]), runOriginalID: new Uint32Array([oid]) }))); } catch { fail(t('sheet.loft.err.not_solid')); }
    if (m.status() !== 'NoError' || m.isEmpty() || !(m.volume() > 0)) fail(t('sheet.loft.err.not_solid'));
    const warning = store(ctx, f, st, warnings);
    return { tools: [{ m, op: 'add', surfs: built.surfs, oid, faceHint: built.surfs.length }], warning,
      info: { loft: { bends: built.bends.length, chords: built.chords, fans: built.fans, reliefs: built.reliefs, closed: built.closed }, sheet: { t: f.t } } };
  };
}
