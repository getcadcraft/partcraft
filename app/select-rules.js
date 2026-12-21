/* SPDX-License-Identifier: Apache-2.0 */
/**
 * select-rules.js: pick faces and edges of a body by rule ("top", "vertical", "of top and not round"), 0.14 MW.309. DOM-free.
 *
 * The body is what both kernels write into a rebuild: { faces: [{ name, type: plane|cylinder|cone|sphere|torus|other, n (planes, outward),
 * axis { o, d } (cylinders, cones), r, area, at }], edges: [{ faces: [A, B], a, b, len, type: line|circle|curve, circ { c, n, r }, at }] }.
 * selectFaces / selectEdges give the SAME references the script reader makes from `face <name>` and `edge <A> <B> [at x, y, z]`, so every
 * feature takes them unchanged. A rule is read again at every rebuild, so it keeps finding the right faces when the part changes.
 *
 * Face rules:  top | bottom | sides [along x|y|z] · facing <+-x|y|z> · flat · round · largest · smallest · at z = n (x, y too) · area > n | area < n
 *              · beside <face rule> (the faces that share an edge with a face the rule picks, those faces left out)
 * Edge rules:  sharp [> n | < n] (the faces meet at a turn of over n degrees, default 30; flat-to-flat edges, and any edge when the body carries its mesh) | tangent (the faces run on smoothly: a turn of 1 degree, 5 against a curved face)
 *              · vertical | horizontal · parallel x|y|z · round [radius = n | < n | > n] · straight · length > n | < n · of <face rule>
 *              · outer | inner (the outside loop of a face, or its holes) · convex | concave (between two flat faces)
 * Joining:     and, or, not, ( ). "and" binds tighter than "or"; "of" and "beside" take the one face rule right after it (a word, "not" + a word, or a bracket).
 * Tolerances (fixed, written in the help): angle 0.5 degrees; length and position 1e-6 of the part's size.
 *   The part's up axis is y (the view's up; the Top plane looks down it), unless a rule says `along x|y|z`.
 *   top / bottom: the up-facing flat faces at the highest (lowest) level; sides: flat faces square to the up axis and cylinders along it.
 */
import { t } from './i18n.js';
import { turnAngles, isSmooth } from './select-chain.js';   // 0.15 ORS4.34

export const RULE_TOL = Object.freeze({ angleDeg: 0.5, lengthShare: 1e-6 });
const ANG = RULE_TOL.angleDeg * Math.PI / 180;
const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

export class RuleError extends Error {}
const fail = (key, p) => { throw new RuleError(t(key, p)); };

const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const norm = (v) => { const l = Math.hypot(...v); return l > 0 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
const angleBetween = (u, v) => Math.atan2(Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]), dot(u, v));

// ------------------------------------------------------------------ reading

