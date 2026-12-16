/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the engine's words are codes and keys (step.batch.*); app/step-batch-ui.js words them. */
/**
 * step-batch.js — open many STEP files into ONE project (0.12 SU.615, session cmp-partcraft). DOM-free, Node-testable.
 *
 * The project is a PartCraft assembly (assembly.js, every part embedded in the one file). Each STEP file is read by the same
 * reader File > Open uses (step/read.js, cc-step: solids as triangles, each round face keeping its exact surface) and then:
 *   - one product in the file  -> one part named after the product, placed at the origin;
 *   - several products (an assembly in the file) -> one part per distinct product, one instance per placement the file makes,
 *     every instance named "<top product> / <product>"; a product placed four times is ONE part with four instances.
 * Names come from the file's PRODUCT records (the file name when it has none), or, by opts.partNames, from each part's first solid
 * ('solid'; an unnamed one falls back) or from the file's name ('file'). The product tree is listed in the report; nested
 * levels are flattened to the placed parts (this build has no assembly inside an assembly).
 *
 *   scanProducts(bytes) -> { products: [{ id, name, description }], tree: [{ name, depth, count }], roots[], solidProduct: Map(solid id -> product index),
 *                            colours: how many STYLED_ITEMs the file has (colours are NOT read) }
 *   readZip: meshimport.js's (stored and deflated entries). expandInputs(inputs, { onSkip }) -> entries [{ name, size, bytes() }]
 *   readFileEntry(bytes, name, opts) -> { result, parts }   opts = { tol, partNames: 'auto' | 'solid' | 'file' }   result = { name, status: 'opened'|'warnings'|'failed', why, warnings: [{ key, vars }],
 *                            products, solids, faces, instances, tree[] }
 *   buildProject(files, name) -> { asm, results[], counts }    files = [{ name, bytes }] already read in order
 *   openMany(inputs, { name, partNames, onProgress, shouldStop }) -> { asm | null, results, skipped, counts }
 *
 * Limits (stated, never silent): MAX_FILES files, MAX_PARTS distinct parts (assembly.js readAssembly allows 200), MAX_INSTANCES.
 * Colours, feature history, sketch constraints, CAM setups and studies are not in a STEP file's solids and are not read by this app's own reader (an add-on's importer
 * that gives names and colours has them kept: readFileViaAddon).
 */
import { scanStep, parseParams, parseComplex } from './step/part21.js';
import { readStep, readStepMaterial } from './step/read.js';
import { readMaterial } from './bom.js';
import * as MI from './meshimport.js';
import * as P from './part.js';
import * as A from './assembly.js';

export const PART_NAMES = ['auto', 'solid', 'file'];   // how readFileEntry names the parts; 'auto' = the product's name
export const MAX_FILES = 500;
export const MAX_PARTS = 200;       // assembly.js readAssembly: parts in one file
export const MAX_INSTANCES = 50000;
export const MAX_ZIP_BYTES = 1.5 * 1024 * 1024 * 1024;   // uncompressed, all entries of the archives together

const STEP_NAME = /\.(step|stp)$/i;
const SOLID_TYPES = new Set(['MANIFOLD_SOLID_BREP', 'BREP_WITH_VOIDS', 'FACETED_BREP', 'SHELL_BASED_SURFACE_MODEL', 'TESSELLATED_SOLID', 'TESSELLATED_SHELL']);
const REP_SUFFIX = /SHAPE_REPRESENTATION$/;
const clean = (s, max = 120) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
const baseName = (n) => String(n || '').split(/[\\/]/).pop().replace(/\.(step|stp)$/i, '');

// ------------------------------------------------------------------------------------------------ the file's products

