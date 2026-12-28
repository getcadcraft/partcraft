/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-gen.js — a sub-assembly built by a script (0.16 MW.1669). DOM-free.
 *
 * The script records parts and joints (cs-lib-asm.js). This file turns the record into an assembly of its own and puts it in as ONE
 * sub-assembly (asm-sub.js insertSub), or reads it again into the one that is there (updateSub, which keeps ids). The recipe is kept
 * on the group:
 *   asm.subs[i].gen = { v:1, lang, text, title, values, ids: { insts: { key: 'i<n>' }, joints: { key: 'j<n>' } }, next, root: [16],
 *                       stamp, hand }
 * `ids` are the ids of the generated source assembly: a key that stays keeps its source id, so updateSub gives it the id it had here.
 * `hand` = a fingerprint of the inside as it was generated: a change made by hand is seen and asked about before it is lost.
 */
import * as A from './assembly.js';
import * as V from './vec.js';
import { newPart, addFeature, toJSON as partJSON, readPart } from './part.js';
import { newSketch, addRect, addCircle, addLine } from './sketch.js';
import { insertSub, updateSub, editedHere, subById, subMembers, subPath, hashOf } from './asm-sub.js';
import { furniturePart } from './furniture-part.js';
import { parseDeclared, valuesFor, sourceFor, LANGS, MAX_TEXT } from './script-feature.js';
import { KEY_RE, MAX_ASM_PARTS, MAX_ASM_JOINTS, FACES } from './cs-lib-asm.js';
import { t } from './i18n.js';
import { gw } from './asm-gen-words.js';

export { parseDeclared, valuesFor, LANGS };
export const MAX_SCRIPT_TEXT = MAX_TEXT;
export { readRecipe } from './asm-gen-read.js';

const fail = (key, params) => { throw new Error(gw('mw1669.err.' + key, params)); };
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const NORMALS = { left: [-1, 0, 0], right: [1, 0, 0], bottom: [0, -1, 0], top: [0, 1, 0], back: [0, 0, -1], front: [0, 0, 1] };
const r9 = (v) => Math.round(v * 1e9) / 1e9 + 0;

// ---------------------------------------------------------------- the parts
function bodyBox(b) {   // [min, max] in part coordinates
  if (b.kind === 'box') return [b.at, V.add(b.at, b.size)];
  if (b.kind === 'cyl') {
    const a = AX[b.axis], half = a.map((v) => (v ? b.len / 2 : b.r)), mid = V.add(b.at, V.mul(a, b.len / 2));
    return [V.sub(mid, half), V.add(mid, half)];
  }
  const pts = b.kind === 'prism' ? b.pts.flatMap((p) => [[b.at[0] + p[0], b.at[1] + p[1], b.at[2]], [b.at[0] + p[0], b.at[1] + p[1], b.at[2] + b.depth]])
    : Array.from({ length: b.nodes.length / 3 }, (_, i) => [b.nodes[3 * i], b.nodes[3 * i + 1], b.nodes[3 * i + 2]]);
  return [[0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]))), [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])))];
}
function extentOf(p) {
  const boxes = p.bodies.map(bodyBox);
  return [[0, 1, 2].map((k) => Math.min(...boxes.map((b) => b[0][k]))), [0, 1, 2].map((k) => Math.max(...boxes.map((b) => b[1][k])))];
}

/**
 * TypeScript: the `part` calls made after asm_part are feature steps of that part. They are applied, through the same tools the
 * Script workspace and a connected assistant use, to the part its boxes made (or an empty one). M = the mesh kernel.
 */