function lex(text) {
  const out = [], re = /\s*(?:([A-Za-z_][A-Za-z0-9_]*)|([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)|([=<>()+-]))/gy;
  let m, pos = 0;
  const s = String(text);
  while (pos < s.length) {
    re.lastIndex = pos;
    m = re.exec(s);
    if (!m) { if (!s.slice(pos).trim()) break; fail('rule.err.char', { near: s.slice(pos, pos + 12).trim() }); }
    pos = re.lastIndex;
    if (m[1] !== undefined) out.push({ w: m[1].toLowerCase() });
    else if (m[2] !== undefined) out.push({ n: Number(m[2]) });
    else out.push({ p: m[3] });
  }
  return out;
}

const FACE_WORDS = new Set(['top', 'bottom', 'sides', 'facing', 'flat', 'round', 'largest', 'smallest', 'at', 'area', 'beside']);
const EDGE_WORDS = new Set(['vertical', 'horizontal', 'parallel', 'round', 'straight', 'length', 'of', 'outer', 'inner', 'convex', 'concave', 'sharp', 'tangent']);

/** Text → a tree. kind: 'faces' | 'edges'. Throws RuleError with words a person can act on. */
export function parseRule(text, kind) {
  const tk = lex(text);
  if (!tk.length) fail('rule.err.empty');
  let i = 0;
  const near = () => (tk[i] ? (tk[i].w ?? tk[i].n ?? tk[i].p) : '');
  const word = (w) => tk[i] && tk[i].w === w;
  const punct = (p) => tk[i] && tk[i].p === p;
  const expect = (what) => fail('rule.err.expected', { what, near: near() || t('rule.err.the_end') });
  function number() {
    let sign = 1;
    if (punct('-')) { sign = -1; i++; } else if (punct('+')) i++;
    if (!tk[i] || tk[i].n === undefined) expect(t('rule.err.a_number'));
    return sign * tk[i++].n;
  }
  function compare(what) {
    const op = tk[i] && tk[i].p;
    if (op !== '<' && op !== '>' && op !== '=') expect(t('rule.err.a_compare', { what }));
    i++;
    return { op, v: number() };
  }
  function axisWord() {
    const a = tk[i] && tk[i].w;
    if (!AXES[a]) expect(t('rule.err.an_axis'));
    i++;
    return a;
  }
  const along = () => { if (word('along')) { i++; return axisWord(); } return null; };
  function atom(k) {
    const w = tk[i] && tk[i].w;
    if (!w) expect(t(k === 'faces' ? 'rule.err.a_face_rule' : 'rule.err.an_edge_rule'));
    if (!(k === 'faces' ? FACE_WORDS : EDGE_WORDS).has(w)) fail('rule.err.unknown_word', { word: w, kind: t(k === 'faces' ? 'rule.kind.faces' : 'rule.kind.edges') });
    i++;
    if (k === 'faces') {
      if (w === 'top' || w === 'bottom' || w === 'sides') return { k: w, along: along() };
      if (w === 'facing') {
        let sign = 1;
        if (punct('-')) { sign = -1; i++; } else if (punct('+')) i++;
        return { k: 'facing', axis: axisWord(), sign };
      }
      if (w === 'beside') return { k: 'beside', face: unary('faces') };   // MW.1032
      if (w === 'at') { const axis = axisWord(); const c = compare('='); if (c.op !== '=') fail('rule.err.at_equals'); return { k: 'at', axis, v: c.v }; }
      if (w === 'area') { const c = compare('area'); if (c.op === '=') fail('rule.err.area_cmp'); return { k: 'area', ...c }; }
      return { k: w };   // flat round largest smallest
    }
    if (w === 'parallel') return { k: 'parallel', axis: axisWord() };
    if (w === 'length') { const c = compare('length'); if (c.op === '=') fail('rule.err.length_cmp'); return { k: 'length', ...c }; }
    if (w === 'round') { if (word('radius')) { i++; return { k: 'round', ...compare('radius') }; } return { k: 'round' }; }
    if (w === 'sharp') {   // 0.15 ORS4.34: sharp [> n | < n]: the faces meet at a turn of more (less) than n degrees; alone: more than 30
      if (punct('=')) fail('rule.err.sharp_cmp');
      if (!(punct('<') || punct('>'))) return { k: 'sharp', op: '>', v: 30 };
      const c = compare('sharp'); if (c.op === '=') fail('rule.err.sharp_cmp'); return { k: 'sharp', ...c };
    }
    if (w === 'of') return { k: 'of', face: unary('faces') };
    return { k: w };
  }
  function primary(k) {
    if (punct('(')) { i++; const e = or(k); if (!punct(')')) expect(')'); i++; return e; }
    return atom(k);
  }
  function unary(k) { if (word('not')) { i++; return { k: 'not', e: unary(k) }; } return primary(k); }
  function and(k) { let e = unary(k); while (word('and')) { i++; e = { k: 'and', a: e, b: unary(k) }; } return e; }
  function or(k) { let e = and(k); while (word('or')) { i++; e = { k: 'or', a: e, b: and(k) }; } return e; }
  const tree = or(kind);
  if (i < tk.length) fail('rule.err.extra', { near: near() });
  return tree;
}

// ------------------------------------------------------------------ evaluating

const sizeOf = (body) => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const put = (p) => { if (p) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } };
  for (const e of body.edges || []) { put(e.a); put(e.b); if (e.circ) for (let k = 0; k < 3; k++) { const o = e.circ.c.slice(); o[k] -= e.circ.r; put(o); o[k] += 2 * e.circ.r; put(o); } }
  for (const f of body.faces || []) put(f.at);
  const s = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  return Number.isFinite(s) && s > 0 ? s : 1;
};

