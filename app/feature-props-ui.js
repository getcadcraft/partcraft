/* SPDX-License-Identifier: Apache-2.0 */
/**
 * feature-props-ui.js: props-ui.js's 6 bindings for this topic, moved out of mountProps() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountFeatureProps(ctx) is called once by mountProps(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountProps() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { meshUnitPref } from './export-mesh.js';   // 0.16 MW.1714: the unit of mesh files
import { rimWords } from './rim-corners-words.js';   // MW.1668
import { tw } from './sketch-place-words.js';   // 0.16 MW.1584
import { tp } from './import-place-words.js';   // 0.16 MW.1648
import { PARAM_FIELD } from './sketch-place.js';
import { hasFaces } from './pattern-faces-file.js';   // 0.16 MW.1329
import { MIRRORPICK, mirrorPreviewOf } from './mirror-faces-ui.js';   // 0.16 MW.1582
import { mirrorWords } from './mirror-faces-words.js';
import { picList, picByName } from './picture-params.js';   // 0.15 MW.690
import { seatBumperRows, seatBumperNotes } from './seatpad-ui.js';   // 0.15 MW.649
import { openboxRows, openboxNotes } from './openbox-ui.js';   // 0.15
import { trayRows, trayNotes } from './tray-ui.js';   // 0.16 MW.1728
import { drawerRows, drawerNotes } from './drawerbox-ui.js';   // 0.16 MW.1596
import { adapterRows, adapterNotes } from './adapter-ui.js';   // 0.16 MW.1627
import { ADAPTER_DEFAULTS, adapterStrings } from './adapter.js';
import { drawerShows, drawerStrings } from './drawerbox.js';
import { download } from './util.js';
import { cellsRows, cellsNotes, greyOptions, greyTick, lidsSeparate } from './boxlid-cells-ui.js';   // 0.16 MW.908
import { separateLids } from './boxlid-cells.js';
import { wallmountRows, wallmountNotes, wallmountSwitch, wallmountOpChoices, pegPlaceRows } from './wallmount-ui.js';   // 0.15 MW.645
import { cableSwitch, cableRows, cableNotes } from './cable-parts-ui.js';   // 0.15 MW.650
import { CABLE_KINDS, cableShows } from './cable-parts.js';
import { WALLMOUNT_KINDS, wallmountShows } from './wallmount.js';
import { slotPegStrings } from './slotpeg.js';   // 0.16 MW.1591
import { holeShapeRows } from './hole-shape-ui.js';   // 0.15 MW.649
import { faceClick, sheetOfBuild } from './face-edges.js';   // MW.653, MW.1578
import { sheetWords } from './sheet-corners-words.js';   // MW.1578
import { edgeprofileRows } from './edgeprofile-ui.js';   // 0.15 MW.335
import { cornerPoints, findCornerPoint } from './corner-cut.js';   // MW.769
import { t } from './i18n.js';
import { el, fillDl } from './ui-util.js';
import { setSketchNoPick } from './nopick.js';   // 0.14 MW.551
import * as P from './part.js';
import * as S from './sketch.js';
import { EXTRUDE_END_OPTIONS, HOLE_TYPE_OPTIONS, DESIGN_TYPES } from './design-ui.js';
import { SHEET_TYPES } from './sheet-ui.js';
import { setHoleKind, typeOver, SCREW_KINDS } from './screw-sizes.js';   // 0.14 MW.159
import { rivetNut } from './rivet-nut.js';
import { sizedLabel, screwRows, nutRows, screwNotes, cornerRows, offers } from './screw-ui.js';
import { farRows } from './hole-far-ui.js';   // 0.14 MW.189
import * as HL from './geom-heal.js';   // 0.16 MW.1086: Heal
import { GEN_TYPES } from './gen-ui.js';
import { WELD_TYPES } from './weld-ui.js';
import { RIB_TYPES } from './rib-ui.js';
import { BODY_TYPES } from './bodies-ui.js';
import { SURFACE_TYPES } from './surface-ui.js';
import * as MI from './meshimport.js';
import { findEdge, findFace } from './brep.js';
import { boltCircle } from './face-rect.js';   // 0.15 MW.844
import { holeThread } from './design-features.js';
import * as V from './vec.js';
import { extentRows, bothRows, followCount, dropFields, SECOND_FIELDS, layerRows, ringRows } from './pattern-extent-ui.js';   // 0.14 MW.171
import { stepRows, sizeNote, angleNote, boundsRows } from './pattern-bounds-ui.js';   // 0.16 MW.1242
import { places, usesExtent } from './pattern-extent.js';
import { patternPoints } from './pattern-points.js';   // 0.14 MW.540
import { sizesRows } from './pattern-values-ui.js';   // 0.15 MW.783
import { addonFeaturePanel } from './addon-features-ui.js';
import { scriptFeaturePanel } from './script-feature-ui.js';   // 0.14 MW.434
import { isScriptStep } from './script-feature.js';
import { componentBlock } from './script-components-ui.js';   // 0.16 MW.933
import { SHAPE_KINDS_17, DOME_FORMS, domeForm, shapeFields, shapeZeroOk, shapeProblem, shapeFieldKey, shapeVolume, shapeProblemVars, shapeSweep, shapeTubeSweep, usesShape41, shapeFlareKind, shapeHasFlare, FLARE_MAX, TUBE_OUTERS, TUBE_INNERS, TUBE_LEAST_WALL, tubeOuter, tubeInner, tubeProfiled } from './shape.js';   // 0.13 MW.17
import { tubeWall, tubeFitBore, tubeSpecs, tubeEndsAllowed, tubeExact, tubeOval, tubeOuterSize, TUBE_OVALS } from './tube-profile.js';   // 0.15 MW.667
import { planeFrame } from './kernel.js';
import { followRows } from './wallrule-ui.js';   // ORS4.29
import { hingeNotes, hingeCheckBox, clearHingePlace } from './hinge-check-ui.js';   // 0.14 MW.460
import { CUTTER_SIDES, fieldKey as cutterFieldKey } from './cutter.js';   // 0.13 MW.56
import { BOXLID_STYLES, LATCH_STYLES, BOXLID_FITS, BOXLID_POSTS, BOXLID_POST_HOLES, BOXLID_LID_HOLES, BOXLID_GRIPS, fitOf, boxlidFacts, screwOf, sealRoom, CAP_STYLES, CAP_LUGS, CAP_DEFAULTS, CAP_ALL_KEYS, TETHER_KEYS, capFacts } from './boxlid.js';   // 0.13 MW.21, MW.94
import { SCREW_DEFAULTS as NOTCH_DEFAULTS, defaultNotches } from './boxlid-screw.js';   // 0.16: finger notches
import { SEAL_STYLES, SNAP_KEYS, SLIDE_KEYS, SEAL_KEYS, snapOf, snapFacts, slideOf, slideFacts, SLIDEOVER_KEYS, slideOverOf, slideOverFacts, sealOf, sealDims, isGasket, ringOf, RING_KEYS, CORD_KEYS, LATCH_KEYS, STACK_KEYS, LATCH_SIDES, latchOf, latchFacts, stackOf } from './boxlid-closures.js';   // 0.15 MW.644, MW.740
import { boxlidClickStrings } from './boxlid-click-words.js';   // 0.16 MW.1696
import { TAB_LAYOUTS, TAB_STYLES, MAX_TABS, isFinger } from './tab-slot.js';   // 0.15 MW.753
import { LIP_MODES, LIP_SIDES, LIP_FITS, MAX_TAPER, SIZE_KEYS, wallBeside, sizesOf } from './lipgroove.js';   // 0.14 MW.148
import { copySizes, storeSizes, storedSizes } from './clipboard.js';
import { fitOf as lipFitOf } from './boxlid.js';
import { gearFieldsShown, HYPOID_MEMBERS, GEAR_KINDS, BORE_SHAPES, USUAL_SHAFTS, GEAR_DEFAULTS, PAIR_KINDS } from './gear.js';
import { boreTurnOf, halfTooth } from './gear-math.js';   // 0.16 MW.1219
import { pulleyTurnOf } from './pulley.js';   // 0.13 MW.18
import { gearReadout, faceReadout, faceProblem, kindReadout, gearProblem, pairPlan, NEW_KINDS } from './gear-math.js';
import { STANDOFF_DEFAULT_T, SLOT_BORE_DEFAULTS, PCLIP_EAR, CLAMP_LEAST_WALL, hardwareFields, HARDWARE_KINDS, HARDWARE_SHAPES, HARDWARE_MODES, HINGE_RELIEFS, hingeShows, SCREW_NAMES, clipFacts, hingeFacts, standoffFacts, knobFacts, knobShows, KNOB_GRIPS, KNOB_EDGES, KNOB_SHAFTS, PULLEY_SHAFTS, KNOB_SCREWS, bracketFacts, bracketShows, hookFacts, hookShows, HOOK_SHAPES, BRACKET_MODES, BRACKET_SHAPES, BRACKET_GUSSETS, bearingFacts, splineFacts, splineShows, BEARING_RACES, SPLINE_PIECES, CLIP_BASES, CELL_TURNS, cableclipShows, cableclipFacts, magnetFacts, honeyFacts, openboxFacts, CLAMP_PIECES, CLAMP_SCREWS, HANDLE_MOUNTS, clampFacts, handleFacts, seatpadShows, SEAT_SHAPES, SEAT_FACINGS, SEAT_PLANES, SEAT_AXES, HARDWARE_DEFAULTS, ribTopT, pulleyShows, pulleyFacts, PULLEY_GROOVES, PULLEY_CENTRES, PULLEY_COLLARS, PULLEY_FORMS, pulleyGrooveSwitch, beltFacts, driveFacts, PULLEY_DRIVE_FITS, PULLEY_BELT_FORMS, PULLEY_PROFILE_KEYS, profileOf, pulleyProfileSet, pulleyFormSwitch, PULLEY_PROFILES_CHECKED, clampShows, CLAMP_STYLES, STRAP_DEFAULTS, openboxShows } from './hardware.js';   // 0.13 MW.30
import { POCKET_SHAPES, cornerRadius } from './magnet-shape.js';   // 0.16 MW.1552
import { PLAIN_DEFAULTS, PLAIN_SIZES, plainSizeId, plainSizeOf, plainProblem, plainFacts } from './plainbearing.js';   // 0.16 MW.1271
import { springSwitch, springRows, springFieldShown, springNotes, SPRING_MAY_BE_ZERO } from './spring-ui.js';   // 0.15 MW.677
import { NFC_SIZES, NFC_SIZE_KEYS, NFC_SHAPES, nfcGeometry, nfcPauseWords, nfcMetalWords } from './nfc-pocket.js';   // 0.15 MW.671
import { FANPLATE_KINDS, FAN_SIZES, FAN_GRILLES, PLATE_SQUARES, fanSizes, fanblankFacts, monitorFacts, fanplateShows } from './fanplate.js';   // 0.15 MW.646
import { KNURL_STYLES } from './knurl.js';
import { DOME_SHAPES } from './dome.js';   // 0.13 MW.43
import { SCALEFACE_MODES, SCALEFACE_AXES, SCALEFACE_ENDS } from './scaleface.js';   // 0.14 MW.400
import { MOVEFACE_DIRS, MOVEFACE_AXES, COPY_AXES, COPY_SHIFTS, VEC_KEYS, isVec } from './moveface.js';   // 0.15 MW.790
import { vecWords } from './moveface-words.js';   // 0.16 MW.1672
import { copyWords } from './copy-faces-words.js';   // 0.16 MW.1583
import { liftAxis } from './copy-faces-ui.js';
import { CUTPICK } from './splitface.js';   // 0.15 MW.820
import { WALLPICK } from './shell-walls.js';   // 0.15 MW.894
import { moveAxes } from './resizehole.js';   // 0.15 MW.811
import { blendAt } from './reblend.js';   // 0.16 MW.1353
import { DEFORM_KINDS, DEFORM_AMOUNT, bendByRadius, bendAngle, radiusForAngle, syncBend } from './deform-body.js';   // 0.14 MW.288
import { QR_ECC, QR_OPS, QR_QUIET, QR_TEXT_MAX, qrcodeFacts, qrcodeText, usesNames } from './qrcode.js';   // 0.15 MW.648
import { BRAILLE_SIZES, BRAILLE_PLATE, BRAILLE_TEXT_MAX, brailleCells, brailleLayout, brailleText, brailleWarnings, brailleRefusal, brailleTranslator, brailleContract, BRAILLE_LINES_MAX, BRF_TEXT_MAX, brfPages, brfPage, brfRefusal, BRF_CELLS_PER_LINE, BRF_LINES_PER_PAGE } from './braille.js';   // 0.16 MW.1234
import { EMBOSS_MODES, EMBOSS_METHODS, EMBOSS_WAYS } from './emboss.js';   // 0.13 ORS4.26
import { KERF_KINDS, KERF_SIZE_BY } from './kerfbend.js';   // 0.14 MW.184
import { showBent, hideBent, bentShown } from './kerfbend-view.js';
import { CELL_SHAPES, CELL_EDGES, CELL_ENDS, CELL_SIDES, CELL_LAYOUTS, tc as tcg } from './cellgrid.js';   // 0.13 MW.27
import { cleanWhen } from './build-when.js';   // 0.14 MW.227
import { parse } from './expr.js';
import { allVars } from './params.js';
import { toolDiameters } from './corner-relief.js';   // 0.13 MW.19
import { KEEP_ID } from './keep-place.js';
import { AGAIN_TYPES } from './again.js';   // 0.16 MW.1263
import { canConvert, applyEdgeConvert } from './edge-convert.js';   // 0.16 MW.1232
import { starterLibrary } from './cam-tools.js';
import { healLines as HE_LINES } from './heal-exact.js';   // 0.16 MW.1187: the report of Heal on exact faces
import { sectionOf, rhoOf, RHO_MIN, RHO_MAX, weightOf, WEIGHT_MIN, WEIGHT_MAX } from './fillet-section.js';   // MW.1395
import { secondWords } from './fillet-second-words.js';   // MW.1660

export function mountFeatureProps(mc) {
  const { setFeature, field, planeLabel, sketchStateWord, editSketch, selectInput, numInput, check, rollTo, moveSelected, deleteSelected, named, endPick, startPick, exactWhy, propGridBlock, sketchDimsBlock, GRID_FEATURES, patternSkip, status, ctx } = mc;
  /** 0.16 MW.1340: the user text an import keeps from its .3dm file: per object, then the document's. */
  function userTextBox(f, set) {
    const box = el('div', { className: 'pc-usertext', dataset: { userText: '' } }, el('h4', {}, t('ccdm.part.ut.title')));
    const say = (key) => status(t(key));
    /** One list of rows; `apply(g, next)` puts a new list into the draft feature. */
    const rows = (list, apply, tag) => {
      const group = el('div', { dataset: { utGroup: tag } });
      const commit = (label, next) => set(t(label), (g) => apply(g, next));
      list.forEach((e, n) => {
        const edit = (key, value) => {
          if (!key) { say('ccdm.part.ut.empty'); k.value = e.key; return; }
          if (list.some((x, q) => q !== n && x.key === key)) { say('ccdm.part.ut.dup'); k.value = e.key; return; }
          if (key !== e.key || value !== e.value) commit('ccdm.part.ut.undo_edit', list.map((x, q) => (q === n ? { ...x, key, value } : x)));
        };
        const k = mc.textInput(e.key, (x) => edit(x.trim(), e.value), { max: 200, attrs: { 'aria-label': t('ccdm.part.ut.key') } });
        const v = mc.textInput(e.value, (x) => edit(e.key, x), { max: 4000, attrs: { 'aria-label': t('ccdm.part.ut.value') } });
        k.dataset.utKey = String(n); v.dataset.utValue = String(n);
        group.append(el('div', { className: 'pc-inline' }, k, ' ', v, ' ', el('button', { type: 'button', className: 'btn btn-sm btn-outline-secondary', dataset: { utRemove: String(n) }, onclick: () => commit('ccdm.part.ut.undo_remove', list.filter((_, q) => q !== n)) }, t('ccdm.part.ut.remove'))));
      });
      let key = '', value = '';
      const nk = mc.textInput('', (x) => { key = x.trim(); }, { max: 200, placeholder: t('ccdm.part.ut.new_key'), attrs: { 'aria-label': t('ccdm.part.ut.new_key') } });
      const nv = mc.textInput('', (x) => { value = x; }, { max: 4000, placeholder: t('ccdm.part.ut.value'), attrs: { 'aria-label': t('ccdm.part.ut.value') } });
      nk.dataset.utNewKey = ''; nv.dataset.utNewValue = '';
      group.append(el('div', { className: 'pc-inline' }, nk, ' ', nv, ' ', el('button', { type: 'button', className: 'btn btn-sm btn-outline-secondary', dataset: { utAdd: '' }, onclick: () => {
        key = nk.value.trim(); value = nv.value.trim();
        if (!key) { say('ccdm.part.ut.empty'); return; }
        if (list.some((x) => x.key === key)) { say('ccdm.part.ut.dup'); return; }
        commit('ccdm.part.ut.undo_add', [...list, { key, value }]);
      } }, t('ccdm.part.ut.add'))));
      return group;
    };
    const all = f.userText || [], id = (e) => String(e.obj ?? e.name);
    const objects = [...new Set(all.map(id))];
    for (const o of objects.slice(0, 200)) {
      const mine = all.filter((e) => id(e) === o), name = mine[0].name, obj = mine[0].obj;
      if (name) box.append(el('p', { className: 'pc-props-sub' }, name));
      box.append(rows(mine, (g, next) => {
        const own = next.map((x) => ({ name, key: x.key, value: x.value, ...(obj !== undefined ? { obj } : {}) }));
        const at = (g.userText || []).findIndex((e) => id(e) === o), rest = (g.userText || []).filter((e) => id(e) !== o);
        rest.splice(at < 0 ? rest.length : at, 0, ...own);
        if (rest.length) g.userText = rest; else delete g.userText;
      }, o));
    }
    if (f.docText && f.docText.length) {
      box.append(el('p', { className: 'pc-props-sub' }, t('ccdm.part.ut.doc')));
      box.append(rows(f.docText, (g, next) => { if (next.length) g.docText = next.map((x) => ({ key: x.key, value: x.value })); else delete g.docText; }, 'document'));
    }
    box.append(el('p', { className: 'pc-note' }, t('ccdm.part.ut.note')));
    return box;
  }

  /** A step's new name: the panel's name box and the row in the tree (MW.1542) both come here. One undo step; an empty name is refused. */
  function renameStep(id, name) {
    const v = String(name).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60);
    if (v) setFeature(id, t('app.undo.rename'), (g) => { g.name = v; });
  }

  /** 0.16 MW.1569: the printed seal ring alone, as STL or 3MF (the body list saves one piece only on an exact build). */
  async function saveRing(mesh, kind, piece = 'ring') {
    const X = await import('./export.js'), file = ((ctx.part.name || 'part') + ' - ' + piece).replace(/[^A-Za-z0-9 _.,-]+/g, '_').slice(0, 120);
    if (kind === 'stl') download(X.stlBinary(mesh, file, { unit: meshUnitPref.get() }), file + '.stl', 'model/stl');
    else download(X.threeMf(mesh, file, { unit: meshUnitPref.get() }), file + '.3mf', 'model/3mf');
  }

  function featureProps(f) {
    const out = [];
    const draft = f.id === KEEP_ID;   // 0.15 MW.468: the next piece of a Keep placing run: its sizes only (no name, spot, sketch or history)
    clearHingePlace(ctx.view);   // 0.14 MW.460: the check's marker goes with the next redraw of Properties (an edit, or leaving the hinge)
    const r = ctx.regen?.results.get(f.id) || { status: 'ok' };
    if (r.status === 'error') { const line = ctx.msg(r.message, 'is-error'), fix = !draft && ctx.fitBlock?.(f, r); if (fix) line.append(fix); out.push(line); }   // MW.1712: a size refused offers the largest that fits
    else if (r.status === 'skipped') out.push(ctx.msg(t('app.feature.not_built', { reason: r.message }), 'is-error'));
    else if (r.status === 'suppressed') out.push(ctx.msg(r.when ? t('when.tree.off', { when: f.buildWhen }) : t('app.feature.suppressed_msg')));
    else if (ctx.mode === 'pick' && ctx.editing === f.id) out.push(ctx.msg(t(f.kind === 'tray' || (ctx.FACE_PICKERS.has(f.type) && !(f.type === 'draft' && f.kind)) || hasFaces(f) || (f.type === 'fillet' && Array.isArray(f.full)) ? 'app.feature.picking_faces' : f.type === 'chamfer' && f.mode === 'corner' ? 'app.feature.picking_corners' : 'app.feature.picking_edges', { name: f.name }), 'is-ok'));
    else if (r.status === 'rolled') out.push(ctx.msg(t('app.feature.rolled_msg')));
    if (r.warning) out.push(ctx.msg(r.warning));
    if (!draft && ctx.mode === 'model') { const cb = componentBlock(f, { el, part: ctx.part, commit: ctx.commit, status }); if (cb) out.push(cb); }   // 0.16 MW.933
    const grid = [];
    const set = (label, fn) => setFeature(f.id, label, fn);
    // 0.16 MW.1219: where a turned shaft hole points, in degrees from 0 to 360, counter-clockwise from the gear's (pulley's) own first axis
    const boreTurnNote = (shape, turn) => {
      const n = (v) => String(+(((v % 360) + 360) % 360).toFixed(4));
      return el('p', { className: 'pc-note', dataset: { boreTurnLine: n(turn) } }, t('gear.bore.turn_line_' + shape, { deg: n(turn), deg2: n(turn + 180) }));
    };
    const core = !!window.ccPropGrid && GRID_FEATURES.has(f.type);   // 0.8 PANEL-COMPACT: these features' numbers and choices (and the name) are one property grid
    const nameIn = el('input', { type: 'text', className: 'pc-input', id: 'pc-feat-name', value: f.name, maxLength: 60 });
    nameIn.addEventListener('change', () => renameStep(f.id, nameIn.value));
    if (core && !draft) grid.push(...field(t('app.props.name'), nameIn));
    const gridOut = (key) => (core ? propGridBlock(grid, key, t('app.grid.parameters')) : [el('div', { className: 'pc-props' }, ...grid)]);
    const sketchRow = (id) => { const s = P.featureById(ctx.part, id); return [el('span', { className: 'k' }, t('app.props.sketch_row')), el('span', { className: 'v' }, s ? s.name : t('app.props.gone'))]; };
    // 0.15 MW.690: Source: the sketch's own shapes, or a picture parameter's drawing fitted into their box
    const pictureRows = (feat, grid) => {
      const pics = picList(ctx.part);
      if (!pics.length && !feat.picture) return;
      const opts = [['', t('picparam.source_sketch')], ...pics.map((p) => [p.name, t('picparam.source_pic', { name: p.name })])];
      if (feat.picture && !picByName(ctx.part, feat.picture)) opts.push([feat.picture, t('picparam.source_pic', { name: feat.picture })]);
      const sel = selectInput(opts, feat.picture || '', (v) => set(t('picparam.undo.source'), (g) => { if (v) g.picture = v; else delete g.picture; }));
      sel.dataset.picSource = feat.id;
      grid.push(...field(t('picparam.source'), sel));
      if (feat.picture) grid.push(el('span', { className: 'span pc-muted', dataset: { picSourceNote: feat.id } }, t('picparam.source_note')));
    };
    // 0.15 MW.680: Keep the removed material, on a cut. The mesh kernel keeps one solid, so the tick waits for Exact Solids and says so.
    const keepRemovedRows = (cut, grid) => {
      if (cut.op !== 'cut') return;
      const box = check(t('app.cut.keep_removed'), cut.keepRemoved === true, (v) => set(t('app.undo.keep_removed'), (g) => { if (v) g.keepRemoved = true; else delete g.keepRemoved; }));
      if (!ctx.bodiesOk && !cut.keepRemoved) box.querySelector('input').disabled = true;
      box.querySelector('input').dataset.keepRemoved = '';   // on the input: the property grid copies the control's data to its row
      grid.push(box, el('span', { className: 'span pc-muted', dataset: { keepRemovedNote: '' } }, t(ctx.bodiesOk ? 'app.cut.keep_removed_note' : 'app.cut.keep_removed_needs')));
    };
    if (f.type === 'sketch3d') {   // 0.16 MW.1469
      const dl = el('dl', { className: 'pc-dl' }), sk = r.sketch3d || f.sketch3d;
      fillDl(dl, [[t('app.props.state'), r.solve ? t(r.solve.conflicts.length ? 's3d.conflict' : r.solve.dof ? 's3d.free' : 's3d.full', { n: r.solve.conflicts.length || r.solve.dof }) : ''], [t('s3d.counts'), t(sk.splines?.length ? 's3d.counts_splines' : 's3d.counts_value', { splines: sk.splines?.length || 0, lines: sk.lines.length, points: sk.points.length, rels: sk.constraints.length }) + (sk.arcs?.length || sk.circles?.length ? ', ' + t('s3d.counts_round', { arcs: sk.arcs?.length || 0, circles: sk.circles?.length || 0 }) : '') + (sk.blends?.length ? ', ' + t('s3d.counts_blends', { blends: sk.blends.length }) : '') + (sk.meets?.length ? ', ' + t('s3d.counts_meets', { meets: sk.meets.length }) : '')]]);
      out.push(dl, el('div', { className: 'pc-actions', style: 'margin-top:.6rem' }, ctx.btn(t('s3d.edit'), () => ctx.editSketch3d(f.id), 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { s3dEditStep: '' } })));
    } else if (f.type === 'sketch') {
      const dl = el('dl', { className: 'pc-dl' });
      fillDl(dl, [[t('app.props.plane'), planeLabel(f.plane)], [t('app.props.state'), r.solve ? sketchStateWord(r.solve) : ''], [t('app.props.geometry'), t('app.props.geometry_value', { curves: f.sketch.entities.filter((e) => e.type !== 'point').length, points: S.loosePoints(f.sketch).length })], [t('app.props.relations'), f.sketch.constraints.length]]);
      out.push(dl, el('div', { className: 'pc-actions', style: 'margin-top:.6rem' }, ctx.btn(t('app.btn.edit_sketch'), () => editSketch(f.id), 'pc-btn btn-plot btn-xs-cc is-primary'), ctx.btn(t('app.btn.export_dxf'), () => ctx.exportDxf(f)), ...(f.linked || f.plane?.kind === 'round' ? [] : [ctx.btn(tw('mw1584.name'), () => ctx.movePlace(f.id), 'pc-btn btn-line btn-xs-cc')])));
      // MW.1584: a moved sketch shows its numbers; an equation can drive them as any step number
      if (f.place && !f.linked) out.push(el('div', { className: 'pc-block pc-props', dataset: { skPlaceRows: f.id } }, ...['u', 'v', 'w', 'turn'].flatMap((k) => field(tw('mw1584.prop_' + k), numInput(f.place[k], (v) => set(tw('mw1584.name'), (g) => { g.place = { ...g.place, [k]: v }; }), { min: k === 'turn' ? -36000 : -1e6, max: k === 'turn' ? 36000 : 1e6, key: f.id + '.' + PARAM_FIELD[k], kind: k === 'turn' ? 'angle' : 'length' })))));
      // 0.14 MW.551: Not pickable: stays drawn, clicks and hovering go through it; selecting it in the history still works
      out.push(el('div', { className: 'pc-block pc-props', dataset: { noPickRow: f.id } }, check(t('nopick.check'), f.nopick === true, (v) => ctx.commitView(t(v ? 'nopick.undo.set' : 'nopick.undo.clear'), () => setSketchNoPick(ctx.part.features, [f.id], v))), el('p', { className: 'pc-note' }, t('nopick.sk.note'))));
      const d = sketchDimsBlock(f);
      if (d) out.push(d);
    } else if (f.type === 'extrude') {
      grid.push(...sketchRow(f.sketch));
      pictureRows(f, grid);
      // MW.1450: New part (last in the list) is offered only while a part of an assembly is open with Edit part
      const forPart = ctx.newPartOk && f.op === 'new' && f.toPart === true;
      const opList = selectInput([['add', t('app.op.add')], ['cut', t('app.op.cut')], ['intersect', t('app.op.intersect')], ['new', t('app.op.new')], ['part', t(ctx.newPartOk ? 'mw1450.op' : 'mw1450.op_unavailable')]], forPart ? 'part' : f.op, (v) => {
        if (v === 'part' && !ctx.newPartOk) { ctx.renderAll(); status(t('mw1450.op_off'), true); return; }   // the property grid draws its own list, without disabled entries: the list goes back
        set(t('app.undo.operation'), (g) => { g.op = v === 'part' ? 'new' : v; if (v === 'part') g.toPart = true; else delete g.toPart; if (v !== 'cut' && g.end === 'through') g.end = 'blind'; });
      });
      opList.querySelector('option[value="part"]').disabled = !ctx.newPartOk;
      grid.push(...field(t('app.props.operation'), opList));
      if (forPart || !ctx.newPartOk) grid.push(el('span', { className: 'span pc-muted', dataset: { newPartNote: forPart ? 'on' : 'off' } }, t(forPart ? 'mw1450.op_note' : 'mw1450.op_off')));
      keepRemovedRows(f, grid);
      grid.push(...field(t('app.props.end'), selectInput(EXTRUDE_END_OPTIONS, f.end, (v) => set(t('app.undo.end_condition'), (g) => { g.end = v; if (['upto', 'offset'].includes(v) && !g.upto && ctx.pick?.kind === 'face' && ctx.pick.flat) g.upto = ctx.pick.ref; if (v !== 'blind') { delete g.two; delete g.taper2; } if (v !== 'blind' && v !== 'mid') delete g.twist; }))));
      if (f.end === 'blind' || f.end === 'mid') grid.push(...field(t('app.props.depth_mm'), numInput(f.depth, (v) => set(t('app.undo.depth'), (g) => { g.depth = v; }), { min: 0.000001, key: f.id + '.depth' })));
      if (f.end !== 'mid') grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
      // 0.14 MW.549: Direction: Square to the sketch, or Along a line (the same picker as a linear pattern's Direction)
      grid.push(...field(t('app.extrude.direction'), selectInput([['square', t('app.extrude.dir_square')], ['line', t('app.extrude.dir_line')], ['normal', t('app.extrude.dir_normal')], ['points', t('app.extrude.dir_points')]], f.dir ? (f.dir.kind === 'normal' || f.dir.kind === 'points' ? f.dir.kind : 'line') : 'square', (v) => set(t('app.undo.direction'), (g) => {
        if (v === 'square') { delete g.dir; delete g.depthSq; return; }
        if (v === 'normal' || v === 'points') { g.dir = { kind: v }; return; }   // 0.16 MW.1191: the face or the two points are picked in the rows below
        const own = P.indexOf(ctx.part, g.id);
        let first = null;   // start from a construction line of an earlier sketch, else its first line, else an axis
        for (const h of ctx.part.features.slice(0, own)) { if (h.type !== 'sketch' || h.id === g.sketch) continue; for (const l of h.sketch.entities) { if (l.type === 'line' && (!first || (l.construction && !first.c))) first = { kind: 'line', sketch: h.id, entity: l.id, c: !!l.construction }; } }
        if (first) delete first.c;
        g.dir = first || { kind: 'world', axis: 'x' };
      }))));
      if (f.dir) {
        if (f.dir.kind === 'normal' || f.dir.kind === 'points') ctx.DUI.dirRows(f, grid);   // 0.16 MW.1191
        else grid.push(...field(t('app.extrude.line'), dirSelect(f, 'dir')));
        grid.push(check(t('app.extrude.depth_square'), f.depthSq === true, (v) => set(t('app.undo.depth_square'), (g) => { if (v) g.depthSq = true; else delete g.depthSq; })));
        grid.push(el('span', { className: 'span pc-muted', dataset: { extrudeDirNote: '' } }, t(f.dir.kind === 'normal' ? 'app.extrude.dir_note_normal' : f.dir.kind === 'points' ? 'app.extrude.dir_note_points' : 'app.extrude.dir_note')));
      }
    } else if (f.type === 'revolve') {
      grid.push(...sketchRow(f.sketch));
      grid.push(...field(t('app.props.operation'), selectInput([['add', t('app.op.add')], ['cut', t('app.op.cut')], ['intersect', t('app.op.intersect')], ['new', t('app.op.new')]], f.op, (v) => set(t('app.undo.operation'), (g) => { g.op = v; }))));
      keepRemovedRows(f, grid);
      if (!f.end) grid.push(...field(t('app.props.angle_deg'), numInput(f.angle, (v) => set(t('app.undo.angle'), (g) => { g.angle = v; }), { min: 0.001, max: 360, key: f.id + '.angle' })));   // MW.652: with an End, design-ui.js shows the angle found
      const sk = P.featureById(ctx.part, f.sketch)?.sketch;
      if (sk) {
        const lines = sk.entities.filter((e) => e.type === 'line');
        const opts = [['', t('app.revolve.first_centerline')], ...lines.map((l, i) => [l.id, t(l.construction ? 'app.revolve.centerline_n' : 'app.revolve.line_n', { n: i + 1, id: l.id })])];
        for (const a of ['x', 'y', 'z']) opts.push(['world:' + a, t('app.revolve.world_axis', { axis: a.toUpperCase() })]);   // MW.1246
        for (const g of ctx.part.features.slice(0, P.indexOf(ctx.part, f.id))) if (g.type === 'axis') opts.push(['ref:' + g.id, t('app.revolve.axis_feature', { name: g.name })]);
        const curAx = f.axis && typeof f.axis === 'object' ? (f.axis.kind === 'ref' ? 'ref:' + f.axis.feature : f.axis.kind === 'world' ? 'world:' + f.axis.axis : 'obj') : f.axis || '';
        if (curAx === 'obj') opts.push(['obj', t('app.revolve.picked_axis')]);
        grid.push(...field(t('app.props.axis'), selectInput(opts, curAx, (v) => { if (v !== 'obj') set(t('app.undo.axis'), (g) => { g.axis = v.startsWith('ref:') ? { kind: 'ref', feature: v.slice(4) } : v.startsWith('world:') ? { kind: 'world', axis: v.slice(6) } : v || null; }); })));
      }
    } else if (f.type === 'hole') {
      if (!draft) grid.push(...sketchRow(f.sketch));
      if (!draft) grid.push(el('span', { className: 'k' }, t('app.hole.holes')), el('span', { className: 'v' }, t('app.hole.count', { n: String(r.count ?? S.loosePoints(P.featureById(ctx.part, f.sketch)?.sketch || S.newSketch()).length) })));
      const typeSel = selectInput(HOLE_TYPE_OPTIONS, f.kind, (v) => {
        if (v === 'rivetnut' && f.screw && !rivetNut(f.screw)) { ctx.renderAll(); status(t('app.hole.rivet_refused', { size: f.screw }), true); return; }   // 0.15 MW.734: the list goes back to the hole's type
        if (f.screw && SCREW_KINDS.includes(v) && v !== 'rivetnut' && !offers(v, f.screw)) { ctx.renderAll(); status(t('app.hole.no_figure', { size: f.screw }), true); return; }   // 0.15 MW.844
        set(t('app.undo.hole_type'), (g) => { if ((v === 'csink' || v === 'tapped') && !g.size) Object.assign(g, { csinkD: Math.max(12, g.d * 2), csinkAngle: 90, size: 'M6', threadDepth: null }); if (v === 'tapped' && g.screw && holeThread(g.screw)) g.size = g.screw; setHoleKind(g, v); });
      });
      grid.push(...field(t('app.hole.type'), typeSel));
      screwRows(f, grid, { field, selectInput, set });   // 0.14 MW.159: Screw size and Fit
      grid.push(...field(sizedLabel(f, 'd', t('app.hole.diameter_mm')), numInput(f.d, (v) => set(t('app.undo.diameter'), (g) => { g.d = v; typeOver(g, 'd'); }), { min: 0.000001, key: f.id + '.d' })));
      if (f.kind !== 'tapped') {   // 0.14 MW.552: Follow the part's Print clearance (a tapped hole's thread already does)
        grid.push(check(t('app.hole.follow'), f.followHole === true, (v) => set(t('app.undo.follow_hole'), (g) => { if (v) Object.assign(g, { followHole: true, holeGap: ctx.part.printClearance ?? 0 }); else { delete g.followHole; delete g.holeGap; } })));
        const gap = f.followHole === true ? f.holeGap || 0 : 0;
        if (f.followHole === true) grid.push(el('span', { className: 'span pc-muted', dataset: { holeFollowNote: '' } }, gap > 0 ? t('app.hole.follow_note', { d: String(+f.d.toFixed(4)), made: String(+(f.d + 2 * gap).toFixed(4)), gap: String(gap) }) : t('app.hole.follow_none')));
      }
      grid.push(check(t('app.hole.through_all'), f.through, (v) => set(t('app.hole.through_all'), (g) => { g.through = v; })));
      if (!f.through) grid.push(...field(sizedLabel(f, 'depth', t('app.props.depth_mm')), numInput(f.depth, (v) => set(t('app.undo.depth'), (g) => { g.depth = v; typeOver(g, 'depth'); }), { min: 0.000001, key: f.id + '.depth' })));
      if (f.kind === 'simple' || f.kind === 'tapped') {   // 0.14 MW.340 (tapped: 0.17 MW.1173): a taper, narrowing (+) or widening (−) with depth
        grid.push(...field(t('app.hole.taper'), numInput(f.taper || 0, (v) => set(t('app.hole.taper'), (g) => { if (v) g.taper = v; else delete g.taper; }), { min: -45, max: 45, key: f.id + '.taper' })));
        if (f.taper) grid.push(el('span', { className: 'span pc-muted', dataset: { holeTaperNote: '' } }, t(f.kind === 'tapped' ? 'app.hole.taper_note_tapped' : 'app.hole.taper_note')));
      }
      if (f.kind === 'cbore') {
        grid.push(...field(sizedLabel(f, 'cboreD', t('app.hole.cbore_d')), numInput(f.cboreD, (v) => set(t('app.undo.cbore_d'), (g) => { g.cboreD = v; typeOver(g, 'cboreD'); }), { min: 0.000001, key: f.id + '.cboreD' })));
        grid.push(...field(sizedLabel(f, 'cboreDepth', t('app.hole.cbore_depth')), numInput(f.cboreDepth, (v) => set(t('app.hole.cbore_depth'), (g) => { g.cboreDepth = v; typeOver(g, 'cboreDepth'); }), { min: 0.000001, key: f.id + '.cboreDepth' })));
      }
      if (f.kind === 'nut') nutRows(f, grid, { field, numInput, set, check });
      cornerRows(f, grid, { check, field, numInput, set });   // 0.15 MW.741
      boltRows(f, grid, r, draft);   // 0.15 MW.844
      farRows(f, grid, r, ctx.regen, { field, selectInput, numInput, set });   // 0.14 MW.189
      holeShapeRows(f, grid, ctx.regen, { field, selectInput, numInput, set });   // 0.15 MW.649: Print shape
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
      stepRows(f, '', grid, ph);   // 0.16 MW.1242: the spacing and size steps
      if (f.type === 'lpattern') bothRows(f, '', grid, ph);   // 0.14 MW.171
      if (f.type === 'lpattern') {   // 0.13 ORS4.28: a second direction in the same pattern (1 = off)
        grid.push(...field(t('app.pattern.count2'), numInput(f.count2 ?? 1, (v) => set(t('app.undo.count2'), (g) => {
          const n = Math.max(1, Math.min(1000, Math.round(v)));
          if (n <= 1) { dropFields(ctx.part, g, ['count2', 'spacing2', ...SECOND_FIELDS]); delete g.dir2; delete g.layerDirOwn; } else { if (!g.layerDirOwn) delete g.layerDir; followCount(g, '2', n); g.count2 = n; g.dir2 ||= { kind: 'world', axis: 'y' }; g.spacing2 ??= g.spacing; }
        }), { min: 1, max: 1000, step: 1, key: f.id + '.count2' })));
        if (f.count2 > 1) {
          grid.push(...field(t('app.pattern.direction2'), dirSelect(f, 'dir2')));
          extentRows(f, '2', grid, ph);
          stepRows(f, '2', grid, ph);   // MW.1242
          bothRows(f, '2', grid, ph);
          grid.push(el('span', { className: 'span pc-muted' }, t('app.pattern.grid_note', { n: places(f) })));
        }
      }
      layerRows(f, grid, { ...ph, status, renderAll: () => ctx.renderAll(), dirSelect });   // 0.16 MW.1020
      ringRows(f, grid, { ...ph, status, renderAll: () => ctx.renderAll() });   // 0.16 MW.1107
      angleNote(f, grid);   // 0.16 MW.1306: the angles between the copies
      sizeNote(f, grid, ph);   // MW.1242: the smallest and largest copy
      boundsRows(f, grid, ph);   // MW.1242: Keep inside a sketched outline
      patternSkip.rows(f, grid);   // 0.13 MW.5: skip single copies
    } else if (f.type === 'pointpattern') {   // 0.14 MW.540: copies at the points of a sketch
      grid.push(...seedsField(f));
      const sketches = ctx.part.features.slice(0, P.indexOf(ctx.part, f.id)).filter((g) => g.type === 'sketch');
      grid.push(...field(t('app.props.sketch_row'), selectInput(sketches.map((g) => [g.id, g.name]), f.sketch, (v) => set(t('pointpattern.undo.sketch'), (g) => { g.sketch = v; delete g.skip; delete g.moved; }))));
      grid.push(check(t('pointpattern.centers'), f.centers === true, (v) => set(t('pointpattern.centers'), (g) => { if (v) g.centers = true; else delete g.centers; delete g.skip; delete g.moved; })));
      const sf = sketches.find((g) => g.id === f.sketch);
      grid.push(el('span', { className: 'span pc-muted', dataset: { pointpatternCount: f.id } }, t('pointpattern.note', { n: sf ? patternPoints(sf.sketch, f.centers === true).length : 0 })));
      patternSkip.rows(f, grid);
      sizesRows(f, grid, { ctx, set, status });   // 0.15 MW.783: Sizes per copy
    } else if (f.type === 'mirror') {
      grid.push(...seedsField(f, true));
      grid.push(...field(t('app.mirror.plane'), planeSelect(f)));
      if (hasFaces(f)) grid.push(...mirrorFacesRows(f));
    } else if (f.type === 'fillet' || f.type === 'chamfer') {
      // 0.14 MW.136: a fillet is sized by its radius or by the width straight across the round
      const byWidth = f.type === 'fillet' && f.by === 'width';
      const full = f.type === 'fillet' && Array.isArray(f.full);   // MW.891: a Full round: faces are clicked, the radius is worked out
      if (!draft) grid.push(el('span', { className: 'span' }, edgeConvertButton(f)));   // 0.16 MW.1232
      if (f.type === 'fillet') grid.push(check(t('app.fillet.full'), full, (v) => set(t('app.fillet.full'), (g) => {
        if (v) { g.full = []; g.edges = []; delete g.keep; delete g.by; delete g.w; delete g.r2; delete g.flip; delete g.run; delete g.section; delete g.rho; delete g.weight; delete g.d2; delete g.swap; } else delete g.full;
      })));
      const second = f.type === 'fillet' && f.d2 !== undefined;   // MW.1660: what a second distance greys out
      if (second) { const c = grid.at(-1).querySelector('input'); if (c) { c.disabled = true; c.title = secondWords('app.fillet.d2_not_with'); } }
      if (full) {
        const used = ctx.regen?.results.get(f.id)?.radii || [];
        grid.push(el('span', { className: 'k' }, t('app.fillet.radius_mm')), el('span', { className: 'v', dataset: { fullRadius: f.id } }, used.length ? used.map((x) => (x.r2 !== undefined && Math.abs(x.r2 - x.r) > 5e-4 ? t('app.fillet.full_range', { a: V.fmt(x.r, 3), b: V.fmt(x.r2, 3) }) : V.fmt(x.r, 3))).join(', ') : '—'));
        grid.push(el('span', { className: 'span pc-muted' }, t('app.fillet.full_note2')));
        grid.push(el('span', { className: 'k' }, t('app.fillet.full_faces')), el('span', { className: 'v' }, String(f.full.length)));
        out.push(...gridOut('feature'));
        grid.length = 0;
        out.push(refList(f, 'full'));
      } else {
      if (f.type === 'fillet') {
        const sizeBy = selectInput([['radius', t('app.fillet.by_radius')], ['width', t('app.fillet.by_width')]], byWidth ? 'width' : 'radius', (v) => set(t('app.fillet.size_by'), (g) => {
          if (v === 'width') { delete g.keep; g.by = 'width'; g.w = +(g.r * Math.SQRT2).toFixed(3); delete g.r2; delete g.flip; }
          else { delete g.by; delete g.w; }
        }));
        if (second && !byWidth) { sizeBy.options[1].disabled = true; sizeBy.title = secondWords('app.fillet.d2_not_with'); }   // MW.1660
        grid.push(...field(t('app.fillet.size_by'), sizeBy));
      }
      const key = byWidth ? 'w' : f.type === 'fillet' ? 'r' : 'd';
      const corner = f.type === 'chamfer' && f.mode === 'corner';   // MW.769
      grid.push(...field(byWidth ? t('app.fillet.width_mm') : f.type === 'fillet' ? t('app.fillet.radius_mm') : corner && f.three ? t('app.chamfer.distance1_mm') : t('app.chamfer.distance_mm'), numInput(f[key], (v) => set(byWidth ? t('app.fillet.by_width') : f.type === 'fillet' ? t('app.props.radius') : t('app.undo.distance'), (g) => { g[key] = v; }), { min: 0.000001, key: f.id + '.' + key })));
      if (f.type === 'fillet' && !byWidth) {   // MW.1660: a second distance, and which face gets it
        const two = f.d2 !== undefined;
        const box = numInput(f.d2, (v) => set(secondWords('app.fillet.d2'), (g) => { g.d2 = v; if (sectionOf(g) === 'circular') { g.section = 'conic'; g.rho = 0.5; } }), { min: 0.000001, key: f.id + '.d2' });
        box.dataset.filletD2 = f.id;
        box.addEventListener('change', () => { if (two && /^\s*0*\s*$/.test(box.value) && !(ctx.part.params?.links || []).some((l) => l.target === f.id + '.d2')) set(secondWords('app.fillet.d2'), (g) => { delete g.d2; delete g.swap; }); });
        grid.push(...field(secondWords('app.fillet.d2'), box));
        if (two) {
          const swapBtn = ctx.btn(secondWords('app.fillet.swap'), () => set(secondWords('app.fillet.swap'), (g) => { if (g.swap) delete g.swap; else g.swap = true; }));
          swapBtn.dataset.filletSwap = f.id;
          grid.push(el('span', { className: 'span' }, swapBtn));
          grid.push(el('span', { className: 'span pc-muted', dataset: { filletD2Note: '1' } }, secondWords('app.fillet.d2_note')));
        }
      }
      if (second) grid.push(el('span', { className: 'span pc-muted', dataset: { filletD2NotWith: '1' } }, secondWords('app.fillet.d2_not_with')));
      if (f.type === 'fillet') {   // MW.1395: the round's cross section
        const section = sectionOf(f);
        const sectionSel = selectInput([['circular', t('app.fillet.section_circular')], ['conic', t('app.fillet.section_conic')], ['curvature', t('app.fillet.section_curvature')], ['tangent', t('app.fillet.section_tangent')]], section, (v) => set(t('app.fillet.section'), (g) => {
          if (v === 'circular') { delete g.section; delete g.rho; delete g.weight; } else { g.section = v; if (v === 'conic') g.rho = rhoOf(g); else delete g.rho; if (v === 'tangent') g.weight = weightOf(g); else delete g.weight; }
        }));
        if (second) { sectionSel.options[0].disabled = true; sectionSel.options[0].title = sectionSel.title = secondWords('app.fillet.d2_circular'); }
        grid.push(...field(t('app.fillet.section'), sectionSel));
        if (second) grid.push(el('span', { className: 'span pc-muted', dataset: { filletD2Circular: '1' } }, secondWords('app.fillet.d2_circular')));
        if (section === 'conic') grid.push(...field(t('app.fillet.rho'), numInput(rhoOf(f), (v) => set(t('app.fillet.rho'), (g) => { g.rho = rhoOf({ rho: v }); }), { min: RHO_MIN, max: RHO_MAX, key: f.id + '.rho' })));
        if (section === 'tangent') {   // MW.1525
          grid.push(...field(t('app.fillet.weight'), numInput(weightOf(f), (v) => set(t('app.fillet.weight'), (g) => { g.weight = weightOf({ weight: v }); }), { min: WEIGHT_MIN, max: WEIGHT_MAX, key: f.id + '.weight' })));
          const most = ctx.regen?.results.get(f.id)?.weightHeld;
          if (most) grid.push(el('span', { className: 'span pc-muted', dataset: { weightHeld: '1' } }, t('app.fillet.weight_held', { max: V.fmt(Math.floor(most * 100 + 1e-6) / 100, 2) })));
        }
        if (section !== 'circular') grid.push(el('span', { className: 'span pc-muted' }, t('app.fillet.section_note')));
      }
      const rimResult = f.type === 'fillet' ? ctx.regen?.results.get(f.id) : null;   // MW.1668: the corners where two picked edges meet
      if (f.type === 'fillet' && (rimResult?.rimInside || rimResult?.rimOutside || f.corners)) {
        const pick = selectInput([['auto', rimWords('ui.rimcorner.auto')], ['swept', rimWords('ui.rimcorner.swept')]], f.corners === 'swept' ? 'swept' : 'auto', (v) => set(rimWords('app.rimcorner.undo'), (g) => { if (v === 'swept') g.corners = 'swept'; else delete g.corners; }));
        pick.dataset.rimCorners = f.id;
        grid.push(...field(rimWords('ui.rimcorner.label'), pick));
        grid.push(el('span', { className: 'span pc-muted' }, rimWords('ui.rimcorner.note')));
      }
      if (f.type === 'fillet' && !byWidth && typeof f.r2 !== 'number') {   // MW.895: a round past the narrow face beside its edge
        grid.push(check(t('app.fillet.keep'), f.keep === true, (v) => set(t('app.fillet.keep'), (g) => { if (v) g.keep = true; else delete g.keep; })));
        if (second) { const c = grid.at(-1).querySelector('input'); if (c && !f.keep) c.disabled = true; }
        grid.push(el('span', { className: 'span pc-muted' }, t('app.fillet.keep_note')));
      }
      if (byWidth) {
        grid.push(el('span', { className: 'span pc-muted' }, t('app.fillet.width_note')));
        for (const { k, r } of ctx.regen?.results.get(f.id)?.radii || []) grid.push(el('span', { className: 'k' }, t('app.fillet.edge_n', { n: k + 1 })), el('span', { className: 'v' }, t('app.fillet.radius_used', { r: V.fmt(r, 3) })));
      }
      grid.push(el('span', { className: 'k' }, corner ? t('app.chamfer.corners') : t('app.fillet.edges')), el('span', { className: 'v' }, String(corner ? f.corners?.length || 0 : f.edges.length)));
      if (!corner) {   // MW.817: it takes more edges than were picked, so the panel says which
        grid.push(check(t('app.fillet.run'), f.run === true, (v) => set(t('app.fillet.run'), (g) => { if (v) g.run = true; else delete g.run; })));
        grid.push(el('span', { className: 'span pc-muted' }, t('app.fillet.run_note')));
      }
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(corner ? cornerList(f) : refList(f, 'edges'));
      if (!corner && ctx.mode === 'pick' && ctx.editing === f.id) out.push(faceClickRow(), ...sheetCornerRows());   // MW.653, MW.1578
      }
    } else if (f.type === 'shell') {
      grid.push(...field(t('app.shell.wall_mm'), numInput(f.t, (v) => set(t('app.undo.wall'), (g) => { g.t = v; }), { min: 0.000001, key: f.id + '.t' })));
      grid.push(check(t('app.shell.outward'), f.outward, (v) => set(t('app.undo.shell_direction'), (g) => { g.outward = v; })));
      grid.push(...followRows(f, { check, set, part: () => ctx.part }));   // ORS4.29
      grid.push(el('span', { className: 'k' }, t('app.shell.open_faces')), el('span', { className: 'v' }, String(f.faces.length)));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(refList(f, 'faces'));
      out.push(wallList(f));   // 0.15 MW.894
    } else if (f.type === 'shape') {   // 0.13 MW.17: ready shapes
      grid.push(...field(t('app.props.operation'), selectInput([['add', t('app.op.add')], ['cut', t('app.op.cut')], ['intersect', t('app.op.intersect')], ['new', t('app.op.new')]], f.op, (v) => set(t('app.undo.operation'), (g) => { g.op = v; }))));
      grid.push(...field(t('shape.ui.plane'), shapePlaneSelect(f)));
      grid.push(...field(t('shape.ui.at_u'), numInput(f.at[0], (v) => set(t('shape.undo.at'), (g) => { g.at = [v, g.at[1]]; }), { key: null })));
      grid.push(...field(t('shape.ui.at_v'), numInput(f.at[1], (v) => set(t('shape.undo.at'), (g) => { g.at = [g.at[0], v]; }), { key: null })));
      grid.push(...field(t('shape.field.angle'), numInput(f.angle, (v) => set(t('shape.undo.at'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
      const later = SHAPE_KINDS_17.includes(f.kind) || f.kind === 'dome';   // 0.14 MW.166
      if (f.kind === 'pyramid') grid.push(...field(t('shape.ui.base'), selectInput([['polygon', t('shape.ui.base_polygon')], ['rect', t('shape.ui.base_rect')]], f.base, (v) => set(t('shape.undo.kind'), (g) => { g.base = v; }))));
      if (f.kind === 'dome') grid.push(...field(t('shape.ui.form'), selectInput(DOME_FORMS.map((k) => [k, t('shape.ui.form_' + k)]), domeForm(f), (v) => {   // 0.16 MW.1138: a form the height does not fit is refused in words
        const why = shapeProblem({ ...f, form: v });
        if (why) { ctx.renderAll(); status(t(why)); return; }
        set(t('shape.undo.kind'), (g) => { g.form = v; });
      })));
      if (f.kind === 'tube') {   // 0.15 MW.667: the outside and inside profiles; an inside size that no longer fits is made to fit, and said
        const profile = (changes) => {
          const c = { ...f, ...changes };
          // 0.16 MW.1026: a polygon outside starts with 6 sides; a polygon's count and the rounded ends go with what needs them
          if (tubeOuter(c) === 'poly' && c.sides === undefined) c.sides = changes.sides = 6;
          const dropEnds = c.roundEnds === true && !tubeEndsAllowed(c);
          if (dropEnds) delete c.roundEnds;
          // 0.17 MW.1184: an ellipse or slot is sized by length and width and its inside is Same or None
          if (tubeOval(c)) { if (!['same', 'none'].includes(tubeInner(c))) c.inner = changes.inner = 'same'; }
          if (!['same', 'none'].includes(tubeInner(c)) && (!(c.bore > 0) || ['shape.err.tube_inside', 'shape.err.tube_thin'].includes(shapeProblem(c)))) { c.bore = changes.bore = tubeFitBore(c); }
          const why = shapeProblem(c);
          if (why) { ctx.renderAll(); status(t(why, shapeProblemVars(c))); return; }
          const fitted = changes.bore !== undefined && f.bore > 0 && changes.bore !== f.bore;
          set(t('shape.undo.kind'), (g) => { Object.assign(g, changes); if (g.inner === 'same') delete g.inner; if (tubeOuter(g) !== 'poly') delete g.sides; if (tubeInner(g) !== 'poly') delete g.boreSides; if (tubeOval(g)) { delete g.across; delete g.corner; } else { delete g.length; delete g.width; } if (dropEnds) delete g.roundEnds; });
          if (fitted) status(t('shape.ui.bore_fitted', { e: changes.bore }));
          if (dropEnds) status(t('shape.ui.round_ends_removed'));
        };
        grid.push(...field(t('shape.ui.outer'), selectInput(TUBE_OUTERS.map((k) => [k, t('shape.ui.profile.' + k)]), tubeOuter(f), (v) => {
          const size = tubeOuterSize(f);   // the outside keeps its size
          const width = f.width > 0 && f.width <= size ? f.width : +(size * 0.6).toPrecision(3);
          profile({ outer: v, ...(v === 'round' ? { diameter: size } : TUBE_OVALS.includes(v) ? { length: size, width } : { across: size }) });
        })));
        grid.push(...field(t('shape.ui.inner'), selectInput((tubeOval(f) ? ['same', 'none'] : TUBE_INNERS).map((k) => [k, t('shape.ui.profile.' + k)]), tubeInner(f), (v) => profile({ inner: v }))));
      }
      // a new kind's size that would not make the shape is refused in words and the part keeps the size it had
      const size = (k) => (v) => {
        let why = later ? shapeProblem({ ...f, [k]: v }) : null;
        if (!why && f.kind === 'tube' && !tubeProfiled(f) && (k === 'wall' || k === 'diameter') && (k === 'wall' ? v : f.wall) < TUBE_LEAST_WALL - 1e-9) why = 'shape.err.tube_thin';
        if (why) { ctx.renderAll(); status(t(why, shapeProblemVars({ ...f, [k]: v }))); return; }
        set(t('shape.undo.kind'), (g) => { g[k] = v; });
      };
      for (const k of shapeFields(f)) {
        const sides = f.kind === 'tube' && (k === 'sides' || k === 'boreSides');   // 0.16 MW.1026: whole numbers; a polygon inside that names none shows the count it has
        const value = !sides ? f[k] ?? 0 : f[k] ?? tubeSpecs(f)[k === 'sides' ? 'outer' : 'inner'].n;
        grid.push(...field(t('shape.field.' + shapeFieldKey(f.kind, k, f)), numInput(value, size(k), sides ? { min: null, kind: 'count', key: f.id + '.' + k } : { min: shapeZeroOk(f.kind, k) ? 0 : 0.000001, key: f.id + '.' + k })));
        if (k === 'across' && tubeOuter(f) === 'poly') {   // read only: the diameter over the corners
          const corners = +(f.across / Math.cos(Math.PI / (f.sides ?? 6))).toPrecision(6);
          grid.push(el('span', { className: 'k' }, t('shape.ui.across_corners')), el('span', { className: 'v', dataset: { acrossCorners: String(corners) } }, t('shape.ui.millimeters', { e: corners })));
        }
      }
      if (f.kind === 'box') grid.push(check(t('shape.ui.centred'), f.centred !== false, (v) => set(t('shape.undo.centred'), (g) => { g.centred = v; })));
      // 0.14 MW.458: a frame, rounded uprights, a slice by angle, a hollow torus. Each is one undo step; a size that cannot work is refused in words and kept as it was.
      const opt = (k, key, lo, hi, dflt) => grid.push(...field(t('shape.field.' + key), numInput(f[k] ?? dflt, (v) => {
        const why = shapeProblem({ ...f, [k]: v });
        if (why) { ctx.renderAll(); status(t(why)); return; }
        set(t('shape.undo.kind'), (g) => { g[k] = v; if (k === 'sweep' && v >= 360) delete g.roundEnds; });   // a whole ring has no ends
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
      let endsNote = null;
      if (f.kind === 'tube') {   // 0.16 MW.1026: half-round ends on a round tube cut by angle
        const allowed = tubeEndsAllowed(f) && shapeSweep(f) < 360;
        const row = check(t('shape.ui.round_ends'), f.roundEnds === true && allowed, (v) => {
          const why = shapeProblem({ ...f, roundEnds: v });
          if (why) { ctx.renderAll(); status(t(why)); return; }
          set(t('shape.undo.kind'), (g) => { if (v) g.roundEnds = true; else delete g.roundEnds; });
        });
        const box = row.matches?.('input') ? row : row.querySelector('input');
        box.disabled = !allowed;
        box.dataset.roundEnds = '';
        grid.push(row);
        if (!allowed) endsNote = el('p', { className: 'pc-note', dataset: { roundEndsOff: '' } }, t('shape.ui.round_ends_off'));
      }
      if (f.kind === 'torus') { opt('wall', 'wall', 0, 10000000, 0); opt('tubeSweep', 'tube_sweep', 0.000001, 360, shapeTubeSweep(f)); opt('tubeStart', 'tube_start', -3600, 3600, 0); }   // i18n-ignore: key suffix for t('shape.ui.' + key), not a label (scanner misread)
      if (shapeFlareKind(f)) {   // 0.16 MW.1049: foot and top flares (part of the shape; nothing is written while both are 0)
        grid.push(el('span', { className: 'k', dataset: { flareHead: '' } }, t('shape.flare.head')), el('span', { className: 'v' }));
        for (const w of ['foot', 'top']) {
          const k = w + 'Flare', kk = k + 'Kind', kh = k + 'Height', size = f[k] ?? 0, chamfer = f[kk] === 'chamfer';
          const trySet = (field, v, apply) => {
            const why = shapeProblem({ ...f, [field]: v });
            if (why) { ctx.renderAll(); status(t(why)); return; }
            set(t('shape.undo.kind'), apply);
          };
          grid.push(...field(t('shape.field.' + w + '_flare'), numInput(size, (v) => trySet(k, v, (g) => { if (v > 0) g[k] = v; else { delete g[k]; delete g[kk]; delete g[kh]; } }), { min: 0, max: FLARE_MAX, key: f.id + '.' + k })));
          if (!(size > 0)) continue;
          grid.push(...field(t('shape.field.flare_kind'), selectInput([['round', t('shape.field.flare_round')], ['chamfer', t('shape.field.flare_chamfer')]], chamfer ? 'chamfer' : 'round', (v) => trySet(kk, v, (g) => { if (v === 'chamfer') g[kk] = 'chamfer'; else { delete g[kk]; delete g[kh]; } }))));
          if (chamfer) grid.push(...field(t('shape.field.flare_height'), numInput(f[kh] ?? size, (v) => trySet(kh, v, (g) => { g[kh] = v; }), { min: 0.000001, max: FLARE_MAX, key: f.id + '.' + kh })));
        }
      }
      if (f.kind !== 'sphere' && f.kind !== 'torus' && f.kind !== 'ellipsoid') grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note', dataset: { shapeVolume: String(shapeVolume(f)) } }, t('shape.ui.volume', { e: (+shapeVolume(f).toPrecision(12)).toLocaleString('en-US', { maximumFractionDigits: 6 }) })));
      if (f.kind === 'tube' && tubeInner(f) !== 'none' && (tubeInner(f) !== 'same' || tubeProfiled(f)) && !shapeProblem(f)) out.push(el('p', { className: 'pc-note', dataset: { tubeWall: String(tubeWall(f)) } }, t('shape.ui.thinnest', { e: +tubeWall(f).toPrecision(6) })));   // 0.15 MW.667
      if (endsNote) out.push(endsNote);
      out.push(el('p', { className: 'pc-note' }, t(f.kind === 'dome' ? 'shape.ui.note_dome' : later ? 'shape.ui.note_more' : 'shape.ui.note')));
      if (shapeHasFlare(f)) out.push(el('p', { className: 'pc-note', dataset: { flareNote: '' } }, t('shape.ui.flare_note')));
      if (tubeOval(f) && tubeInner(f) !== 'none') out.push(el('p', { className: 'pc-note', dataset: { flareSolidOnly: '' } }, t('shape.ui.oval_flare_off')));
      if ((later && !tubeExact(f)) || usesShape41({ features: [f] }) || shapeHasFlare(f)) out.push(el('p', { className: 'pc-note' }, t('shape.ui.mesh_note')));
      if (f.op === 'new') out.push(el('p', { className: 'pc-note' }, t('shape.ui.new_body_note')));
      if ((f.op === 'cut' || f.op === 'intersect') && ctx.combinePreviewOn !== false) out.push(el('p', { className: 'pc-note', dataset: { shapePreviewNote: f.op } }, t('ui.shape.preview_note')));   // 0.16 MW.1152
    } else if (f.type === 'tabslot') {   // 0.15 MW.753
      const num = (v) => String(+Number(v).toFixed(3));
      const row = (k, labelKey, opts) => grid.push(...field(t(labelKey), numInput(f[k], (v) => set(t('tabslot.undo.size'), (g) => { g[k] = v; }), { ...opts, key: f.id + '.' + k })));
      const finger = isFinger(f);   // 0.15 MW.857: Style: Finger joint
      const style = selectInput(TAB_STYLES.map((k) => [k, t('tabslot.ui.style.' + k)]), finger ? 'finger' : 'tab', (v) => set(t('tabslot.field.style'), (g) => {
        if (v === 'finger') { g.style = 'finger'; g.count = Math.max(2, g.count); } else delete g.style;
      }));
      style.dataset.tabsStyle = '1';
      grid.push(...field(t('tabslot.field.style'), style));
      ['a', 'b'].forEach((side, i) => grid.push(el('span', { className: 'k' }, t((finger ? 'tabslot.ui.finger_face_' : 'tabslot.ui.face_') + side)), el('span', { className: 'v', dataset: { tabsFace: side, name: f.faces[i]?.name || '' } }, faceWords(f.faces[i]?.name || ''))));
      const byWords = { count: finger ? 'tabslot.ui.fingers_count' : 'tabslot.ui.layout.count', spacing: finger ? 'tabslot.ui.fingers_width' : 'tabslot.ui.layout.spacing' };
      const layout = selectInput(TAB_LAYOUTS.map((k) => [k, t(byWords[k])]), f.layout, (v) => set(t('tabslot.undo.layout'), (g) => { g.layout = v; }));
      layout.dataset.tabsLayout = '1';
      grid.push(...field(t('tabslot.ui.layout'), layout));
      if (f.layout === 'count') row('count', finger ? 'tabslot.ui.fingers_count' : 'tabslot.field.count', { min: finger ? 2 : 1, max: MAX_TABS, step: 1 });
      else row('spacing', finger ? 'tabslot.ui.fingers_width' : 'tabslot.field.spacing', { min: 0.000001 });
      if (!finger) {
        row('length', 'tabslot.ui.length', { min: 0 });
        row('margin', 'tabslot.field.margin', { min: 0 });
      }
      row('gap', 'tabslot.field.gap', { min: 0 });
      row('relief', 'tabslot.field.relief', { min: 0 });
      out.push(...gridOut('feature'));
      grid.length = 0;
      const ti = ctx.regen?.results?.get(f.id)?.info;
      if (r.status === 'ok' && ti?.style === 'finger') out.push(el('p', { className: 'pc-note', dataset: { tabsCount: String(ti.count), tabsLength: String(ti.len), tabsJoint: String(ti.L), tabsA: String(ti.tA), tabsB: String(ti.tB) } }, t('tabslot.ui.finger_facts', { n: ti.count, len: num(ti.len), joint: num(ti.L), na: Math.ceil(ti.count / 2), nb: Math.floor(ti.count / 2), a: num(ti.tA), b: num(ti.tB) })));
      if (r.status === 'ok' && ti?.centers) out.push(el('p', { className: 'pc-note', dataset: { tabsCount: String(ti.count), tabsLength: String(ti.len), tabsJoint: String(ti.L), tabsA: String(ti.tA), tabsB: String(ti.tB) } }, t('tabslot.ui.facts', { n: ti.count, len: num(ti.len), joint: num(ti.L), a: num(ti.tA), b: num(ti.tB), sw: num(ti.len + 2 * ti.gap), sh: num(ti.tA + 2 * ti.gap) })));
      out.push(el('p', { className: 'pc-note' }, t(finger ? 'tabslot.ui.finger_note' : 'tabslot.ui.note')));
      const swap = ctx.btn(t('tabslot.ui.swap'), () => set(t('tabslot.undo.swap'), (g) => { g.faces.reverse(); }));
      swap.dataset.tabsSwap = '1';
      const dxf = ctx.btn(t('tabslot.ui.dxf'), () => document.querySelector('[data-cmd="export-flat-dxf"]')?.click());
      dxf.dataset.tabsDxf = '1';
      dxf.disabled = r.status !== 'ok';
      out.push(el('div', { className: 'pc-actions' }, swap, dxf));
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
      grid.push(...field(t('boxlid.ui.style'), greyOptions(selectInput(BOXLID_STYLES.map((k) => [k, t('boxlid.ui.style.' + k)]), f.style, (v) => set(t('boxlid.undo.style'), (g) => {
        g.style = v;
        for (const k of ['pitch', 'threadDepth', 'turns', 'ring', 'ringWall', 'grip', 'flats', 'notches', 'notchW', 'notchD']) delete g[k];   // 0.14 MW.462: the screw fields only live with the screw style
        if (!CAP_STYLES.includes(v)) for (const k of CAP_ALL_KEYS) delete g[k];
        else { g.posts = 0; g.mounts = []; delete g.latch; delete g.stack; for (const k of ['lugs', 'lugW', 'lugH', 'lugD']) if (v !== 'bayonet') delete g[k]; }   // 0.15: a cap takes no posts, mounts, latches or tray
        if (v === 'screw') { g.posts = 0; g.mounts = []; }   // a screw-in lid takes no posts or mounts (the note under the properties says so)
        for (const k of [...SNAP_KEYS, ...SLIDE_KEYS, ...SLIDEOVER_KEYS]) delete g[k];   // 0.15 MW.644, MW.1018
        if (!SEAL_STYLES.includes(v)) for (const k of ['seal', ...SEAL_KEYS]) delete g[k];
        if (v === 'snap' && g.depth === 4 && g.height - g.floor >= 8) g.depth = 8;   // a longer skirt bends more easily (the note under the properties says so)
        if (v === 'slide' || v === 'slideover') g.posts = 0;   // the posts would stand in the way of the plate
        if (v === 'slideover') g.radius = 0;   // MW.1018: square corners only
      })), f, (v) => ({ style: v }))));
      grid.push(...field(t('boxlid.field.thick'), numInput(f.thick, (v) => set(t('boxlid.undo.size'), (g) => { g.thick = v; }), { min: 0.000001, key: f.id + '.thick' })));
      if (f.style !== 'flat' && f.style !== 'screw' && f.style !== 'slide' && f.style !== 'slideover' && !CAP_STYLES.includes(f.style)) grid.push(...field(t(f.style === 'snap' ? 'boxlid.ui.skirt_length' : 'boxlid.field.depth'), numInput(f.depth, (v) => set(t('boxlid.undo.size'), (g) => { g.depth = v; }), { min: 0.000001, key: f.id + '.depth' })));
      if (CAP_STYLES.includes(f.style) && sizesMode) {   // 0.15: the screw-on and bayonet caps and their tether
        const d = (k) => f[k] ?? CAP_DEFAULTS[k], put = (k) => (v) => set(t('boxlid.undo.cap'), (g) => { g[k] = v; });
        const num = (k, key, min) => grid.push(...field(t('boxlid.field.' + key), numInput(d(k), put(k), { min, key: f.id + '.' + k })));
        if (f.style === 'screwcap') {
          const cf = capFacts(f);
          grid.push(...field(t('boxlid.field.pitch'), numInput(f.pitch ?? cf?.pitch ?? 3, put('pitch'), { min: 0.000001, key: f.id + '.pitch' })));
          grid.push(...field(t('boxlid.field.thread_depth'), numInput(f.threadDepth ?? cf?.depth ?? 0.9, put('threadDepth'), { min: 0.000001, key: f.id + '.threadDepth' })));
          grid.push(...field(t('boxlid.ui.turns'), numInput(d('turns'), put('turns'), { min: 0.5, key: null })));
        } else {
          grid.push(...field(t('boxlid.ui.lugs'), selectInput(CAP_LUGS.map((k) => [String(k), String(k)]), String(d('lugs')), (v) => put('lugs')(Number(v)))));
          num('lugW', 'lug_w', 0.000001); num('lugH', 'lug_h', 0.000001); num('lugD', 'lug_d', 0.000001);
        }
        grid.push(...field(t('boxlid.ui.grip'), selectInput(BOXLID_GRIPS.map((k) => [k, t('boxlid.ui.grip.' + k)]), d('grip'), (v) => set(t('boxlid.undo.cap'), (g) => { g.grip = v; if (v !== 'notches') for (const k of ['notches', 'notchW', 'notchD']) delete g[k]; }))));
        if (d('grip') === 'flats') grid.push(...field(t('boxlid.ui.flats'), numInput(d('flats'), (v) => set(t('boxlid.undo.cap'), (g) => { g.flats = Math.max(3, Math.min(24, Math.round(v))); }), { min: 3, max: 24, key: null })));
        if (d('grip') === 'notches') {   // 0.16: finger notches (the numbers are plain, as the flats count is)
          const cf = capFacts(f), rim = cf ? cf.capOutside / 2 : f.length / 2, nf = (k, key, lo, v) => grid.push(...field(t(key), numInput(v, (x) => set(t('boxlid.undo.cap'), (g) => { g[k] = k === 'notches' ? Math.max(3, Math.min(48, Math.round(x))) : x; }), { min: lo, max: k === 'notches' ? 48 : undefined, key: null })));
          nf('notches', 'boxlid.ui.notches', 3, f.notches ?? defaultNotches(rim)); nf('notchW', 'boxlid.ui.notch_w', 0.000001, f.notchW ?? NOTCH_DEFAULTS.notchW); nf('notchD', 'boxlid.ui.notch_d', 0.000001, f.notchD ?? NOTCH_DEFAULTS.notchD);
        }
        grid.push(check(t('boxlid.ui.tether'), !!f.tether, (v) => set(t('boxlid.undo.tether'), (g) => { for (const k of ['tether', ...TETHER_KEYS]) delete g[k]; if (v) g.tether = true; })));
        if (f.tether) { num('tetherLen', 'tether_len', 0); num('tetherW', 'tether_w', 0.000001); num('tetherT', 'tether_t', 0.000001); }
      }
      if (f.style === 'screw') {   // 0.14 MW.462: the screw-in lid's thread, open ring and grip
        let sf = null; try { sf = sizesMode ? boxlidFacts(f).screw : null; } catch { sf = null; }   // the numbers in use (the automatic pitch and depth show here)
        const sw = screwOf(f), put = (k) => (v) => set(t('boxlid.undo.screw'), (g) => { g[k] = v; });
        grid.push(...field(t('boxlid.field.pitch'), numInput(f.pitch ?? sf?.pitch ?? 3, put('pitch'), { min: 0.000001, key: f.id + '.pitch' })));
        grid.push(...field(t('boxlid.field.thread_depth'), numInput(f.threadDepth ?? sf?.depth ?? 0.9, put('threadDepth'), { min: 0.000001, key: f.id + '.threadDepth' })));
        grid.push(...field(t('boxlid.ui.turns'), numInput(sw.turns, put('turns'), { min: 0.5, key: null })));
        grid.push(check(t('boxlid.ui.ring'), !!f.ring, put('ring')));
        if (f.ring) grid.push(...field(t('boxlid.field.ring_wall'), numInput(sw.ringWall, put('ringWall'), { min: 0.000001, key: f.id + '.ringWall' })));
        grid.push(...field(t('boxlid.ui.grip'), selectInput(BOXLID_GRIPS.map((k) => [k, t('boxlid.ui.grip.' + k)]), sw.grip, (v) => set(t('boxlid.undo.screw'), (g) => { g.grip = v; if (v !== 'notches') for (const k of ['notches', 'notchW', 'notchD']) delete g[k]; }))));
        if (sw.grip === 'flats') grid.push(...field(t('boxlid.ui.flats'), numInput(sw.flats, (v) => set(t('boxlid.undo.screw'), (g) => { g.flats = Math.max(3, Math.min(24, Math.round(v))); }), { min: 3, max: 24, key: null })));
        if (sw.grip === 'notches') {
          const nf = (k, key, lo, v) => grid.push(...field(t(key), numInput(v, (x) => set(t('boxlid.undo.screw'), (g) => { g[k] = k === 'notches' ? Math.max(3, Math.min(48, Math.round(x))) : x; }), { min: lo, max: k === 'notches' ? 48 : undefined, key: null })));
          nf('notches', 'boxlid.ui.notches', 3, f.notches ?? defaultNotches(f.length / 2)); nf('notchW', 'boxlid.ui.notch_w', 0.000001, f.notchW ?? NOTCH_DEFAULTS.notchW); nf('notchD', 'boxlid.ui.notch_d', 0.000001, f.notchD ?? NOTCH_DEFAULTS.notchD);
        }
      }
      if (f.style === 'snap') {   // 0.15 MW.644: the bead and the skirt
        const sn = snapOf(f), put = (k) => (v) => set(t('boxlid.undo.snap'), (g) => { g[k] = v; });
        grid.push(...field(t('boxlid.field.bead'), numInput(sn.bead, put('bead'), { min: 0.000001, key: f.id + '.bead' })));
        grid.push(...field(t('boxlid.field.skirt_wall'), numInput(sn.skirtWall, put('skirtWall'), { min: 0.000001, key: f.id + '.skirtWall' })));
      }
      if (f.style === 'slide') {
        boxlidClickStrings();   // 0.16 MW.1696
        const sl = slideOf(f), put = (k) => (v) => set(t('boxlid.undo.slide'), (g) => { g[k] = v; });
        grid.push(...field(t('boxlid.field.groove'), numInput(sl.groove, put('groove'), { min: 0.000001, key: f.id + '.groove' })));
        grid.push(check(t('boxlid.ui.click'), sl.click, put('click')));
        // 0.16 MW.1696: a click at each divider across the slide; off writes no key. Greyed (with why) until there is such a divider.
        const each = check(t('boxlid.ui.click_each'), sl.clickEach, (v) => set(t('boxlid.undo.slide'), (g) => { if (v) g.clickEach = true; else delete g.clickEach; }));
        const across = sizesMode && (f.cellsL ?? 1) > 1, box = each.querySelector?.('input');
        if (box) { box.dataset.boxlidClickEach = ''; if (!across && !sl.clickEach) { box.disabled = true; each.title = t('boxlid.ui.click_each_need'); } }
        grid.push(each);
      }
      if (f.style === 'slideover') {   // 0.16 MW.1018
        const so = slideOverOf(f), put = (k) => (v) => set(t('boxlid.undo.slide'), (g) => { g[k] = v; });
        grid.push(...field(t('boxlid.field.groove'), numInput(so.groove, put('groove'), { min: 0.000001, key: f.id + '.groove' })));
        grid.push(...field(t('boxlid.field.skirt_wall'), numInput(so.skirtWall, put('skirtWall'), { min: 0.000001, key: f.id + '.skirtWall' })));
      }
      if (SEAL_STYLES.includes(f.style)) {
        grid.push(greyTick(check(t('boxlid.ui.seal'), !!f.seal, (v) => set(t('boxlid.undo.seal'), (g) => { for (const k of ['seal', ...SEAL_KEYS]) delete g[k]; if (v) g.seal = true; })), f, 'seal'));
        if (f.seal) {
          const se = sealOf(f), put = (k) => (v) => set(t('boxlid.undo.seal'), (g) => { g[k] = v; });
          // 0.16 MW.1569: what seals it: a bought cord, or a ring that is printed beside the box
          grid.push(...field(t('boxlid.ui.seal_kind'), selectInput(['cord', 'ring'].map((k) => [k, t('boxlid.ui.seal_kind.' + k)]), isGasket(f) ? 'ring' : 'cord', (v) => set(t('boxlid.undo.seal'), (g) => {
            for (const k of ['sealKind', ...CORD_KEYS, ...RING_KEYS]) delete g[k];
            if (v === 'ring') g.sealKind = 'ring';
          }))));
          if (isGasket(f)) {
            const ro = ringOf(f);
            for (const [k, key, min, max] of [['grooveW', 'groove_w', 0.1], ['grooveD', 'groove_d', 0.1], ['gasketH', 'gasket_h', 0.1], ['gasketPlay', 'gasket_play', 0, 0.5]]) grid.push(...field(t('boxlid.field.' + key), numInput(ro[k], put(k), { min, max, key: f.id + '.' + k })));
          } else {
          grid.push(...field(t('boxlid.field.cord'), numInput(se.cord, put('cord'), { min: 0.1, key: f.id + '.cord' })));
          grid.push(...field(t('boxlid.field.squeeze'), numInput(se.squeeze, put('squeeze'), { min: 5, max: 40, key: f.id + '.squeeze' })));
          grid.push(...field(t('boxlid.field.fill'), numInput(se.fill, put('fill'), { min: 40, max: 95, key: f.id + '.fill' })));
          }
        }
      }
      if (sizesMode) {   // 0.15 MW.740: latches and stacking; a style that cannot take them says so in words when ticked
        const tick = (key, keys, label) => { const c = check(label, !!f[key], (v) => set(t('boxlid.undo.' + key), (g) => { for (const k of [key, ...keys]) delete g[k]; if (v) g[key] = true; })); c.dataset.boxlidTick = key; grid.push(greyTick(c, f, key)); };
        if (f.latch || LATCH_STYLES.includes(f.style)) tick('latch', LATCH_KEYS, t('boxlid.ui.latch'));
        if (f.latch) {
          const l = latchOf(f), put = (k) => (v) => set(t('boxlid.undo.latch'), (g) => { g[k] = v; });
          if (!lidsSeparate(f)) {   // 0.16 MW.1102: separate lids carry one latch on the free long side
          grid.push(...field(t('boxlid.ui.latch_sides'), selectInput(LATCH_SIDES.map((k) => [k, t('boxlid.ui.latch_sides.' + k)]), l.latchSides, put('latchSides'))));
          grid.push(...field(t('boxlid.ui.latch_count'), selectInput([[2, 'two'], [1, 'one']].map(([v, k]) => [String(v), t('boxlid.ui.latch_count.' + k)]), String(l.latchCount), (v) => put('latchCount')(+v))));
          }
          grid.push(...field(t('boxlid.field.latch_width'), numInput(l.latchWidth, put('latchWidth'), { min: 1, key: f.id + '.latchWidth' })));
          grid.push(...field(t('boxlid.field.latch_length'), numInput(l.latchLength, put('latchLength'), { min: 0.000001, key: f.id + '.latchLength' })));
          grid.push(...field(t('boxlid.field.latch_thick'), numInput(l.latchThick, put('latchThick'), { min: 0.4, key: f.id + '.latchThick' })));
          grid.push(...field(t('boxlid.field.latch_catch'), numInput(l.latchCatch, put('latchCatch'), { min: 0.000001, key: f.id + '.latchCatch' })));
          grid.push(...field(t('boxlid.field.latch_allow'), numInput(l.latchAllow, put('latchAllow'), { min: 0, max: 100, key: f.id + '.latchAllow' })));
        }
        if (f.stack || (f.style !== 'slide' && f.style !== 'slideover' && !CAP_STYLES.includes(f.style))) tick('stack', STACK_KEYS, t('boxlid.ui.stack'));
        if (f.stack) {
          const s = stackOf(f), put = (k) => (v) => set(t('boxlid.undo.stack'), (g) => { g[k] = v; });
          grid.push(...field(t('boxlid.field.stack_depth'), numInput(s.stackDepth, put('stackDepth'), { min: 0.4, max: 100, key: f.id + '.stackDepth' })));
          grid.push(...field(t('boxlid.field.stack_gap'), numInput(s.stackGap, put('stackGap'), { min: 0, max: 5, key: f.id + '.stackGap' })));
        }
      }
      grid.push(...field(t('boxlid.ui.fit'), selectInput([...Object.keys(BOXLID_FITS), 'custom'].map((k) => [k, t('boxlid.ui.fit.' + k)]), fitOf(f.clearance), (v) => { if (v !== 'custom') set(t('boxlid.undo.fit'), (g) => { g.clearance = BOXLID_FITS[v]; }); })));
      grid.push(...field(t('boxlid.field.clearance'), numInput(f.clearance, (v) => set(t('boxlid.undo.fit'), (g) => { g.clearance = v; }), { min: 0, key: f.id + '.clearance' })));
      grid.push(...field(t('boxlid.field.gap'), numInput(f.gap, (v) => set(t('boxlid.undo.size'), (g) => { g.gap = v; }), { min: 0, key: f.id + '.gap' })));
      if (sizesMode) cellsRows(f, grid, { field, selectInput, numInput, set, check });   // MW.908
      if (sizesMode) {   // 0.13 MW.94: screw posts and board mounts
        grid.push(...field(t('boxlid.ui.posts'), greyOptions(selectInput(BOXLID_POSTS.map((k) => [String(k), k ? t('boxlid.ui.posts.n', { n: k }) : t('boxlid.ui.posts.none')]), String(f.posts | 0), (v) => set(t('boxlid.undo.posts'), (g) => { g.posts = +v; })), f, (v) => ({ posts: +v }))));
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
      {   // 0.15 MW.644: the strain under the snap bead with the allowed one typed under it, the slide's sizes, the seal groove's sizes
        const R = (v) => String(+Number(v).toFixed(4));
        const line = (data, text, over) => out.push(el('p', { className: 'pc-note' + (over ? ' is-over' : ''), dataset: data }, text));
        if (CAP_STYLES.includes(f.style) && sizesMode && r.status === 'ok') {   // 0.15: the neck's and the cap's sizes, the tether
          const F = capFacts(f);
          if (F) {
            line({ boxlidCap: [F.neck, F.major, F.capInside, F.capOutside, F.skirt, F.clearance].map(R).join(',') }, t('boxlid.ui.cap_facts.' + f.style, { neck: R(F.neck), major: R(F.major), inside: R(F.capInside), out: R(F.capOutside), skirt: R(F.skirt), c: R(F.clearance), turns: R(F.turns), lugs: String(F.lugs) }));
            if (F.tether) line({ boxlidTether: [F.tether.length, F.tether.least, F.tether.ring].map(R).join(',') }, t('boxlid.ui.tether_facts', { len: R(F.tether.length), least: R(F.tether.least), ring: R(F.tether.ring) }));
          }
          line({}, t('boxlid.ui.cap_note'));
        }
        if (f.style === 'snap' && sizesMode) {
          const F = snapFacts(f);
          if (r.status === 'ok' && Number.isFinite(F.strain)) {
            line({ boxlidStrain: String(F.strain), boxlidOver: F.over ? '1' : '0' }, t('boxlid.ui.snap_facts', { y: R(F.deflection), len: R(F.length), e: R(F.strain) }) + (F.allow > 0 ? ' ' + t(F.over ? 'boxlid.ui.strain_over' : 'boxlid.ui.strain_ok', { e: R(F.strain), a: R(F.allow) }) : ''), F.over);
          }
          grid.push(...field(t('boxlid.field.allow'), numInput(snapOf(f).allow, (v) => set(t('boxlid.undo.snap'), (g) => { g.allow = v; }), { min: 0, max: 100, key: f.id + '.allow' })));
          out.push(...gridOut('feature'));
          grid.length = 0;
          line({}, t('boxlid.ui.snap_note'));
        }
        if (f.latch && sizesMode && r.status === 'ok') {   // 0.15 MW.740: the strain at the hook's root
          const F = latchFacts(f);
          line({ boxlidLatch: [F.axis, F.sides.length].join(','), boxlidLatchStrain: String(F.strain) }, t('boxlid.ui.latch_facts', { y: R(F.deflection), len: R(F.length), e: R(F.strain) }) + (F.allow > 0 ? ' ' + t('boxlid.ui.strain_ok', { e: R(F.strain), a: R(F.allow) }) : ''));
          line({}, t('boxlid.ui.latch_note'));
        }
        if (f.stack && sizesMode && r.status === 'ok') {
          let F = null; try { F = boxlidFacts(f).stack; } catch { F = null; }
          if (F) line({ boxlidStack: [F.depth, F.gap, F.foot[0], F.foot[1], F.tray[0], F.tray[1]].join(',') }, t('boxlid.ui.stack_facts', { foot: R(F.foot[0]) + ' x ' + R(F.foot[1]), tray: R(F.tray[0]) + ' x ' + R(F.tray[1]), depth: R(F.depth), gap: R(F.gap) }));
          line({}, t(f.style === 'flat' && !f.latch ? 'boxlid.ui.stack_print_flat' : 'boxlid.ui.stack_print'));
          if ((f.posts | 0) > 0 && f.lidHole !== 'countersunk') line({}, t('boxlid.ui.stack_heads'));
        }
        if (f.style === 'slide' && sizesMode && r.status === 'ok') {
          const F = slideFacts(f);
          line({ boxlidSlide: [F.plate[0], F.plate[1], F.groove, F.sill].join(',') }, t('boxlid.ui.slide_facts', { plate: R(F.plate[0]) + ' x ' + R(F.plate[1]), thick: R(f.thick), groove: R(F.groove), height: R(F.channel), lip: R(F.lip) }));
        }
        if (f.style === 'slideover' && sizesMode && r.status === 'ok') {   // 0.16 MW.1018
          const F = slideOverFacts(f);
          line({ boxlidOver: [F.rail, F.play, F.travel, F.groove].join(',') }, t('boxlid.ui.over_facts', { rail: R(F.rail), c: R(F.play), travel: R(F.travel), groove: R(F.groove) }));
          line({}, t('boxlid.ui.over_note'));
        }
        if (f.seal && SEAL_STYLES.includes(f.style) && r.status === 'ok') {
          let S = null;
          try { S = sealDims(f, f.style === 'plug' || f.style === 'both' ? (sizesMode ? sealRoom(f, f.wall) : { ring: Infinity }) : sealRoom(f, f.wall, f.style === 'screw' ? boxlidFacts(f).screw : null)); } catch { S = null; }
          if (S && !S.error && S.kind === 'ring') {   // 0.16 MW.1569: the groove, the ring and how hard it is pressed
            const proud = S.gasket.h - S.depth, pressed = S.where === 'plug' ? proud - f.clearance : proud;
            const RR = (v) => String(+Number(v).toFixed(2));
            line({ boxlidSeal: [S.width, S.depth, S.cut].join(','), boxlidSealWhere: S.where, boxlidRing: [S.gasket.w, S.gasket.h, proud, pressed].map(R).join(',') },
              t('boxlid.ui.ring_facts.' + S.where, { width: R(S.width), depth: R(S.depth), w: R(S.gasket.w), h: R(S.gasket.h), proud: RR(proud), squeeze: RR(pressed), share: RR(100 * pressed / S.gasket.h) }));
            if (r.info?.ring) out.push(el('div', { className: 'pc-actions' }, ...['stl', '3mf'].map((kind) => ctx.btn(t('boxlid.ui.save_ring.' + kind), () => saveRing(r.info.ring, kind), 'pc-btn btn-line btn-xs-cc', { dataset: { boxlidSaveRing: kind } }))));
          } else if (S && !S.error) line({ boxlidSeal: [S.width, S.depth, S.cut].join(','), boxlidSealWhere: S.where }, t('boxlid.ui.seal_facts.' + S.where, { width: R(S.width), depth: R(S.depth), cut: R(S.cut), cord: R(S.cord) }));
        }
      }
      if (sizesMode) {
        let F = null; try { F = boxlidFacts(f); } catch { F = null; }
        if (f.style === 'snap' || f.style === 'slide' || f.style === 'slideover') F = null;   // their own lines are above
        const R = (v) => String(+Number(v).toFixed(4));
        const two = (a) => a.map(R).join(' x ');
        if (F && Number.isFinite(F.box) && !separateLids(f)) out.push(el('p', { className: 'pc-note', dataset: { boxlidBox: String(F.box), boxlidLid: String(F.lid) } }, t('boxlid.ui.facts', { open: two(F.opening), step: two(F.step), skirt: two(F.skirtInside), groove: R(F.groove) })));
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
      out.push(...cellsNotes(f));   // MW.908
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
      grid.push(...field(t('cellgrid.ui.layout'), selectInput(CELL_LAYOUTS.filter((k) => !(f.shape === 'hexagon' && k === 'straight') && !(f.shape === 'slot' && k === 'random')).map((k) => [k, t('cellgrid.ui.layout.' + k)]), f.layout, (v) => set(t('cellgrid.undo.layout'), (g) => { g.layout = v; if (v === 'random' || v === 'voronoi') { delete g.perRow; delete g.rowCount; delete g.rowPitch; delete g.onWall; } }))));
      if (f.layout === 'straight' || f.layout === 'staggered') {   // 0.16 MW.1107: a set number of holes (0 = as many as fit)
        for (const k of ['perRow', 'rowCount']) grid.push(...field(t('cellgrid.ui.' + k), numInput(f[k] ?? 0, (v) => set(t('cellgrid.undo.counts'), (g) => { const n = Math.max(0, Math.min(5000, Math.round(v))); if (n) g[k] = n; else delete g[k]; }), { min: 0, max: 5000, step: 1, key: null, title: t('cellgrid.ui.counts_hint') })));
        grid.push(el('span', { className: 'span pc-muted', dataset: { cellgridCountsHint: f.id } }, t('cellgrid.ui.counts_hint')));
        // 0.16 MW.1590: on a round wall, a row spacing of its own as well
        const picked = !f.sheet && f.faces[0] ? ctx.regen?.faces?.find((q) => q.name === f.faces[0].name) : null;
        if (picked?.type === 'cylinder' || f.rowPitch !== undefined) {
          grid.push(...field(tcg('cellgrid.field.row_pitch'), numInput(f.rowPitch ?? 0, (v) => set(t('cellgrid.undo.counts'), (g) => { if (v > 0) g.rowPitch = Math.min(2e5, v); else delete g.rowPitch; }), { min: 0, key: f.id + '.rowPitch', title: tcg('cellgrid.ui.row_pitch_hint') })));
          grid.push(el('span', { className: 'span pc-muted', dataset: { cellgridRowPitchHint: f.id } }, tcg('cellgrid.ui.row_pitch_hint')));
          grid.push(el('span', { className: 'span pc-muted' }, tcg('cellgrid.ui.counts_wall_note')));
        }
      }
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
        if (ci.around) out.push(el('p', { className: 'pc-note', dataset: { cellgridAround: String(ci.around), cellgridRows: String(ci.rows), cellgridGap: String(ci.gap) } }, tcg(ci.wrapped ? 'cellgrid.ui.facts_wrap' : 'cellgrid.ui.facts_band', { around: ci.around, rows: ci.rows, gap: String(+Number(ci.gap).toFixed(4)), n: ci.cells })));
        if (ci.named === false) out.push(el('p', { className: 'pc-note' }, t(ci.source === 'wall' ? 'cellgrid.ui.unnamed_wall' : 'cellgrid.ui.unnamed')));
      }
      if (f.pointed && (f.layout === 'random' || f.layout === 'voronoi')) out.push(el('p', { className: 'pc-note' }, t('cellgrid.ui.pointed_note')));
      out.push(el('p', { className: 'pc-note' }, t(f.sheet ? 'cellgrid.ui.sheet_note' : 'cellgrid.ui.note')));
    } else if (f.type === 'gear') {   // 0.13 MW.18
      const fmtn = (v) => String(+Number(v).toFixed(4));
      grid.push(...field(t('gear.ui.kind'), selectInput(GEAR_KINDS.map((k) => [k, t('gear.ui.kind.' + k)]), f.kind, (v) => set(t('gear.undo.kind'), (g) => {
        g.kind = v; if (v === 'ring' && g.teeth < 20) g.teeth = 60; if (v === 'ring' || v === 'rack') g.bore = 0;
        if (v === 'ratchet') {   // MW.903: its own numbers where the gear has none yet or they do not fit
          const dd = GEAR_DEFAULTS.gear(v);
          for (const k of ['depth', 'rake', 'tipLand', 'rootR']) if (g[k] === undefined) g[k] = dd[k];
          if (g.teeth > 200) g.teeth = dd.teeth;
          g.form = undefined; delete g.form; delete g.roll;
        }
        if (NEW_KINDS.includes(v)) {   // 0.14 MW.356: the new kinds start from their own numbers where the old ones do not fit
          const dd = GEAR_DEFAULTS.gear(v);
          for (const k of ['shaft', 'starts', 'wormDia', 'throat']) if (dd[k] !== undefined && g[k] === undefined) g[k] = dd[k];
          if (v === 'crown' && !(g.teeth >= 12)) g.teeth = dd.teeth;
          if (v === 'wheel' && !(g.teeth >= 6)) g.teeth = dd.teeth;
          if (v !== 'wheel' && !(g.mate >= 6)) g.mate = dd.mate;
          if (v === 'crown' && g.base === undefined) g.base = dd.base;
          g.form = undefined; delete g.form;
        }
        if (v === 'hypoid') {   // 0.16 MW.1516: the pair starts from its own numbers (round bores only)
          const dd = GEAR_DEFAULTS.gear(v);
          for (const k of ['teeth', 'mate', 'module', 'width', 'offset', 'spiral', 'hand', 'below', 'pressure', 'backlash', 'bore', 'bore2', 'member']) g[k] = dd[k];
          g.boreShape = 'round'; delete g.form; delete g.roll; delete g.boreTurn;
        }
        if (!PAIR_KINDS.includes(v)) delete g.pair;
      }))));
      if (f.kind === 'hypoid') grid.push(...field(t('gear.ui.member'), selectInput(HYPOID_MEMBERS.map((x) => [x, t('gear.ui.member.' + x)]), f.member || 'both', (v) => set(t('gear.undo.kind'), (g) => { g.member = v; }))));   // 0.16 MW.1516
      grid.push(...field(t('app.props.operation'), selectInput([['add', t('app.op.add')], ['cut', t('app.op.cut')], ['intersect', t('app.op.intersect')], ['new', t('app.op.new')]], f.op, (v) => set(t('app.undo.operation'), (g) => { g.op = v; }))));
      grid.push(...field(t('shape.ui.plane'), shapePlaneSelect(f)));
      grid.push(...field(t('gear.ui.at_u'), numInput(f.at[0], (v) => set(t('gear.undo.at'), (g) => { g.at = [v, g.at[1]]; }), { key: null })));
      grid.push(...field(t('gear.ui.at_v'), numInput(f.at[1], (v) => set(t('gear.undo.at'), (g) => { g.at = [g.at[0], v]; }), { key: null })));
      grid.push(...field(t('gear.field.angle'), numInput(f.angle, (v) => set(t('gear.undo.at'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
      for (const k of gearFieldsShown(f)) {
        if (k === 'form') grid.push(...field(t('gear.ui.form'), selectInput([['involute', t('gear.ui.form.involute')], ['cycloidal', t('gear.ui.form.cycloidal')]], f.form || 'involute', (v) => set(t('gear.undo.form'), (g) => { if (v === 'cycloidal') g.form = v; else { delete g.form; delete g.roll; } }))));
        else if (k === 'hand' && f.kind === 'ratchet') grid.push(...field(t('gear.ui.locks'), selectInput([['right', t('gear.ui.locks.cw')], ['left', t('gear.ui.locks.ccw')]], f.hand, (v) => set(t('gear.undo.hand'), (g) => { g.hand = v; }))));
        else if (k === 'hand') grid.push(...field(t(f.kind === 'hypoid' ? 'gear.ui.hand_hypoid' : 'gear.ui.hand'), selectInput([['right', t('gear.ui.hand.right')], ['left', t('gear.ui.hand.left')]], f.hand, (v) => set(t('gear.undo.hand'), (g) => { g.hand = v; }))));
        else if (k === 'boreShape') {   // 0.14 MW.461: the usual shafts fill the bore, its shape and flat
          grid.push(...field(t('gear.ui.usual'), selectInput([['', t('gear.ui.usual.pick')], ...USUAL_SHAFTS.map(([sh, d, fl], i) => [String(i), t(sh === 'round' ? 'gear.ui.usual.round' : 'gear.ui.usual.d', { d: String(d), f: String(fl) })])], '', (v) => {
            const u = USUAL_SHAFTS[Number(v)]; if (!u) return;
            set(t('gear.undo.bore'), (g) => { g.bore = u[1]; g.boreShape = u[0]; if (u[0] !== 'round') g.flat = u[2]; });
          })));
          grid.push(...field(t('gear.field.bore_shape'), selectInput(BORE_SHAPES.map((x) => [x, t('gear.ui.bore.' + x)]), f.boreShape || 'round', (v) => set(t('gear.undo.bore'), (g) => { g.boreShape = v; if (v === 'spline') { g.splines = g.splines ?? 25; g.splineRoot = +(0.9 * g.bore).toFixed(4); } if (v === 'dd' && g.flat >= g.bore) g.flat = Math.max(1e-6, +(g.bore * 0.8).toFixed(4)); }))));
        }
        else if (k === 'boreTurn') {   // 0.16 MW.1219: the hole alone, turned about the axis; Half tooth puts it half a tooth on
          grid.push(...field(t('gear.field.bore_turn'), numInput(f.boreTurn ?? 0, (v) => set(t('gear.undo.bore'), (g) => { if (v) g.boreTurn = v; else delete g.boreTurn; }), { min: -360, max: 360, key: f.id + '.boreTurn', kind: 'angle' })));
          const ht = halfTooth(f);
          if (ht !== null) grid.push(el('span', { className: 'k' }, ''), el('button', { type: 'button', className: 'btn btn-sm btn-outline-secondary', dataset: { gearHalfTooth: '1' }, onclick: () => set(t('gear.undo.bore'), (g) => { g.boreTurn = 180 / g.teeth; }) }, t('gear.bore.half_tooth')));
        }
        else grid.push(...field(t('gear.field.' + ({ boreClear: 'bore_clear', wormDia: 'worm_dia', tipLand: 'tip_land', rootR: 'root_r', splineRoot: 'spline_root' }[k] || k) + (f.kind === 'hypoid' && ['module', 'teeth', 'width', 'bore'].includes(k) ? '_hypoid' : '')), numInput(f[k] ?? GEAR_DEFAULTS.gear(f.kind)[k] ?? 0, (v) => set(t('gear.undo.size'), (g) => { g[k] = k === 'teeth' || k === 'starts' || k === 'splines' ? Math.round(v) : v; }), { min: k === 'rake' ? -10 : ['bore', 'backlash', 'crest', 'rootflat', 'clearance', 'boreClear', 'roll', 'throat', 'tipLand', 'rootR', 'offset', 'spiral', 'bore2'].includes(k) ? 0 : 0.000001, key: f.id + '.' + k })));
      }
      if (f.kind === 'hypoid') grid.push(check(t('gear.ui.below'), f.below !== false, (v) => set(t('gear.undo.hand'), (g) => { g.below = v; })));
      if (f.kind === 'face') grid.push(check(t('gear.ui.mating'), f.mating === true, (v) => set(t('gear.undo.mating'), (g) => { g.mating = v; })));
      if (f.kind !== 'rack' && f.kind !== 'face' && f.kind !== 'wheel' && f.kind !== 'ratchet') grid.push(...field(t(['bevel', 'crown', 'worm', 'hypoid'].includes(f.kind) ? 'gear.ui.mate_' + f.kind : 'gear.ui.mate'), numInput(f.mate || 0, (v) => set(t('gear.undo.mate'), (g) => { g.mate = Math.max(0, Math.round(v)); }), { min: 0, key: f.id + '.mate' })));
      if (PAIR_KINDS.includes(f.kind)) grid.push(check(t('gear.ui.pair'), f.pair === true, (v) => set(t('gear.undo.pair'), (g) => { if (v) g.pair = true; else delete g.pair; })));
      grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      if ((f.bore || 0) > 0 && f.boreShape && f.boreShape !== 'round' && f.boreShape !== 'spline') out.push(el('p', { className: 'pc-note', dataset: { gearBoreNote: '1' } }, t('gear.ui.usual.note')));
      if ((f.bore || 0) > 0 && f.boreShape === 'spline') out.push(el('p', { className: 'pc-note', dataset: { gearSplineNote: '1' } }, t('gear.ui.spline.note')));   // 0.16 MW.1116
      if ((f.bore || 0) > 0 && f.boreShape && f.boreShape !== 'round' && f.kind !== 'ring' && f.kind !== 'rack') out.push(boreTurnNote(f.boreShape, boreTurnOf(f)));   // 0.16 MW.1219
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
        } else if (f.kind === 'ratchet') {   // MW.903: the pitch at the tips and the angle of one click
          let kr = null;
          try { kr = gearProblem(f) ? null : kindReadout(f); } catch { kr = null; }
          if (kr) out.push(el('p', { className: 'pc-note', dataset: { gearRatchet: '1', gearPitch: fmtn(kr.pitchTip), gearStep: fmtn(kr.step), gearRoot: fmtn(kr.root), gearRootR: fmtn(kr.rootR) } }, t('gear.ui.ratchet_line', { pitch: fmtn(kr.pitchTip), step: fmtn(kr.step), root: fmtn(kr.root) })));
          if (kr?.rootClamped) out.push(el('p', { className: 'pc-note' }, t('gear.warn.ratchet_fillet', { r: fmtn(kr.rootR), t: fmtn(f.rootR) })));
        } else if (f.kind === 'hypoid') {   // 0.16 MW.1516
          let why = null, kr = null;
          try { why = gearProblem(f); if (!why) kr = kindReadout(f); } catch { why = null; kr = null; }
          if (why) out.push(el('p', { className: 'pc-note text-danger', dataset: { gearHypoidProblem: why[0] } }, t(why[0], why[1] || {})));
          if (kr && !kr.problem) {
            const N = (v, n = 3) => Number(v).toFixed(n);
            const gap = kr.gap < 0 && kr.gap > -0.005 * f.module ? 0 : kr.gap;   // the measuring tolerance of the flank grids
            out.push(el('p', { className: 'pc-note', dataset: { gearHypoid: '1', gearRatio: N(kr.ratio), gearOffset: N(kr.offset), gearSpiralPinion: N(kr.spiralPinion, 2), gearSpiralWheel: N(kr.spiralWheel, 2), gearGap: N(gap) } },
              t('gear.ui.hypoid_line', { ratio: N(kr.ratio), offset: N(kr.offset), b1: N(kr.spiralPinion, 2), b2: N(kr.spiralWheel, 2), d1: N(kr.conePinion, 2), d2: N(kr.coneWheel, 2) })));
            out.push(el('p', { className: 'pc-note' }, t('gear.ui.hypoid_sizes', { a1: N(kr.meanPinion, 2), a2: N(kr.meanWheel, 2), od1: N(kr.outerPinion, 2), od2: N(kr.outerWheel, 2) })));
            out.push(el('p', { className: 'pc-note', dataset: { gearHypoidGap: N(gap) } }, t('gear.ui.hypoid_gap', { gap: N(gap) })));
            if (gap < 0) out.push(el('p', { className: 'pc-note text-danger' }, t('gear.warn.hyp_cut')));
            if (kr.undercut) out.push(el('p', { className: 'pc-note' }, t('gear.warn.hyp_undercut')));
          }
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
      if (f.kind !== 'face') out.push(el('p', { className: 'pc-note' }, t(NEW_KINDS.includes(f.kind) || f.kind === 'ratchet' || f.kind === 'hypoid' ? 'gear.ui.note_' + f.kind + (f.kind === 'bevel' ? '_straight' : '') : 'gear.ui.note')));
      if (f.op === 'new') out.push(el('p', { className: 'pc-note' }, t('gear.ui.new_body_note')));
    } else if (f.type === 'hardware' && f.kind === 'tray') {   // 0.16 MW.1728: the Insert tray has its own rows: it stands where its box does
      trayRows(f, grid, { field, selectInput, numInput, check, set, part: ctx.part, pickRim: () => startPick(f.id), faceWords });
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(...trayNotes(f, r, el, { btn: ctx.btn, save: (mesh, kind) => saveRing(mesh, kind, 'tray') }));
      if (!draft) {
        const picking = ctx.mode === 'pick' && ctx.editing === f.id;
        out.push(el('div', { className: 'pc-actions' }, picking ? ctx.btn(t('app.refs.done_picking'), () => endPick(), 'pc-btn btn-plot btn-xs-cc is-primary') : ctx.btn(t('hardware.ui.tray.pick'), () => startPick(f.id), 'pc-btn btn-line btn-xs-cc', { dataset: { trayPick: '' } })));
      }
    } else if (f.type === 'hardware') {   // 0.13 MW.30: standoff, snap clip, two-leaf hinge: only the chosen kind's fields
      slotPegStrings();   // 0.16 MW.1591
      drawerStrings();   // 0.16 MW.1596
      adapterStrings();   // 0.16 MW.1627
      const R = (v) => String(+Number(v).toFixed(4));
      const pick = (k, list, cur, undo) => grid.push(...field(t('hardware.ui.' + k), selectInput(list.map((x) => [x, t('hardware.ui.' + k + '.' + x)]), cur, (v) => set(t(undo), (g) => { g[k === 'hole' ? 'holeMode' : k] = v; }))));
      grid.push(...field(t('hardware.ui.kind'), selectInput(HARDWARE_KINDS.filter((k) => k !== 'tray').map((k) => [k, t('hardware.ui.kind.' + k)]), f.kind, (v) => set(t('hardware.undo.kind'), (g) => { g.kind = v; if (CABLE_KINDS.includes(v)) { cableSwitch(g, ctx.part); return; } delete g.followClearance; if (v === 'standoff') { const d = HARDWARE_DEFAULTS.hardware('standoff'); for (const k of ['ribs', 'ribT', 'ribH', 'ribL', 'ribAngle', 'ribDraft']) g[k] ??= d[k]; } if (v === 'magnetpocket') g.op = 'cut'; if (v === 'spring') springSwitch(g); if (v === 'adapter') Object.assign(g, ADAPTER_DEFAULTS); if (v === 'drawerbox') { const keep = { plane: g.plane, at: g.at, angle: g.angle, reverse: false, name: g.name, id: g.id, type: g.type }; Object.assign(g, HARDWARE_DEFAULTS.hardware(v), keep); } if (v === 'plainbearing') Object.assign(g, PLAIN_DEFAULTS); if (WALLMOUNT_KINDS.includes(v)) wallmountSwitch(g); if (FANPLATE_KINDS.includes(v)) { const keep = { plane: g.plane, at: g.at, angle: g.angle, reverse: false, name: g.name, id: g.id, type: g.type }; Object.assign(g, HARDWARE_DEFAULTS.hardware(v), keep); } if (v === 'pulley') { const keep = { plane: g.plane, at: g.at, angle: g.angle, name: g.name, id: g.id, type: g.type }; Object.assign(g, HARDWARE_DEFAULTS.hardware(v), keep); } if (v === 'seatpad') { const keep = { op: g.op === 'new' ? 'add' : g.op, wallAt: g.wallAt, wallDir: g.wallDir, name: g.name, id: g.id, type: g.type }; Object.assign(g, HARDWARE_DEFAULTS.hardware('seatpad'), keep); } }))));
      if (!(f.kind === 'seatpad' && f.bumper)) grid.push(...field(t('app.props.operation'), selectInput(WALLMOUNT_KINDS.includes(f.kind) ? wallmountOpChoices(f) : f.kind === 'drawerbox' ? [['new', t('hardware.ui.op.new')], ['add', t('app.op.add')]] : f.kind === 'fanmount' ? [['cut', t('app.op.cut')]] : f.kind === 'spring' ? [['add', t('app.op.add')], ['new', t('hardware.ui.op.new')]] : FANPLATE_KINDS.includes(f.kind) ? [['add', t('app.op.add')], ['new', t('hardware.ui.op.new')]] : f.kind === 'magnetpocket' || f.kind === 'nfcpocket' ? [['cut', t('app.op.cut')]] : f.kind === 'seatpad' ? [['add', t('app.op.add')], ['cut', t('app.op.cut')]] : [['add', t('app.op.add')], ['cut', t('app.op.cut')], ['new', t('hardware.ui.op.new')]], f.op, (v) => set(t('app.undo.operation'), (g) => { g.op = v; }))));
      if (f.kind !== 'seatpad' && !draft) grid.push(...field(t('shape.ui.plane'), shapePlaneSelect(f)));
      if (f.kind !== 'seatpad' && !draft) grid.push(...field(t('hardware.ui.at_u'), numInput(f.at[0], (v) => set(t('hardware.undo.at'), (g) => { g.at = [v, g.at[1]]; }), { key: null })));
      if (f.kind !== 'seatpad' && !draft) grid.push(...field(t('hardware.ui.at_v'), numInput(f.at[1], (v) => set(t('hardware.undo.at'), (g) => { g.at = [g.at[0], v]; }), { key: null })));
      grid.push(...field(t('hardware.field.angle'), numInput(f.angle, (v) => set(t('hardware.undo.at'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
      if (f.kind === 'seatpad') seatBumperRows(f, grid, { field, selectInput, numInput, check, set });   // 0.15 MW.649
      if (f.kind === 'seatpad') {   // 0.14 MW.525
        if (!f.bumper) pick('shape', SEAT_SHAPES, f.shape, 'hardware.undo.choice');
        pick('facing', SEAT_FACINGS, f.facing, 'hardware.undo.choice');
        if (f.facing === 'plane') grid.push(...field(t('hardware.ui.faceplane'), selectInput(SEAT_PLANES.map((x) => [x, t('model.plane.' + x)]), f.facePlane, (v) => set(t('hardware.undo.choice'), (g) => { g.facePlane = v; }))));
        if (f.facing === 'axis') grid.push(...field(t('hardware.ui.faceaxis'), selectInput(SEAT_AXES.map((x) => [x, t('hardware.ui.faceaxis.' + x)]), f.faceAxis, (v) => set(t('hardware.undo.choice'), (g) => { g.faceAxis = v; }))));
        if (f.op !== 'cut' && !f.bumper) pick('hole', ['none', 'typed'], f.holeMode, 'hardware.undo.choice');
      } else if (f.kind === 'standoff') {
        pick('shape', HARDWARE_SHAPES, f.shape, 'hardware.undo.choice');
        pick('hole', ['none', 'tap', 'clear', 'typed'], f.holeMode, 'hardware.undo.choice');
        if (f.holeMode === 'tap' || f.holeMode === 'clear') grid.push(...field(t('hardware.ui.screw'), selectInput(SCREW_NAMES.map((k) => [k, k]), f.screw, (v) => set(t('hardware.undo.choice'), (g) => { g.screw = v; }))));
      } else if (f.kind === 'knob') {   // 0.13 MW.91
        const kp = (k, list, cur) => grid.push(...field(t('hardware.ui.' + k.toLowerCase()), selectInput(list.map((x) => [x, t('hardware.ui.' + k.toLowerCase() + '.' + x)]), cur, (v) => set(t('hardware.undo.choice'), (g) => { g[k] = v; }))));
        kp('grip', KNOB_GRIPS, f.grip); kp('edge', KNOB_EDGES, f.edge); kp('shaft', KNOB_SHAFTS, f.shaft); kp('setScrew', KNOB_SCREWS, f.setScrew);
        if (f.setScrew === 'tap') grid.push(...field(t('hardware.ui.screw'), selectInput(SCREW_NAMES.map((k) => [k, k]), f.screw, (v) => set(t('hardware.undo.choice'), (g) => { g.screw = v; }))));
      } else if (f.kind === 'pulley') {   // 0.15 MW.774
        const pp = (k, list) => grid.push(...field(t('hardware.ui.' + k.toLowerCase()), selectInput(list.map((x) => [x, t('hardware.ui.' + k.toLowerCase() + '.' + x)]), f[k], (v) => set(t('hardware.undo.choice'), (g) => { g[k] = v; }))));
        grid.push(...field(t('hardware.ui.groove'), selectInput(PULLEY_GROOVES.map((x) => [x, t('hardware.ui.groove.' + x)]), f.groove, (v) => set(t('hardware.undo.choice'), (g) => { pulleyGrooveSwitch(g, v); }))));   // MW.35: Teeth brings its own starting sizes
        if (f.groove === 'teeth') grid.push(...field(t('hardware.ui.toothform'), selectInput(PULLEY_FORMS.map((x) => [x, t('hardware.ui.toothform.' + x)]), f.toothForm, (v) => set(t('hardware.undo.choice'), (g) => { pulleyFormSwitch(g, v); }))));   // 0.16 MW.1130: Curved brings its three radii
        if (f.groove === 'teeth' && f.toothForm === 'curved') grid.push(...field(t('hardware.ui.profile'), selectInput(['c2', 'c3', 'typed'].map((x) => [x, t('hardware.ui.profile.' + x)]), profileOf(f), (v) => set(t('hardware.undo.choice'), (g) => { pulleyProfileSet(g, v); }))));
        pp('centre', PULLEY_CENTRES);
        if (f.centre === 'bore') { pp('shaft', PULLEY_SHAFTS); pp('setScrew', KNOB_SCREWS); }
        if (f.centre === 'bore' && f.setScrew === 'tap') grid.push(...field(t('hardware.ui.screw'), selectInput(SCREW_NAMES.map((k) => [k, k]), f.screw, (v) => set(t('hardware.undo.choice'), (g) => { g.screw = v; }))));
        pp('collar', PULLEY_COLLARS);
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
      } else if (f.kind === 'plainbearing') {   // 0.16 MW.1271: the size list is read from the three numbers, so typing one makes it Own sizes
        grid.push(...field(t('hardware.ui.bsize'), selectInput([...PLAIN_SIZES.map((s) => [plainSizeId(s), s.join(' \u00d7 ')]), ['own', t('hardware.ui.bsize.own')]], plainSizeOf(f), (v) => {
          const s = PLAIN_SIZES.find((x) => plainSizeId(x) === v);
          if (s) set(t('hardware.undo.size'), (g) => { [g.bore, g.od, g.width] = s; });
        })));
      } else if (f.kind === 'spline') {   // 0.14 MW.138
        pick('piece', SPLINE_PIECES, f.piece, 'hardware.undo.choice');
      } else if (f.kind === 'cableclip') {   // 0.14 MW.187
        grid.push(...field(t('hardware.ui.basestyle'), selectInput(CLIP_BASES.map((x) => [x, t('hardware.ui.basestyle.' + x)]), f.baseStyle, (v) => set(t('hardware.undo.choice'), (g) => { g.baseStyle = v; }))));
      } else if (f.kind === 'clamp') {   // 0.14 MW.459
        grid.push(...field(t('hardware.ui.clampstyle'), selectInput(CLAMP_STYLES.map((x) => [x, t('hardware.ui.clampstyle.' + x)]), f.clampStyle || 'ring', (v) => set(t('hardware.undo.choice'), (g) => {
          for (const k of ['clampStyle', ...Object.keys(STRAP_DEFAULTS), 'standoff', 'standoffT', 'slots', ...Object.keys(SLOT_BORE_DEFAULTS)]) delete g[k];
          if (v === 'strap') { Object.assign(g, { clampStyle: 'strap', ...STRAP_DEFAULTS, holeMode: 'clear' }); delete g.pipe2; delete g.screws; }
          if (v === 'pclip') { Object.assign(g, { clampStyle: 'pclip', earLen: PCLIP_EAR, holeMode: 'clear', pieces: 1, foot: false }); delete g.pipe2; delete g.screws; }   // MW.1018
        }))));   // 0.15: the wall strap
        if (f.clampStyle === 'pclip') {   // MW.1018
          pick('hole', ['clear', 'typed'], f.holeMode === 'typed' ? 'typed' : 'clear', 'hardware.undo.choice');
          if (f.holeMode !== 'typed') grid.push(...field(t('hardware.ui.screw'), selectInput(['M3', 'M4', 'M5', 'M6', 'M8'].map((k) => [k, k]), f.screw, (v) => set(t('hardware.undo.choice'), (g) => { g.screw = v; }))));
          grid.push(...field(t('hardware.ui.screws'), selectInput(CLAMP_SCREWS.map((x) => [String(x), String(x)]), String(f.screws || 1), (v) => set(t('hardware.undo.choice'), (g) => { if (Number(v) > 1) g.screws = Number(v); else delete g.screws; }))));
        } else if (f.clampStyle === 'strap') {
          pick('hole', ['clear', 'typed'], f.holeMode === 'typed' ? 'typed' : 'clear', 'hardware.undo.choice');
          if (f.holeMode !== 'typed') grid.push(...field(t('hardware.ui.screw'), selectInput(['M3', 'M4', 'M5', 'M6', 'M8'].map((k) => [k, k]), f.screw, (v) => set(t('hardware.undo.choice'), (g) => { g.screw = v; }))));
          grid.push(check(t('hardware.ui.cbore'), f.cbore === true, (v) => set(t('hardware.undo.choice'), (g) => { g.cbore = v; })));
          grid.push(...field(t('hardware.ui.pipe2'), numInput(f.pipe2 || 0, (v) => set(t('hardware.undo.size'), (g) => { if (v > 0) g.pipe2 = v; else delete g.pipe2; }), { min: 0, key: f.id + '.pipe2' })));   // 0.16 MW.904
          grid.push(...field(t('hardware.ui.screws'), selectInput(CLAMP_SCREWS.map((x) => [String(x), String(x)]), String(f.screws || 1), (v) => set(t('hardware.undo.choice'), (g) => { if (Number(v) > 1) g.screws = Number(v); else delete g.screws; }))));
          grid.push(check(t('hardware.ui.standoff'), f.standoff === true, (v) => set(t('hardware.undo.choice'), (g) => { if (v) { g.standoff = true; g.standoffT = STANDOFF_DEFAULT_T; } else { delete g.standoff; delete g.standoffT; } })));
        } else {
        grid.push(check(t('hardware.ui.slots'), f.slots === true, (v) => set(t('hardware.undo.choice'), (g) => {
          if (!v) { for (const k of ['slots', ...Object.keys(SLOT_BORE_DEFAULTS)]) delete g[k]; return; }
          // the depth starts no deeper than this wall allows
          Object.assign(g, { slots: true, ...SLOT_BORE_DEFAULTS, slotDepth: Math.min(SLOT_BORE_DEFAULTS.slotDepth, +Math.max(0.2, g.wall - CLAMP_LEAST_WALL).toFixed(6)) });
        })));
        grid.push(...field(t('hardware.ui.screw'), selectInput(['M3', 'M4', 'M5', 'M6', 'M8'].map((k) => [k, k]), f.screw, (v) => set(t('hardware.undo.choice'), (g) => { g.screw = v; }))));
        grid.push(...field(t('hardware.ui.pieces'), selectInput(CLAMP_PIECES.map((x) => [String(x), t('hardware.ui.pieces.' + x)]), String(f.pieces), (v) => set(t('hardware.undo.choice'), (g) => { g.pieces = Number(v); }))));
        grid.push(check(t('hardware.ui.foot'), f.foot === true, (v) => set(t('hardware.undo.choice'), (g) => { g.foot = v; })));
        grid.push(...field(t('hardware.ui.pipe2'), numInput(f.pipe2 || 0, (v) => set(t('hardware.undo.size'), (g) => { if (v > 0) g.pipe2 = v; else delete g.pipe2; }), { min: 0, key: f.id + '.pipe2' })));   // 0.15 MW.741
        grid.push(...field(t('hardware.ui.screws'), selectInput(CLAMP_SCREWS.map((x) => [String(x), String(x)]), String(f.screws || 1), (v) => set(t('hardware.undo.choice'), (g) => { if (Number(v) > 1) g.screws = Number(v); else delete g.screws; }))));
        if (f.foot) grid.push(...field(t('hardware.ui.footscrew'), selectInput(['M3', 'M4', 'M5', 'M6', 'M8'].map((k) => [k, k]), f.footScrew, (v) => set(t('hardware.undo.choice'), (g) => { g.footScrew = v; }))));
        }
      } else if (f.kind === 'handle') {
        grid.push(...field(t('hardware.ui.mount'), selectInput(HANDLE_MOUNTS.map((x) => [x, t('hardware.ui.mount.' + x)]), f.mount, (v) => set(t('hardware.undo.choice'), (g) => { g.mount = v; }))));
      } else if (f.kind === 'honeypanel') {
        grid.push(...field(t('hardware.ui.cellturn'), selectInput(CELL_TURNS.map((x) => [String(x), t('hardware.ui.cellturn.' + x)]), String(f.cellTurn), (v) => set(t('hardware.undo.choice'), (g) => { g.cellTurn = Number(v); }))));
      } else if (FANPLATE_KINDS.includes(f.kind)) {   // 0.15 MW.646
        const fp = (label, k, list) => grid.push(...field(label, selectInput(list, String(f[k]), (v) => set(t('hardware.undo.choice'), (g) => { g[k] = k === 'frame' ? Number(v) : v; }))));
        if (f.kind === 'monitorplate') fp(t('hardware.ui.squares'), 'squares', PLATE_SQUARES.map((x) => [x, t('hardware.ui.squares.' + x)]));
        else fp(t('hardware.ui.frame'), 'frame', FAN_SIZES.map((x) => [String(x), t('hardware.ui.frame_mm', { n: x })]));
        if (f.kind === 'fanmount') fp(t('hardware.ui.grille'), 'grille', FAN_GRILLES.map((x) => [x, t('hardware.ui.grille.' + x)]));
      } else if (CABLE_KINDS.includes(f.kind)) {   // 0.15 MW.650
        cableRows(f, grid, { el, field, selectInput, numInput, check, set, part: ctx.part });
      } else if (f.kind === 'nfcpocket') {   // 0.15 MW.671: the tag size fills in the shape and the two sizes; typing one of them makes it Custom
        grid.push(...field(t('hardware.ui.tagsize'), selectInput(NFC_SIZE_KEYS.map((x) => [x, t('hardware.ui.tagsize.' + x)]), f.tagSize, (v) => set(t('hardware.undo.choice'), (g) => { g.tagSize = v; Object.assign(g, NFC_SIZES[v] || {}); }))));
        if (f.tagSize === 'custom') grid.push(...field(t('hardware.ui.tagshape'), selectInput(NFC_SHAPES.map((x) => [x, t('hardware.ui.tagshape.' + x)]), f.tagShape, (v) => set(t('hardware.undo.choice'), (g) => { g.tagShape = v; }))));
      } else if (f.kind === 'spring') {   // 0.15 MW.677
        springRows(f, grid, { field, selectInput, set });
      } else if (f.kind === 'magnetpocket' || f.kind === 'openbox') {
        // numbers only; the magnet pocket also takes Four corners, the open box its outline and details
        if (f.kind === 'openbox') openboxRows(f, grid, { field, selectInput, check, set });   // 0.15
        if (f.kind === 'magnetpocket') {   // 0.16 MW.1552: round or six-sided, and how the hexagon is turned
          const shape = selectInput(POCKET_SHAPES.map((x) => [x, t('hardware.ui.pocket_shape.' + x)]), f.pocketShape === 'hex' ? 'hex' : 'round', (v) => set(t('hardware.undo.choice'), (g) => { if (v === 'hex') g.pocketShape = 'hex'; else { delete g.pocketShape; delete g.pocketTurn; } }));
          shape.dataset.pocketShape = '';
          grid.push(...field(t('hardware.ui.pocket_shape'), shape));
          if (f.pocketShape === 'hex') {
            grid.push(el('span', { className: 'span pc-muted', dataset: { hexNote: '' } }, t('hardware.ui.hex_note')));
            const turn = numInput(f.pocketTurn ?? 0, (v) => set(t('hardware.undo.size'), (g) => { if (v) g.pocketTurn = v; else delete g.pocketTurn; }), { min: -360, max: 360, key: f.id + '.pocketTurn', kind: 'angle' });
            turn.dataset.pocketTurn = '';
            grid.push(...field(t('hardware.ui.pocket_turn'), turn));
          }
          cornerRows(f, grid, { check, field, numInput, set });   // 0.15 MW.741
        }
      } else if (f.kind === 'hinge') {
        pick('mode', HARDWARE_MODES, f.mode, 'hardware.undo.choice');
        if (f.mode === 'living') grid.push(...field(t('hardware.ui.relief'), selectInput(HINGE_RELIEFS.map((x) => [x, t('hardware.ui.relief.' + x)]), f.relief, (v) => set(t('hardware.undo.choice'), (g) => { g.relief = v; }))));   // 0.14 MW.460
      } else if (f.kind === 'adapter') {   // 0.16 MW.1627
        adapterRows(f, grid, { field, selectInput, numInput, set });
      } else if (f.kind === 'drawerbox') {   // 0.16 MW.1596
        drawerRows(f, grid, { field, selectInput, check, set });
      } else if (WALLMOUNT_KINDS.includes(f.kind)) {   // 0.15 MW.645
        wallmountRows(f, grid, { field, selectInput, numInput, check, set });
      } else {
        grid.push(check(t('hardware.ui.catch'), f.catch === true, (v) => set(t('hardware.undo.choice'), (g) => { g.catch = v; })));
      }
      for (const k of (f.kind === 'adapter' ? [] : hardwareFields(f.kind))) {   // MW.1627: the adapter lists its own
        if (k === 'hole' && f.kind !== 'cableclip' && f.kind !== 'cablechannel' && f.holeMode !== 'typed') continue;
        if (f.kind === 'openbox' && !openboxShows(f, k)) continue;   // 0.15
        if (f.kind === 'drawerbox' && !drawerShows(f, k)) continue;   // 0.16 MW.1596
        if (!cableShows(f, k)) continue;   // 0.15 MW.650
        if (f.kind === 'cableclip' && !cableclipShows(f, k)) continue;   // 0.14 MW.187
        if (f.kind === 'handle' && k === 'notch' && f.mount !== 'recess') continue;   // 0.14 MW.459
        if (k === 'depth' && f.holeMode === 'none' && f.kind !== 'adhesive') continue;
        if (WALLMOUNT_KINDS.includes(f.kind) && !wallmountShows(f, k)) continue;   // 0.15 MW.645
        if (!fanplateShows(f, k)) continue;   // 0.15 MW.646
        if (f.kind === 'seatpad' && !seatpadShows(f, k)) continue;   // 0.14 MW.525
        if (f.kind === 'knob' && !knobShows(f, k)) continue;
        if (f.kind === 'clamp' && !clampShows(f, k)) continue;
        if (f.kind === 'pulley' && !pulleyShows(f, k)) continue;   // 0.15 MW.774
        if (f.kind === 'pulley' && (k === 'beltT' || k === 'mateBore')) continue;   // MW.889: listed under the Belt drive tick
        if (f.kind === 'spring' && !springFieldShown(f, k)) continue;   // 0.15 MW.677
        if (f.kind === 'bracket' && !bracketShows(f, k)) continue;
        if (f.kind === 'hook' && !hookShows(f, k)) continue;
        if (f.kind === 'spline' && !splineShows(f, k)) continue;
        if (f.kind === 'hinge' && !hingeShows(f, k)) continue;   // 0.14 MW.460
        if ((k === 'clearance' || k === 'gap' || k === 'wall') && f.kind === 'clip' && !f.catch) continue;
        const cnt = k === 'knuckles' || k === 'holes' || k === 'flutes' || k === 'lobes' || k === 'holesA' || k === 'holesB' || k === 'rows' || k === 'balls' || k === 'teeth' || k === 'count' || k === 'links' || k === 'guard' || k === 'coverLayers' || k === 'spBends' || k === 'spArms' || k === 'columns' || k === 'beltTeeth' || k === 'mateTeeth' || (k === 'splines' && f.kind === 'pulley');
        const lo = k === 'ribAngle' ? -3600 : (f.kind === 'spring' && k.startsWith('sp') && !SPRING_MAY_BE_ZERO.includes(k)) || (cnt && k !== 'holesA' && k !== 'holesB' && k !== 'balls' && k !== 'guard' && k !== 'mateTeeth') || ['beltPitch', 'toothR', 'curveR', 'flankR', 'grooveBottomW', 'centreDist', 'size', 'height', 'length', 'width', 'thick', 'tip', 'hook', 'studH', 'flangeT', 'knuckle', 'pin', 'wall', 'lead', 'ret', 'fluteD', 'edgeS', 'skirtH', 'pointW', 'pointH', 'bore', 'flat', 'boreDepth', 'setH', 'setD', 'legA', 'legB', 'gussetT', 'slot', 'plateH', 'reach', 'bend', 'tipH', 'arm', 'od', 'root', 'toothH', 'hubOd', 'hubLen', 'cable', 'baseT', 'pipe', 'gripLen', 'bar', 'magnetD', 'magnetH', 'cell', 'cellWall', 'rim', 'mouth', 'sink', 'boxD', 'labelW', 'labelH', 'labelT', 'gripW', 'gripD', 'slotW', 'slotH', 'spacingUp', 'tongueT', 'tongueW', 'turnL', 'legT', 'legL', 'catchH', 'pegD', 'pegLen', 'lipD', 'lipT'].includes(k) && !(k === 'holes' && f.kind === 'cleat') && !(k === 'hubLen' && f.kind === 'pulley') && !(k === 'reach' && f.kind === 'boardjoiner') ? 0.000001 : 0;
        const tw = f.kind === 'pulley' && f.groove === 'teeth' && (k === 'width' || k === 'collarD') ? '_teeth'   // MW.35: the belt width and the flanges
          : f.kind === 'clamp' && f.clampStyle === 'pclip' && (k === 'thick' || k === 'earLen' || k === 'gap') ? '_pclip'   // MW.1018
          : k === 'spacing' && (f.boardHoles === 'slot' || f.pegStyle === 'slots' || f.joinFor === 'slots') ? '_slots' : '';   // 0.15: across, for slots
        if (k === 'boreTurn') {   // 0.16 MW.1219: may be negative, and absent means 0; Half tooth on a toothed belt pulley
          grid.push(...field(t('gear.field.bore_turn'), numInput(f.boreTurn ?? 0, (v) => set(t('hardware.undo.size'), (g) => { if (v) g.boreTurn = v; else delete g.boreTurn; }), { min: -360, max: 360, key: f.id + '.boreTurn', kind: 'angle' })));
          if (f.groove === 'teeth' && Number.isInteger(f.beltTeeth) && f.beltTeeth > 0) grid.push(el('span', { className: 'k' }, ''), el('button', { type: 'button', className: 'btn btn-sm btn-outline-secondary', dataset: { gearHalfTooth: '1' }, onclick: () => set(t('hardware.undo.size'), (g) => { g.boreTurn = 180 / g.beltTeeth; }) }, t('gear.bore.half_tooth')));
          continue;
        }
        grid.push(...field(t('hardware.label.' + f.kind + '.' + k.toLowerCase() + tw), numInput(f[k], (v) => set(t('hardware.undo.size'), (g) => { g[k] = cnt ? Math.round(v) : v; if (k === 'clearance') delete g.followClearance; if (f.kind === 'pulley' && g.toothForm === 'curved' && (PULLEY_PROFILE_KEYS.includes(k))) g.profile = profileOf(g); if (k === 'tagD' || k === 'tagT') g.tagSize = 'custom'; }), { min: lo, key: f.id + '.' + k })));
        if (f.kind === 'boardpegs' && k === 'columns' && f.pegStyle !== 'wire') pegPlaceRows(f, grid, { field, numInput, set });   // 0.16 MW.1576
      }
      if (f.kind === 'hinge' && f.mode !== 'living' && f.holes > 0) grid.push(...field(t('hardware.ui.screw'), selectInput(SCREW_NAMES.map((k) => [k, k]), f.screw, (v) => set(t('hardware.undo.choice'), (g) => { g.screw = v; }))));
      if (f.kind !== 'seatpad' && f.kind !== 'fanmount') grid.push(check(t('app.props.reverse'), f.reverse, (v) => set(t('app.undo.reverse'), (g) => { g.reverse = v; })));
      grid.push(...followRows(f, { check, set, part: () => ctx.part }));   // ORS4.29
      out.push(...gridOut('feature'));
      grid.length = 0;
      try {
        if (WALLMOUNT_KINDS.includes(f.kind)) out.push(...wallmountNotes(f, r, el));   // 0.15 MW.645; their own read-outs only
        else if (f.kind === 'drawerbox') out.push(...drawerNotes(f, el));   // 0.16 MW.1596
        else if (f.kind === 'adapter') out.push(...adapterNotes(f, el, ctx.part.resolution));   // 0.16 MW.1627
        else if (CABLE_KINDS.includes(f.kind)) {   // 0.15 MW.650: its own read-outs only
          out.push(...cableNotes(f, { el }));
        } else if (f.kind === 'standoff') {
          const S = standoffFacts(f);
          if (Number.isFinite(S.volume)) out.push(el('p', { className: 'pc-note', dataset: { hardwareVolume: String(S.volume), hardwareHole: String(S.hole) } }, t('hardware.ui.facts.standoff', { v: (+S.volume.toPrecision(8)).toLocaleString('en-US', { maximumFractionDigits: 4 }), hole: S.hole ? R(S.hole) : '-', h: R(S.height) })));
          if (S.ribsLeftOut) out.push(el('p', { className: 'pc-note', dataset: { hardwareRibsNote: '' } }, t('hardware.ui.facts.ribs_left_out')));   // ORS4.29
          if (S.ribsLeftOut) out.push(el('p', { className: 'pc-note', dataset: { hardwareRibDraft: String(f.ribDraft || 0) } }, f.ribDraft > 0
            ? t('hardware.ui.facts.rib_draft', { deg: String(f.ribDraft), foot: R(f.ribT), top: R(Math.max(0, ribTopT(f))) })
            : t('hardware.ui.facts.rib_draft_none')));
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
        } else if (f.kind === 'pulley') {   // 0.15 MW.774
          const Pf = pulleyFacts(f);
          if (f.centre === 'bore' && f.shaft !== 'round') out.push(boreTurnNote(f.shaft, pulleyTurnOf(f)));   // 0.16 MW.1219
          if (f.groove === 'teeth') {   // MW.35: the pitch and outside diameters always (they replace the typed one), the groove, and the belt length
            const T = Pf.teethGroove;
            if (Number.isFinite(T.od) && T.od > 0) out.push(el('p', { className: 'pc-note', dataset: { pulleyPitch: String(T.pitchD), pulleyOd: String(T.od) } }, t('hardware.ui.facts.pulley_pitch', { n: f.beltTeeth, p: R(f.beltPitch), pd: R(T.pitchD), od: R(T.od) })));
            if (f.toothForm === 'curved') out.push(el('p', { className: 'pc-note', dataset: { pulleyProfile: profileOf(f), pulleyProfileChecked: PULLEY_PROFILES_CHECKED ? '1' : '0' } }, t('hardware.ui.profile.note')));
            if (Number.isFinite(T.u) && T.beta < Math.PI / f.beltTeeth && Pf.wallLeft >= 0) {
              out.push(el('p', { className: 'pc-note', dataset: { pulleyBottom: String(Pf.bottomD), pulleyWall: String(Pf.wallLeft), pulleyHeight: String(Pf.height), pulleyDepth: String(T.depth), pulleyVolume: Number.isFinite(Pf.volume) ? String(Pf.volume) : '' } },
                t('hardware.ui.facts.pulley_teeth', { w: R(2 * T.beta * Pf.R), depth: R(T.depth), land: R((2 * Math.PI / f.beltTeeth - 2 * T.beta) * Pf.R), d: R(Pf.bottomD), wall: R(Pf.wallLeft), h: R(Pf.height) })));
              if (Number.isFinite(Pf.volume)) out.push(el('p', { className: 'pc-note' }, t('hardware.ui.facts.pulley_volume', { v: (+Pf.volume.toPrecision(8)).toLocaleString('en-US', { maximumFractionDigits: 4 }) })));
            }
            const B = beltFacts(f);
            if (B && !B.why) out.push(el('p', { className: 'pc-note', dataset: { pulleyBelt: [B.length, B.beltTeeth, B.centre].join(',') } }, t('hardware.ui.facts.pulley_belt', { m: f.mateTeeth, c: R(f.centreDist), length: R(B.length), z: B.beltTeeth, zl: R(B.beltTeeth * f.beltPitch), cz: R(B.centre) })));
            else if (B) out.push(el('p', { className: 'pc-note', dataset: { pulleyBeltWhy: B.why } }, t('hardware.ui.facts.pulley_belt_' + B.why, { min: B.why === 'mate' ? 10 : R(B.least), max: 200 })));
            if (f.mateTeeth > 0) {   // MW.889: the belt drive, under the belt read-out
              const DF = driveFacts(f), dg = [check(t('hardware.ui.drive'), f.drive === true, (v) => set(t('hardware.undo.drive'), (g) => { if (v) g.drive = true; else delete g.drive; }))], pick = (k, list) => dg.push(...field(t('hardware.ui.' + k.toLowerCase()), selectInput(list.map((x) => [x, t('hardware.ui.' + k.toLowerCase() + '.' + x)]), f[k], (v) => set(t('hardware.undo.choice'), (g) => { g[k] = v; }))));
              if (f.drive === true) {
                pick('driveFit', PULLEY_DRIVE_FITS); pick('beltForm', PULLEY_BELT_FORMS);
                for (const k of ['beltT', 'mateBore']) dg.push(...field(t('hardware.label.pulley.' + k.toLowerCase()), numInput(f[k], (v) => set(t('hardware.undo.size'), (g) => { g[k] = v; }), { min: 0.000001, key: f.id + '.' + k })));
              }
              out.push(el('div', { className: 'pc-props', dataset: { pulleyDrive: '' } }, ...dg));
              if (f.drive === true && DF) {
                out.push(el('p', { className: 'pc-note', dataset: { pulleyDriveFacts: [DF.n, DF.length, DF.centre, DF.toothed ? 'teeth' : 'plain'].join(',') } }, t(DF.toothed ? 'hardware.ui.facts.pulley_drive' : 'hardware.ui.facts.pulley_drive_plain', { z: DF.n, length: R(DF.length), c: R(DF.centre) })));
                if (DF.why) out.push(el('p', { className: 'pc-note', dataset: { pulleyDriveWhy: DF.why } }, t('hardware.ui.facts.pulley_drive_why_' + DF.why, { c: R(DF.centre), length: R(DF.length), p: R(f.beltPitch) })));
                out.push(el('p', { className: 'pc-note' }, t('hardware.ui.pulley_drive_note')));
              } else if (f.drive === true) out.push(el('p', { className: 'pc-note', dataset: { pulleyDriveWhy: 'plain' } }, t('hardware.ui.facts.pulley_drive_why_plain')));
            }
          } else if (Number.isFinite(Pf.bottomD) && Pf.wallLeft >= 0) {
            const vol = Number.isFinite(Pf.volume) ? String(Pf.volume) : '';
            out.push(el('p', { className: 'pc-note', dataset: { pulleyBottom: String(Pf.bottomD), pulleyWall: String(Pf.wallLeft), pulleyHeight: String(Pf.height), pulleyFlat: String(Pf.botW), pulleyVolume: vol } },
              t(f.groove === 'round' ? 'hardware.ui.facts.pulley_round' : 'hardware.ui.facts.pulley_v', { d: R(Pf.bottomD), wall: R(Pf.wallLeft), h: R(Pf.height), flat: R(Math.max(0, Pf.botW)), rope: R(f.ropeD), angle: R(f.vAngle), depth: R(f.grooveDepth) })));
            if (f.centre === 'bearing' && Pf.lip > 0) out.push(el('p', { className: 'pc-note', dataset: { pulleySeat: [2 * Pf.seatR, f.seatW, Pf.lip].map(R).join(',') } }, t('hardware.ui.facts.pulley_seat', { d: R(2 * Pf.seatR), w: R(f.seatW), lip: R(Pf.lip), hole: R(2 * Math.max(0, Pf.lipHoleR)) })));
            if (vol) out.push(el('p', { className: 'pc-note' }, t('hardware.ui.facts.pulley_volume', { v: (+Pf.volume.toPrecision(8)).toLocaleString('en-US', { maximumFractionDigits: 4 }) })));
          }
          if (f.collar === 'both') out.push(el('p', { className: 'pc-note', dataset: { pulleyCollarNote: '' } }, t('hardware.ui.pulley_collar_note')));
          out.push(el('p', { className: 'pc-note' }, t(f.groove === 'teeth' ? 'hardware.ui.pulley_teeth_note' : 'hardware.ui.pulley_note')));
        } else if (f.kind === 'clamp') {   // 0.14 MW.459
          const Cl = clampFacts(f);
          if (f.clampStyle === 'pclip') {   // MW.1018
            if (Number.isFinite(Cl.hole)) out.push(el('p', { className: 'pc-note', dataset: { pclip: [Cl.ringId, Cl.ringOd, f.thick, Cl.earLen, Cl.hole].map(R).join(',') } },
              t('hardware.ui.facts.pclip', { id: R(Cl.ringId), thick: R(f.thick), ear: R(Cl.earLen), hole: R(Cl.hole) })));
            out.push(el('p', { className: 'pc-note' }, t('hardware.ui.pclip_note')));
          } else if (f.clampStyle === 'strap') {
            if (Number.isFinite(Cl.hole)) out.push(el('p', { className: 'pc-note', dataset: { strap: [Cl.ringId, Cl.long, Cl.high, Cl.hole, Cl.cbore ? Cl.cboreD : 0, Cl.cbore ? Cl.cboreDepth : 0].map(R).join(',') } },
              t('hardware.ui.facts.strap', { id: R(Cl.ringId), long: R(Cl.long), high: R(Cl.high), hole: R(Cl.hole) }) + (Cl.cbore ? ' ' + t('hardware.ui.facts.strap_cbore', { d: R(Cl.cboreD), depth: R(Cl.cboreDepth) }) : '')));
            out.push(el('p', { className: 'pc-note' }, t('hardware.ui.strap_note')));
            if (Cl.ringId2 || f.screws > 1) out.push(el('p', { className: 'pc-note', dataset: { strapScrews: String(Cl.total) } }, Cl.ringId2 ? t('hardware.ui.facts.strap_pipes', { id: R(Cl.ringId2), n: Cl.total }) : t('hardware.ui.clamp_screws', { n: Cl.total })));
            if (f.standoff === true && Number.isFinite(Cl.long)) out.push(el('p', { className: 'pc-note', dataset: { standoff: [Cl.plateT, Cl.long, Cl.total].map(R).join(',') } }, t('hardware.ui.facts.standoff', { t: R(Cl.plateT), long: R(Cl.long), n: Cl.total })),
              el('p', { className: 'pc-note' }, t('hardware.ui.standoff_joined')));
          } else if (Number.isFinite(Cl.len)) {
            out.push(el('p', { className: 'pc-note', dataset: { clampScrew: f.screw + 'x' + Cl.screwLen, clampNut: f.screw, clampLen: String(Cl.len), clampHole: String(Cl.hole), clampPocket: String(Cl.af) } },
              t('hardware.ui.facts.clamp', { screw: f.screw, len: Cl.screwLen, id: R(Cl.ringId), od: R(Cl.ringOd), hole: R(Cl.hole), af: R(Cl.af) })));
            out.push(el('p', { className: 'pc-note' }, t(f.pieces === 2 ? 'hardware.ui.clamp_note_two' : 'hardware.ui.clamp_note_one')));
            if (Cl.slotCount !== undefined) out.push(el('p', { className: 'pc-note', dataset: { slotCount: String(Cl.slotCount), slotSpacing: String(Cl.slotSpacing) } }, t('hardware.ui.facts.slots', { n: Cl.slotCount, s: R(Cl.slotSpacing) }) + (Cl.slotCount2 ? ' ' + t('hardware.ui.facts.slots2', { n: Cl.slotCount2 }) : '')),
              el('p', { className: 'pc-note' }, t('hardware.ui.slots_note')));
            if (Cl.ringId2 || f.screws > 1) {   // 0.15 MW.741: the second bore and the number of screws
              const count = (f.screws || 1) * (Cl.ringId2 ? (f.pieces === 2 ? 3 : 2) : f.pieces === 2 ? 2 : 1);
              out.push(el('p', { className: 'pc-note', dataset: { clampSecond: String(Cl.ringId2 || 0), clampScrews: String(count) } }, Cl.ringId2
                ? t(f.pieces === 2 ? 'hardware.ui.clamp_pipes_two' : 'hardware.ui.clamp_pipes_one', { id: R(Cl.ringId2), apart: R(Cl.apart), n: count })
                : t('hardware.ui.clamp_screws', { n: count })));
            }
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
          out.push(...seatBumperNotes(f, r, el));   // 0.15 MW.649
          if (f.wallAt) out.push(el('p', { className: 'pc-note', dataset: { seatAt: f.wallAt.map(R).join(',') } }, t('hardware.ui.seat_at', { x: R(f.wallAt[0]), y: R(f.wallAt[1]), z: R(f.wallAt[2]) })));
          if (se) out.push(el('p', { className: 'pc-note', dataset: { seatLow: String(se.low), seatHigh: String(se.high), seatTop: se.top === null ? '' : String(se.top) } }, t('hardware.ui.facts.seatpad', { low: R(se.low), high: R(se.high) })));
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.seatpad_note')));
        } else if (f.kind === 'nfcpocket') {   // 0.15 MW.671
          const Ng = nfcGeometry(f), i = r.info?.nfc;
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.facts.nfc', { w: R(Ng.width), h: R(Ng.h), cover: R(Ng.cover), n: f.coverLayers, layer: R(f.layer) })));
          if (i?.pause) {
            out.push(el('p', { className: 'pc-note', dataset: { nfcPause: String(i.pause.z), nfcLayer: String(i.pause.layer), nfcState: i.state } }, nfcPauseWords(i.pause)));
            if (i.state !== 'ok') out.push(el('p', { className: 'pc-note pc-wall-' + (i.state === 'thin' ? 'thin' : 'through'), role: 'status' }, t('hardware.warn.nfc_' + i.state, { wall: R(f.wall) })));
            const words = nfcMetalWords(i);
            out.push(el('p', { className: 'pc-note pc-wall-' + (words.length ? 'thin' : 'ok'), role: 'status', dataset: { nfcMetal: String(words.length ? 1 : 0) } }, words.length ? words.join(' ') : t('hardware.ui.nfc_no_metal', { min: R(i.min) })));
          }
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.nfc_note')));
        } else if (f.kind === 'spring') {   // 0.15 MW.677
          out.push(...springNotes(f, ctx.part, el));
        } else if (f.kind === 'magnetpocket') {
          const Mg = magnetFacts(f), p = r.info?.pocket;
          out.push(el('p', { className: 'pc-note', dataset: { pocketFacts: Mg.shape, pocketVolume: String(Mg.volume) } }, t(Mg.shape === 'hex' ? 'hardware.ui.facts.magnet_hex' : 'hardware.ui.facts.magnet', { d: R(Mg.pocket), depth: R(Mg.depth), well: R(Mg.well), wellh: R(Mg.wellH), corners: R(2 * cornerRadius(Mg.pocket, Mg.shape)) })));
          if (p) out.push(el('p', { className: 'pc-note pc-wall-' + p.state, role: 'status', dataset: { pocketState: p.state, pocketUnder: String(p.under), pocketBeside: String(p.beside) } },
            t('hardware.ui.pocket_' + p.state, { under: R(p.under), beside: R(p.beside), wall: R(p.min) })));
          if (f.cover > 0) out.push(el('p', { className: 'pc-note' }, t('hardware.ui.magnet_pause', { at: R(Mg.seat) })));
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.magnet_note')));
        } else if (f.kind === 'honeypanel') {
          const h = r.info?.honey;
          if (h) out.push(el('p', { className: 'pc-note', dataset: { honeyCells: String(h.cells), honeyShare: String(h.share), honeyVolume: String(honeyFacts(f, h.cells).volume) } }, t('hardware.ui.facts.honey', { n: h.cells.toLocaleString('en-US'), share: String(+(100 * h.share).toFixed(1)) })));
        } else if (f.kind === 'fanmount') {   // 0.15 MW.646
          const s = fanSizes(f), made = r.info?.fan;
          if (s) out.push(el('p', { className: 'pc-note', dataset: { fanSpacing: String(s.spacing), fanHole: String(s.hole), fanOpen: String(s.open), fanDepth: made ? String(made.depth) : '' } }, t('hardware.ui.facts.fanmount', { n: f.frame, s: R(s.spacing), hole: R(s.hole), open: R(s.open) })));
          if (made) out.push(el('p', { className: 'pc-note' }, t(made.measured ? 'hardware.ui.fan_depth_wall' : 'hardware.ui.fan_depth_typed', { depth: R(made.depth) })));
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.fan_note')));
        } else if (f.kind === 'fanblank') {
          const Fb = fanblankFacts(f);
          if (Number.isFinite(Fb.volume)) out.push(el('p', { className: 'pc-note', dataset: { fanSpacing: String(Fb.spacing), fanHole: String(Fb.hole), fanVolume: String(Fb.volume) } }, t('hardware.ui.facts.fanblank', { n: f.frame, d: R(f.height), s: R(Fb.spacing), hole: R(Fb.hole) })));
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.fan_note')));
        } else if (f.kind === 'monitorplate') {
          const Mp = monitorFacts(f);
          out.push(el('p', { className: 'pc-note', dataset: { plateHoles: String(Mp.holes.length), plateVolume: String(Mp.volume) } }, t('hardware.ui.facts.monitorplate', { n: Mp.holes.length, d: R(Mp.hole) })));
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.plate_note')));
        } else if (f.kind === 'openbox') {
          const Ob = openboxFacts(f);
          if (Ob.round) out.push(el('p', { className: 'pc-note', dataset: { openboxInD: String(Ob.inD), ...(Number.isFinite(Ob.volume) ? { openboxVolume: String(Ob.volume) } : {}) } }, t('hardware.ui.facts.cup', { d: R(Ob.inD), z: R(Ob.inHeight) })));
          else if (Number.isFinite(Ob.volume)) out.push(el('p', { className: 'pc-note', dataset: { openboxRadius: String(Ob.radius), openboxInner: String(Ob.inner), openboxVolume: String(Ob.volume) } },
            t('hardware.ui.facts.openbox', { x: R(Ob.inLength), y: R(Ob.inWidth), z: R(Ob.inHeight), r: R(Ob.radius), ri: R(Ob.inner) })));
          out.push(...openboxNotes(f, el));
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
        } else if (f.kind === 'plainbearing') {   // 0.16 MW.1271
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.typed_note')));
          if (!plainProblem(f)) {
            const Pb = plainFacts(f);
            out.push(el('p', { className: 'pc-note', dataset: { plainGap: String(f.clearance), plainRidge: String(f.ridge), plainVolume: String(Pb.volume) } },
              t('hardware.ui.facts.plain', { gap: R(f.clearance), ridge: R(f.ridge), inner: R(Pb.innerWall), outer: R(Pb.outerWall), behind: R(Pb.behind), volume: (+Pb.volume.toPrecision(8)).toLocaleString('en-US', { maximumFractionDigits: 4 }) })));
          }
          out.push(el('p', { className: 'pc-note' }, t('hardware.ui.plain_note')));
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
    } else if (f.type === 'edgeprofile') {   // 0.15 MW.335
      const block = [];
      edgeprofileRows(f, grid, block, { field, selectInput, numInput, check, set, ctx });
      out.push(...gridOut('feature'), ...block);
      grid.length = 0;
      out.push(refList(f, 'edges'));
      if (ctx.mode === 'pick' && ctx.editing === f.id) out.push(faceClickRow());
    } else if (f.type === 'knurl') {   // 0.13 MW.18
      grid.push(...field(t('knurl.ui.style'), selectInput(KNURL_STYLES.map((k) => [k, t('knurl.ui.style.' + k)]), f.style, (v) => set(t('knurl.undo.style'), (g) => { g.style = v; }))));
      for (const k of f.style === 'diamond' ? ['pitch', 'depth', 'helix', 'chamfer'] : ['pitch', 'depth', 'chamfer']) grid.push(...field(t('knurl.field.' + k), numInput(f[k], (v) => set(t('knurl.undo.size'), (g) => { g[k] = v; }), { min: k === 'chamfer' ? 0 : 0.000001, key: f.id + '.' + k })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t('knurl.ui.note')));
      out.push(el('p', { className: 'pc-props-sub' }, t('knurl.ui.faces')), refList(f, 'faces'));
      for (const gr of ctx.regen?.results?.get(f.id)?.info?.grooves || []) out.push(el('p', { className: 'pc-note', dataset: { knurlGrooves: String(gr.count) } }, t('knurl.ui.result', { dia: String(+gr.dia.toFixed(3)), count: gr.count, pitch: String(+gr.pitch.toFixed(4)), ms: ctx.regen.results.get(f.id).info.ms })));
    } else if (f.type === 'deform') {   // 0.14 MW.288
      grid.push(...field(t('deform.ui.kind'), selectInput(DEFORM_KINDS.map((k) => [k, t('deform.ui.kind.' + k)]), f.kind, (v) => set(t('deform.undo.kind'), (g) => { g.kind = v; delete g.by; delete g.radius; if (v !== 'bend') delete g.bodies; g.amount = { twist: 90, bend: 90, taper: 0.5, bulge: 1.5, stretch: 1.5, flow: 0 }[v]; if (v === 'flow') { g.curve = g.curve || []; g.fit = g.fit || 'keep'; } }))));
      grid.push(...field(t('app.props.axis'), dirSelect(f, 'dir')));
      const amt = DEFORM_AMOUNT[f.kind];
      const byRadius = bendByRadius(f);   // 0.16 MW.1094
      if (f.kind === 'bend') grid.push(...field(t('deform.ui.by'), selectInput([['angle', t('deform.ui.by.angle')], ['radius', t('deform.ui.by.radius')]], byRadius ? 'radius' : 'angle', (v) => set(t('deform.undo.by'), (g) => {
        if (v === 'radius' && g.by !== 'radius') { if (Math.abs(g.amount) > 1e-9 && g.hi > g.lo) { g.by = 'radius'; g.radius = radiusForAngle(g.lo, g.hi, g.amount); } }   // the radius that gives the present angle: the body does not jump
        else if (v === 'angle') { delete g.by; delete g.radius; }
      }))));
      if (byRadius) grid.push(...field(t('deform.field.radius'), numInput(f.radius, (v) => set(t('deform.undo.radius'), (g) => { g.radius = v; syncBend(g); }), { min: 0.001, max: 1000000, key: f.id + '.radius' })));
      else grid.push(...field(t(f.kind === 'flow' ? 'deform.field.twist' : amt.unit === 'deg' ? 'deform.field.angle' : 'deform.field.factor.' + f.kind), numInput(f.amount, (v) => set(t('deform.undo.amount'), (g) => { g.amount = v; }), { min: amt.min, max: amt.max, key: f.id + '.amount' })));
      if (byRadius) grid.push(el('span', { className: 'k' }), el('span', { className: 'v pc-note', dataset: { deformAngle: String(+bendAngle(f).toFixed(4)) } }, t('deform.ui.radius_angle', { angle: String(+bendAngle(f).toFixed(2)) })));
      grid.push(...field(t('deform.field.lo'), numInput(f.lo, (v) => set(t('deform.undo.limits'), (g) => { g.lo = v; syncBend(g); }), { min: -100000, max: 100000, key: f.id + '.lo' })));
      grid.push(...field(t('deform.field.hi'), numInput(f.hi, (v) => set(t('deform.undo.limits'), (g) => { g.hi = v; syncBend(g); }), { min: -100000, max: 100000, key: f.id + '.hi' })));
      if (f.kind === 'flow') grid.push(...field(t('deform.ui.flow.fit'), selectInput([['keep', t('deform.ui.flow.fit.keep')], ['stretch', t('deform.ui.flow.fit.stretch')]], f.fit || 'keep', (v) => set(t('deform.undo.fit'), (g) => { g.fit = v; }))));   // 0.15 MW.614
      else grid.push(check(t('deform.ui.symmetric'), f.symmetric === true, (v) => set(t('deform.undo.symmetric'), (g) => { g.symmetric = v; })));
      if (f.kind === 'bend') grid.push(...field(t('deform.field.turn'), numInput(f.turn ?? 0, (v) => set(t('deform.undo.turn'), (g) => { g.turn = v; }), { min: -3600, max: 3600, key: null })));
      grid.push(...field(t('deform.field.fineness'), numInput(f.fineness ?? 0, (v) => set(t('deform.undo.fineness'), (g) => { g.fineness = v; }), { min: 0, max: 100000, key: f.id + '.fineness' })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      if (f.kind === 'bend') out.push(el('div', { className: 'pc-block', dataset: { deformWrap: '1' } }, el('div', { className: 'pc-actions' }, ctx.BUI.pickBtn(f, 'wrap', 'wrap', t('deform.ui.wrap'))), el('p', { className: 'pc-note' }, t('deform.ui.wrap.note')), byRadius ? el('p', { className: 'pc-note' }, t('deform.ui.radius_note')) : null));   // 0.16 MW.1094
      if (f.kind === 'bend') { const wl = ctx.BUI.wrapList(f); if (wl) out.push(wl); }   // 0.16 MW.1625
      if (f.kind === 'flow') {   // 0.15 MW.614: the curve: sketches ticked, model edges picked
        const inCurve = new Set((f.curve || []).filter((x) => x.sketch).map((x) => x.sketch));
        const sks = ctx.part.features.slice(0, P.indexOf(ctx.part, f.id)).filter((g) => g.type === 'sketch');
        const edges = (f.curve || []).map((x, i) => (x.edge ? el('li', {}, el('span', { className: 'grow' }, t('deform.ui.flow.edge', { a: x.edge.faces[0], b: x.edge.faces[1] })), ctx.btn(t('deform.ui.flow.remove'), () => set(t('deform.undo.curve'), (g) => { g.curve.splice(i, 1); }), 'pc-linkbtn')) : null)).filter(Boolean);
        out.push(el('div', { className: 'pc-block', dataset: { flowCurve: '1' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('deform.ui.flow.curve')),
          el('div', { className: 'pc-checks' }, ...sks.map((g) => ctx.pathPick.halfTick(f, 'curve', g, check(g.name, inCurve.has(g.id), (v) => set(t('deform.undo.curve'), (h) => { h.curve = v ? [...(h.curve || []), { sketch: g.id }] : (h.curve || []).filter((x) => x.sketch !== g.id); }))))),
          edges.length ? el('ul', { className: 'pc-list' }, ...edges) : null, el('div', { className: 'pc-actions' }, ctx.BUI.pickBtn(f, 'curve', 'pathEdge', t('deform.ui.flow.pick'))), ctx.pathPick.block(f, 'curve')));
        if (!(f.curve || []).length) out.push(el('p', { className: 'pc-note' }, t('deform.ui.flow.none')));
      }
      out.push(el('p', { className: 'pc-note' }, t('deform.ui.note.' + f.kind)));
      out.push(el('p', { className: 'pc-note' }, t('deform.ui.faceted')));
      const dfm = ctx.regen?.results?.get(f.id)?.info?.deformed;
      if (dfm?.flow) out.push(el('p', { className: 'pc-note', dataset: { flowLength: String(+dfm.flow.length.toFixed(4)) } }, t('deform.ui.flow.result', { length: String(+dfm.flow.length.toFixed(3)), radius: Number.isFinite(dfm.flow.minRadius) ? String(+dfm.flow.minRadius.toFixed(2)) : '∞', closed: dfm.flow.closed ? t('deform.ui.flow.closed') : '' })));
      if (dfm) out.push(el('p', { className: 'pc-note', dataset: { deformVolume: String(+dfm.volume.toFixed(4)), deformVolume0: String(+dfm.volume0.toFixed(4)), deformTris: String(dfm.tris) } },
        t('deform.ui.result', { vol0: String(+dfm.volume0.toFixed(2)), vol: String(+dfm.volume.toFixed(2)), tris: String(dfm.tris), edge: String(+dfm.maxEdge.toFixed(2)) })));
    } else if (f.type === 'plainthread') {   // 0.16 MW.1427: a modelled thread made plain
      grid.push(...field(t('plainthread.field.diameter'), numInput(+(2 * f.r).toFixed(6), (v) => set(t('plainthread.undo.edit'), (g) => { g.r = v / 2; g.reach = Math.max(g.reach, v / 2 + 0.02); g.core = Math.min(g.core, Math.max(0, v / 2 - 0.02)); }), { min: 0.002, max: 100000, key: f.id + '.r' })));
      grid.push(...field(t('plainthread.field.len'), numInput(f.len, (v) => set(t('plainthread.undo.edit'), (g) => { g.len = v; }), { min: 0.001, max: 100000, key: f.id + '.len' })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t('plainthread.ui.note.' + f.side)));
    } else if (f.type === 'reblend') {   // 0.16 MW.1353
      // what each pick is: from the step when it is built, else asked of the part as it stands (picking shows it before this step)
      const done = ctx.regen?.results?.get(f.id)?.info?.picks;
      const found = done ? done.map((x) => ({ name: x.face, kind: x.was, size: x.size, d2: x.d2 }))
        : f.faces.map((ref) => { const i = ctx.regen?.faces ? findFace(ctx.regen.faces, ref) : -1; const b = i >= 0 ? blendAt(ctx.regen, i) : {}; return { name: ref.name, ...b }; }).filter((x) => x.kind);
      const kind = f.kind || found[0]?.kind || 'fillet';
      grid.push(el('span', { className: 'k' }, t('reblend.ui.kind')), selectInput([['fillet', t('reblend.ui.fillet')], ['chamfer', t('reblend.ui.chamfer')]], kind, (v) => set(t('reblend.undo.kind'), (g) => { g.kind = v; if (!(g.size > 0)) g.size = found[0]?.size ?? 0; })));
      grid.push(...field(t(kind === 'fillet' ? 'reblend.field.radius' : 'reblend.field.distance'), numInput(f.size > 0 ? f.size : found[0]?.size ?? 0, (v) => set(t('reblend.undo.size'), (g) => { g.size = v; g.kind = g.kind || kind; }), { min: 0.001, max: 100000, key: f.id + '.size' })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      for (const x of found) out.push(el('p', { className: 'pc-note', dataset: { reblendFound: x.kind, reblendSize: String(+x.size.toFixed(6)) } },
        t('reblend.ui.found_' + x.kind, { face: faceWords(x.name), size: String(+x.size.toFixed(3)) + (x.d2 !== undefined ? ' × ' + +x.d2.toFixed(3) : '') + ' mm' })));
      out.push(el('p', { className: 'pc-note' }, t('reblend.ui.note')));
      out.push(el('p', { className: 'pc-props-sub' }, t('reblend.ui.faces')), refList(f, 'faces'));
    } else if (f.type === 'resizehole') {   // 0.15 MW.811
      const done = ctx.regen?.results?.get(f.id)?.info?.resizedHole;
      const faces = ctx.regen?.faces || [], wall = f.faces?.[0] ? faces[findFace(faces, f.faces[0])] : null;
      const axis = done?.axis || wall?.axis?.d, ax = axis ? moveAxes(axis) : null;
      const move = (k, i) => (ax?.names ? t('resizehole.ui.move_along', { axis: ax.names[i] }) : t(k === 'moveU' ? 'resizehole.field.move_u' : 'resizehole.field.move_v'));
      grid.push(...field(t('resizehole.field.diameter'), numInput(f.diameter > 0 ? f.diameter : done?.d ?? (wall?.r > 0 ? +(2 * wall.r).toFixed(6) : 0), (v) => set(t('resizehole.undo.diameter'), (g) => { g.diameter = v; }), { min: 0.001, max: 100000, key: f.id + '.diameter' })));
      for (const [i, k] of ['moveU', 'moveV'].entries()) grid.push(...field(move(k, i), numInput(f[k], (v) => set(t('resizehole.undo.move'), (g) => { g[k] = v; }), { min: -100000, max: 100000, key: f.id + '.' + k })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t('resizehole.ui.note')));
      out.push(el('p', { className: 'pc-props-sub' }, t('resizehole.ui.faces')), refList(f, 'faces'));
      if (done) out.push(el('p', { className: 'pc-note', dataset: { resizeKind: done.kind, resizeDiameter: String(+done.d.toFixed(6)), resizeVolume: String(+done.volume.toFixed(4)), resizeVolume0: String(+done.volume0.toFixed(4)) } },
        t('resizehole.ui.result.' + done.kind, { from: String(+done.d0.toFixed(3)), to: String(+done.d.toFixed(3)), vol: String(+done.volume.toFixed(2)), vol0: String(+done.volume0.toFixed(2)) })));
    } else if (f.type === 'splitface') {   // 0.15 MW.820
      const before = ctx.part.features.slice(0, P.indexOf(ctx.part, f.id));
      const topts = [['base:front', V.PLANE_NAMES.front], ['base:top', V.PLANE_NAMES.top], ['base:right', V.PLANE_NAMES.right],
        ...before.filter((g) => g.type === 'plane').map((g) => ['ref:' + g.id, g.name]),
        ...before.filter((g) => g.type === 'sketch').map((g) => ['sketch:' + g.id, g.name])];
      const tk = f.tool?.kind === 'base' ? 'base:' + f.tool.name : f.tool?.kind === 'ref' ? 'ref:' + f.tool.feature : f.tool?.kind === 'sketch' ? 'sketch:' + f.sketch : 'face';
      if (tk === 'face') topts.push(['face', t('splitface.ui.cutter.face', { face: faceWords(f.tool.face.name) })]);
      const sel = selectInput(topts, tk, (v) => {
        if (v === 'face') return;
        const [k, a] = v.split(':');
        set(t('splitface.undo.cutter'), (g) => { g.tool = k === 'base' ? { kind: 'base', name: a } : k === 'ref' ? { kind: 'ref', feature: a } : { kind: 'sketch' }; if (k === 'sketch') g.sketch = a; else delete g.sketch; });
      });
      sel.dataset.splitfaceCutter = '1';
      grid.push(...field(t('splitface.ui.cutter'), sel));
      out.push(...gridOut('feature'));
      grid.length = 0;
      const waiting = ctx.mode === 'pick' && ctx.editing === f.id && CUTPICK.id === f.id;
      out.push(el('div', { className: 'pc-actions' }, ctx.btn(t(waiting ? 'splitface.ui.picking' : 'splitface.ui.pick_cutter'), () => {
        if (waiting) { CUTPICK.id = null; ctx.renderAll(); return; }
        if (!(ctx.mode === 'pick' && ctx.editing === f.id)) startPick(f.id);
        if (!(ctx.mode === 'pick' && ctx.editing === f.id)) return;   // startPick refused and said why
        CUTPICK.id = f.id; ctx.renderAll(); status(t('splitface.ui.pick_cutter_now'), true);
      }, waiting ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { splitfacePick: '1' } })));
      out.push(el('p', { className: 'pc-note' }, t('splitface.ui.note')));
      out.push(el('p', { className: 'pc-props-sub' }, t('splitface.ui.faces')), refList(f, 'faces'));
      const sp = ctx.regen?.results.get(f.id)?.info?.splitFace;
      if (sp) {
        const several = new Set(sp.faces.map((x) => x.solid)).size > 1;   // 0.16 MW.1415: listed under each solid
        let under = 0;
        for (const x of several ? [...sp.faces].sort((a, b) => a.solid - b.solid) : sp.faces) {
          if (several && x.solid !== under) { under = x.solid; out.push(el('p', { className: 'pc-props-sub', dataset: { splitfaceSolid: String(under) } }, t('splitface.ui.solid', { n: under }))); }
          out.push(el('p', { className: 'pc-note', dataset: { splitfaceAreas: x.areas.map((a) => +a.toFixed(4)).join(',') } },
            t('splitface.ui.result', { face: faceWords(x.face), a: String(+x.areas[0].toFixed(2)), b: String(+x.areas[1].toFixed(2)) })));
        }
      }
    } else if (f.type === 'moveface' && f.copy) {   // 0.16 MW.1583: a second one of the picked shape
      grid.push(check(copyWords('moveface.copy.label'), true, () => set(copyWords('moveface.copy.undo.copy'), (g) => { for (const k of ['copy', ...COPY_SHIFTS, 'angle', 'axis']) delete g[k]; g.dir = 'normal'; g.distance = 5; })));
      for (const k of COPY_SHIFTS) grid.push(...field(copyWords('moveface.copy.field.' + k), numInput(f[k], (v) => set(copyWords('moveface.copy.undo.move'), (g) => { g[k] = v; }), { min: -100000, max: 100000, key: f.id + '.' + k })));
      const angleIn = numInput(f.angle, (v) => set(copyWords('moveface.copy.undo.turn'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle', kind: 'angle' });
      grid.push(...field(copyWords('moveface.copy.field.angle'), angleIn));
      const axisSel = selectInput(COPY_AXES.map((k) => [k, copyWords('moveface.copy.axis.' + k)]), f.axis, (v) => set(copyWords('moveface.copy.undo.axis'), (g) => { g.axis = v; }));
      axisSel.dataset.copyAxis = '1';
      grid.push(...field(copyWords('moveface.copy.field.axis'), axisSel));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, copyWords('moveface.copy.note')));
      if (ctx.useExact) out.push(el('p', { className: 'pc-note', dataset: { copyExactNote: '1' } }, copyWords('moveface.copy.exact_note')));
      out.push(el('p', { className: 'pc-props-sub' }, t('moveface.ui.faces_many')), refList(f, 'faces'));
      const got = ctx.regen?.results.get(f.id)?.info?.copiedFaces;
      if (got) {
        const lift = liftAxis(got.sit);
        out.push(el('p', { className: 'pc-note', dataset: { copyFaces: String(got.faces) } }, copyWords('moveface.copy.result', { n: got.faces })));
        if (lift) out.push(el('p', { className: 'pc-note', dataset: { copyLift: lift } }, copyWords('moveface.copy.lift_note', { axis: lift.toUpperCase() })));
      }
    } else if (f.type === 'moveface') {   // 0.15 MW.790; 0.17 MW.1494: several faces, and Turn
      grid.push(check(copyWords('moveface.copy.label'), false, () => set(copyWords('moveface.copy.undo.copy'), (g) => { delete g.dir; delete g.distance; delete g.turn; delete g.curved; Object.assign(g, { copy: true, x: 0, y: 0, z: 0, angle: 0, axis: 'face' }); })));
      const turn = f.turn, along = turn ? typeof turn.axis === 'object' : f.dir && typeof f.dir === 'object';
      const linePick = ctx.pick?.kind === 'edge' && ctx.pick.ref && ctx.pick.info?.type === 'line';
      const kindSel = selectInput([['move', t('moveface.ui.kind.move')], ['turn', t('moveface.ui.kind.turn')]], turn ? 'turn' : 'move', (v) => set(t('moveface.undo.kind'), (g) => {
        if (v === 'turn') { g.turn = { axis: 'x', angle: 10 }; delete g.dir; delete g.distance; delete g.curved; } else { delete g.turn; g.dir = 'normal'; g.distance = 5; }
      }));
      kindSel.dataset.movefaceKind = '1';
      grid.push(...field(t('moveface.ui.kind'), kindSel));
      if (turn) {
        const opts = MOVEFACE_AXES.map((k) => [k, t('moveface.ui.dir.' + k)]);
        if (along) opts.push(['edge', t('moveface.ui.dir.edge')]);
        if (linePick) opts.push(['pick', t('moveface.ui.dir.pick')]);
        const axisSel = selectInput(opts, along ? 'edge' : turn.axis, (v) => {
          if (v === 'edge') return;
          const axis = v === 'pick' ? { edge: ctx.pick.ref } : v;
          set(t('moveface.undo.axis'), (g) => { g.turn = { ...g.turn, axis }; });
        });
        axisSel.dataset.movefaceAxis = '1';
        grid.push(...field(t('moveface.ui.axis'), axisSel));
        const angleIn = numInput(turn.angle, (v) => set(t('moveface.undo.angle'), (g) => { g.turn = { ...g.turn, angle: v }; }), { min: -60, max: 60, key: null, kind: 'angle' });
        angleIn.dataset.movefaceAngle = '1';
        grid.push(...field(t('moveface.field.angle'), angleIn));
        ctx.DUI?.turnRows(f, grid);
      } else {
        const opts = MOVEFACE_DIRS.map((k) => [k, t('moveface.ui.dir.' + k)]);
        const free = isVec(f.dir), onEdge = !free && along;   // 0.16 MW.1672: By X, Y, Z
        opts.push(['vec', vecWords('moveface.vec.dir')]);
        if (onEdge) opts.push(['edge', t('moveface.ui.dir.edge')]);
        if (linePick) opts.push(['pick', t('moveface.ui.dir.pick')]);
        const dirSel = selectInput(opts, free ? 'vec' : onEdge ? 'edge' : f.dir, (v) => {
          if (v === 'edge') return;
          if (v === 'vec') {   // a move along an axis is carried over to its own length box
            set(t('moveface.undo.dir'), (g) => { const d = Number.isFinite(g.distance) ? g.distance : 0; g.dir = { v: ['x', 'y', 'z'].map((k) => (g.dir === k ? d : 0)) }; delete g.distance; });
            return;
          }
          const nd = v === 'pick' ? { edge: ctx.pick.ref } : v;
          set(t('moveface.undo.dir'), (g) => { if (isVec(g.dir)) g.distance = Math.hypot(...g.dir.v) || 5; g.dir = nd; });
        });
        dirSel.dataset.movefaceDir = '1';
        grid.push(...field(t('moveface.ui.dir'), dirSel));
        if (free) for (const [k, key] of VEC_KEYS.entries()) {
          const box = numInput(f.dir.v[k], (v) => set(vecWords('moveface.vec.undo'), (g) => { g.dir = { v: g.dir.v.map((x, i) => (i === k ? v : x)) }; }), { min: -100000, max: 100000, key: f.id + '.' + key });
          if (box?.dataset) box.dataset.movefaceVec = 'xyz'[k];
          grid.push(...field(vecWords('moveface.vec.field.' + 'xyz'[k]), box));
        }
        else grid.push(...field(t('moveface.field.distance'), numInput(f.distance, (v) => set(t('moveface.undo.distance'), (g) => { g.distance = v; }), { min: -100000, max: 100000, key: f.id + '.distance' })));
      }
      out.push(...gridOut('feature'));
      grid.length = 0;
      if (turn?.through) out.push(el('div', { className: 'pc-actions' }, ctx.btn(t('moveface.ui.through_middle'), () => setFeature(f.id, t('moveface.undo.through'), (g) => { g.turn = { ...g.turn }; delete g.turn.through; }), 'pc-linkbtn')));
      out.push(el('p', { className: 'pc-note' }, turn ? t('moveface.ui.turn_note') : vecWords('moveface.vec.note_any')));
      out.push(el('p', { className: 'pc-props-sub' }, vecWords('moveface.vec.faces')), refList(f, 'faces'));
      // the body of each picked face, said under the list when the faces lie on several bodies
      const res = ctx.regen?.results?.get(f.id)?.info, mf = res?.movedFace?.refused || res?.movedFace?.still ? null : res?.movedFace, tf = res?.turnedFaces, got = mf || tf;
      if (res?.movedFace?.still) out.push(el('p', { className: 'pc-note', dataset: { movefaceWaits: '1' } }, vecWords('moveface.vec.waits')));
      if (mf?.whole) out.push(el('p', { className: 'pc-note', dataset: { movefaceWhole: String(mf.whole) } }, vecWords('moveface.vec.whole', { n: mf.whole })));
      if (mf?.beside?.length) {   // 0.16 MW.1672: what the faces beside it did; a click marks that face in the view
        out.push(el('p', { className: 'pc-props-sub' }, vecWords('moveface.vec.beside')));
        out.push(el('ul', { className: 'pc-list', dataset: { movefaceBeside: '1' } }, ...mf.beside.map((x) => {
          const b = ctx.btn(vecWords('moveface.vec.did.' + x.did, { face: faceWords(x.name) }), () => {
            const M = ctx.regen?.mesh, tris = [];
            for (let i = 0; M?.triFace && i < M.triFace.length; i++) if (ctx.regen.faces[M.triFace[i]]?.name === x.name) tris.push(i);
            ctx.view?.setHighlight(tris.length ? { tris } : null);
            b.dataset.shown = String(tris.length);
          }, 'pc-linkbtn', { title: vecWords('moveface.vec.show'), dataset: { movefaceDid: x.did, movefaceName: x.name } });
          return el('li', {}, b);
        })));
      }
      if (mf && !mf.bodies) out.push(el('p', { className: 'pc-note', dataset: { movefaceFace: mf.face, movefaceVolume: String(+mf.volume.toFixed(4)), movefaceVolume0: String(+mf.volume0.toFixed(4)) } },
        t('moveface.ui.result', { face: mf.face, vol: String(+mf.volume.toFixed(2)), vol0: String(+mf.volume0.toFixed(2)) })));
      else if (got) {
        const r2 = (v) => String(+v.toFixed(2)), n = got.faces.length;
        const line = el('p', { className: 'pc-note', dataset: { movefaceVolume: String(+got.volume.toFixed(4)), movefaceVolume0: String(+got.volume0.toFixed(4)) } },
          got.bodies ? (got.bodies.length > 3 ? t('offsetface.ui.result_many', { n, bodies: got.bodies.length, vol: r2(got.bodies.reduce((s, b) => s + b.volume, 0)), vol0: r2(got.bodies.reduce((s, b) => s + b.volume0, 0)) })
            : t('offsetface.ui.result_bodies', { n, bodies: got.bodies.length, list: got.bodies.map((b) => t('offsetface.ui.result_body', { body: b.name, vol: r2(b.volume), vol0: r2(b.volume0) })).join('; ') }))
            : t('offsetface.ui.result', { n, vol: r2(got.volume), vol0: r2(got.volume0) }));
        if (got.bodies) line.dataset.movefaceBodies = got.bodies.map((b) => r2(b.volume)).join(' ');
        out.push(line);
      }
    } else if (f.type === 'offsetface') {   // 0.15 ORS4.27
      // 0.17 ORS4.27: by a distance, or onto a face or plane (Replace face)
      const to = f.to, planes = [['', t('offsetface.to.distance')], ['base:front', t('app.mirror.front')], ['base:top', t('app.mirror.top')], ['base:right', t('app.mirror.right')]];
      for (const g of ctx.part.features.slice(0, P.indexOf(ctx.part, f.id))) if (g.type === 'plane') planes.push(['ref:' + g.id, g.name]);
      if (to && to.kind !== 'base' && to.kind !== 'ref') planes.push(['cur', t('offsetface.to.face', { name: P.featureById(ctx.part, to.feature)?.name || to.name || '?' })]);
      const picked = ctx.pick?.kind === 'face' && ctx.pick.flat && ctx.pick.info?.name && !f.faces.some((r) => r.name === ctx.pick.info.name) ? ctx.pick.info.name : null;
      if (picked) planes.push(['pick', t('offsetface.to.picked')]);
      const toSel = selectInput(planes, !to ? '' : to.kind === 'base' ? 'base:' + to.name : to.kind === 'ref' ? 'ref:' + to.feature : 'cur', (v) => {
        if (v === 'cur') return;
        const nr = !v ? null : v === 'pick' ? { kind: 'face', face: 'named', feature: picked.split('.')[0], name: picked } : v.startsWith('ref:') ? { kind: 'ref', feature: v.slice(4) } : { kind: 'base', name: v.slice(5) };
        set(t('offsetface.undo.to'), (g) => { if (nr) g.to = nr; else delete g.to; });
      });
      toSel.dataset.offsetfaceTo = '1';
      grid.push(...field(t('offsetface.field.to'), toSel));
      if (!to) grid.push(...field(t('offsetface.field.distance'), numInput(f.distance, (v) => set(t('offsetface.undo.distance'), (g) => { g.distance = v; }), { min: -100000, max: 100000, key: f.id + '.distance' })));
      for (const w of ctx.regen?.results?.get(f.id)?.info?.offsetFace?.walls || []) {   // MW.1392: the new size of each round wall, beside the distance
        grid.push(el('span', { className: 'k' }, t('offsetface.ui.diameter', { face: faceWords(w.face) })), el('span', { className: 'v', dataset: { offsetfaceDiameter: String(+w.d.toFixed(4)) } }, t('offsetface.ui.diameter_value', { d: String(+w.d.toFixed(3)), d0: String(+w.d0.toFixed(3)) })));
      }
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, to ? t('offsetface.ui.replace_note') + ' ' + t('offsetface.ui.flatten_note') : t('offsetface.ui.note')));
      out.push(el('p', { className: 'pc-props-sub' }, t('offsetface.ui.faces')), refList(f, 'faces'));
      const of = ctx.regen?.results?.get(f.id)?.info?.offsetFace;
      if (of) out.push(el('p', { className: 'pc-note', dataset: { offsetfaceVolume: String(+of.volume.toFixed(4)), offsetfaceVolume0: String(+of.volume0.toFixed(4)) } },
        t('offsetface.ui.result', { n: of.faces.length, vol: String(+of.volume.toFixed(2)), vol0: String(+of.volume0.toFixed(2)) })));
      if (of?.bodies) {   // MW.1352: faces on several bodies: the line says each body (the totals past three)
        const r2 = (v) => String(+v.toFixed(2)), line = out[out.length - 1], sum = (k) => r2(of.bodies.reduce((s, b) => s + b[k], 0));
        line.textContent = of.bodies.length > 3 ? t('offsetface.ui.result_many', { n: of.faces.length, bodies: of.bodies.length, vol: sum('volume'), vol0: sum('volume0') })
          : t('offsetface.ui.result_bodies', { n: of.faces.length, bodies: of.bodies.length, list: of.bodies.map((b) => t('offsetface.ui.result_body', { body: b.name, vol: r2(b.volume), vol0: r2(b.volume0) })).join('; ') });
        line.dataset.offsetfaceBodies = of.bodies.map((b) => r2(b.volume)).join(' ');
      }
    } else if (f.type === 'mergefaces') {   // 0.15 ORS4.27
      out.push(el('div', { className: 'pc-block pc-props' }, check(t('mergefaces.ui.all'), f.all === true, (v) => set(t('mergefaces.undo.all'), (g) => { g.all = v; }))));
      out.push(el('p', { className: 'pc-note' }, t('mergefaces.ui.note')));
      out.push(el('p', { className: 'pc-props-sub' }, t('mergefaces.ui.faces')), refList(f, 'faces'));
      const mg = ctx.regen?.results?.get(f.id)?.info?.mergedFaces;
      if (mg) out.push(el('p', { className: 'pc-note', dataset: { mergedGroups: String(mg.groups), mergedFaces: String(mg.faces) } }, t('mergefaces.ui.result', { faces: mg.faces, groups: mg.groups })));
    } else if (f.type === 'scaleface') {   // 0.14 MW.400
      const sc0 = ctx.regen?.results?.get(f.id)?.info?.scaled;
      // 0.16 MW.1331: a round wall (its step knows it, or the picked face says so), else a flat face
      const picked = f.faces[0] && ctx.regen?.faces?.find((q) => q.name === f.faces[0].name);
      const round = !!sc0?.round || !!f.end || picked?.type === 'cylinder' || picked?.type === 'cone';
      const num = (value, key, extra = {}) => numInput(value, (v) => set(t('scaleface.undo.factor'), (g) => { g[key] = v; }), { min: 0.000001, max: 10000, key: f.id + '.' + key, ...extra });
      grid.push(...field(t('scaleface.ui.mode'), selectInput(SCALEFACE_MODES.map((k) => [k, t(round && k === 'one' ? 'scaleface.ui.mode.oval' : 'scaleface.ui.mode.' + k)]), f.mode, (v) => set(t('scaleface.undo.mode'), (g) => { g.mode = v; if (v !== 'uniform') delete g.inner; }))));
      grid.push(...field(t(f.inner !== undefined ? 'scaleface.ui.outer' : 'scaleface.field.factor'), num(f.factor, 'factor')));
      if (f.mode === 'one') {
        const along = f.dir && typeof f.dir === 'object' && !Array.isArray(f.dir);
        const opts = SCALEFACE_AXES.map((k) => [k, t('scaleface.ui.dir.' + k)]);
        if (along) opts.push(['edge', t('scaleface.ui.dir.edge')]);
        if (ctx.pick?.kind === 'edge' && ctx.pick.ref && ctx.pick.info?.type === 'line') opts.push(['pick', t('scaleface.ui.dir.pick')]);
        grid.push(...field(t('scaleface.ui.dir'), selectInput(opts, along ? 'edge' : typeof f.dir === 'string' ? f.dir : 'x', (v) => {
          if (v === 'edge') return;
          const nd = v === 'pick' ? { edge: ctx.pick.ref } : v;
          set(t('scaleface.undo.dir'), (g) => { g.dir = nd; });
        })));
        grid.push(...field(t('scaleface.field.factor2'), num(f.factor2 ?? 1, 'factor2')));
      }
      if (round) {
        const d = sc0?.round?.axis?.d || (picked?.axis || picked?.surf?.axis)?.d || [0, 1, 0], k = [0, 1, 2].find((i) => Math.abs(d[i]) > 1 - 1e-6);
        const way = (e) => (k === undefined ? t('scaleface.ui.end.' + e) : t('scaleface.ui.end.toward', { axis: (e === 'hi' ? '+' : '−') + 'XYZ'[k] }));
        grid.push(...field(t('scaleface.ui.end'), selectInput([['', t('scaleface.ui.end.both')], ...SCALEFACE_ENDS.map((e) => [e, way(e)])], f.end || '', (v) => set(t('scaleface.undo.end'), (g) => { if (v) g.end = v; else delete g.end; }))));
      } else if (sc0?.ring || f.inner !== undefined) {
        if (f.inner !== undefined) grid.push(...field(t('scaleface.field.inner'), num(f.inner, 'inner')));
      }
      out.push(...gridOut('feature'));
      grid.length = 0;
      if (!round && f.mode === 'uniform' && (sc0?.ring || f.inner !== undefined)) out.push(el('div', { className: 'pc-block pc-props' }, check(t('scaleface.ui.own_inner'), f.inner !== undefined, (v) => set(t('scaleface.undo.factor'), (g) => { if (v) g.inner = g.factor; else delete g.inner; }))));
      out.push(el('p', { className: 'pc-note' }, t(round ? 'scaleface.ui.note_round' : 'scaleface.ui.note')));
      if (sc0?.round?.oval) out.push(el('p', { className: 'pc-note', dataset: { scalefaceOval: '1' } }, t('scaleface.ui.oval')));
      out.push(el('p', { className: 'pc-props-sub' }, t('scaleface.ui.faces')), refList(f, 'faces'));
      const sc = ctx.regen?.results?.get(f.id)?.info?.scaled;
      if (sc) out.push(el('p', { className: 'pc-note', dataset: { scalefaceFace: sc.face, scalefaceVolume: String(+sc.volume.toFixed(4)), scalefaceVolume0: String(+sc.volume0.toFixed(4)) } },
        t('scaleface.ui.result', { face: faceWords(sc.face), vol: String(+sc.volume.toFixed(2)), vol0: String(+sc.volume0.toFixed(2)) })));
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
    } else if (f.type === 'qrcode') {   // 0.15 MW.648: a QR code on a face
      const R = (v) => String(+Number(v).toFixed(3));
      grid.push(...field(t('qrcode.ui.text'), el('input', { type: 'text', className: 'form-control form-control-sm', value: f.text, maxLength: QR_TEXT_MAX, dataset: { qrText: '1' }, onchange: (e) => set(t('qrcode.undo.text'), (g) => { g.text = e.target.value; }) })));
      grid.push(...field(t('qrcode.ui.ecc'), selectInput(QR_ECC.map((k) => [k, t('qrcode.ui.ecc.' + k)]), f.ecc, (v) => set(t('qrcode.undo.ecc'), (g) => { g.ecc = v; }))));
      grid.push(...field(t('qrcode.ui.mode'), selectInput(QR_OPS.map((k) => [k, t('qrcode.ui.mode.' + k)]), f.op, (v) => set(t('qrcode.undo.mode'), (g) => { g.op = v; }))));
      grid.push(...field(t('qrcode.field.size'), numInput(f.size, (v) => set(t('qrcode.undo.size'), (g) => { g.size = v; }), { min: 0.1, key: f.id + '.size' })));
      grid.push(...field(t('qrcode.field.depth'), numInput(f.depth, (v) => set(t('qrcode.undo.depth'), (g) => { g.depth = v; }), { min: 0.001, key: f.id + '.depth' })));
      grid.push(...field(t('shape.ui.plane'), shapePlaneSelect(f)));
      grid.push(...field(t('hardware.ui.at_u'), numInput(f.at[0], (v) => set(t('qrcode.undo.place'), (g) => { g.at = [v, g.at[1]]; }), { key: null })));
      grid.push(...field(t('hardware.ui.at_v'), numInput(f.at[1], (v) => set(t('qrcode.undo.place'), (g) => { g.at = [g.at[0], v]; }), { key: null })));
      grid.push(...field(t('qrcode.field.angle'), numInput(f.angle, (v) => set(t('qrcode.undo.place'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
      grid.push(check(t('qrcode.ui.quiet'), f.quiet === true, (v) => set(t('qrcode.undo.quiet'), (g) => { g.quiet = v; })));
      grid.push(...field(t('qrcode.ui.nozzle'), numInput(f.nozzle, (v) => set(t('qrcode.undo.printer'), (g) => { g.nozzle = v; }), { min: 0.01, max: 10, key: null })));
      grid.push(...field(t('qrcode.ui.lines'), numInput(f.lines, (v) => set(t('qrcode.undo.printer'), (g) => { g.lines = Math.round(v); }), { min: 1, max: 10, key: null })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      const filled = qrcodeText(f.text, ctx.part), F = filled.missing ? { tooLong: 0 } : qrcodeFacts({ ...f, text: filled.text });
      out.push(el('p', { className: 'pc-note' }, t('qrcode.ui.names', { example: '{Serial}' })));
      if (usesNames(f.text) && !filled.missing) out.push(el('p', { className: 'pc-note', dataset: { qrReads: filled.text } }, t('qrcode.ui.reads', { text: filled.text })));
      if (!('tooLong' in F)) out.push(el('p', { className: 'pc-note', dataset: { qrSquare: String(+F.square.toPrecision(8)), qrVersion: String(F.version), qrModules: String(F.modules) } }, t('qrcode.ui.facts', { square: R(F.square), n: F.modules, version: F.version, least: R(F.least) })));
      const q = ctx.regen?.results?.get(f.id)?.info?.qr;
      if (q && !f.quiet && !q.margin) out.push(el('p', { className: 'pc-note', role: 'status', dataset: { qrMargin: '0' } }, t('qrcode.ui.no_margin', { n: QR_QUIET })));
      out.push(el('p', { className: 'pc-note' }, t('qrcode.ui.note')), el('p', { className: 'pc-note' }, t('qrcode.ui.tint')));
    } else if (f.type === 'braille') {   // 0.16 MW.1234: braille on a face
      const R = (v) => String(+Number(v).toFixed(3));
      const num = (k, min, max) => numInput(f[k], (v) => set(t('braille.undo.size'), (g) => { g[k] = v; }), { min, max, key: f.id + '.' + k });
      const contracted = f.grade === '2', translate = brailleTranslator();   // 0.16 MW.1355: contracted braille comes from an add-on
      const brf = f.grade === 'brf';   // 0.16 MW.1553: ready ASCII braille, one cell per character
      // one undo step with the text and its cells; nothing changes when the text is refused
      const contract = (text, label) => {
        const part = ctx.part;
        brailleContract(text).then((r) => {
          if (ctx.part !== part || !part.features.some((g) => g.id === f.id)) return;
          if (r.why) { ctx.renderAll(); status(r.why, true); return; }
          set(label, (g) => { g.text = text; g.grade = '2'; g.cells = r.cells; delete g.page; });
        });
      };
      const tooLong = (text) => text.length > BRAILLE_TEXT_MAX || text.split('\n').length > BRAILLE_LINES_MAX;
      const sayTooLong = () => { ctx.renderAll(); status(t('braille.err.too_long', { max: BRAILLE_TEXT_MAX, lines: BRAILLE_LINES_MAX }), true); };
      const grade = (v) => {
        if (v === '2') contract(f.text, t('braille.undo.grade'));
        else if (v !== 'brf' && tooLong(f.text)) sayTooLong();   // a longer text would make a file that does not open
        else set(t('braille.undo.grade'), (g) => { delete g.cells; delete g.page; if (v === 'brf') g.grade = 'brf'; else delete g.grade; });
      };
      // the file's bytes are the text, one character each; .brf and .brl are ASCII braille
      const openFile = async (file) => {
        const part = ctx.part, gone = () => ctx.part !== part || !part.features.some((g) => g.id === f.id);
        const refuse = (msg) => { ctx.renderAll(); status(msg, true); };
        if (file.size > 2 * BRF_TEXT_MAX) { refuse(t('braille.err.brf_long', { max: BRF_TEXT_MAX })); return; }
        let bytes;
        try { bytes = new Uint8Array(await file.arrayBuffer()); } catch { refuse(t('braille.err.file_read')); return; }
        if (gone()) return;
        const high = bytes.findIndex((b) => b > 126);
        if (high >= 0) { refuse(t('braille.err.file_byte', { value: bytes[high], line: bytes.subarray(0, high).filter((b) => b === 10).length + 1 })); return; }
        const text = Array.from(bytes, (b) => String.fromCharCode(b)).join('').replace(/\r\n?/g, '\n');
        const to = /\.(brf|brl)$/i.test(file.name) ? 'brf' : f.grade || '1';
        if (to === '2') { contract(text, t('braille.undo.file')); return; }
        if (to === 'brf' && text.length > BRF_TEXT_MAX) { refuse(t('braille.err.brf_long', { max: BRF_TEXT_MAX })); return; }
        if (to !== 'brf' && tooLong(text)) { sayTooLong(); return; }
        set(t('braille.undo.file'), (g) => { g.text = text; delete g.cells; delete g.page; if (to === 'brf') g.grade = 'brf'; else delete g.grade; });
      };
      const area = el('textarea', { className: 'form-control form-control-sm', rows: 3, maxLength: brf ? BRF_TEXT_MAX : BRAILLE_TEXT_MAX, dataset: { brText: '1' }, onkeydown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.target.blur(); } }, onchange: (e) => (contracted ? contract(e.target.value, t('braille.undo.text')) : set(t('braille.undo.text'), (g) => { g.text = e.target.value; delete g.page; })) });
      area.value = f.text;   // a textarea takes its text as a property, not an attribute
      area.readOnly = contracted && !translate;
      grid.push(...field(t('braille.ui.text'), area));
      const fileIn = el('input', { type: 'file', accept: '.brf,.brl,.txt', hidden: true, dataset: { brFile: '1' }, onchange: (e) => { const file = e.target.files[0]; e.target.value = ''; if (file) openFile(file); } });
      grid.push(...field('', el('div', {}, ctx.btn(t('braille.ui.open_file'), () => fileIn.click(), undefined, { dataset: { brOpen: '1' } }), fileIn)));
      grid.push(...field(t('braille.ui.grade'), selectInput([['1', t('braille.grade.1')], ...(translate || contracted ? [['2', t('braille.grade.2')]] : []), ['brf', t('braille.grade.brf')]], f.grade || '1', grade)));
      const pages = brf ? brfPages(f.text) : null, shown = pages ? brfPage(f, pages.pages.length) : 0;
      if (pages && pages.pages.length > 1) grid.push(...field(t('braille.ui.page'), selectInput(pages.pages.map((_, i) => [String(i + 1), t('braille.ui.page_n', { n: i + 1, of: pages.pages.length })]), String(shown + 1), (v) => set(t('braille.undo.page'), (g) => { if (Number(v) > 1) g.page = Number(v); else delete g.page; }))));
      for (const [k, v] of Object.entries(BRAILLE_SIZES)) grid.push(...field(t('braille.field.' + k), num(k, v.min, v.max)));
      grid.push(check(t('braille.ui.plate'), f.plate === true, (v) => set(t('braille.undo.plate'), (g) => { g.plate = v; })));
      if (f.plate) for (const [k, v] of Object.entries(BRAILLE_PLATE)) grid.push(...field(t('braille.field.' + k), num(k, v.min, v.max)));
      grid.push(...field(t('braille.field.angle'), numInput(f.angle, (v) => set(t('braille.undo.place'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
      grid.push(...field(t('shape.ui.plane'), shapePlaneSelect(f)));
      grid.push(...field(t('hardware.ui.at_u'), numInput(f.at[0], (v) => set(t('braille.undo.place'), (g) => { g.at = [v, g.at[1]]; }), { key: null })));
      grid.push(...field(t('hardware.ui.at_v'), numInput(f.at[1], (v) => set(t('braille.undo.place'), (g) => { g.at = [g.at[0], v]; }), { key: null })));
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t('braille.ui.apply')));
      if (contracted && !translate) out.push(el('p', { className: 'pc-note', role: 'status', dataset: { brNeedsAddon: '1' } }, t('braille.ui.need_addon')));
      const filled = contracted || brf ? { text: f.text } : brailleText(f.text, ctx.part);
      const cells = contracted ? { lines: f.cells, words: null, refused: [] } : brf ? { lines: pages.pages[shown], words: null, refused: pages.refused.map((r) => r.ch) } : brailleCells(filled.text), L = brailleLayout(cells.lines, f);
      if (cells.refused.length) out.push(el('p', { className: 'pc-note', role: 'status', dataset: { brRefused: cells.refused.join(' ') } }, brf ? brfRefusal(pages.refused, pages.pages.length) : brailleRefusal(cells.refused)));
      else if (!filled.missing && L.dots.length) {
        // a given braille cell is named by its dot numbers: the font may have no braille glyph, and its meaning depends on the code
        const word = (w, dots) => (w.cell ? t('braille.word.dots', { dots: dots.join('-') }) : w.ch ?? t('braille.word.' + w.sign));
        out.push(el('p', { className: 'pc-note mb-1' }, t('braille.ui.cells')));
        if (contracted || brf) {
          for (const line of cells.lines) { const text = line.map((c) => c.join('') || t('braille.word.space')).join(', '); out.push(el('p', { className: 'pc-note mb-1', dataset: { brCells: text } }, text)); }
          const n = cells.lines.reduce((a, l) => a + l.length, 0);
          out.push(el('p', { className: 'pc-note mb-1', dataset: { brCount: String(n) } }, t('braille.ui.count', { n })));
        } else cells.words.forEach((line, j) => { const text = line.map((w, k) => word(w, cells.lines[j][k])).join(', '); out.push(el('p', { className: 'pc-note mb-1', dataset: { brCells: text } }, text)); });
        out.push(el('p', { className: 'pc-note', dataset: { brWidth: R(L.width), brHeight: R(L.height), brDots: String(L.dots.length) } }, t('braille.ui.block', { width: R(L.width), height: R(L.height) })));
      }
      for (const w of brailleWarnings(f)) out.push(el('p', { className: 'pc-note', role: 'status', dataset: { brWarn: w.key } }, t('braille.ui.warn', { what: t('braille.field.' + w.key), lo: R(w.lo), hi: R(w.hi) })));
      const res = ctx.regen?.results?.get(f.id);
      if (res?.status === 'error' && !cells.refused.length) out.push(el('p', { className: 'pc-note', role: 'status', dataset: { brProblem: '1' } }, res.message));
      if (contracted) out.push(el('p', { className: 'pc-note' }, t('braille.ui.note_contracted')));
      else if (brf) out.push(el('p', { className: 'pc-note', dataset: { brfNote: '1' } }, t('braille.ui.note_brf', { cells: BRF_CELLS_PER_LINE, lines: BRF_LINES_PER_PAGE })));
      else out.push(el('p', { className: 'pc-note' }, t('braille.ui.names', { example: '{Room}' })), el('p', { className: 'pc-note' }, t('braille.ui.note')));
    } else if (f.type === 'emboss') {   // 0.13 ORS4.26
      const sketches = ctx.part.features.slice(0, P.indexOf(ctx.part, f.id)).filter((g) => g.type === 'sketch');
      grid.push(...field(t('app.props.sketch_row'), selectInput(sketches.map((g) => [g.id, g.name]), f.sketch, (v) => set(t('emboss.undo.sketch'), (g) => { g.sketch = v; }))));
      pictureRows(f, grid);
      grid.push(...field(t('emboss.ui.mode'), selectInput(EMBOSS_MODES.map((k) => [k, t('emboss.ui.mode.' + k)]), f.mode, (v) => set(t('emboss.undo.mode'), (g) => { g.mode = v; }))));
      if (f.mode === 'flush') grid.push(...field(t('emboss.ui.fill_color'), el('input', { type: 'color', value: f.fillColor || '#d93025', dataset: { embossFill: '1' }, onchange: (e) => set(t('emboss.undo.fill_color'), (g) => { g.fillColor = e.target.value; }) })));   // 0.14 MW.414
      const place = sketches.find((g) => g.id === f.sketch)?.plane, onSketch = place?.kind === 'round';   // MW.1526: face and place come from the sketch
      if (!onSketch) grid.push(...field(t('emboss.ui.method'), selectInput(EMBOSS_METHODS.map((k) => [k, t('emboss.ui.method.' + k)]), f.method, (v) => set(t('emboss.undo.method'), (g) => { g.method = v; }))));
      grid.push(...field(t('emboss.field.depth'), numInput(f.depth, (v) => set(t('emboss.undo.depth'), (g) => { g.depth = v; }), { min: 0.0001, key: f.id + '.depth' })));
      const ftypes = (onSketch ? [place.face] : f.faces || []).map((r) => ctx.regen?.faces?.find((x) => x.name === r.name)?.type), rounded = ftypes.some((x) => x === 'sphere' || x === 'torus'), free = ftypes.includes('other');   // 0.14 MW.364; MW.944: free-form
      if (ftypes.includes('torus')) grid.push(...field(t('emboss.ui.way'), selectInput(EMBOSS_WAYS.map((k) => [k, t('emboss.ui.way.' + k)]), f.way || 'tube', (v) => set(t('emboss.undo.way'), (g) => { g.way = v; }))));
      if (f.method === 'wrap' && !onSketch) {
        grid.push(...field(t(free ? 'emboss.ui.angle_free' : 'emboss.field.angle'), numInput(f.angle, (v) => set(t('emboss.undo.place'), (g) => { g.angle = v; }), { min: -3600, max: 3600, key: f.id + '.angle' })));
        if (!rounded) grid.push(...field(t(free ? 'emboss.ui.shift_free' : 'emboss.field.shift'), numInput(f.shift, (v) => set(t('emboss.undo.place'), (g) => { g.shift = v; }), { min: -100000, max: 100000, key: f.id + '.shift' })));
      }
      if (!onSketch) grid.push(check(t('emboss.ui.centre'), f.centre !== false, (v) => set(t('emboss.undo.centre'), (g) => { g.centre = v; })));
      grid.push(check(t('emboss.ui.mirrored'), f.mirrored === true, (v) => set(t('emboss.undo.mirrored'), (g) => { g.mirrored = v; })));   // 0.14 MW.364
      if (!rounded && !free && !onSketch) grid.push(check(t('emboss.ui.chain'), f.chain === true, (v) => set(t('emboss.undo.chain'), (g) => { g.chain = v; })));
      // MW.1510: a turned wall with a curved outline, a sphere and a torus are cut off at their edges too; other free-form faces say why not
      const picks = (f.faces || []).map((r) => ctx.regen?.faces?.find((x) => x.name === r.name)), turned = picks.some((x) => x?.free?.kind === 'revolved');
      if (ftypes.some((x) => x === 'cylinder' || x === 'cone' || x === 'sphere' || x === 'torus') || turned) {   // MW.1405: cut off at the face edges; greyed with its reason where a tangent chain lays the pattern
        const c = check(t('emboss.ui.trim'), f.trim === true, (v) => set(t('emboss.undo.trim'), (g) => { g.trim = v; }));
        c.dataset.embossTrim = '1';
        if (f.chain === true && ftypes.includes('cylinder')) { c.querySelector('input').disabled = true; c.title = t('emboss.ui.trim_no_chain'); }
        grid.push(c);
      }
      out.push(...gridOut('feature'));
      grid.length = 0;
      out.push(el('p', { className: 'pc-note' }, t(onSketch ? 'emboss.ui.note_on_sketch' : turned && f.trim === true ? 'emboss.ui.note_turned' : free ? 'emboss.ui.note_free' : rounded ? 'emboss.ui.note_round' : f.method === 'wrap' ? 'emboss.ui.note_wrap' : 'emboss.ui.note_project')));
      if (f.mode === 'flush') out.push(el('p', { className: 'pc-note' }, t('emboss.ui.note_flush')));   // 0.14 MW.414
      if (free && !turned) out.push(el('p', { className: 'pc-note', dataset: { embossNoTrim: '1' } }, t('emboss.ui.trim_free_no')));
      if (!onSketch) out.push(el('p', { className: 'pc-props-sub' }, t('emboss.ui.faces')), refList(f, 'faces'));
      for (const pt of ctx.regen?.results?.get(f.id)?.info?.patterns || []) out.push(el('p', { className: 'pc-note', dataset: { embossFace: pt.face, embossArea: String(+pt.area.toPrecision(8)), embossExpected: pt.expected === null || pt.expected === undefined ? '' : String(+pt.expected.toPrecision(8)) } },
        pt.method === 'sphere' || pt.method === 'torus' || pt.method === 'free' ? t('emboss.ui.result_stretch', { face: pt.face, width: String(+pt.width.toFixed(3)), height: String(+pt.height.toFixed(3)), stretch: String(pt.stretch) })
          : pt.method === 'chain' ? t('emboss.ui.result_chain', { faces: pt.faces.join(', '), width: String(+pt.width.toFixed(3)), height: String(+pt.height.toFixed(3)) })
          : pt.method === 'wrap' ? t('emboss.ui.result_wrap', { face: pt.face, width: String(+pt.width.toFixed(3)), height: String(+pt.height.toFixed(3)), turn: String(+pt.turn.toFixed(2)), area: String(+pt.area.toFixed(3)) })
          : t('emboss.ui.result_project', { face: pt.face, area: String(+pt.area.toFixed(3)), vol: String(+pt.expected.toFixed(3)) })));
      for (const pt of ctx.regen?.results?.get(f.id)?.info?.patterns || []) if (pt.kept !== undefined) out.push(el('p', { className: 'pc-note', dataset: { embossKept: String(+pt.kept.toPrecision(8)) } }, t('emboss.ui.kept', { face: pt.face, pct: String(+(pt.kept * 100).toFixed(1)) })));   // MW.1405
      for (const pt of ctx.regen?.results?.get(f.id)?.info?.patterns || []) if (pt.warn === 'outline') out.push(el('p', { className: 'pc-note', dataset: { embossWarn: pt.warn } }, t('emboss.ui.warn_outline', { face: pt.face })));   // MW.1510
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
    } else if (f.type === 'heal') {   // 0.16 MW.1086
      grid.push(...field(t('app.geom.heal.loose'), numInput(Math.round(f.loose * 1e6) / 1e4, (v) => set(t('heal.undo.edit'), (g) => { g.loose = Math.min(0.5, Math.max(0, v / 100)); }), { min: 0, key: f.id + '.loose' })));
      grid.push(...field(t('app.geom.heal.sliver'), numInput(f.sliver, (v) => set(t('heal.undo.edit'), (g) => { g.sliver = v; }), { min: 0.000001, key: f.id + '.sliver' })));
      grid.push(check(t('app.geom.heal.flip'), f.flip !== false, (v) => set(t('heal.undo.edit'), (g) => { g.flip = v; })));
      grid.push(check(t('app.geom.heal.close'), f.close !== false, (v) => set(t('heal.undo.edit'), (g) => { g.close = v; })));
      const ji = mc.textInput(f.join == null ? '' : String(f.join), (v) => {   // 0.16 MW.1141: empty = Automatic
        if (v === '') { set(t('heal.undo.edit'), (g) => { g.join = null; }); return; }
        const n = Number(v.replace(',', '.'));
        if (Number.isFinite(n) && n > 0 && n <= 1e5) set(t('heal.undo.edit'), (g) => { g.join = n; }); else { status(t('app.geom.heal.join_bad'), true); ji.value = f.join == null ? '' : String(f.join); }
      }, { max: 20, placeholder: t('app.geom.heal.join_auto'), attrs: { dataset: { healJoin: '' } } });
      grid.push(...field(t('app.geom.heal.join'), ji));
      out.push(el('p', { className: 'pc-note' }, t('app.geom.heal.join_note')));
      out.push(el('p', { className: 'pc-note' }, t('heal.ui.note')));
      const rep = ctx.regen?.results?.get(f.id)?.info?.report || f.report;
      const exr = ctx.regen?.results?.get(f.id)?.info?.exact;   // 0.16 MW.1187: built by the exact kernel's own heal
      if (exr) out.push(el('div', { dataset: { healReport: 'exact' } }, el('p', { className: 'pc-props-sub' }, t('app.heal.report')), el('ul', {}, ...(exr.why === 'engine' ? [el('li', { dataset: { healWhy: 'engine' } }, t('app.heal.exact.why_engine'))] : []), ...HE_LINES(exr).map((l) => el('li', {}, t(l.key, l.vars))))));
      if (rep) out.push(el('div', { dataset: { healReport: 'step' } }, el('p', { className: 'pc-props-sub' }, t('app.heal.report')), el('ul', {}, ...HL.healLines(rep).map((l) => el('li', {}, t(l.key, l.vars))))));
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
    } else if (f.type === 'import' && f.lref) {   // 0.16 MW.1508: a reference body of linked faces and curves
      out.push(el('p', { className: 'pc-note', dataset: { refsNote: f.id } }, t('mw1508.note', { f: f.lref.faces.length, c: f.lref.curves.length })));
    } else if (f.type === 'import' && f.mesh && f.fixed) {
      // 0.15 MW.743: a body without its history: nothing to edit but how it joins what is built before it
      out.push(el('p', { className: 'pc-note', dataset: { fixedNote: f.id } }, t('fixedbody.feature_note')));
      grid.push(...field(t('app.mesh.op'), selectInput(['add', 'cut', 'intersect'].map((o) => [o, t('app.mesh.op.' + o)]), f.op || 'add', (v) => set(t('app.mesh.op'), (g) => { g.op = v; }))));
    } else if (f.type === 'import' && f.mesh) {
      // a body from a mesh (D7.49): what it was made from, what the import repaired; units, up axis and operation stay editable
      const dl = el('dl', { className: 'pc-dl' });
      const fmt = (/\.(stl|obj|ply|3mf|step|stp|3dm|nas|bdf|dat)$/i.exec(f.file || '')?.[1] || 'stl').toUpperCase().replace('STP', 'STEP').replace(/^(NAS|BDF|DAT)$/, 'NASTRAN');   // a STEP read as triangles (D7.26) is a mesh body too
      const fixed = f.report ? MI.reportLines(f.report).filter((l) => !(fmt === 'STEP' && l.key === 'mesh.rep.welded')).map((l) => t(l.key, l.vars)) : [];
      fillDl(dl, [[t('app.import.file'), f.file || fmt], [t('app.import.made_from'), t('app.import.mesh_value', { fmt, n: f.mesh.nt })], [t('app.import.repaired'), fixed.length ? fixed.join(' ') : t('app.import.repaired_none')]]);
      out.push(dl);
      // 0.14 MW.415: user text from the .3dm; 0.16 MW.1340: edited here (one Undo step each) and written back by Export .3dm
      if ((f.userText && f.userText.length) || (f.docText && f.docText.length)) out.push(userTextBox(f, set));
      grid.push(...field(t('app.mesh.units'), selectInput(Object.keys(MI.UNITS).map((u) => [u, t('app.mesh.unit.' + u)]), f.units, (v) => set(t('app.mesh.units'), (g) => { g.units = v; }))));
      grid.push(...field(t('app.import.up_in_file'), selectInput([['z', t('app.import.z_up')], ['y', t('app.import.y_up')]], f.up, (v) => set(t('app.import.up_axis'), (g) => { g.up = v; }))));
      grid.push(...field(t('app.mesh.op'), selectInput(['add', 'cut', 'intersect'].map((o) => [o, t('app.mesh.op.' + o)]), f.op || 'add', (v) => { if (v !== 'add' && f.report?.closed === false) { ctx.refuseOpen(); return; } set(t('app.mesh.op'), (g) => { g.op = v; if (v !== 'add') delete g.reference; }); })));
      if (ctx.scanPlaceable(f)) out.push(el('div', { className: 'pc-actions', dataset: { scanPlaceRow: f.id } }, ctx.btn(tp('mw1648.place_row'), () => ctx.placeScan(f.id))));   // 0.16 MW.1648
      if ((f.op || 'add') === 'add') {   // 0.14 MW.248: shown to design around; left out of exports, prints, mass and the parts list (file version 35)
        out.push(el('div', { className: 'pc-block pc-props', dataset: { refImportRow: f.id } }, check(t('refbody.import.tick'), f.reference === true, (v) => { if (!v && f.report?.closed === false) { ctx.refuseOpen(); return; } set(t(v ? 'refbody.undo.mark' : 'refbody.undo.unmark'), (g) => { if (v) g.reference = true; else delete g.reference; }); }), el('p', { className: 'pc-note' }, t('refbody.import.hint'))));
      }
    } else if (f.type === 'import') {
      const dl = el('dl', { className: 'pc-dl' });
      fillDl(dl, [[t('app.import.file'), f.file || 'STEP'], [t('app.import.size'), t('app.import.size_value', { kb: (f.step.length / 1024).toFixed(0) })], [t('app.import.up_axis'), f.up === 'y' ? t('app.import.up_y') : t('app.import.up_z')]]);
      out.push(dl);
      grid.push(...field(t('app.import.up_in_file'), selectInput([['z', t('app.import.z_up')], ['y', t('app.import.y_up')]], f.up, (v) => set(t('app.import.up_axis'), (g) => { g.up = v; }))));
    }
    if (!DESIGN_TYPES.has(f.type)) ctx.DUI.extra(f, grid);
    ctx.TU.holeExtra(f, grid);   // a tapped hole's modelled thread (thread-ui.js)
    if (f.type === 'hole') screwNotes(f, grid, { btn: ctx.btn, set, result: r });   // 0.14 MW.159: typed-over sizes, no table, starting values
    ctx.BUI.extra(f, grid);   // linear / circular patterns: copy bodies (bodies-ui.js)
    if (grid.length) out.push(...gridOut('feature'));
    if (draft) return out;
    if (ctx.mode === 'model' && (f.type === 'hardware' || f.type === 'hole')) out.push(ctx.keep.tickRow(f.type, f));   // 0.15 MW.468: more like this one
    if (typeof f.sketch === 'string') { const sf = P.featureById(ctx.part, f.sketch); const d = sf && sketchDimsBlock(sf, t('app.dims.sketch')); if (d) out.push(f.type === 'hole' ? middleNote(sf, d) : d); }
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
    // 0.16 MW.1263: OK closes the panel (the changes are already applied); Shift+click OK starts the tool again (again.js).
    // At the foot, so nothing above it moves. Not while Keep placing runs.
    if (AGAIN_TYPES.has(f.type) && !ctx.keep.active) out.push(el('div', { className: 'pc-block' },
      el('div', { className: 'pc-actions' }, ctx.btn(t('app.btn.ok'), null, 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { featureOk: '' } })),
      el('p', { className: 'pc-note', dataset: { againHint: '' } }, t('again.hint'))));
    return out;
  }

  /** 0.16 MW.1232: a fillet to a chamfer or back, in place (edge-convert.js): one undo step, then the status line says what changed. */
  function edgeConvertButton(f) {
    const toChamfer = f.type === 'fillet', can = canConvert(f), label = toChamfer ? t('edgeconvert.to_chamfer') : t('edgeconvert.to_fillet');
    const run = () => {
      const i = P.indexOf(ctx.part, f.id);
      const wasOk = ctx.part.features.slice(i + 1).filter((g) => ctx.regen?.results.get(g.id)?.status === 'ok').map((g) => g.id);
      let said = '';
      setFeature(f.id, label, (g) => {
        const { droppedAngle } = applyEdgeConvert(ctx.part, g);
        const n = (v) => String(+Number(v).toFixed(4));
        if (toChamfer) said = g.mode === 'two' ? t('edgeconvert.done_chamfer_two', { d: n(g.d), d2: n(g.d2) }) : t('edgeconvert.done_chamfer', { d: n(g.d) });
        else if (typeof g.r2 === 'number') said = t('edgeconvert.done_fillet_two', { r: n(g.r), r2: n(g.r2) });
        else said = droppedAngle === null ? t('edgeconvert.done_fillet', { r: n(g.r) }) : t('edgeconvert.done_fillet_angle', { r: n(g.r), a: n(droppedAngle) });
      }, (res) => {
        const results = ctx.regen?.results, name = (id) => P.featureById(ctx.part, id)?.name;
        const later = wasOk.find((id) => results?.get(id)?.status === 'error');
        if (res?.status === 'error') status(t('edgeconvert.failed', { done: said, name: name(f.id), error: res.message }));
        else if (later) status(t('edgeconvert.later_failed', { done: said, name: name(later), error: results.get(later).message }));
        else status(said);
      });
    };
    return ctx.btn(label, run, 'pc-btn btn-line btn-xs-cc', { disabled: !can.ok, title: can.ok ? t(toChamfer ? 'edgeconvert.to_chamfer_title' : 'edgeconvert.to_fillet_title') : t(can.why), dataset: { edgeConvert: f.id } });
  }

  /** 0.14 MW.227: "Build when" (build-when.js): the feature is skipped while the expression comes to 0. */
  /** 0.15 MW.844: a read-only figure for holes on a round face, all at one distance from its middle. */
  function boltRows(f, grid, r, draft) {
    if (draft || r.status !== 'ok') return;
    const sketched = ctx.regen?.frames.get(f.sketch), axes = ctx.regen?.holeAxes?.get(f.id);
    if (!sketched || !axes?.length) return;
    // MW.1754: a hole may start off its sketch plane: the frame goes along its normal to where the holes start
    const frame = { ...sketched, o: V.add(sketched.o, V.mul(sketched.n, V.dot(V.sub(axes[0].o, sketched.o), sketched.n))) };
    const uv = axes.map(({ o }) => { const q = V.sub(o, frame.o); return [V.dot(q, frame.x), V.dot(q, frame.y)]; });
    const bc = boltCircle(ctx.regen.mesh, frame, uv, ctx.part.resolution);
    if (!bc) return;
    grid.push(el('span', { className: 'k' }, t('app.hole.bolt_circle')), el('span', { className: 'v', dataset: { boltCircle: '' } }, t('app.hole.bolt_circle_value', { d: String(+bc.d.toFixed(3)) })));
    grid.push(el('span', { className: 'span pc-muted', dataset: { boltCircleNote: '' } }, t('app.hole.bolt_circle_note')));
  }

  /** 0.15 MW.844: under a hole sketch's dimensions, when one is measured to a hole's point. */
  function middleNote(sf, block) {
    const points = new Set(S.loosePoints(sf.sketch).map((p) => p.id));
    if (sf.sketch.constraints.some((c) => c.type !== 'angle' && S.CONSTRAINTS[c.type].dim && !c.driven && c.refs.some((id) => points.has(id)))) block.append(el('p', { className: 'pc-note', dataset: { holeMiddle: '' } }, t('app.hole.dim_to_middle')));
    return block;
  }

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
    const FACE_KINDS = ['start', 'end', 'side', 'wall', 'floor', 'cbore', 'cfloor', 'top', 'blend', 'corner', 'bevel', 'face', 'draft', 'csink', 'far', 'thread', 'tend', 'addon', 'nut', 'roof'];
    const kind = m[2] === 'flat' && g?.type === 'splitface' ? t('splitface.ui.half', { n: m[3] }) : FACE_KINDS.includes(m[2]) ? t('app.face.kind.' + m[2]) : m[2];   // 0.15 MW.820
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
      el('div', { className: 'pc-actions' }, picking ? ctx.btn(f.type === 'mirror' ? mirrorWords('mirror.faces.ok') : t('app.refs.done_picking'), () => endPick(), 'pc-btn btn-plot btn-xs-cc is-primary') : ctx.btn(key === 'edges' ? t('app.refs.pick_edges') : t('app.refs.pick_faces'), () => startPick(f.id), 'pc-btn btn-plot btn-xs-cc is-primary', { disabled: !ctx.useExact && !((ctx.PICK_ON_MESH.has(f.type) || hasFaces(f)) && named()), title: ctx.useExact || ((ctx.PICK_ON_MESH.has(f.type) || hasFaces(f)) && named()) ? '' : exactWhy(t('kernel.what.pick'), t('app.refs.needs_exact')) })));
  }

  /** 0.15 MW.894: a Shell's faces with a wall thickness of their own: a number box each, a remove button, and a button that sends the next clicks to this list. */
  function wallList(f) {
    const walls = f.walls || [];
    const items = walls.map((r, i) => {
      const gone = named() && findFace(ctx.regen.faces, r) < 0 && ctx.mode === 'pick';
      return el('li', {}, el('span', { className: 'grow' + (gone ? ' is-bad' : ''), title: r.name }, t('app.refs.face_n', { n: i + 1, name: faceWords(r.name) })),
        numInput(r.t, (v) => setFeature(f.id, t('app.undo.wall_face_t'), (g) => { g.walls[i].t = v; }), { min: 0.000001, key: null }),
        ctx.btn(t('app.btn.remove'), () => setFeature(f.id, t('app.undo.drop_wall_face'), (g) => { g.walls.splice(i, 1); if (!g.walls.length) delete g.walls; }), 'pc-linkbtn'));
    });
    const waiting = ctx.mode === 'pick' && ctx.editing === f.id && WALLPICK.id === f.id;
    const canPick = ctx.useExact || (ctx.PICK_ON_MESH.has(f.type) && named());
    return el('div', { className: 'pc-block', dataset: { shellWalls: '1' } },
      el('p', { className: 'pc-props-sub' }, t('app.shell.wall_faces')),
      el('p', { className: 'pc-note' }, t(f.outward ? 'kernel.mesh.shell_wall_outward' : 'app.shell.wall_faces_note')),
      items.length ? el('ul', { className: 'pc-list' }, ...items) : el('p', { className: 'pc-muted' }, t('app.shell.no_wall_faces')),
      el('div', { className: 'pc-actions' }, ctx.btn(t(waiting ? 'app.shell.picking_walls' : 'app.shell.pick_wall_faces'), () => {
        if (waiting) { WALLPICK.id = null; ctx.renderAll(); return; }
        if (!(ctx.mode === 'pick' && ctx.editing === f.id)) startPick(f.id);
        if (!(ctx.mode === 'pick' && ctx.editing === f.id)) return;   // startPick refused and said why
        WALLPICK.id = f.id; ctx.renderAll(); status(t('app.shell.pick_wall_now'), true);
      }, waiting ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { disabled: !canPick || !!f.outward, dataset: { shellWallPick: '1' } })));
  }

  /** MW.769: the corners of a Corner chamfer, each named by the three faces that meet there. */
  function cornerList(f) {
    const points = named() ? cornerPoints(ctx.regen.edges) : null;
    const items = (f.corners || []).map((c, i) => {
      const gone = points && ctx.mode === 'pick' && !findCornerPoint(points, c);
      const [a, b, d] = c.faces.map((n) => faceWords(n));
      return el('li', {}, el('span', { className: 'grow' + (gone ? ' is-bad' : ''), title: c.faces.join(' × ') }, t('app.refs.corner_n', { n: i + 1, a, b, c: d })),
        ctx.btn(t('app.btn.remove'), () => setFeature(f.id, t('app.undo.drop_corner'), (g) => { g.corners.splice(i, 1); }), 'pc-linkbtn'));
    });
    const picking = ctx.mode === 'pick' && ctx.editing === f.id;
    const canPick = ctx.useExact || (ctx.PICK_ON_MESH.has(f.type) && named());
    return el('div', { className: 'pc-block' },
      el('p', { className: 'pc-note' }, t('app.refs.corners_note')),
      f.three ? el('p', { className: 'pc-note' }, t('app.refs.corners_order')) : null,
      items.length ? el('ul', { className: 'pc-list' }, ...items) : el('p', { className: 'pc-muted' }, t('app.refs.no_corners')),
      el('div', { className: 'pc-actions' }, picking ? ctx.btn(t('app.refs.done_picking'), () => endPick(), 'pc-btn btn-plot btn-xs-cc is-primary') : ctx.btn(t('app.refs.pick_corners'), () => startPick(f.id), 'pc-btn btn-plot btn-xs-cc is-primary', { disabled: !canPick })));
  }

  /** MW.653: while picking, a plain click on a face takes its edges. */
  function faceClickRow() {
    const box = el('input', { type: 'checkbox', id: 'pc-face-click', checked: faceClick.on, 'data-face-click': '' });
    box.addEventListener('change', () => { faceClick.on = box.checked; const was = faceClick.sheet; if (box.checked) faceClick.sheet = false; status(box.checked ? t('app.pick.face_click_on') : t('app.pick.face_click_off'), true); if (was && box.checked) ctx.renderAll(); });
    return el('div', { className: 'pc-block' }, el('label', { className: 'pc-check', htmlFor: 'pc-face-click' }, box, ' ', t('app.pick.face_click')), el('p', { className: 'pc-note' }, t('app.pick.face_click_note')));
  }

  /** MW.1578: a click on a sheet panel face takes its free corners; only for a part with sheet metal. */
  function sheetCornerRows() {
    if (!sheetOfBuild(ctx.part, ctx.regen)) return [];
    const box = el('input', { type: 'checkbox', id: 'pc-sheet-corners', checked: faceClick.sheet, 'data-sheet-corners': '' });
    box.addEventListener('change', () => { faceClick.sheet = box.checked; if (box.checked) faceClick.on = false; faceClick.added = null; ctx.renderAll(); status(sheetWords(box.checked ? 'app.pick.sheet_corners_on' : 'app.pick.sheet_corners_off'), true); });
    const which = selectInput([['out', sheetWords('app.pick.sheet_corners_outside')], ['both', sheetWords('app.pick.sheet_corners_both')]], faceClick.inside ? 'both' : 'out', (v) => { faceClick.inside = v === 'both'; faceClick.added = null; });
    which.dataset.sheetCornersWhich = '';
    which.disabled = !faceClick.sheet;
    which.setAttribute('aria-label', sheetWords('app.pick.sheet_corners_which'));
    return [el('div', { className: 'pc-block' }, el('label', { className: 'pc-check', htmlFor: 'pc-sheet-corners' }, box, ' ', sheetWords('app.pick.sheet_corners')), which, el('p', { className: 'pc-note' }, sheetWords('app.pick.sheet_corners_note')))];
  }

  /** 0.16 MW.1329: what a linear or circular pattern repeats: the chosen features, or faces picked on the body. */
  function repeatFaces(f, earlier) {
    const faces = hasFaces(f);
    const choose = selectInput([['features', t('pattern.faces.of_features')], ['faces', t('pattern.faces.of_faces')]], faces ? 'faces' : 'features', (v) => {
      setFeature(f.id, t('pattern.faces.undo.repeat'), (g) => {
        if (v === 'faces') { g.faces = []; g.seeds = []; delete g.bodies; delete g.sizeStep; delete g.sizeStep2; } else { delete g.faces; delete g.whole; g.seeds = earlier.slice(-1).map((x) => x.id); }
      });
      if (v === 'faces') startPick(f.id);
    });
    choose.dataset.patternRepeat = '';
    return [...field(t('pattern.faces.repeat'), choose)];
  }

  /** 0.16 MW.1582: what a Mirror copies: the chosen features, the whole body, or faces picked on the body. */
  function mirrorWhat(f, earlier) {
    const what = hasFaces(f) ? 'faces' : f.seeds === 'body' ? 'body' : 'features';
    const choose = selectInput(['features', 'body', 'faces'].map((v) => [v, mirrorWords('mirror.faces.of_' + v)]), what, (v) => {
      setFeature(f.id, mirrorWords('mirror.faces.undo.what'), (g) => {
        delete g.faces; delete g.whole;
        if (v === 'faces') { g.faces = []; g.seeds = []; } else g.seeds = v === 'body' ? 'body' : earlier.slice(-1).map((x) => x.id);
      });
      if (v === 'faces') startPick(f.id);
      else if (ctx.mode === 'pick' && ctx.editing === f.id) endPick();
    });
    choose.dataset.mirrorWhat = '';
    return field(mirrorWords('mirror.faces.of'), choose);
  }

  /** Below the plane of a Mirror of picked faces: its own pick button, what the preview shows, and the exact-kernel note. */
  function mirrorFacesRows(f) {
    const picking = ctx.mode === 'pick' && ctx.editing === f.id, waiting = picking && MIRRORPICK.id === f.id;
    const pick = ctx.btn(mirrorWords(waiting ? 'mirror.faces.plane_picking' : 'mirror.faces.plane_pick'), () => {
      if (waiting) { MIRRORPICK.id = null; ctx.renderAll(); return; }
      if (!(ctx.mode === 'pick' && ctx.editing === f.id)) startPick(f.id);
      if (!(ctx.mode === 'pick' && ctx.editing === f.id)) return;   // startPick refused and said why
      MIRRORPICK.id = f.id; ctx.renderAll(); status(mirrorWords('mirror.faces.plane_now', { name: f.name }), true);
    }, waiting ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { mirrorPlanePick: '1' } });
    const pre = picking ? mirrorPreviewOf(f.id) : null;
    const got = ctx.regen?.results.get(f.id)?.pattern;
    return [el('div', { className: 'span pc-actions' }, pick),
      ...(pre?.refused ? [el('p', { className: 'span pc-note is-bad', dataset: { mirrorRefused: '1' } }, pre.refused)] : pre?.parts.length ? [el('span', { className: 'span pc-muted', dataset: { mirrorPreview: pre.parts.map((p) => p.kind).join(' ') } }, mirrorWords('mirror.faces.preview_note'))] : []),
      ...(!picking && got?.faces !== undefined ? [el('span', { className: 'span pc-muted', dataset: { mirrorFaces: String(got.faces) } }, mirrorWords('mirror.faces.result', { n: got.faces }))] : []),
      ...(ctx.useExact || ctx.regen?.krn ? [el('span', { className: 'span pc-muted', dataset: { mirrorExactNote: '1' } }, mirrorWords('mirror.faces.exact_note'))] : [])];
  }

  function seedsField(f, allowBody = false) {
    const i = P.indexOf(ctx.part, f.id);
    const earlier = ctx.part.features.slice(0, i).filter((g) => ctx.SOLID.has(g.type));
    if (hasFaces(f)) {
      const whole = check(t('pattern.faces.whole'), f.whole !== false, (v) => setFeature(f.id, t('pattern.faces.whole'), (g) => { if (v) delete g.whole; else g.whole = false; }));
      whole.dataset.patternWhole = '';
      const got = ctx.regen?.results.get(f.id)?.pattern;
      if (f.type === 'mirror') return [...mirrorWhat(f, earlier), whole, el('span', { className: 'span pc-muted' }, t('pattern.faces.whole_note')), el('div', { className: 'span' }, refList(f, 'faces'))];
      return [...repeatFaces(f, earlier), whole, el('span', { className: 'span pc-muted' }, t('pattern.faces.whole_note')), el('div', { className: 'span' }, refList(f, 'faces')),
        ...(got?.faces !== undefined ? [el('span', { className: 'span pc-muted', dataset: { patternFaces: String(got.faces), patternMade: String(got.made) } }, t('pattern.faces.result', { n: got.faces, made: got.made }))] : [])];
    }
    const boxes = [];
    if (f.seeds !== 'body') {
      for (const g of earlier) boxes.push(check(g.name, f.seeds.includes(g.id), (v) => setFeature(f.id, t('app.seeds.to_copy'), (h) => { h.seeds = v ? [...h.seeds, g.id] : h.seeds.filter((x) => x !== g.id); })));
    }
    return [...(f.type === 'lpattern' || f.type === 'cpattern' ? repeatFaces(f, earlier) : []), ...(allowBody ? mirrorWhat(f, earlier) : []), el('span', { className: 'pc-props-sub' }, allowBody ? t('app.seeds.mirror') : t('app.seeds.to_copy')), el('div', { className: 'pc-checks' }, ...boxes)];
  }

  function dirSelect(f, key) {
    const layer = key === 'layerDir', both = layer && f.count2 > 1;
    const ref = (both && !f.layerDirOwn ? null : f[key]) || { kind: 'auto' };   // MW.1020: an absent layerDir is worked out by the pattern
    const i = P.indexOf(ctx.part, f.id);
    const opts = [['world:x', t('app.dir.x')], ['world:y', t('app.dir.y')], ['world:z', t('app.dir.z')]];
    for (const g of ctx.part.features.slice(0, i)) {
      if (g.type === 'revolve') opts.push(['axis:' + g.id, t('app.dir.axis_of', { name: g.name })]);
      if (g.type === 'axis') opts.push(['ref:' + g.id, g.name]);
      if (g.type === 'plane') opts.push(['ref:' + g.id, t('app.dir.plane_normal', { name: g.name })]);
      if (g.type === 'sketch') g.sketch.entities.filter((e) => e.type === 'line').slice(0, 30).forEach((l, k) => opts.push(['line:' + g.id + ':' + l.id, t(l.construction ? 'app.dir.centerline_of' : 'app.dir.line_of', { name: g.name, n: k + 1 })]));
    }
    if (ref.kind === 'fixed') opts.push(['fixed', t('app.dir.picked_fixed')]);
    if (layer || ref.kind === 'auto') opts.unshift(['auto', t(both ? 'pattern.layer_dir_auto2' : 'pattern.layer_dir_auto')]);
    if (ctx.pick?.kind === 'edge') opts.push(['pick', t('app.dir.picked_now')]);
    const cur = ref.kind === 'auto' ? 'auto' : ref.kind === 'world' ? 'world:' + ref.axis : ref.kind === 'axis' ? 'axis:' + ref.feature : ref.kind === 'ref' ? 'ref:' + ref.feature : ref.kind === 'line' ? 'line:' + ref.sketch + ':' + ref.entity : 'fixed';
    return selectInput(opts, cur, (v) => {
      let nr;
      if (v === 'pick') nr = { kind: 'fixed', o: ctx.pick.a, d: V.norm(V.sub(ctx.pick.b, ctx.pick.a)) };
      else if (layer && v === 'auto') { setFeature(f.id, t('pattern.layer_dir'), (g) => { delete g.layerDir; delete g.layerDirOwn; }); return; }   // MW.1319: back to worked out
      else if (v === 'fixed' || v === 'auto') return;
      else { const [k, a, b] = v.split(':'); nr = k === 'world' ? { kind: 'world', axis: a } : k === 'axis' ? { kind: 'axis', feature: a } : k === 'ref' ? { kind: 'ref', feature: a } : { kind: 'line', sketch: a, entity: b }; }
      setFeature(f.id, key === 'dir' ? t('app.pattern.direction') : key === 'layerDir' ? t('pattern.layer_dir') : t('app.undo.axis'), (g) => { g[key] = nr; if (both) g.layerDirOwn = true; });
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

  return { featureProps, faceWords, refList, renameStep };
}
