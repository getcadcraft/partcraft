/* SPDX-License-Identifier: Apache-2.0 */
/**
 * estatic-study.js — the Electrostatic study of a section (0.14 MW.429; DOM-free). The person's way in to phys-worker.js `estaticSolve`
 * (the 2-D mesher magnetmesh.js and the potential solver estatic2d.js): the closed profiles of a sketch become regions of a flat model, each one
 * a conductor (a voltage, or floating with no net charge) or an insulator (relative permittivity, an optional breakdown strength); the answer is
 * the voltage and field pictures, the capacitance matrix, the stored energy, the largest field, where it passes the breakdown strength, and the
 * force on a conductor (Maxwell stress round it). Planar (per metre of depth, or times the depth typed) or axisymmetric (x = radius, y = axis).
 * The study is saved with the part as `part.studies.estatic` (inputs and the last result's numbers; older parts have no such key).
 *
 *   MATERIALS                              the ready list of insulators (typical relative permittivity; the person's own values can be typed)
 *   defaultSpecs(n) · cleanSpec(raw)       one spec per region: { role: 'insulator' | 'conductor', epsr, volts, floating, bd (kV/mm, 0 = none), force }
 *   buildJob(loops, specs, opts)           → { job, meta, problems: [sentence] }   opts { depth, pad, fine, outer, axisym, ambient }
 *   summarize(res, meta, specs)            → { C, Cmatrix, energy, peak, breakdown, bodies, … } the numbers a person reads
 *   CASES · buildCase(id, params)          the ready cases beside their formulas (check panel)
 *   isolines(res, n) · arrows(res, meta, spacing, minE) · fieldColour  the pictures
 *   readEstatic(raw)                       the file form, untrusted
 */
import { sketchesOf, loopsOfSketches, crossingPairs, splitTouching, gaps, fieldColour, LIMITS as MAG_LIMITS } from './magnet-study.js';
import { t } from './i18n.js';
import { registerStudyReader } from './part.js';

export { sketchesOf, loopsOfSketches, fieldColour };
export const EPS0 = 8.8541878128e-12;
export const ROLES = ['insulator', 'conductor'];
export const OUTERS = ['ground', 'far', 'insulated'];
export const LIMITS = { loops: MAG_LIMITS.loops, epsr: 1e5, volts: 1e9, bd: 1e4, depth: 1e6, phase: 360 };
/** Ready insulators: typical relative permittivity at room temperature and low frequency; every value can be typed over. */
export const MATERIALS = [['air', 1], ['ptfe', 2.1], ['pe', 2.3], ['fr4', 4.4], ['glass', 6], ['alumina', 9.8], ['oil', 2.2], ['water', 80]];
const MM = 1e-3;
const HAIR = 0.002;
const fin = (v, d) => (Number.isFinite(Number(v)) && String(v).trim() !== '' ? Number(v) : d);
const clamp = (v, lo, hi, d) => Math.min(hi, Math.max(lo, fin(v, d)));

export const defaultSpecs = (n) => Array.from({ length: n }, () => ({ role: 'insulator', epsr: 1, volts: 0, floating: false, bd: 0, force: false }));
export function cleanSpec(s) {
  const d = defaultSpecs(1)[0];
  if (!s || typeof s !== 'object') return d;
  const o = { role: ROLES.includes(s.role) ? s.role : d.role, epsr: clamp(s.epsr, 1e-3, LIMITS.epsr, 1), volts: clamp(s.volts, -LIMITS.volts, LIMITS.volts, 0), floating: !!s.floating, bd: clamp(s.bd, 0, LIMITS.bd, 0), force: !!s.force };
  const ph = clamp(s.phase, -LIMITS.phase, LIMITS.phase, 0);
  if (ph !== 0) o.phase = ph;   // written only when not 0: a study without phases reads and saves exactly as before
  return o;
}
/** A phase that is typed but is not a number or lies outside -360…360 degrees (empty means 0). */
export const phaseBad = (s) => !!s && typeof s === 'object' && s.phase !== undefined && s.phase !== null && String(s.phase).trim() !== '' && !(Number.isFinite(Number(s.phase)) && Math.abs(Number(s.phase)) <= LIMITS.phase);

// ---------------------------------------------------------------------------------------------------- geometry
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
const boxOf = (p) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; };
const inRing = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };

