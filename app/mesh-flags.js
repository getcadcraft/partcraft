/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: words of the command line, which speaks English. */
/**
 * mesh-flags.js — 0.16 MW.1714: the --unit, --up and --facets choices of a mesh output on the command line (tools/cli, tools/partcraft-cli).
 * DOM-free.
 *
 *   meshFlags({ unit, up, facets }, ext) → { unit?, up?, tol? }     ext 'stl' | '3mf' | 'obj' | 'glb' | 'gltf'; a choice that does not fit
 *                                                                   the format throws an Error with `usage: true`
 *   facetShape(part, regen, tol, build) → { part, regen }           the part rebuilt at the chord tolerance (export-chord.js)
 */
import { chordShape, FACET_GRADES } from './export-chord.js';

export const MESH_EXTS = ['stl', '3mf', 'obj', 'glb', 'gltf'];
const bad = (text) => Object.assign(new Error(text), { usage: true });

export function meshFlags({ unit, up, facets } = {}, ext) {
  const out = {};
  if (unit === undefined && up === undefined && facets === undefined) return out;
  if (!MESH_EXTS.includes(ext)) throw bad('--unit and --facets go with a .stl, .3mf, .obj, .glb or .gltf output.');
  if (unit !== undefined) {
    out.unit = String(unit).toLowerCase();
    if (!['mm', 'm', 'in'].includes(out.unit)) throw bad('--unit is mm, m or in.');
    if (out.unit === 'in' && /^gl/.test(ext)) throw bad('A .glb or .gltf file is written in meters (--unit=m) or millimeters (--unit=mm).');
  }
  if (up !== undefined) {
    out.up = String(up).toLowerCase();
    if (out.up !== 'y' && out.up !== 'z') throw bad('--up is y or z.');
    if (ext === '3mf' && out.up !== 'z') throw bad('A 3MF file is always Z up.');
    if (/^gl/.test(ext) && out.up !== 'y') throw bad('A .glb or .gltf file is always Y up.');
  }
  if (facets !== undefined) {
    const v = String(facets).toLowerCase(), n = Object.prototype.hasOwnProperty.call(FACET_GRADES, v) ? FACET_GRADES[v] : Number(v);
    if (!(n > 0) || !Number.isFinite(n)) throw bad('--facets is coarse, normal, fine or a chord tolerance in millimeters.');
    out.tol = n;
  }
  return out;
}

export async function facetShape(part, regen, tol, build) {
  if (!(tol > 0)) return { part, regen };
  const got = await chordShape(part, regen, tol, { build });
  return { part: got.part, regen: got.regen };
}
