/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-extrude-part.js — "New part" as an Extrude's result while a part of an assembly is open with Edit part (MW.1450; DOM-free).
 *
 * The choice is kept on the step as `op: 'new'` with `toPart: true`: the shape is built exactly as New body, and neither a part file
 * nor anything read from one ever holds the choice (part.js toJSON and readPart leave it out). On the way back to the assembly
 * takeOut moves every such extrude out of the part:
 *
 *   takeOut(part, regen, { name }) → { rest, made: [{ name, part, kept: 'history' | 'body' }], refused: [{ name, why }] }
 *     rest      the part without the taken steps (its solid is what it was before they were added)
 *     made      one new part per taken extrude, in the edited part's own coordinates. 'history': its sketch and extrude;
 *               'body': one fixed body (when the sketch cannot stand by itself)
 *     refused   left in the part as New body: 'used' (a later step needs it), 'body' (no body that can be moved)
 *
 * `regen` is the build of `part` as the person sees it (rollback and configuration applied).
 */
import { newPart, builtCount } from './part.js';
import { planeFrame } from './kernel.js';
import { placeFrame } from './sketch-place.js';
import { listBodies, pt, sub, dot, cross } from './body-shells.js';
import { captureBody, addFixedBody } from './fixedbody.js';
import { materialOfBody } from './body-material.js';
import { partAdapter } from './params-part.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
/** Settings of the edited part that a part made out of it starts with. */
const CARRY = ['units', 'sizeUnits', 'measureUnits', 'ownUnit', 'resolution', 'kernel', 'meshOk', 'material', 'printClearance', 'nozzle', 'rules', 'sketchBlocks', 'fontFiles', 'ownForms'];
/** Steps that can move or remake a body without adding a face of their own: with no bodies named they work on all of them. */
const WHOLE_BODY = new Set(['scalebody', 'movebody', 'mirror', 'split', 'combine', 'separate']);

export const isForNewPart = (f) => f.type === 'extrude' && f.op === 'new' && f.toPart === true;
export const wantsTakeOut = (part) => part.features.some(isForNewPart);

/** Every `toPart` mark off (the choice is made only once). */
export function dropMarks(part) { for (const f of part.features) delete f.toPart; return part; }

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Does this step name the step `id` anywhere (a face or edge name, a seed, a body, an id)? */
export function names(f, id) {
  const re = new RegExp('(^|[^A-Za-z0-9])' + escape(id) + '($|[^0-9])');
  const walk = (v, key) => {
    if (typeof v === 'string') return key !== 'name' && key !== 'id' && re.test(v);
    if (Array.isArray(v)) return v.some((x) => walk(x, key));
    if (v && typeof v === 'object') return Object.entries(v).some(([k, x]) => k !== 'mesh' && (re.test(k) || walk(x, k)));
    return false;
  };
  return Object.entries(f).some(([k, v]) => k !== 'id' && k !== 'name' && walk(v, k));
}

/** The bodies the extrude made, or why it cannot leave the part. */
function bodiesOf(part, regen, f) {
  const i = part.features.indexOf(f), later = part.features.slice(i + 1);
  if (later.some((g) => names(g, f.id))) return { why: 'used' };
  if (later.some((g) => !g.suppressed && ((WHOLE_BODY.has(g.type) && !g.bodies?.length) || g.end === 'next'))) return { why: 'used' };
  const m = regen.mesh;
  if (regen.results?.get(f.id)?.status !== 'ok' || !m?.triFeature || !m.featIds) return { why: 'body' };
  const mine = (t) => m.featIds[m.triFeature[t]] === f.id;
  const list = listBodies(part, regen).filter((b) => b.tris.some(mine));
  if (!list.length) return { why: 'used' };   // a later step took it away, or it is part of another body now
  if (list.some((b) => !b.tris.every(mine))) return { why: 'used' };
  return { list };
}

const sameFrame = (a, b) => ['o', 'u', 'v', 'n'].every((k) => !a[k] || !b[k] || a[k].every((x, i) => Math.abs(x - b[k][i]) < 1e-7));

/** The length of the straight prism these bodies are, from the plane along d; null when they are not one. */
function prismLength(m, list, o, d) {
  let len = 0;
  const tol = 1e-3;
  for (const b of list) for (const t of b.tris) for (let k = 0; k < 3; k++) len = Math.max(len, dot(sub(pt(m, m.indices[t * 3 + k]), o), d));
  if (!(len > 1e-6)) return null;
  for (const b of list) for (const t of b.tris) {
    const p = [0, 1, 2].map((k) => pt(m, m.indices[t * 3 + k]));
    const s = p.map((x) => dot(sub(x, o), d));
    if (s.some((x) => x < -tol)) return null;
    const n = cross(sub(p[1], p[0]), sub(p[2], p[0])), l = Math.hypot(...n);
    if (l < 1e-9) continue;
    const c = Math.abs(dot(n, d)) / l;
    if (c < 1e-3) continue;   // a side
    if (c < 1 - 1e-5 || !(s.every((x) => Math.abs(x) < tol) || s.every((x) => Math.abs(x - len) < tol))) return null;   // a slanted or stepped end
  }
  return len;
}

