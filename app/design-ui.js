/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-ui.js — the Design workspace's panels and picking for the features of design-features.js (reference planes,
 * axes and points, sweep, loft, draft, the extended extrude / hole / chamfer / fillet / revolve options). A UI module
 * (text reaches the DOM only through el()); partcraft.js owns the state and hands it in as `host` (getters), and calls:
 *   panel(f, grid, out)     the right-panel rows of a new feature type (true when it drew them)
 *   extra(f, grid)          the extra rows of extrude / hole / chamfer / fillet
 *   onPick(hit, ev)         a click in the view while a reference slot is waiting (true = taken)
 *   refsForView()           reference geometry and cosmetic threads for view3d (setRefs / sketch lines)
 *   create(type)            a new feature from the current selection
 * Slot picking: a panel's "Pick" button arms one slot (plane, point, face, edge, axis, path edge, loft face, region);
 * the next click in the view fills it (one undo step) and the slot disarms. Esc (host.cancelSlot) or Cancel drops it.
 */
import { loftWords } from './loft-ring-words.js';   // MW.1662
import { mountLoftMatch } from './loft-match-ui.js';   // MW.1770: matching points
import { openingsBlock } from './loft-openings-ui.js';   // MW.1771: sections with openings
import { nestLoops } from './loft-openings.js';
import { flatLoop } from './loft-section3.js';   // MW.1716
import { usableIds } from './path-runs.js';
import { loft3Words } from './loft-section3-words.js';
import { draftEdgeWords } from './draft-edge-words.js';   // 0.16 MW.1652
import { cornerChoice } from './corner-meet.js';   // MW.1623
import { cornerWords } from './corner-meet-words.js';
import { toolGroovePanel, toolGrooveProps } from './toolgroove-ui.js';   // MW.1530
import { followRows } from './wallrule-ui.js';   // ORS4.29
import { t } from './i18n.js';
import * as V from './vec.js';
import * as PU from './part-units.js';   // MW.1548: a distance read out in the part's unit
import * as P from './part.js';
import * as S from './sketch.js';
import { refForName, edgeRef, faceRef, findFace, findEdge } from './brep.js';
import { planeQuad } from './refgeom.js';
import { ISO_COARSE, THREAD_SOURCE, threadCallout, holeThread, holeForm, REF_TYPES } from './design-features.js';
import { THREAD_TABLES, THREAD_SOURCES, INCH_FORMS, TAPER_FORMS, nearestSize } from './threads.js';
import * as PM from './params-measure.js';   // 0.16 MW.1191: a depth taken from the part
import * as PR from './params.js';
import { chasingNames, namesOfMeasureRef } from './extrude-dir.js';
import { typeOver } from './screw-sizes.js';   // 0.14 MW.159
import { bodyLabel } from './bodies.js';   // 0.15 MW.723
import { sizedLabel } from './screw-ui.js';
import { exactWhy } from './exact-client.js';
import { sketchCurves } from './gordon.js';   // MW.1518: guide curves counted for a loft into a point
import { chainsOf, chainPoints, chordsOf } from './thin-region.js';
import { curveLabels } from './topo-names.js';
import { HELIX_TYPES, HELIX_ICONS, HELIX_HANDS, HELIX_BY, helixDims, COIL_ENDS, END_DEFAULTS, coilEnds, roundFace, nearerEnd } from './helix.js';   // 0.13 MW.2

/** MW.1771: a sketch a new loft takes by itself: one outline, with or without openings. */
const loftSection = (sk) => { const loops = S.profile(sk).loops; return !!loops?.length && !nestLoops(loops).code; };

export const DESIGN_TYPES = new Set(['plane', 'axis', 'point', 'sweep', 'pipe', 'loft', 'draft', 'toolgroove', ...HELIX_TYPES]);
export const DESIGN_ICONS = { plane: 'square-half', axis: 'arrows-vertical', point: 'crosshair', sweep: 'bezier2', pipe: 'sign-turn-right', loft: 'layers', draft: 'triangle-half', toolgroove: 'tools', ...HELIX_ICONS };
// Option lists [value, label]: the label is a getter (t() runs when a list is shown, never at import: workers and
// Node tests load this module before the language catalog arrives). `[v, l]` destructuring reads it then.
const lazyOptions = (prefix, values) => values.map((v) => Object.defineProperty([v], 1, { get: () => t(prefix + v), enumerable: true }));
export const EXTRUDE_END_OPTIONS = lazyOptions('ui.design.end.', ['blind', 'mid', 'through', 'upto', 'next', 'vertex', 'offset']);
export const HOLE_TYPE_OPTIONS = lazyOptions('ui.design.hole.', ['simple', 'cbore', 'csink', 'tapped', 'nut', 'insert', 'selftap', 'rivetnut']);
const OP_OPTIONS = lazyOptions('ui.design.op.', ['add', 'cut', 'intersect', 'new']);
// MW.1458: the mode `tangent` takes any face now, so it has its own words
const PLANE_MODE_OPTIONS = ['offset', 'angle', '3pt', 'mid', 'tangent', 'normal', 'edgept', 'midnormal', 'fit'].map((v) => Object.defineProperty([v], 1, { get: () => t('ui.design.plane_mode.' + (v === 'tangent' ? 'tangent_at' : v)), enumerable: true }));
const AXIS_MODE_OPTIONS = lazyOptions('ui.design.axis_mode.', ['2pt', 'cyl', 'planes', 'edge', 'normal', 'par', 'fixed']);
const POINT_MODE_OPTIONS = lazyOptions('ui.design.point_mode.', ['xyz', 'at', 'center', 'mid', 'meet', 'planes3', 'mass', 'share', 'edges']);
const REVOLVE_END_OPTIONS = lazyOptions('ui.design.revolve_end.', ['angle', 'face', 'plane', 'point']);
// slot kinds → status key ui.design.slot.<kind> ("Click … in the view for {name}. Esc cancels.")
const SLOT_KEYS = { taperEdge: 'taper_edge', plane: 'plane', point: 'point', face: 'face', edge: 'edge', axis: 'axis', pathEdge: 'path_edge', loftFace: 'loft_face', region: 'region', length: 'length', fitPoint: 'fit_point' };

