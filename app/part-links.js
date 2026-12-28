/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-links.js — bodies of another part file, linked into a part as reference bodies (0.16; DOM-free). A link in a PART; the links
 * of an assembly are asm-links.js, whose fileHash and stateOf are used here.
 *
 * The part keeps its own copy of the bodies (it opens alone), in ONE step: an `import` with `fixed: true`, plus
 *   partLink { file, hash, at, size, picks: [keys], skip: [keys] }   where the bodies came from; Break link takes only this away
 *   lk       { ids: [number per body], keys: [number per surface], nb, nf }   the step's bodies are kept out of the solid, and these
 *            numbers name them: body f7, f7:2 …; flat face f7.flat:<n>, round face f7.surf:<n>. A number is never used twice.
 * A body's key is its name in the source file, with #2, #3 … for further bodies of one name.
 *
 * Sketches, reference planes, reference axes and reference points of a layout (0.16) are ordinary `sketch`, `plane`, `axis` and
 * `point` steps marked `linked: <link id>`, listed in part.layoutLinks [{ id, name, partLink, map: { s, p, a?, t?, b? } }] (map:
 * the other file's sketch, plane, axis, point or sketch block id → the id here). An axis or point is taken as what its step built
 * in the other file, whatever its mode there, and is a FIXED one here (axis mode `fixed`, point mode `xyz`). Sketch blocks are
 * copied into part.sketchBlocks under ids and names of their own; a font file a sketch text is set in comes along. Curves keep
 * the ids they have in the other file, so what is built on them holds across an Update. They are read-only (brokenReadOnly).
 *   sketchesOf, planesOf, axesOf, pointsOf, linkLayout, planLayout, applyLayout, breakLayout, layoutUsers, deleteLayout
 *
 *   bodiesOf(part, regen) → [{ key, name, cap } | { key, name, why }]     the bodies of the built other part
 *   refusal(other, { file, currentFile, current }) → 'self' | 'loop' | null
 *   linkStep(part, src, list, picked: Set(keys)) → the new step            src = { file, hash, at, size }
 *   planUpdate(part, stepId, list, { pick }) → plan                        changes nothing; pick (Relink) = the keys to take
 *   applyUpdate(part, stepId, plan, src)        breakLink(part, stepId)    linkSteps(part)
 *   listLinks(part, seen) → [{ file, steps: [ids], state, bodies }]
 */
import { addFeature, buildDeps, deleteFeatures } from './part.js';
import * as V from './vec.js';
import { FREE_TYPES, middle } from './part-free.js';   // 0.16 MW.1508
import { captureBody, listBodies } from './fixedbody.js';
import { decodeMesh, encodeMesh } from './meshimport.js';
import { setBodyName, setBodyReference, setBodyMaterial } from './bodies.js';
import { solidId } from './refimport.js';
import { stateOf as entryState, fileHash } from './asm-links.js';
import { srcOf } from './part-links-read.js';
import * as BL from './sketch-block.js';
import { keepFontFile, knownFontFile } from './text-font-file.js';
import { takeNumber } from './history/ids.js';
import * as PL from './part-place.js';   // 0.16 MW.1810

export { fileHash };
const baseName = (file) => String(file || '').split(/[\\/]/).pop().replace(/(\.partcraft)?\.json$/i, '');
export const linkSteps = (part) => (part.features || []).filter((f) => f.type === 'import' && f.partLink);

export function bodiesOf(part, regen) {
  const seen = new Map();
  return listBodies(part, regen).map((b) => {
    const n = (seen.get(b.name) || 0) + 1;
    seen.set(b.name, n);
    const key = n > 1 ? `${b.name}#${n}` : b.name;
    const cap = captureBody(part, regen, b, { free: true });
    return cap.ok ? { key, name: b.name, cap } : { key, name: b.name, why: cap.why, ...(cap.face ? { face: cap.face } : {}) };
  });
}

/** The open part itself, or a file whose own links lead back to the open part. */
export function refusal(other, { file, currentFile = '', current = null }) {
  const name = (f) => String(f || '').split(/[\\/]/).pop();
  if (currentFile && file === currentFile) return 'self';
  if (current?.features?.length && fileHash(other) === fileHash(current)) return 'self';
  if (currentFile && linkSteps(other).some((s) => name(s.partLink.file) === name(currentFile))) return 'loop';
  return null;
}

// ---------------------------------------------------------------- surfaces: which face of the new body is which face of the old one

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

/** The box of the corners of some triangles. */
function boxOf(mesh, from, count) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let t = from * 3; t < (from + count) * 3; t++) for (let k = 0; k < 3; k++) {
    const v = mesh.positions[mesh.indices[t] * 3 + k];
    lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v);
  }
  return { c: lo.map((x, k) => (x + hi[k]) / 2), half: lo.map((x, k) => (hi[k] - x) / 2), size: len(sub(hi, lo)) || 1 };
}

