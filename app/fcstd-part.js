/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fcstd-part.js — an .FCStd document as a PartCraft part (0.12 ORS4.5; DOM-free, mesh kernel).
 *
 *   readFcstdBytes(bytes) → the document (fcstd/read.js, with PartCraft's own zip reader)
 *   planImport(doc, { M, name, history = true, progress }) → Promise<{ part, report }>
 *
 * Bodies first: every solid the document shows is read from its stored shape, turned into triangles and, when it closes,
 * kept as a body from a mesh (an `import` feature; faceted, not exact; the true round faces are kept beside the triangles).
 * Then the feature list: sketches, pads, pockets, revolutions, grooves, patterns, mirrors, fillets and chamfers are
 * mapped to PartCraft features one step at a time, each step rebuilt with the mesh kernel and compared with the shape the
 * file stored for that step (fcstd-check.js). A history that matches all the way replaces that body's saved shape; at the
 * first step with no matching feature the whole body stays the saved shape, and the report says which step and why.
 * PartCraft's part holds one running solid, so at most one body's history is editable; it comes first, so a later cut
 * cannot reach into the other bodies. The document's sketches come either way. Nothing is guessed: what did not come is
 * listed in the report (codes `ccfc.*` with their values; the app words them).
 */
import * as P from './part.js';
import * as K from './kernel.js';
import * as MI from './meshimport.js';
import * as V from './vec.js';
import { openFcstd, topShapes, num, int, bool, link, links, linkSub, vector, placement } from './fcstd/read.js';
import { parseBrep, mulM, movePoint, moveDir, FcError } from './fcstd/brep.js';
import { tessellate, edgeLines, faceEdges } from './fcstd/shape.js';
import { mapSketch, sketchFrame, toPC } from './fcstd-sketch.js';
import { facts, compare } from './fcstd-check.js';

export const MAX_BODIES = 200;
export const MAX_SKETCHES = 200;
export const MAX_STEPS = 80;
const HISTORY_BUDGET_MS = 90000;

export const readFcstdBytes = (bytes) => openFcstd(bytes, { unzip: MI.readZip });

class Unmapped extends Error { constructor(key, vars = {}) { super(key); this.code = key; this.vars = vars; } }
const no = (key, vars) => { throw new Unmapped(key, vars); };
const clone = (o) => JSON.parse(JSON.stringify(o));
const nameOf = (s) => String(s).slice(0, 60);
const isSketch = (o) => !!o && o.type === 'Sketcher::SketchObject';
const NOT_A_STEP = /^(Sketcher::|PartDesign::(Plane|Line|Point|CoordinateSystem|ShapeBinder|SubShapeBinder)$|App::)/;

async function brepOf(doc, obj, cache) {
  if (!cache.has(obj.name)) {
    const text = await doc.shapeText(obj);
    cache.set(obj.name, text ? parseBrep(text) : null);
  }
  return cache.get(obj.name);
}

/** All the solids of a stored shape as one triangle list in PartCraft's world. */
function worldMesh(t) {
  const pos = [], idx = [];
  for (const s of t.solids) {
    const base = pos.length / 3;
    for (let i = 0; i < s.positions.length; i += 3) pos.push(s.positions[i], s.positions[i + 2], -s.positions[i + 1]);
    for (const i of s.indices) idx.push(base + i);
  }
  return { pos, idx };
}

function build(part, M) {
  const regen = K.regenerate(part, M, { checkpoints: false });
  let failed = null;
  for (const f of part.features) {
    const r = regen.results.get(f.id);
    if (r && r.status !== 'ok') { failed = { feature: f, message: r.message || r.status }; break; }
  }
  return { regen, failed };
}

// ---------------------------------------------------------------- the feature list

/** The steps that made a shown object, first to last, and the placement their own shapes sit in; or why there are none. */
function chainOf(doc, top) {
  const { obj, place } = top;
  if (obj.type === 'PartDesign::Body') {
    const group = links(obj, 'Group').map((n) => doc.objects.get(n)).filter(Boolean);
    if (link(obj, 'BaseFeature')) return { why: { key: 'ccfc.why.base_shape' } };
    let steps = group.filter((o) => !NOT_A_STEP.test(o.type));
    const tip = steps.findIndex((o) => o.name === link(obj, 'Tip'));
    if (tip >= 0) steps = steps.slice(0, tip + 1);
    return steps.length ? { steps, place: mulM(place, placement(obj)) } : { why: { key: 'ccfc.why.no_history' } };
  }
  if (obj.type === 'Part::Extrusion' || obj.type === 'Part::Revolution') return { steps: [obj], place };
  if (obj.type.startsWith('PartDesign::')) {
    // files from before bodies: each step names the one before it, or its sketch lies on it
    const steps = [], seen = new Set();
    let stopped = null;   // what the first step stands on, when that is not a feature this walk can go back into
    for (let o = obj; o && !seen.has(o.name) && steps.length <= MAX_STEPS; ) {
      seen.add(o.name); steps.unshift(o);
      let before = link(o, 'BaseFeature') || null;
      if (!before) {
        const sk = doc.objects.get(profileName(o));
        if (isSketch(sk)) before = linkSub(sk, 'Support')?.object || null;
        else if (/Fillet|Chamfer/.test(o.type)) before = linkSub(o, 'Base')?.object || null;
        else if (/Pattern|Mirrored/.test(o.type)) before = links(o, 'Originals').at(-1) || null;
      }
      const b = before ? doc.objects.get(before) : null;
      o = b && ((b.type.startsWith('PartDesign::') && b.type !== 'PartDesign::Body' && !NOT_A_STEP.test(b.type)) || /^Part::(Extrusion|Revolution)$/.test(b.type)) ? b : null;
      if (b && !o && !NOT_A_STEP.test(b.type)) stopped = b;
    }
    return stopped ? { why: { key: 'ccfc.why.base_shape' } } : { steps, place };
  }
  return { why: { key: /Python$/.test(obj.type) ? 'ccfc.why.scripted' : obj.type === 'Part::Feature' ? 'ccfc.why.no_history' : 'ccfc.why.type', vars: { type: obj.type } } };
}

const profileName = (o) => linkSub(o, 'Profile')?.object || link(o, 'Sketch') || (o.type === 'Part::Extrusion' ? link(o, 'Base') : o.type === 'Part::Revolution' ? link(o, 'Source') : null);

const addSketch = (ctx, trial, obj) => {
  if (trial.map.has(obj.name)) return trial.map.get(obj.name)[0];
  const s = mapSketch(obj, ctx.place);
  if (!s) no('ccfc.why.sketch_unread', { name: obj.label });
  const f = P.addFeature(trial.part, 'sketch', { plane: s.plane, sketch: s.sketch });
  f.name = nameOf(obj.label);
  trial.map.set(obj.name, [f.id]);
  trial.sketches.set(obj.name, s.facts);
  return f.id;
};

function profileSketch(ctx, step) {
  const o = ctx.doc.objects.get(profileName(step));
  if (!isSketch(o)) no('ccfc.why.profile', {});
  return o;
}

const feature = (trial, step, type, props) => {
  const f = P.addFeature(trial.part, type, props);
  f.name = nameOf(step.label);
  trial.map.set(step.name, [f.id]);
  return f;
};

const worldPoint = (ctx, p) => toPC(movePoint(ctx.place, p));
const worldDir = (ctx, d) => V.norm(toPC(moveDir(ctx.place, d)));

/** A direction or axis a pattern names: a sketch axis, one of the origin's axes, or a straight edge. → { o, d } */
async function axisOf(ctx, ref) {
  if (!ref) no('ccfc.why.reference', {});
  const o = ctx.doc.objects.get(ref.object), sub = ref.subs[0] || '';
  if (isSketch(o)) {
    const f = sketchFrame(o, ctx.place);
    if (sub === 'H_Axis') return { o: f.o, d: f.x };
    if (sub === 'V_Axis') return { o: f.o, d: f.y };
    if (sub === 'N_Axis') return { o: f.o, d: f.n };
  }
  const origin = /^([XYZ])_Axis/.exec(ref.object || '');
  if (o && origin) return { o: worldPoint(ctx, [0, 0, 0]), d: worldDir(ctx, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]['XYZ'.indexOf(origin[1])]) };
  const edge = /^Edge(\d+)$/.exec(sub);
  if (o && edge) {
    const b = await brepOf(ctx.doc, o, ctx.cache);
    const pts = b && edgeLines(b, { place: ctx.place })[edge[1] - 1]?.pts;
    if (pts && pts.length === 2) { const a = toPC(pts[0]), c = toPC(pts[1]); return { o: a, d: V.norm(V.sub(c, a)) }; }
  }
  return no('ccfc.why.reference', {});
}

