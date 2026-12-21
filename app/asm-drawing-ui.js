/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-drawing-ui.js (0.12 ORS4.14): the assembly drawing open in the sheet editor. The app stays in the assembly (saving,
 * autosave and undo are the assembly's); while a session is open the drawing tools (drawing-export-ui.js and what it mounts)
 * are shown the assembly in place of a part: its drawing is asm.drawing, its views come from the placed parts (asm-sheet.js).
 *
 *   mountAsmDrawing(ST, { commitAsm }) → session, kept as ST.asmDraw:
 *     active · open() / close() · part, regen (what the drawing tools see) · views(drawing) · info(drawing) · key()
 */
import * as S from './asm-sheet.js';
import * as EX from './explode.js';
import { asksTangent } from './drawing-tangent.js';   // MW.1136
import { readDefaults } from './drawing-lang.js';
import { autoTableItem } from './drawing-config-table.js';
import { addItem as addSheetItem } from './drawing-items.js';
import { textWidth as tableTextWidth } from './drawing-items-draw.js';
import * as V from './vec.js';

export function mountAsmDrawing(ST, { commitAsm }) {
  const session = {
    active: false,
    scene: null,
    sceneKey: '',
    get asm() { return ST.asm; },
    /** What drawing-export-ui.js sees as the part. */
    part: {
      get name() { return ST.asm?.name || ''; },
      get drawing() { return ST.asm?.drawing; },
      set drawing(v) { if (ST.asm) ST.asm.drawing = v; },
      features: [], material: null, resolution: 0,
    },
    regen: null,
    /** A first assembly drawing is one assembly undo step; one that is there is left as it is. */
    ensure(label) {
      if (ST.asm.drawing) return false;
      const made = S.asmDrawingNew(ST.asm, ST.asmBuilds, ST.asmPlace.world, ST.M);
      const shown = ST.asmTools?.state?.viewId;   // an exploded view that is on screen is what the isometric view shows
      if (shown && this.explodeViews().some((v) => v.id === shown)) made.explode = shown;
      if (readDefaults().autoTable) {   // MW.1136: "New drawings start with the configuration table": the placed parts and their configurations
        made.autoTable = true;
        try { const def = autoTableItem(null, made, { bom: this.info(made).bom, measure: (x, h) => tableTextWidth(x, h) }); if (def) addSheetItem(made, def); } catch { /* the drawing is made without it */ }
      }
      commitAsm(label, () => { ST.asm.drawing = made; });
      return true;
    },
    explodeViews: () => (ST.asm.views || []).filter((v) => v.steps.length),
    explodeView(drawing) { return this.explodeViews().find((v) => v.id === drawing?.explode) || null; },
    shownWorld(drawing) {
      const v = this.explodeView(drawing);
      return v ? EX.exploded(ST.asmPlace.world, EX.offsets(v, 1)) : ST.asmPlace.world;
    },
    centres() {
      return new Map(ST.asm.instances.map((i) => {
        const bb = ST.asmBuilds.get(i.part)?.stats?.bbox, W = ST.asmPlace.world.get(i.id);
        return [i.id, bb && W ? V.applyMat(W, [0, 1, 2].map((k) => (bb.min[k] + bb.max[k]) / 2)) : [0, 0, 0]];
      }));
    },
    /** MW.396: the states ticked on views (their ids and what they hold), so a state saved again redraws the phantom parts. */
    stateKey(drawing) {
      const ids = new Set(Object.values(drawing?.layout || {}).flatMap((l) => l.states || []));
      return [...ids].map((id) => { const s = (ST.asm.states || []).find((q) => q.id === id); return s ? [id, s.parts, s.joints] : [id]; });
    },
    /** What the views are made of: the parts, where they are, and which exploded view the isometric one shows. */
    key(drawing = ST.asm?.drawing) {
      return JSON.stringify([ST.asm.instances.map((i) => [i.id, i.part, ST.asmPlace?.world.get(i.id)]), Object.keys(ST.asm.parts).map((pid) => ST.asmBuilds.get(pid)?.mesh?.indices.length || 0), this.explodeView(drawing), this.stateKey(drawing), ST.asm.cuts || 0, asksTangent(drawing)]);   // MW.782: a cut redraws the views
    },
    /** The parts placed, ready for views and balloons (made again only when something moved or changed). */
    refreshScene(drawing = ST.asm.drawing) {
      const key = this.key(drawing);
      if (key !== this.sceneKey || !this.scene) {
        this.sceneKey = key;
        this.scene = S.asmScene(ST.asm, ST.asmBuilds, ST.asmPlace.world, this.shownWorld(drawing), (i, mesh) => ST.cuts.meshFor(i, mesh), asksTangent(drawing));
        this.regen = { mesh: this.scene.mesh, edges: [], faces: [], threads: [], stats: { bbox: this.scene.bbox }, results: new Map() };
      }
      return this.scene;
    },
    views(drawing) { return S.asmViewData(this.refreshScene(drawing), drawing, ST.M); },
    info(drawing) {
      this.refreshScene(drawing);
      const v = this.explodeView(drawing);
      return { ...S.asmInfo(this.scene, ST.asm, ST.asmBuilds, drawing), trails: v ? EX.trails(v, this.centres(), 1).map((q) => q.pts) : [] };
    },
    hasInstance: (id) => ST.asm.instances.some((i) => i.id === id),
    partOf: (id) => ST.asm.instances.find((i) => i.id === id)?.part || null,
    instanceName: (id) => ST.asm.instances.find((i) => i.id === id)?.name || id,
    /** The assembly is built and has parts to draw. */
    ready: () => !!(ST.asm && ST.asmPlace && ST.asm.instances.length && ST.asm.instances.every((i) => ST.asmBuilds.get(i.part)?.mesh)),
  };
  return session;
}
