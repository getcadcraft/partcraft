/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: STEP file content (asm-ui.js words what is said about it). */
/**
 * step-asm-write.js — MW.1484: an assembly as ONE STEP file that keeps its parts, sub-assemblies, names and colors (DOM-free).
 *
 * Written from the entity definitions of ISO 10303-41 (product structure), -43 (representations), -44 (assembly occurrences) and
 * -46 (presentation). No geometry is written here: each distinct part is written by the writers a single part uses
 * (step-exact.js, or export.js stepFaceted where a solid cannot be written exactly) and its solids are copied, with new record
 * numbers, under that part's product.
 *
 *   one part file        one PRODUCT … SHAPE_REPRESENTATION, however many copies stand in the assembly
 *   a sub-assembly       a PRODUCT with no solids; identical ones share it
 *   a placed copy        NEXT_ASSEMBLY_USAGE_OCCURRENCE + CONTEXT_DEPENDENT_SHAPE_REPRESENTATION + ITEM_DEFINED_TRANSFORMATION
 *   colors (AP214/242)   STYLED_ITEM on a part's solids and single faces; CONTEXT_DEPENDENT_OVER_RIDING_STYLED_ITEM for a copy
 *                        with a color of its own
 *
 * The file is Z up (the parts are Y up). A mirrored copy is a product of its own (two placements cannot mirror).
 *
 *   assemblyStep({ name, schema, parts: { pid: { name, number, part, regen, material } }, instances: [{ part, name, sub, color,
 *     matrix }], subs: [{ id, name, parent }] }, { date }) → { text, counts: { products, occurrences, solids, faceted, mirrored, colors } }
 */
import { stepExact } from './step-exact.js';
import { stepFaceted } from './export.js';
import { asAp203 } from './step-ap203.js';
import { materialRecords } from './step-material.js';
import { solidsOf, bodiesOfSolids, opacityOfBody, splitShells, partIds } from './step-body-products.js';   // MW.1549
import { nameByPlace } from './step-face-names.js';
import { triangleColors } from './face-colors.js';
import { resolveAppearance } from './render-finishes.js';
import { formatString } from './step/part21.js';

const HEX = /^#[0-9a-f]{6}$/i;
const hexOf = (c) => (HEX.test(c || '') ? c.toLowerCase() : null);
/** The color a part with none takes in the file when only some of its copies are colored (the reader reads it back as none). */
export const PLAIN = '#c8ced6';
const TAG = 'CCRGB';

const real = (v) => {
  const x = Math.abs(v) < 1e-12 ? 0 : v;
  let [m, e] = String(x).toUpperCase().split('E');
  if (!m.includes('.')) m += '.';
  return e === undefined ? m : m + 'E' + e;
};

// ------------------------------------------------------------------------------------------------ 4 × 4, column-major
const mul = (a, b) => { const r = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) for (let k = 0; k < 4; k++) r[c * 4 + rr] += a[k * 4 + rr] * b[c * 4 + k]; return r; };
const rigidInv = (m) => [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0,
  -(m[0] * m[12] + m[1] * m[13] + m[2] * m[14]), -(m[4] * m[12] + m[5] * m[13] + m[6] * m[14]), -(m[8] * m[12] + m[9] * m[13] + m[10] * m[14]), 1];
const det3 = (m) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const Y2Z = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];   // part (x, y, z) -> file (x, -z, y)
const inFile = (m) => mul(Y2Z, mul(m, rigidInv(Y2Z)));
const MIRROR_X = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

// ------------------------------------------------------------------------------------------------ a part's colors

/** The color of the whole part: the finish chosen for it, else the one an imported body came with, else none. */
function partColor(part) {
  const a = part ? resolveAppearance(part) : null;
  if (a && a.from === 'chosen' && HEX.test(a.color || '')) return a.color.toLowerCase();
  const imp = (part?.features || []).find((f) => f.type === 'import' && !f.suppressed && f.solids?.[0]?.colour);
  return imp ? hexOf(imp.solids[0].colour) : null;
}

