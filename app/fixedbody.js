/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fixedbody.js — a body that has left its history (0.15 MW.743; DOM-free).
 *
 * One mechanism for Copy body / Paste body, Save body as a part and Drop history: a body of the built part is written as exact
 * solid data (its triangles, and for every face the exact surface it lies on: plane, cylinder, cone, sphere or torus), with its
 * name, colors and material (the body's own, else the part's), and read back as a fixed body: an import feature with `fixed: true` (the same data a STEP file
 * opens as, so measuring, sketching on a face and exact STEP export work on it). It has no history to edit.
 *
 * A face with no exact surface (a spline, loft or sweep side, a modelled thread) is refused in words, never stored as facets.
 * The one exception is a face that was already facets (a body imported or generated from a mesh): storing them loses nothing.
 *
 *   listBodies(part, regen)         the bodies of the built part: [{ id, name, tris, volume, bbox }]
 *   captureBody(part, regen, body)  → { ok: true, name, mesh, solids, fcol?, material?, volume, info? } | { ok: false, why, face? }
 *   addFixedBody(part, cap, name)   the fixed body as a new feature of `part`; returns it
 *   planDrop(part, regen)           → { ok: true, bodies: [cap], lost: [keys] } | { ok: false, why, ... }
 *   applyDrop(part, plan)           replaces the steps of `part` in place (one undo step is the caller's)
 */
import { addFeature } from './part.js';
import { encodeMesh, sealedMesh } from './meshimport.js';
import { cleanBodyName, setBodyMaterial } from './bodies.js';
import { listBodies, makerOf, sub, cross, dot, pt } from './body-shells.js';
import { materialOfBody } from './body-material.js';   // 0.15 MW.798
import { recordOfFace, fits, FREE_TYPES } from './part-free.js';   // 0.16 MW.1508

export { listBodies };
const MESH_DATA = new Set(['import', 'generated', 'addonfeature']);   // features whose own data are triangles

// ------------------------------------------------------------------------------------------------ finding the bodies

// ------------------------------------------------------------------------------------------------ writing one body

const unit = (v) => { const l = Math.hypot(...v); return l > 0 ? v.map((x) => x / l) : null; };

/** A face record of the build → the exact surface it lies on, or null (spline sides, threads, ellipsoids, unnamed). */
export function exactSurfaceOf(f) {
  if (!f) return null;
  const s = f.surf;
  if (f.type === 'plane') { const n = f.n && unit(f.n), o = f.o || f.at; return n && o ? { type: 'plane', n, o: [...o] } : null; }
  if (f.type === 'cylinder') { const a = f.axis || (s && s.type === 'cylinder' ? s : null), r = f.r ?? s?.r; const d = a && unit(a.d); return d && a.o && r > 0 ? { type: 'cylinder', o: [...a.o], d, r } : null; }
  if (f.type === 'thread') return null;
  if (s && s.type === 'cone' && s.k > 0) { const d = unit(s.d); return d ? { type: 'cone', o: [...s.o], d, k: s.k } : null; }
  if (s && s.type === 'sphere' && s.r > 0) return { type: 'sphere', c: [...(s.c || s.o)], r: s.r };
  if (s && s.type === 'torus' && s.r > 0 && s.R > s.r) { const d = unit(s.d); return d ? { type: 'torus', c: [...(s.c || s.o)], d, R: s.R, r: s.r } : null; }
  return null;
}

/** The plane every corner of these triangles lies on (to the 32 bits the mesh holds), or null. */
function flatPlane(m, tris, size) {
  const n = [0, 0, 0], c = [0, 0, 0];
  let area = 0;
  for (const t of tris) {
    const p = [0, 1, 2].map((k) => pt(m, m.indices[t * 3 + k]));
    const x = cross(sub(p[1], p[0]), sub(p[2], p[0])), a = Math.hypot(...x) / 2;
    area += a;
    for (let k = 0; k < 3; k++) { n[k] += x[k] / 2; c[k] += a * (p[0][k] + p[1][k] + p[2][k]) / 3; }
  }
  const u = unit(n);
  if (!u || !(area > 0)) return null;
  const o = c.map((x) => x / area), tol = 4e-6 * size + 1e-6;
  for (const t of tris) for (let k = 0; k < 3; k++) if (Math.abs(dot(sub(pt(m, m.indices[t * 3 + k]), o), u)) > tol) return null;
  return { type: 'plane', n: u, o };
}

/**
 * Do all corners of these triangles lie on the surface the build named? A face record is not taken on trust: a plane must hold its
 * corners to the mesh's 32 bits; a round surface to within the sag of the part's own facets (a corner where two round faces cross
 * sits on the chords). A face that fails is not stored as that surface.
 */
function liesOn(q, m, tris, size, resolution) {
  const sag = 1.5 * (1 - Math.cos(Math.PI / Math.max(8, resolution || 64)));
  const reach = q.type === 'cylinder' || q.type === 'sphere' ? q.r : q.type === 'torus' ? q.R + q.r : q.type === 'cone' ? size : 0;
  const tol = 4e-6 * size + 1e-5 + sag * reach;
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const p = pt(m, m.indices[t * 3 + k]);
    let d;
    if (q.type === 'plane') d = dot(sub(p, q.o), q.n);
    else if (q.type === 'sphere') d = Math.hypot(...sub(p, q.c)) - q.r;
    else {
      const v = sub(p, q.o || q.c), h = dot(v, q.d), rho = Math.hypot(v[0] - q.d[0] * h, v[1] - q.d[1] * h, v[2] - q.d[2] * h);
      d = q.type === 'cylinder' ? rho - q.r : q.type === 'cone' ? (rho - h * q.k) / Math.sqrt(1 + q.k * q.k) : Math.hypot(rho - q.R, h) - q.r;
    }
    if (!(Math.abs(d) <= tol)) return false;
  }
  return true;
}

