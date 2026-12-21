/* SPDX-License-Identifier: Apache-2.0 */
/**
 * step-tree.js — 0.16 MW.1189: solids a STEP file gives as a tree of primitives and Boolean operations come in as Shape and Combine
 * steps, and a part made of those steps goes out as such a tree (DOM-free; the reader is cc-step's csg.js, written from the schema text).
 *
 *   treeToSteps(tree, { up: 'z' | 'y' }) → { steps: [{ n, type: 'shape' | 'combine', props, name, body }], unread? } | { refused, vars } | { unread: '<entity>' }
 *       Post-order: each operand is a body (a Shape step makes its own body, op 'new'; a Combine step has target = the first operand's body
 *       and tools = [the second's]; union → join, difference → cut, intersection → intersect). `up`: the axis the file's Z becomes (a
 *       file is Z-up; PartCraft's own up is Y, so 'z' turns the file's Z into Y: (x, y, z) → (x, z, -y)); 'y' leaves it as it is.
 *   addTreeSteps(part, steps, addFeature) → the features added, in order (numbers n become feature ids)
 *   stepsToTree(part) → { root, name } | { why: 'step.tree.why.*', step: feature, vars }   (the history written back as a tree)
 *   stepTree(part, name, { schema, date }) → { text, counts } | { why, step, vars }   the STEP file: product structure and units as the
 *       faceted writer's, the tree as a csg_solid under a csg_shape_representation.
 *
 * Placement: a block's corner is at its placement's origin (our Box, not centred, is placed by its corner); a cylinder, cone and torus stand on
 * / are centred on the origin of an axis placement; a sphere is centred on its point. Each is placed on a fixed plane through that
 * point with the placement's axis as its normal; the block's reference direction is the Shape's turn about that normal.
 */
import * as V from './vec.js';
import { asAp203 } from './step-ap203.js';

const WHOLE = ['box', 'cylinder', 'cone', 'sphere', 'torus'];
const OPTION_FIELDS = ['radius', 'frame', 'sweep', 'start', 'tubeSweep', 'tubeStart', 'wall', 'bar', 'openX', 'openY', 'openZ', 'footFlare', 'topFlare'];
const KIND_OF = { block: 'box', cylinder: 'cylinder', cone: 'cone', sphere: 'sphere', torus: 'torus' };
const OP_OF = { union: 'join', difference: 'cut', intersection: 'intersect' };
const TREE_OF = { join: 'union', cut: 'difference', intersect: 'intersection' };
const clean = (x) => (Math.abs(x) < 1e-12 ? 0 : Math.round(x * 1e12) / 1e12 === x ? x : +x.toPrecision(15));
const toPart = (v, up) => (up === 'y' ? v : [v[0], v[2], -v[1]]);
const toFile = (v, up) => (up === 'y' ? v : [v[0], -v[2], v[1]]);

/** The first unread entity name in a tree, or null. */
export function firstUnread(node) {
  if (!node) return null;
  if (node.unread) return node.unread;
  return node.op ? firstUnread(node.a) || firstUnread(node.b) : null;
}

/** How many shapes and combines a tree has. */
export function countTree(node) {
  if (!node || node.unread) return { shapes: 0, combines: 0 };
  if (!node.op) return { shapes: 1, combines: 0 };
  const a = countTree(node.a), b = countTree(node.b);
  return { shapes: a.shapes + b.shapes, combines: a.combines + b.combines + 1 };
}

function placed(leaf, up) {
  const m = leaf.place;
  const col = (k) => [m[0][k], m[1][k], m[2][k]];
  const O = toPart(col(3), up), n = toPart(col(2), up), x = toPart(col(0), up);
  const fr = V.frameFor(n, O);
  const [u, v] = V.toPlane(fr, O);
  const angle = leaf.shape === 'block' ? Math.atan2(V.dot(x, fr.y), V.dot(x, fr.x)) * 180 / Math.PI : 0;
  return { plane: { kind: 'fixed', o: O.map(clean), n: n.map(clean) }, at: [clean(u), clean(v)], angle: clean(angle) };
}