export async function applySteps(record, M) {
  if (!record.steps?.length) return record;
  if (!M) fail('no_kernel', {});
  const { applyPartSteps } = await import('./ws-script-part.js');
  const { regenerate } = await import('./kernel.js');
  for (const p of record.parts) {
    const steps = record.steps.filter((s) => s.asm === p.key);
    if (!steps.length) continue;
    const part = p.bodies.length ? partFromRecord(p) : newPart(p.name);
    const build = () => regenerate(part, M, { checkpoints: false });
    const none = () => {};
    const r = await applyPartSteps(steps, { part: () => part, regen: build, built: async () => {}, commit: (l, f) => f(), undoDepth: () => 0, squash: none, relabelUndo: none, undo: none, dropRedo: none, label: () => '', prefix: '' });
    if (!r.ok) { const e = new Error(r.message); e.line = r.line; throw e; }
    const box = build().stats?.bbox;
    if (!box) fail('empty_part', { key: p.key });
    p.part = JSON.parse(partJSON(part));
    p.extent = [[...box.min], [...box.max]];
  }
  delete record.steps;
  return record;
}

/** A part record → a PartCraft part (exact sketches and extrusions; a mesh body makes the whole part one import of meshes). */
export function partFromRecord(p) {
  if (p.part) return readPart(JSON.parse(JSON.stringify(p.part)));   // made with the TypeScript part calls (applySteps)
  if (!p.bodies.length) fail('empty_part', { key: p.key });
  if (p.bodies.some((b) => b.kind === 'mesh')) {
    return furniturePart(p.bodies.map((b, i) => {   // furniture-part.js takes z up: (x, y, z) here is (x, −z, y) there
      const name = p.name + ' ' + (i + 1);
      if (b.kind === 'box') return { name, kind: 'box', box: [b.at[0], -(b.at[2] + b.size[2]), b.at[1], b.at[0] + b.size[0], -b.at[2], b.at[1] + b.size[1]] };
      if (b.kind !== 'mesh') fail('mesh_mix', { key: p.key });
      const positions = [];
      for (let k = 0; k < b.nodes.length; k += 3) positions.push(b.nodes[k], -b.nodes[k + 2], b.nodes[k + 1]);
      return { name, kind: 'mesh', positions, indices: b.elems };
    }), { name: p.name });
  }
  const part = newPart(p.name);
  for (const b of p.bodies) {
    const sk = newSketch();
    let plane, depth;
    if (b.kind === 'box') {
      plane = { kind: 'fixed', o: [...b.at], n: [0, 0, 1], x: [1, 0, 0] };
      addRect(sk, [0, 0], [b.size[0], b.size[1]]); depth = b.size[2];
    } else if (b.kind === 'cyl') {
      plane = { kind: 'fixed', o: [...b.at], n: [...AX[b.axis]], x: b.axis === 'x' ? [0, 0, -1] : [1, 0, 0] };
      addCircle(sk, [0, 0], b.r); depth = b.len;
    } else {
      plane = { kind: 'fixed', o: [...b.at], n: [0, 0, 1], x: [1, 0, 0] };
      for (let i = 0; i < b.pts.length; i++) addLine(sk, b.pts[i], b.pts[(i + 1) % b.pts.length]);
      depth = b.depth;
    }
    const s = addFeature(part, 'sketch', { plane, sketch: sk });
    addFeature(part, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth, reverse: false });
  }
  return part;
}

// ---------------------------------------------------------------- places and joint frames
export function placeMatrix(pl) {
  if (!pl) return [...IDENT];
  const rot = (k, deg) => V.rotationAbout([0, 0, 0], AX[k], deg);
  return V.matMul(V.translation(pl.at), V.matMul(rot('z', pl.turn[2]), V.matMul(rot('y', pl.turn[1]), rot('x', pl.turn[0]))));
}
const perp = (n) => { const x = V.cross([0, 1, 0], n); return V.len(x) > 1e-6 ? V.norm(x) : [1, 0, 0]; };

/** Where a point spec of a part stands in the sub-assembly → { o, n (the face's outward normal, or the edge's line, or null) } */
function spot(spec, ext, M, local) {
  if (typeof spec !== 'string') return { o: local ? V.applyMat(M, spec) : [...spec], n: null, face: false };
  const words = spec.split(' ');
  if (words.some((w) => !FACES.includes(w))) fail('face', { face: spec });
  const o = [0, 1, 2].map((k) => (ext[0][k] + ext[1][k]) / 2);
  for (const w of words) { const n = NORMALS[w]; if (n) for (let k = 0; k < 3; k++) if (n[k]) o[k] = n[k] > 0 ? ext[1][k] : ext[0][k]; }
  const ns = words.map((w) => NORMALS[w]).filter(Boolean);
  let n = ns[0] || null;
  if (ns.length === 2) { n = V.cross(ns[0], ns[1]); if (!(V.len(n) > 1e-9)) fail('face', { face: spec }); n = n.map(Math.abs); }
  return { o: V.applyMat(M, o), n: n && V.norm(V.applyDir(M, n)), face: ns.length === 1 };
}

