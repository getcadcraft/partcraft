/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: STEP record names; no words a person reads. */
/**
 * step-names.js — MW.922: a body's own name through STEP (DOM-free), whole, however long it is. Out: the solid of a renamed body
 * carries its name (MANIFOLD_SOLID_BREP). In: a solid's own name (not just the product's) names the body built from it.
 * A solid and a body are matched by where they are: the solid's corner points lie on that body's mesh.
 */
import { bodyLabel, setBodyName } from './bodies.js';

const RECORD = /#(\d+)\s*=\s*((?:'(?:[^']|'')*'|[^';])*);/g;
const SOLID = /^(MANIFOLD_SOLID_BREP|BREP_WITH_VOIDS)\s*\(\s*'((?:[^']|'')*)'/;

/** Text → the inside of a STEP string: quotes and backslashes doubled, anything beyond plain ASCII as \X2\hhhh\X0\. */
export const stepString = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "''").replace(/[^\x20-\x7e]+/g, (run) => '\\X2\\' + [...Array(run.length).keys()].map((i) => run.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')).join('') + '\\X0\\');
export const fromStepString = (s) => String(s).replace(/''/g, "'").replace(/\\X2\\((?:[0-9A-Fa-f]{4})+)\\X0\\|\\X\\([0-9A-Fa-f]{2})|\\\\/g,
  (m, two, one) => (two ? two.match(/.{4}/g).map((h) => String.fromCharCode(parseInt(h, 16))).join('') : one ? String.fromCharCode(parseInt(one, 16)) : '\\'));

/** Millimeters in the file's length unit (MW.1740: our own files are written in the part's unit); 1 when its context names none. */
function fileUnitMm(recs) {
  const PREFIX = { $: 1000, '.DECI.': 100, '.CENTI.': 10, '.MILLI.': 1, '.MICRO.': 0.001 };
  const size = (id, depth = 0) => {
    const body = recs.get(id) || '';
    const si = /\bSI_UNIT\s*\(\s*(\$|\.[A-Z]+\.)\s*,\s*\.METRE\.\s*\)/.exec(body);
    if (si) return PREFIX[si[1]] || 1;
    const cb = /\bCONVERSION_BASED_UNIT\s*\(\s*'(?:[^']|'')*'\s*,\s*#(\d+)/.exec(body);
    const of = cb && /\(\s*(?:LENGTH_MEASURE\s*\(\s*)?([-+0-9.Ee]+)\s*\)?\s*,\s*#(\d+)/.exec(recs.get(cb[1]) || '');
    return of && depth < 4 ? Number(of[1]) * size(of[2], depth + 1) : 1;
  };
  for (const body of recs.values()) {
    const list = /\bGLOBAL_UNIT_ASSIGNED_CONTEXT\s*\(\s*\(([^)]*)\)/.exec(body);
    for (const m of (list?.[1] || '').matchAll(/#(\d+)/g)) if (/\bLENGTH_UNIT\b/.test(recs.get(m[1]) || '')) return size(m[1]);
  }
  return 1;
}

/** The solids of a STEP text: [{ id, name, points }] (up to 24 corner points each, in the file's own axes, millimeters). */
export function stepSolids(text) {
  const recs = new Map();
  for (const m of String(text).matchAll(RECORD)) recs.set(m[1], m[2].trim());
  const out = [], mm = fileUnitMm(recs);
  for (const [id, body] of recs) {
    const m = SOLID.exec(body);
    if (!m) continue;
    const corners = [], seen = new Set([id]), stack = [id];
    while (stack.length) {
      const at = stack.pop(), r = recs.get(at);
      if (!r) continue;
      const v = /^VERTEX_POINT\s*\(\s*'(?:[^']|'')*'\s*,\s*#(\d+)/.exec(r);
      if (v) { const p = /\(\s*([-+0-9.Ee]+)\s*,\s*([-+0-9.Ee]+)\s*,\s*([-+0-9.Ee]+)\s*\)/.exec(recs.get(v[1]) || ''); if (p) corners.push([p[1] * mm, p[2] * mm, p[3] * mm]); continue; }
      for (const k of r.replace(/'(?:[^']|'')*'/g, "''").matchAll(/#(\d+)/g)) if (!seen.has(k[1])) { seen.add(k[1]); stack.push(k[1]); }
    }
    const step = Math.max(1, Math.floor(corners.length / 24));
    out.push({ id, name: fromStepString(m[2]), points: corners.filter((_, i) => i % step === 0).slice(0, 24) });
  }
  return out;
}

/** body id → the mesh points of that body (model axes). */
function bodyPoints(regen) {
  const m = regen?.mesh, fb = regen?.faceBody, out = new Map();
  if (!m?.triFace || !fb?.length) return out;
  const seen = new Map();
  for (let t = 0; t < m.triFace.length; t++) {
    const id = fb[m.triFace[t]];
    if (!id) continue;
    let set = seen.get(id);
    if (!set) { seen.set(id, set = new Set()); out.set(id, []); }
    for (let k = 0; k < 3; k++) { const v = m.indices[t * 3 + k]; if (!set.has(v)) { set.add(v); out.get(id).push([m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]]); } }
  }
  return out;
}

/** The body a solid's points (model axes) lie on → { id, off } (mean distance, mm) or null. */
function bodyOf(points, bodies) {
  let best = null;
  for (const [id, pts] of bodies) {
    let sum = 0;
    for (const p of points) { let d = Infinity; for (const q of pts) { const x = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (x < d) d = x; } sum += Math.sqrt(d); }
    const off = sum / points.length;
    if (!best || off < best.off) best = { id, off };
  }
  return best;
}

/** STEP text written from this build (Z up, as every exporter here writes it) → the same text with renamed bodies' names on their solids. */
export function nameStepSolids(text, part, regen) {
  const own = (id) => part.bodyInfo?.[id]?.name;
  const ids = (regen?.bodies || []).map((b) => b.id).filter(Boolean);
  const whole = part.bodyInfo?.f0?.name;   // a part with no list of bodies
  if (!ids.some(own) && !whole) return text;
  const solids = stepSolids(text), bodies = bodyPoints(regen), names = new Map();
  for (const s of solids) {
    let id = ids.length === 1 ? ids[0] : null;
    if (!id && ids.length && s.points.length) id = bodyOf(s.points.map((p) => [p[0], p[2], -p[1]]), bodies)?.id;
    const name = id ? own(id) : ids.length ? null : whole;
    if (name) names.set(s.id, name);
  }
  if (!names.size) return text;
  return String(text).replace(RECORD, (rec, id, body) => (names.has(id) ? rec.replace(body, () => body.trim().replace(SOLID, (m, type) => type + "('" + stepString(names.get(id)) + "'")) : rec));
}

/** The names a solid may carry that are the product's and not its own: each product's id and name. MW.1549: in a file of one part's
 *  bodies as products, only the part's own product (the first one written) — the others are the bodies' names. */
function productNames(text) {
  const all = [...String(text).matchAll(/=\s*PRODUCT\s*\(\s*'((?:[^']|'')*)'\s*,\s*'((?:[^']|'')*)'/g)];
  const own = String(text).slice(0, 4000).includes("'PartCraft bodies as products'") ? all.slice(0, 1) : all;
  return new Set(own.flatMap((m) => [fromStepString(m[1]), fromStepString(m[2])]));
}

/** MW.922: the built-in reader's solids (step/read.js) keeping only names that are their own (not the product's) → the same answer
 *  for meshimport.js stepStyles, or null when no solid has an own name. */
export function ownNamed(read, text) {
  const products = productNames(text);
  const own = (n) => (n && !/^(none|unknown)$/i.test(n) && !products.has(n) ? n : '');
  return (read?.solids || []).some((s) => own(s.name)) ? { ...read, solids: read.solids.map((s) => ({ ...s, name: own(s.name) })) } : null;
}

/** After a STEP import is built: give each body the own name of the solid it came from. → the names given. */
export function applyStepNames(part, regen, text, { zUp = true } = {}) {
  const products = productNames(text);
  const solids = stepSolids(text).filter((s) => s.name && !/^(none|unknown)$/i.test(s.name) && !products.has(s.name) && s.points.length);
  if (!solids.length) return [];
  const bodies = bodyPoints(regen), given = [];
  for (const s of solids) {
    const hit = bodyOf(zUp ? s.points.map((p) => [p[0], p[2], -p[1]]) : s.points, bodies);
    if (!hit || hit.off > 0.05 || part.bodyInfo?.[hit.id]?.name) continue;
    setBodyName(part, hit.id, s.name);
    given.push(bodyLabel(part, hit.id));
  }
  return given;
}