export function treeToSteps(tree, { up = 'z' } = {}) {
  if (!tree) return { refused: 'step.err.csg_bad', vars: { type: '?' } };
  if (tree.refused) return { refused: tree.refused, vars: tree.vars || {} };
  const un = firstUnread(tree.root);
  if (un) return { unread: un };
  const steps = [];
  const walk = (node) => {
    if (!node.op) {
      const kind = KIND_OF[node.shape], s = node.sizes;
      const props = { kind, op: 'new', reverse: false, ...placed(node, up) };
      if (kind === 'box') Object.assign(props, { length: s.x, width: s.y, height: s.z, centred: false });
      else if (kind === 'cylinder') Object.assign(props, { diameter: 2 * s.radius, height: s.height });
      else if (kind === 'cone') Object.assign(props, { diameter: 2 * s.radius, diameter2: 2 * s.radius2, height: s.height });
      else if (kind === 'sphere') Object.assign(props, { diameter: 2 * s.radius });
      else Object.assign(props, { diameter: 2 * s.major, diameter2: 2 * s.minor });
      const n = steps.length + 1;
      steps.push({ n, type: 'shape', props, name: node.name, body: n });
      return n;
    }
    const a = walk(node.a), b = walk(node.b);
    const n = steps.length + 1, body = steps.find((x) => x.n === a).body;
    steps.push({ n, type: 'combine', props: { op: OP_OF[node.op], target: a, tools: [b], keep: false }, name: null, body });
    return n;
  };
  walk(tree.root);
  return { steps };
}

/** Adds the steps to the part with `addFeature(part, type, props)` (part.js); returns the features. */
export function addTreeSteps(part, steps, addFeature) {
  const ids = new Map(), out = [];
  const bodyId = (n) => ids.get(steps.find((x) => x.n === n).body);
  for (const s of steps) {
    const props = { ...s.props };
    if (s.type === 'combine') { props.target = bodyId(s.props.target); props.tools = s.props.tools.map(bodyId); }
    if (s.name) props.name = s.name;
    const f = addFeature(part, s.type, props);
    ids.set(s.n, f.id);
    out.push(f);
  }
  return out;
}

// ---------------------------------------------------------------- the history as a tree
const why = (key, step, vars = {}) => ({ why: key, step, vars: { step: step ? step.name : '', ...vars } });

function leafOf(f) {
  if (!WHOLE.includes(f.kind)) return why('step.tree.why.kind', f, { kind: f.kind });
  if (OPTION_FIELDS.some((k) => f[k] !== undefined && f[k] !== false && f[k] !== 0 && !(k === 'sweep' && f[k] === 360))) return why('step.tree.why.options', f);
  const pl = f.plane;
  if (!pl || (pl.kind !== 'base' && pl.kind !== 'fixed')) return why('step.tree.why.plane', f);
  const fr = pl.kind === 'base' ? V.BASE_PLANES[pl.name] : V.frameFor(pl.n, pl.o);
  const cut = f.op === 'cut';
  const dir = (cut ? -1 : 1) * (f.reverse ? -1 : 1);
  const a = (f.angle || 0) * Math.PI / 180;
  const ex = V.add(V.mul(fr.x, Math.cos(a)), V.mul(fr.y, Math.sin(a))), ey = V.add(V.mul(fr.x, -Math.sin(a)), V.mul(fr.y, Math.cos(a))), n = fr.n;
  const O = V.toWorld(fr, f.at[0], f.at[1]), up = V.mul(n, dir);
  const base = { name: f.name, O, up, ex };
  switch (f.kind) {
    case 'box': {
      const L = f.length, W = f.width, H = f.height, u0 = f.centred === false ? 0 : -L / 2, v0 = f.centred === false ? 0 : -W / 2;
      // dir > 0: x along ex, z along the normal; dir < 0: z points back, so y does (x, y, z stay right-handed) and the corner is on the far side in y
      const corner = V.add(V.add(O, V.mul(ex, u0)), V.mul(ey, dir > 0 ? v0 : v0 + W));
      return { ...base, shape: 'block', O: corner, zdir: up, xdir: ex, x: L, y: W, z: H };
    }
    case 'cylinder': return { ...base, shape: 'cylinder', radius: f.diameter / 2, height: f.height };
    case 'cone': return { ...base, shape: 'cone', radius: f.diameter / 2, radius2: f.diameter2 / 2, height: f.height };
    case 'sphere': return { ...base, shape: 'sphere', radius: f.diameter / 2 };
    default: return { ...base, shape: 'torus', major: f.diameter / 2, minor: f.diameter2 / 2 };
  }
}

