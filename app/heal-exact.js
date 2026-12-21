/* SPDX-License-Identifier: Apache-2.0 */
/**
 * heal-exact.js — 0.16 MW.1187: Heal on the exact faces and curves of an opened STEP file (lane 2). Our own routine
 * (nurbs/heal.js); it is in the app, not in the Exact Solids add-on, so it is the same with the add-on on or off.
 * The reader: nurbs/step.js (the file's faces as exact surfaces with their trims), not step/read.js (the mesh kernel's reader, which tessellates):
 * Heal needs the surfaces and the file's own edges, and the mesh reader hands over neither. The two stay as they are.
 *
 *   healStepFaces(text, { join, sliver }) → { ok, closed, positions, indices, report, freeEdges, lines } | { ok: false, code, why }
 *     positions are in mm (the nurbs reader's unit); `scale` (file unit → mm) is the caller's.
 *   healStepCurves(text, { join }) → { ok, loops, open, report, lines, doc } | { ok: false, code }
 *   healLines(report) → [{ key, vars }]   the report as word keys (no text here)
 *   freeEdgesBox(freeEdges, { el, t }) → an SVG with the free edges drawn in red
 */
const MAX_FACES = 20000;

export async function readLoose(text) {
  const N = await import('./nurbs/index.js');
  const doc = N.step.readStep(text);
  const inSolid = new Set((doc.solids || []).flatMap((s) => s.faces));
  const faces = doc.items.filter((i) => i.kind === 'surface' && !inSolid.has(i.id));
  const curves = doc.items.filter((i) => i.kind === 'curve');
  return { N, doc, faces, curves, solids: (doc.solids || []).length };
}

/** Do the file's exact faces make something Heal can act on: loose faces (no solid) or curves. */
export async function healable(text) {
  try { const r = await readLoose(text); return { faces: r.faces.length, curves: r.curves.length, solids: r.solids }; } catch { return null; }
}

export async function healStepFaces(text, { join = null, sliver = 0, engine = 'own' } = {}) {
  let r;
  try { r = await readLoose(text); } catch (e) { return { ok: false, code: 'read', why: e && e.code ? e.code : String(e && e.message || e) }; }
  if (!r.faces.length || r.faces.length > MAX_FACES || r.solids) return { ok: false, code: 'none' };
  const items = r.faces.map((i) => ({ surface: i.surface, trim: i.trim || null }));
  let res;
  try { const HEN = await import('./heal-engines.js'); res = await (HEN.healerById(engine) || HEN.healerById('own')).heal(items, { join, sliver, flip: true, closeLoops: true }); } catch (e) { return { ok: false, code: 'read', why: e && e.code ? e.code : String(e && e.message || e) }; }
  if (!res.ok) return { ok: false, code: res.code, report: res.report };
  const report = res.report;
  if (!res.closed) return { ok: true, closed: false, report, freeEdges: report.freeEdges || [], lines: healLines(report) };
  const j = Math.max(report.joinDist, 1e-9), tol = Math.max(0.05, 4 * j);
  let sw;
  try { sw = r.N.solid.sew(res.items, { tol, weld: j, gap: j }); } catch (e) { return { ok: false, code: 'invalid' }; }
  if (!sw.closed) return { ok: false, code: 'invalid', report };
  return { ok: true, closed: true, positions: Float64Array.from(sw.positions), indices: Uint32Array.from(sw.tris), report, freeEdges: [], lines: healLines(report), method: res.method };
}

