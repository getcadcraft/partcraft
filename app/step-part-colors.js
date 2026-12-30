/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: STEP file content. */
/**
 * step-part-colors.js — MW.1517: the colors a single part's STEP file is written with (DOM-free), for every writer of that file.
 *
 * A triangle's color is the one given in PartCraft (face color, history step color), else the one read from the file the part came
 * from (mesh.triStyle → mesh.styles). A solid's color is the one the read file gave its body. The colors of kept cut pieces
 * (bodies.js paintRemoved) are how the screen marks them, not the part's: they are never written.
 *
 * A face of the part that carries two colors is handed to the writer as two faces, so it is written as two colored faces.
 *
 *   colorPlan(part, regen) → null (nothing to write) | { fromFile, regen, groups, orig, names(list), unsplit(out), place(text), apply(text, ids) }
 */
import { triangleColors } from './face-colors.js';
import { keepsRemoved } from './bodies.js';
import { nameByPlace, styleItems } from './step-face-names.js';

const HEX = /^#[0-9a-f]{6}$/i;
const hexOf = (c) => (HEX.test(c || '') ? c.toLowerCase() : '');

export function colorPlan(part, regen) {
  const mesh = regen?.mesh;
  if (!part || !mesh?.indices?.length || !mesh.triFace) return null;
  const faces = regen.faces || [], n = mesh.indices.length / 3;
  const own = triangleColors(part.faceColors, faces, mesh, part.featureColors);
  const cuts = new Set((part.features || []).filter(keepsRemoved).map((f) => f.id));
  const imports = new Map((part.features || []).filter((f) => f.type === 'import').map((f) => [f.id, f]));
  const styles = (mesh.triStyle && mesh.styles ? mesh.styles : []).map((s) => (cuts.has(s.feature) ? null : { c: hexOf(s.colour), b: hexOf(imports.get(s.feature)?.solids?.[s.body]?.colour) }));
  const triFace = Int32Array.from(mesh.triFace), split = faces.slice(), orig = faces.map((f, i) => i), groups = faces.map(() => ''), at = new Map(), used = new Uint8Array(faces.length);
  let any = false, fromFile = false;
  for (let t = 0; t < n; t++) {
    const s = styles.length ? styles[mesh.triStyle[t]] : null, f = triFace[t];
    if (s && (s.c || s.b)) fromFile = true;
    const c = hexOf(own?.[t]) || s?.c || '', b = s?.b || '';
    if (c || b) any = true;
    if (f < 0 || f >= faces.length) continue;
    const key = c || b ? 'CC' + c + ':' + b : '', id = f + '|' + key;
    let k = at.get(id);
    if (k === undefined) {
      if (!used[f]) { used[f] = 1; k = f; groups[f] = key; } else { k = split.length; split.push(faces[f]); orig.push(f); groups.push(key); }
      at.set(id, k);
    }
    triFace[t] = k;
  }
  if (!any) return null;
  const plan = {
    fromFile,
    regen: { ...regen, faces: split, mesh: { ...mesh, triFace } },
    groups,
    orig,
    /** A list per face of the part (the face names), as a list per face handed to the writer. */
    names: (list) => (list ? orig.map((i) => list[i] || '') : null),
    /** The writer's faceIds / edgeIds, by the part's own faces again. */
    unsplit({ faceIds, edgeIds }) {
      if (split.length === faces.length) return { faceIds, edgeIds };
      const join = (map, keyOf) => { const out = new Map(); for (const [k, l] of map || []) { const key = keyOf(k), had = out.get(key); if (had) { for (const x of l) if (!had.includes(x)) had.push(x); } else out.set(key, [...l]); } return out; };
      return { faceIds: join(faceIds, (f) => orig[f]), edgeIds: join(edgeIds, (k) => k.split('|').map((x) => orig[+x]).sort((a, b) => a - b).join('|')) };
    },
    /** A file whose writer keeps no record of the faces (Exact Solids, the developer kernel): each is found by where it lies. */
    place(text) {
      const tagged = nameByPlace(text, plan.regen, groups).text;
      const ids = new Map();
      for (const m of tagged.matchAll(/#(\d+)\s*=\s*ADVANCED_FACE\(\s*'(CC[#0-9a-f:]*)'/g)) ids.set(+m[1], m[2]);
      return plan.apply(text, ids);
    },
    /** ids: Map written face record → its group. */
    apply: (text, ids) => colorStepText(text, ids, fromFile),
  };
  return plan;
}

const SOLID = /#(\d+)\s*=\s*(?:MANIFOLD_SOLID_BREP|BREP_WITH_VOIDS|FACETED_BREP)\(\s*'(?:[^']|'')*',\s*#(\d+)/g;

/** Styles on the written faces, and on a solid whose body had one color in the read file. → the STEP text */
function colorStepText(text, ids, solids) {
  const color = (key) => key.slice(2).split(':')[0], base = (key) => key.slice(2).split(':')[1] || '';
  const list = [];
  for (const [id, key] of ids) if (key && color(key)) list.push([id, color(key)]);
  const shells = new Map();
  for (const m of text.matchAll(/#(\d+)\s*=\s*CLOSED_SHELL\(\s*'(?:[^']|'')*',\s*\(([^)]*)\)/g)) shells.set(+m[1], m[2].split(',').map((x) => +x.trim().slice(1)));
  for (const m of solids ? text.matchAll(SOLID) : []) {   // only for a part with colors read from a file: else the file is as before
    const faces = shells.get(+m[2]) || [], bases = new Set(), count = new Map();
    let all = faces.length > 0;
    for (const f of faces) {
      const key = ids.get(f) || '', c = key ? color(key) : '';
      if (key && base(key)) bases.add(base(key));
      if (c) count.set(c, (count.get(c) || 0) + 1); else all = false;
    }
    // the body's color from the file; a file opened as one body kept it on its faces only, so there the color most faces have
    const hex = bases.size === 1 ? [...bases][0] : !bases.size && all ? [...count].sort((a, b) => b[1] - a[1])[0][0] : '';
    if (hex) list.push([+m[1], hex]);
  }
  return styleItems(text, list).text;
}
