/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * part-place-tool.js — 0.16 MW.1810: an assistant reads where the linked bodies, sketches and planes of a part sit and moves
 * them. The window (agents.js) runs this; the rules are part-place.js, the same code Edit place uses. A link is made by the
 * person (they pick the file): the tools work on the links the part has.
 *
 *   placeToolDefs(app) → tool definitions; app = PartCraft's installAgents argument (part, regen, built, commit, mode, linkOp)
 *   faceRefOf(regen, index) → the plane reference of a flat face, or null
 */
import * as K from './kernel.js';
import { refForName } from './brep.js';
import * as PL from './part-place.js';
import * as V from './vec.js';

/** The reference a step stores for face `index` of the built part (the one that follows a rebuild), or null. */
export function faceRefOf(regen, index) {
  const face = regen?.faces?.[index], m = regen?.mesh;
  if (!face || face.type !== 'plane') return null;
  if ((regen.exact || regen.named) && face.name) return refForName(face.name);   // as a click on an exact body names it
  if (!m?.triFace) return null;
  const k = m.triFace.indexOf(index);
  if (k < 0) return null;
  const c = [0, 1, 2].map((j) => { const v = m.indices[k * 3 + j] * 3; return [m.positions[v], m.positions[v + 1], m.positions[v + 2]]; });
  const n = V.norm(V.cross(V.sub(c[1], c[0]), V.sub(c[2], c[0])));
  const on = face.at && Math.abs(V.dot(V.sub(face.at, c[0]), n)) < 1e-3 ? face.at : c[0];
  const ref = K.faceRefAt(regen, String(face.name).split('.')[0], n, on);
  return ref.kind === 'face' ? ref : null;
}

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const three = { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 };
const LOST = 'The point or plane this link was put on cannot be found, so it stays where it was.';

export function placeToolDefs(app) {
  const rows = () => {
    const part = app.part(), lost = new Set([...(app.regen()?.placed || [])].filter(([, g]) => g.lost).map(([id]) => id));
    return [...part.features.filter((f) => f.partLink), ...(part.layoutLinks || [])].map((x) => ({
      id: x.id, name: x.name, file: x.partLink.file, kind: part.layoutLinks?.includes(x) ? 'sketches and planes' : x.lref ? 'faces and curves' : 'bodies',
      placedWith: PL.setOf(part, x.id),
      place: x.partLink.place ? { move: x.partLink.place.move, turn: x.partLink.place.turn, ...(x.partLink.place.onto ? { onto: x.partLink.place.onto } : {}) } : null,
      ...(lost.has(x.id) ? { warning: LOST } : {}),
    }));
  };
  const ready = () => { if (app.mode() !== 'model') throw new Error('PartCraft is in ' + app.mode() + ' mode: open the part\'s model first.'); };

  /** The point reference of a reference point step id. */
  const pointRef = (part, id) => {
    const f = part.features.find((x) => x.id === id);
    if (f?.type !== 'point') throw new Error('"' + id + '" is not a reference point of this part.');
    return { kind: 'ref', feature: f.id };
  };
  /** A base plane name, a reference plane step id, or a face name. */
  const planeRef = (part, regen, text) => {
    if (['top', 'front', 'right'].includes(text)) return { kind: 'base', name: text };
    const f = part.features.find((x) => x.id === text);
    if (f?.type === 'plane') return { kind: 'ref', feature: f.id };
    const i = (regen?.faces || []).findIndex((x) => x.name === text);
    if (i < 0) throw new Error('"' + text + '" is not a base plane (top, front, right), a reference plane or a face name of this part.');
    if (regen.faces[i].type !== 'plane') throw new Error('That face is not flat. A linked part can only be put on a flat face or a plane.');
    const ref = faceRefOf(regen, i);
    if (!ref) throw new Error('A linked part cannot follow that face. Use a reference plane on it.');
    return ref;
  };

  return [
    { name: 'part_links', group: 'read', title: 'List linked bodies and where they sit', untrusted: true,
      description: 'The bodies, sketches and planes linked into the open part from other part files: id, name, file and place (move in mm, turn in degrees about X, then Y, then Z, and what it is put on).',
      inputSchema: obj({}),
      async run() { ready(); await app.built(); return { links: rows() }; } },
    { name: 'part_link_place', group: 'edit', title: 'Place a linked part', untrusted: false,
      description: 'Set where a link sits (the items linked together move together; one undo step). move and turn apply on top of point and plane; the other file\'s origin goes to the point and its Top (ground) plane onto the plane. Leave a field out to clear it; with only id the link goes back to where the other file has it.',
      inputSchema: obj({
        id: { type: 'string', maxLength: 40, description: 'As part_links names it.' }, move: three, turn: three,
        point: { type: 'string', maxLength: 40, description: 'Id of a reference point step earlier than the link.' },
        plane: { type: 'string', maxLength: 200, description: 'top, front or right; the id of a reference plane; or the name of a flat face. Earlier than the link.' },
        flip: { type: 'boolean', description: 'Turn it over on the plane (not a mirror).' },
      }, ['id']),
      async run(a) {
        ready();
        await app.built();
        const part = app.part();
        if (!PL.itemOf(part, a.id)) throw new Error('There is no link "' + String(a.id) + '". part_links lists them.');
        const ids = PL.setOf(part, a.id), at = PL.startOf(part, ids);
        const onto = a.point || a.plane ? { ...(a.point ? { point: pointRef(part, a.point) } : {}), ...(a.plane ? { plane: planeRef(part, app.regen(), a.plane) } : {}), ...(a.flip ? { flip: true } : {}) } : null;
        const place = { move: a.move || [0, 0, 0], turn: a.turn || [0, 0, 0], ...(onto ? { onto } : {}) };
        const later = PL.laterStep(part, place, at);
        if (later) throw new Error(later.name + ' comes after the link step, so the link cannot be put on it.');
        const label = 'Assistant: place linked part';
        app.linkOp?.(true);
        try { app.commit(label, () => PL.applyPlace(app.part(), ids, place)); } finally { app.linkOp?.(false); }
        await app.built();
        return { links: rows(), undo: label };
      } },
  ];
}
