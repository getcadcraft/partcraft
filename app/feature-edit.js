/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program or a script, not shown to the person (AGENTS-SPEC §5). */
/**
 * feature-edit.js — PY.2 (0.13): the part's feature history as tools (DOM-free). Read the history, add / edit / rename / suppress /
 * reorder / delete features, roll the history back and forward, parameters, equations and configurations. Written ONCE here:
 * PartCraft's live tools (agents.js installAgents), the headless CLI (tools/cli/headless/tools.mjs) and so Python (`import cadcraft`)
 * and any assistant all call the same `exec`. Nothing in here has a second copy of a rule:
 *   - what a feature may hold is part.js readPart (the reader that opens a file; .pcscript's reader ends in it too);
 *   - ordering, dependents, deletion and the rollback bar are part.js canMove / moveFeature / deleteFeatures / dependents;
 *   - sketches are built with sketch.js (addLine, addCircle, addArc, addRect, addConstraint) and checked by solver.js;
 *   - parameters and equations are params.js / params-part.js; configurations are configs.js.
 *
 *   TOOL_DEFS: [{ name, group: 'read'|'edit', title, description, inputSchema, exec(ctx, args) }]
 *   ctx = { part(), regen(), built(): Promise, commit(label, fn) (one undo step; fn mutates part()), revert(): undo that step and drop it
 *           from redo, rebuild?(): Promise, check?(): throws when the window cannot take an edit now, prefix: 'Assistant: ' }
 *
 * An edit is tried on a copy first (readPart on the copy), then made as ONE undo step, then rebuilt; when the rebuild leaves a feature failing that
 * was not failing before, the step is undone and the reason returned, unless the call says allow_failure (a failing feature is then
 * kept, and listed in `failing`). So a refused edit leaves the part exactly as it was.
 *
 * Face and edge references are what the history itself stores (part.js header): FaceRef { name, at } and EdgeRef { faces, at } by the
 * names brep.js gives (f2.end, f2.side:l3, f4.wall:p1). faces_list / edges_list return them as `ref` with a handle ("F3", "E7"): the handle is a
 * position in the CURRENT build, valid until the next edit; the `ref` object is what is stored and what the history re-finds after a
 * rebuild (same two face names, nearest `at`).
 */
import * as P from './part.js';
import { gt } from './pattern-gap-words.js';
import { sheetCorners, sheetOfBuild } from './face-edges.js';   // MW.1578
import { linksOf, usedBy, nameRefs } from './feature-links.js';   // 0.16 MW.1318: the reason for each link
import { settleScrew } from './screw-sizes.js';   // 0.14 MW.159
import * as S from './sketch.js';
import { alignMany, addAlign } from './sketch-align.js';   // MW.1554
import * as S3 from './sketch3d.js';   // 0.16 MW.1469
import { solveSketch } from './solver.js';
import { refForName, findFace, nameFeatures } from './brep.js';
import { faceIndicesOf, edgeIndicesOf, RuleError } from './select-rules.js';   // MW.1032
import { namedTopology, faceByName, edgeByNames, edgeLabel, namer, internalNames } from './topo-names.js';   // MW.922
import { bodyLabel, setBodyMaterial, copyTargetLook, newOriginals } from './bodies.js';
import { MATERIALS, MAX_DENSITY, readMaterial } from './bom.js';
import { bodyRows } from './body-material.js';
import { faceRefAt, planeFrame } from './kernel.js';
import * as PR from './params.js';
import * as PP from './params-part.js';
import * as CF from './configs.js';
import * as CR from './config-rules.js';   // 0.16 MW.1123
import { rowBuilds } from './config-build-check.js';
import { noteTried } from './config-row-print.js';   // MW.1760
import { formatNumber, parse } from './expr.js';
import { rewriteWhen } from './build-when.js';   // 0.14 MW.227
import { renameInValues, namesInValues } from './pattern-values.js';   // 0.15 MW.783

const r6 = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : v ?? null);
const v3 = (a) => (Array.isArray(a) ? a.map(r6) : a);
const clone = (x) => JSON.parse(JSON.stringify(x));
const bad = (m) => { throw new Error(m); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const FEATURE_REF = 'A feature\'s id ("f3") or its name ("Extrude1").';

// ---------------------------------------------------------------- finding things

/** A feature by id or by name (a name must be unique). */
export function featureOf(part, ref, what = 'feature') {
  const s = String(ref ?? '');
  const byId = part.features.find((f) => f.id === s);
  if (byId) return byId;
  const named = part.features.filter((f) => f.name === s);
  if (named.length === 1) return named[0];
  if (named.length > 1) bad('Several features are named "' + s + '"; use the id (' + named.map((f) => f.id).join(', ') + ').');
  return bad('There is no ' + what + ' "' + s + '". features_list shows the ids and names.');
}
const idOf = (part, ref, type = null) => { const f = featureOf(part, ref); if (type && f.type !== type) bad(f.name + ' is a ' + f.type + ', not a ' + type + '.'); return f.id; };

const BAD_STATUS = new Set(['error', 'skipped']);
/** Features that are failing now (error, or skipped because what they need failed): Map id → { status, message }. */
export function troubles(part, regen) {
  const out = new Map();
  if (!regen) return out;
  const n = P.builtCount(part);
  part.features.forEach((f, i) => {
    const r = regen.results?.get(f.id);
    if (r && BAD_STATUS.has(r.status) && i < n && !f.suppressed) out.set(f.id, { status: r.status, message: r.message || r.error || '' });
  });
  return out;
}
const trouble = (part, id, m) => { const f = part.features.find((g) => g.id === id); return (f ? f.name : id) + ': ' + (m.message || m.status); };

function solidOf(regen) {
  const s = regen?.stats;
  return s ? { volume: r6(s.volume), area: r6(s.area), bodies: s.bodies, bbox: { min: s.bbox.min.map(r6), max: s.bbox.max.map(r6) } } : null;
}

// ---------------------------------------------------------------- reading

const HIDE = new Set(['id', 'type', 'name', 'suppressed']);
/** A feature's inputs without the weight: long text and meshes are named, not copied. */
export function compactInputs(f, full = false) {
  const out = {};
  for (const [k, v] of Object.entries(f)) {
    if (HIDE.has(k)) continue;
    if (k === 'sketch' && typeof v === 'object' && v) { out.sketch = { entities: v.entities.length, constraints: v.constraints.length }; continue; }
    if (typeof v === 'string' && v.length > 300) { out[k] = '<' + v.length + ' characters>'; continue; }
    if (v && typeof v === 'object' && !Array.isArray(v) && (v.nv !== undefined || (Array.isArray(v.v) && v.v.length > 300))) { out[k] = '<mesh: ' + (v.nt ?? '?') + ' triangles>'; continue; }
    out[k] = clone(v);
  }
  if (full && f.type === 'sketch') out.sketch = sketchDetail(f);
  return out;
}

/** The state one feature is in: ok | failed | skipped | suppressed | rolled back | not built. */
export function stateOf(part, regen, f) {
  const i = part.features.indexOf(f), n = P.builtCount(part);
  const r = regen?.results?.get(f.id);
  if (f.suppressed) return { state: 'suppressed' };
  if (i >= n) return { state: 'rolled back' };
  if (!r) return { state: 'not built' };
  if (r.status === 'error') return { state: 'failed', message: r.message || r.error || 'The feature failed.' };
  if (r.status === 'skipped') return { state: 'skipped', message: r.message || 'It needs a feature that is not built.' };
  return { state: r.status === 'ok' ? 'ok' : r.status, ...(r.warning ? { warning: r.warning } : {}) };
}

/** features_list rows: id, index, name, type, label, state (+ message), suppressed, and with `inputs` each feature's inputs. */
export function featureRowsFull(part, regen, { inputs = false } = {}) {
  const n = P.builtCount(part);
  return part.features.map((f, i) => { const r = regen?.results?.get(f.id);
    return { id: f.id, index: i, name: f.name, type: f.type, label: P.FEATURE_LABELS[f.type] || f.type, suppressed: !!f.suppressed,
    rolledBack: i >= n, status: r ? r.status : i >= n ? 'rolled back' : 'not built', ...stateOf(part, regen, f), ...(inputs ? { inputs: compactInputs(f) } : {}) }; });
}

const entityRows = (sk) => sk.entities.filter((e) => e.type !== 'point' || true).map((e) => {
  const xy = (id) => { const p = S.pointXY(sk, id); return p ? [r6(p[0]), r6(p[1])] : null; };
  const c = e.construction ? { construction: true } : {};
  if (e.type === 'point') return { id: e.id, type: 'point', at: [r6(e.x), r6(e.y)], ...c };
  if (e.type === 'line') return { id: e.id, type: 'line', from: xy(e.p1), to: xy(e.p2), points: [e.p1, e.p2], length: r6(Math.hypot(...[0, 1].map((k) => xy(e.p2)[k] - xy(e.p1)[k]))), ...c };
  if (e.type === 'circle') return { id: e.id, type: 'circle', center: xy(e.c), radius: r6(e.r), points: [e.c], ...c };
  if (e.type === 'arc') return { id: e.id, type: 'arc', center: xy(e.c), start: xy(e.s), end: xy(e.e), radius: r6(S.radiusOf(sk, e)), points: [e.c, e.s, e.e], ...c };
  return { id: e.id, type: e.type, ...c };
});

/** One sketch feature's geometry (resolved coordinates), dimensions and relations. */
export function sketchDetail(f, regen = null) {
  const sk = f.sketch;
  const solve = regen?.results?.get(f.id)?.solve;
  const dims = [], rels = [];
  let n = 0;
  for (const c of sk.constraints) {
    if (S.CONSTRAINTS[c.type]?.dim) { if (!c.driven) n++; dims.push({ id: c.id, type: c.type, refs: c.refs, value: r6(c.value), ...(c.side ? { side: c.side } : {}), ...(c.driven ? { driven: true } : { key: f.id + '.' + c.id, label: 'D' + n }) }); }
    else rels.push({ id: c.id, type: c.type, refs: c.refs });
  }
  return { id: f.id, name: f.name, plane: clone(f.plane), entities: entityRows(sk), dimensions: dims, constraints: rels, ...(solve ? { status: solve.status, freedom: solve.dof, conflicts: solve.conflicts } : {}) };
}

export function sketchRows(part, regen) {
  return part.features.filter((f) => f.type === 'sketch').map((f) => {
    const solve = regen?.results?.get(f.id)?.solve;
    const users = part.features.filter((g) => P.dependsOn(g).includes(f.id)).map((g) => g.id);
    return { id: f.id, name: f.name, plane: clone(f.plane), entities: f.sketch.entities.length, dimensions: f.sketch.constraints.filter((c) => S.CONSTRAINTS[c.type]?.dim).length,
      constraints: f.sketch.constraints.length, ...(solve ? { status: solve.status, freedom: solve.dof } : {}), usedBy: users };
  });
}

export function configRows(part) {
  const cfg = part.configs;
  if (!cfg) return { active: null, rows: [], drivers: (part.params?.vars || []).filter(PR.isDriving).map((v) => v.name) };
  return { active: cfg.active ?? null, drivers: (part.params?.vars || []).filter(PR.isDriving).map((v) => v.name),
    rows: cfg.rows.map((r) => ({ name: r.name, values: clone(r.values), off: (r.off || []).map((id) => P.featureById(part, id)?.name || id), active: r.name === cfg.active,
      matches: CF.rowMatches(part.params, r, part.features, cfg) })) };
}

/** The id of a body of the built part, from its id or its name. */
function bodyIdOf(part, regen, ref) {
  const rows = bodyRows(part, regen).filter((r) => r.separate), named = rows.filter((r) => bodyLabel(part, r.id) === ref);
  const hit = rows.find((r) => r.id === ref) || (named.length === 1 ? named[0] : null);
  return hit ? hit.id : bad((named.length ? 'Several bodies are called "' : 'There is no body "') + ref + '". The bodies: ' + rows.map((r) => r.id + ' (' + bodyLabel(part, r.id) + ')').join(', ') + '.');
}

/** The bodies of the built solid: its connected pieces, each with volume, area, centre, bounding box and (with a material) mass. From the triangle mesh. */
export function bodiesOf(part, regen) {
  const m = regen?.mesh;
  if (!m || !m.indices || !m.indices.length) return [];
  const pos = m.positions, idx = m.indices, nv = pos.length / 3;
  const up = new Int32Array(nv).map((_, i) => i);
  const find = (a) => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a]; } return a; };
  for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]), b = find(idx[t + 1]), c = find(idx[t + 2]); up[b] = a; up[find(c)] = a; }
  const comps = new Map();
  const comp = (v) => { const k = find(v); let c = comps.get(k); if (!c) comps.set(k, (c = { vol: 0, area: 0, cx: 0, cy: 0, cz: 0, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], tris: 0 })); return c; };
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ax = pos[a], ay = pos[a + 1], az = pos[a + 2], bx = pos[b], by = pos[b + 1], bz = pos[b + 2], cx = pos[c], cy = pos[c + 1], cz = pos[c + 2];
    const k = comp(idx[t]);
    const crx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), cry = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), crz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    k.area += 0.5 * Math.hypot(crx, cry, crz);
    const v = (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;   // signed tetrahedron to the origin
    k.vol += v; k.cx += v * (ax + bx + cx) / 4; k.cy += v * (ay + by + cy) / 4; k.cz += v * (az + bz + cz) / 4; k.tris++;
    for (const [x, y, z] of [[ax, ay, az], [bx, by, bz], [cx, cy, cz]]) { k.lo = [Math.min(k.lo[0], x), Math.min(k.lo[1], y), Math.min(k.lo[2], z)]; k.hi = [Math.max(k.hi[0], x), Math.max(k.hi[1], y), Math.max(k.hi[2], z)]; }
  }
  const rho = part.material && Number.isFinite(part.material.density) && part.material.density > 0 ? part.material.density / 1000 : null;   // g/cm³ → g/mm³
  return [...comps.values()].sort((a, b) => b.vol - a.vol).map((k, i) => ({ index: i, volume: r6(k.vol), area: r6(k.area), centre: k.vol ? [r6(k.cx / k.vol), r6(k.cy / k.vol), r6(k.cz / k.vol)] : null,
    bbox: { min: k.lo.map(r6), max: k.hi.map(r6) }, size: k.hi.map((h, j) => r6(h - k.lo[j])), triangles: k.tris, mass: rho ? r6(k.vol * rho) : null, massUnit: 'g' }));
}