function planeOf(ctx, ref) {
  if (!ref) no('ccfc.why.reference', {});
  const o = ctx.doc.objects.get(ref.object), sub = ref.subs[0] || '';
  if (isSketch(o)) {
    const f = sketchFrame(o, ctx.place);
    if (sub === 'V_Axis') return { kind: 'fixed', o: f.o, n: f.x };
    if (sub === 'H_Axis') return { kind: 'fixed', o: f.o, n: f.y };
  }
  const origin = /^(XY|XZ|YZ)_Plane/.exec(ref.object || '');
  if (o && origin) return { kind: 'fixed', o: worldPoint(ctx, [0, 0, 0]), n: worldDir(ctx, { XY: [0, 0, 1], XZ: [0, 1, 0], YZ: [1, 0, 0] }[origin[1]]) };
  return no('ccfc.why.reference', {});
}

const seedsOf = (ctx, trial, step) => {
  const originals = links(step, 'Originals');
  if (!originals.length) no('ccfc.why.pattern_whole', {});
  return originals.map((n) => {
    const ids = trial.map.get(n);
    if (!ids || isSketch(ctx.doc.objects.get(n))) no('ccfc.why.pattern_seed', {});
    return ids[0];
  });
};

/** The picked edges of a fillet or chamfer, found again among the rebuilt body's named edges by their ends. */
async function edgeRefs(ctx, trial, step, regen) {
  const ref = linkSub(step, 'Base');
  const base = ref && ctx.doc.objects.get(ref.object);
  const b = base && (await brepOf(ctx.doc, base, ctx.cache));
  if (!b) no('ccfc.why.reference', {});
  const lines = edgeLines(b, { place: ctx.place });
  const wanted = new Set();
  let faces = null;
  for (const s of ref.subs) {
    const m = /^(Edge|Face)(\d+)$/.exec(s);
    if (!m) no('ccfc.why.reference', {});
    if (m[1] === 'Edge') wanted.add(+m[2]);
    else for (const n of (faces ||= faceEdges(b))[m[2] - 1] || []) wanted.add(n);
  }
  if (bool(step, 'UseAllEdges')) lines.forEach((_, i) => wanted.add(i + 1));
  if (!wanted.size) no('ccfc.why.reference', {});
  return [...wanted].map((n) => {
    const pts = lines[n - 1]?.pts;
    if (!pts) no('ccfc.why.reference', {});
    if (pts.length !== 2) no('ccfc.why.curved_edge', {});
    const a = toPC(pts[0]), c = toPC(pts[1]);
    const near = (p, q) => V.len(V.sub(p, q)) <= 1e-3 + 1e-5 * V.len(V.sub(c, a));
    const e = (regen.edges || []).find((x) => x.type === 'line' && ((near(x.a, a) && near(x.b, c)) || (near(x.a, c) && near(x.b, a))));
    if (!e) no('ccfc.why.edge_not_found', {});
    return { faces: [...e.faces], at: [...e.at] };
  });
}