// ---------------------------------------------------------------- the record → a source assembly
/**
 * → { src: a checked assembly, ids, next }. `prev` = the recipe's { ids, next } of the last run, so a key keeps its source id.
 */
export function sourceFromRecord(record, { name = 'Sub-assembly', prev = null } = {}) {
  if (!record || !Array.isArray(record.parts) || !record.parts.length) fail('no_parts', {});
  if (record.parts.length > MAX_ASM_PARTS || record.joints.length > MAX_ASM_JOINTS) fail('many_parts', { max: MAX_ASM_PARTS });
  const ids = { insts: {}, joints: {} };
  let next = Math.max(1, prev?.next || 1);
  const idFor = (kind, letter, key) => {
    if (!KEY_RE.test(key) || Object.hasOwn(ids[kind], key)) fail('dup', { key });
    return (ids[kind][key] = Object.hasOwn(prev?.ids?.[kind] || {}, key) ? prev.ids[kind][key] : letter + next++);
  };
  const src = A.newAssembly(name);
  const byKey = new Map(), defs = new Map(), counts = new Map();
  let pn = 1;
  for (const p of record.parts) {
    const from = p.copyOf ? byKey.get(p.copyOf) : null;
    let pid, ext;
    if (from) { pid = from.pid; ext = from.ext; }
    else {
      const part = partFromRecord(p);
      const def = JSON.parse(partJSON(readPart(JSON.parse(partJSON(part)))));
      const sig = JSON.stringify([p.name, def]);
      pid = defs.get(sig);
      if (!pid) { pid = 'p' + pn++; defs.set(sig, pid); src.parts[pid] = { name: p.name, part: def }; }
      ext = p.extent || extentOf(p);
    }
    const M = placeMatrix(record.places[p.key]);
    const label = src.parts[pid].name;
    counts.set(label, (counts.get(label) || 0) + 1);
    const inst = { id: idFor('insts', 'i', p.key), part: pid, name: label + '<' + counts.get(label) + '>', place: M.map(r9) };
    src.instances.push(inst);
    byKey.set(p.key, { pid, ext, M, inst });
  }
  src.seq = 100000000;
  for (const j of record.joints) {
    const a = byKey.get(j.a), b = byKey.get(j.b);
    if (!a || !b) fail('no_part', { key: a ? j.b : j.a });
    const host = j.of === 'b' ? b : a;
    const A0 = spot(j.at, host.ext, host.M, !!j.of);
    const n = j.axis ? V.norm(j.of ? V.applyDir(host.M, j.axis) : j.axis) : A0.n || [0, 0, 1];
    const x = perp(n);
    const end = (part, o, nw, xw) => {
      const back = A.rigidInverse(part.M);
      const lo = V.applyMat(back, o).map(r9);
      return { inst: part.inst.id, plane: { kind: 'fixed', o: lo, n: V.norm(V.applyDir(back, nw)).map(r9), x: V.norm(V.applyDir(back, xw)).map(r9) }, at: [...lo] };
    };
    const endA = end(a, A0.o, n, x);
    let endB;
    if (j.atB === undefined) endB = end(b, A0.o, V.mul(n, -1), x);
    else {
      const B0 = spot(j.atB, b.ext, b.M, true);
      const nb = B0.n || V.mul(n, -1);
      endB = end(b, B0.o, nb, perp(nb));
    }
    const opts = {};
    if (j.offset !== undefined) opts.offset = j.offset;
    let joint;
    try { joint = A.addJoint(src, j.type, endA, endB, opts); } catch (e) { fail('joint', { key: j.key, message: e.message }); }
    joint.id = idFor('joints', 'j', j.key);
    joint.name = j.key;
    const dof = A.JOINT_DOF[j.type][0];
    if (j.min !== undefined && dof) joint.limits = { min: j.min, max: j.max };
    if (j.value !== undefined && dof) joint[dof] = j.min === undefined ? j.value : Math.max(j.min, Math.min(j.max, j.value));
    else if (j.min !== undefined && dof && (j.min > 0 || j.max < 0)) joint[dof] = j.min > 0 ? j.min : j.max;
  }
  if (record.couplings?.length) {
    src.couplings = record.couplings.map((c, i) => {
      const end = (key) => {
        const jid = ids.joints[key];
        const j = src.joints.find((q) => q.id === jid);
        const dof = j && A.JOINT_DOF[j.type][0];
        if (!dof) fail('no_joint', { key });
        return { joint: jid, key: dof };
      };
      const { driver, driven, ...rest } = c;
      return { id: 'c' + (i + 1), name: driven, ...rest, driver: end(driver), driven: end(driven), phase: 0 };
    });
  }
  let checked;
  try { checked = A.readAssembly(A.toJSON(src)); } catch (e) { fail('build', { message: e.message }); }
  if (record.couplings?.length && (checked.couplings?.length || 0) !== record.couplings.length) fail('couple', {});
  return { src: checked, ids, next };
}