const dirOf = (n) => (Array.isArray(n) ? v3(n) : null);
/** The pickable faces of the build, each: handle, ref (what the history stores), name, type, area, centroid, normal (flat), axis and radius (round). */
export function facesOf(regen, { type = null, facing = null, limit = 200, only = null } = {}) {
  const out = [];
  const want = Array.isArray(facing) && facing.length === 3 ? facing.map(Number) : null;
  const wl = want ? Math.hypot(...want) : 0;
  (regen?.faces || []).forEach((f, i) => {
    if (only && !only.has(i)) return;
    if (type && f.type !== type) return;
    if (want && wl > 0 && !(f.n && (f.n[0] * want[0] + f.n[1] * want[1] + f.n[2] * want[2]) / (Math.hypot(...f.n) * wl) > 0.999)) return;
    out.push({ handle: 'F' + i, ref: { name: f.name, at: v3(f.at) }, name: f.name, type: f.type, area: r6(f.area), centroid: v3(f.at),
      ...(f.n ? { normal: v3(f.n), origin: v3(f.o) } : {}), ...(f.axis ? { axis: { origin: v3(f.axis.o), direction: v3(f.axis.d) } } : {}), ...(f.r !== undefined ? { radius: r6(f.r) } : {}) });
  });
  return out.slice(0, limit);
}
/** The pickable edges: handle, ref ({ faces, at }), type, length, midpoint, direction (straight), circle centre / radius / normal. */
export function edgesOf(regen, { type = null, limit = 400, face = null, only = null } = {}) {
  const out = [];
  (regen?.edges || []).forEach((e, i) => {
    if (only && !only.has(i)) return;
    if (type && e.type !== type) return;
    if (face && !e.faces.includes(face)) return;
    const d = e.type === 'line' && e.a && e.b ? (() => { const v = [e.b[0] - e.a[0], e.b[1] - e.a[1], e.b[2] - e.a[2]], l = Math.hypot(...v); return l > 0 ? v.map((x) => r6(x / l)) : null; })() : null;
    out.push({ handle: 'E' + i, ref: { faces: [...e.faces], at: v3(e.at) }, faces: [...e.faces], type: e.type, length: r6(e.len), midpoint: v3(e.at), ...(e.a ? { from: v3(e.a), to: v3(e.b) } : {}),
      ...(d ? { direction: d } : {}), ...(e.circ ? { circle: { centre: v3(e.circ.c), normal: v3(e.circ.n), radius: r6(e.circ.r) } } : {}) });
  });
  return out.slice(0, limit);
}

/** MW.1032: faces / edges found by a rule, a feature, or both; `one` wants exactly one. Rows are built from the same regen the rule ran on. */
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, 80);
export function queryOf(kind, part, regen, a = {}) {
  const used = ['where', 'feature', 'one'].filter((k) => a[k] !== undefined && a[k] !== null && a[k] !== false);
  const list = kind === 'faces' ? facesOf : edgesOf, key = kind === 'faces' ? 'face' : 'edge';
  if (!used.length) return { [kind]: list(regen, a) };
  const faces = regen?.faces || [], edges = regen?.edges || [];
  let only = null;
  const narrow = (set) => { only = only ? new Set([...only].filter((i) => set.has(i))) : set; };
  if (a.where !== undefined && a.where !== null) {
    if (typeof a.where !== 'string' || a.where.length > 300) bad('where is a rule of at most 300 characters, as after "' + kind + ' where".');
    const m = regen?.mesh, body = { faces, edges, ...(m?.triFace ? { mesh: m, triFace: m.triFace } : {}) };
    try { narrow(new Set(kind === 'faces' ? faceIndicesOf(body, a.where) : edgeIndicesOf(body, a.where))); }
    catch (e) { if (e instanceof RuleError) bad(e.message); throw e; }
  }
  if (a.feature !== undefined && a.feature !== null) {
    const f = part.features.find((x) => x.id === a.feature) || part.features.find((x) => x.name === a.feature);
    if (!f) bad('No feature "' + cleanName(a.feature) + '" in this part. feature_list gives the ids and names.');
    const mine = new Set(faces.map((x, i) => (nameFeatures(x.name)[0] === f.id ? i : -1)).filter((i) => i >= 0));
    if (kind === 'faces') narrow(mine);
    else { const names = new Set([...mine].map((i) => faces[i].name)); narrow(new Set(edges.map((e, i) => ((e.faces || []).some((n) => names.has(n)) ? i : -1)).filter((i) => i >= 0))); }
  }
  const rows = list(regen, { ...a, limit: Infinity, only });
  const used2 = [a.where !== undefined && a.where !== null ? 'where "' + cleanName(a.where) + '"' : '', a.feature !== undefined && a.feature !== null ? 'feature "' + cleanName(a.feature) + '"' : '', a.type ? 'type ' + a.type : '', a.facing ? 'facing' : '', a.face ? 'face ' + cleanName(a.face) : ''].filter(Boolean).join(', ');
  const count = rows.length;
  if (a.one) {
    if (!count) bad('Nothing matches (' + used2 + ').');
    if (count > 1) {
      const sz = (r) => (kind === 'faces' ? 'area ' + r6(r.area) + ' at ' + JSON.stringify(r.centroid) : 'length ' + r6(r.length) + ' at ' + JSON.stringify(r.midpoint));
      const lines = rows.slice(0, 20).map((r) => r.handle + ' ' + cleanName(kind === 'faces' ? r.name : r.faces.join(' | ')) + ' ' + r.type + ' ' + sz(r));
      bad(count + ' ' + kind + ' match; give a narrower rule: ' + lines.join('; ') + (count > 20 ? '; +' + (count - 20) + ' more' : '') + '. Nothing was selected or changed.');
    }
    return { [kind]: rows, [key]: rows[0], count };
  }
  return { [kind]: rows.slice(0, a.limit ?? (kind === 'faces' ? 200 : 400)), count };
}

/** MW.922: parts, bodies, faces and edges by name (topo-names.js). */
export function namesOf(part, regen) {
  const solids = regen?.bodies?.length ? regen.bodies.map((b) => ({ name: b.id ? bodyLabel(part, b.id) : part.name, id: b.id || null }))
    : bodiesOf(part, regen).map((b, i, all) => ({ name: part.bodyInfo?.f0?.name || (all.length > 1 ? part.name + ' (' + (i + 1) + ')' : part.name), id: null }));
  return { parts: [{ name: part.name }], bodies: solids, ...namedTopology(part, regen) };
}

/** Every kind of feature the history holds: its label, whether only the exact kernel builds it, and the inputs it starts with. */
export function kindRows() {
  const tmp = P.newPart('k');
  return Object.keys(P.FEATURE_LABELS).map((type) => {
    let defaults = null;
    try { const f = P.addFeature(tmp, type); defaults = compactInputs(f); } catch { /* a kind with no plain default */ }
    return { type, label: P.FEATURE_LABELS[type], exactOnly: P.EXACT_ONLY.has(type), inputs: defaults };
  });
}

// ---------------------------------------------------------------- references (faces, edges, planes, directions)

const FACE_H = /^F(\d{1,6})$/, EDGE_H = /^E(\d{1,6})$/;
function faceRefOf(v, ctx) {
  if (v && typeof v === 'object') { if (typeof v.name === 'string') return { name: v.name, ...(Array.isArray(v.at) ? { at: v.at } : {}) }; bad('A face is a handle from faces_list ("F3") or { name, at }.'); }
  const m = FACE_H.exec(String(v));
  if (!m && String(v).includes('.')) { try { return faceByName(ctx.part(), ctx.regen(), v); } catch (e) { bad(e.message); } }   // MW.922: a face by name
  const f = m && ctx.regen()?.faces?.[+m[1]];
  if (!f) bad('"' + v + '" is not a face of the current build. faces_list gives the handles; they are valid until the next edit.');
  return { name: f.name, at: f.at.map((x) => +x.toFixed(6)) };
}
function edgeRefOf(v, ctx) {
  if (v && typeof v === 'object') { if (Array.isArray(v.faces) && v.faces.length === 2) return { faces: [...v.faces], ...(Array.isArray(v.at) ? { at: v.at } : {}) }; bad('An edge is a handle from edges_list ("E7") or { faces: [name, name], at }.'); }
  const m = EDGE_H.exec(String(v));
  const e = m && ctx.regen()?.edges?.[+m[1]];
  if (!e) bad('"' + v + '" is not an edge of the current build. edges_list gives the handles; they are valid until the next edit.');
  return { faces: [...e.faces], at: e.at.map((x) => +x.toFixed(6)) };
}
/** A PlaneRef: 'front' | 'top' | 'right', a face handle, a face name ('f2.end'), a plane feature, or the stored object. */
function planeRefOf(v, part, ctx) {
  if (v && typeof v === 'object' && v.kind) return clone(v);
  if (v && typeof v === 'object' && v.feature !== undefined) return { kind: 'ref', feature: idOf(part, v.feature, 'plane') };
  const s = String(v);
  if (['front', 'top', 'right'].includes(s)) return { kind: 'base', name: s };
  const regen = ctx.regen();
  let face = null;
  if (v && typeof v === 'object' && typeof v.name === 'string') {   // 0.15 MW.744: a face's ref { name, at }, as selection_get and pick_ray give it
    face = regen?.faces?.[findFace(regen.faces || [], v)];
    if (!face) bad(v.name + ' is not a face of the current build.');
  }
  else if (FACE_H.test(s)) { face = regen?.faces?.[+FACE_H.exec(s)[1]]; if (!face) bad('"' + s + '" is not a face of the current build.'); }
  else if (/^f\d+\./.test(s)) face = (regen?.faces || []).find((f) => f.name === s) || { name: s };
  else {
    const pf = part.features.find((f) => f.type === 'plane' && (f.id === s || f.name === s)); if (pf) return { kind: 'ref', feature: pf.id };
    const named = s.includes('.') ? internalNames(part, regen, s) : [];   // MW.922: "Extrude1.end"
    if (named.length === 1) face = regen.faces.find((f) => f.name === named[0]);
  }
  if (!face) bad('A plane is "front", "top" or "right", a face (a handle such as "F3" or a name such as "f2.end"), or a plane feature (its name).');
  if (regen?.exact) return refForName(face.name);
  if (/^f\d+\.(start|end|side:[A-Za-z0-9_:-]+)$/.test(face.name)) return refForName(face.name);   // the mesh kernel follows these when the part changes
  if (!face.n) bad(face.name + ' is not a flat face, so a sketch cannot sit on it.');
  return faceRefAt(regen, P.nameFeatures(face.name)[0], face.n, face.at || face.o);   // else a plane that stays where it is
}
function dirRefOf(v, part) {
  if (v && typeof v === 'object' && v.kind) return clone(v);
  if (v && typeof v === 'object' && v.sketch !== undefined && v.line !== undefined) return { kind: 'line', sketch: idOf(part, v.sketch, 'sketch'), entity: String(v.line) };
  if (v && typeof v === 'object' && v.feature !== undefined) return { kind: 'ref', feature: idOf(part, v.feature) };
  const s = String(v);
  if (['x', 'y', 'z'].includes(s)) return { kind: 'world', axis: s };
  return bad('A direction is "x", "y" or "z", { sketch, line } (a sketch line), { feature } (an axis feature), or the stored object.');
}

/** FX.1029: a member's segs[i] = { sketch, line }: the sketch by name or id, the line by its id or by the name given in sketch_add ("a", "a.start" is a point, not a line). A line that is not there is named in the refusal. */
function memberSegOf(part, g, i) {
  if (!g || typeof g !== 'object') bad('segs[' + i + '] must be { sketch, line }.');
  const sk = featureOf(part, g.sketch, 'sketch');
  if (sk.type !== 'sketch') bad(sk.name + ' is not a sketch (segs[' + i + '].sketch).');
  const want = String(g.line ?? '');
  const lines = sk.sketch.entities.filter((e) => e.type === 'line');
  let hit = lines.find((e) => e.id === want);
  if (!hit && sk.sketch.names && Object.hasOwn(sk.sketch.names, want)) hit = lines.find((e) => e.id === sk.sketch.names[want]);
  if (!hit) {
    const named = Object.entries(sk.sketch.names || {}).filter(([, id]) => lines.some((e) => e.id === id)).map(([n]) => n);
    bad('segs[' + i + ']: ' + sk.name + ' has no line "' + want + '" (lines: ' + (named.length ? named.join(', ') + '; ids ' : 'ids ') + lines.map((e) => e.id).slice(0, 40).join(', ') + ').');
  }
  return { ...g, sketch: sk.id, line: hit.id };
}

/** MW.1578: fillet / chamfer { sheetCornersOf: a face, inside } → the corner edges of that sheet panel, added to edges. */
function sheetCornerInputs(part, o, ctx) {
  const regen = ctx.regen(), ref = faceRefOf(o.sheetCornersOf, ctx);
  const state = regen && sheetOfBuild(part, regen);
  if (!state) bad('sheetCornersOf needs a part with sheet metal.');
  const fi = findFace(regen.faces || [], ref);
  const found = sheetCorners(regen, fi ?? -1, { state, inside: o.inside === true });
  if (!found) bad('sheetCornersOf: ' + ref.name + ' is not face A or B of a sheet panel (a flat face of the sheet, not an edge face or a bend).');
  if (!found.edges.length) bad('sheetCornersOf: this panel has no free corner to take.');
  o.edges = [...(o.edges || []), ...found.edges.map((i) => ({ faces: [...regen.edges[i].faces], at: regen.edges[i].at.map((x) => +x.toFixed(6)) }))];
  delete o.sheetCornersOf; delete o.inside;
}