/** The ways a step could be written as a PartCraft feature, most literal first: [(trial) → void]. The comparison with the
 *  stored shape picks. (A direction is tried both ways: the file's flag and the sketch's normal settle it, and only the
 *  stored shape proves which was meant.) */
async function variantsOf(ctx, step, before) {
  const t = step.type;
  const angleOf = (k) => { const a = num(step, k, 0); return Math.abs(a - 360) < 1e-6 ? 360 : a; };
  const reversed = bool(step, 'Reversed');
  const both = (make) => [reversed, !reversed].map((r) => make(r));
  if (t === 'PartDesign::Pad' || t === 'PartDesign::Pocket') {
    const sk = profileSketch(ctx, step), cut = t.endsWith('Pocket');
    if (num(step, 'TaperAngle', 0) || num(step, 'TaperAngle2', 0)) no('ccfc.why.taper', {});
    const type = int(step, 'Type', 0), side = int(step, 'SideType', null);
    const L = num(step, 'Length', 0), L2 = num(step, 'Length2', 0);
    const mid = bool(step, 'Midplane') || side === 2, two = type === 4 || side === 1;
    if (type === 2 || type === 3 || (type === 1 && !cut)) no('ccfc.why.up_to', {});
    return both((reverse) => (trial) => {
      const sketch = addSketch(ctx, trial, sk);
      const props = { sketch, op: cut ? 'cut' : 'add', reverse, end: 'blind', depth: L };
      if (type === 1) {
        const reach = 4 * ctx.reach;
        Object.assign(props, mid ? { two: true, depth: reach, depth2: reach } : { end: 'through', depth: Math.max(L, 1) });
      } else if (two) Object.assign(props, { two: true, depth2: L2 });
      else if (mid) props.end = 'mid';
      if (!(props.depth > 0) || (props.two && !(props.depth2 > 0))) no('ccfc.why.length', {});
      feature(trial, step, 'extrude', props);
    });
  }
  if (t === 'Part::Extrusion') {
    const sk = profileSketch(ctx, step);
    if (!bool(step, 'Solid')) no('ccfc.why.not_solid', {});
    if (num(step, 'TaperAngle', 0) || num(step, 'TaperAngleRev', 0)) no('ccfc.why.taper', {});
    const dir = vector(step, 'Dir');
    const fwd = num(step, 'LengthFwd', 0), back = num(step, 'LengthRev', 0), len = dir ? Math.hypot(...dir) : 0;
    const L = fwd || (back ? 0 : len), sym = bool(step, 'Symmetric');
    return [false, true].map((reverse) => (trial) => {
      const sketch = addSketch(ctx, trial, sk);
      const props = { sketch, op: 'add', reverse, end: sym ? 'mid' : 'blind', depth: L || back };
      if (!sym && L && back) Object.assign(props, { two: true, depth2: back });
      if (!(props.depth > 0)) no('ccfc.why.length', {});
      feature(trial, step, 'extrude', props);
    });
  }
  if (t === 'PartDesign::Revolution' || t === 'PartDesign::Groove' || t === 'Part::Revolution') {
    const sk = profileSketch(ctx, step), own = t === 'Part::Revolution';
    if (own && !bool(step, 'Solid')) no('ccfc.why.not_solid', {});
    if (int(step, 'Type', 0) !== 0) no('ccfc.why.up_to', {});
    const angle = angleOf('Angle'), axis = vector(step, 'Axis'), base = vector(step, 'Base');
    if (!axis || !base || !(Math.hypot(...axis) > 1e-9) || !(angle > 0 && angle <= 360)) no('ccfc.why.axis', {});
    if (bool(step, 'Midplane') && angle < 360) no('ccfc.why.symmetric_revolve', {});
    // Part's revolution states its axis in the document's world; a body's steps state theirs in the body's own
    const place = own ? ctx.outer : ctx.place;
    const d0 = V.norm(toPC(moveDir(place, axis))), o0 = toPC(movePoint(place, base));
    const f = sketchFrame(sk, ctx.place);
    const lift = V.dot(V.sub(o0, f.o), f.n), lean = V.dot(d0, f.n);
    if (Math.abs(lean) > 1e-6 || Math.abs(lift) > 1e-5 * Math.max(1, ctx.reach)) no('ccfc.why.axis', {});
    return [1, -1].map((sign) => (trial) => {
      const sketch = addSketch(ctx, trial, sk);
      const plane = trial.part.features.find((x) => x.id === sketch).plane;
      const n = plane.kind === 'base' ? V.BASE_PLANES[plane.name].n : V.norm(plane.n);
      const po = plane.kind === 'base' ? [0, 0, 0] : plane.o;
      // exactly in the sketch's plane
      const d = V.norm(V.sub(d0, V.mul(n, V.dot(d0, n)))), o = V.sub(o0, V.mul(n, V.dot(V.sub(o0, po), n)));
      feature(trial, step, 'revolve', { sketch, op: t.endsWith('Groove') ? 'cut' : 'add', angle, axis: { kind: 'fixed', o, d: V.mul(d, sign) } });
    });
  }
  if (t === 'PartDesign::LinearPattern') {
    if (int(step, 'Occurrences2', 1) > 1) no('ccfc.why.two_directions', {});
    const a = await axisOf(ctx, linkSub(step, 'Direction'));
    const count = int(step, 'Occurrences', 0);
    if (!(count >= 2 && count <= 1000)) no('ccfc.why.count', {});
    const spacing = int(step, 'Mode', 0) === 1 ? num(step, 'Offset', 0) : num(step, 'Length', 0) / (count - 1);
    return both((reverse) => (trial) => feature(trial, step, 'lpattern', { seeds: seedsOf(ctx, trial, step), dir: { kind: 'fixed', o: a.o, d: a.d }, count, spacing, reverse }));
  }
  if (t === 'PartDesign::PolarPattern') {
    const a = await axisOf(ctx, linkSub(step, 'Axis'));
    const count = int(step, 'Occurrences', 0);
    if (!(count >= 2 && count <= 1000)) no('ccfc.why.count', {});
    const angle = int(step, 'Mode', 0) === 1 ? num(step, 'Offset', 0) * (count - 1) : angleOf('Angle');
    if (!(angle > 0 && angle <= 360)) no('ccfc.why.count', {});
    return both((reverse) => (trial) => feature(trial, step, 'cpattern', { seeds: seedsOf(ctx, trial, step), axis: { kind: 'fixed', o: a.o, d: a.d }, count, angle, reverse }));
  }
  if (t === 'PartDesign::Mirrored') {
    const plane = planeOf(ctx, linkSub(step, 'MirrorPlane'));
    return [(trial) => feature(trial, step, 'mirror', { seeds: seedsOf(ctx, trial, step), plane })];
  }
  if (t === 'PartDesign::Fillet' || t === 'PartDesign::Chamfer') {
    if (!before) no('ccfc.why.reference', {});
    const round = t.endsWith('Fillet');
    if (!round && int(step, 'ChamferType', 0) !== 0) no('ccfc.why.chamfer_type', {});
    const size = num(step, round ? 'Radius' : 'Size', 0);
    if (!(size > 0)) no('ccfc.why.length', {});
    const edges = await edgeRefs(ctx, null, step, before);
    return [(trial) => feature(trial, step, round ? 'fillet' : 'chamfer', { edges: clone(edges), [round ? 'r' : 'd']: size })];
  }
  return no('ccfc.why.step_type', { type: t });
}