export function scanProducts(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const ix = scanStep(bytes);
  const rec = new Map();
  for (let i = 0; i < ix.count; i++) rec.set(ix.ids[i], i);
  const cache = new Map();
  const get = (id) => {
    if (typeof id !== 'number') return null;
    if (cache.has(id)) return cache.get(id);
    const i = rec.get(id);
    let v = null;
    if (i !== undefined) {
      const type = ix.names[ix.types[i]];
      try { v = type ? { type, params: parseParams(bytes, ix.starts[i], ix.ends[i]) } : { type: '', parts: parseComplex(bytes, ix.starts[i], ix.ends[i]) }; } catch { v = null; }
    }
    cache.set(id, v);
    return v;
  };
  const ref = (x) => (x && typeof x === 'object' && typeof x.ref === 'number' ? x.ref : null);
  const typeAt = (i) => ix.names[ix.types[i]];

  const products = [], prodIx = new Map();     // PRODUCT id -> index
  const pdProduct = new Map();                  // PRODUCT_DEFINITION id -> product index
  const formations = new Map();                 // formation id -> product id
  let colours = 0;
  for (let i = 0; i < ix.count; i++) {
    const t = typeAt(i);
    if (t === 'PRODUCT') {
      const e = get(ix.ids[i]); if (!e) continue;
      const [pid, name, desc] = e.params;
      prodIx.set(ix.ids[i], products.length);
      products.push({ id: clean(pid, 80), name: clean(name) || clean(pid, 80), description: clean(desc, 200) });
    } else if (t === 'STYLED_ITEM' || t === 'OVER_RIDING_STYLED_ITEM') colours++;
  }
  for (let i = 0; i < ix.count; i++) {
    const t = typeAt(i);
    if (t === 'PRODUCT_DEFINITION_FORMATION' || t === 'PRODUCT_DEFINITION_FORMATION_WITH_SPECIFIED_SOURCE') {
      const e = get(ix.ids[i]); if (e) formations.set(ix.ids[i], ref(e.params[2]));
    }
  }
  for (let i = 0; i < ix.count; i++) {
    if (typeAt(i) !== 'PRODUCT_DEFINITION') continue;
    const e = get(ix.ids[i]); if (!e) continue;
    const pr = formations.get(ref(e.params[2]));
    if (prodIx.has(pr)) pdProduct.set(ix.ids[i], prodIx.get(pr));
  }
  // usages: parent product definition -> child product definition
  const kids = new Map(), isChild = new Set();
  for (let i = 0; i < ix.count; i++) {
    if (typeAt(i) !== 'NEXT_ASSEMBLY_USAGE_OCCURRENCE') continue;
    const e = get(ix.ids[i]); if (!e) continue;
    const a = ref(e.params[3]), b = ref(e.params[4]);
    if (!pdProduct.has(a) || !pdProduct.has(b)) continue;
    if (!kids.has(a)) kids.set(a, []);
    kids.get(a).push(b); isChild.add(b);
  }
  // solid -> product: shape definition representation (PDS -> PD -> product) -> its representation, joined to the geometry's
  // representation by plain representation relationships (no transformation)
  const pdsPd = new Map();
  for (let i = 0; i < ix.count; i++) if (typeAt(i) === 'PRODUCT_DEFINITION_SHAPE') { const e = get(ix.ids[i]); if (e) pdsPd.set(ix.ids[i], ref(e.params[2])); }
  const repItems = new Map();
  for (let i = 0; i < ix.count; i++) {
    const t = typeAt(i);
    if (t && REP_SUFFIX.test(t)) { const e = get(ix.ids[i]); if (e && Array.isArray(e.params[1])) repItems.set(ix.ids[i], (e.params[1] || []).map(ref).filter((x) => x !== null)); }
    else if (t === '') {
      const e = get(ix.ids[i]);
      const r = e && e.parts && e.parts.find((p) => p.type === 'REPRESENTATION');
      if (r && e.parts.some((p) => REP_SUFFIX.test(p.type))) repItems.set(ix.ids[i], (r.params[1] || []).map(ref).filter((x) => x !== null));
    }
  }
  const grp = new Map([...repItems.keys()].map((k) => [k, k]));
  const find = (x) => { while (grp.get(x) !== x) { grp.set(x, grp.get(grp.get(x))); x = grp.get(x); } return x; };
  for (let i = 0; i < ix.count; i++) {
    const t = typeAt(i);
    if (t === 'SHAPE_REPRESENTATION_RELATIONSHIP' || t === 'REPRESENTATION_RELATIONSHIP') {
      const e = get(ix.ids[i]); if (!e) continue;
      const a = ref(e.params[2]), b = ref(e.params[3]);
      if (repItems.has(a) && repItems.has(b)) grp.set(find(a), find(b));
    }
  }
  const groupProduct = new Map();
  for (let i = 0; i < ix.count; i++) {
    if (typeAt(i) !== 'SHAPE_DEFINITION_REPRESENTATION') continue;
    const e = get(ix.ids[i]); if (!e) continue;
    const pd = pdsPd.get(ref(e.params[0])), rep = ref(e.params[1]);
    if (pdProduct.has(pd) && repItems.has(rep) && !groupProduct.has(find(rep))) groupProduct.set(find(rep), pdProduct.get(pd));
  }
  const solidProduct = new Map();
  for (const [rep, items] of repItems) {
    const pr = groupProduct.get(find(rep));
    if (pr === undefined) continue;
    for (const it of items) { const e = rec.get(it); if (e !== undefined && SOLID_TYPES.has(typeAt(e)) && !solidProduct.has(it)) solidProduct.set(it, pr); }
  }
  // the tree, parents first; the same product under one parent is one line with a count
  const tree = [], roots = [];
  const topPds = [...pdProduct.keys()].filter((pd) => !isChild.has(pd) && kids.has(pd));
  const seen = new Set();
  const walk = (pd, depth, count) => {
    if (tree.length >= 2000 || depth > 16) return;
    const pr = products[pdProduct.get(pd)];
    tree.push({ name: pr.name, depth, count });
    if (seen.has(pd + ':' + depth) && depth > 0) return;
    seen.add(pd + ':' + depth);
    const byProd = new Map();
    for (const c of kids.get(pd) || []) byProd.set(c, (byProd.get(c) || 0) + 1);
    for (const [c, n] of byProd) walk(c, depth + 1, n);
  };
  for (const pd of topPds) { roots.push(products[pdProduct.get(pd)].name); walk(pd, 0, 1); }
  return { products, tree, roots, solidProduct, colours, schema: ix.schema || '' };
}