const keyOf = (q) => (FREE_TYPES.includes(q.type) ? JSON.stringify(q) : q.type + ':' + (q.type === 'plane' ? [...q.n, dot(q.n, q.o)] : [...(q.o || q.c), ...(q.d || []), q.r ?? 0, q.R ?? 0, q.k ?? 0]).map((x) => (Math.abs(x) < 1e-9 ? 0 : x).toPrecision(12)).join(','));

/** The body's own triangles with their corners shared. `weld`: also join corners at one spot (an exact build tessellates face by face). */
function cut(m, tris, weld) {
  const at = new Map(), pos = [], indices = new Uint32Array(tris.length * 3);
  tris.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const v = m.indices[t * 3 + k];
      const key = weld ? [0, 1, 2].map((j) => Math.round(m.positions[v * 3 + j] * 1e5)).join(',') : v;
      let n = at.get(key);
      if (n === undefined) { n = pos.length / 3; at.set(key, n); pos.push(m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]); }
      indices[i * 3 + k] = n;
    }
  });
  return { positions: Float32Array.from(pos), indices };
}

export function captureBody(part, regen, body, { free = false } = {}) {
  const m = regen.mesh, faces = regen.faces || [];
  const lo = body.bbox.min, hi = body.bbox.max, size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const maker = (t) => part.features.find((f) => f.id === (m.featIds && m.triFeature ? m.featIds[m.triFeature[t]] : null));
  const byFace = new Map();
  for (const t of body.tris) { const k = m.triFace[t]; let l = byFace.get(k); if (!l) byFace.set(k, (l = [])); l.push(t); }
  const surfs = [], ix = new Map(), surfOfTri = new Map();
  for (const [k, list] of byFace) {
    let q = k >= 0 ? exactSurfaceOf(faces[k]) : null;
    if (q && !liesOn(q, m, list, size, part.resolution)) q = null;
    if (!q && free && k >= 0) {   // 0.16 MW.1508: a link carries a free-form face's own exact record
      const corners = list.flatMap((t) => [0, 1, 2].map((i) => pt(m, m.indices[t * 3 + i]))), rec = recordOfFace(faces[k], corners);
      if (rec && fits(rec, corners, size, part.resolution)) q = rec;
    }
    if (!q) {
      const mesh = list.every((t) => MESH_DATA.has(maker(t)?.type));
      if (k >= 0 && faces[k] && faces[k].type !== 'thread') q = flatPlane(m, list, size);
      if (!q && !mesh) return { ok: false, why: faces[k]?.type === 'thread' ? 'thread' : 'curved', name: body.name, ...(faces[k]?.name ? { face: faces[k].name } : {}) };
    }
    let j = -1;
    if (q) { const key = keyOf(q); j = ix.get(key); if (j === undefined) { j = surfs.length; ix.set(key, j); surfs.push(q); } }
    for (const t of list) surfOfTri.set(t, j);
  }
  let shape = cut(m, body.tris, false), check;
  check = sealedMesh(shape);
  if (!check.report.closed) { shape = cut(m, body.tris, true); check = sealedMesh(shape); }
  if (!check.report.closed) return { ok: false, why: 'open', name: body.name };
  const triSurf = Int32Array.from(body.tris, (t) => surfOfTri.get(t));
  const mesh = encodeMesh({ positions: shape.positions, indices: shape.indices, round: surfs.length ? { surfs, triSurf } : null });
  // colors: the body's one color, or a color per triangle
  const colours = body.tris.map((t) => (m.triStyle && m.triStyle[t] >= 0 ? m.styles[m.triStyle[t]]?.colour || null : null));
  const one = colours.every((c) => c === colours[0]) ? colours[0] : null;
  let fcol = null;
  if (!one && colours.some(Boolean)) {
    const pal = [], r = [];
    for (const c of colours) {
      let p = -1;
      if (c) { p = pal.indexOf(c); if (p < 0) { p = pal.length; pal.push(c); } }
      if (r.length && r[r.length - 1] === p) r[r.length - 2]++; else r.push(1, p);
    }
    fcol = { p: pal, r };
  }
  const name = cleanBodyName(body.name) || 'Body';
  const material = materialOfBody(part, regen, body.id);
  const info = { ...(part.bodyInfo?.[body.id] || {}) };
  delete info.material;   // carried as cap.material
  return {
    ok: true, id: body.id, name, mesh, volume: body.volume, bbox: body.bbox,
    solids: [{ name, ...(one ? { colour: one } : {}), tris: body.tris.length }],
    ...(fcol ? { fcol } : {}),
    ...(material ? { material: structuredClone(material) } : {}),
    ...(Object.keys(info).length ? { info } : {}),
  };
}

