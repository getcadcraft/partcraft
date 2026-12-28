/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: STEP file content (the app words what is said about it). */
/**
 * step-body-products.js — MW.1549: what a single part's STEP file says beyond its shape (DOM-free). A text pass run after any of the
 * single-part writers (step-exact.js, export.js stepFaceted, the Exact Solids add-on, brep.js), so all of them say the same:
 *
 *   part number, revision   PRODUCT id and PRODUCT_DEFINITION_FORMATION id (ISO 10303-41)
 *   see-through bodies      SURFACE_STYLE_RENDERING_WITH_PROPERTIES + SURFACE_STYLE_TRANSPARENT on that body's solid and faces (-46)
 *   a product for each body the one product's solids, each moved under a product of its own, used once in the part's product
 *                           (NEXT_ASSEMBLY_USAGE_OCCURRENCE + CONTEXT_DEPENDENT_SHAPE_REPRESENTATION, -44, as step-asm-write.js)
 *
 *   finishStep(text, { part, regen, bodiesAsProducts, material, standard }) → { text, bodies: products written for bodies (0 = one product), clear }
 */
import { bodyLabel, WHOLE_PART } from './bodies.js';
import { standardText, readyName, addField, setValue, fieldsOf } from './part-props.js';
import { formatString } from './step/part21.js';
import { materialRecords } from './step-material.js';

/** The color a see-through body with no color of its own is written with (step-asm-write.js PLAIN): read back as no color. */
export const PLAIN = '#c8ced6';
/** Said in FILE_DESCRIPTION: the component products of this file are the bodies of one part. */
export const BODIES_MARK = 'PartCraft bodies as products';

const RECORD = /#(\d+)\s*=\s*((?:'(?:[^']|'')*'|[^';])*);/g;
const REFS = /'(?:[^']|'')*'|#(\d+)/g;
const SOLID = /^(MANIFOLD_SOLID_BREP|BREP_WITH_VOIDS|FACETED_BREP)\s*\(\s*'(?:[^']|'')*'/;
const REP = /^(ADVANCED_BREP_SHAPE_REPRESENTATION|FACETED_BREP_SHAPE_REPRESENTATION|SHAPE_REPRESENTATION)\s*\(\s*'(?:[^']|'')*'\s*,\s*\(([^)]*)\)\s*,\s*#(\d+)\s*\)$/;

const real = (v) => {
  const x = Math.abs(v) < 1e-12 ? 0 : v;
  let [m, e] = String(x).toUpperCase().split('E');
  if (!m.includes('.')) m += '.';
  return e === undefined ? m : m + 'E' + e;
};

const records = (text) => {
  const at = text.indexOf('DATA;'), out = new Map();
  for (const m of text.slice(at < 0 ? 0 : at).matchAll(RECORD)) out.set(+m[1], m[2].trim());
  return out;
};
const refsOf = (body) => { const out = []; for (const m of body.matchAll(REFS)) if (m[1]) out.push(+m[1]); return out; };

/** Every record of the text replaced / kept: `change` Map(number → new body). */
const rewrite = (text, change) => (change.size ? text.replace(RECORD, (rec, n) => (change.has(+n) ? '#' + n + '=' + change.get(+n) + ';' : rec)) : text);

