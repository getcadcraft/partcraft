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
import { listable } from './asm-pipe-rows.js';   // 0.16: a pipe-only part has no mesh
import * as EX from './explode.js';
import { asksTangent } from './drawing-tangent.js';   // MW.1136
import { readDefaults } from './drawing-lang.js';
import { autoTableItem } from './drawing-config-table.js';
import { addItem as addSheetItem } from './drawing-items.js';
import { textWidth as tableTextWidth } from './drawing-items-draw.js';
import * as V from './vec.js';
import { frozenData, frozenInfo } from './drawing-file.js';   // 0.16 MW.1433
import { asmDims } from './asm-dims.js';   // MW.1433

const emptyData = () => ({ views: Object.fromEntries(['front', 'top', 'right', 'iso'].map((k) => [k, { visible: [], hidden: [], box: { u0: 0, v0: 0, u1: 1, v1: 1 } }])), exact: false, threads: [] });

export function mountAsmDrawing(ST, { commitAsm }) {
  const made = new WeakMap();   // MW.1433: mesh → number: a part built again is another mesh, also with as many triangles as before
  let meshes = 0, held = null;
  const meshNo = (mesh) => { if (!mesh) return 0; if (!made.has(mesh)) made.set(mesh, ++meshes); return made.get(mesh); };
  const session = {
    active: false,
    /** 0.16 MW.1433: a drawing file drawn from its snapshot (its assembly is not read, or waits for Redraw): the sheets come from what was kept. */
    get frozen() { return ST.drawfile?.frozenFor() || null; },
    get isFrozen() { return !!ST.dfile?.frozen; },
    mark: (sheets) => (ST.drawfile ? ST.drawfile.mark(sheets) : sheets),
    scene: null,
    sceneKey: '',
    get asm() { return ST.asm; },
    /** What drawing-export-ui.js sees as the part. */
    part: {
      get name() { return ST.asm?.name || ''; },
      get drawing() { return ST.asm?.drawing; },
      set drawing(v) { if (ST.asm) ST.asm.drawing = v; },
      get drawingSet() { return ST.asm?.drawingSet; },   // ORS4.42
      set drawingSet(v) { if (ST.asm) ST.asm.drawingSet = v; },
      get weldStandard() { return ST.asm?.weldStandard; },   // MW.1605
      set weldStandard(v) { if (!ST.asm) return; if (v) ST.asm.weldStandard = v; else delete ST.asm.weldStandard; },
      features: [], material: null, resolution: 0,
    },
    regen: null,
    /** A first assembly drawing is one assembly undo step; one that is there is left as it is. */
    ensure(label) {
      if (ST.asm.drawing) return false;
      const made = this.fresh();
      commitAsm(label, () => { ST.asm.drawing = made; });
      return true;
    },
    /** A new drawing of the assembly (ORS4.42: also the next one of several). */
    fresh() {
      const made = S.asmDrawingNew(ST.asm, ST.asmBuilds, ST.asmPlace.world, ST.M);
      const shown = ST.asmTools?.state?.viewId;   // an exploded view that is on screen is what the isometric view shows
      if (shown && this.explodeViews().some((v) => v.id === shown)) made.explode = shown;
      if (readDefaults().autoTable) {   // MW.1136: "New drawings start with the configuration table": the placed parts and their configurations
        made.autoTable = true;
        try { const def = autoTableItem(null, made, { bom: this.info(made).bom, measure: (x, h) => tableTextWidth(x, h) }); if (def) addSheetItem(made, def); } catch { /* the drawing is made without it */ }
      }
      return made;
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
      if (ST.dfile?.frozen) return 'frozen' + (ST.asm.drawingSet?.at ?? 0);
      return JSON.stringify([ST.asm.instances.map((i) => [i.id, i.part, ST.asmPlace?.world.get(i.id)]), Object.keys(ST.asm.parts).map((pid) => meshNo(ST.asmBuilds.get(pid)?.mesh)), this.explodeView(drawing), this.stateKey(drawing), ST.asm.cuts || 0, asksTangent(drawing)]);   // MW.782: a cut redraws the views
    },
    /** The parts placed, ready for views and balloons (made again only when something moved or changed). */
    refreshScene(drawing = ST.asm.drawing) {
      if (this.isFrozen) { this.regen = { mesh: { positions: [], indices: [] }, edges: [], faces: [], threads: [], stats: { bbox: { min: [0, 0, 0], max: [1, 1, 1] } }, results: new Map() }; return { instances: [] }; }
      const key = this.key(drawing);
      if (key !== this.sceneKey || !this.scene) {
        this.sceneKey = key;
        this.scene = S.asmScene(ST.asm, ST.asmBuilds, ST.asmPlace.world, this.shownWorld(drawing), (i, mesh) => (ST.cuts ? ST.cuts.meshFor(i, mesh) : mesh), asksTangent(drawing));
        this.regen = { mesh: this.scene.mesh, edges: [], faces: [], threads: [], stats: { bbox: this.scene.bbox }, results: new Map() };
      }
      return this.scene;
    },
    views(drawing) { return this.isFrozen ? (this.frozen ? frozenData(this.frozen) : emptyData()) : S.asmViewData(this.refreshScene(drawing), drawing, ST.M); },
    info(drawing) {
      this.refreshScene(drawing);
      if (this.isFrozen) return frozenInfo(this.frozen || { bom: [], inst: [] }, drawing);
      const v = this.explodeView(drawing);
      return { ...S.asmInfo(this.scene, ST.asm, ST.asmBuilds, drawing), trails: v ? EX.trails(v, this.centres(), 1).map((q) => q.pts) : [] };
    },
    /** MW.1433: what the dimension tools take hold of: the parts as the views last drew them (none for a drawing file drawn from its snapshot). */
    dims(drawing = ST.asm?.drawing) {
      if (this.isFrozen || !this.scene) return null;
      if (held?.scene !== this.scene || held.drawing !== drawing) held = { scene: this.scene, drawing, dims: asmDims(this.scene, drawing) };
      return held.dims;
    },
    hasInstance(id) { return this.isFrozen ? !!this.frozen?.inst.some((i) => i.id === id) : ST.asm.instances.some((i) => i.id === id); },
    partOf(id) { return (this.isFrozen ? this.frozen?.inst : ST.asm.instances)?.find((i) => i.id === id)?.part || null; },
    instanceName(id) { return (this.isFrozen ? this.frozen?.inst : ST.asm.instances)?.find((i) => i.id === id)?.name || id; },
    /** The assembly is built and has parts to draw. */
    ready: () => !!(ST.dfile?.frozen || (ST.asm && ST.asmPlace && ST.asm.instances.length && ST.asm.instances.every((i) => listable(ST.asm.parts[i.part]?.part, ST.asmBuilds.get(i.part))))),
  };
  return session;
}
