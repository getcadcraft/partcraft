/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: face names (identifiers); no words a person reads. */
/**
 * lineage.js — MW.946: a face or an edge keeps its identity when a later cut or join splits it (DOM-free).
 *
 * The pieces of a split face all keep the face's name (`f1.end`), so everything that reads names works as before. Each piece also
 * gets a LINE: the name, then for every later step that split it the face of that step the piece borders, then `#k` when pieces
 * still read alike:        f1.end/f3.side:l4      f1.end/f3.side:l2/f5.side:c1      f1.end/f3.side:l2/#2
 * A line says which piece is meant by what bounds it, not by where it is, so it holds when the part is made wider or the cut is
 * moved. A stored reference carries `line` (face) or `lines` (edge: one per face, in the order of its sorted `faces`; null where the
 * face was whole). A reference without them resolves as before: the nearest of the same name.
 */
// (no imports: topo-refs.js and brep.js import this file, and the worker loader refuses an import cycle)
/** The feature ids a face name depends on (the rule of featuresOf in topo-refs.js). */
function featuresOf(name) {
  const m = /^(f\d+)\./.exec(String(name || ''));
  return [...(m ? [m[1]] : []), ...[...String(name || '').matchAll(/[@~](f\d+)/g)].map((k) => k[1])];
}

/** feature id → its place in the part's list. */
export const orderOf = (part) => new Map((part?.features || []).map((f, i) => [f.id, i]));

/** The step that made a face of this name: the latest feature its name mentions (a pattern's copy is made by the pattern). */
const stepOf = (name, order) => featuresOf(name).reduce((a, id) => Math.max(a, order.get(id) ?? -1), -1);

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Where a piece sits in its parent face's own coordinates (never the order of the triangles). */
function place(face) {
  if (face.n) {
    const n = unit(face.n).map((v) => (Math.abs(v) < 1e-9 ? 0 : v));
    const k = [0, 1, 2].reduce((best, i) => (Math.abs(n[i]) < Math.abs(n[best]) - 1e-9 ? i : best), 0);
    const u = unit(cross([k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0], n)), v = cross(n, u);
    return [dot(u, face.at), dot(v, face.at)];
  }
  if (face.axis) {
    const d = unit(face.axis.d), r = [face.at[0] - face.axis.o[0], face.at[1] - face.axis.o[1], face.at[2] - face.axis.o[2]];
    const u = unit(cross(Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], d)), v = cross(d, u);
    return [dot(r, d), Math.atan2(dot(r, v), dot(r, u))];
  }
  return [...face.at];
}
const before = (a, b) => { for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-4) return a[i] - b[i]; return 0; };

/**
 * Gives `line` to the pieces of every split face. faces = records { name, at, n?, axis? }; adj[i] = Set of the indices of the faces
 * that share an edge with face i; order = orderOf(part). Records of faces that are whole are left alone.
 */
export function setLines(faces, adj, order) {
  const groups = new Map();
  faces.forEach((f, i) => { if (f?.name && f.name !== '?') { const g = groups.get(f.name); if (g) g.push(i); else groups.set(f.name, [i]); } });
  for (const [name, pieces] of groups) {
    if (pieces.length < 2) continue;
    const parent = stepOf(name, order);
    // per piece: step → the names of that later step's faces it borders
    const by = pieces.map((i) => {
      const m = new Map();
      for (const j of adj[i] || []) {
        const nm = faces[j]?.name;
        if (!nm || nm === '?' || nm === name) continue;
        const s = stepOf(nm, order);
        if (s <= parent) continue;
        const set = m.get(s);
        if (set) set.add(nm); else m.set(s, new Set([nm]));
      }
      return m;
    });
    const steps = [...new Set(by.flatMap((m) => [...m.keys()]))].filter((s) => by.filter((m) => m.has(s)).length > 1).sort((a, b) => a - b);
    if (!steps.length) continue;
    const shared = new Map(steps.map((s) => {
      const with_ = by.filter((m) => m.has(s));
      return [s, new Set([...with_[0].get(s)].filter((n) => with_.every((m) => m.get(s).has(n))))];
    }));
    const lines = by.map((m) => {
      const chain = [];
      for (const s of steps) {
        const names = m.get(s);
        if (!names) continue;
        const own = [...names].filter((n) => !shared.get(s).has(n));
        chain.push((own.length ? own : [...names]).sort()[0]);
      }
      return chain.length ? name + '/' + chain.join('/') : null;
    });
    const alike = new Map();
    lines.forEach((l, k) => { if (l) { const g = alike.get(l); if (g) g.push(k); else alike.set(l, [k]); } });
    for (const g of alike.values()) {
      if (g.length < 2) continue;
      g.map((k) => ({ k, at: place(faces[pieces[k]]) })).sort((a, b) => before(a.at, b.at)).forEach((x, n) => { lines[x.k] += '/#' + (n + 1); });
    }
    pieces.forEach((i, k) => { if (lines[k]) faces[i].line = lines[k]; });
  }
}

