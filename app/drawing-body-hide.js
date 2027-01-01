/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-body-hide.js (0.16 MW.1580): what sits on a body that its view leaves out. DOM-free.
 * A dimension, center mark, ordinate series, symbol, leader or balloon on such a body is not drawn and not lost: it is kept as
 * it is and drawn again when the body is shown. An anchor belongs to a body by the named faces it holds to (regen.faces,
 * regen.faceBody); it counts as hidden when every face it can be traced by is of a hidden body.
 */
import { viewHide } from './drawing-model.js';

const tables = new WeakMap();
/** Face name → body id of one build. */
function bodyOfName(regen) {
  if (!regen?.faces || !regen.faceBody) return null;
  let m = tables.get(regen.faces);
  if (!m) { m = new Map(); regen.faces.forEach((f, i) => { if (f?.name && regen.faceBody[i]) m.set(f.name, regen.faceBody[i]); }); tables.set(regen.faces, m); }
  return m;
}
const namesOf = (a) => (!a ? [] : [...(a.faces || []), ...(a.face ? [a.face] : []), ...(a.holes || []).flatMap(namesOf)]);
const allIn = (ids, hide) => ids.length > 0 && ids.every((id) => hide.has(id));

/** → { view(id), ref(viewId, anchor), dim(dimension), item(item) }; each but view() answers "is it on a hidden body". */
export function bodyHideTest(drawing, model) {
  const regen = model?.regen, map = bodyOfName(regen), seen = new Map();
  const view = (id) => { let h = seen.get(id); if (!h) seen.set(id, h = viewHide(drawing, id)); return h; };
  const names = (list, hide) => !!map && allIn(list.map((n) => map.get(n)).filter(Boolean), hide);
  const ref = (viewId, a) => view(viewId).size > 0 && (model?.instOf ? view(viewId).has(model.instOf(a)) : names(namesOf(a), view(viewId)));   // MW.1433: on an assembly a view leaves out placed parts
  /** A model dimension: the faces its feature (or the features that use its sketch) made. */
  const source = (viewId, src) => {
    const hide = view(viewId);
    if (!hide.size || !map || !src?.f) return false;
    const makers = [src.f, ...(model.part?.features || []).filter((f) => f.sketch === src.f).map((f) => f.id)];
    return names([...map.keys()].filter((n) => makers.some((id) => n.startsWith(id + '.'))), hide);
  };
  return {
    view,
    ref,
    dim: (m) => (m.refs || []).some((a) => ref(m.view, a)) || (m.dir?.ref ? ref(m.view, m.dir.ref) : false) || (m.type === 'model' && source(m.view, m.src)),
    item: (q) => {
      if (!q.view || !view(q.view).size) return false;
      if (q.kind === 'balloon') return view(q.view).has(q.body !== undefined ? q.body : q.inst);
      return ref(q.view, q.ref);
    },
  };
}