const isFlat = (f) => f.type === 'plane' && Array.isArray(f.n);
const isRound = (f) => f.type === 'cylinder' || f.type === 'cone';
const edgeDir = (e) => (e.type === 'line' && e.a && e.b ? norm(sub(e.b, e.a)) : null);
const edgeLen = (e) => (Number.isFinite(e.len) ? e.len : e.a && e.b ? Math.hypot(...sub(e.b, e.a)) : 0);
/** |angle| of an undirected line to an axis */
const lineToAxis = (d, ax) => Math.asin(Math.min(1, Math.abs(dot(d, ax))));

function faceFn(node, ctx) {
  const { faces, up, tolL } = ctx;
  const upOf = (ax) => AXES[ax || up];
  switch (node.k) {
    case 'top': case 'bottom': {
      const u = upOf(node.along), s = node.k === 'top' ? 1 : -1;
      const c = faces.map((f, i) => (isFlat(f) && angleBetween(f.n, u.map((v) => v * s)) <= ANG ? i : -1)).filter((i) => i >= 0);
      if (!c.length) return () => false;
      const lvl = (i) => s * dot(faces[c[i]].at || faces[c[i]].o, u);
      let best = -Infinity;
      for (let i = 0; i < c.length; i++) best = Math.max(best, lvl(i));
      const keep = new Set(c.filter((_, i) => lvl(i) >= best - tolL));
      return (f, i) => keep.has(i);
    }
    case 'sides': {
      const u = upOf(node.along);
      return (f) => (isFlat(f) && Math.abs(Math.PI / 2 - angleBetween(f.n, u)) <= ANG) || (f.type === 'cylinder' && f.axis && lineToAxis(norm(f.axis.d), u) >= Math.PI / 2 - ANG);
    }
    case 'facing': { const d = AXES[node.axis].map((v) => v * node.sign); return (f) => isFlat(f) && angleBetween(f.n, d) <= ANG; }
    case 'flat': return (f) => isFlat(f);
    case 'round': return (f) => isRound(f);
    case 'largest': case 'smallest': {
      const best = faces.reduce((m, f) => (node.k === 'largest' ? Math.max(m, f.area || 0) : Math.min(m, f.area ?? Infinity)), node.k === 'largest' ? -Infinity : Infinity);
      const tol = Math.abs(best) * 1e-9 + tolL * tolL;
      return (f) => Math.abs((f.area || 0) - best) <= tol;
    }
    case 'at': {
      const ax = AXES[node.axis], k = { x: 0, y: 1, z: 2 }[node.axis];
      return (f) => (isFlat(f) ? angleBetween(f.n, ax) <= ANG || angleBetween(f.n, ax.map((v) => -v)) <= ANG : false) && Math.abs((f.o || f.at)[k] - node.v) <= tolL;
    }
    case 'beside': {   // MW.1032: faces that share an edge with a picked face, the picked ones left out
      const picked = new Set([...faceIndices(node.face, ctx)].map((i) => faces[i].name));
      const near = new Set();
      for (const e of ctx.body.edges) { const [a, b] = e.faces || []; if (picked.has(a) && !picked.has(b)) near.add(b); if (picked.has(b) && !picked.has(a)) near.add(a); }
      return (f) => near.has(f.name);
    }
    case 'area': return (f) => (node.op === '<' ? (f.area || 0) < node.v : (f.area || 0) > node.v);
    default: throw new RuleError(t('rule.err.unknown_word', { word: node.k, kind: t('rule.kind.faces') }));
  }
}