/** How unlike two surfaces are (0 = the same place in their body), or null when one cannot be the other. */
function unlike(a, ba, b, bb) {
  if (a.type !== b.type) return null;
  const rel = (p, box) => sub(p, box.c);
  if (a.type === 'plane') {
    if (dot(a.n, b.n) < 0.9) return null;
    // where the plane sits across its body: −1 one side, +1 the other, so a face stays itself when the body grows or moves
    const at = (s, box) => dot(rel(s.o, box), s.n) / (Math.abs(s.n[0]) * box.half[0] + Math.abs(s.n[1]) * box.half[1] + Math.abs(s.n[2]) * box.half[2] || 1);
    return (1 - dot(a.n, b.n)) * 10 + Math.abs(at(a, ba) - at(b, bb));
  }
  const size = Math.max(ba.size, bb.size);
  if (FREE_TYPES.includes(a.type)) { const ma = middle(a), mb = middle(b); return len(sub(rel(ma.c, ba), rel(mb.c, bb))) / size + Math.abs(ma.size - mb.size) / size; }   // MW.1508
  if (a.d && Math.abs(dot(a.d, b.d)) < 0.9) return null;
  const pa = rel(a.o || a.c, ba), pb = rel(b.o || b.c, bb);
  let off = sub(pa, pb);
  if (a.type === 'cylinder' || a.type === 'cone') off = sub(off, a.d.map((x) => x * dot(off, a.d)));   // any point of the axis will do
  return len(off) / size + Math.abs((a.r || 0) - (b.r || 0)) / size + Math.abs((a.R || 0) - (b.R || 0)) / size + Math.abs((a.k || 0) - (b.k || 0)) + (a.d ? 1 - Math.abs(dot(a.d, b.d)) : 0);
}

// ---------------------------------------------------------------- the step's data

/** The captured bodies as one mesh: every surface belongs to one body. */
function pack(list) {
  const positions = [], indices = [], surfs = [], triSurf = [], solids = [], owned = [], pal = [], runs = [];
  let anyColours = false;
  for (const item of list) {
    const cap = item.cap, m = decodeMesh(cap.mesh), v0 = positions.length / 3, s0 = surfs.length, t0 = indices.length / 3, nt = m.indices.length / 3;
    for (let i = 0; i < m.positions.length; i++) positions.push(m.positions[i]);
    for (let i = 0; i < m.indices.length; i++) indices.push(m.indices[i] + v0);
    for (const s of m.round?.surfs || []) surfs.push(s);
    for (let t = 0; t < nt; t++) { const j = m.round ? m.round.triSurf[t] : -1; triSurf.push(j >= 0 ? j + s0 : -1); }
    const colour = cap.solids?.[0]?.colour;
    solids.push({ name: cap.name, ...(colour ? { colour } : {}), tris: nt });
    owned.push({ s0, n: surfs.length - s0, t0, nt });
    const push = (n, p) => { if (runs.length && runs[runs.length - 1] === p) runs[runs.length - 2] += n; else runs.push(n, p); };
    if (cap.fcol) {
      anyColours = true;
      for (let i = 0; i < cap.fcol.r.length; i += 2) {
        const c = cap.fcol.p[cap.fcol.r[i + 1]];
        let p = -1;
        if (c) { p = pal.indexOf(c); if (p < 0) { p = pal.length; pal.push(c); } }
        push(cap.fcol.r[i], p);
      }
    } else push(nt, -1);
  }
  const mesh = encodeMesh({ positions, indices, round: surfs.length ? { surfs, triSurf: Int32Array.from(triSurf) } : null });
  return { mesh, solids, fcol: anyColours ? { p: pal, r: runs } : null, surfs, owned };
}

