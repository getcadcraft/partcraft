/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bodies-ui.js — the Design workspace's panels for the body tools of bodies.js (Combine, Move/Copy body, Scale body,
 * Path pattern, and the "copy bodies" option of linear / circular patterns). A UI module (text reaches the DOM only
 * through el()); partcraft.js hands in its state as `host` (getters) and calls:
 *   create(type)        props for a new feature from the selection (faces picked → their bodies), or null + a status
 *   panel(f, grid, out) the right-panel rows of a body tool
 *   extra(f, grid)      the "copy bodies" rows of a linear / circular pattern
 *   onPick(hit, ev)     a click in the view while one of its slots waits (true = taken)
 *   cancel()            Esc: drop a waiting slot
 *   bodiesBlock()       the part panel's list of bodies (ids in words, volumes, see-through / not pickable / triangles); with
 *                       no list, those three for the whole part
 *   step(dir), hideFocus(), endStep()   look at one body at a time (the focus is view state: host.focus / host.setFocus)
 * The bodies a feature can use are the ones there just before it (regen.results[…].bodies, from brep-bodies.js).
 */
import { sketchNoPick, setSketchNoPick } from './nopick.js';   // 0.14 MW.551
import * as P from './part.js';
import * as V from './vec.js';
import { edgeRef, faceRef, refForName } from './brep.js';
import { frameOf, unmove, FRAME_NUMBERS, BODY_LABELS, bodyLabel, autoBodyLabel, cleanBodyName, setBodyName, setBodiesHidden, isBodyHidden, BODY_NAME_MAX, setBodyDisplay, resetBodyDisplay, hasDisplay, bodiesListed, displayIds, stepIds, stepNext, WHOLE_PART, OPACITY_MIN, isReferenceBody, setBodyReference, referenceIds, mixedJoins, joinedWith, SPLIT_MAX_PIECES, SPLIT_JOIN_DEFAULTS } from './bodies.js';
import { referenceImports, importReferenceIds } from './refimport.js';   // 0.14 MW.248: imported reference bodies
import { t } from './i18n.js';
import { PANEL_DIRS, dirKey, newStep, stepFromFace, moved, cutRows, cutCsv } from './panels.js';   // 0.14 MW.427
import { exactWhy as ocWhy } from './exact-client.js';

export const BODY_TYPES = new Set(Object.keys(BODY_LABELS));
export const BODY_ICONS = { combine: 'union', movebody: 'arrows-move', scalebody: 'aspect-ratio', pathpattern: 'bezier', split: 'layout-split', removebody: 'eraser', envelope: 'bounding-box', cells: 'grid-1x2', web: 'diagram-2', panels: 'layers' };
export const BODY_MENU = ['combine', 'movebody', 'scalebody', 'pathpattern', 'split', 'removebody', 'envelope', 'cells', 'web', 'panels'];
const SOLID = new Set(['extrude', 'revolve', 'hole', 'lpattern', 'cpattern', 'pointpattern', 'mirror', 'import', 'sweep', 'pipe', 'loft', 'member', 'generated', 'addonfeature']);
const combineOptions = () => [['join', t('ui.bodies.combine.join')], ['cut', t('ui.bodies.combine.cut')], ['intersect', t('ui.bodies.combine.intersect')]];
const moveOptions = () => [['translate', t('ui.bodies.move.translate')], ['points', t('ui.bodies.move.points')], ['rotate', t('ui.bodies.move.rotate')], ['align', t('ui.bodies.move.align')], ['frames', t('ui.bodies.move.frames')], ['space', t('ui.bodies.move.space')]];
const frameKinds = () => [['corner', t('ui.bodies.frame.corner')], ['face', t('ui.bodies.frame.face')], ['points', t('ui.bodies.frame.points')]];
/** What the status line asks for next while a frame is picked: [how][clicks made]. */
const FRAME_STEPS = { corner: ['ui.bodies.frame.step.corner1', 'ui.bodies.frame.step.corner2'], face: ['ui.bodies.frame.step.face1', 'ui.bodies.frame.step.face2'], points: ['ui.bodies.frame.step.points1', 'ui.bodies.frame.step.points2', 'ui.bodies.frame.step.points3'] };
const TRIADS = 'movebody-frames';
/** The status line that asks for a click into a slot of kind `kind` (body, point, axis, plane, pathEdge). */
const SLOT_PROMPTS = { line: 'ui.bodies.arm.line', body: 'ui.bodies.arm.body', point: 'ui.bodies.arm.point', axis: 'ui.bodies.arm.axis', plane: 'ui.bodies.arm.plane', pathEdge: 'ui.bodies.arm.path_edge', size: 'ui.bodies.arm.size', fixedFace: 'ui.bodies.arm.fixed_face' };