/** The contour box for the force on loop i: its own box grown by a margin through insulator only; a side that lies on an insulated outer edge (or the axis) may reach it. */
function forceBox(i, loops, domain, roles, { axisym, insulated }) {
  const own = boxOf(loops[i]), size = Math.max(own[2] - own[0], own[3] - own[1]), order = loops.map((_, k) => k).sort((a, b) => Math.abs(area(loops[b])) - Math.abs(area(loops[a])));
  const diel = (x, y) => { let r = 'insulator'; for (const k of order) if (inRing(x, y, loops[k])) r = roles[k]; return r === 'insulator'; };
  const margins = [...gaps(loops).filter((g) => g.i === i || g.j === i).map((g) => g.d / 2).sort((a, b) => b - a), ...Array.from({ length: 9 }, (_, k) => 0.35 * size / 2 ** k)];
  const eps = 1e-9 * size;
  for (const m of margins) {
    const box = [own[0] - m, own[1] - m, own[2] + m, own[3] + m], free = [false, false, false, false];
    for (let s = 0; s < 4; s++) {
      const outside = s < 2 ? box[s] <= domain[s] + eps : box[s] >= domain[s] - eps;
      if (outside) { if (s === 0 && axisym) { box[0] = domain[0]; free[0] = true; } else if (insulated) { box[s] = domain[s]; free[s] = true; } else { box[0] = NaN; break; } }
    }
    if (box.some((v) => !Number.isFinite(v))) continue;
    const step = Math.max(Math.min(m / 2, size / 200), (box[2] - box[0] + box[3] - box[1]) / 800);
    let ok = true;
    const edge = (side, x0, y0, x1, y1) => { if (free[side]) return; const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step)); for (let q = 0; q <= n && ok; q++) ok = diel(x0 + (x1 - x0) * q / n, y0 + (y1 - y0) * q / n); };
    edge(1, box[0], box[1], box[2], box[1]); edge(2, box[2], box[1], box[2], box[3]); edge(3, box[2], box[3], box[0], box[3]); edge(0, box[0], box[3], box[0], box[1]);
    // side numbering: free[] is [left, bottom, right, top]; edge() was called with that index for the bottom, right, top, left edges
    if (ok) return { box, margin: m };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------- the job
export function buildJob(loops, specs, { depth = 100, pad = 1, fine = 1, outer = 'ground', axisym = false, ambient = 1 } = {}) {
  const problems = [];
  if (!loops || !loops.length) return { job: null, meta: null, problems: [t('study.es.err.no_loops')] };
  if (!OUTERS.includes(outer)) outer = 'ground';
  for (const [i, j] of crossingPairs(loops)) problems.push(t('study.mag.err.cross', { a: i + 1, b: j + 1 }));
  const sp = loops.map((_, i) => cleanSpec(specs[i]));
  loops.forEach((_, i) => { if (phaseBad(specs[i])) problems.push(t('study.es.err.phase', { n: i + 1 })); });
  const cond = sp.map((s, i) => (s.role === 'conductor' ? i : -1)).filter((i) => i >= 0);
  if (!cond.length) problems.push(t('study.es.err.no_conductor'));
  else if (outer === 'insulated' && cond.length < 2) problems.push(t('study.es.err.need_two'));
  if (cond.length && cond.every((i) => sp[i].floating)) problems.push(t('study.es.err.all_floating'));
  if (axisym && loops.some((l) => l.some(([x]) => x < -1e-9))) problems.push(t('study.es.err.axis_side'));
  const all = boxOf(loops.flat()), size = Math.max(all[2] - all[0], all[3] - all[1], 1e-9);
  const padK = outer === 'far' ? Math.max(4, clamp(pad, 0, 6, 1)) : clamp(pad, 0, 6, 1);
  const margin = Math.max(padK, HAIR) * size;   // the mesher cannot conform to a profile edge lying exactly on the box edge: a hair of margin (0.2 % of the size) stays
  const domain = [axisym ? 0 : all[0] - margin, all[1] - margin, all[2] + margin, all[3] + margin];
  const m = (v) => v * MM;
  const cut = splitTouching(loops);
  const order = loops.map((_, i) => i).sort((a, b) => Math.abs(area(loops[b])) - Math.abs(area(loops[a])));
  const epsr = { 0: clamp(ambient, 1e-3, LIMITS.epsr, 1) }, conductors = [], jobLoops = [], meta = { regions: [], contours: [], depth: clamp(depth, 0.001, LIMITS.depth, 100), box: domain.map(m), axisym: !!axisym, outer };
  for (const i of order) {
    const s = sp[i], id = i + 1;
    jobLoops.push({ region: id, poly: cut[i].map(([x, y]) => [m(axisym && x < 1e-9 * size ? -HAIR * size : x), m(y)]) });   // on the axis: a hair past it, the part left of the axis is cut away
    if (s.role === 'conductor') conductors.push({ region: id, volts: s.floating ? null : s.volts }); else epsr[id] = s.epsr;
    meta.regions.push({ id, loop: i, role: s.role, epsr: s.role === 'conductor' ? null : s.epsr, bd: s.bd, volts: s.floating ? null : s.volts, area: Math.abs(area(loops[i])) * MM * MM });
  }
  conductors.sort((a, b) => a.region - b.region);
  meta.conductors = conductors.map((c) => ({ region: c.region, loop: c.region - 1, volts: c.volts }));
  const q = clamp(fine, 0.5, 2, 1), base = m(size) * (1 + 2 * padK) / 14 / q;
  const zones = loops.map((p) => { const b = boxOf(p); return { box: b.map(m), h: Math.max(m(Math.max(1e-9, Math.min(b[2] - b[0], b[3] - b[1]))) / 5 / q, base / 40) }; });
  for (const g of gaps(loops)) if (g.d < 0.3 * size) zones.push({ box: g.box.map(m), h: Math.max(m(g.d) / 4 / q, base / 120) });
  const roles = sp.map((s) => s.role);
  sp.forEach((s, i) => {
    if (!s.force || s.role !== 'conductor') return;
    const fb = forceBox(i, loops, domain, roles, { axisym, insulated: outer === 'insulated' });
    if (!fb) { problems.push(t('study.mag.err.contour', { n: i + 1 })); return; }
    const own = boxOf(loops[i]);
    const hNear = Math.min(...zones.filter((z) => !(z.box[2] < m(fb.box[0]) || z.box[0] > m(fb.box[2]) || z.box[3] < m(fb.box[1]) || z.box[1] > m(fb.box[3]))).map((z) => z.h));
    meta.contours.push({ id: 'r' + (i + 1), loop: i, region: i + 1, box: fb.box.map(m), thin: m(fb.margin) < 3 * hNear, own: own.map(m) });
  });
  const job = { box: domain.map(m), loops: jobLoops, size: { base, grow: 0.3, zones }, epsr, conductors, outer: outer === 'insulated' ? 'insulated' : 'ground', axisym: !!axisym, contours: meta.contours.map((c) => ({ id: c.id, region: c.region, box: c.box })), maxPoints: 60000 };
  return { job, meta, problems };
}