/** Turn what a person or script writes into what part.js stores: names to ids, handles to refs, shorthand planes and directions. */
function normalizeInputs(part, type, inputs, ctx) {
  const o = clone(inputs || {});
  const list = (x) => (Array.isArray(x) ? x : [x]);
  if (o.sketch !== undefined && o.sketch !== null && typeof o.sketch === 'string') o.sketch = idOf(part, o.sketch, 'sketch');
  if (type === 'deform' && Array.isArray(o.bodies)) {   // 0.16 MW.1625: a body by its name or id
    const ids = (ctx.regen?.()?.bodies || []).map((b) => b.id).filter(Boolean);
    o.bodies = o.bodies.map((x) => {
      if (typeof x !== 'string' || /^f\d+(?::\d+)?(?:@f\d+#\d+)*$/.test(x)) return x;
      const hit = ids.filter((id) => bodyLabel(part, id) === x);
      if (hit.length !== 1) bad(hit.length ? 'More than one body is named "' + x + '".' : 'No body is named "' + x + '".');
      return hit[0];
    });
  }
  if (o.seeds !== undefined && o.seeds !== 'body') o.seeds = list(o.seeds).map((s) => idOf(part, s));
  if (typeof o.bounds?.sketch === 'string') o.bounds = { ...o.bounds, sketch: idOf(part, o.bounds.sketch, 'sketch') };   // 0.16 MW.1242
  if (type === 'sheetloft') for (const k of ['a', 'b']) if (typeof o[k] === 'string') o[k] = idOf(part, o[k], 'sketch');   // MW.1431: the two profiles
  if (type === 'sketch' || type === 'mirror') { if (o.plane !== undefined) o.plane = planeRefOf(o.plane, part, ctx); }
  if ((type === 'extrude' || type === 'hole') && o.startFace !== undefined && o.startFace !== null) o.startFace = planeRefOf(o.startFace, part, ctx);   // 0.13 MW.6
  if (type === 'hole' && o.nutSlot !== undefined && o.nutSlot !== null) o.nutSlot = planeRefOf(o.nutSlot, part, ctx);   // 0.15 MW.741
  if (type === 'lpattern' && o.dir !== undefined) o.dir = dirRefOf(o.dir, part);
  if (type === 'lpattern' && typeof o.dir2 === 'string') o.dir2 = dirRefOf(o.dir2, part);
  // MW.1575: a gap written by a person or an assistant is never negative (the stored sign only turns the row)
  if (type === 'lpattern' && o.spacingIs === 'gap' && [o.spacing, o.spacing2, o.layerSpacing].some((v) => typeof v === 'number' && v < 0)) bad(gt('pattern.gapform.err.negative'));
  if (type === 'lpattern' && o.layerDir !== undefined && o.layerDir !== null) { o.layerDir = dirRefOf(o.layerDir, part); o.layerDirOwn = true; }   // MW.1020, MW.1319: also with a second direction
  if (type === 'extrude' && o.dir !== undefined && o.dir !== null) o.dir = dirRefOf(o.dir, part);   // 0.14 MW.549
  if (type === 'cpattern' && o.axis !== undefined) o.axis = dirRefOf(o.axis, part);
  if (type === 'revolve' && o.axis !== undefined && o.axis !== null && typeof o.axis === 'object') o.axis = dirRefOf(o.axis, part);
  const deep = (x) => {   // a feature named inside a path, a section or a reference ({ sketch: 'Sketch2' }, { feature: 'Plane1' }) becomes its id
    if (Array.isArray(x)) x.forEach(deep);
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) {
      if ((k === 'sketch' || k === 'feature') && typeof v === 'string' && !part.features.some((f) => f.id === v)) { const hit = part.features.filter((f) => f.name === v); if (hit.length === 1) x[k] = hit[0].id; }
      else deep(v);
    }
  };
  for (const k of ['path', 'guide', 'sections', 'rails', 'centerline', 'planes', 'points', 'bodies', 'binormal', 'upto', 'startFace', 'nutSlot', 'vertex', 'neutral', 'pull', 'axis', 'dir', 'plane', 'turn']) if (o[k] && typeof o[k] === 'object') deep(o[k]);
  if (type === 'member' && Array.isArray(o.segs)) o.segs = o.segs.map((g, i) => memberSegOf(part, g, i));
  if (Array.isArray(o.edges)) o.edges = o.edges.map((e) => edgeRefOf(e, ctx));
  if ((type === 'fillet' || type === 'chamfer') && o.sheetCornersOf !== undefined) sheetCornerInputs(part, o, ctx);   // MW.1578
  if ((type === 'shell' || type === 'draft' || type === 'defeature' || type === 'cornerrelief' || type === 'knurl' || type === 'emboss' || type === 'scaleface' || type === 'moveface' || type === 'splitface' || type === 'resizehole' || type === 'reblend' || type === 'offsetface' || type === 'mergefaces' || type === 'lpattern' || type === 'cpattern') && Array.isArray(o.faces)) o.faces = o.faces.map((f) => faceRefOf(f, ctx));
  if (type === 'draft' && o.neutral !== undefined) o.neutral = planeRefOf(o.neutral, part, ctx);
  if (type === 'moveface' && o.turn?.axis?.edge) o.turn = { ...o.turn, axis: { edge: edgeRefOf(o.turn.axis.edge, ctx) } };   // MW.1494
  // MW.1672: a curved face marks the step, so an older PartCraft says the file is newer (the file holds only the face's name)
  if (type === 'moveface' && Array.isArray(o.faces) && !o.copy && o.faces.some((r) => ctx.regen()?.faces?.some((x) => x.name === r.name && x.type !== 'plane'))) o.curved = true;
  if (type === 'moveface' && o.dir?.edge) o.dir = { edge: edgeRefOf(o.dir.edge, ctx) };
  if (type === 'moveface' && o.dir?.v) delete o.distance;
  if (type === 'splitface' && o.tool?.kind === 'face') o.tool = { kind: 'face', face: faceRefOf(o.tool.face, ctx) };   // 0.15 MW.820
  return o;
}

// ---------------------------------------------------------------- checking an edited copy

/** The checked part (readPart: the limits of opening a file). Throws Error in words. */
export function validate(part) {
  return P.readPart(JSON.parse(JSON.stringify(part)));
}
/** After an add or edit: every input the caller gave must be one the reader kept (or one the kind starts with). */
function unknownInputs(part, f, given) {
  const ok = validate(part).features.find((g) => g.id === f.id);
  const defaults = (() => { const t = P.newPart('d'); return P.addFeature(t, f.type); })();
  const bads = Object.keys(given).filter((k) => given[k] !== undefined && given[k] !== null && given[k] !== false && given[k] !== 0 && given[k] !== '' && !(k in ok) && !(k in defaults));
  if (bads.length) bad('"' + bads.join('", "') + '" ' + (bads.length > 1 ? 'are' : 'is') + ' not ' + (bads.length > 1 ? 'inputs' : 'an input') + ' of a ' + f.type + ' (' + [...new Set([...Object.keys(defaults), ...Object.keys(ok)])].filter((k) => !HIDE.has(k)).join(', ') + ').');
}
function nameFree(part, name, self = null) {
  const n = String(name).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!n || n.length > 60) bad('A name is 1 to 60 characters.');
  if (part.features.some((f) => f !== self && f.name === n)) bad('A feature is already named "' + n + '".');
  return n;
}
function applyEquations(part, eq, fid) {
  if (!eq || !Object.keys(eq).length) return [];
  const p = part.params ? PR.cloneParams(part.params) : PR.emptyParams();
  for (const [field, expr] of Object.entries(eq)) {
    const key = fid + '.' + field;
    const r = PR.setLink(p, PP.partAdapter, part, key, String(expr));
    if (!r.ok) bad('"' + field + '" = ' + expr + ': ' + r.error);
  }
  part.params = p;
  const r = PP.applyPartParams(part);
  return r.errors || [];
}

// ---------------------------------------------------------------- the one runner for every edit

/** Run an edit as ONE undo step and rebuild; refuse (and undo) when it leaves a feature failing that was not before, unless allow_failure. */
async function runEdit(ctx, { label, apply, allow = false, strict = true }) {
  ctx.check?.();
  await ctx.built();
  const before = troubles(ctx.part(), ctx.regen());
  const trial = clone(ctx.part());
  const probe = apply(trial, true);   // throws in words; nothing of the real part has been touched
  validate(trial);
  let result = null;
  ctx.commit(ctx.prefix + label, () => { result = apply(ctx.part(), false); });
  await ctx.built();
  const part = ctx.part(), regen = ctx.regen();
  const now = troubles(part, regen);
  const fresh = [...now].filter(([id]) => !before.has(id));
  if (strict && fresh.length && !allow) {
    const why = fresh.map(([id, m]) => trouble(part, id, m)).slice(0, 3).join(' ');
    await ctx.revert();
    await ctx.built();
    bad(why + ' Nothing was changed. Pass allow_failure to keep a failing feature.');
  }
  void probe;
  return { ...result, undo: ctx.prefix + label, failing: [...now].map(([id, m]) => ({ id, name: part.features.find((f) => f.id === id)?.name, message: m.message || m.status })), solid: solidOf(regen) };
}

/** 0.16 MW.1123: after a configuration is saved it is built off to the side (the open part is not touched): the answer says builds true / false
 * (with fails: { feature, message }), or builds null when this context has no builder. The row stays saved when it does not build. */
async function saveConfigChecked(ctx, a, save) {
  const out = await save();
  const name = CF.cleanName(a.name), part = ctx.part(), row = (part.configs?.rows || []).find((r) => r.name === name);
  if (!ctx.buildPart || !row) return { ...out, builds: null, note: 'The row was saved; whether the part builds with it could not be tried here.' };
  const res = await rowBuilds(part, row, { build: ctx.buildPart });
  noteTried(part, row, res);   // MW.1760
  if (res.ok) return { ...out, builds: true };
  return { ...out, builds: false, fails: { feature: res.feature || null, message: res.message }, note: 'The configuration was saved, but the part does not build with it: change the values or turn the feature off, then save it again.' };
}

const ALLOW = { allow_failure: { type: 'boolean', default: false, description: 'Keep the change even when a feature then fails to build (it is listed in failing). Default false: a change that breaks a feature is undone and the reason returned.' } };

// ---------------------------------------------------------------- sketch building

const POINT2 = { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 };
const ENTITY_SCHEMA = { type: 'object', additionalProperties: false, properties: {
  type: { type: 'string', enum: ['line', 'rect', 'circle', 'arc', 'point', 'polyline'], description: 'line (from, to) · rect (corner + opposite, or corner + width + height) · circle (center, radius) · arc (center, start, end: counter-clockwise from start; end sets the direction) · point (at) · polyline (points, closed).' },
  name: { type: 'string', maxLength: 40, description: 'A name to refer to it in dimensions and constraints: "name", and its parts "name.start", "name.end", "name.center" (a line, arc, circle), rect: "name.bottom", "name.right", "name.top", "name.left", "name.p1" … "name.p4" (its corners), polyline: "name.1", "name.2" …' },
  construction: { type: 'boolean', description: 'A construction entity: not part of the profile.' },
  from: POINT2, to: POINT2, corner: POINT2, opposite: POINT2, width: { type: 'number' }, height: { type: 'number' },
  center: POINT2, radius: { type: 'number', minimum: 1e-6 }, start: POINT2, end: POINT2, at: POINT2,
  points: { type: 'array', items: POINT2, minItems: 2, maxItems: 500 }, closed: { type: 'boolean' },
} };
const DIM_SCHEMA = { type: 'object', additionalProperties: false, required: ['type', 'refs'], properties: {
  type: { type: 'string', enum: S.DIMENSIONS, description: 'distance (a line\'s length, or two points, or a point and a line; with a circle or arc also point, line or circle to it, where side says for each ref "center", "near" or "far" edge; hdistance and vdistance take a point or a circle and a circle) · hdistance · vdistance · radius · diameter · arclength (one arc, length along it) · angle (two lines, degrees) · major · minor (ellipses).' },
  refs: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 3, description: 'Names given to entities (or their ids): a line "a", two points "a.start" "b.end", a circle "c"; "origin" is the sketch\'s own origin point.' },
  value: { type: 'number', description: 'The value in mm or degrees; omit to keep what is drawn.' },
  side: { type: 'array', items: { type: 'string', enum: ['center', 'near', 'far'] }, minItems: 2, maxItems: 2, description: 'A distance, hdistance or vdistance to a circle or arc: for each ref, in the order of refs, the part measured to (near and far edge as seen from the other ref); omit for centers.' },
  equation: { type: 'string', maxLength: 1000, description: 'An expression of the part\'s parameters that drives this dimension ("width / 2"); params_list shows the parameters.' },
  driven: { type: 'boolean', description: 'A reference dimension: it measures, it drives nothing.' },
} };
const REL_SCHEMA = { type: 'object', additionalProperties: false, required: ['type', 'refs'], properties: {
  type: { type: 'string', enum: S.RELATIONS, description: 'The relations the solver has (a ref "origin" is the sketch\'s origin point): coincident, horizontal, vertical, parallel, perpendicular, collinear, tangent, curvature, equal, concentric, midpoint, symmetric, fix.' },
  refs: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 3 },
} };

const xy = (v, what) => { if (!Array.isArray(v) || v.length !== 2 || !v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e6)) bad(what + ' must be [x, y] in millimetres.'); return [v[0], v[1]]; };