/** Each face's edges grouped into loops: → Map(faceName → Set(edge index that lies on an inner loop of that face)). */
function innerEdges(body, tolL) {
  const q = Math.max(tolL, 1e-9), key = (p) => p.map((v) => Math.round(v / q)).join(',');
  const byFace = new Map();
  body.edges.forEach((e, i) => { for (const n of new Set(e.faces)) { if (!byFace.has(n)) byFace.set(n, []); byFace.get(n).push(i); } });
  const inner = new Set();
  for (const [, list] of byFace) {
    const par = list.map((_, k) => k), find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    const at = new Map();
    list.forEach((ei, k) => { const e = body.edges[ei]; for (const p of [e.a, e.b]) { if (!p) continue; const kk = key(p); if (at.has(kk)) par[find(k)] = find(at.get(kk)); else at.set(kk, k); } });
    const loops = new Map();
    list.forEach((ei, k) => { const r = find(k); if (!loops.has(r)) loops.set(r, { edges: [], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }); const L = loops.get(r); L.edges.push(ei); const e = body.edges[ei];
      const pts = [e.a, e.b, e.at].filter(Boolean); if (e.circ) for (let a = 0; a < 3; a++) { const o = e.circ.c.slice(); o[a] -= e.circ.r; pts.push(o.slice()); o[a] += 2 * e.circ.r; pts.push(o); }
      for (const p of pts) for (let a = 0; a < 3; a++) { if (p[a] < L.lo[a]) L.lo[a] = p[a]; if (p[a] > L.hi[a]) L.hi[a] = p[a]; } });
    const ext = [...loops.values()].map((L) => Math.hypot(L.hi[0] - L.lo[0], L.hi[1] - L.lo[1], L.hi[2] - L.lo[2]));
    const big = Math.max(...ext);
    [...loops.values()].forEach((L, k) => { if (ext[k] < big * 0.999 - tolL) for (const ei of L.edges) inner.add(ei); });
  }
  return inner;
}

function edgeFn(node, ctx, sets) {
  const { body, up, tolL } = ctx;
  const upv = AXES[up];
  switch (node.k) {
    case 'vertical': return (e) => { const d = edgeDir(e); return !!d && lineToAxis(d, upv) >= Math.PI / 2 - ANG; };
    case 'horizontal': return (e) => { const d = edgeDir(e); return !!d && lineToAxis(d, upv) <= ANG; };
    case 'parallel': return (e) => { const d = edgeDir(e); return !!d && lineToAxis(d, AXES[node.axis]) >= Math.PI / 2 - ANG; };
    case 'straight': return (e) => e.type === 'line';
    case 'round': return (e) => {
      if (e.type !== 'circle') return false;
      if (!node.op) return true;
      if (!e.circ) fail('rule.err.no_radius');
      const r = e.circ.r;
      return node.op === '=' ? Math.abs(r - node.v) <= tolL : node.op === '<' ? r < node.v : r > node.v;
    };
    case 'length': return (e) => (node.op === '<' ? edgeLen(e) < node.v : edgeLen(e) > node.v);
    case 'of': { const names = sets.faceNames(node.face); return (e) => e.faces.some((n) => names.has(n)); }
    case 'sharp': { const turns = sets.turns(); return (e, i) => turns[i] !== null && turns[i] !== undefined && (node.op === '<' ? turns[i] < node.v : turns[i] > node.v); }   // 0.15 ORS4.34: an edge whose turn is not known never matches
    case 'tangent': { const turns = sets.turns(); return (e, i) => isSmooth(turns, i); }   // 0.15 ORS4.34: the two faces run on smoothly
    case 'inner': return (e, i) => sets.inner().has(i);
    case 'outer': return (e, i) => !sets.inner().has(i);
    case 'convex': case 'concave': {
      const byName = new Map(body.faces.map((f) => [f.name, f]));
      return (e) => {
        const A = byName.get(e.faces[0]), B = byName.get(e.faces[1]);
        if (!A || !B || !isFlat(A) || !isFlat(B)) fail('rule.err.no_convex');
        const p = e.at || e.a;
        // each face's middle point lies behind the other face's plane on a convex edge, in front of it on a concave one; a middle point
        // that sits in the other's plane (an L-shaped face) says nothing, so the other face is asked
        const s1 = dot(sub(B.at || B.o, p), A.n), s2 = dot(sub(A.at || A.o, p), B.n);
        const side = Math.abs(s1) >= Math.abs(s2) ? s1 : s2;
        if (Math.abs(side) <= tolL) return false;   // coplanar: neither
        return node.k === 'convex' ? side < 0 : side > 0;
      };
    }
    default: throw new RuleError(t('rule.err.unknown_word', { word: node.k, kind: t('rule.kind.edges') }));
  }
}