/** The bodies a step holds now: [{ key, id, k, surfs, box, s0 }]. */
function held(f) {
  const m = decodeMesh(f.mesh), surfs = m.round?.surfs || [], seen = new Map();
  let t0 = 0;
  return f.solids.map((sd, k) => {
    const n = (seen.get(sd.name) || 0) + 1;
    seen.set(sd.name, n);
    const own = new Set();
    for (let t = t0; t < t0 + sd.tris; t++) if (m.round && m.round.triSurf[t] >= 0) own.add(m.round.triSurf[t]);
    const box = boxOf(m, t0, sd.tris);
    t0 += sd.tris;
    return { key: n > 1 ? `${sd.name}#${n}` : sd.name, name: sd.name, id: solidId(f, f.lk.ids[k]), num: f.lk.ids[k], box, faces: [...own].map((j) => ({ s: surfs[j], key: f.lk.keys[j] })) };
  });
}

function markBody(part, id, cap) {
  setBodyName(part, id, cap.name);
  setBodyReference(part, [id], true);
  const m = cap.material;
  if (m && !(part.material && part.material.name === m.name && part.material.density === m.density)) setBodyMaterial(part, id, structuredClone(m));
}


export function linkStep(part, src, list, picked, name = null) {
  const take = list.filter((x) => x.cap && picked.has(x.key));
  if (!take.length) return null;
  const data = pack(take);
  const taken = new Set(part.features.map((f) => f.name));
  const stem = (name || baseName(src.file)).slice(0, 56);
  let label = stem;
  for (let n = 2; taken.has(label); n++) label = `${stem} ${n}`;
  const f = addFeature(part, 'import', {
    name: label, file: String(src.file).slice(0, 200), mesh: data.mesh, units: 'mm', up: 'y', op: 'add', fixed: true, solids: data.solids,
    ...(data.fcol ? { fcol: data.fcol } : {}),
    partLink: srcOf(src, take.map((x) => x.key), list.filter((x) => !picked.has(x.key)).map((x) => x.key)),   // src.place: where to put it
    lk: { ids: take.map((_, i) => i), keys: data.surfs.map((_, i) => i), nb: take.length, nf: data.surfs.length },
  });
  take.forEach((x, i) => markBody(part, solidId(f, i), x.cap));
  return f;
}

/** What an Update or a Relink would do: which bodies are replaced, added, gone. Changes nothing. */
export function planUpdate(part, stepId, list, { pick = null } = {}) {
  const f = part.features.find((x) => x.id === stepId && x.type === 'import' && x.partLink);
  if (!f) return null;
  const skip = new Set(f.partLink.skip || []);
  const take = list.filter((x) => x.cap && (pick ? pick.has(x.key) : !skip.has(x.key)));
  const refused = list.filter((x) => !x.cap && (pick ? false : !skip.has(x.key)));
  const old = new Map(held(f).map((b) => [b.key, b]));
  const data = take.length ? pack(take) : null;
  const meshNow = data ? decodeMesh(data.mesh) : null;
  let nb = f.lk.nb, nf = f.lk.nf;
  const keys = data ? new Array(data.surfs.length) : [];
  const ids = [], replaced = [], added = [];
  take.forEach((x, i) => {
    const was = old.get(x.key), own = data.owned[i];
    ids.push(was ? was.num : nb++);
    if (was) { replaced.push(x.key); old.delete(x.key); } else added.push(x.key);
    if (was) {
      const box = boxOf(meshNow, own.t0, own.nt), pairs = [];
      was.faces.forEach((o, a) => { for (let j = own.s0; j < own.s0 + own.n; j++) { const u = unlike(o.s, was.box, data.surfs[j], box); if (u !== null) pairs.push([u, a, j]); } });
      pairs.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
      const used = new Set();
      for (const [, a, j] of pairs) if (!used.has(a) && keys[j] === undefined) { used.add(a); keys[j] = was.faces[a].key; }
    }
    for (let j = own.s0; j < own.s0 + own.n; j++) if (keys[j] === undefined) keys[j] = nf++;
  });
  return {
    stepId, take, data, lk: { ids, keys, nb, nf }, replaced, added, gone: [...old.values()].map((b) => b.key), goneIds: [...old.values()].map((b) => b.id),
    refused: refused.map((x) => x.key), skip: pick ? list.filter((x) => !pick.has(x.key)).map((x) => x.key) : [...skip],
  };
}