// ------------------------------------------------------------------------------------------------ zip and inputs

/** Inputs [{ name, bytes: () => Promise<Uint8Array> | Uint8Array }] from the picker, a folder, or a zip: .step/.stp files only. */
export async function expandInputs(inputs, { onSkip = () => {} } = {}) {
  const out = [];
  let zipBytes = 0;
  for (const inp of inputs) {
    const name = String(inp.name || '');
    if (/\.zip$/i.test(name)) {
      let map;
      try { map = MI.readZip(await inp.bytes()); } catch (err) { out.push({ name, size: 0, bytes: null, failed: err && err.code ? { key: err.code, vars: err.vars } : { key: 'step.batch.zip_bad', vars: {} } }); continue; }
      for (const [entry, read] of [...map].sort((a, b) => a[0].localeCompare(b[0]))) {
        if (entry.endsWith('/') || /(^|\/)__MACOSX\//.test(entry) || /(^|\/)\._/.test(entry)) continue;
        if (!STEP_NAME.test(entry)) { onSkip({ name: name + '/' + entry, why: 'not_step' }); continue; }
        out.push({ name: name + '/' + entry, size: 0, bytes: async () => { const b = await read(); zipBytes += b.length; if (zipBytes > MAX_ZIP_BYTES) throw Object.assign(new Error('zip_total'), { code: 'step.batch.zip_total' }); return b; } });
      }
    } else if (STEP_NAME.test(name)) out.push({ name, size: inp.size || 0, bytes: async () => inp.bytes() });
    else onSkip({ name, why: 'not_step' });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ one file

const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const mmul = (a, b) => { const r = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) for (let k = 0; k < 4; k++) r[c * 4 + rr] += a[k * 4 + rr] * b[c * 4 + k]; return r; };
/** Rigid inverse of a column-major 4x4 (rotation transposed); null when the matrix scales, shears or mirrors. */
function rigidInv(m, tol = 1e-6) {
  const R = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];   // columns x, y, z
  const dot = (a, b) => R[a * 3] * R[b * 3] + R[a * 3 + 1] * R[b * 3 + 1] + R[a * 3 + 2] * R[b * 3 + 2];
  if (Math.abs(dot(0, 0) - 1) > tol || Math.abs(dot(1, 1) - 1) > tol || Math.abs(dot(2, 2) - 1) > tol || Math.abs(dot(0, 1)) > tol || Math.abs(dot(0, 2)) > tol || Math.abs(dot(1, 2)) > tol) return null;
  const det = R[0] * (R[4] * R[8] - R[5] * R[7]) - R[3] * (R[1] * R[8] - R[2] * R[7]) + R[6] * (R[1] * R[5] - R[2] * R[4]);
  if (det < 0) return null;
  const t = [m[12], m[13], m[14]];
  return [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0,
    -(m[0] * t[0] + m[1] * t[1] + m[2] * t[2]), -(m[4] * t[0] + m[5] * t[1] + m[6] * t[2]), -(m[8] * t[0] + m[9] * t[1] + m[10] * t[2]), 1];
}
const apply = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const applyDir = (m, d) => [m[0] * d[0] + m[4] * d[1] + m[8] * d[2], m[1] * d[0] + m[5] * d[1] + m[9] * d[2], m[2] * d[0] + m[6] * d[1] + m[10] * d[2]];
function moveSurf(s, m) {
  if (!s) return null;
  const out = { ...s };
  for (const k of ['o', 'c']) if (s[k]) out[k] = apply(m, s[k]);
  for (const k of ['n', 'd']) if (s[k]) out[k] = applyDir(m, s[k]);
  return out;
}
/** The solid moved by m (positions, exact surfaces). */
function moved(s, m) {
  const pos = new Float64Array(s.positions.length);
  for (let i = 0; i < pos.length; i += 3) { const q = apply(m, [s.positions[i], s.positions[i + 1], s.positions[i + 2]]); pos[i] = q[0]; pos[i + 1] = q[1]; pos[i + 2] = q[2]; }
  return { ...s, positions: pos, surfs: (s.surfs || []).map((q) => moveSurf(q, m)) };
}
const Rz2y = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1];   // file (x, y, z) -> part (x, z, -y): what meshImport's up: 'z' does
const Ry2z = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];
const keyOfT = (T) => T.map((v) => (Math.abs(v) < 1e-9 ? 0 : +v.toFixed(6))).join(',');
/** readStep's material as a part's, or null (no density, or one out of a part's range). */
function partMaterial(m) {
  if (!m || m.density === undefined) return null;
  try { return readMaterial({ name: m.name, density: m.density }); } catch { return null; }
}