// ---------------------------------------------------------------------------------------------------- alternating voltages (a phase on a conductor)
const DEG = Math.PI / 180;
const tidy = (v) => (Math.abs(v) < 1e-12 ? 0 : v);
/** The potential of a conductor at angle θ of the cycle is V cos(θ + phase) = (V cos phase) cos θ + (-V sin phase) sin θ. */
export const phasedVolts = (volts, phase) => [tidy(volts * Math.cos(phase * DEG)), tidy(-volts * Math.sin(phase * DEG))];
/** Does any driven conductor carry a phase other than 0? */
export const hasPhases = (specs, n) => Array.from({ length: n }, (_, i) => cleanSpec(specs[i])).some((s) => s.role === 'conductor' && !s.floating && s.phase);
/** buildJob, and with phases a second job: { job (the cos part, A), jobB (the sin part), meta, problems }. The problem is linear (a floating conductor's zero-charge condition too), so A cos θ + B sin θ is the answer at any θ. */
export function buildPhased(loops, specs, opts) {
  const built = buildJob(loops, specs, opts);
  if (!built.job || built.problems.length || !hasPhases(specs, loops.length)) return { ...built, jobB: null };
  const sp = loops.map((_, i) => cleanSpec(specs[i]));
  const part = (k) => built.job.conductors.map((c) => { const s = sp[c.region - 1]; return c.volts === null ? { ...c } : { region: c.region, volts: phasedVolts(s.volts, s.phase || 0)[k] }; });
  built.meta.phased = true;
  return { job: { ...built.job, conductors: part(0) }, jobB: { ...built.job, conductors: part(1) }, meta: built.meta, problems: built.problems };
}
/** The answer at angle θ (degrees) from the two solves, in the shape the pictures and summarize take (a field a Float64Array). */
export function frameAt(A, B, deg) {
  const c = tidy(Math.cos(deg * DEG)), s = tidy(Math.sin(deg * DEG)), n = A.V.length, m = A.E.mag.length;
  const V = new Float64Array(n), x = new Float64Array(m), y = new Float64Array(m), mag = new Float64Array(m);
  for (let i = 0; i < n; i++) V[i] = A.V[i] * c + B.V[i] * s;
  let ep = -1, epe = -1;
  for (let e = 0; e < m; e++) { x[e] = A.E.x[e] * c + B.E.x[e] * s; y[e] = A.E.y[e] * c + B.E.y[e] * s; mag[e] = Math.hypot(x[e], y[e]); if (mag[e] > ep) { ep = mag[e]; epe = e; } }
  const { nodes, tris } = A.mesh, at = (e) => [(nodes[2 * tris[3 * e]] + nodes[2 * tris[3 * e + 1]] + nodes[2 * tris[3 * e + 2]]) / 3, (nodes[2 * tris[3 * e] + 1] + nodes[2 * tris[3 * e + 1] + 1] + nodes[2 * tris[3 * e + 2] + 1]) / 3];
  let best = { value: ep, at: epe >= 0 ? at(epe) : [0, 0], region: epe >= 0 ? A.mesh.region[epe] : 0, where: 'bulk' };
  for (let k = 0; k < A.surf.length; k += 3) {
    const v = Math.abs(A.surf[k + 1] * c + B.surf[k + 1] * s);
    if (v > best.value) best = { value: v, at: [nodes[2 * A.surf[k]], nodes[2 * A.surf[k] + 1]], region: A.surf[k + 2], where: 'surface' };
  }
  const volts = A.volts.map((v, i) => v * c + B.volts[i] * s), Cf = A.Cfull;
  let energy = 0; for (let i = 0; i < volts.length; i++) for (let j = 0; j < volts.length; j++) energy += 0.5 * Cf[i][j] * volts[i] * volts[j];
  return { ...A, V, E: { x, y, mag }, volts, floating: A.floating.map((f, i) => ({ ...f, volts: f.volts * c + B.floating[i].volts * s })), peak: best, elementPeak: { value: ep, at: epe >= 0 ? at(epe) : [0, 0] }, energy, forces: undefined, angle: deg };
}
/** What the whole cycle reaches, exactly: an element's field vector is a cos θ + b sin θ, so |E|² = (aa+bb)/2 + (aa-bb)/2 cos 2θ + ab sin 2θ and its largest is at θ = ½ atan2(2ab, aa-bb);
 *  a surface value is sA cos θ + sB sin θ, its largest magnitude hypot(sA, sB). Returns the envelope as a result (E.mag the largest of each element, forces and energy the mean over the cycle),
 *  the angle of the largest field, the fixed color limits and lam (the largest |E|² of each element, for the arrows' places). */
