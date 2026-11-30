/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sc-part.js — a .sc or .solidcraft design as PartCraft documents (0.12 ORS4.46; DOM-free, mesh kernel).
 *
 *   readScBytes(bytes) → the design (sc/read.js, with PartCraft's own zip reader)
 *   buildAll(design, { run, onBody, quality }) → Promise<[result per body]> (sc/build.js); run(bytes, matrix, quality) does one
 *   partFromBody(body, result, file) → a part with one body from a mesh, or null (not closed)
 *   planAssembly(design, results, name, file) → { asm, left: [{ name, why }] }   every body its own part, with its name and color
 *   planOnePart(design, results, name, file) → { part, left }                     the shown bodies added into one part
 *   importBodies(design) → Promise<[{ name, from, positions, indices }]>          the files imported into a design with no saved solids
 *   summary(design, results) → numbers and lines for the report
 *
 * What PartCraft gets is triangles from the file's exact faces (closed bodies, faceted, not exact) with the true round
 * faces kept beside them; the exact data goes out as exact STEP (sc/step.js).
 */
import * as P from './part.js';
import * as A from './assembly.js';
import * as MI from './meshimport.js';
import { openDesign, decodeMeshBlob, watertight } from './sc/read.js';
import { buildBody } from './sc/build.js';

export const MAX_ASM_BODIES = 2000;

const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((x) => x.toString(16).padStart(2, '0')).join('');
export const readScBytes = (bytes) => openDesign(bytes, { unzip: MI.readZip, sha256: globalThis.crypto?.subtle ? hex : null });

export const oneAtATime = (bytes, matrix, quality) => Promise.resolve(buildBody(bytes, { matrix, quality }));

/** Every body, the largest first (the big shapes show early and the workers stay busy); onBody(index, result, done). */
export async function buildAll(design, { run = oneAtATime, lanes = 1, onBody = null, quality = 1 } = {}) {
  const order = design.bodies.map((_, i) => i).sort((a, b) => design.bodies[b].bytes.length - design.bodies[a].bytes.length);
  const results = new Array(design.bodies.length);
  let next = 0, done = 0;
  const lane = async () => {
    while (next < order.length) {
      const i = order[next++], b = design.bodies[i];
      results[i] = await run(b.bytes, b.matrix, quality);
      done++;
      if (onBody) await onBody(i, results[i], done);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, lanes) }, lane));
  return results;
}

const clean = (s, max) => String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);

export function partFromBody(name, r, file, round = true) {
  if (!r || r.error || !r.closed || r.indices.length / 3 > MI.MAX_TRIS) return null;
  const part = P.newPart(clean(name, 120) || 'Body');   // i18n-ignore: a default name saved in the file (data)
  const f = P.addFeature(part, 'import', { file: clean(file, 200), mesh: MI.encodeMesh({ positions: r.positions, indices: r.indices, round: round ? r.round : null }), units: 'mm', up: 'z', op: 'add' });
  f.name = clean(name, 60) || f.name;
  return part;
}

export const colorOf = (c) => (c ? '#' + c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('') : null);
/** A body's color: what the design says, else what the stored body carries. */
export const bodyColor = (body, r) => colorOf(body.color || (r && r.color ? r.color.map((x) => x * 255) : null));

/** Why a decoded body cannot become a PartCraft body, or null. */
const refusal = (r) => (!r || r.error ? { key: r?.error?.code || 'ccsc.err.body', vars: r?.error?.vars }
  : !r.closed ? { key: r.failed.length ? 'ccsc.why.faces' : 'ccsc.why.open', vars: { n: r.failed.length || r.open + r.over } }
    : r.indices.length / 3 > MI.MAX_TRIS ? { key: 'ccsc.why.too_many', vars: { n: r.indices.length / 3 } } : null);

export function planAssembly(design, results, name, file) {
  const asm = A.newAssembly(clean(name, 100) || 'Design');   // i18n-ignore: a default name saved in the file (data)
  const left = [];
  design.bodies.forEach((body, i) => {
    const why = refusal(results[i]);
    if (why || asm.instances.length >= MAX_ASM_BODIES) { left.push({ name: body.name, why: why || { key: 'ccsc.why.too_many_bodies', vars: { n: MAX_ASM_BODIES } } }); return; }
    const part = partFromBody(body.name, results[i], file);
    const pid = 'p' + asm.seq++;
    asm.parts[pid] = { name: part.name, part: JSON.parse(P.toJSON(part)) };
    const inst = A.insertPart(asm, part, { pid });
    inst.name = clean(body.name, 80) || inst.name;
    const color = bodyColor(body, results[i]);
    if (color) inst.color = color;
    if (body.hidden) inst.hidden = true;
  });
  return { asm, left };
}