/** A color per triangle where it differs from the part's: a color given to a face or a step, else the imported file's. */
export function triColors(part, regen, base) {
  const mesh = regen?.mesh;
  if (!mesh?.indices?.length) return null;
  const own = triangleColors(part?.faceColors, regen.faces, mesh, part?.featureColors);
  const n = mesh.indices.length / 3, out = new Array(n).fill(null);
  let any = false;
  for (let t = 0; t < n; t++) {
    const file = mesh.triStyle && mesh.styles ? mesh.styles[mesh.triStyle[t]]?.colour : null;
    const c = hexOf(own?.[t]) || hexOf(file);
    if (c && c !== base) { out[t] = c; any = true; }
  }
  return any ? out : null;
}


// ------------------------------------------------------------------------------------------------ one part's solids

const RECORD = /^#(\d+)=(.*);$/gm;
const REFS = /'(?:[^']|'')*'|#(\d+)/g;
const REP = /^(ADVANCED_BREP_SHAPE_REPRESENTATION|FACETED_BREP_SHAPE_REPRESENTATION)\('(?:[^']|'')*',\(([^)]*)\),#\d+\)$/;

const mirroredMesh = (mesh) => {
  const positions = Float64Array.from(mesh.positions), indices = Uint32Array.from(mesh.indices);
  for (let i = 0; i < positions.length; i += 3) positions[i] = -positions[i];
  for (let i = 0; i < indices.length; i += 3) { const k = indices[i + 1]; indices[i + 1] = indices[i + 2]; indices[i + 2] = k; }
  return { ...mesh, positions, indices };
};