/** Add entities, dimensions and relations to sketch `sk` from the tool's lists; returns { aliases, equations: [{ constraint, expr }] }. */
export function drawInto(sk, spec, aliases = new Map(Object.entries(sk.names || {}).filter(([, id]) => S.byId(sk, id)))) {
  const eqs = [];
  const endpoints = () => sk.entities.filter((e) => e.type === 'line' || e.type === 'arc').flatMap((e) => (e.type === 'line' ? [e.p1, e.p2] : [e.s, e.e]));
  const meet = (p) => { for (const id of endpoints()) { const q = S.pointXY(sk, id); if (q && Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-9) return id; } return p; };   // joins ends that meet, as the drawing tools do
  const name = (n, id) => { if (n === undefined) return; if (aliases.has(n)) bad('Two entities are named "' + n + '".'); aliases.set(n, id); };
  for (const e of spec.entities || []) {
    const opts = e.construction ? { construction: true } : {};
    if (e.type === 'line') { const r = S.addLine(sk, meet(xy(e.from, 'from')), meet(xy(e.to, 'to')), opts); name(e.name, r.id); if (e.name) { name(e.name + '.start', r.p1); name(e.name + '.end', r.p2); } }
    else if (e.type === 'rect') {
      const a = xy(e.corner, 'corner');
      const b = e.opposite ? xy(e.opposite, 'opposite') : (typeof e.width === 'number' && typeof e.height === 'number' ? [a[0] + e.width, a[1] + e.height] : bad('A rect needs "opposite", or "width" and "height".'));
      if (a[0] === b[0] || a[1] === b[1]) bad('A rect needs a width and a height that are not zero.');
      const r = S.addRect(sk, a, b, opts);
      if (e.name) { ['bottom', 'right', 'top', 'left'].forEach((w, i) => { name(e.name + '.' + w, r.lines[i]); name(e.name + '.p' + (i + 1), S.byId(sk, r.lines[i]).p1); }); name(e.name, r.lines[0]); }
    } else if (e.type === 'circle') { const r = S.addCircle(sk, xy(e.center, 'center'), e.radius, opts); name(e.name, r.id); if (e.name) name(e.name + '.center', r.c); }
    else if (e.type === 'arc') {
      const c = xy(e.center, 'center'), s = xy(e.start, 'start'), en = xy(e.end, 'end');
      if (Math.hypot(s[0] - c[0], s[1] - c[1]) < 1e-9) bad('An arc\'s start cannot be at its center.');
      const r = S.addArc(sk, c, meet(s), en, opts); name(e.name, r.id); if (e.name) { name(e.name + '.center', r.c); name(e.name + '.start', r.s); name(e.name + '.end', r.e); }
    } else if (e.type === 'point') { const id = S.addPoint(sk, ...xy(e.at, 'at'), opts); name(e.name, id); }
    else if (e.type === 'polyline') {
      const pts = (e.points || []).map((p) => xy(p, 'a point of the polyline'));
      const n = e.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < n; i++) { const r = S.addLine(sk, meet(pts[i]), meet(pts[(i + 1) % pts.length]), opts); name(e.name ? e.name + '.' + (i + 1) : undefined, r.id); }
    } else bad('An entity is a line, rect, circle, arc, point or polyline.');
  }
  const ref = (t) => { const s = String(t); if (aliases.has(s)) return aliases.get(s); if (s === 'origin') return S.ORIGIN; if (s === S.ORIGIN || S.byId(sk, s)) return s; return bad('"' + s + '" is not an entity of this sketch (a name given in entities, or an id).'); };
  for (const r of spec.constraints || []) { if (!S.RELATIONS.includes(r.type)) bad('"' + r.type + '" is not a relation the solver has.'); try { const ids = r.refs.map(ref); if ((r.type === 'horizontal' || r.type === 'vertical') && alignMany(sk, ids)) addAlign(sk, r.type, ids); else S.addConstraint(sk, r.type, ids); } catch (e) { bad(r.type + ' ' + r.refs.join(' ') + ': ' + e.message); } }
  for (const d of spec.dimensions || []) {
    if (!S.DIMENSIONS.includes(d.type)) bad('"' + d.type + '" is not a dimension.');
    let c;
    try { c = S.addConstraint(sk, d.type, d.refs.map(ref), d.value, { ...(d.driven ? { driven: true } : {}), ...(Array.isArray(d.side) ? { side: d.side } : {}) }); } catch (e) { bad(d.type + ' ' + d.refs.join(' ') + ': ' + e.message); }
    if (d.equation) { if (d.driven) bad('A reference dimension cannot be driven by an equation.'); eqs.push({ constraint: c.id, expr: d.equation }); }
  }
  rememberNames(sk, aliases);
  return { aliases, equations: eqs };
}
/** FX.1029: the names given in sketch_add / sketch_edit stay with the sketch (sk.names: name → id), so a later call (a member's segs[].line) can use them. */
function rememberNames(sk, aliases) {
  const names = Object.fromEntries(Object.entries(sk.names || {}).filter(([, id]) => S.byId(sk, id)));
  for (const [n, id] of aliases) if (n !== 'origin' && n.length <= 80 && Object.keys(names).length < 2000) names[n] = id;
  if (Object.keys(names).length) sk.names = names;
}
/** MW.1613: an id, or a name given to entities when the sketch was drawn (a rect's name stands for its four lines) → ids. */
function namedIds(sk, ref) {
  const names = sk.names || {};
  const sides = ['bottom', 'right', 'top', 'left'].map((w) => names[ref + '.' + w]);
  if (sides.every(Boolean)) return sides;
  return [Object.hasOwn(names, ref) ? names[ref] : ref];
}
/** MW.1613: a dimension by its id, its label ("D2"), or the name of the one entity it measures ("hole" → its radius or diameter). */
function dimensionId(sk, sketchName, key) {
  const dims = sk.constraints.filter((c) => S.CONSTRAINTS[c.type]?.dim && !c.driven);
  if (dims.some((c) => c.id === key)) return key;
  const label = /^D([1-9]\d{0,3})$/.exec(key);
  if (label && !Object.hasOwn(sk.names || {}, key)) return dims[Number(label[1]) - 1]?.id ?? key;
  if (Object.hasOwn(sk.names || {}, key)) {
    const ids = namedIds(sk, key), hit = dims.filter((c) => c.refs.length === 1 && ids.includes(c.refs[0]));
    if (hit.length === 1) return hit[0].id;
    if (hit.length > 1) bad('Several dimensions of ' + sketchName + ' measure "' + key + '"; give the dimension\'s label (D1, D2 …).');
  }
  return key;
}
function settle(sk, what) {
  const r = solveSketch(sk);
  if (!r.ok || r.status === 'over') bad(what + ' cannot be solved' + (r.conflicts.length ? ' (conflicting: ' + [...new Set([...r.conflicts, ...r.redundant])].join(', ') + ')' : '') + '. Remove or change a relation or dimension.');
  return r;
}
const SKETCH_PROPS = { entities: { type: 'array', items: ENTITY_SCHEMA, maxItems: 2000 }, dimensions: { type: 'array', items: DIM_SCHEMA, maxItems: 500 }, constraints: { type: 'array', items: REL_SCHEMA, maxItems: 1000 } };

// ---------------------------------------------------------------- the tools

/** 0.16 MW.1573: one link of feature_get, with the names of the faces and edges it follows (the words of the card). */
const linkRow = (part, regen, { id, why, refs }) => ({ id, name: P.featureById(part, id)?.name, why, ...(refs.length ? { names: [...new Set(nameRefs(part, regen, refs).map((r) => r.label))] } : {}) });

const FEATURE_TYPES = () => Object.keys(P.FEATURE_LABELS).filter((k) => k !== 'sketch');