// ------------------------------------------------------------------------------------------------ reading it back

/**
 * The fixed body as a new feature of the part (at the rollback bar, as every new feature); its display settings come along. Its
 * material stays with the body. `alone` (a new or empty part): the body's material becomes the part's.
 */
export function addFixedBody(part, cap, fileName = cap.name, { alone = false } = {}) {
  const taken = new Set(part.features.map((f) => f.name));
  let name = cap.name.slice(0, 56);
  for (let n = 2; taken.has(name); n++) name = `${cap.name.slice(0, 54)} ${n}`;
  const f = addFeature(part, 'import', {
    name, file: fileName.slice(0, 200), mesh: structuredClone(cap.mesh), units: 'mm', up: 'y', op: 'add', fixed: true,
    solids: structuredClone(cap.solids), ...(cap.fcol ? { fcol: structuredClone(cap.fcol) } : {}),
  });
  if (cap.info) {
    const e = { ...cap.info };
    delete e.name;   // the body's name is kept with the body (solids)
    if (Object.keys(e).length) (part.bodyInfo || (part.bodyInfo = {}))[f.id] = e;
  }
  const m = cap.material;
  if (m) {
    if (alone && !part.material) part.material = structuredClone(m);
    else if (!(part.material && part.material.name === m.name && part.material.density === m.density)) setBodyMaterial(part, f.id, structuredClone(m));
  }
  return f;
}

// ------------------------------------------------------------------------------------------------ drop history

