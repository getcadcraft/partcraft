/* SPDX-License-Identifier: Apache-2.0 */
/**
 * workspaces-ui.js: partcraft.js's 8 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountWorkspaceUi(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { createMeasure } from './measure-ui.js';
import { referenceImports } from './refimport.js';
import { createNotes } from './notes-ui.js';
import { measureCurves as surfaceCurves } from './surfaces-pc.js';
import { createAnnotations } from './annotations-ui.js';   // 0.14 MW.405
import { createChecks } from './checks-ui.js';   // 0.14 MW.397
import { createHoleInspect } from './hole-inspect-ui.js';
import { createThreadFind } from './thread-find-ui.js';   // 0.16 MW.1427
import { createMakeCheck } from './make-check-ui.js';   // 0.14 MW.361
import { massOf } from './agents.js';
import { THREE } from './view3d.js';
import { el, swapChildren } from './ui-util.js';
import { t } from './i18n.js';
import { createSection } from './section-ui.js';
import { createSectionPick } from './section-pick.js';   // MW.1759
import { faceSection } from './section.js';
import { createDraft } from './draft-ui.js';
import { createHairs } from './hairs-ui.js';   // 0.14 MW.528
import { createContinuity } from './continuity-ui.js';   // 0.15 MW.641
import { createCompare } from './compare-ui.js';   // 0.14 MW.147: Compare with a file
import * as WS from './workspaces.js';
import { createStackup } from './stackup-ui.js';
import { createMeasurer } from './stack-follow-ui.js';   // 0.16 MW.1128: a stack link's size follows its part's drawing
import { createMotion } from './motion-ui.js';
import { createTraces } from './trace-ui.js';   // 0.14 MW.262: kept motion paths
import * as MS from './motion-studies.js';   // 0.17 ORS4.43
import * as A from './assembly.js';
import { createContact } from './asm-contact-ui.js';
import { createSlow } from './asm-slow-ui.js';   // 0.13 MW.119: What makes it slow?
import { createClearance } from './asm-clearance-ui.js';   // 0.14 MW.174: Clearance check
import { createNear } from './asm-near-ui.js';   // 0.16 MW.1196: Find nearby
import { createSimplify } from './asm-simplify-ui.js';   // 0.14 MW.154: Simplified copy
import { createEnvelope } from './asm-envelope-ui.js';   // 0.15 MW.632: Envelope body
import { createFasteners } from './asm-fasteners-ui.js';   // 0.14 MW.142: Find fasteners
import { createStacks } from './asm-stacks-ui.js';   // 0.15 MW.747: Find hole stacks
import { createSocketReach } from './socket-reach-ui.js';   // 0.14 MW.121: Socket reach
import { faceRef, edgeRef } from './brep.js';
import { createAsmTools } from './asm-ui.js';
import { manualFromAssembly, openMade, savePdfOf } from './ws-illustrate.js';   // 0.16 MW.1588: Assemble › Make instructions / Save as PDF
import { orderManual } from './asm-order-manual.js';
import { orderWords } from './asm-order-words.js';
import * as V from './vec.js';
import * as X from './export.js';
import { toPdf as drawingPdf } from './drawing.js';
import * as P from './part.js';
import { computeWorker } from './compute-worker.js';
import { AUTO_THREADS } from './pool.js';
import { dockEditor, undockEditor } from './ws-script.js';

export function mountWorkspaceUi(ctx) {
  const { ST, $, ui, hist, settings, tokens, status, exact, rebuild, built, bodyOverlays, syncAddonBodies, keepFocus, commit, endPick, exitSketch, field, numInput, paramsUI, selectInput, check, btn, GU, renderProps, renderAll, updateTools, buildPart, showInstances, commitAsm, instById, jointById, leaveDrawing, download, fileBase, fileHost, ask, focusStage, root, highlightAsm, rebuildAsm, facePickAt, showMarks, quickMeasure } = ctx;

  // ---------------------------------------------------------------- workspaces (workspaces.js, ws-*.js)
  // Design is everything above; another workspace gets the toolbar group(s) it registered, the right panel, picks,
  // hovers and keys, and works on the same part through `host` (docs/apps/partcraft-workspaces.md).
  // Measure (every workspace) and the assembly tools (docs/apps/partcraft.md, measuring / BOM / exploded views)
  const IDENT4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  /** 0.15: the selected edge or body as measure-ui.js's height label reads it, or null (a face, a point, several picks, a tool at work). */
  function plateSelection() {
    if (ST.ws !== WS.DESIGN || !ST.view) return null;
    if (ST.mode === 'assembly') {
      const it = ST.asmSel?.kind === 'inst' ? ST.view.instances?.find((o) => o.id === ST.asmSel.id) : null;
      return it ? { data: it.data, matrix: it.matrix, what: {} } : null;
    }
    if (ST.mode !== 'model' || ST.pendingSketch || !ST.view.partVisible) return null;
    if (ST.refSel) {   // an imported reference body
      const q = referenceImports(ST.part).find((x) => x.id === ST.refSel);
      return q ? { data: q, matrix: null, what: {} } : null;
    }
    const pick = ST.pick || (ST.multi.length === 1 ? ST.multi[0] : null), data = ST.view.data;   // Shift+click keeps its one edge in multi
    if (!pick || !data) return null;
    if (pick.kind === 'body' && pick.tris) return { data, matrix: null, what: { tris: pick.tris } };
    if (pick.kind !== 'edge') return null;
    const points = [pick.a, pick.b, pick.info?.at].filter(Boolean);
    return { data, matrix: null, what: { edge: pick.edge, points } };
  }

  /** 0.16 MW.1574: the edges of the view's selection for Quick measure, in the order they were picked (none while sketching). */
  function quickSelection() {
    if (ST.ws !== WS.DESIGN || ST.mode !== 'model' || ST.pendingSketch || !ST.view?.partVisible || !ST.regen?.edges) return [];
    const list = ST.multi.length ? ST.multi : ST.pick ? [ST.pick] : [];
    return list.filter((m) => m.kind === 'edge' && m.edge !== undefined).map((m) => ({ build: ST.regen, matrix: null, index: m.edge }));
  }

  ST.measure = createMeasure({
    view: ST.view, THREE, el, exact, stage: ui.gl.parentElement, tokens,
    status, useExact: () => ST.useExact, changed: updateTools,
    send: (m) => ST.shellKit?.host.sendMeasure(m) || false,   // 0.15 MW.604: Send to the assistant
    download, fileBase,   // 0.14 MW.279: Slice saves outlines and the heights table
    sketches: () => {   // MW.1252: the points of the part's sketches, where they stand
      if (ST.mode !== 'model' || !ST.regen?.frames) return [];
      return ST.part.features.filter((f) => f.type === 'sketch' && ST.regen.frames.get(f.id) && !ST.regen.frames.get(f.id).round && ST.regen.results.get(f.id)?.status === 'ok').map((f) => ({ id: f.id, name: f.name, points: (f.sketch?.entities || []).filter((e) => e.type === 'point').map((e) => V.toWorld(ST.regen.frames.get(f.id), e.x, e.y)) }));
    },
    main: () => settings.measureMain, setMain: (v) => { settings.measureMain = v; ctx.persistSettings(); },   // 0.16 MW.1252
    both: () => settings.measureBoth !== false, setBoth: (v) => { settings.measureBoth = v; ctx.persistSettings(); },   // 0.15 MW.736
    curves: () => (ST.mode === 'assembly' ? ST.traces?.curves() || [] : ST.ws.id === 'surfaces' ? surfaceCurves() : []),   // 0.14 MW.262; 0.15: the Surfaces curves
    ownUnit: () => (ST.mode !== 'assembly' && ST.part?.sizeUnits?.unit === 'own' ? ST.part.sizeUnits : null),   // 0.15 MW.620
    keeper: () => (ST.mode === 'assembly' ? null : ST.measured),   // 0.16 MW.899: Make parameter
    partBuild: () => (ST.mode === 'assembly' ? null : ST.regen),
    selected: () => plateSelection(),   // 0.15: the edge or body the height label is for
    quick: () => settings.quickMeasure, setQuick: (v) => quickMeasure(v), selectedEdges: () => quickSelection(),   // 0.16 MW.1574
    // 0.14 MW.256: Measure's own choice is kept in the part or assembly file; until one is made it follows the drawing's unit
    units: () => { const d = ST.mode === 'assembly' ? ST.asm : ST.part; return d?.measureUnits || (d?.drawing?.units ? { ...d.drawing.units, dual: undefined } : null) || (ST.mode !== 'assembly' && d?.sizeUnits ? { ...d.sizeUnits } : null); },   // 0.15 MW.620: until one is made, Measure answers in the part's unit
    setUnits: (u) => {
      const asm = ST.mode === 'assembly', doc = asm ? ST.asm : ST.part;
      if (!doc) return;
      (asm ? ctx.asmHist : hist).adopt(doc, () => { doc.measureUnits = u; });   // not an undo step
      if (asm) ST.asmDirty = true; else ST.dirty = true;
    },
    blocked: () => (ST.mode === 'sketch' || ST.mode === 'drawing' ? t('app.measure.model_only') : ''),
    targets: () => pickTargets(),
  });
  function pickTargets() {
      if (ST.mode === 'assembly') {
        if (!ST.asm || !ST.asmPlace) return [];
        const shown = ST.asmTools.displayWorld(ST.asmPlace.world);
        return ST.asm.instances.filter((i) => ST.asmBuilds.get(i.part)?.mesh).map((i) => ({ id: i.id, name: i.name, pid: i.part, partName: ST.asm.parts[i.part].name, part: ST.asm.parts[i.part].part, build: ST.cuts.buildOf(i, ST.asmBuilds.get(i.part)), matrix: shown.get(i.id), density: ST.asm.parts[i.part].material?.density ?? null }));
      }
      return ST.regen?.mesh ? [{ id: null, name: ST.part.name, pid: null, partName: ST.part.name, part: ST.part, build: ST.regen, matrix: IDENT4, density: ST.part.material?.density ?? null, materialName: ST.part.material?.name ?? null }] : [];
  }
  ST.notes = createNotes({   // 0.13 MW.65: numbered notes pinned to the part
    view: ST.view, THREE, el, stage: ui.gl.parentElement, status, changed: updateTools,
    part: () => ST.part, regen: () => ST.regen, named: () => !!(ST.regen?.exact || ST.regen?.named), inModel: () => ST.mode === 'model',
    showFeature: (id) => ST.noteReveal?.feature(id), showParam: (name) => ST.noteReveal?.param(name), showBody: (id) => ST.noteReveal?.body(id),   // 0.16 MW.1148: a click on a note about one of them shows it
    author: () => settings.noteAuthor || '',
    // 0.15 MW.604: a small picture of the 3D view as it stands (a JPEG, 480 px on the long side), kept on a note when the person ticks it
    shot: () => { try { return ST.view.frame((c) => { const k = Math.min(1, 480 / Math.max(c.width, c.height)), p = document.createElement('canvas'); p.width = Math.max(1, Math.round(c.width * k)); p.height = Math.max(1, Math.round(c.height * k)); const g = p.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, p.width, p.height); g.drawImage(c, 0, 0, p.width, p.height); return p.toDataURL('image/jpeg', 0.7); }); } catch { return ''; } },
    download: (name, text, type) => ctx.download(text, name, type),
    change: (label, fn) => { hist.push(ST.part, label); fn(); ST.dirty = true; },
    // 0.14 MW.65 lane 2: notes on faces of placed parts (kept on the assembly) and on sketch items
    mode: () => ST.mode, asm: () => ST.asm,
    instBuild: (id) => { const inst = ST.asm?.instances.find((i) => i.id === id), entry = inst && ST.asm.parts[inst.part]; return entry ? { part: entry.part, regen: ST.asmBuilds.get(inst.part), name: inst.name || entry.name } : null; },
    instMatrix: (id) => (ST.asm && ST.asmPlace && ST.asmTools ? ST.asmTools.displayWorld(ST.asmPlace.world).get(id) : null),
    changeAsm: (label, fn) => { ctx.asmHist.push(ST.asm, label); fn(); ST.asmDirty = true; },
    sketch: { canvas: ui.sk, editor: ctx.editor, frame: () => ctx.currentFrame(), editing: () => (ST.mode === 'sketch' ? ST.editing : null) },
    sk3: () => ST.sk3,   // 0.16 MW.1710: notes from the 3D sketch editor
    sketchShown: (id) => {   // drawn in the model view: no feature leans on it, or it is the one selected (sketch-ui.js show3DSketches)
      if (ST.mode !== 'model' || !ST.regen || ST.regen.results.get(id)?.status !== 'ok') return false;
      const f = ST.part.features.find((g) => g.id === id), iso = ST.isolate?.plan();   // MW.1710: its notes hide with it
      if (iso) return iso.sketches.has(id);
      if (f?.hidden === true && ST.skPlace?.id !== id) return false;
      if (f?.type === 'sketch3d') return true;   // every 3D sketch is drawn, used or not
      if (ST.sel?.kind === 'feature' && ST.sel.id === id) return true;
      return !ST.part.features.some((f) => f.sketch === id);
    },
  });
  ST.annot = createAnnotations({   // 0.14 MW.405: datum flags, tolerance frames and size notes on the faces
    view: ST.view, THREE, el, stage: ui.gl.parentElement, status, changed: updateTools,
    part: () => ST.part, regen: () => ST.regen, named: () => !!(ST.regen?.exact || ST.regen?.named), mode: () => ST.mode,
    target: (h, ev) => ST.notes.target(h, ev), renderTree: () => renderAll(),
    change: (label, fn) => { hist.push(ST.part, label); fn(); ST.dirty = true; },
  });
  ST.holes = createHoleInspect({   // Inspect holes: the list of the part's holes
    view: ST.view, el, stage: ui.gl.parentElement, status, changed: updateTools, download, fileBase,
    part: () => ST.part, regen: () => ST.regen, inModel: () => ST.mode === 'model',
  });
  ST.threadFind = createThreadFind({   // 0.16 MW.1427: Find threads, beside Inspect holes
    view: ST.view, el, stage: ui.gl.parentElement, status, statusEl: ui.status, changed: updateTools, download, fileBase,
    part: () => ST.part, regen: () => ST.regen, inModel: () => ST.mode === 'model', built: () => built(), commit: (label, fn) => commit(label, fn), offerOn: () => settings.offerThreads !== false,
  });
  ST.checks = createChecks({   // 0.14 MW.397: checks an assistant recorded about the part
    view: ST.view, el, stage: ui.gl.parentElement, status, changed: updateTools,
    part: () => ST.part, regen: () => ST.regen, inModel: () => ST.mode === 'model', massOf,
    author: () => settings.noteAuthor || '',
    dirty: () => { ST.dirty = true; ST.problemsSync?.(); },
    change: (label, fn) => { hist.push(ST.part, label); fn(); ST.dirty = true; ST.problemsSync?.(); },
  });
  ST.makeCheck = createMakeCheck({   // 0.14 MW.361: Check for machining / Check for molding
    view: ST.view, el, stage: ui.gl.parentElement, status, changed: updateTools,
    part: () => ST.part, regen: () => ST.regen, inModel: () => ST.mode === 'model' && ST.ws === WS.DESIGN, download, fileBase,
    change: (label, fn) => { hist.push(ST.part, label); fn(); ST.dirty = true; },
    color: (tok) => { const v = getComputedStyle(document.documentElement).getPropertyValue(tok).trim(); const m = /^#?([0-9a-f]{6})$/i.exec(v); const n = m ? parseInt(m[1], 16) : 0x808080; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; },
  });
  // MW.1759: Through picks reads the same placed builds Measure does
  const sectionPicker = createSectionPick({
    view: ST.view, targets: () => pickTargets(),
    refs: () => (ST.mode === 'assembly' ? null : ST.regen?.refGeom),
    refName: (id) => ST.part?.features?.find((f) => f.id === id)?.name || id,
  });
  ST.section = createSection({
    pickItem: (x, y, wanted) => sectionPicker(x, y, wanted),
    stamp: () => (ST.mode === 'assembly' ? ST.asmPlace : ST.regen?.mesh),
    view: ST.view, el, stage: ui.gl.parentElement, status, changed: updateTools,
    blocked: () => (ST.mode === 'sketch' || ST.mode === 'drawing' ? t('section.blocked') : ''),
    hidden: () => !!ST.asmDraw?.active,   // MW.1550: no stepping behind an assembly drawing
    // a flat face: its face record (placed by the instance's matrix in an assembly); where there is none, the clicked
    // facet's plane stands in
    facePlane: (h) => {
      if (!h || h.kind !== 'face') throw new Error(t('section.need_flat'));
      const build = h.inst !== undefined ? ST.asmBuilds.get(instById(h.inst)?.part) : ST.regen;
      const rec = build?.faces?.[h.face];
      if (rec) return faceSection(rec, h.inst !== undefined ? h.matrix : null);
      const n = h.normal, p = h.worldPoint || h.point;
      if (h.inst !== undefined) { const M = h.matrix; const w = [M[0] * n[0] + M[4] * n[1] + M[8] * n[2], M[1] * n[0] + M[5] * n[1] + M[9] * n[2], M[2] * n[0] + M[6] * n[1] + M[10] * n[2]]; return faceSection({ type: 'plane', n: w, o: p }); }
      return faceSection({ type: 'plane', n, o: p });
    },
  });
  // 0.15 MW.620: the unit Draft, Hairs and Compare read in: as Measure (its own choice, else the drawing's, else the part's)
  const readoutUnits = () => ST.part?.measureUnits || (ST.part?.drawing?.units ? { ...ST.part.drawing.units, dual: undefined } : null) || (ST.part?.sizeUnits ? { ...ST.part.sizeUnits } : null);
  ST.draft = createDraft({
    view: ST.view, el, stage: ui.gl.parentElement, status, changed: updateTools,
    blocked: () => (ST.ws !== WS.DESIGN || ST.mode === 'sketch' || ST.mode === 'drawing' || ST.mode === 'assembly' ? t('draft.blocked') : ''),
    mesh: () => (ST.mode === 'assembly' ? null : ST.regen?.mesh || null),
    faceNormal: (h) => {
      const rec = h && h.kind === 'face' && h.inst === undefined ? ST.regen?.faces?.[h.face] : null;
      if (rec && rec.type === 'plane') return rec.n;
      if (h && h.kind === 'face' && !ST.regen?.exact && h.normal) return h.normal;   // the mesh kernel: the clicked facet
      throw new Error(t('draft.need_flat'));
    },
    viewDir: () => { const d = new THREE.Vector3(); ST.view.camera.getWorldDirection(d); return [d.x, d.y, d.z]; },
    // 0.14 MW.261: curvature at a point
    THREE, faces: () => ST.regen?.faces || [], doc: () => ST.part, download, fileBase,
    units: () => readoutUnits(),
    // 0.15 MW.729: Symmetry check: the part's reference planes, the kept setting and the face selection
    refPlanes: () => (ST.part?.features || []).flatMap((f) => { const g = f.type === 'plane' ? ST.regen?.refGeom?.get(f.id) : null; return g?.kind === 'plane' ? [{ id: f.id, name: f.name, o: g.frame.o, n: g.frame.n }] : []; }),
    keepSymmetry: (v) => { hist.adopt(ST.part, () => { ST.part.symmetryCheck = v; }); ST.dirty = true; },   // not an undo step
    selectFaces: (ids, tris) => {
      const known = ST.regen?.faces || [];
      ST.pick = null; ST.multi = []; ST.view.setHighlight(null);
      if (ids.length && ids.every((i) => known[i])) { ST.multi = ids.map(facePickAt); showMarks(); } else { showMarks(); if (tris.length) ST.view.setHighlight({ tris }); }
      renderProps();
    },
    copyText: async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } },
    color: (tok) => { const v = getComputedStyle(document.documentElement).getPropertyValue(tok).trim(); const m = /^#?([0-9a-f]{6})$/i.exec(v); const n = m ? parseInt(m[1], 16) : 0x808080; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; },
  });
  // 0.14 MW.528: curvature hairs over the faces (hairs-ui.js); display only
  ST.hairs = createHairs({
    view: ST.view, el, stage: ui.gl.parentElement, status, changed: updateTools, THREE,
    blocked: () => (ST.ws !== WS.DESIGN || ST.mode === 'sketch' || ST.mode === 'drawing' || ST.mode === 'assembly' ? t('draft.blocked') : ''),
    mesh: () => (ST.mode === 'assembly' ? null : ST.regen?.mesh || null), faces: () => ST.regen?.faces || [],
    selected: () => { const l = ST.multi?.length ? ST.multi : ST.pick ? [ST.pick] : []; const f = l.filter((p) => p.kind === 'face' && p.face !== undefined).map((p) => p.face); return f.length ? new Set(f) : null; },
    units: () => readoutUnits(),
    color: (tok) => { const v = getComputedStyle(document.documentElement).getPropertyValue(tok).trim(); const m = /^#?([0-9a-f]{6})$/i.exec(v); const n = m ? parseInt(m[1], 16) : 0x808080; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; },
  });
  // 0.15 MW.641: continuity of the part's faces along their edges (continuity-ui.js); display only, misses go to Problems
  ST.continuity = createContinuity({
    view: ST.view, el, stage: ui.gl.parentElement, status, changed: updateTools, THREE,
    blocked: () => (ST.ws !== WS.DESIGN || ST.mode === 'sketch' || ST.mode === 'drawing' || ST.mode === 'assembly' ? t('draft.blocked') : ''),
    build: () => (ST.mode === 'assembly' ? null : ST.regen || null),
    select: (i) => { const e = ST.regen?.edges?.[i]; if (!e) return; ST.multi = []; ST.pick = { kind: 'edge', a: e.a, b: e.b, edge: i, ref: edgeRef(e), info: e }; ST.view.setHighlight({ kind: 'edges', edges: [i] }); renderProps(); },
    problemsChanged: () => ST.contSync?.(),
    color: (tok) => { const v = getComputedStyle(document.documentElement).getPropertyValue(tok).trim(); const m = /^#?([0-9a-f]{6})$/i.exec(v); const n = m ? parseInt(m[1], 16) : 0x808080; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; },
  });
  // 0.14 MW.147: the open part against another part, STEP or mesh file (compare-ui.js); display only
  ST.compare = createCompare({
    view: ST.view, THREE, el, stage: ui.gl.parentElement, status, changed: updateTools, built, buildPart, download, fileBase, record: () => ST.exportRec /* MW.1434 */, useExact: () => ST.useExact /* MW.1439 */,
    blocked: () => (ST.ws !== WS.DESIGN || ST.mode !== 'model' ? t('compare.blocked') : ''),
    part: () => ST.part, regen: () => ST.regen, units: () => readoutUnits(),
    color: (tok) => { const v = getComputedStyle(document.documentElement).getPropertyValue(tok).trim(); const m = /^#?([0-9a-f]{6})$/i.exec(v); const n = m ? parseInt(m[1], 16) : 0x808080; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; },
  });
  // Tolerance stack-ups (0.6 LC.18, stackup-ui.js): Assembly › Stack-up, a card over the stage; edits are assembly undo steps
  const stackMeasure = createMeasurer({ M: () => ST.M, exact: () => ST.useExact, again: () => ST.stackup?.active && ST.stackup.refresh(),
    partOf: (id) => { const i = ST.asm && instById(id); return i ? ST.asm.parts[i.part]?.part : null; }, buildOf: (id) => { const i = ST.asm && instById(id); return i ? ST.asmBuilds.get(i.part) : null; } });
  ST.stackup = createStackup({
    measureOf: (inst, dim) => stackMeasure.measureOf(inst, dim),
    el, btn, view: ST.view, THREE, stage: ui.gl.parentElement, tokens, status,
    asm: () => (ST.mode === 'assembly' ? ST.asm : null), world: () => ST.asmPlace?.world || new Map(),
    instName: (id) => (ST.asm && instById(id)?.name) || '', partOf: (id) => { const i = ST.asm && instById(id); return i ? ST.asm.parts[i.part]?.part : null; },
    commit: commitAsm, download, fileBase: () => ST.asm?.name || fileBase(),
  });
  // 0.14 MW.262 (trace-ui.js): the paths kept from motion studies, drawn in the view, listed in the tree
  ST.traces = createTraces({
    el, btn, view: ST.view, THREE, status,
    asm: () => (ST.mode === 'assembly' ? ST.asm : null), builds: () => ST.asmBuilds, M: () => ST.M,
    world: () => (ST.asmPlace ? (ST.asmTools ? ST.asmTools.displayWorld(ST.asmPlace.world) : ST.asmPlace.world) : new Map()),
    instName: (id) => (ST.asm && instById(id)?.name) || '', commit: commitAsm, download, fileBase: () => ST.asm?.name || fileBase(),
    selected: () => (ST.asmSel?.kind === 'trace' ? ST.asmSel.id : null),
    select: (id) => { ST.asmSel = id ? { kind: 'trace', id } : null; ST.jointPick = null; renderAll(); highlightAsm(); },
  });
  // Motion studies (0.8 EG.7, motion-ui.js): Assembly › Motion, a card over the stage; a study is not saved in the file
  ST.motion = createMotion({
    el, btn, stage: ui.gl.parentElement, status,
    asm: () => (ST.mode === 'assembly' ? ST.asm : null), builds: () => ST.asmBuilds, M: () => ST.M,
    instName: (id) => (ST.asm && instById(id)?.name) || '', download, fileBase: () => ST.asm?.name || fileBase(),
    // 0.8 EG.7 (round 3): the study's settings kept in the assembly file, and the scrub bar's pose (shown only; the joint keeps its value)
    save: (spec) => { if (!ST.asm) return; MS.saveStudy(ST.asm, spec); ST.asmDirty = true; },
    changed: () => { ST.asmDirty = true; }, commit: commitAsm,   // 0.17 ORS4.43: several named studies
    keepTrace: (what) => ST.traces.keep(what),   // 0.14 MW.262
    pose: (jid, key, v) => { const x = ST.asm && jointById(jid); if (!x) return; const keep = x[key]; x[key] = v; try { ST.asmPlace = A.placeAll(ST.asm, ST.asmBuilds, { hold: new Set([jid + '.' + key]), start: ST.asmPlace?.loops?.values }); } finally { x[key] = keep; } showInstances(); },
    unpose: () => { if (!ST.asm) return; ST.asmPlace = A.placeAll(ST.asm, ST.asmBuilds); showInstances(); },
    downloadBlob: (name, blob, mime) => download(blob, name, mime || blob.type || 'application/octet-stream'),
    // 0.14 MW.342: Save video. The 3D view drawn from the current camera at `width` px wide (0 = the view's own size), with a line of text in the corner
    capture: (width, text) => {
      const v = ST.view, r = v.renderer, cv = r.domElement, pr0 = r.getPixelRatio();
      const cw = cv.clientWidth || Math.round(cv.width / pr0), ch = cv.clientHeight || Math.round(cv.height / pr0);
      const w = width ? Math.min(3840, width) : Math.round(cw * pr0), h = Math.max(2, Math.round(w * ch / cw));
      const out = document.createElement('canvas'); out.width = w; out.height = h;
      const g = out.getContext('2d');
      try {
        r.setPixelRatio(w / cw); r.setSize(cw, ch, false);
        v.renderNow();
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.drawImage(cv, 0, 0, w, h);
      } finally { r.setPixelRatio(pr0); r.setSize(cw, ch, false); v.renderNow(); }
      if (text) {
        const px = Math.max(12, Math.round(h / 28));
        g.font = '600 ' + px + 'px system-ui, sans-serif'; g.textBaseline = 'top';
        const tw = g.measureText(text).width;
        g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(px * 0.4, px * 0.4, tw + px * 0.8, px * 1.5);
        g.fillStyle = '#1b1b1b'; g.fillText(text, px * 0.8, px * 0.8);
      }
      return out;
    },
  });
  // Contact studies (0.8 SU.891, asm-contact-ui.js): Assembly › Contact, a card over the stage; the pairs and settings are kept in the assembly file
  ST.contactStudy = createContact({
    el, btn, stage: ui.gl.parentElement, status,
    asm: () => (ST.mode === 'assembly' ? ST.asm : null), builds: () => ST.asmBuilds, world: () => ST.asmPlace?.world || new Map(),
    instName: (id) => (ST.asm && instById(id)?.name) || '', fileBase: () => ST.asm?.name || fileBase(), download,
    refSide: (h) => { const i = ST.asm && instById(h.inst), b = i && ST.asmBuilds.get(i.part), f = b && b.faces && b.faces[h.face]; return f && f.name ? faceRef(f) : null; },
    save: (spec) => { if (!ST.asm) return; if (spec) ST.asm.contactStudy = spec; else delete ST.asm.contactStudy; ST.asmDirty = true; },
    computeWorker: (modules, opts) => host.computeWorker(modules, opts), refreshProblems: () => ST.problemsSync?.(),
    openText: async (types) => { const [hf] = await fileHost.openFile({ types }); return hf ? { name: hf.name, text: await hf.text() } : null; },   // a CalculiX .frd
  });
  // Clearance check (0.14 MW.174, asm-clearance-ui.js): a card over the stage; the gap and the chosen pairs are assembly undo steps
  ST.asmClear = createClearance({
    el, btn, stage: ui.gl.parentElement, status, view: ST.view, THREE,
    asm: () => (ST.mode === 'assembly' ? ST.asm : null), builds: () => ST.asmBuilds, world: () => ST.asmPlace?.world, M: () => ST.M,
    shown: (world) => (ST.asmTools ? ST.asmTools.displayWorld(world) : world),
    instName: (id) => (ST.asm && instById(id)?.name) || '', fileBase: () => ST.asm?.name || fileBase(), download,
    edit: (label, fn) => { ctx.asmHist.push(ST.asm, label); fn(); ST.asmDirty = true; renderAll(); },
    selectPair: (pair) => {
      const had = !!ST.asmPair;
      ST.asmPair = pair;
      if (pair) { ST.asmSel = null; ST.jointPick = null; renderAll(); highlightAsm(); } else if (had) queueMicrotask(() => renderAll());   // may be called while the panels are drawn
    },
    selectedElsewhere: () => !!(ST.asmSel || ST.jointPick),
    runClash: () => { ST.asmSel = null; ctx.asmCheck(); },
    only: () => { const s = ST.asm && ST.clashSet && (ST.asm.contactSets || []).find((x) => x.id === ST.clashSet); return s ? new Set(ST.asm.contactSets && s.parts ? s.parts : ST.asm.instances.map((i) => i.id)) : null; },   // 0.14 MW.448: "Only parts of" a contact set
    copyText: async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } },
  });
  // Find nearby (0.16 MW.1196, asm-near-ui.js): a card over the stage that only reads
  ST.asmNear = createNear({
    el, btn, stage: ui.gl.parentElement, status, view: ST.view, THREE,
    asm: () => (ST.mode === 'assembly' ? ST.asm : null), builds: () => ST.asmBuilds, world: () => ST.asmPlace?.world, M: () => ST.M,
    shown: (world) => (ST.asmTools ? ST.asmTools.displayWorld(world) : world),
    instName: (id) => (ST.asm && instById(id)?.name) || '',
    selectPair: (pair) => {
      const had = !!ST.asmPair;
      ST.asmPair = pair;
      if (pair) { ST.asmSel = null; ST.jointPick = null; renderAll(); highlightAsm(); } else if (had) queueMicrotask(() => renderAll());
    },
    selectedPart: () => (ST.asmSel?.kind === 'inst' ? ST.asmSel.id : null),
    selectedElsewhere: () => !!(ST.asmSel || ST.jointPick),
  });
  // Find fasteners (0.14 MW.142, asm-fasteners-ui.js): a card over the stage; only Accept and a hand mark change the assembly
  ST.asmFasteners = createFasteners({
    el, btn, stage: ui.gl.parentElement, status,
    asm: () => (ST.mode === 'assembly' ? ST.asm : null), builds: () => ST.asmBuilds,
    commit: commitAsm,
    select: (id) => { ST.asmSel = { kind: 'inst', id }; ST.jointPick = null; renderAll(); highlightAsm(); },
  });
  // Find hole stacks (0.15 MW.747, asm-stacks-ui.js): a card over the stage that only reads; its Fasten opens the Fasten window
  ST.asmStacks = createStacks({
    el, btn, stage: ui.gl.parentElement, status, view: ST.view,
    asm: () => (ST.mode === 'assembly' ? ST.asm : null), builds: () => ST.asmBuilds, world: () => ST.asmPlace?.world,
    shown: (world) => (ST.asmTools ? ST.asmTools.displayWorld(world) : world),
    fasten: (hole) => ST.fasten?.openOn(hole),
    unselect: () => { ST.asmSel = null; ST.jointPick = null; renderAll(); highlightAsm(); },
  });
  // What makes it slow? (0.13 MW.119, asm-slow-ui.js): a card over the stage that only reads the times and counts the assembly already holds
  ST.asmSlow = createSlow({
    el, btn, stage: ui.gl.parentElement, status,
    asm: () => (ST.mode === 'assembly' ? ST.asm : null), builds: () => ST.asmBuilds, placeMs: () => ST.asmPlaceMs ?? null,
    lightweight: () => ST.view.lodMode === 'light', problems: () => ST.asmPlace?.problems || [],
    clearBuilds: () => ST.asmBuilds.clear(), rebuild: () => rebuildAsm(),
    select: (id) => { ST.asmSel = { kind: 'inst', id }; ST.jointPick = null; renderAll(); highlightAsm(); },   // what a click on the tree's row does
    download, fileBase: () => ST.asm?.name || fileBase(),
    copyText: async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } },
  });
  // Simplified copy (0.14 MW.154, asm-simplify-ui.js): a card over the stage that only reads the parts where they stand and saves a file
  ST.asmSimplify = createSimplify({
    el, btn, check, numInput, stage: ui.gl.parentElement, status,
    asm: () => (ST.mode === 'assembly' ? ST.asm : null), builds: () => ST.asmBuilds, world: () => ST.asmPlace?.world || new Map(), M: () => ST.M,
    rebuild: () => rebuildAsm(),
    select: (id) => { ST.asmSel = { kind: 'inst', id }; ST.jointPick = null; renderAll(); highlightAsm(); },
    download, fileBase: () => ST.asm?.name || fileBase(),
    // 0.15 MW.883: New part: saved as Save body as a part saves; opening it leaves the assembly (each asks about unsaved changes)
    ask, save: (data, name) => ST.fileHost.save({ target: null, data, name, types: [{ description: 'PartCraft', extensions: ['.json'] }] }),   // i18n-ignore: a file type label the OS shows
    open: async (text, name, target) => {
      if (!(await ctx.confirmDiscard())) return;
      await ctx.openText(text, name);
      if (ST.mode !== 'assembly') { ST.saveTarget = target?.writable ? target : null; ST.docFile = target?.handle || target?.path ? target : ST.docFile; }
    },
  });
  // Envelope body (0.15 MW.632, asm-envelope-ui.js): the outside of the assembly as one light body kept in its file
  ST.asmEnvelope = createEnvelope({
    el, btn, check, numInput, stage: ui.gl.parentElement, status, view: ST.view, THREE,
    asm: () => (ST.mode === 'assembly' ? ST.asm : null), builds: () => ST.asmBuilds, world: () => ST.asmPlace?.world || new Map(), M: () => ST.M,
    rebuild: () => rebuildAsm(), reshow: () => { if (ST.asm && ST.asmPlace) showInstances(); }, selected: () => (ST.asmSel?.kind === 'inst' ? ST.asmSel.id : null),
    commit: (label, fn) => { ctx.asmHist.push(ST.asm, label); fn(); ST.asmDirty = true; renderAll(); },
    download, fileBase: () => ST.asm?.name || fileBase(),
  });
  // Socket reach (0.14 MW.121, socket-reach-ui.js): a card over the stage and a see-through tool in the view; nothing is written to the assembly
  ST.socketReach = createSocketReach({
    el, btn, field, numInput, stage: ui.gl.parentElement, status, view: ST.view, THREE,
    asm: () => (ST.mode === 'assembly' ? ST.asm : null), builds: () => ST.asmBuilds, world: () => ST.asmPlace?.world,
    shown: (world) => (ST.asmTools ? ST.asmTools.displayWorld(world) : world),
    sizes: () => settings.socketReach, saveSizes: (s) => { settings.socketReach = s; ctx.persistSettings(); },
    download, fileBase: () => ST.asm?.name || fileBase(), changed: updateTools,
  });
  ST.asmTools = createAsmTools({
    el, view: ST.view, THREE, A, V, X, exact, toPdf: (sh) => drawingPdf(sh), tokens,
    findFasteners: () => { ST.asmFasteners.open(); updateTools(); },   // 0.14 MW.142
    cuts: () => ST.cuts,   // MW.782: exports take the cut copies
    idle: () => ST.mode === 'assembly' && !ST.jointPick && !document.querySelector('dialog[open], .modal.show'),   // 0.14 MW.556: Follow the file may rebuild now
    openDrawing: () => ctx.openAsmDrawing(), exportDrawingSheet: async () => { await ctx.openAsmDrawing(); if (ST.asmDraw?.active) await ctx.exportDrawing(); },   // ORS4.14: the assembly drawing
    get asm() { return ST.asm; }, get builds() { return ST.asmBuilds; }, get place() { return ST.asmPlace; }, M: () => ST.M,   // 0.16 MW.1034: Slide until it touches
    orderManual: (o) => {   // MW.1588: a manual with one view and one step per step of the build order
      try {
        const made = orderManual(manualFromAssembly(ST.asm, ST.asmBuilds, ST.asmPlace.world), ST.asm, o.steps, o.boxes, o.how);
        if (made.cut) status(orderWords('mw1588.too_many'), true);
        return made;
      } catch (err) { status(err.message, true); return null; }
    },
    openManual: async (made) => { if (setWorkspace('illustrate') === false) return; await openMade(host, made); },
    savePdf: async (made) => {
      try { const r = await savePdfOf(host, made); status(orderWords('mw1588.pdf_saved', r), true); } catch (err) { status(err.message, true); }
    },
    useExact: () => ST.useExact, status, download, ask, bed: () => settings.bed || null,   // 0.14 MW.442: the printer's build volume
    computeWorker: (modules, opts) => host.computeWorker(modules, opts),   // 0.14 MW.442: Pack in a volume runs in a worker
    commitAsm, showInstances: () => { if (ST.asm && ST.asmPlace) showInstances(); }, renderAll,
    snapDrop: (id, place) => !!ST.fasten?.snapDrop(id, place),   // ORS4.16
    field, numInput, selectInput, btn, check,
    select: (kind, id) => ST.asmLinks.select(kind, id),   // 0.13 MW.9
    get selected() { return ST.asmSel; },   // 0.14 MW.373: the parts list tree lights the row of the picked part
    insertPartFile: (f, into) => ST.insertPartFile(f, into),   // 0.15 MW.765: Insert part here / inside, from a line of the tree
    loadAll: () => ST.loadAllForExport?.(),   // 0.14 MW.575: an export asked to load the unloaded parts first
  });
  const host = {
    get part() { return ST.part; }, get regen() { return ST.regen; }, get useExact() { return ST.useExact; }, get mode() { return ST.mode; },
    get workspace() { return ST.ws.id; }, get manifold() { return ST.M; }, get scriptFeature() { return ST.scriptFeature; },   // 0.14 MW.434
    exact, view: ST.view, THREE, el, P, numInput,   // numInput: 0.16 MW.1749 (a kept move's distance takes an equation)
    status: (m, keep = false) => status(m, keep),
    rebuild, built, renderAll, renderPanel: () => keepFocus(() => renderProps()),
    /** One undo step on the part: fn() changes host.part. rebuild false = data only (studies), no kernel run. */
    commit: (label, fn, { rebuild: rb = true } = {}) => { if (rb) return commit(label, fn); hist.push(ST.part, label); const r = fn(); ST.dirty = true; renderAll(); return r; },
    buildPart,   // a copy of the part built with the kernel in use (design studies)
    /** 0.16 MW.1106: where the history stands (and whether the file was marked changed) before a step the person may cancel as a whole. */
    mark: () => ({ depth: hist.undoStack.length, dirty: ST.dirty }),
    /** Take every step since the mark back (as if never made: no redo left, the changed mark as it was). false when the history moved past it. */
    rollback: (m) => {
      if (!m) return false;
      if (hist.undoStack.length < m.depth) return false;
      while (hist.undoStack.length > m.depth) { const u = hist.undo(ST.part); if (!u) break; ST.part = u.part; }
      hist.redoStack.length = 0;
      ST.dirty = m.dirty;
      ST.problemsSync?.(); rebuild(); renderAll();
      ST.dirty = m.dirty;
      built().then(() => { ST.dirty = m.dirty; });   // the rebuild's own bookkeeping is not a change of the file
      return true;
    },
    refreshProblems: () => ST.problemsSync?.(),
    formHide: (h) => { if (!h && !ST.formHide) return; ST.formHide = h && { ...h, regen: ST.regen }; ST.refreshFormHidden?.(); },   // MW.1730
    markDirty: () => { ST.dirty = true; },   // data kept outside the part's undo (the Surfaces patch set)
    keepData: (fn) => { hist.adopt(ST.part, fn); ST.dirty = true; },   // MW.1763: saved with the part (and autosaved), but not an undo step
    study: (key) => P.study(ST.part, key),
    setStudy: (key, value, label = t('app.undo.change_study')) => (host.commit(label, () => P.setStudy(ST.part, key, value), { rebuild: false }), ST.problemsSync?.()),
    downloadBlob: (name, blob, mime) => download(blob, name, mime || blob.type || 'application/octet-stream'),
    openText: async (types) => { const [hf] = await fileHost.openFile({ types }); return hf ? { name: hf.name, text: /\.3dm$/i.test(hf.name) ? '' : await hf.text(), file: hf } : null; },   // MW.947: a .3dm is read as bytes; SU.891: a CalculiX .frd
    ask,
    confirm: async (title, text, yes = t('app.btn.ok')) => (await ask({ title, text, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['yes', yes, 'pc-btn btn-plot btn-xs-cc is-primary']] })) === 'yes',
    computeWorker: (modules, opts = {}) => {   // opts.threads: every call's args get the Settings thread count (compute-worker.js)
      const w = computeWorker(modules, opts);
      if (!opts.threads) return w;
      const n = () => (settings.threads === 'auto' ? AUTO_THREADS() : settings.threads);
      return { call: (op, args, o) => w.call(op, args && typeof args === 'object' && !Array.isArray(args) ? { ...args, threads: n() } : args, o), terminate: () => w.terminate(), get busy() { return w.busy; } };
    },
    focusStage, tokens,
    /** The Generated feature's panel and generator list (gen-ui.js, 0.8 CE.3 / CE.9), for the Engineer workspace. */
    get generated() { return GU; },
    commitAssembly: (label, fn) => (ST.mode === 'assembly' && ST.asm ? commitAsm(label, fn) : undefined),   // ORS4.21: one assembly undo step (Render keeps a part's finish in its part)
    /** The open assembly, read-only (0.7, for Illustrate): its instances' builds and world placements, or null. */
    assembly: () => {
      if (!(ST.mode === 'assembly' && ST.asm)) return null;
      const world = ST.asmPlace?.world || null, shown = world && ST.asmTools ? ST.asmTools.displayWorld(world) : world;   // FX.1091: `shown` = placements as the Assembly view draws them (an exploded view moves what is drawn)
      return { asm: ST.asm, builds: ST.asmBuilds, world, shown, exploded: !!world && shown !== world };
    },
  };
  /** Call a hook of the active workspace; a throw becomes a status message (never a console error). */
  function wsCall(name, ...args) {
    const fn = ST.ws[name];
    if (typeof fn !== 'function') return undefined;
    try { return fn.apply(ST.ws, args); } catch (err) { status(t('app.ws.error', { ws: ST.ws.label, error: err && err.message ? err.message : err }), true); return undefined; }
  }

  /** Why the other workspaces are off just now ('' = they are not). A workspace that says `assemblies: true` (Illustrate) also
   *  opens while an assembly is open. */
  function wsBlocked(target = null) {
    if (ST.mode === 'assembly') return target && target.assemblies ? '' : t('app.ws.blocked_asm');
    return ST.editPartOf ? t('app.ws.blocked_asm_part') : '';
  }
  function syncWsSwitcher() {
    if (!ui.ws) return;
    const why = wsBlocked();
    if (ui.ws.dataset.baseTitle === undefined) ui.ws.dataset.baseTitle = ui.ws.getAttribute('title') || '';
    for (const o of ui.ws.options) { const off = !!why && o.value !== 'design' && !!wsBlocked(WS.getWorkspace(o.value)); o.disabled = off; if (off) o.title = why; else o.removeAttribute('title'); }
    ui.ws.title = ui.ws.dataset.baseTitle + (why ? ' — ' + why : '');
    if (ui.ws.value !== ST.ws.id) ui.ws.value = ST.ws.id;
  }
  function wsToolState(b) {
    if (b.closest('[data-workspace-group]').dataset.workspaceGroup !== ST.ws.id) return;
    if (b.dataset.baseTitle === undefined) b.dataset.baseTitle = b.getAttribute('title') || '';
    let st = !ST.M && !ST.useExact ? { ok: false, why: t('app.edit.loading') } : { ok: true, why: '' };
    if (st.ok && ST.ws.toolState) st = wsCall('toolState', b.dataset.cmd, host) || st;
    b.disabled = !st.ok;
    b.title = st.ok || !st.why ? b.dataset.baseTitle : b.dataset.baseTitle + ' — ' + st.why;
  }
  function renderWsPanel() {
    // a node the workspace marks data-ws-keep="<its id>" stays in place: moving a textarea out of the page loses the
    // browser's own undo (the Script editor; 0.4 P7)
    const keep = [...ui.props.children].filter((c) => c.dataset && c.dataset.wsKeep === ST.ws.id);
    if (!keep.length) { swapChildren(ui.props, []); ui.props.replaceChildren(); }
    else for (const c of [...ui.props.children]) if (!keep.includes(c)) c.remove();
    const head = ST.ws.renderPanel ? wsCall('renderPanel', host, ui.props) : (ui.props.append(WS.placeholderPanel(ST.ws, el)), null);
    ui.propsH.textContent = typeof head === 'string' && head ? head : ST.ws.label;
  }
  /** Switch workspace (by the switcher, or tests). Leaves a sketch, pick mode or the drawing sheet first; assemblies stay in Design. */
  function setWorkspace(id) {
    const next = WS.getWorkspace(id);
    if (!next || next === ST.ws) { syncWsSwitcher(); return false; }
    const why = next === WS.DESIGN ? '' : wsBlocked(next);
    if (why) { status(why); syncWsSwitcher(); return false; }
    if (ST.dfile && next !== WS.DESIGN) { status(t('mw1433.only_sheets')); syncWsSwitcher(); return false; }   // MW.1433
    if (ST.mode === 'sketch') exitSketch();
    if (ST.mode === 'pick') endPick();
    if (ST.mode === 'drawing') leaveDrawing();
    ST.pendingSketch = false; ST.pick = null; ST.multi = []; ST.sel = null;
    ST.view.setHighlight(null); ST.view.setHover(null); ST.view.setMarks(null); ST.view.setPlaneState(null, null);
    ST.measure?.stop(); ST.draft?.stop();
    if (ST.ws === WS.DESIGN) paramsUI.showTab('props');   // the Design tab's script editor goes home first (0.5 WL.31)
    wsCall('exit', host);
    ST.view.clearOverlays(); bodyOverlays.clear(); syncAddonBodies(); ST.view.setFaceColors(null); ST.view.setPartVisible(true);
    ST.ws = next;
    root.dataset.activeWorkspace = ST.ws.id;
    wsCall('enter', host);
    renderAll();
    if (ST.ws === WS.DESIGN) status(t('app.ws.design'));
    else if (!ST.ws.renderPanel) status(t('app.ws.being_built', { ws: ST.ws.label }));
    return true;
  }
  // the Script tab of Design's right panel (0.5 WL.31): the Script workspace's editor, while the tree and the view work as in
  // Design; shown only in Design (the Script workspace has the editor as its panel)
  {
    const sec = $('#pc-sec-script'), box = $('[data-script-tab]'), tab = $('#pc-tab-script');
    // open: the editor moves in and the panel widens as in the Script workspace (data-script-tab-open, partcraft.css)
    if (sec && box) new MutationObserver(() => {
      const open = !sec.hidden && ST.ws === WS.DESIGN;
      if (open) dockEditor(host, box); else undockEditor(host);
      if (open) root.dataset.scriptTabOpen = ''; else delete root.dataset.scriptTabOpen;
    }).observe(sec, { attributes: true, attributeFilter: ['hidden'] });
    const syncTab = () => { if (tab) tab.hidden = ST.ws !== WS.DESIGN; };
    syncTab();
    new MutationObserver(syncTab).observe(root, { attributes: true, attributeFilter: ['data-active-workspace'] });
  }
  if (ui.ws) {
    ui.ws.replaceChildren(...WS.listWorkspaces().map((w) => el('option', { value: w.id }, w.label)));
    ui.ws.addEventListener('change', () => setWorkspace(ui.ws.value));
  }
  // ORS4 menu order: File, Edit and View come first (ui.inc), so a workspace's own groups go after Design's, before the file inputs
  { const end = ui.tools.querySelector(':scope > input[data-file]'); for (const w of WS.listWorkspaces()) if (!w.builtin) for (const g of WS.toolbarGroups(w, el)) ui.tools.insertBefore(g, end); }
  root.dataset.activeWorkspace = ST.ws.id;

  return { host, wsCall, syncWsSwitcher, wsToolState, renderWsPanel, setWorkspace };
}