/** Do it. The caller makes it one undo step. */
export function applyUpdate(part, stepId, plan, src) {
  const f = part.features.find((x) => x.id === stepId);
  if (!f || !plan.data) return false;
  Object.assign(f, { mesh: plan.data.mesh, solids: plan.data.solids, file: String(src.file).slice(0, 200), lk: plan.lk, partLink: srcOf({ ...src, place: f.partLink.place, set: f.partLink.set }, plan.take.map((x) => x.key), plan.skip) });   // the place stays
  if (plan.data.fcol) f.fcol = plan.data.fcol; else delete f.fcol;
  for (const id of plan.goneIds) if (part.bodyInfo) delete part.bodyInfo[id];
  if (part.bodyInfo && !Object.keys(part.bodyInfo).length) delete part.bodyInfo;
  plan.take.forEach((x, i) => { if (plan.added.includes(x.key)) markBody(part, solidId(f, plan.lk.ids[i]), x.cap); });
  return true;
}

export function breakLink(part, stepId) {
  const f = part.features.find((x) => x.id === stepId);
  if (!f?.partLink) return false;
  // MW.1810: the body stays where it is: the mesh is kept in source coordinates, so the place is written into it
  const at = f.partLink.place ? PL.lastOf(f.partLink.place) : null;
  if (at && f.lref) f.lref = PL.moveLref(f.lref, at); else if (at) f.mesh = PL.moveMeshData(f.mesh, at);
  delete f.partLink;
  return true;
}

/** One row for each linked file; `seen`: file → what the last look said (asm-links.js stateOf). */
export function listLinks(part, seen = new Map()) {
  const rows = new Map();
  const rank = { current: 0, unchecked: 1, noaccess: 2, missing: 3, changed: 4 };
  for (const f of [...linkSteps(part), ...(part.layoutLinks || [])]) {
    const file = f.partLink.file, s = entryState({ link: f.partLink }, seen.get(file));
    let r = rows.get(file);
    if (!r) rows.set(file, r = { file, steps: [], state: s, bodies: 0, sketches: 0, planes: 0, axes: 0, points: 0 });
    else if (rank[s] > rank[r.state]) r.state = s;
    r.steps.push(f.id);
    if (f.lref) { r.faces = (r.faces || 0) + f.lref.faces.length; r.curves = (r.curves || 0) + f.lref.curves.length; }
    else if (f.solids) r.bodies += f.solids.length;
    else for (const m of layoutMembers(part, f.id)) { if (!m.linkGone) r[COUNTED[m.type]]++; }
  }
  return [...rows.values()];
}

// ---------------------------------------------------------------- sketches, planes, axes and points of a layout (0.16)

const COUNTED = { sketch: 'sketches', plane: 'planes', axis: 'axes', point: 'points' };
const TYPE_OF = { s: 'sketch', p: 'plane', a: 'axis', t: 'point' };

/** The linked steps of one link, in history order. */
export const layoutMembers = (part, linkId) => part.features.filter((f) => f.linked === linkId);
const keyed = (list) => {
  const seen = new Map();
  return list.map((f) => { const n = (seen.get(f.name) || 0) + 1; seen.set(f.name, n); return { key: n > 1 ? `${f.name}#${n}` : f.name, f }; });
};

/** The reference planes of the built other part: [{ key, id, name, o, n }] or [{ key, id, name, why }]. */
export function planesOf(part, build) {
  return keyed(part.features.filter((f) => f.type === 'plane' && !f.suppressed)).map(({ key, f }) => {
    const g = build?.refGeom?.get(f.id);
    return g?.kind === 'plane' ? { key, id: f.id, name: f.name, o: [...g.frame.o], n: [...g.frame.n] } : { key, id: f.id, name: f.name, why: 'not_built' };
  });
}