export const TOOL_DEFS = [
  // ------------------------------------------------ reading
  { name: 'features_list', group: 'read', untrusted: true, title: 'List features',
    description: 'The feature history in order: id, index, name, type, state (ok, failed with its message, skipped, suppressed, rolled back), suppressed, and with inputs: true each feature\'s inputs. Also says where the rollback bar is.',
    inputSchema: obj({ inputs: { type: 'boolean', default: false, description: 'Include each feature\'s inputs (long texts and meshes are named, not copied).' } }),
    exec: async (ctx, a) => { ctx.check?.(); await ctx.built(); const part = ctx.part(); return { features: featureRowsFull(part, ctx.regen(), a), built: P.builtCount(part), rollback: part.rollback }; } },
  { name: 'feature_get', group: 'read', untrusted: true, title: 'One feature in full',
    description: 'One feature in full: type, name, state and message, every input (a sketch with its geometry), the features it needs and the ones that need it (with names: the faces and edges it follows), and the numbers an equation can drive (key "f3.depth"). ' + FEATURE_REF,
    inputSchema: obj({ feature: { type: 'string', description: FEATURE_REF } }, ['feature']),
    exec: async (ctx, a) => {
      ctx.check?.(); await ctx.built();
      const part = ctx.part(), regen = ctx.regen(), f = featureOf(part, a.feature);
      const keys = [...PP.partAdapter.targets(part)].filter(([, t]) => t.feature === f.id).map(([key, t]) => ({ key, label: t.label, value: r6(t.get()), ...(PP.linkOf(part, key) ? { driven: PP.linkOf(part, key).expr } : {}) }));
      return { id: f.id, index: part.features.indexOf(f), name: f.name, type: f.type, label: P.FEATURE_LABELS[f.type] || f.type, suppressed: !!f.suppressed, ...stateOf(part, regen, f),
        inputs: compactInputs(f, true), needs: linksOf(part, f).map((l) => linkRow(part, regen, l)), neededBy: usedBy(part, f.id).map((l) => linkRow(part, regen, l)), numbers: keys };
    } },
  { name: 'feature_kinds', group: 'read', title: 'Kinds of feature',
    description: 'Every kind of feature the history holds (the types feature_add takes): its label, whether only the exact kernel builds it (the mesh kernel then reports it failing, or builds it approximately), and the inputs it starts with.',
    inputSchema: obj({}), exec: async () => ({ kinds: kindRows() }) },
  { name: 'sketches_list', group: 'read', untrusted: true, title: 'List sketches',
    description: 'The sketches of the history: id, name, plane, how many entities, dimensions and relations, whether the solver has it fully fixed, and which features use it.',
    inputSchema: obj({}), exec: async (ctx) => { ctx.check?.(); await ctx.built(); return { sketches: sketchRows(ctx.part(), ctx.regen()) }; } },
  { name: 'sketch_get', group: 'read', untrusted: true, title: 'One sketch in full',
    description: 'One sketch: its plane, every entity with coordinates (mm, in the sketch plane), its dimensions (with the key an equation can drive) and relations, and the solver\'s verdict (status, freedom left). ' + FEATURE_REF,
    inputSchema: obj({ sketch: { type: 'string', description: 'The sketch feature\'s id or name.' } }, ['sketch']),
    exec: async (ctx, a) => { ctx.check?.(); await ctx.built(); const part = ctx.part(), f = featureOf(part, a.sketch, 'sketch'); if (f.type !== 'sketch') bad(f.name + ' is not a sketch.'); return sketchDetail(f, ctx.regen()); } },
  { name: 'configs_list', group: 'read', untrusted: true, title: 'List configurations',
    description: 'The configurations (named rows of parameter values, and features they turn off), the active one, whether the current values match it, and which parameters can be set in a row.',
    inputSchema: obj({}), exec: async (ctx) => { ctx.check?.(); return configRows(ctx.part()); } },
  { name: 'bodies_list', group: 'read', untrusted: true, title: 'Bodies of the solid',
    description: 'The separate bodies of the built solid, biggest first: volume (mm³), surface area, center of mass, bounding box and size, and the mass in grams when the part has a material. From the triangle mesh; model Y up.',
    inputSchema: obj({}), exec: async (ctx) => { ctx.check?.(); await ctx.built(); return { bodies: bodiesOf(ctx.part(), ctx.regen()), material: ctx.part().material ? ctx.part().material.name : null }; } },
  { name: 'names_list', group: 'read', untrusted: true, title: 'Faces, edges and bodies by name',
    description: 'The names of the built solid: parts, bodies, faces ("Extrude1.end", "Extrude1.side:L1") and edges (the two faces each lies between, "Extrude1.end | Extrude1.side:L1"), the same names the view shows on hover. Each face and edge carries its ref ({ name, at } or { faces, at }), which a feature takes as an input.',
    inputSchema: obj({ face: { type: 'string', description: 'Look up one face by name instead: returns { name, ref }.' }, edge: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 2, description: 'Look up the edge between these two faces instead: returns { name, ref }.' }, at: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'A point near the one meant, when several faces or edges share the name.' } }),
    exec: async (ctx, a = {}) => {
      ctx.check?.(); await ctx.built();
      const part = ctx.part(), regen = ctx.regen();
      if (a.face === undefined && a.edge === undefined) return namesOf(part, regen);
      try {
        const say = namer(part);
        if (a.face !== undefined) { const ref = faceByName(part, regen, a.face, a.at); return { name: say(ref.name), ref }; }
        const ref = edgeByNames(part, regen, a.edge[0], a.edge[1], a.at);
        return { name: edgeLabel(say, ref), ref };
      } catch (e) { return bad(e.message); }
    } },
  { name: 'faces_list', group: 'read', untrusted: true, title: 'Pickable faces',
    description: 'The faces of the built solid you can pick (for a sketch plane, a shell, a draft): handle ("F3"), ref ({ name, at }: what the history stores), type (plane, cylinder …), area, centroid, normal (flat faces; points out of the solid), axis and radius (round ones). Choose by geometry: facing: [0,0,1] keeps faces whose normal points that way. Handles are positions in the current build and stay valid until the next edit; the ref is re-found by name after a rebuild, so it survives a parameter change but not a change that removes the feature or sketch line the name is made from. Find by rule: where takes the rule words of Select by rule (top, bottom, sides, facing, flat, round, largest, smallest, at, area, beside; joined with and, or, not, brackets), e.g. { where: "flat and facing +x", one: true } or { where: "beside top and round" }; feature keeps the faces made by one feature (id or name); one: true refuses unless exactly one matches and names every candidate (up to 20); count is the number matched before limit. Without the mesh (Node, CLI) `sharp` judges flat faces only.',
    inputSchema: obj({ where: { type: 'string', maxLength: 300, description: 'A rule, the words after "faces where" in Select by rule.' }, feature: { type: 'string', description: 'A feature id or name: only the faces it made.' }, one: { type: 'boolean', description: 'Exactly one must match, else refused with the candidates named.' }, type: { type: 'string', enum: ['plane', 'cylinder', 'cone', 'sphere', 'torus', 'thread', 'other'], description: 'Only faces of this surface type.' }, facing: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'Only flat faces whose outward normal points this way (within about 2.5 degrees).' }, limit: { type: 'integer', minimum: 1, maximum: 2000, default: 200 } }),
    exec: async (ctx, a) => { ctx.check?.(); await ctx.built(); return queryOf('faces', ctx.part(), ctx.regen(), a); } },
  { name: 'edges_list', group: 'read', untrusted: true, title: 'Pickable edges',
    description: 'The edges of the built solid you can pick (for a fillet or a chamfer): handle ("E7"), ref ({ faces: [name, name], at }: what the history stores), type (line, circle …), length, midpoint, direction (straight edges) and center, normal, radius (circles). face: a face name keeps the edges around it. Same handle and survival rules as faces_list: an edge is re-found after a rebuild by its two face names, nearest its point. Find by rule: where takes the rule words of Select by rule (sharp, tangent, vertical, horizontal, parallel, round, straight, length, of <face rule>, outer, inner, convex, concave; joined with and, or, not, brackets), e.g. { where: "round and of top" } or { where: "straight and not vertical", feature: "Extrude1" }; feature keeps the edges made by one feature (id or name); one: true refuses unless exactly one matches and names every candidate (up to 20); count is the number matched before limit. Without the mesh (Node, CLI) `sharp` judges flat edges only.',
    inputSchema: obj({ where: { type: 'string', maxLength: 300, description: 'A rule, the words after "edges where" in Select by rule.' }, feature: { type: 'string', description: 'A feature id or name: only the edges it made.' }, one: { type: 'boolean', description: 'Exactly one must match, else refused with the candidates named.' }, type: { type: 'string', enum: ['line', 'circle', 'arc', 'curve'], description: 'Only edges of this type.' }, face: { type: 'string', description: 'Only edges of the face with this name ("f2.end").' }, limit: { type: 'integer', minimum: 1, maximum: 2000, default: 400 } }),
    exec: async (ctx, a) => { ctx.check?.(); await ctx.built(); return queryOf('edges', ctx.part(), ctx.regen(), a); } },
  { name: 'part_rebuild', group: 'read', title: 'Rebuild',
    description: 'Rebuild the part from its history and return the state of every feature (ok, failed with its message, skipped, suppressed, rolled back) and the solid. Changes nothing in the file.',
    inputSchema: obj({}), exec: async (ctx) => { ctx.check?.(); if (ctx.rebuild) await ctx.rebuild(); await ctx.built(); const part = ctx.part(); return { features: featureRowsFull(part, ctx.regen()), failing: [...troubles(part, ctx.regen())].map(([id, m]) => ({ id, name: P.featureById(part, id)?.name, message: m.message || m.status })), solid: solidOf(ctx.regen()) }; } },

  { name: 'material_set', group: 'edit', rollbackPreview: true, title: 'Set the material',
    description: 'Give the part a material, or one body a material of its own (body); the mass, the bodies list and the title block follow. material: one of PartCraft\'s own names (a name it does not have is refused with the list), or any name together with density. "" takes the material away: a body then has the part\'s again.',
    inputSchema: obj({ material: { type: 'string', maxLength: 60 }, density: { type: 'number', exclusiveMinimum: 0, maximum: MAX_DENSITY, description: 'g/cm³ (steel 7.85).' },
      body: { type: 'string', maxLength: 300, description: 'A body\'s id or name; left out: the part.' } }, ['material']),
    exec: async (ctx, a) => {
      const name = a.material.trim(), preset = MATERIALS.find((m) => m.name.toLowerCase() === name.toLowerCase());
      if (!name && a.density !== undefined) bad('A density needs a material name.');
      if (name && !preset && a.density === undefined) bad('There is no material "' + name + '". Give its density too, or use one of: ' + MATERIALS.map((m) => m.name).join(', ') + '.');
      const material = name ? readMaterial({ name: preset ? preset.name : name, density: a.density ?? preset.density }) : null;
      return runEdit(ctx, { label: 'set material', apply: (part) => {
        const body = a.body === undefined ? null : bodyIdOf(part, ctx.regen(), a.body);
        if (body) setBodyMaterial(part, body, material);
        else if (material) part.material = material; else delete part.material;
        return { material, ...(body ? { body } : {}) };
      } });
    } },

  // ------------------------------------------------ editing: features
  { name: 'sketch_add', group: 'edit', rollbackPreview: true, title: 'Add a sketch',
    description: 'Add a sketch to the history, on a plane, with lines, rectangles, circles, arcs and points, dimensions and the relations the solver has. Entities that start where another line or arc ends are joined to it. Give entities names to refer to them in dimensions and relations. The sketch is solved; one that cannot be solved is refused. One undo step.',
    inputSchema: obj({ plane: { description: 'Where the sketch sits: "front" (x-y), "top", "right", a face (handle "F3" from faces_list, or a name such as "f2.end"), or a plane feature\'s name.', anyOf: [{ type: 'string' }, { type: 'object' }] },
      name: { type: 'string', maxLength: 60, description: 'The feature\'s name (default Sketch1, Sketch2 …).' }, ...SKETCH_PROPS, ...ALLOW }, ['plane']),
    exec: async (ctx, a) => {
      let made = null;
      const r = await runEdit(ctx, { label: 'add sketch', allow: a.allow_failure, strict: false, apply: (part) => {
        const sk = S.newSketch();
        const { equations } = drawInto(sk, a);
        const solve = settle(sk, 'The sketch');
        const f = P.addFeature(part, 'sketch', { plane: planeRefOf(a.plane, part, ctx), sketch: sk });
        if (a.name !== undefined) f.name = nameFree(part, a.name, f);
        const eq = {}; for (const e of equations) eq[e.constraint] = e.expr;
        const errors = applyEquations(part, eq, f.id);
        made = { id: f.id, name: f.name, status: solve.status, freedom: solve.dof, ...(errors.length ? { equationErrors: errors } : {}) };
        return { feature: made };
      } });
      return r;
    } },
  { name: 'sketch3d_add', group: 'edit', rollbackPreview: true, title: 'Add a 3D sketch',
    description: 'Add a sketch in space to the history: points at x, y, z (mm) and lines, splines, arcs (counter-clockwise about normal from one point to another round a center point) and circles between them, with relations: coincident, fixed, alongx, alongy, alongz, parallel, perpendicular, equal, distance (mm), angle (degrees), onplane (needs plane), online, midpoint, tangentend (a line and the end side of a spline that starts at one of its points), and for arcs and circles: radius (mm), diameter (mm), arclength (mm along an arc; a circle has none), equalradius, concentric, oncurve (a point on an arc or circle), tangent (a line and an arc or circle, or two arcs sharing an end), onplane, normalx, normaly, normalz. A spline is shaped by its control points (3 to 50); a side of its control polygon, named { spline, side } (side from 0), is taken wherever a line is. Its connected lines, splines and arcs (or a circle) can be the path of a sweep or pipe. mirror copies points and lines about a plane; pattern repeats them in a line (direction, n, step; optional direction2, n2, step2) or round an axis (axis, through, n, angle, total). Copies stay tied to their originals; n counts the original. It is solved; relations that cannot be met are refused. One undo step.',
    inputSchema: obj({
      points: { type: 'array', maxItems: 500, items: obj({ name: { type: 'string', maxLength: 40 }, at: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 } }, ['name', 'at']) },
      lines: { type: 'array', maxItems: 500, items: obj({ name: { type: 'string', maxLength: 40 }, from: { type: 'string', description: 'A point name.' }, to: { type: 'string', description: 'A point name.' }, construction: { type: 'boolean' } }, ['from', 'to']) },
      splines: { type: 'array', maxItems: 50, items: obj({ name: { type: 'string', maxLength: 40 }, points: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 50, description: 'Control point names, in order.' }, closed: { type: 'boolean' }, construction: { type: 'boolean' } }, ['name', 'points']) },
      arcs: { type: 'array', maxItems: 200, items: obj({ name: { type: 'string', maxLength: 40 }, center: { type: 'string', description: 'A point name.' }, from: { type: 'string', description: 'A point name.' }, to: { type: 'string', description: 'A point name.' }, normal: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'The arc turns counter-clockwise about this direction.' }, construction: { type: 'boolean' } }, ['center', 'from', 'to', 'normal']) },
      circles: { type: 'array', maxItems: 200, items: obj({ name: { type: 'string', maxLength: 40 }, center: { type: 'string', description: 'A point name.' }, radius: { type: 'number', description: 'mm.' }, normal: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 }, construction: { type: 'boolean' } }, ['center', 'radius', 'normal']) },
      constraints: { type: 'array', maxItems: 1000, items: obj({ type: { type: 'string', enum: Object.keys(S3.TYPES).filter((k) => !S3.TYPES[k].tie) }, refs: { type: 'array', items: { anyOf: [{ type: 'string' }, obj({ spline: { type: 'string' }, side: { type: 'integer', minimum: 0 } }, ['spline', 'side'])] }, minItems: 1, maxItems: 2, description: 'Point or line names, or a polygon side { spline, side }.' }, value: { type: 'number' }, plane: { description: 'For onplane: "front", "top", "right" or a plane feature\'s name.', anyOf: [{ type: 'string' }, { type: 'object' }] } }, ['type', 'refs']) },
      mirror: { type: 'array', maxItems: 50, items: obj({ of: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 500, description: 'Point or line names.' }, plane: { description: '"front", "top", "right", a plane feature\'s name or a flat face.', anyOf: [{ type: 'string' }, { type: 'object' }] } }, ['of', 'plane']) },
      pattern: { type: 'array', maxItems: 50, items: obj({ of: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 500, description: 'Point or line names.' }, kind: { type: 'string', enum: ['linear', 'circular'] },
        direction: { type: 'string', description: 'Linear: "x", "y", "z" or a line name.' }, n: { type: 'integer', minimum: 2, maximum: 200, description: 'Copies including the original.' }, step: { type: 'number', description: 'Linear: spacing in mm.' },
        direction2: { type: 'string' }, n2: { type: 'integer', minimum: 1, maximum: 200 }, step2: { type: 'number' },
        axis: { type: 'string', description: 'Circular: "x", "y", "z" or a line name.' }, through: { type: 'string', description: 'Circular about x, y or z: the point name the axis goes through (default the origin).' },
        angle: { type: 'number', description: 'Degrees (default 360).' }, total: { type: 'boolean', description: 'angle is the total angle (default), else the angle between copies.' } }, ['of', 'kind', 'n']) },
      name: { type: 'string', maxLength: 60, description: 'The feature\'s name.' }, ...ALLOW }, ['points']),
    exec: async (ctx, a) => runEdit(ctx, { label: 'add 3D sketch', allow: a.allow_failure, apply: (part) => {
      const sk = S3.newSketch3d(), ids = new Map();
      const named = (n) => ids.get(n) || bad('There is no point or line named "' + n + '".');
      const keep = (n, id) => { if (ids.has(n)) bad('The name "' + n + '" is used twice.'); ids.set(n, id); };
      for (const p of a.points || []) {
        if (!Array.isArray(p.at) || p.at.length !== 3 || !p.at.every((v) => Number.isFinite(v) && Math.abs(v) <= 1e7)) bad('A point is at [x, y, z] in mm.');
        keep(p.name, S3.addPoint(sk, p.at));
      }
      for (const l of a.lines || []) {
        const from = named(l.from), to = named(l.to);
        if (S3.kindOf(sk, from) !== 'point' || S3.kindOf(sk, to) !== 'point' || from === to) bad('A line joins two different points.');
        const id = S3.addLine(sk, from, to, l.construction === true);
        if (l.name) keep(l.name, id);
      }
      for (const c of a.splines || []) {
        const id = S3.addSpline(sk, (c.points || []).map(named), { closed: c.closed === true, construction: c.construction === true });
        if (!id) bad('A spline takes 3 to 50 different control points.');
        keep(c.name, id);
      }
      const normalOf = (v) => {
        if (!Array.isArray(v) || v.length !== 3 || !v.every((x) => Number.isFinite(x)) || !(Math.hypot(...v) > 1e-9)) bad('A normal is a direction [x, y, z] that is not zero.');
        return v;
      };
      const pointNamed = (n) => { const id = named(n); if (S3.kindOf(sk, id) !== 'point') bad('"' + n + '" is not a point.'); return id; };
      for (const c of a.arcs || []) {
        const ctr = pointNamed(c.center), from = pointNamed(c.from), to = pointNamed(c.to), n = normalOf(c.normal), l = Math.hypot(...n);
        const id = S3.addArc(sk, ctr, from, to, n, { construction: c.construction === true });
        if (!id) bad('An arc takes a center and two different end points.');
        const at = (p) => { const q = S3.byId(sk, p); return [q.x, q.y, q.z]; }, o = at(ctr);
        const [u, v] = [from, to].map((p) => at(p).map((x, k) => x - o[k]));
        const off = (w) => Math.abs(w[0] * n[0] + w[1] * n[1] + w[2] * n[2]) / l;
        if (!(Math.hypot(...u) > 1e-9) || Math.abs(Math.hypot(...u) - Math.hypot(...v)) > 0.01 || off(u) > 0.01 || off(v) > 0.01) bad('The ends of an arc are at one distance from its center, in the plane square to its normal.');
        if (c.name) keep(c.name, id);
      }
      for (const c of a.circles || []) {
        const id = S3.addCircle(sk, pointNamed(c.center), c.radius, normalOf(c.normal), { construction: c.construction === true });
        if (!id) bad('A circle takes a center point and a radius more than 0.');
        if (c.name) keep(c.name, id);
      }
      const copyRefused = (e) => {
        if (!e.code) throw e;
        const d = e.data || {};
        bad({ select: 'Name the points or lines to copy.', copy_of_copy: 'These are already copies. Copy the originals.', nothing: 'Every picked point is its own copy (on the plane or the axis): there is nothing to copy.',
          plane: 'The mirror plane was not found.', guide: 'The direction or axis is x, y, z or a line with a length (not one of the copies).', count: 'A number of copies is from 2 to ' + d.max + ', the original included.',
          step: 'The spacing is a length that is not zero.', angle: 'The angle is not zero and at most 360 degrees.', too_many: 'At most ' + d.n + ' copies fit here (a 3D sketch holds ' + d.max + ' lines and ' + d.points + ' points).' }[e.code] || e.code);
      };
      for (const m of a.mirror || []) {
        const of = (m.of || []).map(named), ref = planeRefOf(m.plane, part, ctx);
        const frame = planeFrame(ref, ctx.regen(), part);
        try { S3.addMirror(sk, of, ref, frame && { o: [...frame.o], n: [...frame.n] }); } catch (e) { copyRefused(e); }
      }
      const guide = (v) => (/^[xyz]$/i.test(v || '') ? { kind: 'axis', axis: 'xyz'.indexOf(v.toLowerCase()) } : { kind: 'line', id: named(v) });
      for (const m of a.pattern || []) {
        const of = (m.of || []).map(named);
        let spec;
        if (m.kind === 'linear') spec = { kind: 'linear', dir: guide(m.direction), n: m.n, step: m.step, ...(m.n2 > 1 ? { dir2: guide(m.direction2), n2: m.n2, step2: m.step2 } : {}) };
        else {
          const axis = guide(m.axis);
          if (m.through !== undefined && axis.kind === 'axis') axis.through = named(m.through);
          spec = { kind: m.kind, axis, n: m.n, angle: m.angle, total: m.total };
        }
        try { S3.addPattern(sk, of, spec); } catch (e) { copyRefused(e); }
      }
      for (const c of a.constraints || []) {
        const extra = {};
        if (c.value !== undefined) { if (!Number.isFinite(c.value) || c.value < 0 || (c.type === 'angle' && c.value > 180)) bad('A length is 0 or more, an angle 0 to 180.'); extra.value = c.value; }
        if (c.type === 'onplane') extra.plane = planeRefOf(c.plane, part, ctx);
        const refs = c.refs.map((r) => (typeof r === 'string' ? named(r) : { spline: named(r.spline), side: r.side }));
        if (c.type === 'arclength' && refs.length === 1 && S3.kindOf(sk, refs[0]) === 'circle') bad('A full circle has no length along it that can be set: use radius or diameter.');
        if (!S3.addConstraint(sk, c.type, refs, extra)) bad('The relation ' + c.type + ' does not fit ' + c.refs.map((r) => (typeof r === 'string' ? r : r.spline + ' side ' + r.side)).join(', ') + '.');
      }
      if (!sk.lines.length && !sk.splines?.length && !sk.arcs?.length && !sk.circles?.length) bad('A 3D sketch needs at least one line, spline, arc or circle.');
      const f = P.addFeature(part, 'sketch3d', { sketch3d: sk });
      if (a.name !== undefined) f.name = nameFree(part, a.name, f);
      return { feature: { id: f.id, name: f.name } };
    } }) },
  { name: 'sketch_edit', group: 'edit', rollbackPreview: true, title: 'Edit a sketch',
    description: 'Change a sketch: add entities, dimensions and relations (existing entities by their ids from sketch_get), remove entities or relations by id (what depends on a removed entity goes with it), and set dimension values (set_values: { "k7": 25 }). One undo step; a sketch that cannot be solved is refused and nothing changes.',
    inputSchema: obj({ sketch: { type: 'string', description: 'The sketch feature\'s id or name.' }, ...SKETCH_PROPS,
      remove: { type: 'array', items: { type: 'string' }, maxItems: 500, description: 'Ids of entities (and relations) to remove, from sketch_get.' },
      set_values: { type: 'object', additionalProperties: { type: 'number' }, description: 'New values for dimensions, by constraint id from sketch_get: { "k7": 25 }.' }, ...ALLOW }, ['sketch']),
    exec: async (ctx, a) => runEdit(ctx, { label: 'edit sketch', allow: a.allow_failure, apply: (part) => {
      const f = featureOf(part, a.sketch); if (f.type !== 'sketch') bad(f.name + ' is not a sketch.');
      const sk = f.sketch;
      if (a.remove?.length) {
        const wanted = a.remove.flatMap((r) => namedIds(sk, r));
        const ents = wanted.filter((id) => sk.entities.some((e) => e.id === id)), rels = wanted.filter((id) => sk.constraints.some((c) => c.id === id));
        const unknown = wanted.filter((id) => !ents.includes(id) && !rels.includes(id));
        if (unknown.length) bad('There is nothing with the id ' + unknown.join(', ') + ' in ' + f.name + '. sketch_get lists the ids.');
        if (ents.length) S.removeEntities(sk, ents);
        if (rels.length) S.removeConstraints(sk, rels);
      }
      for (const [key, v] of Object.entries(a.set_values || {})) {
        const id = dimensionId(sk, f.name, key);
        const c = sk.constraints.find((k) => k.id === id && S.CONSTRAINTS[k.type]?.dim && !k.driven);
        if (!c) bad(id + ' is not a driving dimension of ' + f.name + '.');
        if (PP.linkOf(part, f.id + '.' + id)) bad(f.name + ' ' + id + ' is driven by an equation; change the parameters it uses, or remove the equation with param_link.');
        c.value = v;
      }
      const { equations } = drawInto(sk, a);
      const solve = settle(sk, f.name);
      const eq = {}; for (const e of equations) eq[e.constraint] = e.expr;
      const errors = applyEquations(part, eq, f.id);
      PP.pruneDeleted(ctx.part(), part);
      return { feature: { id: f.id, name: f.name, status: solve.status, freedom: solve.dof }, ...(errors.length ? { equationErrors: errors } : {}) };
    } }) },
  { name: 'feature_add', group: 'edit', rollbackPreview: true, title: 'Add a feature',
    description: 'Add a feature to the history (at the rollback bar, else at the end) with the inputs its own panel takes. kind is a type from feature_kinds; inputs are that type\'s fields (feature_kinds shows each kind\'s fields and defaults). Conveniences: a feature may be given by name or id ("sketch": "Sketch1"); a plane as "front", "top", "right", a face handle or a plane feature; a direction as "x", "y", "z"; edges and faces as handles from edges_list / faces_list. Examples: extrude { sketch, op: "add"|"cut", end: "blind"|"mid"|"through"|"upto"|"next"|"vertex"|"offset", depth, reverse, two, depth2, taper (degrees, -89 to 89; goes with mid and two), taper2 (degrees: the taper of the second direction, absent = the same as taper), twist (degrees, -3600 to 3600; blind or mid only), thin: { t (mm), side: "in"|"out"|"mid" } (a thin wall along the sketch; absent = the solid outline), start: "offset"|"face" (absent = the sketch plane), startOffset (mm), startFace (a plane), dir (Along a line: "x"|"y"|"z", { sketch, line } or { feature }; absent = square to the sketch; Blind, Mid-plane or Through all, no twist or taper), depthSq (true = the depth is square to the sketch, not along dir) } · sweep { sketch (the profile), path: [{ sketch }], op, scale (end size, 1 = unchanged), twist (degrees, -3600 to 3600), profileAt: "start" (Exact Solids: the profile sketch may be drawn anywhere; its origin is carried to the start of the path, square to it; absent = where it is drawn), profileTurn (degrees about the path, with profileAt) } · pipe { path: [{ sketch } or { edge } (a model edge: line, circle or arc), joined end to end, in one plane or in space, open or closed], op, d (outside diameter, mm), wall (mm, 0 = solid), bend (center-line radius; 0 = mitered, in one plane only), capped } · loft { sections: two or more, in order, of { sketch } (a plane sketch, or a 3D sketch that holds exactly one flat closed loop), { sketch (a 3D sketch), entities: [ids of the curves of one flat closed loop] }, { face } or { point }; a section between two others (any section of a closed loft) may add through: true (the loft crosses it square to its plane) and throughStrength (0.1 to 3, default 1; not with ruled); op, ruled, closed, centerline: [{ sketch, entities }] } · revolve { sketch, op, angle, axis: a sketch line id or null, thin: { t, side }, start: "offset" (absent = the sketch plane), startOffset (mm along the sketch normal) } · hole { sketch (points), start: "offset"|"face" (absent = the sketch plane), startOffset (mm, positive the way the hole is drilled), startFace (a flat face or plane parallel to the sketch); a start under the surface is cut back to the surface, kind: "simple"|"cbore"|"csink"|"tapped"|"nut"|"insert"|"selftap"|"rivetnut" (a rivet nut hole, screw "M3"…"M10"; grip 0|1 picks the short or long range by hand, absent = from the wall), d, depth, through, cboreD, cboreDepth, screw: "M2"…"M24" (the sizes then come from the table for the type; a size you give is kept), fit: "close"|"normal"|"loose", clearFrom: "table" (an inch screw: clearance and flat head by the inch standards; absent = our rule), nutAF, nutDepth, gap, turn, printShape: "teardrop"|"flatroof"|"auto" (a simple sideways hole that prints without supports, roof up the part\'s Y), roofTip (60 to 120 degrees, 90), roundUpTo (mm, 16, auto only), corners: true with cornerU, cornerV (mm from the edges of the rectangular face under the sketch: the hole is made in all four corners), and for a nut pocket nutThin: true (a thin nut), nutSink (mm the pocket starts below the face), nutSlot (a side face the nut slides in from) } · fillet { edges, r; corners: "swept" turns the round about the upright line at each inside corner where two picked edges meet, absent = those corners are mitred } (or by: "width", w: the distance in mm straight across each round; section: "circular"|"conic" (rho 0.05 to 0.95)|"curvature"|"tangent" (weight 0.2 to 3, 1 = circular; more keeps to the faces longer before turning); d2: a second distance in mm, so the round reaches r onto one face and d2 onto the other (needs section conic, curvature or tangent; swap: true puts them the other way round; not with by width, full or keep)) · fillet and chamfer on a sheet-metal part may give sheetCornersOf: a face of a sheet panel (a handle from faces_list) in place of, or besides, edges: that panel\'s free outside corners are taken, and with inside: true its inside corners too · chamfer { edges, d } (or a corner cut: mode: "corner", edges: [], corners: [{ faces: [the three face names that meet there], at: [x, y, z] }], d; with three: true also d2 and d3; on edges, where three or more chamfered edges meet, cornerCut: "flat" (one face cuts the point off) or "miter", absent = the kernel\'s own) · shell { faces, t } · lpattern { seeds, dir, count, spacing; count2, dir2, spacing2 (a grid); spacingIs: "gap" makes spacing, spacing2 and layerSpacing the free gap between neighbouring copies instead of the step from copy to copy, never negative (reverse turns the row) } · cpattern { seeds, axis, count, angle } (both may add layers, layerSpacing (mm, not 0, minus = the other way): the pattern stacked along the axis, or square to two directions; an lpattern may give layerDir, with one direction or two) · mirror { seeds, plane } · sheetflange { edge, angle, length, upTo: { kind: "sketch", sketch (its id), entity (the point\'s id) } (the leg ends level with that point; length is then what it falls back to), upOffset (mm past the point); or segments: [{ start, width, length, angle }] (several flange pieces on the one straight edge: start and width in mm along the edge; they may not overlap or touch); or profile: a sketch id (the flat leg takes its closed outline and holes: sketch X along the edge from its left end seen from inside the bend, Y out from the end of the bend, one straight side on Y = 0; straight edges only) } · sheetroll { sketch (one open chain of lines and arcs), axis: null (the sketch\'s centerline) | { kind: "ref", feature } | { kind: "edge", edge }, angle (1 to 360), gap (mm, the seam of a full turn), reverse, flip, unroll: "middle"|"radius"|"length", unrollR, unrollL; t, r, k when it is the part\'s first sheet feature; or edge (a straight sheet edge to start from, with radius, offsets, sketch optional) } · sheetconvert { face (a flat face, the one the flat pattern is viewed from; or the round face of a tube or a cone: the round shell becomes one rolled piece), r, k; for a round face: round: true, rip: [x, y, z] (a point on the ruling a closed tube is ripped along), gap (mm at the rip, 0 = the edges meet) } · sheetflatcut { sketch (closed loops, its x and y are the flat pattern coordinates of the piece), piece (the piece id such as "f3:0"; null = the first rolled piece) } · sheetloft { a, b (two sketches on different planes, each one chain of lines, arcs and splines, both open or both closed), tol (chord tolerance, mm), output: "bends"|"formed", seam: { at (share of profile a\'s length, 0 to 1), gap (mm) } (closed profiles need it), startA, startB (open: 1 = from the other end; closed: startB = share of profile b), flipB, reverse, t, r, k, reliefWidth } · sheetcorner { flanges: [two edge flanges], corner: "miter"|"overlap"|"underlap"|"trim" (trim: both walls cut back to the bend), gap } · loft { sections: [{ sketch } | { face } | { point: PointRef }] (a point only first or last), op, ruled, rails: [{ sketch }] (guide curves through every section; into a point 1 to 16, each ending at the point), centerline: [{ sketch }] (a sketch or 3D sketch of lines, arcs and splines running smoothly into each other, which the sections follow from the first to the last; not with a point or ruled), startCond/endCond: { kind: "square"|"tangent"|"curvature"|"G3", strength } (G3: the change of curvature as well, Exact Solids; not on the end at a point; tangent, curvature and G3 need the section on the outline of faces of the part; not curvature or G3 with a centerline), match: [[ { corner: i } or { side: i, t: 0 to 1 }, one per section in order ], ...] (matching points, Exact Solids: each list joins one point of every section; corners and sides count from 0 along the drawn loop; a circle is side 0 with t the share of a turn from the sketch X axis; the sections start at the first list; between neighboring lists every section needs the same number of sides), closed: true (a ring: the last section joins the first; three or more sketch sections, no point, no centerline; guides must be closed curves; startCond and endCond do not apply) } · toolgroove (Exact Solids: the groove a tool leaves) { tool: { kind: "flat"|"ball"|"bull"|"sphere" (a plain ball), d, cornerR (bull only) }, path: [{ sketch }] (lines, arcs, splines, sketch or 3D sketch; where the tool TIP runs), depth (mm the tip runs below the path), shank (mm above the highest tip; null = up past the body), op: "cut"|"add"|"new"|"intersect" } · rib (Exact Solids) { sketch (an open chain), t, side: "mid"|"front"|"back", flip, draft, draftAt, join: true|false (false keeps the wall as a body of its own, still fitted to the part) } · web (Exact Solids) { sketch, t, side: "mid"|"left"|"right"|"both", draft, draftAt, join: true|false (false keeps each wall as a body of its own) } · boxlid (Box and lid) { mode: "sizes", length, width, height, wall, floor, style: "plug"|"cap"|"flat"|…, cellsL, cellsW (compartments), lids: "one"|"each"|"group"|"doors" (doors: two doors, a lid cut along the middle parallel to the long walls, each hinged on its own long wall, so lidHinge: true is needed; doorGap 0.2 to 3 mm; lidMagnet: true puts magnets in the end walls beside the gap; no latch) } · combine { op: "join"|"cut"|"intersect", target (body id), targets (further target bodies, each cut or intersected on its own; a join makes one body), tools: [body ids], keep (keep the tool bodies), keepTarget (true keeps an untouched copy of each target) } · deform { kind: "twist"|"taper"|"bend"|"bulge"|"stretch"|"flow", dir (the axis), lo, hi, amount; a bend (wrap around an axis) may give by: "radius", radius, turn, and bodies: [body names or ids from bodies_list] (those bodies are wrapped together from one shared start, each staying a body of its own; needs Exact Solids) } · moveface { faces, dir: "normal"|"x"|"y"|"z"|{ edge }|{ v: [x, y, z] } (mm in the part\'s axes: the move itself, no distance), distance } (with x, y, z, an edge or v a face of any kind moves, also a curved one; "normal" is for flat faces; a whole hole, pocket or boss moved along the face it sits on keeps its shape; or turn: { axis, angle }; or copy: true with x, y, z, angle, axis) · plane / axis / point (reference geometry). What the reader (the one that opens files) refuses is refused here, in its words. equations: { depth: "plate_t" } drives a number from the parameters. A feature that then fails to build is refused (nothing changes) unless allow_failure. One undo step.',
    inputSchema: obj({ kind: { type: 'string', enum: FEATURE_TYPES(), description: 'The feature type (feature_kinds). A sketch is added with sketch_add.' }, inputs: { type: 'object', description: 'The feature\'s fields.' },
      name: { type: 'string', maxLength: 60, description: 'The feature\'s name (default Extrude1 …).' }, equations: { type: 'object', additionalProperties: { type: 'string' }, description: 'Equations for numeric inputs: { "depth": "thickness * 2" }.' }, ...ALLOW }, ['kind']),
    exec: async (ctx, a) => runEdit(ctx, { label: 'add ' + a.kind, allow: a.allow_failure, apply: (part) => {
      if (!FEATURE_TYPES().includes(a.kind)) bad('"' + a.kind + '" is not a feature kind (sketches go through sketch_add). feature_kinds lists them.');
      const given = normalizeInputs(part, a.kind, a.inputs, ctx);
      const f = P.addFeature(part, a.kind, given);
      if (f.type === 'combine') copyTargetLook(part, f, newOriginals(null, f), ctx.regen());   // MW.1779
      settleScrew(f, Object.keys(given));   // 0.14 MW.159
      if (a.name !== undefined) f.name = nameFree(part, a.name, f);
      unknownInputs(part, f, given);
      const errors = applyEquations(part, a.equations, f.id);
      return { feature: { id: f.id, name: f.name, type: f.type, index: part.features.indexOf(f) }, ...(errors.length ? { equationErrors: errors } : {}) };
    } }).then(async (r) => ({ ...r, feature: { ...r.feature, ...stateOf(ctx.part(), ctx.regen(), P.featureById(ctx.part(), r.feature.id)) } })) },
  { name: 'feature_edit', group: 'edit', rollbackPreview: true, title: 'Edit a feature\'s inputs',
    description: 'Change inputs of a feature (the same fields feature_add takes; the ones not named stay). A sketch\'s geometry is changed with sketch_edit; its plane here. equations: { depth: "thickness * 2" } drives a number from the parameters (null removes the equation). Refused, with the reader\'s words, when the result is not valid; a change that makes a feature fail is undone unless allow_failure. One undo step.',
    inputSchema: obj({ feature: { type: 'string', description: FEATURE_REF }, inputs: { type: 'object', description: 'The fields to change.' },
      equations: { type: 'object', additionalProperties: { type: ['string', 'null'] }, description: 'Equations for numeric inputs; null removes one.' }, ...ALLOW }, ['feature']),
    exec: async (ctx, a) => runEdit(ctx, { label: 'edit ' + String(a.feature), allow: a.allow_failure, apply: (part) => {
      const f = featureOf(part, a.feature);
      if (a.inputs && 'sketch' in a.inputs && f.type === 'sketch') bad('A sketch\'s geometry is changed with sketch_edit.');
      const given = normalizeInputs(part, f.type, a.inputs, ctx);
      for (const k of HIDE) if (k in given) bad('"' + k + '" is not an input: use feature_rename or feature_suppress.');
      const was = clone(f);
      Object.assign(f, given);
      settleScrew(f, Object.keys(given));   // 0.14 MW.159
      try { unknownInputs(part, f, given); } catch (e) { Object.assign(f, was); for (const k of Object.keys(given)) if (!(k in was)) delete f[k]; throw e; }
      const eq = {}, drop = [];
      for (const [k, v] of Object.entries(a.equations || {})) { if (v === null) drop.push(k); else eq[k] = v; }
      for (const k of drop) { if (part.params) PR.removeLink(part.params, f.id + '.' + k); }
      const errors = applyEquations(part, eq, f.id);
      PP.tidyParams(part);
      return { feature: { id: f.id, name: f.name, type: f.type }, ...(errors.length ? { equationErrors: errors } : {}) };
    } }) },
  { name: 'feature_rename', group: 'edit', rollbackPreview: true, title: 'Rename a feature',
    description: 'Give a feature a new name (1 to 60 characters, not used by another feature). One undo step.',
    inputSchema: obj({ feature: { type: 'string', description: FEATURE_REF }, name: { type: 'string', minLength: 1, maxLength: 60 } }, ['feature', 'name']),
    exec: async (ctx, a) => runEdit(ctx, { label: 'rename ' + String(a.feature), strict: false, apply: (part) => { const f = featureOf(part, a.feature); const old = f.name; f.name = nameFree(part, a.name, f); return { feature: { id: f.id, name: f.name, was: old } }; } }) },
  { name: 'feature_suppress', group: 'edit', rollbackPreview: true, title: 'Suppress or unsuppress a feature',
    description: 'Turn a feature off (suppressed: true, the default) or on again (false). A suppressed feature is not built and the features that need it fail to build, so a suppress that breaks one is undone unless allow_failure. One undo step.',
    inputSchema: obj({ feature: { type: 'string', description: FEATURE_REF }, suppressed: { type: 'boolean', default: true }, ...ALLOW }, ['feature']),
    exec: async (ctx, a) => runEdit(ctx, { label: (a.suppressed === false ? 'unsuppress ' : 'suppress ') + String(a.feature), allow: a.allow_failure, apply: (part) => {
      const f = featureOf(part, a.feature);
      if (a.suppressed === false) delete f.suppressed; else f.suppressed = true;
      return { feature: { id: f.id, name: f.name, suppressed: !!f.suppressed } };
    } }) },
  { name: 'feature_move', group: 'edit', rollbackPreview: true, title: 'Reorder a feature',
    description: 'Move a feature to a position in the history: to: its new index (0 = first), or after: the feature it should follow. Refused, with the reason, when a feature would then come before one it needs. One undo step.',
    inputSchema: obj({ feature: { type: 'string', description: FEATURE_REF }, to: { type: 'integer', minimum: 0, description: 'The new index (as features_list shows it).' }, before: { type: 'string', description: 'Put it just before this feature (id or name).' }, after: { type: 'string', description: 'Put it just after this feature (id or name), or "" for the very start.' }, ...ALLOW }, ['feature']),
    exec: async (ctx, a) => runEdit(ctx, { label: 'reorder ' + String(a.feature), allow: a.allow_failure, apply: (part) => {
      const f = featureOf(part, a.feature);
      let to;
      if ([a.to, a.after, a.before].filter((x) => x !== undefined).length > 1) bad('Give one of to, after or before.');
      if (a.to !== undefined) to = a.to;
      else if (a.after !== undefined) { if (a.after === '') to = 0; else { const g = featureOf(part, a.after); if (g === f) bad('A feature cannot go after itself.'); const gi = part.features.indexOf(g), fi = part.features.indexOf(f); to = fi < gi ? gi : gi + 1; } }
      else if (a.before !== undefined) { const g = featureOf(part, a.before); if (g === f) bad('A feature cannot go before itself.'); const gi = part.features.indexOf(g), fi = part.features.indexOf(f); to = fi < gi ? gi - 1 : gi; }
      else bad('Give to (an index), after or before (a feature).');
      const r = P.moveFeature(part, f.id, to);
      if (!r.ok) bad(r.reason);
      return { feature: { id: f.id, name: f.name, index: part.features.indexOf(f) } };
    } }) },
  { name: 'feature_delete', group: 'edit', rollbackPreview: true, title: 'Delete a feature',
    description: 'Delete a feature. When other features need it (a sketch an extrude uses, a feature a pattern copies) the call is refused and lists them, unless cascade is true: then they are deleted too. Equations and configuration entries that pointed at deleted features are dropped. One undo step.',
    inputSchema: obj({ feature: { type: 'string', description: FEATURE_REF }, cascade: { type: 'boolean', default: false, description: 'Also delete every feature that needs this one.' }, ...ALLOW }, ['feature']),
    exec: async (ctx, a) => runEdit(ctx, { label: 'delete ' + String(a.feature), allow: a.allow_failure, apply: (part) => {
      const f = featureOf(part, a.feature);
      const deps = new Set();
      const walk = (id) => { for (const g of P.dependents(part, id)) if (!deps.has(g.id)) { deps.add(g.id); walk(g.id); } };
      walk(f.id);
      if (deps.size && !a.cascade) bad(f.name + ' is needed by ' + [...deps].map((id) => P.featureById(part, id).name).join(', ') + '. Delete those first, or pass cascade: true to delete them too.');
      const before = clone(part);
      const names = P.deleteFeatures(part, [f.id], true);
      const dropped = PP.pruneDeleted(before, part);
      if (part.configs) { const ids = new Set(part.features.map((g) => g.id)); part.configs = { ...part.configs, rows: part.configs.rows.map((r) => (r.off ? { ...r, off: r.off.filter((id) => ids.has(id)) } : r)) }; part.configs.rows.forEach((r) => { if (r.off && !r.off.length) delete r.off; }); }
      return { deleted: names, equationsDropped: dropped };
    } }) },
  { name: 'history_rollback', group: 'edit', rollbackPreview: true, title: 'Roll the history back or forward',
    description: 'Move the rollback bar: to: a feature rolls back so that feature is the last one built (the ones after it are not built, nor changed); to: null (or "end") rolls forward so everything is built. New features are added at the bar. One undo step.',
    inputSchema: obj({ to: { description: 'A feature (id or name) to roll back to, or null / "end" for the end of the history.', anyOf: [{ type: 'string' }, { type: 'null' }] } }, ['to']),
    exec: async (ctx, a) => runEdit(ctx, { label: 'roll back', strict: false, apply: (part) => {
      if (a.to === null || a.to === 'end') part.rollback = null;
      else { const i = part.features.indexOf(featureOf(part, a.to)); part.rollback = i + 1 >= part.features.length ? null : i + 1; }
      return { built: P.builtCount(part), of: part.features.length, rollback: part.rollback };
    } }) },

  // ------------------------------------------------ editing: parameters
  { name: 'param_add', group: 'edit', rollbackPreview: true, title: 'Add a parameter',
    description: 'Add a parameter (a named variable): a number in millimeters, or an expression of other parameters ("width / 2"; units mm cm m in ft deg rad). Refused when the name is taken (use param_set) or not a valid name. One undo step; param_set then changes it and rebuilds.',
    inputSchema: obj({ name: { type: 'string', minLength: 1, maxLength: 60 }, value: { type: ['number', 'string'], description: 'A number or an expression.' }, note: { type: 'string', maxLength: 200 },
      min: { type: 'number', description: 'Lowest value of the slider (give max too).' }, max: { type: 'number', description: 'Highest value of the slider (give min too).' } }, ['name', 'value']),
    exec: async (ctx, a) => runEdit(ctx, { label: 'add parameter ' + a.name, strict: false, apply: (part) => {
      const p = part.params ? PR.cloneParams(part.params) : PR.emptyParams();
      if (PR.varByName(p, a.name)) bad('There is already a parameter "' + a.name + '"; param_set changes it.');
      if ((a.min === undefined) !== (a.max === undefined) || a.min > a.max) bad('Give min and max together, with min not above max.');
      const r = PR.setVar(p, a.name, String(a.value), { ...(a.note !== undefined ? { note: a.note } : {}), ...(a.min !== undefined ? { slider: { min: a.min, max: a.max } } : {}) });
      if (!r.ok) bad(r.error);
      part.params = p;
      const ev = PR.evaluateVars(p);
      return { parameter: { name: a.name, expr: String(a.value), value: r6(ev.values.get(a.name)) } };
    } }) },
  { name: 'param_rename', group: 'edit', rollbackPreview: true, title: 'Rename a parameter',
    description: 'Rename a parameter; every expression, equation and configuration that uses it follows. One undo step.',
    inputSchema: obj({ name: { type: 'string' }, new_name: { type: 'string', minLength: 1, maxLength: 60 } }, ['name', 'new_name']),
    exec: async (ctx, a) => runEdit(ctx, { label: 'rename parameter ' + a.name, strict: false, apply: (part) => {
      const before = part.params ? PR.cloneParams(part.params) : PR.emptyParams();
      const p = PR.cloneParams(before);
      const v = PR.varByName(p, a.name);
      if (!v) bad('There is no parameter "' + a.name + '". params_list shows them.');
      const r = PR.setVar(p, a.new_name, v.expr, { rename: a.name });
      if (!r.ok) bad(r.error);
      rewriteWhen(part.features, a.name, a.new_name);   // 0.14 MW.227
      renameInValues(part.features, a.name, a.new_name);   // 0.15 MW.783
      const cfg = CF.followParams(part.configs || null, before, p);
      if (cfg && cfg.rows.length) part.configs = cfg;
      part.params = p;
      return { parameter: { name: a.new_name, was: a.name } };
    } }) },
  { name: 'param_delete', group: 'edit', rollbackPreview: true, title: 'Delete a parameter',
    description: 'Delete a parameter. Refused while an expression or an equation uses it, and the call says which; with inline: true its current value is written into them instead. One undo step.',
    inputSchema: obj({ name: { type: 'string' }, inline: { type: 'boolean', default: false } }, ['name']),
    exec: async (ctx, a) => runEdit(ctx, { label: 'delete parameter ' + a.name, strict: false, apply: (part) => {
      const before = part.params ? PR.cloneParams(part.params) : PR.emptyParams();
      const p = PR.cloneParams(before);
      // 0.14 MW.227: a Build when condition counts as a use too
      const inWhen = part.features.filter((f) => f.buildWhen && parse(f.buildWhen).uses?.includes(a.name));
      if (inWhen.length && !a.inline && !before.shared?.vars.some((s) => s.name === a.name)) bad('"' + a.name + '" is used by the Build when condition of ' + inWhen.map((f) => f.name).join(', ') + '.');
      const inCells = part.features.filter((f) => f.values && namesInValues(f).includes(a.name));   // 0.15 MW.783
      if (inCells.length && !a.inline && !before.shared?.vars.some((s) => s.name === a.name)) bad('"' + a.name + '" is used by the sizes per copy of ' + inCells.map((f) => f.name).join(', ') + '.');
      const value = PR.evaluateVars(before).values.get(a.name);
      const r = PR.removeVar(p, a.name, { inline: !!a.inline });
      if (!r.ok) bad(r.error);
      if (a.inline && value !== undefined) { rewriteWhen(part.features, a.name, `(${formatNumber(value)})`); renameInValues(part.features, a.name, `(${formatNumber(value)})`); }
      const usedByConfig = (part.configs?.rows || []).filter((row) => a.name in row.values).map((row) => row.name);
      const cfg = CF.followParams(part.configs || null, before, p);
      if (cfg && cfg.rows.length) part.configs = cfg; else delete part.configs;
      part.params = p;
      PP.tidyParams(part);
      PP.applyPartParams(part);
      return { deleted: a.name, ...(usedByConfig.length ? { removedFromConfigurations: usedByConfig } : {}) };
    } }) },
  { name: 'param_link', group: 'edit', rollbackPreview: true, title: 'Drive a number with an equation',
    description: 'Make a number of the part follow an expression of the parameters (name: the number\'s key from params_list or feature_get: "Extrude1.depth", "f3.depth", "Sketch1.D2"), or remove the equation with expr null. The part is rebuilt with the new value. One undo step.',
    inputSchema: obj({ name: { type: 'string', description: 'The number: "Extrude1.depth", "Sketch1.D2" or a key such as "f3.depth".' }, expr: { type: ['string', 'null'], description: 'An expression of parameters ("width - 2 * wall"), or null to remove the equation.' }, ...ALLOW }, ['name', 'expr']),
    exec: async (ctx, a) => runEdit(ctx, { label: 'equation for ' + a.name, allow: a.allow_failure, apply: (part) => {
      const key = PP.resolveTarget(part, a.name);
      if (!key) bad('There is no number "' + a.name + '". params_list shows the numbers an equation can drive.');
      const p = part.params ? PR.cloneParams(part.params) : PR.emptyParams();
      if (a.expr === null) { if (!PR.removeLink(p, key)) bad(a.name + ' has no equation.'); part.params = p; PP.tidyParams(part); return { number: key, equation: null }; }
      const r = PR.setLink(p, PP.partAdapter, part, key, String(a.expr));
      if (!r.ok) bad(r.error);
      part.params = p;
      const ap = PP.applyPartParams(part);
      return { number: key, equation: String(a.expr), value: r6(r.value), ...(ap.errors?.length ? { errors: ap.errors } : {}) };
    } }) },

  // ------------------------------------------------ editing: configurations
  { name: 'config_save', group: 'edit', rollbackPreview: true, title: 'Add or change a configuration',
    description: 'Save a configuration (a named row of parameter values): the parameters\' current values, with values: { width: 80 } overriding some, and off: [features] it turns off (a row that lists any makes every configuration control the features: those not listed in a row are on). A row of that name is replaced. It becomes the active one. One undo step. Rules are checked first: a row that breaks one is refused with the message of the rule. Then the row is built off to the side: the answer has builds: true or false (with fails: { feature, message }); a row that does not build is still saved, so you can fix it.',
    inputSchema: obj({ name: { type: 'string', minLength: 1, maxLength: 60 }, values: { type: 'object', additionalProperties: { type: 'number' }, description: 'Parameter values for the row (driving parameters: plain numbers).' }, off: { type: 'array', items: { type: 'string' }, description: 'Features this configuration turns off (id or name).' } }, ['name']),
    exec: async (ctx, a) => saveConfigChecked(ctx, a, () => runEdit(ctx, { label: 'save configuration ' + a.name, strict: false, apply: (part) => {
      if (!part.params || !part.params.vars.some((v) => PR.isDriving(v) || PR.isText(v))) bad('A configuration holds parameter values: add parameters first (param_add).');
      const name = CF.cleanName(a.name); if (!name) bad('A configuration needs a name.');
      const row = CF.rowFromCurrent(part.params, name, part.features);
      for (const [k, v] of Object.entries(a.values || {})) { const w = PR.varByName(part.params, k); if (!w || !PR.isDriving(w)) bad('"' + k + '" is not a parameter that holds a plain number.'); row.values[k] = v; }
      if (a.off) { const ids = a.off.map((x) => featureOf(part, x).id); if (ids.length) row.off = ids; else delete row.off; }
      if (part.rules?.length) { const res = CR.checkRow(part.rules, part.params, part.features, row); if (res.breaches.length) bad('The configuration "' + name + '" breaks a rule: ' + [...new Set(res.breaches.map((b) => b.message))].join(' ') + ' Nothing was saved.'); }   // 0.16 MW.1123: as the panel\'s strict save refuses
      part.configs = { ...CF.saveRow(part.configs || null, row), active: name };
      return { configuration: { name, values: clone(row.values), off: (row.off || []).map((id) => P.featureById(part, id).name) } };
    } })) },
  { name: 'config_switch', group: 'edit', rollbackPreview: true, title: 'Switch configuration',
    description: 'Make a configuration the active one: its values go into the parameters (equations follow), and when configurations control features, its features are turned off and the rest on. The part is rebuilt. One undo step.',
    inputSchema: obj({ name: { type: 'string' }, ...ALLOW }, ['name']),
    exec: async (ctx, a) => runEdit(ctx, { label: 'configuration ' + a.name, allow: a.allow_failure, apply: (part) => {
      const row = (part.configs?.rows || []).find((r) => r.name === a.name);
      if (!row) bad('There is no configuration "' + a.name + '". configs_list shows them.');
      const p = PR.cloneParams(part.params);
      try { CF.applyRow(p, row); } catch (e) { bad(e.message); }
      const off = CF.featuresOff(part.configs, row);
      if (off) for (const f of part.features) { if (off.has(f.id)) f.suppressed = true; else delete f.suppressed; }
      part.params = p;
      part.configs = { ...part.configs, active: row.name };
      const ap = PP.applyPartParams(part);
      return { active: row.name, values: clone(row.values), ...(ap.errors?.length ? { errors: ap.errors } : {}) };
    } }) },
  { name: 'config_delete', group: 'edit', rollbackPreview: true, title: 'Delete a configuration',
    description: 'Delete a configuration row. The parameters keep their current values. One undo step.',
    inputSchema: obj({ name: { type: 'string' } }, ['name']),
    exec: async (ctx, a) => runEdit(ctx, { label: 'delete configuration ' + a.name, strict: false, apply: (part) => {
      if (!(part.configs?.rows || []).some((r) => r.name === a.name)) bad('There is no configuration "' + a.name + '". configs_list shows them.');
      const cfg = CF.deleteRow(part.configs, a.name);
      if (cfg) part.configs = cfg; else delete part.configs;
      return { deleted: a.name };
    } }) },
];