// ---------------------------------------------------------------- the group
/** A fingerprint of the inside of a generated group: what a person can change by hand (not the joint values: those are for moving). */
export function handPrint(asm, gid) {
  const g = subById(asm, gid);
  const members = subMembers(asm, gid);
  const mine = new Set(members.map((i) => i.id));
  const round = (v) => JSON.parse(JSON.stringify(v ?? null, (k, x) => (typeof x === 'number' ? Math.round(x * 1e6) / 1e6 + 0 : x)));
  const joints = asm.joints.filter((j) => j.sub === gid).map((j) => [j.id, j.type, j.a, j.b, j.limits || null]);
  return hashOf(round({ members: [...mine].sort(), ties: g.ties, root: g.root, joints: joints.sort((p, q) => (p[0] < q[0] ? -1 : 1)),
    places: members.filter((i) => i.id !== g.root).map((i) => [i.id, g.ties[i.id] ? null : i.place]).filter((x) => x[1] === null) }));
}
export const isGenerated = (g) => !!g?.gen;
/** Was the inside changed by hand since the script built it? */
export function changedByHand(asm, gid) {
  const g = subById(asm, gid);
  if (!g?.gen) return false;
  return editedHere(asm, gid) || handPrint(asm, gid) !== g.gen.hand;
}
/** A generated sub-assembly inside another generated one is not built again (in words). */
export const nestedGen = (asm, gid) => subPath(asm, gid).slice(0, -1).some((g) => g.gen);

/** Values given as text (command line, assistant) → typed by the script's declarations; a value that does not fit is an error. */
export function valuesFromText(lang, text, given = {}, base = {}) {
  const p = parseDeclared(lang, text);
  if (!p.ok) return { values: {}, unknown: [] };
  const values = { ...base }, unknown = [];
  for (const [k, raw] of Object.entries(given)) {
    const d = p.inputs.find((x) => x.key === k);
    if (!d) { unknown.push(k); continue; }
    let v = raw;
    if (d.type === 'boolean') v = typeof raw === 'boolean' ? raw : /^(true|1|yes|on)$/i.test(raw) ? true : /^(false|0|no|off)$/i.test(raw) ? false : null;
    else if (d.type === 'integer' || d.type === 'number') v = String(raw).trim() === '' ? NaN : Number(raw);
    else v = String(raw);
    if (valuesFor([d], { [k]: v })[k] !== v) throw new Error(gw('mw1669.err.value', { name: k, value: String(raw), range: d.min !== undefined ? d.min + ' … ' + d.max : d.options ? d.options.join(', ') : d.type }));
    values[k] = v;
  }
  return { values, unknown };
}
const stampOf = (lang, text, values) => hashOf([lang, text, values]);
const recipeFor = (made, { lang, text, title, values }) => ({ v: 1, lang, text, title, values: { ...values }, ids: made.ids, next: made.next, root: [...made.src.instances[0].place], stamp: stampOf(lang, text, values) });

