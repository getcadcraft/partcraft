/* SPDX-License-Identifier: Apache-2.0 */
/**
 * handles-ui.js: partcraft.js's 2 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountHandles(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import * as WS from './workspaces.js';
import * as P from './part.js';
import { linkOf } from './params-part.js';
import * as HM from './handle-math.js';
import { planeFrame } from './kernel.js';
import { isScriptStep, scriptHandles } from './script-feature.js';
import { copyHandles, drawCopyGhost, vecHandles } from './copy-faces-ui.js';   // 0.16 MW.1583

export function mountHandles(ctx) {
  const { ST, settings } = ctx;

  /** The base planes (0.6 PU.4): full while choosing where to sketch, or with one selected; faint (drawn, not picked) once
   *  the part has a solid; View › Base planes off hides them except while choosing where to sketch. Sketches, drawings and
   *  assemblies set their own (hidden). */
  // ---------------------------------------------------------------- drag handles (0.6 PU.2, handles.js + handle-math.js)
  // The selected feature, built, in the Design workspace: an arrow (a curved one for an angle about an axis) for each size
  // of it that no equation drives; a drag changes the part live and is one undo step at the end.
  /** 0.14 MW.187: the ring round the selected magnet pocket, colored by the wall left: green enough, amber thin, red breaks through. */
  function syncPocketRing() {
    const p = ST.mode === 'model' && ST.ws === WS.DESIGN && ST.sel?.kind === 'feature' ? ST.regen?.results.get(ST.sel.id)?.info?.pocket : null;
    ST.view?.setRing('pocket-ring', p ? { ...p.ring, color: { ok: 0x2e8b57, thin: 0xe08a00, through: 0xd02a2a }[p.state] } : null);
  }
  /** 0.16 MW.1069: the feature whose arrows show: the selected one, else (Show sizes on click) the maker of the picked face or edge. */
  function cur() {
    if (ST.sel?.kind === 'feature') { ST.sizesFor = null; return ST.sel; }   // a selected feature has its own arrows
    if (ST.sizesFor && (!settings.sizesOnClick || !P.featureById(ST.part, ST.sizesFor))) ST.sizesFor = null;   // kept over a rebuild and an undo, until another click
    return ST.sizesFor ? { kind: 'feature', id: ST.sizesFor } : null;
  }
  /** 0.16 MW.1583: the see-through copy of the selected Move face that copies. */
  function syncCopy() {
    const f = ST.mode === 'model' && ST.ws === WS.DESIGN && cur() ? P.featureById(ST.part, cur().id) : null;
    const info = f?.type === 'moveface' && f.copy ? ST.regen?.results.get(f.id)?.info?.copiedFaces || null : null;
    drawCopyGhost(ST.view, f, info);
    return info ? { f, info } : null;
  }
  function syncHandles() {
    syncPocketRing();
    const copy = syncCopy();
    if (!ST.handles) return;
    let h = null;
    let extra = [];   // 0.16 MW.1319: the second direction's and the layers' arrows of a Linear pattern (MW.1672: a move's three)
    if (ST.mode === 'model' && ST.ws === WS.DESIGN && cur() && ST.regen?.mesh) {
      const f = P.featureById(ST.part, cur().id), r = ST.regen.results.get(cur().id);
      const key = f && { extrude: 'depth', revolve: 'angle', shape: 'height' }[f.type];
      if (f?.type === 'shape') { if (key && r?.status === 'ok' && !linkOf(ST.part, f.id + '.' + key)) h = HM.shapeHandle(f, planeFrame(f.plane, ST.regen, ST.part)); }   // 0.13 MW.17: the height arrow of a Box, Cylinder or Cone
      else if (key && r?.status === 'ok' && !linkOf(ST.part, f.id + '.' + key)) {
        const sf = typeof f.sketch === 'string' ? P.featureById(ST.part, f.sketch) : null, frame = sf ? ST.regen.frames.get(sf.id) : null;
        h = f.type === 'extrude' ? HM.extrudeHandle(f, frame, sf?.sketch) : HM.revolveHandle(f, ST.regen.axes?.get(f.id), frame, sf?.sketch);
      }
    }
    if (!h && ST.mode === 'model' && ST.ws === WS.DESIGN && cur() && ST.regen?.faces) {   // 0.14 MW.355: a Draft's angle arrow on its first drafted face
      const f = P.featureById(ST.part, cur().id), r = ST.regen.results.get(cur().id);
      // i18n-ignore: face names (identifiers)
      if (f?.type === 'draft' && r?.status === 'ok') {
        const first = ST.regen.faces.find((q) => q.name === `${f.id}.draft:0`) || ST.regen.faces.find((q) => q.name?.startsWith(`${f.id}.draft:`));
        // MW.1773: the other side's angle has an arrow of its own, on the first face of that side
        const two = (r.info?.draftEdges || r.info?.draftAll)?.second, other = two && ST.regen.faces.find((q) => q.name === two);
        const made = [first && (other && first.name === two ? { ...first, second: true } : first), other && other.name !== first?.name ? { ...other, second: true } : null]
          .map((face) => face && HM.draftHandle(f, face)).filter(Boolean).filter((x, i, l) => !linkOf(ST.part, f.id + '.' + x.key) && l.findIndex((y) => y.key === x.key) === i);
        h = made[0] || null;
        if (made[1]) extra = [made[1]];
      }
    }
    if (!h && ST.mode === 'model' && ST.ws === WS.DESIGN && cur() && ST.regen?.faces) {   // 0.14 MW.540: the spacing / angle arrow of a Linear or Circular pattern
      const f = P.featureById(ST.part, cur().id), r = ST.regen.results.get(cur().id), key = f && { lpattern: 'spacing', cpattern: 'angle' }[f.type];
      if (key && r?.status === 'ok' && !f.bodies?.length && !linkOf(ST.part, f.id + '.' + key)) h = HM.patternHandle(f, ST.regen.faces, r.pattern);
    }
    if (!h && ST.mode === 'model' && ST.ws === WS.DESIGN && cur() && ST.regen?.bodies) {   // 0.15 MW.703: the arrow on a Split's cut
      const f = P.featureById(ST.part, cur().id), r = ST.regen.results.get(cur().id);
      if (f?.type === 'split' && r?.status === 'ok' && !linkOf(ST.part, f.id + '.offset')) h = HM.splitHandle(f, r.split, ST.regen.bodies);
    }
    if (!h && ST.mode === 'model' && ST.ws === WS.DESIGN && cur()) {   // 0.15 MW.735: the way out of a Slide-in pocket
      const f = P.featureById(ST.part, cur().id), way = f?.type === 'slidepocket' ? ST.regen?.results.get(f.id)?.pocket : null;
      if (way) h = { kind: 'way', id: f.id, key: 'way', base: way.o, dir: way.d, value: 0 };
    }
    if (!h && ST.mode === 'model' && ST.ws === WS.DESIGN && cur()) {   // 0.15 MW.790: the arrow of a Move face
      const f = P.featureById(ST.part, cur().id), m = f?.type === 'moveface' ? ST.regen?.results.get(f.id)?.info?.movedFace : null;
      if (m && !linkOf(ST.part, f.id + '.distance')) h = HM.movefaceHandle(f, m);
      if (m && f.dir?.v) extra = vecHandles(ST.part, f, m, { lengthStep: settings.wheelLength });   // 0.16 MW.1672: three arrows
    }
    if (!h && ST.mode === 'model' && ST.ws === WS.DESIGN && cur()) {   // 0.15 ORS4.27: the arrow of an Offset face
      const f = P.featureById(ST.part, cur().id), o = f?.type === 'offsetface' ? ST.regen?.results.get(f.id)?.info?.offsetFace : null;
      if (o && !linkOf(ST.part, f.id + '.distance')) h = HM.offsetfaceHandle(f, o, ST.offsetArm);   // ORS4.27, MW.1392: round walls too
    }
    let scaled = [];
    if (ST.mode === 'model' && ST.ws === WS.DESIGN && cur() && ST.regen?.faces) {
      const f = P.featureById(ST.part, cur().id), r = f?.type === 'lpattern' ? ST.regen.results.get(f.id) : null;
      if (r?.status === 'ok' && !f.bodies?.length) extra = HM.patternExtraHandles(f, ST.regen.faces, r.pattern).filter((x) => !linkOf(ST.part, f.id + '.' + x.key));
    }
    if (!h && ST.mode === 'model' && ST.ws === WS.DESIGN && cur()) {   // 0.16 MW.1331: the arrows of a Scale face
      const f = P.featureById(ST.part, cur().id), r = f?.type === 'scaleface' ? ST.regen?.results.get(f.id) : null;
      if (r?.status === 'ok') scaled = HM.scalefaceHandles(f, r.info?.scaled).filter((x) => !linkOf(ST.part, f.id + '.' + x.key));
    }
    ST.handles.show(copy ? copyHandles(ST.part, copy.f, copy.info, { lengthStep: settings.wheelLength, angleStep: settings.wheelAngle }) : [...(h ? [h] : []), ...extra, ...scaled, ...sizes(), ...declared()]);   // MW.1583: a copy step has its own
    ST.sizeLabels?.sync();   // 0.16 MW.1069
    ST.cutterHandles?.sync();   // 0.13 MW.56
    ST.rimHandles?.sync();   // 0.15 MW.811
    ST.deformHandles?.sync();   // 0.14 MW.288
  }

  /** MW.764: the arrows the selected script step declares; while one is dragged they sit where the dragged value puts them. */
  function declared() {
    if (!(ST.mode === 'model' && ST.ws === WS.DESIGN && ST.sel?.kind === 'feature')) return [];
    const f = P.featureById(ST.part, ST.sel.id);
    if (!isScriptStep(f) || f.suppressed || ST.regen?.results.get(f.id)?.status !== 'ok') return [];
    const d = ST.scriptDrag?.id === f.id ? ST.scriptDrag : null;
    return scriptHandles(f, d ? { ...f.inputs, [d.key]: d.v } : f.inputs).filter((h) => !linkOf(ST.part, f.id + '.' + h.key));
  }

  /** 0.15 MW.692: the arrows of the selected feature's other sizes (handle-math.js sizeHandles); a size an equation drives has none. */
  function sizes() {
    if (!(ST.mode === 'model' && ST.ws === WS.DESIGN && cur() && ST.regen?.faces)) return [];
    const f = P.featureById(ST.part, cur().id), r = f && ST.regen.results.get(f.id);
    if (!f || r?.status !== 'ok' || ((f.type === 'lpattern' || f.type === 'cpattern') && f.bodies?.length)) return [];
    const sf = f.type === 'hole' ? P.featureById(ST.part, f.sketch) : null;
    return HM.sizeHandles(f, { faces: ST.regen.faces, holeAxes: ST.regen.holeAxes?.get(f.id), frame: sf ? ST.regen.frames.get(sf.id) : null, pattern: r.pattern, sheets: ST.regen.sheets, corners: r.corners })
      .filter((h) => !linkOf(ST.part, f.id + '.' + h.key));
  }

  function syncPlanes() {
    if (!ST.view || (ST.mode !== 'model' && ST.mode !== 'pick')) return;
    const want = ST.pendingSketch || ST.sel?.kind === 'plane';
    const iso = ST.isolate?.plan();   // MW.1274: isolated, only the base planes picked
    for (const g of ST.view.planes.children) if (g.userData.plane) g.visible = !iso || iso.planes.has(g.userData.plane) || !!ST.pendingSketch;
    ST.view.setPlanesFaint(!want && !!ST.regen?.mesh);
    ST.view.setPlanesVisible(iso ? iso.planes.size > 0 || !!ST.pendingSketch : want || settings.planes);
  }

  return { syncHandles, syncPlanes };
}