// ---------------------------------------------------------------- param_set (MW.1613: moved here from agents.js; DOM-free)

export const PARAM_SET_SCHEMA = obj({
  name: { type: 'string', minLength: 1, maxLength: 200, description: 'A parameter (variable) name, or a feature\'s number as params_list names it: "Extrude1.depth", "Sketch1.D2", "f3.depth".' },
  value: { type: ['number', 'string'], description: 'A number (mm, degrees), or for a variable an expression such as "wall * 2".' },
}, ['name', 'value']);

/**
 * Set a variable (a number or an expression) or one of the part's numbers ("Extrude1.depth", "Sketch1.D2"), then apply
 * the equations. Mutates `part`; → {ok, kind, name|key, label, errors} or {ok: false, error}. Try it on a copy first.
 */
export function setParameter(part, name, value) {
  const p = part.params ? PR.cloneParams(part.params) : PR.emptyParams();
  const isVar = p.vars.some((v) => v.name === name);
  const key = isVar ? null : PP.resolveTarget(part, name);
  if (isVar && PR.isText(p.vars.find((v) => v.name === name))) {   // 0.16 MW.1149: a word or choice takes its text; a word is no number
    const r = PR.setTextValue(p, name, String(value));
    if (!r.ok) return { ok: false, error: r.error };
    part.params = p;
    const applied = PP.applyPartParams(part);
    return { ok: true, kind: 'variable', name, errors: applied.errors || [] };
  }
  if (isVar) {
    const r = PR.setVar(p, name, String(value));
    if (!r.ok) return { ok: false, error: r.error };
    part.params = p;
    PP.tidyParams(part);
    const applied = PP.applyPartParams(part);
    return { ok: true, kind: 'variable', name, errors: applied.errors || [] };
  }
  if (!key) return { ok: false, error: 'There is no parameter or number "' + name + '". params_list shows the parameters and the numbers ("Extrude1.depth", "Sketch1.D2").' };
  const t = PP.partAdapter.targets(part).get(key);
  const link = PP.linkOf(part, key);
  if (link) return { ok: false, error: t.label + ' is driven by the equation "' + link.expr + '": set the parameters it uses instead.' };
  const v = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(v)) return { ok: false, error: t.label + ' takes a number.' };
  if ((t.min !== undefined && v < t.min) || (t.max !== undefined && v > t.max) || (t.integer && !Number.isInteger(v))) return { ok: false, error: t.label + ' must be ' + (t.integer ? 'a whole number ' : '') + 'between ' + t.min + ' and ' + t.max + '.' };
  const old = t.get();
  t.set(v);
  if (t.surface) {   // 0.16 MW.1749: a kept control point move shapes its surface again
    const r = PP.partAdapter.afterApply(part, [key]);
    if (r.errors.length) return { ok: false, error: r.errors[0].message };
  }
  if (t.constraint) {
    const f = part.features.find((g) => g.id === t.feature);
    const s = solveSketch(f.sketch);
    if (!s.ok) { t.set(old); solveSketch(f.sketch); return { ok: false, error: f.name + ' cannot be solved with ' + t.label + ' = ' + v + '; nothing changed.' }; }
  }
  const applied = PP.applyPartParams(part);
  return { ok: true, kind: 'number', key, label: t.label, errors: applied.errors || [] };
}