/**
 * Put a run's record into the assembly: a new sub-assembly (gid null; `at` = where its frame goes), or the one that is there.
 * → { group, added, removed, lostJoints: [names], lostCouplings }
 */
export function applyRecord(asm, record, { lang, text, title, values, gid = null, at = IDENT } = {}) {
  if (!gid) {
    const made = sourceFromRecord(record, { name: title });
    const g = insertSub(asm, made.src, { at });
    g.gen = recipeFor(made, { lang, text, title, values });
    g.gen.hand = handPrint(asm, g.id);
    return { group: g, added: made.src.instances.length, removed: 0, lostJoints: [], lostCouplings: 0 };
  }
  const g = subById(asm, gid);
  if (!g?.gen) fail('not_generated', {});
  if (g.parent) fail(nestedGen(asm, gid) ? 'nested' : 'inner', {});
  const made = sourceFromRecord(record, { name: title, prev: g.gen });
  const old = subMembers(asm, gid);
  const root = old.find((i) => i.id === g.root) || old[0];
  const rootWas = [...root.place], rootSrcWas = g.gen.root || IDENT;
  const rootKeySrc = Object.entries(g.map?.insts || {}).find(([, here]) => here === root.id)?.[0];
  const k = made.src.instances.findIndex((i) => i.id === rootKeySrc);
  if (k > 0) made.src.instances.unshift(...made.src.instances.splice(k, 1));
  const src0 = [...made.src.instances[0].place];
  const r = updateSub(asm, gid, made.src);
  // the script's own origin stays where it was, whatever the first part did
  const F = V.matMul(rootWas, A.rigidInverse(rootSrcWas));
  const C = V.matMul(F, V.matMul(src0, A.rigidInverse(rootWas)));
  for (const i of subMembers(asm, gid)) i.place = V.matMul(C, i.place).map(r9);
  const now = subById(asm, gid);
  now.gen = recipeFor(made, { lang, text, title, values });
  now.gen.root = [...src0];
  now.gen.hand = handPrint(asm, gid);
  return { group: now, ...r };
}

/** What applying the record would lose outside the group: the names of the joints (tried on a copy). */
export function lostBy(asm, record, opts) {
  if (!opts.gid) return [];
  const copy = JSON.parse(JSON.stringify(asm));
  return applyRecord(copy, record, opts).lostJoints;
}

/** The link to the script is broken: an ordinary sub-assembly. */
export function breakLink(asm, gid) { const g = subById(asm, gid); if (g) delete g.gen; }

/**
 * Run a sub-assembly script in `engine` (cs-client.js createEngine, or cs-all.js runtime in Node) → { ok, record?, error?, values }.
 * The declared values come from the script's own text, as for a script step.
 */
export async function runScript(engine, { lang, text, values = {}, preview = false, kernel = null }) {
  if (!LANGS.includes(lang) || typeof text !== 'string' || text.length > MAX_TEXT) return { ok: false, error: { message: gw('mw1669.err.bad_script'), line: 0 } };
  const p = parseDeclared(lang, text);
  if (!p.ok) return { ok: false, error: { message: t('scriptfeat.fail.' + p.code, { where: p.line ? t('scriptfeat.where', { line: p.line }) : '', message: p.name || '', name: p.name || '' }), line: p.line || 0 } };
  const v = valuesFor(p.inputs, values);
  const r = await engine.run(sourceFor(lang, text, v, { preview }), { lang, typeCheck: !preview });
  if (!r.ok) return { ok: false, values: v, error: { message: String(r.error?.message || ''), line: r.error?.line || 0 } };
  if (!r.asm) return { ok: false, values: v, error: { message: gw('mw1669.err.no_parts'), line: 0 } };
  try { await applySteps(r.asm, kernel); } catch (e) { return { ok: false, values: v, error: { message: String(e.message), line: e.line || 0 } }; }
  return { ok: true, values: v, record: r.asm };
}