export function installBodiesUI(host) {
  const { el } = host;
  /** The words when bodies cannot be built now: "not built yet" in a build with no exact kernel and no add-on, else the Exact Solids line. */
  const exactWhy = (what, otherwise) => (host.exactSolidsListed ? otherwise : ocWhy(what, otherwise));
  let slot = null;   // { id, key, kind } (a frame pick adds { how, picks })
  const hows = new Map();   // 0.14 MW.183: the last way chosen to pick each frame
  const set = (f, label, fn) => host.setFeature(f.id, label, fn);
  const nameOf = (id) => P.featureById(host.part, id)?.name || t('ui.bodies.deleted_feature');
  const word = (id) => bodyLabel(host.part, id);
  /** Body ids there just before feature f (or at the end when f is null). */
  function bodiesBefore(f) {
    const r = host.regen;
    if (!r?.results) return [];
    const feats = host.part.features;
    const end = f ? P.indexOf(host.part, f.id) : feats.length;
    for (let i = end - 1; i >= 0; i--) { const x = r.results.get(feats[i].id); if (x && x.status === 'ok' && Array.isArray(x.bodies)) return x.bodies; }
    return [];
  }
  const vol = (id) => host.regen?.bodies?.find((b) => b.id === id)?.volume;
  const isSlot = (f, key) => slot && slot.id === f.id && slot.key === key;
  function arm(f, key, kind) {
    if (isSlot(f, key)) { slot = null; host.status(''); host.renderProps(); return; }
    if (!host.bodiesOk && f.type !== 'deform') { host.status(exactWhy(t('kernel.what.pick'), t('ui.bodies.pick_needs_exact'))); return; }   // 0.15 MW.614: a Deform's curve picks edges on the mesh kernel too
    slot = { id: f.id, key, kind };
    host.status(t(SLOT_PROMPTS[kind], { name: f.name }), true);
    host.renderProps();
    host.focusStage();
  }
  const pickBtn = (f, key, kind, label = t('ui.bodies.pick')) => host.btn(isSlot(f, key) ? t('ui.bodies.picking_cancel') : label, () => arm(f, key, kind), isSlot(f, key) ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { bslot: key } });
  const row = (label, ...kids) => [el('span', { className: 'k' }, label), el('span', { className: 'v pc-slot' }, ...kids)];
  const sub = (text) => el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, text);

  // ---------------------------------------------------------------- words
  function pointWords(r) {
    if (!r) return t('ui.bodies.words.none');
    if (r.kind === 'fixed') return '(' + r.p.map((v) => V.fmt(v, 3)).join(', ') + ')';
    if (r.kind === 'ref') return nameOf(r.feature);
    if (r.kind === 'sketch') return r.entity === 'O' ? t('ui.bodies.words.origin_of', { sketch: nameOf(r.sketch) }) : t('ui.bodies.words.point_of', { point: r.entity, sketch: nameOf(r.sketch) });
    return t('ui.bodies.words.edge_end', { a: host.faceWords(r.edge.faces[0]), b: host.faceWords(r.edge.faces[1]) });
  }
  function planeWords(r) {
    if (!r) return t('ui.bodies.words.none');
    if (r.kind === 'base') return V.PLANE_NAMES[r.name];
    if (r.kind === 'ref') return nameOf(r.feature);
    if (r.kind === 'face') return host.faceWords(r.name || `${r.feature}.${r.face}${r.entity ? ':' + r.entity : ''}`);
    return t('ui.bodies.words.fixed_plane');
  }
  function axisWords(f) {
    if (f.edge) return t('ui.bodies.words.edge', { a: host.faceWords(f.edge.faces[0]), b: host.faceWords(f.edge.faces[1]) });
    if (f.face) return t('ui.bodies.words.axis_of', { name: host.faceWords(f.face.name) });
    const a = f.axis;
    if (!a) return t('ui.bodies.words.none');
    if (a.kind === 'world') return t('ui.bodies.words.world_axis', { axis: a.axis.toUpperCase() });
    if (a.kind === 'ref') return nameOf(a.feature);
    if (a.kind === 'axis') return t('ui.bodies.words.axis_of', { name: nameOf(a.feature) });
    return t('ui.bodies.words.picked_line');
  }

  function lineWords(r) {
    if (!r) return t('ui.bodies.words.none');
    if (r.kind === 'edge') return t('ui.bodies.words.edge', { a: host.faceWords(r.edge.faces[0]), b: host.faceWords(r.edge.faces[1]) });
    if (r.kind === 'round') return t('ui.bodies.words.axis_of', { name: host.faceWords(r.face.name) });
    return axisWords({ axis: r });
  }
  function sizeWords(r) {   // 0.14 MW.555
    if (!r) return t('ui.bodies.words.none');
    if (r.edge) return t('ui.bodies.match.w_edge', { a: host.faceWords(r.edge.faces[0]), b: host.faceWords(r.edge.faces[1]) });
    if (r.face) return t('ui.bodies.match.w_diam', { name: host.faceWords(r.face.name) });
    return t('ui.bodies.match.w_dist', { a: host.faceWords(r.faces[0].name), b: host.faceWords(r.faces[1].name) });
  }
  function frameWords(r) {
    if (!r) return t('ui.bodies.words.none');
    if (r.kind === 'corner') return t('ui.bodies.words.corner', { a: host.faceWords(r.x.faces[0]), b: host.faceWords(r.x.faces[1]) });
    if (r.kind === 'face') return t('ui.bodies.words.face_frame', { name: host.faceWords(r.face.name) });
    return t('ui.bodies.words.points_frame', { point: pointWords(r.origin) });
  }

  // ---------------------------------------------------------------- frames and moved bodies (0.14 MW.183)
  /** What the last build of a Move body did (matrices by body, frames, the equal gap), or null. */
  const moveOf = (f) => { const r = host.regen?.results.get(f.id); return r && r.status === 'ok' ? r.move || null : null; };
  const nearestTo = (list, at, of) => (at ? [...list].sort((a, b) => V.len(V.sub(of(a), at)) - V.len(V.sub(of(b), at))) : list)[0];
  /** The page's own answers to bodies.js frameOf, for the triads while the body has not moved. */
  const pageRefs = () => ({
    fail: (m) => { throw new Error(m); },
    edge: (r) => { const key = [...r.faces].sort().join('|'); const e = nearestTo((host.regen?.edges || []).filter((x) => [...(x.faces || [])].sort().join('|') === key), r.at, (x) => x.at || x.a); if (!e) throw new Error(t('ui.bodies.nope.edge')); return e; },
    face: (r) => { const fc = nearestTo((host.regen?.faces || []).filter((x) => x.name === r.name), r.at, (x) => x.at); if (!fc) throw new Error(t('ui.bodies.nope.face')); return fc; },
    point: (r) => {
      if (r.kind === 'fixed') return r.p;
      if (r.kind === 'ref') { const g = host.regen?.refGeom?.get(r.feature); if (g?.p) return g.p; }
      if (r.kind === 'vertex') { const e = pageRefs().edge(r.edge); return V.len(V.sub(e.a, r.p)) <= V.len(V.sub(e.b, r.p)) ? e.a : e.b; }
      throw new Error(t('ui.bodies.nope.point'));
    },
  });
  /** The frames of a frames move as triads: the one moved from (smaller) and the one moved onto. */
  function showFrames(f) {
    if (!host.view?.setTriads) return;
    const done = moveOf(f), list = [];
    for (const [k, key, scale] of [['from', 'fromFrame', 0.75], ['to', 'toFrame', 1]]) {
      let fr = done?.[k] || null;
      if (!fr && f[key]) { try { fr = frameOf(f[key], pageRefs()); } catch { fr = null; } }
      if (fr) list.push({ ...fr, scale });
    }
    host.view.setTriads(TRIADS, list);
  }
  /**
   * A click while a frame or a line is picked. The kernel works those out on the body BEFORE this step, so a click on a body this
   * step has moved is carried back; a click on a copy it makes is refused. → { face, edge, point, back } or { nope }.
   */
  function startGeometry(f, h, face, edge) {
    const regen = host.regen, done = moveOf(f);
    let id = null;
    if (face) id = regen.faceBody?.[h.face];
    else if (edge) { const i = (regen.faces || []).findIndex((x) => x.name === edge.faces?.[0]); id = i < 0 ? null : regen.faceBody?.[i]; }
    const M = id ? done?.bodies?.[id] : null;
    if (M && f.copy) return { nope: t('ui.bodies.nope.copy') };
    const back = M ? (p) => unmove(M, p) : (p) => p;
    const dir = M ? (d) => V.sub(unmove(M, d), unmove(M, [0, 0, 0])) : (d) => d;
    return {
      back,
      edge: edge ? { ...edge, a: edge.a && back(edge.a), b: edge.b && back(edge.b), at: edge.at && back(edge.at) } : null,
      face: face ? { ...face, at: face.at && back(face.at), n: face.n && dir(face.n) } : null,
      point: h?.point ? back(h.point) : null,
    };
  }
  /** Which end of an edge (0 = a, 1 = b) the pointer is nearer on the screen. */
  function nearEnd(edge, ev) {
    const cam = host.view.camera, box = host.view.canvas.getBoundingClientRect();
    const far = (p) => { const q = cam.position.clone().set(p[0], p[1], p[2]).project(cam); return Math.hypot(box.left + (q.x + 1) / 2 * box.width - ev.clientX, box.top + (1 - q.y) / 2 * box.height - ev.clientY); };
    return far(edge.a) <= far(edge.b) ? 0 : 1;
  }
  function armFrame(f, key, how) {
    if (isSlot(f, key)) { slot = null; host.status(''); host.renderProps(); return; }
    if (!host.bodiesOk) { host.status(exactWhy(t('kernel.what.pick'), t('ui.bodies.pick_needs_exact'))); return; }
    slot = { id: f.id, key, kind: 'frame', how, picks: [] };
    host.status(t(FRAME_STEPS[how][0], { name: f.name }), true);
    host.renderProps();
    host.focusStage();
  }
  /** One click of a frame pick (see FRAME_STEPS); the frame is written when its last click fits. */
  function pickFrame(f, h, ev, face, edge, refHit, nope) {
    const { key, how, picks } = slot;
    const regen = host.regen;
    const g = startGeometry(f, h, face, edge);
    if (g.nope) return nope(g.nope);
    // the end of the clicked edge the pointer is nearer, found on the screen and then taken at the start position
    const endOf = () => nearEnd(edge, ev);
    const point = () => {
      if (refHit && refHit.type === 'point') return { kind: 'ref', feature: refHit.id };
      if (edge) { const p = endOf() ? g.edge.b : g.edge.a; return { kind: 'vertex', edge: edgeRef(g.edge), p: p.map((v) => +v.toFixed(6)) }; }
      if (h?.kind === 'face' && g.point) return { kind: 'fixed', p: g.point.map((v) => +v.toFixed(6)) };
      return null;
    };
    const next = () => { host.status(t(FRAME_STEPS[how][picks.length], { name: f.name }), true); host.renderProps(); return true; };
    const finish = (ref) => {
      try { frameOf(ref, pageRefs0(ref, picks)); } catch (e) { picks.pop(); return nope(e.message); }
      slot = null;
      const label = t(key === 'fromFrame' ? 'ui.bodies.frame.from' : 'ui.bodies.frame.to');
      set(f, label, (x) => { x[key] = ref; });
      host.status(t('ui.bodies.slot_set', { name: f.name, what: label.toLowerCase() }));
      return true;
    };
    if (how === 'corner') {
      if (!edge || edge.type !== 'line') return nope(t('ui.bodies.nope.straight_edge'));
      picks.push({ edge: g.edge, end: endOf() });
      if (picks.length < 2) return next();
      return finish({ kind: 'corner', x: edgeRef(picks[0].edge), y: edgeRef(picks[1].edge) });
    }
    if (how === 'face') {
      if (!picks.length) {
        if (!face || face.type !== 'plane' || !face.name) return nope(t('ui.bodies.nope.flat_face'));
        picks.push({ face: g.face });
        return next();
      }
      if (!edge || edge.type !== 'line' || !edge.faces?.includes(picks[0].face.name)) return nope(t('ui.bodies.nope.edge_of_face'));
      picks.push({ edge: g.edge, end: endOf() });
      return finish({ kind: 'face', face: faceRef(picks[0].face), edge: edgeRef(picks[1].edge), end: picks[1].end });
    }
    const p = point();
    if (!p) return nope(t('ui.bodies.nope.point'));
    picks.push({ point: p, at: p.p || regen?.refGeom?.get(p.feature)?.p, edge: g.edge });
    if (picks.length < 3) return next();
    return finish({ kind: 'points', origin: picks[0].point, x: picks[1].point, xy: picks[2].point });
  }
  /** The answers for checking a frame just picked: from the picks themselves (a moved body's geometry is not in the page). */
  const pageRefs0 = (ref, picks) => {
    const R = pageRefs();
    const same = (a, b) => [...a].sort().join('|') === [...b].sort().join('|');
    return {
      fail: R.fail,
      face: () => picks[0].face,
      edge: (r) => nearestTo(picks.map((p) => p.edge).filter((e) => e && same(e.faces, r.faces)), r.at, (e) => e.at || e.a),
      point: (r) => (r.kind === 'ref' ? R.point(r) : r.p),
    };
  };

  // ---------------------------------------------------------------- reference bodies (0.14 MW.248)
  /** A cut or an intersect with a reference body keeps it (it is only a stand-in): the Keep box is ticked, and can be unticked. */
  function keepReferenceTools(g) { if (g.type === 'combine' && g.op !== 'join' && g.tools.some((id) => isReferenceBody(host.part, id))) g.keep = true; }
  /** Mark or unmark a body (one undo step of the view kind): { on: it is one now }, or null when there is no such body to mark. */
  function setReference(id, on) {
    const imp = importSolid(id);
    if (imp) {   // a solid of an imported file (default kernel): kept apart from the part's solid, so the part is rebuilt (refimport.js, kernel.js)
      if (isReference(id) === on) return { on };
      host.commit(t(on ? 'refbody.undo.mark' : 'refbody.undo.unmark'), () => {
        if (imp.f.reference === true) { delete imp.f.reference; return; }
        const set = new Set(imp.f.refSolids || []);
        if (on) set.add(imp.k); else set.delete(imp.k);
        if (set.size) imp.f.refSolids = [...set].sort((a, b) => a - b); else delete imp.f.refSolids;
      });
      host.referenceChanged?.();
      host.status(t(on ? 'refbody.marked' : 'refbody.unmarked', { name: word(id) }), true);
      return { on };
    }
    if (!host.regen?.faceBody || !host.regen.bodies?.some((b) => b.id === id)) return null;
    const ids = joinedWith(host.part, host.regen, id);
    host.commitView(t(on ? 'refbody.undo.mark' : 'refbody.undo.unmark'), () => setBodyReference(host.part, ids, on));
    host.referenceChanged?.();
    host.status(t(on ? 'refbody.marked' : 'refbody.unmarked', { name: word(id) }), true);
    return { on };
  }
  const isReference = (id) => referenceIds(host.part, host.regen).includes(id) || importReferenceIds(host.part).has(id);
  /** A body that is an imported file (or one solid of it, f.solids) that can be kept apart: { f, k (its index among the file's solids) }, else null. */
  function importSolid(id) {
    const m = /^(f\d+)(?::(\d+))?$/.exec(id || '');
    const f = m && P.featureById(host.part, m[1]);
    if (!f || f.type !== 'import' || !f.mesh || (f.op || 'add') !== 'add') return null;
    const k = m[2] ? +m[2] - 1 : 0;
    return f.reference === true || (Array.isArray(f.solids) && k < f.solids.length) ? { f, k } : null;
  }
  /** What the part panel says of joins that made a normal body out of a reference body. */
  const joinWords = () => mixedJoins(host.part, host.regen).map((j) => t('refbody.joined', { feature: nameOf(j.feature) }));

  // ---------------------------------------------------------------- body checkboxes
  function bodyChecks(f, key, { except = null, label = t('ui.bodies.bodies') } = {}) {
    const ids = bodiesBefore(f).filter((id) => id !== except);
    const cur = new Set(f[key] || []);
    const gone = [...cur].filter((id) => !ids.includes(id));
    const boxes = [...ids, ...gone].map((id) => {
      const v = vol(id);
      const c = host.check(gone.includes(id) ? t('ui.bodies.gone', { name: word(id) }) : v !== undefined ? t('ui.bodies.with_volume', { name: word(id), v: V.fmt(v, 1) }) : word(id), cur.has(id), (on) => set(f, label, (g) => { g[key] = on ? [...(g[key] || []).filter((x) => x !== id), id] : (g[key] || []).filter((x) => x !== id); if (on && key === 'tools') keepReferenceTools(g); }));
      c.dataset.body = id;
      return c;
    });
    return el('div', { className: 'pc-block' }, sub(label), boxes.length ? el('div', { className: 'pc-checks', dataset: { bodies: key } }, ...boxes) : el('p', { className: 'pc-muted' }, t('ui.bodies.none_before')),
      el('div', { className: 'pc-actions' }, pickBtn(f, key, 'body', t('ui.bodies.pick_in_view'))));
  }

  // ---------------------------------------------------------------- picking into a slot
  function onPick(h, ev) {
    if (!slot) return false;
    const f = P.featureById(host.part, slot.id);
    if (!f) { slot = null; return false; }
    const regen = host.regen;
    const face = h && h.kind === 'face' && (regen?.exact || regen?.named) && h.face !== undefined ? regen.faces[h.face] : null;
    const edge = h && h.kind === 'edge' && (regen?.exact || regen?.named) && h.edge !== undefined ? regen.edges[h.edge] : null;
    const refHit = h && h.kind === 'ref' ? P.featureById(host.part, h.id) : null;
    const nope = (m) => { host.status(t('ui.bodies.nope', { msg: m }), true); return true; };
    const done = (label, fn, keep = false) => { const k = slot; if (!keep) slot = null; set(f, label, fn); host.status(t('ui.bodies.slot_set', { name: f.name, what: label.toLowerCase() })); if (keep) { slot = k; host.renderProps(); } return true; };
    const key = slot.key;
    switch (slot.kind) {
      case 'body': {
        const id = face ? regen.faceBody?.[h.face] : null;
        if (!id) return nope(t('ui.bodies.nope.face'));
        if (!bodiesBefore(f).includes(id)) return nope(t('ui.bodies.nope.later', { body: word(id), name: f.name }));
        if (key === 'splitBody' || key === 'cellBody' || key === 'panelBody') return done(t('ui.bodies.split.body'), (g) => { g.body = id; });   // 0.13 MW.16
        if (key === 'target') return done(t('ui.bodies.target'), (g) => { g.target = id; g.tools = (g.tools || []).filter((x) => x !== id); });
        // lists: a click adds or drops the body; the slot stays armed for more
        const k2 = slot, had = (f[key] || []).includes(id);
        set(f, t('ui.bodies.bodies'), (g) => { const l = g[key] || []; g[key] = l.includes(id) ? l.filter((x) => x !== id) : [...l, id]; if (key === 'tools' && g.target === id) g.target = null; if (key === 'tools' && !had) keepReferenceTools(g); });
        slot = k2; host.renderProps();
        host.status(t(had ? 'ui.bodies.list.dropped' : 'ui.bodies.list.added', { name: f.name, body: word(id) }), true);
        return true;
      }
      case 'frame': return pickFrame(f, h, ev, face, edge, refHit, nope);
      case 'line': {
        const i = key === 'lineTo' ? 1 : 0;
        const g = startGeometry(f, h, face, edge);
        if (g.nope) return nope(g.nope);
        const put = (r) => done(t(i ? 'ui.bodies.undo.align_to' : 'ui.bodies.undo.align_from'), (x) => { const l = [x.lines?.[0] ?? null, x.lines?.[1] ?? null]; l[i] = r; x.lines = l; });
        if (i && refHit && refHit.type === 'axis') return put({ kind: 'ref', feature: refHit.id });
        if (edge && (edge.type === 'line' || edge.type === 'circle')) return put({ kind: 'edge', edge: edgeRef(g.edge) });
        if (face && (face.type === 'cylinder' || face.type === 'cone') && face.name) return put({ kind: 'round', face: faceRef(g.face) });
        return nope(t('ui.bodies.nope.line'));
      }
      case 'point': {
        if (refHit && refHit.type === 'point') return done('Point', (g) => { g[key] = { kind: 'ref', feature: refHit.id }; });
        if (edge) { const m = h.a && h.b ? V.mul(V.add(h.a, h.b), 0.5) : edge.at; const p = V.len(V.sub(edge.a, m)) <= V.len(V.sub(edge.b, m)) ? edge.a : edge.b; return done('Point', (g) => { g[key] = { kind: 'vertex', edge: edgeRef(edge), p: p.map((v) => +v.toFixed(6)) }; }); }
        if (h && h.kind === 'face') return done('Point', (g) => { g[key] = { kind: 'fixed', p: h.point.map((v) => +v.toFixed(6)) }; });
        return nope(t('ui.bodies.nope.point'));
      }
      case 'axis': {
        if (refHit && refHit.type === 'axis') return done('Axis', (g) => { g.axis = { kind: 'ref', feature: refHit.id }; g.edge = null; g.face = null; });
        if (edge && (edge.type === 'line' || edge.type === 'circle')) return done('Axis', (g) => { g.edge = edgeRef(edge); g.face = null; });
        if (edge) return nope(t('ui.bodies.nope.free_curve'));
        if (face && face.type === 'cylinder' && face.name) return done('Axis', (g) => { g.face = faceRef(face); g.edge = null; });
        return nope(t('ui.bodies.nope.axis'));
      }
      case 'plane': {
        if (key === 'panelFace') {   // 0.14 MW.427: a flat face of the model is a step: its outward direction and where it lies (the slot stays armed)
          const st = stepFromFace(face);
          if (!st) return nope(t('ui.bodies.panels.nope_face'));
          return done(t('ui.bodies.panels.add'), (g) => { g.steps = [...g.steps, newStep(g.steps, st.dir, +st.d.toFixed(6))]; }, true);
        }
        if (key === 'cellPlane') {   // 0.13 ORS4.28: one more plane of Cells (the slot stays armed)
          const add = (r) => done(t('ui.bodies.cells.add'), (g) => { g.planes = [...g.planes, r]; }, true);
          if (h && h.kind === 'plane') return add({ kind: 'base', name: h.name });
          if (refHit && refHit.type === 'plane') return add({ kind: 'ref', feature: refHit.id });
          if (face && face.type === 'plane') return face.name ? add(refForName(face.name)) : nope(t('ui.bodies.nope.unnamed_face'));
          return nope(t('ui.bodies.nope.plane'));
        }
        if (key === 'splitTool') {   // 0.13 MW.16: the cutting plane of a Split
          const putTool = (r) => done(t('ui.bodies.split.tool'), (g) => { g.tool = r; });
          if (h && h.kind === 'plane') return putTool({ kind: 'base', name: h.name });
          if (refHit && refHit.type === 'plane') return putTool({ kind: 'ref', feature: refHit.id });
          if (face && face.type === 'plane') return face.name ? putTool(refForName(face.name)) : nope(t('ui.bodies.nope.unnamed_face'));
          return nope(t('ui.bodies.nope.plane'));
        }
        const idx = key === 'alignTo' ? 1 : 0;
        const put = (r) => done(idx ? t('ui.bodies.undo.align_to') : t('ui.bodies.undo.align_from'), (g) => { const l = [...(g.planes || [])]; l[idx] = r; if (idx && !l[0]) l[0] = r; g.planes = l; });
        if (h && h.kind === 'plane') return put({ kind: 'base', name: h.name });
        if (refHit && refHit.type === 'plane') return put({ kind: 'ref', feature: refHit.id });
        if (face && face.type === 'plane') return face.name ? put(refForName(face.name)) : nope(t('ui.bodies.nope.unnamed_face'));
        return nope(t('ui.bodies.nope.plane'));
      }
      case 'size': {   // 0.14 MW.555: a size on a body: an edge's length, a cylinder's diameter, or two flat faces (the slot waits for the second)
        const side = key === 'matchB' ? 'b' : 'a';
        const put = (r) => done(t('ui.bodies.undo.match_size'), (g) => { g.match = { a: null, b: null, along: false, ...(g.match || {}), [side]: r }; });
        if (edge) { if (edge.type !== 'line') return nope(t('ui.bodies.nope.match_edge')); return put({ edge: edgeRef(edge) }); }
        if (face && face.type === 'cylinder' && face.name) return put({ face: faceRef(face) });
        if (face && face.type === 'plane' && face.name) {
          if (!slot.first) { slot.first = faceRef(face); host.status(t('ui.bodies.match.second_face'), true); return true; }
          const first = slot.first; slot.first = null;
          return put({ faces: [first, faceRef(face)] });
        }
        return nope(t('ui.bodies.nope.match_size'));
      }
      case 'fixedFace':
        if (face && face.type === 'plane' && face.name) return done(t('ui.bodies.undo.match_fixed'), (g) => { g.fixed = faceRef(face); });
        return nope(t('ui.bodies.nope.match_fixed'));
      case 'pathEdge':
        if (edge) return done(t('ui.bodies.undo.path_edge'), (g) => { g[key] = [...(g[key] || []), { edge: edgeRef(edge) }]; }, true);   // key: 'path' of a path pattern, 'curve' of a Deform (0.15 MW.614)
        return nope(t('ui.bodies.nope.edge'));
    }
    return false;
  }
  const cancel = () => { if (!slot) return false; slot = null; host.status(t('ui.bodies.cancelled')); host.renderProps(); return true; };

  // ---------------------------------------------------------------- new features
  function create(type) {
    if (!host.bodiesOk) { host.status(exactWhy(BODY_LABELS[type], type === 'split' ? t('ui.bodies.split.needs_exact') : t('ui.bodies.needs_exact', { label: BODY_LABELS[type] }))); return null; }
    const regen = host.regen;
    const picked = [...host.multi, ...(host.pick && !host.multi.length ? [host.pick] : [])].filter((m) => m.kind === 'face' && m.face !== undefined);
    const ids = [...new Set(picked.map((m) => regen?.faceBody?.[m.face]).filter(Boolean))];
    const all = bodiesBefore(null);
    if (!all.length) { host.status(t('ui.bodies.build_first')); return null; }
    if (type === 'combine') {
      if (all.length < 2) { host.status(t('ui.bodies.combine.need')); return null; }
      const target = ids[0] || all[0];
      const tools = ids.length > 1 ? ids.slice(1) : all.filter((x) => x !== target).slice(0, 1);
      return { op: 'join', target, tools };
    }
    if (type === 'split') {   // 0.13 MW.16: a body from a clicked face, and a flat named face (or the last reference plane) as the cutting plane
      const flat = picked.map((m) => regen?.faces?.[m.face]).filter((fc) => fc && fc.type === 'plane' && fc.name);
      const lastPlane = host.part.features.slice(0, P.builtCount(host.part)).filter((g) => g.type === 'plane' && regen?.results.get(g.id)?.status === 'ok').at(-1);
      const tool = flat.length > 1 ? refForName(flat[flat.length - 1].name) : lastPlane ? { kind: 'ref', feature: lastPlane.id } : { kind: 'base', name: 'front' };
      return { body: ids.length && all.length > 1 ? ids[0] : null, tool, keep: 'both' };
    }
    if (type === 'movebody' || type === 'scalebody') return { bodies: ids.length ? ids : [all[all.length - 1]] };
    if (type === 'web') {   // 0.13 ORS4.28: the selected sketch, else the newest sketch no feature uses that holds lines or arcs
      const open = (g) => g.type === 'sketch' && g.sketch.entities.some((e) => (e.type === 'line' || e.type === 'arc' || e.type === 'circle') && !e.construction);   // 0.14 MW.384: a circle too
      const sel = host.sel?.kind === 'feature' ? P.featureById(host.part, host.sel.id) : null;
      if (sel && open(sel)) return { sketch: sel.id };
      const used = new Set(host.part.features.filter((g) => typeof g.sketch === 'string').map((g) => g.sketch));
      const c = host.part.features.slice(0, P.builtCount(host.part)).filter((g) => open(g) && !used.has(g.id));
      if (!c.length) { host.status(t('ui.bodies.web.no_sketch')); return null; }
      return { sketch: c[c.length - 1].id };
    }
    if (type === 'cells') {   // 0.13 ORS4.28: the planes are the last two reference planes, else two base planes through the origin
      const built = host.part.features.slice(0, P.builtCount(host.part)).filter((g) => g.type === 'plane' && regen?.results.get(g.id)?.status === 'ok');
      const planes = built.length >= 2 ? built.slice(-2).map((g) => ({ kind: 'ref', feature: g.id })) : [{ kind: 'base', name: 'right' }, { kind: 'base', name: 'top' }];
      return { body: ids.length && all.length > 1 ? ids[0] : null, planes };
    }
    if (type === 'panels') return { body: ids[0] || all[all.length - 1] };   // 0.14 MW.427
    if (type === 'envelope') return { bodies: ids };   // 0.13 ORS4.28: none picked = the whole part
    if (type === 'removebody') return { bodies: ids.length ? ids : [all[all.length - 1]] };   // 0.13 ORS4.28
    if (type === 'pathpattern') {
      const sks = host.part.features.slice(0, P.builtCount(host.part)).filter((g) => g.type === 'sketch' && regen?.results.get(g.id)?.status === 'ok' && g.sketch.entities.some((e) => e.type !== 'point' && !e.construction));
      const used = new Set(host.part.features.filter((g) => typeof g.sketch === 'string').map((g) => g.sketch));
      const pathSk = sks.filter((g) => !used.has(g.id)).at(-1);
      const edges = host.multi.filter((m) => m.kind === 'edge' && m.ref).map((m) => ({ edge: m.ref }));
      const sel = host.sel?.kind === 'feature' ? P.featureById(host.part, host.sel.id) : null;
      const seed = sel && SOLID.has(sel.type) ? sel : null;
      return { seeds: seed ? [seed.id] : [], bodies: seed ? [] : ids.length ? ids : [all[all.length - 1]], path: edges.length ? edges : pathSk ? [{ sketch: pathSk.id }] : [] };
    }
    return {};
  }

  // ---------------------------------------------------------------- panels
  function panel(f, grid, out) {
    if (f.type === 'combine') {
      grid.push(...host.field(t('ui.bodies.operation'), host.selectInput(combineOptions(), f.op, (v) => set(f, t('ui.bodies.operation'), (g) => { g.op = v; if (g.tools.some((id) => isReferenceBody(host.part, id))) g.keep = v !== 'join'; }))));
      const ids = bodiesBefore(f);
      const opts = [...(f.target ? [] : [['', t('ui.bodies.pick_one')]]), ...ids.map((id) => [id, word(id)]), ...(f.target && !ids.includes(f.target) ? [[f.target, t('ui.bodies.gone', { name: word(f.target) })]] : [])];
      const tsel = host.selectInput(opts, f.target || '', (v) => { if (v) set(f, t('ui.bodies.target'), (g) => { g.target = v; g.tools = g.tools.filter((x) => x !== v); }); });
      tsel.dataset.target = '1';
      grid.push(el('label', { htmlFor: tsel.id }, t('ui.bodies.target')), el('span', { className: 'pc-slot' }, tsel, pickBtn(f, 'target', 'body')));
      grid.push(host.check(t('ui.bodies.combine.keep'), f.keep, (v) => set(f, t('ui.bodies.undo.keep_tools'), (g) => { g.keep = v; })));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      out.push(bodyChecks(f, 'tools', { except: f.target, label: t('ui.bodies.combine.tools') }));
      out.push(el('p', { className: 'pc-note' }, t('ui.bodies.combine.note')));
      return true;
    }
    if (f.type === 'split') {   // 0.13 MW.16
      const ids = bodiesBefore(f);
      const bopts = [['', t('ui.bodies.split.all')], ...ids.map((id) => [id, word(id)]), ...(f.body && !ids.includes(f.body) ? [[f.body, t('ui.bodies.gone', { name: word(f.body) })]] : [])];
      const bsel = host.selectInput(bopts, f.body || '', (v) => set(f, t('ui.bodies.split.body'), (g) => { g.body = v || null; }));
      bsel.dataset.splitBody = '1';
      grid.push(el('label', { htmlFor: bsel.id }, t('ui.bodies.split.body')), el('span', { className: 'pc-slot' }, bsel, pickBtn(f, 'splitBody', 'body')));
      const i = P.indexOf(host.part, f.id);
      const topts = [['base:front', V.PLANE_NAMES.front], ['base:top', V.PLANE_NAMES.top], ['base:right', V.PLANE_NAMES.right],
        ...host.part.features.slice(0, i).filter((g) => g.type === 'plane').map((g) => ['ref:' + g.id, g.name]),
        ...host.part.features.slice(0, i).filter((g) => g.type === 'sketch').map((g) => ['sketch:' + g.id, g.name])];   // a sketch cuts too: its curves carried through the part
      const tk = f.tool?.kind === 'base' ? 'base:' + f.tool.name : f.tool?.kind === 'ref' ? 'ref:' + f.tool.feature : f.tool?.kind === 'sketch' ? 'sketch:' + f.tool.sketch : 'pick';
      if (tk === 'pick') topts.push(['pick', planeWords(f.tool)]);
      else if ((tk.startsWith('ref:') || tk.startsWith('sketch:')) && !topts.some((o) => o[0] === tk)) topts.push([tk, t('ui.bodies.gone', { name: nameOf(f.tool.feature || f.tool.sketch) })]);
      const tsel = host.selectInput(topts, tk, (v) => { if (v === 'pick') return; const [k, a] = v.split(':'); set(f, t('ui.bodies.split.tool'), (g) => { g.tool = k === 'base' ? { kind: 'base', name: a } : k === 'sketch' ? { kind: 'sketch', sketch: a } : { kind: 'ref', feature: a }; }); });
      tsel.dataset.splitTool = '1';
      grid.push(el('label', { htmlFor: tsel.id }, t('ui.bodies.split.tool')), el('span', { className: 'pc-slot' }, tsel, pickBtn(f, 'splitTool', 'plane')));
      const many = (f.pieces ?? 1) > 1;   // 0.15 MW.640: equal pieces: every piece is kept, and the pieces can be joined
      grid.push(...host.field(t('ui.bodies.split.pieces'), host.numInput(f.pieces ?? 1, (v) => set(f, t('ui.bodies.split.pieces'), (g) => { g.pieces = Math.min(SPLIT_MAX_PIECES, Math.max(1, Math.round(v))); if (g.pieces > 1) g.keep = 'both'; }), { key: f.id + '.pieces', min: 1, max: SPLIT_MAX_PIECES, step: 1, kind: 'count' })));
      if (!many)       grid.push(...host.field(t('ui.bodies.split.keep'), host.selectInput([['both', t('ui.bodies.split.keep_both')], ['positive', t('ui.bodies.split.keep_positive')], ['negative', t('ui.bodies.split.keep_negative')]], f.keep, (v) => set(f, t('ui.bodies.split.keep'), (g) => { g.keep = v; }))));
      if (many) {
        const J = f.connector ?? 'none', jd = SPLIT_JOIN_DEFAULTS;
        grid.push(...host.field(t('ui.bodies.split.connector'), host.selectInput([['none', t('ui.bodies.split.conn_none')], ['peg', t('ui.bodies.split.conn_peg')], ['dowel', t('ui.bodies.split.conn_dowel')]], J, (v) => set(f, t('ui.bodies.split.connector'), (g) => { g.connector = v; if (v !== 'none') { g.connD ??= jd[v].d; g.connL = v === 'dowel' ? jd.dowel.l : jd.peg.l; g.clearance ??= jd.clearance; g.wall ??= jd.wall; g.perFace ??= jd.perFace; } }))));
        if (J !== 'none') {
          grid.push(...host.field(t('ui.bodies.split.conn_d'), host.numInput(f.connD ?? jd[J].d, (v) => set(f, t('ui.bodies.split.conn_d'), (g) => { g.connD = Math.max(0.001, v); }), { key: f.id + '.connD', min: 0.001 })));
          grid.push(...host.field(t('ui.bodies.split.conn_l'), host.numInput(f.connL ?? jd[J].l, (v) => set(f, t('ui.bodies.split.conn_l'), (g) => { g.connL = Math.max(0.001, v); }), { key: f.id + '.connL', min: 0.001 })));
          grid.push(...host.field(t('ui.bodies.split.conn_clearance'), host.numInput(f.clearance ?? jd.clearance, (v) => set(f, t('ui.bodies.split.conn_clearance'), (g) => { g.clearance = Math.max(0, v); }), { key: f.id + '.clearance', min: 0 })));
          grid.push(...host.field(t('ui.bodies.split.conn_per_face'), host.numInput(f.perFace ?? jd.perFace, (v) => set(f, t('ui.bodies.split.conn_per_face'), (g) => { g.perFace = Math.min(4, Math.max(1, Math.round(v))); }), { key: f.id + '.perFace', min: 1, max: 4, step: 1, kind: 'count' })));
          grid.push(...host.field(t('ui.bodies.split.conn_wall'), host.numInput(f.wall ?? jd.wall, (v) => set(f, t('ui.bodies.split.conn_wall'), (g) => { g.wall = Math.max(0, v); }), { key: f.id + '.wall', min: 0 })));
        }
      }
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t('ui.bodies.split.note')));
      return true;
    }
    if (f.type === 'web') {   // 0.13 ORS4.28: thin walls from the open curves of a sketch
      const i = P.indexOf(host.part, f.id), sks = host.part.features.slice(0, i).filter((g) => g.type === 'sketch');
      const ssel = host.selectInput([...(f.sketch && !sks.some((g) => g.id === f.sketch) ? [[f.sketch, t('ui.bodies.gone', { name: nameOf(f.sketch) })]] : []), ...sks.map((g) => [g.id, g.name])], f.sketch || '', (v) => set(f, t('ui.bodies.web.sketch'), (g) => { g.sketch = v; }));
      grid.push(...host.field(t('ui.bodies.web.sketch'), ssel));
      grid.push(...host.field(t('ui.bodies.web.t'), host.numInput(f.t, (v) => set(f, t('ui.bodies.web.t'), (g) => { g.t = Math.max(0.0001, v); }), { key: f.id + '.t', min: 0.0001 })));
      grid.push(...host.field(t('ui.bodies.web.side'), host.selectInput([['mid', t('ui.bodies.web.mid')], ['left', t('ui.bodies.web.left')], ['right', t('ui.bodies.web.right')], ['both', t('ui.bodies.web.both')]], f.side, (v) => set(f, t('ui.bodies.web.side'), (g) => { g.side = v; }))));
      grid.push(host.check(t('ui.bodies.web.join'), f.join, (v) => set(f, t('ui.bodies.web.join'), (g) => { g.join = v; })));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t('ui.bodies.web.note')));
      return true;
    }
    if (f.type === 'cells') {   // 0.13 ORS4.28: every cell the planes cut becomes a body
      const ids = bodiesBefore(f);
      const bopts = [['', t('ui.bodies.split.all')], ...ids.map((id) => [id, word(id)]), ...(f.body && !ids.includes(f.body) ? [[f.body, t('ui.bodies.gone', { name: word(f.body) })]] : [])];
      const bsel = host.selectInput(bopts, f.body || '', (v) => set(f, t('ui.bodies.split.body'), (g) => { g.body = v || null; }));
      grid.push(el('label', { htmlFor: bsel.id }, t('ui.bodies.split.body')), el('span', { className: 'pc-slot' }, bsel, pickBtn(f, 'cellBody', 'body')));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      const i = P.indexOf(host.part, f.id);
      const rows = f.planes.map((r, k) => el('li', {}, el('span', { className: 'grow' }, t('ui.bodies.cells.plane_n', { k: k + 1, plane: planeWords(r) })), host.btn(t('ui.bodies.remove'), () => set(f, t('ui.bodies.cells.remove'), (g) => { g.planes = g.planes.filter((_, q) => q !== k); }), 'pc-btn btn-line btn-xs-cc pc-btn-sm')));
      const opts = [['', t('ui.bodies.cells.add_plane')], ['base:front', V.PLANE_NAMES.front], ['base:top', V.PLANE_NAMES.top], ['base:right', V.PLANE_NAMES.right], ...host.part.features.slice(0, i).filter((g) => g.type === 'plane').map((g) => ['ref:' + g.id, g.name])];
      const asel = host.selectInput(opts, '', (v) => { if (!v) return; const [k, a] = v.split(':'); set(f, t('ui.bodies.cells.add'), (g) => { g.planes = [...g.planes, k === 'base' ? { kind: 'base', name: a } : { kind: 'ref', feature: a }]; }); });
      asel.dataset.cellsAdd = '1';
      out.push(el('div', { className: 'pc-block' }, sub(t('ui.bodies.cells.planes', { n: f.planes.length })), rows.length ? el('ul', { className: 'pc-list', dataset: { cellPlanes: '1' } }, ...rows) : null, el('div', { className: 'pc-actions' }, asel, pickBtn(f, 'cellPlane', 'plane', t('ui.bodies.cells.pick')))));
      out.push(el('p', { className: 'pc-note' }, t('ui.bodies.cells.note', { n: Math.max(0, 2 ** f.planes.length) })));
      return true;
    }
    if (f.type === 'panels') {   // 0.14 MW.427: a block turned into boards, a step per face
      const ids = bodiesBefore(f), res = host.regen?.results.get(f.id);
      const bopts = [...(f.body ? [] : [['', t('ui.bodies.panels.choose_body')]]), ...ids.map((id) => [id, word(id)]), ...(f.body && !ids.includes(f.body) ? [[f.body, t('ui.bodies.gone', { name: word(f.body) })]] : [])];
      const bsel = host.selectInput(bopts, f.body || '', (v) => set(f, t('ui.bodies.split.body'), (g) => { g.body = v || null; }));
      bsel.dataset.panelsBody = '1';
      grid.push(el('label', { htmlFor: bsel.id }, t('ui.bodies.split.body')), el('span', { className: 'pc-slot' }, bsel, pickBtn(f, 'panelBody', 'body')));
      grid.push(...host.field(t('ui.bodies.panels.t'), host.numInput(f.t, (v) => set(f, t('ui.bodies.panels.t'), (g) => { g.t = Math.max(1e-6, v); }), { key: f.id + '.t', min: 1e-6 })));
      grid.push(host.check(t('ui.bodies.panels.keep_inside'), f.keepInside, (v) => set(f, t('ui.bodies.panels.keep_inside'), (g) => { g.keepInside = v; })));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      const addBtns = PANEL_DIRS.map(([k, dir]) => host.btn(t('ui.bodies.panels.dir_' + k), () => set(f, t('ui.bodies.panels.add'), (g) => { g.steps = [...g.steps, newStep(g.steps, dir)]; }), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { panelAdd: k } }));
      out.push(el('div', { className: 'pc-block' }, sub(t('ui.bodies.panels.add_face')), el('div', { className: 'pc-actions' }, ...addBtns, pickBtn(f, 'panelFace', 'plane', t('ui.bodies.panels.pick_face')))));
      const dirWords = (d) => { const k = dirKey(d); return k ? t('ui.bodies.panels.dir_' + k) : t('ui.bodies.panels.dir_other', { x: +d[0].toFixed(3), y: +d[1].toFixed(3), z: +d[2].toFixed(3) }); };
      let dragFrom = -1;
      const rows = f.steps.map((st, k) => {
        const broken = (res?.broken || []).find((b) => b.n === st.n);
        const upd = (label, fn) => set(f, label, (g) => { const x = g.steps.find((y) => y.n === st.n); if (x) fn(x); });
        const mv = (to) => set(f, t('ui.bodies.panels.reorder'), (g) => { g.steps = moved(g.steps, k, to); });
        const nm = host.textInput(st.name || '', (v) => upd(t('ui.bodies.panels.rename'), (x) => { if (v) x.name = v; else delete x.name; }), { max: 80, placeholder: t('model.bodies.panel_n', { i: k + 1 }), attrs: { 'aria-label': t('ui.bodies.panels.name') } });
        const own = host.numInput(st.t ?? f.t, (v) => upd(t('ui.bodies.panels.step_t'), (x) => { x.t = Math.abs(v - f.t) < 1e-12 ? null : Math.max(1e-6, v); }), { min: 1e-6 });
        const back = host.numInput(st.setback || 0, (v) => upd(t('ui.bodies.panels.setback'), (x) => { x.setback = Math.max(0, v); }), { min: 0 });
        const li = el('li', { draggable: true, dataset: { panelStep: String(st.n), panelNo: String(k + 1) }, className: broken ? 'is-broken' : '',
          ondragstart: (e) => { dragFrom = k; e.dataTransfer?.setData('text/plain', String(st.n)); },
          ondragover: (e) => { e.preventDefault(); },
          ondrop: (e) => { e.preventDefault(); const from = dragFrom; dragFrom = -1; if (from >= 0 && from !== k) set(f, t('ui.bodies.panels.reorder'), (g) => { g.steps = moved(g.steps, from, k); }); },
          ondragend: () => { dragFrom = -1; } },
        el('div', { className: 'pc-actions' }, el('span', { className: 'grow', style: 'cursor:grab', dataset: { panelHandle: String(st.n) } }, t('ui.bodies.panels.step_n', { k: k + 1, dir: dirWords(st.dir) })),
          host.btn('▲', () => mv(k - 1), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { 'aria-label': t('ui.bodies.panels.up'), disabled: k === 0, dataset: { panelUp: String(k + 1) } }),
          host.btn('▼', () => mv(k + 1), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { 'aria-label': t('ui.bodies.panels.down'), disabled: k === f.steps.length - 1 }),
          host.btn(t('ui.bodies.remove'), () => set(f, t('ui.bodies.panels.remove'), (g) => { g.steps = g.steps.filter((y) => y.n !== st.n); }), 'pc-btn btn-line btn-xs-cc pc-btn-sm')),
        el('div', { className: 'pc-props' }, ...host.field(t('ui.bodies.panels.name'), nm), ...host.field(t('ui.bodies.panels.step_t'), own), ...host.field(t('ui.bodies.panels.setback'), back),
          host.check(t('ui.bodies.panels.skip'), st.skip, (v) => upd(t('ui.bodies.panels.skip'), (x) => { x.skip = v; }))),
        broken ? el('p', { className: 'pc-note', dataset: { panelBroken: String(st.n) } }, t('ui.bodies.panels.broken_' + broken.why)) : null);
        return li;
      });
      out.push(el('div', { className: 'pc-block' }, sub(t('ui.bodies.panels.steps', { n: f.steps.length })), rows.length ? el('ol', { className: 'pc-list', dataset: { panelSteps: '1' } }, ...rows) : el('p', { className: 'pc-note' }, t('ui.bodies.panels.no_steps'))));
      const cut = cutRows(res?.status === 'ok' ? res.boards : [], (id) => word(id));
      if (cut.length) {
        const head = ['name', 'length', 'width', 'thickness', 'count', 'area'].map((k) => t('ui.bodies.panels.col_' + k));
        const fm = (v) => String(+v.toFixed(3));
        const tbl = el('table', { className: 'pc-table', dataset: { panelCut: '1' } }, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', {}, h)))),
          el('tbody', {}, ...cut.map((r) => el('tr', { dataset: { cutCount: String(r.count) } }, el('td', {}, r.names.join(', ')), ...[r.len, r.wid, r.t].map((v) => el('td', {}, fm(v))), el('td', {}, String(r.count)), el('td', {}, fm(r.area))))));
        const words = { name: head[0], length: head[1], width: head[2], thickness: head[3], count: head[4], area: head[5] };
        out.push(el('div', { className: 'pc-block' }, sub(t('ui.bodies.panels.cut_list')), tbl, cut.some((r) => r.curved) ? el('p', { className: 'pc-note' }, t('ui.bodies.panels.curved')) : null,
          el('div', { className: 'pc-actions' }, host.btn(t('ui.bodies.panels.csv'), () => host.saveText(t('ui.bodies.panels.csv_file', { name: host.fileBase() }), cutCsv(cut, words), 'text/csv;charset=utf-8'), 'pc-btn btn-line btn-xs-cc', { dataset: { panelCsv: '1' } }))));
      }
      out.push(el('p', { className: 'pc-note' }, t('ui.bodies.panels.note')));
      return true;
    }
    if (f.type === 'envelope') {   // 0.13 ORS4.28: a new body around the chosen bodies (or the whole part)
      out.push(bodyChecks(f, 'bodies', { label: t('ui.bodies.envelope.bodies') }));
      grid.push(...host.field(t('ui.bodies.envelope.shape'), host.selectInput([['box', t('ui.bodies.envelope.box')], ['cylinder', t('ui.bodies.envelope.cylinder')]], f.shape, (v) => set(f, t('ui.bodies.envelope.shape'), (g) => { g.shape = v; }))));
      if (f.shape === 'cylinder') grid.push(...host.field(t('ui.bodies.envelope.axis'), host.selectInput([['x', 'X'], ['y', 'Y'], ['z', 'Z']], f.axis, (v) => set(f, t('ui.bodies.envelope.axis'), (g) => { g.axis = v; }))));
      grid.push(...host.field(t('ui.bodies.envelope.margin'), host.numInput(f.margin, (v) => set(f, t('ui.bodies.envelope.margin'), (g) => { g.margin = Math.max(0, v); }), { key: f.id + '.margin', min: 0 })));
      grid.push(host.check(t('ui.bodies.envelope.each_side'), !!f.sides, (v) => set(f, t('ui.bodies.envelope.each_side'), (g) => { g.sides = v ? [g.margin, g.margin, g.margin, g.margin, g.margin, g.margin] : null; })));
      if (f.sides) ['-X', '+X', '-Y', '+Y', '-Z', '+Z'].forEach((nm, k) => grid.push(...host.field(t('ui.bodies.envelope.side', { side: nm }), host.numInput(f.sides[k], (v) => set(f, t('ui.bodies.envelope.each_side'), (g) => { g.sides[k] = Math.max(0, v); }), { min: 0 }))));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t('ui.bodies.envelope.note')));
      return true;
    }
    if (f.type === 'removebody') {   // 0.13 ORS4.28: the bodies a step leaves out of everything after it and out of the exports
      out.push(bodyChecks(f, 'bodies', { label: t('ui.bodies.remove.bodies') }));
      out.push(el('p', { className: 'pc-note' }, t('ui.bodies.remove.note')));
      return true;
    }
    if (f.type === 'movebody') {
      out.push(bodyChecks(f, 'bodies', { label: t('ui.bodies.move.bodies') }));
      grid.push(...host.field(t('ui.bodies.move'), host.selectInput(moveOptions(), f.mode, (v) => set(f, t('ui.bodies.undo.move_type'), (g) => {
        g.mode = v;
        if (v === 'frames') for (const k of FRAME_NUMBERS) g[k] ??= 0;   // there for the fields and for named parameters
        if (v === 'align') g.gap ??= 0;
        if (v === 'space' && !g.edge && !g.face && g.axis?.kind === 'world' && g.axis.axis === 'y') g.axis = { kind: 'world', axis: 'x' };
      }))));
      if (f.mode === 'translate') for (const k of ['dx', 'dy', 'dz']) grid.push(...host.field(t('ui.bodies.delta_mm', { axis: k[1].toUpperCase() }), host.numInput(f[k], (v) => set(f, t('ui.bodies.undo.distance'), (g) => { g[k] = v; }), { key: f.id + '.' + k })));
      if (f.mode === 'points') {
        grid.push(...row(t('ui.bodies.from'), el('span', { className: 'grow' }, pointWords(f.from)), pickBtn(f, 'from', 'point')));
        grid.push(...row(t('ui.bodies.to'), el('span', { className: 'grow' }, pointWords(f.to)), pickBtn(f, 'to', 'point')));
      }
      const i = P.indexOf(host.part, f.id);
      const axisFeatures = host.part.features.slice(0, i).filter((g) => g.type === 'axis').map((g) => ['ref:' + g.id, g.name]);
      const worldAxes = ['x', 'y', 'z'].map((a) => ['world:' + a, t('ui.bodies.words.world_axis', { axis: a.toUpperCase() })]);
      const axisRow = (label) => {
        const opts = [...worldAxes, ...axisFeatures];
        const cur = f.edge || f.face ? 'pick' : f.axis?.kind === 'world' ? 'world:' + f.axis.axis : f.axis?.kind === 'ref' ? 'ref:' + f.axis.feature : 'pick';
        if (cur === 'pick') opts.push(['pick', axisWords(f)]);
        const s = host.selectInput(opts, cur, (v) => { if (v === 'pick') return; const [k, a] = v.split(':'); set(f, label, (g) => { g.axis = k === 'world' ? { kind: 'world', axis: a } : { kind: 'ref', feature: a }; g.edge = null; g.face = null; }); });
        grid.push(el('label', { htmlFor: s.id }, label), el('span', { className: 'pc-slot' }, s, pickBtn(f, 'axis', 'axis')));
      };
      if (f.mode === 'rotate') {
        // 0.14 MW.328: the axis from a picked edge or axis (as before), or through two picked points
        const how = host.selectInput([['axis', t('ui.bodies.axis')], ['points', t('mw328.axis.two_points')]], f.byPoints ? 'points' : 'axis', (v) => set(f, t('mw328.axis.how'), (g) => { if (v === 'points') g.byPoints = true; else delete g.byPoints; }));
        how.dataset.axisHow = '1';
        grid.push(el('label', { htmlFor: how.id }, t('mw328.axis.how')), el('span', { className: 'pc-slot' }, how));
        if (f.byPoints) {
          grid.push(...row(t('ui.bodies.from'), el('span', { className: 'grow' }, pointWords(f.from)), pickBtn(f, 'from', 'point')));
          grid.push(...row(t('ui.bodies.to'), el('span', { className: 'grow' }, pointWords(f.to)), pickBtn(f, 'to', 'point')));
        } else axisRow(t('ui.bodies.axis'));
        grid.push(...host.field(t('ui.bodies.angle_deg'), host.numInput(f.angle, (v) => set(f, t('ui.bodies.undo.angle'), (g) => { g.angle = v; }), { key: f.id + '.angle', min: -3600, max: 3600 })));
      }
      if (f.mode === 'align') {
        const by = host.selectInput([['face', t('ui.bodies.align.by_faces')], ['line', t('ui.bodies.align.by_lines')], ['edgeface', t('ui.bodies.align.by_edgeface')]], f.align === 'line' || f.align === 'edgeface' ? f.align : 'face', (v) => set(f, t('ui.bodies.align.by'), (g) => { if (v === 'line' || v === 'edgeface') g.align = v; else delete g.align; }));
        by.dataset.alignBy = '1';
        grid.push(el('label', { htmlFor: by.id }, t('ui.bodies.align.by')), el('span', { className: 'pc-slot' }, by));
        if (f.align === 'edgeface') {   // 0.14 MW.555
          grid.push(...row(t('ui.bodies.align.edgeface_edge'), el('span', { className: 'grow' }, lineWords(f.lines?.[0])), pickBtn(f, 'lineFrom', 'line')));
          grid.push(...row(t('ui.bodies.align.onto'), el('span', { className: 'grow' }, planeWords(f.planes[1])), pickBtn(f, 'alignTo', 'plane')));
          grid.push(...host.field(t('ui.bodies.align.gap'), host.numInput(f.gap || 0, (v) => set(f, t('ui.bodies.align.gap'), (g) => { g.gap = v; }), { key: f.gap === undefined ? null : f.id + '.gap' })));
        } else if (f.align === 'line') {
          grid.push(...row(t('ui.bodies.align.line'), el('span', { className: 'grow' }, lineWords(f.lines?.[0])), pickBtn(f, 'lineFrom', 'line')));
          const to = f.lines?.[1] || null;
          const opts = [...(to ? [] : [['', t('ui.bodies.pick_one')]]), ...worldAxes, ...axisFeatures];
          const cur = !to ? '' : to.kind === 'world' ? 'world:' + to.axis : to.kind === 'ref' ? 'ref:' + to.feature : 'pick';
          if (cur === 'pick') opts.push(['pick', lineWords(to)]);
          const s = host.selectInput(opts, cur, (v) => { if (!v || v === 'pick') return; const [k, a] = v.split(':'); set(f, t('ui.bodies.undo.align_to'), (g) => { g.lines = [g.lines?.[0] ?? null, k === 'world' ? { kind: 'world', axis: a } : { kind: 'ref', feature: a }]; }); });
          s.dataset.lineTo = '1';
          grid.push(el('label', { htmlFor: s.id }, t('ui.bodies.align.onto')), el('span', { className: 'pc-slot' }, s, pickBtn(f, 'lineTo', 'line')));
          grid.push(host.check(t('ui.bodies.align.turn_over'), f.flip, (v) => set(f, t('ui.bodies.undo.align_direction'), (g) => { g.flip = v; })));
        } else {
          grid.push(...row(t('ui.bodies.align.face'), el('span', { className: 'grow' }, planeWords(f.planes[0])), pickBtn(f, 'alignFrom', 'plane')));
          grid.push(...row(t('ui.bodies.align.onto'), el('span', { className: 'grow' }, planeWords(f.planes[1])), pickBtn(f, 'alignTo', 'plane')));
          const meet = host.selectInput([['touch', t('ui.bodies.align.touching')], ['flush', t('ui.bodies.align.flush')]], f.flip ? 'flush' : 'touch', (v) => set(f, t('ui.bodies.undo.align_direction'), (g) => { g.flip = v === 'flush'; }));
          meet.dataset.alignMeet = '1';
          grid.push(el('label', { htmlFor: meet.id }, t('ui.bodies.align.meet')), el('span', { className: 'pc-slot' }, meet));
          grid.push(...host.field(t('ui.bodies.align.gap'), host.numInput(f.gap || 0, (v) => set(f, t('ui.bodies.align.gap'), (g) => { g.gap = v; }), { key: f.gap === undefined ? null : f.id + '.gap' })));
        }
      }
      if (f.mode === 'frames') {
        for (const [key, label] of [['fromFrame', t('ui.bodies.frame.from')], ['toFrame', t('ui.bodies.frame.to')]]) {
          const armed = isSlot(f, key);
          const how = host.selectInput(frameKinds(), armed ? slot.how : hows.get(f.id + key) || f[key]?.kind || 'corner', (v) => { hows.set(f.id + key, v); if (isSlot(f, key)) { slot = null; armFrame(f, key, v); } });
          how.dataset.frameHow = key;
          grid.push(...row(label, el('span', { className: 'grow', dataset: { frameWords: key } }, frameWords(f[key]))));
          grid.push(el('label', { htmlFor: how.id }, t('ui.bodies.frame.pick_as')), el('span', { className: 'pc-slot' }, how, host.btn(armed ? t('ui.bodies.picking_cancel') : t('ui.bodies.pick'), () => armFrame(f, key, how.value), armed ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { bslot: key } })));
        }
        for (const k of FRAME_NUMBERS) grid.push(...host.field(k[0] === 'o' ? t('ui.bodies.frame.offset', { axis: k[1].toUpperCase() }) : t('ui.bodies.frame.turn', { axis: k[1].toUpperCase() }), host.numInput(f[k] || 0, (v) => set(f, t(k[0] === 'o' ? 'ui.bodies.undo.distance' : 'ui.bodies.undo.angle'), (g) => { g[k] = v; }), { key: f[k] === undefined ? null : f.id + '.' + k, ...(k[0] === 'r' ? { min: -3600, max: 3600, kind: 'angle' } : {}) })));
        showFrames(f);
      }
      if (f.mode === 'space') axisRow(t('ui.bodies.space.along'));
      else grid.push(host.check(t('ui.bodies.move.copy'), f.copy, (v) => set(f, t('ui.bodies.undo.copy'), (g) => { g.copy = v; })));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      const gap = f.mode === 'space' ? moveOf(f)?.gap : undefined;
      if (gap !== undefined) { const m = host.msg(t(gap < -1e-9 ? 'ui.bodies.space.overlap' : 'ui.bodies.space.gap', { mm: V.fmt(Math.abs(gap), 4) }), gap < -1e-9 ? '' : 'is-ok'); m.dataset.spaceGap = String(gap); out.push(m); }
      out.push(el('p', { className: 'pc-note' }, t(f.mode === 'frames' ? 'ui.bodies.frame.note' : f.mode === 'space' ? 'ui.bodies.space.note' : f.mode === 'align' && f.align === 'line' ? 'ui.bodies.align.line_note' : f.mode === 'align' && f.align === 'edgeface' ? 'ui.bodies.align.edgeface_note' : 'ui.bodies.move.note')));
      return true;
    }
    if (f.type === 'scalebody') {
      out.push(bodyChecks(f, 'bodies', { label: t('ui.bodies.scale.bodies') }));
      grid.push(host.check(t('ui.bodies.scale.uniform'), f.uniform, (v) => set(f, t('ui.bodies.undo.uniform'), (g) => { g.uniform = v; if (!v && g.sx === 1 && g.sy === 1 && g.sz === 1) { g.sx = g.s; g.sy = g.s; g.sz = g.s; } })));
      if (f.uniform) grid.push(...host.field(t('ui.bodies.scale'), host.numInput(f.s, (v) => set(f, t('ui.bodies.scale'), (g) => { g.s = v; }), { key: f.id + '.s', min: 0.000001, max: 1000000 })));
      else for (const k of ['sx', 'sy', 'sz']) grid.push(...host.field(t('ui.bodies.scale_axis', { axis: k[1].toUpperCase() }), host.numInput(f[k], (v) => set(f, t('ui.bodies.scale'), (g) => { g[k] = v; }), { key: f.id + '.' + k, min: 0.000001, max: 1000000 })));
      grid.push(host.check(t('ui.bodies.match.on'), !!f.match, (v) => set(f, t('ui.bodies.undo.match'), (g) => { if (v) g.match = g.match || { a: null, b: null, along: false }; else { delete g.match; delete g.fixed; } })));
      if (f.match) {   // 0.14 MW.555
        grid.push(...row(t('ui.bodies.match.size_a'), el('span', { className: 'grow', dataset: { matchWords: 'a' } }, sizeWords(f.match.a)), pickBtn(f, 'matchA', 'size')));
        grid.push(...row(t('ui.bodies.match.size_b'), el('span', { className: 'grow', dataset: { matchWords: 'b' } }, sizeWords(f.match.b)), pickBtn(f, 'matchB', 'size')));
        const diam = !!(f.match.a?.face || f.match.b?.face);
        grid.push(host.check(t('ui.bodies.match.along'), !!f.match.along && !diam, (v) => set(f, t('ui.bodies.undo.match_along'), (g) => { g.match.along = v; }), { disabled: diam }));
        grid.push(...row(t('ui.bodies.match.fixed'), el('span', { className: 'grow' }, f.fixed ? host.faceWords(f.fixed.name) : t('ui.bodies.words.none')), pickBtn(f, 'fixed', 'fixedFace'),
          f.fixed ? host.btn(t('ui.bodies.match.fixed_clear'), () => set(f, t('ui.bodies.undo.match_fixed'), (g) => { delete g.fixed; }), 'pc-btn btn-line btn-xs-cc') : null));
      }
      grid.push(...row(t('ui.bodies.scale.about'), el('span', { className: 'grow' }, f.point ? pointWords(f.point) : t('ui.bodies.scale.box_centre')), pickBtn(f, 'point', 'point'),
        f.point ? host.btn(t('ui.bodies.scale.box_centre_btn'), () => set(f, t('ui.bodies.undo.scale_point'), (g) => { g.point = null; }), 'pc-btn btn-line btn-xs-cc') : null));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      const note = host.regen?.results.get(f.id)?.note;
      if (note) out.push(host.msg(note, 'is-ok'));
      out.push(el('p', { className: 'pc-note' }, t('ui.bodies.scale.note')));
      return true;
    }
    if (f.type === 'pathpattern') {
      const useBodies = !!(f.bodies && f.bodies.length) || !f.seeds.length;
      grid.push(...host.field(t('ui.bodies.path.copy'), host.selectInput([['bodies', t('ui.bodies.path.copy_bodies')], ['features', t('ui.bodies.path.copy_features')]], useBodies ? 'bodies' : 'features', (v) => set(f, t('ui.bodies.undo.copy_what'), (g) => { if (v === 'bodies') { g.seeds = []; } else { g.bodies = []; } }))));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      if (useBodies) out.push(bodyChecks(f, 'bodies', { label: t('ui.bodies.copy.bodies') }));
      else {
        const earlier = host.part.features.slice(0, P.indexOf(host.part, f.id)).filter((g) => SOLID.has(g.type));
        out.push(el('div', { className: 'pc-block' }, sub(t('ui.bodies.path.features')), el('div', { className: 'pc-checks' }, ...earlier.map((g) => host.check(g.name, f.seeds.includes(g.id), (v) => set(f, t('ui.bodies.path.features'), (h) => { h.seeds = v ? [...h.seeds, g.id] : h.seeds.filter((x) => x !== g.id); }))))));
      }
      const sks = host.part.features.slice(0, P.indexOf(host.part, f.id)).filter((g) => g.type === 'sketch');
      const inPath = new Set(f.path.filter((x) => x.sketch).map((x) => x.sketch));
      const edges = f.path.map((x, i) => (x.edge ? el('li', {}, el('span', { className: 'grow' }, t('ui.bodies.path.edge', { a: host.faceWords(x.edge.faces[0]), b: host.faceWords(x.edge.faces[1]) })), host.btn(t('ui.bodies.remove'), () => set(f, t('ui.bodies.undo.path'), (h) => { h.path.splice(i, 1); }), 'pc-linkbtn')) : null)).filter(Boolean);
      out.push(el('div', { className: 'pc-block' }, sub(t('ui.bodies.path.title')),
        el('div', { className: 'pc-checks', dataset: { pathSketches: '1' } }, ...sks.map((g) => host.check(g.name, inPath.has(g.id), (v) => set(f, t('ui.bodies.undo.path'), (h) => { h.path = v ? [...h.path, { sketch: g.id }] : h.path.filter((x) => x.sketch !== g.id); })))),
        edges.length ? el('ul', { className: 'pc-list' }, ...edges) : null, el('div', { className: 'pc-actions' }, pickBtn(f, 'path', 'pathEdge', t('ui.bodies.path.pick_edges')))));
      grid.push(...host.field(t('ui.bodies.path.count'), host.numInput(f.count, (v) => set(f, t('ui.bodies.path.count'), (g) => { g.count = Math.max(1, Math.min(1000, Math.round(v))); }), { key: f.id + '.count', min: 1, max: 1000, step: 1 })));
      grid.push(...host.field(t('ui.bodies.path.spacing'), host.selectInput([['equal', t('ui.bodies.path.equal')], ['distance', t('ui.bodies.path.set_distance')], ['length', t('ui.bodies.path.over_length')]], f.spacing, (v) => set(f, t('ui.bodies.path.spacing'), (g) => { g.spacing = v; }))));
      if (f.spacing === 'distance') grid.push(...host.field(t('ui.bodies.distance_mm'), host.numInput(f.d, (v) => set(f, t('ui.bodies.undo.distance'), (g) => { g.d = v; }), { key: f.id + '.d', min: 0.000001 })));
      if (f.spacing === 'length') {   // 0.14 MW.544: the last copy sits this far along the path
        grid.push(...host.field(t('ui.bodies.path.length_mm'), host.numInput(f.d, (v) => set(f, t('ui.bodies.path.length_undo'), (g) => { g.d = v; }), { key: f.id + '.d', min: 0.000001 })));
        if (f.count >= 2 && f.d > 0) grid.push(...host.field(t('ui.bodies.path.spacing_used'), el('span', { className: 'v', dataset: { pathSpacing: '1' } }, t('ui.bodies.path.spacing_mm', { n: +(f.d / (f.count - 1)).toFixed(4) }))));
      }
      grid.push(...host.field(t('ui.bodies.path.orientation'), host.selectInput([['path', t('ui.bodies.path.follow')], ['fixed', t('ui.bodies.path.fixed')]], f.orient, (v) => set(f, t('ui.bodies.path.orientation'), (g) => { g.orient = v; }))));
      grid.push(host.check(t('ui.bodies.path.reverse'), f.reverse, (v) => set(f, t('ui.bodies.undo.reverse'), (g) => { g.reverse = v; })));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      host.patternSkip?.rows(f, grid);   // 0.14 MW.540: skip single copies of a Path pattern
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t('ui.bodies.path.note')));
      return true;
    }
    return false;
  }

  /** Linear / circular patterns: copy bodies instead of features. */
  function extra(f, grid) {
    if (f.type !== 'lpattern' && f.type !== 'cpattern') return;
    const on = !!(f.bodies && f.bodies.length);
    grid.push(host.check(t('ui.bodies.copy.check'), on, (v) => set(f, t('ui.bodies.undo.copy_bodies'), (g) => { if (v) { const b = bodiesBefore(g); if (b.length) g.bodies = [b[0]]; } else delete g.bodies; })));
    if (on) {
      const ids = bodiesBefore(f);
      for (const id of ids) {
        const c = host.check(word(id), f.bodies.includes(id), (v) => set(f, t('ui.bodies.copy.bodies'), (g) => { g.bodies = v ? [...g.bodies.filter((x) => x !== id), id] : g.bodies.filter((x) => x !== id); if (!g.bodies.length) delete g.bodies; }));
        c.dataset.body = id;
        grid.push(c);
      }
    }
  }

  // ---------------------------------------------------------------- see-through, not pickable, triangles (0.14 MW.175)
  /** The three switches of one body (or of the whole part, WHOLE_PART). Each change is one undo step of the view kind. */
  function lookRow(id, name) {
    const part = host.part, e = part.bodyInfo?.[id] || {};
    const pct = e.opacity === undefined ? 0 : Math.round((1 - e.opacity) * 100), max = Math.round((1 - OPACITY_MIN) * 100);
    const change = (label, key, value, from, sel) => {
      const doc = from.ownerDocument;   // the panel is drawn again: the keyboard stays on the same control
      const had = doc.activeElement === from;
      host.commitView(label, () => setBodyDisplay(part, id, key, value));
      if (had) doc.querySelector(sel)?.focus({ preventScroll: true });
    };
    const range = el('input', { type: 'range', min: 0, max, step: 5, value: String(pct), 'aria-label': t('bodies.see.label', { name }), dataset: { bodySee: id } });
    const num = el('input', { type: 'number', className: 'pc-input', min: 0, max, step: 5, value: String(pct), 'aria-label': t('bodies.see.number', { name }), dataset: { bodySeeNum: id } });
    const see = (from, v, sel) => { const n = Math.max(0, Math.min(max, Math.round(Number(v) || 0))); if (n !== pct) change(t('bodies.undo.see'), 'opacity', 1 - n / 100, from, sel); else num.value = String(pct); };
    range.addEventListener('input', () => { num.value = range.value; });
    range.addEventListener('change', () => see(range, range.value, `[data-body-see="${id}"]`));
    num.addEventListener('change', () => see(num, num.value, `[data-body-see-num="${id}"]`));
    const box = (key, text, title, label, data) => {
      const i = el('input', { type: 'checkbox', checked: e[key] === true, dataset: { [data]: id } });
      i.addEventListener('change', () => change(label, key, i.checked, i, `[data-body-${key === 'wire' ? 'wire' : 'nopick'}="${id}"]`));
      return el('label', { className: 'pc-check', title }, i, text);
    };
    return el('div', { className: 'pc-body-look', dataset: { bodyLook: id } },
      el('span', { className: 'pc-body-see' }, el('span', { className: 'pc-muted' }, t('bodies.see')), range, num, el('span', { className: 'pc-muted' }, '%')),
      box('nopick', t('bodies.nopick'), t('bodies.nopick.title'), t('bodies.undo.nopick'), 'bodyNopick'),
      box('wire', t('bodies.wire'), t('bodies.wire.title'), t('bodies.undo.wire'), 'bodyWire'));
  }
  function resetRow(ids) {
    const set = ids.filter((id) => hasDisplay(host.part.bodyInfo?.[id])), sks = sketchNoPick(host.part.features);   // 0.14 MW.551: the sketches that are not pickable go back too
    return set.length || sks.length ? el('div', { className: 'pc-actions' }, host.btn(t('bodies.reset_look'), () => host.commitView(t('bodies.undo.reset_look'), () => { resetBodyDisplay(host.part, set); setSketchNoPick(host.part.features, sks, false); }), 'pc-btn btn-line btn-xs-cc', { dataset: { bodyResetLook: '1' } })) : null;
  }

  // ---------------------------------------------------------------- stepping through bodies (0.14 MW.175)
  function sayFocus(ids, before = '') {
    const id = host.focus, i = ids.indexOf(id);
    const line = t(isBodyHidden(host.part, id) ? 'bodies.step.at_hidden' : 'bodies.step.at', { i: i + 1, n: ids.length, name: word(id) });
    host.status(before ? t('bodies.step.after', { done: before, at: line }) : line, true);
  }
  function step(dir) {
    if (!host.canStep) { host.status(t('bodies.step.not_now')); return; }
    const all = stepIds(host.part, host.regen, true);
    if (all.length < 2) { host.status(t('bodies.step.need')); return; }
    const ids = stepIds(host.part, host.regen, host.stepHidden);
    const next = stepNext(ids, host.focus, dir, all);
    if (!next) { endStep(); host.status(t('bodies.step.all_hidden')); return; }
    host.setFocus(next);
    sayFocus(ids);
  }
  /** Hide or show the body in focus (kept in the file, one undo step); a body that is skipped from now on gives way to the next. */
  function hideFocus() {
    const id = host.focus;
    if (!id) return;
    const off = isBodyHidden(host.part, id), said = t(off ? 'bodies.step.shown' : 'bodies.step.hidden_now', { name: word(id) });
    host.commitView(t(off ? 'bodies.undo.show' : 'bodies.undo.hide'), () => setBodiesHidden(host.part, [id], !off));
    const ids = stepIds(host.part, host.regen, host.stepHidden);
    if (ids.includes(id)) { sayFocus(ids, said); return; }
    const next = stepNext(ids, id, 1, stepIds(host.part, host.regen, true));
    if (!next) { host.setFocus(null); host.status(said); return; }
    host.setFocus(next);
    sayFocus(ids, said);
  }
  /** Escape, or another tool: the display goes back. → true when stepping was on. */
  function endStep() {
    if (!host.focus) return false;
    host.setFocus(null);
    host.status(t('bodies.step.ended'));
    return true;
  }

  /** 0.14 MW.418: "Show the file's colors" for a part with a STEP import that came with colours (or after it was switched off): off = the part's own finish. A rebuild. */
  const hasFileColours = () => !!host.commit && host.part.features.some((f) => f.type === 'import' && ((f.fcol && f.fcol.p && f.fcol.p.length) || (Array.isArray(f.solids) && f.solids.some((x) => x.colour))));
  function fileColoursRow() {
    const part = host.part;
    if (!hasFileColours()) return null;
    const on = part.fileColours !== false;
    const i = el('input', { type: 'checkbox', checked: on, dataset: { fileColours: '1' }, 'aria-label': t('bodies.file_colours') });
    i.addEventListener('change', () => {
      const doc = i.ownerDocument, v = i.checked;
      host.commit(t('bodies.file_colours.undo'), () => { if (v) delete part.fileColours; else part.fileColours = false; });
      doc.querySelector('[data-file-colours]')?.focus({ preventScroll: true });
    });
    return el('div', { className: 'pc-actions', dataset: { fileColoursRow: '1' } }, el('label', { className: 'pc-check', title: t('bodies.file_colours.title') }, i, t('bodies.file_colours')));
  }

  /** The part panel: every body — its name (type to rename; empty = the name from its feature), volume, Hide / Show. */
  function bodiesBlock() {
    const part = host.part;
    const have = new Set((host.regen?.bodies || []).map((b) => b.id));
    const extras = referenceImports(part).filter((q) => !have.has(q.id)).map((q) => ({ id: q.id, name: q.name, volume: q.volume, colour: null, extra: true }));   // a whole imported reference body is no solid of the rebuild: listed from its own triangles
    const bs = [...(host.regen?.bodies || []), ...extras];
    if (!extras.length && !bodiesListed(host.regen)) {   // 0.12: one imported solid with a name or a colour is listed too; else (0.14 MW.175) the whole part's switches
      if (!host.regen?.mesh?.indices?.length) return null;
      return el('div', { className: 'pc-block', dataset: { partLook: '1' } }, sub(t('bodies.look.title')), lookRow(WHOLE_PART, t('bodies.look.part')), fileColoursRow(), resetRow([WHOLE_PART]));
    }
    const lookIds = displayIds(host.regen);
    const hidden = bs.filter((b) => isBodyHidden(part, b.id));
    const rows = bs.map((b) => {
      const off = isBodyHidden(part, b.id);
      const name = el('input', { type: 'text', className: 'pc-input grow', value: word(b.id), maxLength: BODY_NAME_MAX, placeholder: autoBodyLabel(part, b.id),
        title: t('bodies.name.title'), 'aria-label': t('bodies.name.label', { name: word(b.id) }), dataset: { bodyName: b.id } });
      name.addEventListener('change', () => { if (cleanBodyName(name.value) !== word(b.id)) host.commitView(t('bodies.undo.rename'), () => setBodyName(part, b.id, name.value)); });
      const swatch = b.colour ? el('span', { className: 'pc-body-colour', title: b.colour, style: 'display:inline-block;width:1em;height:1em;flex:none;border-radius:3px;border:1px solid var(--ink,#1d232b);background:' + b.colour, dataset: { bodyColour: b.id, colour: b.colour } }) : null;
      const eye = !host.regen?.faceBody ? null : host.btn(off ? t('bodies.show') : t('bodies.hide'), () => {   // an imported solid cannot be hidden yet (the mesh kernel keeps no face-to-body table)
        host.commitView(t(off ? 'bodies.undo.show' : 'bodies.undo.hide'), () => setBodiesHidden(part, [b.id], !off));
        if (!off) host.status(t('bodies.hidden.status', { name: word(b.id) }));
      }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { title: t(off ? 'bodies.show.title' : 'bodies.hide.title'), 'aria-pressed': String(off), dataset: { bodyHide: b.id } });
      // 0.13 MW.16: this body alone as STL, 3MF or STEP (hidden or not; the part's own Export still holds every body)
      const out = !host.exportBody || !host.regen?.faceBody ? null : host.selectInput([['', t('bodies.export.label')], ['stl', 'STL'], ['3mf', '3MF'], ['obj', 'OBJ'], ['glb', 'GLB'], ['ply', 'PLY'], ['step', 'STEP']], '', (v) => { if (v) host.exportBody(b.id, v); out.value = ''; });
      if (out) { out.title = t('bodies.export.title', { name: word(b.id) }); out.setAttribute('aria-label', t('bodies.export.title', { name: word(b.id) })); out.dataset.bodyExport = b.id; }
      const look = lookIds.includes(b.id) ? lookRow(b.id, word(b.id)) : null;   // an imported solid with no face-to-body table: not offered, as Hide is not
      // 0.14 MW.248: the reference mark, with its tag
      let ref = null;
      if (host.regen?.faceBody || importSolid(b.id)) {
        const on = isReference(b.id), i = el('input', { type: 'checkbox', checked: on, dataset: { bodyRef: b.id }, 'aria-label': t('refbody.label', { name: word(b.id) }) });
        i.addEventListener('change', () => { const had = i.ownerDocument.activeElement === i, doc = i.ownerDocument; setReference(b.id, i.checked); if (had) doc.querySelector(`[data-body-ref="${b.id}"]`)?.focus({ preventScroll: true }); });
        ref = el('div', { className: 'pc-body-look', dataset: { bodyRefRow: b.id } }, el('label', { className: 'pc-check', title: t('refbody.title') }, i, t('refbody.check')),
          on ? el('span', { className: 'pc-chip', dataset: { bodyRefTag: b.id } }, el('i', { className: 'bi bi-box-seam', 'aria-hidden': 'true' }), ' ' + t('refbody.tag')) : null);
      }
      // 0.14 MW.248: a reference body from an imported file is selected from its row (it is picked in the view too) and a whole imported one can be deleted
      const isRefImp = importReferenceIds(part).has(b.id);
      const sel = !isRefImp || !host.selectReference ? null : host.btn(t('refbody.select'), () => host.selectReference(b.id), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { title: t('refbody.select.title', { name: word(b.id) }), dataset: { bodySelect: b.id } });
      const imp = importSolid(b.id);
      const del = !isRefImp || !host.deleteImport || !imp || imp.f.reference !== true ? null : host.btn(t('refbody.delete'), () => host.deleteImport(imp.f.id), 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm', { title: t('refbody.delete.title', { name: word(b.id) }), dataset: { bodyDelete: b.id } });
      return el('li', { className: [off ? 'is-hidden' : '', host.focus === b.id ? 'is-focus' : '', host.selectedReference === b.id ? 'is-focus' : ''].join(' ').trim(), dataset: { bodyRow: b.id, ...(isRefImp ? { bodyRefImport: '1' } : {}) } }, swatch, name, el('span', { className: 'pc-muted' }, t('bodies.volume', { v: V.fmt(b.volume, 1) })), eye, out, ref, sel, del, look);
    });
    // 0.13 ORS4.45: leave the hidden bodies out of STL, 3MF and STEP (off by default: every body is exported)
    const leave = bs.length < 2 || !host.regen?.faceBody ? null : el('div', { className: 'pc-actions' }, host.check(t('bodies.export_visible'), part.exportVisibleOnly === true, (v) => host.commitView(t('bodies.undo.export_visible'), () => { if (v) part.exportVisibleOnly = true; else delete part.exportVisibleOnly; })), el('p', { className: 'pc-note' }, t('bodies.export_visible.note')));
    const stepping = bs.length < 2 || !host.regen?.faceBody ? null : el('div', { className: 'pc-actions' }, el('p', { className: 'pc-note' }, t('bodies.step.note')), host.check(t('bodies.step.hidden_too'), host.stepHidden, (v) => { host.stepHidden = v; }));
    if (stepping) stepping.querySelector('input').dataset.stepHidden = '1';
    const solidNote = bs.some((b) => importSolid(b.id) && isReference(b.id) && importSolid(b.id).f.reference !== true) ? [el('p', { className: 'pc-note', dataset: { bodyRefSolid: '1' } }, t('refbody.solid.note'))] : [];
    const joined = [...solidNote, ...joinWords().map((words) => el('p', { className: 'pc-note', dataset: { bodyRefJoined: '1' } }, words))];
    return el('div', { className: 'pc-block' }, sub(t('bodies.title', { n: bs.length })), el('ul', { className: 'pc-list', dataset: { bodyList: '1' } }, ...rows), ...joined, fileColoursRow(), resetRow(lookIds), stepping, leave,
      hidden.length ? el('div', { className: 'pc-actions' }, el('p', { className: 'pc-note' }, t('bodies.hidden.note', { n: hidden.length })),
        host.btn(t('bodies.show_all'), () => host.commitView(t('bodies.undo.show_all'), () => setBodiesHidden(part, hidden.map((b) => b.id), false)), 'pc-btn btn-line btn-xs-cc', { dataset: { bodyShowAll: '1' } })) : null);
  }

  return { create, panel, extra, onPick, cancel, pickBtn, bodiesBlock, hasFileColours, bodiesBefore, step, hideFocus, endStep, setReference, isReference, joinWords, get slot() { return slot; }, clearIfGone() { if (slot && !P.featureById(host.part, slot.id)) slot = null; } };
}