/** Keys of the part that stay: they name no step, or are cleaned against the steps when the file is read. */
const KEEP = new Set(['format', 'version', 'name', 'units', 'resolution', 'seq', 'rollback', 'features', 'props', 'material', 'drawing', 'sizeUnits', 'measureUnits', 'ownUnit',
  'printClearance', 'nozzle', 'printChoice', 'supportMarks', 'supportOnlyMarked', 'print3mfKept', 'attachments', 'refpics', 'refpicData', 'addonData', 'addonBodies', 'notes', 'bimLink', 'stdPart', 'exportVisibleOnly', 'exportSavedView', 'fileColours',
  'webPage', 'paramForm', 'homeView', 'exportOnSave', 'exportRecord', 'exportDesigns', 'keepExportDesigns', 'stock', 'bodyInfo', 'combView', 'filaments', 'printObjects']);

/** What a person loses, as keys (the confirm dialog words them). Only what the part really has. */
export function whatGoes(part) {
  const has = (v) => (Array.isArray(v) ? v.length > 0 : v && typeof v === 'object' ? Object.keys(v).length > 0 : !!v);
  const type = (re) => part.features.some((f) => re.test(f.type));
  const out = ['steps'];
  if (has(part.params?.vars) || has(part.params?.links) || has(part.paramGroups) || has(part.picParams)) out.push('params');
  if (has(part.configs) || has(part.rules)) out.push('configs');
  if (has(part.drawing)) out.push('drawing');
  if (has(part.studies) || has(part.laser)) out.push('studies');
  if (type(/^sheet/)) out.push('sheet');
  if (type(/^member$/)) out.push('cutlist');
  if (type(/^(thread|hole)$/)) out.push('callouts');
  if (has(part.checks) || has(part.annotations) || has(part.decals) || has(part.selSets) || has(part.expects) || has(part.connectors) || has(part.askPins) || has(part.folders) || has(part.makeRules) || has(part.sheetCheck) || has(part.savedViews)) out.push('marks');
  if (part.features.some((f) => f.suppressed) || (part.rollback !== null && part.rollback < part.features.length)) out.push('off');
  if (has(part.mate) || has(part.connectors)) out.push('mates');
  return out;
}

export function planDrop(part, regen) {
  if (!regen?.results) return { ok: false, why: 'nothing' };
  const built = part.rollback === null ? part.features.length : part.rollback;
  for (let i = 0; i < built; i++) {
    const f = part.features[i], r = regen.results.get(f.id);
    if (f.suppressed) continue;
    if (f.type === 'import' && f.refSolids?.length) return { ok: false, why: 'refsolids', name: f.name };
    if (r && (r.status === 'error' || r.status === 'skipped')) return { ok: false, why: 'failing', name: f.name };
  }
  if (part.features.every((f) => f.type === 'import' && (f.fixed || f.reference === true))) return { ok: false, why: 'already' };
  const linked = new Set(part.features.filter((f) => f.lk && !f.suppressed).map((f) => f.id));   // 0.16 MW.1451: linked bodies stay as their own step
  const list = listBodies(part, regen).filter((b) => !linked.has(String(b.id).split(':')[0]));
  if (!list.length) return { ok: false, why: 'nothing' };
  const bodies = [];
  for (const b of list) { const c = captureBody(part, regen, b); if (!c.ok) return c; bodies.push(c); }
  return { ok: true, bodies, lost: whatGoes(part), volume: bodies.reduce((a, b) => a + b.volume, 0) };
}

export function applyDrop(part, plan) {
  const refs = part.features.filter((f) => f.type === 'import' && (f.reference === true || f.lk) && !f.suppressed);   // reference bodies are fixed already
  const oldInfo = part.bodyInfo || {};
  part.features = [...refs];
  part.rollback = null;
  for (const k of Object.keys(part)) if (!KEEP.has(k)) delete part[k];
  delete part.bodyInfo;
  for (const [id, e] of Object.entries(oldInfo)) if (refs.some((f) => f.id === id.split(':')[0])) (part.bodyInfo || (part.bodyInfo = {}))[id] = e;
  for (const cap of plan.bodies) addFixedBody(part, cap);
}