/** The reference axes of the built other part, as built: [{ key, id, name, o, d }] or [{ key, id, name, why }]. */
export function axesOf(part, build) {
  return keyed(part.features.filter((f) => f.type === 'axis' && !f.suppressed)).map(({ key, f }) => {
    const g = build?.refGeom?.get(f.id);
    return g?.kind === 'axis' ? { key, id: f.id, name: f.name, o: [...g.o], d: [...g.d] } : { key, id: f.id, name: f.name, why: 'not_built' };
  });
}

/** The reference points of the built other part, as built: [{ key, id, name, at }] or [{ key, id, name, why }]. */
export function pointsOf(part, build) {
  return keyed(part.features.filter((f) => f.type === 'point' && !f.suppressed)).map(({ key, f }) => {
    const g = build?.refGeom?.get(f.id);
    return g?.kind === 'point' && g.p ? { key, id: f.id, name: f.name, at: [...g.p] } : { key, id: f.id, name: f.name, why: 'not_built' };
  });
}

/** The font files the texts of a sketch name (its own and those of its blocks). */
const fontIds = (sk) => [...new Set([...(sk.texts || []), ...(sk.blockDefs || []).flatMap((d) => d.texts || [])].map((r) => r.file).filter(Boolean))];

/** The sketches of the built other part: [{ key, id, name, frame, sketch, color, plane }] or [{ key, id, name, why }].
 *  A sketch is taken whole, as saved; what tied it to the other part (followed edges and curves, named spots) is left behind. */
export function sketchesOf(part, build) {
  return keyed(part.features.filter((f) => f.type === 'sketch' && f.sketch && !f.suppressed)).map(({ key, f }) => {
    const base = { key, id: f.id, name: f.name };
    const fonts = fontIds(f.sketch).map((id) => part.fontFiles?.find((e) => e.id === id) || knownFontFile(id));
    if (fonts.some((e) => !e)) return { ...base, why: 'font' };
    const frame = build?.frames?.get(f.id) || (f.plane?.kind === 'base' ? V.BASE_PLANES[f.plane.name] : f.plane?.kind === 'fixed' ? V.fixedFrame(f.plane) : null);
    if (!frame) return { ...base, why: 'not_built' };
    const sketch = structuredClone(f.sketch);
    for (const e of sketch.entities) { delete e.proj; delete e.broken; delete e.spot; delete e.src; }
    return { ...base, frame, sketch, ...(fonts.length ? { fonts } : {}), ...(f.color ? { color: f.color } : {}), ...(f.plane?.kind === 'ref' ? { plane: f.plane.feature } : {}) };
  });
}

const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-9;
/** The sketch's plane here: the linked plane it stands on, else a fixed plane that keeps its frame. `placed` (MW.1810): the
 *  linked plane is only used when it gives the moved sketch's very frame. */
function planeHere(x, map, placed = null) {
  const here = x.plane && map.p[x.plane];
  if (placed && here) return PL.sketchPlane(x.frame, here, placed.features.find((f) => f.id === here));
  if (here) return { kind: 'ref', feature: here };
  const { o, x: ax, n } = x.frame, g = V.frameFor(n, o);
  const round = (v, d) => v.map((c) => +c.toFixed(d) || 0);
  return near(g.o, o) && near(g.x, ax) ? { kind: 'fixed', o: round(o, 9), n: round(n, 12) } : { kind: 'fixed', o: round(o, 9), n: round(n, 12), x: round(ax, 12) };
}
const planeProps = (p) => ({ mode: 'offset', planes: [{ kind: 'fixed', o: [...p.o], n: [...p.n] }], d: 0, flip: false });
const rounded = (v, d) => v.map((c) => +c.toFixed(d) || 0);
const axisProps = (x) => ({ mode: 'fixed', o: rounded(x.o, 9), d: rounded(x.d, 12), planes: [], points: [], face: null, edge: null });
const pointProps = (x) => ({ mode: 'xyz', p: rounded(x.at, 9), points: [], edge: null });

/** The blocks and font files a linked sketch needs, put into this part; → the sketch with its block ids changed to this part's.
 *  `blocks`: the other file's block id → the id here (read and added to). An Update writes the new shape over the copy here. */