export function cycleEnvelope(A, B) {
  const m = A.E.mag.length, lam = new Float64Array(m), mag = new Float64Array(m), { nodes, tris } = A.mesh;
  let ep = -1, epe = -1, epAng = 0;
  for (let e = 0; e < m; e++) {
    const ax = A.E.x[e], ay = A.E.y[e], bx = B.E.x[e], by = B.E.y[e], aa = ax * ax + ay * ay, bb = bx * bx + by * by, ab = ax * bx + ay * by;
    lam[e] = (aa + bb) / 2 + Math.hypot((aa - bb) / 2, ab); mag[e] = Math.sqrt(lam[e]);
    if (mag[e] > ep) { ep = mag[e]; epe = e; epAng = 0.5 * Math.atan2(2 * ab, aa - bb) / DEG; }
  }
  const cen = (e) => [(nodes[2 * tris[3 * e]] + nodes[2 * tris[3 * e + 1]] + nodes[2 * tris[3 * e + 2]]) / 3, (nodes[2 * tris[3 * e] + 1] + nodes[2 * tris[3 * e + 1] + 1] + nodes[2 * tris[3 * e + 2] + 1]) / 3];
  let best = { value: ep, at: epe >= 0 ? cen(epe) : [0, 0], region: epe >= 0 ? A.mesh.region[epe] : 0, where: 'bulk' }, ang = epAng;
  for (let k = 0; k < A.surf.length; k += 3) {
    const v = Math.hypot(A.surf[k + 1], B.surf[k + 1]);
    if (v > best.value) { best = { value: v, at: [nodes[2 * A.surf[k]], nodes[2 * A.surf[k] + 1]], region: A.surf[k + 2], where: 'surface' }; ang = Math.atan2(B.surf[k + 1], A.surf[k + 1]) / DEG; }
  }
  ang = ((ang % 180) + 180) % 180;   // the field repeats after half a cycle with its direction reversed
  let H = 0; for (let i = 0; i < A.V.length; i++) H = Math.max(H, Math.hypot(A.V[i], B.V[i]));
  const fr = frameAt(A, B, ang);
  const forces = (A.forces || []).map((f, i) => ({ ...f, fx: (f.fx + B.forces[i].fx) / 2, fy: (f.fy + B.forces[i].fy) / 2 }));
  const env = { ...A, V: fr.V, E: { x: fr.E.x, y: fr.E.y, mag }, peak: best, elementPeak: { value: ep, at: cen(Math.max(0, epe)) }, energy: (A.energy + B.energy) / 2, forces, floating: fr.floating, volts: fr.volts };
  return { env, angle: ang, vlim: [-H, H], elim: ep, lam };
}
/** The numbers of a phased study: the usual summary of the cycle's envelope, with `cycle` { angle, vlim, elim } (energy and force are means over the cycle). */
export function cycleSummary(A, B, meta) {
  const c = cycleEnvelope(A, B), sum = summarize(c.env, meta);
  sum.vmin = c.vlim[0]; sum.vmax = c.vlim[1];
  sum.peak.angle = c.angle;
  sum.cycle = { angle: c.angle, vlim: c.vlim, elim: c.elim };
  return sum;
}
/** One place per square of side `spacing` (mm) for the arrows through the cycle: the element with the largest field over the cycle, so the arrows stay put and only length and direction change. */
export function arrowSites(env, lam, spacing, minE = 0) {
  const { nodes, tris } = env.mesh, best = new Map(), s = Math.max(1e-6, spacing);
  for (let e = 0; e < tris.length / 3; e++) {
    const mag = Math.sqrt(lam[e]) * MM;
    if (!(mag > 0) || mag < minE) continue;
    const a = tris[3 * e], b = tris[3 * e + 1], c = tris[3 * e + 2];
    const x = (nodes[2 * a] + nodes[2 * b] + nodes[2 * c]) / 3 / MM, y = (nodes[2 * a + 1] + nodes[2 * b + 1] + nodes[2 * c + 1]) / 3 / MM, key = Math.floor(x / s) + ',' + Math.floor(y / s), o = best.get(key);
    if (!o || mag > o.m) best.set(key, { e, x, y, m: mag });
  }
  return [...best.values()];
}
/** The arrows of a frame at those places (mm; a unit direction, e in V/mm); none where the field now is under minE. */
export function arrowsAt(frame, sites, minE = 0) {
  const out = [];
  for (const q of sites) { const m = frame.E.mag[q.e] * MM; if (!(m > 0) || m < minE) continue; out.push({ x: q.x, y: q.y, ex: frame.E.x[q.e] / frame.E.mag[q.e], ey: frame.E.y[q.e] / frame.E.mag[q.e], e: m }); }
  return out;
}

