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

export function mountHandles(ctx) {
  const { ST, settings } = ctx;

  /** The base planes (0.6 PU.4): full while choosing where to sketch, or with one selected; faint (drawn, not picked) once
   *  the part has a solid; View › Base planes off hides them except while choosing where to sketch. Sketches, drawings and
   *  assemblies set their own (hidden). */
  // ---------------------------------------------------------------- drag handles (0.6 PU.2, handles.js + handle-math.js)
  // The selected Extrude (blind or both sides) or Revolve, built, its value not driven by an equation, in the Design
  // workspace: an arrow (a curved one on a Revolve) to drag; the drag changes the part live and is one undo step at the end.
  /** 0.14 MW.187: the ring round the selected magnet pocket, colored by the wall left: green enough, amber thin, red breaks through. */
  function syncPocketRing() {
    const p = ST.mode === 'model' && ST.ws === WS.DESIGN && ST.sel?.kind === 'feature' ? ST.regen?.results.get(ST.sel.id)?.info?.pocket : null;
    ST.view?.setRing('pocket-ring', p ? { ...p.ring, color: { ok: 0x2e8b57, thin: 0xe08a00, through: 0xd02a2a }[p.state] } : null);
  }
  function syncHandles() {
    syncPocketRing();
    if (!ST.handles) return;
    let h = null;
    if (ST.mode === 'model' && ST.ws === WS.DESIGN && ST.sel?.kind === 'feature' && ST.regen?.mesh) {
      const f = P.featureById(ST.part, ST.sel.id), r = ST.regen.results.get(ST.sel.id);
      const key = f && { extrude: 'depth', revolve: 'angle', shape: 'height' }[f.type];
      if (f?.type === 'shape') { if (key && r?.status === 'ok' && !linkOf(ST.part, f.id + '.' + key)) h = HM.shapeHandle(f, planeFrame(f.plane, ST.regen, ST.part)); }   // 0.13 MW.17: the height arrow of a Box, Cylinder or Cone
      else if (key && r?.status === 'ok' && !linkOf(ST.part, f.id + '.' + key)) {
        const sf = typeof f.sketch === 'string' ? P.featureById(ST.part, f.sketch) : null, frame = sf ? ST.regen.frames.get(sf.id) : null;
        h = f.type === 'extrude' ? HM.extrudeHandle(f, frame, sf?.sketch) : HM.revolveHandle(f, ST.regen.axes?.get(f.id), frame, sf?.sketch);
      }
    }
    if (!h && ST.mode === 'model' && ST.ws === WS.DESIGN && ST.sel?.kind === 'feature' && ST.regen?.faces) {   // 0.14 MW.355: a Draft's angle arrow on its first drafted face
      const f = P.featureById(ST.part, ST.sel.id), r = ST.regen.results.get(ST.sel.id);
      // i18n-ignore: face names (identifiers)
      if (f?.type === 'draft' && r?.status === 'ok' && !linkOf(ST.part, f.id + '.angle')) h = HM.draftHandle(f, ST.regen.faces.find((q) => q.name === `${f.id}.draft:0`) || ST.regen.faces.find((q) => q.name?.startsWith(`${f.id}.draft:`)));
    }
    if (!h && ST.mode === 'model' && ST.ws === WS.DESIGN && ST.sel?.kind === 'feature' && ST.regen?.faces) {   // 0.14 MW.540: the spacing / angle arrow of a Linear or Circular pattern
      const f = P.featureById(ST.part, ST.sel.id), r = ST.regen.results.get(ST.sel.id), key = f && { lpattern: 'spacing', cpattern: 'angle' }[f.type];
      if (key && r?.status === 'ok' && !f.bodies?.length && !linkOf(ST.part, f.id + '.' + key)) h = HM.patternHandle(f, ST.regen.faces, r.pattern);
    }
    ST.handles.show(h);
    ST.cutterHandles?.sync();   // 0.13 MW.56
    ST.deformHandles?.sync();   // 0.14 MW.288
  }

  function syncPlanes() {
    if (!ST.view || (ST.mode !== 'model' && ST.mode !== 'pick')) return;
    const want = ST.pendingSketch || ST.sel?.kind === 'plane';
    ST.view.setPlanesFaint(!want && !!ST.regen?.mesh);
    ST.view.setPlanesVisible(want || settings.planes);
  }

  return { syncHandles, syncPlanes };
}
