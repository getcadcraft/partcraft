/* SPDX-License-Identifier: Apache-2.0 */
/**
 * feature-props-ui.js: props-ui.js's 6 bindings for this topic, moved out of mountProps() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountFeatureProps(ctx) is called once by mountProps(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountProps() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { t } from './i18n.js';
import { el, fillDl } from './ui-util.js';
import * as P from './part.js';
import * as S from './sketch.js';
import { EXTRUDE_END_OPTIONS, HOLE_TYPE_OPTIONS, DESIGN_TYPES } from './design-ui.js';
import { SHEET_TYPES } from './sheet-ui.js';
import { GEN_TYPES } from './gen-ui.js';
import { WELD_TYPES } from './weld-ui.js';
import { RIB_TYPES } from './rib-ui.js';
import { BODY_TYPES } from './bodies-ui.js';
import { SURFACE_TYPES } from './surface-ui.js';
import * as MI from './meshimport.js';
import { findEdge, findFace } from './brep.js';
import * as V from './vec.js';
import { addonFeaturePanel } from './addon-features-ui.js';
import { SHAPE_FIELDS, shapeFieldKey, shapeVolume } from './shape.js';   // 0.13 MW.17
import { planeFrame } from './kernel.js';
import { CUTTER_SIDES, fieldKey as cutterFieldKey } from './cutter.js';   // 0.13 MW.56
import { BOXLID_STYLES, BOXLID_FITS, BOXLID_POSTS, BOXLID_POST_HOLES, BOXLID_LID_HOLES, fitOf, boxlidFacts } from './boxlid.js';   // 0.13 MW.21, MW.94
import { gearFields, GEAR_KINDS } from './gear.js';   // 0.13 MW.18
import { gearReadout, faceReadout, faceProblem } from './gear-math.js';
import { hardwareFields, HARDWARE_KINDS, HARDWARE_SHAPES, HARDWARE_MODES, SCREW_NAMES, clipFacts, hingeFacts, standoffFacts, knobFacts, knobShows, KNOB_GRIPS, KNOB_EDGES, KNOB_SHAFTS, KNOB_SCREWS, bracketFacts, bracketShows, hookFacts, hookShows, HOOK_SHAPES, BRACKET_MODES, BRACKET_SHAPES, BRACKET_GUSSETS } from './hardware.js';   // 0.13 MW.30
import { KNURL_STYLES } from './knurl.js';
import { DOME_SHAPES } from './dome.js';   // 0.13 MW.43
import { EMBOSS_MODES, EMBOSS_METHODS } from './emboss.js';   // 0.13 ORS4.26
import { CELL_SHAPES, CELL_EDGES, CELL_ENDS, CELL_SIDES, CELL_LAYOUTS } from './cellgrid.js';   // 0.13 MW.27
import { toolDiameters } from './corner-relief.js';   // 0.13 MW.19
import { starterLibrary } from './cam-tools.js';

export function mountFeatureProps(mc) {
  const { setFeature, field, planeLabel, sketchStateWord, editSketch, selectInput, numInput, check, rollTo, moveSelected, deleteSelected, named, endPick, startPick, exactWhy, propGridBlock, sketchDimsBlock, GRID_FEATURES, patternSkip, ctx } = mc;

  function featureProps(f) {
    const out = [];
    const r = ctx.regen?.results.get(f.id) || { status: 'ok' };
    if (r.status === 'error') out.push(ctx.msg(r.message, 'is-error'));
    else if (r.status === 'skipped') out.push(ctx.msg(t('app.feature.not_built', { reason: r.message }), 'is-error'));
    else if (r.status === 'suppressed') out.push(ctx.msg(t('app.feature.suppressed_msg')));
    else if (ctx.mode === 'pick' && ctx.editing === f.id) out.push(ctx.msg(t(ctx.FACE_PICKERS.has(f.type) ? 'app.feature.picking_faces' : 'app.feature.picking_edges', { name: f.name }), 'is-ok'));
    else if (r.status === 'rolled') out.push(ctx.msg(t('app.feature.rolled_msg')));
    if (r.warning) out.push(ctx.msg(r.warning));
    const grid = [];
    const set = (label, fn) => setFeature(f.id, label, fn);
    const core = !!window.ccPropGrid && GRID_FEATURES.has(f.type);   // 0.8 PANEL-COMPACT: these features' numbers and choices (and the name) are one property grid
    const nameIn = el('input', { type: 'text', className: 'pc-input', id: 'pc-feat-name', value: f.name, maxLength: 60 });
    nameIn.addEventListener('change', () => { const v = nameIn.value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60); if (v) setFeature(f.id, t('app.undo.rename'), (g) => { g.name = v; }); });
    if (core) grid.push(...field(t('app.props.name'), nameIn));
    const gridOut = (key) => (core ? propGridBlock(grid, key, t('app.grid.parameters')) : [el('div', { className: 'pc-props' }, ...grid)]);
    const sketchRow = (id) => { const s = P.featureById(ctx.part, id); return [el('span', { className: 'k' }, t('app.props.sketch_row')), el('span', { className: 'v' }, s ? s.name : t('app.props.gone'))]; };
    if (f.type === 'sketch') {
      const dl = el('dl', { className: 'pc-dl' });
      fillDl(dl, [[t('app.props.plane'), planeLabel(f.plane)], [t('app.props.state'), r.solve ? sketchStateWord(r.solve) : ''], [t('app.props.geometry'), t('app.props.geometry_value', { curves: f.sketch.entities.filter((e) => e.type !== 'point').length, points: S.loosePoints(f.sketch).length })], [t('app.props.relations'), f.sketch.constraints.length]]);
      out.push(dl, el('div', { className: 'pc-actions', style: 'margin-top:.6rem' }, ctx.btn(t('app.btn.edit_sketch'), () => editSketch(f.id), 'pc-btn is-primary'), ctx.btn(t('app.btn.export_dxf'), () => ctx.exportDxf(f))));
      const d = sketchDimsBlock(f);
      if (d) out.push(d);
    } else if (f.type === 'extrude') {
      grid.push(...sketchRow(f.sketch));
      grid.push(...field(t('app.props.operation'), selectInput([['add', t('app.op.add')], ['cut', t('app.op.cut')], ['intersect', t('app.op.intersect')], ['new', t('app.op.new')]], f.op, (v) => set(t('app.undo.operation'), (g) => { g.op = v; if (v !== 'cut' && g.end === 'through') g.end = 'blind'; }))));
      grid.push(...field(t('app.props.end'), selectInput(EXTRUDE_END_OPTIONS, f.end, (v) => set(t('app.undo.end_condition'), (g) => { g.end = v; if (['upto', 'offset'].includes(v) && !g.upto && ctx.pick?.kind === 'face' && ctx.pick.flat) g.upto = ctx.pick.ref; if (v !== 'blind') delete g.two; if (v === 'mid') delete g.taper; }))));
      if (f.end === 'blind' || f.end === 'mid') grid.push(...field(t('app.props.depth_mm'), numInput(f.depth, (v) => set(t('app.undo.depth'), (g) => { g.depth = v; }), { min: 0.000001, key: f.id + '.depth' })));
      if (f.end !== 'mid') grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
    } else if (f.type === 'revolve') {
      grid.push(...sketchRow(f.sketch));
      grid.push(...field(t('app.props.operation'), selectInput([['add', t('app.op.add')], ['cut', t('app.op.cut')], ['intersect', t('app.op.intersect')], ['new', t('app.op.new')]], f.op, (v) => set(t('app.undo.operation'), (g) => { g.op = v; }))));
      grid.push(...field(t('app.props.angle_deg'), numInput(f.angle, (v) => set(t('app.undo.angle'), (g) => { g.angle = v; }), { min: 0.001, max: 360, key: f.id + '.angle' })));
      const sk = P.featureById(ctx.part, f.sketch)?.sketch;
      if (sk) {
        const lines = sk.entities.filter((e) => e.type === 'line');
        const opts = [['', t('app.revolve.first_centerline')], ...lines.map((l, i) => [l.id, t(l.construction ? 'app.revolve.centerline_n' : 'app.revolve.line_n', { n: i + 1, id: l.id })])];
        for (const g of ctx.part.features.slice(0, P.indexOf(ctx.part, f.id))) if (g.type === 'axis') opts.push(['ref:' + g.id, t('app.revolve.axis_feature', { name: g.name })]);
        const curAx = f.axis && typeof f.axis === 'object' ? (f.axis.kind === 'ref' ? 'ref:' + f.axis.feature : 'obj') : f.axis || '';
        if (curAx === 'obj') opts.push(['obj', t('app.revolve.picked_axis')]);
        grid.push(...field(t('app.props.axis'), selectInput(opts, curAx, (v) => { if (v !== 'obj') set(t('app.undo.axis'), (g) => { g.axis = v.startsWith('ref:') ? { kind: 'ref', feature: v.slice(4) } : v || null; }); })));
      }
    } else if (f.type === 'hole') {
      grid.push(...sketchRow(f.sketch));
      grid.push(el('span', { className: 'k' }, t('app.hole.holes')), el('span', { className: 'v' }, t('app.hole.count', { n: String(r.count ?? S.loosePoints(P.featureById(ctx.part, f.sketch)?.sketch || S.newSketch()).length) })));
      grid.push(...field(t('app.hole.type'), selectInput(HOLE_TYPE_OPTIONS, f.kind, (v) => set(t('app.undo.hole_type'), (g) => { g.kind = v; if ((v === 'csink' || v === 'tapped') && !g.size) Object.assign(g, { csinkD: Math.max(12, g.d * 2), csinkAngle: 90, size: 'M6', threadDepth: null }); }))));
      grid.push(...field(t('app.hole.diameter_mm'), numInput(f.d, (v) => set(t('app.undo.diameter'), (g) => { g.d = v; }), { min: 0.000001, key: f.id + '.d' })));
      grid.push(check(t('app.hole.through_all'), f.through, (v) => set(t('app.hole.through_all'), (g) => { g.through = v; })));
      if (!f.through) grid.push(...field(t('app.props.depth_mm'), numInput(f.depth, (v) => set(t('app.undo.depth'), (g) => { g.depth = v; }), { min: 0.000001, key: f.id + '.depth' })));
      if (f.kind === 'cbore') {
        grid.push(...field(t('app.hole.cbore_d'), numInput(f.cboreD, (v) => set(t('app.undo.cbore_d'), (g) => { g.cboreD = v; }), { min: 0.000001, key: f.id + '.cboreD' })));
        grid.push(...field(t('app.hole.cbore_depth'), numInput(f.cboreDepth, (v) => set(t('app.hole.cbore_depth'), (g) => { g.cboreDepth = v; }), { min: 0.000001, key: f.id + '.cboreDepth' })));
      }
      grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
    } else if (f.type === 'lpattern' || f.type === 'cpattern') {
      grid.push(...seedsField(f));
      if (f.type === 'lpattern') {
        grid.push(...field(t('app.pattern.direction'), dirSelect(f, 'dir')));
        grid.push(...field(t('app.pattern.spacing_mm'), numInput(f.spacing, (v) => set(t('app.undo.spacing'), (g) => { g.spacing = v; }), { key: f.id + '.spacing' })));
      } else {
        grid.push(...field(t('app.props.axis'), dirSelect(f, 'axis')));
        grid.push(...field(t('app.props.angle_deg'), numInput(f.angle, (v) => set(t('app.undo.angle'), (g) => { g.angle = v; }), { min: 0.001, max: 360, key: f.id + '.angle' })));
        grid.push(el('span', { className: 'span pc-muted' }, f.angle === 360 ? t('app.pattern.full_circle') : t('app.pattern.spread')));
      }
      grid.push(...field(t('app.pattern.count'), numInput(f.count, (v) => set(t('app.pattern.count'), (g) => { g.count = Math.max(1, Math.min(1000, Math.round(v))); }), { min: 1, max: 1000, step: 1, key: f.id + '.count' })));
      grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
      if (f.type === 'lpattern') {   // 0.13 ORS4.28: a second direction in the same pattern (1 = off)
        grid.push(...field(t('app.pattern.count2'), numInput(f.count2 ?? 1, (v) => set(t('app.undo.count2'), (g) => {
          const n = Math.max(1, Math.min(1000, Math.round(v)));
          if (n <= 1) { delete g.count2; delete g.dir2; delete g.spacing2; } else { g.count2 = n; g.dir2 ||= { kind: 'world', axis: 'y' }; g.spacing2 ??= g.spacing; }
        }), { min: 1, max: 1000, step: 1, key: f.id + '.count2' })));
        if (f.count2 > 1) {
          grid.push(...field(t('app.pattern.direction2'), dirSelect(f, 'dir2')));
          grid.push(...field(t('app.pattern.spacing2_mm'), numInput(f.spacing2, (v) => set(t('app.undo.spacing'), (g) => { g.spacing2 = v; }), { key: f.id + '.spacing2' })));
          grid.push(el('span', { className: 'span pc-muted' }, t('app.pattern.grid_note', { n: f.count * f.count2 })));
        }
      }
      patternSkip.rows(f, grid);   // 0.13 MW.5: skip single copies
    } else if (f.type === 'mirror') {
      grid.push(...seedsField(f, true));
      grid.push(...field(t('app.mirror.plane'), planeSelect(f)));
    } else if (f.type === 'fillet' || f.type === 'chamfer') {
      const key = f.type === 'fillet' ? 'r' : 'd';
      grid.push(...field(f.type === 'fillet' ? t('app.fillet.radius_mm') : t('app.chamfer.distance_mm'), numInput(f[key], (v) => set(f.type === 'fillet' ? t('app.props.radius') : t('app.undo.distance'), (g) => { g[key] = v; }), { min: 0.000001, key: f.id + '.' + key })));
      grid.push(el('span', { className: 'k' }, t('app.fillet.edges')), el('span', { className: 'v' }, String(f.edges.length)));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(refList(f, 'edges'));
    } else if (f.type === 'shell') {
      grid.push(...field(t('app.shell.wall_mm'), numInput(f.t, (v) => set(t('app.undo.wall'), (g) => { g.t = v; }), { min: 0.000001, key: f.id + '.t' })));
      grid.push(check(t('app.shell.outward'), f.outward, (v) => set(t('app.undo.shell_direction'), (g) => { g.outward = v; })));
      grid.push(el('span', { className: 'k' }, t('app.shell.open_faces')), el('span', { className: 'v' }, String(f.faces.length)));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(refList(f, 'faces'));
    } else if (f.type === 'shape') {   // 0.13 MW.17: ready shapes
      grid.push(...field(t('app.props.operation'), selectInput([['add', t('app.op.add')], ['cut', t('app.op.cut')], ['intersect', t('app.op.intersect')], ['new', t('app.op.new')]], f.op, (v) => set(t('app.undo.operation'), (g) => { g.op = v; }))));
      grid.push(...field(t('shape.ui.plane'), shapePlaneSelect(f)));
      grid.push(...field(t('shape.ui.at_u'), numInput(f.at[0], (v) => set(t('shape.undo.at'), (g) => { g.at = [v, g.at[1]]; }), { key: null })));
      grid.push(...field(t('shape.ui.at_v'), numInput(f.at[1], (v) => set(t('shape.undo.at'), (g) => { g.at = [g.at[0], v]; }), { key: null })));
      grid.push(...field(t('shape.field.angle'), numInput(f.angle, (v) => set(t('shape.undo.at'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
      for (const k of SHAPE_FIELDS[f.kind]) {
        const zeroOk = k === 'diameter2' && f.kind === 'cone';
        grid.push(...field(t('shape.field.' + shapeFieldKey(f.kind, k)), numInput(f[k], (v) => set(t('shape.undo.kind'), (g) => { g[k] = v; }), { min: zeroOk ? 0 : 0.000001, key: f.id + '.' + k })));
      }
      if (f.kind === 'box') grid.push(check(t('shape.ui.centred'), f.centred !== false, (v) => set(t('shape.undo.centred'), (g) => { g.centred = v; })));
      if (f.kind !== 'sphere' && f.kind !== 'torus') grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note', dataset: { shapeVolume: String(shapeVolume(f)) } }, t('shape.ui.volume', { e: (+shapeVolume(f).toPrecision(12)).toLocaleString('en-US', { maximumFractionDigits: 6 }) })));
      out.push(el('p', { className: 'pc-note' }, t('shape.ui.note')));
      if (f.op === 'new') out.push(el('p', { className: 'pc-note' }, t('shape.ui.new_body_note')));
    } else if (f.type === 'boxlid') {   // 0.13 MW.21: box and lid / lid from opening
      const sizesMode = f.mode !== 'opening';
      grid.push(el('span', { className: 'k' }, t('boxlid.ui.mode')), el('span', { className: 'v', dataset: { boxlidMode: f.mode } }, t('boxlid.ui.mode.' + (sizesMode ? 'sizes' : 'opening'))));
      if (sizesMode) {
        grid.push(...field(t('boxlid.ui.plane'), shapePlaneSelect(f)));
        grid.push(...field(t('boxlid.ui.at_u'), numInput(f.at[0], (v) => set(t('boxlid.undo.at'), (g) => { g.at = [v, g.at[1]]; }), { key: null })));
        grid.push(...field(t('boxlid.ui.at_v'), numInput(f.at[1], (v) => set(t('boxlid.undo.at'), (g) => { g.at = [g.at[0], v]; }), { key: null })));
        grid.push(...field(t('boxlid.field.angle'), numInput(f.angle, (v) => set(t('boxlid.undo.at'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
        for (const k of ['length', 'width', 'height', 'wall', 'floor', 'radius']) grid.push(...field(t('boxlid.field.' + k), numInput(f[k], (v) => set(t('boxlid.undo.size'), (g) => { g[k] = v; }), { min: k === 'radius' ? 0 : 0.000001, key: f.id + '.' + k })));
      } else {
        grid.push(el('span', { className: 'k' }, t('boxlid.ui.rim')), el('span', { className: 'v', dataset: { boxlidRim: f.faces[0]?.name || '' } }, t('boxlid.ui.rim_value', { name: f.faces[0]?.name || '?' })));
      }
      grid.push(...field(t('boxlid.ui.style'), selectInput(BOXLID_STYLES.map((k) => [k, t('boxlid.ui.style.' + k)]), f.style, (v) => set(t('boxlid.undo.style'), (g) => { g.style = v; }))));
      grid.push(...field(t('boxlid.field.thick'), numInput(f.thick, (v) => set(t('boxlid.undo.size'), (g) => { g.thick = v; }), { min: 0.000001, key: f.id + '.thick' })));
      if (f.style !== 'flat') grid.push(...field(t('boxlid.field.depth'), numInput(f.depth, (v) => set(t('boxlid.undo.size'), (g) => { g.depth = v; }), { min: 0.000001, key: f.id + '.depth' })));
      grid.push(...field(t('boxlid.ui.fit'), selectInput([...Object.keys(BOXLID_FITS), 'custom'].map((k) => [k, t('boxlid.ui.fit.' + k)]), fitOf(f.clearance), (v) => { if (v !== 'custom') set(t('boxlid.undo.fit'), (g) => { g.clearance = BOXLID_FITS[v]; }); })));
      grid.push(...field(t('boxlid.field.clearance'), numInput(f.clearance, (v) => set(t('boxlid.undo.fit'), (g) => { g.clearance = v; }), { min: 0, key: f.id + '.clearance' })));
      grid.push(...field(t('boxlid.field.gap'), numInput(f.gap, (v) => set(t('boxlid.undo.size'), (g) => { g.gap = v; }), { min: 0, key: f.id + '.gap' })));
      if (sizesMode) {   // 0.13 MW.94: screw posts and board mounts
        grid.push(...field(t('boxlid.ui.posts'), selectInput(BOXLID_POSTS.map((k) => [String(k), k ? t('boxlid.ui.posts.n', { n: k }) : t('boxlid.ui.posts.none')]), String(f.posts | 0), (v) => set(t('boxlid.undo.posts'), (g) => { g.posts = +v; }))));
        if (f.posts > 0) {
          grid.push(...field(t('boxlid.field.post_d'), numInput(f.postD, (v) => set(t('boxlid.undo.posts'), (g) => { g.postD = v; }), { min: 0.000001, key: f.id + '.postD' })));
          grid.push(...field(t('boxlid.ui.post_screw'), selectInput(SCREW_NAMES.map((k) => [k, k]), f.postScrew, (v) => set(t('boxlid.undo.posts'), (g) => { g.postScrew = v; }))));
          grid.push(...field(t('boxlid.ui.post_hole'), selectInput(BOXLID_POST_HOLES.map((k) => [k, t('boxlid.ui.hole.' + k)]), f.postHole, (v) => set(t('boxlid.undo.posts'), (g) => { g.postHole = v; }))));
          if (f.postHole === 'typed') grid.push(...field(t('boxlid.field.post_hole_d'), numInput(f.postHoleD, (v) => set(t('boxlid.undo.posts'), (g) => { g.postHoleD = v; }), { min: 0.000001, key: f.id + '.postHoleD' })));
          grid.push(...field(t('boxlid.field.post_depth'), numInput(f.postDepth, (v) => set(t('boxlid.undo.posts'), (g) => { g.postDepth = v; }), { min: 0.000001, key: f.id + '.postDepth' })));
          grid.push(...field(t('boxlid.ui.lid_hole'), selectInput(BOXLID_LID_HOLES.map((k) => [k, t('boxlid.ui.lid_hole.' + k)]), f.lidHole, (v) => set(t('boxlid.undo.posts'), (g) => { g.lidHole = v; }))));
        }
        const nm = (f.mounts || []).length;
        grid.push(...field(t('boxlid.ui.mounts'), selectInput([0, 2, 3, 4, 5, 6].map((k) => [String(k), String(k)]), String(nm), (v) => set(t('boxlid.undo.mounts'), (g) => {
          const n = +v, cur = g.mounts || [];
          g.mounts = Array.from({ length: n }, (_, i) => cur[i] ? [...cur[i]] : [g.postD + 5 + 12 * i, g.postD + 5]);   // new ones in a row along the near wall
        }))));
        if (nm) {
          grid.push(...field(t('boxlid.field.mount_h'), numInput(f.mountH, (v) => set(t('boxlid.undo.mounts'), (g) => { g.mountH = v; }), { min: 0.000001, key: f.id + '.mountH' })));
          grid.push(...field(t('boxlid.field.mount_d'), numInput(f.mountD, (v) => set(t('boxlid.undo.mounts'), (g) => { g.mountD = v; }), { min: 0.000001, key: f.id + '.mountD' })));
          grid.push(...field(t('boxlid.ui.post_hole'), selectInput(BOXLID_POST_HOLES.map((k) => [k, t('boxlid.ui.hole.' + k)]), f.mountHole, (v) => set(t('boxlid.undo.mounts'), (g) => { g.mountHole = v; }))));
          if (f.mountHole === 'typed') grid.push(...field(t('boxlid.field.mount_hole_d'), numInput(f.mountHoleD, (v) => set(t('boxlid.undo.mounts'), (g) => { g.mountHoleD = v; }), { min: 0.000001, key: f.id + '.mountHoleD' })));
          grid.push(...field(t('boxlid.field.mount_depth'), numInput(f.mountDepth, (v) => set(t('boxlid.undo.mounts'), (g) => { g.mountDepth = v; }), { min: 0.000001, key: f.id + '.mountDepth' })));
          f.mounts.forEach((q, i) => {
            grid.push(el('span', { className: 'k' }, t('boxlid.ui.mount_at', { n: i + 1 })), el('span', { className: 'v', dataset: { boxlidMount: String(i) } },
              numInput(q[0], (v) => set(t('boxlid.undo.mounts'), (g) => { g.mounts[i][0] = v; }), { key: null }), numInput(q[1], (v) => set(t('boxlid.undo.mounts'), (g) => { g.mounts[i][1] = v; }), { key: null })));
          });
        }
      }
      out.push(...gridOut('feature'));
      grid.length = 0;
      if (sizesMode) {
        let F = null; try { F = boxlidFacts(f); } catch { F = null; }
        const R = (v) => String(+Number(v).toFixed(4));
        const two = (a) => a.map(R).join(' x ');
        if (F && Number.isFinite(F.box)) out.push(el('p', { className: 'pc-note', dataset: { boxlidBox: String(F.box), boxlidLid: String(F.lid) } }, t('boxlid.ui.facts', { open: two(F.opening), step: two(F.step), skirt: two(F.skirtInside), groove: R(F.groove) })));
      }
      if (sizesMode && (f.posts > 0 || (f.mounts || []).length)) {
        let F2 = null; try { F2 = boxlidFacts(f); } catch { F2 = null; }
        if (F2) out.push(el('p', { className: 'pc-note', dataset: { boxlidPosts: String(F2.posts), boxlidScrew: String(F2.screwUpTo) } }, t('boxlid.ui.post_facts', { n: F2.posts, m: F2.mounts, len: String(+Number(F2.screwUpTo).toFixed(4)) })));
      }
      if (!sizesMode) out.push(el('p', { className: 'pc-note' }, t('boxlid.ui.posts_opening')));
      out.push(el('p', { className: 'pc-note' }, t('boxlid.ui.note')));
    } else if (f.type === 'cellgrid') {   // 0.13 MW.27: cell grid
      const sketches = ctx.part.features.slice(0, P.indexOf(ctx.part, f.id)).filter((g) => g.type === 'sketch');
      const srcOpts = [...sketches.map((g) => [g.id, g.name]), ...(f.faces.length ? [['face', t('cellgrid.ui.source.face', { name: f.faces[0].name })]] : [])];
      grid.push(...field(t('cellgrid.ui.source'), selectInput(srcOpts, f.sketch || (f.faces.length ? 'face' : ''), (v) => { if (v !== 'face') set(t('cellgrid.undo.source'), (g) => { g.sketch = v; g.faces = []; }); })));
      grid.push(...field(t('cellgrid.ui.shape'), selectInput(CELL_SHAPES.map((k) => [k, t('cellgrid.ui.shape.' + k)]), f.shape, (v) => set(t('cellgrid.undo.shape'), (g) => { g.shape = v; }))));
      grid.push(...field(t('cellgrid.field.size'), numInput(f.size, (v) => set(t('cellgrid.undo.size'), (g) => { g.size = v; }), { min: 0.000001, key: f.id + '.size' })));
      if (f.shape === 'slot') grid.push(...field(t('cellgrid.field.slot_length'), numInput(f.slotLength, (v) => set(t('cellgrid.undo.size'), (g) => { g.slotLength = v; }), { min: 0.000001, key: f.id + '.slotLength' })));
      grid.push(...field(t('cellgrid.field.wall'), numInput(f.wall, (v) => set(t('cellgrid.undo.size'), (g) => { g.wall = v; }), { min: 0.000001, key: f.id + '.wall' })));
      grid.push(...field(t('cellgrid.field.margin'), numInput(f.margin, (v) => set(t('cellgrid.undo.size'), (g) => { g.margin = v; }), { min: 0, key: f.id + '.margin' })));
      if (f.shape !== 'hexagon') grid.push(...field(t('cellgrid.ui.layout'), selectInput(CELL_LAYOUTS.map((k) => [k, t('cellgrid.ui.layout.' + k)]), f.layout, (v) => set(t('cellgrid.undo.layout'), (g) => { g.layout = v; }))));
      grid.push(...field(t('cellgrid.field.angle'), numInput(f.angle, (v) => set(t('cellgrid.undo.place'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
      grid.push(...field(t('cellgrid.ui.at_u'), numInput(f.at[0], (v) => set(t('cellgrid.undo.place'), (g) => { g.at = [v, g.at[1]]; }), { key: null })));
      grid.push(...field(t('cellgrid.ui.at_v'), numInput(f.at[1], (v) => set(t('cellgrid.undo.place'), (g) => { g.at = [g.at[0], v]; }), { key: null })));
      grid.push(...field(t('cellgrid.ui.edge'), selectInput(CELL_EDGES.map((k) => [k, t('cellgrid.ui.edge.' + k)]), f.edge, (v) => set(t('cellgrid.undo.edge'), (g) => { g.edge = v; }))));
      grid.push(...field(t('cellgrid.ui.end'), selectInput(CELL_ENDS.map((k) => [k, t('cellgrid.ui.end.' + k)]), f.end, (v) => set(t('cellgrid.undo.end'), (g) => { g.end = v; }))));
      if (f.end === 'depth') grid.push(...field(t('cellgrid.field.depth'), numInput(f.depth, (v) => set(t('cellgrid.undo.size'), (g) => { g.depth = v; }), { min: 0.000001, key: f.id + '.depth' })));
      grid.push(...field(t('cellgrid.ui.side'), selectInput(CELL_SIDES.map((k) => [k, t('cellgrid.ui.side.' + k)]), f.side, (v) => set(t('cellgrid.undo.side'), (g) => { g.side = v; }))));
      out.push(...gridOut('feature'));
      grid.length = 0;
      const ci = ctx.regen?.results?.get(f.id)?.info;
      if (ci && Number.isFinite(ci.cells)) {
        out.push(el('p', { className: 'pc-note', dataset: { cellgridCells: String(ci.cells), cellgridOpen: String(ci.open), cellgridWall: String(ci.wall) } }, t('cellgrid.ui.facts', { n: ci.cells, open: String(+Number(ci.open).toFixed(2)), wall: String(+Number(ci.wall).toFixed(4)) })));
        if (ci.named === false) out.push(el('p', { className: 'pc-note' }, t('cellgrid.ui.unnamed')));
      }
      out.push(el('p', { className: 'pc-note' }, t('cellgrid.ui.note')));
    } else if (f.type === 'gear') {   // 0.13 MW.18
      const fmtn = (v) => String(+Number(v).toFixed(4));
      grid.push(...field(t('gear.ui.kind'), selectInput(GEAR_KINDS.map((k) => [k, t('gear.ui.kind.' + k)]), f.kind, (v) => set(t('gear.undo.kind'), (g) => { g.kind = v; if (v === 'ring' && g.teeth < 20) g.teeth = 60; if (v === 'ring' || v === 'rack') g.bore = 0; }))));
      grid.push(...field(t('app.props.operation'), selectInput([['add', t('app.op.add')], ['cut', t('app.op.cut')], ['intersect', t('app.op.intersect')], ['new', t('app.op.new')]], f.op, (v) => set(t('app.undo.operation'), (g) => { g.op = v; }))));
      grid.push(...field(t('shape.ui.plane'), shapePlaneSelect(f)));
      grid.push(...field(t('gear.ui.at_u'), numInput(f.at[0], (v) => set(t('gear.undo.at'), (g) => { g.at = [v, g.at[1]]; }), { key: null })));
      grid.push(...field(t('gear.ui.at_v'), numInput(f.at[1], (v) => set(t('gear.undo.at'), (g) => { g.at = [g.at[0], v]; }), { key: null })));
      grid.push(...field(t('gear.field.angle'), numInput(f.angle, (v) => set(t('gear.undo.at'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
      for (const k of gearFields(f.kind)) {
        if (k === 'hand') grid.push(...field(t('gear.ui.hand'), selectInput([['right', t('gear.ui.hand.right')], ['left', t('gear.ui.hand.left')]], f.hand, (v) => set(t('gear.undo.hand'), (g) => { g.hand = v; }))));
        else grid.push(...field(t('gear.field.' + k), numInput(f[k], (v) => set(t('gear.undo.size'), (g) => { g[k] = k === 'teeth' ? Math.round(v) : v; }), { min: ['bore', 'backlash', 'crest', 'rootflat', 'clearance'].includes(k) ? 0 : 0.000001, key: f.id + '.' + k })));
      }
      if (f.kind === 'face') grid.push(check(t('gear.ui.mating'), f.mating === true, (v) => set(t('gear.undo.mating'), (g) => { g.mating = v; })));
      if (f.kind !== 'rack' && f.kind !== 'face') grid.push(...field(t('gear.ui.mate'), numInput(f.mate || 0, (v) => set(t('gear.undo.mate'), (g) => { g.mate = Math.max(0, Math.round(v)); }), { min: 0, key: f.id + '.mate' })));
      grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      {
        let ro = null;
        if (f.kind === 'face') {
          const R = (v) => fmtn(v);
          let fr = null;
          try { fr = faceProblem(f) ? null : faceReadout(f); } catch { fr = null; }
          if (fr) {
            out.push(el('p', { className: 'pc-note', dataset: { faceStep: R(fr.step), faceHOut: R(fr.hOut), faceHIn: R(fr.hIn), facePitch: R(fr.pitchOut) } },
              t('gear.ui.face_line', { step: R(fr.step), out: R(fr.hOut), inn: R(fr.hIn), po: R(fr.pitchOut), pi: R(fr.pitchIn) })));
            if (fr.cut) out.push(el('p', { className: 'pc-note', dataset: { faceCut: '1' } }, t('gear.warn.face_cut')));
            out.push(el('p', { className: 'pc-note', dataset: { faceStack: R(fr.stack) } }, t('gear.ui.face_stack', { h: R(fr.stack) })));
          }
          if (f.mating) out.push(el('p', { className: 'pc-note', dataset: { faceMating: '1' } }, t('gear.ui.face_mating_note')));
          out.push(el('p', { className: 'pc-note' }, t('gear.ui.face_note')));
        } else
        try { ro = gearReadout(f, f.mate || 0); } catch { ro = null; }
        if (ro && Number.isFinite(ro.pitch)) {
          const R = (v) => fmtn(v);
          if (f.kind === 'rack') out.push(el('p', { className: 'pc-note', dataset: { gearReadout: 'rack' } }, t('gear.ui.rack_line', { pitch: R(Math.PI * f.module), length: R(Math.PI * f.module * f.teeth), thick: R(Math.PI * f.module / 2 - (f.backlash || 0)) })));
          else {
            out.push(el('p', { className: 'pc-note', dataset: { gearPitch: R(ro.pitch), gearTip: R(ro.tip), gearRoot: R(ro.root) } }, t(f.kind === 'ring' ? 'gear.ui.pitch_ring' : 'gear.ui.pitch', { pitch: R(ro.pitch), tip: R(ro.tip), root: R(ro.root), base: R(ro.base) })));
            out.push(el('p', { className: 'pc-note' }, t('gear.ui.thickness', { thick: R(ro.toothThickness), mn: R(ro.normalModule), an: R(ro.normalPressure) })));
          }
          if (ro.mate) out.push(el('p', { className: 'pc-note', dataset: { gearCentre: R(ro.mate.centre) } }, f.kind === 'ring'
            ? t('gear.ui.mate_ring', { z: ro.mate.teeth, a: R(ro.mate.centre), ratio: R(ro.mate.ratio) })
            : t('gear.ui.mate_line', { z: ro.mate.teeth, a: R(ro.mate.centre), ratio: R(ro.mate.ratio), eps: ro.mate.contact.toFixed(3), turn: R(ro.mate.turn) })));
        }
      }
      if (f.kind !== 'face') out.push(el('p', { className: 'pc-note' }, t('gear.ui.note')));
      if (f.op === 'new') out.push(el('p', { className: 'pc-note' }, t('gear.ui.new_body_note')));
    } else if (f.type === 'hardware') {   // 0.13 MW.30: standoff, snap clip, two-leaf hinge: only the chosen kind's fields
      const R = (v) => String(+Number(v).toFixed(4));
      const pick = (k, list, cur, undo) => grid.push(...field(t('hardware.ui.' + k), selectInput(list.map((x) => [x, t('hardware.ui.' + k + '.' + x)]), cur, (v) => set(t(undo), (g) => { g[k === 'hole' ? 'holeMode' : k] = v; }))));
      grid.push(...field(t('hardware.ui.kind'), selectInput(HARDWARE_KINDS.map((k) => [k, t('hardware.ui.kind.' + k)]), f.kind, (v) => set(t('hardware.undo.kind'), (g) => { g.kind = v; }))));
      grid.push(...field(t('app.props.operation'), selectInput([['add', t('app.op.add')], ['cut', t('app.op.cut')], ['new', t('hardware.ui.op.new')]], f.op, (v) => set(t('app.undo.operation'), (g) => { g.op = v; }))));
      grid.push(...field(t('shape.ui.plane'), shapePlaneSelect(f)));
      grid.push(...field(t('hardware.ui.at_u'), numInput(f.at[0], (v) => set(t('hardware.undo.at'), (g) => { g.at = [v, g.at[1]]; }), { key: null })));
      grid.push(...field(t('hardware.ui.at_v'), numInput(f.at[1], (v) => set(t('hardware.undo.at'), (g) => { g.at = [g.at[0], v]; }), { key: null })));
      grid.push(...field(t('hardware.field.angle'), numInput(f.angle, (v) => set(t('hardware.undo.at'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
      if (f.kind === 'standoff') {
        pick('shape', HARDWARE_SHAPES, f.shape, 'hardware.undo.choice');
        pick('hole', ['none', 'tap', 'clear', 'typed'], f.holeMode, 'hardware.undo.choice');
        if (f.holeMode === 'tap' || f.holeMode === 'clear') grid.push(...field(t('hardware.ui.screw'), selectInput(SCREW_NAMES.map((k) => [k, k]), f.screw, (v) => set(t('hardware.undo.choice'), (g) => { g.screw = v; }))));
      } else if (f.kind === 'knob') {   // 0.13 MW.91
        const kp = (k, list, cur) => grid.push(...field(t('hardware.ui.' + k.toLowerCase()), selectInput(list.map((x) => [x, t('hardware.ui.' + k.toLowerCase() + '.' + x)]), cur, (v) => set(t('hardware.undo.choice'), (g) => { g[k] = v; }))));
        kp('grip', KNOB_GRIPS, f.grip); kp('edge', KNOB_EDGES, f.edge); kp('shaft', KNOB_SHAFTS, f.shaft); kp('setScrew', KNOB_SCREWS, f.setScrew);
        if (f.setScrew === 'tap') grid.push(...field(t('hardware.ui.screw'), selectInput(SCREW_NAMES.map((k) => [k, k]), f.screw, (v) => set(t('hardware.undo.choice'), (g) => { g.screw = v; }))));
      } else if (f.kind === 'bracket') {   // 0.13 MW.92
        const bp = (k, list, cur) => grid.push(...field(t('hardware.ui.' + k.toLowerCase()), selectInput(list.map((x) => [x, t('hardware.ui.' + k.toLowerCase() + '.' + x)]), cur, (v) => set(t('hardware.undo.choice'), (g) => { g[k] = v; }))));
        pick('hole', BRACKET_MODES, f.holeMode, 'hardware.undo.choice');
        if (f.holeMode === 'clear') grid.push(...field(t('hardware.ui.screw'), selectInput(SCREW_NAMES.map((k) => [k, k]), f.screw, (v) => set(t('hardware.undo.choice'), (g) => { g.screw = v; }))));
        bp('holeShape', BRACKET_SHAPES, f.holeShape); bp('gusset', BRACKET_GUSSETS, f.gusset);
      } else if (f.kind === 'hook') {   // 0.13 MW.93
        grid.push(...field(t('hardware.ui.hookshape'), selectInput(HOOK_SHAPES.map((x) => [x, t('hardware.ui.hookshape.' + x)]), f.hookShape, (v) => set(t('hardware.undo.choice'), (g) => { g.hookShape = v; }))));
        pick('hole', BRACKET_MODES, f.holeMode, 'hardware.undo.choice');
        if (f.holeMode === 'clear') grid.push(...field(t('hardware.ui.screw'), selectInput(SCREW_NAMES.map((k) => [k, k]), f.screw, (v) => set(t('hardware.undo.choice'), (g) => { g.screw = v; }))));
      } else if (f.kind === 'hinge') {
        pick('mode', HARDWARE_MODES, f.mode, 'hardware.undo.choice');
      } else {
        grid.push(check(t('hardware.ui.catch'), f.catch === true, (v) => set(t('hardware.undo.choice'), (g) => { g.catch = v; })));
      }
      for (const k of hardwareFields(f.kind)) {
        if (k === 'hole' && f.holeMode !== 'typed') continue;
        if (k === 'depth' && f.holeMode === 'none') continue;
        if (f.kind === 'knob' && !knobShows(f, k)) continue;
        if (f.kind === 'bracket' && !bracketShows(f, k)) continue;
        if (f.kind === 'hook' && !hookShows(f, k)) continue;
        if ((k === 'clearance' || k === 'gap' || k === 'wall') && f.kind === 'clip' && !f.catch) continue;
        const cnt = k === 'knuckles' || k === 'holes' || k === 'flutes' || k === 'lobes' || k === 'holesA' || k === 'holesB' || k === 'rows';
        const lo = (cnt && k !== 'holesA' && k !== 'holesB') || ['size', 'height', 'length', 'width', 'thick', 'tip', 'hook', 'studH', 'flangeT', 'knuckle', 'pin', 'wall', 'lead', 'ret', 'fluteD', 'edgeS', 'skirtH', 'pointW', 'pointH', 'bore', 'flat', 'boreDepth', 'setH', 'setD', 'legA', 'legB', 'gussetT', 'slot', 'plateH', 'reach', 'bend', 'tipH', 'arm'].includes(k) ? 0.000001 : 0;
        grid.push(...field(t('hardware.label.' + f.kind + '.' + k.toLowerCase()), numInput(f[k], (v) => set(t('hardware.undo.size'), (g) => { g[k] = cnt ? Math.round(v) : v; }), { min: lo, key: f.id + '.' + k })));
      }
      if (f.kind === 'hinge' && f.holes > 0) grid.push(...field(t('hardware.ui.screw'), selectInput(SCREW_NAMES.map((k) => [k, k]), f.screw, (v) => set(t('hardware.undo.choice'), (g) => { g.screw = v; }))));
      grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      try {
        if (f.kind === 'standoff') {
          const S = standoffFacts(f);
          if (Number.isFinite(S.volume)) out.push(el('p', { className: 'pc-note', dataset: { hardwareVolume: String(S.volume), hardwareHole: String(S.hole) } }, t('hardware.ui.facts.standoff', { v: (+S.volume.toPrecision(8)).toLocaleString('en-US', { maximumFractionDigits: 4 }), hole: S.hole ? R(S.hole) : '-', h: R(S.height) })));
        } else if (f.kind === 'hook') {
          const Hf = hookFacts(f);
          out.push(el('p', { className: 'pc-note', dataset: { hookOpening: String(Hf.opening), hookOverall: Hf.overall.map(R).join(','), hookVolume: String(Hf.volume), hookTop: String(Hf.top) } },
            t('hardware.ui.facts.hook', { open: R(Hf.opening), x: R(Hf.overall[0]), y: R(Hf.overall[1]), z: R(Hf.overall[2]), holes: Hf.holes.map((h) => t('hardware.ui.facts.hook_hole', { n: h.n, y: R(h.y) })).join(' '),
              volume: (+Hf.volume.toPrecision(8)).toLocaleString('en-US', { maximumFractionDigits: 4 }) })));
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.hook_note')));
        } else if (f.kind === 'bracket') {
          const Bf = bracketFacts(f);
          if (Number.isFinite(Bf.e)) {
            const list = Bf.holes.map((h) => h.leg + h.n + ' ' + R(h.at)).join(', ');
            out.push(el('p', { className: 'pc-note', dataset: { bracketOutside: Bf.outside.map(R).join(','), bracketHoles: Bf.holes.map((h) => h.leg + h.n + ':' + R(h.at)).join(','), bracketVolume: Number.isFinite(Bf.volume) ? String(Bf.volume) : '' } },
              t('hardware.ui.facts.bracket', { a: R(f.legA), b: R(f.legB), w: R(f.width), t: R(f.thick), e: R(Bf.e), holes: Bf.holes.length ? ' ' + t('hardware.ui.facts.bracket_holes', { list }) + (Bf.slotLong ? ' ' + t('hardware.ui.facts.bracket_slot', { long: R(Bf.slotLong) }) : '') : '',
                volume: Number.isFinite(Bf.volume) ? ' ' + t('hardware.ui.facts.bracket_volume', { v: (+Bf.volume.toPrecision(8)).toLocaleString('en-US', { maximumFractionDigits: 4 }) }) : '' })));
          }
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.bracket_note')));
        } else if (f.kind === 'knob') {
          const Kf = knobFacts(f);
          if (Number.isFinite(Kf.wall)) {
            out.push(el('p', { className: 'pc-note', dataset: { knobWall: String(Kf.wall), knobAcross: String(Kf.across), knobFlat: Number.isFinite(Kf.flatToFar) ? String(Kf.flatToFar) : '', knobVolume: Number.isFinite(Kf.volume) ? String(Kf.volume) : '' } },
              t('hardware.ui.facts.knob', { wall: R(Kf.wall), across: R(Kf.across), flat: Number.isFinite(Kf.flatToFar) ? t('hardware.ui.facts.knob_flat', { flat: R(Kf.flatToFar) }) : '',
                volume: Number.isFinite(Kf.volume) ? t('hardware.ui.facts.knob_volume', { v: (+Kf.volume.toPrecision(8)).toLocaleString('en-US', { maximumFractionDigits: 4 }) }) : '' })));
          }
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.knob_note')), el('p', { className: 'pc-note' }, t('hardware.ui.knob_clear_note')));
        } else if (f.kind === 'clip') {
          const C = clipFacts(f);
          if (Number.isFinite(C.strain)) {
            out.push(el('p', { className: 'pc-note', dataset: { hardwareStrain: String(C.strain), hardwareDeflection: String(C.deflection) } }, t('hardware.ui.facts.clip', { y: R(C.deflection), e: R(C.strain), k: R(C.factor) })));
            if (f.allow > 0) out.push(el('p', { className: 'pc-note', dataset: { hardwareOver: C.over ? '1' : '0' } }, t(C.over ? 'hardware.ui.strain_over' : 'hardware.ui.strain_ok', { e: R(C.strain), a: R(f.allow) })));
            else out.push(el('p', { className: 'pc-note' }, t('hardware.ui.strain_none')));
            if (f.catch) out.push(el('p', { className: 'pc-note', dataset: { hardwareSlot: C.slot.map(R).join(',') } }, t('hardware.ui.facts.slot', { x: R(C.slot[0]), y: R(C.slot[1]) })));
          }
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.clip_note')));
        } else {
          const Hf = hingeFacts(f);
          if (Number.isFinite(Hf.knuckleWidth)) out.push(el('p', { className: 'pc-note', dataset: { hardwareShells: String(Hf.shells) } }, t('hardware.ui.facts.hinge', { kw: R(Hf.knuckleWidth), bore: R(Hf.bore), pin: R(Hf.pin), shells: Hf.shells })));
          out.push(el('p', { className: 'pc-note' }, t(f.mode === 'inplace' ? 'hardware.ui.hinge_inplace' : 'hardware.ui.hinge_separate')));
        }
      } catch { /* the facts need valid sizes; the history shows the error in words */ }
      out.push(el('p', { className: 'pc-note' }, t('hardware.ui.note')));
      if (f.op === 'new') out.push(el('p', { className: 'pc-note' }, t('hardware.ui.new_note')));
    } else if (f.type === 'knurl') {   // 0.13 MW.18
      grid.push(...field(t('knurl.ui.style'), selectInput(KNURL_STYLES.map((k) => [k, t('knurl.ui.style.' + k)]), f.style, (v) => set(t('knurl.undo.style'), (g) => { g.style = v; }))));
      for (const k of f.style === 'diamond' ? ['pitch', 'depth', 'helix', 'chamfer'] : ['pitch', 'depth', 'chamfer']) grid.push(...field(t('knurl.field.' + k), numInput(f[k], (v) => set(t('knurl.undo.size'), (g) => { g[k] = v; }), { min: k === 'chamfer' ? 0 : 0.000001, key: f.id + '.' + k })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t('knurl.ui.note')));
      out.push(el('p', { className: 'pc-props-sub' }, t('knurl.ui.faces')), refList(f, 'faces'));
      for (const gr of ctx.regen?.results?.get(f.id)?.info?.grooves || []) out.push(el('p', { className: 'pc-note', dataset: { knurlGrooves: String(gr.count) } }, t('knurl.ui.result', { dia: String(+gr.dia.toFixed(3)), count: gr.count, pitch: String(+gr.pitch.toFixed(4)), ms: ctx.regen.results.get(f.id).info.ms })));
    } else if (f.type === 'dome') {   // 0.13 MW.43
      grid.push(...field(t('dome.field.height'), numInput(f.height, (v) => set(t('dome.undo.height'), (g) => { g.height = v; }), { min: -100000, max: 100000, key: f.id + '.height' })));
      grid.push(...field(t('dome.ui.shape'), selectInput(DOME_SHAPES.map((k) => [k, t('dome.ui.shape.' + k)]), f.shape, (v) => set(t('dome.undo.shape'), (g) => { g.shape = v; }))));
      if (f.shape === 'flat') grid.push(...field(t('dome.field.crown'), numInput(f.crown, (v) => set(t('dome.undo.crown'), (g) => { g.crown = v; }), { min: 0, max: 0.9, key: f.id + '.crown' })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t('dome.ui.note')));
      out.push(el('p', { className: 'pc-props-sub' }, t('dome.ui.faces')), refList(f, 'faces'));
      for (const d of ctx.regen?.results?.get(f.id)?.info?.domes || []) {
        const vol = String(+Math.abs(d.volume).toFixed(2));
        out.push(el('p', { className: 'pc-note', dataset: { domeFace: d.face, domeVolume: String(+d.volume.toFixed(4)), domeWall: d.wall === null ? '' : String(+d.wall.toFixed(4)) } },
          d.height < 0 ? t('dome.ui.result_dish', { face: d.face, height: String(+d.height.toFixed(3)), vol, wall: d.wall === null ? '–' : String(+d.wall.toFixed(3)) }) : t('dome.ui.result', { face: d.face, height: String(+d.height.toFixed(3)), vol })));
      }
    } else if (f.type === 'emboss') {   // 0.13 ORS4.26
      const sketches = ctx.part.features.slice(0, P.indexOf(ctx.part, f.id)).filter((g) => g.type === 'sketch');
      grid.push(...field(t('app.props.sketch_row'), selectInput(sketches.map((g) => [g.id, g.name]), f.sketch, (v) => set(t('emboss.undo.sketch'), (g) => { g.sketch = v; }))));
      grid.push(...field(t('emboss.ui.mode'), selectInput(EMBOSS_MODES.map((k) => [k, t('emboss.ui.mode.' + k)]), f.mode, (v) => set(t('emboss.undo.mode'), (g) => { g.mode = v; }))));
      grid.push(...field(t('emboss.ui.method'), selectInput(EMBOSS_METHODS.map((k) => [k, t('emboss.ui.method.' + k)]), f.method, (v) => set(t('emboss.undo.method'), (g) => { g.method = v; }))));
      grid.push(...field(t('emboss.field.depth'), numInput(f.depth, (v) => set(t('emboss.undo.depth'), (g) => { g.depth = v; }), { min: 0.0001, key: f.id + '.depth' })));
      if (f.method === 'wrap') {
        grid.push(...field(t('emboss.field.angle'), numInput(f.angle, (v) => set(t('emboss.undo.place'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
        grid.push(...field(t('emboss.field.shift'), numInput(f.shift, (v) => set(t('emboss.undo.place'), (g) => { g.shift = v; }), { min: -100000, max: 100000, key: f.id + '.shift' })));
      }
      grid.push(check(t('emboss.ui.centre'), f.centre !== false, (v) => set(t('emboss.undo.centre'), (g) => { g.centre = v; })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t(f.method === 'wrap' ? 'emboss.ui.note_wrap' : 'emboss.ui.note_project')));
      out.push(el('p', { className: 'pc-props-sub' }, t('emboss.ui.faces')), refList(f, 'faces'));
      for (const pt of ctx.regen?.results?.get(f.id)?.info?.patterns || []) out.push(el('p', { className: 'pc-note', dataset: { embossFace: pt.face, embossArea: String(+pt.area.toPrecision(8)), embossExpected: pt.expected === null || pt.expected === undefined ? '' : String(+pt.expected.toPrecision(8)) } },
        pt.method === 'wrap' ? t('emboss.ui.result_wrap', { face: pt.face, width: String(+pt.width.toFixed(3)), height: String(+pt.height.toFixed(3)), turn: String(+pt.turn.toFixed(2)), area: String(+pt.area.toFixed(3)) })
          : t('emboss.ui.result_project', { face: pt.face, area: String(+pt.area.toFixed(3)), vol: String(+pt.expected.toFixed(3)) })));
    } else if (f.type === 'cutter') {   // 0.13 MW.56: cutter from an outline
      grid.push(...field(t('cutter.ui.sketch'), selectInput(ctx.part.features.filter((g) => g.type === 'sketch').map((g) => [g.id, g.name]), f.sketch, (v) => set(t('cutter.undo.sketch'), (g) => { g.sketch = v; }))));
      grid.push(...field(t('cutter.ui.side'), selectInput(CUTTER_SIDES.map((k) => [k, t('cutter.ui.side.' + k)]), f.side, (v) => set(t('cutter.undo.side'), (g) => { g.side = v; }))));
      for (const k of ['height', 'wall', 'edge', 'edgeHeight', 'rim', 'rimThick']) grid.push(...field(t(cutterFieldKey(k)), numInput(f[k], (v) => set(t('cutter.undo.size'), (g) => { g[k] = v; }), { min: k === 'edgeHeight' ? 0 : 0.000001, key: f.id + '.' + k })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-props-sub' }, t('cutter.ui.bridges')));
      grid.push(...field(t('cutter.ui.bridge_count'), numInput(f.bridges.count, (v) => set(t('cutter.undo.bridges'), (g) => { g.bridges.count = Math.max(0, Math.min(12, Math.round(v))); }), { min: 0, max: 12, step: 1, key: null })));
      grid.push(...field(t('cutter.ui.bridge_width'), numInput(f.bridges.width, (v) => set(t('cutter.undo.bridges'), (g) => { g.bridges.width = v; }), { min: 0.000001, key: null })));
      out.push(el('div', { className: 'pc-props', dataset: { cutterBridges: String(f.bridges.at.length) } }, ...grid));
      grid.length = 0;
      f.bridges.at.forEach((p, i) => out.push(el('div', { className: 'pc-actions', dataset: { cutterHand: String(i) } },
        el('span', { className: 'pc-muted' }, t('cutter.ui.hand_row', { n: i + 1, u: String(+p[0].toFixed(3)), v: String(+p[1].toFixed(3)) })),
        ctx.btn(t('cutter.ui.hand_remove'), () => set(t('cutter.undo.bridge_remove'), (g) => { g.bridges.at.splice(i, 1); }), 'pc-btn', { title: t('cutter.ui.hand_remove.title') }))));
      const ci = ctx.regen?.results?.get(f.id)?.info;
      if (ci && r?.status === 'ok') out.push(el('p', { className: 'pc-note', dataset: { cutterSize: ci.size.map((v) => +v.toFixed(4)).join('x'), cutterLength: String(+ci.length.toFixed(4)), cutterVolume: String(+ci.volume.toFixed(4)), cutterPieces: String(ci.pieces), cutterBridgesBuilt: String(ci.bridges) } },
        t('cutter.ui.result', { size: ci.size.map((v) => String(+v.toFixed(2))).join(' x '), length: String(+ci.length.toFixed(2)), volume: String(+ci.volume.toFixed(1)), bridges: String(ci.bridges), pieces: ci.pieces === 1 ? t('cutter.ui.one_piece') : t('cutter.ui.pieces', { n: ci.pieces }) })));
      out.push(el('p', { className: 'pc-note' }, t('cutter.ui.bridge_help')));
      out.push(el('p', { className: 'pc-note' }, t('cutter.ui.note')));
    } else if (f.type === 'cornerrelief') {   // 0.13 MW.19
      grid.push(...field(t('corner.ui.dia'), numInput(f.dia, (v) => set(t('corner.undo.dia'), (g) => { g.dia = v; }), { min: 0.000001, key: f.id + '.dia' })));
      grid.push(...field(t('corner.ui.style'), selectInput([['dogbone', t('corner.ui.style.dogbone')], ['tbone', t('corner.ui.style.tbone')]], f.style, (v) => set(t('corner.undo.style'), (g) => { g.style = v; }))));
      if (f.style === 'tbone') grid.push(...field(t('corner.ui.side'), selectInput([['long', t('corner.ui.side.long')], ['short', t('corner.ui.side.short')]], f.side, (v) => set(t('corner.undo.side'), (g) => { g.side = v; }))));
      grid.push(...field(t('corner.ui.clearance'), numInput(f.clearance || 0, (v) => set(t('corner.undo.clearance'), (g) => { g.clearance = v; }), { min: 0, key: f.id + '.clearance' })));
      const cuts = ctx.part.features.slice(0, P.indexOf(ctx.part, f.id)).filter((g) => (g.type === 'extrude' || g.type === 'revolve') && g.op === 'cut');
      grid.push(...field(t('corner.ui.from'), selectInput([['', t('corner.ui.from_none')], ...cuts.map((g) => [g.id, g.name])], f.from || '', (v) => set(t('corner.undo.from'), (g) => { g.from = v || null; }))));
      out.push(...gridOut('feature'));
      grid.length = 0;
      const dias = toolDiameters(ctx.part, starterLibrary());
      if (dias.length) out.push(el('p', { className: 'pc-note', dataset: { cornerTools: dias.join(',') } }, t('corner.ui.tools') + ' ', ...dias.map((d) => el('button', { type: 'button', className: 'pc-chip', dataset: { toolDia: String(d) }, onclick: () => set(t('corner.undo.dia'), (g) => { g.dia = d; }) }, 'd' + d))));
      out.push(el('p', { className: 'pc-note' }, t('corner.ui.note')));
      out.push(el('p', { className: 'pc-props-sub' }, t('corner.ui.faces')), refList(f, 'faces'));
      const cinfo = ctx.regen?.results?.get(f.id)?.info;
      if (cinfo && cinfo.total) out.push(el('p', { className: 'pc-note', dataset: { cornerNeeded: String(cinfo.needed), cornerTotal: String(cinfo.total) } }, t('corner.ui.result', { needed: cinfo.needed, total: cinfo.total })));
    } else if (f.type === 'defeature') {   // 0.13 MW.14
      grid.push(check(t('defeature.ui.find'), f.find, (v) => set(t('defeature.undo.find'), (g) => { g.find = v; })));
      if (f.find) {
        grid.push(...field(t('defeature.ui.limit'), numInput(f.limit, (v) => set(t('defeature.undo.limit'), (g) => { g.limit = v; }), { min: 0.000001, key: f.id + '.limit' })));
        for (const k of ['holes', 'bosses', 'fillets', 'chamfers']) grid.push(check(t('defeature.ui.' + k), f[k] !== false, (v) => set(t('defeature.undo.kind'), (g) => { g[k] = v; })));
      }
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t('defeature.ui.note')));
      out.push(el('p', { className: 'pc-props-sub' }, t('defeature.ui.faces')), refList(f, 'faces'));
      const info = ctx.regen?.results?.get(f.id)?.info;
      if (info?.removed?.length) out.push(el('p', { className: 'pc-note', dataset: { defeatureRemoved: String(info.removed.length) } }, t('defeature.ui.removed', { n: info.removed.length, list: info.removed.map((x) => t('defeature.ui.item', { kind: t('defeature.ui.kind.' + x.kind), size: x.size !== undefined ? String(+x.size.toFixed(3)) : '' }).trim()).join(', ') })));
      if (info?.refused?.length) out.push(el('p', { className: 'pc-note is-bad', dataset: { defeatureRefused: String(info.refused.length) } }, t('defeature.ui.refused', { n: info.refused.length, list: info.refused.map((x) => t('defeature.ui.item_why', { face: x.faces.join(' '), why: t('defeature.why.' + x.why) })).join('; ') })));
    } else if (SHEET_TYPES.has(f.type)) {
      ctx.SH.panel(f, grid, out);
    } else if (GEN_TYPES.has(f.type)) {
      ctx.GU.panel(f, grid, out);
    } else if (WELD_TYPES.has(f.type)) {
      ctx.WU.panel(f, grid, out);
    } else if (RIB_TYPES.has(f.type)) {
      ctx.RB.panel(f, grid, out);
    } else if (f.type === 'addonfeature') {   // 0.12 ORS4.18: a feature an add-on registered
      addonFeaturePanel(f, out, { part: ctx.part, setFeature, field, selectInput, numInput, check, textInput: mc.textInput, status: mc.status });
    } else if (f.type === 'thread') {
      ctx.TU.panel(f, grid, out);
      out.push(refList(f, 'faces'));
    } else if (BODY_TYPES.has(f.type)) {
      ctx.BUI.panel(f, grid, out);
    } else if (SURFACE_TYPES.has(f.type)) {
      ctx.SUI.panel(f, grid, out);
    } else if (DESIGN_TYPES.has(f.type)) {
      ctx.DUI.panel(f, grid, out);
    } else if (f.type === 'import' && f.mesh) {
      // a body from a mesh (D7.49): what it was made from, what the import repaired; units, up axis and operation stay editable
      const dl = el('dl', { className: 'pc-dl' });
      const fmt = (/\.(stl|obj|3mf|step|stp|3dm)$/i.exec(f.file || '')?.[1] || 'stl').toUpperCase().replace('STP', 'STEP');   // a STEP read as triangles (D7.26) is a mesh body too
      const fixed = f.report ? MI.reportLines(f.report).filter((l) => !(fmt === 'STEP' && l.key === 'mesh.rep.welded')).map((l) => t(l.key, l.vars)) : [];
      fillDl(dl, [[t('app.import.file'), f.file || fmt], [t('app.import.made_from'), t('app.import.mesh_value', { fmt, n: f.mesh.nt })], [t('app.import.repaired'), fixed.length ? fixed.join(' ') : t('app.import.repaired_none')]]);
      out.push(dl);
      grid.push(...field(t('app.mesh.units'), selectInput(Object.keys(MI.UNITS).map((u) => [u, t('app.mesh.unit.' + u)]), f.units, (v) => set(t('app.mesh.units'), (g) => { g.units = v; }))));
      grid.push(...field(t('app.import.up_in_file'), selectInput([['z', t('app.import.z_up')], ['y', t('app.import.y_up')]], f.up, (v) => set(t('app.import.up_axis'), (g) => { g.up = v; }))));
      grid.push(...field(t('app.mesh.op'), selectInput(['add', 'cut', 'intersect'].map((o) => [o, t('app.mesh.op.' + o)]), f.op || 'add', (v) => set(t('app.mesh.op'), (g) => { g.op = v; }))));
    } else if (f.type === 'import') {
      const dl = el('dl', { className: 'pc-dl' });
      fillDl(dl, [[t('app.import.file'), f.file || 'STEP'], [t('app.import.size'), t('app.import.size_value', { kb: (f.step.length / 1024).toFixed(0) })], [t('app.import.up_axis'), f.up === 'y' ? t('app.import.up_y') : t('app.import.up_z')]]);
      out.push(dl);
      grid.push(...field(t('app.import.up_in_file'), selectInput([['z', t('app.import.z_up')], ['y', t('app.import.y_up')]], f.up, (v) => set(t('app.import.up_axis'), (g) => { g.up = v; }))));
    }
    if (!DESIGN_TYPES.has(f.type)) ctx.DUI.extra(f, grid);
    ctx.TU.holeExtra(f, grid);   // a tapped hole's modelled thread (thread-ui.js)
    ctx.BUI.extra(f, grid);   // linear / circular patterns: copy bodies (bodies-ui.js)
    if (grid.length) out.push(...gridOut('feature'));
    if (typeof f.sketch === 'string') { const sf = P.featureById(ctx.part, f.sketch); const d = sf && sketchDimsBlock(sf, t('app.dims.sketch')); if (d) out.push(d); }
    // history actions
    const i = P.indexOf(ctx.part, f.id);
    out.push(el('div', { className: 'pc-block' }, el('div', { className: 'pc-actions' },
      ctx.btn(f.suppressed ? t('app.history.unsuppress') : t('app.history.suppress'), () => setFeature(f.id, f.suppressed ? t('app.history.unsuppress') : t('app.history.suppress'), (g) => { if (g.suppressed) delete g.suppressed; else g.suppressed = true; })),
      ctx.btn(t('app.history.roll_here'), () => rollTo(i), 'pc-btn', { title: t('app.history.roll_here_title') }),
      ctx.btn(t('app.history.move_up'), () => moveSelected(-1), 'pc-btn', { disabled: !P.canMove(ctx.part, f.id, i - 1).ok, title: P.canMove(ctx.part, f.id, i - 1).reason || t('app.history.move_up_title') }),
      ctx.btn(t('app.history.move_down'), () => moveSelected(1), 'pc-btn', { disabled: !P.canMove(ctx.part, f.id, i + 1).ok, title: P.canMove(ctx.part, f.id, i + 1).reason || t('app.history.move_down_title') }),
      ctx.btn(t('app.btn.delete'), () => deleteSelected(), 'pc-btn is-danger'),
    )));
    if (!core) out.push(el('div', { className: 'pc-block pc-props' }, ...field(t('app.props.name'), nameIn)));
    return out;
  }

  /** A face name (brep.js) in words: "Extrude1 end face", "Hole1 wall (copy 3 of CirPattern1)". */
  function faceWords(name) {
    const m = /^(f\d+)\.([a-z]+)(?::([^@~]+))?/.exec(name || '');
    if (!m) return '?';
    const g = P.featureById(ctx.part, m[1]);
    const FACE_KINDS = ['start', 'end', 'side', 'wall', 'floor', 'cbore', 'cfloor', 'top', 'blend', 'corner', 'bevel', 'face', 'draft', 'csink', 'far', 'thread', 'tend', 'addon'];
    const kind = FACE_KINDS.includes(m[2]) ? t('app.face.kind.' + m[2]) : m[2];
    let out = t('app.face.words', { feature: g ? g.name : t('app.plane.deleted_feature'), kind }) + (m[2] === 'face' && m[3] ? ' ' + m[3].split('_').map((x) => Number(x) + 1).join('.') : '');
    for (const k of String(name).matchAll(/([@~])(f\d+)(?:#(\d+|m))?/g)) {
      const h = P.featureById(ctx.part, k[2]);
      out += k[1] === '~' ? t('app.face.inside_of', { name: h ? h.name : t('app.face.a_shell') }) : k[3] === 'm' ? t('app.face.mirrored_by', { name: h ? h.name : '?' }) : t('app.face.copy_of', { n: k[3], name: h ? h.name : '?' });
    }
    return out;
  }

  /** The edges or faces a fillet / chamfer / shell uses, each named by the faces it lies between. */
  function refList(f, key) {
    const desc = (name) => faceWords(name);
    const items = f[key].map((r, i) => {
      const gone = named() && (key === 'edges' ? findEdge(ctx.regen.edges, r) : findFace(ctx.regen.faces, r)) < 0 && ctx.mode === 'pick';
      const label = key === 'edges' ? t('app.refs.edge_n', { n: i + 1, a: desc(r.faces[0]), b: desc(r.faces[1]) }) : t('app.refs.face_n', { n: i + 1, name: desc(r.name) });
      return el('li', {}, el('span', { className: 'grow' + (gone ? ' is-bad' : ''), title: key === 'edges' ? r.faces.join(' × ') : r.name }, label),
        ctx.btn(t('app.btn.remove'), () => setFeature(f.id, key === 'edges' ? t('app.undo.drop_edge') : t('app.undo.drop_face'), (g) => { g[key].splice(i, 1); }), 'pc-linkbtn'));
    });
    const picking = ctx.mode === 'pick' && ctx.editing === f.id;
    return el('div', { className: 'pc-block' },
      el('p', { className: 'pc-note' }, key === 'edges' ? t('app.refs.edges_note') : t('app.refs.faces_note')),
      items.length ? el('ul', { className: 'pc-list' }, ...items) : el('p', { className: 'pc-muted' }, key === 'edges' ? t('app.refs.no_edges') : t('app.refs.no_faces')),
      el('div', { className: 'pc-actions' }, picking ? ctx.btn(t('app.refs.done_picking'), () => endPick(), 'pc-btn is-primary') : ctx.btn(key === 'edges' ? t('app.refs.pick_edges') : t('app.refs.pick_faces'), () => startPick(f.id), 'pc-btn is-primary', { disabled: !ctx.useExact && !(ctx.PICK_ON_MESH.has(f.type) && named()), title: ctx.useExact || (ctx.PICK_ON_MESH.has(f.type) && named()) ? '' : exactWhy(t('kernel.what.pick'), t('app.refs.needs_exact')) })));
  }

  function seedsField(f, allowBody = false) {
    const i = P.indexOf(ctx.part, f.id);
    const earlier = ctx.part.features.slice(0, i).filter((g) => ctx.SOLID.has(g.type));
    const boxes = [];
    if (allowBody) boxes.push(check(t('app.seeds.whole_body'), f.seeds === 'body', (v) => setFeature(f.id, t('app.undo.mirror_body'), (g) => { g.seeds = v ? 'body' : earlier.slice(-1).map((x) => x.id); })));
    if (f.seeds !== 'body') {
      for (const g of earlier) boxes.push(check(g.name, f.seeds.includes(g.id), (v) => setFeature(f.id, t('app.seeds.to_copy'), (h) => { h.seeds = v ? [...h.seeds, g.id] : h.seeds.filter((x) => x !== g.id); })));
    }
    return [el('span', { className: 'pc-props-sub' }, allowBody ? t('app.seeds.mirror') : t('app.seeds.to_copy')), el('div', { className: 'pc-checks' }, ...boxes)];
  }

  function dirSelect(f, key) {
    const ref = f[key];
    const i = P.indexOf(ctx.part, f.id);
    const opts = [['world:x', t('app.dir.x')], ['world:y', t('app.dir.y')], ['world:z', t('app.dir.z')]];
    for (const g of ctx.part.features.slice(0, i)) {
      if (g.type === 'revolve') opts.push(['axis:' + g.id, t('app.dir.axis_of', { name: g.name })]);
      if (g.type === 'axis') opts.push(['ref:' + g.id, g.name]);
      if (g.type === 'plane') opts.push(['ref:' + g.id, t('app.dir.plane_normal', { name: g.name })]);
      if (g.type === 'sketch') g.sketch.entities.filter((e) => e.type === 'line').slice(0, 30).forEach((l, k) => opts.push(['line:' + g.id + ':' + l.id, t(l.construction ? 'app.dir.centerline_of' : 'app.dir.line_of', { name: g.name, n: k + 1 })]));
    }
    if (ref.kind === 'fixed') opts.push(['fixed', t('app.dir.picked_fixed')]);
    if (ctx.pick?.kind === 'edge') opts.push(['pick', t('app.dir.picked_now')]);
    const cur = ref.kind === 'world' ? 'world:' + ref.axis : ref.kind === 'axis' ? 'axis:' + ref.feature : ref.kind === 'ref' ? 'ref:' + ref.feature : ref.kind === 'line' ? 'line:' + ref.sketch + ':' + ref.entity : 'fixed';
    return selectInput(opts, cur, (v) => {
      let nr;
      if (v === 'pick') nr = { kind: 'fixed', o: ctx.pick.a, d: V.norm(V.sub(ctx.pick.b, ctx.pick.a)) };
      else if (v === 'fixed') return;
      else { const [k, a, b] = v.split(':'); nr = k === 'world' ? { kind: 'world', axis: a } : k === 'axis' ? { kind: 'axis', feature: a } : k === 'ref' ? { kind: 'ref', feature: a } : { kind: 'line', sketch: a, entity: b }; }
      setFeature(f.id, key === 'dir' ? t('app.pattern.direction') : t('app.undo.axis'), (g) => { g[key] = nr; });
    });
  }

  function planeSelect(f) {
    const ref = f.plane;
    const opts = [['base:front', t('app.mirror.front')], ['base:top', t('app.mirror.top')], ['base:right', t('app.mirror.right')]];
    for (const g of ctx.part.features.slice(0, P.indexOf(ctx.part, f.id))) if (g.type === 'plane') opts.push(['ref:' + g.id, g.name]);
    if (ref.kind !== 'base' && ref.kind !== 'ref') opts.push(['cur', ref.kind === 'face' ? t('app.mirror.a_face_of', { name: P.featureById(ctx.part, ref.feature)?.name || '?' }) : t('app.mirror.a_fixed_plane')]);
    if (ctx.pick?.kind === 'face' && ctx.pick.flat) opts.push(['pick', t('app.mirror.picked_face')]);
    const cur = ref.kind === 'base' ? 'base:' + ref.name : ref.kind === 'ref' ? 'ref:' + ref.feature : 'cur';
    return selectInput(opts, cur, (v) => {
      if (v === 'cur') return;
      const nr = v === 'pick' ? ctx.pick.ref : v.startsWith('ref:') ? { kind: 'ref', feature: v.slice(4) } : { kind: 'base', name: v.split(':')[1] };
      setFeature(f.id, t('app.mirror.plane'), (g) => { g.plane = nr; });
    });
  }

  /** The plane or face a shape stands on: a base plane, a reference plane, the face it is on, or the face picked in the view (which also moves the point to the pick). */
  function shapePlaneSelect(f) {
    const ref = f.plane;
    const opts = [['base:front', t('app.mirror.front')], ['base:top', t('app.mirror.top')], ['base:right', t('app.mirror.right')]];
    for (const g of ctx.part.features.slice(0, P.indexOf(ctx.part, f.id))) if (g.type === 'plane') opts.push(['ref:' + g.id, g.name]);
    if (ref.kind !== 'base' && ref.kind !== 'ref') opts.push(['cur', ref.kind === 'face' ? t('shape.ui.plane_face', { name: P.featureById(ctx.part, ref.feature)?.name || '?' }) : t('shape.ui.plane_fixed')]);
    if (ctx.pick?.kind === 'face' && ctx.pick.flat) opts.push(['pick', t('shape.ui.plane_picked')]);
    const cur = ref.kind === 'base' ? 'base:' + ref.name : ref.kind === 'ref' ? 'ref:' + ref.feature : 'cur';
    return selectInput(opts, cur, (v) => {
      if (v === 'cur') return;
      const pk = v === 'pick' ? ctx.pick : null;
      const nr = pk ? pk.ref : v.startsWith('ref:') ? { kind: 'ref', feature: v.slice(4) } : { kind: 'base', name: v.split(':')[1] };
      let at = [0, 0];
      if (pk?.point) { const fr = planeFrame(nr, ctx.regen, ctx.part); if (fr) at = V.toPlane(fr, pk.point).map((x) => +x.toFixed(3)); }
      setFeature(f.id, t('shape.undo.plane'), (g) => { g.plane = nr; g.at = at; });
    });
  }

  return { featureProps, faceWords, refList };
}