// ---------------------------------------------------------------------------------------------------- the answer
/** Capacitance of the matrix in the model's units: planar F per metre of depth (times depth: F), axisymmetric F. */
export function summarize(res, meta) {
  const d = meta.axisym ? 1 : meta.depth * MM;   // metres of depth
  const idx = res.Cindex.map((i) => meta.conductors[i]);
  const Cm = res.C.map((r) => r.map((v) => v * d));
  const names = idx.map((c) => c.loop + 1);
  let between = null;   // the two with nothing else connected: -C12 plus what their couplings to the rest add in series
  if (Cm.length === 2) {
    const den = Cm[0][0] + Cm[1][1] + 2 * Cm[0][1];
    between = Math.abs(den) <= 1e-9 * (Math.abs(Cm[0][0]) + Math.abs(Cm[1][1])) ? -Cm[0][1] : -Cm[0][1] + (Cm[0][0] + Cm[0][1]) * (Cm[1][1] + Cm[0][1]) / den;
  }
  const E = res.E.mag, mesh = res.mesh;
  // the largest field per region (elements) with the surface peak on the region it touches
  const emaxOf = new Map(), bd = new Map(meta.regions.filter((r) => r.role === 'insulator' && r.bd > 0).map((r) => [r.id, r.bd * 1e6]));
  for (let e = 0; e < mesh.region.length; e++) { const r = mesh.region[e]; if (E[e] > (emaxOf.get(r) || 0)) emaxOf.set(r, E[e]); }
  if (res.peak.where === 'surface') emaxOf.set(res.peak.region, Math.max(emaxOf.get(res.peak.region) || 0, res.peak.value));
  const breakdown = [];
  for (const [r, lim] of bd) { const v = emaxOf.get(r) || 0; if (v > lim) breakdown.push({ region: r, loop: r, emax: v, limit: lim, ratio: v / lim }); }
  const bodies = (res.forces || []).map((f) => {
    const c = meta.contours.find((x) => x.id === f.id);
    const k = meta.axisym ? 1 : d;
    return { id: f.id, loop: c.loop + 1, fx: f.fx * k, fy: f.fy * k, force: Math.hypot(f.fx, f.fy) * k, thin: !!c.thin };
  });
  const peakRegion = meta.regions.find((r) => r.id === res.peak.region);
  return {
    C: Cm, names, between, energy: res.energy * d, peak: { value: res.peak.value, at: [res.peak.at[0] / MM, res.peak.at[1] / MM], loop: peakRegion ? peakRegion.loop + 1 : 0, where: res.peak.where },
    elementPeak: res.elementPeak.value, breakdown, bodies, volts: names.map((_, a) => meta.conductors[res.Cindex[a]].volts), floating: res.floating.map((f) => ({ loop: f.region, volts: f.volts })),
    vmin: Math.min(...res.V), vmax: Math.max(...res.V), tris: res.stats ? res.stats.tris : mesh.tris.length / 3, minAngle: res.stats ? res.stats.minAngle : null, depthMm: meta.depth, axisym: !!meta.axisym, ms: res.ms,
  };
}

/** The shared Problems for an electrostatic result. */
export function estaticProblems(sum, src = 'partcraft.estatic') {
  if (!sum) return [];
  const out = [];
  const about = [{ kind: 'study', id: 'estatic', label: t('study.es.p.about') }];
  for (const b of sum.breakdown) out.push({
    id: src + ':breakdown:' + b.loop, code: 'sim.estatic.breakdown', severity: 'warning', msg: { key: 'study.es.p.breakdown', vars: { n: b.loop, E: +(b.emax / 1e6).toPrecision(3), bd: +(b.limit / 1e6).toPrecision(3) } },
    about, where: { space: '2d', at: sum.peak.at }, source: { kind: 'engine', name: src }, req: { op: '<=', value: +(b.limit / 1e6).toPrecision(3), unit: 'kV/mm' }, found: { value: +(b.emax / 1e6).toPrecision(3), unit: 'kV/mm' },
  });
  for (const b of sum.bodies) if (b.thin) out.push({ id: src + ':force_thin:' + b.loop, code: 'sim.estatic.force_thin', severity: 'warning', msg: { key: 'study.es.p.force_thin', vars: { n: b.loop } }, about, where: { space: '2d', at: sum.peak.at }, source: { kind: 'engine', name: src } });
  return out;
}