/**
 * Read one file: its parts and what happened. Never throws for a bad file: the result says failed and why (an error code and
 * its vars, worded by the UI). `parts`: [{ name, number, description, part (a PartCraft part object), instances: [{ place, label }] }].
 */
export function readFileEntry(input, fileName, { tol = null, partNames = 'auto' } = {}) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const result = { name: fileName, status: 'opened', why: null, warnings: [], products: 0, solids: 0, faces: 0, instances: 0, tree: [], colours: 0 };
  const fail = (key, vars = {}) => { result.status = 'failed'; result.why = { key, vars }; return { result, parts: [] }; };
  if (!/^\s*ISO-10303-21;/.test(new TextDecoder('latin1').decode(bytes.subarray(0, 4096)))) return fail('step.batch.not_step');
  let r, prod = null;
  try { r = readStep(bytes, { tol }); } catch (err) { return fail(err && err.code ? err.code : 'step.batch.read_failed', err && err.vars ? err.vars : { why: String(err && err.message ? err.message : err) }); }
  try { prod = scanProducts(bytes); } catch { prod = null; result.warnings.push({ key: 'step.batch.no_products', vars: {} }); }
  const fileBase = clean(baseName(fileName), 100) || 'Imported';
  if (prod) { result.products = prod.products.length; result.tree = prod.tree; result.colours = prod.colours; }
  result.solids = r.counts.solids; result.faces = r.counts.faces; result.instances = r.counts.instances;
  for (const n of r.notes) result.warnings.push({ key: n.key, vars: n.vars || {} });
  if (prod && prod.colours) result.warnings.push({ key: 'step.batch.colours_not_read', vars: { n: prod.colours } });
  const surfaceOnly = r.solids.filter((s) => s.kind === 'surface').length;
  if (surfaceOnly) result.warnings.push({ key: 'step.batch.surfaces', vars: { n: surfaceOnly } });
  const material = partMaterial(r.material);   // MW.722: each part of this file gets it

  // group the placed solids: product -> same solid set -> placements
  const nameOfProduct = (s) => {
    const pi = prod ? prod.solidProduct.get(s.solid) : undefined;
    return pi === undefined ? null : prod.products[pi];
  };
  // copies of one product share a placement matrix; a product with several solids has one solid per (copy, solid)
  const perT = new Map();   // product name -> Map(Tkey -> { T, solids[] })
  for (const s of r.solids) {
    const pr = nameOfProduct(s);
    const pn = pr ? pr.name : null;
    const k = pn === null ? '' : pn;
    if (!perT.has(k)) perT.set(k, { product: pr, copies: new Map() });
    const slot = perT.get(k);
    const tk = keyOfT(s.T || IDENT);
    if (!slot.copies.has(tk)) slot.copies.set(tk, { T: s.T || IDENT, solids: [] });
    slot.copies.get(tk).solids.push(s);
  }
  const named = [...perT.keys()].filter((k) => k !== '');
  const several = named.length > 1;   // an assembly: several products placed
  const top = prod && prod.roots.length ? prod.roots[0] : fileBase;
  const parts = [];
  // every distinct part of the file first: the file's-name choice numbers them across products
  const groups = [...perT].map(([pn, { product, copies }]) => {
    // the first copy is the part; the others whose solid ids match are more instances of it
    const list = [...copies.values()];
    const sig = (c) => c.solids.map((x) => x.solid).sort((a, b) => a - b).join(',');
    const protos = [];   // { c0, inv, same: [copy] }
    for (const c of list) {
      const p = protos.find((q) => sig(q.c0) === sig(c) && q.inv);
      if (p) p.same.push(c); else protos.push({ c0: c, inv: rigidInv(c.T), same: [c] });
    }
    return { pn, product, protos };
  });
  const total = groups.reduce((n, g) => n + g.protos.length, 0);
  let nth = 0;
  for (const { pn, product, protos } of groups) {
    const ownName = (pr) => (partNames === 'solid' ? MI.cleanSolidName(pr.c0.solids[0].name) : '');
    const own = protos.map(ownName);
    for (const [pi, pr] of protos.entries()) {
      nth++;
      const local = pr.inv ? pr.c0.solids.map((s) => moved(s, pr.inv)) : pr.c0.solids;
      const placeCopies = pr.inv ? pr.same : [pr.c0];
      const mesh = MI.meshFromStep({ solids: local, notes: [] });
      const fixed = MI.repairMesh(mesh);
      const rep = fixed.report;
      const name = clean(pn || (r.solids.length === 1 ? fileBase : (pr.c0.solids[0].name || fileBase)), 100) || fileBase;
      let label = protos.length > 1 ? name + ' (' + (pi + 1) + ')' : name;
      if (partNames === 'file') label = total > 1 ? fileBase + ' (' + nth + ')' : fileBase;
      else if (own[pi]) label = own.filter((x) => x === own[pi]).length > 1 ? own[pi] + ' (' + (pi + 1) + ')' : own[pi];
      const part = P.newPart(label);
      if (material) part.material = { ...material };
      P.addFeature(part, 'import', { file: clean(fileName, 200), mesh: MI.encodeMesh(fixed), units: 'mm', up: 'z', op: 'add', report: rep });
      if (!rep.closed) result.warnings.push({ key: 'step.batch.not_closed', vars: { name: label, open: rep.openEdges || 0, bad: rep.nonManifold || 0 } });
      const instances = placeCopies.map((c) => ({
        place: pr.inv ? mmul(Rz2y, mmul(c.T, Ry2z)) : IDENT.slice(),   // part frame = Rz2y(file frame); a placement that scales or mirrors keeps the part in file coordinates
        label: several ? clean(top, 60) + ' / ' + label : label,
      }));
      if (!pr.inv) result.warnings.push({ key: 'step.batch.placement_scaled', vars: { name: label } });
      parts.push({ name: label, number: product && product.id !== product.name ? product.id : '', description: product ? product.description : '', part, instances });
    }
  }
  if (!parts.length) return fail('step.err.no_solids');
  if (result.warnings.length) result.status = 'warnings';
  return { result, parts };
}

