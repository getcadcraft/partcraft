/* SPDX-License-Identifier: Apache-2.0 */
/**
 * feature-props-ui.js: props-ui.js's 6 bindings for this topic, moved out of mountProps() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountFeatureProps(ctx) is called once by mountProps(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountProps() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { t } from './i18n.js';
import { el, fillDl } from './ui-util.js';
import { setSketchNoPick } from './nopick.js';   // 0.14 MW.551
import * as P from './part.js';
import * as S from './sketch.js';
import { EXTRUDE_END_OPTIONS, HOLE_TYPE_OPTIONS, DESIGN_TYPES } from './design-ui.js';
import { SHEET_TYPES } from './sheet-ui.js';
import { setHoleKind, typeOver } from './screw-sizes.js';   // 0.14 MW.159
import { sizedLabel, screwRows, nutRows, screwNotes } from './screw-ui.js';
import { farRows } from './hole-far-ui.js';   // 0.14 MW.189
import { GEN_TYPES } from './gen-ui.js';
import { WELD_TYPES } from './weld-ui.js';
import { RIB_TYPES } from './rib-ui.js';
import { BODY_TYPES } from './bodies-ui.js';
import { SURFACE_TYPES } from './surface-ui.js';
import * as MI from './meshimport.js';
import { findEdge, findFace } from './brep.js';
import * as V from './vec.js';
import { extentRows, bothRows, followCount, dropFields, SECOND_FIELDS } from './pattern-extent-ui.js';   // 0.14 MW.171
import { places, usesExtent } from './pattern-extent.js';
import { patternPoints } from './pattern-points.js';   // 0.14 MW.540
import { addonFeaturePanel } from './addon-features-ui.js';
import { scriptFeaturePanel } from './script-feature-ui.js';   // 0.14 MW.434
import { isScriptStep } from './script-feature.js';
import { SHAPE_KINDS_17, shapeFields, shapeZeroOk, shapeProblem, shapeFieldKey, shapeVolume, shapeSweep, shapeTubeSweep, usesShape41 } from './shape.js';   // 0.13 MW.17
import { planeFrame } from './kernel.js';
import { followRows } from './wallrule-ui.js';   // ORS4.29
import { hingeNotes, hingeCheckBox, clearHingePlace } from './hinge-check-ui.js';   // 0.14 MW.460
import { CUTTER_SIDES, fieldKey as cutterFieldKey } from './cutter.js';   // 0.13 MW.56
import { BOXLID_STYLES, BOXLID_FITS, BOXLID_POSTS, BOXLID_POST_HOLES, BOXLID_LID_HOLES, BOXLID_GRIPS, fitOf, boxlidFacts, screwOf } from './boxlid.js';   // 0.13 MW.21, MW.94
import { LIP_MODES, LIP_SIDES, LIP_FITS, MAX_TAPER, SIZE_KEYS, wallBeside, sizesOf } from './lipgroove.js';   // 0.14 MW.148
import { copySizes, storeSizes, storedSizes } from './clipboard.js';
import { fitOf as lipFitOf } from './boxlid.js';
import { gearFieldsShown, GEAR_KINDS, BORE_SHAPES, USUAL_SHAFTS, GEAR_DEFAULTS, PAIR_KINDS } from './gear.js';   // 0.13 MW.18
import { gearReadout, faceReadout, faceProblem, kindReadout, gearProblem, pairPlan, NEW_KINDS } from './gear-math.js';
import { hardwareFields, HARDWARE_KINDS, HARDWARE_SHAPES, HARDWARE_MODES, HINGE_RELIEFS, hingeShows, SCREW_NAMES, clipFacts, hingeFacts, standoffFacts, knobFacts, knobShows, KNOB_GRIPS, KNOB_EDGES, KNOB_SHAFTS, KNOB_SCREWS, bracketFacts, bracketShows, hookFacts, hookShows, HOOK_SHAPES, BRACKET_MODES, BRACKET_SHAPES, BRACKET_GUSSETS, bearingFacts, splineFacts, splineShows, BEARING_RACES, SPLINE_PIECES, CLIP_BASES, CELL_TURNS, cableclipShows, cableclipFacts, magnetFacts, honeyFacts, openboxFacts, CLAMP_PIECES, HANDLE_MOUNTS, clampFacts, handleFacts, seatpadShows, SEAT_SHAPES, SEAT_FACINGS, SEAT_PLANES, SEAT_AXES, HARDWARE_DEFAULTS } from './hardware.js';   // 0.13 MW.30
import { KNURL_STYLES } from './knurl.js';
import { DOME_SHAPES } from './dome.js';   // 0.13 MW.43
import { SCALEFACE_MODES, SCALEFACE_AXES } from './scaleface.js';   // 0.14 MW.400
import { DEFORM_KINDS, DEFORM_AMOUNT } from './deform-body.js';   // 0.14 MW.288
import { EMBOSS_MODES, EMBOSS_METHODS, EMBOSS_WAYS } from './emboss.js';   // 0.13 ORS4.26
import { KERF_KINDS, KERF_SIZE_BY } from './kerfbend.js';   // 0.14 MW.184
import { showBent, hideBent, bentShown } from './kerfbend-view.js';
import { CELL_SHAPES, CELL_EDGES, CELL_ENDS, CELL_SIDES, CELL_LAYOUTS } from './cellgrid.js';   // 0.13 MW.27
import { cleanWhen } from './build-when.js';   // 0.14 MW.227
import { parse } from './expr.js';
import { allVars } from './params.js';
import { toolDiameters } from './corner-relief.js';   // 0.13 MW.19
import { starterLibrary } from './cam-tools.js';

export function mountFeatureProps(mc) {
  const { setFeature, field, planeLabel, sketchStateWord, editSketch, selectInput, numInput, check, rollTo, moveSelected, deleteSelected, named, endPick, startPick, exactWhy, propGridBlock, sketchDimsBlock, GRID_FEATURES, patternSkip, status, ctx } = mc;

  function featureProps(f) {
    const out = [];
    clearHingePlace(ctx.view);   // 0.14 MW.460: the check's marker goes with the next redraw of Properties (an edit, or leaving the hinge)
    const r = ctx.regen?.results.get(f.id) || { status: 'ok' };
    if (r.status === 'error') out.push(ctx.msg(r.message, 'is-error'));
    else if (r.status === 'skipped') out.push(ctx.msg(t('app.feature.not_built', { reason: r.message }), 'is-error'));
    else if (r.status === 'suppressed') out.push(ctx.msg(r.when ? t('when.tree.off', { when: f.buildWhen }) : t('app.feature.suppressed_msg')));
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
      out.push(dl, el('div', { className: 'pc-actions', style: 'margin-top:.6rem' }, ctx.btn(t('app.btn.edit_sketch'), () => editSketch(f.id), 'pc-btn btn-plot btn-xs-cc is-primary'), ctx.btn(t('app.btn.export_dxf'), () => ctx.exportDxf(f))));
      // 0.14 MW.551: Not pickable: stays drawn, clicks and hovering go through it; selecting it in the history still works
      out.push(el('div', { className: 'pc-block pc-props', dataset: { noPickRow: f.id } }, check(t('nopick.check'), f.nopick === true, (v) => ctx.commitView(t(v ? 'nopick.undo.set' : 'nopick.undo.clear'), () => setSketchNoPick(ctx.part.features, [f.id], v))), el('p', { className: 'pc-note' }, t('nopick.sk.note'))));
      const d = sketchDimsBlock(f);
      if (d) out.push(d);
    } else if (f.type === 'extrude') {
      grid.push(...sketchRow(f.sketch));
      grid.push(...field(t('app.props.operation'), selectInput([['add', t('app.op.add')], ['cut', t('app.op.cut')], ['intersect', t('app.op.intersect')], ['new', t('app.op.new')]], f.op, (v) => set(t('app.undo.operation'), (g) => { g.op = v; if (v !== 'cut' && g.end === 'through') g.end = 'blind'; }))));
      grid.push(...field(t('app.props.end'), selectInput(EXTRUDE_END_OPTIONS, f.end, (v) => set(t('app.undo.end_condition'), (g) => { g.end = v; if (['upto', 'offset'].includes(v) && !g.upto && ctx.pick?.kind === 'face' && ctx.pick.flat) g.upto = ctx.pick.ref; if (v !== 'blind') { delete g.two; delete g.taper2; } if (v !== 'blind' && v !== 'mid') delete g.twist; }))));
      if (f.end === 'blind' || f.end === 'mid') grid.push(...field(t('app.props.depth_mm'), numInput(f.depth, (v) => set(t('app.undo.depth'), (g) => { g.depth = v; }), { min: 0.000001, key: f.id + '.depth' })));
      if (f.end !== 'mid') grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
      // 0.14 MW.549: Direction: Square to the sketch, or Along a line (the same picker as a linear pattern's Direction)
      grid.push(...field(t('app.extrude.direction'), selectInput([['square', t('app.extrude.dir_square')], ['line', t('app.extrude.dir_line')]], f.dir ? 'line' : 'square', (v) => set(t('app.undo.direction'), (g) => {
        if (v === 'square') { delete g.dir; delete g.depthSq; return; }
        const own = P.indexOf(ctx.part, g.id);
        let first = null;   // start from a construction line of an earlier sketch, else its first line, else an axis
        for (const h of ctx.part.features.slice(0, own)) { if (h.type !== 'sketch' || h.id === g.sketch) continue; for (const l of h.sketch.entities) { if (l.type === 'line' && (!first || (l.construction && !first.c))) first = { kind: 'line', sketch: h.id, entity: l.id, c: !!l.construction }; } }
        if (first) delete first.c;
        g.dir = first || { kind: 'world', axis: 'x' };
      }))));
      if (f.dir) {
        grid.push(...field(t('app.extrude.line'), dirSelect(f, 'dir')));
        grid.push(check(t('app.extrude.depth_square'), f.depthSq === true, (v) => set(t('app.undo.depth_square'), (g) => { if (v) g.depthSq = true; else delete g.depthSq; })));
        grid.push(el('span', { className: 'span pc-muted', dataset: { extrudeDirNote: '' } }, t('app.extrude.dir_note')));
      }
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
      grid.push(...field(t('app.hole.type'), selectInput(HOLE_TYPE_OPTIONS, f.kind, (v) => set(t('app.undo.hole_type'), (g) => { if ((v === 'csink' || v === 'tapped') && !g.size) Object.assign(g, { csinkD: Math.max(12, g.d * 2), csinkAngle: 90, size: 'M6', threadDepth: null }); if (v === 'tapped' && g.screw) g.size = g.screw; setHoleKind(g, v); }))));
      screwRows(f, grid, { field, selectInput, set });   // 0.14 MW.159: Screw size and Fit
      grid.push(...field(sizedLabel(f, 'd', t('app.hole.diameter_mm')), numInput(f.d, (v) => set(t('app.undo.diameter'), (g) => { g.d = v; typeOver(g, 'd'); }), { min: 0.000001, key: f.id + '.d' })));
      if (f.kind !== 'tapped') {   // 0.14 MW.552: Follow the part's Print clearance (a tapped hole's thread already does)
        grid.push(check(t('app.hole.follow'), f.followHole === true, (v) => set(t('app.undo.follow_hole'), (g) => { if (v) Object.assign(g, { followHole: true, holeGap: ctx.part.printClearance ?? 0 }); else { delete g.followHole; delete g.holeGap; } })));
        const gap = f.followHole === true ? f.holeGap || 0 : 0;
        if (f.followHole === true) grid.push(el('span', { className: 'span pc-muted', dataset: { holeFollowNote: '' } }, gap > 0 ? t('app.hole.follow_note', { d: String(+f.d.toFixed(4)), made: String(+(f.d + 2 * gap).toFixed(4)), gap: String(gap) }) : t('app.hole.follow_none')));
      }
      grid.push(check(t('app.hole.through_all'), f.through, (v) => set(t('app.hole.through_all'), (g) => { g.through = v; })));
      if (!f.through) grid.push(...field(sizedLabel(f, 'depth', t('app.props.depth_mm')), numInput(f.depth, (v) => set(t('app.undo.depth'), (g) => { g.depth = v; typeOver(g, 'depth'); }), { min: 0.000001, key: f.id + '.depth' })));
      if (f.kind === 'simple') {   // 0.14 MW.340: a taper, narrowing (+) or widening (−) with depth
        grid.push(...field(t('app.hole.taper'), numInput(f.taper || 0, (v) => set(t('app.hole.taper'), (g) => { if (v) g.taper = v; else delete g.taper; }), { min: -45, max: 45, key: f.id + '.taper' })));
        if (f.taper) grid.push(el('span', { className: 'span pc-muted', dataset: { holeTaperNote: '' } }, t('app.hole.taper_note')));
      }
      if (f.kind === 'cbore') {
        grid.push(...field(sizedLabel(f, 'cboreD', t('app.hole.cbore_d')), numInput(f.cboreD, (v) => set(t('app.undo.cbore_d'), (g) => { g.cboreD = v; typeOver(g, 'cboreD'); }), { min: 0.000001, key: f.id + '.cboreD' })));
        grid.push(...field(sizedLabel(f, 'cboreDepth', t('app.hole.cbore_depth')), numInput(f.cboreDepth, (v) => set(t('app.hole.cbore_depth'), (g) => { g.cboreDepth = v; typeOver(g, 'cboreDepth'); }), { min: 0.000001, key: f.id + '.cboreDepth' })));
      }
      if (f.kind === 'nut') nutRows(f, grid, { field, numInput, set });
      farRows(f, grid, r, ctx.regen, { field, selectInput, numInput, set });   // 0.14 MW.189
      grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
    } else if (f.type === 'lpattern' || f.type === 'cpattern') {
      grid.push(...seedsField(f));
      const ph = { field, selectInput, numInput, check, set, part: ctx.part, regen: ctx.regen, pick: ctx.pick, DUI: ctx.DUI };   // 0.14 MW.171
      if (f.type === 'lpattern') {
        grid.push(...field(t('app.pattern.direction'), dirSelect(f, 'dir')));
        extentRows(f, '', grid, ph);   // 0.14 MW.171: How far, and the spacing
      } else {
        grid.push(...field(t('app.props.axis'), dirSelect(f, 'axis')));
        grid.push(...field(t('app.props.angle_deg'), numInput(f.angle, (v) => set(t('app.undo.angle'), (g) => { g.angle = v; }), { min: 0.001, max: 360, key: f.id + '.angle' })));
        grid.push(el('span', { className: 'span pc-muted' }, f.angle === 360 ? t('app.pattern.full_circle') : t('app.pattern.spread')));
      }
      grid.push(...field(t('app.pattern.count'), numInput(f.count, (v) => set(t('app.pattern.count'), (g) => { const n = Math.max(1, Math.min(1000, Math.round(v))); if (g.type === 'lpattern') followCount(g, '', n); g.count = n; }), { min: 1, max: 1000, step: 1, key: f.id + '.count' })));
      grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
      if (f.type === 'lpattern') bothRows(f, '', grid, ph);   // 0.14 MW.171
      if (f.type === 'lpattern') {   // 0.13 ORS4.28: a second direction in the same pattern (1 = off)
        grid.push(...field(t('app.pattern.count2'), numInput(f.count2 ?? 1, (v) => set(t('app.undo.count2'), (g) => {
          const n = Math.max(1, Math.min(1000, Math.round(v)));
          if (n <= 1) { dropFields(ctx.part, g, ['count2', 'spacing2', ...SECOND_FIELDS]); delete g.dir2; } else { followCount(g, '2', n); g.count2 = n; g.dir2 ||= { kind: 'world', axis: 'y' }; g.spacing2 ??= g.spacing; }
        }), { min: 1, max: 1000, step: 1, key: f.id + '.count2' })));
        if (f.count2 > 1) {
          grid.push(...field(t('app.pattern.direction2'), dirSelect(f, 'dir2')));
          extentRows(f, '2', grid, ph);
          bothRows(f, '2', grid, ph);
          grid.push(el('span', { className: 'span pc-muted' }, t('app.pattern.grid_note', { n: places(f) })));
        }
      }
      patternSkip.rows(f, grid);   // 0.13 MW.5: skip single copies
    } else if (f.type === 'pointpattern') {   // 0.14 MW.540: copies at the points of a sketch
      grid.push(...seedsField(f));
      const sketches = ctx.part.features.slice(0, P.indexOf(ctx.part, f.id)).filter((g) => g.type === 'sketch');
      grid.push(...field(t('app.props.sketch_row'), selectInput(sketches.map((g) => [g.id, g.name]), f.sketch, (v) => set(t('pointpattern.undo.sketch'), (g) => { g.sketch = v; delete g.skip; }))));
      grid.push(check(t('pointpattern.centers'), f.centers === true, (v) => set(t('pointpattern.centers'), (g) => { if (v) g.centers = true; else delete g.centers; delete g.skip; })));
      const sf = sketches.find((g) => g.id === f.sketch);
      grid.push(el('span', { className: 'span pc-muted', dataset: { pointpatternCount: f.id } }, t('pointpattern.note', { n: sf ? patternPoints(sf.sketch, f.centers === true).length : 0 })));
      patternSkip.rows(f, grid);
    } else if (f.type === 'mirror') {
      grid.push(...seedsField(f, true));
      grid.push(...field(t('app.mirror.plane'), planeSelect(f)));
    } else if (f.type === 'fillet' || f.type === 'chamfer') {
      // 0.14 MW.136: a fillet is sized by its radius or by the width straight across the round
      const byWidth = f.type === 'fillet' && f.by === 'width';
      if (f.type === 'fillet') {
        grid.push(...field(t('app.fillet.size_by'), selectInput([['radius', t('app.fillet.by_radius')], ['width', t('app.fillet.by_width')]], byWidth ? 'width' : 'radius', (v) => set(t('app.fillet.size_by'), (g) => {
          if (v === 'width') { g.by = 'width'; g.w = +(g.r * Math.SQRT2).toFixed(3); delete g.r2; delete g.flip; }
          else { delete g.by; delete g.w; }
        }))));
      }
      const key = byWidth ? 'w' : f.type === 'fillet' ? 'r' : 'd';
      grid.push(...field(byWidth ? t('app.fillet.width_mm') : f.type === 'fillet' ? t('app.fillet.radius_mm') : t('app.chamfer.distance_mm'), numInput(f[key], (v) => set(byWidth ? t('app.fillet.by_width') : f.type === 'fillet' ? t('app.props.radius') : t('app.undo.distance'), (g) => { g[key] = v; }), { min: 0.000001, key: f.id + '.' + key })));
      if (byWidth) {
        grid.push(el('span', { className: 'span pc-muted' }, t('app.fillet.width_note')));
        for (const { k, r } of ctx.regen?.results.get(f.id)?.radii || []) grid.push(el('span', { className: 'k' }, t('app.fillet.edge_n', { n: k + 1 })), el('span', { className: 'v' }, t('app.fillet.radius_used', { r: V.fmt(r, 3) })));
      }
      grid.push(el('span', { className: 'k' }, t('app.fillet.edges')), el('span', { className: 'v' }, String(f.edges.length)));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(refList(f, 'edges'));
    } else if (f.type === 'shell') {
      grid.push(...field(t('app.shell.wall_mm'), numInput(f.t, (v) => set(t('app.undo.wall'), (g) => { g.t = v; }), { min: 0.000001, key: f.id + '.t' })));
      grid.push(check(t('app.shell.outward'), f.outward, (v) => set(t('app.undo.shell_direction'), (g) => { g.outward = v; })));
      grid.push(...followRows(f, { check, set, part: () => ctx.part }));   // ORS4.29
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
      const later = SHAPE_KINDS_17.includes(f.kind);   // 0.14 MW.166
      if (f.kind === 'pyramid') grid.push(...field(t('shape.ui.base'), selectInput([['polygon', t('shape.ui.base_polygon')], ['rect', t('shape.ui.base_rect')]], f.base, (v) => set(t('shape.undo.kind'), (g) => { g.base = v; }))));
      // a new kind's size that would not make the shape is refused in words and the part keeps the size it had
      const size = (k) => (v) => {
        const why = later ? shapeProblem({ ...f, [k]: v }) : null;
        if (why) { ctx.renderAll(); status(t(why)); return; }
        set(t('shape.undo.kind'), (g) => { g[k] = v; });
      };
      for (const k of shapeFields(f)) {
        grid.push(...field(t('shape.field.' + shapeFieldKey(f.kind, k)), numInput(f[k], size(k), { min: shapeZeroOk(f.kind, k) ? 0 : 0.000001, key: f.id + '.' + k })));
      }
      if (f.kind === 'box') grid.push(check(t('shape.ui.centred'), f.centred !== false, (v) => set(t('shape.undo.centred'), (g) => { g.centred = v; })));
      // 0.14 MW.458: a frame, rounded uprights, a slice by angle, a hollow torus. Each is one undo step; a size that cannot work is refused in words and kept as it was.
      const opt = (k, key, lo, hi, dflt) => grid.push(...field(t('shape.field.' + key), numInput(f[k] ?? dflt, (v) => {
        const why = shapeProblem({ ...f, [k]: v });
        if (why) { ctx.renderAll(); status(t(why)); return; }
        set(t('shape.undo.kind'), (g) => { g[k] = v; });
      }, { min: lo, max: hi, key: f.id + '.' + k })));
      if (f.kind === 'box') {
        grid.push(check(t('shape.ui.frame'), f.frame === true, (v) => set(t('shape.undo.kind'), (g) => { g.frame = v; if (v && !(g.bar > 0)) g.bar = +(Math.min(g.length, g.width, g.height) / 10).toPrecision(3); })));
        if (f.frame === true) {
          opt('bar', 'bar', 0.000001, 10000000, 1);   // i18n-ignore: key suffix for t('shape.ui.' + key), not a label (scanner misread)
          for (const [k, key] of [['openX', 'open_x'], ['openY', 'open_y'], ['openZ', 'open_z']]) grid.push(check(t('shape.ui.' + key), f[k] !== false, (v) => set(t('shape.undo.kind'), (g) => { g[k] = v; })));
        }
        opt('radius', 'corner_radius', 0, 10000000, 0);   // i18n-ignore: key suffix for t('shape.ui.' + key), not a label (scanner misread)
      }
      if (['cylinder', 'cone', 'tube', 'torus'].includes(f.kind)) { opt('sweep', 'sweep', 0.000001, 360, shapeSweep(f)); opt('start', 'start', -3600, 3600, 0); }   // i18n-ignore: key suffix for t('shape.ui.' + key), not a label (scanner misread)
      if (f.kind === 'torus') { opt('wall', 'wall', 0, 10000000, 0); opt('tubeSweep', 'tube_sweep', 0.000001, 360, shapeTubeSweep(f)); opt('tubeStart', 'tube_start', -3600, 3600, 0); }   // i18n-ignore: key suffix for t('shape.ui.' + key), not a label (scanner misread)
      if (f.kind !== 'sphere' && f.kind !== 'torus' && f.kind !== 'ellipsoid') grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note', dataset: { shapeVolume: String(shapeVolume(f)) } }, t('shape.ui.volume', { e: (+shapeVolume(f).toPrecision(12)).toLocaleString('en-US', { maximumFractionDigits: 6 }) })));
      out.push(el('p', { className: 'pc-note' }, t(later ? 'shape.ui.note_more' : 'shape.ui.note')));
      if (later || usesShape41({ features: [f] })) out.push(el('p', { className: 'pc-note' }, t('shape.ui.mesh_note')));
      if (f.op === 'new') out.push(el('p', { className: 'pc-note' }, t('shape.ui.new_body_note')));
    } else if (f.type === 'lipgroove') {   // 0.14 MW.148
      const groove = f.mode === 'groove';
      const num = (v) => String(+Number(v).toFixed(2));
      const row = (k, labelKey, opts) => grid.push(...field(t(labelKey), numInput(f[k], (v) => set(t('lipgroove.undo.size'), (g) => { g[k] = v; }), { ...opts, key: f.id + '.' + k })));
      const pick = (name, node) => { node.dataset[name] = '1'; return node; };
      grid.push(el('span', { className: 'k' }, t('lipgroove.ui.rim')), el('span', { className: 'v', dataset: { lipRim: f.faces[0]?.name || '' } }, faceWords(f.faces[0]?.name || '')));
      grid.push(...field(t('lipgroove.ui.mode'), pick('lipMode', selectInput(LIP_MODES.map((k) => [k, t('lipgroove.ui.mode.' + k)]), f.mode, (v) => set(t('lipgroove.undo.mode'), (g) => { g.mode = v; })))));
      grid.push(...field(t('lipgroove.ui.side'), pick('lipSide', selectInput(LIP_SIDES.map((k) => [k, t('lipgroove.ui.side.' + k)]), f.side, (v) => set(t('lipgroove.undo.side'), (g) => { g.side = v; })))));
      row('width', 'lipgroove.field.width', { min: 0.000001 });
      row('height', groove ? 'lipgroove.ui.depth' : 'lipgroove.ui.height', { min: 0.000001 });
      grid.push(...field(t('lipgroove.ui.fit'), pick('lipFit', selectInput([...Object.keys(LIP_FITS), 'custom'].map((k) => [k, t('boxlid.ui.fit.' + k)]), lipFitOf(f.gap), (v) => { if (v !== 'custom') set(t('lipgroove.undo.fit'), (g) => { g.gap = LIP_FITS[v]; }); }))));
      row('gap', 'lipgroove.field.gap', { min: 0 });
      row('taper', 'lipgroove.field.taper', { min: 0, max: MAX_TAPER });
      grid.push(...followRows(f, { check, set, part: () => ctx.part }));   // ORS4.29
      if (!groove) row('chamfer', 'lipgroove.field.chamfer', { min: 0 });
      out.push(...gridOut('feature'));
      grid.length = 0;
      const li = ctx.regen?.results?.get(f.id)?.info;
      if (r.status === 'ok' && li && Number.isFinite(li.wall)) {
        const left = wallBeside(f, li);
        const words = [t('lipgroove.ui.wall', { wall: num(li.wall) })];
        if (left.inside !== null && left.outside !== null) words.push(t('lipgroove.ui.left_both', { inside: num(left.inside), outside: num(left.outside) }));
        else if (left.outside !== null) words.push(t('lipgroove.ui.left_outside', { left: num(left.outside) }));
        else words.push(t('lipgroove.ui.left_inside', { left: num(left.inside) }));
        if (groove) {
          words.push(t('lipgroove.ui.cut', { width: num(li.width), depth: num(li.depth) }));
          if (f.side !== 'middle') words.push(t('lipgroove.ui.step', { width: num(f.width + f.gap), gap: num(f.gap) }));
        }
        out.push(el('p', { className: 'pc-note', dataset: { lipWall: String(li.wall), lipInside: String(left.inside), lipOutside: String(left.outside), lipWidth: String(li.width), lipDepth: String(li.depth) } }, words.join(' ')));
      }
      out.push(el('p', { className: 'pc-note' }, t(groove ? 'lipgroove.ui.note_groove' : 'lipgroove.ui.note_lip')));
      const copy = ctx.btn(t('lipgroove.ui.copy'), () => { storeSizes(copySizes(f)); status(t('lipgroove.status.copied', { name: f.name })); ctx.renderAll(); });
      copy.dataset.lipCopy = '1';
      const paste = ctx.btn(t('lipgroove.ui.paste'), () => {
        const clip = storedSizes();
        if (!clip) { status(t('lipgroove.status.nothing')); return; }
        set(t('lipgroove.undo.paste'), (g) => { for (const k of SIZE_KEYS) g[k] = clip.sizes[k]; });
        status(t('lipgroove.status.pasted', { from: clip.from, name: f.name }));
      });
      paste.dataset.lipPaste = '1';
      out.push(el('div', { className: 'pc-actions' }, copy, paste));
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
      grid.push(...field(t('boxlid.ui.style'), selectInput(BOXLID_STYLES.map((k) => [k, t('boxlid.ui.style.' + k)]), f.style, (v) => set(t('boxlid.undo.style'), (g) => {
        g.style = v;
        for (const k of ['pitch', 'threadDepth', 'turns', 'ring', 'ringWall', 'grip', 'flats']) delete g[k];   // 0.14 MW.462: the screw fields only live with the screw style
        if (v === 'screw') { g.posts = 0; g.mounts = []; }   // a screw-in lid takes no posts or mounts (the note under the properties says so)
      }))));
      grid.push(...field(t('boxlid.field.thick'), numInput(f.thick, (v) => set(t('boxlid.undo.size'), (g) => { g.thick = v; }), { min: 0.000001, key: f.id + '.thick' })));
      if (f.style !== 'flat' && f.style !== 'screw') grid.push(...field(t('boxlid.field.depth'), numInput(f.depth, (v) => set(t('boxlid.undo.size'), (g) => { g.depth = v; }), { min: 0.000001, key: f.id + '.depth' })));
      if (f.style === 'screw') {   // 0.14 MW.462: the screw-in lid's thread, open ring and grip
        let sf = null; try { sf = sizesMode ? boxlidFacts(f).screw : null; } catch { sf = null; }   // the numbers in use (the automatic pitch and depth show here)
        const sw = screwOf(f), put = (k) => (v) => set(t('boxlid.undo.screw'), (g) => { g[k] = v; });
        grid.push(...field(t('boxlid.field.pitch'), numInput(f.pitch ?? sf?.pitch ?? 3, put('pitch'), { min: 0.000001, key: f.id + '.pitch' })));
        grid.push(...field(t('boxlid.field.thread_depth'), numInput(f.threadDepth ?? sf?.depth ?? 0.9, put('threadDepth'), { min: 0.000001, key: f.id + '.threadDepth' })));
        grid.push(...field(t('boxlid.ui.turns'), numInput(sw.turns, put('turns'), { min: 0.5, key: null })));
        grid.push(check(t('boxlid.ui.ring'), !!f.ring, put('ring')));
        if (f.ring) grid.push(...field(t('boxlid.field.ring_wall'), numInput(sw.ringWall, put('ringWall'), { min: 0.000001, key: f.id + '.ringWall' })));
        grid.push(...field(t('boxlid.ui.grip'), selectInput(BOXLID_GRIPS.map((k) => [k, t('boxlid.ui.grip.' + k)]), sw.grip, put('grip'))));
        if (sw.grip === 'flats') grid.push(...field(t('boxlid.ui.flats'), numInput(sw.flats, (v) => set(t('boxlid.undo.screw'), (g) => { g.flats = Math.max(3, Math.min(24, Math.round(v))); }), { min: 3, max: 24, key: null })));
      }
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
      if (f.style === 'screw') {   // the thread's form and numbers, and what the style switches off
        let FS = null; try { FS = sizesMode ? boxlidFacts(f).screw : null; } catch { FS = null; }
        const R = (v) => String(+Number(v).toFixed(4));
        if (FS) out.push(el('p', { className: 'pc-note', dataset: { boxlidScrew: FS.form, boxlidWhere: FS.where } }, t('boxlid.ui.screw_facts', { pitch: R(FS.pitch), depth: R(FS.depth), minor: R(FS.minor), major: R(FS.major), where: t('boxlid.ui.screw_where.' + FS.where) })));
        out.push(el('p', { className: 'pc-note' }, t('boxlid.ui.screw_note')));
      }
      if (sizesMode && f.style !== 'screw' && (f.posts > 0 || (f.mounts || []).length)) {
        let F2 = null; try { F2 = boxlidFacts(f); } catch { F2 = null; }
        if (F2) out.push(el('p', { className: 'pc-note', dataset: { boxlidPosts: String(F2.posts), boxlidScrew: String(F2.screwUpTo) } }, t('boxlid.ui.post_facts', { n: F2.posts, m: F2.mounts, len: String(+Number(F2.screwUpTo).toFixed(4)) })));
      }
      if (!sizesMode) out.push(el('p', { className: 'pc-note' }, t('boxlid.ui.posts_opening')));
      out.push(el('p', { className: 'pc-note' }, t('boxlid.ui.note')));
    } else if (f.type === 'kerfbend') {   // 0.14 MW.184: kerf bend
      const ki = ctx.regen?.results?.get(f.id)?.info?.bend ? ctx.regen.results.get(f.id).info : null;
      const sawKind = f.kind === 'saw';
      const R2 = (v) => String(+Number(v).toFixed(2));
      const num = (name, key, min, extra = {}) => {
        const i = numInput(extra.value ?? f[name], (v) => set(t('kerfbend.undo.size'), (g) => { g[name] = v; }), { min, key: extra.key === undefined ? f.id + '.' + name : extra.key, ...(extra.kind ? { kind: extra.kind } : {}) });
        i.dataset.kerf = name;
        grid.push(...field(t('kerfbend.field.' + key), i));
      };
      const kindSel = selectInput(KERF_KINDS.map((k) => [k, t('kerfbend.ui.kind.' + k)]), f.kind, (v) => set(t('kerfbend.undo.kind'), (g) => { g.kind = v; }));
      kindSel.dataset.kerf = 'kind';
      grid.push(...field(t('kerfbend.ui.kind'), kindSel));
      const picked = ctx.pick?.kind === 'edge' && ctx.pick.ref?.faces && !ctx.pick.ref.faces.some((n) => P.nameFeatures(n).includes(f.id)) ? ctx.pick.ref : null;
      const dirOpts = [['long', t('kerfbend.ui.along.long')], ['cross', t('kerfbend.ui.along.cross')], ...(f.edge ? [['edge', t('kerfbend.ui.along.edge')]] : []), ...(picked ? [['pick', t('kerfbend.ui.along.pick')]] : [])];
      const dirSel = selectInput(dirOpts, f.edge ? 'edge' : f.across ? 'cross' : 'long', (v) => { if (v !== 'edge') set(t('kerfbend.undo.place'), (g) => { g.edge = v === 'pick' ? { faces: [...picked.faces], ...(picked.at ? { at: [...picked.at] } : {}) } : null; g.across = v === 'cross'; }); });
      dirSel.dataset.kerf = 'along';
      grid.push(...field(t('kerfbend.ui.along'), dirSel));
      num('start', 'start', 0, { value: f.start ?? (ki ? +ki.start.toFixed(4) : 0), key: f.start === null ? null : f.id + '.start' });
      const flip = check(t('kerfbend.ui.flip'), f.flip, (v) => set(t('kerfbend.undo.place'), (g) => { g.flip = v; }));
      flip.dataset.kerf = 'flip';
      grid.push(flip);
      if (sawKind) {
        const bySel = selectInput(KERF_SIZE_BY.map((k) => [k, t('kerfbend.ui.size_by.' + k)]), f.sizeBy, (v) => set(t('kerfbend.undo.size'), (g) => {
          if (v === 'length' && ki) g.length = +ki.length.toFixed(4);
          if (v === 'radius' && ki && ki.radius > 0) g.radius = +ki.radius.toFixed(4);
          g.sizeBy = v;
        }));
        bySel.dataset.kerf = 'sizeBy';
        grid.push(...field(t('kerfbend.ui.size_by'), bySel));
        if (f.sizeBy === 'radius') num('radius', 'radius', 0.000001); else num('length', 'length', 0.000001);
        num('bendAngle', 'bend_angle', 0.000001, { kind: 'angle' });
        num('kerf', 'kerf', 0.000001);
        num('skin', 'skin', 0.000001);
      } else {
        num('length', 'length', 0.000001);
        num('slotLength', 'slot_length', 0.000001);
        num('gap', 'gap', 0.000001);
        num('rowSpacing', 'row_spacing', 0.000001);
        num('slotKerf', 'kerf', 0.000001);
        num('bendAngle', 'bend_angle_picture', 0.000001, { kind: 'angle' });
      }
      out.push(...gridOut('feature'));
      grid.length = 0;
      if (f.start !== null) out.push(el('div', { className: 'pc-actions' }, ctx.btn(t('kerfbend.ui.center'), () => set(t('kerfbend.undo.place'), (g) => { g.start = null; }), 'pc-btn btn-line btn-xs-cc', { 'data-kerf': 'center' })));
      else out.push(el('p', { className: 'pc-note' }, t('kerfbend.ui.centered')));
      if (ki) {
        const facts = ki.kind === 'saw'
          ? t('kerfbend.ui.facts_saw', { n: ki.cuts, spacing: R2(ki.spacing), per: R2(ki.perCut), depth: R2(ki.depth), len: R2(ki.length), start: R2(ki.start), radius: R2(ki.radius), min: ki.minRadius > 0 ? t('kerfbend.ui.mm', { v: R2(ki.minRadius) }) : t('kerfbend.ui.any_radius') })
          : t('kerfbend.ui.facts_slots', { rows: ki.rows, n: ki.slots, open: R2(ki.open), len: R2(ki.length), start: R2(ki.start) });
        out.push(el('p', { className: 'pc-note', dataset: ki.kind === 'saw'
          ? { kerfFacts: 'saw', cuts: String(ki.cuts), spacing: String(ki.spacing), perCut: String(ki.perCut), minRadius: String(ki.minRadius), length: String(ki.length) }
          : { kerfFacts: 'slots', rows: String(ki.rows), slots: String(ki.slots), open: String(ki.open) } }, facts));
        const shown = () => bentShown() === f.id;
        const bentBtn = ctx.btn(t(shown() ? 'kerfbend.ui.show_flat' : 'kerfbend.ui.show_bent'), () => {
          if (shown()) { hideBent(); status(t('kerfbend.status.flat')); }
          else { showBent(ctx.view, ctx.regen.mesh, f.id, ki.bend); status(t('kerfbend.status.bent'), true); }
          bentBtn.textContent = t(shown() ? 'kerfbend.ui.show_flat' : 'kerfbend.ui.show_bent');
        }, 'pc-btn btn-plot btn-xs-cc is-primary', { 'data-kerf': 'bent' });
        out.push(el('div', { className: 'pc-actions' }, bentBtn));
      }
      out.push(el('p', { className: 'pc-note' }, t(sawKind ? 'kerfbend.ui.note_saw' : 'kerfbend.ui.note_slots')));
    } else if (f.type === 'cellgrid') {   // 0.13 MW.27: cell grid
      const sketches = ctx.part.features.slice(0, P.indexOf(ctx.part, f.id)).filter((g) => g.type === 'sketch');
      const srcOpts = [...sketches.map((g) => [g.id, g.name]), ...(f.faces.length ? [['face', t('cellgrid.ui.source.face', { name: f.faces[0].name })]] : [])];
      grid.push(...field(t('cellgrid.ui.source'), selectInput(srcOpts, f.sketch || (f.faces.length ? 'face' : ''), (v) => { if (v !== 'face') set(t('cellgrid.undo.source'), (g) => { g.sketch = v; g.faces = []; }); })));
      const shapeSel = selectInput(CELL_SHAPES.map((k) => [k, t('cellgrid.ui.shape.' + k)]), f.shape, (v) => set(t('cellgrid.undo.shape'), (g) => { g.shape = v; }));
      if (f.layout === 'voronoi') { shapeSel.disabled = true; shapeSel.title = t('cellgrid.ui.shape_ignored'); }   // 0.14 MW.293: Voronoi cells have no chosen shape
      grid.push(...field(t('cellgrid.ui.shape'), shapeSel));
      grid.push(...field(t('cellgrid.field.size'), numInput(f.size, (v) => set(t('cellgrid.undo.size'), (g) => { g.size = v; }), { min: 0.000001, key: f.id + '.size' })));
      if (f.shape === 'slot') grid.push(...field(t('cellgrid.field.slot_length'), numInput(f.slotLength, (v) => set(t('cellgrid.undo.size'), (g) => { g.slotLength = v; }), { min: 0.000001, key: f.id + '.slotLength' })));
      if (f.sheet || f.pitch !== undefined) {   // 0.14 MW.144: the spacing as a wall between holes, or as a pitch (centre to centre)
        const round = (v) => +Number(v).toPrecision(12);
        const by = selectInput(['wall', 'pitch'].map((k) => [k, t('cellgrid.ui.size_by.' + k)]), f.pitch === undefined ? 'wall' : 'pitch', (v) => set(t('cellgrid.undo.size'), (g) => {
          if (v === 'pitch') g.pitch = round(g.size + g.wall);
          else { const w = round(g.pitch - g.size); if (w > 0) g.wall = w; delete g.pitch; }
        }));
        by.dataset.cellgridSizeBy = '1';
        grid.push(...field(t('cellgrid.ui.size_by'), by));
      }
      if (f.pitch === undefined) grid.push(...field(t('cellgrid.field.wall'), numInput(f.wall, (v) => set(t('cellgrid.undo.size'), (g) => { g.wall = v; }), { min: 0.000001, key: f.id + '.wall' })));
      else {
        grid.push(...field(t('cellgrid.field.pitch'), numInput(f.pitch, (v) => set(t('cellgrid.undo.size'), (g) => { g.pitch = v; }), { min: 0.000001, key: f.id + '.pitch' })));
        grid.push(el('span', { className: 'k' }, t('cellgrid.field.wall')), el('span', { className: 'v', dataset: { cellgridWallFrom: '1' } }, String(+(f.pitch - f.size).toFixed(4))));
      }
      grid.push(...field(t('cellgrid.field.margin'), numInput(f.margin, (v) => set(t('cellgrid.undo.size'), (g) => { g.margin = v; }), { min: 0, key: f.id + '.margin' })));
      grid.push(...field(t('cellgrid.ui.layout'), selectInput(CELL_LAYOUTS.filter((k) => !(f.shape === 'hexagon' && k === 'straight') && !(f.shape === 'slot' && k === 'random')).map((k) => [k, t('cellgrid.ui.layout.' + k)]), f.layout, (v) => set(t('cellgrid.undo.layout'), (g) => { g.layout = v; }))));
      if (f.layout === 'random' || f.layout === 'voronoi') {   // 0.14 MW.293: the seed, a new one on a button
        grid.push(...field(t('cellgrid.ui.seed'), numInput(f.seed ?? 1, (v) => set(t('cellgrid.undo.layout'), (g) => { g.seed = Math.max(0, Math.round(v)); }), { min: 0, key: null })));
        const nb = el('button', { type: 'button', className: 'btn btn-sm btn-outline-secondary', dataset: { cellgridNewSeed: '1' } }, t('cellgrid.ui.newseed'));
        nb.addEventListener('click', () => set(t('cellgrid.undo.layout'), (g) => { g.seed = ((g.seed ?? 1) * 1103515245 + 12345 + 1) % 2147483647; }));
        grid.push(el('span', { className: 'k' }, ''), nb);
      }
      if (f.layout === 'voronoi') grid.push(...field(t('cellgrid.field.round'), numInput(f.round ?? 0, (v) => set(t('cellgrid.undo.size'), (g) => { g.round = v; }), { min: 0, key: f.id + '.round' })));
      if (f.shape === 'teardrop' && f.layout !== 'voronoi') grid.push(...field(t('cellgrid.ui.tip'), numInput(f.tip ?? 90, (v) => set(t('cellgrid.undo.shape'), (g) => { g.tip = v; }), { min: 60, max: 120, key: null })));
      if ((f.shape === 'teardrop' && f.layout !== 'voronoi') || f.pointed) {
        const pk = (f.point ?? 90) === 90 ? 'up' : (f.point ?? 90) === 270 ? 'down' : 'angle';
        grid.push(...field(t('cellgrid.ui.point'), selectInput(['up', 'down', 'angle'].map((k) => [k, t('cellgrid.ui.point.' + k)]), pk, (v) => set(t('cellgrid.undo.shape'), (g) => { g.point = v === 'up' ? 90 : v === 'down' ? 270 : 45; }))));
        if (pk === 'angle') grid.push(...field(t('cellgrid.ui.point_angle'), numInput(f.point, (v) => set(t('cellgrid.undo.shape'), (g) => { g.point = v; }), { min: -3600, max: 3600, key: null })));
      }
      if (f.layout === 'random' || f.layout === 'voronoi') {
        const pc = el('input', { type: 'checkbox', checked: !!f.pointed, dataset: { cellgridPointed: '1' } });
        pc.addEventListener('change', () => set(t('cellgrid.undo.shape'), (g) => { g.pointed = pc.checked; }));
        grid.push(el('span', { className: 'k' }, t('cellgrid.ui.pointed')), pc);
        if (f.pointed) grid.push(...field(t('cellgrid.ui.overhang'), numInput(f.overhang ?? 45, (v) => set(t('cellgrid.undo.shape'), (g) => { g.overhang = v; }), { min: 10, max: 85, key: null })));
      }
      if (ctx.regen?.results?.get(f.id)?.info?.source === 'wall') {   // 0.14 MW.293: a band round a wall
        grid.push(...field(t('cellgrid.ui.band_from_angle'), numInput(f.fromAngle ?? 0, (v) => set(t('cellgrid.undo.place'), (g) => { g.fromAngle = v; }), { min: -3600, max: 3600, key: null })));
        grid.push(...field(t('cellgrid.ui.band_to_angle'), numInput(f.toAngle ?? 360, (v) => set(t('cellgrid.undo.place'), (g) => { g.toAngle = v; }), { min: -3600, max: 3600, key: null })));
        grid.push(...field(t('cellgrid.ui.band_from_h'), numInput(f.fromH ?? 0, (v) => set(t('cellgrid.undo.place'), (g) => { g.fromH = v; }), { min: 0, key: null })));
        grid.push(...field(t('cellgrid.ui.band_to_h'), numInput(f.toH ?? 0, (v) => set(t('cellgrid.undo.place'), (g) => { g.toH = v; }), { min: 0, key: null })));
      }
      grid.push(...field(t('cellgrid.field.angle'), numInput(f.angle, (v) => set(t('cellgrid.undo.place'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
      grid.push(...field(t('cellgrid.ui.at_u'), numInput(f.at[0], (v) => set(t('cellgrid.undo.place'), (g) => { g.at = [v, g.at[1]]; }), { key: null })));
      grid.push(...field(t('cellgrid.ui.at_v'), numInput(f.at[1], (v) => set(t('cellgrid.undo.place'), (g) => { g.at = [g.at[0], v]; }), { key: null })));
      grid.push(...field(t('cellgrid.ui.edge'), selectInput(CELL_EDGES.map((k) => [k, t('cellgrid.ui.edge.' + k)]), f.edge, (v) => set(t('cellgrid.undo.edge'), (g) => { g.edge = v; }))));
      if (!f.sheet) grid.push(...field(t('cellgrid.ui.end'), selectInput(CELL_ENDS.map((k) => [k, t('cellgrid.ui.end.' + k)]), f.end, (v) => set(t('cellgrid.undo.end'), (g) => { g.end = v; }))));
      if (f.end === 'depth') grid.push(...field(t('cellgrid.field.depth'), numInput(f.depth, (v) => set(t('cellgrid.undo.size'), (g) => { g.depth = v; }), { min: 0.000001, key: f.id + '.depth' })));
      if (!f.sheet) grid.push(...field(t('cellgrid.ui.side'), selectInput(CELL_SIDES.map((k) => [k, t('cellgrid.ui.side.' + k)]), f.side, (v) => set(t('cellgrid.undo.side'), (g) => { g.side = v; }))));
      out.push(...gridOut('feature'));
      grid.length = 0;
      const ci = ctx.regen?.results?.get(f.id)?.info;
      if (ci && Number.isFinite(ci.cells)) {
        out.push(el('p', { className: 'pc-note', dataset: { cellgridCells: String(ci.cells), cellgridOpen: String(ci.open), cellgridWall: String(ci.wall) } }, t('cellgrid.ui.facts', { n: ci.cells, open: String(+Number(ci.open).toFixed(2)), wall: String(+Number(ci.wall).toFixed(4)) })));
        if (ci.named === false) out.push(el('p', { className: 'pc-note' }, t(ci.source === 'wall' ? 'cellgrid.ui.unnamed_wall' : 'cellgrid.ui.unnamed')));
      }
      if (f.pointed && (f.layout === 'random' || f.layout === 'voronoi')) out.push(el('p', { className: 'pc-note' }, t('cellgrid.ui.pointed_note')));
      out.push(el('p', { className: 'pc-note' }, t(f.sheet ? 'cellgrid.ui.sheet_note' : 'cellgrid.ui.note')));
    } else if (f.type === 'gear') {   // 0.13 MW.18
      const fmtn = (v) => String(+Number(v).toFixed(4));
      grid.push(...field(t('gear.ui.kind'), selectInput(GEAR_KINDS.map((k) => [k, t('gear.ui.kind.' + k)]), f.kind, (v) => set(t('gear.undo.kind'), (g) => {
        g.kind = v; if (v === 'ring' && g.teeth < 20) g.teeth = 60; if (v === 'ring' || v === 'rack') g.bore = 0;
        if (NEW_KINDS.includes(v)) {   // 0.14 MW.356: the new kinds start from their own numbers where the old ones do not fit
          const dd = GEAR_DEFAULTS.gear(v);
          for (const k of ['shaft', 'starts', 'wormDia', 'throat']) if (dd[k] !== undefined && g[k] === undefined) g[k] = dd[k];
          if (v === 'crown' && !(g.teeth >= 12)) g.teeth = dd.teeth;
          if (v === 'wheel' && !(g.teeth >= 6)) g.teeth = dd.teeth;
          if (v !== 'wheel' && !(g.mate >= 6)) g.mate = dd.mate;
          if (v === 'crown' && g.base === undefined) g.base = dd.base;
          g.form = undefined; delete g.form;
        }
        if (!PAIR_KINDS.includes(v)) delete g.pair;
      }))));
      grid.push(...field(t('app.props.operation'), selectInput([['add', t('app.op.add')], ['cut', t('app.op.cut')], ['intersect', t('app.op.intersect')], ['new', t('app.op.new')]], f.op, (v) => set(t('app.undo.operation'), (g) => { g.op = v; }))));
      grid.push(...field(t('shape.ui.plane'), shapePlaneSelect(f)));
      grid.push(...field(t('gear.ui.at_u'), numInput(f.at[0], (v) => set(t('gear.undo.at'), (g) => { g.at = [v, g.at[1]]; }), { key: null })));
      grid.push(...field(t('gear.ui.at_v'), numInput(f.at[1], (v) => set(t('gear.undo.at'), (g) => { g.at = [g.at[0], v]; }), { key: null })));
      grid.push(...field(t('gear.field.angle'), numInput(f.angle, (v) => set(t('gear.undo.at'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
      for (const k of gearFieldsShown(f)) {
        if (k === 'form') grid.push(...field(t('gear.ui.form'), selectInput([['involute', t('gear.ui.form.involute')], ['cycloidal', t('gear.ui.form.cycloidal')]], f.form || 'involute', (v) => set(t('gear.undo.form'), (g) => { if (v === 'cycloidal') g.form = v; else { delete g.form; delete g.roll; } }))));
        else if (k === 'hand') grid.push(...field(t('gear.ui.hand'), selectInput([['right', t('gear.ui.hand.right')], ['left', t('gear.ui.hand.left')]], f.hand, (v) => set(t('gear.undo.hand'), (g) => { g.hand = v; }))));
        else if (k === 'boreShape') {   // 0.14 MW.461: the usual shafts fill the bore, its shape and flat
          grid.push(...field(t('gear.ui.usual'), selectInput([['', t('gear.ui.usual.pick')], ...USUAL_SHAFTS.map(([sh, d, fl], i) => [String(i), t(sh === 'round' ? 'gear.ui.usual.round' : 'gear.ui.usual.d', { d: String(d), f: String(fl) })])], '', (v) => {
            const u = USUAL_SHAFTS[Number(v)]; if (!u) return;
            set(t('gear.undo.bore'), (g) => { g.bore = u[1]; g.boreShape = u[0]; if (u[0] !== 'round') g.flat = u[2]; });
          })));
          grid.push(...field(t('gear.field.bore_shape'), selectInput(BORE_SHAPES.map((x) => [x, t('gear.ui.bore.' + x)]), f.boreShape || 'round', (v) => set(t('gear.undo.bore'), (g) => { g.boreShape = v; if (v === 'dd' && g.flat >= g.bore) g.flat = Math.max(1e-6, +(g.bore * 0.8).toFixed(4)); }))));
        }
        else grid.push(...field(t('gear.field.' + ({ boreClear: 'bore_clear', wormDia: 'worm_dia' }[k] || k)), numInput(f[k] ?? GEAR_DEFAULTS.gear(f.kind)[k] ?? 0, (v) => set(t('gear.undo.size'), (g) => { g[k] = k === 'teeth' || k === 'starts' ? Math.round(v) : v; }), { min: ['bore', 'backlash', 'crest', 'rootflat', 'clearance', 'boreClear', 'roll', 'throat'].includes(k) ? 0 : 0.000001, key: f.id + '.' + k })));
      }
      if (f.kind === 'face') grid.push(check(t('gear.ui.mating'), f.mating === true, (v) => set(t('gear.undo.mating'), (g) => { g.mating = v; })));
      if (f.kind !== 'rack' && f.kind !== 'face' && f.kind !== 'wheel') grid.push(...field(t(['bevel', 'crown', 'worm'].includes(f.kind) ? 'gear.ui.mate_' + f.kind : 'gear.ui.mate'), numInput(f.mate || 0, (v) => set(t('gear.undo.mate'), (g) => { g.mate = Math.max(0, Math.round(v)); }), { min: 0, key: f.id + '.mate' })));
      if (PAIR_KINDS.includes(f.kind)) grid.push(check(t('gear.ui.pair'), f.pair === true, (v) => set(t('gear.undo.pair'), (g) => { if (v) g.pair = true; else delete g.pair; })));
      grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      if ((f.bore || 0) > 0 && f.boreShape && f.boreShape !== 'round') out.push(el('p', { className: 'pc-note', dataset: { gearBoreNote: '1' } }, t('gear.ui.usual.note')));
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
        } else if (NEW_KINDS.includes(f.kind)) {   // 0.14 MW.356: bevel, crown, worm, wheel
          const R = (v) => fmtn(v);
          let kr = null;
          try { kr = gearProblem(f) ? null : kindReadout(f); } catch { kr = null; }
          if (kr && f.kind === 'bevel') {
            out.push(el('p', { className: 'pc-note', dataset: { gearBevel: '1', gearDelta1: kr.delta.toFixed(2), gearDelta2: kr.delta2.toFixed(2), gearCone: kr.R.toFixed(2), gearOd: kr.od.toFixed(2) } },
              t('gear.ui.bevel_line', { d1: kr.delta.toFixed(2), d2: kr.delta2.toFixed(2), cone: kr.R.toFixed(2), od: kr.od.toFixed(2), pd: R(kr.pitch), ratio: R(kr.ratio) })));
            out.push(el('p', { className: 'pc-note', dataset: { gearFace: R(kr.F) } }, t(kr.clamped ? 'gear.ui.bevel_face_clamped' : 'gear.ui.bevel_face', { f: R(kr.F), max: R(kr.Fmax) })));
          } else if (kr && f.kind === 'crown') {
            out.push(el('p', { className: 'pc-note', dataset: { gearCrown: '1', gearRatio: kr.ratio === null ? '' : R(kr.ratio) } },
              t('gear.ui.crown_line', { pd: R(kr.pitch), inn: R(kr.inner), f: R(kr.F), h: R(kr.hOut) })));
            if (kr.ratio !== null) out.push(el('p', { className: 'pc-note' }, t('gear.ui.crown_pinion', { z: f.mate, ratio: R(kr.ratio), pd: R(kr.pinion), h: R(kr.axisAbove) })));
            if (kr.clamped) out.push(el('p', { className: 'pc-note' }, t('gear.ui.crown_clamped', { f: R(kr.F) })));
          } else if (kr) {
            out.push(el('p', { className: 'pc-note', dataset: { gearWorm: '1', gearLead: kr.lead.toFixed(3), gearLeadAngle: kr.gamma.toFixed(2) } },
              t('gear.ui.worm_line', { pd: R(kr.pitch), tip: R(kr.tip), root: R(kr.root), lead: kr.lead.toFixed(3), g: kr.gamma.toFixed(2) })));
            if (kr.ratio !== null) out.push(el('p', { className: 'pc-note', dataset: { gearCentre: kr.centre.toFixed(3), gearRatio: R(kr.ratio) } }, t('gear.ui.worm_wheel', { z: f.kind === 'wheel' ? f.teeth : f.mate, a: kr.centre.toFixed(3), ratio: R(kr.ratio) })));
            out.push(el('p', { className: 'pc-note', dataset: { gearSelfLock: kr.selfLock ? 'likely' : 'unlikely' } }, t(kr.selfLock ? 'gear.ui.worm_lock_yes' : 'gear.ui.worm_lock_no', { g: kr.gamma.toFixed(2) })));
          }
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
      if (f.pair && PAIR_KINDS.includes(f.kind) && !gearProblem(f)) {
        const pl = pairPlan(f);
        if (pl && pl.problem) out.push(el('p', { className: 'pc-note', dataset: { gearPairProblem: '1' } }, t(pl.problem[0], pl.problem[1] || {})));
        else if (pl) out.push(el('p', { className: 'pc-note', dataset: { gearPair: '1', gearPairCentre: pl.centre === null ? '' : fmtn(pl.centre) } }, t(pl.centre === null ? 'gear.ui.pair_note_bevel' : 'gear.ui.pair_note', { a: pl.centre === null ? '' : fmtn(pl.centre), ratio: fmtn(pl.ratio) })));
      }
      if (f.kind !== 'face') out.push(el('p', { className: 'pc-note' }, t(NEW_KINDS.includes(f.kind) ? 'gear.ui.note_' + f.kind : 'gear.ui.note')));
      if (f.op === 'new') out.push(el('p', { className: 'pc-note' }, t('gear.ui.new_body_note')));
    } else if (f.type === 'hardware') {   // 0.13 MW.30: standoff, snap clip, two-leaf hinge: only the chosen kind's fields
      const R = (v) => String(+Number(v).toFixed(4));
      const pick = (k, list, cur, undo) => grid.push(...field(t('hardware.ui.' + k), selectInput(list.map((x) => [x, t('hardware.ui.' + k + '.' + x)]), cur, (v) => set(t(undo), (g) => { g[k === 'hole' ? 'holeMode' : k] = v; }))));
      grid.push(...field(t('hardware.ui.kind'), selectInput(HARDWARE_KINDS.map((k) => [k, t('hardware.ui.kind.' + k)]), f.kind, (v) => set(t('hardware.undo.kind'), (g) => { g.kind = v; if (v === 'standoff') { const d = HARDWARE_DEFAULTS.hardware('standoff'); for (const k of ['ribs', 'ribT', 'ribH', 'ribL', 'ribAngle']) g[k] ??= d[k]; } if (v === 'magnetpocket') g.op = 'cut'; if (v === 'seatpad') { const keep = { op: g.op === 'new' ? 'add' : g.op, wallAt: g.wallAt, wallDir: g.wallDir, name: g.name, id: g.id, type: g.type }; Object.assign(g, HARDWARE_DEFAULTS.hardware('seatpad'), keep); } }))));
      grid.push(...field(t('app.props.operation'), selectInput(f.kind === 'magnetpocket' ? [['cut', t('app.op.cut')]] : f.kind === 'seatpad' ? [['add', t('app.op.add')], ['cut', t('app.op.cut')]] : [['add', t('app.op.add')], ['cut', t('app.op.cut')], ['new', t('hardware.ui.op.new')]], f.op, (v) => set(t('app.undo.operation'), (g) => { g.op = v; }))));
      if (f.kind !== 'seatpad') grid.push(...field(t('shape.ui.plane'), shapePlaneSelect(f)));
      if (f.kind !== 'seatpad') grid.push(...field(t('hardware.ui.at_u'), numInput(f.at[0], (v) => set(t('hardware.undo.at'), (g) => { g.at = [v, g.at[1]]; }), { key: null })));
      if (f.kind !== 'seatpad') grid.push(...field(t('hardware.ui.at_v'), numInput(f.at[1], (v) => set(t('hardware.undo.at'), (g) => { g.at = [g.at[0], v]; }), { key: null })));
      grid.push(...field(t('hardware.field.angle'), numInput(f.angle, (v) => set(t('hardware.undo.at'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
      if (f.kind === 'seatpad') {   // 0.14 MW.525
        pick('shape', SEAT_SHAPES, f.shape, 'hardware.undo.choice');
        pick('facing', SEAT_FACINGS, f.facing, 'hardware.undo.choice');
        if (f.facing === 'plane') grid.push(...field(t('hardware.ui.faceplane'), selectInput(SEAT_PLANES.map((x) => [x, t('model.plane.' + x)]), f.facePlane, (v) => set(t('hardware.undo.choice'), (g) => { g.facePlane = v; }))));
        if (f.facing === 'axis') grid.push(...field(t('hardware.ui.faceaxis'), selectInput(SEAT_AXES.map((x) => [x, t('hardware.ui.faceaxis.' + x)]), f.faceAxis, (v) => set(t('hardware.undo.choice'), (g) => { g.faceAxis = v; }))));
        if (f.op !== 'cut') pick('hole', ['none', 'typed'], f.holeMode, 'hardware.undo.choice');
      } else if (f.kind === 'standoff') {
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
      } else if (f.kind === 'bearing') {   // 0.14 MW.138
        pick('race', BEARING_RACES, f.race, 'hardware.undo.choice');
      } else if (f.kind === 'spline') {   // 0.14 MW.138
        pick('piece', SPLINE_PIECES, f.piece, 'hardware.undo.choice');
      } else if (f.kind === 'cableclip') {   // 0.14 MW.187
        grid.push(...field(t('hardware.ui.basestyle'), selectInput(CLIP_BASES.map((x) => [x, t('hardware.ui.basestyle.' + x)]), f.baseStyle, (v) => set(t('hardware.undo.choice'), (g) => { g.baseStyle = v; }))));
      } else if (f.kind === 'clamp') {   // 0.14 MW.459
        grid.push(...field(t('hardware.ui.screw'), selectInput(['M3', 'M4', 'M5', 'M6', 'M8'].map((k) => [k, k]), f.screw, (v) => set(t('hardware.undo.choice'), (g) => { g.screw = v; }))));
        grid.push(...field(t('hardware.ui.pieces'), selectInput(CLAMP_PIECES.map((x) => [String(x), t('hardware.ui.pieces.' + x)]), String(f.pieces), (v) => set(t('hardware.undo.choice'), (g) => { g.pieces = Number(v); }))));
        grid.push(check(t('hardware.ui.foot'), f.foot === true, (v) => set(t('hardware.undo.choice'), (g) => { g.foot = v; })));
        if (f.foot) grid.push(...field(t('hardware.ui.footscrew'), selectInput(['M3', 'M4', 'M5', 'M6', 'M8'].map((k) => [k, k]), f.footScrew, (v) => set(t('hardware.undo.choice'), (g) => { g.footScrew = v; }))));
      } else if (f.kind === 'handle') {
        grid.push(...field(t('hardware.ui.mount'), selectInput(HANDLE_MOUNTS.map((x) => [x, t('hardware.ui.mount.' + x)]), f.mount, (v) => set(t('hardware.undo.choice'), (g) => { g.mount = v; }))));
      } else if (f.kind === 'honeypanel') {
        grid.push(...field(t('hardware.ui.cellturn'), selectInput(CELL_TURNS.map((x) => [String(x), t('hardware.ui.cellturn.' + x)]), String(f.cellTurn), (v) => set(t('hardware.undo.choice'), (g) => { g.cellTurn = Number(v); }))));
      } else if (f.kind === 'magnetpocket' || f.kind === 'openbox') {
        // numbers only
      } else if (f.kind === 'hinge') {
        pick('mode', HARDWARE_MODES, f.mode, 'hardware.undo.choice');
        if (f.mode === 'living') grid.push(...field(t('hardware.ui.relief'), selectInput(HINGE_RELIEFS.map((x) => [x, t('hardware.ui.relief.' + x)]), f.relief, (v) => set(t('hardware.undo.choice'), (g) => { g.relief = v; }))));   // 0.14 MW.460
      } else {
        grid.push(check(t('hardware.ui.catch'), f.catch === true, (v) => set(t('hardware.undo.choice'), (g) => { g.catch = v; })));
      }
      for (const k of hardwareFields(f.kind)) {
        if (k === 'hole' && f.kind !== 'cableclip' && f.holeMode !== 'typed') continue;
        if (f.kind === 'cableclip' && !cableclipShows(f, k)) continue;   // 0.14 MW.187
        if (f.kind === 'handle' && k === 'notch' && f.mount !== 'recess') continue;   // 0.14 MW.459
        if (k === 'depth' && f.holeMode === 'none') continue;
        if (f.kind === 'seatpad' && !seatpadShows(f, k)) continue;   // 0.14 MW.525
        if (f.kind === 'knob' && !knobShows(f, k)) continue;
        if (f.kind === 'bracket' && !bracketShows(f, k)) continue;
        if (f.kind === 'hook' && !hookShows(f, k)) continue;
        if (f.kind === 'spline' && !splineShows(f, k)) continue;
        if (f.kind === 'hinge' && !hingeShows(f, k)) continue;   // 0.14 MW.460
        if ((k === 'clearance' || k === 'gap' || k === 'wall') && f.kind === 'clip' && !f.catch) continue;
        const cnt = k === 'knuckles' || k === 'holes' || k === 'flutes' || k === 'lobes' || k === 'holesA' || k === 'holesB' || k === 'rows' || k === 'balls' || k === 'teeth' || k === 'count';
        const lo = k === 'ribAngle' ? -3600 : (cnt && k !== 'holesA' && k !== 'holesB' && k !== 'balls') || ['size', 'height', 'length', 'width', 'thick', 'tip', 'hook', 'studH', 'flangeT', 'knuckle', 'pin', 'wall', 'lead', 'ret', 'fluteD', 'edgeS', 'skirtH', 'pointW', 'pointH', 'bore', 'flat', 'boreDepth', 'setH', 'setD', 'legA', 'legB', 'gussetT', 'slot', 'plateH', 'reach', 'bend', 'tipH', 'arm', 'od', 'root', 'toothH', 'hubOd', 'hubLen', 'cable', 'baseT', 'pipe', 'gripLen', 'bar', 'magnetD', 'magnetH', 'cell', 'cellWall', 'rim', 'mouth', 'sink'].includes(k) ? 0.000001 : 0;
        grid.push(...field(t('hardware.label.' + f.kind + '.' + k.toLowerCase()), numInput(f[k], (v) => set(t('hardware.undo.size'), (g) => { g[k] = cnt ? Math.round(v) : v; }), { min: lo, key: f.id + '.' + k })));
      }
      if (f.kind === 'hinge' && f.mode !== 'living' && f.holes > 0) grid.push(...field(t('hardware.ui.screw'), selectInput(SCREW_NAMES.map((k) => [k, k]), f.screw, (v) => set(t('hardware.undo.choice'), (g) => { g.screw = v; }))));
      if (f.kind !== 'seatpad') grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
      grid.push(...followRows(f, { check, set, part: () => ctx.part }));   // ORS4.29
      out.push(...gridOut('feature'));
      grid.length = 0;
      try {
        if (f.kind === 'standoff') {
          const S = standoffFacts(f);
          if (Number.isFinite(S.volume)) out.push(el('p', { className: 'pc-note', dataset: { hardwareVolume: String(S.volume), hardwareHole: String(S.hole) } }, t('hardware.ui.facts.standoff', { v: (+S.volume.toPrecision(8)).toLocaleString('en-US', { maximumFractionDigits: 4 }), hole: S.hole ? R(S.hole) : '-', h: R(S.height) })));
          if (S.ribsLeftOut) out.push(el('p', { className: 'pc-note', dataset: { hardwareRibsNote: '' } }, t('hardware.ui.facts.ribs_left_out')));   // ORS4.29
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
        } else if (f.kind === 'clamp') {   // 0.14 MW.459
          const Cl = clampFacts(f);
          if (Number.isFinite(Cl.len)) {
            out.push(el('p', { className: 'pc-note', dataset: { clampScrew: f.screw + 'x' + Cl.screwLen, clampNut: f.screw, clampLen: String(Cl.len), clampHole: String(Cl.hole), clampPocket: String(Cl.af) } },
              t('hardware.ui.facts.clamp', { screw: f.screw, len: Cl.screwLen, id: R(Cl.ringId), od: R(Cl.ringOd), hole: R(Cl.hole), af: R(Cl.af) })));
            out.push(el('p', { className: 'pc-note' }, t(f.pieces === 2 ? 'hardware.ui.clamp_note_two' : 'hardware.ui.clamp_note_one')));
          }
        } else if (f.kind === 'handle') {
          const Hn = handleFacts(f);
          out.push(el('p', { className: 'pc-note', dataset: { handleHeight: String(Hn.height), handleDepth: String(Hn.depth) } }, t('hardware.ui.facts.handle', { x: R(Hn.x), y: R(Hn.y), h: R(Hn.height), eye: R(Hn.eyeWall), c: R(f.clearance) })));
          if (f.mount === 'recess') out.push(el('p', { className: 'pc-note' }, t('hardware.ui.handle_recess', { d: R(Hn.depth) })));
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.handle_note')));
        } else if (f.kind === 'cableclip') {   // 0.14 MW.187
          const Cc = cableclipFacts(f);
          if (Number.isFinite(Cc.volume)) out.push(el('p', { className: 'pc-note', dataset: { cableclipMouth: String(Cc.mouth), cableclipVolume: String(Cc.volume) } }, t('hardware.ui.facts.cableclip', { m: R(Cc.mouth), d: R(f.cable), x: R(Cc.length), z: R(Cc.height) })));
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.cableclip_note')));
        } else if (f.kind === 'seatpad') {   // 0.14 MW.525
          const se = r.info?.seat;
          if (f.wallAt) out.push(el('p', { className: 'pc-note', dataset: { seatAt: f.wallAt.map(R).join(',') } }, t('hardware.ui.seat_at', { x: R(f.wallAt[0]), y: R(f.wallAt[1]), z: R(f.wallAt[2]) })));
          if (se) out.push(el('p', { className: 'pc-note', dataset: { seatLow: String(se.low), seatHigh: String(se.high), seatTop: se.top === null ? '' : String(se.top) } }, t('hardware.ui.facts.seatpad', { low: R(se.low), high: R(se.high) })));
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.seatpad_note')));
        } else if (f.kind === 'magnetpocket') {
          const Mg = magnetFacts(f), p = r.info?.pocket;
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.facts.magnet', { d: R(Mg.pocket), depth: R(Mg.depth), well: R(Mg.well), wellh: R(Mg.wellH) })));
          if (p) out.push(el('p', { className: 'pc-note pc-wall-' + p.state, role: 'status', dataset: { pocketState: p.state, pocketUnder: String(p.under), pocketBeside: String(p.beside) } },
            t('hardware.ui.pocket_' + p.state, { under: R(p.under), beside: R(p.beside), wall: R(p.min) })));
          if (f.cover > 0) out.push(el('p', { className: 'pc-note' }, t('hardware.ui.magnet_pause', { at: R(Mg.seat) })));
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.magnet_note')));
        } else if (f.kind === 'honeypanel') {
          const h = r.info?.honey;
          if (h) out.push(el('p', { className: 'pc-note', dataset: { honeyCells: String(h.cells), honeyShare: String(h.share), honeyVolume: String(honeyFacts(f, h.cells).volume) } }, t('hardware.ui.facts.honey', { n: h.cells.toLocaleString('en-US'), share: String(+(100 * h.share).toFixed(1)) })));
        } else if (f.kind === 'openbox') {
          const Ob = openboxFacts(f);
          if (Number.isFinite(Ob.volume)) out.push(el('p', { className: 'pc-note', dataset: { openboxRadius: String(Ob.radius), openboxInner: String(Ob.inner), openboxVolume: String(Ob.volume) } },
            t('hardware.ui.facts.openbox', { x: R(Ob.inLength), y: R(Ob.inWidth), z: R(Ob.inHeight), r: R(Ob.radius), ri: R(Ob.inner) })));
          if (Ob.limited) out.push(el('p', { className: 'pc-note', dataset: { openboxLimited: '1' } }, t('hardware.ui.openbox_limited', { r: R(Ob.radius) })));
        } else if (f.kind === 'bearing') {   // 0.14 MW.138
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.typed_note')));
          const Bg = bearingFacts(f);
          if (Number.isFinite(Bg.volume) && Bg.count >= 3) {
            out.push(el('p', { className: 'pc-note', dataset: { bearingBalls: String(Bg.count), bearingBall: String(Bg.ball), bearingPitch: String(Bg.pitch), bearingRingGap: String(Bg.ringGap), bearingVolume: String(Bg.volume) } },
              t('hardware.ui.facts.bearing', { n: Bg.count, ball: R(Bg.ball), pitch: R(2 * Bg.pitch), c: R(f.clearance), gap: R(Bg.ringGap), wall: R(Bg.ringWall), face: R(Bg.sideWall), between: R(Bg.between), under: R(Bg.under),
                volume: (+Bg.volume.toPrecision(8)).toLocaleString('en-US', { maximumFractionDigits: 4 }) })));
          }
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.bearing_note')));
          if (f.race === 'open') out.push(el('p', { className: 'pc-note', dataset: { bearingOpen: '1' } }, t('hardware.ui.bearing_open_note')));
        } else if (f.kind === 'spline') {   // 0.14 MW.138
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.typed_note')));
          const Sf = splineFacts(f);
          if (Number.isFinite(Sf.volume)) {
            out.push(el('p', { className: 'pc-note', dataset: { splineRoot: String(2 * Sf.r), splineTip: String(2 * Sf.R), splineWidth: String(Sf.width), splineHoleRoot: String(2 * Sf.holeRoot), splineHoleTip: String(2 * Sf.holeTip), splineVolume: String(Sf.volume) } },
              t('hardware.ui.facts.spline', { root: R(2 * Sf.r), tip: R(2 * Sf.R), n: f.teeth, w: R(Sf.width), hroot: R(2 * Sf.holeRoot), htip: R(2 * Sf.holeTip), hw: R(Sf.holeWidth), c: R(f.clearance) })));
          }
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.spline_note')));
        } else {
          const Hf = hingeFacts(f);
          if (f.mode !== 'living' && Number.isFinite(Hf.knuckleWidth)) out.push(el('p', { className: 'pc-note', dataset: { hardwareShells: String(Hf.shells) } }, t('hardware.ui.facts.hinge', { kw: R(Hf.knuckleWidth), bore: R(Hf.bore), pin: R(Hf.pin), shells: Hf.shells })));
          out.push(el('p', { className: 'pc-note' }, t(f.mode === 'inplace' ? 'hardware.ui.hinge_inplace' : f.mode === 'clickon' ? 'hardware.ui.hinge_clickon' : f.mode === 'living' ? 'hardware.ui.hinge_living' : 'hardware.ui.hinge_separate', { gap: R(f.gap) })));
          out.push(...hingeNotes(f, { el, R }));   // 0.14 MW.460: strain beside the typed allowed one, the print direction
          out.push(hingeCheckBox(f, { el, R, part: ctx.part, regen: ctx.regen, view: ctx.view, numInput, field, set }));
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
    } else if (f.type === 'deform') {   // 0.14 MW.288
      grid.push(...field(t('deform.ui.kind'), selectInput(DEFORM_KINDS.map((k) => [k, t('deform.ui.kind.' + k)]), f.kind, (v) => set(t('deform.undo.kind'), (g) => { g.kind = v; g.amount = { twist: 90, bend: 90, taper: 0.5, bulge: 1.5, stretch: 1.5, flow: 0 }[v]; if (v === 'flow') { g.curve = g.curve || []; g.fit = g.fit || 'keep'; } }))));
      grid.push(...field(t('app.props.axis'), dirSelect(f, 'dir')));
      const amt = DEFORM_AMOUNT[f.kind];
      grid.push(...field(t(f.kind === 'flow' ? 'deform.field.twist' : amt.unit === 'deg' ? 'deform.field.angle' : 'deform.field.factor.' + f.kind), numInput(f.amount, (v) => set(t('deform.undo.amount'), (g) => { g.amount = v; }), { min: amt.min, max: amt.max, key: f.id + '.amount' })));
      grid.push(...field(t('deform.field.lo'), numInput(f.lo, (v) => set(t('deform.undo.limits'), (g) => { g.lo = v; }), { min: -100000, max: 100000, key: f.id + '.lo' })));
      grid.push(...field(t('deform.field.hi'), numInput(f.hi, (v) => set(t('deform.undo.limits'), (g) => { g.hi = v; }), { min: -100000, max: 100000, key: f.id + '.hi' })));
      if (f.kind === 'flow') grid.push(...field(t('deform.ui.flow.fit'), selectInput([['keep', t('deform.ui.flow.fit.keep')], ['stretch', t('deform.ui.flow.fit.stretch')]], f.fit || 'keep', (v) => set(t('deform.undo.fit'), (g) => { g.fit = v; }))));   // 0.15 MW.614
      else grid.push(check(t('deform.ui.symmetric'), f.symmetric === true, (v) => set(t('deform.undo.symmetric'), (g) => { g.symmetric = v; })));
      if (f.kind === 'bend') grid.push(...field(t('deform.field.turn'), numInput(f.turn ?? 0, (v) => set(t('deform.undo.turn'), (g) => { g.turn = v; }), { min: -3600, max: 3600, key: null })));
      grid.push(...field(t('deform.field.fineness'), numInput(f.fineness ?? 0, (v) => set(t('deform.undo.fineness'), (g) => { g.fineness = v; }), { min: 0, max: 100000, key: f.id + '.fineness' })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      if (f.kind === 'flow') {   // 0.15 MW.614: the curve: sketches ticked, model edges picked
        const inCurve = new Set((f.curve || []).filter((x) => x.sketch).map((x) => x.sketch));
        const sks = ctx.part.features.slice(0, P.indexOf(ctx.part, f.id)).filter((g) => g.type === 'sketch');
        const edges = (f.curve || []).map((x, i) => (x.edge ? el('li', {}, el('span', { className: 'grow' }, t('deform.ui.flow.edge', { a: x.edge.faces[0], b: x.edge.faces[1] })), ctx.btn(t('deform.ui.flow.remove'), () => set(t('deform.undo.curve'), (g) => { g.curve.splice(i, 1); }), 'pc-linkbtn')) : null)).filter(Boolean);
        out.push(el('div', { className: 'pc-block', dataset: { flowCurve: '1' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('deform.ui.flow.curve')),
          el('div', { className: 'pc-checks' }, ...sks.map((g) => check(g.name, inCurve.has(g.id), (v) => set(t('deform.undo.curve'), (h) => { h.curve = v ? [...(h.curve || []), { sketch: g.id }] : (h.curve || []).filter((x) => x.sketch !== g.id); })))),
          edges.length ? el('ul', { className: 'pc-list' }, ...edges) : null, el('div', { className: 'pc-actions' }, ctx.BUI.pickBtn(f, 'curve', 'pathEdge', t('deform.ui.flow.pick')))));
        if (!(f.curve || []).length) out.push(el('p', { className: 'pc-note' }, t('deform.ui.flow.none')));
      }
      out.push(el('p', { className: 'pc-note' }, t('deform.ui.note.' + f.kind)));
      out.push(el('p', { className: 'pc-note' }, t('deform.ui.faceted')));
      const dfm = ctx.regen?.results?.get(f.id)?.info?.deformed;
      if (dfm?.flow) out.push(el('p', { className: 'pc-note', dataset: { flowLength: String(+dfm.flow.length.toFixed(4)) } }, t('deform.ui.flow.result', { length: String(+dfm.flow.length.toFixed(3)), radius: Number.isFinite(dfm.flow.minRadius) ? String(+dfm.flow.minRadius.toFixed(2)) : '∞', closed: dfm.flow.closed ? t('deform.ui.flow.closed') : '' })));
      if (dfm) out.push(el('p', { className: 'pc-note', dataset: { deformVolume: String(+dfm.volume.toFixed(4)), deformVolume0: String(+dfm.volume0.toFixed(4)), deformTris: String(dfm.tris) } },
        t('deform.ui.result', { vol0: String(+dfm.volume0.toFixed(2)), vol: String(+dfm.volume.toFixed(2)), tris: String(dfm.tris), edge: String(+dfm.maxEdge.toFixed(2)) })));
    } else if (f.type === 'scaleface') {   // 0.14 MW.400
      grid.push(...field(t('scaleface.ui.mode'), selectInput(SCALEFACE_MODES.map((k) => [k, t('scaleface.ui.mode.' + k)]), f.mode, (v) => set(t('scaleface.undo.mode'), (g) => { g.mode = v; }))));
      grid.push(...field(t('scaleface.field.factor'), numInput(f.factor, (v) => set(t('scaleface.undo.factor'), (g) => { g.factor = v; }), { min: 0.000001, max: 10000, key: f.id + '.factor' })));
      if (f.mode === 'one') {
        grid.push(...field(t('scaleface.ui.dir'), selectInput(SCALEFACE_AXES.map((k) => [k, t('scaleface.ui.dir.' + k)]), typeof f.dir === 'string' ? f.dir : 'x', (v) => set(t('scaleface.undo.dir'), (g) => { g.dir = v; }))));
        grid.push(...field(t('scaleface.field.factor2'), numInput(f.factor2 ?? 1, (v) => set(t('scaleface.undo.factor'), (g) => { g.factor2 = v; }), { min: 0.000001, max: 10000, key: f.id + '.factor2' })));
      }
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t('scaleface.ui.note')));
      out.push(el('p', { className: 'pc-props-sub' }, t('scaleface.ui.faces')), refList(f, 'faces'));
      const sc = ctx.regen?.results?.get(f.id)?.info?.scaled;
      if (sc) out.push(el('p', { className: 'pc-note', dataset: { scalefaceFace: sc.face, scalefaceVolume: String(+sc.volume.toFixed(4)), scalefaceVolume0: String(+sc.volume0.toFixed(4)) } },
        t('scaleface.ui.result', { face: sc.face, vol: String(+sc.volume.toFixed(2)), vol0: String(+sc.volume0.toFixed(2)) })));
    } else if (f.type === 'outlines') {   // 0.14 MW.387: Solid from outlines: two or three sketches and the operation
      const sketches = ctx.part.features.slice(0, P.indexOf(ctx.part, f.id)).filter((g) => g.type === 'sketch');
      for (let i = 0; i < 3; i++) {
        const opts = [...(i >= 2 ? [['', t('outlines.ui.none')]] : []), ...sketches.map((g) => [g.id, g.name])];
        grid.push(...field(t('outlines.ui.outline', { n: i + 1 }), selectInput(opts, f.sketches[i] || '', (v) => set(t('outlines.undo.outline'), (g) => { const a = [...g.sketches]; if (v) a[i] = v; else a.splice(i, 1); g.sketches = a; }))));
      }
      grid.push(...field(t('app.props.operation'), selectInput([['add', t('app.op.add')], ['cut', t('app.op.cut')], ['intersect', t('app.op.intersect')], ['new', t('app.op.new')]], f.op, (v) => set(t('app.undo.operation'), (g) => { g.op = v; }))));
      out.push(...gridOut('feature'));
      out.push(el('p', { className: 'pc-note' }, t('outlines.ui.note')));
      const oi = ctx.regen?.results?.get(f.id)?.info;
      if (oi) out.push(el('p', { className: 'pc-note', dataset: { outlinesVolume: String(+oi.volume.toFixed(4)), outlinesCount: String(oi.outlines) } }, t('outlines.ui.result', { n: oi.outlines, vol: String(+oi.volume.toFixed(2)) })));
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
      if (f.mode === 'flush') grid.push(...field(t('emboss.ui.fill_color'), el('input', { type: 'color', value: f.fillColor || '#d93025', dataset: { embossFill: '1' }, onchange: (e) => set(t('emboss.undo.fill_color'), (g) => { g.fillColor = e.target.value; }) })));   // 0.14 MW.414
      grid.push(...field(t('emboss.ui.method'), selectInput(EMBOSS_METHODS.map((k) => [k, t('emboss.ui.method.' + k)]), f.method, (v) => set(t('emboss.undo.method'), (g) => { g.method = v; }))));
      grid.push(...field(t('emboss.field.depth'), numInput(f.depth, (v) => set(t('emboss.undo.depth'), (g) => { g.depth = v; }), { min: 0.0001, key: f.id + '.depth' })));
      const ftypes = (f.faces || []).map((r) => ctx.regen?.faces?.find((x) => x.name === r.name)?.type), rounded = ftypes.some((x) => x === 'sphere' || x === 'torus');   // 0.14 MW.364
      if (ftypes.includes('torus')) grid.push(...field(t('emboss.ui.way'), selectInput(EMBOSS_WAYS.map((k) => [k, t('emboss.ui.way.' + k)]), f.way || 'tube', (v) => set(t('emboss.undo.way'), (g) => { g.way = v; }))));
      if (f.method === 'wrap') {
        grid.push(...field(t('emboss.field.angle'), numInput(f.angle, (v) => set(t('emboss.undo.place'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
        if (!rounded) grid.push(...field(t('emboss.field.shift'), numInput(f.shift, (v) => set(t('emboss.undo.place'), (g) => { g.shift = v; }), { min: -100000, max: 100000, key: f.id + '.shift' })));
      }
      grid.push(check(t('emboss.ui.centre'), f.centre !== false, (v) => set(t('emboss.undo.centre'), (g) => { g.centre = v; })));
      grid.push(check(t('emboss.ui.mirrored'), f.mirrored === true, (v) => set(t('emboss.undo.mirrored'), (g) => { g.mirrored = v; })));   // 0.14 MW.364
      if (!rounded) grid.push(check(t('emboss.ui.chain'), f.chain === true, (v) => set(t('emboss.undo.chain'), (g) => { g.chain = v; })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t(rounded ? 'emboss.ui.note_round' : f.method === 'wrap' ? 'emboss.ui.note_wrap' : 'emboss.ui.note_project')));
      if (f.mode === 'flush') out.push(el('p', { className: 'pc-note' }, t('emboss.ui.note_flush')));   // 0.14 MW.414
      out.push(el('p', { className: 'pc-props-sub' }, t('emboss.ui.faces')), refList(f, 'faces'));
      for (const pt of ctx.regen?.results?.get(f.id)?.info?.patterns || []) out.push(el('p', { className: 'pc-note', dataset: { embossFace: pt.face, embossArea: String(+pt.area.toPrecision(8)), embossExpected: pt.expected === null || pt.expected === undefined ? '' : String(+pt.expected.toPrecision(8)) } },
        pt.method === 'sphere' || pt.method === 'torus' ? t('emboss.ui.result_stretch', { face: pt.face, width: String(+pt.width.toFixed(3)), height: String(+pt.height.toFixed(3)), stretch: String(pt.stretch) })
          : pt.method === 'chain' ? t('emboss.ui.result_chain', { faces: pt.faces.join(', '), width: String(+pt.width.toFixed(3)), height: String(+pt.height.toFixed(3)) })
          : pt.method === 'wrap' ? t('emboss.ui.result_wrap', { face: pt.face, width: String(+pt.width.toFixed(3)), height: String(+pt.height.toFixed(3)), turn: String(+pt.turn.toFixed(2)), area: String(+pt.area.toFixed(3)) })
          : t('emboss.ui.result_project', { face: pt.face, area: String(+pt.area.toFixed(3)), vol: String(+pt.expected.toFixed(3)) })));
      if (f.mode === 'flush') { const inl = ctx.regen?.results?.get(f.id)?.info?.inlays || []; if (inl.length) { const v = inl.reduce((a, q) => a + q.volume, 0); out.push(el('p', { className: 'pc-note', dataset: { embossInlayVol: String(+v.toPrecision(8)) } }, t('emboss.ui.result_inlay', { vol: String(+v.toFixed(3)) }))); } }   // 0.14 MW.414: the inlay's volume on its own line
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
        ctx.btn(t('cutter.ui.hand_remove'), () => set(t('cutter.undo.bridge_remove'), (g) => { g.bridges.at.splice(i, 1); }), 'pc-btn btn-line btn-danger btn-xs-cc', { title: t('cutter.ui.hand_remove.title') }))));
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
    } else if (f.type === 'addonfeature' && isScriptStep(f)) {   // 0.14 MW.434: a script as a step
      scriptFeaturePanel(f, out, { part: ctx.part, setFeature, field, selectInput, numInput, check, textInput: mc.textInput, status: mc.status });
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
      if (Array.isArray(f.userText) && f.userText.length) {   // 0.14 MW.415: user text from the .3dm, read only
        const ut = el('dl', { className: 'pc-dl', dataset: { userText: '' } });
        fillDl(ut, f.userText.map((x) => [x.name ? x.name + ' · ' + x.key : x.key, x.value]));
        out.push(el('h4', {}, t('ccdm.part.ut.title')), ut);
      }
      grid.push(...field(t('app.mesh.units'), selectInput(Object.keys(MI.UNITS).map((u) => [u, t('app.mesh.unit.' + u)]), f.units, (v) => set(t('app.mesh.units'), (g) => { g.units = v; }))));
      grid.push(...field(t('app.import.up_in_file'), selectInput([['z', t('app.import.z_up')], ['y', t('app.import.y_up')]], f.up, (v) => set(t('app.import.up_axis'), (g) => { g.up = v; }))));
      grid.push(...field(t('app.mesh.op'), selectInput(['add', 'cut', 'intersect'].map((o) => [o, t('app.mesh.op.' + o)]), f.op || 'add', (v) => set(t('app.mesh.op'), (g) => { g.op = v; if (v !== 'add') delete g.reference; }))));
      if ((f.op || 'add') === 'add') {   // 0.14 MW.248: shown to design around; left out of exports, prints, mass and the parts list (file version 35)
        out.push(el('div', { className: 'pc-block pc-props', dataset: { refImportRow: f.id } }, check(t('refbody.import.tick'), f.reference === true, (v) => set(t(v ? 'refbody.undo.mark' : 'refbody.undo.unmark'), (g) => { if (v) g.reference = true; else delete g.reference; })), el('p', { className: 'pc-note' }, t('refbody.import.hint'))));
      }
    } else if (f.type === 'import') {
      const dl = el('dl', { className: 'pc-dl' });
      fillDl(dl, [[t('app.import.file'), f.file || 'STEP'], [t('app.import.size'), t('app.import.size_value', { kb: (f.step.length / 1024).toFixed(0) })], [t('app.import.up_axis'), f.up === 'y' ? t('app.import.up_y') : t('app.import.up_z')]]);
      out.push(dl);
      grid.push(...field(t('app.import.up_in_file'), selectInput([['z', t('app.import.z_up')], ['y', t('app.import.y_up')]], f.up, (v) => set(t('app.import.up_axis'), (g) => { g.up = v; }))));
    }
    if (!DESIGN_TYPES.has(f.type)) ctx.DUI.extra(f, grid);
    ctx.TU.holeExtra(f, grid);   // a tapped hole's modelled thread (thread-ui.js)
    if (f.type === 'hole') screwNotes(f, grid, { btn: ctx.btn, set });   // 0.14 MW.159: typed-over sizes, no table, starting values
    ctx.BUI.extra(f, grid);   // linear / circular patterns: copy bodies (bodies-ui.js)
    if (grid.length) out.push(...gridOut('feature'));
    if (typeof f.sketch === 'string') { const sf = P.featureById(ctx.part, f.sketch); const d = sf && sketchDimsBlock(sf, t('app.dims.sketch')); if (d) out.push(d); }
    out.push(buildWhenRow(f, r, set));   // 0.14 MW.227
    // history actions
    const i = P.indexOf(ctx.part, f.id);
    out.push(el('div', { className: 'pc-block' }, el('div', { className: 'pc-actions' },
      ctx.btn(f.suppressed ? t('app.history.unsuppress') : t('app.history.suppress'), () => setFeature(f.id, f.suppressed ? t('app.history.unsuppress') : t('app.history.suppress'), (g) => { if (g.suppressed) delete g.suppressed; else g.suppressed = true; })),
      ctx.btn(t('app.history.roll_here'), () => rollTo(i), 'pc-btn btn-line btn-xs-cc', { title: t('app.history.roll_here_title') }),
      ctx.btn(t('app.history.move_up'), () => moveSelected(-1), 'pc-btn btn-line btn-xs-cc', { disabled: !P.canMove(ctx.part, f.id, i - 1).ok, title: P.canMove(ctx.part, f.id, i - 1).reason || t('app.history.move_up_title') }),
      ctx.btn(t('app.history.move_down'), () => moveSelected(1), 'pc-btn btn-line btn-xs-cc', { disabled: !P.canMove(ctx.part, f.id, i + 1).ok, title: P.canMove(ctx.part, f.id, i + 1).reason || t('app.history.move_down_title') }),
      ctx.btn(t('app.btn.delete'), () => deleteSelected(), 'pc-btn btn-line btn-danger btn-xs-cc is-danger'),
    )));
    if (!core) out.push(el('div', { className: 'pc-block pc-props' }, ...field(t('app.props.name'), nameIn)));
    return out;
  }

  /** 0.14 MW.227: "Build when" (build-when.js): the feature is skipped while the expression comes to 0. */
  function buildWhenRow(f, r, set) {
    const inp = el('input', { type: 'text', className: 'pc-input', id: 'pc-when', value: f.buildWhen || '', maxLength: 1000, placeholder: t('when.always'), spellcheck: false, autocomplete: 'off', dataset: { buildWhen: f.id } });
    const apply = () => {
      const text = cleanWhen(inp.value);
      if (text === (f.buildWhen || '')) return;
      if (text) {
        const p = parse(text, ctx.part.params ? allVars(ctx.part.params).map((v) => v.name) : []);
        if (!p.ok) { status(t('when.error', { error: p.error }), true); inp.value = f.buildWhen || ''; return; }
      }
      set(t('when.undo'), (g) => { if (text) g.buildWhen = text; else delete g.buildWhen; });
    };
    ctx.complete?.(inp);
    inp.addEventListener('change', apply);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); inp.blur(); } e.stopPropagation(); });
    return el('div', { className: 'pc-block pc-when' },
      el('div', { className: 'pc-props' }, ...field(t('when.label'), inp)),
      f.buildWhen ? el('p', { className: 'pc-muted', dataset: { whenState: r.when ? 'off' : 'on' } }, t(r.when ? 'when.state.off' : 'when.state.on')) : null);
  }

  /** A face name (brep.js) in words: "Extrude1 end face", "Hole1 wall (copy 3 of CirPattern1)". */
  function faceWords(name) {
    const m = /^(f\d+)\.([a-z]+)(?::([^@~]+))?/.exec(name || '');
    if (!m) return '?';
    const g = P.featureById(ctx.part, m[1]);
    const FACE_KINDS = ['start', 'end', 'side', 'wall', 'floor', 'cbore', 'cfloor', 'top', 'blend', 'corner', 'bevel', 'face', 'draft', 'csink', 'far', 'thread', 'tend', 'addon', 'nut'];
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
      el('div', { className: 'pc-actions' }, picking ? ctx.btn(t('app.refs.done_picking'), () => endPick(), 'pc-btn btn-plot btn-xs-cc is-primary') : ctx.btn(key === 'edges' ? t('app.refs.pick_edges') : t('app.refs.pick_faces'), () => startPick(f.id), 'pc-btn btn-plot btn-xs-cc is-primary', { disabled: !ctx.useExact && !(ctx.PICK_ON_MESH.has(f.type) && named()), title: ctx.useExact || (ctx.PICK_ON_MESH.has(f.type) && named()) ? '' : exactWhy(t('kernel.what.pick'), t('app.refs.needs_exact')) })));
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
