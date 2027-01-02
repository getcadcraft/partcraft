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
import { deformWords } from './deform-words.js';   // 0.16 MW.1625
import { CHOICES, choiceOf, pickedWhy } from './export-pick.js';   // MW.1281
import { hasFaces } from './pattern-faces-file.js';   // 0.16 MW.1329
import { sketchNoPick, setSketchNoPick } from './nopick.js';   // 0.14 MW.551
import * as P from './part.js';
import { RIB_DRAFT_AT, RIB_DRAFT_MAX } from './rib.js';   // MW.1478
import { wrapFromLine, syncBend } from './deform-body.js';   // 0.16 MW.1094
import * as V from './vec.js';
import { edgeRef, faceRef, refForName } from './brep.js';
import { faceRefAt } from './kernel.js';
import { frameOf, unmove, FRAME_NUMBERS, BODY_LABELS, bodyLabel, autoBodyLabel, cleanBodyName, setBodyName, setBodiesHidden, invertHiddenPlan, invertBodiesHidden, isBodyHidden, BODY_NAME_MAX, setBodyDisplay, resetBodyDisplay, hasDisplay, bodiesListed, displayIds, stepIds, stepNext, WHOLE_PART, OPACITY_MIN, isReferenceBody, setBodyReference, referenceIds, mixedJoins, joinedWith, SPLIT_MAX_PIECES, SPLIT_JOIN_DEFAULTS, exportView, isShapeLocked, lockedIds, setShapeLock, setBodyMaterial, isWeldBody, WELD_NUMBERS, WELD_STITCH_NUMBERS, WELD_STITCH_DEFAULTS, WELD_SPOT_NUMBERS, WELD_SPOT_DEFAULTS, WELD_SEAM_NUMBERS, WELD_SEAM_DEFAULTS, WELD_FLARE_NUMBERS, WELD_FLARE_DEFAULTS, WELD_PROJ_NUMBERS, WELD_PROJ_DEFAULTS, projUses, WELD_STUD_NUMBERS, WELD_PLUG_DEFAULTS, WELD_PLUG_KEYS, WELD_PICK_DEFAULTS, WELD_ALONG_DEFAULTS, WELD_MAX_PICKS, WELD_MAX_OFF, WELD_MAX_PASSES, OFFSET_MAX, combineOpts, cleanCombineOpts, COMBINE_TOL_MAX, sharedFaces, combineTargets, copyTargetLook, newOriginals } from './bodies.js';
import { renameInRow } from './tree-keys.js';   // 0.16 MW.1542
import { bodyRows, weighPart, ownMaterial, hasBodyMaterials } from './body-material.js';   // 0.15 MW.798: a body's own material
import { MATERIALS, presetOf } from './bom.js';
import { loadCards, partMaterial, findCard, shelf, libTitle } from './own-materials.js';
import { cardMark } from './own-materials-ui.js';
import { massText } from './drawing-mass.js';
import { fitWords } from './object-fit-words.js';
import { referenceImports, importReferenceIds, isBoardLayer, boardLayers } from './refimport.js';   // 0.14 MW.248: imported reference bodies
import { t } from './i18n.js';
import { bodyMesh as bodyTriangles } from './bodies.js';   // 0.16 MW.1152
import { previewCombine, makeAsker, PREVIEW_MS } from './combine-preview.js';
import { installSnapMarks, markWords } from './snap-marks-ui.js';   // 0.16 MW.1327
import * as THREE from 'three';
import { dragStep, takeNotch } from './drag-wheel.js';   // 0.16 MW.1307
import { TransformControls } from 'three/addons/controls/TransformControls.js';   // 0.15 MW.875: the turn ring of a Move body
import { PANEL_DIRS, dirKey, newStep, stepFromFace, moved, cutRows, cutCsv } from './panels.js';   // 0.14 MW.427
import { exactWhy as ocWhy } from './exact-client.js';
import { loosePoints } from './sketch.js';
import { orderJoints, moveJoint, orderCsv } from './weld-order.js';   // 0.16: the welding order
import { wa } from './weld-path-words.js';   // MW.1690
import { WELD_PROCESSES } from './weld-process.js';   // 0.16: the welding process
import * as PU from './part-units.js';
import { findCurve } from './path-joined.js';   // 0.15: a Surfaces curve as a Path pattern's path
import { FILL_MAX_SURFACES, surfaceItems, shownSurfaces, findSurface, surfaceRef } from './fill-surfaces.js';   // 0.15

export const BODY_TYPES = new Set(Object.keys(BODY_LABELS));
export const BODY_ICONS = { separate: 'columns-gap', offsetbody: 'arrows-angle-expand', boundaryfill: 'bounding-box-circles', slidepocket: 'box-arrow-in-right', combine: 'union', movebody: 'arrows-move', scalebody: 'aspect-ratio', pathpattern: 'bezier', split: 'layout-split', removebody: 'eraser', envelope: 'bounding-box', cells: 'grid-1x2', web: 'diagram-2', panels: 'layers', weld: 'lightning' };
export const BODY_MENU = ['combine', 'offsetbody', 'slidepocket', 'movebody', 'scalebody', 'pathpattern', 'split', 'removebody', 'envelope', 'cells', 'web', 'panels', 'weld', 'separate'];
const SOLID = new Set(['extrude', 'revolve', 'hole', 'lpattern', 'cpattern', 'pointpattern', 'mirror', 'import', 'sweep', 'pipe', 'loft', 'toolgroove', 'member', 'generated', 'addonfeature']);
const combineOptions = () => [['join', t('ui.bodies.combine.join')], ['cut', t('ui.bodies.combine.cut')], ['intersect', t('ui.bodies.combine.intersect')]];
const moveOptions = () => [['translate', t('ui.bodies.move.translate')], ['points', t('ui.bodies.move.points')], ['rotate', t('ui.bodies.move.rotate')], ['align', t('ui.bodies.move.align')], ['frames', t('ui.bodies.move.frames')], ['space', t('ui.bodies.move.space')]];
const frameKinds = () => [['corner', t('ui.bodies.frame.corner')], ['face', t('ui.bodies.frame.face')], ['points', t('ui.bodies.frame.points')]];
/** What the status line asks for next while a frame is picked: [how][clicks made]. */
const FRAME_STEPS = { corner: ['ui.bodies.frame.step.corner1', 'ui.bodies.frame.step.corner2'], face: ['ui.bodies.frame.step.face1', 'ui.bodies.frame.step.face2'], points: ['ui.bodies.frame.step.points1', 'ui.bodies.frame.step.points2', 'ui.bodies.frame.step.points3'] };
const TRIADS = 'movebody-frames';
const RING = 'movebody-ring';
/** The status line that asks for a click into a slot of kind `kind` (body, point, axis, plane, pathEdge). */
const SLOT_PROMPTS = { line: 'ui.bodies.arm.line', body: 'ui.bodies.arm.body', point: 'ui.bodies.arm.point', axis: 'ui.bodies.arm.axis', plane: 'ui.bodies.arm.plane', pathEdge: 'ui.bodies.arm.path_edge', wrap: 'deform.ui.wrap.armed', size: 'ui.bodies.arm.size', fixedFace: 'ui.bodies.arm.fixed_face', sidesRef: 'ui.bodies.arm.sides_ref' };