// ------------------------------------------------------------------------------------------------ one file, read by an add-on

/**
 * 0.12: a file read by an add-on's STEP importer (api.files.importer, e.g. Steel shop files), when one is registered. `got` is what the importer returned
 * ({ partcraft: readStep-shaped closed meshes, noteTexts }); the bodies come already placed as the file places them, so the whole file is ONE part (one import
 * feature holding every body, with the names and colours the file gives) with one instance at the origin, as File > Open makes it. Copies of one product are not
 * folded into instances here (the importer gives no placement matrices). The product tree is read from the file for the report, as for the other reader.
 */
export function readFileViaAddon(got, bytes, fileName) {
  const result = { name: fileName, status: 'opened', why: null, warnings: [], products: 0, solids: 0, faces: 0, instances: 0, tree: [], colours: 0 };
  const fail = (text) => { result.status = 'failed'; result.why = { text }; return { result, parts: [] }; };
  const r = got && got.partcraft;
  if (!r || !Array.isArray(r.solids) || !r.solids.length) return fail(null);
  let prod = null;
  try { prod = scanProducts(bytes); } catch { prod = null; }
  if (prod) { result.products = prod.products.length; result.tree = prod.tree; }
  result.solids = r.counts ? r.counts.solids : r.solids.length; result.faces = r.counts ? r.counts.faces : 0; result.instances = r.counts ? r.counts.instances : r.solids.length;
  for (const t of got.noteTexts || []) result.warnings.push({ text: String(t) });
  const fileBase = clean(baseName(fileName), 100) || 'Imported';
  const mesh = MI.meshFromStep({ solids: r.solids, notes: [] });
  const fixed = MI.sealedMesh(mesh);
  const rep = fixed.report;
  const styles = MI.stepStyles(r);
  const name = clean(prod && prod.roots.length ? prod.roots[0] : prod && prod.products.length === 1 ? prod.products[0].name : fileBase, 100) || fileBase;
  const part = P.newPart(name);
  const found = readStepMaterial(bytes);   // MW.722: from the file itself (the add-on gives shapes only)
  const material = partMaterial(found.material);
  if (material) part.material = material;
  if (found.noUnit) result.warnings.push({ key: 'step.note.material_no_unit', vars: { n: 1 } });
  if (found.count > 1) result.warnings.push({ key: 'step.note.materials', vars: { n: found.count } });
  P.addFeature(part, 'import', { file: clean(fileName, 200), mesh: MI.encodeMesh(fixed), units: 'mm', up: 'z', op: 'add', report: rep, ...(styles ? { solids: styles.solids, ...(styles.fcol ? { fcol: styles.fcol } : {}) } : {}) });
  if (!rep.closed) result.warnings.push({ key: 'step.batch.not_closed', vars: { name, open: rep.openEdges || 0, bad: rep.nonManifold || 0 } });
  if (result.warnings.length) result.status = 'warnings';
  return { result, parts: [{ name, number: '', description: '', part, instances: [{ place: IDENT.slice(), label: name }] }] };
}