function bring(part, x, blocks, done) {
  for (const e of x.fonts || []) keepFontFile(part, e);
  const sketch = structuredClone(x.sketch);
  if (!sketch.blockDefs?.length) return sketch;
  const list = (part.sketchBlocks ||= []);
  for (const def of sketch.blockDefs) {
    if (done.has(def.id)) continue;
    done.add(def.id);
    const here = list.find((d) => d.id === blocks[def.id]);
    if (here) {
      here.base = [...def.base];
      here.name = BL.freeName(list.filter((d) => d !== here), def.name);
      BL.writeBack(list, here.id, BL.definitionSketch(def), part.features.filter((f) => f.type === 'sketch' && f.sketch && !f.linked).map((f) => f.sketch));
    } else {
      const id = BL.freeId(list);
      list.push({ ...structuredClone(def), id, name: BL.freeName(list, def.name) });
      blocks[def.id] = id;
    }
  }
  for (const i of sketch.blocks || []) i.block = blocks[i.block] || i.block;
  for (const def of sketch.blockDefs) def.id = blocks[def.id] || def.id;
  return sketch;
}
/** Copied definitions no sketch uses (and no other link holds) go. */
function dropBlocks(part, ids) {
  if (!ids.length || !part.sketchBlocks) return;
  const used = new Set(part.features.flatMap((f) => (f.type === 'sketch' && f.sketch?.blocks) || []).map((i) => i.block));
  for (const l of part.layoutLinks || []) for (const id of Object.values(l.map.b || {})) used.add(id);
  part.sketchBlocks = part.sketchBlocks.filter((d) => !ids.includes(d.id) || used.has(d.id));
  if (!part.sketchBlocks.length) delete part.sketchBlocks;
}
/** The blocks of this part that are another file's (not edited or renamed here). */
export const linkedBlocks = (part) => new Map((part.layoutLinks || []).flatMap((l) => Object.values(l.map.b || {}).map((id) => [id, l])));
const sketchProps = (x, map, sketch, placed = null) => ({ plane: planeHere(x, map, placed), sketch });
/** MW.1810: remember which linked plane each placed sketch belongs on (part-place.js moveLayout). */
function keepOn(map, take, local) {
  for (const x of take) if (x.plane && map.p[x.plane]) (map.on ||= {})[local[x.id]] = map.p[x.plane];
}
const freeName = (part, name, own = null) => {
  const taken = new Set(part.features.filter((f) => f !== own).map((f) => f.name));
  let label = name;
  for (let n = 2; taken.has(label); n++) label = `${name} ${n}`;
  return label;
};
function addMember(part, linkId, type, name, props, after) {
  const f = addFeature(part, type, { name: freeName(part, name), ...props });
  f.linked = linkId;
  if (after) {   // an Update's new member goes after the others, so it is earlier than what is built on the link
    part.features.splice(part.features.indexOf(f), 1);
    const at = part.features.indexOf(after) + 1;
    part.features.splice(at, 0, f);
  }
  return f;
}

/** Link the picked sketches, planes, axes and points (keys of sketchesOf …). → the link, or null when none is picked. */
export function linkLayout(part, src, sketches, planes, picked, name = null, { axes = [], points = [] } = {}) {
  const at = src.place ? PL.lastOf(src.place) : null;   // MW.1810: a place with no point or plane is written now
  const moved = (k, list) => (at ? list.map((x) => PL.moveItem(k, x, at)) : list);
  const lists = { p: moved('p', planes), a: moved('a', axes), t: moved('t', points), s: moved('s', sketches) };
  const take = Object.fromEntries(Object.entries(lists).map(([k, list]) => [k, list.filter((x) => !x.why && picked[k]?.has(x.key))]));
  if (!Object.values(take).some((l) => l.length)) return null;
  const id = 'k' + takeNumber(part);
  const skip = Object.entries(lists).flatMap(([k, list]) => list.filter((x) => !picked[k]?.has(x.key)).map((x) => k + ':' + x.key));
  const picks = ['s', 'p', 'a', 't'].flatMap((k) => take[k].map((x) => k + ':' + x.key));
  const place = at ? { ...src.place, last: at } : null;
  const link = { id, name: (name || baseName(src.file)).slice(0, 120), partLink: srcOf({ ...src, place }, picks, skip), map: { s: {}, p: {} } };
  const put = (k, x, props) => { (link.map[k] ||= {})[x.id] = addMember(part, id, TYPE_OF[k], x.name, props).id; };
  for (const x of take.p) put('p', x, planeProps(x));
  for (const x of take.a) put('a', x, axisProps(x));
  for (const x of take.t) put('t', x, pointProps(x));
  const blocks = {}, done = new Set();
  for (const x of take.s) put('s', x, { ...sketchProps(x, link.map, bring(part, x, blocks, done), at && part), ...(x.color ? { color: x.color } : {}) });
  if (at) keepOn(link.map, take.s, link.map.s);
  if (Object.keys(blocks).length) link.map.b = blocks;
  (part.layoutLinks ||= []).push(link);
  return link;
}

