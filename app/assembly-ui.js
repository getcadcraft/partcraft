/* SPDX-License-Identifier: Apache-2.0 */
/**
 * assembly-ui.js: partcraft.js's 30 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountAssembly(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { setGlue, GLUE_MAX, GLUE_NOTE_MAX } from './asm-glue.js';   // MW.1766
import { howWords } from './asm-order-how-words.js';
import { bornNow } from './file-info.js';   // 0.16 MW.1490
import { fileInfoRows, setDescription } from './file-info-ui.js';
import { t } from './i18n.js';
import { noteBuild } from './tangent-edges.js';   // MW.1545
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit
import * as A from './assembly.js';
import { numberNewParts } from './part-numbering.js';   // 0.14 MW.170
import { takeOut, wantsTakeOut } from './asm-extrude-part.js';   // MW.1450
import * as PAT from './asm-pattern.js';   // 0.13 MW.9: component patterns
import { regenerate, faceRefAt } from './kernel.js';
import * as WS from './workspaces.js';
import { refForName } from './brep.js';
import * as V from './vec.js';
import * as P from './part.js';
import * as SUB from './asm-sub.js';   // ORS4.4: sub-assemblies and joint couplings
import * as CP from './asm-couple.js';
import * as STATE from './asm-states.js';   // 0.13 MW.8
import { asmRows, revealFlips } from './asm-tree.js';
import { standardText } from './part-props.js';   // 0.14 MW.386
import { createClashView } from './asm-clash-view-ui.js';   // MW.1266: the overlaps drawn in the view
import { hasSlab, MAX_SLAB_ROWS } from './asm-clash-view.js';
import { clashPoints, csvText } from './asm-clearance.js';   // 0.14 MW.174: the Clash results as CSV
import { fastenerCount } from './asm-fasteners.js';   // 0.14 MW.142
import { treeSearch } from './tree-search.js';
import { renameInRow } from './tree-keys.js';   // 0.16 MW.1542
import { createAsmLinks, isAssemblyText } from './asm-sub-ui.js';
import { movePart } from './bom-marks.js';   // 0.15 MW.765
import { createRestUi } from './asm-rest-ui.js';   // 0.14 MW.483: a rest position on a joint
import { createPosePull } from './asm-drag-ui.js';   // 0.14 MW.455: drag a part, every joint follows
import { createPlacer } from './asm-place-ui.js';   // 0.14 MW.281: Place a part on a face; grids of positions
import { createFasten } from './fasten-ui.js';   // ORS4.16: fasten a hole; parts that remember how they mate
import { applyFormulas, dropFormula } from './asm-params.js';   // 0.14 MW.556
import { formulaBox } from './asm-params-ui.js';
import { syncPathPatterns } from './asm-pattern.js';   // 0.14 MW.232: along a path, mirrors, hole sets
import { syncMirrors } from './asm-mirror.js';
import { syncHoleSets } from './asm-holeset.js';
import { createMirrorUi } from './asm-mirror-ui.js';
import { createAsmCuts } from './asm-cuts-ui.js';   // MW.782: assembly cuts
import { createMountUi } from './asm-mount-ui.js';   // MW.1082: Mount on this part
import { createCenter } from './asm-center-ui.js';   // 0.14 MW.395: the Center joint
import { createTangent } from './asm-tangent-ui.js';   // MW.82: the Tangent joint
import { createFrames } from './asm-frames-ui.js';   // MW.781: Frame to frame between parts
import { placementOf as F_placementOf } from './asm-frames.js';   // MW.781
import { fitJoint, flushFit, faceEnd, flatFaceEnd, identicalParts, partColors } from './asm-inplace.js';   // 0.17 ORS4.31, MW.1592 Flush
import { flushWords } from './asm-flush-words.js';   // MW.1592
import { faceIslands } from './asm-face-middle.js';
import { createGroupsUi } from './asm-groups-ui.js';   // 0.14 MW.366: rigid groups
import * as GRP from './asm-groups.js';
import { THREE } from './view3d.js';
import { createContactSetUi } from './asm-contactset-ui.js';   // 0.14 MW.448: contact sets
import * as CSET from './asm-contactset.js';
import { createPartLinks } from './asm-links-ui.js';   // 0.14 MW.359: parts linked to their files
import { originRecord as originEdge } from './asm-origin.js';   // MW.1274
import { createJointMark } from './asm-mark-ui.js';   // MW.1483: the joint mark dragged on its face, offsets measured from faces
import { setDistance as setFromDistance, clearFrom } from './asm-from.js';
import { createReplace } from './asm-replace-ui.js';   // 0.14 MW.181: Replace part
import { isLost } from './asm-replace.js';
import { stlBinary, zipStored } from './export.js';   // ORS4.6: the robot export
import { el, swapChildren, fillDl } from './ui-util.js';
import * as NP from './nopick.js';   // 0.14 MW.551: Not pickable
import * as PL from './asm-print-plate.js';   // MW.1388: extra copies on the print plate
import * as CFG from './asm-config.js';   // 0.14 MW.245: a part placed in one of its configurations
import { outSet } from './asm-out.js';   // 0.14 MW.493
import { heldOffJoints } from './asm-table.js';
import * as UL from './asm-unload.js';   // 0.14 MW.575: unloaded parts
import { geoKey, markBuild, sameSolid } from './asm-geo-key.js';   // 0.15 MW.881: looks or names only: the solid is kept
import { krnAddon, krnKernel, krnDrop, krnWords } from './krn-host.js';   // MW.1644: assemblies build with Exact Solids
import { triangleColors, importedColors } from './face-colors.js';   // 0.15 MW.881: a part's colored faces on its copies
import * as AC from './asm-connectors.js';   // 0.14 MW.370: joints pick connectors
import { createAsmConnectors } from './asm-connectors-ui.js';
import { missingConfigs, hasName } from './asm-config-read.js';
import { createAsmForm } from './asm-form-ui.js';   // 0.16 MW.1504
import * as IM from './asm-insert-many.js';   // 0.16 MW.1019: Insert with several files
import { createAsmGen } from './asm-gen-ui.js';   // 0.16 MW.1669: sub-assemblies built by a script
import { createEngine } from './cs-client.js';
import { gw } from './asm-gen-words.js';
import { stampJson } from './checksum/checksum.js';

export function mountAssembly(ctx) {
  const { ST, ui, hist, asmHist, status, exact, rebuild, keepFocus, endPick, exitSketch, field, numInput, selectInput, check, btn, msg, renderProps, renderAll, updateTools, download, ask, notInDesign, f3 } = ctx;

  // ---------------------------------------------------------------- assembly
  /** 0.14 MW.245: which configuration to place or show. → its name ('' = as saved), or null when cancelled. */
  async function pickConfig(part, title, okLabel, first = null) {
    let list = CFG.choices(part);
    if (first !== null) list = [...list.filter((c) => c.name === first), ...list.filter((c) => c.name !== first)];
    const sel = el('select', { className: 'pc-input', id: 'pc-asm-config', size: Math.max(2, Math.min(10, list.length)), 'aria-label': t('mw245.pick.label'), dataset: { asmConfigList: '' } },
      ...list.map((c, i) => el('option', { value: String(i), disabled: !!c.refused.length, title: c.refused.join(' ') }, c.refused.length ? t('mw245.pick.refused', { name: c.name }) : c.name || t('mw245.pick.as_saved'))));
    sel.selectedIndex = list.findIndex((c) => !c.refused.length);
    const body = el('div', {}, el('label', { className: 'pc-note', htmlFor: 'pc-asm-config' }, t('mw245.pick.label')), sel, el('p', { className: 'pc-note' }, t('mw245.pick.note')));
    const key = await ask({ title, body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['place', okLabel, 'pc-btn btn-plot btn-xs-cc is-primary']] });
    return key === 'place' && list[sel.selectedIndex] ? list[sel.selectedIndex].name : null;
  }
  /** One insert in a configuration; what cannot be made says why. */
  function placeConfigured(label, source, name, place, then = (i) => i) {
    try { return commitAsm(label, () => then(CFG.insertConfigured(ST.asm, source, name, { place }))); }
    catch (e) { status(e.message, true); return null; }
  }
  async function changeConfig(instId, name = null) {
    const inst = instById(instId);
    if (!inst) return;
    const entry = ST.asm.parts[inst.part];
    const now = hasName(entry) ? entry.cfg?.name ?? null : null;
    const pick = name ?? await pickConfig(entry.part, t('mw245.change.title', { name: inst.name }), t('mw245.change.ok'), now);
    if (pick === null || !instById(instId) || (entry.cfg && pick === entry.cfg.name)) return;
    try { commitAsm(t('mw245.undo.change'), () => CFG.setConfig(ST.asm, instId, pick)); }
    catch (e) { status(e.message, true); renderAll(); return; }
    ST.asmSel = { kind: 'inst', id: instId };
    renderAll(); highlightAsm();
    status(t('mw245.changed', { name: instById(instId).name, config: pick || t('mw245.pick.as_saved') }));
    await asmBuilt();
    const broke = ST.asm?.joints.filter((j) => (j.a.inst === instId || j.b.inst === instId) && ST.asmPlace.problems.some((x) => x.joint === j.id)) || [];
    if (broke.length) status(t('mw245.broke', { joints: broke.map((j) => j.name).join(', ') }), true);
  }
  const canChange = (instId) => { const i = ST.asm && instById(instId); const e = i && ST.asm.parts[i.part]; return !!e && !i.mir && !i.hs && !e.part.mirrored && (CFG.canPick(e.part) || (!!e.cfg && !!e.part.configs?.rows.length)); };
  ST.configMenu = (instId) => (canChange(instId) ? [t('mw245.menu'), 'bi-table', () => changeConfig(instId)] : null);

  // 0.14 MW.551: Not pickable on a placed part: drawn as before, but clicks and hovering go through it (a copy of a pattern, mirror or hole set answers like its source)
  const setNoPick = (instId, on) => {
    const src = NP.sourceOf(ST.asm, instId);
    if (!src || NP.isInstNoPick(ST.asm, instId) === on) return;
    commitAsm(t(on ? 'nopick.undo.set' : 'nopick.undo.clear'), () => NP.setInstNoPick(ST.asm, [instId], on));
    status(t(on ? 'nopick.asm.status_on' : 'nopick.asm.status_off', { name: src.name }));
  };
  // 0.14 MW.575: Unload / Load (tree rows and the view's right-click menu). ids = the copies a row stands for.
  const unloadIds = (ids, on) => {
    const n = ids.filter((id) => !!instById(id)?.unloaded !== on).length;
    if (!n) return;
    commitAsm(t(on ? 'mw575.undo.unload' : 'mw575.undo.load'), () => (on ? UL.unload(ST.asm, ids, ST.asmPlace?.world) : UL.load(ST.asm, ids)));
    status(t(on ? 'mw575.status.unloaded' : 'mw575.status.loaded', { n }));
  };
  ST.unloadMenus = (ids) => {
    if (!ST.asm || !ids?.length) return [];
    const some = ids.some((id) => !instById(id)?.unloaded), any = ids.some((id) => instById(id)?.unloaded);
    return [
      some ? [t('mw575.menu.unload'), 'bi-box', () => unloadIds(ids, true)] : null,
      any ? [t('mw575.menu.load'), 'bi-box-seam', () => unloadIds(ids, false)] : null,
      [t('mw575.menu.all_but'), 'bi-boxes', () => unloadIds(ST.asm.instances.map((i) => i.id).filter((id) => !ids.includes(id)), true)],
      UL.unloadedCount(ST.asm) ? [t('mw575.menu.load_all'), 'bi-box-seam-fill', () => unloadIds(ST.asm.instances.map((i) => i.id), false)] : null,
    ].filter(Boolean);
  };
  /** Load on demand: a part the person starts to join, edit or measure is loaded first, with a notice. */
  const loadForUse = (ids) => {
    const un = ids.filter((id) => instById(id)?.unloaded);
    if (!un.length) return '';
    UL.load(ST.asm, un); ST.asmDirty = true; rebuildAsm();
    const note = t('mw575.status.load_first', { name: instById(un[0]).name });
    status(note);
    return note;
  };
  /** Load every unloaded copy and wait for the build (an export asked for it). */
  ST.loadAllForExport = async () => { if (!UL.loadAll(ST.asm)) return; ST.asmDirty = true; rebuildAsm(); await asmBuilt(); };
  ST.unloadedHit = (h, e) => {
    if (!e || (h && h.kind === 'face' && h.inst)) return false;
    const id = unloadedBoxAt(e.clientX, e.clientY);
    if (!id) return false;
    loadForUse([id]);
    return true;
  };
  /** Right-click on a box in the view: Load, Unload all but this, Load all. */
  const wireBoxMenu = () => {
    const cv = ST.view?.canvas;
    if (!cv || cv._unloadMenu) return;
    cv._unloadMenu = true;
    cv.addEventListener('contextmenu', async (e) => {
      const id = ST.mode === 'assembly' ? unloadedBoxAt(e.clientX, e.clientY) : null;
      if (!id) return;
      e.preventDefault(); e.stopPropagation();
      ST.asmSel = { kind: 'inst', id }; renderAll(); highlightAsm();
      const { openMenu } = await import('/assets/js/app-workspace-popout.js');
      const a = document.createElement('div'); a.style.cssText = 'position:fixed;width:1px;height:1px;left:' + e.clientX + 'px;top:' + e.clientY + 'px'; a.dataset.unloadAnchor = '';
      document.body.append(a);
      const m = openMenu(a, instById(id).name, ST.unloadMenus([id]));
      const prev = m.onClose; m.onClose = () => { a.remove(); prev?.(); };
    }, true);
  };
  // MW.1388: one more copy of a part on the print plate, without placing it in the model
  ST.printCopyMenu = (pid) => (ST.asm?.parts[pid] ? [t('mw1388.menu'), 'bi-printer', () => {
    const name = ST.asm.parts[pid].name, have = PL.extraOf(ST.asm, pid);
    if (have >= PL.EXTRA_MAX) { status(t('mw1388.full', { name, n: PL.EXTRA_MAX })); return; }
    commitAsm(t('mw1388.undo'), () => PL.setExtra(ST.asm, [pid], pid, have + 1));
    const e = PL.printParts(ST.asm, { buildPart: () => null, extras: true }).find((x) => x.pids.includes(pid));
    status(t(ST.asm.print.parts[e.key]?.skip ? 'mw1388.added_off' : ST.asm.print.copies === 'one' ? 'mw1388.added_one' : 'mw1388.added', { name, n: e.count }));
  }] : null);
  ST.noPickMenu = (instId) => (instById(instId) ? [t(NP.isInstNoPick(ST.asm, instId) ? 'nopick.menu.clear' : 'nopick.menu.set'), 'bi-cursor', () => setNoPick(instId, !NP.isInstNoPick(ST.asm, instId))] : null);

  /** The part an assembly was started from, by the assembly's history: the only part the file and the Documents mark in front belong to when that assembly is closed. */
  const startedFrom = new WeakMap();
  async function enterAssembly() {
    if ((!ST.M && !ST.useExact) || notInDesign()) return;
    if (ST.mode === 'sketch') exitSketch();
    if (ST.mode === 'pick') endPick();
    if (ST.mode === 'drawing') return;
    if (!ST.asm) {
      if (!ST.regen?.mesh) { status(t('app.asm.build_first')); return; }
      let config = null;
      if (CFG.canPick(ST.part)) {   // 0.14 MW.245
        config = await pickConfig(ST.part, t('mw245.place.title', { name: ST.part.name }), t('mw245.place.ok'));
        if (config === null || ST.asm || ST.mode === 'drawing') return;
      }
      const made = bornNow(A.newAssembly((ST.part.name || 'Part') + ' assembly'));   // i18n-ignore: a default name saved in the file (data)
      if (ST.part.sizeUnits) made.sizeUnits = { ...ST.part.sizeUnits };   // 0.15 MW.745: a new assembly starts in its first part's unit
      if (ST.part.ownUnit) made.ownUnit = { ...ST.part.ownUnit };
      if (ST.part.designKind === 'both') made.designKind = 'both';   // 0.15 MW.392
      ST.scanPlace?.leave();   // MW.1648: an unfinished Place a scan is not in the copy
      try { if (config === null) A.insertPart(made, ST.part); else CFG.insertConfigured(made, { name: ST.part.name, part: ST.part }, config); }
      catch (e) { status(e.message, true); return; }
      ST.asm = made; ST.asmDoc = (ST.asmDoc || 0) + 1;
      asmHist.clear(); ST.asmDirty = true; startedFrom.set(asmHist.h, ST.part);
      status(t('app.asm.started', { name: ST.part.name }));
    } else status(t('app.asm.back_in', { name: ST.asm.name }));
    ST.mode = 'assembly';
    ST.sel = null; ST.pick = null; ST.asmSel = null; ST.jointPick = null; ST.groupPick = null; ST.setPick = null; ST.clashes = null;
    ST.view.setPlanesVisible(false);
    rebuildAsm(); renderAll(); ST.view.view('iso');
  }

  /** 0.15 MW.392: New > Assembly: an assembly with nothing in it yet; the new part behind it stays and Close assembly returns to it. */
  function startAssembly(kind) {
    if ((!ST.M && !ST.useExact) || ST.asm || notInDesign()) return false;
    const made = bornNow(A.newAssembly());
    if (ST.part.sizeUnits) made.sizeUnits = { ...ST.part.sizeUnits };
    if (ST.part.ownUnit) made.ownUnit = { ...ST.part.ownUnit };
    if (kind === 'both') made.designKind = 'both';
    ST.asm = made; ST.asmDoc = (ST.asmDoc || 0) + 1; ST.asmBuilds = new Map(); asmHist.clear(); ST.asmDirty = false; startedFrom.set(asmHist.h, ST.part);
    ST.mode = 'assembly';
    ST.sel = null; ST.pick = null; ST.asmSel = null; ST.jointPick = null; ST.groupPick = null; ST.setPick = null; ST.clashes = null;
    ST.view.setPlanesVisible(false);
    rebuildAsm(); renderAll(); ST.view.view('iso');
    return true;
  }

  /** MW.1644: with the Exact Solids add-on on, a part of an assembly is built on it, as a part of its own is (not one that names the mesh kernel). */
  const onAddon = (p) => !ST.useExact && !ST.krnBroken && p?.kernel !== 'mesh' && !!krnAddon();

  /** One part built by whichever kernel is in use (a promise either way). */
  function buildPart(p) {   // an assembly rebuilds many parts in turn: no checkpoints (kernel.js, 0.7 D7.51) to throw away each time
    // 0.15 MW.881: each build keeps the key of what it was made from. The mesh kernel solves the part's sketches in place as it builds (at once,
    // nothing runs in between), so the part as it is after counts too; the exact kernel works on a copy.
    const before = geoKey(p);
    if (ST.useExact) return exact.call('regen', { part: p }).then((r) => markBuild(r, [before], true));
    const onMesh = () => { const r = regenerate(p, ST.M, { checkpoints: false }); return markBuild(r, [before, geoKey(p)], false); };
    if (onAddon(p)) return krnKernel().call('regen', { part: p }).then((r) => {
      const X = krnAddon(), said = X ? krnWords(r, X, p) : '';   // the words a part of its own says when it cannot be built exactly
      if (said) setTimeout(() => status(p.name + ': ' + said, true), 0);
      return markBuild(r, [before], true);
    }, (err) => {
      console.warn('Exact Solids: the kernel worker failed; the mesh kernel builds the assembly', err);   // i18n-ignore: a developer's console line
      ST.krnBroken = true; krnDrop();
      const X = krnAddon();
      if (X) status(X.t('status.worker_failed', { error: err && err.message ? err.message : String(err) }), true);
      return onMesh();
    });
    return Promise.resolve(onMesh());
  }

  const viewMesh = (b) => { noteBuild(b); return b.mesh; };   // MW.1545: the view asks which edges are smooth
  ST.asmSeq = 0; ST.asmFit = false;
  ST.asmTreeLimit = 300;
  const asmTreeStep = 700;   // 0.9 SU.749: rows listed in the assembly tree before 'Show more'
  async function rebuildAsm() {
    if ((!ST.M && !ST.useExact) || !ST.asm) return;
    const t0 = performance.now();
    const seq = ++ST.asmSeq;
    // 0.14 MW.232: opposite hands follow their source before building; a path or a hole set may add or remove parts once placed
    for (let round = 0; ; round++) {
      syncMirrors(ST.asm);
      for (const [pid, p] of Object.entries(ST.asm.parts)) {
        if (UL.skipsPart(ST.asm, pid)) { ST.asmBuilds.delete(pid); continue; }   // 0.14 MW.575: all copies unloaded: not built
        const have = ST.asmBuilds.get(pid);
        if (have && have.src !== p.part && sameSolid(have, p.part, ST.useExact || onAddon(p.part))) { have.src = p.part; UL.recordBox(ST.asm, pid, have); continue; }   // 0.15 MW.881: looks or names only (an edit, an update, an undo): the solid stays
        if (!have || have.src !== p.part) {
          const src = p.part;
          const tb = performance.now();   // 0.13 MW.119: the time of this part's build, kept for the slowness report
          const r = await buildPart(src);
          if (seq !== ST.asmSeq || !ST.asm) return;
          r.src = src; r.ms = performance.now() - tb; ST.asmBuilds.set(pid, r); UL.recordBox(ST.asm, pid, r);
        }
      }
      for (const pid of [...ST.asmBuilds.keys()]) if (!ST.asm.parts[pid]) ST.asmBuilds.delete(pid);
      const tp = performance.now();
      ST.asmPlace = A.placeAll(ST.asm, ST.asmBuilds, { prev: ST.asmPlace }); ST.asmPlaceMs = performance.now() - tp;   // only what moved is placed again (0.9 SU.749); 0.13 MW.119: and how long it took
      if (round >= 3 || !(syncPathPatterns(ST.asm, ST.asmBuilds, ST.asmPlace.world) | syncHoleSets(ST.asm, ST.asmBuilds, ST.asmPlace.world, ST.asm.mounts?.length ? ST.cuts.runWith(ST.asm, ST.asmBuilds, ST.asmPlace.world)?.builds : null))) break;   // MW.1082: a mount's screws are planned through the cut member
    }
    ST.asmCut = ST.cuts.run();   // MW.782: the copies an assembly cut changes, worked out again from the parts where they stand
    ST.asmBuilds.cutRemoved = ST.asmCut?.removed;   // the parts list weighs them as cut (bom.js)
    wireBoxMenu();
    ST.view.setSketchLines(unloadedBoxLines());   // 0.14 MW.575: unloaded parts as quiet boxes
    showInstances();
    if (ST.asmFit) { ST.asmFit = false; if (ST.homeView) ST.homeView.show(); else ST.view.view('iso'); }
    const bad = ST.asmPlace.problems.filter((x) => !x.free).length;
    ui.build.textContent = bad ? t('app.asm.joint_problems', { n: bad }) : t('app.asm.placed', { ms: Math.round(performance.now() - t0) });
    ui.build.className = 'pc-chip ' + (bad ? 'is-error' : 'is-ok');
    if (ST.mode === 'assembly' && ST.asmBatch !== ST.asm) { renderAsmTree(); renderAsmFacts(); if (!ST.asmFormDrag) keepFocus(() => renderProps()); }   // MW.1504: a form slider stays under the pointer
    ST.asmSlow?.refresh(true);   // 0.13 MW.119: an open report shows the new times
    ST.asmSimplify?.refresh();   // 0.14 MW.154: a simplified copy worked out before a change is dropped
    ST.asmFasteners?.refresh(true);   // 0.14 MW.142: the found list follows the assembly (Accept, a hand mark, Undo)
    ST.asmStacks?.refresh();   // 0.15 MW.747: the hole stacks are read again
    ST.placer?.refresh();   // 0.14 MW.281
    ST.pose?.refresh();   // 0.14 MW.455
    ST.codeView?.sync();   // 0.16 MW.1425: the Code view shows the parts where they now stand
    ctx.asmDrawingSync?.();   // ORS4.14: after an edit or an undo the open assembly drawing is drawn again
    for (const w of asmWaiters.splice(0)) w();
  }
  /** 0.14 MW.575: the dashed box of each unloaded copy (from the box its part had at its last build; none yet: nothing drawn). */
  function unloadedBoxLines() {
    const out = [], world = ST.asmPlace?.world;
    for (const i of ST.asm.instances) {
      if (!i.unloaded || i.hidden) continue;
      const b = UL.boxOf(ST.asm, i.id, world);
      if (!b) continue;
      const [x0, y0, z0] = b.min, [x1, y1, z1] = b.max;
      const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
      for (const path of [[0, 1, 2, 3, 0], [4, 5, 6, 7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) out.push({ pts: path.map((k) => c[k]), color: 0x8a8f98, dashed: true, nopick: true });
    }
    drawBoxNames();
    return out;
  }
  /** 0.14 MW.575: the name of each unloaded copy on its box (a flat label that always faces the viewer). */
  function drawBoxNames() {
    const g = new THREE.Group(), world = ST.asmPlace?.world, sz = ST.view.size || 100;
    for (const i of ST.asm.instances) {
      if (!i.unloaded || i.hidden) continue;
      const b = UL.boxOf(ST.asm, i.id, world);
      if (!b) continue;
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 48;
      const c2 = cv.getContext('2d'); c2.font = '600 26px sans-serif'; c2.textAlign = 'center'; c2.textBaseline = 'middle';
      c2.fillStyle = '#8a8f98'; c2.fillText(i.name.length > 18 ? i.name.slice(0, 17) + '…' : i.name, 128, 24);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true }));
      sp.scale.set(sz * 0.22, sz * 0.22 * 48 / 256, 1); sp.renderOrder = 17;
      sp.position.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, b.max[2]);
      sp.userData.unloadName = i.id;
      g.add(sp);
    }
    ST.view.setOverlay('unloadnames', g.children.length ? g : null);
  }
  /** The unloaded copy whose box is under the pointer (the smallest on screen when several overlap), or null. */
  function unloadedBoxAt(clientX, clientY) {
    if (!ST.asm || ST.mode !== 'assembly') return null;
    const cv = ST.view.canvas, r = cv.getBoundingClientRect(), world = ST.asmPlace?.world, v = new THREE.Vector3();
    let best = null, area = Infinity;
    for (const i of ST.asm.instances) {
      if (!i.unloaded || i.hidden) continue;
      const b = UL.boxOf(ST.asm, i.id, world);
      if (!b) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, behind = false;
      for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) {
        v.set(x, y, z).project(ST.view.camera);
        if (ST.view.camera.isPerspectiveCamera && v.z > 1) behind = true;   // (an orthographic view has no behind)
        const sx = (v.x + 1) / 2 * r.width + r.left, sy = (1 - v.y) / 2 * r.height + r.top;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      if (behind || clientX < x0 || clientX > x1 || clientY < y0 || clientY > y1) continue;
      if ((x1 - x0) * (y1 - y0) < area) { area = (x1 - x0) * (y1 - y0); best = i.id; }
    }
    return best;
  }
  const asmWaiters = [];
  const asmBuilt = () => new Promise((res) => { if (ST.asm && ST.asmPlace && Object.keys(ST.asm.parts).every((pid) => UL.skipsPart(ST.asm, pid) || ST.asmBuilds.get(pid)?.src === ST.asm.parts[pid].part)) res(); else asmWaiters.push(res); });

  /** 0.15 MW.881: the colors the part gives single faces, one per triangle of the copy's build, or null (a copy an assembly cut changed: its
   *  triangles are not the part's, so it shows none). Worked out once for a build and a list of colors. */
  const paints = new WeakMap();
  const partTint = (i) => { if (!ST.colorByPart) return null; if (ST.tints?.asm !== ST.asm || !ST.tints.map.has(i.part)) ST.tints = { asm: ST.asm, map: partColors(ST.asm) }; return ST.tints.map.get(i.part); };
  function facePaint(i) {
    const { faceColors: list, featureColors: steps } = ST.asm.parts[i.part].part, build = ST.cuts.buildOf(i, ST.asmBuilds.get(i.part));
    const file = !!build.mesh?.triStyle && !!build.mesh.styles?.some((x) => x?.colour);   // MW.1484: a STEP file's colors on the part's faces
    if ((!list?.length && !steps && !file) || build.cut) return null;
    const key = JSON.stringify([list || [], steps || {}, file && !!i.color]);
    let got = paints.get(build);
    if (got?.key !== key) {
      const base = ST.asm.parts[i.part].part.features?.find((f) => f.type === 'import' && f.solids?.[0]?.colour)?.solids[0].colour.toLowerCase();
      const given = triangleColors(list, build.faces, build.mesh, steps), had = file ? importedColors(build.mesh, base, !!i.color) : null;
      const colors = given && had ? had.map((c, t) => given[t] || c) : given || had;
      paints.set(build, (got = { key, colors }));
    }
    return got.colors ? got : null;
  }

  function showInstances() {
    const shown = ST.asmTools ? ST.asmTools.displayWorld(ST.asmPlace.world) : ST.asmPlace.world;   // an exploded view moves what is drawn only
    const gone = outSet(ST.asm);   // 0.14 MW.493
    const lift = ST.placer?.lifted();   // 0.15: a part being dragged onto a face is shown by its see-through copy only
    const walk = ST.asmTools?.assemble?.active() ? ST.asmTools.assemble : null;   // MW.1588: the walk-through says what is drawn
    ST.view.setInstances(ST.asm.instances.filter((i) => (walk ? !walk.hides(i.id) : !i.hidden) && !gone.has(i.id) && i.id !== lift?.id && !ST.clashView?.hides(i.id) && ST.asmBuilds.get(i.part)?.mesh).map((i) => ({ id: i.id, data: viewMesh(ST.cuts.buildOf(i, ST.asmBuilds.get(i.part))), matrix: shown.get(i.id), color: walk ? walk.tint(i.id) : partTint(i) || i.color, paint: walk || ST.colorByPart ? null : facePaint(i) })));   // ORS4.46: hidden copies and own colors
    ST.view.setInstNoPick(lift ? new Set([...NP.noPickInstances(ST.asm), ...lift.with]) : NP.noPickInstances(ST.asm));   // 0.14 MW.551: drawn, but the pointer goes through them
    highlightAsm();
    ST.asmTools?.afterShow(); ST.measure?.refresh(); ST.section?.refresh(); ST.draft?.refresh(); ST.stackup?.refresh(); ST.motion?.refresh(); ST.asmSlow?.refresh(); ST.socketReach?.refresh(); ST.asmSimplify?.refresh(); ST.asmClear?.refresh();
    ST.asmEnvelope?.refresh();   // 0.15 MW.632: the envelope body is drawn again over the parts
    ST.clashView?.sync();   // MW.1266
    if (ST.ws !== WS.DESIGN) ctx.wsCall('rebuilt', ctx.host);   // a workspace that owns the screen in an assembly hides them again (illustrate)
    ST.addonAsmShown?.();   // MW.433: add-ons that follow the parts
    ST.jointMark?.sync();   // MW.1483
  }

  function highlightAsm() {
    ST.traces?.draw();   // 0.14 MW.262
    conMarks.sync();   // 0.14 MW.370
    const inst = ST.asmSel?.kind === 'inst' ? ST.asmSel.id : null;
    const it = inst && ST.view.instances.find((o) => o.id === inst);
    if (it) ST.view.setHighlight({ tris: [...Array(it.data.indices.length / 3).keys()], data: it.data, matrix: it.matrix });
    else if (ST.jointPick?.a?.hit) { const h = ST.jointPick.a.hit; const o = ST.view.instances.find((x) => x.id === h.inst); ST.view.setHighlight({ tris: h.tris, data: h.data, matrix: o ? o.matrix : h.matrix }); }
    else ST.view.setHighlight(null);
  }

  /** 0.14 MW.556: "=gap" in a joint's Offset or Angle. → the note under the box. */
  function jointFormula(j, key, input, label) {
    return formulaBox({ el, asm: ST.asm, input, target: j, key, kind: A.VALUE_UNIT[key] === 'deg' ? 'angle' : 'length', status,
      commit: (value, expr) => commitAsm(label, () => { const x = jointById(j.id); x.expr = { ...x.expr, [key]: expr }; }) });
  }

  function commitAsm(label, fn) {
    asmHist.push(ST.asm, label);
    const had = ST.asm.numbering?.auto ? new Set(Object.keys(ST.asm.parts)) : null;   // 0.14 MW.170
    const r = fn();
    if (had) numberNewParts(ST.asm, had);   // a part added by this edit takes the next number, in the same undo step
    applyFormulas(ST.asm);   // 0.14 MW.556: values typed as formulas stay at their result
    CP.applyCouplings(ST.asm);   // ORS4.4
    syncMirrors(ST.asm);   // 0.14 MW.232
    ST.asmDirty = true; ST.clashes = null;
    rebuildAsm(); if (ST.asmBatch !== ST.asm) renderAll();   // MW.1019: several files going in: the panels are drawn once at the end
    return r;
  }

  /** 0.17 ORS4.31: only these copies shown (null = every copy). One undo step. */
  function showOnly(ids) {
    commitAsm(t(ids ? 'asm.inplace.undo_isolate' : 'asm.inplace.show_all'), () => { for (const x of ST.asm.instances) { if (!ids || ids.has(x.id)) delete x.hidden; else x.hidden = true; } });
  }
  /** 0.17 ORS4.31: in the assembly's own panel: color by part, show all, find parts that are the same. */
  function inPlaceNodes() {
    const out = [check(t('asm.inplace.by_part'), !!ST.colorByPart, (v) => { ST.colorByPart = v; showInstances(); renderAsmProps(); })];
    const find = () => { ST.samePart = { asm: ST.asm, groups: identicalParts(ST.asm, ST.asmBuilds) }; renderAsmProps(); };
    out.push(el('div', { className: 'pc-block pc-actions' },
      btn(t('asm.inplace.show_all'), () => showOnly(null), 'pc-btn btn-line btn-xs-cc', { dataset: { showAll: '1' }, disabled: !ST.asm.instances.some((x) => x.hidden) }),
      btn(t('asm.inplace.same_find'), find, 'pc-btn btn-line btn-xs-cc', { dataset: { samePartsFind: '1' } }),
      btn(t('asm.newpart.button'), newPartHere, 'pc-btn btn-line btn-xs-cc', { dataset: { newPartHere: '1' } })));
    if (ST.samePart?.asm === ST.asm) {
      const groups = ST.samePart.groups.map((g) => ({ ...g, ids: g.ids.filter((id) => ST.asm.parts[id]) })).filter((g) => g.ids.length > 1);
      if (!groups.length) out.push(el('p', { className: 'pc-note', dataset: { sameParts: '0' } }, t('asm.inplace.same_none')));
      else out.push(el('ul', { className: 'pc-list', dataset: { sameParts: String(groups.length) } }, ...groups.map((g) => el('li', {},
        el('span', { className: 'grow' }, t(g.same === 'history' ? 'asm.inplace.same_history' : 'asm.inplace.same_shape', { list: g.ids.map((id) => ST.asm.parts[id].name).join(', ') })),
        btn(t('tree.search.isolate'), () => showOnly(new Set(ST.asm.instances.filter((x) => g.ids.includes(x.part)).map((x) => x.id))), 'pc-linkbtn')))));
    }
    return out;
  }

  /** 0.15 MW.720: every part of the open assembly (sub-assemblies' too, as Isolate has it) swaps shown and hidden, one undo step. */
  function invertHidden() {
    const all = ST.asm.instances;
    if (!all.length || (all.length === 1 && !all[0].hidden)) { status(t('asm.invert.nothing')); return; }
    const n = commitAsm(t('bodies.undo.invert'), () => A.invertHidden(ST.asm));
    status(t('asm.invert.done', n));
  }

  const instById = (id) => ST.asm.instances.find((i) => i.id === id);
  const jointById = (id) => ST.asm.joints.find((j) => j.id === id);

  /** A flat face picked on an instance → its mate plane in the part (stable when the face was made by a sketch edge). */
  function mateFromHit(h) {
    const inst = instById(h.inst), build = ST.asmBuilds.get(inst.part);   // the part's own build: an assembly cut's walls have no face in it
    if ((build?.exact || build?.named) && h.face !== undefined) {
      const f = build.faces[h.face];
      if (!f || f.type !== 'plane') return null;
      return { inst: h.inst, plane: f.name ? refForName(f.name) : { kind: 'fixed', o: f.o.map((v) => +v.toFixed(9)), n: f.n.map((v) => +v.toFixed(12)) } };
    }
    const grp = ST.view.instances.find((o) => o.id === h.inst).groups;
    const g = grp.groups[h.group];
    const I = h.data.indices;
    const key = (a, b) => (a < b ? a + ',' + b : b + ',' + a);
    const inG = new Set(g.tris);
    const edgeTri = new Map();
    for (let t = 0; t < I.length / 3; t++) for (let k = 0; k < 3; k++) { const kk = key(I[t * 3 + k], I[t * 3 + (k + 1) % 3]); if (!edgeTri.has(kk)) edgeTri.set(kk, []); edgeTri.get(kk).push(t); }
    let flat = true;
    for (const t of g.tris) for (let k = 0; k < 3 && flat; k++) for (const o of edgeTri.get(key(I[t * 3 + k], I[t * 3 + (k + 1) % 3])) || []) {
      if (!inG.has(o) && V.dot(grp.groups[grp.faceOf[o]].n, g.n) > Math.cos(20 * Math.PI / 180)) flat = false;
    }
    if (!flat) return null;
    const plane = h.feature ? faceRefAt(build, h.feature, g.n, h.point) : { kind: 'fixed', o: h.point, n: g.n };
    return { inst: h.inst, plane };
  }

  function asmPick(h, e) {
    if (markUi.pick(h, e)) return;   // MW.1483: From… under an offset
    if (ST.cuts.pick(h)) return;   // MW.782: the face and centre of an assembly cut
    if (placer.pick(h)) return;   // 0.14 MW.281: Place
    if (fasten.pick(h)) return;   // ORS4.16
    if (mirrors.pick(h)) return;   // 0.14 MW.232: the face that gives a mirror's plane
    if (replace.pick(h)) return;   // 0.14 MW.181: a new place for a joint
    if (center.pick(h)) return;   // 0.14 MW.395: the faces of a Center joint
    if (tangent.pick(h)) return;   // MW.82
    if (frames.pick(h)) return;   // MW.781
    if (!ST.jointPick && ST.socketReach?.pick(h)) return;   // 0.14 MW.121
    if (ST.jointPick) {
      const mark = e ? conMarks.under(e.clientX, e.clientY) : null;   // 0.14 MW.370: a click on a connector's mark takes the connector
      if (!mark && (!h || h.kind !== 'face' || !h.inst)) { status(t('app.joint.pick_flat'), true); return; }
      const flush = ST.pickKind === 'flush' || ST.pickKind === 'level';   // MW.1592: Flush takes the flat faces themselves
      if (flush && mark) { status(flushWords('mw1592.flat'), true); return; }
      const end = mark ? AC.connectorEnd(ST.asm, mark.inst, mark.id, ST.asmBuilds.get(instById(mark.inst).part))
        : (!flush && e && conMarks.originAt(h, e.clientX, e.clientY)?.end) || mateFromHit(h);   // MW.1274: a corner, an edge middle or a circle's center
      if (!end) { status(t('app.joint.face_curved'), true); return; }
      if (!ST.jointPick.a) {
        ST.jointPick.a = { ...end, ...(mark ? {} : { hit: h }) };
        highlightAsm(); renderAsmProps();
        const kind = AC.suggestedKind(ST.asm, end);
        status(t('app.joint.pick_second', { name: instById(end.inst).name }) + (kind ? ' ' + t('connectors.joint.suggested', { kind: t('asm.joint.type.' + kind) }) : ''), true);
        return;
      }
      if (end.inst === ST.jointPick.a.inst) { status(t('app.joint.different_part'), true); return; }
      const { hit: _hit, ...a } = ST.jointPick.a, b = end;
      const revolveFace = (e) => { const pr = ST.asm.parts[instById(e.inst).part].part; return e.plane.kind === 'face' && pr.features.find((f) => f.id === e.plane.feature)?.type === 'revolve'; };
      const type = flush ? 'planar' : AC.suggestedKind(ST.asm, a, b) || (revolveFace(a) && revolveFace(b) ? 'revolute' : 'rigid');   // MW.370: a connector's suggestion, the first end's first
      if (flush && !(flatFaceEnd(a) && flatFaceEnd(b))) { status(flushWords('mw1592.flat'), true); return; }
      const dragged = A.XY_TYPES.has(type) ? markUi.pendingXY() : {};   // MW.1483: the mark dragged before the second side was picked
      ST.jointPick = null;
      if (A.tangentOnLoop(ST.asm, [...ST.asm.joints, { id: 'new', type, a, b }])) { status(t('asm.tangent.err.loop'), true); renderAll(); return; }   // MW.82
      let values = {};
      const ends = flush ? [faceEnd(a), faceEnd(b)] : [a, b];
      if (flush) {   // MW.1592: turned and set down, not slid
        const level = ST.pickKind === 'level';
        let fit = null;
        try { fit = flushFit(ST.asm, ST.asmBuilds, ST.asmPlace.world, ends[0], ends[1], { level }); } catch (err) { status(err.message, true); renderAll(); highlightAsm(); return; }
        if (!fit) { status(t('asm.inplace.no_fit', { kind: t('asm.joint.type.planar') }), true); renderAll(); highlightAsm(); return; }
        const { mover: _mover, ...v } = fit;
        values = { ...v, level };
      } else if (ST.keepPlace && type !== 'tangent') {   // 0.17 ORS4.31: the joint takes the parts as they sit; nothing moves
        let fit = null;
        try { fit = fitJoint(ST.asm, ST.asmBuilds, ST.asmPlace.world, type, a, b); } catch { fit = null; }
        if (!fit) { status(t('asm.inplace.no_fit', { kind: t('asm.joint.type.' + type) }), true); renderAll(); highlightAsm(); return; }
        values = fit;
      }
      const j = commitAsm(t('app.undo.joint'), () => A.addJoint(ST.asm, type, ends[0], ends[1], { ...dragged, ...values }));
      ST.asmSel = { kind: 'joint', id: j.id };
      renderAll(); highlightAsm();
      const pr = ST.asmPlace.problems.find((x) => x.joint === j.id);
      status(pr ? pr.message : t('app.joint.joins', { joint: j.name, a: instById(a.inst).name, b: instById(b.inst).name }));
      return;
    }
    const boxId = !(h && h.kind === 'face' && h.inst) && e ? unloadedBoxAt(e.clientX, e.clientY) : null;   // 0.14 MW.575: an unloaded part's box is picked like the part
    ST.asmSel = boxId ? { kind: 'inst', id: boxId } : h && h.kind === 'face' && h.inst ? { kind: 'inst', id: h.inst } : null;
    // 0.16 MW.1117: the face a plain click picked (Place reads a hole's wall from it); the camera is kept for the side of the hole
    const cam = ST.view?.camera?.position, to = ST.view?.controls?.target;
    ST.asmHit = h && h.kind === 'face' && h.inst && h.worldPoint && cam && to ? { inst: h.inst, point: h.point, normal: h.normal, face: h.face, toward: V.add(h.worldPoint, [cam.x - to.x, cam.y - to.y, cam.z - to.z]) } : null;
    renderAll(); highlightAsm();
  }

  /** MW.1592: tick or untick Center the faces. Unticking reads the values back, so the part stays where it is. */
  /** MW.1766: the glued mark of a joint, with the glue and a note; a sub-assembly's own joint keeps what its file says. */
  function glueNodes(j) {
    const set = (change) => commitAsm(howWords('mw1766.ui.undo'), () => { setGlue(jointById(j.id), change); });
    const tick = check(howWords('mw1766.ui.glued'), j.glued === true, (v) => set({ glued: v }));
    tick.setAttribute?.('data-joint-glued', '');
    const box = tick.querySelector?.('input') || tick;
    box.disabled = !!j.sub;
    const out = [tick];
    if (j.glued !== true) return out;
    const text = (key, id, value, max, label) => {
      const n = el('input', { type: 'text', className: 'pc-input', id, value: value || '', maxLength: max, autocomplete: 'off', disabled: !!j.sub });
      n.dataset.jointGlue = key;
      n.addEventListener('change', () => set({ [key]: n.value }));
      return field(label, n);
    };
    out.push(el('div', { className: 'pc-props' }, ...text('glue', 'pc-joint-glue', j.glue, GLUE_MAX, howWords('mw1766.ui.glue')), ...text('glueNote', 'pc-joint-gluenote', j.glueNote, GLUE_NOTE_MAX, howWords('mw1766.ui.note'))), el('p', { className: 'pc-note' }, howWords('mw1766.ui.hint')));
    return out;
  }
  function centerFaces(id, on) {
    const j = jointById(id), inst = (e) => instById(e.inst);
    const buildOf = (e) => ST.asmBuilds.get(inst(e).part);
    let ends, values;
    try {
      if (on) {
        ends = [j.a, j.b].map((e) => ({ inst: e.inst, plane: e.plane, center: true }));
        ends.forEach((e, n) => {   // a face in several pieces: the piece nearest to the other part is remembered
          const build = buildOf(e), m = A.mateFrame({ ...e, center: false }, build, ST.asm.parts[inst(e).part].part), list = faceIslands(build, e, { o: [m[12], m[13], m[14]], n: [m[8], m[9], m[10]] });
          if (list.length < 2) return;
          const other = [j.b, j.a][n], w = ST.asmPlace.world, box = buildOf(other)?.stats?.bbox;
          const local = V.applyMat(A.rigidInverse(w.get(e.inst) || inst(e).place), V.applyMat(w.get(other.inst) || inst(other).place, box ? box.min.map((v, k) => (v + box.max[k]) / 2) : [0, 0, 0]));
          e.at = list.reduce((a, b) => (V.len(V.sub(b.c, local)) < V.len(V.sub(a.c, local)) ? b : a)).c.map((v) => +v.toFixed(6));
        });
        for (const e of ends) A.mateFrame(e, buildOf(e), ST.asm.parts[inst(e).part].part);
        values = { dx: 0, dy: 0 };
      } else {
        ends = [j.a, j.b].map((e) => ({ inst: e.inst, plane: e.plane }));
        const fit = fitJoint(ST.asm, ST.asmBuilds, ST.asmPlace.world, 'planar', ends[0], ends[1], { level: j.level });
        if (!fit) { status(t('asm.inplace.no_fit', { kind: t('asm.joint.type.planar') }), true); renderAll(); return; }
        values = { angle: fit.angle, dx: fit.dx, dy: fit.dy };
      }
    } catch (err) { status(err.message, true); renderAll(); return; }
    commitAsm(flushWords('mw1592.undo.center'), () => {
      const x = jointById(id);
      x.a = ends[0]; x.b = ends[1];
      for (const k of ['dx', 'dy']) dropFormula(x, k);
      Object.assign(x, values);
      CP.pruneCouplings(ST.asm);
    });
  }

  function asmStartJoint() {
    if (ST.mode !== 'assembly') return;
    if (ST.asm.instances.length < 2) { status(t('app.joint.need_two')); return; }
    const loadedNote = ST.asmSel?.kind === 'inst' ? loadForUse([ST.asmSel.id]) : '';   // 0.14 MW.575
    fasten.cancel();   // ORS4.16
    ST.placer?.stop(); ST.clashView?.drop();   // 0.14 MW.281
    ST.jointPick = { a: null }; ST.pickKind = '';   // MW.1592
    ST.asmSel = null;
    highlightAsm(); updateTools(); renderAsmProps();
    status((loadedNote ? loadedNote + ' ' : '') + t('app.joint.start'), true);
  }

  function placeBeside() {
    let maxX = -Infinity;
    for (const i of ST.asm.instances) {
      const b = ST.asmBuilds.get(i.part)?.stats;
      if (!b) continue;
      const W = ST.asmPlace.world.get(i.id);
      for (const x of [b.bbox.min[0], b.bbox.max[0]]) for (const y of [b.bbox.min[1], b.bbox.max[1]]) for (const z of [b.bbox.min[2], b.bbox.max[2]]) maxX = Math.max(maxX, V.applyMat(W, [x, y, z])[0]);
    }
    return maxX === -Infinity ? 0 : maxX;
  }

  async function asmInsertCopy() {
    if (ST.asmSel?.kind === 'sub' && SUB.subById(ST.asm, ST.asmSel.id)) { const g = SUB.topSub(ST.asm, ST.asmSel.id); links.copyOf(g.id); return; }   // ORS4.4
    const src = ST.asmSel?.kind === 'inst' ? instById(ST.asmSel.id) : ST.asm.instances[ST.asm.instances.length - 1];
    if (!src) return;
    const b = ST.asmBuilds.get(src.part)?.stats;
    const dx = placeBeside() + 20 - (b ? b.bbox.min[0] : 0);
    const entry = ST.asm.parts[src.part];
    let inst;
    if (CFG.canPick(entry.part) && !entry.part.mirrored) {   // 0.14 MW.245
      const config = await pickConfig(entry.part, t('mw245.place.title', { name: entry.name }), t('mw245.place.ok'), hasName(entry) ? entry.cfg?.name ?? null : null);
      if (config === null || !ST.asm || ST.asm.parts[src.part] !== entry) return;
      inst = entry.cfg && config === entry.cfg.name ? commitAsm(t('app.undo.insert_copy'), () => A.insertPart(ST.asm, null, { pid: src.part, place: V.translation([dx, 0, 0]) }))
        : placeConfigured(t('app.undo.insert_copy'), entry, config, V.translation([dx, 0, 0]));
      if (!inst) return;
    } else inst = commitAsm(t('app.undo.insert_copy'), () => A.insertPart(ST.asm, null, { pid: src.part, place: V.translation([dx, 0, 0]) }));
    ST.asmSel = { kind: 'inst', id: inst.id };
    renderAll(); highlightAsm();
    status(t('app.asm.inserted', { name: inst.name }));
    fasten.startPlace(inst.id);   // ORS4.16: a part that remembers how it mates asks where it goes
  }

  // MW.850: a part of its own, beside the others, with no joints; one undo step
  async function asmCopyAsNew(instId) {
    const asm = ST.asm;
    if (!instById(instId)) return;
    loadForUse([instId]);
    await asmBuilt();
    const src = ST.asm === asm && instById(instId);
    if (!src) return;
    const b = ST.asmBuilds.get(src.part)?.stats, W = ST.asmPlace.world.get(src.id) || src.place;
    let minX = b ? Infinity : W[12];
    if (b) for (const x of [b.bbox.min[0], b.bbox.max[0]]) for (const y of [b.bbox.min[1], b.bbox.max[1]]) for (const z of [b.bbox.min[2], b.bbox.max[2]]) minX = Math.min(minX, V.applyMat(W, [x, y, z])[0]);
    const place = [...W]; place[12] += placeBeside() + 20 - minX;
    let made;
    try { made = commitAsm(t('mw850.menu'), () => CFG.copyAsNewPart(ST.asm, src.id, { place })); }
    catch (e) { status(e.message, true); return; }
    if (!made) return;
    ST.asmSel = { kind: 'inst', id: made.inst.id };
    renderAll(); highlightAsm();
    status(t('mw850.made', { name: ST.asm.parts[made.inst.part].name, from: made.from }) + (made.file ? ' ' + t('mw850.unlinked', { file: made.file }) : ''), true);
  }
  const canCopyNew = (instId) => { const i = instById(instId); return !!i && !ST.asm.parts[i.part].part.mirrored; };
  ST.copyNewMenu = (instId) => (canCopyNew(instId) ? [t('mw850.menu'), 'bi-files', () => asmCopyAsNew(instId)] : null);

  ui.insertFile.addEventListener('change', () => {
    const files = [...ui.insertFile.files]; ui.insertFile.value = '';   // copied first: the reset empties the list
    if (!files.length || !ST.asm) return;
    if (ST.asmBatch) { status(t('app.asm.many.busy'), true); return; }
    if (files.length === 1) insertPartFile(files[0]); else insertPartFiles(files);
  });

  /** MW.1019: every copy of the open assembly built and placed (so placeBeside sees it). False: the assembly went away. */
  async function placed(owner) {
    const ready = () => owner.instances.every((i) => UL.skipsPart(owner, i.part) || (ST.asmBuilds.get(i.part)?.src === owner.parts[i.part].part && ST.asmPlace?.world.has(i.id)));
    for (let k = 0; ST.asm === owner && !ready(); k++) {
      if (k > 6000) return false;
      await new Promise((res) => setTimeout(res, 15));
    }
    return ST.asm === owner;
  }

  /** MW.1019: several files from one choice, one after another, each beside the one before; one undo step for all of them. */
  async function insertPartFiles(files) {
    const owner = ST.asm, { take, left } = IM.splitBatch(files), n = take.length, skipped = [];
    const gone = () => ST.asm !== owner || !!ST.editPartOf;   // closed, another file opened, or Edit part: nothing more goes in
    const before = asmHist.undoStack.at(-1);
    let parts = 0, subs = 0, last = null;
    ST.asmBatch = owner;
    try {
      if (!await placed(owner)) return;
      for (let k = 0; k < n; k++) {
        const f = take[k];
        status(t('app.asm.many.progress', { i: k + 1, n, name: IM.partName(f.name) }), true);
        await new Promise((res) => setTimeout(res, 0));   // the counter is painted, the page stays responsive
        if (gone()) return;
        let out;
        try { out = await insertPartFile(f, undefined, { i: k + 1, n, gone }); } catch (err) { out = { why: err?.message || String(err) }; }
        if (out?.why) { skipped.push({ file: f.name, why: out.why }); if (gone()) return; continue; }
        if (!out) return;
        if (out.sub) subs++; else parts++;
        last = ST.asmSel;
        if (gone() || !await placed(owner)) return;
      }
    } finally {
      ST.asmBatch = null;
      if (ST.asm === owner) {
        // the batch's steps become one, unless something else went into the history meanwhile (then they stay one per file)
        const made = parts + subs, st = asmHist.undoStack, from = before ? st.indexOf(before) : -1;
        if (made > 1 && st.length - 1 - from === made && (!before || from >= 0)) asmHist.squash(ST.asm, made, t('app.undo.insert_parts'));
        if (last && !ST.editPartOf) ST.asmSel = last;
        renderAll(); highlightAsm();
      }
    }
    status(IM.summary(t, { parts, subs, skipped, left }), true);
  }

  ST.insertPartFile = (f, into) => (ST.asmBatch ? status(t('app.asm.many.busy'), true) : insertPartFile(f, into));
  /** A part file put into the assembly; `into` (0.15 MW.765, the parts list tree) = the sub-assembly it lands in, null = the top,
   *  undefined = the plain Insert command (which also takes an assembly, as a sub-assembly). `batch` (MW.1019, one file of
   *  several) = { i, n, gone() }: no click-to-place, and the answer is {} or { sub: true } when it went in, { why } when it was
   *  skipped, undefined when the assembly went away. */
  async function insertPartFile(f, into, batch = null) {
    let p;
    const skip = (why) => (batch ? { why } : undefined);
    const text = await f.text();
    if (batch?.gone()) return;
    if (isAssemblyText(text) && into !== undefined) { status(t('mw765.part_only'), true); return; }
    if (isAssemblyText(text) && batch) {
      A.readAssembly(text);   // a file that cannot be read is skipped with the reader's message, no dialog of its own
      const had = ST.asm.subs?.length || 0, why = await links.insertText(text, f.name, () => !batch.gone());
      if (batch.gone()) return;
      return (ST.asm.subs?.length || 0) > had ? { sub: true } : skip(why || t('app.asm.many.canceled'));
    }
    if (isAssemblyText(text)) { await links.insertText(text, f.name); return; }   // ORS4.4: an assembly comes in as a sub-assembly
    try { p = P.readPart(text); } catch (err) { if (!batch) status(err.message); return skip(err.message); }
    let config = null;
    if (CFG.canPick(p)) {   // 0.14 MW.245
      config = await pickConfig(p, batch ? t('app.asm.many.config_title', { file: IM.cut(f.name, 60), i: batch.i, n: batch.n }) : t('mw245.place.title', { name: p.name }), t('mw245.place.ok'));
      if (!ST.asm || batch?.gone()) return;
      if (config === null) return skip(t('app.asm.many.canceled'));
    }
    const r = await buildPart(config ? CFG.configure(p, config).part : p);
    if (!ST.asm || batch?.gone()) return;
    if (!r.mesh) { if (!batch) status(t('app.asm.no_solid', { file: f.name })); return skip(t('app.asm.many.no_solid')); }
    const dx = placeBeside() + 20 - r.stats.bbox.min[0];
    // MW.765: from a line of the tree, a part already in the assembly is used again (its line's quantity goes up), and the move is the same undo step
    const content = (x) => { try { const c = JSON.parse(P.toJSON(x)); delete c.formatVersion; return JSON.stringify(c); } catch { return null; } };   // formatVersion: added by the reader, not part of the content
    const same = into !== undefined && config === null ? Object.keys(ST.asm.parts).find((k) => ST.asm.parts[k].name === p.name && content(ST.asm.parts[k].part) === content(p)) : undefined;
    const put = (i) => { if (into) movePart(ST.asm, ST.asmBuilds, i.id, into); return i; };
    const inst = config === null ? commitAsm(t('app.undo.insert_part'), () => put(A.insertPart(ST.asm, same ? null : p, { pid: same || null, place: V.translation([dx, 0, 0]) })))
      : placeConfigured(t('app.undo.insert_part'), { name: p.name, part: p }, config, V.translation([dx, 0, 0]), put);
    if (!inst) return skip(ui.status.textContent);   // placeConfigured said why
    ST.asmSel = { kind: 'inst', id: inst.id };
    if (batch) return {};
    renderAll(); highlightAsm();
    status(t('app.asm.inserted_from', { name: inst.name, file: f.name }));
    fasten.startPlace(inst.id);   // ORS4.16
  }

  async function asmDelete() {
    if (!ST.asmSel) { status(t('app.asm.select_to_remove')); return; }
    if (ST.asmSel.kind === 'sub') { await links.remove(ST.asmSel.id); return; }   // ORS4.4
    if (ST.asmSel.kind === 'pattern') { const p = ST.asm.patterns?.find((x) => x.id === ST.asmSel.id); if (!p) return; commitAsm(t('mw9.undo.delete'), () => PAT.deletePattern(ST.asm, p.id)); ST.asmSel = null; renderAll(); highlightAsm(); status(t('mw9.deleted', { name: p.name })); return; }   // 0.13 MW.9
    if (ST.asmSel.kind === 'trace') { ST.traces.remove(ST.asmSel.id); return; }   // 0.14 MW.262
    if (ST.asmSel.kind === 'rigid') { groupsUi.dissolveSelected(); return; }   // 0.14 MW.366: Delete on a group's line dissolves it (the parts stay)
    if (instById(ST.asmSel.id)?.pat) { status(t('mw9.err_remove_copy'), true); return; }
    if (instById(ST.asmSel.id)?.mir) { status(t('mw232.mirror.err_remove'), true); return; }   // 0.14 MW.232
    if (instById(ST.asmSel.id)?.hs) { status(t('mw232.holes.err_remove'), true); return; }
    if (ST.asmSel.kind === 'coupling') { const c = ST.asm.couplings.find((x) => x.id === ST.asmSel.id); commitAsm(t('asm.couple.undo.remove'), () => CP.removeCoupling(ST.asm, c.id)); ST.asmSel = null; renderAll(); highlightAsm(); status(t('app.asm.removed', { name: c.name })); return; }
    const own = ST.asmSel.kind === 'joint' ? jointById(ST.asmSel.id)?.sub : instById(ST.asmSel.id)?.sub;
    if (own) { status(t('asm.sub.part_of', { name: SUB.subById(ST.asm, own).name }), true); return; }
    if (ST.asmSel.kind === 'joint') { const j = jointById(ST.asmSel.id); commitAsm(t('app.undo.remove_joint'), () => { ST.asm.joints = ST.asm.joints.filter((x) => x.id !== j.id); CP.pruneCouplings(ST.asm); }); ST.asmSel = null; renderAll(); highlightAsm(); status(t('app.asm.removed', { name: j.name })); return; }
    const inst = instById(ST.asmSel.id);
    if (ST.asm.instances.length === 1) { status(t('app.asm.keep_one')); return; }
    const nj = ST.asm.joints.filter((j) => j.a.inst === inst.id || j.b.inst === inst.id).length;
    if (nj) {
      const ch = await ask({ title: t('app.asm.remove_title', { name: inst.name }), text: t('app.asm.remove_joints', { n: nj }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['remove', t('app.btn.remove'), 'pc-btn btn-plot btn-danger btn-xs-cc is-primary']] });
      if (ch !== 'remove') return;
    }
    commitAsm(t('app.undo.remove_part'), () => A.removeInstance(ST.asm, inst.id));
    ST.asmSel = null; renderAll(); highlightAsm();
    status(t('app.asm.removed', { name: inst.name }));
  }

  function asmCheck() {
    const t0 = performance.now();
    let kept = 0;   // MW.1266: the shared volumes of the shown overlaps are kept, to be drawn
    ST.clashes = A.interference(ST.asm, ST.asmBuilds, ST.asmPlace.world, ST.M, { touch: true, cut: ST.asmCut?.builds, keep: (c) => hasSlab(c) && kept < MAX_SLAB_ROWS && A.filterClashes(ST.asm, [c]).shown.length > 0 && ++kept > 0 });   // with kinds and touching faces (0.5 WL.33)
    const only = ST.clashSet && CSET.setById(ST.asm, ST.clashSet);   // 0.14 MW.448: only the parts of one contact set
    if (only) { const m = new Set(CSET.setMembers(ST.asm, only)); ST.clashes = ST.clashes.filter((c) => m.has(c.a) && m.has(c.b)); }
    ST.clashView?.fresh();   // MW.1266
    renderAll();
    const name = (id) => instById(id)?.name || id;
    const { shown, hidden } = A.filterClashes(ST.asm, ST.clashes);
    const more = hidden.length ? t('asm.clash.hidden_note', { n: hidden.length }) : '';
    status(shown.length ? t('app.asm.interference', { list: shown.map((c) => clashWords(c, name)).join('; ') }) + more : t('app.asm.no_interference', { n: ST.asm.instances.length, ms: Math.round(performance.now() - t0) }) + more, true);
  }
  /** One interference result in words: "Flange1 and Bolt1: thread depth mismatch, 12.3 mm³". */
  const clashWords = (c, name) => (c.kind === 'touch' ? t('asm.clash.row_touch', { a: name(c.a), b: name(c.b) }) : PU.say(t, 'asm.clash.row', { a: name(c.a), b: name(c.b), kind: t('asm.clash.kind.' + c.kind), vol: f3(c.volume) }, { vol: 'vol' }));
  /** MW.1266: rows that are shown only since a filter changed get their shared volume now (only their two parts are compared). */
  function fillClashMeshes(list) {
    if (!list.length) return;
    const found = A.interference(ST.asm, ST.asmBuilds, ST.asmPlace.world, ST.M, { cut: ST.asmCut?.builds, keep: hasSlab, pairs: new Set(list.map((c) => (c.a < c.b ? c.a + '|' + c.b : c.b + '|' + c.a))) });
    for (const c of list) { const got = found.find((x) => (x.a === c.a && x.b === c.b) || (x.a === c.b && x.b === c.a)); if (got?.mesh) c.mesh = got.mesh; }
  }
  /** A filter change: one undo step, saved with the assembly; the results stay (only what is shown changes). */
  function setClashFilter(label, fn) {
    asmHist.push(ST.asm, label);
    fn();
    ST.asmDirty = true;
    renderAll();
  }
  /** The shown Clash results as CSV: on the clipboard, or as a file (0.14 MW.174). */
  async function clashCsv(copy) {
    const name = (id) => instById(id)?.name || id;
    const list = clashPoints(ST.asm, ST.asmBuilds, ST.asmPlace.world, ST.M, A.filterClashes(ST.asm, ST.clashes || []).shown);
    const text = csvText(list.map((c) => ({ a: c.a, b: c.b, kind: c.kind, value: c.volume, at: c.at })), name);
    if (!copy) { download(text, t('asm.clear.csv.clash_file', { name: ST.asm.name || 'assembly' }), 'text/csv'); status(t('asm.clear.saved')); return; }
    try { await navigator.clipboard.writeText(text.slice(1)); status(t('asm.clear.copied')); } catch { status(t('asm.clear.copy_refused')); }
  }
  /** The interference results under the assembly's name: shown ones with "Hide this pair", the kinds to show, hidden counts. */
  function clashBlock() {
    const cv = ST.clashView;
    const name = (id) => instById(id)?.name || id;
    const { shown, hidden } = A.filterClashes(ST.asm, ST.clashes || []);
    const hide = new Set(ST.asm.clashFilter?.hide || []), pairs = ST.asm.clashFilter?.pairs || [];
    const out = [];
    if (shown.length) out.push(el('ul', { className: 'pc-list', dataset: { clashes: '' } }, ...cv.rows(shown).map((c) => el('li', { dataset: { clashKind: c.kind, clashPair: c.a + '|' + c.b } },
      cv.rowButton(c, clashWords(c, name), hasSlab(c)),
      btn(t('asm.clash.hide_pair'), () => setClashFilter(t('asm.clash.undo.hide_pair'), () => A.setPairHidden(ST.asm, c.a, c.b, true)), 'pc-linkbtn', { dataset: { clashHide: '' } })))));
    if (shown.length) out.push(...cv.controls());   // MW.1266
    const kinds = el('div', { className: 'pc-props', dataset: { clashKinds: '' } }, el('span', { className: 'span pc-props-sub' }, t('asm.clash.show')),
      ...A.CLASH_KINDS.map((k) => { const c = check(t('asm.clash.kind.' + k), !hide.has(k), (v) => setClashFilter(t('asm.clash.undo.kind'), () => A.setKindHidden(ST.asm, k, !v))); c.dataset.clashKindToggle = k; return c; }));
    out.push(kinds);
    if (hidden.length || pairs.length) out.push(el('p', { className: 'pc-note', dataset: { clashHidden: String(hidden.length) } }, hidden.length ? t('asm.clash.hidden', { n: hidden.length }) + ' ' : '',
      pairs.length ? btn(t('asm.clash.show_pairs', { n: pairs.length }), () => setClashFilter(t('asm.clash.undo.show_pairs'), () => { for (const [a, b] of [...pairs]) A.setPairHidden(ST.asm, a, b, false); }), 'pc-linkbtn', { dataset: { clashShowPairs: '' } }) : null));
    if (shown.length) out.push(el('div', { className: 'pc-actions' },
      btn(t('asm.clear.copy'), () => clashCsv(true), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { clashCopy: '' } }),
      btn(t('asm.clear.save'), () => clashCsv(false), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { clashCsv: '' } })));
    return el('div', { className: 'pc-block', dataset: { clashBlock: '' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('asm.clash.title')), ...out);
  }

  function asmEditPart() {
    if (ST.asmSel?.kind !== 'inst') { status(t('app.asm.select_to_edit')); return; }
    if (ST.asm.parts[instById(ST.asmSel.id)?.part]?.part.mirrored) { status(t('mw232.mirror.err_edit'), true); return; }   // 0.14 MW.232
    loadForUse([ST.asmSel.id]);   // 0.14 MW.575
    const inst = instById(ST.asmSel.id);
    ST.asmFrames?.clear();   // MW.781
    ST.asmTools.reset(); ST.measure.stop(); ST.stackup?.stop(); ST.motion?.stop(); ST.traces?.clear(); ST.asmClear?.stop(); ST.asmNear?.stop(); ST.placer?.stop(); ST.clashView?.drop();
    ST.editPartOf = { pid: inst.part, inst: inst.id, stash: { part: ST.part, dirty: ST.dirty, undo: hist.undoStack, redo: hist.redoStack }, before: JSON.stringify(ST.asm.parts[inst.part].part) };
    ST.part = JSON.parse(JSON.stringify(ST.asm.parts[inst.part].part));
    hist.undoStack = []; hist.redoStack = []; ST.dirty = false;
    ST.mode = 'model'; ST.sel = null; ST.pick = null;
    conMarks.sync();   // 0.14 MW.370: the assembly's marks go
    ST.view.setPlanesVisible(false);
    rebuild(); renderAll(); ST.view.view('iso');
    status(t('app.asm.editing_part', { part: ST.asm.parts[inst.part].name, asm: ST.asm.name }), true);
  }

  /** 0.17 ORS4.32: an empty part started inside the assembly: built as in Edit part, and put in on the way back (when it has a solid). */
  function newPartHere() {
    if (!ST.asm || ST.editPartOf) return;
    const taken = new Set(Object.values(ST.asm.parts).map((p) => p.name));
    let n = Object.keys(ST.asm.parts).length + 1;
    while (taken.has(t('asm.newpart.name', { n }))) n++;
    const part = bornNow(P.newPart(t('asm.newpart.name', { n })));
    ST.asmTools.reset(); ST.measure.stop(); ST.stackup?.stop(); ST.motion?.stop(); ST.traces?.clear(); ST.asmClear?.stop(); ST.asmNear?.stop(); ST.placer?.stop(); ST.clashView?.drop();
    ST.editPartOf = { pid: null, stash: { part: ST.part, dirty: ST.dirty, undo: hist.undoStack, redo: hist.redoStack }, before: null };
    ST.part = part;
    hist.undoStack = []; hist.redoStack = []; ST.dirty = false;
    ST.mode = 'model'; ST.sel = null; ST.pick = null;
    conMarks.sync();
    rebuild(); renderAll(); ST.view.view('iso');
    status(t('asm.newpart.started', { part: part.name, asm: ST.asm.name }), true);
  }

  /** 0.17 ORS4.32: one part of the assembly written out as a part file of its own; the assembly is not changed. */
  function savePartOwn(pid) {
    const p = ST.asm.parts[pid];
    if (!p) return;
    const file = (p.name || 'part').replace(/[\\/:*?"<>|]+/g, '-') + '.partcraft.json';
    download(P.toJSON({ ...p.part, name: p.name }), file, 'application/json');
    status(t('asm.newpart.saved', { file }));
  }

  /** MW.1450: a name no part of the assembly has, numbered on from the parts it holds. */
  function newPartName(taken) {
    let n = Object.keys(ST.asm.parts).length + 1;
    while (taken.has(t('asm.newpart.name', { n }))) n++;
    taken.add(t('asm.newpart.name', { n }));
    return t('asm.newpart.name', { n });
  }

  /** MW.1450: what the status line says about the extrudes set to New part. */
  function takenSaid(taken, from) {
    const out = [];
    if (taken.made.length) out.push(t('mw1450.made', { part: taken.made.map((m) => m.name).join(', '), from }));
    if (taken.made.some((m) => m.kept === 'body')) out.push(t('mw1450.fixed', { part: taken.made.filter((m) => m.kept === 'body').map((m) => m.name).join(', ') }));
    if (taken.refused.length) out.push(t('mw1450.refused', { list: taken.refused.map((r) => r.name).join(', '), from }));
    return out.join(' ');
  }

  /** `whenBuilt` (the Back button): a part with an extrude set to New part goes back when its build is done. */
  function backToAssembly(whenBuilt) {
    if (!ST.editPartOf) return;
    if (ST.mode === 'sketch') exitSketch();
    ST.scanPlace?.leave();   // MW.1648: nor in the part that goes back
    const busy = !!(ST.inflight || ST.again);
    if (whenBuilt === true && busy && ST.editPartOf.pid !== null && wantsTakeOut(ST.part)) { ST.built().then(() => backToAssembly(true)); return; }
    const { pid, stash, before } = ST.editPartOf;
    let looksOnly = false;   // 0.15 MW.881
    if (pid === null) {
      const made = ST.regen?.mesh ? JSON.parse(JSON.stringify(ST.part)) : null;
      ST.part = stash.part; ST.dirty = stash.dirty; hist.undoStack = stash.undo; hist.redoStack = stash.redo;
      ST.editPartOf = null; ST.regen = null; ST.mode = 'assembly';
      if (made) {
        const inst = commitAsm(t('asm.newpart.undo', { part: made.name }), () => A.insertPart(ST.asm, made));
        ST.asmSel = { kind: 'inst', id: inst.id };
      }
      rebuildAsm(); renderAll();
      status(made ? t('asm.newpart.added', { part: made.name }) : t('asm.newpart.empty'), !made);
      return;
    }
    let taken = null;   // MW.1450: every extrude set to New part leaves the part, as a part of its own
    if (wantsTakeOut(ST.part)) {
      const names = new Set(Object.values(ST.asm.parts).map((p) => p.name));
      taken = takeOut(ST.part, busy ? null : ST.regen, { name: () => newPartName(names) });
      ST.part = taken.rest;
    }
    if (taken?.made.length) {
      // the edited part and the new ones are one step, so one Undo takes back both
      const edited = JSON.parse(JSON.stringify(ST.part)), opened = ST.editPartOf.inst;
      const place = Array.from(ST.asmPlace?.world?.get(opened) || instById(opened).place), from = ST.asm.parts[pid].name;
      ST.part = stash.part; ST.dirty = stash.dirty; hist.undoStack = stash.undo; hist.redoStack = stash.redo;
      ST.editPartOf = null; ST.regen = null; ST.mode = 'assembly';
      const added = commitAsm(t('mw1450.undo', { part: taken.made.map((m) => m.name).join(', ') }), () => {
        ST.asm.parts[pid].part = edited;
        ST.asm.parts[pid].name = edited.name;
        ST.droppedConfig = CFG.followEdit(ST.asm, pid).dropped;
        return taken.made.map((m) => A.insertPart(ST.asm, m.part, { place: [...place] }).id);
      });
      ST.asmSel = { kind: 'inst', id: added.at(-1) };
      renderAll(); highlightAsm();
      status([takenSaid(taken, from), ST.droppedConfig ? t('mw245.dropped', { config: ST.droppedConfig }) : ''].join(' ').trim(), !!ST.droppedConfig || !!taken.refused.length);
      ST.droppedConfig = null;
      return;
    }
    if (JSON.stringify(ST.part) !== before) {
      const have = ST.asmBuilds.get(pid);
      looksOnly = have?.src === ST.asm.parts[pid].part && sameSolid(have, ST.part, ST.useExact || onAddon(ST.part));
      asmHist.push(ST.asm, t('app.undo.edit_part', { name: ST.asm.parts[pid].name }));
      ST.asm.parts[pid].part = JSON.parse(JSON.stringify(ST.part));
      ST.asm.parts[pid].name = ST.part.name;
      ST.droppedConfig = CFG.followEdit(ST.asm, pid).dropped;   // 0.14 MW.245: the same part's other configurations follow
      ST.asmDirty = true; ST.clashes = null;
    }
    ST.part = stash.part; ST.dirty = stash.dirty; hist.undoStack = stash.undo; hist.redoStack = stash.redo;
    ST.editPartOf = null;
    ST.regen = null;
    ST.mode = 'assembly';
    rebuildAsm(); renderAll();
    status(ST.droppedConfig ? t('mw245.dropped', { config: ST.droppedConfig }) : taken?.refused.length ? takenSaid(taken, ST.asm.parts[pid].name) : t(looksOnly ? 'mw881.back_in' : 'app.asm.back_in', { name: ST.asm.name }), !!ST.droppedConfig || looksOnly || !!taken?.refused.length);
    ST.droppedConfig = null;
  }

  async function closeAssembly() {
    if (ST.editPartOf) backToAssembly();
    if (!ST.asm) return true;
    if (ST.asmDirty) {
      const ch = await ask({ title: t('app.asm.unsaved_title'), text: t('app.asm.unsaved_text', { name: ST.asm.name }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['discard', t('app.asm.discard'), 'pc-btn btn-line btn-danger btn-xs-cc'], ['save', t('app.btn.save_first'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (ch === 'cancel') return false;
      if (ch === 'save') saveAssembly();
    }
    ST.asmFrames?.clear();   // MW.781
    ST.asmTools.reset(); ST.measure.stop(); ST.stackup?.stop(); ST.motion?.stop(); ST.traces?.clear(); ST.asmClear?.stop(); ST.asmNear?.stop(); ST.placer?.stop(); ST.clashView?.drop();
    if (ST.dfile) { ST.drawfile.leave(); if (ST.asmDraw) { ST.asmDraw.active = false; ST.drawingState = null; ui.sheet.hidden = true; } }   // MW.1433
    if (startedFrom.get(asmHist.h) !== ST.part) { ST.saveTarget = null; ST.docFile = null; ST.vaultRef = null; }   // they are the assembly's own, or those of a part in another tab: Save or Check in of the part that shows now would write over them
    ST.asm = null; ST.asmBuilds = new Map(); ST.asmSel = null; ST.jointPick = null; ST.asmDirty = false; ST.clashes = null; asmHist.clear();
    conMarks.sync();   // 0.14 MW.370
    ST.mode = 'model';
    ST.addonAsmShown?.();   // MW.433
    rebuild(); renderAll(); ST.view.view('iso');
    status(t('app.asm.closed'));
    return true;
  }

  function saveAssembly() {
    if (ST.dfile) { ST.drawfile.save(); return; }   // MW.1433: an open drawing file is saved as itself, never as its assembly
    const name = (ST.asm.name || 'assembly').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) || 'assembly';
    ST.talk?.flush();   // 0.16 MW.1502: steps still waiting for their turn go into the file too
    const snap = ST.work?.take(ST.asm) || null;   // MW.1760
    const text = stampJson(A.toJSON(snap ? ST.work.stamped(ST.asm, snap) : ST.asm));   // MW.1726
    download(text, name + '.partcraft-asm.json', 'application/json');
    ST.drawfile?.announce(name + '.partcraft-asm.json', text);   // MW.1433: drawing files of this assembly redraw
    ST.asmDirty = false;
    if (snap) ST.work.commit(ST.asm, snap);   // MW.1760
    ST.designKind?.note(name + '.partcraft-asm.json', ST.designKind.current());   // 0.15 MW.392
    ST.startPicture?.(ST.asmFile);   // MW.670
    status(t('app.asm.saved', { file: name + '.partcraft-asm.json' }));
    ST.exportOnSave?.afterSave({ ok: true });   // MW.1511: the assembly's own Export on save
  }

  async function openAssemblyText(text, name, tab = null) {   // tab: an assembly coming back to the front (part-tabs-ctl.js), kept as it was
    // Owner 2026-11-28: a file this app could not open leaves Recent files (host.recent.refused) (ST.refuseOpen, files-ui.js)
    let a;
    ST.drawfile?.leave();   // MW.1433
    if (tab) a = tab.obj;
    else try { a = A.readAssembly(text); } catch (err) { status(err.message); await ST.refuseOpen?.(ST.opening); await ask({ log: 'error', title: t('app.file.cannot_open', { name }), text: err.message, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] }); return; }
    if (ST.mode === 'sketch') exitSketch();
    if (ST.editPartOf) backToAssembly();
    ST.asmTools.reset(); ST.measure.stop(); ST.stackup?.stop(); ST.motion?.stop(); ST.traces?.clear(); ST.asmClear?.stop(); ST.asmNear?.stop(); ST.placer?.stop(); ST.clashView?.drop();
    if (!tab && UL.offerOpen(a)) {   // 0.14 MW.575: a big file or one with unloaded marks: how to open it
      const ch = await ask({ title: t('mw575.open.title'), text: t('mw575.open.text', { n: a.instances.length, u: UL.unloadedCount(a) }), buttons: [['saved', t('mw575.open.saved'), 'pc-btn btn-plot btn-xs-cc is-primary'], ['loaded', t('mw575.open.loaded'), 'pc-btn btn-line btn-xs-cc'], ['unloaded', t('mw575.open.unloaded'), 'pc-btn btn-line btn-xs-cc'], ...(a.subs?.length ? [['tick', t('mw575.open.tick'), 'pc-btn btn-line btn-xs-cc']] : []), ['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']] });
      if (ch === 'cancel' || !ch) return;
      if (ch === 'loaded') UL.loadAll(a); else if (ch === 'unloaded') UL.unloadAllBut(a, []);
      if (ch === 'tick') {   // 0.14 MW.575: tick the sub-assemblies to keep loaded; every other part is unloaded
        const boxes = a.subs.map((g) => { const c = el('input', { type: 'checkbox', dataset: { tickSub: g.id } }); c.checked = !a.instances.some((i) => i.sub && SUB.subPath(a, i.sub).some((x) => x.id === g.id) && i.unloaded); return [g, c]; });
        const body = el('div', { className: 'pc-tick-subs' }, el('p', {}, t('mw575.open.tick_text')), ...boxes.map(([g, c]) => el('label', { style: 'display:block' }, c, ' ' + g.name)));
        const ch2 = await ask({ title: t('mw575.open.tick'), body, buttons: [['ok', t('mw575.open.tick_ok'), 'pc-btn btn-plot btn-xs-cc is-primary'], ['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']] });
        if (ch2 !== 'ok') return;
        const keep = new Set(boxes.filter(([, c]) => c.checked).map(([g]) => g.id));
        UL.unloadAllBut(a, a.instances.filter((i) => i.sub && SUB.subPath(a, i.sub).some((x) => keep.has(x.id))).map((i) => i.id));
      }
    }
    if (!tab && ST.tabs && !(await ST.tabs.parkForOpen())) return;   // the file in front waits in its own tab
    ST.vaultRef = null;   // the Documents panel's mark is in that tab too; the panel sets its own after it opens a file (vault-app.js)
    ST.asmDoc = (ST.asmDoc || 0) + 1;   // MW.433
    ST.asm = a; ST.asmBuilds = new Map(); if (tab) asmHist.h = tab.history; else asmHist.clear(); ST.asmDirty = false; ST.asmSel = null; ST.jointPick = null; ST.clashes = null;
    ST.asmTreeLimit = 300; ST.asmFlipsFor = null; ST.asmFit = true;   // the view fits the parts once they are placed
    ST.mode = 'assembly';
    ST.view.setPlanesVisible(false);
    rebuildAsm(); renderAll();
    if (!tab) ST.drawfile?.opened(a, ST.opening?.name || name);   // MW.1433: the file a drawing of it would link to
    if (tab) { ST.partLinks?.onOpen(); ST.tabs.back(tab); return; }   // its own view and marks come back; a linked part changed on disk is said as it is on any open
    if (ST.homeView) ST.homeView.show(); else ST.view.view('iso');   // MW.664
    ST.tabs?.enter('assembly', name);
    status(t('app.asm.opened', { name, parts: ST.asm.instances.length, joints: ST.asm.joints.length }));
    ST.designKind?.note(ST.opening?.name || name, ST.designKind.current());   // 0.15 MW.392
    if (A.lastSavedViewsDropped()) status(t('namedviews.open.dropped'), true);   // 0.14 MW.160
    if (A.lastHomeViewDropped()) status(t('homeview.open.dropped'), true);   // MW.664
    if (A.lastAttachDropped()) status(t('attach.open.dropped', { n: A.lastAttachDropped() }), true);   // 0.15 MW.691
    if (A.lastLayoutsDropped()) status(t('mw232.dropped', { n: A.lastLayoutsDropped() }), true);
    const gone = missingConfigs(ST.asm);   // 0.14 MW.245
    if (gone.length) status(gone.map((g) => missingText(g.pid)).join(' '), true);
    ST.partLinks?.onOpen();   // 0.14 MW.359: look at the linked files once, say what changed
  }

  // ---- assembly panels
  const missingText = (pid) => t('mw245.missing', { part: ST.asm.parts[pid].name, config: ST.asm.parts[pid].cfg.name });   // 0.14 MW.245
  /** A part's new name in the assembly: the panel's name box and its row in the tree (MW.1542). One undo step. */
  function renameInst(id, name) {
    const v = String(name).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 80);
    if (v) commitAsm(t('app.undo.rename'), () => { instById(id).name = v; });
  }
  /** 0.16 MW.1542: rename a part, a sub-assembly or a rigid group where its row stands (F2, Shift+F2, the row's menu). */
  function renameAsmRow(kind, id, row) {
    if (ST.mode !== 'assembly') return;
    if (!row?.isConnected) row = ui.tree.querySelector(`.pc-node[data-${kind}="${CSS.escape(id)}"]`);
    const item = kind === 'inst' ? instById(id) : kind === 'sub' ? SUB.subById(ST.asm, id) : GRP.groupById(ST.asm, id);
    if (!row || !item) return;
    const apply = { inst: renameInst, sub: (x, v) => links.rename(x, v), rigid: (x, v) => groupsUi.rename(x, v) }[kind];
    const focus = () => ui.tree.querySelector(`.pc-node[data-${kind}="${CSS.escape(id)}"]`)?.focus();
    const lost = () => { if (!document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected) focus(); };
    renameInRow({ row, name: item.name, max: 80, label: t('mw1542.name_label', { name: item.name }), apply: (v) => apply(id, v), refocus: () => { focus(); setTimeout(lost, 0); }, empty: () => status(t('mw1542.empty_name')) });
  }
  ST.renameAsmRow = renameAsmRow;
  const renameItem = (kind, id) => [t('mw1542.rename'), 'bi-pencil', () => setTimeout(() => renameAsmRow(kind, id), 0)];
  const search = treeSearch(ui.tree, () => renderAsmTree());   // the box the feature tree made (tree-ui.js) draws whichever tree shows
  function renderAsmTree() {
    if (ST.dfile) { ui.partName.textContent = ST.dfile.doc.name; search.filters(false); ST.drawfile.renderTree(ui.tree); return; }   // MW.1433
    search.filters(false);   // 0.13 MW.20: the Filter menu is the part history's
    ui.partName.textContent = ST.asm.name;
    const probs = { inst: new Map(), joint: new Map() };   // one pass, so a long list does not search the problems per row
    for (const x of ST.asmPlace?.problems || []) for (const k of ['inst', 'joint']) if (x[k] && !probs[k].has(x[k])) probs[k].set(x[k], x);
    const problem = (kind, id) => probs[kind].get(id);
    // a long assembly lists its first rows (and the selected one) and says so (0.9 SU.749): 20,000 rows made every click take seconds
    const limit = ST.asmTreeLimit;
    const moreBtn = (shown, total, grow) => (shown < total ? el('li', { role: 'none', className: 'pc-muted' }, t('app.asm.tree_shown', { shown, total }) + ' ', btn(t('app.asm.tree_more', { n: Math.min(asmTreeStep, total - shown) }), () => { ST.asmTreeLimit += asmTreeStep; renderAsmTree(); }, 'pc-linkbtn', { dataset: { treeMore: grow } })) : null);
    const items = [el('li', { role: 'none', className: 'pc-props-sub' }, t('app.asm.tree_parts'))];
    // Parts as a tree: sub-assemblies (ORS4.4) and copies of one part fold into groups, and the search keeps the rows that match (asm-tree.js)
    const flat = SUB.treeRows(ST.asm);
    const heldOff = heldOffJoints(ST.asm), outIds = outSet(ST.asm);   // 0.14 MW.493: joints held off by a part that is out, with the reason
    const index = new Map(ST.asm.instances.map((i, n) => [i.id, n])), byId = new Map(ST.asm.instances.map((i) => [i.id, i]));
    const names = (kind, id) => (kind === 'sub' ? SUB.subById(ST.asm, id).name : kind === 'pattern' ? ST.asm.patterns.find((p) => p.id === id).name : kind === 'rigid' ? GRP.groupById(ST.asm, id).name : byId.get(id).name);
    const picked = ST.asmSel?.kind === 'inst' ? ST.asmSel.id : null;
    if (ST.asmFlipsFor !== ST.asm.name) { ST.asmFlips = new Set(); ST.asmFlipsFor = ST.asm.name; ST.asmRevealed = null; search.clear(); }
    if (picked !== ST.asmRevealed) { ST.asmRevealed = picked; if (picked) ST.asmFlips = revealFlips(flat, names, picked, ST.asmFlips, ST.asm.patterns, ST.asm.groups); }   // a new pick opens its groups once; closing one stays closed
    const query = search.show(true);
    // 0.14 MW.386: a part is searched by its shown name, the part's name, number, file name, material and description (`*` and `?` wildcards)
    const fields = (kind, id) => { const p = ST.asm.parts[byId.get(id)?.part]; if (!p) return []; const file = p.link?.file || ''; return [String(byId.get(id).name).split(' / ').pop(), p.name, p.number || standardText(p.part, 'number'), file, file.split(/[\\/]/).pop(), p.material?.name, p.description || standardText(p.part, 'description')]; };
    const tree = asmRows(flat, names, { flipped: ST.asmFlips, query, patterns: ST.asm.patterns, groups: ST.asm.groups, fields });
    const hitIds = query.trim() ? [...new Set(tree.filter((r) => r.kind === 'inst').map((r) => r.id))] : [];
    if (ST.asmSel || !hitIds.length) ST.asmMulti = null;   // Select all matches lasts until something else is picked or the box is emptied
    const multi = new Set(ST.asmMulti || []);
    if (multi.size) {   // the matches picked together: Hide, Show and Isolate act on all of them, one undo step each
      const ids = [...multi], act = (key, fn) => btn(t(key), () => { commitAsm(t('tree.search.undo'), () => { for (const i of ST.asm.instances) fn(i, multi.has(i.id)); }); }, 'pc-btn btn-line btn-xs-cc', { dataset: { multiAct: key } });
      items.splice(1, 0, el('li', { role: 'none', className: 'pc-hbar', dataset: { asmMultiBar: '' } }, el('span', { className: 'pc-muted' }, t('tree.search.selected', { n: ids.length })),
        act('tree.search.hide', (i, m) => { if (m) i.hidden = true; }), act('tree.search.show', (i, m) => { if (m) delete i.hidden; }), act('tree.search.isolate', (i, m) => { if (m) delete i.hidden; else i.hidden = true; })));
    }
    search.found(query, t('tree.search.parts_found', { n: hitIds.length }), hitIds.length ? () => { ST.asmMulti = hitIds; ST.asmSel = null; ST.jointPick = null; renderAll(); highlightAsm(); status(t('tree.search.selected', { n: hitIds.length })); } : null);
    const selIdx = ['inst', 'sub', 'pattern', 'rigid'].includes(ST.asmSel?.kind) ? tree.findIndex((r) => r.id === ST.asmSel.id) : -1;
    const rows = tree.map((r, n) => [r, n]).filter(([, n]) => n < limit || n === selIdx);
    // 0.14 MW.142: the word of a row whose parts are all marked as one kind of fastener, and the Mark as fastener menu
    const fastOf = (ids) => { const k = new Set(ids.map((id) => ST.asm.parts[byId.get(id).part].fastener?.kind || '')); return k.size === 1 && !k.has('') ? t('fast.flag.' + [...k][0]) : ''; };
    const markMenu = (node, pid, instId = null, ids = null) => node.addEventListener('contextmenu', (e) => { e.preventDefault(); ST.asmFasteners?.menu(node, pid, instId ? [renameItem('inst', instId), ST.copyNewMenu(instId), ST.configMenu(instId), ST.noPickMenu(instId), replace.menuItem(instId), groupsUi.menuItem(instId), ST.asmNear?.menuItem(instId), ST.mountUi?.menuItem(instId), ...ST.unloadMenus([instId]), ST.printCopyMenu(pid), ST.asmTools?.bomUi?.partItem(pid)].filter(Boolean) : [...(pid && ids ? [ST.copyNewMenu(ids[0])] : []), ...ST.unloadMenus(ids || []), ...(pid && ids ? [ST.printCopyMenu(pid), ST.asmTools?.bomUi?.partItem(pid)] : [])].filter(Boolean)); });   // 0.14 MW.181
    const flip = (id) => { if (!ST.asmFlips.delete(id)) ST.asmFlips.add(id); renderAsmTree(); ui.tree.querySelector(`[data-twist="${CSS.escape(id)}"]`)?.focus(); };
    /** One row: [fold arrow] the row's button [eye]. The eye shows or hides every part the row stands for, in one undo step. */
    const line = (row, node) => {
      const hidden = row.insts.filter((id) => byId.get(id).hidden).length, all = hidden === row.insts.length;
      const label = t(all ? 'asm.tree.show' : 'asm.tree.hide', { name: row.name });
      const eye = el('button', {
        type: 'button', className: 'pc-eye' + (all ? ' is-off' : hidden ? ' is-mixed' : ''), dataset: { eye: row.id }, title: label, 'aria-label': label, 'aria-pressed': String(!all),
        onclick: () => {
          commitAsm(t('ccsc.asm.undo_show'), () => { for (const id of row.insts) { const x = instById(id); if (all) delete x.hidden; else x.hidden = true; } });
          ui.tree.querySelector(`[data-eye="${CSS.escape(row.id)}"]`)?.focus();
        },
      // i18n-ignore: icon class name
      }, el('i', { className: 'bi bi-' + (all ? 'eye-slash' : 'eye'), 'aria-hidden': 'true' }));
      const twistLabel = row.kind === 'inst' ? '' : t(row.open ? 'asm.tree.close' : 'asm.tree.open', { name: row.name });
      const twist = row.kind === 'inst' ? el('span', { className: 'pc-twist' }) : el('button', {
        type: 'button', className: 'pc-twist', dataset: { twist: row.id }, title: twistLabel, 'aria-label': twistLabel, 'aria-expanded': String(row.open), disabled: !!query, onclick: () => flip(row.id),
      // i18n-ignore: icon class name
      }, el('i', { className: 'bi bi-chevron-' + (row.open ? 'down' : 'right'), 'aria-hidden': 'true' }));
      return el('li', { role: 'none', className: 'pc-asm-row' + (all ? ' is-hidden' : ''), style: '--depth:' + row.depth }, twist, node, eye);
    };
    rows.forEach(([row]) => {
      if (row.kind === 'family') {
        items.push(line(row, el('button', {
          type: 'button', role: 'treeitem', className: 'pc-node', dataset: { family: row.id }, 'aria-expanded': String(row.open), onclick: () => { if (!query) flip(row.id); },
        // i18n-ignore: icon class name
        }, el('i', { className: 'bi bi-collection', 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, row.name), el('span', { className: 'pc-node-flag' }, '× ' + row.insts.length + (fastOf(row.insts) ? ' · ' + fastOf(row.insts) : '')))));
        const pids = new Set(row.insts.map((id) => byId.get(id).part));   // 0.14 MW.142: a group that is one part's copies marks that part
        if (pids.size === 1) markMenu(items[items.length - 1].querySelector('[data-family]'), [...pids][0], null, row.insts);
        return;
      }
      if (row.kind === 'pattern') {   // 0.13 MW.9: one row for a pattern, its copies under it
        const p = ST.asm.patterns.find((x) => x.id === row.id);
        items.push(line(row, el('button', {
          type: 'button', role: 'treeitem', className: 'pc-node', dataset: { pattern: p.id }, 'aria-selected': String(ST.asmSel?.kind === 'pattern' && ST.asmSel.id === p.id), title: t('mw9.row_title', { name: p.name }),
          onclick: () => { ST.asmSel = { kind: 'pattern', id: p.id }; ST.jointPick = null; renderAll(); highlightAsm(); },
        // i18n-ignore: icon class name
        }, el('i', { className: 'bi bi-' + (p.kind === 'linear' ? 'distribute-horizontal' : 'arrow-repeat'), 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, p.name), el('span', { className: 'pc-node-flag' }, '× ' + p.count))));
        return;
      }
      if (row.kind === 'rigid') {   // 0.14 MW.366: a rigid group's line, its parts under it
        const g = GRP.groupById(ST.asm, row.id);
        items.push(line(row, el('button', {
          type: 'button', role: 'treeitem', className: 'pc-node', dataset: { rigid: g.id }, 'aria-selected': String(ST.asmSel?.kind === 'rigid' && ST.asmSel.id === g.id), title: t('mw366.row_title', { name: g.name }),
          onclick: () => { ST.asmSel = { kind: 'rigid', id: g.id }; ST.jointPick = null; ST.groupPick = null; renderAll(); highlightAsm(); },
        // i18n-ignore: icon class name
        }, el('i', { className: 'bi bi-lock', 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, g.name), el('span', { className: 'pc-node-flag' }, '× ' + g.parts.length))));
        return;
      }
      if (row.kind === 'sub') {
        const g = SUB.subById(ST.asm, row.id);
        items.push(line(row, el('button', {
          type: 'button', role: 'treeitem', className: 'pc-node', dataset: { sub: g.id }, 'aria-selected': String(ST.asmSel?.kind === 'sub' && ST.asmSel.id === g.id), title: g.source.linked ? t('asm.sub.f.linked', { file: g.source.file }) : t('asm.sub.f.copy'),
          onclick: () => { ST.asmSel = { kind: 'sub', id: g.id }; ST.jointPick = null; renderAll(); highlightAsm(); },
        // i18n-ignore: icon class name
        }, el('i', { className: 'bi bi-' + (g.gen ? 'braces' : g.source.linked ? 'link-45deg' : 'boxes'), 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, g.name), el('span', { className: 'pc-node-flag' }, g.gen ? gw('mw1669.tree.flag') : t(g.source.linked ? 'asm.sub.flag_linked' : 'asm.sub.flag')))));
        items[items.length - 1].querySelector('[data-sub]')?.addEventListener('contextmenu', async (e) => { e.preventDefault(); const nd = e.currentTarget; const { openMenu } = await import('/assets/js/app-workspace-popout.js'); if (nd?.isConnected) openMenu(nd, row.name, [renameItem('sub', row.id), ...ST.asmGen.menu(SUB.subById(ST.asm, row.id) || g), ...(ST.asmTools?.bomUi?.subItems(row.id) || []), ...ST.unloadMenus(row.insts)]); });   // 0.14 MW.575 / MW.373
        return;
      }
      const i = byId.get(row.id), n = index.get(row.id);
      const pr = problem('inst', i.id) || (hasName(ST.asm.parts[i.part]) ? null : { message: missingText(i.part) });   // 0.14 MW.245
      items.push(line(row, el('button', {
        type: 'button', role: 'treeitem', className: 'pc-node' + (pr ? ' is-warn' : '') + (outIds.has(i.id) ? ' is-out' : '') + (multi.has(i.id) ? ' is-multi' : ''), dataset: { inst: i.id, ...(outIds.has(i.id) ? { out: '' } : {}) }, 'aria-selected': String(picked === i.id || multi.has(i.id) || (!ST.asmSel && !!ST.asmPair?.includes(i.id))), title: pr ? pr.message : i.name,
        onclick: () => { ST.asmSel = { kind: 'inst', id: i.id }; ST.jointPick = null; renderAll(); highlightAsm(); },
        ondblclick: () => { ST.asmSel = { kind: 'inst', id: i.id }; asmEditPart(); },
        draggable: true, ondragstart: (e) => { e.dataTransfer?.setData('application/x-pc-inst', i.id); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'; },   // 0.14 MW.379: drag a part onto a named selection
      // i18n-ignore: icon class name
      }, el('i', { className: 'bi bi-' + (ST.asm.parts[i.part].fastener ? 'nut-fill' : 'box'), 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, i.name), el('span', { className: 'pc-node-flag' }, outIds.has(i.id) ? t('mw493.out') : i.unloaded ? el('i', { className: 'bi bi-box', role: 'img', 'aria-label': t('mw575.tree.mark'), title: t('mw575.tree.mark'), dataset: { unloadedMark: i.id } }) : NP.isInstNoPick(ST.asm, i.id) ? el('i', { className: 'bi bi-cursor', role: 'img', 'aria-label': t('nopick.tree'), title: t('nopick.tree'), dataset: { noPickMark: i.id } }) : null, fastOf([i.id]) || (n === 0 ? t('app.asm.flag_grounded') : pr ? t('app.asm.flag_free') : '')))));   // i18n-ignore: icon class name
      markMenu(items[items.length - 1].querySelector('[data-inst]'), i.part, i.id);
    });

    if (query && !tree.length) items.push(el('li', { role: 'none', className: 'pc-muted' }, t('tree.search.none', { query })));
    const more1 = moreBtn(Math.min(limit, tree.length), tree.length, 'parts');
    if (more1) items.push(more1);
    items.push(el('li', { role: 'none', className: 'pc-props-sub' }, t('app.asm.tree_joints')));
    const heldJ = GRP.heldJointIds(ST.asm);   // 0.14 MW.366: a joint inside one rigid group is held by the group
    const selJ = ST.asmSel?.kind === 'joint' ? ST.asm.joints.findIndex((j) => j.id === ST.asmSel.id) : -1;
    for (const j of ST.asm.joints.filter((_, n) => n < limit || n === selJ)) {
      const pr = problem('joint', j.id), off = heldOff.get(j.id);
      const ls = off ? null : ST.asmPlace?.loops?.joints.get(j.id);   // on a loop (0.7 D7.40): under (can still move) / full / over (does not close)
      const pin = off ? null : ST.pose?.rowPin(j);   // 0.14 MW.455: pin from the list
      items.push(el('li', { role: 'none', ...(pin ? { className: 'pc-jointrow' } : {}) }, el('button', {
        type: 'button', role: 'treeitem', className: 'pc-node' + (pr ? ' is-error' : '') + (off ? ' is-out' : ''), dataset: { joint: j.id, ...(off ? { heldOff: '' } : {}), ...(ls ? { loopState: ls } : {}) }, 'aria-selected': String(ST.asmSel?.kind === 'joint' && ST.asmSel.id === j.id), title: off ? off : pr ? pr.message : ls ? t('asm.joint.type.' + j.type) + ' — ' + t('asm.loop.' + ls) : t('asm.joint.type.' + j.type),
        onclick: () => { ST.asmSel = { kind: 'joint', id: j.id }; ST.jointPick = null; renderAll(); highlightAsm(); },
      // i18n-ignore: icon class name
      }, el('i', { className: 'bi bi-' + (pr ? 'exclamation-triangle-fill' : j.type === 'tangent' ? 'record-circle' : 'link-45deg'), 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, j.name), el('span', { className: 'pc-node-flag' }, off ? t('mw493.held_flag') : pr ? '⚠' : heldJ.has(j.id) ? t('mw366.held') : ST.pose?.flag(j) || ST.rest?.flag(j) || t('asm.joint.type.' + j.type).toLowerCase())), ...(pin ? [pin] : [])));   // i18n-ignore: icon class names
    }
    if (ST.asm.couplings?.length) {   // ORS4.4
      items.push(el('li', { role: 'none', className: 'pc-props-sub' }, t('asm.couple.title')));
      for (const c of ST.asm.couplings) {
        const pr = ST.asmPlace?.problems.find((x) => x.coupling === c.id);
        items.push(el('li', { role: 'none' }, el('button', {
          type: 'button', role: 'treeitem', className: 'pc-node' + (pr ? ' is-warn' : ''), dataset: { coupling: c.id }, 'aria-selected': String(ST.asmSel?.kind === 'coupling' && ST.asmSel.id === c.id), title: pr ? pr.message : t('asm.couple.type.' + c.type),
          onclick: () => { ST.asmSel = { kind: 'coupling', id: c.id }; ST.jointPick = null; renderAll(); highlightAsm(); },
        // i18n-ignore: icon class name
        }, el('i', { className: 'bi bi-gear', 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, c.name), el('span', { className: 'pc-node-flag' }, t('asm.couple.type.' + c.type).toLowerCase()))));
      }
    }
    items.push(...(ST.traces?.treeItems() || []));   // 0.14 MW.262: kept motion paths
    items.push(...(ST.placer?.treeItems() || []));   // 0.14 MW.281: grids of positions
    // 0.13 MW.8: the saved states; a click puts the assembly back as the state saved it
    items.push(el('li', { role: 'none', className: 'pc-props-sub', dataset: { statesHead: '' } }, t('mw8.title')));
    for (const s of ST.asm.states || []) {
      const now = STATE.stateMatches(ST.asm, s.id);
      items.push(el('li', { role: 'none' }, el('button', {
        type: 'button', role: 'treeitem', className: 'pc-node', dataset: { state: s.id, ...(now ? { stateCurrent: '' } : {}) }, 'aria-selected': String(ST.asmTools?.state.stateId === s.id), title: t('mw8.row_title', { name: s.name }),
        onclick: () => ST.asmTools.switchState(s.id),
      // i18n-ignore: icon class name
      }, el('i', { className: 'bi bi-camera', 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, s.name), el('span', { className: 'pc-node-flag' }, now ? t('mw8.flag_now') : ''))));
    }
    if (!ST.asm.states?.length) items.push(el('li', { role: 'none', className: 'pc-muted' }, t('mw8.none')));
    if (!ST.asm.joints.length) items.push(el('li', { role: 'none', className: 'pc-muted' }, t('app.asm.no_joints')));
    const more2 = moreBtn(Math.min(limit, ST.asm.joints.length), ST.asm.joints.length, 'joints');
    if (more2) items.push(more2);
    swapChildren(ui.tree, items);
  }

  function renderAsmFacts() {
    ST.asmClear?.refresh();   // 0.14 MW.174: a stale result or mark goes ST.asmNear?.refresh();   // 0.16 MW.1196
    ST.clashView?.sync();   // MW.1266: the slabs go with a stale result
    const free = ST.asmPlace ? ST.asmPlace.problems.filter((x) => x.free).length : 0;
    const L = ST.asmPlace?.loops, nLoops = L ? L.equations / 6 : 0;
    const loops = !L || L.status === 'none' ? '' : L.status === 'over' ? t('app.asm.loops_over', { loops: nLoops, n: L.conflicts.length }) : L.status === 'under' ? t('app.asm.loops_under', { loops: nLoops, n: L.mobility }) : t('app.asm.loops_full', { loops: nLoops });
    fillDl(ui.facts, [[t('app.asm.tree_parts'), Object.keys(ST.asm.parts).length], [t('app.asm.facts_instances'), ST.asm.instances.length - outSet(ST.asm).size], [t('asm.sub.facts'), ST.asm.subs?.length || ''], [t('fast.facts'), fastenerCount(ST.asm) || ''], [t('app.asm.tree_joints'), ST.asm.joints.length], [t('asm.couple.title'), ST.asm.couplings?.length || ''], [t('app.asm.facts_not_joined'), free || ''], [t('app.asm.facts_loops'), loops],
      [t('app.asm.facts_interference'), ST.clashes === null ? t('app.asm.not_checked') : ((n) => (n ? t('asm.clash.facts', { n }) : t('app.asm.none')))(A.filterClashes(ST.asm, ST.clashes).shown.length)]]);
  }

  /** MW.1274: what an end's origin is on, for its label. */
  function originWord(e) {
    if (e.origin.at === 'torus') return 'ring';   // MW.1756
    if (e.origin.at === 'vertex') return 'corner';
    const build = ST.asmBuilds.get(instById(e.inst)?.part);
    const p = build && originEdge(build, e.origin);
    return !p ? 'point' : p.circ ? 'center' : 'middle';
  }
  function endLabel(e) {
    const inst = instById(e.inst);
    if (e.con) {   // 0.14 MW.370
      const c = AC.connectorIn(ST.asm.parts[inst.part].part, e.con);
      return t('app.joint.end_label', { name: inst.name, plane: t(c ? 'connectors.joint.end' : 'connectors.joint.end_lost', { connector: c?.name || e.conName || e.con }) });
    }
    if (e.plane.kind === 'round') return t('app.joint.end_label', { name: inst.name, plane: t('asm.tangent.round_face') });   // MW.82
    if (isLost(e)) return t('app.joint.end_label', { name: inst.name, plane: t('mw181.needs_place') });   // 0.14 MW.181
    if (e.origin) return t('app.joint.end_label', { name: inst.name, plane: t('mw1274.end.' + originWord(e)) });
    const pr = ST.asm.parts[inst.part].part;
    const f = e.plane.kind === 'face' ? pr.features.find((x) => x.id === e.plane.feature) : null;
    return t('app.joint.end_label', { name: inst.name, plane: e.plane.kind === 'base' ? V.PLANE_NAMES[e.plane.name] : f ? t('app.plane.face_of', { name: f.name }) : t('app.plane.fixed') });
  }

  function renderAsmProps() {
    conMarks.sync();   // 0.14 MW.370
    const out = [];
    let head = t('app.facts.h_assembly');
    const waiting = ST.cuts.panel() || groupsUi.panel() || setsUi.panel() || fasten.panel() || replace.panel() || mirrors.panel() || center.panel() || frames.panel() || tangent.panel();   // ORS4.16, 0.14 MW.181
    if (waiting) {
      head = waiting.head; out.push(...waiting.nodes);
    } else if (ST.jointPick) {
      head = t('app.joint.new');
      out.push(msg(ST.jointPick.a ? t('app.joint.pick_second_face') : t('app.joint.pick_first_face')), el('p', { className: 'pc-note' }, t('app.joint.new_note')), el('p', { className: 'pc-note', dataset: { jointOriginNote: '' } }, t('mw1274.note')));   // MW.1274
      {
        const kindSel = selectInput([['', flushWords('mw1592.kind.auto')], ['flush', flushWords('mw1592.kind.flush')], ['level', flushWords('mw1592.kind.level')]], ST.pickKind || '', (v) => { ST.pickKind = v; renderAsmProps(); });   // MW.1592
        kindSel.dataset.jointPickKind = '';
        out.push(el('div', { className: 'pc-props' }, ...field(flushWords('mw1592.kind'), kindSel)));
        if (ST.pickKind) out.push(el('p', { className: 'pc-note', dataset: { jointFlushNote: ST.pickKind } }, flushWords('mw1592.note.' + ST.pickKind)));
        else {
          const keep = check(t('asm.inplace.keep'), !!ST.keepPlace, (v) => { ST.keepPlace = v; });
          keep.setAttribute?.('data-joint-keep', '');
          out.push(keep);
        }
      }
      if (ST.jointPick.a && !ST.jointPick.repick) out.push(...markUi.moveNodes());   // MW.1483: the mark can be dragged before the second side
      if (conMarks.shown.length) out.push(el('p', { className: 'pc-note', dataset: { jointConnectors: String(conMarks.shown.length) } }, t('connectors.joint.pick_note')));   // MW.370
      if (!ST.jointPick.a) out.push(el('div', { className: 'pc-block pc-actions' }, btn(t('asm.tangent.button'), () => tangent.start(), 'pc-btn btn-line btn-xs-cc', { dataset: { jointTangent: '' } })));   // MW.82
    } else if (ST.asmSel?.kind === 'pattern' && ST.asm.patterns?.some((p) => p.id === ST.asmSel.id)) {   // 0.13 MW.9
      const pp = ST.asmTools.patternPanel(ST.asm.patterns.find((p) => p.id === ST.asmSel.id));
      head = pp.head; out.push(...pp.nodes);
    } else if (ST.asmSel?.kind === 'rigid' && GRP.groupById(ST.asm, ST.asmSel.id)) {   // 0.14 MW.366
      const gs = groupsUi.groupPanel(GRP.groupById(ST.asm, ST.asmSel.id));
      head = gs.head; out.push(...gs.nodes);
    } else if (ST.asmSel?.kind === 'sub' && SUB.subById(ST.asm, ST.asmSel.id)) {   // ORS4.4
      const s = links.subSections(SUB.subById(ST.asm, ST.asmSel.id));
      head = s.head; out.push(...s.nodes);
    } else if (ST.asmSel?.kind === 'trace' && ST.asm.traces?.some((x) => x.id === ST.asmSel.id)) {   // 0.14 MW.262
      const s = ST.traces.panel(ST.asmSel.id);
      head = s.head; out.push(...s.nodes);
    } else if (ST.asmSel?.kind === 'coupling' && ST.asm.couplings?.some((c) => c.id === ST.asmSel.id)) {
      const s = links.couplingSections(ST.asm.couplings.find((c) => c.id === ST.asmSel.id));
      head = s.head; out.push(...s.nodes);
    } else if (ST.asmSel?.kind === 'joint' && jointById(ST.asmSel.id)) {
      const j = jointById(ST.asmSel.id);
      head = j.name;
      const pr = ST.asmPlace?.problems.find((x) => x.joint === j.id);
      if (pr) out.push(msg(pr.message, 'is-error'));
      out.push(...replace.jointNodes(j));   // 0.14 MW.181
      out.push(...center.jointNodes(j));   // 0.14 MW.395
      out.push(...tangent.jointNodes(j));   // MW.82
      out.push(...(ST.pose?.jointNodes(j) || []));   // 0.14 MW.455: pin, at a limit
      const ls = ST.asmPlace?.loops?.joints.get(j.id);
      if (ls && ls !== 'over') out.push(el('p', { className: 'pc-note', dataset: { loopNote: ls } }, t('asm.loop.' + ls)));
      const setJ = (label, fn) => { commitAsm(label, () => fn(jointById(j.id))); };
      // a value that moves (0.7 D7.40): held while the loop it is on follows, and the loop's answer kept in the same undo step
      const hold = (key) => new Set([j.id + '.' + key]);
      // ORS4.4: a coupled value is set through the value that drives it
      const source = (key, v) => CP.sourceOf(ST.asm, j.id, key, v);
      const setValue = (label, key, v) => {
        let s;
        try { s = source(key, v); } catch (e) { status(e.message); renderAll(); return; }
        setJ(label, () => { dropFormula(jointById(j.id), key); jointById(s.joint)[s.key] = s.value; A.applySolved(ST.asm, A.placeAll(ST.asm, ST.asmBuilds, { hold: new Set([s.joint + '.' + s.key]) }).loops); });
      };
      const grid = [];
      const flat = j.type !== 'tangent' && flatFaceEnd(j.a) && flatFaceEnd(j.b);   // MW.1592: Flush and Faces level are Planar joints
      const typeRows = Object.keys(A.JOINT_TYPES).filter((k) => (k === 'tangent') === (j.type === 'tangent')).map((k) => [k, t('asm.joint.type.' + k)]);
      if (flat && !(j.type === 'planar' && !j.level)) typeRows.push(['flush', flushWords('mw1592.kind.flush')]);
      if (flat) typeRows.push(['level', flushWords('mw1592.kind.level')]);
      const makeFlush = (level) => {
        const x = jointById(j.id), ends = [faceEnd(x.a), faceEnd(x.b)];
        let fit = null;
        try { fit = flushFit(ST.asm, ST.asmBuilds, ST.asmPlace.world, ends[0], ends[1], { level }); } catch (err) { status(err.message, true); renderAll(); return; }
        if (!fit) { status(t('asm.inplace.no_fit', { kind: t('asm.joint.type.planar') }), true); renderAll(); return; }
        setJ(t('asm.joint.undo.type'), (y) => {
          y.type = 'planar'; y.a = ends[0]; y.b = ends[1];
          if (level) y.level = true; else delete y.level;
          for (const k of ['ox', 'oy', 'offset', 'angle', 'dx', 'dy']) { dropFormula(y, k); clearFrom(y, k); }
          delete y.ox; delete y.oy; delete y.limits; delete y.rest; delete y.restReturn;
          y.angle = fit.angle; y.offset = 0; y.dx = A.centeredFaces(y) ? 0 : fit.dx; y.dy = A.centeredFaces(y) ? 0 : fit.dy;
          CP.pruneCouplings(ST.asm);
        });
      };
      const typeSel = selectInput(typeRows, j.level ? 'level' : j.type, (v) => v === 'flush' || v === 'level' ? makeFlush(v === 'level') : setJ(t('asm.joint.undo.type'), (x) => { delete x.level; if (v !== 'planar') for (const side of ['a', 'b']) delete x[side].center; x.type = v; if (!A.XY_TYPES.has(v)) for (const k of A.XY_KEYS) { dropFormula(x, k); delete x[k]; clearFrom(x, k); } if (!A.setupOf(x).includes('offset')) clearFrom(x, 'offset'); if (x.limits && !A.readLimitsSafe(x.limits, v)) delete x.limits; if (x.rest && !A.readRestSafe(x.rest, v)) { delete x.rest; delete x.restReturn; } CP.pruneCouplings(ST.asm); }));
      typeSel.disabled = !!j.sub || j.type === 'tangent';   // ORS4.4: a sub-assembly's own joint keeps its type and faces (MW.82: a tangent joint is its two faces)
      if (j.sub) out.push(el('p', { className: 'pc-note', dataset: { subJoint: j.sub } }, t('asm.sub.own_joint', { name: SUB.subById(ST.asm, j.sub).name })));
      grid.push(...field(t('asm.joint.type'), typeSel));
      const rangeRow = (label, key, min, max, step) => {
        const start = j[key] || 0;
        const by = CP.couplingDriving(ST.asm, j.id, key);   // ORS4.4
        const n = numInput(+(+(j[key] || 0)).toFixed(6), (v) => { const g = setsUi.guard(j.id, key, j[key] || 0, v); if (g?.stopped) { setsUi.lightStop(g); renderAll(); return; } setValue(label, key, v); }, { kind: A.VALUE_UNIT[key] === 'deg' ? 'angle' : 'length' });
        const note = by ? el('p', { className: 'span pc-note', dataset: { coupledBy: key } }, t(by.type === 'cam' ? 'asm.couple.follows_cam' : 'asm.couple.follows', { name: by.name })) : null;
        const typed = !by && !j.sub && (key === 'offset' || key === 'angle') ? jointFormula(j, key, n, label) : null;   // 0.14 MW.556
        if (by?.type === 'cam') { n.disabled = true; n.dataset.jointValue = key; return [...field(label, n), note]; }
        const r = el('input', { type: 'range', className: 'span pc-range', min: String(min), max: String(max), step: String(step), value: String(j[key] || 0), 'aria-label': t('asm.joint.drag', { label }), dataset: { jointRange: key } });
        let before = null;   // the source's value before the drag
        let held = null, last = j[key] || 0;   // 0.14 MW.448: the last value the contact sets let through
        r.addEventListener('input', () => { let want = Number(r.value); const g = setsUi.guard(j.id, key, last, want); held = null; if (g) { want = g.value; r.value = String(want); if (g.stopped) held = want; } last = want; const s = source(key, want); before ||= { ...s, value: jointById(s.joint)[s.key] || 0 }; jointById(s.joint)[s.key] = s.value; CP.applyCouplings(ST.asm); ST.asmPlace = A.placeAll(ST.asm, ST.asmBuilds, { hold: new Set([s.joint + '.' + s.key]), start: ST.asmPlace?.loops?.values, prev: ST.asmPlace }); showInstances(); n.value = r.value; if (g?.stopped) setsUi.lightStop(g); });
        r.addEventListener('change', () => { const v = held !== null ? held : Number(r.value);   // 0.14 MW.448: a stop is kept exact, not rounded to the slider's step
           if (before) { jointById(before.joint)[before.key] = before.value; CP.applyCouplings(ST.asm); before = null; } else jointById(j.id)[key] = start; setValue(label, key, ST.rest ? ST.rest.sliderValue(jointById(j.id), key, v) : v); });   // 0.14 MW.483: back to rest when ticked
        n.dataset.jointValue = key;
        if (j.expr?.[key] !== undefined && !j.sub) r.disabled = true;   // 0.14 MW.556: a formula gives the value
        return [...field(label, n), typed, r, note].filter(Boolean);
      };
      const size = Math.max(10, ...ST.asm.instances.map((i) => { const b = ST.asmBuilds.get(i.part)?.stats?.bbox; return b ? Math.max(...b.max.map((v, k) => v - b.min[k])) : 10; }));
      const valueLabel = (k) => t('asm.joint.value.' + k.toLowerCase());
      const span = (k) => { const L = A.limitOf(j, k); return L ? [L.min, L.max] : A.VALUE_UNIT[k] === 'deg' ? (['angle', 'roll', 'around'].includes(k) ? [-180, 180] : [-90, 90]) : [-Math.round(size), Math.round(size)]; };
      // the values the joint lets move: a number and a slider each; the values set once: a number
      for (const k of A.dofOf(j)) { const [lo, hi] = span(k); grid.push(...rangeRow(valueLabel(k), k, lo, hi, A.VALUE_UNIT[k] === 'deg' ? 1 : 0.5)); }
      for (const k of A.setupOf(j)) { const valueLabelAt = k === 'offset' && (j.a.origin || j.b.origin) ? () => t('mw1274.offset_z') : valueLabel; const rec = k === 'offset' ? j.from?.offset : null; const n = numInput(rec ? rec.d : j[k] || 0, (v) => setJ(valueLabel(k), (x) => { dropFormula(x, k); if (rec) setFromDistance(x, k, v); else x[k] = v; }), { kind: A.VALUE_UNIT[k] === 'deg' ? 'angle' : 'length' }); n.dataset.jointValue = k; grid.push(...field(valueLabelAt(k), n)); if ((k === 'offset' || k === 'angle') && !j.sub && !rec) grid.push(jointFormula(j, k, n, valueLabelAt(k))); if (k === 'offset') grid.push(...markUi.offsetNodes(j, k)); }   // MW.1483: a measured offset shows its distance
      // 0.15 MW.743: X and Y offsets across the axis (rigid, revolute, slider, cylindrical); 0 is not kept
      if (A.XY_TYPES.has(j.type)) for (const k of A.XY_KEYS) { const rec = j.from?.[k]; const n = numInput(rec ? rec.d : j[k] || 0, (v) => setJ(valueLabel(k), (x) => { dropFormula(x, k); if (rec) setFromDistance(x, k, v); else if (v) x[k] = v; else delete x[k]; }), { kind: 'length' }); n.dataset.jointValue = k; grid.push(...field(valueLabel(k), n)); if (!j.sub && !rec) grid.push(jointFormula(j, k, n, valueLabel(k))); grid.push(...markUi.offsetNodes(j, k)); }
      for (const [side, e] of [['a', j.a], ['b', j.b]]) {
        const inst = instById(e.inst), build = ST.asmBuilds.get(inst.part), prt = ST.asm.parts[inst.part].part;
        grid.push(el('span', { className: 'pc-props-sub' }, t(side === 'a' ? 'app.joint.first' : 'app.joint.second', { end: endLabel(e) })));
        if (j.type === 'tangent' || e.con) continue;   // MW.82: the faces themselves hold it; there is no point to center on. MW.370: a connector is its own point
        const axes = A.axesOf(build, prt);
        const cur = e.center ? '~' : e.axis ? e.axis.feature + (e.axis.index !== undefined ? ':' + e.axis.index : '') : e.origin ? '#' : e.at ? '@' : '';   // ORS4.16: '@' = a picked point of the face
        const centre = selectInput([...(e.center ? [['~', flushWords('mw1592.end_middle')]] : []), ...(e.origin ? [['#', t('mw1274.end.' + originWord(e))]] : []), ['', t('app.joint.face_origin')], ...(e.at && !e.center ? [['@', t('asm.joint.picked_point')]] : []), ...(e.axis?.feature === 'f0' ? [[cur, t('mw181.needs_place')]] : []), ...axes.map((a) => [a.key, a.label])], cur, (v) => setJ(t('app.undo.joint_centre'), (x) => {
          const en = x[side];
          if (v === '@' || v === '#' || v === '~') return;
          delete en.at; delete en.origin;   // MW.1274: another center replaces the corner, edge or circle
          if (!v) delete en.axis; else { const [fid, idx] = v.split(':'); en.axis = { feature: fid, ...(idx !== undefined ? { index: Number(idx) } : {}) }; }
        }));
        centre.disabled = !!j.sub || !!e.center || e.origin?.at === 'torus';   // MW.1756: a ring's frame is its own axis
        grid.push(...field(t('app.joint.centre_on'), centre));
      }
      out.push(el('div', { className: 'pc-props' }, ...grid));
      if (j.type === 'planar' && !j.sub && flatFaceEnd(j.a) && flatFaceEnd(j.b)) {   // MW.1592: Center the faces
        const tick = check(flushWords('mw1592.center'), A.centeredFaces(j), (v) => centerFaces(j.id, v));
        tick.setAttribute?.('data-joint-center', '');
        out.push(tick, el('p', { className: 'pc-note', dataset: { jointCenterNote: '' } }, flushWords('mw1592.center_note')));
      }
      if (!j.sub && A.XY_TYPES.has(j.type)) out.push(...markUi.moveNodes());   // MW.1483
      out.push(...ST.asmTools.jointSections(j));
      out.push(...(ST.rest?.jointNodes(j) || []));   // 0.14 MW.483
      out.push(...links.jointSections(j));   // ORS4.4
      out.push(...fasten.jointSections(j));   // ORS4.16
      out.push(...glueNodes(j));   // MW.1766
      out.push(el('p', { className: 'pc-note', dataset: { jointNote: j.type } }, t('asm.joint.note.' + j.type)));
      // the clash check sweeps one value (a choice when the joint has several) across its limits, or a default span
      const dof = A.dofOf(j);
      if (!dof.includes(ST.asmSweep)) ST.asmSweep = dof[0] || null;
      const sweepSel = dof.length > 1 ? selectInput(dof.map((k) => [k, valueLabel(k)]), ST.asmSweep, (v) => { ST.asmSweep = v; }) : null;
      if (sweepSel) sweepSel.dataset.jointSweep = '';
      const motion = btn(t('asm.joint.check'), () => {
        const key = ST.asmSweep || dof[0];
        const [from, to] = span(key);
        let swept;
        try { swept = A.motionCheck(ST.asm, ST.asmBuilds, ST.M, j.id, from, to, 24, key); } catch (e) { status(e.message, true); return; }   // ORS4.4: a driven value says what drives it
        const res = swept.map((x) => ({ ...x, pairs: A.filterClashes(ST.asm, x.pairs).shown }));   // the filters apply (0.5 WL.33)
        const bad = res.filter((x) => x.pairs.length);
        const open = res.filter((x) => x.closed === false);   // a loop that cannot follow there (0.7 D7.40)
        status((bad.length ? PU.say(t, 'asm.joint.check_bad', { n: bad.length, of: res.length, value: PU.words(valueLabel(key)), at: f3(bad[0].value), vol: f3(bad[0].pairs[0].volume) }, { vol: 'vol', ...(A.VALUE_UNIT[key] === 'deg' ? {} : { at: 'len' }) }) : t('asm.joint.check_ok', { value: PU.words(valueLabel(key)), from: A.VALUE_UNIT[key] === 'deg' ? f3(from) : PU.num(from), to: A.VALUE_UNIT[key] === 'deg' ? f3(to) : PU.num(to), n: res.length }))
          + (open.length ? ' ' + t('asm.joint.check_open', { n: open.length, of: res.length, at: A.VALUE_UNIT[key] === 'deg' ? f3(open[0].value) : PU.num(open[0].value) }) : ''), true);
      }, 'pc-btn btn-line btn-xs-cc', { disabled: !dof.length, dataset: { jointCheck: '' } });
      if (sweepSel) out.push(el('div', { className: 'pc-props' }, ...field(t('asm.joint.sweep'), sweepSel)));
      out.push(el('div', { className: 'pc-block pc-actions' }, motion, j.sub ? null : btn(t('app.undo.remove_joint'), () => asmDelete(), 'pc-btn btn-line btn-danger btn-xs-cc is-danger')));
    } else if (ST.asmSel?.kind === 'inst' && instById(ST.asmSel.id)) {
      const i = instById(ST.asmSel.id);
      head = i.name;
      const n = ST.asm.instances.indexOf(i);
      const dl = el('dl', { className: 'pc-dl' });
      const b = ST.cuts.buildOf(i, ST.asmBuilds.get(i.part))?.stats;   // MW.782: this copy's volume, cut
      fillDl(dl, [[t('app.props.part'), ST.asm.parts[i.part].name], [t('app.inst.copies'), ST.asm.instances.filter((x) => x.part === i.part).length], [t('app.facts.volume'), b ? PU.measureWords(b.volume, 3, f3) : ''], [t('app.asm.tree_joints'), ST.asm.joints.filter((j) => j.a.inst === i.id || j.b.inst === i.id).length], [t('app.inst.position'), n === 0 ? t('app.inst.grounded') : ST.asmPlace?.problems.some((x) => x.inst === i.id) ? t('app.inst.not_joined') : F_placementOf(ST.asm, i.id) ? t('mw781.by_frame') : t('app.inst.by_joints')]]);
      out.push(dl);
      out.push(...ST.cuts.instNodes(i));   // MW.782
      out.push(...ST.mountUi.instNodes(i));   // MW.1082
      const nameIn = el('input', { type: 'text', className: 'pc-input', id: 'pc-inst-name', value: i.name, maxLength: 80 });
      nameIn.addEventListener('change', () => renameInst(i.id, nameIn.value));
      out.push(el('div', { className: 'pc-block pc-props' }, ...field(t('app.props.name'), nameIn)));
      if (i.sub) {   // ORS4.4
        const g = SUB.subById(ST.asm, i.sub);
        out.push(el('p', { className: 'pc-note', dataset: { subOf: g.id } }, t('asm.sub.member_of', { name: g.name }) + ' ', btn(t('asm.sub.select'), () => links.select('sub', g.id), 'pc-linkbtn', { dataset: { subSelect: g.id } })));
      }
      const entry = ST.asm.parts[i.part];
      if (!hasName(entry)) out.push(msg(missingText(i.part), 'is-error'));   // 0.14 MW.245
      if (canChange(i.id) && entry.part.configs?.rows.length) {
        const now = entry.cfg ? entry.cfg.name : CFG.choices(entry.part)[0].name;
        const names = ['', ...entry.part.configs.rows.map((r) => r.name)];
        if (!names.includes(now)) names.push(now);
        const sel = selectInput(names.map((v) => [v, v || t('mw245.pick.as_saved')]), now, (v) => changeConfig(i.id, v));
        sel.dataset.instConfig = i.id;
        out.push(el('div', { className: 'pc-block pc-props' }, ...field(t('mw245.field'), sel)), el('p', { className: 'pc-note' }, t('mw245.field_note')));
      }
      out.push(...asmForm.nodes(i));   // 0.16 MW.1504: the part's parameter form, with this placement's values
      out.push(el('div', { className: 'pc-block pc-props', dataset: { scShow: i.id } }, check(t('ccsc.asm.show'), !i.hidden, (v) => commitAsm(t('ccsc.asm.undo_show'), () => { const x = instById(i.id); if (v) x.hidden = false; else x.hidden = true; }))));   // ORS4.46
      {   // 0.17 ORS4.31: a color for this copy, and this part alone
        const color = el('input', { type: 'color', className: 'pc-input', value: i.color || '#9aa3ad', dataset: { instColor: i.id } });
        color.addEventListener('change', () => commitAsm(t('asm.inplace.undo_color'), () => { instById(i.id).color = color.value; }));
        out.push(el('div', { className: 'pc-block pc-props' }, ...field(t('asm.inplace.color'), color)),
          el('div', { className: 'pc-block pc-actions' },
            i.color ? btn(t('asm.inplace.color_clear'), () => commitAsm(t('asm.inplace.undo_color'), () => { delete instById(i.id).color; }), 'pc-btn btn-line btn-xs-cc', { dataset: { instColorClear: i.id } }) : null,
            btn(t('tree.search.isolate'), () => showOnly(new Set([i.id])), 'pc-btn btn-line btn-xs-cc', { dataset: { instIsolate: i.id } }),
            btn(t('asm.newpart.save_own'), () => savePartOwn(i.part), 'pc-btn btn-line btn-xs-cc', { dataset: { instSaveOwn: i.id } }),
            btn(t('asm.inplace.show_all'), () => showOnly(null), 'pc-btn btn-line btn-xs-cc', { dataset: { showAll: '1' }, disabled: !ST.asm.instances.some((x) => x.hidden) })));
      }
      out.push(el('div', { className: 'pc-block pc-props', dataset: { noPickRow: i.id } }, check(t('nopick.check'), NP.isInstNoPick(ST.asm, i.id), (v) => setNoPick(i.id, v)), el('p', { className: 'pc-note' }, NP.sourceOf(ST.asm, i.id)?.id !== i.id ? t('nopick.asm.copy_note') : t('nopick.asm.note'))));   // 0.14 MW.551
      out.push(...partLinks.instNodes(i));   // 0.14 MW.359
      out.push(...groupsUi.instNodes(i));   // 0.14 MW.366
      out.push(...(ST.pose?.instNodes(i) || []));   // 0.14 MW.455: Move point to
      out.push(...setsUi.instNodes(i));   // 0.14 MW.448
      out.push(...ST.asmTools.instSections(i));
      out.push(...mirrors.instSections(i));   // 0.14 MW.232
      out.push(...fasten.instSections(i));   // ORS4.16
      out.push(...frames.instNodes(i));   // MW.781
      out.push(el('div', { className: 'pc-block pc-actions' },
        btn(t('app.inst.edit'), () => asmEditPart(), 'pc-btn btn-plot btn-xs-cc is-primary'),
        btn(t('app.inst.insert_copy'), () => asmInsertCopy()),
        canCopyNew(i.id) ? btn(t('mw850.menu'), () => asmCopyAsNew(i.id), 'pc-btn btn-line btn-xs-cc', { dataset: { copyNewPart: i.id } }) : null,   // MW.850
        n > 0 && !i.pat && !i.mir && !i.hs && !ST.asm.framePlaces?.some((p) => p.inst === i.id) ? btn(t('mw693.menu'), () => placer.openMove(i.id), 'pc-btn btn-line btn-xs-cc', { dataset: { flushOpen: i.id } }) : null,   // 0.15: drag it onto a face
        i.mir || i.hs ? null : btn(t('mw181.menu'), () => replace.open(i.id), 'pc-btn btn-line btn-xs-cc', { dataset: { replaceOpen: i.id } }),   // 0.14 MW.181
        n > 0 && !i.mir && !i.hs ? btn(t('app.inst.make_grounded'), () => commitAsm(t('app.undo.ground'), () => { ST.asm.instances.splice(n, 1); ST.asm.instances.unshift(i); })) : null,
        i.sub || i.mir || i.hs ? null : btn(t('app.btn.remove'), () => asmDelete(), 'pc-btn btn-line btn-danger btn-xs-cc is-danger')));
    } else {
      const nameIn = el('input', { type: 'text', className: 'pc-input', id: 'pc-asm-name', value: ST.asm.name, maxLength: 120 });
      nameIn.addEventListener('change', () => { const v = nameIn.value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120); if (v) commitAsm(t('app.undo.rename_assembly'), () => { ST.asm.name = v; }); });
      out.push(el('div', { className: 'pc-props' }, ...field(t('app.props.name'), nameIn), ...fileInfoRows({ el, field, doc: ST.asm, set: (w) => commitAsm(t('mw1490.undo'), () => setDescription(ST.asm, w)) }), ...(ST.work?.rows({ el, field, doc: ST.asm }) || [])));
      out.push(el('p', { className: 'pc-note' }, t('app.asm.note')));
      out.push(...inPlaceNodes());
      if (NP.instNoPickCount(ST.asm)) out.push(el('div', { className: 'pc-block pc-actions', dataset: { noPickReset: '1' } }, el('p', { className: 'pc-note' }, t('nopick.asm.count', { n: NP.instNoPickCount(ST.asm) })), btn(t('nopick.asm.reset'), () => commitAsm(t('nopick.undo.reset'), () => NP.resetInstNoPick(ST.asm)), 'pc-btn btn-line btn-xs-cc', { dataset: { noPickResetBtn: '1' } })));   // 0.14 MW.551
      out.push(...replace.rootNodes());   // 0.14 MW.181
      out.push(...(ST.pose?.rootNodes() || []));   // MW.854: what a drag moves
      out.push(...partLinks.rootNodes());   // 0.14 MW.359
      out.push(...groupsUi.rootNodes());   // 0.14 MW.366
      out.push(...ST.cuts.rootNodes());   // MW.782
      out.push(...ST.mountUi.rootNodes());   // MW.1082
      out.push(...setsUi.rootNodes());   // 0.14 MW.448
      out.push(ST.attach.block());   // 0.15 MW.691
      for (const g of missingConfigs(ST.asm)) out.push(msg(missingText(g.pid), 'is-error'));   // 0.14 MW.245
      // ORS4.46: an assembly of many parts that nothing joins (a design opened body by body) says so once, not once per part
      const probs = ST.asmPlace?.problems || [], unjoined = probs.filter((pr) => pr.free).length;
      if (unjoined > 8) out.push(msg(t('ccsc.asm.free_many', { n: unjoined })));
      for (const pr of probs) if (!(pr.free && unjoined > 8)) out.push(msg(pr.message, pr.free ? '' : 'is-error'));
      if (ST.clashes || ST.asm.clashFilter) out.push(clashBlock());
      if (ST.asmPlace) out.push(...ST.asmTools.rootSections(), ...(ST.rest?.rootNodes() || []));
    }
    ui.propsH.textContent = head;
    swapChildren(ui.props, out);
    ST.jointMark?.sync();   // MW.1483: the mark of the joint that is open
  }

  // ORS4.4 / ORS4.6: inserting sub-assemblies, their panels, couplings and the robot export (asm-sub-ui.js)
  const asmForm = createAsmForm({ ST, el, commitAsm, rebuildAsm, asmBuilt, status, instById, highlightAsm, renderAll: () => renderAll() });   // 0.16 MW.1504
  const links = createAsmLinks({ ST, root: document.querySelector('[data-partcraft]'), el, btn, field, numInput, selectInput, check, msg, ask, status, download, commitAsm, renderAll: () => renderAll(), highlightAsm, buildPart, instById, jointById, placeBeside, fill: fillDl, stl: stlBinary, zip: zipStored });
  ST.asmLinks = links;
  ST.asmGen = createAsmGen({ ST, root: document.querySelector('[data-partcraft]'), el, btn, ask, status, commitAsm, rebuildAsm, renderAll: () => renderAll(), highlightAsm, placeBeside, buildPart,
    makeEngine: () => createEngine({ makeWorker: () => ctx.host.computeWorker(['cs-worker.js'], { name: 'PartCraft sub-assembly script' }) /* i18n-ignore: a worker's name */ }) });   // 0.16 MW.1669
  const fasten = createFasten({ ST, ui, btn, field, numInput, selectInput, check, msg, ask, status, commitAsm, instById, jointById, buildPart, asmBuilt, highlightAsm, renderAll: () => renderAll() });   // ORS4.16
  ST.fasten = fasten;
  ST.placer = createPlacer({ ST, ask, ui, btn, field, numInput, selectInput, check, msg, status, commitAsm, instById, buildPart, pickConfig, showInstances, highlightAsm, renderAll: () => renderAll(), updateTools: () => updateTools() });   // 0.14 MW.281
  const placer = ST.placer;
  ST.rest = createRestUi({ ST, el, btn, field, check, numInput, msg, status, commitAsm, renderAll: () => renderAll() });   // 0.14 MW.483
  ST.pose = createPosePull({ ST, ask, ui, btn, numInput, selectInput, check, msg, status, commitAsm, instById, showInstances, renderAll: () => renderAll(), sets: () => setsUi, select: (id) => { ST.asmSel = { kind: 'inst', id }; ST.asmHit = null; renderAll(); highlightAsm(); } /* MW.1387 */ });   // 0.14 MW.455
  const mirrors = createMirrorUi({ ST, ask, status, btn, field, numInput, selectInput, check, msg, commitAsm, instById, mateFromHit, highlightAsm, renderAll: () => renderAll() });   // 0.14 MW.232
  ST.cuts = createAsmCuts({ ST, btn, field, numInput, selectInput, check, msg, status, commitAsm, instById, mateFromHit, highlightAsm, renderAll: () => renderAll(), updateTools: () => updateTools() });   // MW.782
  ST.mountUi = createMountUi({ ST, ask, status, btn, field, numInput, selectInput, check, msg, commitAsm, instById, renderAll: () => renderAll(), highlightAsm });   // MW.1082
  ST.mirrorUi = mirrors;   // 0.14 MW.557: the sub-assembly panel offers Mirror sub-assembly
  const center = createCenter({ ST, status, btn, msg, commitAsm, instById, jointById, mateFromHit, highlightAsm, renderAll: () => renderAll(), updateTools: () => updateTools() });   // 0.14 MW.395
  ST.center = center;
  const conMarks = createAsmConnectors({ ST, el });   // 0.14 MW.370: connectors' marks while a joint is being made
  ST.originHover = conMarks.hover;   // MW.1274
  const markUi = createJointMark({ ST, btn, check, msg, status, commitAsm, instById, jointById, showInstances, renderAll: () => renderAll() });   // MW.1483
  ST.jointMark = markUi;
  const tangent = createTangent({ ST, status, check, msg, commitAsm, instById, jointById, mateFromHit, highlightAsm, renderAll: () => renderAll(), updateTools: () => updateTools() });   // MW.82
  ST.tangent = tangent;
  const frames = createFrames({ ST, status, btn, field, numInput, selectInput, check, msg, commitAsm, instById, highlightAsm, renderAll: () => renderAll(), updateTools: () => updateTools() });   // MW.781
  ST.asmFrames = frames;
  const groupsUi = createGroupsUi({ ST, btn, field, check, msg, selectInput, status, commitAsm, instById, renderAll: () => renderAll(), highlightAsm });   // 0.14 MW.366
  ST.groupsUi = groupsUi;
  const setsUi = createContactSetUi({ ST, selectInput, btn, field, check, msg, status, commitAsm, instById, renderAll: () => renderAll(), highlightAsm, THREE });   // 0.14 MW.448
  ST.contactSetUi = setsUi;
  const partLinks = createPartLinks({ ST, el, ask, status, btn, msg, commitAsm, instById, buildPart, asmBuilt, renderAll: () => renderAll(), highlightAsm, placeBeside, replace: () => replace });   // 0.14 MW.359
  ST.partLinks = partLinks;
  const replace = createReplace({ ST, ui, ask, status, btn, field, selectInput, check, msg, commitAsm, instById, jointById, buildPart, asmBuilt, highlightAsm, renderAll: () => renderAll(), updateTools: () => updateTools(), mateFromHit, f3 });   // 0.14 MW.181

  ST.clashView = createClashView({ ST, el, btn, check, selectInput, instName: (id) => instById(id)?.name || id, THREE: () => THREE, world: () => ST.asmPlace.world, shown: (w) => (ST.asmTools ? ST.asmTools.displayWorld(w) : w), showInstances: () => showInstances(), renderAll: () => renderAll(), fill: fillClashMeshes });
  return { enterAssembly, startAssembly, buildPart, rebuildAsm, asmBuilt, showInstances, highlightAsm, commitAsm, instById, jointById, asmPick, asmStartJoint, asmStartCenter: () => center.start(), placeBeside, asmInsertCopy, asmDelete, asmCheck, asmEditPart, backToAssembly, closeAssembly, saveAssembly, openAssemblyText, renderAsmTree, renderAsmFacts, renderAsmProps, invertHidden };
}