export function stepsToTree(part) {
  const bodies = new Map();
  for (const f of part.features) {
    if (f.suppressed === true) return why('step.tree.why.suppressed', f);
    if (f.type === 'shape') {
      const leaf = leafOf(f);
      if (leaf.why) return leaf;
      if (f.op === 'new' || (f.op === 'add' && !bodies.size)) { bodies.set(f.id, leaf); continue; }   // (the first Add makes the first body)
      if (bodies.size !== 1) return why('step.tree.why.bodies', f);
      const [[id, cur]] = bodies;
      bodies.set(id, { op: f.op === 'add' ? 'union' : f.op === 'cut' ? 'difference' : 'intersection', a: cur, b: leaf });
    } else if (f.type === 'combine') {
      if (f.keep === true || f.keepRemoved === true || f.gap > 0) return why('step.tree.why.keep', f);
      if (!f.target || !bodies.has(f.target) || !f.tools.length || f.tools.some((x) => !bodies.has(x) || x === f.target)) return why('step.tree.why.target', f);
      let node = bodies.get(f.target);
      for (const x of f.tools) { node = { op: TREE_OF[f.op], a: node, b: bodies.get(x) }; bodies.delete(x); }
      bodies.set(f.target, node);
    } else return why('step.tree.why.type', f, { type: f.type });
  }
  if (bodies.size !== 1) return why(bodies.size ? 'step.tree.why.many' : 'step.tree.why.empty', null, { n: bodies.size });
  return { root: [...bodies.values()][0], name: part.name };
}