function appender(text) {
  let n = 0;
  for (const m of text.matchAll(/#(\d+)\s*=/g)) n = Math.max(n, +m[1]);
  const lines = [];
  return {
    add: (body) => { lines.push('#' + ++n + '=' + body + ';'); return '#' + n; },
    reserve: () => ++n,
    put: (k, body) => lines.push('#' + k + '=' + body + ';'),
    into(t) { if (!lines.length) return t; const end = t.lastIndexOf('ENDSEC;'); return t.slice(0, end) + lines.join('\n') + '\n' + t.slice(end); },
  };
}

// ------------------------------------------------------------------------------------------------ solids and bodies

/** The solids of a STEP text: [{ id, faces: [record], points: up to 32 corner points in the file's axes }], in file order. */
export function solidsOf(recs) {
  const out = [];
  for (const [id, body] of recs) {
    if (!SOLID.test(body)) continue;
    const seen = new Set([id]), stack = [id], corners = [], faces = [];
    while (stack.length) {
      const r = recs.get(stack.pop());
      if (!r) continue;
      let pts = null;
      if (/^VERTEX_POINT\s*\(/.test(r)) pts = refsOf(r);
      else if (/^POLY_LOOP\s*\(/.test(r)) pts = refsOf(r);
      if (pts) {
        for (const k of pts) { const p = /\(\s*([-+0-9.Ee]+)\s*,\s*([-+0-9.Ee]+)\s*,\s*([-+0-9.Ee]+)\s*\)/.exec(recs.get(k) || ''); if (p) corners.push([+p[1], +p[2], +p[3]]); }
        continue;
      }
      for (const k of refsOf(r)) if (!seen.has(k)) { seen.add(k); stack.push(k); if (/^(ADVANCED_FACE|FACE_SURFACE)\s*\(/.test(recs.get(k) || '')) faces.push(k); }
    }
    const step = Math.max(1, Math.floor(corners.length / 32));
    out.push({ id, faces, points: corners.filter((_, i) => i % step === 0).slice(0, 32) });
  }
  return out;
}

/** body id → that body's mesh points (model axes, Y up). */
function bodyPoints(regen) {
  const m = regen?.mesh, fb = regen?.faceBody || regen?.importFaceBody, out = new Map();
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

function nearest(points, bodies) {
  let best = null;
  for (const [id, pts] of bodies) {
    let sum = 0;
    for (const p of points) { let d = Infinity; for (const q of pts) { const x = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (x < d) d = x; } sum += Math.sqrt(d); }
    const off = sum / points.length;
    if (!best || off < best.off) best = { id, off };
  }
  return best;
}

/** Each solid's body id (null when none is known). The writers put Z up; a writer that did not is found by trying Y up too. */
export function bodiesOfSolids(solids, regen) {
  const bodies = bodyPoints(regen);
  const ids = (regen?.bodies || []).map((b) => b.id).filter(Boolean);
  if (ids.length === 1) return solids.map(() => ids[0]);
  return solids.map((s) => {
    if (!s.points.length || !bodies.size) return null;
    const a = nearest(s.points.map((p) => [p[0], p[2], -p[1]]), bodies);
    if (a.off < 1e-3) return a.id;
    const b = nearest(s.points, bodies);
    return b.off < a.off ? b.id : a.id;
  });
}

/** A body's opacity as the file says it: its own, else the whole part's (1 = solid). */
export function opacityOfBody(part, id) {
  const info = part?.bodyInfo || {};
  const own = id ? info[id]?.opacity : undefined;
  const v = typeof own === 'number' ? own : info[WHOLE_PART]?.opacity;
  return typeof v === 'number' && v > 0 && v < 1 ? v : 1;
}

/**
 * The faceted writer puts every body's faces into one FACETED_BREP: give each body a solid of its own (its faces in a shell of
 * their own). A face's body is the one most of its corner points are mesh points of.
 */
export function splitShells(text, regen, part = null) {
  const bodies = bodyPoints(regen);
  if (bodies.size < 2) return text;
  const key = (p) => p.map((v) => Math.round(v * 1e3)).join(',');
  const at = new Map();
  for (const [id, pts] of bodies) for (const p of pts) { const k = key(p); if (!at.has(k)) at.set(k, []); if (!at.get(k).includes(id)) at.get(k).push(id); }
  const recs = records(text), w = appender(text), change = new Map(), more = new Map();   // old solid → new solids
  for (const [id, body] of recs) {
    const m = /^FACETED_BREP\s*\(\s*('(?:[^']|'')*')\s*,\s*#(\d+)\s*\)$/.exec(body);
    if (!m) continue;
    const shell = recs.get(+m[2]), faces = shell ? refsOf(shell) : [];
    const groups = new Map();
    for (const f of faces) {
      const pts = [];
      for (const b of refsOf(recs.get(f) || '')) { const loop = /^POLY_LOOP/.test(recs.get(+refsOf(recs.get(b) || '')[0]) || '') ? refsOf(recs.get(refsOf(recs.get(b))[0])) : []; for (const k of loop) { const c = /\(\s*([-+0-9.Ee]+)\s*,\s*([-+0-9.Ee]+)\s*,\s*([-+0-9.Ee]+)\s*\)/.exec(recs.get(k) || ''); if (c) pts.push([+c[1], +c[2], +c[3]]); } }
      const votes = new Map();
      for (const [x, y, z] of pts) for (const p of [[x, z, -y], [x, y, z]]) for (const b of at.get(key(p)) || []) votes.set(b, (votes.get(b) || 0) + 1);
      const body = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
      if (!groups.has(body)) groups.set(body, []);
      groups.get(body).push(f);
    }
    // a renamed body's name on its solid, as the exact writers have it (step-names.js)
    const nameOf = (b) => { const own = part?.bodyInfo?.[b]?.name; return own ? formatString(clean(own)) : m[1]; };
    if (groups.size < 2) continue;
    const list = [...groups.values()], keys = [...groups.keys()];
    if (nameOf(keys[0]) !== m[1]) change.set(id, `FACETED_BREP(${nameOf(keys[0])},#${m[2]})`);
    change.set(+m[2], `CLOSED_SHELL('',(${list[0].map((f) => '#' + f).join(',')}))`);
    more.set(id, list.slice(1).map((fs, i) => +w.add(`FACETED_BREP(${nameOf(keys[i + 1])},${w.add(`CLOSED_SHELL('',(${fs.map((f) => '#' + f).join(',')}))`)})`).slice(1)));
  }
  if (!more.size) return text;
  const styled = [];
  for (const [k, body] of recs) {
    const rep = REP.exec(body);
    if (rep) {
      const items = refsOf('(' + rep[2] + ')');
      if (items.some((x) => more.has(x))) change.set(k, body.replace(/\(([^()]*)\)(\s*,\s*#\d+\s*\))$/, (m, list, tail) => `(${items.flatMap((x) => [x, ...(more.get(x) || [])]).map((x) => '#' + x).join(',')})` + tail));
    }
    const s = /^STYLED_ITEM\s*\(\s*('(?:[^']|'')*')\s*,\s*(\([^)]*\))\s*,\s*#(\d+)\s*\)$/.exec(body);
    if (s) for (const x of more.get(+s[3]) || []) styled.push(w.add(`STYLED_ITEM(${s[1]},${s[2]},#${x})`));
  }
  if (styled.length) {
    const context = [...recs].find(([, b]) => /^\(\s*GEOMETRIC_REPRESENTATION_CONTEXT/.test(b))?.[0];
    w.add(`MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(${styled.join(',')}),#${context})`);
  }
  return w.into(rewrite(text, change));
}

// ------------------------------------------------------------------------------------------------ see-through bodies

/** The color a style record leads to ('#rrggbb'), or ''. */
function styleHex(recs, start) {
  const seen = new Set(), stack = [start];
  while (stack.length) {
    const k = stack.pop(), r = recs.get(k);
    if (!r || seen.has(k)) continue;
    seen.add(k);
    const m = /^COLOUR_RGB\s*\(\s*'(?:[^']|'')*'\s*,([^,]+),([^,]+),([^)]+)\)/.exec(r);
    if (m) return '#' + [1, 2, 3].map((i) => Math.max(0, Math.min(255, Math.round(Number(m[i]) * 255))).toString(16).padStart(2, '0')).join('');
    for (const x of refsOf(r).reverse()) stack.push(x);
  }
  return '';
}

/** Gives the solids in `clear` (Map solid record → opacity) see-through styles, on the solid and on each face of its that has a color. */
function seeThrough(text, clear, solids) {
  const recs = records(text);
  const itemOpacity = new Map(), needs = new Map();   // item → opacity; solids with no style yet
  for (const s of solids) {
    const a = clear.get(s.id);
    if (!a) continue;
    needs.set(s.id, a);
    itemOpacity.set(s.id, a);
    for (const f of s.faces) itemOpacity.set(f, a);
  }
  const w = appender(text), made = new Map();
  const style = (hex, opacity) => {
    const key = hex + '|' + opacity;
    let use = made.get(key);
    if (!use) {
      const rgb = w.add(`COLOUR_RGB('',${[1, 3, 5].map((k) => real(parseInt(hex.slice(k, k + 2), 16) / 255)).join(',')})`);
      const fill = w.add(`SURFACE_STYLE_FILL_AREA(${w.add(`FILL_AREA_STYLE('',(${w.add(`FILL_AREA_STYLE_COLOUR('',${rgb})`)}))`)})`);
      const clearness = w.add(`SURFACE_STYLE_TRANSPARENT(${real(+(1 - opacity).toFixed(4))})`);
      const render = w.add(`SURFACE_STYLE_RENDERING_WITH_PROPERTIES(.NORMAL_SHADING.,${rgb},(${clearness}))`);
      const side = w.add(`SURFACE_SIDE_STYLE('',(${fill},${render}))`);
      made.set(key, use = w.add(`PRESENTATION_STYLE_ASSIGNMENT((${w.add(`SURFACE_STYLE_USAGE(.BOTH.,${side})`)}))`));
    }
    return use;
  };
  const change = new Map();
  for (const [k, body] of recs) {
    const m = /^((?:OVER_RIDING_)?STYLED_ITEM\s*\(\s*'(?:[^']|'')*'\s*,\s*)\(([^)]*)\)(\s*,\s*#(\d+).*)$/.exec(body);
    if (!m) continue;
    const item = +m[4], a = itemOpacity.get(item);
    if (!a) continue;
    needs.delete(item);
    const hex = styleHex(recs, refsOf(m[2])[0]) || PLAIN;
    change.set(k, m[1] + '(' + style(hex, a) + ')' + m[3]);
  }
  const added = [...needs].map(([item, a]) => w.add(`STYLED_ITEM('color',(${style(PLAIN, a)}),#${item})`));
  if (added.length) {
    const context = [...recs].find(([, b]) => /^\(\s*GEOMETRIC_REPRESENTATION_CONTEXT/.test(b))?.[0];
    w.add(`MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(${added.join(',')}),#${context})`);
  }
  return w.into(rewrite(text, change));
}

// ------------------------------------------------------------------------------------------------ part number and revision

const PRODUCT_ID = /^(PRODUCT\s*\(\s*)'(?:[^']|'')*'/;
const FORMATION_ID = /^(PRODUCT_DEFINITION_FORMATION(?:_WITH_SPECIFIED_SOURCE)?\s*\(\s*)'(?:[^']|'')*'/;

/** The one product of a single-part file under the part number, its formation under the revision (either may be empty). */
export function setProductIds(text, { number = '', revision = '' } = {}) {
  if (!number && !revision) return text;
  const change = new Map();
  for (const [k, body] of records(text)) {
    if (number && PRODUCT_ID.test(body)) change.set(k, body.replace(PRODUCT_ID, (m, lead) => lead + formatString(number)));
    else if (revision && FORMATION_ID.test(body)) change.set(k, body.replace(FORMATION_ID, (m, lead) => lead + formatString(revision)));
  }
  return rewrite(text, change);
}

const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120);
/** The part's own Part number and Revision fields, as the file takes them. */
export const partIds = (part) => ({ number: clean(standardText(part, 'number')), revision: clean(standardText(part, 'revision')) });

/** Read back from a file: Part number and Revision in the part's properties (the ready fields, made when missing; a value of the part's own stays). */
export function fillPartIds(part, { number = '', revision = '' } = {}) {
  for (const [key, value] of [['number', number], ['revision', revision]]) {
    if (!value || standardText(part, key)) continue;
    try {
      const names = [readyName(key).toLowerCase(), (key === 'number' ? 'part number' : 'revision')];
      const had = fieldsOf(part).find((f) => f.kind === 'text' && names.includes(f.name.toLowerCase()));
      setValue(part, (had || addField(part, { name: readyName(key) })).id, clean(value));
    } catch { /* a part with no room for another field keeps what it has */ }
  }
}

// ------------------------------------------------------------------------------------------------ a product for each body

/**
 * The single product's solids, each under a product of its own, placed where it is. `names`: Map solid record → body name.
 * The part's product keeps its number, revision and material; each body product gets the material too.
 */
function splitProducts(text, solids, names, material) {
  const recs = records(text);
  const find = (re) => [...recs].filter(([, b]) => re.test(b));
  const products = find(/^PRODUCT\s*\(/), pds = find(/^PRODUCT_DEFINITION\s*\(/), sdr = find(/^SHAPE_DEFINITION_REPRESENTATION\s*\(/);
  if (products.length !== 1 || pds.length !== 1) return null;
  const solidIds = new Set(solids.map((s) => s.id));
  const reps = [...recs].filter(([, b]) => { const m = REP.exec(b); return m && refsOf('(' + m[2] + ')').some((x) => solidIds.has(x)); });
  if (reps.length !== 1) return null;
  const [repId, repBody] = reps[0];
  const [, repType, itemsText, gctx] = REP.exec(repBody);
  // the representation the product's shape points at (some writers join it to the solids' one by a relationship)
  const top = sdr.length ? refsOf(sdr[0][1])[1] : repId;
  const items = refsOf('(' + itemsText + ')').filter((x) => solidIds.has(x));
  if (items.length !== solids.length) return null;
  const rootPd = pds[0][0], topName = /^PRODUCT\s*\(\s*'(?:[^']|'')*'\s*,\s*('(?:[^']|'')*')/.exec(products[0][1])?.[1] || "'Part'";
  const pctx = refsOf(products[0][1]).pop(), pdc = refsOf(pds[0][1]).pop();
  const w = appender(text), change = new Map();
  const axis = () => w.add(`AXIS2_PLACEMENT_3D('',${w.add("CARTESIAN_POINT('',(0.,0.,0.))")},${w.add("DIRECTION('',(0.,0.,1.))")},${w.add("DIRECTION('',(1.,0.,0.))")})`);
  const used = new Set(), kids = [], made = [];
  const unique = (id) => { let u = id; for (let n = 2; used.has(u.toLowerCase()); n++) u = id + '-' + n; used.add(u.toLowerCase()); return u; };
  used.add((/^PRODUCT\s*\(\s*'((?:[^']|'')*)'/.exec(products[0][1])?.[1] || '').toLowerCase());
  const origin = axis();
  items.forEach((item, i) => {
    const name = names.get(item), str = formatString(name);
    change.set(item, recs.get(item).replace(SOLID, (m, type) => type + '(' + str));
    const prod = w.add(`PRODUCT(${formatString(unique(name))},${str},'',(#${pctx}))`);
    made.push(prod);
    const pdf = w.add(`PRODUCT_DEFINITION_FORMATION('','',${prod})`);
    const pd = w.add(`PRODUCT_DEFINITION('design','',${pdf},#${pdc})`);
    const shape = w.add(`PRODUCT_DEFINITION_SHAPE('','',${pd})`);
    const own = axis();
    const rep = w.add(`${repType}(${str},(${own},#${item}),#${gctx})`);
    w.add(`SHAPE_DEFINITION_REPRESENTATION(${shape},${rep})`);
    if (material) materialRecords(w.add, pd, material);
    const at = axis();
    kids.push(at);
    const nauo = w.add(`NEXT_ASSEMBLY_USAGE_OCCURRENCE('${i + 1}',${str},'',#${rootPd},${pd},$)`);
    const place = w.add(`PRODUCT_DEFINITION_SHAPE('Placement','',${nauo})`);
    const idt = w.add(`ITEM_DEFINED_TRANSFORMATION('','',${own},${at})`);
    const rr = w.add(`(REPRESENTATION_RELATIONSHIP('','',${rep},#${top})REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(${idt})SHAPE_REPRESENTATION_RELATIONSHIP())`);
    w.add(`CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(${rr},${place})`);
  });
  // the part's own representation keeps no solid: its placement and one per body
  const left = refsOf('(' + itemsText + ')').filter((x) => !solidIds.has(x)).map((x) => '#' + x);
  if (top === repId) change.set(repId, `SHAPE_REPRESENTATION(${topName},(${[...left, origin, ...kids].join(',')}),#${gctx})`);
  else {   // a writer that joins the solids' representation to the product's own by a relationship: the placements go on the latter
    change.set(repId, `SHAPE_REPRESENTATION(${topName},(${left.length ? left.join(',') : origin}),#${gctx})`);
    change.set(top, recs.get(top).replace(/\(([^()]*)\)(\s*,\s*#\d+\s*\))$/, (m, list, tail) => `(${[list, origin, ...kids].filter(Boolean).join(',')})` + tail));
  }
  for (const [k, body] of find(/^PRODUCT_RELATED_PRODUCT_CATEGORY\s*\(/)) change.set(k, body.replace(/\(([^()]*)\)\s*\)$/, (m, list) => `(${[list, ...made].join(',')}))`));
  return w.into(rewrite(text, change))
    .replace(/FILE_DESCRIPTION\s*\(\s*\(\s*'((?:[^']|'')*)'/, (m, was) => `FILE_DESCRIPTION(('${was}','${BODIES_MARK}'`);
}

// ------------------------------------------------------------------------------------------------ all of it

/**
 * `regen`: the build the file was written from (its bodies, mesh and faceBody). `bodiesAsProducts`: only for two bodies or more.
 * `material`: the part's, given to each body's product too. `standard: false` leaves number and revision as the writer had them.
 */
export function finishStep(text, { part, regen, bodiesAsProducts = false, material = null, standard = true } = {}) {
  if (!part || typeof text !== 'string') return { text, bodies: 0, clear: 0 };
  let out = standard ? setProductIds(text, partIds(part)) : text;
  const hasClear = Object.values(part.bodyInfo || {}).some((e) => e.opacity < 1);
  if (!hasClear && !bodiesAsProducts) return { text: out, bodies: 0, clear: 0 };
  out = splitShells(out, regen, part);
  const solids = solidsOf(records(out));
  if (!solids.length) return { text: out, bodies: 0, clear: 0 };
  const owner = bodiesOfSolids(solids, regen);
  let clear = 0;
  if (hasClear) {
    const map = new Map();
    solids.forEach((s, i) => { const a = opacityOfBody(part, owner[i]); if (a < 1) map.set(s.id, a); });
    clear = map.size;
    if (map.size) out = seeThrough(out, map, solids);
  }
  if (!bodiesAsProducts || solids.length < 2) return { text: out, bodies: 0, clear };
  const names = new Map(solids.map((s, i) => [s.id, clean(owner[i] ? bodyLabel(part, owner[i]) : '') || 'Body ' + (i + 1)]));
  const split = splitProducts(out, solids, names, material);
  return split ? { text: split, bodies: solids.length, clear } : { text: out, bodies: 0, clear };
}

// ------------------------------------------------------------------------------------------------ reading back

/**
 * After a STEP file is built as a part: give each body the opacity the file gave its solid (readStep's `alpha`), the whole part's
 * when there is one body. `solids`: readStep's (positions Z up, mm); `scale` = mm per model unit. → how many bodies are see-through.
 */
export function applyStepOpacity(part, regen, solids, setBodyDisplay, { zUp = true, scale = 1 } = {}) {
  const clear = (solids || []).filter((s) => s.alpha > 0 && s.alpha < 1 && s.positions?.length);
  if (!clear.length) return 0;
  const bodies = bodyPoints(regen), ids = (regen?.bodies || []).map((b) => b.id).filter(Boolean);
  const done = new Set();
  for (const s of clear) {
    let id = null;
    if (ids.length <= 1) id = (solids.every((x) => x.alpha === s.alpha)) ? WHOLE_PART : null;
    else {
      const n = s.positions.length / 3, step = Math.max(1, Math.floor(n / 32)), pts = [];
      for (let i = 0; i < n && pts.length < 32; i += step) {
        const x = s.positions[i * 3] * scale, y = s.positions[i * 3 + 1] * scale, z = s.positions[i * 3 + 2] * scale;
        pts.push(zUp ? [x, z, -y] : [x, y, z]);
      }
      const hit = bodies.size ? nearest(pts, bodies) : null;
      if (hit && hit.off < 0.05) id = hit.id;
    }
    if (id) { setBodyDisplay(part, id, 'opacity', s.alpha); done.add(id); }
  }
  return done.size;
}