/** The `lines` of an edge between faces a and b (records), in the order of `names` (the edge's sorted face names). → or null. */
export function edgeLines(a, b, names) {
  if (!a?.line && !b?.line) return null;
  const [x, y] = a.name === names[0] ? [a, b] : [b, a];
  const lines = [x.line || null, y.line || null];
  if (names[0] === names[1] && String(lines[0]) > String(lines[1])) lines.reverse();
  return lines;
}

function parse(line) {
  const segs = line.split('/').slice(1);
  const ord = segs.length && segs[segs.length - 1].startsWith('#') ? segs.pop() : null;
  return { segs, ord };
}

/**
 * How well a face (its line `have`) answers a reference's line `want`: 0 = it is not the one. A later cut adds to a piece's line
 * (it still answers) and a removed cut takes away from it (it answers while something of the line is left).
 */
export function lineScore(want, have) {
  if (!want) return 1;
  if (!have) return 0;
  if (want === have) return 6;
  const w = parse(want), h = parse(have), inW = new Set(w.segs), inH = new Set(h.segs);
  const all = w.segs.every((s) => inH.has(s)), part = h.segs.length && h.segs.every((s) => inW.has(s));
  const base = all && part ? 4 : all ? 3 : part ? 2 : 0;
  return base ? base + (w.ord === h.ord ? 0.5 : 0) : 0;
}

/** The same for an edge: its lines against a reference's (`names` = the edge record's sorted face names). */
export function edgeScore(ref, rec) {
  const want = ref.lines;
  if (!want) return 1;
  const have = rec.lines || [null, null];
  const two = (i, j) => { const a = lineScore(want[0], have[i]), b = lineScore(want[1], have[j]); return a && b ? (want[0] ? a : 0) + (want[1] ? b : 0) || 1 : 0; };
  const [a, b] = ref.faces || [], straight = two(0, 1);
  return a === b ? Math.max(straight, two(1, 0)) : straight;
}

// ------------------------------------------------------------------------------------------------ a feature's references

const isAt = (at) => Array.isArray(at) && at.length === 3 && at.every((x) => Number.isFinite(x));
const FACE = /^f\d+\./;
export const isEdgeRef = (o) => !!o && Array.isArray(o.faces) && o.faces.length === 2 && o.faces.every((n) => typeof n === 'string' && FACE.test(n)) && isAt(o.at);
export const isFaceRef = (o) => !!o && typeof o.name === 'string' && FACE.test(o.name) && isAt(o.at) && !o.faces;

/** Every face and edge reference stored in a feature (its sketch is not looked into): fn(ref, path, 'face' | 'edge'). */
export function walkRefs(node, fn, path = []) {
  if (!node || typeof node !== 'object' || path.length > 6) return;
  if (path.length && isEdgeRef(node)) { fn(node, path, 'edge'); return; }
  if (path.length && isFaceRef(node)) { fn(node, path, 'face'); return; }
  for (const [k, v] of Object.entries(node)) if (k !== 'sketch' && v && typeof v === 'object') walkRefs(v, fn, [...path, Array.isArray(node) ? +k : k]);
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const has = (f, n) => f.name === n || f.was?.includes(n) || f.aka?.includes(n);
const faceOut = (f) => ({ name: f.name, at: f.at.map((v) => +v.toFixed(6)), ...(f.line ? { line: f.line } : {}) });
const edgeOut = (e) => ({ faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)), ...(e.lines ? { lines: [...e.lines] } : {}) });
const MAX_CANDIDATES = 8;

/** The record a reference means among `recs`: the best line, then the nearest point. → record or null. */
function pick(recs, ref, kind) {
  let best = null, bs = 0, bd = Infinity;
  for (const r of recs) {
    const same = kind === 'face' ? has(r, ref.name) : [...r.faces].sort().join('|') === [...ref.faces].sort().join('|') || r.alt?.includes([...ref.faces].sort().join('|'));
    if (!same) continue;
    const s = kind === 'face' ? lineScore(ref.line, r.line) : edgeScore(ref, r);
    if (!s) continue;
    const d = dist(r.at, ref.at);
    if (s > bs || (s === bs && d < bd)) { best = r; bs = s; bd = d; }
  }
  return best;
}