// ------------------------------------------------------------------------------------------------ the project

/** Put the read files into one assembly. `files` = [{ name, result, parts }] in order; a file that would pass the part or
 *  instance limit is marked failed (the rest still go in). Returns the assembly, or null when nothing was opened. */
export function buildProject(files, name = 'Imported STEP files') {
  const asm = A.newAssembly(clean(name, 100) || 'Imported STEP files');
  let nParts = 0, nInst = 0;
  const used = new Map();
  for (const f of files) {
    if (f.result.status === 'failed' || !f.parts) continue;
    const addParts = f.parts.length, addInst = f.parts.reduce((n, p) => n + p.instances.length, 0);
    if (nParts + addParts > MAX_PARTS) { f.result.status = 'failed'; f.result.why = { key: 'step.batch.too_many_parts', vars: { max: MAX_PARTS } }; f.parts = []; continue; }
    if (nInst + addInst > MAX_INSTANCES) { f.result.status = 'failed'; f.result.why = { key: 'step.batch.too_many_instances', vars: { max: MAX_INSTANCES } }; f.parts = []; continue; }
    for (const p of f.parts) {
      const pid = 'p' + asm.seq++;
      const entry = { name: p.name, part: JSON.parse(P.toJSON(p.part)) };
      if (p.part.material) entry.material = { name: p.part.material.name, density: p.part.material.density };   // MW.722: the parts list's material
      if (p.number) entry.number = p.number;
      if (p.description) entry.description = p.description;
      asm.parts[pid] = entry; nParts++;
      for (const inst of p.instances) {
        const n = (used.get(inst.label) || 0) + 1; used.set(inst.label, n);
        asm.instances.push({ id: 'i' + asm.seq++, part: pid, name: (n > 1 ? inst.label + '<' + n + '>' : inst.label).slice(0, 80), place: inst.place.slice() });
        nInst++;
      }
    }
  }
  const counts = { files: files.length, opened: 0, warnings: 0, failed: 0, parts: nParts, instances: nInst };
  for (const f of files) counts[f.result.status === 'opened' ? 'opened' : f.result.status === 'warnings' ? 'warnings' : 'failed']++;
  return { asm: nParts ? asm : null, results: files.map((f) => f.result), counts };
}