export function resultCsv(sum) {
  const q = (v) => (typeof v === 'number' ? String(+v.toPrecision(8)) : '"' + String(v).replace(/"/g, '""') + '"');
  // i18n-ignore: column names of the CSV file the study writes, read by spreadsheets and scripts
  const rows = [['quantity', 'value', 'unit'], ['energy', q(sum.energy), 'J'], ['Emax', q(sum.peak.value), 'V/m'], ['Emax at x', q(sum.peak.at[0]), 'mm'], ['Emax at y', q(sum.peak.at[1]), 'mm'], ['triangles', q(sum.tris), '']];
  sum.C.forEach((r, i) => r.forEach((v, j) => rows.push([`C ${sum.names[i]} ${sum.names[j]}`, q(v), 'F'])));
  for (const b of sum.bodies) rows.push([`region ${b.loop} Fx`, q(b.fx), 'N'], [`region ${b.loop} Fy`, q(b.fy), 'N']);
  if (sum.cycle) rows.push(['Emax over the cycle at angle', q(sum.cycle.angle), 'deg'], ['energy and force', '"mean over the cycle"', '']);   // i18n-ignore: CSV row names of the file the study writes   // i18n-ignore: CSV row names of the file the study writes, read by spreadsheets and scripts
  return '﻿' + rows.map((r) => r.join(',')).join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------------------------------------------- pictures
/** Equipotential segments: n levels strictly between the lowest and highest voltage → [{ v, a: [x, y], b: [x, y] }] in metres. */
export function isolines(res, n = 12, range = null) {
  const V = res.V, { nodes, tris } = res.mesh, lo = range ? range[0] : Math.min(...V), hi = range ? range[1] : Math.max(...V), out = [];
  if (!(hi - lo > 1e-12 * (Math.abs(hi) + Math.abs(lo) + 1e-300)) || n < 1) return out;
  for (let k = 1; k <= n; k++) {
    const lv = lo + (hi - lo) * k / (n + 1);
    for (let e = 0; e < tris.length / 3; e++) {
      const p = [tris[3 * e], tris[3 * e + 1], tris[3 * e + 2]], pts = [];
      for (let i = 0; i < 3; i++) {
        const a = p[i], b = p[(i + 1) % 3], va = V[a], vb = V[b];
        if ((va < lv) !== (vb < lv)) { const u = (lv - va) / (vb - va); pts.push([nodes[2 * a] + u * (nodes[2 * b] - nodes[2 * a]), nodes[2 * a + 1] + u * (nodes[2 * b + 1] - nodes[2 * a + 1])]); }
      }
      if (pts.length === 2) out.push({ v: lv, a: pts[0], b: pts[1] });
    }
  }
  return out;
}
/** Field arrows: at most one per square of side `spacing` (mm), none where |E| is under minE (V/mm) → [{ x, y (mm), ex, ey (unit), e (V/mm) }], the strongest of each square. */
export function arrows(res, spacing, minE = 0) {
  const { nodes, tris } = res.mesh, best = new Map(), s = Math.max(1e-6, spacing);
  for (let e = 0; e < tris.length / 3; e++) {
    const mag = res.E.mag[e] * MM;   // V/m → V/mm
    if (!(mag > 0) || mag < minE) continue;
    const a = tris[3 * e], b = tris[3 * e + 1], c = tris[3 * e + 2];
    const x = (nodes[2 * a] + nodes[2 * b] + nodes[2 * c]) / 3 / MM, y = (nodes[2 * a + 1] + nodes[2 * b + 1] + nodes[2 * c + 1]) / 3 / MM, key = Math.floor(x / s) + ',' + Math.floor(y / s), o = best.get(key);
    if (!o || mag > o.e) best.set(key, { x, y, ex: res.E.x[e] / res.E.mag[e], ey: res.E.y[e] / res.E.mag[e], e: mag });
  }
  return [...best.values()];
}

// ---------------------------------------------------------------------------------------------------- the ready cases
const circle = (cx, cy, r, n = 96) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(2 * Math.PI * i / n), cy + r * Math.sin(2 * Math.PI * i / n)]);
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const cond = (volts, extra = {}) => ({ ...defaultSpecs(1)[0], role: 'conductor', volts, ...extra });
const diel = (epsr) => ({ ...defaultSpecs(1)[0], role: 'insulator', epsr });
export const CASE_IDS = ['plates', 'plates-edge', 'coax', 'coax-axi', 'layers'];
export const CASE_PARAMS = {
  plates: [['w', 20, 'mm'], ['gap', 1, 'mm'], ['volts', 100, 'V']],
  'plates-edge': [['w', 20, 'mm'], ['gap', 2, 'mm'], ['volts', 100, 'V']],
  coax: [['a', 1, 'mm'], ['b', 5, 'mm'], ['epsr', 2.1, ''], ['volts', 100, 'V']],
  'coax-axi': [['a', 1, 'mm'], ['b', 5, 'mm'], ['len', 50, 'mm'], ['epsr', 2.1, ''], ['volts', 100, 'V']],
  layers: [['w', 20, 'mm'], ['d1', 1, 'mm'], ['d2', 1, 'mm'], ['e1', 2.1, ''], ['e2', 4.4, ''], ['volts', 100, 'V']],
};
/** A ready case: its loops (mm), specs, the model options and the formula values to compare with (SI: F per metre of depth, V/m, N per metre, J per metre). */
export function buildCase(id, params = {}) {
  const P = {}; for (const [k, d] of CASE_PARAMS[id] || []) P[k] = clamp(params[k], 1e-6, 1e9, d);
  const T = 2;   // plate thickness, mm
  if (id === 'plates' || id === 'plates-edge') {
    const { w, gap: g, volts } = P, ideal = id === 'plates';
    const loops = [rect(0, -T, w, 0), rect(0, g, w, g + T)], specs = [cond(0), cond(volts, { force: true })];
    if (ideal) { loops.push(rect(0, -T - g, w, g + T + g)); specs.push(diel(1)); }   // air above and below, so the whole model is a box with insulated sides
    const C = EPS0 * (w * MM) / (g * MM);
    return { id, loops, specs, opts: { outer: ideal ? 'insulated' : 'far', pad: ideal ? 0 : 1, axisym: false, ambient: 1, fine: 1, depth: 1000 }, params: P,
      formulas: [{ key: 'between', label: 'study.es.f.cap', value: C, unit: 'F/m', tol: ideal ? 0.01 : null }, { key: 'energy', label: 'study.es.f.energy', value: 0.5 * C * volts * volts, unit: 'J/m', tol: ideal ? 0.01 : null },
        { key: 'force', loop: 2, label: 'study.es.f.force', value: EPS0 * (w * MM) * volts * volts / (2 * (g * MM) ** 2), unit: 'N/m', tol: ideal ? 0.03 : null }] };
  }
  if (id === 'coax') {
    const { a, b, epsr, volts } = P, ln = Math.log(b / a), C = 2 * Math.PI * EPS0 * epsr / ln;
    return { id, loops: [circle(0, 0, b + 1), circle(0, 0, b), circle(0, 0, a)], specs: [cond(0), diel(epsr), cond(volts)], opts: { outer: 'ground', pad: 1, axisym: false, ambient: 1, fine: 2, depth: 1000 }, params: P,
      formulas: [{ key: 'self', loop: 3, label: 'study.es.f.cap_m', value: C, unit: 'F/m', tol: 0.01 }, { key: 'peak', label: 'study.es.f.peak', value: volts / (a * MM * ln), unit: 'V/m', tol: 0.03 }] };
  }
  if (id === 'coax-axi') {
    const { a, b, len, epsr, volts } = P, ln = Math.log(b / a), C = 2 * Math.PI * EPS0 * epsr * (len * MM) / ln;
    return { id, loops: [rect(b, 0, b + 1, len), rect(0, 0, a, len)], specs: [cond(0), cond(volts)], opts: { outer: 'insulated', pad: 0, axisym: true, ambient: epsr, fine: 1, depth: 1000 }, params: P,
      formulas: [{ key: 'between', label: 'study.es.f.cap_len', value: C, unit: 'F', tol: 0.01 }, { key: 'peak', label: 'study.es.f.peak', value: volts / (a * MM * ln), unit: 'V/m', tol: 0.03 }] };
  }
  const { w, d1, d2, e1, e2, volts } = P, C = EPS0 * (w * MM) / (d1 * MM / e1 + d2 * MM / e2);
  return { id: 'layers', loops: [rect(0, -T, w, 0), rect(0, d1 + d2, w, d1 + d2 + T), rect(0, 0, w, d1), rect(0, d1, w, d1 + d2)], specs: [cond(0), cond(volts), diel(e1), diel(e2)],
    opts: { outer: 'insulated', pad: 0, axisym: false, ambient: 1, fine: 1, depth: 1000 }, params: P, formulas: [{ key: 'between', label: 'study.es.f.cap', value: C, unit: 'F/m', tol: 0.01 }] };
}

/** What the study measured for a case's formula: the capacitance between the two, of a conductor (loop number), the energy, the force on a loop, the peak field. */
export function measured(sum, f) {
  if (f.key === 'between') return sum.between;
  if (f.key === 'self') { const i = sum.names.indexOf(f.loop); return i < 0 ? null : sum.C[i][i]; }
  if (f.key === 'energy') return sum.energy;
  if (f.key === 'force') { const b = sum.bodies.find((x) => x.loop === f.loop); return b ? b.force : null; }
  if (f.key === 'peak') return sum.peak.value;
  return null;
}

// ---------------------------------------------------------------------------------------------------- the file form
const ID_RE = /^[A-Za-z0-9:_.-]{1,80}$/;
const nums = (v, lim, k = 8) => Array.isArray(v) ? v.slice(0, k).map((x) => clamp(x, -lim, lim, 0)) : [];
/** The saved result: only numbers (the picture is drawn again on a run). */
function cleanResult(r) {
  if (!r || typeof r !== 'object') return null;
  const Cm = Array.isArray(r.C) ? r.C.slice(0, 8).map((row) => nums(row, 1e30)) : [];
  if (!Cm.length || Cm.some((row) => row.length !== Cm.length)) return null;
  const pk = r.peak && typeof r.peak === 'object' ? r.peak : {};
  return { C: Cm, names: nums(r.names, 1e6).map((v) => Math.round(v)), between: r.between === null ? null : clamp(r.between, -1e30, 1e30, 0), energy: clamp(r.energy, 0, 1e30, 0),
    peak: { value: clamp(pk.value, 0, 1e30, 0), at: nums(pk.at, 1e9, 2), loop: Math.round(clamp(pk.loop, 0, 1e6, 0)), where: pk.where === 'surface' ? 'surface' : 'bulk', ...(pk.angle === undefined ? {} : { angle: clamp(pk.angle, -360, 360, 0) }) },
    elementPeak: clamp(r.elementPeak, 0, 1e30, 0), peak2: r.peak2 === null || r.peak2 === undefined ? null : clamp(r.peak2, 0, 1e30, 0),
    breakdown: (Array.isArray(r.breakdown) ? r.breakdown : []).slice(0, 50).map((b) => ({ region: Math.round(clamp(b && b.region, 0, 1e6, 0)), loop: Math.round(clamp(b && b.loop, 0, 1e6, 0)), emax: clamp(b && b.emax, 0, 1e30, 0), limit: clamp(b && b.limit, 0, 1e30, 0), ratio: clamp(b && b.ratio, 0, 1e30, 0) })),
    bodies: (Array.isArray(r.bodies) ? r.bodies : []).slice(0, 50).map((b) => ({ id: String((b && b.id) || '').slice(0, 20), loop: Math.round(clamp(b && b.loop, 0, 1e6, 0)), fx: clamp(b && b.fx, -1e30, 1e30, 0), fy: clamp(b && b.fy, -1e30, 1e30, 0), force: clamp(b && b.force, 0, 1e30, 0), thin: !!(b && b.thin) })),
    volts: nums(r.volts, 1e12), floating: (Array.isArray(r.floating) ? r.floating : []).slice(0, 8).map((f) => ({ loop: Math.round(clamp(f && f.loop, 0, 1e6, 0)), volts: clamp(f && f.volts, -1e12, 1e12, 0) })),
    vmin: clamp(r.vmin, -1e12, 1e12, 0), vmax: clamp(r.vmax, -1e12, 1e12, 0), tris: Math.round(clamp(r.tris, 0, 1e9, 0)), depthMm: clamp(r.depthMm, 0.001, LIMITS.depth, 100), axisym: !!r.axisym,
    ...(r.cycle && typeof r.cycle === 'object' ? { cycle: { angle: clamp(r.cycle.angle, -360, 360, 0), vlim: nums(r.cycle.vlim, 1e12, 2), elim: clamp(r.cycle.elim, 0, 1e30, 0) } } : {}) };
}
export function readEstatic(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(t('study.es.file_bad'));
  const specs = {};
  for (const [k, v] of Object.entries(raw.specs || {}).slice(0, 200)) if (ID_RE.test(k)) specs[k] = cleanSpec(v);
  const kase = raw.kase && typeof raw.kase === 'object' && CASE_IDS.includes(raw.kase.id) ? { id: raw.kase.id, params: Object.fromEntries(CASE_PARAMS[raw.kase.id].map(([k, d]) => [k, clamp(raw.kase.params && raw.kase.params[k], 1e-6, 1e9, d)])) } : null;
  const sh = raw.show && typeof raw.show === 'object' ? raw.show : {};
  return {
    v: 1, kase, sketches: (Array.isArray(raw.sketches) ? raw.sketches : []).filter((x) => typeof x === 'string' && /^f\d{1,16}$/.test(x)).slice(0, 50), specs,
    depth: clamp(raw.depth, 0.001, LIMITS.depth, 100), pad: clamp(raw.pad, 0, 6, 1), fine: [0.5, 1, 2].includes(Number(raw.fine)) ? Number(raw.fine) : 1, outer: OUTERS.includes(raw.outer) ? raw.outer : 'ground', axisym: !!raw.axisym, ambient: clamp(raw.ambient, 1e-3, LIMITS.epsr, 1),
    show: { color: ['volts', 'field', 'none'].includes(sh.color) ? sh.color : 'volts', lines: sh.lines !== false, arrows: sh.arrows !== false, spacing: clamp(sh.spacing, 0.01, 1e6, 5), minE: clamp(sh.minE, 0, 1e12, 0), levels: Math.round(clamp(sh.levels, 2, 40, 12)) },
    result: cleanResult(raw.result),
  };
}
registerStudyReader('estatic', (raw) => readEstatic(raw));   // part.studies.estatic