/** What may take a lost reference's place, nearest first. */
function candidates(faces, edges, ref, kind) {
  const near = (a, b) => dist(a.at, ref.at) - dist(b.at, ref.at);
  if (kind === 'face') return faces.filter((f) => f.at && has(f, ref.name)).sort(near).slice(0, MAX_CANDIDATES).map(faceOut);
  const key = [...ref.faces].sort().join('|');
  const exact = edges.filter((e) => [...e.faces].sort().join('|') === key).sort(near);
  const touching = edges.filter((e) => !exact.includes(e) && e.faces.some((n) => ref.faces.includes(n))).sort(near);
  return [...exact, ...touching].slice(0, MAX_CANDIDATES).map(edgeOut);
}

/**
 * One feature's references against the body it is about to work on. → { stamps, lost }
 *   stamps: [{ path, ref, set }] — a reference just made (it sits exactly on its record) learns which piece it is on
 *   lost:   [{ path, kind, ref, candidates, line }] — the piece or the name is not there (`line` false: only the name)
 */
export function checkRefs(f, faces, edges) {
  const stamps = [], lost = [];
  walkRefs(f, (ref, path, kind) => {
    const rec = pick(kind === 'face' ? faces : edges, ref, kind);
    if (!rec) { lost.push({ path, kind, ref: structuredClone(ref), candidates: candidates(faces, edges, ref, kind), line: !!(ref.line || ref.lines) }); return; }
    if (ref.line || ref.lines || dist(rec.at, ref.at) > 1e-3) return;
    const set = kind === 'face' ? (rec.line ? { line: rec.line } : null) : (rec.lines && [...ref.faces].join() === [...ref.faces].sort().join() ? { lines: [...rec.lines] } : null);
    if (set) stamps.push({ path, ref: structuredClone(ref), set });
  });
  return { stamps, lost };
}

const sameRef = (a, b) => (a.name === b.name && a.faces?.join() === b.faces?.join() && isAt(a.at) && dist(a.at, b.at) < 1e-9);
const nodeAt = (root, path) => path.reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), root);

/** A rebuild's stamps written into the part (only where the reference is still the one that was looked at). → how many. */
export function applyStamps(part, results) {
  let n = 0;
  for (const [id, r] of results || []) {
    const f = r?.stamps && part.features.find((x) => x.id === id);
    if (!f) continue;
    for (const s of r.stamps) {
      const ref = nodeAt(f, s.path);
      if (ref && !ref.line && !ref.lines && sameRef(ref, s.ref)) { Object.assign(ref, structuredClone(s.set)); n++; }
    }
  }
  return n;
}

/** The lost references of a rebuild, for the panel: [{ feature, path, kind, ref, candidates }]. */
export function lostRefs(part, regen) {
  const out = [];
  for (const f of part?.features || []) {
    const r = regen?.results?.get?.(f.id);
    for (const l of r?.lost || []) if (l.line || r.status !== 'ok') out.push({ feature: f.id, ...l });
  }
  return out;
}

/** Puts a candidate in a lost reference's place (in a copy of the part's feature). → the new feature, or null. */
export function rePicked(f, item, candidate) {
  const g = structuredClone(f), ref = nodeAt(g, item.path);
  if (!ref || !sameRef(ref, item.ref)) return null;
  delete ref.line; delete ref.lines;
  Object.assign(ref, structuredClone(candidate));
  return g;
}

const LINE = /^[A-Za-z0-9_.:@~#|?\/-]{1,800}$/;
export const goodLine = (v) => typeof v === 'string' && LINE.test(v);
const goodLines = (v) => Array.isArray(v) && v.length === 2 && v.every((x) => x === null || goodLine(x));

/** A file's lines (untrusted) put back on the references the readers kept. raw and features are matched by feature id. */
export function restoreLines(raw, features) {
  if (!Array.isArray(raw)) return;
  const byId = new Map(raw.map((f) => [f?.id, f]));
  for (const f of features) {
    walkRefs(byId.get(f.id), (ref, path) => {
      const to = nodeAt(f, path);
      if (!to || !sameRef(ref, to)) return;
      if (ref.name && goodLine(ref.line)) to.line = ref.line;
      else if (ref.faces && goodLines(ref.lines) && to.faces.join() === ref.faces.join()) to.lines = [...ref.lines];
    });
  }
}

/** True when a part stores any line (the file then needs a PartCraft that reads it). */
export function usesLineage(part) {
  let yes = false;
  for (const f of part?.features || []) walkRefs(f, (ref) => { if (ref.line || ref.lines) yes = true; });
  return yes;
}