export async function healStepCurves(text, { join = null } = {}) {
  let r;
  try { r = await readLoose(text); } catch (e) { return { ok: false, code: 'read', why: e && e.code ? e.code : String(e && e.message || e) }; }
  if (!r.curves.length) return { ok: false, code: 'none' };
  const N = r.N, pts = r.curves.map((c) => { const [a, b] = N.curve.domain(c.curve), n = 24, out = []; for (let i = 0; i <= n; i++) out.push(N.curve.point(c.curve, a + (b - a) * i / n)); return out; });
  let size = 1e-9; for (const p of pts) for (const q of p) for (let k = 0; k < 3; k++) size = Math.max(size, Math.abs(q[k]));
  const limit = size * 0.01 * 2, jd = join === null ? Math.min(0.05, limit) : join;
  if (jd > limit) return { ok: false, code: 'join', limit };
  const w = N.heal.healWires(pts, { join: jd });
  const report = { ...w.report, joinDist: jd, loops: w.loops.length, open: w.open.length };
  // the outline as one closed curve of our own: usable as a profile, or kept with the file's curves
  const made = w.loops.map((l) => N.curve.polyline([...l.points, l.points[0]]));
  // the doc for the Surfaces workspace: each closed outline as one closed curve, each chain that stays open as it is
  let out = N.doc.newDoc();
  made.forEach((c, i) => { out = N.doc.add(out, 'curve', c, { name: 'Outline ' + (i + 1) }).doc; });   // i18n-ignore: a name saved in the document (data)
  w.open.forEach((o, i) => { out = N.doc.add(out, 'curve', N.curve.polyline(o.points), { name: 'Open ' + (i + 1) }).doc; });   // i18n-ignore: a name saved in the document (data)
  return { ok: true, loops: w.loops.length, open: w.open, report, lines: wireLines(report, w.open), curves: made, doc: out, N };
}

const fx = (x) => Number(Number(x).toPrecision(4));
export function healLines(r) {
  const out = [], add = (key, n, more = {}) => { if (n) out.push({ key, vars: { n, ...more } }); };
  add('app.heal.exact.line.sewn', r.sewn);
  add('app.heal.exact.line.faces_turned', r.facesTurned);
  add('app.heal.exact.line.shells_turned', r.shellsTurned);
  add('app.heal.exact.line.loops_closed', r.loopsClosed);
  add('app.heal.exact.line.loops_turned', r.loopsTurned);
  add('app.heal.exact.line.small', r.smallEdges);
  add('app.heal.exact.line.dropped', r.facesDropped);
  if (!out.length && !r.shellsClosed && !r.freeAfter && !r.why) out.push({ key: 'app.heal.exact.line.nothing', vars: {} });
  if (r.shellsClosed) out.push({ key: 'app.heal.exact.line.closed', vars: { vol: fx(r.volumeAfter) } });
  else if (r.freeAfter) out.push({ key: 'app.heal.exact.line.open', vars: { n: r.freeAfter, dist: fx(r.joinDist) } });
  if (Number.isFinite(r.joinDist) && r.joinDist > 0) out.push({ key: 'app.heal.exact.line.dist', vars: { dist: fx(r.joinDist) } });
  if (r.method) out.push({ key: 'app.heal.exact.line.method_' + r.method, vars: {} });
  return out;
}
export function wireLines(r, open) {
  const out = [{ key: 'app.heal.exact.line.joined', vars: { n: r.joined, r: r.reversed } }];
  if (r.closed) out.push({ key: 'app.heal.exact.line.outline', vars: { n: r.closed } });
  for (const g of open.slice(0, 6)) out.push({ key: 'app.heal.exact.line.gap', vars: { dist: fx(g.dist), a: g.a.map(fx).join(', '), b: g.b.map(fx).join(', ') } });
  out.push({ key: 'app.heal.exact.line.dist', vars: { dist: fx(r.joinDist) } });
  return out;
}

/** The free edges drawn in red over the two widest axes of their box. */
export function freeEdgesBox(edges, { el, t }) {
  if (!edges.length) return null;
  const NS = 'http://www.w3.org/2000/svg', W = 220, H = 160, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const e of edges) for (const p of [e.a, e.b]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  const span = [0, 1, 2].map((k) => hi[k] - lo[k]), order = [0, 1, 2].sort((a, b) => span[b] - span[a]), ax = order[0], ay = order[1];
  const sc = Math.min((W - 16) / (span[ax] || 1), (H - 16) / (span[ay] || 1));
  const X = (v) => 8 + (v - lo[ax]) * sc, Y = (v) => H - 8 - (v - lo[ay]) * sc;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', String(W)); svg.setAttribute('height', String(H));
  svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', t('app.heal.exact.free'));
  svg.dataset.healFree = String(edges.length);
  const p = document.createElementNS(NS, 'path'); let d = '';
  for (const e of edges) d += `M${X(e.a[ax])} ${Y(e.a[ay])}L${X(e.b[ax])} ${Y(e.b[ay])}`;
  p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', '#ff3a1f'); p.setAttribute('stroke-width', '2.5');
  svg.append(p);
  return el('div', { dataset: { healFreeBox: String(edges.length) } }, el('h3', { className: 'pc-h' }, t('app.heal.exact.free')), svg);
}