/** The history of one shown object, rebuilt and checked step by step. → { part, steps, sketches, map, regen } or
 *  { why: { key, vars }, step? } */
async function tryHistory(doc, top, M, saved, cache, progress) {
  const chain = chainOf(doc, top);
  if (chain.why) return { why: chain.why };
  if (chain.steps.length > MAX_STEPS) return { why: { key: 'ccfc.why.too_long', vars: { max: MAX_STEPS } } };
  const ctx = { doc, place: chain.place, outer: top.place, cache, reach: saved.diag || 100 };
  let at = { part: P.newPart(), map: new Map(), sketches: new Map() };
  let regen = null;
  const steps = [];
  const started = Date.now();
  for (const step of chain.steps) {
    if (bool(step, 'Suppressed')) continue;
    const fail = (key, vars = {}) => ({ why: { key: 'ccfc.why.at_step', vars: { step: step.label, why: { key, vars } } }, step: step.name });
    if (Date.now() - started > HISTORY_BUDGET_MS) return fail('ccfc.why.too_slow');
    await progress?.(step.label);
    try {
      const b = await brepOf(doc, step, cache);
      if (!b) return fail('ccfc.why.no_step_shape');
      const w = worldMesh(tessellate(b, { place: chain.place }));
      const ref = facts(w.pos, w.idx);
      const variants = await variantsOf(ctx, step, regen);
      let kept = null, why = null;
      for (const apply of variants) {
        const trial = { part: clone(at.part), map: new Map(at.map), sketches: new Map(at.sketches) };
        trial.part.seq = at.part.seq;
        apply(trial);
        const built = build(trial.part, M);
        if (built.failed) { why ||= { key: 'ccfc.why.kernel', vars: { message: built.failed.message } }; continue; }   // the first, most literal way's reason is the one told
        const c = built.regen.mesh ? compare(ref, facts(built.regen.mesh.positions, built.regen.mesh.indices)) : { same: false, why: 'empty' };
        if (c.same) { kept = { trial, regen: built.regen }; break; }
        why ||= { key: 'ccfc.why.differs.' + c.why, vars: {} };
      }
      if (!kept) return fail(why?.key || 'ccfc.why.differs.surface', why?.vars);
      at = kept.trial; regen = kept.regen;
      steps.push({ name: step.label, type: step.type });
    } catch (e) {
      if (e instanceof Unmapped || e instanceof FcError) return fail(e.code, e.vars);
      return fail('ccfc.why.kernel', { message: String(e && e.message ? e.message : e).slice(0, 200) });
    }
  }
  if (!regen?.mesh) return { why: { key: 'ccfc.why.no_history' } };
  // and the end result against the body as the document shows it
  const c = compare(saved, facts(regen.mesh.positions, regen.mesh.indices));
  if (!c.same) return { why: { key: 'ccfc.why.end_differs', vars: {} } };
  return { part: at.part, steps, sketches: at.sketches, map: at.map, off: c.off };
}