/** What an Update or a Relink would do to one link. Changes nothing. `pick` (Relink) = { s: Set, p: Set } of keys to take. */
export function planLayout(part, linkId, sketches, planes, { pick = null, axes = [], points = [] } = {}) {
  const link = part.layoutLinks?.find((l) => l.id === linkId);
  if (!link) return null;
  const skip = new Set(link.partLink.skip), had = new Set(link.partLink.picks);
  const out = { linkId, sketches: [], planes: [], axes: [], points: [], replaced: [], added: [], gone: [], refused: [], skip: [] };
  for (const [kind, letter, list] of [['planes', 'p', planes], ['axes', 'a', axes], ['points', 't', points], ['sketches', 's', sketches]]) {
    const here = new Map(layoutMembers(part, linkId).filter((f) => !f.linkGone && f.type === TYPE_OF[letter]).map((f) => [f.id, f]));
    const map = link.map[letter] || {};
    for (const x of list) {
      const full = letter + ':' + x.key;
      if (pick ? !pick[letter]?.has(x.key) : skip.has(full)) { out.skip.push(full); continue; }
      // the same id in the other file, else (a Relink to another file) the same name
      let local = map[x.id];
      // an axis or point made again under its old name (another id there) is the same one here
      const taken = letter === 'a' || letter === 't' ? list.map((y) => map[y.id]) : Object.values(map);
      if (!here.has(local)) local = [...here.values()].find((f) => f.name === x.name && !taken.includes(f.id))?.id;
      if (x.why) { out.refused.push(x.name); if (here.has(local)) here.delete(local); continue; }   // kept as it was
      const f = here.get(local);
      // an axis or point that is new in the other file is not added by Update: it is offered in the pick list (Relink)
      if (!f && !pick && (letter === 'a' || letter === 't')) continue;
      if (f) { here.delete(local); out.replaced.push(x.name); } else out.added.push(x.name);
      out[kind].push({ x, local: f ? f.id : null });
    }
    for (const f of here.values()) out.gone.push({ id: f.id, name: f.name, type: f.type });
  }
  out.picks = [...out.planes.map(({ x }) => 'p:' + x.key), ...out.axes.map(({ x }) => 'a:' + x.key), ...out.points.map(({ x }) => 't:' + x.key), ...out.sketches.map(({ x }) => 's:' + x.key), ...[...had].filter((k) => out.refused.includes(k.slice(2)))];
  return out;
}