// ---------------------------------------------------------------- the file
const real = (v) => {
  if (!Number.isFinite(v) || Math.abs(v) < 1e-15) return '0.';
  let [m, e] = Number(v.toPrecision(15)).toExponential().toUpperCase().split('E');
  if (!m.includes('.')) m += '.';
  const ex = parseInt(e, 10);
  return ex === 0 ? m : `${m}E${ex}`;
};
const str = (s) => "'" + String(s ?? '').replace(/[^\x20-\x7e]/g, '_').replace(/\\/g, '\\\\').replace(/'/g, "''") + "'";

export function stepTree(part, name = 'part', { schema = 'AP242', date = new Date(), up = 'z' } = {}) {
  const t = stepsToTree(part);
  if (t.why) return t;
  const ap214 = schema === 'AP214';
  const ents = [];
  const add = (s) => { ents.push(s); return '#' + ents.length; };
  const nm = str(name);
  const ctx = add(ap214 ? "APPLICATION_CONTEXT('core data for automotive mechanical design processes')" : "APPLICATION_CONTEXT('managed model based 3d engineering')");   // i18n-ignore: STEP file content
  add(ap214 ? `APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${ctx})` : `APPLICATION_PROTOCOL_DEFINITION('international standard','ap242_managed_model_based_3d_engineering',2011,${ctx})`);
  const pctx = add(`PRODUCT_CONTEXT('',${ctx},'mechanical')`);
  const prod = add(`PRODUCT(${nm},${nm},'',(${pctx}))`);
  add(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(${prod}))`);
  const pdf = add(`PRODUCT_DEFINITION_FORMATION('','',${prod})`);
  const pdc = add(`PRODUCT_DEFINITION_CONTEXT('part definition',${ctx},'design')`);
  const pd = add(`PRODUCT_DEFINITION('design','',${pdf},${pdc})`);
  const pds = add(`PRODUCT_DEFINITION_SHAPE('','',${pd})`);
  const lu = add('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))');
  const au = add('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))');
  const su = add('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
  const unc = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-06),${lu},'distance_accuracy_value','confusion accuracy')`);
  // i18n-ignore: STEP file content
  const gctx = add(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${unc}))GLOBAL_UNIT_ASSIGNED_CONTEXT((${lu},${au},${su}))REPRESENTATION_CONTEXT('Context #1','3D Context with UNIT and UNCERTAINTY'))`);
  const vec = (v) => v.map(real).join(',');
  const pt = (p) => add(`CARTESIAN_POINT('',(${vec(toFile(p, up))}))`);
  const dr = (d) => add(`DIRECTION('',(${vec(toFile(d, up))}))`);
  const place = add(`AXIS2_PLACEMENT_3D('',${add("CARTESIAN_POINT('',(0.,0.,0.))")},${add("DIRECTION('',(0.,0.,1.))")},${add("DIRECTION('',(1.,0.,0.))")})`);
  const ax1 = (l) => add(`AXIS1_PLACEMENT('',${pt(l.O)},${dr(l.up)})`);
  const node = (nd) => {
    if (nd.op) {
      const a = node(nd.a), b = node(nd.b);
      return add(`BOOLEAN_RESULT('',.${nd.op.toUpperCase()}.,${a},${b})`);
    }
    const n = str(nd.name);
    switch (nd.shape) {
      case 'block': return add(`BLOCK(${n},${add(`AXIS2_PLACEMENT_3D('',${pt(nd.O)},${dr(nd.zdir)},${dr(nd.xdir)})`)},${real(nd.x)},${real(nd.y)},${real(nd.z)})`);
      case 'cylinder': return add(`RIGHT_CIRCULAR_CYLINDER(${n},${ax1(nd)},${real(nd.height)},${real(nd.radius)})`);
      case 'cone': return add(`RIGHT_CIRCULAR_CONE(${n},${ax1(nd)},${real(nd.height)},${real(nd.radius)},${real(Math.atan((nd.radius - nd.radius2) / nd.height))})`);
      case 'sphere': return add(`SPHERE(${n},${real(nd.radius)},${pt(nd.O)})`);
      default: return add(`TORUS(${n},${ax1(nd)},${real(nd.major)},${real(nd.minor)})`);
    }
  };
  const root = node(t.root);
  const solid = add(`CSG_SOLID(${nm},${root})`);
  const rep = add(`CSG_SHAPE_REPRESENTATION(${nm},(${place},${solid}),${gctx})`);
  add(`SHAPE_DEFINITION_REPRESENTATION(${pds},${rep})`);
  const head = [
    'ISO-10303-21;', 'HEADER;',
    "FILE_DESCRIPTION(('PartCraft shapes and combines'),'2;1');",
    `FILE_NAME(${str(name + '.step')},'${date.toISOString().slice(0, 19)}',(''),(''),'PartCraft','PartCraft','');`,
    ap214 ? "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));" : "FILE_SCHEMA(('AP242_MANAGED_MODEL_BASED_3D_ENGINEERING_MIM_LF { 1 0 10303 442 1 1 4 }'));",
    'ENDSEC;', 'DATA;',
  ];
  const text = [...head, ...ents.map((e, i) => `#${i + 1}=${e};`), 'ENDSEC;', 'END-ISO-10303-21;', ''].join('\n');
  return { text: schema === 'AP203' ? asAp203(text) : text, counts: { ...countTree(t.root) } };
}