// ---------------------------------------------------------------- bodies

/** The shown object's solids as repaired meshes (file coordinates, Z up). */
function piecesOf(top, t, notes) {
  const out = [], left = [];
  const take = (s, loose) => {
    if (!s.indices.length) { if (s.faces) left.push({ key: 'ccfc.why.faces_unread', vars: { n: s.faces } }); return; }
    const read = MI.meshFromStep({ solids: [s], notes: [] });
    const fixed = MI.repairMesh(read);
    if (!fixed.report.closed) { left.push({ key: loose ? 'ccfc.why.surface_only' : 'ccfc.why.open', vars: { n: fixed.report.openEdges } }); return; }
    if (s.failed) notes.push({ key: 'ccfc.note.faces_filled', vars: { name: top.obj.label, n: s.failed } });
    else if (fixed.report.holesFilled || fixed.report.gapsClosed) notes.push({ key: 'ccfc.note.gaps_closed', vars: { name: top.obj.label } });
    if (loose) notes.push({ key: 'ccfc.note.shell_closed', vars: { name: top.obj.label } });
    out.push(fixed);
  };
  for (const s of t.solids) take(s, false);
  if (t.loose) take(t.loose, true);
  if (t.notes.has('step.face_coarse')) notes.push({ key: 'ccfc.note.coarse', vars: { name: top.obj.label } });
  if (t.notes.has('ccfc.note.curve_chord')) notes.push({ key: 'ccfc.note.curve_chord', vars: { name: top.obj.label } });
  return { pieces: out, left };
}