export function planOnePart(design, results, name, file) {
  const part = P.newPart(clean(name, 120) || 'Design');   // i18n-ignore: a default name saved in the file (data)
  const left = [];
  design.bodies.forEach((body, i) => {
    const why = body.hidden ? { key: 'ccsc.why.hidden' } : refusal(results[i]);
    if (why) { left.push({ name: body.name, why }); return; }
    const r = results[i];
    const f = P.addFeature(part, 'import', { file: clean(file, 200), mesh: MI.encodeMesh({ positions: r.positions, indices: r.indices, round: r.round }), units: 'mm', up: 'z', op: 'add' });
    f.name = clean(body.name, 60) || f.name;
  });
  return { part, left };
}

/** The imported files of a design that has no saved solids, as meshes: what went in, not the finished design. */
export async function importBodies(design, { readStep = null } = {}) {
  const out = [], left = [];
  for (const im of design.imports) {
    try {
      if (im.kind === 'mesh') { const m = decodeMeshBlob(im.bytes); out.push({ name: im.name, from: im.feature, positions: m.positions, indices: m.indices }); }
      else if (im.kind === 'inline-mesh') {
        const positions = Float64Array.from(im.mesh.positions.flat(), Number), indices = Uint32Array.from(im.mesh.triangles.flat(), Number);
        if (positions.some((x) => !Number.isFinite(x)) || indices.some((k) => k >= positions.length / 3) || indices.length % 3) throw new Error('mesh');
        out.push({ name: im.name, from: im.feature, positions, indices });
      } else {
        const read = readStep || (await import('./step/read.js')).readStep;
        const bytes = im.bytes || new TextEncoder().encode(im.text);
        const m = MI.meshFromStep(read(bytes));
        out.push({ name: im.name, from: im.feature, positions: m.positions, indices: m.indices });
      }
    } catch (e) { left.push({ name: im.name, why: { key: 'ccsc.why.import_unread' } }); }
  }
  // each one repaired and checked closed, as File > Open does with a mesh
  const bodies = [];
  for (const m of out) {
    try {
      const fixed = MI.repairMesh({ positions: m.positions, indices: m.indices });
      const closed = watertight(fixed.indices, fixed.positions.length / 3).closed;
      bodies.push({ name: m.name, from: m.from, positions: fixed.positions, indices: fixed.indices, closed });
    } catch { left.push({ name: m.name, why: { key: 'ccsc.why.import_unread' } }); }
  }
  return { bodies, left };
}

export function summary(design, results) {
  const s = { inFile: design.bodies.length, decoded: 0, closed: 0, faces: 0, facesFailed: 0, triangles: 0, hidden: 0, colored: 0, faceColors: 0, volume: 0, chordMin: Infinity, chordMax: 0, angle: 0, gap: 0, over: 0, capped: 0, bad: [], surfaces: {}, curves: {} };
  design.bodies.forEach((b, i) => {
    const r = results[i];
    if (b.hidden) s.hidden++;
    if (bodyColor(b, r)) s.colored++;
    s.faceColors += (b.faceColors?.length || 0) + (r?.paint?.faces.length || 0);
    if (!r || r.error) { s.bad.push({ name: b.name, why: { key: r?.error?.code || 'ccsc.err.body', vars: r?.error?.vars } }); return; }
    s.faces += r.faces; s.facesFailed += r.failed.length; s.triangles += r.indices.length / 3;
    if (!r.failed.length) s.decoded++;
    else s.bad.push({ name: b.name, why: { key: 'ccsc.why.faces_named', vars: { n: r.failed.length, faces: r.failed.slice(0, 6).map((f) => `${f.face + 1} (${f.surface}: ${f.code})`).join(', ') } } });
    if (r.closed) { s.closed++; s.volume += r.volume; } else if (!r.failed.length && r.form === 'brep') s.bad.push({ name: b.name, why: { key: 'ccsc.why.open', vars: { n: r.open + r.over } } });
    if (r.chord) { s.chordMin = Math.min(s.chordMin, r.chord); s.chordMax = Math.max(s.chordMax, r.chord); s.angle = r.angle * 180 / Math.PI; }
    s.gap = Math.max(s.gap, r.gap.edgeOnFace); s.over += r.gap.over; s.capped += r.gap.capped || 0;
    for (const [k, n] of Object.entries(r.surfaces)) s.surfaces[k] = (s.surfaces[k] || 0) + n;
    for (const [k, n] of Object.entries(r.curves)) s.curves[k] = (s.curves[k] || 0) + n;
  });
  if (!Number.isFinite(s.chordMin)) s.chordMin = 0;
  return s;
}