function run(tree, kind, items, test) {
  const all = items.map((_, i) => i);
  const ev = (n) => {
    if (n.k === 'and') { const a = ev(n.a), b = ev(n.b); return new Set([...a].filter((i) => b.has(i))); }
    if (n.k === 'or') return new Set([...ev(n.a), ...ev(n.b)]);
    if (n.k === 'not') { const a = ev(n.e); return new Set(all.filter((i) => !a.has(i))); }
    const fn = test(n);
    return new Set(all.filter((i) => fn(items[i], i)));
  };
  return ev(tree);
}

function context(body, opts) {
  if (!body || !Array.isArray(body.faces) || !Array.isArray(body.edges)) fail('rule.err.no_body');
  const size = sizeOf(body);
  return { body, faces: body.faces, up: AXES[opts.up] ? opts.up : 'y', tolL: size * RULE_TOL.lengthShare, size };
}

function faceIndices(tree, ctx) {
  return run(tree, 'faces', ctx.faces, (n) => faceFn(n, ctx));
}

/** → { indices: [..], error?: message }. `rule` is the text after "faces where". Indices are positions in body.faces. */
export function faceIndicesOf(body, rule, opts = {}) {
  const ctx = context(body, opts);
  return [...faceIndices(parseRule(rule, 'faces'), ctx)].sort((a, b) => a - b);
}
export function edgeIndicesOf(body, rule, opts = {}) {
  const ctx = context(body, opts);
  const tree = parseRule(rule, 'edges');
  let inner = null, turns = null;
  const sets = {
    faceNames: (n) => new Set([...faceIndices(n, ctx)].map((i) => ctx.faces[i].name)),
    inner: () => inner || (inner = innerEdges(body, ctx.tolL)),
    turns: () => turns || (turns = turnAngles(body)),
  };
  return [...run(tree, 'edges', body.edges, (n) => edgeFn(n, ctx, sets))].sort((a, b) => a - b);
}

/** The faces a rule picks, as the script reader's face references: [{ name, at }]. */
export function selectFaces(body, rule, opts = {}) {
  return faceIndicesOf(body, rule, opts).map((i) => { const f = body.faces[i]; return { name: f.name, ...(f.at ? { at: [...f.at] } : {}) }; });
}
/** The edges a rule picks, as the script reader's edge references: [{ faces: [A, B], at }]. */
export function selectEdges(body, rule, opts = {}) {
  return edgeIndicesOf(body, rule, opts).map((i) => { const e = body.edges[i]; return { faces: [e.faces[0], e.faces[1]], ...(e.at ? { at: [...e.at] } : {}) }; });
}

/**
 * Expand a feature's rules into its references, on the body just before the step (called by both kernels). `body` is { faces, edges } as above.
 * Returns a copy of the feature with the matches added to its own edges / faces (the part is not touched). Zero matches → RuleError.
 */
export function applyRules(f, body, opts = {}) {
  const g = { ...f };
  if (typeof f.edgeRule === 'string') {
    const r = selectEdges(body, f.edgeRule, opts);
    if (!r.length) fail('rule.err.nothing_edges', { rule: f.edgeRule });
    g.edges = [...(f.edges || []), ...r];
  }
  if (typeof f.faceRule === 'string') {
    const r = selectFaces(body, f.faceRule, opts);
    if (!r.length) fail('rule.err.nothing_faces', { rule: f.faceRule });
    g.faces = [...(f.faces || []), ...r];
  }
  return g;
}
export const hasRules = (f) => !!f && (typeof f.edgeRule === 'string' || typeof f.faceRule === 'string');