export function installBodiesUI(host) {
  const { el } = host;
  /** The words when bodies cannot be built now: "not built yet" in a build with no exact kernel and no add-on, else the Exact Solids line. */
  const exactWhy = (what, otherwise) => (host.exactSolidsListed ? otherwise : ocWhy(what, otherwise));
  let slot = null;   // { id, key, kind } (a frame pick adds { how, picks })
  const hows = new Map();   // 0.14 MW.183: the last way chosen to pick each frame
  // 0.16 MW.1327: Move body's snap marks (snap-marks-ui.js); `marksStale` takes them down when a redraw of the panel does not ask for them again
  let marksStale = false;
  const snap = installSnapMarks({
    el, status: (...a) => host.status(...a), view: () => host.view, regen: () => host.regen, slot: () => slot, moveOf: (f) => moveOf(f), bodiesBefore: (f) => bodiesBefore(f), ringHover: () => !!ring?.tc?.axis || !!ring?.tc?.dragging,
    feature: (id) => P.featureById(host.part, id), alive: (f) => host.canStep && host.sel?.kind === 'feature' && host.sel.id === f.id,
    setFeature: (f, label, fn) => host.setFeature(f.id, label, fn),
  });
  const set = (f, label, fn) => (draft && f === draft.f ? draftSet(fn) : host.setFeature(f.id, label, f.type !== 'combine' ? fn : (g) => {   // 0.16 MW.1152: the Combine draft is not in the part
    const before = structuredClone(g); fn(g); copyTargetLook(host.part, g, newOriginals(before, g), host.regen);   // MW.1779
  }));
  const nameOf = (id) => P.featureById(host.part, id)?.name || t('ui.bodies.deleted_feature');
  const word = (id) => bodyLabel(host.part, id);
  /** 0.16 MW.1188: Combine's Options fold (closed): Tolerance, Merge faces of the result, Tools all at once / one at a time. Written only when not the default. */
  const optsOpen = new Set();
  let sayNext = null;   // MW.1468: { id (null = the step just applied), was: the build before the change }
  /** 0.16 MW.1468: what a build did about shared faces, and how long the Combine took. */
  function sharedWords(did) {
    const secs = (Math.max(10, did.ms) / 1000).toFixed(did.ms < 10000 ? 2 : 1);   // never '0.00 s'
    const words = [t(`ui.bodies.combine.did_${did.how}`, { secs })];
    if (did.mode === 'identical' && did.unmatched > 0) words.push(t('ui.bodies.combine.did_unmatched', { n: did.unmatched }));
    return words.join(' ');
  }
  function combineOptionsFold(f) {
    const o = combineOpts(f), r = host.regen?.results.get(f.id);
    const exactSolids = !!host.regen?.krn;   // the Exact Solids engine built the part: it builds a combine exactly and has no tolerance
    const write = (label, fn) => set(f, label, (g) => { const next = { ...(g.opts || {}) }; fn(next); const c = cleanCombineOpts(next); if (c) g.opts = c; else delete g.opts; });
    const tol = el('input', { type: 'text', className: 'pc-input', id: 'pc-f' + Math.random().toString(36).slice(2, 8), inputMode: 'decimal', autocomplete: 'off', spellcheck: false, value: o.tol > 0 ? String(o.tol) : '', dataset: { combineTol: '' } });
    tol.placeholder = t('ui.bodies.combine.tol_auto');
    if (exactSolids) { tol.disabled = true; tol.title = t('ui.bodies.combine.tol_off'); }
    tol.addEventListener('change', () => {
      const raw = tol.value.trim().replace(',', '.');
      const v = raw === '' ? 0 : Number(raw);
      if (!Number.isFinite(v) || v < 0 || v > COMBINE_TOL_MAX) { host.status(t('app.input.number_from_to', { min: 0, max: COMBINE_TOL_MAX })); tol.value = o.tol > 0 ? String(o.tol) : ''; return; }
      write(t('ui.bodies.combine.tol'), (n) => { if (v > 0) n.tol = v; else delete n.tol; });
    });
    // MW.1309: three levels; cleanCombineOpts writes 'all' as the file wrote the MW.1188 tick
    const merge = host.selectInput([['off', t('ui.bodies.combine.merge_off')], ['flat', t('ui.bodies.combine.merge_flat')], ['all', t('ui.bodies.combine.merge_all')]], o.merge || 'off', (v) => write(t('ui.bodies.combine.merge'), (n) => { if (v === 'off') delete n.merge; else n.merge = v; }));
    merge.dataset.combineMerge = '';
    const shared = host.selectInput([['full', t('ui.bodies.combine.shared_full')], ['surface', t('ui.bodies.combine.shared_surface')], ['identical', t('ui.bodies.combine.shared_identical')]], sharedFaces(f) || 'full', (v) => {
      if (!(draft && f === draft.f)) sayNext = { id: f.id, was: host.regen };   // the status line says what the next build did
      set(f, t('ui.bodies.combine.shared'), (g) => { if (v === 'full') delete g.shared; else g.shared = v; });
    });
    shared.dataset.combineShared = '';
    if (!host.bodiesOk) { shared.disabled = true; shared.title = t('ui.bodies.combine.shared_needs'); }
    const each = host.selectInput([['all', t('ui.bodies.combine.tools_all')], ['each', t('ui.bodies.combine.tools_each')]], o.each ? 'each' : 'all', (v) => write(t('ui.bodies.combine.tools_mode'), (n) => { if (v === 'each') n.each = true; else delete n.each; }));
    each.dataset.combineEach = '';
    const grid = [...host.field(t('ui.bodies.combine.tol'), tol), el('span', { className: 'span pc-muted', dataset: { combineTolNote: '' } }, t(exactSolids ? 'ui.bodies.combine.tol_off' : 'ui.bodies.combine.tol_note')),
      ...host.field(t('ui.bodies.combine.merge'), merge), el('span', { className: 'span pc-muted' }, t('ui.bodies.combine.merge_levels_note')),
      // 0.16 MW.1468
      ...host.field(t('ui.bodies.combine.shared'), shared), el('span', { className: 'span pc-muted', dataset: { combineSharedNote: '' } }, t(!host.bodiesOk ? 'ui.bodies.combine.shared_needs' : exactSolids ? 'ui.bodies.combine.shared_note_solids' : 'ui.bodies.combine.shared_note')),
      ...host.field(t('ui.bodies.combine.tools_mode'), each), el('span', { className: 'span pc-muted' }, t('ui.bodies.combine.tools_note'))];
    // the report: what the last build used (the figure is always said)
    const info = r && r.status === 'ok' ? r.info?.combine : null;
    const lines = [];
    const did = r && r.status === 'ok' && sharedFaces(f) ? r.info?.shared : null;   // MW.1468
    if (did) lines.push(sharedWords(did));
    if (sayNext && host.regen && host.regen !== sayNext.was && (sayNext.id === null || sayNext.id === f.id) && r?.status === 'ok' && r.info?.shared) {
      const words = sharedWords(r.info.shared); sayNext = null;
      setTimeout(() => host.status(words), 0);
    }
    if (info) {
      if (info.tol > 0) lines.push(t('ui.bodies.combine.used_tol', { tol: info.tol }));
      else if (info.tolAsked > 0) lines.push(t('ui.bodies.combine.used_off', { tol: info.tolAsked }));
      if (info.merge && !exactSolids) lines.push(t(info.merge === 'flat' ? 'ui.bodies.combine.used_merged_flat' : 'ui.bodies.combine.used_merged'));
      if (info.each) lines.push(t('ui.bodies.combine.used_each'));
    }
    // MW.1309: the Exact Solids engine unites faces of one surface in the boolean itself, whatever the level says
    if (exactSolids && r && r.status === 'ok') lines.push(t('ui.bodies.combine.always_merges'));
    const fold = el('details', { className: 'span pc-combine-opts', open: optsOpen.has(f.id) || undefined, dataset: { combineOpts: '' }, ontoggle: (e) => { if (e.target.open) optsOpen.add(f.id); else optsOpen.delete(f.id); } },
      el('summary', {}, t('ui.bodies.combine.opts')), el('div', { className: 'pc-props' }, ...grid),
      ...lines.map((x) => el('p', { className: 'pc-note', dataset: { combineReport: '' } }, x)));
    return fold;
  }
  /** Body ids there just before feature f (or at the end when f is null). */
  function bodiesBefore(f) {
    const r = host.regen;
    if (!r?.results) return [];
    const feats = host.part.features;
    const end = f && !(draft && f === draft.f) ? P.indexOf(host.part, f.id) : feats.length;
    for (let i = end - 1; i >= 0; i--) { const x = r.results.get(feats[i].id); if (x && x.status === 'ok' && Array.isArray(x.bodies)) return x.bodies; }
    return [];
  }
  const vol = (id) => host.regen?.bodies?.find((b) => b.id === id)?.volume;
  const isSlot = (f, key) => slot && slot.id === f.id && slot.key === key;
  function arm(f, key, kind) {
    if (isSlot(f, key) && slot.auto) { delete slot.auto; host.renderProps(); host.focusStage(); return; }   // 0.16 MW.1327: the button of a slot that armed itself keeps it armed
    if (isSlot(f, key)) { slot = null; host.status(''); host.renderProps(); return; }
    if (!host.bodiesOk && f.type !== 'deform' && !(f.type === 'boundaryfill' && kind === 'plane')) { host.status(exactWhy(t('kernel.what.pick'), t('ui.bodies.pick_needs_exact'))); return; }   // 0.15 MW.614: a Deform's curve picks edges on the mesh kernel too
    slot = { id: f.id, key, kind };
    host.status(t(SLOT_PROMPTS[kind], { name: f.name }), true);
    host.renderProps();
    host.focusStage();
  }
  const pickBtn = (f, key, kind, label = t('ui.bodies.pick')) => host.btn(isSlot(f, key) && !slot.auto ? t('ui.bodies.picking_cancel') : label, () => arm(f, key, kind), isSlot(f, key) ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { bslot: key } });
  const row = (label, ...kids) => [el('span', { className: 'k' }, label), el('span', { className: 'v pc-slot' }, ...kids)];
  const sub = (text) => el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, text);

  // ---------------------------------------------------------------- words
  function pointWords(r) {
    if (!r) return t('ui.bodies.words.none');
    if (r.kind === 'fixed') return '(' + r.p.map((v) => V.fmt(v, 3)).join(', ') + ')';
    if (r.kind === 'ref') return nameOf(r.feature);
    if (r.kind === 'mark') {   // 0.16 MW.1327: what the point is, then what it is on
      const on = r.face ? host.faceWords(r.face.name) : r.edge ? t('ui.bodies.mark.between', { a: host.faceWords(r.edge.faces[0]), b: host.faceWords(r.edge.faces[1]) }) : (r.bodies || []).map(word).join(', ');
      return t('ui.bodies.mark.words', { mark: markWords(r.mark), on });
    }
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
  const moveOf = (f) => { const r = host.regen?.results.get(f.id); return r && r.status !== 'error' ? r.move || null : null; };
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
  // ---------------------------------------------------------------- the turn ring of a Move body about an axis (0.15 MW.875)
  let ring = null;   // { tc, proxy, off, timer }
  function clearRing() {
    if (!marksStale) { marksStale = true; queueMicrotask(() => { if (marksStale) { marksStale = false; snap.clear(); } }); }   // 0.16 MW.1327: this runs at the start of every redraw of the panel
    const r = ring;
    if (!r) return;
    ring = null;
    clearTimeout(r.timer);
    window.removeEventListener('keydown', r.key); window.removeEventListener('keyup', r.key);
    r.unwheel?.();
    if (r.tc) { r.tc.detach(); r.tc.dispose(); r.proxy.removeFromParent(); host.view.controls.enabled = true; host.view?.setOverlay?.(RING, null); }
  }
  /** One ring round the axis the Move body turns about (its line, or the line through the two picked points); a drag sets the angle, the typed box follows, 15° steps, Shift is free. */
  function showRing(f, input, tries = 24) {
    clearRing();
    const view = host.view;
    if (!view?.setOverlay || !view.camera || !view.canvas) return;
    const mv = moveOf(f), ax = mv?.axis;
    const r = ring = { tc: null, proxy: null, timer: 0, key: null };
    if (!ax) { if (tries > 0) r.timer = setTimeout(() => { if (ring === r) showRing(f, input, tries - 1); }, 250); return; }   // the build has not answered yet
    const proxy = new THREE.Object3D();
    proxy.position.set(ax.o[0], ax.o[1], ax.o[2]);
    proxy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(ax.d[0], ax.d[1], ax.d[2]).normalize());
    proxy.updateMatrixWorld(true);
    view.scene.add(proxy);
    const tc = new TransformControls(view.camera, view.canvas);
    tc.setMode('rotate'); tc.setSpace('local'); tc.showX = false; tc.showY = false; tc.showZ = true;
    tc.setSize(0.9); tc.setRotationSnap(Math.PI / 12);
    tc.attach(proxy);
    tc.getHelper().userData.proxy = proxy;   // where the ring sits (read by the browser test)
    tc.getHelper().userData.moveRing = f.id;
    view.setOverlay(RING, tc.getHelper());
    Object.assign(r, { tc, proxy });
    r.key = (e) => { if (e.key === 'Shift') tc.setRotationSnap(e.type === 'keydown' ? null : Math.PI / 12); };   // Shift: any angle
    window.addEventListener('keydown', r.key); window.addEventListener('keyup', r.key);
    const q0 = new THREE.Quaternion(), qd = new THREE.Quaternion();
    let base = 0, last = 0, drag = false, extra = 0, put = false;   // extra: the wheel's degrees while the ring is held (MW.1307)
    const held = {};
    const show = () => {
      const v = base + deg(last) + extra;
      if (input) input.value = String(+v.toFixed(6));
      host.status(t('mw875.ring.live', { deg: String(+v.toFixed(2)) }), true);
    };
    const onWheel = (e) => {
      if (!drag) return;
      const n = takeNotch(held, e);
      if (!n) return;
      view.skipPick = true;   // the pointer may never move: its release must not pick (and drop the step)
      extra = Number((extra + n * dragStep({ kind: 'angle', shift: e.shiftKey, ctrl: e.ctrlKey })).toFixed(6));
      show();
    };
    const onEsc = (e) => {
      if (e.key !== 'Escape' || !drag) return;
      e.preventDefault(); e.stopImmediatePropagation();
      put = true; extra = 0;
      tc.reset();
      tc.pointerUp({ button: 0 });
      if (input) input.value = String(+base.toFixed(6));
    };
    window.addEventListener('wheel', onWheel, { capture: true, passive: false }); window.addEventListener('keydown', onEsc, true);
    r.unwheel = () => { window.removeEventListener('wheel', onWheel, { capture: true }); window.removeEventListener('keydown', onEsc, true); };
    const read = () => {
      qd.copy(q0).invert().multiply(proxy.quaternion);
      const a = 2 * Math.atan2(qd.z, qd.w), w = ((a - last + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;   // keep counting past 180°
      last += w;
      return last;
    };
    const deg = (a) => Math.round(a * 180 / Math.PI * 1e9) / 1e9;
    tc.addEventListener('dragging-changed', (e) => {
      view.controls.enabled = !e.value;
      drag = e.value;
      if (e.value) { q0.copy(proxy.quaternion); base = Number(f.angle) || 0; last = 0; extra = 0; put = false; held.acc = 0; }
    });
    tc.addEventListener('change', () => view.render());
    tc.addEventListener('objectChange', () => {
      if (!drag) return;
      read();
      show();
    });
    tc.addEventListener('mouseUp', () => {
      if (put) { put = false; return; }
      const v = base + deg(read()) + extra;
      setTimeout(() => { if (ring === r && Math.abs(v - base) > 1e-9) set(f, t('mw875.ring.undo'), (g) => { g.angle = v; }); }, 0);
    });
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
  function keepReferenceTools(g) { if (g.type === 'combine' && g.op !== 'join' && g.tools.some((id) => isReferenceBody(host.part, id))) g.keep = true; keepLockedTools(g); }

  // ---------------------------------------------------------------- shape lock (0.15 MW.678)
  /** A shape-locked body used as a tool is kept, whatever the operation: using it up would take it away. */
  function keepLockedTools(g) { if (g.type === 'combine' && g.tools.some((id) => isShapeLocked(host.part, id))) g.keep = true; }
  /** Grey out the locked bodies in a list of bodies a tool is pointed at ('' = every body, greyed when any is locked). */
  function lockOptions(sel, all = false) {
    for (const o of sel.options) {
      if (o.value && isShapeLocked(host.part, o.value)) { o.disabled = true; o.textContent = t('bodies.locked.option', { name: o.textContent }); o.title = t('bodies.locked.tip'); }
      else if (all && !o.value && lockedIds(host.part).some((id) => [...sel.options].some((x) => x.value === id))) { o.disabled = true; o.title = t('bodies.locked.tip'); }
    }
    return sel;
  }
  /** Lock or unlock a body's shape (one undo step of the view kind): { on }, or null when there is no such body. */
  function setLock(id, on) {
    if (!host.regen?.faceBody || !host.regen.bodies?.some((b) => b.id === id)) return null;
    host.commitView(t(on ? 'bodies.locked.undo.lock' : 'bodies.locked.undo.unlock'), () => setShapeLock(host.part, [id], on));
    host.status(t(on ? 'bodies.locked.done' : 'bodies.locked.undone', { name: word(id) }), true);
    return { on };
  }
  function lockButton(id) {
    const on = isShapeLocked(host.part, id);
    return host.btn(t(on ? 'bodies.locked.unlock' : 'bodies.locked.lock'), () => { setLock(id, !on); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm',
      { title: t(on ? 'bodies.locked.unlock_title' : 'bodies.locked.lock_title', { name: word(id) }), 'aria-pressed': String(on), dataset: { bodyLock: id } });
  }
  const lockIcon = (id) => (isShapeLocked(host.part, id) ? el('span', { className: 'pc-chip', title: t('bodies.locked.tip'), dataset: { bodyLockTag: id } }, el('i', { className: 'bi bi-lock-fill', 'aria-hidden': 'true' }), ' ' + t('bodies.locked.tag')) : null);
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
    if (!f || f.type !== 'import' || !f.mesh || (f.op || 'add') !== 'add' || isBoardLayer(f)) return null;   // MW.1345: a board layer stays apart (no Reference body tick)
    const k = m[2] ? +m[2] - 1 : 0;
    return f.reference === true || (Array.isArray(f.solids) && k < f.solids.length) ? { f, k } : null;
  }
  /** What the part panel says of joins that made a normal body out of a reference body. */
  const joinWords = () => mixedJoins(host.part, host.regen).map((j) => t('refbody.joined', { feature: nameOf(j.feature) }));

  // ---------------------------------------------------------------- body checkboxes
  function bodyChecks(f, key, { except = null, label = t('ui.bodies.bodies') } = {}) {
    const ids = bodiesBefore(f).filter((id) => (Array.isArray(except) ? !except.includes(id) : id !== except));
    const cur = new Set(f[key] || []);
    const gone = [...cur].filter((id) => !ids.includes(id));
    const boxes = [...ids, ...gone].map((id) => {
      const v = vol(id);
      const locked = (f.type === 'scalebody' || f.type === 'removebody' || f.type === 'offsetbody' || f.type === 'separate' || f.type === 'deform') && key === 'bodies' && isShapeLocked(host.part, id);   // MW.678: moving, copying and tool use stay open
      const c = host.check(gone.includes(id) ? t('ui.bodies.gone', { name: word(id) }) : v !== undefined ? t('ui.bodies.with_volume', { name: word(id), v: V.fmt(v, 1) }) : word(id), cur.has(id), (on) => set(f, label, (g) => { g[key] = on ? [...(g[key] || []).filter((x) => x !== id), id] : (g[key] || []).filter((x) => x !== id); if (on && key === 'tools') keepReferenceTools(g); if (g.type === 'deform' && !g.bodies.length) delete g.bodies; }));
      c.dataset.body = id;
      if (locked && !cur.has(id)) { c.querySelector('input').disabled = true; c.title = t('bodies.locked.tip'); c.dataset.locked = '1'; }
      return c;
    });
    return el('div', { className: 'pc-block' }, sub(label), boxes.length ? el('div', { className: 'pc-checks', dataset: { bodies: key } }, ...boxes) : el('p', { className: 'pc-muted' }, t('ui.bodies.none_before')),
      el('div', { className: 'pc-actions' }, pickBtn(f, key, 'body', t('ui.bodies.pick_in_view'))));
  }

  /** 0.16 MW.1625: the tick list of a Deform that wraps: the bodies wrapped together. null when the part has one body and none is named. */
  function wrapList(f) {
    if (bodiesBefore(f).length < 2 && !f.bodies?.length) return null;
    const block = bodyChecks(f, 'bodies', { label: deformWords('deform.ui.bodies') });
    block.dataset.wrapBodies = '1';
    block.append(el('p', { className: 'pc-note' }, deformWords('deform.ui.bodies.note')));
    return block;
  }

  // ---------------------------------------------------------------- weld beads (0.15)
  let weldDoc = null;   // the document the Earlier / Later buttons were last pressed in (the panel may be in its own window)
  /** The panel is drawn again after every change: focus goes back to the same button of the same joint, not the same place. */
  function keepWeldFocus(f) {
    const a = (weldDoc || globalThis.document)?.activeElement, move = a?.dataset?.weldMove;
    if (!move || a.dataset.weldStep !== f.id) return;
    const doc = a.ownerDocument, key = a.dataset.weldKey;
    queueMicrotask(() => [...doc.querySelectorAll('[data-weld-move]')].find((b) => b.dataset.weldStep === f.id && b.dataset.weldMove === move && b.dataset.weldKey === key)?.focus({ preventScroll: true }));
  }
  /** One step earlier or later, as one Undo step. */
  function moveWeld(f, joints, key, by) {
    const next = moveJoint(f.order, joints, key, by, WELD_MAX_OFF);
    if (!next) return;
    const from = orderJoints(joints, f.order).findIndex((J) => J.key === key) + 1;
    set(f, t(by < 0 ? 'ui.bodies.weld.earlier' : 'ui.bodies.weld.later'), (g) => { g.order = next; });
    host.status(t('ui.bodies.weld.moved', { from, to: from + by }), true);
  }
  function saveWeldOrder(f, joints) {
    const u = PU.current(), unit = u?.unit === 'ftin' ? 'in' : PU.markOf();
    const size = (J) => (J.kind === 'plug' ? 'Ø' + PU.num(J.diameter) : J.kind === 'slot' ? PU.num(J.width) + ' x ' + PU.num(J.slot) : J.kind === 'stud' ? 'Ø' + PU.num(J.diameter) + ' x ' + PU.num(J.stud) : J.kind === 'flarebevel' || J.kind === 'flarev' ? PU.num(J.fill) : J.kind === 'fillet' ? PU.num(f.leg) : J.kind === 'lap' ? PU.num(f.projections ? (f.projShape === 'oval' ? f.projLength : f.projDiameter) : f.seam ? f.seamWidth : f.spotDiameter) : PU.num(f.width) + ' x ' + PU.num(f.height));
    const rows = orderJoints(joints, f.order).filter((J) => !J.refused && (!(f.spots || f.seam || f.projections) || J.kind === 'lap')).map((J, i) => (J.kind === 'path' ? { n: i + 1, kind: wa('mw1690.kind'), a: '', b: '', length: PU.num(J.length), size: f.alongShape === 'triangle' ? wa('mw1690.size_triangle', { d: PU.num(f.leg) }) : wa('mw1690.size_round', { d: PU.num(f.alongD) }), ...(f.process ? { process: t('ui.bodies.weld.process_' + f.process) } : {}) } : { n: i + 1, kind: t(J.kind === 'plug' ? 'ui.bodies.weld.kind_plug' : J.kind === 'slot' ? 'ui.bodies.weld.kind_slot' : J.kind === 'stud' ? 'ui.bodies.weld.kind_stud' : J.kind === 'flarebevel' ? 'ui.bodies.weld.kind_flarebevel' : J.kind === 'flarev' ? 'ui.bodies.weld.kind_flarev' : J.kind === 'fillet' ? 'ui.bodies.weld.kind_fillet' : J.kind === 'lap' ? (f.projections ? 'ui.bodies.weld.kind_proj' : f.seam ? 'ui.bodies.weld.kind_seam' : 'ui.bodies.weld.kind_lap') : 'ui.bodies.weld.kind_edge'), a: word(J.bodies[0]), b: word(J.bodies[1]), length: J.overlap || f.plug ? '' : PU.num(J.length), size: size(J), ...(f.process ? { process: t('ui.bodies.weld.process_' + f.process) } : {}) }));
    const words = { n: t('ui.bodies.weld.col_number'), kind: t('ui.bodies.weld.col_kind'), a: t('ui.bodies.weld.col_body1'), b: t('ui.bodies.weld.col_body2'), length: t('ui.bodies.weld.col_length', { unit }), size: t('ui.bodies.weld.col_size', { unit }), process: t('ui.bodies.weld.process') };
    host.saveText(t('ui.bodies.weld.csv_file', { name: host.fileBase() }), orderCsv(rows, words), 'text/csv;charset=utf-8');
  }
  /** The sketch a new projection weld takes its points from: the last one before the step with loose points that no other step is drawn from. */
  function pointSketch(f) {
    const used = new Set(host.part.features.filter((g) => typeof g.sketch === 'string').map((g) => g.sketch));
    const with_ = host.part.features.slice(0, P.indexOf(host.part, f.id)).filter((g) => g.type === 'sketch' && loosePoints(g.sketch).some((p) => !p.construction));
    return (with_.filter((g) => !used.has(g.id)).at(-1) || with_.at(-1))?.id || '';
  }
  /** Projection welds: the sketch of the places, the shape and its sizes. A size the shape cannot have is refused in words. */
  function projFields(f, grid) {
    const sks = host.part.features.slice(0, P.indexOf(host.part, f.id)).filter((g) => g.type === 'sketch');
    const from = host.selectInput([...(!f.projSketch ? [['', t('ui.bodies.weld.proj_no_choice')]] : sks.some((g) => g.id === f.projSketch) ? [] : [[f.projSketch, t('ui.bodies.gone', { name: nameOf(f.projSketch) })]]), ...sks.map((g) => [g.id, g.name])], f.projSketch || '', (v) => set(f, t('ui.bodies.weld.proj_sketch'), (g) => { g.projSketch = v; }));
    from.dataset.weldProjSketch = '1';
    grid.push(...host.field(t('ui.bodies.weld.proj_sketch'), from));
    const shape = host.selectInput([['round', t('ui.bodies.weld.proj_round')], ['ring', t('ui.bodies.weld.proj_ring_shape')], ['oval', t('ui.bodies.weld.proj_oval')]], f.projShape, (v) => {
      set(f, t('ui.bodies.weld.proj_shape'), (g) => { g.projShape = v; });
    });
    shape.dataset.weldProjShape = '1';
    grid.push(...host.field(t('ui.bodies.weld.proj_shape'), shape));
    for (const [k, key, min, max] of WELD_PROJ_NUMBERS) {
      if (!projUses(f.projShape, k)) continue;
      grid.push(...host.field(t(key), host.numInput(f[k], (v) => {
        const x = Math.min(max, Math.max(min, v)), now = { ...f, [k]: x };
        const no = f.projShape === 'ring' && !(now.projRing < now.projDiameter / 2) ? t('ui.bodies.weld.proj_ring_refused', { d: V.fmt(now.projDiameter, 2), w: V.fmt(now.projRing, 2) })
          : f.projShape === 'oval' && !(now.projLength >= now.projWidth) ? t('ui.bodies.weld.proj_oval_refused', { l: V.fmt(now.projLength, 2), w: V.fmt(now.projWidth, 2) }) : '';
        if (no) { host.status(no); host.renderProps(); return; }
        set(f, t(key), (g) => { g[k] = x; });
      }, { key: f.id + '.' + k, min, max })));
    }
  }
  const plugWords = (J) => (J.kind === 'slot' ? t('ui.bodies.weld.item_slot', { w: V.fmt(J.width, 2), l: V.fmt(J.slot, 2) })
    : t(J.kind === 'stud' ? 'ui.bodies.weld.item_stud' : 'ui.bodies.weld.item_plug', { d: V.fmt(J.diameter, 2), l: V.fmt(J.stud ?? 0, 2) }));
  /** 0.16: Plug and slot: the fill depth (empty = the whole thickness), and the studs at the points of a sketch. */
  function plugFields(f, grid) {
    const depth = el('input', { type: 'number', className: 'form-control', min: 0.1, max: 1000, step: 'any', value: f.plugDepth ?? '', placeholder: t('ui.bodies.weld.plug_depth_full') });
    depth.setAttribute('aria-label', t('ui.bodies.weld.plug_depth'));
    depth.dataset.weldPlugDepth = '1';
    depth.addEventListener('change', () => {
      const v = Number(depth.value);
      set(f, t('ui.bodies.weld.plug_depth'), (g) => { if (depth.value.trim() && v > 0) g.plugDepth = Math.min(1000, Math.max(0.1, v)); else delete g.plugDepth; });
    });
    grid.push(...host.field(t('ui.bodies.weld.plug_depth'), depth));
    const sks = host.part.features.slice(0, P.indexOf(host.part, f.id)).filter((g) => g.type === 'sketch' && loosePoints(g.sketch).some((p) => !p.construction));
    const from = host.selectInput([['', t('ui.bodies.weld.stud_none')], ...(f.studSketch && !sks.some((g) => g.id === f.studSketch) ? [[f.studSketch, t('ui.bodies.gone', { name: nameOf(f.studSketch) })]] : []), ...sks.map((g) => [g.id, g.name])], f.studSketch || '', (v) => set(f, t('ui.bodies.weld.studs'), (g) => { g.studSketch = v; }));
    from.dataset.weldStudSketch = '1';
    grid.push(...host.field(t('ui.bodies.weld.studs'), from));
    if (!f.studSketch) return;
    for (const [k, key, min, max] of WELD_STUD_NUMBERS) grid.push(...host.field(t(key), host.numInput(f[k], (v) => set(f, t(key), (g) => { g[k] = Math.min(max, Math.max(min, v)); }), { key: f.id + '.' + k, min, max })));
  }
  /** 0.16: Along picked edges: what is picked, each removable; edges are clicked in the view, lines come with their sketch. */
  function pickBlock(f, found) {
    const picking = host.picking === f.id, gone = new Set((found?.missing || []).map((m) => m.pick));
    const rows = f.picks.map((p, i) => {
      const words = p.sketch ? t('ui.bodies.weld.pick_line', { n: i + 1, name: nameOf(p.sketch) }) : t('ui.bodies.weld.pick_edge', { n: i + 1, name: word(p.body) });
      return el('div', { className: 'pc-weld-row', dataset: { weldPick: String(i) } }, el('span', {}, gone.has(i) ? t('ui.bodies.weld.pick_gone', { pick: words }) : words),
        host.btn(t('ui.bodies.weld.pick_remove'), () => set(f, t('ui.bodies.weld.pick_remove'), (g) => { g.picks.splice(i, 1); }), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { 'aria-label': t('ui.bodies.weld.pick_remove_label', { n: i + 1 }), dataset: { weldPickRemove: String(i) } }));
    });
    const lines = (g) => g.sketch.entities.filter((e) => e.type === 'line' && !e.construction);
    const sks = host.part.features.slice(0, P.indexOf(host.part, f.id)).filter((g) => g.type === 'sketch' && lines(g).length);
    const add = host.selectInput([['', t('ui.bodies.weld.pick_sketch_choose')], ...sks.map((g) => [g.id, g.name])], '', (v) => {
      const sk = sks.find((g) => g.id === v);
      if (!sk) return;
      const have = new Set(f.picks.filter((p) => p.sketch === v).map((p) => p.line)), fresh = lines(sk).filter((e) => !have.has(e.id)).slice(0, WELD_MAX_PICKS - f.picks.length);
      if (!fresh.length) { host.status(t(have.size ? 'ui.bodies.weld.pick_lines_already' : 'ui.bodies.weld.pick_full', { n: WELD_MAX_PICKS })); host.renderProps(); return; }
      set(f, t('ui.bodies.weld.pick_add_lines'), (g) => { g.picks.push(...fresh.map((e) => ({ sketch: v, line: e.id }))); });
    });
    add.dataset.weldPickSketch = '1';
    const button = host.btn(t(picking ? 'ui.bodies.weld.pick_done' : 'ui.bodies.weld.pick_start'), () => (picking ? host.endPick() : host.startPick(f.id)), 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { weldPickStart: '1' } });
    return el('div', { className: 'pc-block' }, sub(t('ui.bodies.weld.picks')), rows.length ? el('div', {}, ...rows) : el('p', { className: 'pc-muted' }, t('ui.bodies.weld.pick_empty')),
      el('div', { className: 'pc-actions' }, button), el('div', { className: 'pc-props' }, ...host.field(t('ui.bodies.weld.pick_add_lines'), add)));
  }
  /** 0.16: the welds that are not made any more; their last shape is drawn in the error color and is not in the file. */
  function keptBlock(f, lost) {
    const rows = lost.map((w, i) => {
      const what = w.kind === 'path' ? wa('mw1690.kind') : t({ plug: 'ui.bodies.weld.kind_plug', slot: 'ui.bodies.weld.kind_slot', stud: 'ui.bodies.weld.kind_stud', fillet: 'ui.bodies.weld.kind_fillet', edge: 'ui.bodies.weld.kind_edge', lap: f.projections ? 'ui.bodies.weld.kind_proj' : f.seam ? 'ui.bodies.weld.kind_seam' : 'ui.bodies.weld.kind_lap', flarebevel: 'ui.bodies.weld.kind_flarebevel', flarev: 'ui.bodies.weld.kind_flarev' }[w.kind]);
      const why = w.why || (f.along ? wa('mw1690.why_gone') : '') || t(f.picked ? 'ui.bodies.weld.lost_pick' : w.kind === 'plug' || w.kind === 'slot' ? 'ui.bodies.weld.lost_opening' : w.kind === 'stud' ? 'ui.bodies.weld.lost_stud' : 'ui.bodies.weld.lost_faces');
      const bodies = !w.bodies.length ? '' : w.bodies[0] === w.bodies[1] ? word(w.bodies[0]) : t('ui.bodies.weld.lost_two', { a: word(w.bodies[0]), b: word(w.bodies[1]) });
      return el('div', { className: 'pc-weld-row', dataset: { weldLost: w.kind } }, el('span', {}, w.kind === 'path' ? wa('mw1690.lost_row', { i: w.n ?? i + 1, why }) : t('ui.bodies.weld.lost', { i: w.n ?? i + 1, kind: what, bodies, why })),
        host.btn(t('ui.bodies.weld.pick_remove'), () => host.weldKept.remove(f.id, w.key), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { 'aria-label': t('ui.bodies.weld.lost_remove_label', { i: w.n ?? i + 1 }), dataset: { weldLostRemove: String(i) } }));
    });
    return el('div', { className: 'pc-block' }, sub(t('ui.bodies.weld.lost_head')), el('div', {}, ...rows), el('p', { className: 'pc-note' }, t('ui.bodies.weld.lost_note')));
  }
  const isSheetPart = () => host.part.features.some((g) => String(g.type).startsWith('sheet') && !g.suppressed);
  /** MW.1690: how many bodies that are not welds the part has (a sheet part built by the default engine lists none until a bead is there). */
  const partBodies = () => (host.regen?.bodies || []).filter((b) => !isWeldBody(host.part, b.id)).length || 1;
  const pathSizeWords = (f) => (f.alongShape === 'triangle' ? wa('mw1690.size_triangle', { d: V.fmt(f.leg, 2) }) : wa('mw1690.size_round', { d: V.fmt(f.alongD, 2) }));
  /** MW.1690: the curves picked for a bead along a path, each with its length, and the two ways to pick more. */
  function alongBlock(f, found) {
    const g2 = (id) => host.part.features.find((g) => g.id === id);
    const curveKind = (sketch, id) => { const g = g2(sketch), sk = g?.sketch, e = sk?.entities.find((x) => x.id === id); return !e ? 'curve' : e.type === 'line' || e.type === 'arc' || e.type === 'circle' ? e.type : 'curve'; };
    const kindOf = (sketch, id) => (g2(sketch)?.type === 'sketch3d' ? (g2(sketch).sketch3d.lines.some((l) => l.id === id) ? 'line' : 'curve') : curveKind(sketch, id));
    const remove = (c) => set(f, wa('mw1690.remove'), (g) => {
      const at = g.along.findIndex((x) => x.sketch === c.sketch && (!x.entities || x.entities.includes(c.id)));
      if (at < 0) return;
      const rest = found.curves.filter((x) => x.sketch === c.sketch && x.id !== c.id && (!g.along[at].entities || g.along[at].entities.includes(x.id))).map((x) => x.id);
      if (rest.length) g.along[at] = { sketch: c.sketch, entities: rest }; else g.along.splice(at, 1);
    });
    const curves = found?.curves || [];
    const rows = curves.map((c, i) => el('div', { className: 'pc-weld-row', dataset: { weldPath: c.key } }, el('span', {}, wa('mw1690.curve', { sketch: nameOf(c.sketch), kind: wa('mw1690.kind_' + kindOf(c.sketch, c.id)), len: V.fmt(c.length, 2) })),
      host.btn(wa('mw1690.remove'), () => remove(c), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { 'aria-label': wa('mw1690.remove_label', { n: i + 1 }), dataset: { weldPathRemove: String(i) } })));
    f.along.forEach((item, i) => {
      if (curves.some((c) => c.sketch === item.sketch)) return;
      rows.push(el('div', { className: 'pc-weld-row', dataset: { weldPathLost: item.sketch } }, el('span', {}, g2(item.sketch) ? wa('mw1690.lost', { sketch: g2(item.sketch).name }) : wa('mw1690.lost_deleted')),
        host.btn(wa('mw1690.remove'), () => set(f, wa('mw1690.remove'), (g) => { g.along.splice(i, 1); }), 'pc-btn btn-line btn-xs-cc pc-btn-sm')));
    });
    const sks = host.part.features.slice(0, P.indexOf(host.part, f.id)).filter((g) => g.type === 'sketch3d' || (g.type === 'sketch' && g.sketch.entities.some((e) => e.type !== 'point' && !e.construction)));
    const add = host.selectInput([['', wa('mw1690.add_choose')], ...sks.map((g) => [g.id, g.name])], '', (v) => { if (v) set(f, wa('mw1690.add_sketch'), (g) => { g.along = [...g.along.filter((x) => x.sketch !== v), { sketch: v }]; }); });
    add.dataset.weldAlongSketch = '1';
    return el('div', { className: 'pc-block' }, sub(wa('mw1690.paths')), rows.length ? el('div', {}, ...rows) : el('p', { className: 'pc-muted' }, wa('mw1690.empty')),
      host.pathPick.block(f, 'along', { list: false }), el('div', { className: 'pc-props' }, ...host.field(wa('mw1690.add_sketch'), add)));
  }
  function weldPanel(f, grid, out) {
    keepWeldFocus(f);
    const sheet = isSheetPart(), lone = !sheet && partBodies() < 2, along = f.along !== undefined;
    const res = host.regen?.results.get(f.id), found = res?.status === 'ok' ? res.weld : null;
    const num = (k) => { const [, key, min, max] = WELD_NUMBERS.find((x) => x[0] === k); grid.push(...host.field(t(key), host.numInput(f[k], (v) => set(f, t(key), (g) => { g[k] = Math.min(max, Math.max(min, v)); }), { key: f.id + '.' + k, min, max }))); };
    const flush = () => { out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0; };
    const boxes = bodyChecks(f, 'bodies', { label: t('ui.bodies.weld.bodies') });
    for (const c of boxes.querySelectorAll('[data-body]')) if (isWeldBody(host.part, c.dataset.body)) c.remove();   // a bead is no party of a joint
    if (!f.picked && !along && !sheet) out.push(boxes, el('p', { className: 'pc-note' }, t('ui.bodies.weld.bodies_note')));
    if (sheet) out.push(el('p', { className: 'pc-note', dataset: { weldSheetNote: '1' } }, wa('mw1690.sheet_note')));
    const kind = host.selectInput([['full', t('ui.bodies.weld.continuous')], ['tacks', t('ui.bodies.weld.tacks')], ['stitch', t('ui.bodies.weld.stitch')], ['spots', t('ui.bodies.weld.spots')], ['seam', t('ui.bodies.weld.seam')], ['projections', t('ui.bodies.weld.projections')], ['flare', t('ui.bodies.weld.flare')], ['plug', t('ui.bodies.weld.plug')], ['picked', t('ui.bodies.weld.picked')], ['along', wa('mw1690.mode')]], along ? 'along' : f.plug ? 'plug' : f.picked ? 'picked' : f.flare ? 'flare' : f.projections ? 'projections' : f.seam ? 'seam' : f.spots ? 'spots' : f.stitch ? 'stitch' : f.tacks ? 'tacks' : 'full', (v) => set(f, t('ui.bodies.weld.run'), (g) => {
      // 0.16: Plug and slot, and Along picked edges, write their fields only while they are the mode
      if (v !== 'along') for (const k of Object.keys(WELD_ALONG_DEFAULTS)) delete g[k];
      for (const k of [...(v === 'plug' ? [] : WELD_PLUG_KEYS), ...(v === 'picked' ? [] : Object.keys(WELD_PICK_DEFAULTS))]) delete g[k];
      if (v === 'along') {   // MW.1690
        for (const k of [...Object.keys(WELD_FLARE_DEFAULTS), ...Object.keys(WELD_SPOT_DEFAULTS), ...Object.keys(WELD_SEAM_DEFAULTS), ...Object.keys(WELD_PROJ_DEFAULTS), 'passes', 'order', 'surface']) delete g[k];
        setRun(g, 'full');
        for (const [k, x] of Object.entries(WELD_ALONG_DEFAULTS)) g[k] ??= Array.isArray(x) ? [] : x;
        return;
      }
      if (v === 'plug' || v === 'picked') {
        for (const k of Object.keys(WELD_FLARE_DEFAULTS)) delete g[k];
        setRun(g, 'full'); delete g.passes; delete g.order;
        for (const [k, x] of Object.entries(v === 'plug' ? WELD_PLUG_DEFAULTS : WELD_PICK_DEFAULTS)) g[k] ??= Array.isArray(x) ? [] : x;
        return;
      }
      // 0.16 MW.1313: Flare groove says which joints get beads; how they run stays as it was and has its own list
      if (v === 'flare') { for (const [k, x] of Object.entries(WELD_FLARE_DEFAULTS)) g[k] ??= x; for (const k of [...Object.keys(WELD_SPOT_DEFAULTS), ...Object.keys(WELD_SEAM_DEFAULTS), ...Object.keys(WELD_PROJ_DEFAULTS), 'passes']) delete g[k]; return; }
      for (const k of Object.keys(WELD_FLARE_DEFAULTS)) delete g[k];   // written to the file only while Flare groove
      setRun(g, v);
    }));
    const setRun = (g, v) => {
      g.tacks = v === 'tacks';
      if (v === 'stitch') Object.assign(g, { stitch: true, stitchLength: g.stitchLength ?? WELD_STITCH_DEFAULTS.stitchLength, stitchPitch: g.stitchPitch ?? WELD_STITCH_DEFAULTS.stitchPitch, stitchSides: g.stitchSides ?? WELD_STITCH_DEFAULTS.stitchSides });
      else for (const k of ['stitch', 'stitchLength', 'stitchPitch', 'stitchSides']) delete g[k];   // written to the file only while Intermittent
      if (v === 'spots') for (const [k, x] of Object.entries(WELD_SPOT_DEFAULTS)) g[k] ??= x;
      else for (const k of Object.keys(WELD_SPOT_DEFAULTS)) delete g[k];   // written to the file only while Spots
      if (v === 'seam') for (const [k, x] of Object.entries(WELD_SEAM_DEFAULTS)) g[k] ??= x;
      else for (const k of Object.keys(WELD_SEAM_DEFAULTS)) delete g[k];   // written to the file only while Seam
      if (v === 'projections') for (const [k, x] of Object.entries(WELD_PROJ_DEFAULTS)) g[k] ??= k === 'projSketch' ? pointSketch(f) : x;
      else for (const k of Object.keys(WELD_PROJ_DEFAULTS)) delete g[k];   // written to the file only while Projections
      if (v === 'spots' || v === 'seam' || v === 'projections') delete g.passes;
    };
    // MW.1690: a mode this part cannot give says why in the list
    for (const o of kind.options) {
      const why = sheet ? (o.value === 'along' || o.value === 'picked' ? '' : 'mw1690.solid_only') : lone && !['along', 'picked', 'plug'].includes(o.value) ? 'mw1690.needs_two' : '';
      if (why) { o.textContent = wa(why, { mode: o.textContent }); o.disabled = true; }
    }
    kind.dataset.weldRun = '1';
    grid.push(...host.field(t('ui.bodies.weld.run'), kind));
    // 0.16: the welding process, and whether its surface is drawn on this step's beads (written only once a process is said)
    const process = host.selectInput(WELD_PROCESSES.map((p) => [p, t('ui.bodies.weld.process_' + (p || 'none'))]), f.process || '', (v) => set(f, t('ui.bodies.weld.process'), (g) => { if (v) g.process = v; else { delete g.process; delete g.surface; } }));
    process.dataset.weldProcess = '1';
    grid.push(...host.field(t('ui.bodies.weld.process'), process));
    if (f.process && !along) {
      const tick = host.check(t('ui.bodies.weld.surface'), f.surface !== false, (on) => set(f, t('ui.bodies.weld.surface'), (g) => { if (on) delete g.surface; else g.surface = false; }));
      tick.dataset.weldSurface = '1';
      grid.push(tick);
    }
    if (f.flare) {
      const along = host.selectInput([['full', t('ui.bodies.weld.continuous')], ['tacks', t('ui.bodies.weld.tacks')], ['stitch', t('ui.bodies.weld.stitch')]], f.stitch ? 'stitch' : f.tacks ? 'tacks' : 'full', (v) => set(f, t('ui.bodies.weld.flare_along'), (g) => setRun(g, v)));
      along.dataset.weldFlareAlong = '1';
      grid.push(...host.field(t('ui.bodies.weld.flare_along'), along));
      const [k, key, min, max] = WELD_FLARE_NUMBERS[0];
      grid.push(...host.field(t(key), host.numInput(f[k], (v) => set(f, t(key), (g) => { g[k] = Math.min(max, Math.max(min, v)); }), { key: f.id + '.' + k, min, max })));
    }
    if (f.projections) projFields(f, grid);
    if (f.plug) plugFields(f, grid);
    if (along) {
      const shape = host.selectInput([['round', wa('mw1690.round')], ['triangle', wa('mw1690.triangle')]], f.alongShape, (v) => set(f, wa('mw1690.section'), (g) => { g.alongShape = v; }));
      shape.dataset.weldSection = '1';
      grid.push(...host.field(wa('mw1690.section'), shape));
      const run = host.selectInput([['full', t('ui.bodies.weld.continuous')], ['tacks', t('ui.bodies.weld.tacks')], ['stitch', t('ui.bodies.weld.stitch')]], f.stitch ? 'stitch' : f.tacks ? 'tacks' : 'full', (v) => set(f, wa('mw1690.run'), (g) => setRun(g, v)));
      run.dataset.weldAlongRun = '1';
      grid.push(...host.field(wa('mw1690.run'), run));
      const value = (k, label, min, max) => grid.push(...host.field(label, host.numInput(f[k], (v) => set(f, label, (g) => { g[k] = Math.min(max, Math.max(min, v)); }), { key: f.id + '.' + k, min, max })));
      if (f.alongShape === 'triangle') { num('leg'); value('alongTurn', wa('mw1690.turn'), -360, 360); } else value('alongD', wa('mw1690.d'), 0.1, 1000);
    }
    if (f.picked) {
      const along = host.selectInput([['full', t('ui.bodies.weld.continuous')], ['tacks', t('ui.bodies.weld.tacks')], ['stitch', t('ui.bodies.weld.stitch')]], f.stitch ? 'stitch' : f.tacks ? 'tacks' : 'full', (v) => set(f, t('ui.bodies.weld.pick_along'), (g) => setRun(g, v)));
      along.dataset.weldPickAlong = '1';
      grid.push(...host.field(t('ui.bodies.weld.pick_along'), along));
    }
    if (!f.spots && !f.seam && !f.flare && !f.projections && !f.plug && !along) {
      num('leg');
      // 0.16: how many passes lay each fillet; a whole number, written to the file only above 1
      const passes = host.numInput(f.passes || 1, (v) => set(f, t('ui.bodies.weld.passes'), (g) => { if (v > 1) g.passes = v; else delete g.passes; }), { min: 1, max: WELD_MAX_PASSES, step: 1 });
      passes.dataset.weldPasses = '1';
      grid.push(...host.field(t('ui.bodies.weld.passes'), passes));
      num('width'); num('height');
    }
    if (f.tacks) { num('tackLength'); num('pitch'); }
    if (f.stitch) {
      // the length and the pitch (center to center): a pitch below the length is refused in words
      for (const k of ['stitchLength', 'stitchPitch']) {
        const [, key, min, max] = WELD_STITCH_NUMBERS.find((x) => x[0] === k);
        grid.push(...host.field(t(key), host.numInput(f[k], (v) => {
          const x = Math.min(max, Math.max(min, v));
          if (k === 'stitchPitch' ? x < f.stitchLength : x > f.stitchPitch) { host.status(t('ui.bodies.weld.stitch_refused', { len: V.fmt(f.stitchLength, 2), pitch: V.fmt(f.stitchPitch, 2) })); host.renderProps(); return; }
          set(f, t(key), (g) => { g[k] = x; });
        }, { key: f.id + '.' + k, min, max })));
      }
      const sd = host.selectInput([['chain', t('ui.bodies.weld.stitch_chain')], ['staggered', t('ui.bodies.weld.stitch_staggered')]], f.stitchSides === 'staggered' ? 'staggered' : 'chain', (v) => set(f, t('ui.bodies.weld.stitch_sides'), (g) => { g.stitchSides = v; }));
      sd.dataset.weldSides = '1';
      grid.push(...host.field(t('ui.bodies.weld.stitch_sides'), sd));
    }
    if (f.spots) {
      // a pitch below the diameter is refused in words
      const spot = (k) => {
        const [, key, min, max] = WELD_SPOT_NUMBERS.find((x) => x[0] === k);
        grid.push(...host.field(t(key), host.numInput(f[k], (v) => {
          let x = Math.min(max, Math.max(min, v));
          if (k === 'spotCount') x = Math.round(x);
          if (f.spotBy !== 'count' && (k === 'spotPitch' ? x < f.spotDiameter : k === 'spotDiameter' && x > f.spotPitch)) { host.status(t('ui.bodies.weld.spot_refused', { d: V.fmt(k === 'spotDiameter' ? x : f.spotDiameter, 2), pitch: V.fmt(k === 'spotPitch' ? x : f.spotPitch, 2) })); host.renderProps(); return; }
          set(f, t(key), (g) => { g[k] = x; });
        }, { key: f.id + '.' + k, min, max })));
      };
      spot('spotDiameter'); spot('spotInset');
      const by = host.selectInput([['pitch', t('ui.bodies.weld.spot_by_pitch')], ['count', t('ui.bodies.weld.spot_by_count')]], f.spotBy === 'count' ? 'count' : 'pitch', (v) => {
        if (v === 'pitch' && f.spotPitch < f.spotDiameter) { host.status(t('ui.bodies.weld.spot_refused', { d: V.fmt(f.spotDiameter, 2), pitch: V.fmt(f.spotPitch, 2) })); host.renderProps(); return; }
        set(f, t('ui.bodies.weld.spot_by'), (g) => { g.spotBy = v; });
      });
      by.dataset.weldSpotBy = '1';
      grid.push(...host.field(t('ui.bodies.weld.spot_by'), by));
      spot(f.spotBy === 'count' ? 'spotCount' : 'spotPitch');
    }
    if (f.seam) {
      const size = (k) => {
        const [, key, min, max] = WELD_SEAM_NUMBERS.find((x) => x[0] === k);   // a number outside the limits is refused in words
        grid.push(...host.field(t(key), host.numInput(f[k], (v) => set(f, t(key), (g) => { g[k] = Math.min(max, Math.max(min, v)); }), { key: f.id + '.' + k, min, max })));
      };
      size('seamWidth'); size('seamInset');
      const show = host.selectInput([['nugget', t('ui.bodies.weld.seam_nugget')], ['through', t('ui.bodies.weld.seam_through')]], f.seamShow === 'through' ? 'through' : 'nugget', (v) => set(f, t('ui.bodies.weld.seam_show'), (g) => { g.seamShow = v; }));
      show.dataset.weldSeamShow = '1';
      grid.push(...host.field(t('ui.bodies.weld.seam_show'), show));
      if (f.seamShow !== 'through') size('seamInto');
    }
    if (!along) num('gap');
    flush();
    if (f.picked) out.push(pickBlock(f, found));
    if (along) out.push(alongBlock(f, found), el('p', { className: 'pc-note' }, wa('mw1690.note')));
    if (!along) out.push(el('p', { className: 'pc-note' }, t(f.plug ? 'ui.bodies.weld.plug_note' : f.picked ? 'ui.bodies.weld.picked_note' : f.flare ? 'ui.bodies.weld.flare_note' : f.projections ? 'ui.bodies.weld.proj_note' : f.seam ? 'ui.bodies.weld.seam_note' : f.spots ? 'ui.bodies.weld.spot_note' : 'ui.bodies.weld.sizes_note')));
    if (!f.spots && !f.seam && !f.projections && f.passes > 1 && found?.joints.some((J) => J.kind === 'edge' && !f.off.includes(J.key))) out.push(el('p', { className: 'pc-note', dataset: { weldEdgePass: '1' } }, t('ui.bodies.weld.edge_one_pass')));
    const setOff = (label, fn) => set(f, label, (g) => { g.off = fn(g.off).slice(-WELD_MAX_OFF); });
    const joints = found?.joints || [];
    // ticked joints in welding order with their number, the unticked ones after them without one
    const now = joints.map((J) => ({ ...J, on: !f.off.includes(J.key) })), ordered = orderJoints(now, f.order);
    const list = [...ordered, ...now.filter((J) => !J.on)].map((J, i) => {
      const n = J.on ? i + 1 : null, fillet = J.kind === 'fillet', words = { len: V.fmt(J.length, 2), a: J.kind === 'path' ? '' : word(J.bodies[0]), b: J.kind === 'path' ? '' : word(J.bodies[1]) };
      let text = J.kind === 'path' ? (J.refused ? wa('mw1690.joint_' + J.refused, { len: words.len }) : wa(n ? 'mw1690.joint' : 'mw1690.joint_off', { n, len: words.len, size: pathSizeWords(f) }))
        : J.kind === 'plug' || J.kind === 'slot' || J.kind === 'stud' ? plugWords(J)
        : J.overlap ? t(n ? 'ui.bodies.weld.overlap' : 'ui.bodies.weld.overlap_off', { i: n, ...words })
        : J.kind === 'flarebevel' || J.kind === 'flarev' ? t(`ui.bodies.weld.joint_${J.kind}${n ? '' : '_off'}`, { i: n, ...words })
        : J.round ? t(n ? 'ui.bodies.weld.joint_lap_round' : 'ui.bodies.weld.joint_lap_round_off', { i: n, ...words })
        : J.kind === 'lap' ? t(n ? 'ui.bodies.weld.joint_lap' : 'ui.bodies.weld.joint_lap_off', { i: n, ...words })
        : n ? t(fillet ? 'ui.bodies.weld.joint_fillet' : 'ui.bodies.weld.joint_edge', { i: n, ...words }) : t(fillet ? 'ui.bodies.weld.joint_fillet_off' : 'ui.bodies.weld.joint_edge_off', words);
      const way = J.place || J.side, axis = way ? way.findIndex((x) => Math.abs(x) > 1 - 1e-6) : -1;   // two laps of one length are told apart by the way the edge faces (a straight edge of a round lap: the side of the axis it is on)
      if (axis >= 0) text = t(J.place ? 'ui.bodies.weld.lap_place' : 'ui.bodies.weld.lap_side', { joint: text, axis: (way[axis] > 0 ? '+' : '−') + 'XYZ'[axis] });
      if (f.process) text += ' · ' + t('ui.bodies.weld.process_' + f.process);
      const c = host.check(text,
        J.on, (on) => setOff(t('ui.bodies.weld.joints'), (off) => (on ? off.filter((k) => k !== J.key) : [...off.filter((k) => k !== J.key), J.key])));
      c.dataset.weldJoint = J.kind;
      c.dataset.length = String(J.length);
      c.dataset.weldKey = J.key;
      if (!n) return c;
      c.dataset.weldNumber = String(n);
      // at an end the button says it is off (aria-disabled) but keeps the focus it had
      const step = (by, name) => host.btn(t('ui.bodies.weld.' + name), (e) => { weldDoc = e.currentTarget.ownerDocument; e.currentTarget.focus(); moveWeld(f, now, J.key, by); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', {
        'aria-label': t('ui.bodies.weld.' + name + '_label', { n }), 'aria-disabled': String(by < 0 ? n === 1 : n === ordered.length), dataset: { weldMove: name, weldKey: J.key, weldStep: f.id } });
      return el('div', { className: 'pc-weld-row' }, c, step(-1, 'earlier'), step(1, 'later'));
    });
    out.push(el('div', { className: 'pc-block' }, sub(along ? wa('mw1690.head') : t(f.plug ? 'ui.bodies.weld.openings' : f.projections ? 'ui.bodies.weld.overlaps' : 'ui.bodies.weld.joints')), list.length ? el('div', { className: 'pc-checks', dataset: { weldJoints: '1' } }, ...list) : el('p', { className: 'pc-muted' }, along ? wa('mw1690.empty') : t(f.plug ? 'ui.bodies.weld.no_openings' : 'ui.bodies.weld.no_joints')),
      el('div', { className: 'pc-actions' },
        along ? null : host.btn(t('ui.bodies.weld.find'), () => setOff(t('ui.bodies.weld.find'), () => []), 'pc-btn btn-line btn-xs-cc', { dataset: { weldFind: '1' } }),
        host.btn(t('ui.bodies.weld.csv'), () => saveWeldOrder(f, now), 'pc-btn btn-line btn-xs-cc', { dataset: { weldCsv: '1' }, disabled: !ordered.length }),
        host.btn(t('ui.bodies.weld.none_ticked'), () => setOff(t('ui.bodies.weld.none_ticked'), () => joints.map((J) => J.key)), 'pc-btn btn-line btn-xs-cc', { dataset: { weldNone: '1' } }))));
    const lost = host.weldKept?.lost(f.id) || [];
    if (lost.length) out.push(keptBlock(f, lost));
    if (found && along) out.push(el('p', { className: 'pc-note', dataset: { weldSum: String(found.beads) } }, wa('mw1690.sum', { n: found.beads, len: V.fmt(found.total, 2) })));
    else if (found && f.plug) {
      const left = ['off', 'blocked'].filter((k) => found.leftOut?.[k]).map((k) => t('ui.bodies.weld.plug_left_' + k, { n: found.leftOut[k] }));
      out.push(el('p', { className: 'pc-note', dataset: { weldSum: String(found.beads) } }, [t('ui.bodies.weld.sum_plug', { n: found.beads }), ...left].join(' ')));
    } else if (found && f.projections) {
      const left = ['off', 'bent', 'crowded', 'blocked'].filter((k) => found.leftOut?.[k]).map((k) => t('ui.bodies.weld.proj_left_' + k, { n: found.leftOut[k] }));
      out.push(el('p', { className: 'pc-note', dataset: { weldSum: String(found.beads) } }, [t('ui.bodies.weld.sum_proj', { n: found.beads }), ...left].join(' ')));
    } else if (found && f.seam) {
      const left = ['off', 'crowded', 'blocked'].filter((k) => found.leftOut?.[k]).map((k) => t('ui.bodies.weld.seam_left_' + k, { n: found.leftOut[k] }));
      out.push(el('p', { className: 'pc-note', dataset: { weldSum: String(found.beads) } }, [t('ui.bodies.weld.sum_seam', { n: found.beads, len: V.fmt(found.total, 2) }), ...left].join(' ')));
    } else if (found && f.spots) {
      const left = ['off', 'crowded', 'blocked'].filter((k) => found.leftOut?.[k]).map((k) => t('ui.bodies.weld.left_' + k, { n: found.leftOut[k] }));
      out.push(el('p', { className: 'pc-note', dataset: { weldSum: String(found.beads) } }, [t('ui.bodies.weld.sum_spots', { n: found.beads }), ...left].join(' ')));
    } else if (found?.passes > 1) out.push(el('p', { className: 'pc-note', dataset: { weldSum: String(found.beads) } }, t(found.onePass ? 'ui.bodies.weld.sum_passes_edge' : 'ui.bodies.weld.sum_passes', { welds: found.welds, passes: found.passes, n: found.beads, len: V.fmt(found.total, 2) })));
    else if (found && f.flare) out.push(el('p', { className: 'pc-note', dataset: { weldSum: String(found.beads) } }, t('ui.bodies.weld.sum_flare', { n: found.beads, len: V.fmt(found.total, 2) })));
    else if (found) out.push(el('p', { className: 'pc-note', dataset: { weldSum: String(found.beads) } }, t(f.stitch ? 'ui.bodies.weld.sum_stitch' : f.tacks ? 'ui.bodies.weld.sum_tacks' : 'ui.bodies.weld.sum', { n: found.beads, len: V.fmt(found.total, 2) })));
  }

  // ---------------------------------------------------------------- picking into a slot
  function onPick(h, ev) {
    if (!slot) return false;
    const f = draft && slot.id === DRAFT_ID ? draft.f : P.featureById(host.part, slot.id);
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
        if (isShapeLocked(host.part, id) && (key === 'splitBody' || key === 'cellBody' || key === 'panelBody' || key === 'target' || (key === 'targets' && !combineTargets(f).includes(id)) || (key === 'bodies' && (f.type === 'scalebody' || f.type === 'removebody' || f.type === 'offsetbody' || f.type === 'deform') && !(f.bodies || []).includes(id)))) return nope(t('bodies.locked.why', { name: word(id) }));
        if (key === 'splitBody' || key === 'cellBody' || key === 'panelBody') return done(t('ui.bodies.split.body'), (g) => { g.body = id; });   // 0.13 MW.16
        if (key === 'target') return done(t('ui.bodies.target'), (g) => { g.target = id; g.tools = (g.tools || []).filter((x) => x !== id); });
        if (key === 'targets') {   // MW.1779: a click adds or drops a target; the last one stays; the slot stays armed
          const k3 = slot, had = combineTargets(f).includes(id);
          if (had && combineTargets(f).length < 2) return nope(t('ui.bodies.combine.one_target'));
          set(f, t('ui.bodies.target'), (g) => tickTarget(g, id, !had));
          slot = k3; host.renderProps();
          host.status(t(had ? 'ui.bodies.list.dropped' : 'ui.bodies.list.added', { name: f.name, body: word(id) }), true);
          return true;
        }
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
        const put = (r) => done(t(i ? 'ui.bodies.undo.align_to' : 'ui.bodies.undo.align_from'), (x) => { const l = [x.lines?.[0] ?? null, x.lines?.[1] ?? null]; l[i] = r; x.lines = l; delete x.slide; });
        if (i && refHit && refHit.type === 'axis') return put({ kind: 'ref', feature: refHit.id });
        if (edge && (edge.type === 'line' || edge.type === 'circle')) return put({ kind: 'edge', edge: edgeRef(g.edge) });
        if (face && (face.type === 'cylinder' || face.type === 'cone') && face.name) return put({ kind: 'round', face: faceRef(g.face) });
        return nope(t('ui.bodies.nope.line'));
      }
      case 'point': {
        if (f.type === 'movebody' && (key === 'from' || key === 'to')) {   // 0.16 MW.1327: a click on a snap mark saves what the mark is; once From is set, To waits for its click
          const mark = snap.hit(f, ev);
          const ref = mark || (refHit && refHit.type === 'point' ? { kind: 'ref', feature: refHit.id } : null)
            || (edge ? (() => { const m = h.a && h.b ? V.mul(V.add(h.a, h.b), 0.5) : edge.at; const p = V.len(V.sub(edge.a, m)) <= V.len(V.sub(edge.b, m)) ? edge.a : edge.b; return { kind: 'vertex', edge: edgeRef(edge), p: p.map((v) => +v.toFixed(6)) }; })() : null)
            || (h && h.kind === 'face' ? { kind: 'fixed', p: h.point.map((v) => +v.toFixed(6)) } : null);
          if (!ref) return nope(t('ui.bodies.nope.point'));
          const next = key === 'from' && !f.to && f.mode === 'points';
          slot = next ? { id: f.id, key: 'to', kind: 'point', auto: true } : null;
          set(f, t(key === 'from' ? 'ui.bodies.from' : 'ui.bodies.to'), (g) => { g[key] = ref; delete g.slide; });
          host.status(next ? t('ui.bodies.mark.pick_to', { name: f.name }) : t('ui.bodies.slot_set', { name: f.name, what: t(key === 'from' ? 'ui.bodies.from' : 'ui.bodies.to').toLowerCase() }), next);
          return true;
        }
        if (refHit && refHit.type === 'point') return done('Point', (g) => { g[key] = { kind: 'ref', feature: refHit.id }; });
        if (edge) { const m = h.a && h.b ? V.mul(V.add(h.a, h.b), 0.5) : edge.at; const p = V.len(V.sub(edge.a, m)) <= V.len(V.sub(edge.b, m)) ? edge.a : edge.b; return done('Point', (g) => { g[key] = { kind: 'vertex', edge: edgeRef(edge), p: p.map((v) => +v.toFixed(6)) }; }); }
        if (h && h.kind === 'face') return done('Point', (g) => { g[key] = { kind: 'fixed', p: h.point.map((v) => +v.toFixed(6)) }; });
        return nope(t('ui.bodies.nope.point'));
      }
      case 'sidesRef': {   // MW.1443: which way is height for Offset body's and the cut gap's Sides only
        const put = (ref) => done(t('ui.bodies.offset.height'), (g) => { g.sides = { ref }; });
        if (refHit && (refHit.type === 'axis' || refHit.type === 'plane')) return put({ kind: 'ref', feature: refHit.id });
        if (edge && (edge.type === 'line' || edge.type === 'circle')) return put({ kind: 'edge', edge: edgeRef(edge) });
        if (face && (face.type === 'plane' || face.type === 'cylinder' || face.type === 'cone') && face.name) return put({ kind: 'face', face: faceRef(face) });
        return nope(t('model.bodies.offset.sides_ref'));
      }
      case 'way': {   // 0.15 MW.735: the side a Slide-in pocket's body comes in from
        const put = (r) => done(t('ui.bodies.pocket.from'), (g) => { g.dir = r; });
        if (refHit && refHit.type === 'axis') return put({ kind: 'ref', feature: refHit.id });
        if (edge && (edge.type === 'line' || edge.type === 'circle')) return put({ kind: 'edge', edge: edgeRef(edge) });
        if (face && (face.type === 'plane' || face.type === 'cylinder') && face.name) return put({ kind: 'face', face: faceRef(face) });
        return nope(t('model.bodies.pocket.not_straight'));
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
          if (f.type === 'boundaryfill' && h?.kind === 'face' && h.feature && !face) {   // without Exact Solids: a flat face the mesh kernel can find again
            const r = faceRefAt(regen, h.feature, h.normal, h.point);
            if (r.kind === 'face') return add(r);
          }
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
        const put = (r) => done(idx ? t('ui.bodies.undo.align_to') : t('ui.bodies.undo.align_from'), (g) => { const l = [...(g.planes || [])]; l[idx] = r; if (idx && !l[0]) l[0] = r; g.planes = l; delete g.slide; });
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
      case 'wrap': {   // 0.16 MW.1094: a Bend wraps round a picked line: its radius is the distance to it, its direction turns to the side it lies
        const A = regen?.results?.get(f.id)?.info?.deformed;
        if (!A) return nope(t('deform.wrap.nobody'));
        const gA = refHit && refHit.type === 'axis' ? regen?.refGeom?.get(refHit.id) : null;
        const line = gA && gA.o && gA.d ? { p: gA.o, d: gA.d } : edge && edge.type === 'line' ? { p: edge.a, d: V.sub(edge.b, edge.a) } : null;
        if (!line) return nope(t('deform.wrap.line'));
        const w = wrapFromLine({ origin: A.origin, axis: A.axis }, line);
        if (w.error) return nope(t('deform.wrap.' + w.error));
        return done(t('deform.undo.wrap'), (g) => { g.by = 'radius'; g.radius = +w.radius.toFixed(6); g.turn = +w.turn.toFixed(4); g.amount = Math.abs(g.amount) > 1e-9 ? Math.abs(g.amount) : 90; syncBend(g); });
      }
      case 'pathEdge':
        if (edge) return done(t('ui.bodies.undo.path_edge'), (g) => { g[key] = [...(g[key] || []).filter((x) => x.curve === undefined), { edge: edgeRef(edge) }]; }, true);   // key: 'path' of a path pattern, 'curve' of a Deform (0.15 MW.614)
        return nope(t('ui.bodies.nope.edge'));
    }
    return false;
  }
  const cancel = () => {
    if (!slot) { if (!draft) return false; endDraft(); host.status(t('ui.bodies.combine.cancelled')); host.renderProps(); return true; }   // 0.16 MW.1152: Escape without a pick armed leaves the Combine preview
    slot = null; host.status(t('ui.bodies.cancelled')); host.renderProps(); return true;
  };

  // ---------------------------------------------------------------- Combine preview (0.16 MW.1152)
  // The menu's Combine is a draft held here: not in the part, not in the history, no undo step. The preview is drawn from the mesh kernel's
  // answer (combine-preview.js) over see-through bodies and goes with Apply, Cancel, Escape, a changed part (Undo, another file) or another selection.
  const DRAFT_ID = 'combine-draft';
  let draft = null;   // { f, label, apply, asker, res, note, sig }
  const partSig = () => host.part.features.map((g) => g.id).join('|') + '#' + (host.regen?.bodies || []).map((b) => b.id).join('|');
  /** The preview is on in Options and the exact engine can build the step. */
  const previewOn = () => host.combinePreview !== false && !!host.bodiesOk;
  const compact = (m) => {
    if (!m) return null;
    const used = new Map(), pos = [], idx = new Uint32Array(m.indices.length);
    for (let i = 0; i < m.indices.length; i++) { const v = m.indices[i]; let n = used.get(v); if (n === undefined) { n = used.size; used.set(v, n); pos.push(m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]); } idx[i] = n; }
    return { positions: Float32Array.from(pos), indices: idx };
  };
  /** MW.1779: tick or untick a target of a Combine. The first ticked is the main one; a ticked target is no longer a tool. */
  function tickTarget(g, id, on) {
    const rest = combineTargets(g).filter((x) => x !== id), list = on ? [...rest, id] : rest;
    if (!list.length) return;
    g.target = list[0];
    if (list.length > 1) g.targets = list.slice(1); else delete g.targets;
    if (on) g.tools = (g.tools || []).filter((x) => x !== id);
  }
  function targetList(f) {
    const ids = bodiesBefore(f), cur = combineTargets(f);
    const boxes = [...ids, ...cur.filter((id) => !ids.includes(id))].map((id) => {
      const on = cur.includes(id), name = !ids.includes(id) ? t('ui.bodies.gone', { name: word(id) }) : word(id);
      const c = host.check(on && id === f.target && cur.length > 1 ? t('ui.bodies.combine.main_target', { name }) : name, on, (v) => set(f, t('ui.bodies.target'), (g) => tickTarget(g, id, v)));
      c.dataset.body = id;
      if (on && cur.length < 2) { c.querySelector('input').disabled = true; c.title = t('ui.bodies.combine.one_target'); }
      else if (!on && isShapeLocked(host.part, id)) { c.querySelector('input').disabled = true; c.title = t('bodies.locked.tip'); c.dataset.locked = '1'; }
      return c;
    });
    return el('div', { className: 'pc-block' }, sub(t('ui.bodies.combine.targets')), el('div', { className: 'pc-checks', dataset: { bodies: 'targets' } }, ...boxes),
      el('p', { className: 'pc-muted' }, t('ui.bodies.combine.targets_note')), el('div', { className: 'pc-actions' }, pickBtn(f, 'targets', 'body', t('ui.bodies.pick_in_view'))));
  }
  function draftCompute() {
    const d = draft; if (!d) return undefined;
    const f = d.f, M = host.manifold?.();
    const meshes = (ids) => ids.map((id) => compact(bodyTriangles(host.regen, id))).filter(Boolean);
    const targets = meshes(combineTargets(f)), tools = meshes(f.tools || []);
    if (!M || !targets.length || !tools.length) return { empty: true, parts: [] };
    return previewCombine(M, targets, tools, f.op, !!f.keep, { keepTarget: f.keepTarget === true });
  }
  function draftShow(r) {
    if (!draft) return;
    const f = draft.f;
    draft.res = r;
    host.setPreview?.(r.parts || [], [...combineTargets(f), ...(f.tools || [])]);
    draft.note = r.tooLarge ? t('ui.bodies.combine.too_large') : r.empty ? t('ui.bodies.combine.nothing') : null;
    const el0 = document.querySelector?.('[data-combine-preview-note]');
    if (el0) el0.textContent = draftNotes().join(' ');
  }
  const draftNotes = () => [draft?.note, draft?.f.op === 'cut' && draft.f.gap > 0 ? t('ui.bodies.combine.gap_preview') : null].filter(Boolean);
  function draftAsk() {
    if (!draft) return;
    const d = draft;
    d.asker.ask().then((r) => { if (draft === d && r) draftShow(r); }).catch(() => { if (draft === d) { draft.note = t('ui.bodies.combine.nothing'); host.setPreview?.([], [...combineTargets(d.f), ...(d.f.tools || [])]); } });
  }
  function draftSet(fn) {
    if (!draft) return;
    fn(draft.f);
    if (draft.f.op !== 'cut') { delete draft.f.gap; delete draft.f.sides; }
    host.renderProps();
    draftAsk();
  }
  function startDraft(props, label, apply) {
    if (draft) endDraft();
    const f = { id: DRAFT_ID, type: 'combine', name: label, ...props };
    draft = { f, label, apply, res: null, note: null, sig: partSig(), part: host.part, asker: null, selId: host.sel?.kind === 'feature' ? host.sel.id : null };
    draft.asker = makeAsker(() => draftCompute(), PREVIEW_MS);
    host.status(t('ui.bodies.combine.draft_note'));
    host.renderProps();
    draft.asker.ask().then((r) => { if (r && draft) draftShow(r); }).catch(() => {});
  }
  /** Leave the preview: the overlay, the see-through and the waiting ask go; nothing else was ever changed. */
  function endDraft() {
    const d = draft; if (!d) return false;
    draft = null;
    try { d.asker?.stop(); } finally { host.setPreview?.(null, null); if (slot?.id === DRAFT_ID) slot = null; }
    return true;
  }
  function applyDraft() {
    const d = draft; if (!d) return false;
    const { id, type, name, ...props } = d.f;
    if (!props.target || !(props.tools || []).length) { host.status(t('ui.bodies.combine.need')); return true; }
    endDraft();
    if (props.shared) sayNext = { id: null, was: host.regen };
    const was = new Set(host.part.features.map((g) => g.id)), built = host.regen;
    d.apply(props);
    const made = host.part.features.find((g) => !was.has(g.id) && g.type === 'combine');
    if (made) copyTargetLook(host.part, made, newOriginals(null, made), built);   // MW.1779: the kept originals look like their targets
    return true;
  }
  /** Called by every redraw of Properties: the draft ends by itself when the part changed under it or another step was selected. */
  function draftAlive() {
    if (!draft) return false;
    if (draft.part !== host.part || draft.sig !== partSig() || (host.sel?.kind === 'feature' && host.sel.id !== draft.selId && host.part.features.some((g) => g.id === host.sel.id))) { endDraft(); return false; }
    return true;
  }
  function draftPanel() {
    const f = draft.f, grid = [], out = [];
    panel(f, grid, out);
    out.push(el('p', { className: 'pc-note', dataset: { combineLegend: '' } }, t('ui.bodies.combine.legend')), el('p', { className: 'pc-note' }, t('ui.bodies.combine.legend_facets')));
    out.push(el('p', { className: 'pc-note', dataset: { combinePreviewNote: '' } }, draftNotes().join(' ')));
    out.push(el('div', { className: 'pc-actions' },
      host.btn(t('ui.bodies.combine.apply'), () => applyDraft(), 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { combineApply: '' } }),
      host.btn(t('ui.bodies.combine.cancel'), () => { endDraft(); host.status(t('ui.bodies.combine.cancelled')); host.renderProps(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { combineCancel: '' } })));
    const wrap = el('div', { dataset: { combineDraft: '' }, onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.target.closest('button, textarea, select, summary')) { e.preventDefault(); applyDraft(); } } }, ...out);
    return { head: draft.label, nodes: [wrap] };
  }

  // ---------------------------------------------------------------- new features
  const refuse = (id) => { host.status(t('bodies.locked.why', { name: word(id) }), true); return null; };
  /** MW.678: the bodies a tool that reshapes starts with: the picked ones, else the last unlocked one; null (with the reason) on a locked one. */
  function freeBodies(ids, all) {
    const hit = ids.find((x) => isShapeLocked(host.part, x));
    if (hit) return refuse(hit);
    const free = all.filter((x) => !isShapeLocked(host.part, x));
    return ids.length ? { bodies: ids } : free.length ? { bodies: [free[free.length - 1]] } : refuse(all[all.length - 1]);
  }
  /** MW.678: Split and Cells take one body or every body (null): with a lock, never every body. undefined = refused. */
  function oneBody(ids, all) {
    const picked = ids.length && all.length > 1 ? ids[0] : null;
    const hit = picked ? isShapeLocked(host.part, picked) && picked : all.find((x) => isShapeLocked(host.part, x));
    if (!hit) return picked;
    const free = all.filter((x) => !isShapeLocked(host.part, x));
    if (!picked && free.length) return free[0];
    refuse(hit);
    return undefined;
  }
  /** 0.15: Boundary fill works with and without Exact Solids: the picked bodies (none = every body) and every built reference plane. */
  function createFill() {
    const regen = host.regen;
    const surfs = shownSurfaces(host.part).slice(0, FILL_MAX_SURFACES);   // 0.15: every surface shown (MW.1742: a layer that is off hides too)
    if (!regen?.mesh && !surfs.length) { host.status(t('model.bodies.fill.no_body')); return null; }
    const picked = [...host.multi, ...(host.pick && !host.multi.length ? [host.pick] : [])].filter((m) => m.kind === 'face' && m.face !== undefined);
    const planes = host.part.features.slice(0, P.builtCount(host.part)).filter((g) => g.type === 'plane' && regen?.results.get(g.id)?.status === 'ok').slice(-10);
    return { bodies: host.bodiesOk ? [...new Set(picked.map((m) => regen?.faceBody?.[m.face]).filter(Boolean))] : [], planes: planes.map((g) => ({ kind: 'ref', feature: g.id })), surfaces: surfs.map((i) => surfaceRef(i, i.name)) };
  }
  /** 0.15: the surfaces of the Surfaces set as boundaries of a Boundary fill. */
  function surfaceRows(f, out) {
    const all = surfaceItems(host.part), refs = f.surfaces || [];
    if (!all.length && !refs.length) return;
    const isItem = (r, i) => findSurface(host.part, r)?.id === i.id;
    const word = (i) => i.name || t('ui.bodies.fill.surface_n', { id: i.id });
    const boxes = all.map((i) => {
      const box = host.check(word(i), refs.some((r) => isItem(r, i)), (on) => set(f, t(on ? 'ui.bodies.fill.surface_add' : 'ui.bodies.fill.surface_drop'), (g) => {
        const rest = (g.surfaces || []).filter((r) => !isItem(r, i));
        g.surfaces = on && rest.length < FILL_MAX_SURFACES ? [...rest, surfaceRef(i, i.name)] : rest;
      }));
      box.dataset.fillSurface = i.id;
      return box;
    });
    const gone = refs.filter((r) => !findSurface(host.part, r)).map((r) => el('li', { dataset: { fillSurfaceGone: r.surface } }, el('span', { className: 'grow' }, t('ui.bodies.gone', { name: r.name || r.surface })),
      host.btn(t('ui.bodies.remove'), () => set(f, t('ui.bodies.fill.surface_drop'), (g) => { g.surfaces = g.surfaces.filter((x) => x.surface !== r.surface); }), 'pc-btn btn-line btn-xs-cc pc-btn-sm')));
    out.push(el('div', { className: 'pc-block' }, sub(t('ui.bodies.fill.surfaces', { n: refs.length })), el('div', { className: 'pc-checks', dataset: { fillSurfaces: '1' } }, ...boxes), gone.length ? el('ul', { className: 'pc-list' }, ...gone) : null));
  }
  function fillPanel(f, out) {
    const ids = bodiesBefore(f), r = host.regen?.results.get(f.id), found = r?.info?.boundary;
    const i = P.indexOf(host.part, f.id);
    if (ids.length || f.bodies.length) out.push(bodyChecks(f, 'bodies', { label: t('ui.bodies.fill.bodies') }));
    const rows = f.planes.map((p, k) => el('li', {}, el('span', { className: 'grow' }, t('ui.bodies.cells.plane_n', { k: k + 1, plane: planeWords(p) })), host.btn(t('ui.bodies.remove'), () => set(f, t('ui.bodies.cells.remove'), (g) => { g.planes = g.planes.filter((_, q) => q !== k); }), 'pc-btn btn-line btn-xs-cc pc-btn-sm')));
    const opts = [['', t('ui.bodies.cells.add_plane')], ['base:front', V.PLANE_NAMES.front], ['base:top', V.PLANE_NAMES.top], ['base:right', V.PLANE_NAMES.right], ...host.part.features.slice(0, i).filter((g) => g.type === 'plane').map((g) => ['ref:' + g.id, g.name])];
    const asel = host.selectInput(opts, '', (v) => { if (!v) return; const [k, a] = v.split(':'); set(f, t('ui.bodies.cells.add'), (g) => { if (g.planes.length < 10) g.planes = [...g.planes, k === 'base' ? { kind: 'base', name: a } : { kind: 'ref', feature: a }]; }); });
    asel.dataset.fillAdd = '1';
    out.push(el('div', { className: 'pc-block' }, sub(t('ui.bodies.fill.planes', { n: f.planes.length })), rows.length ? el('ul', { className: 'pc-list', dataset: { fillPlanes: '1' } }, ...rows) : null,
      el('div', { className: 'pc-actions' }, asel, pickBtn(f, 'cellPlane', 'plane', t('ui.bodies.cells.pick')))));
    surfaceRows(f, out);
    if (found) {
      // a kept cell has its own number; the others take the free ones in the order of the list, so ticking keeps the number shown
      const used = new Set(f.keep.map((k) => k.n));
      let next = 1;
      const boxes = found.cells.map((c) => {
        let n = c.n;
        if (n === null) { while (used.has(next)) next++; n = next; used.add(n); }
        const box = host.check(t('ui.bodies.fill.cell', { k: n, v: V.fmt(c.volume, 1) }), c.n !== null, (on) => set(f, t(on ? 'ui.bodies.fill.keep' : 'ui.bodies.fill.drop'), (g) => {
          g.keep = on ? [...g.keep.filter((k) => k.n !== n), { n, at: [...c.at] }] : g.keep.filter((k) => k.n !== n);
        }));
        box.dataset.fillCell = String(n);
        return box;
      });
      const gone = found.lost.map((n) => el('li', { dataset: { fillLost: String(n) } }, el('span', { className: 'grow' }, t('ui.bodies.fill.lost', { k: n })), host.btn(t('ui.bodies.remove'), () => set(f, t('ui.bodies.fill.drop'), (g) => { g.keep = g.keep.filter((k) => k.n !== n); }), 'pc-btn btn-line btn-xs-cc pc-btn-sm')));
      out.push(el('div', { className: 'pc-block' }, sub(t('ui.bodies.fill.cells', { n: found.cells.length })), el('div', { className: 'pc-checks', dataset: { fillCells: '1' } }, ...boxes), gone.length ? el('ul', { className: 'pc-list' }, ...gone) : null));
    }
    out.push(el('p', { className: 'pc-note', dataset: { fillNote: host.bodiesOk ? 'exact' : 'mesh' } }, t(host.bodiesOk ? 'ui.bodies.fill.note_exact' : 'ui.bodies.fill.note_mesh')));
  }

  function create(type) {
    if (type === 'boundaryfill') return createFill();
    if (!host.bodiesOk) { host.status(exactWhy(BODY_LABELS[type], type === 'split' ? t('ui.bodies.split.needs_exact') : type === 'separate' ? t('ui.bodies.separate.needs_exact') : t('ui.bodies.needs_exact', { label: BODY_LABELS[type] }))); return null; }
    const regen = host.regen;
    const picked = [...host.multi, ...(host.pick && !host.multi.length ? [host.pick] : [])].filter((m) => m.kind === 'face' && m.face !== undefined);
    const ids = [...new Set(picked.map((m) => regen?.faceBody?.[m.face]).filter(Boolean))];
    const all = bodiesBefore(null);
    // MW.1690: a sheet metal part is built by the default engine, which lists no bodies of its own
    if (!all.length && type === 'weld' && isSheetPart() && host.regen?.mesh) return { bodies: [], ...structuredClone(WELD_ALONG_DEFAULTS) };
    if (!all.length) { host.status(t('ui.bodies.build_first')); return null; }
    if (type === 'combine') {
      if (all.length < 2) { host.status(t('ui.bodies.combine.need')); return null; }
      const free = all.filter((x) => !isShapeLocked(host.part, x));   // MW.678: a locked body is a tool, never the body that changes
      if (!free.length) return refuse(all[0]);
      const target = ids.find((x) => free.includes(x)) || free[0];
      const tools = ids.length > 1 ? ids.filter((x) => x !== target) : all.filter((x) => x !== target).slice(0, 1);
      return { op: 'join', target, tools, ...(tools.some((x) => isShapeLocked(host.part, x)) ? { keep: true } : {}) };
    }
    if (type === 'slidepocket') {   // 0.15 MW.735: with faces picked, first the target, then the bodies that go in
      if (all.length < 2) { host.status(t('ui.bodies.pocket.need')); return null; }
      const free = all.filter((x) => !isShapeLocked(host.part, x));
      if (!free.length) return refuse(all[0]);
      const target = ids.find((x) => free.includes(x)) || free[0];
      const tools = ids.length > 1 ? ids.filter((x) => x !== target) : all.filter((x) => x !== target).slice(-1);
      return { target, tools };
    }
    if (type === 'split') {   // 0.13 MW.16: a body from a clicked face, and a flat named face (or the last reference plane) as the cutting plane
      const flat = picked.map((m) => regen?.faces?.[m.face]).filter((fc) => fc && fc.type === 'plane' && fc.name);
      const lastPlane = host.part.features.slice(0, P.builtCount(host.part)).filter((g) => g.type === 'plane' && regen?.results.get(g.id)?.status === 'ok').at(-1);
      const tool = flat.length > 1 ? refForName(flat[flat.length - 1].name) : lastPlane ? { kind: 'ref', feature: lastPlane.id } : { kind: 'base', name: 'front' };
      const body = oneBody(ids, all);
      return body === undefined ? null : { body, tool, keep: 'both' };
    }
    if (type === 'movebody') return { bodies: ids.length ? ids : [all[all.length - 1]] };
    if (type === 'scalebody') return freeBodies(ids, all);
    if (type === 'offsetbody') {   // 0.15: picked faces' bodies, else every body; a shape-locked body is never one of them
      if (ids.length) return freeBodies(ids, all);
      const free = all.filter((x) => !isShapeLocked(host.part, x) && !isWeldBody(host.part, x));
      if (!free.length) return refuse(all[0]);
      return { bodies: all.some((x) => isShapeLocked(host.part, x)) ? free : [] };
    }
    if (type === 'web') {   // 0.13 ORS4.28: the selected sketch, else the newest sketch no feature uses that holds lines or arcs
      const open = (g) => g.type === 'sketch' && g.sketch.entities.some((e) => ['line', 'arc', 'circle', 'spline', 'ellipse'].includes(e.type) && !e.construction);   // 0.14 MW.384: a circle too; 0.15 MW.714: splines and ellipses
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
      const body = oneBody(ids, all);
      return body === undefined ? null : { body, planes };
    }
    if (type === 'panels') { const b = freeBodies(ids.slice(0, 1), all); return b && { body: b.bodies[0] }; }   // 0.14 MW.427
    if (type === 'weld') {   // 0.15: every joint between the bodies, or between the bodies whose faces are picked
      const parts = all.filter((x) => !isWeldBody(host.part, x));
      // MW.1690: one body is enough (a bead along a path, along picked edges, or studs); a sheet metal part starts along a path
      if (!parts.length) { host.status(t('ui.bodies.weld.need')); return null; }
      if (parts.length < 2 || isSheetPart()) return { bodies: [], ...structuredClone(WELD_ALONG_DEFAULTS) };
      const mine = ids.filter((x) => parts.includes(x));
      return { bodies: mine.length > 1 ? mine : [] };
    }
    if (type === 'envelope') return { bodies: ids };   // 0.13 ORS4.28: none picked = the whole part
    if (type === 'removebody') return freeBodies(ids, all);   // 0.13 ORS4.28
    if (type === 'separate') return ids.length ? freeBodies(ids, all) : { bodies: [] };   // 0.16 MW.1207: faces picked = their bodies; none = every body in several pieces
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
  /** The way out of a Slide-in pocket in words: "+Z", a reference axis, or what was picked. */
  function wayWords(f) {
    const d = f.dir || {};
    const base = d.kind === 'world' ? d.axis.toUpperCase() : d.kind === 'face' ? t('ui.bodies.pocket.way_face') : d.kind === 'edge' ? t('ui.bodies.pocket.way_edge') : d.kind === 'ref' || d.kind === 'axis' ? nameOf(d.feature) : d.kind === 'line' ? nameOf(d.sketch) : axisWords({ axis: d });
    return (d.kind === 'world' ? (f.flip ? '−' : '+') : '') + base;
  }
  /** MW.1443: Faces (All | Sides only) and, with Sides only, the height direction: X, Y, Z or a picked face, edge or axis. */
  function sidesRows(f, grid) {
    const label = t('ui.bodies.offset.faces');
    const mode = host.selectInput([['all', t('ui.bodies.offset.faces_all')], ['sides', t('ui.bodies.offset.faces_sides')]], f.sides ? 'sides' : 'all', (v) => set(f, label, (g) => { if (v === 'sides') g.sides ||= { axis: 'z' }; else delete g.sides; }));
    mode.dataset.offsetFaces = '';
    grid.push(...host.field(label, mode));
    if (!host.bodiesOk) grid.push(el('span', { className: 'span pc-muted', dataset: { sidesNeeds: '' } }, t('ui.bodies.offset.sides_needs_exact')));
    if (!f.sides) return;
    const ref = f.sides.ref, cur = f.sides.axis || 'ref';
    const picked = !ref ? '' : ref.kind === 'face' ? t('ui.bodies.offset.way_face') : ref.kind === 'edge' ? t('ui.bodies.offset.way_edge') : wayWords({ dir: ref });
    const way = host.selectInput([['x', 'X'], ['y', 'Y'], ['z', 'Z'], ...(ref ? [['ref', picked]] : [])], cur, (v) => { if (v !== cur && v !== 'ref') set(f, t('ui.bodies.offset.height'), (g) => { g.sides = { axis: v }; }); });
    way.dataset.offsetHeight = '';
    grid.push(el('label', { htmlFor: way.id }, t('ui.bodies.offset.height')), el('span', { className: 'pc-slot' }, way, pickBtn(f, 'sides', 'sidesRef')));
    grid.push(el('span', { className: 'span pc-muted', dataset: { sidesNote: '' } }, t('ui.bodies.offset.sides_note')));
  }
  function panel(f, grid, out) {
    if (f.type === 'boundaryfill') { fillPanel(f, out); return true; }   // 0.15
    if (f.type === 'slidepocket') {   // 0.15 MW.735
      const ids = bodiesBefore(f), before = host.part.features.slice(0, P.indexOf(host.part, f.id));
      const opts = [...(f.target ? [] : [['', t('ui.bodies.pick_one')]]), ...ids.map((id) => [id, word(id)]), ...(f.target && !ids.includes(f.target) ? [[f.target, t('ui.bodies.gone', { name: word(f.target) })]] : [])];
      const tsel = host.selectInput(opts, f.target || '', (v) => { if (v) set(f, t('ui.bodies.pocket.target'), (g) => { g.target = v; g.tools = g.tools.filter((x) => x !== v); }); });
      tsel.dataset.target = '1';
      lockOptions(tsel);
      grid.push(el('label', { htmlFor: tsel.id }, t('ui.bodies.pocket.target')), el('span', { className: 'pc-slot' }, tsel, pickBtn(f, 'target', 'body')));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      out.push(bodyChecks(f, 'tools', { except: f.target, label: t('ui.bodies.pocket.tools') }));
      const ways = [...['x', 'y', 'z'].map((a) => ['world:' + a, a.toUpperCase()]), ...before.filter((g) => g.type === 'axis').map((g) => ['ref:' + g.id, g.name])];
      const cur = f.dir?.kind === 'world' ? 'world:' + f.dir.axis : f.dir?.kind === 'ref' ? 'ref:' + f.dir.feature : 'pick';
      if (!ways.some((o) => o[0] === cur)) ways.push([cur, f.dir?.kind === 'ref' ? t('ui.bodies.gone', { name: nameOf(f.dir.feature) }) : wayWords({ ...f, flip: false })]);
      const wsel = host.selectInput(ways, cur, (v) => { if (v === cur) return; const [k, a] = v.split(':'); set(f, t('ui.bodies.pocket.from'), (g) => { g.dir = k === 'world' ? { kind: 'world', axis: a } : { kind: 'ref', feature: a }; }); });
      wsel.dataset.pocketWay = '1';
      grid.push(el('label', { htmlFor: wsel.id }, t('ui.bodies.pocket.from')), el('span', { className: 'pc-slot' }, wsel, pickBtn(f, 'way', 'way')));
      grid.push(host.check(t('ui.bodies.pocket.flip'), f.flip, (v) => set(f, t('ui.bodies.pocket.flip'), (g) => { g.flip = v; })));
      grid.push(...host.field(t('ui.bodies.pocket.gap'), host.numInput(f.gap, (v) => set(f, t('ui.bodies.pocket.gap'), (g) => { g.gap = Math.min(100, Math.max(0, v)); }), { key: f.id + '.gap', min: 0, max: 100 })));
      const bsel = host.selectInput([['flat', t('ui.bodies.pocket.back_flat')], ['fitted', t('ui.bodies.pocket.back_fitted')]], f.back, (v) => set(f, t('ui.bodies.pocket.back'), (g) => { g.back = v; }));
      bsel.dataset.pocketBack = '1';
      grid.push(...host.field(t('ui.bodies.pocket.back'), bsel));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      out.push(el('p', { className: 'pc-note', dataset: { pocketOut: '1' } }, t('ui.bodies.pocket.arrow', { dir: wayWords(f) })));
      out.push(el('p', { className: 'pc-note' }, t('ui.bodies.pocket.note')));
      if (f.back === 'fitted') out.push(el('p', { className: 'pc-note', dataset: { pocketFitted: '1' } }, t('ui.bodies.pocket.note_fitted')));
      return true;
    }
    if (f.type === 'combine') {
      grid.push(...host.field(t('ui.bodies.operation'), host.selectInput(combineOptions(), f.op, (v) => set(f, t('ui.bodies.operation'), (g) => { g.op = v; if (g.tools.some((id) => isReferenceBody(host.part, id))) g.keep = v !== 'join'; keepLockedTools(g); }))));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      out.push(targetList(f));
      const keep = host.check(t('ui.bodies.combine.keep'), f.keep, (v) => set(f, t('ui.bodies.undo.keep_tools'), (g) => { g.keep = v; }));
      const lockedTool = f.keep && f.tools.find((id) => isShapeLocked(host.part, id));
      if (lockedTool) { keep.querySelector('input').disabled = true; keep.title = t('bodies.locked.keep_tool', { name: word(lockedTool) }); }
      grid.push(keep);
      const keepT = host.check(t('ui.bodies.combine.keep_target'), f.keepTarget === true, (v) => set(f, t('ui.bodies.combine.keep_target'), (g) => { if (v) g.keepTarget = true; else delete g.keepTarget; }));   // MW.1779
      keepT.querySelector('input').dataset.keepTarget = '';
      grid.push(keepT);
      if (f.keepTarget) grid.push(el('span', { className: 'span pc-muted', dataset: { keepTargetNote: '' } }, t('ui.bodies.combine.keep_target_note')));
      if (f.op === 'cut') {   // 0.15: clearance round the tool (written only when above 0); the tools then stay
        if (f.gap > 0) { const c = keep.querySelector('input'); c.checked = true; c.disabled = true; keep.title = t('ui.bodies.combine.gap_keeps'); }
        const gap = host.numInput(f.gap ?? 0, (v) => set(f, t('ui.bodies.combine.gap'), (g) => { const d = Math.min(OFFSET_MAX, Math.max(0, v)); if (d > 0) g.gap = d; else { delete g.gap; delete g.sides; } }), { key: f.id + '.gap', min: 0, max: OFFSET_MAX });
        grid.push(...host.field(t('ui.bodies.combine.gap'), gap), el('span', { className: 'span pc-muted', dataset: { cutGapNote: '' } }, t('ui.bodies.combine.gap_note')));
        if (f.gap > 0) sidesRows(f, grid);   // MW.1443
      }
      if (f.op === 'cut') {   // 0.15 MW.680
        const box = host.check(t('app.cut.keep_removed'), f.keepRemoved === true, (v) => set(f, t('app.undo.keep_removed'), (g) => { if (v) g.keepRemoved = true; else delete g.keepRemoved; }));
        box.querySelector('input').dataset.keepRemoved = '';
        if (!host.bodiesOk && !f.keepRemoved) box.querySelector('input').disabled = true;
        grid.push(box, el('span', { className: 'span pc-muted', dataset: { keepRemovedNote: '' } }, t(host.bodiesOk ? 'app.cut.keep_removed_note' : 'app.cut.keep_removed_needs')));
      }
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      out.push(bodyChecks(f, 'tools', { except: combineTargets(f), label: t('ui.bodies.combine.tools') }));
      out.push(el('p', { className: 'pc-note' }, t('ui.bodies.combine.note')));
      out.push(combineOptionsFold(f));
      return true;
    }
    if (f.type === 'split') {   // 0.13 MW.16
      const ids = bodiesBefore(f);
      const bopts = [['', t('ui.bodies.split.all')], ...ids.map((id) => [id, word(id)]), ...(f.body && !ids.includes(f.body) ? [[f.body, t('ui.bodies.gone', { name: word(f.body) })]] : [])];
      const bsel = host.selectInput(bopts, f.body || '', (v) => set(f, t('ui.bodies.split.body'), (g) => { g.body = v || null; }));
      bsel.dataset.splitBody = '1';
      lockOptions(bsel, true);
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
      // 0.15 MW.715: a sketch cuts to a depth as well; anything but one straight line (or any sketch with a depth) is a chain: left or right of it is kept
      const cutSk = f.tool?.kind === 'sketch' ? host.part.features.find((g) => g.id === f.tool.sketch) : null, cutEnts = (cutSk?.sketch?.entities || []).filter((e) => !e.construction && e.type !== 'point');
      const chain = !!cutSk && (f.depth > 0 || !(cutEnts.length === 1 && cutEnts[0].type === 'line'));
      if (cutSk && !many) grid.push(...host.field(t('ui.bodies.split.depth'), host.numInput(f.depth ?? 0, (v) => set(f, t('ui.bodies.split.depth'), (g) => { if (v > 0) g.depth = v; else delete g.depth; }), { key: f.id + '.depth', min: 0, max: 1e6 })));
      // 0.15 MW.703: a single cut can be moved off the picked plane (the arrow on the cut drags the same number)
      if (!many && !chain) grid.push(...host.field(t('ui.bodies.split.offset'), host.numInput(f.offset ?? 0, (v) => set(f, t('ui.bodies.split.offset'), (g) => { g.offset = v; }), { key: f.id + '.offset', min: -1e6, max: 1e6 })));
      if (many || !chain) grid.push(...host.field(t('ui.bodies.split.pieces'), host.numInput(f.pieces ?? 1, (v) => set(f, t('ui.bodies.split.pieces'), (g) => { g.pieces = Math.min(SPLIT_MAX_PIECES, Math.max(1, Math.round(v))); if (g.pieces > 1) g.keep = 'both'; }), { key: f.id + '.pieces', min: 1, max: SPLIT_MAX_PIECES, step: 1, kind: 'count' })));
      if (!many)       grid.push(...host.field(t('ui.bodies.split.keep'), host.selectInput([['both', t('ui.bodies.split.keep_both')], ['positive', t(chain ? 'ui.bodies.split.keep_left' : 'ui.bodies.split.keep_positive')], ['negative', t(chain ? 'ui.bodies.split.keep_right' : 'ui.bodies.split.keep_negative')]], f.keep, (v) => set(f, t('ui.bodies.split.keep'), (g) => { g.keep = v; }))));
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
      // 0.15 MW.858: the bodies this Split cuts drawn see-through while this panel is open (this browser's, never in the file)
      const see = host.check(t('ui.bodies.split.see'), host.splitSee?.on, (v) => host.splitSee.set(v));
      see.title = t('ui.bodies.split.see_title');
      see.querySelector('input').dataset.splitSee = '1';
      grid.push(see);
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t(chain ? 'ui.bodies.split.note_chain' : 'ui.bodies.split.note')));
      return true;
    }
    if (f.type === 'web') {   // 0.13 ORS4.28: thin walls from the open curves of a sketch
      const i = P.indexOf(host.part, f.id), sks = host.part.features.slice(0, i).filter((g) => g.type === 'sketch');
      const ssel = host.selectInput([...(f.sketch && !sks.some((g) => g.id === f.sketch) ? [[f.sketch, t('ui.bodies.gone', { name: nameOf(f.sketch) })]] : []), ...sks.map((g) => [g.id, g.name])], f.sketch || '', (v) => set(f, t('ui.bodies.web.sketch'), (g) => { g.sketch = v; }));
      grid.push(...host.field(t('ui.bodies.web.sketch'), ssel));
      grid.push(...host.field(t('ui.bodies.web.t'), host.numInput(f.t, (v) => set(f, t('ui.bodies.web.t'), (g) => { g.t = Math.max(0.0001, v); }), { key: f.id + '.t', min: 0.0001 })));
      grid.push(...host.field(t('ui.bodies.web.side'), host.selectInput([['mid', t('ui.bodies.web.mid')], ['left', t('ui.bodies.web.left')], ['right', t('ui.bodies.web.right')], ['both', t('ui.bodies.web.both')]], f.side, (v) => set(f, t('ui.bodies.web.side'), (g) => { g.side = v; }))));
      // MW.1478: a draft angle; empty or 0 = no draft (neither field is written)
      const draft = (v) => set(f, t('ui.bodies.web.undo_draft'), (g) => { if (v > 0) g.draft = v; else { delete g.draft; delete g.draftAt; } });
      const dbox = host.numInput(f.draft ?? 0, draft, { min: 0, max: RIB_DRAFT_MAX, kind: 'angle' });
      if (!f.draft) dbox.value = '';
      dbox.addEventListener('change', (e) => { if (dbox.value.trim()) return; e.stopImmediatePropagation(); if (f.draft) draft(0); }, true);   // an emptied box is no draft, not a bad number
      grid.push(...host.field(t('rib.ui.draft'), dbox));
      if (f.draft > 0) grid.push(...host.field(t('rib.ui.draft_at'), host.selectInput(RIB_DRAFT_AT.map((k) => [k, t('ui.bodies.web.draft_at.' + k)]), f.draftAt || 'edge', (v) => set(f, t('ui.bodies.web.undo_draft'), (g) => { if (v === 'root') g.draftAt = v; else delete g.draftAt; }))));
      grid.push(host.check(t('ui.bodies.web.join'), f.join, (v) => set(f, t('ui.bodies.web.join'), (g) => { g.join = v; })));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t('ui.bodies.web.note')));
      return true;
    }
    if (f.type === 'cells') {   // 0.13 ORS4.28: every cell the planes cut becomes a body
      const ids = bodiesBefore(f);
      const bopts = [['', t('ui.bodies.split.all')], ...ids.map((id) => [id, word(id)]), ...(f.body && !ids.includes(f.body) ? [[f.body, t('ui.bodies.gone', { name: word(f.body) })]] : [])];
      const bsel = host.selectInput(bopts, f.body || '', (v) => set(f, t('ui.bodies.split.body'), (g) => { g.body = v || null; }));
      lockOptions(bsel, true);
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
      lockOptions(bsel);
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
    if (f.type === 'weld') { weldPanel(f, grid, out); return true; }   // 0.15
    if (f.type === 'offsetbody') {   // 0.15
      grid.push(...host.field(t('ui.bodies.offset.d'), host.numInput(f.d, (v) => set(f, t('ui.bodies.offset.d'), (g) => { g.d = Math.min(OFFSET_MAX, Math.max(-OFFSET_MAX, v)); }), { key: f.id + '.d', min: -OFFSET_MAX, max: OFFSET_MAX })));
      sidesRows(f, grid);   // MW.1443
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      out.push(bodyChecks(f, 'bodies', { label: t('ui.bodies.offset.bodies') }));
      out.push(el('p', { className: 'pc-note' }, t(f.sides ? 'ui.bodies.offset.note_sides' : 'ui.bodies.offset.note')));
      return true;
    }
    if (f.type === 'separate') {   // 0.16 MW.1207: bodies in several pieces become one body per piece
      out.push(bodyChecks(f, 'bodies', { label: t('ui.bodies.separate.bodies') }));
      const res = host.regen?.results.get(f.id);
      if (res?.status === 'ok') out.push(el('p', { className: 'pc-note', dataset: { separateRead: res.count > 0 ? String(res.count) : '0' } }, res.count > 0 ? t('ui.bodies.separate.read', { n: res.count }) : t('model.bodies.separate.none')));
      out.push(el('p', { className: 'pc-note' }, t('ui.bodies.separate.note')));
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
        delete g.slide;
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
        const angIn = host.numInput(f.angle, (v) => set(f, t('ui.bodies.undo.angle'), (g) => { g.angle = v; }), { key: f.id + '.angle', min: -3600, max: 3600 });
        grid.push(...host.field(t('ui.bodies.angle_deg'), angIn));
        showRing(f, angIn);   // 0.15 MW.875
      }
      if (f.mode === 'align') {
        const by = host.selectInput([['face', t('ui.bodies.align.by_faces')], ['line', t('ui.bodies.align.by_lines')], ['edgeface', t('ui.bodies.align.by_edgeface')]], f.align === 'line' || f.align === 'edgeface' ? f.align : 'face', (v) => set(f, t('ui.bodies.align.by'), (g) => { if (v === 'line' || v === 'edgeface') g.align = v; else delete g.align; delete g.slide; }));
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
      if (f.mode === 'align' && f.slide) {   // 0.16 MW.1327: the two marks of a drag, shown (and picked again) by name
        grid.push(...row(t('ui.bodies.from'), el('span', { className: 'grow' }, pointWords(f.from)), pickBtn(f, 'from', 'point')));
        grid.push(...row(t('ui.bodies.to'), el('span', { className: 'grow' }, pointWords(f.to)), pickBtn(f, 'to', 'point')));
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
      // MW.1498: the free move of a drag, typed or read (translate keeps it in its own distances)
      if (f.mode !== 'translate' && f.mode !== 'space') for (let k = 0; k < 3; k++) grid.push(...host.field(t('ui.bodies.free.offset', { axis: 'XYZ'[k] }), host.numInput(f.offset?.[k] || 0, (v) => set(f, t('ui.bodies.free.undo'), (g) => { const o = [...(g.offset || [0, 0, 0])]; o[k] = v; if (o.some((x) => x)) g.offset = o; else delete g.offset; }), { key: null })));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      const gap = f.mode === 'space' ? moveOf(f)?.gap : undefined;
      if (gap !== undefined) { const m = host.msg(t(gap < -1e-9 ? 'ui.bodies.space.overlap' : 'ui.bodies.space.gap', { mm: V.fmt(Math.abs(gap), 4) }), gap < -1e-9 ? '' : 'is-ok'); m.dataset.spaceGap = String(gap); out.push(m); }
      const some = snap.show(f);   // 0.16 MW.1327: the snap marks, while From or To is picked or a mark can be dragged
      if (some) { const m = el('p', { className: 'pc-note', dataset: { snapMany: '' } }, t('ui.bodies.mark.many')); out.push(m); }
      marksStale = false;
      out.push(el('p', { className: 'pc-note' }, t(f.mode === 'align' && f.slide ? 'ui.bodies.mark.slide_note' : f.mode === 'frames' ? 'ui.bodies.frame.note' : f.mode === 'space' ? 'ui.bodies.space.note' : f.mode === 'align' && f.align === 'line' ? 'ui.bodies.align.line_note' : f.mode === 'align' && f.align === 'edgeface' ? 'ui.bodies.align.edgeface_note' : 'ui.bodies.move.note')));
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
        el('div', { className: 'pc-checks', dataset: { pathSketches: '1' } }, ...sks.map((g) => host.pathPick.halfTick(f, 'path', g, host.check(g.name, inPath.has(g.id), (v) => set(f, t('ui.bodies.undo.path'), (h) => { h.path = v ? [...h.path.filter((x) => x.curve === undefined), { sketch: g.id }] : h.path.filter((x) => x.sketch !== g.id); }))))),
        edges.length ? el('ul', { className: 'pc-list' }, ...edges) : null, el('div', { className: 'pc-actions' }, pickBtn(f, 'path', 'pathEdge', t('ui.bodies.path.pick_edges'))), host.pathPick.block(f, 'path'), ...surfaceCurveRows(f)));
      grid.push(...host.field(t('ui.bodies.path.count'), host.numInput(f.count, (v) => set(f, t('ui.bodies.path.count'), (g) => { g.count = Math.max(1, Math.min(1000, Math.round(v))); }), { key: f.id + '.count', min: 1, max: 1000, step: 1 })));
      grid.push(...host.field(t('ui.bodies.path.spacing'), host.selectInput([['equal', t('ui.bodies.path.equal')], ['distance', t('ui.bodies.path.set_distance')], ['length', t('ui.bodies.path.over_length')], ['chord', t('ui.bodies.path.chord')]], f.spacing, (v) => set(f, t('ui.bodies.path.spacing'), (g) => { g.spacing = v; }))));
      if (f.spacing === 'distance' || f.spacing === 'chord') grid.push(...host.field(t('ui.bodies.distance_mm'), host.numInput(f.d, (v) => set(f, t('ui.bodies.undo.distance'), (g) => { g.d = v; }), { key: f.id + '.d', min: 0.000001 })));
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

  /** 0.15: a curve of the Surfaces set (a joined curve) as the whole path, in place of sketch curves and edges. */
  function surfaceCurveRows(f) {
    const curves = (host.part.studies?.nurbs?.items || []).filter((i) => i.kind === 'curve');
    const used = f.path.find((x) => x.curve !== undefined);
    if (!curves.length && !used) return [];
    const found = used && findCurve(host.part, used);
    const word = (c) => c.name || t('ui.bodies.path.curve_n', { id: c.id });
    const opts = [['', t('ui.bodies.path.curve_none')], ...curves.map((c) => [c.id, word(c)]), ...(used && !found ? [['?', t('ui.bodies.gone', { name: used.name || used.curve })]] : [])];
    const sel = host.selectInput(opts, used ? (found ? found.id : '?') : '', (v) => {
      if (v === '?') return;
      set(f, t('ui.bodies.undo.path'), (h) => {
        const c = v && (host.part.studies?.nurbs?.items || []).find((i) => i.id === v && i.kind === 'curve');
        if (!c) { h.path = h.path.filter((x) => x.curve === undefined); return; }
        c.key ||= 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);   // the mark that tells this curve from a later one with the same id
        h.path = [{ curve: c.id, key: c.key, name: word(c) }];
      });
    });
    sel.dataset.pathCurve = '1';
    return [el('div', { className: 'pc-props' }, ...host.field(t('ui.bodies.path.curve'), sel)), ...(used ? [el('p', { className: 'pc-note', dataset: { pathCurveNote: '1' } }, t('ui.bodies.path.curve_note'))] : [])];
  }

  /** Linear / circular patterns: copy bodies instead of features. */
  function extra(f, grid) {
    if ((f.type !== 'lpattern' && f.type !== 'cpattern') || hasFaces(f)) return;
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

  /** MW.1272: beside "Leave hidden bodies out": the exports can hold the bodies a saved view shows instead. */
  /** MW.1281: Export bodies: All / Shown only / Picked only, beside the tick (All and Shown only are the tick itself). */
  function exportBodiesChoice() {
    if (!host.chooseExportBodies) return [];
    const ids = host.exportPicked, why = pickedWhy(host.regen, ids), now = choiceOf(host.part, host.exportPickedOnly);
    const sel = el('select', { className: 'pc-input', dataset: { exportWhich: '' }, 'aria-label': t('mw1281.export.bodies') },
      ...CHOICES.map((c) => el('option', { value: c, disabled: c === 'picked' && !!why && now !== 'picked' }, t('mw1281.export.' + c, { n: ids.length }))));
    sel.value = now;
    sel.addEventListener('change', () => host.chooseExportBodies(sel.value));
    return [el('div', { className: 'pc-props' }, ...host.field(t('mw1281.export.bodies'), sel)), el('p', { className: 'pc-note', dataset: { exportPickNote: '' } }, why ? t(why) : t('mw1281.export.pick_note'))];
  }
  function exportViewChoice(part, bs) {
    const views = part.savedViews || [];
    if (!views.length) return [];
    const now = exportView(part)?.id || '';
    const sel = el('select', { className: 'pc-input', dataset: { exportView: '' }, 'aria-label': t('mw1272.export.bodies') },
      el('option', { value: '' }, t('mw1272.export.box')), ...views.map((v) => el('option', { value: v.id }, t('mw1272.export.saved', { name: v.name }))));
    sel.value = now;
    sel.addEventListener('change', () => host.commitView(t('mw1272.export.undo'), () => { if (sel.value) part.exportSavedView = sel.value; else delete part.exportSavedView; }));
    const count = now ? bs.filter((b) => !exportView(part).hide.bodies.includes(b.id)).length : 0;
    return [el('div', { className: 'pc-props' }, ...host.field(t('mw1272.export.bodies'), sel)), ...(now ? [el('p', { className: 'pc-note', dataset: { exportViewNote: '' } }, t('mw1272.export.note', { n: count }))] : [])];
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

  /** The whole imported reference bodies: no solid of the rebuild, listed from their own triangles. */
  function referenceExtras() {
    const have = new Set((host.regen?.bodies || []).map((b) => b.id));
    return referenceImports(host.part).filter((q) => !have.has(q.id)).map((q) => ({ id: q.id, name: q.name, volume: q.volume, colour: null, extra: true }));
  }
  /** 0.15 MW.720: hidden bodies are shown and shown bodies hidden, one undo step; with nothing to swap, only a sentence. */
  function invertHidden() {
    const plan = invertHiddenPlan(host.part, host.regen, referenceExtras().map((q) => q.id));
    const stayed = plan.left && (host.regen?.bodies?.length || 0) > 0 ? t('bodies.invert.cannot', { n: plan.left }) : '';
    if (plan.nothing) { host.status(stayed || t('bodies.invert.nothing')); return; }
    host.commitView(t('bodies.undo.invert'), () => invertBodiesHidden(host.part, plan));
    host.status([t('bodies.invert.done', { shown: plan.show.length, hidden: plan.hide.length }), stayed].filter(Boolean).join(' '));
  }

  // ---------------------------------------------------------------- a body's own material (0.15 MW.798)
  /** The material choice of one body. "" = it has none of its own. One undo step, no rebuild. */
  function materialRow(id, name, built) {
    const part = host.part;
    if (!built || !built.separate) return el('p', { className: 'pc-note', dataset: { bodyMatJoined: id } }, t('bodymat.joined'));
    const own = part.bodyInfo?.[id]?.material || null, from = own ? null : ownMaterial(part, id);
    const none = from ? t('bodymat.from', { name: from.name }) : part.material ? t('bodymat.part', { name: part.material.name }) : t('bodymat.part_none');
    const cards = loadCards(), libs = shelf.libs, at = own?.card ? findCard(own.card, cards, libs) : null;   // MW.1273: folder libraries too
    const preset = own && !own.card ? presetOf(own) : -1;
    // findCard falls back to a card of the same name in this browser: a copy that is out of date is shown as itself
    const held = at ? (at.lib === null ? cards[at.i] : libs.find((l) => l.key === at.lib)?.cards[at.i]) : null;
    const same = held && JSON.stringify(held) === JSON.stringify(own.card);
    const value = !own ? '' : same ? (at.lib === null ? 'c' + at.i : 'f' + libs.findIndex((l) => l.key === at.lib) + ':' + at.i) : preset >= 0 ? 'm' + preset : 'own';
    const option = (v, label) => el('option', { value: v }, label);
    const sel = el('select', { className: 'pc-input', 'aria-label': t('bodymat.label', { name }), dataset: { bodyMaterial: id } },
      option('', none), ...MATERIALS.map((m, i) => option('m' + i, t('part.material.option', { name: m.name, d: m.density }))),
      ...cards.map((c, i) => option('c' + i, t('part.material.option', { name: c.name, d: c.density / 1000 }))),
      ...(value === 'own' ? [option('own', t('part.material.option', { name: own.name, d: own.density }))] : []));
    // a folder's cards, under their library's name, as the part's own list has them
    libs.forEach((l, li) => { if (l.cards.length) sel.append(el('optgroup', { label: libTitle(l) }, ...l.cards.map((c, ci) => option('f' + li + ':' + ci, t('part.material.option', { name: c.name, d: c.density / 1000 }))))); });
    sel.value = value;
    sel.addEventListener('change', () => {
      const v = sel.value;
      if (v === 'own') return;
      const [li, ci] = v.slice(1).split(':').map(Number);
      const m = v === '' ? null : v[0] === 'c' ? partMaterial(cards[li]) : v[0] === 'f' ? partMaterial(libs[li].cards[ci], libs[li].file) : MATERIALS[li];
      if (v[0] === 'f') shelf.picked = libs[li].key;
      const had = sel.ownerDocument.activeElement === sel, doc = sel.ownerDocument;
      host.commitView(t('bodymat.undo'), () => setBodyMaterial(part, id, !m ? null : m.card ? m : { name: m.name, density: m.density }));
      host.referenceChanged?.();   // Measure's mass and the total weight follow
      if (had) doc.querySelector(`[data-body-material="${id}"]`)?.focus({ preventScroll: true });
    });
    const mat = own || from || part.material;
    const grams = mat ? built.volume * mat.density / 1000 : null;
    return el('div', { className: 'pc-body-look', dataset: { bodyMatRow: id } }, el('span', { className: 'pc-muted' }, t('part.material')), sel,
      grams === null ? null : el('span', { className: 'pc-muted', dataset: { bodyMass: id, grams: String(grams) } }, t('bodymat.mass', { v: massText({ g: grams }) })),
      cardMark(own, id, (next) => { host.commitView(t('bodymat.undo'), () => setBodyMaterial(part, id, next)); host.referenceChanged?.(); }));   // MW.1273
  }
  /** The mass of the whole part, each body with its own density (said under the list once a body or the part has a material). */
  function partMassLine() {
    const w = weighPart(host.part, host.regen);
    if (w.grams === null) return w.own ? el('p', { className: 'pc-note', dataset: { bodyPartMass: '' } }, t('bodymat.part_mass_missing', { n: w.missing })) : null;
    return el('p', { className: 'pc-note', dataset: { bodyPartMass: String(w.grams) } }, t('bodymat.part_mass', { v: massText({ g: w.grams }) }));
  }

  /** MW.1337: this body in place of the view cube, or the cube back. */
  function figureButton(id) {
    const F = host.viewFigure;
    if (!F) return null;
    const on = F.isOn(id);
    return host.btn(t(on ? 'viewfigure.back' : 'viewfigure.use'), () => { if (on) F.back(); else F.use(id); host.renderProps(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { title: t(on ? 'viewfigure.back.title' : 'viewfigure.use.title'), dataset: { bodyFigure: id } });
  }
  /** The part panel: every body — its name (type to rename; empty = the name from its feature), volume, Hide / Show. */
  /** A body's new name: the list's name box and F2 on its row (MW.1542). One undo step. */
  function renameBody(id, name) { if (cleanBodyName(name) !== word(id)) host.commitView(t('bodies.undo.rename'), () => setBodyName(host.part, id, name)); }
  /** 0.16 MW.1542: F2 or Shift+F2 anywhere on a body's row (but a step listed under it) renames the body where its name stands. */
  function bodyRowKey(e, id) {
    if (e.key !== 'F2' || e.altKey || e.ctrlKey || e.metaKey || e.target.closest('[data-step-row], .pc-row-rename')) return;
    e.preventDefault(); e.stopPropagation();
    const li = e.currentTarget, doc = li.ownerDocument, old = word(id);
    const focus = () => doc.querySelector(`li[data-body-row="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    const lost = () => { if (!doc.activeElement || doc.activeElement === doc.body || !doc.activeElement.isConnected) focus(); };
    renameInRow({ row: li.querySelector('[data-body-name]'), name: old, max: BODY_NAME_MAX, label: t('mw1542.name_label', { name: old }),
      apply: (v) => renameBody(id, v), refocus: () => { focus(); setTimeout(lost, 0); }, empty: () => host.status(t('mw1542.empty_name')) });
  }

  /** Measured object (measured-object.js): a stand-in body from typed sizes, by the reference ticks. */
  const measuredRow = () => (!host.measuredObject ? null : el('div', { className: 'pc-actions' }, host.btn(fitWords('measured.button'), () => { host.measuredObject(); }, 'pc-btn btn-line btn-xs-cc', { title: fitWords('measured.button.tip'), dataset: { measuredOpen: 'bodies' } })));
  function bodiesBlock() {
    const part = host.part;
    const extras = referenceExtras();
    const bs = [...(host.regen?.bodies || []), ...extras];
    if (!extras.length && !bodiesListed(host.regen)) {   // 0.12: one imported solid with a name or a colour is listed too; else (0.14 MW.175) the whole part's switches
      if (!host.regen?.mesh?.indices?.length) return null;
      const only = host.regen.faceBody && host.regen.bodies?.length === 1 ? host.regen.bodies[0].id : null;   // MW.678: a part of one body is locked here
      return el('div', { className: 'pc-block', dataset: { partLook: '1' } }, sub(t('bodies.look.title')), measuredRow(), only ? el('div', { className: 'pc-actions' }, lockIcon(only), lockButton(only)) : null, el('div', { className: 'pc-actions' }, figureButton(WHOLE_PART)), lookRow(WHOLE_PART, t('bodies.look.part')), fileColoursRow(), resetRow([WHOLE_PART]));
    }
    const lookIds = displayIds(host.regen);
    const hidden = bs.filter((b) => isBodyHidden(part, b.id));
    const asBuilt = new Map();   // MW.798: what each listed body weighs (the pieces a cut left of one body together)
    for (const r of bodyRows(part, host.regen)) { const had = asBuilt.get(r.id); asBuilt.set(r.id, had ? { ...had, volume: had.volume + r.volume } : r); }
    const rows = bs.map((b) => {
      const off = isBodyHidden(part, b.id);
      const name = el('input', { type: 'text', className: 'pc-input grow', value: word(b.id), maxLength: BODY_NAME_MAX, placeholder: autoBodyLabel(part, b.id),
        title: t('bodies.name.title'), 'aria-label': t('bodies.name.label', { name: word(b.id) }), dataset: { bodyName: b.id } });
      name.addEventListener('change', () => renameBody(b.id, name.value));
      const swatch = b.colour ? el('span', { className: 'pc-body-colour', title: b.colour, style: 'display:inline-block;width:1em;height:1em;flex:none;border-radius:3px;border:1px solid var(--ink,#1d232b);background:' + b.colour, dataset: { bodyColour: b.id, colour: b.colour } }) : null;
      const eye = !host.regen?.faceBody ? null : host.btn(off ? t('bodies.show') : t('bodies.hide'), () => {   // an imported solid cannot be hidden yet (the mesh kernel keeps no face-to-body table)
        host.commitView(t(off ? 'bodies.undo.show' : 'bodies.undo.hide'), () => setBodiesHidden(part, [b.id], !off));
        if (!off) host.status(t('bodies.hidden.status', { name: word(b.id) }));
      }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { title: t(off ? 'bodies.show.title' : 'bodies.hide.title'), 'aria-pressed': String(off), dataset: { bodyHide: b.id } });
      // 0.13 MW.16: this body alone as STL, 3MF or STEP (hidden or not; the part's own Export still holds every body)
      const out = !host.exportBody || !host.regen?.faceBody ? null : host.selectInput([['', t('bodies.export.label')], ['stl', 'STL'], ['3mf', '3MF'], ['obj', 'OBJ'], ['glb', 'GLB'], ['gltf', 'glTF'], ['ply', 'PLY'], ['wrl', 'VRML'], ['amf', 'AMF'], ['scad', 'SCAD'], ['step', 'STEP']], '', (v) => { if (v === 'print3d') host.sendToPrint(b.id); else if (v) host.exportBody(b.id, v); out.value = ''; });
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
      // 0.15 MW.802: this body's steps alone in the history: the button, or a right click on the row
      const steps = b.extra || !host.canShowSteps ? null : host.btn(t('bodies.steps.show'), () => host.showSteps(b.id), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { title: t('bodies.steps.title', { name: word(b.id) }), dataset: { bodySteps: b.id } });
      const note = b.extra || bs.length < 2 || !host.addNote ? null : host.btn(t('ui.notes.add_body.short'), (e) => host.addNote(b.id, e), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { title: t('ui.notes.add_body', { name: word(b.id) }), 'aria-label': t('ui.notes.add_body', { name: word(b.id) }), dataset: { bodyNote: b.id } });   // 0.16 MW.1148
      // MW.1281: Ctrl+click (⌘ on a Mac) on the row picks the body for Export › Bodies: Picked only
      const picked = bs.length > 1 && !b.extra && !!host.toggleListPick && !!host.regen?.faceBody, isPicked = picked && host.exportPicked.includes(b.id);
      if (out && host.printAddonOn && !b.extra) out.append(el('option', { value: 'print3d' }, t('mw1281.send_print')));
      return el('li', { tabindex: '0', onkeydown: (e) => bodyRowKey(e, b.id), onclick: picked ? (e) => { if (!(e.ctrlKey || e.metaKey) || e.target.closest('button, select, label, input[type="checkbox"], input[type="range"], input[type="color"]')) return; e.preventDefault(); host.toggleListPick(b.id); } : null, oncontextmenu: steps ? (e) => { if (e.target.closest('input, select, textarea')) return; e.preventDefault(); host.showSteps(b.id); } : null, className: [off ? 'is-hidden' : '', host.focus === b.id ? 'is-focus' : '', host.selectedReference === b.id || isPicked ? 'is-focus' : ''].join(' ').trim(), dataset: { ...(isPicked ? { bodyPicked: '1' } : {}), bodyRow: b.id, ...(isRefImp ? { bodyRefImport: '1' } : {}) } }, swatch, name, el('span', { className: 'pc-muted' }, t('bodies.volume', { v: V.fmt(b.volume, 1) })), lockIcon(b.id), eye, steps, note, host.regen?.faceBody && !b.extra ? lockButton(b.id) : null, b.extra || !host.regen?.faceBody ? null : figureButton(b.id), out, ref, sel, del, b.extra || isReference(b.id) || !host.regen?.mesh ? null : materialRow(b.id, word(b.id), asBuilt.get(b.id)), look);
    });
    // 0.15 MW.798: the default kernel lists imported solids only; once a body has a material of its own, the others are shown
    // here too, each with its material and mass
    const others = host.regen?.faceBody || !hasBodyMaterials(part) ? [] : [...asBuilt.values()].filter((r) => !bs.some((b) => b.id === r.id) && !isReference(r.id));
    rows.push(...others.map((r) => el('li', { dataset: { bodyOtherRow: r.id } }, el('span', { className: 'grow' }, word(r.id)), el('span', { className: 'pc-muted' }, t('bodies.volume', { v: V.fmt(r.volume, 1) })), materialRow(r.id, word(r.id), r))));
    // 0.13 ORS4.45: leave the hidden bodies out of STL, 3MF and STEP (off by default: every body is exported)
    const leave = bs.length < 2 || !host.regen?.faceBody ? null : el('div', { className: 'pc-actions' }, host.check(t('bodies.export_visible'), part.exportVisibleOnly === true, (v) => host.commitView(t('bodies.undo.export_visible'), () => { if (v) part.exportVisibleOnly = true; else delete part.exportVisibleOnly; })), el('p', { className: 'pc-note' }, t('bodies.export_visible.note')), ...exportBodiesChoice(), ...exportViewChoice(part, bs));
    const stepping = bs.length < 2 || !host.regen?.faceBody ? null : el('div', { className: 'pc-actions' }, el('p', { className: 'pc-note' }, t('bodies.step.note')), host.check(t('bodies.step.hidden_too'), host.stepHidden, (v) => { host.stepHidden = v; }));
    if (stepping) stepping.querySelector('input').dataset.stepHidden = '1';
    const solidNote = bs.some((b) => importSolid(b.id) && isReference(b.id) && importSolid(b.id).f.reference !== true) ? [el('p', { className: 'pc-note', dataset: { bodyRefSolid: '1' } }, t('refbody.solid.note'))] : [];
    const joined = [...solidNote, ...joinWords().map((words) => el('p', { className: 'pc-note', dataset: { bodyRefJoined: '1' } }, words))];
    // 0.16 MW.1046: two or more bodies picked in the view (Ctrl+click): one button for the steps of all of them
    const pickedMany = host.canShowSteps && host.pickedBodies?.length > 1 ? host.pickedBodies : null;
    const manyBtn = pickedMany ? el('div', { className: 'pc-actions' }, host.btn(t('bodies.steps.show_many'), () => host.showSteps(pickedMany), 'pc-btn btn-line btn-xs-cc', { title: t('bodies.steps.title_many', { n: pickedMany.length }), dataset: { bodiesSteps: pickedMany.join(' ') } })) : null;
    // MW.1345: a board's copper and solder mask are shown or hidden as one set
    const layers = boardLayers(part);
    let layerSet = null;
    if (layers.length) {
      const toggle = (prefix, key, id) => {
        const list = (p) => boardLayers(p).filter((f) => f.layer.startsWith(prefix));
        if (!list(part).length) return null;
        const c = host.check(t(key), !list(part).some((f) => f.layerHidden), (v) => { host.commit(t('kicad.layers.undo_show'), () => { for (const f of list(host.part)) { if (v) delete f.layerHidden; else f.layerHidden = true; } }); host.referenceChanged?.(); });
        c.querySelector('input').dataset.boardLayersShow = id;
        return c;
      };
      layerSet = el('div', { className: 'pc-actions', dataset: { boardLayers: '1' } }, toggle('cu', 'kicad.layers.show_copper', 'copper'), toggle('mask', 'kicad.layers.show_mask', 'mask'), el('p', { className: 'pc-note' }, t('kicad.layers.show_note')));
    }
    const list = el('ul', { className: 'pc-list', dataset: { bodyList: '1' } }, ...rows);
    host.stepsUnder?.attach(list);   // 0.16 MW.1336: the steps under each body, when its switch is on
    return el('div', { className: 'pc-block' }, sub(t('bodies.title', { n: bs.length + others.length })), host.stepsUnder?.switchRow(), manyBtn, layerSet, list, measuredRow(), partMassLine(), ...joined, fileColoursRow(), resetRow(lookIds), stepping, leave,
      hidden.length || (bs.length >= 2 && host.regen?.faceBody) ? el('div', { className: 'pc-actions' }, hidden.length ? el('p', { className: 'pc-note' }, t('bodies.hidden.note', { n: hidden.length })) : null,
        hidden.length ? host.btn(t('bodies.show_all'), () => host.commitView(t('bodies.undo.show_all'), () => setBodiesHidden(part, hidden.map((b) => b.id), false)), 'pc-btn btn-line btn-xs-cc', { dataset: { bodyShowAll: '1' } }) : null,
        host.regen?.faceBody ? host.btn(t('bodies.invert'), invertHidden, 'pc-btn btn-line btn-xs-cc', { title: t('bodies.invert.title'), dataset: { bodyInvert: '1' } }) : null) : null);
  }

  return { previewOn, startDraft, clearDraft: endDraft, draftAlive, draftPanel, get draft() { return draft; }, clearRing, create, panel, extra, onPick, cancel, pickBtn, bodiesBlock, hasFileColours, bodiesBefore, wrapList, step, hideFocus, invertHidden, endStep, setReference, setLock, isReference, joinWords, get slot() { return slot; }, get ringHeld() { return !!ring?.tc?.dragging; }, clearIfGone() { if (slot && !(draft && slot.id === DRAFT_ID) && !P.featureById(host.part, slot.id)) slot = null; } };
}
