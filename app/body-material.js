/* SPDX-License-Identifier: Apache-2.0 */
/**
 * body-material.js — a body with a material of its own (0.15 MW.798; DOM-free).
 *
 * part.bodyInfo[<body id>].material = { name, density g/cm³, card? } (bom.js readMaterial). A body without one has the part's
 * material. A body that was joined into another has no material of its own any more: the joined body goes by the body that was
 * there first. A copy of a body, or a piece it was split into, has the material of the body it came from until it gets one.
 *
 *   ownMaterial(part, id)              the material kept for this body id (or the one it came from), or null
 *   bodyRows(part, regen)              the bodies as built: [{ id, volume, separate, own, material, mesh() }] (reference bodies out)
 *   materialOfBody(part, regen, id)    the material a body is weighed with (its own, else the part's), or null
 *   weighPart(part, regen, other?)     → { grams | null, volume mm³, density g/cm³ | null, own: how many bodies have their own,
 *                                        missing: how many have none at all, bodies: [{ id, volume, material, grams }] }
 *                                        `other` = the material of a body with none of its own (default: the part's)
 * 64-bit maths throughout. With no body material anywhere the answer is volume × density, as it always was.
 */
import { exportBodies, bodyMesh, bodyFeatures } from './bodies.js';
import { listBodies, makerOf } from './body-shells.js';

/** The id a copy or a piece came from: "f3@f5#1" → "f3". */
const source = (id) => String(id).replace(/(@f\d+#\d+)+$/, '');

export function ownMaterial(part, id) {
  const info = part?.bodyInfo;
  if (!info || !id) return null;
  return info[id]?.material || info[source(id)]?.material || null;
}
export const hasBodyMaterials = (part) => Object.values(part?.bodyInfo || {}).some((e) => !!e.material);

/** A part of the mesh: the triangles `tris`, corners shared as they are. */
const subMesh = (m, tris) => {
  const indices = new Uint32Array(tris.length * 3);
  tris.forEach((t, i) => { for (let k = 0; k < 3; k++) indices[i * 3 + k] = m.indices[t * 3 + k]; });
  return { positions: m.positions, indices };
};

/**
 * The bodies of the built part. With a face-to-body table (the exact build) they are its bodies. The mesh kernel keeps one solid:
 * its separate shells are the bodies, and a shell that holds faces of an earlier step than the body's own was joined into that
 * one. `separate` false = no material of its own applies.
 */
export function bodyRows(part, regen) {
  const m = regen?.mesh;
  if (!m?.indices?.length) return [];
  const skip = new Set(regen.faceBody ? exportBodies(part, regen, { hidden: false }).skip : []);
  const exact = !!(regen.faceBody && regen.bodies?.length);
  const rows = exact
    ? regen.bodies.map((b) => ({ id: b.id, volume: b.volume, separate: true, mesh: () => bodyMesh(regen, b.id) }))
    : listBodies(part, regen).map((b) => {
      const maker = makerOf(part, m, b.tris);
      // a piece a cut took off a one-solid import ("f3:2") is still that body's material
      const f = part.features.find((x) => x.id === bodyFeatures(b.id)[0]);
      const separate = !maker || bodyFeatures(b.id)[0] === maker.id;
      const lone = separate && f?.type === 'import' && (f.solids?.length || 0) <= 1;
      return { id: lone ? f.id : b.id, shell: b.id, volume: b.volume, separate, mesh: () => subMesh(m, b.tris) };
    });
  return rows.filter((r) => !skip.has(r.id)).map((r) => {
    const own = r.separate ? ownMaterial(part, r.id) : null;
    return { ...r, own: !!own, material: own || part.material || null };
  });
}

export function materialOfBody(part, regen, id) {
  if (!hasBodyMaterials(part)) return part.material || null;
  const rows = bodyRows(part, regen);
  const row = rows.find((r) => (r.shell || r.id) === id) || rows.find((r) => r.id === id);
  return row ? row.material : part.material || null;
}

const good = (material) => (material && Number.isFinite(material.density) && material.density > 0 ? material.density : null);

export function weighPart(part, regen, other = part?.material || null) {
  const st = regen?.stats;
  const none = { grams: null, volume: st?.volume ?? null, density: null, own: 0, missing: 0, bodies: [] };
  if (!st || !regen.mesh) return none;
  const rows = hasBodyMaterials(part) ? bodyRows(part, regen) : [];
  const own = rows.filter((r) => r.own).length;
  if (!own) {   // one material (or none) for everything: the volume as built, reference bodies left out
    const kept = regen.faceBody ? exportBodies(part, regen, { hidden: false }) : null;
    const volume = kept?.reference ? kept.volume : st.volume, density = good(other);
    const grams = density !== null && volume > 0 ? volume * density / 1000 : null;
    return { grams, volume, density: grams === null ? null : density, own: 0, missing: density === null ? 1 : 0, bodies: [] };
  }
  const bodies = rows.map((r) => {
    const material = r.own ? r.material : other, density = good(material);
    return { id: r.id, volume: r.volume, material, grams: density === null ? null : r.volume * density / 1000 };
  });
  const volume = bodies.reduce((s, b) => s + b.volume, 0), missing = bodies.filter((b) => b.grams === null).length;
  const grams = missing || !(volume > 0) ? null : bodies.reduce((s, b) => s + b.grams, 0);
  return { grams, volume, density: grams === null ? null : grams * 1000 / volume, own, missing, bodies };
}

/** The material an export's weight is worked out with: { name, density } giving the whole built volume the mass of its bodies,
 *  the part's own material when no body has one, or null when the mass is not known. */
export function weightMaterial(part, regen) {
  const w = hasBodyMaterials(part) ? weighPart(part, regen) : null;
  if (!w?.own) return part.material || null;
  return w.grams === null || !(regen.stats.volume > 0) ? null : { name: part.material?.name || '', density: w.grams * 1000 / regen.stats.volume };
}