const savedFacts = (pieces) => {
  const pos = [], idx = [];
  for (const p of pieces) {
    const base = pos.length / 3;
    for (let i = 0; i < p.positions.length; i += 3) pos.push(p.positions[i], p.positions[i + 2], -p.positions[i + 1]);
    for (const i of p.indices) idx.push(base + i);
  }
  return facts(pos, idx);
};

/** Kinds of object the reader brings nothing of, by what a person would call them. */
const OTHER = [
  [/^Spreadsheet::/, 'ccfc.left.spreadsheet'],
  [/^App::(Link|LinkElement|LinkGroup)/, 'ccfc.left.link'],
  [/^Assembly::/, 'ccfc.left.assembly'],
  [/^(TechDraw|Drawing)::/, 'ccfc.left.drawing'],
  [/^(Fem|Path)::/, 'ccfc.left.analysis'],
  [/^(Mesh|Points)::/, 'ccfc.left.mesh'],
  [/^PartDesign::(Plane|Line|Point|CoordinateSystem|ShapeBinder|SubShapeBinder)$/, 'ccfc.left.datum'],
];

export async function planImport(doc, { M, name = '', history = true, progress = null } = {}) {
  if (!M) throw new FcError('ccfc.err.no_kernel');
  const shown = topShapes(doc);
  const notes = [], left = [], bodies = [], cache = new Map();
  if (shown.hiddenOnly) notes.push({ key: 'ccfc.note.all_hidden', vars: {} });
  if (shown.shapes.length > MAX_BODIES) notes.push({ key: 'ccfc.note.too_many_bodies', vars: { max: MAX_BODIES, n: shown.shapes.length } });
  let triangles = 0;
  for (const top of shown.shapes.slice(0, MAX_BODIES)) {
    await progress?.(top.obj.label);
    const row = { object: top.obj.name, name: top.obj.label, type: top.obj.type, top, pieces: [], how: 'none', why: null };
    try {
      const text = await doc.shapeText(top.obj);
      if (!text) { left.push({ name: row.name, type: row.type, why: { key: 'ccfc.why.no_shape', vars: {} } }); continue; }
      const b = parseBrep(text);
      cache.set(top.obj.name, b);
      const t = tessellate(b, { place: top.place });
      const r = piecesOf(top, t, notes);
      row.pieces = r.pieces;
      for (const why of r.left) left.push({ name: row.name, type: row.type, why });
      if (!r.pieces.length) { if (!r.left.length) left.push({ name: row.name, type: row.type, why: { key: 'ccfc.why.no_faces', vars: {} } }); continue; }
    } catch (e) {
      if (!e || !e.code) throw e;
      left.push({ name: row.name, type: row.type, why: { key: e.code, vars: e.vars || {} } });
      continue;
    }
    for (const p of row.pieces) triangles += p.indices.length / 3;
    if (triangles > MI.MAX_TRIS) throw new FcError('ccfc.err.too_many_triangles', { max: MI.MAX_TRIS });
    row.how = 'shape';
    bodies.push(row);
  }

  // one body's history, the longest that matches (a body with several separate solids keeps its saved shape)
  let made = null, madeRow = null;
  if (history) {
    const order = bodies.map((row) => ({ row, chain: chainOf(doc, row.top) })).sort((a, b) => (b.chain.steps?.length || 0) - (a.chain.steps?.length || 0));
    for (const { row, chain } of order) {
      if (chain.why) { row.why = chain.why; continue; }
      if (made) { row.why = { key: 'ccfc.why.one_history', vars: { name: madeRow.name } }; continue; }
      const r = await tryHistory(doc, row.top, M, savedFacts(row.pieces), cache, progress);
      if (r.why) row.why = r.why; else { made = r; madeRow = row; row.how = 'history'; }
    }
  } else for (const row of bodies) row.why = { key: 'ccfc.why.not_asked', vars: {} };

  const part = made ? made.part : P.newPart();
  part.name = String(name || 'FCStd').replace(/[\u0000-\u001f]/g, '').slice(0, 120) || 'FCStd';
  const added = [];
  for (const row of bodies) {
    if (row.how === 'history') continue;
    row.pieces.forEach((fixed, i) => {
      const f = P.addFeature(part, 'import', { file: part.name, mesh: MI.encodeMesh(fixed), units: 'mm', up: 'z', op: 'add', report: fixed.report });
      f.name = nameOf(row.name + (row.pieces.length > 1 ? ' ' + (i + 1) : ''));
      added.push({ id: f.id, row });
    });
  }

  // the sketches that are not already part of the history
  const sketches = { found: 0, brought: 0, relations: 0, relationsLeft: 0, curvesLeft: 0, external: 0, reference: 0 };
  const count = (f) => { sketches.brought++; for (const k of ['relations', 'relationsLeft', 'curvesLeft', 'external', 'reference']) sketches[k] += f[k]; };
  const bodyOf = new Map();
  for (const o of doc.objects.values()) if (o.type === 'PartDesign::Body') for (const n of links(o, 'Group')) bodyOf.set(n, o);
  for (const o of doc.objects.values()) {
    if (!isSketch(o)) continue;
    sketches.found++;
    if (made?.sketches.has(o.name)) { count(made.sketches.get(o.name)); continue; }
    if (sketches.found > MAX_SKETCHES) continue;
    await progress?.(o.label);
    const body = bodyOf.get(o.name);
    const place = body ? mulM(shown.around(body.name).place, placement(body)) : shown.around(o.name).place;
    let s = null;
    try { s = mapSketch(o, place); } catch { s = null; }
    if (!s || !s.sketch.entities.length) { left.push({ name: o.label, type: o.type, why: { key: 'ccfc.why.sketch_empty', vars: {} } }); continue; }
    const f = P.addFeature(part, 'sketch', { plane: s.plane, sketch: s.sketch });
    f.name = nameOf(o.label);
    count(s.facts);
  }

  // everything must open as an ordinary part file and build; what does not is taken out and said
  P.readPart(P.toJSON(part));
  let result = build(part, M);
  for (let guard = 0; result.failed && guard < 20; guard++) {
    const bad = result.failed.feature;
    const at = added.find((a) => a.id === bad.id);
    if (!at && bad.type !== 'sketch') break;
    P.deleteFeatures(part, [bad.id]);
    left.push({ name: bad.name, type: at ? at.row.type : 'Sketcher::SketchObject', why: { key: 'ccfc.why.kernel', vars: { message: result.failed.message } } });
    if (bad.type === 'sketch') sketches.brought--;
    result = build(part, M);
  }
  for (const row of bodies) if (row.how === 'shape' && !added.some((a) => a.row === row && P.featureById(part, a.id))) row.how = 'none';
  const solids = bodies.reduce((n, r) => n + (r.how === 'none' ? 0 : r.pieces.length), 0);
  if (result.regen.stats && result.regen.stats.bodies < solids) notes.push({ key: 'ccfc.note.joined', vars: { n: solids, m: result.regen.stats.bodies } });

  // what has no counterpart
  const counts = new Map();
  let formulas = 0, links_ = 0;
  for (const o of doc.objects.values()) {
    const kind = OTHER.find(([re]) => re.test(o.type));
    if (kind) counts.set(kind[1], (counts.get(kind[1]) || 0) + 1);
    const engine = o.props.get('ExpressionEngine');
    if (engine) formulas += engine.kids.find((k) => k.tag === 'ExpressionEngine')?.kids.filter((k) => k.tag === 'Expression').length || 0;
  }
  for (const [key, n] of counts) notes.push({ key, vars: { n } });
  if (formulas) notes.push({ key: 'ccfc.left.formulas', vars: { n: formulas } });
  if (!part.features.length) throw new FcError('ccfc.err.nothing');

  return {
    part,
    report: {
      program: doc.program,
      bodies: bodies.map((r) => ({ name: r.name, type: r.type, how: r.how, why: r.how === 'history' ? null : r.why, solids: r.pieces.length, triangles: r.pieces.reduce((n, p) => n + p.indices.length / 3, 0) })),
      history: made ? { body: madeRow.name, steps: made.steps, off: made.off } : null,
      sketches, left, notes: dedupe(notes),
    },
  };
}

const dedupe = (list) => { const seen = new Set(); return list.filter((n) => { const k = n.key + JSON.stringify(n.vars); if (seen.has(k)) return false; seen.add(k); return true; }); };