/**
 * param_set as a tool over the same ctx as TOOL_DEFS (not in TOOL_DEFS: the window, the headless tools and Python list their own
 * param_set around it). One undo step. ctx.strictParams: refuse (and undo) a value that leaves a step failing, as the other edits do.
 */
export async function runParamSet(ctx, a) {
  ctx.check?.();
  await ctx.built();
  const before = ctx.strictParams ? troubles(ctx.part(), ctx.regen()) : null;
  const trial = clone(ctx.part());
  const t = setParameter(trial, a.name, a.value);
  if (!t.ok) bad(t.error);
  const label = ctx.prefix + 'set ' + a.name + ' = ' + a.value;
  let r = null;
  ctx.commit(label, () => { r = setParameter(ctx.part(), a.name, a.value); });
  await ctx.built();
  if (before) {
    const fresh = [...troubles(ctx.part(), ctx.regen())].filter(([id]) => !before.has(id));
    if (fresh.length) {
      const why = fresh.map(([id, m]) => trouble(ctx.part(), id, m)).slice(0, 3).join(' ');
      await ctx.revert(); await ctx.built();
      bad(why + ' Nothing was changed.');
    }
  }
  return { ...r, undo: label };
}

// The AI tool contract (tools/mcp/contract-check.mjs): every property says what it is, every string and list has a limit.
const SAY = { feature: FEATURE_REF, sketch: 'The sketch feature\'s id or name.', name: 'The name.', new_name: 'The new name.', after: 'A feature (id or name) to go after.', suppressed: 'true turns the feature off, false turns it on.',
  inline: 'true writes the parameter\'s current value into what uses it instead of refusing.', note: 'A note kept with the parameter.', off: 'Features (id or name) this configuration turns off.', limit: 'The most to return.',
  face: 'Only edges of the face with this name.', entities: 'The geometry to add, in order.', dimensions: 'The dimensions to add.', constraints: 'The relations to add.', to: 'Where to move it.' };
function tidy(sc, key = '') {
  if (!sc || typeof sc !== 'object') return;
  if (key && !sc.description && !(sc.anyOf || sc.oneOf)) sc.description = SAY[key] || (key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' ') + '.');
  if (key && !sc.description && (sc.anyOf || sc.oneOf)) sc.description = SAY[key] || key + '.';
  const t = Array.isArray(sc.type) ? sc.type : [sc.type];
  if (t.includes('string') && sc.maxLength === undefined && !sc.enum) sc.maxLength = 1000;
  if (t.includes('array') && sc.maxItems === undefined) sc.maxItems = 500;
  for (const [k, v] of Object.entries(sc.properties || {})) tidy(v, k);
  if (sc.items) tidy(sc.items);
  for (const alt of sc.anyOf || sc.oneOf || []) tidy(alt);
  if (sc.additionalProperties && typeof sc.additionalProperties === 'object') tidy(sc.additionalProperties);
}
for (const d of TOOL_DEFS) tidy(d.inputSchema);

/** Names of the tools this module adds or replaces (agents.js and the headless CLI skip their older copies). */
export const TOOL_NAMES = TOOL_DEFS.map((d) => d.name);
export { formatNumber };