/** The sketch and the extrude as a part of their own, or null when that would not be exactly the same solid. */
function historyPart(part, regen, f, list, name) {
  const sk = part.features.find((x) => x.id === f.sketch);
  if (!sk || sk.type !== 'sketch' || sk.suppressed) return null;
  const bare = planeFrame(sk.plane, regen, part), frame = placeFrame(bare, sk.place);   // MW.1584: the placement rides on the sketch
  if (!frame) return null;
  const sketch = clone(sk), ext = clone(f);
  if (sketch.plane.kind !== 'base') {
    sketch.plane = { kind: 'fixed', o: [...bare.o], n: [...bare.n] };
    const again = placeFrame(planeFrame(sketch.plane, regen, part), sketch.place);
    if (!again || !sameFrame(frame, again)) return null;
  }
  // curves that follow an edge or another sketch stay where they are, as plain geometry
  for (const e of sketch.sketch.entities) { delete e.proj; delete e.src; delete e.broken; }
  delete ext.toPart;
  ext.op = 'add';
  if (ext.startFace || ext.dir && ext.dir.kind !== 'world' || ext.upto2 || ext.vertex2) return null;
  if (ext.end !== 'blind' && ext.end !== 'mid') {
    if (ext.two || ext.taper || ext.twist || ext.dir || ext.thin) return null;
    const d = ext.reverse ? frame.n.map((x) => -x) : frame.n;
    const len = prismLength(regen.mesh, list, frame.o, d);
    if (len === null) return null;
    ext.depth = Math.round(len * 1e5) / 1e5;
    ext.end = 'blind';
    ext.upto = null; ext.vertex = null; ext.offset = 0;
  }
  const np = newPart(name);
  for (const k of CARRY) if (part[k] !== undefined) np[k] = clone(part[k]);
  np.features = [sketch, ext];
  np.seq = part.seq;
  if (part.params) {
    const targets = partAdapter.targets(np);
    const params = clone(part.params);
    params.links = (params.links || []).filter((l) => targets.has(l.target));
    if (params.wlinks) params.wlinks = params.wlinks.filter((l) => names({ x: l.target }, sketch.id) || names({ x: l.target }, ext.id));
    // only the parameters the two steps read, and those they are made from
    const all = [...(params.vars || []), ...(params.shared?.vars || [])], need = new Set();
    let text = JSON.stringify([params.links, params.wlinks || [], sketch.buildWhen || null, ext.buildWhen || null]);
    for (let more = true; more;) {
      more = false;
      for (const v of all) if (!need.has(v.name) && new RegExp('(^|[^\\p{L}\\p{N}_])' + escape(v.name) + '($|[^\\p{L}\\p{N}_])', 'u').test(text)) { need.add(v.name); text += JSON.stringify([v.expr, v.choices || null]); more = true; }
    }
    params.vars = (params.vars || []).filter((v) => need.has(v.name));
    if (params.shared) params.shared.vars = (params.shared.vars || []).filter((v) => need.has(v.name));
    if (need.size || params.links.length || params.wlinks?.length) np.params = params;
  }
  return np;
}

/** The bodies as fixed bodies of a new part, or null when a face has no exact surface. */
function fixedPart(part, regen, list, name) {
  const np = newPart(name);
  for (const k of CARRY) if (part[k] !== undefined && !['rules', 'sketchBlocks', 'fontFiles', 'ownForms'].includes(k)) np[k] = clone(part[k]);
  for (const b of list) {
    const cap = captureBody(part, regen, b);
    if (!cap.ok) return null;
    delete cap.info;   // carried below, with the look of the body
    addFixedBody(np, cap, name, { alone: list.length === 1 });
  }
  return np;
}

/** The body's own color and material go along. */
function look(part, regen, np, list, key) {
  const info = part.bodyInfo?.[list[0].id];
  const mat = list.length === 1 ? materialOfBody(part, regen, list[0].id) : null;
  if (info) { const e = clone(info); delete e.material; delete e.name; if (Object.keys(e).length) (np.bodyInfo ||= {})[key] = e; }
  if (mat) np.material = clone(mat);
}

export function takeOut(part, regen, { name = (i) => String(i + 1) } = {}) {
  const rest = clone(part), made = [], refused = [], gone = new Set(), goneBodies = [];
  const built = builtCount(part);
  for (const [i, f] of part.features.entries()) {
    if (!isForNewPart(f) || f.suppressed || i >= built) continue;
    const got = regen?.mesh ? bodiesOf(part, regen, f) : { why: 'body' };
    if (got.why) { refused.push({ name: f.name, why: got.why }); continue; }
    const n = name(made.length);
    let np = historyPart(part, regen, f, got.list, n), kept = 'history';
    if (!np) { np = fixedPart(part, regen, got.list, n); kept = 'body'; }
    if (!np) { refused.push({ name: f.name, why: 'body' }); continue; }
    look(part, regen, np, got.list, kept === 'history' ? f.id : np.features[0].id);
    made.push({ name: n, part: np, kept });
    gone.add(f.id);
    for (const b of got.list) goneBodies.push(b.id);
  }
  // the sketch goes along when its part keeps it and nothing else reads it
  const used = new Set(made.filter((x) => x.kept === 'history').map((x) => x.part.features[0].id));
  for (const id of used) if (!part.features.some((g) => !gone.has(g.id) && g.id !== id && (g.sketch === id || names(g, id)))) gone.add(id);
  if (gone.size) {
    if (rest.rollback !== null && rest.rollback !== undefined) rest.rollback -= part.features.slice(0, part.rollback).filter((g) => gone.has(g.id)).length;
    rest.features = rest.features.filter((g) => !gone.has(g.id));
    if (rest.rollback !== null && rest.rollback >= rest.features.length) rest.rollback = null;
    for (const id of goneBodies) delete rest.bodyInfo?.[id];
    if (rest.bodyInfo && !Object.keys(rest.bodyInfo).length) delete rest.bodyInfo;
    const lost = (target) => [...gone].some((id) => target.startsWith(id + '.'));
    if (rest.params?.links) rest.params.links = rest.params.links.filter((l) => !lost(l.target));
    if (rest.params?.wlinks) rest.params.wlinks = rest.params.wlinks.filter((l) => !lost(l.target));
  }
  dropMarks(rest);
  return { rest, made, refused };
}