/** Do it (one undo step is the caller's). A survivor keeps its local id and every curve its own. */
export function applyLayout(part, linkId, plan, src) {
  const link = part.layoutLinks?.find((l) => l.id === linkId);
  if (!link) return false;
  const map = { s: {}, p: {} };
  const blocks = { ...(link.map.b || {}) }, done = new Set(), had = Object.values(link.map.b || {});
  const before = layoutMembers(part, linkId);
  let last = before[before.length - 1] || null;
  const at = link.partLink.place ? PL.lastOf(link.partLink.place) : null;   // MW.1810: what comes in goes to the link's place
  const moved = (k, list) => (at ? list.map(({ x, local }) => ({ x: PL.moveItem(k, x, at), local })) : list);
  const put = (kind, x, local, type, props) => {
    let f = local && part.features.find((g) => g.id === local);
    if (f) { f.name = freeName(part, x.name, f); Object.assign(f, props); } else { f = addMember(part, linkId, type, x.name, props, last); last = f; }
    (map[kind] ||= {})[x.id] = f.id;
    return f;
  };
  for (const { x, local } of moved('p', plan.planes)) put('p', x, local, 'plane', planeProps(x));
  for (const { x, local } of moved('a', plan.axes || [])) put('a', x, local, 'axis', axisProps(x));
  for (const { x, local } of moved('t', plan.points || [])) put('t', x, local, 'point', pointProps(x));
  for (const { x, local } of moved('s', plan.sketches)) { const f = put('s', x, local, 'sketch', sketchProps(x, map, bring(part, x, blocks, done), at && part)); if (at && x.plane && map.p[x.plane]) (map.on ||= {})[f.id] = map.p[x.plane]; if (x.color) f.color = x.color; else delete f.color; }
  // gone: one that a later step stands on stays (a sketch without its curves, so the step says what it misses); one nothing uses goes
  for (const g of [...plan.gone].sort((a, b) => (a.type === 'sketch' ? 0 : 1) - (b.type === 'sketch' ? 0 : 1))) {
    const f = part.features.find((h) => h.id === g.id);
    if (!f) continue;
    if (part.features.some((h) => buildDeps(h).includes(f.id))) {
      f.linkGone = true;
      if (f.type === 'sketch') { f.sketch = { ...f.sketch, entities: [], constraints: [] }; delete f.sketch.texts; delete f.sketch.patterns; delete f.sketch.blocks; delete f.sketch.blockDefs; }
    } else part.features.splice(part.features.indexOf(f), 1);
  }
  // blocks still used by a sketch of this link stay its own; the others go unless something else uses them
  const inUse = new Set(layoutMembers(part, linkId).flatMap((f) => f.sketch?.blocks || []).map((i) => i.block));
  const keep = Object.fromEntries(Object.entries(blocks).filter(([, id]) => inUse.has(id)));
  if (Object.keys(keep).length) map.b = keep;
  link.map = map;
  dropBlocks(part, had);
  link.partLink = srcOf({ ...src, place: link.partLink.place, set: link.partLink.set }, plan.picks, plan.skip);
  if (part.rollback !== null && part.rollback >= part.features.length) part.rollback = null;
  return true;
}

/** Break link: the steps stay, ordinary ones of this part; so do the blocks their sketches use. */
export function breakLayout(part, linkId) {
  const link = part.layoutLinks?.find((l) => l.id === linkId);
  if (!link) return false;
  for (const f of layoutMembers(part, linkId)) { delete f.linked; delete f.linkGone; }
  dropLink(part, linkId);
  dropBlocks(part, Object.values(link.map.b || {}));
  return true;
}
function dropLink(part, linkId) {
  part.layoutLinks = part.layoutLinks.filter((l) => l.id !== linkId);
  if (!part.layoutLinks.length) delete part.layoutLinks;
}

/** The steps outside the link that stand on it (what deleting it takes along). */
export function layoutUsers(part, linkId) {
  const gone = new Set(layoutMembers(part, linkId).map((f) => f.id));
  for (let grew = true; grew;) {
    grew = false;
    for (const f of part.features) if (!gone.has(f.id) && buildDeps(f).some((d) => gone.has(d))) { gone.add(f.id); grew = true; }
  }
  return part.features.filter((f) => gone.has(f.id) && f.linked !== linkId);
}
export function deleteLayout(part, linkId) {
  const ids = layoutMembers(part, linkId).map((f) => f.id);
  const blocks = Object.values(part.layoutLinks?.find((l) => l.id === linkId)?.map.b || {});
  dropLink(part, linkId);
  deleteFeatures(part, ids, false);
  dropBlocks(part, blocks);
}

const own = (f) => { const { hidden, nopick, suppressed, color, codeNote, ...rest } = f; return JSON.stringify(rest, (k, v) => (typeof v === 'number' ? Math.round(v * 1e7) / 1e7 : v)); };
/** What a change did to linked members: the first member changed or deleted while its link stayed, or null. Showing, hiding,
 *  turning off and a color of the person's own are theirs to set. */
export function brokenReadOnly(before, after) {
  const now = new Map(after.features.map((f) => [f.id, f]));
  for (const f of before) {
    if (!after.layoutLinks?.some((l) => l.id === f.linked)) continue;
    const g = now.get(f.id);
    if (!g || own(g) !== f.was) return f;
  }
  return null;
}
export const snapshotLinked = (part) => part.features.filter((f) => f.linked && !f.linkGone).map((f) => ({ id: f.id, name: f.name, linked: f.linked, was: own(f) }));
