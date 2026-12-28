/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-geo-key.js — 0.15 MW.881: has a part changed in a way that changes what is built? (An assembly keeps the solid it has when
 * only looks or names differ.) No DOM, no imports.
 *
 *   geoKey(part) → a key of everything in the part except the fields below
 *   markBuild(build, keys, exact)             what a build was made from and by which kernel
 *   sameSolid(build, part, exact) → true when `build` can stand for `part`
 *
 * Deny by default: a field not listed here, known or not, is part of the key. A field is listed only when the rebuild (kernel.js,
 * brep.js and what they call) does not read it and it changes no face, id or number of the result.
 */
export const LOOK_FIELDS = [
  'name',                                        // the part's name (read by exports, never by a rebuild)
  'version', 'formatVersion', 'seq',             // written by the file writer (a face color alone raises the version)
  'faceColors', 'featureColors', 'filaments', 'printObjects',                     // colors of faces and their filament numbers
  'notes', 'annotations', 'askPins', 'savedViews', 'homeView', 'selSets', 'folders', 'paramGroups', 'paramGroupPrefix',
  'printChoice', 'supportMarks', 'supportOnlyMarked', 'print3mfKept', 'printFindings', 'measureUnits', 'sizeUnits', 'ownUnit', 'sketchGrid', 'webPage', 'paramForm', 'simKept', 'combView', 'openReport', 'talk' /* 0.16 MW.1502: what was said, never the shape */, 'assistSteps', 'pointBlobs' /* 0.16 MW.1512 */,
];
/** Of a body (part.bodyInfo): its name and how it is shown. `ref` (moves a mass point) and `material` (its mass) are not looks. */
export const BODY_LOOK_FIELDS = ['name', 'hidden', 'opacity', 'nopick', 'wire', 'shapeLocked'];

const LOOK = new Set(LOOK_FIELDS), BODY_LOOK = new Set(BODY_LOOK_FIELDS);

/** JSON with every object's keys in order. */
const stable = (v) => (Array.isArray(v) || ArrayBuffer.isView(v) ? '[' + Array.from(v, stable).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'
  : JSON.stringify(v) ?? 'null');

/** Two 32-bit hashes and the length (a part can hold an imported file of many MB, so no 64-bit big integers per character). */
function hash(s) {
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995); b ^= b >>> 13; }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0') + ':' + s.length;
}

export function geoKey(part) {
  const out = {};
  for (const k of Object.keys(part)) if (!LOOK.has(k) && k !== 'bodyInfo') out[k] = part[k];
  const bodies = {};
  for (const [id, e] of Object.entries(part.bodyInfo || {})) {
    const kept = Object.fromEntries(Object.entries(e || {}).filter(([k]) => !BODY_LOOK.has(k)));
    if (Object.keys(kept).length) bodies[id] = kept;
  }
  if (Object.keys(bodies).length) out.bodyInfo = bodies;
  return hash(stable(out));
}

export function markBuild(build, keys, exact) {
  if (build) build.geo = { exact: !!exact, keys: [...new Set(keys)] };
  return build;
}

/** A build with no solid or with a failed step is not kept: the new version is built again, as before. */
export function sameSolid(build, part, exact) {
  if (!build?.geo || !build.mesh || build.geo.exact !== !!exact) return false;
  if (build.results && [...build.results.values()].some((r) => r.status === 'error')) return false;
  return build.geo.keys.includes(geoKey(part));
}