export function installDesignUI(host) {
  const { el } = host;
  let slot = null;   // { id, key, kind, index? }
  let pointFirst = false;   // Loft › Pick point: the picked point goes before the sections instead of after them
  let lenPicks = [];   // 0.16 MW.1191: the faces or edges a depth is being taken from

  const feats = () => host.part.features;
  const before = (f) => feats().slice(0, P.indexOf(host.part, f.id));
  const nameOf = (id) => P.featureById(host.part, id)?.name || t('ui.design.deleted_feature');
  const isSlot = (f, key, index) => slot && slot.id === f.id && slot.key === key && (index === undefined || slot.index === index);
  function arm(f, key, kind, index) {
    if (isSlot(f, key, index)) { slot = null; host.status(''); host.renderProps(); return; }
    if (kind !== 'plane' && kind !== 'point' && kind !== 'region' && kind !== 'axis' && kind !== 'taperEdge' && !host.useExact && !host.regen?.named) { host.status(exactWhy(t('kernel.what.pick'), t('ui.design.exact.pick'))); return; }
    slot = { id: f.id, key, kind, index };
    host.status(t('ui.design.slot.' + (kind === 'axis' && HELIX_TYPES.has(f.type) ? 'helix_axis' : SLOT_KEYS[kind]), { name: f.name }), true);
    host.renderProps();
    host.focusStage();
  }
  const cancel = () => { if (!slot) return false; slot = null; lenPicks = []; host.status(t('ui.design.pick_cancelled')); host.renderProps(); return true; };
  const pickBtn = (f, key, kind, index, label = t('ui.design.pick')) => host.btn(isSlot(f, key, index) ? t('ui.design.picking') : label, () => arm(f, key, kind, index), isSlot(f, key, index) ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { slot: key + (index !== undefined ? index : '') } });
  const set = (f, label, fn) => host.setFeature(f.id, label, fn);
  const loftMatch = mountLoftMatch(host, { before: (f) => before(f), set });   // MW.1770

  // ---------------------------------------------------------------- words for references
  function planeWords(r) {
    if (!r) return t('ui.design.none');
    if (r.kind === 'base') return V.PLANE_NAMES[r.name];
    if (r.kind === 'ref') return nameOf(r.feature);
    if (r.kind === 'face') return host.faceWords(r.name || `${r.feature}.${r.face}${r.entity ? ':' + r.entity : ''}`);
    return t('ui.design.fixed_plane');
  }
  function pointWords(r) {
    if (!r) return t('ui.design.none');
    if (r.kind === 'fixed') return '(' + r.p.map((v) => V.fmt(v, 3)).join(', ') + ')';
    if (r.kind === 'ref') return nameOf(r.feature);
    if (r.kind === 'center') return t('ui.design.center_of', { a: host.faceWords(r.edge.faces[0]), b: host.faceWords(r.edge.faces[1]) });   // MW.1548
    if (r.kind === 'sketch') return r.entity === 'O' ? t('ui.design.origin_of', { name: nameOf(r.sketch) }) : t('ui.design.point_of', { id: r.entity, name: nameOf(r.sketch) });
    return t('ui.design.edge_end', { a: host.faceWords(r.edge.faces[0]), b: host.faceWords(r.edge.faces[1]) });
  }
  function dirWords(r) {
    if (!r) return t('ui.design.none');
    if (r.kind === 'world') return t('ui.design.world_axis', { axis: r.axis.toUpperCase() });
    if (r.kind === 'ref') return nameOf(r.feature);
    if (r.kind === 'axis') return t('ui.design.axis_of', { name: nameOf(r.feature) });
    if (r.kind === 'line') return t('ui.design.line_of', { name: nameOf(r.sketch) });
    if (r.kind === 'face') return t('ui.design.round_face', { face: host.faceWords(r.face.name) });   // MW.1246
    return t('ui.design.picked_edge');
  }
  const edgeWords = (r) => (r ? host.faceWords(r.faces[0]) + ' × ' + host.faceWords(r.faces[1]) : t('ui.design.none'));
  const faceWordsR = (r) => (r ? host.faceWords(r.name) : t('ui.design.none'));

  // ---------------------------------------------------------------- slot widgets
  const row = (label, ...kids) => [el('span', { className: 'k' }, label), el('span', { className: 'v pc-slot' }, ...kids)];
  function planeSlot(f, key, index, label) {
    const cur = index === undefined ? f[key] : f[key]?.[index];
    const opts = [['base:front', t('ui.design.front_plane')], ['base:top', t('ui.design.top_plane')], ['base:right', t('ui.design.right_plane')], ...before(f).filter((g) => g.type === 'plane').map((g) => ['ref:' + g.id, g.name])];
    const val = !cur ? '' : cur.kind === 'base' ? 'base:' + cur.name : cur.kind === 'ref' ? 'ref:' + cur.feature : 'cur';
    if (val === 'cur' || !cur) opts.push([val, cur ? planeWords(cur) : t('ui.design.pick_one')]);
    const s = host.selectInput(opts, val, (v) => {
      if (!v || v === 'cur') return;
      const [k, a] = v.split(':');
      const nr = k === 'base' ? { kind: 'base', name: a } : { kind: 'ref', feature: a };
      set(f, label, (g) => { if (index === undefined) g[key] = nr; else g[key][index] = nr; });
    });
    s.setAttribute('aria-label', label);
    return [el('label', { htmlFor: s.id }, label), el('span', { className: 'pc-slot' }, s, pickBtn(f, key, 'plane', index))];
  }
  const pointSlot = (f, key, index, label) => row(label, el('span', { className: 'grow' }, pointWords(index === undefined ? f[key] : f[key]?.[index])), pickBtn(f, key, 'point', index));
  const faceSlot = (f, key, label) => row(label, el('span', { className: 'grow' }, faceWordsR(f[key])), pickBtn(f, key, 'face'));
  const edgeSlot = (f, key, label) => row(label, el('span', { className: 'grow' }, edgeWords(f[key])), pickBtn(f, key, 'edge'));
  function dirSlot(f, key, label, { allowNull = null, edgeWords: onEdge = null } = {}) {
    const cur = f[key];
    const opts = [];
    if (allowNull) opts.push(['', allowNull]);
    opts.push(['world:x', t('ui.design.world_axis', { axis: 'X' })], ['world:y', t('ui.design.world_axis', { axis: 'Y' })], ['world:z', t('ui.design.world_axis', { axis: 'Z' })]);
    for (const g of before(f)) {
      if (g.type === 'axis') opts.push(['ref:' + g.id, g.name]);
      if (g.type === 'plane') opts.push(['ref:' + g.id, t('ui.design.its_normal', { name: g.name })]);
      if (g.type === 'revolve') opts.push(['axis:' + g.id, t('ui.design.axis_of_opt', { name: g.name })]);
    }
    const val = onEdge ? 'cur' : !cur ? '' : cur.kind === 'world' ? 'world:' + cur.axis : cur.kind === 'ref' ? 'ref:' + cur.feature : cur.kind === 'axis' ? 'axis:' + cur.feature : 'cur';
    if (val === 'cur') opts.push(['cur', onEdge || dirWords(cur)]);
    if (!cur && !onEdge && !allowNull) opts.unshift(['', t('ui.design.pick_one')]);
    const s = host.selectInput(opts, val, (v) => {
      if (v === 'cur') return;
      const [k, a] = v.split(':');
      const nr = !v ? null : k === 'world' ? { kind: 'world', axis: a } : k === 'ref' ? { kind: 'ref', feature: a } : { kind: 'axis', feature: a };
      set(f, label, (g) => { g[key] = nr; if (g.type === 'axis' && g.mode === 'par') g.edge = null; });
    });
    return [el('label', { htmlFor: s.id }, label), el('span', { className: 'pc-slot' }, s, pickBtn(f, key, 'axis'))];
  }
  const opSelect = (f) => host.field(t('ui.design.operation'), host.selectInput(OP_OPTIONS, f.op, (v) => set(f, t('ui.design.operation'), (g) => { g.op = v; })));

  // ---------------------------------------------------------------- picking into a slot
  function onPick(h, ev) {
    if (!slot) return false;
    const f = P.featureById(host.part, slot.id);
    if (!f) { slot = null; return false; }
    const regen = host.regen;
    const face = h && h.kind === 'face' && (regen?.exact || regen?.named) && h.face !== undefined ? regen.faces[h.face] : null;
    const edge = h && h.kind === 'edge' && (regen?.exact || regen?.named) && h.edge !== undefined ? regen.edges[h.edge] : null;
    const refHit = h && h.kind === 'ref' ? P.featureById(host.part, h.id) : null;
    // what = plane|point|face|edge|direction|path_edge|section|region: undo label ui.design.put.<what>, status ….<what>_set
    const put = (what, val) => {
      const { key, index } = slot;
      slot = null;
      set(f, t('ui.design.put.' + what), (g) => {
        if (key === 'sections.point') { g.sections = pointFirst ? [{ point: val }, ...g.sections] : [...g.sections, { point: val }]; return; }
        if (key === 'axis' && g.type === 'axis' && g.mode === 'par') g.edge = null;
        if (key === 'turn.through') g.turn = { ...g.turn, through: val };   // MW.1494: the point a Move face turns about
        else if (key.startsWith('dir.')) g.dir = { ...g.dir, [key.slice(4)]: val };   // 0.16 MW.1191: Direction: Normal to a face / Through two points
        else if (key === 'path') g.path = [...g.path, val];
        else if (key === 'sections') g.sections = [...g.sections, val];
        else if (key === 'rails') g.rails = [...(g.rails || []), val];
        else if (key === 'regions') g.regions = [...(g.regions || []), val];
        else if (index === undefined) g[key] = val;
        else { g[key] = [...(g[key] || [])]; g[key][index] = val; }
      });
      host.status(t('ui.design.put.' + what + '_set', { name: f.name }));
    };
    // every refusal ends "Esc cancels." inside its own text (ui.design.nope.*)
    const nope = (key) => { host.status(t('ui.design.nope.' + key), true); return true; };
    switch (slot.kind) {
      case 'length': {   // 0.16 MW.1191: collect up to two faces or edges that the depth is measured between
        const hit = face ? { kind: 'face', index: h.face, local: face.at } : edge ? { kind: 'edge', index: h.edge, at: edge.at, local: edge.at } : null;
        if (!hit) return nope('length_pick');
        const pick = { ...hit, target: { build: regen }, matrix: null };
        const ref = PM.refFor(regen, pick);
        if (!ref) return nope('length_unnamed');
        const chased = chasingNames(namesOfMeasureRef(ref), f.id, feats().map((g) => g.id));
        if (chased) { host.status(t('app.extrude.length_chases', { name: host.faceWords(chased) }), true); return true; }
        lenPicks = [...lenPicks, pick].slice(-2);
        host.renderProps();
        host.status(t('app.extrude.length_picked', { n: lenPicks.length }), true);
        return true;
      }
      case 'plane':
        if (h && h.kind === 'plane') return put('plane', { kind: 'base', name: h.name }), true;
        if (refHit && refHit.type === 'plane' && refHit.id !== f.id) return put('plane', { kind: 'ref', feature: refHit.id }), true;
        if (face && face.type === 'plane') return face.name ? (put('plane', refForName(face.name)), true) : nope('face_unnamed');
        // 0.16 MW.1508: an extrude goes up to a curved face of a linked body too
        if (slot.key === 'upto' && f.type === 'extrude' && face?.name && ['lk', 'lref'].some((k) => P.featureById(host.part, face.name.split('.')[0])?.[k])) return put('plane', { kind: 'face', feature: face.name.split('.')[0], face: 'named', name: face.name }), true;
        if (slot.key === 'startFace' && f.type === 'hole' && face) return nope('start_curved');   // MW.1754
        return nope('plane');
      case 'point': {
        if (refHit && refHit.type === 'point') return put('point', { kind: 'ref', feature: refHit.id }), true;
        if (edge) { const p = nearestEnd(edge, h, ev && Number.isFinite(ev.clientX) ? ev : null)   /* 0.16 MW.1191: always the end nearest the click (a straight edge's hit segment is the whole edge, so its middle told nothing and the first end won) */; return put('point', { kind: 'vertex', edge: edgeRef(edge), p: p.map((v) => +v.toFixed(6)) }), true; }
        if (h && h.kind === 'face') return put('point', { kind: 'fixed', p: h.point.map((v) => +v.toFixed(6)) }), true;
        return nope('point');
      }
      case 'fitPoint': {   // 0.16 MW.1548: stays armed; a corner, both ends of an edge, a circle's center or a reference point
        let add = null;
        if (refHit && refHit.type === 'point') add = [{ kind: 'ref', feature: refHit.id }];
        else if (edge) {
          const ref = edgeRef(edge), end = (p) => ({ kind: 'vertex', edge: ref, p: [...p] });
          const closed = edge.type === 'circle' && V.len(V.sub(edge.a, edge.b)) < 1e-6;
          const near = !closed && ev && Number.isFinite(ev.clientX) ? nearestEnd(edge, h, ev) : null;
          if (near && screenGap(near, ev) <= 10) add = [end(near)];
          else add = edge.type === 'circle' ? [{ kind: 'center', edge: ref }] : [end(edge.a), end(edge.b)];
        }
        if (!add) return nope('fit_point');
        const k = slot;
        addFit(f, add);
        slot = k; host.renderProps();
        return true;
      }
      case 'face': if (face && face.name) return put('face', faceRef(face)), true; return nope('face');
      case 'edge': if (edge) return put('edge', edgeRef(edge)), true; return nope('edge');
      case 'axis':
        if (refHit && (refHit.type === 'axis' || refHit.type === 'plane') && refHit.id !== f.id) return put('direction', { kind: 'ref', feature: refHit.id }), true;
        if (h && h.kind === 'face' && HELIX_TYPES.has(f.type)) {   // MW.1246: the helix lies on a round face, from its end nearest the click
          const rf = face && face.name && regen.mesh?.triFace ? roundFace(face, h.face, regen.mesh, regen.mesh.triFace) : null;
          if (!rf) return nope('round_face');
          return put('direction', { kind: 'face', face: faceRef(face), end: nearerEnd(rf, h.point) }), true;
        }
        if (h && h.kind === 'edge') {
          const a = edge ? edge.a : h.a, b = edge ? edge.b : h.b;
          if (edge && edge.type !== 'line') return nope('curved');
          // MW.1246: an axis Parallel through a point keeps the edge itself, so it follows the part
          if (f.type === 'axis' && f.mode === 'par' && edge) {
            slot = null;
            set(f, t('ui.design.put.direction'), (g) => { g.axis = null; g.edge = edgeRef(edge); });
            host.status(t('ui.design.put.direction_set', { name: f.name }));
            return true;
          }
          return put('direction', { kind: 'fixed', o: a.map((v) => +v.toFixed(9)), d: V.norm(V.sub(b, a)).map((v) => +v.toFixed(12)) }), true;
        }
        return nope('axis');
      case 'pathEdge': if (edge) { slot = { ...slot, kind: 'pathEdge' }; const k = slot; put('path_edge', { edge: edgeRef(edge) }); slot = k; host.renderProps(); host.status(t('ui.design.path_edge_added', { name: f.name }), true); return true; } return nope('edge');
      case 'loftFace': if (face && face.name) return put('section', { face: faceRef(face) }), true; return nope('flat_face');
      case 'taperEdge': {
        const id = taperHit(f, h, ev);
        if (!id) return nope('taper_edge');
        const has = (f.taperEdges || []).includes(id), k = slot, edge = taperEdgeWords(f, id);
        set(f, t('ui.design.undo.taper_edge'), (g) => { const l = has ? (g.taperEdges || []).filter((x) => x !== id) : [...(g.taperEdges || []), id]; if (l.length) g.taperEdges = l; else delete g.taperEdges; });
        onlyPicked.add(f.id);
        slot = k; host.renderProps();
        host.status(t(has ? 'ui.design.taper_edge_off' : 'ui.design.taper_edge_on', { name: f.name, edge }), true);
        return true;
      }
      case 'region': {
        const fr = regen?.frames.get(f.sketch);
        if (!fr || !ev) return nope('sketch_not_built');
        const ray = host.view.ray(ev.clientX, ev.clientY).ray;
        const n = fr.n, den = n[0] * ray.direction.x + n[1] * ray.direction.y + n[2] * ray.direction.z;
        if (Math.abs(den) < 1e-9) return nope('edge_on');
        const o = [ray.origin.x, ray.origin.y, ray.origin.z];
        const tt = V.dot(V.sub(fr.o, o), n) / den;   // ray parameter (not named t: that is the i18n function)
        const p = V.add(o, V.mul([ray.direction.x, ray.direction.y, ray.direction.z], tt));
        const q = V.toPlane(fr, p).map((v) => +v.toFixed(6));
        const k = slot;
        put('region', q);
        slot = k; host.renderProps();
        host.status(t('ui.design.region_picked', { name: f.name, at: q.join(', ') }), true);
        return true;
      }
    }
    return false;
  }
  // ---------------------------------------------------------------- a taper on only the picked edges of the outline
  const onlyPicked = new Set();   // features whose panel shows Only picked edges while nothing is picked yet
  const OUTLINE = new Set(['line', 'arc', 'circle', 'spline', 'ellipse', 'conic']);
  const sketchItem = (f, id) => host.part.features.find((g) => g.id === f.sketch)?.sketch?.entities.find((e) => e.id === id);
  function taperEdgeWords(f, id) {
    const e = sketchItem(f, id);
    return t(!e ? 'ui.design.taper_edge_missing' : e.type === 'line' ? 'ui.design.taper_edge_line' : e.type === 'arc' ? 'ui.design.taper_edge_arc' : 'ui.design.taper_edge_curve', { id: (e && curveLabels(host.part.features.find((g) => g.id === f.sketch).sketch).get(id)) || id });   // the name the view shows on hover
  }
  /** The sketch curves of the extrude's outline as polylines in the model: [{ id, pts }]. */
  function outlineCurves(f) {
    const sk = host.part.features.find((g) => g.id === f.sketch)?.sketch, fr = host.regen?.frames.get(f.sketch);
    if (!sk || !fr) return [];
    const chains = chainsOf(sk, { text: false });
    if (chains.error) return [];
    return chains.flatMap((c) => c.segs.filter((s) => { const e = sketchItem(f, s.id); return e && OUTLINE.has(e.type); }).map((s) => {
      const one = { closed: s.type === 'circle' || !!s.loop, segs: [s] };
      const pts = chainPoints(one, chordsOf(one, 64));
      if (one.closed) pts.push(pts[0]);
      return { id: s.id, pts: pts.map((p) => V.toWorld(fr, p[0], p[1])) };
    }));
  }
  /** The sketch curve a click means: the one drawn nearest it on screen (within 10 px), else the side wall that was clicked. */
  function taperHit(f, h, ev) {
    if (ev && Number.isFinite(ev.clientX)) {
      const box = host.view.canvas.getBoundingClientRect(), cam = host.view.camera;
      const at = (q) => { const v = new (cam.position.constructor)(q[0], q[1], q[2]).project(cam); return [box.left + (v.x + 1) / 2 * box.width, box.top + (1 - v.y) / 2 * box.height]; };
      let best = null;
      for (const c of outlineCurves(f)) {
        const P2 = c.pts.map(at);
        for (let i = 0; i + 1 < P2.length; i++) {
          const a = P2[i], b = P2[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
          const u = l > 0 ? Math.max(0, Math.min(1, ((ev.clientX - a[0]) * dx + (ev.clientY - a[1]) * dy) / l)) : 0;
          const d = Math.hypot(ev.clientX - a[0] - u * dx, ev.clientY - a[1] - u * dy);
          if (d <= 10 && (!best || d < best.d)) best = { d, id: c.id };
        }
      }
      if (best) return best.id;
    }
    const face = h && h.kind === 'face' && h.face !== undefined ? host.regen?.faces?.[h.face] : null;
    const m = face?.name && /^(.+?)\.side2?:(.+)$/.exec(face.name);
    if (!m || m[1] !== f.id) return null;
    const id = f.thin ? m[2].replace(/_(t|a|b)$/, '') : m[2];
    return sketchItem(f, id) ? id : null;
  }
  function taperEdgeRows(f, grid) {
    if (!f.taper && !(f.two && f.end === 'blind' && f.taper2) && !f.taperEdges?.length) return;
    const list = f.taperEdges || [], picked = list.length > 0 || onlyPicked.has(f.id);
    const sel = host.selectInput([['all', t('ui.design.taper_on_all')], ['picked', t('ui.design.taper_on_picked')]], picked ? 'picked' : 'all', (v) => {
      if (v === 'picked') { onlyPicked.add(f.id); host.renderProps(); return; }
      onlyPicked.delete(f.id);
      if (slot?.kind === 'taperEdge') { slot = null; host.status(''); }
      if (f.taperEdges?.length) set(f, t('ui.design.undo.taper_edges'), (g) => { delete g.taperEdges; });
      else host.renderProps();
    });
    sel.dataset.taperOn = '1';
    grid.push(...host.field(t('ui.design.taper_on'), sel));
    if (!picked) return;
    // a label and a slot, not a k / v row: the property grid would turn that into read-only text and lose the button
    grid.push(el('label', {}, t('ui.design.taper_edges')), el('span', { className: 'pc-slot' }, el('span', { className: 'grow' }, t('ui.design.taper_edges_count', { n: list.length })), pickBtn(f, 'taperEdges', 'taperEdge', undefined, t('ui.design.taper_edges_pick'))));
    for (const id of list) {
      grid.push(el('span', { className: 'span pc-slot', dataset: { taperEdge: id } }, el('span', { className: 'grow' }, taperEdgeWords(f, id)),
        host.btn(t('ui.design.taper_edge_remove'), () => set(f, t('ui.design.undo.taper_edge'), (g) => { const l = (g.taperEdges || []).filter((x) => x !== id); if (l.length) g.taperEdges = l; else delete g.taperEdges; onlyPicked.add(f.id); }), 'pc-btn btn-line btn-xs-cc')));
    }
    if (!list.length) grid.push(el('span', { className: 'span pc-muted' }, t('ui.design.taper_edges_none')));
  }

  /** The end of edge e a point pick means. 0.14 MW.171: with the click given, the end nearest it on screen (a straight edge's
   *  drawn segment is the whole edge, so its middle cannot tell the two ends apart). */
  function nearestEnd(e, h, click = null) {
    if (click) {
      const box = host.view.canvas.getBoundingClientRect(), cam = host.view.camera;
      const away = (q) => { const v = new (cam.position.constructor)(q[0], q[1], q[2]).project(cam); return Math.hypot(box.left + (v.x + 1) / 2 * box.width - click.clientX, box.top + (1 - v.y) / 2 * box.height - click.clientY); };
      return away(e.a) <= away(e.b) ? e.a : e.b;
    }
    const m = h.a && h.b ? V.mul(V.add(h.a, h.b), 0.5) : e.at; return V.len(V.sub(e.a, m)) <= V.len(V.sub(e.b, m)) ? e.a : e.b;
  }

  // ---------------------------------------------------------------- 0.16 MW.1548: a plane fitted to points
  const lengthWords = (mm) => (PU.isMm() ? t('ui.design.touch_mm', { d: V.fmt(mm, 6) }) : PU.markOf() ? `${PU.num(mm, 'len', PU.current(), 6)} ${PU.markOf()}` : PU.show(mm));
  const screenGap = (p, ev) => {
    const box = host.view.canvas.getBoundingClientRect(), cam = host.view.camera, v = new (cam.position.constructor)(p[0], p[1], p[2]).project(cam);
    return Math.hypot(box.left + (v.x + 1) / 2 * box.width - ev.clientX, box.top + (1 - v.y) / 2 * box.height - ev.clientY);
  };
  /** The direction from the model to the eye, as it is now: the side a fitted plane's normal takes and keeps. */
  const towardEye = () => { const cam = host.view.camera, d = cam.getWorldDirection(cam.position.clone()); return [-d.x, -d.y, -d.z].map((v) => +v.toFixed(9) || 0); };
  /** The same place twice is one point: a corner is named by its position, however many edges meet there. */
  const samePoint = (a, b) => (a.kind === 'vertex' && b.kind === 'vertex' ? V.len(V.sub(a.p, b.p)) < 1e-6 : JSON.stringify(a.kind === 'center' ? a.edge.faces : a) === JSON.stringify(b.kind === 'center' ? b.edge.faces : b) && a.kind === b.kind);
  function addFit(f, add) {
    const have = (f.points || []).filter(Boolean);
    const fresh = add.filter((p, i) => !have.some((q) => samePoint(p, q)) && !add.slice(0, i).some((q) => samePoint(p, q)));
    if (!fresh.length) { host.status(t('ui.design.fit.already'), true); return; }
    set(f, t('ui.design.fit.undo_add'), (g) => { g.points = [...have, ...fresh]; if (!g.toward) g.toward = towardEye(); });
    host.status(t('ui.design.fit.added', { name: f.name, n: have.length + fresh.length }), true);
  }
  function fitRows(f, grid) {
    const list = (f.points || []).filter(Boolean);
    list.forEach((p, i) => {
      const drop = host.btn(t('ui.design.fit.remove'), () => set(f, t('ui.design.fit.undo_remove'), (g) => { g.points = list.filter((_, j) => j !== i); }), 'pc-btn btn-plot btn-xs-cc');
      drop.dataset.fitRemove = String(i);
      grid.push(...row(t('ui.design.point_n', { n: i + 1 }), el('span', { className: 'grow', dataset: { fitPoint: p.kind } }, pointWords(p)), drop));
    });
    const opts = [['', t('ui.design.fit.choose')]];
    for (const g of before(f)) {
      if (g.type === 'point') opts.push(['ref:' + g.id, g.name]);
      if (g.type === 'sketch') S.loosePoints(g.sketch).forEach((p, i) => opts.push([`sk:${g.id}:${p.id}`, t('ui.design.revolve_end.sketch_point', { name: g.name, n: i + 1 })]));
    }
    const sel = host.selectInput(opts, '', (x) => {
      if (!x) return;
      const [k, a, b] = x.split(':');
      addFit(f, [k === 'ref' ? { kind: 'ref', feature: a } : { kind: 'sketch', sketch: a, entity: b }]);
    });
    sel.setAttribute('aria-label', t('ui.design.fit.add'));
    sel.dataset.fitAdd = '1';
    const pick = pickBtn(f, 'fit', 'fitPoint', undefined, t('ui.design.fit.pick'));
    grid.push(el('label', { htmlFor: sel.id }, t('ui.design.fit.add')), el('span', { className: 'pc-slot' }, sel, pick));
    grid.push(el('span', { className: 'span pc-muted' }, t('ui.design.fit.note')));
  }

  // 0.15 MW.723: the Center of mass point: a Body list only where the part has several bodies just before the point
  function massPointFields(f, grid) {
    let ids = [];
    for (const g of before(f).reverse()) { const x = host.regen?.results.get(g.id); if (x && x.status === 'ok' && Array.isArray(x.bodies)) { ids = x.bodies; break; } }
    if (ids.length > 1 || f.body) {
      const word = (id) => bodyLabel(host.part, id);
      const opts = [['', t('ui.design.mass_point.whole')], ...ids.map((id) => [id, word(id)]), ...(f.body && !ids.includes(f.body) ? [[f.body, t('ui.bodies.gone', { name: word(f.body) })]] : [])];
      const s = host.selectInput(opts, f.body || '', (v) => set(f, t('ui.design.mass_point.body'), (g) => { if (v) g.body = v; else delete g.body; }));
      s.dataset.massBody = '1';
      grid.push(el('label', { htmlFor: s.id }, t('ui.design.mass_point.body')), el('span', { className: 'pc-slot' }, s));
    }
  }

  // ---------------------------------------------------------------- panels of the new types
  function panel(f, grid, out) {
    const r = host.regen?.results.get(f.id);
    if (f.type === 'plane') {
      grid.push(...host.field(t('ui.design.type'), host.selectInput(PLANE_MODE_OPTIONS, f.mode, (v) => set(f, t('ui.design.undo.plane_type'), (g) => {
        g.mode = v;
        if (v === 'fit') { g.points = (g.points || []).filter(Boolean); g.toward = towardEye(); }
        else { delete g.toward; if (g.points?.length > 3) g.points = g.points.slice(0, 3); }
      }))));
      if (f.mode === 'fit') fitRows(f, grid);
      if (['offset', 'angle', 'mid'].includes(f.mode)) grid.push(...planeSlot(f, 'planes', 0, f.mode === 'mid' ? t('ui.design.first_plane') : t('ui.design.from_plane')));
      if (f.mode === 'mid') grid.push(...planeSlot(f, 'planes', 1, t('ui.design.second_plane')));
      if (f.mode === 'offset') grid.push(...host.field(t('ui.design.distance_mm'), host.numInput(f.d, (v) => set(f, t('ui.design.undo.distance'), (g) => { g.d = v; }), { key: f.id + '.d' })));
      if (f.mode === 'angle') { grid.push(...dirSlot(f, 'axis', t('ui.design.turn_about'))); grid.push(...host.field(t('ui.design.angle_deg'), host.numInput(f.angle, (v) => set(f, t('ui.design.undo.angle'), (g) => { g.angle = v; }), { key: f.id + '.angle', min: -360, max: 360 }))); }
      if (f.mode === '3pt') for (let i = 0; i < 3; i++) grid.push(...pointSlot(f, 'points', i, t('ui.design.point_n', { n: i + 1 })));
      if (f.mode === 'tangent') touchRows(f, grid);
      if (f.mode === 'normal') { grid.push(...edgeSlot(f, 'edge', t('ui.design.edge'))); grid.push(...pointSlot(f, 'points', 0, t('ui.design.at_point'))); }
      if (f.mode === 'edgept') { grid.push(...edgeSlot(f, 'edge', t('ui.design.straight_edge'))); grid.push(...dirSlot(f, 'axis', t('ui.design.or_axis'), { allowNull: t('ui.design.none_use_edge') })); grid.push(...pointSlot(f, 'points', 0, t('ui.design.through_point'))); }
      if (f.mode === 'midnormal') { grid.push(...edgeSlot(f, 'edge', t('ui.design.edge'))); grid.push(el('span', { className: 'span pc-muted' }, t('ui.design.between_points'))); grid.push(...pointSlot(f, 'points', 0, t('ui.design.point_n', { n: 1 }))); grid.push(...pointSlot(f, 'points', 1, t('ui.design.point_n', { n: 2 }))); }
      grid.push(host.check(t('ui.design.flip_normal'), f.flip, (v) => set(f, t('ui.design.undo.flip'), (g) => { g.flip = v; })));
      const g = host.regen?.refGeom?.get(f.id);
      if (g) out.push(el('dl', { className: 'pc-dl' }, el('dt', {}, t('ui.design.normal')), el('dd', {}, g.frame.n.map((v) => V.fmt(v, 4)).join(', ')), el('dt', {}, t('ui.design.through')), el('dd', {}, g.center.map((v) => V.fmt(v, 3)).join(', ')),
        ...(f.mode === 'fit' && Number.isFinite(g.maxDist) ? [el('dt', {}, t('ui.design.fit.max')), el('dd', { dataset: { fitMax: String(g.maxDist) } }, lengthWords(g.maxDist))] : []),
        ...(f.mode === 'tangent' && Number.isFinite(g.dist) ? [el('dt', {}, t('ui.design.touch_dist')), el('dd', { dataset: { touchDist: '1' } }, t('ui.design.touch_mm', { d: V.fmt(g.dist, 3) }))] : [])));
      out.push(el('div', { className: 'pc-actions' }, host.btn(t('ui.design.sketch_on_it'), () => host.startSketchOn({ kind: 'ref', feature: f.id }), 'pc-btn btn-plot btn-xs-cc is-primary', { disabled: r?.status !== 'ok' })));
      if (g?.approx) out.push(el('p', { className: 'pc-note', dataset: { refApprox: '1' } }, t('ui.design.ref_approx')));
      if (f.mode === 'fit' && g) out.push(el('p', { className: 'pc-note' }, t('app.mesh.large_confirm')));
      out.push(el('p', { className: 'pc-note' }, t('ui.design.plane_note')));
      return true;
    }
    if (f.type === 'axis') {
      grid.push(...host.field(t('ui.design.type'), host.selectInput(AXIS_MODE_OPTIONS, f.mode, (v) => {
        const now = host.regen?.refGeom?.get(f.id);   // Fixed starts from where the axis is
        set(f, t('ui.design.undo.axis_type'), (g) => { g.mode = v; if (v === 'fixed') { g.o = [...(g.o || now?.o || [0, 0, 0])]; g.d = [...(g.d || now?.d || [0, 0, 1])]; } });
      })));
      if (f.mode === 'fixed') for (const [key, label] of [['o', 'ui.design.coord_mm'], ['d', 'ui.design.axis_dir_part']]) ['X', 'Y', 'Z'].forEach((a, i) => {
        const box = host.numInput(f[key][i], (v) => set(f, t('ui.design.undo.coordinates'), (g) => { const next = [...g[key]]; next[i] = v; if (key === 'o' || Math.hypot(...next) > 1e-9) g[key] = next; }), key === 'd' ? { kind: 'number' } : {});
        box.dataset.fixedAxis = key + i;
        grid.push(...host.field(t(label, { axis: a }), box));   // 0.16 MW.1489
      });
      if (f.mode === '2pt') { grid.push(...pointSlot(f, 'points', 0, t('ui.design.point_n', { n: 1 }))); grid.push(...pointSlot(f, 'points', 1, t('ui.design.point_n', { n: 2 }))); }
      if (f.mode === 'cyl') grid.push(...faceSlot(f, 'face', t('ui.design.face')));
      if (f.mode === 'planes') { grid.push(...planeSlot(f, 'planes', 0, t('ui.design.first_plane'))); grid.push(...planeSlot(f, 'planes', 1, t('ui.design.second_plane'))); }
      if (f.mode === 'edge') grid.push(...edgeSlot(f, 'edge', t('ui.design.edge')));
      if (f.mode === 'normal') { grid.push(...planeSlot(f, 'planes', 0, t('ui.design.face'))); grid.push(...pointSlot(f, 'points', 0, t('ui.design.through_point'))); }
      if (f.mode === 'par') { grid.push(...dirSlot(f, 'axis', t('ui.design.direction'), { edgeWords: f.edge ? t('ui.design.edge_dir', { words: edgeWords(f.edge) }) : null })); grid.push(...pointSlot(f, 'points', 0, t('ui.design.through_point'))); }   // MW.1246
      const g = host.regen?.refGeom?.get(f.id);
      if (g) out.push(el('dl', { className: 'pc-dl' }, el('dt', {}, t('ui.design.direction')), el('dd', {}, g.d.map((v) => V.fmt(v, 4)).join(', ')), el('dt', {}, t('ui.design.through')), el('dd', {}, g.o.map((v) => V.fmt(v, 3)).join(', '))));
      if (g?.approx) out.push(el('p', { className: 'pc-note', dataset: { refApprox: '1' } }, t('ui.design.ref_approx')));
      out.push(el('p', { className: 'pc-note' }, t('ui.design.axis_note')));
      return true;
    }
    if (f.type === 'point' && f.spot) { host.spotPanel(f, grid, out); return true; }   // 0.14 MW.270: a named spot has its own card
    if (f.type === 'point') {
      grid.push(...host.field(t('ui.design.type'), host.selectInput(POINT_MODE_OPTIONS, f.mode, (v) => set(f, t('ui.design.undo.point_type'), (g) => { g.mode = v; if ((v === 'meet' || v === 'planes3') && !g.planes) g.planes = []; if (v !== 'mass') delete g.body; }))));
      if (f.mode === 'mass') massPointFields(f, grid);
      if (f.mode === 'xyz') ['X', 'Y', 'Z'].forEach((a, i) => grid.push(...host.field(t('ui.design.coord_mm', { axis: a }), host.numInput(f.p[i], (v) => set(f, t('ui.design.undo.coordinates'), (g) => { g.p = [...g.p]; g.p[i] = v; })))));
      if (f.mode === 'at') grid.push(...pointSlot(f, 'points', 0, t('ui.design.at')));
      if (f.mode === 'center') grid.push(...edgeSlot(f, 'edge', t('ui.design.circle_edge')));
      if (f.mode === 'mid') { grid.push(...edgeSlot(f, 'edge', t('ui.design.edge'))); grid.push(el('span', { className: 'span pc-muted' }, t('ui.design.between_points'))); grid.push(...pointSlot(f, 'points', 0, t('ui.design.point_n', { n: 1 }))); grid.push(...pointSlot(f, 'points', 1, t('ui.design.point_n', { n: 2 }))); }
      if (f.mode === 'meet') {
        grid.push(...edgeSlot(f, 'edge', t('ui.design.edge')));
        grid.push(...dirSlot(f, 'axis', t('ui.design.or_axis'), { allowNull: t('ui.design.none_use_edge') }));
        grid.push(...planeSlot(f, 'planes', 0, t('ui.design.meets_plane')));
        grid.push(...faceSlot(f, 'face', t('ui.design.or_face')));
        grid.push(host.check(t('ui.design.other_crossing'), f.flip, (v) => set(f, t('ui.design.undo.other_crossing'), (g) => { if (v) g.flip = true; else delete g.flip; })));
      }
      if (f.mode === 'share') {   // 0.17 ORS4.25
        grid.push(...edgeSlot(f, 'edge', t('ui.design.edge')));
        grid.push(...host.field(t('ui.design.share_by'), host.selectInput([['share', t('ui.design.share_by_share')], ['length', t('ui.design.share_by_length')]], f.byLength ? 'length' : 'share', (v) => set(f, t('ui.design.undo.point_type'), (g) => { if (v === 'length') { g.byLength = true; g.along = 10; } else { delete g.byLength; g.along = 0.5; } }))));
        grid.push(...host.field(t(f.byLength ? 'ui.design.share_length' : 'ui.design.share_value'), host.numInput(f.along ?? 0.5, (v) => set(f, t('ui.design.undo.point_type'), (g) => { g.along = v; }), { min: 0, max: f.byLength ? 1e6 : 1, key: f.id + '.along' })));
        grid.push(host.check(t('ui.design.from_other_end'), !!f.flip, (v) => set(f, t('ui.design.undo.other_crossing'), (g) => { if (v) g.flip = true; else delete g.flip; })));
      }
      if (f.mode === 'edges') {
        grid.push(...edgeSlot(f, 'edge', t('ui.design.first_edge')));
        grid.push(...edgeSlot(f, 'edge2', t('ui.design.second_edge')));
        grid.push(host.check(t('ui.design.other_crossing'), !!f.flip, (v) => set(f, t('ui.design.undo.other_crossing'), (g) => { if (v) g.flip = true; else delete g.flip; })));
      }
      if (f.mode === 'planes3') for (let i = 0; i < 3; i++) grid.push(...planeSlot(f, 'planes', i, t(['ui.design.first_plane', 'ui.design.second_plane', 'ui.design.third_plane'][i])));
      const pg = host.regen?.refGeom?.get(f.id);
      if (pg?.approx) out.push(el('p', { className: 'pc-note', dataset: { refApprox: '1' } }, t('ui.design.ref_approx')));
      if (pg) out.push(el('dl', { className: 'pc-dl' }, el('dt', {}, t('ui.design.at')), el('dd', { dataset: { pointAt: '1' } }, pg.p.map((v) => V.fmt(v, 4)).join(', '))));
      if (f.mode === 'mass') out.push(el('p', { className: 'pc-note' }, t('ui.design.mass_point.note')));
      return true;
    }
    if (f.type === 'helix' || f.type === 'coil') { helixPanel(f, grid, out, r); return true; }
    if (f.type === 'sweep') {
      grid.push(el('span', { className: 'k' }, t('ui.design.profile')), el('span', { className: 'v' }, nameOf(f.sketch)));
      grid.push(...opSelect(f));
      // MW.1662: the profile where it is drawn, or carried to the start of the path
      const at = host.selectInput([['drawn', loftWords('ui.design.sweep.profile_drawn')], ['start', loftWords('ui.design.sweep.profile_start')]], f.profileAt || 'drawn', (v) => set(f, loftWords('ui.design.sweep.undo_profile'), (g) => { if (v === 'start') g.profileAt = 'start'; else { delete g.profileAt; delete g.profileTurn; } }));
      at.dataset.profileAt = '';
      grid.push(...host.field(loftWords('ui.design.sweep.profile_at'), at));
      if (f.profileAt === 'start') {
        const spin = host.numInput(f.profileTurn ?? 0, (v) => set(f, loftWords('ui.design.sweep.undo_profile'), (g) => { if (v) g.profileTurn = v; else delete g.profileTurn; }), { key: f.id + '.profileTurn', min: -360, max: 360 });
        spin.dataset.profileTurn = '';
        grid.push(...host.field(loftWords('ui.design.sweep.profile_turn'), spin));
        grid.push(el('span', { className: 'span pc-muted', dataset: { profileNote: '' } }, loftWords('ui.design.sweep.profile_note')));
      }
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      const helices = before(f).filter((g) => g.type === 'helix');   // 0.14 MW.536: a Helix as the path
      if (helices.length || f.helix) {
        const pathSel = host.selectInput([['', t('ui.design.sweep.path_sketch')], ...helices.map((g) => [g.id, g.name])], f.helix || '',
          (v) => set(f, t('ui.design.undo.path'), (h) => { if (v) { h.helix = v; h.path = []; h.scale = 1; delete h.twist; delete h.taper; } else delete h.helix; }));
        pathSel.dataset.helixPath = '1';
        out.push(el('div', { className: 'pc-props' }, ...host.field(t('ui.design.sweep.path_kind'), pathSel)));
      }
      if (f.helix) {
        const g = host.regen?.refGeom?.get(f.helix);
        if (g) out.push(el('dl', { className: 'pc-dl' }, el('dt', {}, t('ui.design.sweep.helix_length')), el('dd', { dataset: { helixLength: '1' } }, t('ui.design.pipe.length_mm', { len: V.fmt(g.length, 3) }))));
        out.push(el('p', { className: 'pc-note', dataset: { helixNote: '1' } }, t('ui.design.sweep.helix_note_up')));
        orientFields(f, grid, before(f).filter((g) => g.type === 'sketch' && g.id !== f.sketch));   // 0.16 MW.943: Fixed up and a guide on a Helix
        out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
        return true;
      }
      const sks = before(f).filter((g) => g.type === 'sketch' && g.id !== f.sketch);
      const paths = before(f).filter((g) => (g.type === 'sketch' && g.id !== f.sketch) || g.type === 'sketch3d');   // MW.1469
      const inPath = new Set(f.path.filter((x) => x.sketch).map((x) => x.sketch));
      const boxes = paths.map((g) => host.pathPick.halfTick(f, 'path', g, host.check(g.name, inPath.has(g.id), (v) => set(f, t('ui.design.undo.path'), (h) => { h.path = v ? [...h.path, { sketch: g.id }] : h.path.filter((x) => x.sketch !== g.id); }))));
      const edges = f.path.map((x, i) => (x.edge ? el('li', {}, el('span', { className: 'grow' }, t('ui.design.edge_item', { name: edgeWords(x.edge) })), host.btn(t('ui.design.remove'), () => set(f, t('ui.design.undo.path'), (h) => { h.path.splice(i, 1); }), 'pc-linkbtn')) : null)).filter(Boolean);
      // 0.16 MW.943: the part's Surfaces curves (3D splines), and any the path still names that are gone
      const curves = (host.part.studies?.nurbs?.items || []).filter((i) => i && i.kind === 'curve' && i.curve);
      const same = (x, c) => typeof x.curve === 'string' && (x.key !== undefined ? x.key === c.key : x.curve === c.id);
      for (const c of curves) boxes.push(host.check(t('ui.design.sweep.surface_curve', { name: c.name || c.id }), f.path.some((x) => same(x, c)), (v) => set(f, t('ui.design.undo.path'), (h) => { h.path = v ? [...h.path, { curve: c.id, ...(c.key ? { key: c.key } : {}), name: c.name || c.id }] : h.path.filter((x) => !same(x, c)); })));
      for (const x of f.path) if (typeof x.curve === 'string' && !curves.some((c) => same(x, c))) boxes.push(host.check(t('ui.design.sweep.surface_curve', { name: x.name || x.curve }), true, () => set(f, t('ui.design.undo.path'), (h) => { h.path = h.path.filter((y) => y.curve !== x.curve); })));
      out.push(el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('ui.design.sweep.path_title')), el('div', { className: 'pc-checks' }, ...boxes),
        edges.length ? el('ul', { className: 'pc-list' }, ...edges) : null, el('div', { className: 'pc-actions' }, pickBtn(f, 'path', 'pathEdge', undefined, t('ui.design.sweep.pick_edges'))), host.pathPick.block(f, 'path')));
      orientFields(f, grid, sks.filter((g) => !inPath.has(g.id)));
      const endScale = host.numInput(f.scale, (v) => set(f, t('ui.design.end_scale'), (g) => { g.scale = v; }), { key: f.id + '.scale', min: 0.001, max: 1000 });
      endScale.disabled = !!f.taper;   // MW.1263: a taper angle or an end scale, one of the two
      grid.push(...host.field(t('ui.design.end_scale'), endScale));
      const turn = host.numInput(f.twist ?? 0, (v) => set(f, t('ui.design.undo.twist'), (g) => { if (v) g.twist = v; else delete g.twist; }), { key: f.id + '.twist', min: -3600, max: 3600 });   // 0.14 MW.226
      turn.dataset.twist = '1';
      grid.push(...host.field(t('ui.design.twist_deg'), turn));
      const lean = host.numInput(f.taper ?? 0, (v) => set(f, t('sweeptaper.undo'), (g) => { if (v) g.taper = v; else delete g.taper; }), { key: f.id + '.taper', min: -89, max: 89 });   // 0.16 MW.1263
      lean.dataset.sweepTaper = '1';
      lean.disabled = !f.taper && f.scale !== 1;
      grid.push(...host.field(t('sweeptaper.label'), lean));
      grid.push(el('span', { className: 'span pc-muted', dataset: { sweepTaperNote: '1' } }, t('sweeptaper.note')));
      if (f.twist || f.taper || f.scale !== 1) grid.push(el('span', { className: 'span pc-muted' }, t('ui.design.sweep.twist_note_along')));
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t(host.useExact ? 'ui.design.sweep.note' : 'ui.design.sweep.note_along')));
      return true;
    }
    if (f.type === 'toolgroove') {   // MW.1530
      toolGroovePanel(f, grid, out, host.regen?.results.get(f.id), { host, el, set, opSelect, before, nameOf });
      return true;
    }
    if (f.type === 'pipe') {   // 0.14 MW.243
      grid.push(...opSelect(f));
      const size = (key, label, undo, min) => {
        const box = host.numInput(f[key], (v) => set(f, undo, (g) => { g[key] = v; }), { key: f.id + '.' + key, min, max: 1e6 });
        box.dataset.pipe = key;
        grid.push(...host.field(label, box));
      };
      size('d', t('ui.design.pipe.d'), t('ui.design.undo.diameter'), 1e-6);
      size('wall', t('ui.design.pipe.wall'), t('ui.design.undo.wall'), 0);
      size('bend', t('ui.design.pipe.bend'), t('ui.design.undo.bend_radius'), 0);
      const capped = host.check(t('ui.design.pipe.capped'), f.capped, (v) => set(f, t('ui.design.undo.capped'), (g) => { g.capped = v; }));
      if (!(f.wall > 0)) capped.querySelector('input').disabled = true;
      grid.push(capped);
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      const inPath = new Set(f.path.filter((x) => x.sketch).map((x) => x.sketch));
      const boxes = before(f).filter((g) => g.type === 'sketch' || g.type === 'sketch3d').map((g) => host.pathPick.halfTick(f, 'path', g, host.check(g.name, inPath.has(g.id), (v) => set(f, t('ui.design.undo.path'), (h) => { h.path = v ? [...h.path, { sketch: g.id }] : h.path.filter((x) => x.sketch !== g.id); }))));
      const pipeEdges = f.path.map((x, i) => (x.edge ? el('li', {}, el('span', { className: 'grow' }, t('ui.design.edge_item', { name: edgeWords(x.edge) })), host.btn(t('ui.design.remove'), () => set(f, t('ui.design.undo.path'), (h) => { h.path.splice(i, 1); }), 'pc-linkbtn')) : null)).filter(Boolean);   // 0.15 MW.616: model edges
      out.push(el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('ui.design.sweep.path_title_sketch')), el('div', { className: 'pc-checks' }, ...boxes),
        pipeEdges.length ? el('ul', { className: 'pc-list' }, ...pipeEdges) : null, el('div', { className: 'pc-actions' }, pickBtn(f, 'path', 'pathEdge', undefined, t('ui.design.sweep.pick_edges'))), host.pathPick.block(f, 'path')));
      if (r?.status === 'ok' && r.pipe?.closed) out.push(el('p', { className: 'pc-muted', dataset: { pipeRing: '1' } }, t('ui.design.pipe.ring')));
      if (r?.status === 'ok' && r.pipe) out.push(el('dl', { className: 'pc-dl' },
        el('dt', {}, t('ui.design.pipe.length')), el('dd', { dataset: { pipeLength: '1' } }, t('ui.design.pipe.length_mm', { len: V.fmt(r.pipe.length, 3) })),
        el('dt', {}, t('ui.design.pipe.bends')), el('dd', { dataset: { pipeBends: '1' } }, r.pipe.bends.length ? r.pipe.bends.map((a) => V.fmt(a, 2) + '°').join(', ') : t('ui.design.pipe.no_bends'))));
      out.push(el('p', { className: 'pc-note' }, t('ui.design.pipe.note')));
      return true;
    }
    if (f.type === 'loft') {
      grid.push(...opSelect(f));
      grid.push(host.check(t('ui.design.loft.ruled'), f.ruled, (v) => set(f, t('ui.design.undo.ruled'), (g) => { g.ruled = v; })));
      if (!host.useExact) {   // MW.1662: the last section joins the first
        const box = host.check(loftWords('ui.design.loft.closed'), f.closed === true, (v) => set(f, loftWords('ui.design.loft.undo_closed'), (g) => { if (v) g.closed = true; else delete g.closed; }));
        box.dataset.loftClosed = '';
        grid.push(box);
      }
      // how the loft leaves its first and last section (Exact Solids)
      if (!host.useExact) for (const [key, label, strength] of [['startCond', 'ui.design.loft.start', 'ui.design.loft.start_strength'], ['endCond', 'ui.design.loft.end', 'ui.design.loft.end_strength']]) {
        const c = f[key];
        const sel = host.selectInput(['free', 'square', 'tangent', 'curvature'].map((k) => [k, k === 'curvature' ? loftWords('ui.design.loft.cond_curvature') : t('ui.design.loft.cond_' + k)]), c?.kind || 'free', (v) => set(f, t('ui.design.loft.undo_cond'), (g) => { if (v === 'free') delete g[key]; else g[key] = { kind: v, strength: g[key]?.strength ?? 1 }; }));
        sel.dataset.loftCond = key;
        if (f.closed) sel.disabled = true;
        grid.push(...host.field(t(label), sel));
        if (c && !f.closed) grid.push(...host.field(t(strength), host.numInput(c.strength ?? 1, (v) => set(f, t('ui.design.loft.undo_cond'), (g) => { g[key] = { ...g[key], strength: v }; }), { key: f.id + '.' + key, min: 0.05, max: 10 })));
      }
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      if (f.closed) out.push(el('p', { className: 'pc-note', dataset: { loftClosedNote: '' } }, loftWords('ui.design.loft.closed_ends')));
      const ends = !f.closed && host.regen?.results?.get(f.id)?.loftEnds;   // MW.1662: measured on the finished faces
      for (const side of ['start', 'end']) if (ends && ends[side]) out.push(el('p', { className: 'pc-note', dataset: { loftMeasure: side, angle: String(ends[side].angle), dk: String(ends[side].dk) } }, loftWords('ui.design.loft.measure_' + side, { angle: V.fmt(ends[side].angle, 3), dk: V.fmt(ends[side].dk, 5) })));
      // MW.1716: a section of a 3D sketch names the sketch and the number of curves
      const space3 = (id) => { const g = before(f).find((q) => q.id === id); return g?.type === 'sketch3d' ? host.regen?.results?.get(id)?.sketch3d || g.sketch3d : null; };
      const sectionName = (s) => {
        const sk3 = space3(s.sketch), n = sk3 ? s.entities?.length || flatLoop(sk3)?.length : 0;
        return n ? loft3Words(n === 1 ? 'ui.design.loft3.item_one' : 'ui.design.loft3.item', { name: nameOf(s.sketch), n }) : nameOf(s.sketch);
      };
      // MW.1775: Straight through on the inner sections (all but the first and the last; all of them in a closed loft) (Exact Solids)
      const inner = (s, i) => !host.useExact && !!s.sketch && (f.closed === true || (i > 0 && i < f.sections.length - 1));
      const mark = (g, i, on) => { const x = { ...g.sections[i] }; if (on) x.through = true; else { delete x.through; delete x.throughStrength; } g.sections[i] = x; };
      const throughRow = (s, i) => {
        if (host.useExact || !(inner(s, i) || s.through)) return null;
        const tick = host.check(t('ui.design.loft.through'), s.through === true, (v) => set(f, t('ui.design.loft.undo_through'), (g) => mark(g, i, v)));
        tick.dataset.loftThrough = String(i);
        if (f.ruled) tick.querySelector('input').disabled = true;
        if (!s.through || f.ruled) return el('div', { className: 'pc-loft-through', style: 'flex-basis:100%' }, tick);
        const box = host.numInput(s.throughStrength ?? 1, (v) => set(f, t('ui.design.loft.undo_through'), (g) => { const x = { ...g.sections[i] }; if (v === 1) delete x.throughStrength; else x.throughStrength = v; g.sections[i] = x; }), { min: 0.1, max: 3, step: 0.1, kind: 'number' });
        box.dataset.loftThroughStrength = String(i);
        box.setAttribute('aria-label', t('ui.design.loft.through_strength_name', { name: sectionName(s) }));
        box.style.width = '4.5em';
        return el('div', { className: 'pc-loft-through', style: 'flex-basis:100%;display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, tick, el('span', { className: 'pc-muted' }, t('ui.design.loft.through_strength')), box);
      };
      const items = f.sections.map((s, i) => el('li', { style: 'flex-wrap:wrap' },
        el('span', { className: 'grow' }, s.sketch ? t('ui.design.loft.item', { n: i + 1, name: sectionName(s) }) : s.face ? t('ui.design.loft.item_face', { n: i + 1, face: faceWordsR(s.face) }) : t('ui.design.loft.item_point', { n: i + 1, point: pointWords(s.point) })),
        host.btn(t('ui.design.up'), () => set(f, t('ui.design.undo.section_order'), (g) => { [g.sections[i - 1], g.sections[i]] = [g.sections[i], g.sections[i - 1]]; delete g.holes; }), 'pc-linkbtn', { disabled: i === 0 }),
        host.btn(t('ui.design.remove'), () => set(f, t('ui.design.undo.remove_section'), (g) => { g.sections.splice(i, 1); delete g.holes; }), 'pc-linkbtn'),
        throughRow(s, i)));
      const innerAt = f.sections.map((s, i) => (inner(s, i) ? i : -1)).filter((i) => i >= 0);
      let throughAll = null, throughNote = null;
      if (innerAt.length) {
        throughAll = host.check(t('ui.design.loft.through_all'), innerAt.every((i) => f.sections[i].through), (v) => set(f, t('ui.design.loft.undo_through'), (g) => { for (const i of innerAt) mark(g, i, v); }));
        throughAll.dataset.loftThroughAll = '';
        if (f.ruled) throughAll.querySelector('input').disabled = true;
        throughNote = el('p', { className: 'pc-note', dataset: { loftThroughNote: f.ruled ? 'ruled' : '' } }, t(f.ruled ? 'ui.design.loft.through_ruled' : 'ui.design.loft.through_all_note'));
      }
      const used = new Set(f.sections.map((s) => s.sketch));
      const addable = before(f).filter((g) => g.type === 'sketch' && !used.has(g.id));
      const pointPlace = host.selectInput([['last', t('ui.design.loft.point_last')], ['first', t('ui.design.loft.point_first')]], pointFirst ? 'first' : 'last', (v) => { pointFirst = v === 'first'; });
      pointPlace.dataset.loftPointPlace = '';
      pointPlace.setAttribute('aria-label', t('ui.design.loft.point_place'));
      const add = host.selectInput([['', t('ui.design.loft.add_sketch')], ...[...addable, ...before(f).filter((g) => g.type === 'sketch3d' && !used.has(g.id) && flatLoop(space3(g.id)))].map((g) => [g.id, g.name])], '', (v) => { if (v) set(f, t('ui.design.undo.add_section'), (g) => { g.sections = [...g.sections, { sketch: v }]; delete g.holes; }); });
      out.push(el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('ui.design.loft.sections_title')), throughAll, throughNote, items.length ? el('ol', { className: 'pc-list' }, ...items) : el('p', { className: 'pc-muted' }, t('ui.design.loft.no_sections')),
        el('div', { className: 'pc-actions' }, add, !host.useExact && before(f).some((g) => g.type === 'sketch3d') ? host.pathPick.loopButton(f) : null, pickBtn(f, 'sections', 'loftFace', undefined, t('ui.design.loft.pick_face')), pickBtn(f, 'sections.point', 'point', undefined, t('ui.design.loft.pick_point')), pointPlace)));
      if (!host.useExact) { const openings = openingsBlock(host, f, { before, set }); if (openings) out.push(openings); }   // MW.1771
      // guide rails (0.4 P6): earlier sketches not used as sections, and model edges
      const rails = f.rails || [], inRails = new Set(rails.filter((x) => x.sketch).map((x) => x.sketch));
      // MW.1716: a 3D sketch is a guide too; where it holds sections or the centerline, the curves they left over
      const free3 = (g) => { const sk3 = space3(g.id); if (!sk3) return []; const taken = new Set(f.sections.filter((s) => s.sketch === g.id).flatMap((s) => s.entities || flatLoop(sk3) || [])); for (const c of f.centerline || []) if (c.sketch === g.id) for (const i of c.entities || usableIds(sk3)) taken.add(i); return usableIds(sk3).filter((i) => !taken.has(i)); };
      const spaceRails = before(f).filter((g) => g.type === 'sketch3d' && (inRails.has(g.id) || free3(g).length));
      const railBoxes = [...addable, ...spaceRails].map((g) => { const c = host.check(g.name, inRails.has(g.id), (v) => set(f, t('loft.rails.undo'), (h) => { const r = (h.rails || []).filter((x) => x.sketch !== g.id); const rest = g.type === 'sketch3d' ? free3(g) : []; if (v) r.push(rest.length && rest.length < usableIds(space3(g.id)).length ? { sketch: g.id, entities: rest } : { sketch: g.id }); if (r.length) h.rails = r; else delete h.rails; })); c.dataset.loftRail = g.id; return host.pathPick.halfTick(f, 'rails', g, c); });
      const railEdges = rails.map((x, i) => (x.edge ? el('li', {}, el('span', { className: 'grow' }, t('loft.rails.edge', { name: edgeWords(x.edge) })), host.btn(t('loft.rails.remove'), () => set(f, t('loft.rails.undo'), (h) => { h.rails.splice(i, 1); if (!h.rails.length) delete h.rails; }), 'pc-linkbtn')) : null)).filter(Boolean);
      // MW.1518: into a point the guides are counted by curve (a sketch may hold several), sixteen at most
      const toPoint = !host.useExact && f.sections.some((s) => s.point);
      const curveCount = () => rails.reduce((n, x) => {
        const g = x.sketch && before(f).find((q) => q.id === x.sketch);
        if (!g) return n + 1;
        try { return n + sketchCurves(g.sketch, { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }, { entities: x.entities || null, label: g.name }).length; } catch { return n + 1; }
      }, 0);
      if (host.useExact || host.bodiesOk || rails.length) out.push(el('div', { className: 'pc-block', dataset: { loftRails: String(rails.length) } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('loft.rails.title')),
        railBoxes.length ? el('div', { className: 'pc-checks' }, ...railBoxes) : null, railEdges.length ? el('ul', { className: 'pc-list' }, ...railEdges) : null,
        host.useExact ? el('div', { className: 'pc-actions' }, pickBtn(f, 'rails', 'pathEdge', undefined, t('loft.rails.pick'))) : null,
        host.pathPick.block(f, 'rails'),
        toPoint ? el('p', { className: 'pc-note', dataset: { loftGuideCount: '' } }, t('loft.rails.count', { n: host.regen?.results?.get(f.id)?.gordon?.guides ?? curveCount() })) : null,
        el('p', { className: 'pc-note' }, toPoint ? t('ui.design.loft.rails_note_point') : !host.useExact ? t('ui.design.loft.rails_note_solids') : rails.length ? t('loft.rails.note_on') : t('loft.rails.note_off'))));
      const gr = host.regen?.results?.get(f.id)?.gordon;   // surface.js report()
      if (rails.length && gr) out.push(el('p', { className: 'pc-note', dataset: { loftRailDev: String(gr.dev) } }, t('loft.rails.report', { dev: V.fmt(gr.dev, 6), n: gr.guides })));
      // MW.1519: the centerline the sections follow (Exact Solids)
      if (!host.useExact) {
        const line = f.centerline?.[0]?.sketch || '';
        const usedElsewhere = new Set([...used, ...inRails]);
        // MW.1716: a 3D sketch that holds sections still offers the curves they left over
        const left = (g) => { const sk3 = g.type === 'sketch3d' && space3(g.id); if (!sk3) return []; const taken = new Set(f.sections.filter((s) => s.sketch === g.id).flatMap((s) => s.entities || flatLoop(sk3) || [])); for (const r of f.rails || []) if (r.sketch === g.id) for (const i of r.entities || []) taken.add(i); return taken.size ? usableIds(sk3).filter((i) => !taken.has(i)) : []; };
        const curves = before(f).filter((g) => (g.type === 'sketch' || g.type === 'sketch3d') && (g.id === line || !usedElsewhere.has(g.id) || left(g).length));
        const pick = host.selectInput([['', t('ui.design.loft.center_none')], ...curves.map((g) => [g.id, host.pathPick.optionName(f, 'centerline', g)])], line, (v) => set(f, t('ui.design.loft.center_undo'), (g) => { const at = v && before(f).find((q) => q.id === v), rest = at ? left(at) : []; if (v) g.centerline = [rest.length ? { sketch: v, entities: rest } : { sketch: v }]; else delete g.centerline; }));
        pick.dataset.loftCenter = '';
        pick.setAttribute('aria-label', t('ui.design.loft.center_title'));
        const clear = line ? host.btn(t('ui.design.loft.center_clear'), () => set(f, t('ui.design.loft.center_undo'), (g) => { delete g.centerline; }), 'pc-linkbtn', { dataset: { loftCenterClear: '' } }) : null;
        const made = line ? host.regen?.results?.get(f.id)?.loft : null;
        if (made) host.view?.setLoops?.('loft-loops', made.loops);
        out.push(el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('ui.design.loft.center_title')),
          el('div', { className: 'pc-actions' }, pick, clear), host.pathPick.block(f, 'centerline'),
          made ? el('p', { className: 'pc-note', dataset: { loftCopies: String(made.copies) } }, t('ui.design.loft.center_copies', { n: made.copies })) : null,
          el('p', { className: 'pc-note' }, t('ui.design.loft.center_note'))));
      }
      if (!host.useExact) out.push(loftMatch.block(f));   // MW.1770: which point of each section goes with which
      out.push(el('p', { className: 'pc-note' }, t(host.useExact ? 'ui.design.loft.note' : 'ui.design.loft.note_tip')));
      return true;
    }
    if (f.type === 'draft') {
      // 0.16: which walls: the picked faces, or every wall from the parting plane (no faces to pick)
      // MW.1773: the other side's own angle; an empty box = the same as the first
      const angle2Rows = () => {
        const box = host.numInput(f.angle2, (v) => set(f, t('ui.design.undo.draft_angle'), (g) => { g.angle2 = v; }), { key: f.id + '.angle2', min: -89, max: 89 });
        box.dataset.draftAngle2 = '';
        box.placeholder = t('draftedge.angle2.same');
        box.addEventListener('change', () => { if (!box.value.trim() && f.angle2 !== undefined) set(f, t('ui.design.undo.draft_angle'), (g) => { delete g.angle2; }); });
        return host.field(t('draftedge.angle2.label'), box);
      };
      const walls = host.selectInput([['picked', t('ui.design.draft.walls_picked')], ['all', t('ui.design.draft.walls_all')]], f.all ? 'all' : 'picked', (v) => {
        set(f, t('ui.design.undo.draft_walls'), (g) => { if (v === 'all') { g.all = true; g.faces = []; delete g.chain; } else delete g.all; });
        if (v === 'all' && host.picking === f.id) host.endPick();   // there is nothing to click
      });
      walls.dataset.draftWalls = '';
      // MW.1652: about the neutral plane, about fixed edges, or from a parting line
      const type = host.selectInput([...['neutral', 'fixed', 'parting'].map((k) => [k, draftEdgeWords('draftedge.type_' + k)]), ['move', t('draftedge.type_move')], ['under', t('ui.design.draft.type_under')]], f.kind || 'neutral', (v) => {
        set(f, draftEdgeWords('draftedge.undo.type'), (g) => {
          if (v === 'neutral') { delete g.kind; delete g.edges; delete g.sides; return; }
          if (v === 'under') {   // 0.16 MW.1737: Fill under round sides takes picked faces and an angle above zero
            g.kind = v; delete g.edges; delete g.sides; delete g.chain; delete g.all; if (!(g.angle > 0)) g.angle = 3; return;
          }
          g.kind = v; g.edges = g.edges || []; delete g.chain; delete g.all;
          if (v === 'parting' || v === 'move') { g.faces = []; g.sides = g.sides || 'both'; } else delete g.sides;
        });
      });
      type.dataset.draftType = '';
      grid.push(...host.field(draftEdgeWords('draftedge.type'), type));
      if (f.kind === 'under') {   // 0.16 MW.1737: Fill under round sides
        grid.push(...host.field(t('ui.design.angle_deg'), host.numInput(f.angle, (v) => set(f, t('ui.design.undo.draft_angle'), (g) => { g.angle = v; }), { key: f.id + '.angle', min: 0.1, max: 89 })));
        grid.push(...planeSlot(f, 'neutral', undefined, t('ui.design.neutral_plane')));
        grid.push(...dirSlot(f, 'pull', t('ui.design.pull_direction'), { allowNull: t('ui.design.neutral_normal') }));
        grid.push(...followRows(f, { check: host.check, set: (label, fn) => set(f, label, fn), part: () => host.part }));   // ORS4.29
        out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
        out.push(host.refList(f, 'faces'));
        out.push(el('p', { className: 'pc-note' }, t('ui.design.draft.under_note')));
        return true;
      }
      if (f.kind) {
        const move = f.kind === 'move', fromPlane = move && !!f.all;   // MW.1773
        if (move) {
          const from = host.selectInput([['line', t('draftedge.move.from_line')], ['plane', t('draftedge.move.from_plane')]], fromPlane ? 'plane' : 'line', (v) => {
            set(f, t('draftedge.undo.from'), (g) => { if (v === 'plane') { g.all = true; g.edges = []; g.pull = null; } else delete g.all; });
            if (v === 'plane' && host.picking === f.id) host.endPick();
          });
          from.dataset.draftFrom = '';
          grid.push(...host.field(t('draftedge.move.from'), from));
        }
        grid.push(...host.field(t('ui.design.angle_deg'), host.numInput(f.angle, (v) => set(f, t('ui.design.undo.draft_angle'), (g) => { g.angle = v; }), { key: f.id + '.angle', min: -89, max: 89 })));
        if (f.kind !== 'fixed') grid.push(...angle2Rows());
        if (fromPlane) grid.push(...planeSlot(f, 'neutral', undefined, t('ui.design.draft.parting')));
        else grid.push(...dirSlot(f, 'pull', t('ui.design.pull_direction'), { allowNull: draftEdgeWords('draftedge.pull_default') }));
        if (f.kind !== 'fixed') {
          const sides = host.selectInput(['both', 'one', 'other'].map((k) => [k, draftEdgeWords('draftedge.side_' + k)]), f.sides || 'both', (v) => set(f, draftEdgeWords('draftedge.undo.sides'), (g) => { g.sides = v; }));
          sides.dataset.draftSides = '';
          grid.push(...host.field(draftEdgeWords('draftedge.sides'), sides));
        }
        grid.push(...followRows(f, { check: host.check, set: (label, fn) => set(f, label, fn), part: () => host.part }));
        out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
        if (f.kind === 'fixed') out.push(host.refList(f, 'faces'));
        if (!fromPlane) out.push(host.refList(f, 'edges'));
        const done = host.regen?.results?.get(f.id)?.info?.draftEdges;
        if (done) out.push(el('p', { className: 'pc-note', dataset: { draftPieces: String(done.pieces) } }, draftEdgeWords('draftedge.result', { n: done.pieces })));
        if (move && done?.move) {   // MW.1773: the ledge, and the angle that closes it
          const m = done.move, one = f.sides === 'one' || f.sides === 'other';
          out.push(el('p', { className: 'pc-note', dataset: { draftLedge: String(m.ledge) } }, m.ledge ? t('draftedge.move.ledge_note', { w: String(+m.ledge.toFixed(3)) }) : t('draftedge.move.no_ledge')));
          if (done.left?.length) out.push(el('ul', { className: 'pc-list', dataset: { draftLeft: '' } }, ...done.left.map((l) => el('li', {}, el('span', { className: 'grow', style: 'white-space:normal', title: l.face }, t('ui.design.draft.left_' + l.why, { face: faceWordsR({ name: l.face }) }))))));   // i18n-keys: ui.design.draft.left_axis
          const driven = host.part.params?.links?.some((l) => l.target === f.id + '.angle2');
          const why = one ? 'one_side' : m.h1 === null ? 'no_wall' : !m.level ? 'uneven' : driven ? 'driven' : null;
          const solve = host.btn(t('draftedge.move.solve'), () => set(f, t('draftedge.undo.solve'), (g) => { g.angle2 = Math.atan(m.h1 * Math.tan(g.angle * Math.PI / 180) / m.h2) * 180 / Math.PI; }), 'pc-btn btn-line btn-xs-cc', { dataset: { draftSolve: '' } });
          solve.disabled = !!why;
          out.push(el('div', { className: 'pc-actions' }, solve));
          if (why) out.push(el('p', { className: 'pc-note', dataset: { draftSolveWhy: why } }, t('draftedge.move.why_' + why)));   // i18n-keys: draftedge.move.why_one_side draftedge.move.why_no_wall draftedge.move.why_uneven draftedge.move.why_driven
        }
        out.push(el('p', { className: 'pc-note' }, move ? t('draftedge.move_note') : draftEdgeWords('draftedge.' + f.kind + '_note')));
        if (f.kind !== 'fixed') out.push(el('p', { className: 'pc-note' }, t('draftedge.angle2.note')));
        if (host.useExact) out.push(el('p', { className: 'pc-note' }, draftEdgeWords('draftedge.exact_note')));
        return true;
      }
      grid.push(...host.field(t('ui.design.draft.walls'), walls));
      grid.push(...host.field(t('ui.design.angle_deg'), host.numInput(f.angle, (v) => set(f, t('ui.design.undo.draft_angle'), (g) => { g.angle = v; }), { key: f.id + '.angle', min: -89, max: 89 })));
      if (f.all) grid.push(...angle2Rows());
      grid.push(...planeSlot(f, 'neutral', undefined, t(f.all ? 'ui.design.draft.parting' : 'ui.design.neutral_plane')));   // i18n-keys: ui.design.draft.parting ui.design.neutral_plane
      if (!f.all) grid.push(...dirSlot(f, 'pull', t('ui.design.pull_direction'), { allowNull: t('ui.design.neutral_normal') }));
      grid.push(...followRows(f, { check: host.check, set: (label, fn) => set(f, label, fn), part: () => host.part }));   // ORS4.29
      if (!f.all) grid.push(host.check(t('ui.design.draft.chain'), !!f.chain, (v) => set(f, t('ui.design.undo.draft_chain'), (g) => { if (v) g.chain = true; else delete g.chain; })));   // 0.14 MW.355
      out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
      if (f.all) {
        const info = host.regen?.results?.get(f.id)?.info?.draftAll;
        if (info) {
          out.push(el('p', { className: 'pc-note', dataset: { draftAll: [info.above, info.below, info.split, info.left.length].join(' '), draftRound: String(info.round) } }, t('ui.design.draft.all_result', { above: info.above, below: info.below, split: info.split, left: info.left.length }), ' ', t('ui.design.draft.all_round', { round: info.round })));
          if (info.left.length) out.push(el('ul', { className: 'pc-list', dataset: { draftLeft: '' } }, ...info.left.map((l) => el('li', {}, el('span', { className: 'grow', style: 'white-space:normal', title: l.face }, t('ui.design.draft.left_' + l.why, { face: faceWordsR({ name: l.face }) }))))));   // i18n-keys: ui.design.draft.left_axis ui.design.draft.left_leans
        }
        out.push(el('p', { className: 'pc-note' }, t('ui.design.draft.all_note_both')));
        return true;
      }
      out.push(host.refList(f, 'faces'));
      if (f.chain) out.push(el('p', { className: 'pc-note', dataset: { draftChainNote: '' } }, t('ui.design.draft.chain_note')));
      out.push(el('p', { className: 'pc-note' }, t('ui.design.draft.note')));
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- extra rows of the older features
  // ---------------------------------------------------------------- 0.16 MW.1191: Direction picks, and a Length taken from the part
  /** A label and a slot, not a k / v row: the property grid of an Extrude would turn that into read-only text and lose the button. */
  const slotRow = (label, ...kids) => [el('label', {}, label), el('span', { className: 'pc-slot' }, ...kids)];
  /** The pick rows under Direction for Normal to a face and Through two points. */
  function dirRows(f, grid) {
    const d = f.dir;
    if (d?.kind === 'normal') grid.push(...slotRow(t('app.extrude.dir_face'), el('span', { className: 'grow', dataset: { dirFace: d.face ? d.face.name : '' } }, d.face ? faceWordsR(d.face) : t('app.extrude.dir_none')), pickBtn(f, 'dir.face', 'face')));
    if (d?.kind === 'points') for (const k of ['a', 'b']) grid.push(...slotRow(t('app.extrude.dir_point_' + k),   // i18n-keys: app.extrude.dir_point_a app.extrude.dir_point_b
       el('span', { className: 'grow', dataset: { dirPoint: k } }, d[k] ? pointWords(d[k]) : t('app.extrude.dir_none')), pickBtn(f, 'dir.' + k, 'point')));
  }
  /** 0.17 MW.1494: the point a Move face's turn axis goes through (the middle of the first face while none is picked). */
  function turnRows(f, grid) {
    const p = f.turn?.through;
    grid.push(...slotRow(t('moveface.ui.through'), el('span', { className: 'grow', dataset: { movefaceThrough: '' } }, p ? pointWords(p) : t('moveface.ui.through_default')), pickBtn(f, 'turn.through', 'point')));
  }
  /** The measured parameter that sets this feature's depth, or null. */
  function lengthVar(f) {
    const p = host.part.params, l = p?.links.find((x) => x.target === f.id + '.depth');
    const v = l && PR.varByName(p, l.expr.trim());
    return v?.measure ? v : null;
  }
  const refWords = (r) => (!r ? '' : r.kind === 'edge' ? edgeWords(r) : r.kind === 'vertex' ? host.faceWords(r.name.split('|')[0]) : host.faceWords(r.name));
  const pickWords = (pk) => { const r = PM.refFor(host.regen, pk); return r ? refWords(r) : ''; };
  async function takeLength(f) {
    if (!lenPicks.length) { host.status(t('app.extrude.length_none'), true); return; }
    const keeper = host.measured;
    let offer;
    try { offer = await keeper.offers(lenPicks); } catch { offer = { list: [], why: 'unnamed' }; }
    const o = offer.list.find((x) => (x.kind === 'distance' || x.kind === 'length') && x.value > 0);
    if (!o) { host.status(t('app.extrude.length_why', { why: t('measured.why.' + (offer.list.length ? 'pair' : offer.why || 'pair')) }), true); return; }
    const chased = chasingNames([...namesOfMeasureRef(o.a), ...namesOfMeasureRef(o.b)], f.id, feats().map((g) => g.id));
    if (chased) { host.status(t('app.extrude.length_chases', { name: host.faceWords(chased) }), true); return; }
    const r = keeper.makeLength(f, o);
    if (!r.ok) { host.status(r.error, true); return; }
    slot = null; lenPicks = [];
    host.renderProps();
  }
  /** Length: From the part (a typed depth: Blind or Mid-plane): the chip, or the picks and the button that take it. */
  function lengthRows(f, grid) {
    if (!host.measured || (f.end !== 'blind' && f.end !== 'mid')) return;
    const v = lengthVar(f);
    if (v) {
      const m = v.measure;
      // i18n-keys: app.extrude.length_kind.distance app.extrude.length_kind.length app.extrude.length_kind.diameter app.extrude.length_kind.radius app.extrude.length_kind.angle
      const chip = el('span', { className: 'pc-chip', dataset: { lengthChip: v.name }, title: v.name }, t(m.b ? 'app.extrude.length_chip' : 'app.extrude.length_chip_one', { what: t('app.extrude.length_kind.' + m.kind), a: refWords(m.a), b: refWords(m.b) }),
        host.btn('×', () => { const r = host.measured.lengthOff(f); host.status(r.ok ? t(r.removed ? 'app.extrude.length_off_removed' : 'app.extrude.length_off', { value: String(+r.value.toFixed(6)), name: v.name }) : r.error, !r.ok); host.renderProps(); }, 'pc-btn btn-line btn-xs-cc', { title: t('app.extrude.length_x'), dataset: { lengthOff: '' } }));
      grid.push(...slotRow(t('app.extrude.length'), chip), el('span', { className: 'span pc-muted', dataset: { lengthNote: '' } }, t('app.extrude.length_note')));
      return;
    }
    const armed = isSlot(f, 'length');
    const words = armed && lenPicks.length ? lenPicks.map(pickWords).join(' · ') : t('app.extrude.length_typed');
    grid.push(...slotRow(t('app.extrude.length'), el('span', { className: 'grow', dataset: { lengthPicks: String(armed ? lenPicks.length : 0) } }, words), pickBtn(f, 'length', 'length', undefined, t('ui.design.pick')),
      armed ? host.btn(t('app.extrude.length_pick'), () => takeLength(f), 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { lengthTake: '' } }) : null));
  }

  /** 0.13 MW.6: where an extrude, cut or revolve (MW.1754: or a hole) starts: the sketch plane, an offset from it, or (not revolve) a face or plane. */
  function startRows(f, grid) {
    const rev = f.type === 'revolve', hole = f.type === 'hole';
    const opts = [['sketch', t('ui.design.start.sketch')], ['offset', t('ui.design.start.offset')], ...(rev ? [] : [['face', t('ui.design.start.face')]])];
    grid.push(...host.field(t('ui.design.start'), host.selectInput(opts, f.start || 'sketch', (v) => set(f, t('ui.design.undo.start'), (g) => {
      if (v === 'sketch') { delete g.start; delete g.startOffset; delete g.startFace; return; }
      g.start = v;
      if (v === 'offset') { g.startOffset = g.startOffset ?? 10; delete g.startFace; }
      else { delete g.startOffset; g.startFace = g.startFace || (host.pick?.kind === 'face' && host.pick.flat ? host.pick.ref : hole ? undefined : { kind: 'base', name: 'top' });
        if (!g.startFace) delete g.startFace; }
    }))));
    if (f.start === 'offset') grid.push(...host.field(rev ? t('ui.design.start_offset_revolve_mm') : t('ui.design.start_offset_mm'), host.numInput(f.startOffset ?? 0, (v) => set(f, t('ui.design.undo.start_offset'), (g) => { g.startOffset = v; }), { key: f.id + '.startOffset' })));
    if (f.start === 'face') grid.push(...planeSlot(f, 'startFace', undefined, t('ui.design.start_face')));
    if (f.start === 'offset' || f.start === 'face') grid.push(el('span', { className: 'span pc-muted' }, t(rev ? 'ui.design.start.note_revolve' : hole ? 'ui.design.start.note_hole' : 'ui.design.start.note')));
  }

  /** 0.15 MW.652: a Revolve's End (a typed angle, or a face, a plane or a point it follows), the angle found, and Reverse. */
  function revolveEndRows(f, grid) {
    grid.push(...host.field(t('ui.design.revolve_end'), host.selectInput(REVOLVE_END_OPTIONS, f.end || 'angle', (v) => set(f, t('ui.design.undo.revolve_end'), (g) => {
      if (v === 'angle') { delete g.end; delete g.upto; delete g.vertex; return; }
      g.end = v;
      if (v === 'point') { delete g.upto; return; }
      delete g.vertex;
      if (!g.upto && host.pick?.kind === 'face' && host.pick.flat) g.upto = host.pick.ref;
    }))));
    if (f.end === 'face') grid.push(el('label', {}, t('ui.design.up_to')), el('span', { className: 'pc-slot' }, el('span', { className: 'grow', dataset: { revolveUpto: '1' } }, planeWords(f.upto)), pickBtn(f, 'upto', 'plane')));   // a label, not a .k/.v pair: the property grid would keep only the text and drop the button
    if (f.end === 'plane') grid.push(...planeSlot(f, 'upto', undefined, t('ui.design.up_to')));
    if (f.end === 'point') {
      const opts = [];
      for (const g of before(f)) {
        if (g.type === 'point') opts.push(['ref:' + g.id, g.name]);
        if (g.type !== 'sketch' || g.id === f.sketch) continue;
        S.loosePoints(g.sketch).forEach((p, i) => opts.push([`sk:${g.id}:${p.id}`, t('ui.design.revolve_end.sketch_point', { name: g.name, n: i + 1 })]));
      }
      const v = f.vertex, val = !v ? '' : v.kind === 'ref' ? 'ref:' + v.feature : v.kind === 'sketch' ? `sk:${v.sketch}:${v.entity}` : 'cur';
      if (!opts.some((o) => o[0] === val)) opts.unshift([val, v ? pointWords(v) : t('ui.design.pick_one')]);
      const sel = host.selectInput(opts, val, (x) => {
        if (!x || x === 'cur') return;
        const [k, a, b] = x.split(':');
        set(f, t('ui.design.undo.revolve_end'), (g) => { g.vertex = k === 'ref' ? { kind: 'ref', feature: a } : { kind: 'sketch', sketch: a, entity: b }; });
      });
      sel.setAttribute('aria-label', t('ui.design.up_to'));
      sel.dataset.revolvePoint = '1';
      grid.push(el('label', { htmlFor: sel.id }, t('ui.design.up_to')), el('span', { className: 'pc-slot' }, sel, pickBtn(f, 'vertex', 'point')));
    }
    if (f.end) {
      const a = host.regen?.results.get(f.id)?.spinAngle;
      grid.push(...host.field(t('ui.design.revolve_end.found'), el('output', { dataset: { spinAngle: '1' } }, a ? t('ui.design.revolve_end.degrees', { a: V.fmt(a, 4) }) : t('ui.design.none'))));
    }
    grid.push(host.check(t('ui.design.revolve_end.reverse'), f.reverse === true, (v) => set(f, t('ui.design.undo.revolve_end'), (g) => { if (v) g.reverse = true; else delete g.reverse; })));
    if (f.end) grid.push(el('span', { className: 'span pc-muted' }, t('ui.design.revolve_end.note')));
  }

  /** MW.1458: a plane that touches a face: the face, and the point (picked in the view, or a point feature or sketch point). */
  function touchRows(f, grid) {
    grid.push(...faceSlot(f, 'face', t('ui.design.face')));
    const opts = [];
    for (const g of before(f)) {
      if (g.type === 'point') opts.push(['ref:' + g.id, g.name]);
      if (g.type === 'sketch') S.loosePoints(g.sketch).forEach((p, i) => opts.push([`sk:${g.id}:${p.id}`, t('ui.design.revolve_end.sketch_point', { name: g.name, n: i + 1 })]));
    }
    const v = f.points?.[0], val = !v ? '' : v.kind === 'ref' ? 'ref:' + v.feature : v.kind === 'sketch' ? `sk:${v.sketch}:${v.entity}` : 'cur';
    if (!opts.some((o) => o[0] === val)) opts.unshift([val, v ? pointWords(v) : t('ui.design.pick_one')]);
    const sel = host.selectInput(opts, val, (x) => {
      if (!x || x === 'cur') return;
      const [k, a, b] = x.split(':');
      set(f, t('ui.design.at_point'), (g) => { g.points = [...(g.points || [])]; g.points[0] = k === 'ref' ? { kind: 'ref', feature: a } : { kind: 'sketch', sketch: a, entity: b }; });
    });
    sel.setAttribute('aria-label', t('ui.design.at_point'));
    sel.dataset.touchPoint = '1';
    grid.push(el('label', { htmlFor: sel.id }, t('ui.design.at_point')), el('span', { className: 'pc-slot' }, sel, pickBtn(f, 'points', 'point', 0)));
  }

  // 0.14 MW.168: Thin wall (thin-region.js), on Extrude and Revolve
  function thinRows(f, grid) {
    grid.push(host.check(t('ui.design.thin'), !!f.thin, (v) => set(f, t('ui.design.thin'), (g) => { if (v) g.thin = { t: 2, side: 'in' }; else delete g.thin; })));
    if (!f.thin) return;
    grid.push(...host.field(t('ui.design.thin_t'), host.numInput(f.thin.t, (v) => set(f, t('ui.design.undo.thin_t'), (g) => { g.thin = { ...g.thin, t: v }; }), { key: null, min: 0.000001 })));
    grid.push(...host.field(t('ui.design.thin_side'), host.selectInput([['in', t('ui.design.thin_in')], ['out', t('ui.design.thin_out')], ['mid', t('ui.design.thin_mid')]], f.thin.side, (v) => set(f, t('ui.design.undo.thin_side'), (g) => { g.thin = { ...g.thin, side: v }; }))));
    grid.push(el('span', { className: 'span pc-muted' }, t('ui.design.thin_note')));
  }

  /** 0.14 MW.226: Twist beside the taper; greyed with its reason where a twist is not built. */
  function twistRows(f, grid) {
    const why = f.two ? 'model.twist.two' : f.end !== 'blind' && f.end !== 'mid' ? 'model.twist.end' : null;
    const input = host.numInput(f.twist ?? 0, (v) => set(f, t('ui.design.undo.twist'), (g) => { if (v) g.twist = v; else delete g.twist; }), why ? { key: null, min: -3600, max: 3600 } : { key: f.id + '.twist', min: -3600, max: 3600 });
    input.dataset.twist = '1';
    if (why) input.disabled = true;
    grid.push(...host.field(t('ui.design.twist_deg'), input));
    if (why) grid.push(el('span', { className: 'span pc-muted' }, t(why)));
    else if (f.twist) grid.push(el('span', { className: 'span pc-muted' }, t('ui.design.twist_note')));
  }

  function extra(f, grid) {
    if (f.type === 'revolve') { revolveEndRows(f, grid); startRows(f, grid); thinRows(f, grid); return; }
    if (f.type === 'extrude') {
      startRows(f, grid);
      lengthRows(f, grid);   // 0.16 MW.1191
      if (f.end === 'upto' || f.end === 'offset') grid.push(...planeSlot(f, 'upto', undefined, t('ui.design.up_to')));
      if (f.end === 'offset') grid.push(...host.field(t('ui.design.offset_mm'), host.numInput(f.offset ?? 0, (v) => set(f, t('ui.design.undo.offset'), (g) => { g.offset = v; }), { key: f.id + '.offset' })));
      if (f.end === 'vertex') grid.push(...pointSlot(f, 'vertex', undefined, t('ui.design.up_to_vertex')));
      if (f.end === 'next') grid.push(el('span', { className: 'span pc-muted' }, t('ui.design.next_note')));
      if (f.end === 'blind') {
        grid.push(host.check(t('ui.design.second_direction'), f.two, (v) => set(f, t('ui.design.second_direction'), (g) => { if (v) { g.two = true; g.depth2 = g.depth2 || 10; delete g.twist; } else { delete g.two; delete g.taper2; } })));
        if (f.two) grid.push(...host.field(t('ui.design.second_depth_mm'), host.numInput(f.depth2 ?? 10, (v) => set(f, t('ui.design.undo.second_depth'), (g) => { g.depth2 = v; }), { key: f.id + '.depth2', min: 0.000001 })));
      }
      grid.push(...host.field(t('ui.design.taper_deg'), host.numInput(f.taper ?? 0, (v) => set(f, t('ui.design.undo.taper'), (g) => { if (v) g.taper = v; else delete g.taper; }), { key: f.id + '.taper', min: -89, max: 89 })));
      if (f.two && f.end === 'blind') grid.push(...host.field(t('ui.design.taper2_deg'), host.numInput(f.taper2 ?? f.taper ?? 0, (v) => set(f, t('ui.design.undo.taper2'), (g) => { g.taper2 = v; }), { key: f.id + '.taper2', min: -89, max: 89 })));   // 0.14 MW.341: defaults to the first taper
      taperEdgeRows(f, grid);
      twistRows(f, grid);
      thinRows(f, grid);
      if (f.thin) { if (f.regions?.length) grid.push(el('span', { className: 'span pc-muted' }, t('ui.design.thin_regions'))); return; }
      const n = f.regions?.length || 0;
      grid.push(...row(t('ui.design.regions'), el('span', { className: 'grow' }, n ? t('ui.design.regions_picked', { n }) : t('ui.design.every_loop')), pickBtn(f, 'regions', 'region', undefined, t('ui.design.pick_regions')),
        n ? host.btn(t('ui.design.all'), () => set(f, t('ui.design.regions'), (g) => { delete g.regions; }), 'pc-btn btn-line btn-xs-cc') : null));
      return;
    }
    if (f.type === 'hole') {
      startRows(f, grid);   // MW.1754
      if (f.kind === 'nut') {   // 0.15 MW.741: the side face the nut slides in from
        // a label and a slot, not a k / v row: the hole's property grid would turn that into read-only text and lose the button
        grid.push(el('label', {}, t('ui.design.nut_slot')), el('span', { className: 'pc-slot' }, el('span', { className: 'grow', dataset: { nutSlot: f.nutSlot ? '1' : '0' } }, f.nutSlot ? planeWords(f.nutSlot) : t('ui.design.nut_slot_none')), pickBtn(f, 'nutSlot', 'plane', undefined, t('ui.design.nut_slot_pick')),
          f.nutSlot ? host.btn(t('ui.design.nut_slot_off'), () => set(f, t('ui.design.nut_slot'), (g) => { delete g.nutSlot; }), 'pc-btn btn-line btn-xs-cc', { dataset: { nutSlotOff: '' } }) : null));
        if (f.nutSlot) grid.push(el('span', { className: 'span pc-muted' }, t('ui.design.nut_slot_note')));
      }
      if (f.kind === 'csink') {
        grid.push(...host.field(sizedLabel(f, 'csinkD', t('ui.design.csink_d')), host.numInput(f.csinkD ?? 12, (v) => set(f, t('ui.design.undo.csink_d'), (g) => { g.csinkD = v; typeOver(g, 'csinkD'); }), { key: f.id + '.csinkD', min: 0.000001 })));
        grid.push(...host.field(sizedLabel(f, 'csinkAngle', t('ui.design.csink_angle')), host.selectInput([['90', t('ui.design.csink_90')], ['82', t('ui.design.csink_82')]], String(f.csinkAngle ?? 90), (v) => set(f, t('ui.design.csink_angle'), (g) => { g.csinkAngle = Number(v); typeOver(g, 'csinkAngle'); }))));
      }
      if (f.kind === 'tapped') {
        // the family, then its sizes (0.14 MW.254: Unified, Whitworth and Acme beside metric); the size's name says its family
        const size = f.size || 'M6', family = holeForm(size);
        grid.push(...host.field(t('ui.design.thread_family'), host.selectInput(['iso', ...INCH_FORMS.filter((k) => k !== 'r')].map((k) => [k, t('thread.ui.form.' + k)]), family, (v) => set(f, t('thread.ui.undo.form'), (g) => {
          const d = holeThread(g.size || 'M6')[0];
          g.size = v === 'iso' ? Object.keys(ISO_COARSE).reduce((a, b) => (Math.abs(ISO_COARSE[b][0] - d) < Math.abs(ISO_COARSE[a][0] - d) ? b : a)) : nearestSize(v, d);
        }))));
        const sizes = family === 'iso'
          ? Object.entries(ISO_COARSE).map(([k, [, p, d]]) => [k, t('ui.design.thread_option', { size: k, pitch: p, drill: d })])
          : Object.keys(THREAD_TABLES[family]).map((k) => [k, t('ui.design.thread_option_inch', { size: k, drill: +holeThread(k)[2].toFixed(3) })]);
        grid.push(...host.field(t('ui.design.thread'), host.selectInput(sizes, size, (v) => set(f, t('ui.design.undo.thread_size'), (g) => { g.size = v; }))));
        if (!f.through) grid.push(...host.field(t('ui.design.thread_depth_mm'), host.numInput(f.threadDepth ?? f.depth, (v) => set(f, t('ui.design.undo.thread_depth'), (g) => { g.threadDepth = v; }), { key: f.id + '.threadDepth', min: 0.000001 })));
        grid.push(el('span', { className: 'span pc-muted' }, t(family === 'iso' ? 'ui.design.tapped_note' : family === 'rp' ? 'ui.design.tapped_note_rp' : TAPER_FORMS.includes(family) ? 'ui.design.tapped_note_taper' : 'ui.design.tapped_note_inch', { callout: threadCallout({ ...f, size }, f.depth), source: family === 'iso' ? THREAD_SOURCE : THREAD_SOURCES[family] })));
      }
      return;
    }
    if (f.type === 'chamfer') {
      grid.push(...host.field(t('ui.design.type'), host.selectInput([['equal', t('ui.design.chamfer.equal')], ['two', t('ui.design.chamfer.two')], ['angle', t('ui.design.chamfer.angle')], ['corner', t('ui.design.chamfer.corner')]], f.mode || 'equal', (v) => set(f, t('ui.design.undo.chamfer_type'), (g) => { if (v === 'corner') { delete g.angle; delete g.flip; delete g.d2; delete g.edgeRule; delete g.cornerCut; g.mode = v; g.edges = []; g.corners = []; return; } delete g.corners; delete g.three; delete g.d3; if (v === 'equal') { delete g.mode; delete g.d2; delete g.angle; delete g.flip; } else { g.mode = v; g.d2 = g.d2 ?? g.d * 2; g.angle = g.angle ?? 45; g.flip = !!g.flip; } }))));
      if (f.mode === 'corner') {   // MW.769: one distance, or one per edge
        grid.push(host.check(t('ui.design.chamfer.three'), !!f.three, (v) => set(f, t('ui.design.undo.chamfer_three'), (g) => { if (v) { g.three = true; g.d2 = g.d; g.d3 = g.d; } else { delete g.three; delete g.d2; delete g.d3; } })));
        if (f.three) for (const [key, label] of [['d2', t('ui.design.chamfer.distance2')], ['d3', t('ui.design.chamfer.distance3')]]) grid.push(...host.field(label, host.numInput(f[key], (v) => set(f, label, (g) => { g[key] = v; }), { key: f.id + '.' + key, min: 0.000001 })));
        return;
      }
      if (f.mode === 'two') grid.push(...host.field(t('ui.design.second_distance'), host.numInput(f.d2, (v) => set(f, t('ui.design.second_distance'), (g) => { g.d2 = v; }), { key: f.id + '.d2', min: 0.000001 })));
      if (f.mode === 'angle') grid.push(...host.field(t('ui.design.angle_deg'), host.numInput(f.angle, (v) => set(f, t('ui.design.undo.chamfer_angle'), (g) => { g.angle = v; }), { key: f.id + '.angle', min: 0.001, max: 89.999 })));
      if (f.mode && f.mode !== 'equal') grid.push(host.check(t('ui.design.chamfer.flip'), f.flip, (v) => set(f, t('ui.design.undo.flip'), (g) => { g.flip = v; })));
      const corner = cornerChoice(f, host.regen?.results.get(f.id));   // MW.1623: only where three or more of the edges meet
      if (corner) grid.push(...host.field(cornerWords('ui.cornercut.label'), host.selectInput([['miter', cornerWords('ui.cornercut.miter')], ['flat', cornerWords('ui.cornercut.flat')]], corner, (v) => set(f, cornerWords('app.cornercut.undo'), (g) => { g.cornerCut = v; }))));
      return;
    }
    if (f.type === 'fillet') {
      grid.push(host.check(t('ui.design.fillet.variable'), typeof f.r2 === 'number', (v) => set(f, t('ui.design.undo.variable_radius'), (g) => { if (v) { delete g.by; delete g.w; g.r2 = g.r * 2; g.flip = false; } else { delete g.r2; delete g.flip; } })));   // 0.14 MW.136: Variable radius and Width exclude each other
      if (typeof f.r2 === 'number') {
        grid.push(...host.field(t('ui.design.end_radius_mm'), host.numInput(f.r2, (v) => set(f, t('ui.design.undo.end_radius'), (g) => { g.r2 = v; }), { key: f.id + '.r2', min: 0.000001 })));
        grid.push(host.check(t('ui.design.fillet.swap'), f.flip, (v) => set(f, t('ui.design.undo.swap_ends'), (g) => { g.flip = v; })));
      }
    }
  }

  // ---------------------------------------------------------------- Helix and Coil (helix.js, 0.13 MW.2)
  const HAND_OPTIONS = lazyOptions('helix.ui.hand.', HELIX_HANDS), BY_OPTIONS = lazyOptions('helix.ui.by.', HELIX_BY);
  /** The rows of the helix numbers (a Helix's own, or a Coil with no Helix of its own picked). */
  function helixRows(f, grid) {
    const num = (key, label, undo, min, max) => grid.push(...host.field(label, host.numInput(f[key], (v) => set(f, undo, (g) => { g[key] = v; }), { key: f.id + '.' + key, ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) })));
    grid.push(...dirSlot(f, 'axis', t('helix.ui.axis')));
    const onRound = f.axis?.kind === 'face';   // MW.1246: radius, taper and start are the face's, shown and not typed
    const built = onRound ? (f.type === 'helix' ? host.regen?.refGeom?.get(f.id)?.dims : host.regen?.results.get(f.id)?.info?.face) : null;
    const fromFace = (label, v) => {
      const box = host.numInput(v === undefined ? '' : +v.toFixed(4), () => {}, { key: null });
      box.disabled = true;
      box.setAttribute('aria-label', label);
      grid.push(el('label', { htmlFor: box.id }, label), el('span', { className: 'pc-slot' }, box, el('span', { className: 'pc-muted', dataset: { fromFace: '1' } }, t('helix.ui.from_face'))));
    };
    if (onRound) {
      grid.push(...row(t('helix.ui.start'), el('span', { className: 'grow', dataset: { helixEnd: String(f.axis.end) } }, t('helix.ui.start_face'))));
      fromFace(t('helix.ui.radius'), built?.radius);
    } else {
      grid.push(...row(t('helix.ui.start'), el('span', { className: 'grow' }, f.start ? pointWords(f.start) : t('helix.ui.start_axis')), pickBtn(f, 'start', 'point'),
        f.start ? host.btn(t('helix.ui.start_clear'), () => set(f, t('helix.ui.undo.start'), (g) => { g.start = null; }), 'pc-linkbtn') : null));
      num('radius', t('helix.ui.radius'), t('helix.ui.undo.radius'), 1e-6);
    }
    num('pitch', t('helix.ui.pitch'), t('helix.ui.undo.pitch'), 1e-6);
    grid.push(...host.field(t('helix.ui.by'), host.selectInput(BY_OPTIONS, f.by, (v) => set(f, t('helix.ui.undo.by'), (g) => { g.by = v; }))));
    if (f.by === 'height') num('height', t('helix.ui.height'), t('helix.ui.undo.height'), 1e-6);
    else num('turns', t('helix.ui.turns'), t('helix.ui.undo.turns'), 1e-3, 1000);
    num('angle', t('helix.ui.angle'), t('helix.ui.undo.angle'), -3600, 3600);
    grid.push(...host.field(t('helix.ui.hand'), host.selectInput(HAND_OPTIONS, f.hand, (v) => set(f, t('helix.ui.undo.hand'), (g) => { g.hand = v; }))));
    if (onRound) {
      fromFace(t('helix.ui.taper'), built?.taper);
      if (built?.capped) grid.push(el('span', { className: 'span pc-note', dataset: { helixCapped: '1' } }, t('helix.ui.capped')));
    } else num('taper', t('helix.ui.taper'), t('helix.ui.undo.taper'), -89, 89);
  }
  /** 0.14 MW.195: a round-wire coil's two ends (open, closed, closed and ground) and, when one is closed, its turns. */
  function coilEndRows(f, grid) {
    for (const [key, label, undo] of [['startEnd', 'helix.ui.start_end', 'helix.ui.undo.start_end'], ['endEnd', 'helix.ui.end_end', 'helix.ui.undo.end_end']]) {
      grid.push(...host.field(t(label), host.selectInput(COIL_ENDS.map((v) => [v, t('helix.ui.end.' + v)]), f[key] || 'open', (v) => set(f, t(undo), (g) => {
        if (v === 'open') delete g[key]; else g[key] = v;
        if (!coilEnds(g)) { delete g.closedTurns; delete g.blendTurns; }   // both open: the coil as it was before
        else { g.closedTurns ??= END_DEFAULTS.closedTurns; g.blendTurns ??= END_DEFAULTS.blendTurns; }   // written, so an equation can drive them
      }))));
    }
    if (!coilEnds(f)) return;
    for (const [key, label, undo, min, max] of [['closedTurns', 'helix.ui.closed_turns', 'helix.ui.undo.closed_turns', 0.5, 3], ['blendTurns', 'helix.ui.blend_turns', 'helix.ui.undo.blend_turns', 0.25, 2]]) {
      grid.push(...host.field(t(label), host.numInput(f[key] ?? END_DEFAULTS[key], (v) => set(f, t(undo), (g) => { g[key] = v; }), { key: f.id + '.' + key, min, max })));
    }
    grid.push(el('span', { className: 'span pc-muted' }, t('helix.ui.ends_note')));
  }
  /** 0.16 MW.943: how the profile is held along a Sweep's path, with the direction or the guide it needs. A Helix has no parallel or Frenet choice. */
  function orientFields(f, grid, sks) {
    const names = [['corrected', t('ui.design.orient.least_turning')], ['frenet', t('ui.design.orient.frenet')], ['fixed', t('ui.design.orient.fixed')], ['binormal', t('ui.design.orient.fixed_up')], ['guide', t('ui.design.orient.guide')]];
    const options = f.helix ? names.filter(([v]) => v !== 'frenet' && v !== 'fixed') : names;
    grid.push(...host.field(t('ui.design.orientation'), host.selectInput(options, f.helix && (f.orient === 'frenet' || f.orient === 'fixed') ? 'corrected' : f.orient, (v) => set(f, t('ui.design.orientation'), (g) => { g.orient = v; if (v === 'binormal' && !g.binormal) g.binormal = { kind: 'world', axis: 'y' }; }))));
    if (f.orient === 'binormal') grid.push(...dirSlot(f, 'binormal', t('ui.design.up_direction')));
    if (f.orient === 'guide') {
      const cur = f.guide?.[0]?.sketch || '';
      grid.push(...host.field(t('ui.design.guide_sketch'), host.selectInput([['', t('ui.design.pick_one')], ...sks.map((g) => [g.id, host.pathPick.optionName(f, 'guide', g)])], cur, (v) => set(f, t('ui.design.undo.guide'), (g) => { g.guide = v ? [{ sketch: v }] : null; }))));
      grid.push(el('div', { className: 'span' }, host.pathPick.block(f, 'guide')));   // MW.1571
    }
  }

  function helixPanel(f, grid, out, r) {
    const num = (v) => V.fmt(v, 4);
    if (f.type === 'coil') {
      const helixes = before(f).filter((g) => g.type === 'helix');
      const hopts = [['', t('helix.ui.own')], ...helixes.map((g) => [g.id, g.name])];
      if (f.helix && !helixes.some((g) => g.id === f.helix)) hopts.push([f.helix, nameOf(f.helix)]);
      grid.push(...host.field(t('helix.ui.helix'), host.selectInput(hopts, f.helix || '', (v) => set(f, t('helix.ui.undo.helix'), (g) => { g.helix = v || null; }))));
      grid.push(...opSelect(f));
      grid.push(...host.field(t('helix.ui.profile'), host.selectInput([['circle', t('helix.ui.profile.circle')], ['sketch', t('helix.ui.profile.sketch')]], f.profile, (v) => set(f, t('helix.ui.undo.profile'), (g) => { g.profile = v; if (v === 'sketch' && !g.sketch) g.sketch = before(f).filter((x) => x.type === 'sketch' && S.profile(x.sketch).loops?.length === 1).at(-1)?.id || null; }))));
      if (f.profile === 'sketch') {
        const sks = before(f).filter((g) => g.type === 'sketch');
        grid.push(...host.field(t('helix.ui.outline'), host.selectInput([['', t('ui.design.pick_one')], ...sks.map((g) => [g.id, g.name])], f.sketch || '', (v) => set(f, t('helix.ui.undo.outline'), (g) => { g.sketch = v || null; }))));
        grid.push(el('span', { className: 'span pc-muted' }, t('helix.ui.outline_note')));
      } else {
        grid.push(...host.field(t('helix.ui.wire'), host.numInput(f.wire, (v) => set(f, t('helix.ui.undo.wire'), (g) => { g.wire = v; }), { key: f.id + '.wire', min: 1e-6 })));
        coilEndRows(f, grid);
      }
    }
    if (f.type === 'helix' || !f.helix) helixRows(f, grid);
    else grid.push(el('span', { className: 'span pc-muted' }, t('helix.ui.from_helix', { name: nameOf(f.helix) })));
    out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;
    // what was built
    const g = f.type === 'helix' ? host.regen?.refGeom?.get(f.id) : f.helix ? host.regen?.refGeom?.get(f.helix) : null;
    const info = f.type === 'coil' ? r?.info : null;
    const d = g?.dims || (f.type === 'helix' || !f.helix ? (f.axis?.kind === 'face' ? null : helixDims(f)) : null);
    if (r?.status === 'ok' || !r) {
      const ended = info?.active !== undefined ? info : null;   // MW.195: closed ends change the rise: say what was built
      if (d) out.push(el('p', { className: 'pc-note', dataset: { helixDims: '1' } }, t('helix.ui.turns_height', { turns: num((ended || d).turns), height: num((ended || d).height) })));
      if (ended) out.push(el('p', { className: 'pc-note', dataset: { coilEnds: '1' } }, t(ended.solid === null ? 'helix.ui.ends_numbers_cone' : 'helix.ui.ends_numbers', { active: num(ended.active), total: num(ended.total), free: num(ended.free), solid: ended.solid === null ? '' : num(ended.solid) })));
      const len = ended ? ended.length : g ? g.length : info ? info.length : null;
      if (len !== null) out.push(el('p', { className: 'pc-note', dataset: { helixLength: '1' } }, t('helix.ui.length', { v: num(len) })));
    }
    out.push(el('p', { className: 'pc-note' }, t(f.type === 'helix' ? 'helix.ui.helix_note' : 'helix.ui.coil_note')));
  }

  // ---------------------------------------------------------------- the view
  function refsForView(selId, size) {
    const regen = host.regen;
    const out = [], lines = [];
    if (!regen?.refGeom) return { refs: out, lines };
    const s = Math.max(5, size * 0.45);
    for (const [id, g] of regen.refGeom) {
      const f = P.featureById(host.part, id);
      if (!f || host.regen.results.get(id)?.status !== 'ok') continue;
      const selected = id === selId;
      if (g.kind === 'plane') out.push({ id, kind: 'plane', corners: planeQuad(g, s), selected });
      else if (g.kind === 'helix') out.push({ id, kind: 'helix', pts: g.pts, selected });
      else if (g.kind === 'axis') out.push({ id, kind: 'axis', a: V.add(g.o, V.mul(g.d, -s * 1.4)), b: V.add(g.o, V.mul(g.d, s * 1.4)), selected });
      else out.push({ id, kind: 'point', p: g.p, selected });
    }
    // cosmetic threads: the major diameter, dashed, at the top and the thread's end
    for (const [, t] of regen.threads || []) for (const th of t.modelled ? [] : t.list) {   // a modelled thread is its own geometry
      const fr = V.frameFor(th.d, th.o);
      for (const z of [0, th.depth]) {
        const c = V.add(th.o, V.mul(th.d, z)), rad = th.r + (th.taper || 0) * z;   // MW.1173: on a cone the drawn thread follows it
        const pts = [];
        for (let k = 0; k <= 48; k++) { const a = k / 48 * 2 * Math.PI; pts.push(V.add(c, V.add(V.mul(fr.x, rad * Math.cos(a)), V.mul(fr.y, rad * Math.sin(a))))); }
        lines.push({ pts, dashed: true });
      }
      if (th.taper) for (const side of [fr.x, V.mul(fr.x, -1), fr.y, V.mul(fr.y, -1)]) lines.push({ pts: [V.add(th.o, V.mul(side, th.r)), V.add(V.add(th.o, V.mul(th.d, th.depth)), V.mul(side, th.r + th.taper * th.depth))], dashed: true });
    }
    // a region-picking extrude: its sketch and the picked points
    const f = slot?.kind === 'region' ? P.featureById(host.part, slot.id) : null;
    if (f) {
      const fr = regen.frames.get(f.sketch);
      if (fr) for (const q of f.regions || []) { const p = V.toWorld(fr, q[0], q[1]); const d = size * 0.02; lines.push({ pts: [V.toWorld(fr, q[0] - d, q[1]), V.toWorld(fr, q[0] + d, q[1])] }, { pts: [V.toWorld(fr, q[0], q[1] - d), V.toWorld(fr, q[0], q[1] + d)] }); void p; }
    }
    // the edges picked for a taper (and the sketch they are picked from)
    const te = host.sel?.kind === 'feature' || slot?.kind === 'taperEdge' ? P.featureById(host.part, slot?.kind === 'taperEdge' ? slot.id : host.sel.id) : null;
    const show = te?.type === 'extrude' && (slot?.kind === 'taperEdge' || te.taperEdges?.length);
    if (show) for (const c of outlineCurves(te)) if ((te.taperEdges || []).includes(c.id)) lines.push({ pts: c.pts });
    return { refs: out, lines, regionSketch: f?.sketch || (slot?.kind === 'taperEdge' ? te?.sketch : null) || null };
  }

  // ---------------------------------------------------------------- new features from the selection
  /** Sweep and loft: OpenCascade (a developer's override) or the Exact Solids add-on builds them; the words say which is missing. */
  const needsSolids = (label, otherwise) => (host.exactSolidsListed ? t('ui.bodies.needs_exact', { label }) : exactWhy(label, otherwise));
  function create(type) {
    const part = host.part, regen = host.regen, pick = host.pick, sel = host.sel;
    const selF = sel?.kind === 'feature' ? P.featureById(part, sel.id) : null;
    const size = regen?.stats ? Math.max(...regen.stats.bbox.max.map((v, i) => v - regen.stats.bbox.min[i])) : 100;
    let props = {};
    if (type === 'plane') {
      let base = { kind: 'base', name: 'top' };
      if (pick?.kind === 'face' && pick.flat && pick.ref) base = pick.ref;
      else if (sel?.kind === 'plane') base = { kind: 'base', name: sel.name };
      else if (selF?.type === 'plane') base = { kind: 'ref', feature: selF.id };
      props = { mode: 'offset', planes: [base], d: +(Math.round(size * 0.2) || 10) };
    } else if (type === 'axis') {
      const e = pick?.kind === 'edge' && pick.info ? pick.info : null;
      if (e && (e.type === 'line' || e.type === 'circle')) props = { mode: 'edge', edge: edgeRef(e) };
      else if (pick?.kind === 'face' && pick.info?.name && ['cylinder', 'cone'].includes(pick.info.type)) props = { mode: 'cyl', face: faceRef(pick.info) };
    } else if (type === 'point') {
      if (pick?.kind === 'edge' && pick.info) props = { mode: 'at', points: [{ kind: 'vertex', edge: edgeRef(pick.info), p: pick.info.a }] };
    } else if (type === 'sweep') {
      const helix = selF?.type === 'helix' ? selF : null;   // 0.14 MW.536: a selected Helix is the path, and the mesh kernel builds it with or without Exact Solids
      if (!host.bodiesOk && !helix) { host.status(needsSolids(t('kernel.what.sweep'), t('ui.design.exact.sweep'))); return null; }
      const sketches = part.features.slice(0, P.builtCount(part)).filter((g) => g.type === 'sketch' && regen?.results.get(g.id)?.status === 'ok');
      const profile = selF?.type === 'sketch' ? selF : sketches.filter((g) => S.profile(g.sketch).loops?.length).at(-1);
      if (!profile) { host.status(t('ui.design.sweep.no_profile')); return null; }
      // 0.16 MW.1469: a 3D sketch with lines is a path too (the selected one first, else the newest of either kind)
      const space = part.features.slice(0, P.builtCount(part)).filter((g) => (g.type === 'sketch3d' ? [...g.sketch3d.lines, ...(g.sketch3d.splines || []), ...(g.sketch3d.arcs || []), ...(g.sketch3d.circles || []), ...(g.sketch3d.blends || [])].some((l) => !l.construction) && regen?.results.get(g.id)?.status === 'ok' : sketches.includes(g) && g.id !== profile.id && g.sketch.entities.some((e) => e.type !== 'point')));
      const pathSk = selF?.type === 'sketch3d' ? selF : space.at(-1);
      const edges = host.multi.filter((m) => m.kind === 'edge').map((m) => ({ edge: m.ref }));
      props = helix ? { sketch: profile.id, path: [], helix: helix.id } : { sketch: profile.id, path: edges.length ? edges : pathSk ? [{ sketch: pathSk.id }] : [] };
    } else if (type === 'toolgroove') {   // MW.1530
      if (!host.bodiesOk) { host.status(needsSolids(t('toolgroove.name'), t('toolgroove.off'))); return null; }
      props = toolGrooveProps(host, selF);
      if (!props) return null;
    } else if (type === 'pipe') {   // 0.14 MW.243
      if (!host.bodiesOk) { host.status(needsSolids(t('kernel.what.pipe'), t('ui.design.exact.pipe'))); return null; }
      const paths = part.features.slice(0, P.builtCount(part)).filter((g) => g.type === 'sketch' && regen?.results.get(g.id)?.status === 'ok' && g.sketch.entities.some((e) => ['line', 'arc', 'circle', 'spline', 'ellipse', 'conic'].includes(e.type) && !e.construction));
      const space = part.features.slice(0, P.builtCount(part)).filter((g) => g.type === 'sketch3d' && [...g.sketch3d.lines, ...(g.sketch3d.splines || []), ...(g.sketch3d.arcs || []), ...(g.sketch3d.circles || []), ...(g.sketch3d.blends || [])].some((l) => !l.construction) && regen?.results.get(g.id)?.status === 'ok');   // MW.1469
      const path = paths.includes(selF) || space.includes(selF) ? selF : [...paths, ...space].sort((a, b) => part.features.indexOf(a) - part.features.indexOf(b)).at(-1);
      const pickedEdges = host.multi.filter((m) => m.kind === 'edge').map((m) => ({ edge: m.ref }));   // 0.15 MW.616: edges picked in the view are the path
      if (!path && !pickedEdges.length) { host.status(t('ui.design.pipe.no_path')); return null; }
      props = { path: pickedEdges.length ? pickedEdges : [{ sketch: path.id }] };
    } else if (type === 'loft') {
      if (!host.bodiesOk) { host.status(needsSolids(t('kernel.what.loft'), t('ui.design.exact.loft'))); return null; }
      const used = new Set(part.features.filter((g) => typeof g.sketch === 'string').map((g) => g.sketch));
      const sks = part.features.slice(0, P.builtCount(part)).filter((g) => g.type === 'sketch' && !used.has(g.id) && regen?.results.get(g.id)?.status === 'ok' && loftSection(g.sketch));
      props = { sections: sks.map((g) => ({ sketch: g.id })) };
    } else if (type === 'helix') {
      if (selF?.type === 'axis') props = { axis: { kind: 'ref', feature: selF.id } };
      const r0 = Math.round(size * 0.1) || 10;
      props = { ...props, radius: r0, pitch: Math.max(1, Math.round(r0 * 0.4)), turns: 6, height: Math.max(1, Math.round(r0 * 0.4)) * 6 };
    } else if (type === 'coil') {
      const hx = selF?.type === 'helix' ? selF : part.features.slice(0, P.builtCount(part)).filter((g) => g.type === 'helix' && regen?.results.get(g.id)?.status === 'ok').at(-1);
      if (hx && (selF?.type === 'helix' || host.sel == null)) props = { helix: hx.id, wire: +(Math.min(hx.radius * 0.2, hx.pitch * 0.5)).toPrecision(3) };
    } else if (type === 'draft') {
      const faces = [...host.multi, ...(pick && !host.multi.length ? [pick] : [])].filter((m) => m.kind === 'face' && m.info?.name).map((m) => faceRef(m.info));
      props = { faces };
    }
    return props;
  }

  return {
    panel, extra, onPick, refsForView, create, cancel, dirRows, turnRows,
    planeSlot, pointSlot,   // 0.14 MW.171: a linear pattern's up-to ends use the same pickers
    get slot() { return slot; },
    clearIfGone() { if (slot && !P.featureById(host.part, slot.id)) slot = null; },
    isRef: (f) => REF_TYPES.has(f.type),
    findFace, findEdge,
  };
}