/** The whole batch: expand, read each (a pause between files so the page paints), build. */
export async function openMany(inputs, { name = 'Imported STEP files', partNames = 'auto', onProgress = () => {}, shouldStop = () => false, pause = () => new Promise((r) => setTimeout(r, 0)), addon = null } = {}) {
  // addon (0.12): async (name, bytes) => the importer's answer for one file, or null to read it with this app's own reader; it throws one plain sentence for a file it refuses
  // (an error with `.stopped` = Stop was pressed on its busy card: this file and every one after it are left)
  let stoppedByCard = false;
  const skipped = [];
  const entries = await expandInputs(inputs, { onSkip: (s) => skipped.push(s) });
  const list = entries.slice(0, MAX_FILES);
  if (entries.length > MAX_FILES) for (const e of entries.slice(MAX_FILES)) skipped.push({ name: e.name, why: 'over_limit' });
  const files = [];
  onProgress({ phase: 'start', total: list.length, files: list.map((e) => e.name) });
  for (let i = 0; i < list.length; i++) {
    if (shouldStop()) { onProgress({ phase: 'stopped', index: i }); break; }
    const e = list[i];
    onProgress({ phase: 'reading', index: i, name: e.name, total: list.length });
    await pause();
    let out;
    if (e.failed) out = { result: { name: e.name, status: 'failed', why: e.failed, warnings: [], products: 0, solids: 0, faces: 0, instances: 0, tree: [], colours: 0 }, parts: [] };
    else {
      let bytes;
      try { bytes = await e.bytes(); } catch (err) { bytes = null; out = { result: { name: e.name, status: 'failed', why: { key: err && err.code ? err.code : 'step.batch.cannot_read', vars: {} }, warnings: [], products: 0, solids: 0, faces: 0, instances: 0, tree: [], colours: 0 }, parts: [] }; }
      if (bytes && addon) {
        const failedWith = (text) => ({ result: { name: e.name, status: 'failed', why: { text }, warnings: [], products: 0, solids: 0, faces: 0, instances: 0, tree: [], colours: 0 }, parts: [] });
        try {
          const got = await addon(e.name, bytes);
          out = got ? readFileViaAddon(got, bytes, e.name) : readFileEntry(bytes, e.name, { partNames });
          if (out.result.status === 'failed' && !out.result.why) out = failedWith(null);
        } catch (err) {
          out = failedWith(err && err.message ? String(err.message) : String(err));
          if (err && err.stopped) stoppedByCard = true;
        }
      } else if (bytes) out = readFileEntry(bytes, e.name, { partNames });
    }
    files.push({ name: e.name, ...out });
    onProgress({ phase: 'read', index: i, name: e.name, total: list.length, result: out.result });
    if (stoppedByCard) { onProgress({ phase: 'stopped', index: i + 1 }); break; }
  }
  const built = buildProject(files, name);
  onProgress({ phase: 'done', counts: built.counts });
  return { asm: built.asm, results: built.results, skipped, counts: built.counts, ...(stoppedByCard ? { stopped: true } : {}) };
}