/** → { type: the representation's entity, items: ['#n'], records: Map n → body, faces: [[n, '#hex']], faceted } */
function partSolids(p, colors, mirrored, date) {
  const regen = mirrored ? { ...p.regen, mesh: mirroredMesh(p.regen.mesh), faces: [] } : p.regen;
  const palette = colors ? [...new Set(colors.filter(Boolean))] : [];
  const tags = palette.map((c) => TAG + c.slice(1));
  const triColor = colors ? Int32Array.from(colors, (c) => (c ? palette.indexOf(c) : -1)) : null;
  let text = null, faceted = false;
  if (!mirrored) {
    try {
      // MW.1644: the exact kernel's own file of the part when there is one (p.stepText), else written from the mesh and its faces
      text = p.stepText || stepExact(regen, p.name, { schema: 'AP242', segments: p.part?.resolution || 64, date }).text;
      if (palette.length) text = nameByPlace(text, { mesh: { positions: regen.mesh.positions, indices: regen.mesh.indices, triFace: triColor } }, tags).text;
    } catch { text = null; }
  }
  if (text === null) {
    faceted = true;
    const P = regen.mesh.positions, up = new Float64Array(P.length);
    for (let i = 0; i < P.length; i += 3) { up[i] = P[i]; up[i + 1] = -P[i + 2]; up[i + 2] = P[i + 1]; }
    text = stepFaceted({ positions: up, indices: regen.mesh.indices, ...(triColor ? { triFace: triColor } : {}) }, p.name, { schema: 'AP242', date, faceNames: triColor ? tags : null }).text;
  }
  const clearBodies = Object.values(p.part?.bodyInfo || {}).some((e) => e.opacity < 1);
  if (clearBodies) text = splitShells(text, { ...p.regen, mesh: regen.mesh });   // MW.1549: a see-through body is a solid of its own in a faceted part too
  const all = new Map();
  for (const m of text.matchAll(RECORD)) all.set(+m[1], m[2]);
  let rep = null;
  for (const body of all.values()) { rep = REP.exec(body); if (rep) break; }
  if (!rep) throw new Error('no solid in the part written');
  const items = rep[2].split(',').map((x) => +x.slice(1)).filter((n) => !/^AXIS2_PLACEMENT_3D/.test(all.get(n)));
  const records = new Map(), faces = [], todo = [...items];
  while (todo.length) {
    const n = todo.pop();
    if (records.has(n)) continue;
    let body = all.get(n);
    body = body.replace(/^((?:ADVANCED_FACE|FACE_SURFACE)\()'CCRGB([0-9a-f]{6})'/, (m, lead, hex) => { faces.push([n, '#' + hex]); return lead + "''"; });
    records.set(n, body);
    for (const r of body.matchAll(REFS)) if (r[1]) todo.push(+r[1]);
  }
  // MW.1549: each solid's and face's opacity, by the body it is
  const opacity = new Map(), solids = solidsOf(all), owner = bodiesOfSolids(solids, mirrored ? { ...p.regen, mesh: regen.mesh } : p.regen);
  solids.forEach((s, i) => { const a = opacityOfBody(p.part, owner[i]); if (a < 1) for (const n of [s.id, ...s.faces]) opacity.set(n, a); });
  return { type: rep[1], items, records, faces, faceted, opacity };
}

// ------------------------------------------------------------------------------------------------ the assembly

export function assemblyStep(doc, { date = new Date() } = {}) {
  const schema = doc.schema === 'AP214' || doc.schema === 'AP203' ? doc.schema : 'AP242';
  const colored = schema !== 'AP203', ap214 = schema === 'AP214';
  const subs = doc.subs || [];
  const subById = new Map(subs.map((g) => [g.id, g]));

  // ---- the products: one per part (and one per mirrored part)
  const leaf = new Map();   // key → { pid, mirrored, copies: [instance] }
  const placed = doc.instances.map((inst) => {
    const mirrored = det3(inst.matrix) < 0;
    const M = mirrored ? mul(inst.matrix, MIRROR_X) : Array.from(inst.matrix);
    const key = inst.part + (mirrored ? '|mirrored' : '');
    if (!leaf.has(key)) leaf.set(key, { key, pid: inst.part, mirrored, copies: [] });
    const made = { inst, key, frame: M };
    leaf.get(key).copies.push(made);
    return made;
  });

  // ---- the colors of a part, and of each of its copies
  for (const L of leaf.values()) {
    const p = doc.parts[L.pid];
    if (!p?.regen?.mesh?.indices?.length) throw new Error('part not built: ' + (p?.name || L.pid));
    const own = partColor(p.part);
    const given = L.copies.map((c) => hexOf(c.inst.color));
    // one color on every copy of a part that has none of its own is the part's color
    L.color = colored ? own || (given[0] && given.every((c) => c === given[0]) ? given[0] : null) : null;
    L.tri = colored ? triColors(p.part, p.regen, L.color) : null;
    L.copies.forEach((c, k) => { c.color = colored && given[k] && given[k] !== L.color ? given[k] : null; });
    if (!L.color && L.copies.some((c) => c.color)) L.color = PLAIN;
  }

  // ---- the tree
  const kids = new Map([[null, []]]);
  for (const g of subs) kids.set(g.id, []);
  const parentOf = (x) => (x && subById.has(x) ? x : null);
  const members = (gid) => placed.filter((c) => { for (let s = parentOf(c.inst.sub), n = 0; s && n < 64; s = parentOf(subById.get(s).parent), n++) if (s === gid) return true; return false; });
  const used = subs.filter((g) => members(g.id).length);
  const frameOf = new Map(used.map((g) => [g.id, members(g.id)[0].frame]));
  for (const c of placed) kids.get(parentOf(c.inst.sub)).push({ leaf: c });
  for (const g of used) kids.get(parentOf(g.parent)).push({ sub: g });
  const localName = (name, parent) => {
    const lead = parent ? parent.name + ' / ' : '';
    if (parent && name.startsWith(lead)) return { name: name.slice(lead.length), full: false };
    return { name, full: !!parent };
  };

  // ---- records
  const out = [];
  let next = 0;
  const add = (body) => { out.push('#' + ++next + '=' + body + ';'); return '#' + next; };
  const reserve = () => ++next;
  const put = (n, body) => out.push('#' + n + '=' + body + ';');
  const str = formatString;
  const ctx = add(ap214 ? "APPLICATION_CONTEXT('core data for automotive mechanical design processes')" : "APPLICATION_CONTEXT('managed model based 3d engineering')");
  add(ap214 ? `APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${ctx})` : `APPLICATION_PROTOCOL_DEFINITION('international standard','ap242_managed_model_based_3d_engineering',2011,${ctx})`);
  const pctx = add(`PRODUCT_CONTEXT('',${ctx},'mechanical')`);
  const pdc = add(`PRODUCT_DEFINITION_CONTEXT('part definition',${ctx},'design')`);
  const lu = add('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))');
  const au = add('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))');
  const su = add('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
  const unc = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-05),${lu},'distance_accuracy_value','confusion accuracy')`);
  const gctx = add(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${unc}))GLOBAL_UNIT_ASSIGNED_CONTEXT((${lu},${au},${su}))REPRESENTATION_CONTEXT('Context #1','3D Context with UNIT and UNCERTAINTY'))`);
  const vec = (type, v) => add(`${type}('',(${v.map(real).join(',')}))`);
  const axis = (m) => add(`AXIS2_PLACEMENT_3D('',${vec('CARTESIAN_POINT', [m[12], m[13], m[14]])},${vec('DIRECTION', [m[8], m[9], m[10]])},${vec('DIRECTION', [m[0], m[1], m[2]])})`);

  const ids = new Set(), products = [];
  const product = (id, name, revision = '') => {
    let unique = id;
    for (let n = 2; ids.has(unique.toLowerCase()); n++) unique = id + '-' + n;
    ids.add(unique.toLowerCase());
    const prod = add(`PRODUCT(${str(unique)},${str(name)},'',(${pctx}))`);
    products.push(prod);
    const pdf = add(`PRODUCT_DEFINITION_FORMATION(${str(revision)},'',${prod})`);   // MW.1549
    const pd = add(`PRODUCT_DEFINITION('design','',${pdf},${pdc})`);
    const pds = add(`PRODUCT_DEFINITION_SHAPE('','',${pd})`);
    const rep = '#' + reserve();
    add(`SHAPE_DEFINITION_REPRESENTATION(${pds},${rep})`);
    const origin = axis(IDENT);
    return { pd, rep, origin };
  };

  // styles
  const styleRefs = new Map(), styled = [];
  const style = (hex, opacity = 1) => {
    const key = hex + '|' + opacity;
    let use = styleRefs.get(key);
    if (!use) {
      const rgb = add(`COLOUR_RGB('',${[1, 3, 5].map((k) => real(parseInt(hex.slice(k, k + 2), 16) / 255)).join(',')})`);
      const fill = add(`SURFACE_STYLE_FILL_AREA(${add(`FILL_AREA_STYLE('',(${add(`FILL_AREA_STYLE_COLOUR('',${rgb})`)}))`)})`);
      const sides = [fill];
      if (opacity < 1) sides.push(add(`SURFACE_STYLE_RENDERING_WITH_PROPERTIES(.NORMAL_SHADING.,${rgb},(${add(`SURFACE_STYLE_TRANSPARENT(${real(+(1 - opacity).toFixed(4))})`)}))`));
      const side = add(`SURFACE_SIDE_STYLE('',(${sides.join(',')}))`);
      styleRefs.set(key, use = add(`PRESENTATION_STYLE_ASSIGNMENT((${add(`SURFACE_STYLE_USAGE(.BOTH.,${side})`)}))`));
    }
    return use;
  };

  // ---- the parts
  let solids = 0, faceted = 0, mirrored = 0;
  const made = new Map();   // leaf key → { pd, rep, origin, solids: [ref], styled: [ref] }
  for (const L of leaf.values()) {
    const p = doc.parts[L.pid], name = String(p.name || p.part?.name || 'Part') + (L.mirrored ? ' (mirrored)' : '');
    const geo = partSolids({ ...p, name }, L.tri, L.mirrored, date);
    const own = partIds(p.part);   // MW.1549: the number is the assembly entry's, else the part's own
    const P = product(String(p.number || own.number || name), name, own.revision);
    const map = new Map();
    for (const n of geo.records.keys()) map.set(n, reserve());
    for (const [n, body] of geo.records) {
      let b = body.replace(REFS, (m, r) => (r ? '#' + map.get(+r) : m));
      b = b.replace(/^(MANIFOLD_SOLID_BREP|BREP_WITH_VOIDS|FACETED_BREP)\('(?:[^']|'')*'/, (m, type) => type + '(' + str(name));
      put(map.get(n), b);
    }
    P.solids = geo.items.map((n) => '#' + map.get(n));
    put(+P.rep.slice(1), `${geo.type}(${str(name)},(${[P.origin, ...P.solids].join(',')}),${gctx})`);
    P.styled = [];
    // MW.1549: see-through per body (AP203 too, on plain grey); a solid with neither color nor opacity is not styled
    geo.items.forEach((n, i) => {
      const a = geo.opacity.get(n) || 1, color = L.color || (a < 1 ? PLAIN : null);
      if (!color) return;
      const s = add(`STYLED_ITEM('color',(${style(color, a)}),${P.solids[i]})`);
      styled.push(s); P.styled.push([P.solids[i], s, a]);
    });
    for (const [n, hex] of geo.faces) styled.push(add(`STYLED_ITEM('color',(${style(hex, geo.opacity.get(n) || 1)}),#${map.get(n)})`));
    if (p.material) materialRecords(add, P.pd, p.material);
    solids += P.solids.length;
    if (geo.faceted) faceted++;
    if (L.mirrored) mirrored++;
    made.set(L.key, P);
  }

  // ---- sub-assemblies (deepest first, identical ones once) and the assembly itself
  let occurrences = 0, occNo = 0;
  const rel = (a, b) => mul(rigidInv(a), b);
  const plainName = (g) => g.name.replace(/^.* \/ /, '').replace(/<\d+>$/, '') || g.name;
  const signature = (gid) => JSON.stringify([plainName(subById.get(gid)), kids.get(gid).map((k) => {
    const f = k.leaf ? k.leaf.frame : frameOf.get(k.sub.id);
    const what = k.leaf ? [k.leaf.key, k.leaf.color, localName(k.leaf.inst.name, subById.get(gid))] : [signature(k.sub.id), localName(k.sub.name, subById.get(gid))];
    return [what, rel(frameOf.get(gid), f).map((v) => Math.round(v * 1e6) || 0)];
  })]);
  const bySig = new Map();
  const assembly = (gid, name, id) => {
    const sig = gid ? signature(gid) : null;
    if (sig && bySig.has(sig)) return bySig.get(sig);
    const children = kids.get(gid).map((k) => {
      const parent = gid ? subById.get(gid) : null;
      const child = k.leaf ? made.get(k.leaf.key) : assembly(k.sub.id, plainName(k.sub), null);
      const frame = k.leaf ? k.leaf.frame : frameOf.get(k.sub.id);
      return { child, place: gid ? rel(frameOf.get(gid), frame) : frame, label: localName(k.leaf ? k.leaf.inst.name : k.sub.name, parent), color: k.leaf?.color || null };
    });
    const P = product(id || name, name);
    const items = [P.origin];
    for (const c of children) {
      const at = axis(inFile(c.place));
      items.push(at);
      const nauo = add(`NEXT_ASSEMBLY_USAGE_OCCURRENCE('${++occNo}',${str(c.label.name)},${c.label.full ? "'full'" : "''"},${P.pd},${c.child.pd},$)`);
      const pds = add(`PRODUCT_DEFINITION_SHAPE('Placement','',${nauo})`);
      const idt = add(`ITEM_DEFINED_TRANSFORMATION('','',${c.child.origin},${at})`);
      const rr = add(`(REPRESENTATION_RELATIONSHIP('','',${c.child.rep},${P.rep})REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(${idt})SHAPE_REPRESENTATION_RELATIONSHIP())`);
      add(`CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(${rr},${pds})`);
      if (c.color) for (const [item, base, a] of c.child.styled) styled.push(add(`CONTEXT_DEPENDENT_OVER_RIDING_STYLED_ITEM('color',(${style(c.color, a)}),${item},${base},(${rr}))`));
      occurrences++;
    }
    put(+P.rep.slice(1), `SHAPE_REPRESENTATION(${str(name)},(${items.join(',')}),${gctx})`);
    if (sig) bySig.set(sig, P);
    return P;
  };
  const rootName = String(doc.name || 'Assembly');
  assembly(null, rootName, rootName);

  add(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(${products.join(',')}))`);
  if (styled.length) add(`MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(${styled.join(',')}),${gctx})`);

  out.sort((a, b) => parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10));
  const text = ['ISO-10303-21;', 'HEADER;',
    `FILE_DESCRIPTION(('PartCraft assembly${faceted ? ' (some solids faceted)' : ''}'),'2;1');`,
    `FILE_NAME(${str(rootName + '.step')},'${date.toISOString().slice(0, 19)}',(''),(''),'PartCraft','PartCraft','');`,
    ap214 ? "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));" : "FILE_SCHEMA(('AP242_MANAGED_MODEL_BASED_3D_ENGINEERING_MIM_LF { 1 0 10303 442 1 1 4 }'));",
    'ENDSEC;', 'DATA;', ...out, 'ENDSEC;', 'END-ISO-10303-21;', ''].join('\n');
  return { text: schema === 'AP203' ? asAp203(text) : text, counts: { products: products.length, occurrences, solids, faceted, mirrored, colors: styled.length } };
}
