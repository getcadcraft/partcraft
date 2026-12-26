/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketchview.js — the 2D sketch editor drawn on a canvas over the 3D view while a sketch is open.
 * Sketch coordinates map to the stage as  x = w/2 + (u − cx)·s,  y = h/2 − (v − cy)·s  — the same
 * mapping view3d.js gives its orthographic camera, so the model behind lines up.
 *
 * Tools: select (click, Shift/Ctrl+click adds, drag a point or curve — the solver keeps every
 * relation while it moves —, drag on empty space for a window, drag a dimension's label),
 * line (click, click, … chains; Esc, Enter, right click or double click ends), centerline,
 * rect, circle (centre, radius), arc (centre, start, end — follows the way the pointer turns),
 * point, dimension (click one or two items, then click where the dimension goes; type the value),
 * fillet (click a corner, type the radius), paste (startPaste: the copied geometry follows the pointer, snapping
 * to points; a click puts it down as one undo step, Esc cancels).
 * spline (fit points) / cspline (control points): click points; Enter, Esc, right click or double click ends; a click
 * on the first point closes it. trim (click the piece to remove; it shows red under the pointer), extend (click near
 * the end), offset (click a curve — its chain highlights —, click the side, type the distance; B: both sides),
 * mirror (selection, then the line to mirror about), polygon (centre, corner, sides), slot (centre, centre, width),
 * lpattern (selection, two clicks for the step, copies), cpattern (selection, centre, copies), project (click a model
 * edge: host.pickEdge(clientX, clientY) → the exact kernel's edge record, host.frame() the sketch plane). The geometry work
 * is sketch-tools.js; each tool is one undo step and says how many relations it dropped.
 * ORS4.20 (sketch-draw-curves.js): ellipse (centre, major axis end, minor radius), earc (the same, then its two ends),
 * conic (start, end, apex, then rho), tarc (a curve's end, then where the arc goes), ppattern (selection, the path, copies).
 * lpattern / cpattern / ppattern make copies that stay linked (sketch-link.js). Typed coordinates: "@", "#" or a number
 * before the first point opens a coordinate box ("x, y", "@dx, dy", "d<angle"), and a size box takes one too. A dimension
 * the sketch already fixes is added as a reference (driven) dimension, shown in brackets.
 * `autoRelations` (Settings › PartCraft, on by default): off = drawing adds no coincident / horizontal / vertical
 * relations on its own (the pointer still snaps).
 * `dimDraw` (Settings › PartCraft "Dimension as you draw", on by default; 0.6 PU.1): while a line, rectangle, circle or arc is
 * being drawn its live size shows in a box beside the pointer; typing a number fills that box (Tab: the next one — a line's
 * angle, a rectangle's height, an arc's angle after its radius), Enter draws the shape at the typed sizes and each typed size
 * becomes a driving dimension in the same undo step; leaving a box keeps its value while the pointer gives the rest. `isPad(e)` from the host: a trackpad swipe pans, a pinch zooms.
 * Snapping: end points and the origin (→ coincident), onto curves (→ point on curve), and
 * nearly horizontal / vertical lines (→ horizontal / vertical relation). 0.15 MW.738 (sketch-guides.js): a point the pointer
 * rested on gives level and plumb guides; the point placed on one is related to it (Alt holds them off).
 * freehand (0.14 MW.273, sketch-freehand-ui.js): drag a stroke; letting go makes it lines, arcs, a circle or a spline.
 * Double click a dimension to change it. Wheel zooms at the pointer; middle or right drag pans;
 * two fingers pinch and pan.
 *
 * The host owns the data: sketch(), commit(label, fn), dragStart(), dragSolve(pins), dragEnd(),
 * info() (last solve: determined, conflicts, redundant), status(msg), changed().
 */
import * as S from './sketch.js';
import * as FL from './sketch-fillet.js';   // MW.197: fillets on curves
import { fmt } from './vec.js';
import { pasteSketch } from './clipboard.js';
import * as SP from './sketch-spline.js';
import * as TL from './sketch-tools.js';
import * as FA from './face-actions.js';   // 0.14 MW.360: Project takes all the edges of a face
import { panButton, wheelFactor } from './input-mouse.js';   // 0.5 IP.3: the menu style's wheel and pan buttons
import { pointOn } from './sketch-intersect.js';
import * as Arcs from './arcs/arcs.js';
import * as SA from './sketch-arcs.js';
import * as LK from './sketch-link.js';                                    // ORS4.20
import * as DC from './sketch-draw-curves.js';                             // ORS4.20
import { namesPoint, active as commaRule } from './decimal-comma.js';   // MW.1746
import * as SHP from './sketch-draw-shapes.js';                            // 0.13 ORS4.22
import { trimAlong, strokeCrossings } from './sketch-edit.js';             // 0.13 ORS4.23: trim by dragging
import * as CV from './sketch-curves.js';                                  // ORS4.20
import * as TX from './sketch-text.js';                                    // 0.13 MW.7
import * as TF from './text-font.js';                                      // 0.13 MW.7
import { MAX_FONT_FILE, MAX_FONT_TOTAL, fontFileEntry } from './text-font-file.js';   // 0.15 MW.708
import * as BLU from './sketch-blend-ui.js';   // 0.14 MW.421
import * as BL from './sketch-block.js';   // 0.15 MW.713
import * as BKU from './sketch-block-ui.js';   // 0.14 MW.334
import * as ISU from './sketch-iso-ui.js';   // 0.15 MW.642: a U or V line of a surface
import * as FHU from './sketch-freehand-ui.js';                            // 0.14 MW.273
import * as LA from './sketch-line-arc.js';                                // 0.14 MW.465
import * as GZ from './sketch-gizmo-ui.js';   // 0.16 MW.1120: handles for Move, Copy and Rotate
import * as CB from './sketch-comb.js';                                    // 0.14 MW.535
import { analyze } from './solver.js';
import * as GD from './sketch-guides.js';   // 0.15 MW.738: guides from rested points
import { t } from './i18n.js';
import * as PU from './part-units.js';   // 0.14 MW.358
import * as GR from './sketch-grid.js';   // 0.15 MW.620: a grid in the part's unit, with snap
import { readSize } from './typed-size.js';   // 0.14 MW.164
import { mid2 as mid } from './geom-vec.js';   // shared helpers (0.11 PERF.74)

const PICK = 7, SNAP_PT = 10, SNAP_CURVE = 7;
/** A finger held this long without moving (ms, px) is a long press (0.4 S.8): right-click's or Shift+click's job. */
export const LONG_PRESS_MS = 550, LONG_PRESS_SLOP = 10;
/** Pick and snap distances grow this much for a finger (0.4 S.8): a fingertip covers ~7 mm where a pointer covers a pixel. */
export const TOUCH_REACH = 2.2;
const PICK_TOOLS = new Set(['trim', 'extend', 'offset', 'mirror']);
const TOOL_HINTS = {
  freehand: () => t('ui.sketch.hint.freehand'),   // MW.273
  rect: () => t('ui.sketch.hint.rect'),   // MW.225
  fillet: () => t('ui.sketch.fillet.pick'),   // MW.197
  blend: () => t('ui.sketch.blend.first'),   // MW.421
  surfline: () => t('ui.sketch.surfline.hint'),   // MW.642
  block: () => t('ui.sketch.block.hint'),   // MW.334
  spline: () => t('ui.sketch.hint.spline'),
  cspline: () => t('ui.sketch.hint.cspline'),
  trim: () => t('ui.sketch.hint.trim'),
  extend: () => t('ui.sketch.hint.extend'),
  offset: (ed) => (ed.toolSel.length > 1 ? t('ui.sketch.hint.offset_selected') : t('ui.sketch.hint.offset')),
  mirror: (ed) => (ed.toolSel.length ? t('ui.sketch.hint.mirror_axis') : t('ui.sketch.hint.mirror')),
  project: () => t('ui.sketch.hint.project_follow'),
  intersect: () => t('ui.sketch.intersect.hint'),
  outline: () => t('ui.sketch.outline.hint'),
  swept: () => t('ui.sketch.swept.hint'),
  text: () => t('ui.sketch.hint.text'),
  polygon: () => t('ui.sketch.hint.polygon'),
  slot: () => t('ui.sketch.hint.slot'),
  lpattern: (ed) => (ed.toolSel.length ? t('ui.sketch.hint.lpattern') : t('ui.sketch.hint.lpattern_select')),
  cpattern: (ed) => (ed.toolSel.length ? t('ui.sketch.hint.cpattern') : t('ui.sketch.hint.cpattern_select')),
};

export class SketchEditor {
  constructor(canvas, input, host) {
    this.canvas = canvas;
    this.input = input;
    this.host = host;
    this.ctx = canvas.getContext('2d');
    this.view = { cx: 0, cy: 0, s: 2 };
    this.reach = 1;   // × the pick and snap distances: TOUCH_REACH after a finger, 1 after a mouse or pen
    this.tool = 'select';
    this.sel = new Set();
    this.hover = null;
    this.step = null;           // tool in progress
    this.cursor = null;         // sketch coords
    this.snapAt = null;
    this.dimBoxes = [];
    this.glyphBoxes = [];
    this.active = false;
    this.pointers = new Map();
    this.autoRelations = true;
    this.guidePts = [];         // 0.15 MW.738: points remembered for level / plumb guides
    this.guided = [];           // where guided clicks put things, until the tool makes them
    this.rest = null;           // { id, timer }: a point the pointer is resting on
    this.noGuide = false;       // Alt held
    const run = host.commit;
    host.commit = (label, fn, ...more) => (!this.guided.length ? run(label, fn, ...more) : run(label, (sk) => {
      const before = new Set(sk.entities.filter((e) => e.type === 'point').map((e) => e.id));
      const r = fn(sk);
      GD.relateNew(sk, before, this.guided);
      return r;
    }, ...more));
    this.grid = false;          // 0.15 MW.620: the grid on the plane, spaced in the part's unit, with snap to it (Grid on the sketch bar)
    this.dimDraw = true;        // 0.6 PU.1: type sizes while drawing (Settings › PartCraft)
    this.pasteClip = null;      // { clip, label } while the paste tool runs
    this.bind();
  }

  // ---------------------------------------------------------------- geometry helpers
  get sk() { return this.host.sketch(); }
  size() { const r = this.canvas.getBoundingClientRect(); return { w: r.width, h: r.height, r }; }
  toScreen([u, v]) { const { w, h } = this.size(); return [w / 2 + (u - this.view.cx) * this.view.s, h / 2 - (v - this.view.cy) * this.view.s]; }
  toSketch(x, y) { const { w, h } = this.size(); return [this.view.cx + (x - w / 2) / this.view.s, this.view.cy - (y - h / 2) / this.view.s]; }
  local(e) { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  setView(v) { this.view = { ...v }; this.host.viewChanged(this.view); this.draw(); }

  fit() {
    const b = S.bounds(this.sk);
    const { w, h } = this.size();
    if (!b) { this.setView({ cx: 0, cy: 0, s: this.view.s }); return; }
    let x0 = Math.min(b.x0, 0), y0 = Math.min(b.y0, 0), x1 = Math.max(b.x1, 0), y1 = Math.max(b.y1, 0);
    for (const c of this.sk.constraints) {
      const g = S.CONSTRAINTS[c.type].dim ? dimGeometry(this.sk, c) : null;
      if (g && g.at) { x0 = Math.min(x0, g.at[0]); y0 = Math.min(y0, g.at[1]); x1 = Math.max(x1, g.at[0]); y1 = Math.max(y1, g.at[1]); }
    }
    const s = Math.min((w - 120) / Math.max(x1 - x0, 1e-6), (h - 120) / Math.max(y1 - y0, 1e-6));
    this.setView({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: Math.max(1e-4, Math.min(s, 1e5)) });
  }

  setTool(tool) {
    if (tool === 'intersect' || tool === 'outline') { this.takeFromPart(tool); return; }   // 0.14 MW.360: one step, then Select
    if (tool === 'swept') { this.takeSwept(); return; }   // 0.15 ORS4.24: the outline the part sweeps about the selected line
    FHU.cancel(this);   // MW.273
    this.clearGuides();   // MW.738
    if (tool !== 'paste') this.pasteClip = null;
    // mirror / patterns work on what was selected when they were chosen; offset keeps it as the chain's limit
    this.gz = null; this.gzPivot = null;   // MW.1120: the pivot goes back to the middle
    this.toolSel = ['mirror', 'lpattern', 'cpattern', 'ppattern', 'offset'].includes(tool) || SHP.SEL_TOOLS.has(tool) ? [...this.sel].filter((id) => id !== S.ORIGIN && !BL.isCopyId(id) && S.byId(this.sk, id)) : [];
    this.tool = tool;
    this.step = null;
    this.hideInput();
    if (tool !== 'select') this.sel.clear();
    this.canvas.dataset.tool = tool;
    if (tool === 'mirror' && this.toolSel.length) this.step = { axis: true };
    if (tool === 'arc') this.armArc();
    this.host.toolChanged?.(tool);
    this.host.changed();
    const hint = DC.NEW_TOOLS.has(tool) ? DC.newToolHint : SHP.TOOLS.has(tool) ? SHP.hint : TOOL_HINTS[tool];   // 0.13 ORS4.22
    if (hint) this.host.status(hint(this));
    else if (tool === 'arc' && this.arcM !== 'CSE') this.arcStatus();
    this.draw();
    if (tool === 'svgfile' && !this.svgReady) SHP.svgStart(this);   // MW.690: svgReady = the drawing is in hand (a picture parameter)   // 0.14 MW.216: the file first, from this click; then its outline follows the pointer
  }

  // ---------------------------------------------------------------- the ten ways to draw an arc (0.9 FX.137; geometry arcs/arcs.js)
  /** The method the Arc tool draws with: CSE (centre, start, a click for the end: the tool's own way) or any of arcs.js METHODS. */
  get arcM() { return this.arcMethod || 'CSE'; }
  /** Choose the method (the menu's items). Takes effect on the next arc; one being drawn is dropped. */
  setArcMethod(id) {
    if (!SA.METHOD_ORDER.includes(id)) return false;
    this.arcMethod = id;
    if (this.tool === 'arc') { this.step = null; this.hideInput(); this.armArc(); this.arcStatus(); this.draw(); }
    return true;
  }
  /** Continue has its start already: the end of the last line or arc. */
  armArc() {
    if (this.arcM !== 'CON') return;
    const from = SA.continueFrom(this.sk);
    if (!from) { this.arcMethod = 'CSE'; this.host.status(t('ui.sketch.arc.nothing_to_continue')); return; }
    this.step = { gm: 'CON', v: [], picks: [], from, dd: {} };
  }
  arcRole() { const st = this.step, m = st ? st.gm : this.arcM; return Arcs.ROLES[m][m === 'CON' ? 0 : (st ? st.v.length : 0)]; }
  arcStatus() { this.host.status(t('ui.sketch.arc.prompt.' + this.arcRole(), { method: t('ui.sketch.arc.method.' + this.arcM.toLowerCase()) })); }
  /** The arc the inputs so far and the pointer (or the typed number) make: { arc } | null. */
  arcPending(cur, typed) {
    const st = this.step;
    if (!st?.gm) return null;
    const m = st.gm, roles = Arcs.ROLES[m], i = m === 'CON' ? 0 : st.v.length, last = m === 'CON' || i === roles.length - 1;
    if (!last) return null;
    const opt = st.from ? { from: st.from } : {};
    const p = { x: cur[0], y: cur[1] };
    if (typed !== undefined && !SA.POINT_ROLES.has(roles[i])) { const r = Arcs.solve(m, [...(m === 'CON' ? [] : st.v), SA.roleToRadians(roles[i], typed)], opt); return r.arc ? r : null; }
    return Arcs.drag(m, st.v, p, opt);
  }
  /** One click (or Enter on a typed number) of a method other than CSE. */
  arcClick(sn, dd) {
    const m = this.arcM;
    const st = this.step || (this.step = { gm: m, v: [], picks: [], dd: {} });
    const roles = Arcs.ROLES[m], i = m === 'CON' ? 0 : st.v.length, role = roles[i], opt = st.from ? { from: st.from } : {};
    let val, pick = null;
    if (SA.POINT_ROLES.has(role)) {
      const prev = st.v[st.v.length - 1];
      if (prev && Math.hypot(sn.xy[0] - prev.x, sn.xy[1] - prev.y) * this.view.s < 2) return;   // the same spot twice
      val = { x: sn.xy[0], y: sn.xy[1] }; pick = sn;
    } else if (dd?.aval !== undefined) val = SA.roleToRadians(role, dd.aval);
    else val = Arcs.pointerValue(m, st.v, { x: sn.xy[0], y: sn.xy[1] }, opt);
    st.v.push(val); st.picks.push(pick); st.dd = {};
    if (m !== 'CON' && st.v.length < roles.length) { this.arcStatus(); this.draw(); return; }
    const res = Arcs.solve(m, m === 'CON' ? [val] : st.v, opt);
    if (!res.arc) {
      this.host.status(t('ui.sketch.arc.err.' + res.error));
      st.v.pop(); st.picks.pop();   // the last input again
      this.draw();
      return;
    }
    const picks = st.picks.filter(Boolean);
    if (st.from) picks.push({ xy: [st.from.x, st.from.y], ref: st.from.ref });
    const radius = m === 'SER' && dd?.aval !== undefined ? val : undefined;
    this.host.commit(t('ui.sketch.op.arc'), (sk) => { SA.addSolvedArc(sk, res.arc, picks, { auto: this.autoRelations, tangentTo: st.from?.entity, radius }); });
    this.step = null;
    this.hideInput();
    if (m === 'CON') this.armArc();   // another one on from this
    this.arcStatus();
    this.draw();
  }

  /** Run a sketch-tools.js edit as one undo step; report what it dropped. */
  runTool(label, fn, done) {
    let r = null;
    try { this.host.commit(label, (sk) => { r = fn(sk); }); } catch (err) { this.host.status(err.message); return null; }
    const extra = r && r.dropped ? ' ' + t('ui.sketch.dropped', { n: r.dropped }) : '';
    this.host.status((done ? done(r) : t('ui.sketch.done', { what: label })) + extra);
    return r;
  }

  /** Project: an edge, a corner, a face (all its edges), a reference plane, axis or point; Alt takes the outline of the whole part. */
  projectClick(e) {
    const frame = this.host.frame();
    const said = (r) => t(r.follows ? 'ui.sketch.project.done_follows' : 'ui.sketch.project.done_fixed', { kind: t('ui.sketch.project.kind.' + r.kind) }) + (r.err !== undefined ? ' ' + t('ui.sketch.project.fit_error', { mm: +r.err.toPrecision(2) }) : '');   // ORS4.20, MW.360: a free-form edge shows its fitting error
    if (e.altKey) { this.takeFromPart('outline', true); return; }
    const pk = this.host.pickProject ? this.host.pickProject(e.clientX, e.clientY) : (() => { const rec = this.host.pickEdge?.(e.clientX, e.clientY); return rec ? { kind: 'edge', rec } : null; })();
    if (!pk) {   // MW.642: no part under the click, but a surface of the Surfaces study: its U or V line
      const [x, y] = this.local(e);
      if (ISU.takeAt(this, x, y)) this.setTool('surfline'); else this.host.status(TOOL_HINTS.project(this));
      return;
    }
    const op = t('ui.sketch.op.project');
    if (pk.kind === 'edge') this.runTool(op, (sk) => TL.projectEdge(sk, frame, pk.rec), said);
    else if (pk.kind === 'vertex') this.runTool(op, (sk) => TL.projectVertex(sk, frame, pk.p, this.host.edgesNow?.()), said);
    else if (pk.kind === 'ref') this.runTool(op, (sk) => TL.projectRef(sk, frame, pk.geom, { kind: pk.geom.kind, feature: pk.feature }), said);
    else if (pk.kind === 'face') {
      this.runTool(op, (sk) => {
        const r = FA.faceOutline(sk, frame, this.host.edgesNow?.(), pk.name);
        if (!r.made) throw new Error(t('app.face.no_outline'));
        return r;
      }, (r) => t('ui.sketch.project.done_face', { n: r.made }) + (r.skipped ? ' ' + t('ui.sketch.project.face_skipped', { n: r.skipped }) : ''));
    }
  }

  /** 0.14 MW.360: Intersect (where the sketch plane cuts the part) or Outline (the part seen along the sketch's normal) as fixed curves. */
  takeFromPart(kind, stay = false) {
    const mesh = this.host.meshNow?.();
    if (!stay && this.tool !== 'select') this.setTool('select');
    if (!mesh || !mesh.indices?.length) { this.host.status(t('ui.sketch.intersect.no_part')); return; }
    const frame = this.host.frame();
    const r = this.runTool(t(kind === 'intersect' ? 'ui.sketch.op.intersect' : 'ui.sketch.op.outline'),
      (sk) => (kind === 'intersect' ? TL.addIntersect(sk, frame, mesh) : TL.addOutline(sk, frame, mesh)),
      (m) => t(kind === 'intersect' ? 'ui.sketch.intersect.done' : 'ui.sketch.outline.done', { n: m.count, mm: +m.err.toPrecision(2) }));
    if (r) { this.sel = new Set(r.made); this.host.changed(); this.draw(); }
  }

  /** 0.15 ORS4.24: the outline the part sweeps about the one selected line: fixed curves that follow the part. */
  takeSwept() {
    const mesh = this.host.meshNow?.();
    if (this.tool !== 'select') this.setTool('select');
    if (!mesh || !mesh.indices?.length) { this.host.status(t('ui.sketch.intersect.no_part')); return; }
    const lines = [...this.sel].map((id) => S.byId(this.sk, id)).filter((e) => e && e.type === 'line');
    if (lines.length !== 1) { this.host.status(t('ui.sketch.swept.pick')); return; }
    const frame = this.host.frame();
    const r = this.runTool(t('ui.sketch.op.swept'), (sk) => TL.addSwept(sk, frame, mesh, lines[0].id), (m) => t('ui.sketch.swept.done', { n: m.count, mm: +m.err.toPrecision(2) }));
    if (r) { this.sel = new Set(r.made); this.host.changed(); this.draw(); }
  }

  /** 0.14 MW.360: the model edge under the pointer, taken as a construction reference (Dimension and the relation tools pick it directly). */
  referenceFromModel(e) {
    const rec = this.host.pickEdge?.(e.clientX, e.clientY);
    if (!rec) return null;
    const r = this.runTool(t('ui.sketch.op.project'), (sk) => TL.projectEdge(sk, this.host.frame(), rec, { construction: true }), () => t('ui.sketch.dim.reference_made'));
    return r ? r.made[0] : null;
  }

  /** Paste tool: the clip (clipboard.js, kind 'sketch') follows the pointer by its middle; a click puts it down. */
  startPaste(clip, label = 'Paste') {
    this.setTool('paste');
    this.pasteClip = { clip, label };
    this.host.status(t('ui.sketch.paste.where'));
    this.draw();
  }
  /** A point id when relations are made automatically, else just the position. */
  R(sn) { return this.autoRelations && sn.ref ? sn.ref : sn.xy; }

  // ---------------------------------------------------------------- hit testing (screen px)
  /** What the selection filter lets the sketch pick: a function of 'points' | 'edges' | 'sketch' (everything while the filter is off or only says faces/bodies). */
  sketchAllows() {
    const F = this.tool === 'select' && this.selFilter?.isOn() ? this.selFilter : null;   // the other tools (dimension, trim, fillet …) pick what they need
    if (!F || !(F.has('points') || F.has('edges') || F.has('sketch'))) return () => true;
    return (k) => F.has('sketch') || F.has(k);
  }
  hitAt(x, y, { points = true, curves = true, labels = true } = {}) {
    // 0.13 MW.10: the selection filter in a sketch: Points = only the points, Edges = only the lines, arcs, circles and curves, Sketch items = all of
    // them (and the dimension labels). Faces and Bodies say nothing about a sketch, so a filter of only those leaves the sketch as it was.
    const allow = this.sketchAllows();
    points = points && allow('points'); curves = curves && allow('edges'); labels = labels && allow('sketch');
    if (labels) {
      for (const b of this.dimBoxes) if (x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2) return { kind: 'constraint', id: b.id };
      for (const b of this.glyphBoxes) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return { kind: 'constraint', id: b.id };
    }
    const sk = this.sk;
    let best = null;
    if (points) {
      for (const id of [S.ORIGIN, ...sk.entities.filter((e) => e.type === 'point').map((e) => e.id)]) {
        const [px, py] = this.toScreen(S.pointXY(sk, id));
        const d = Math.hypot(px - x, py - y);
        if (d <= PICK * this.reach + 1 && (!best || d < best.d)) best = { kind: 'entity', id, d };
      }
      { const bp = BKU.hitPoint(this, x, y, PICK * this.reach + 1); if (bp && (!best || bp.d < best.d - 0.5)) best = bp; }   // 0.15 MW.713: a point of a block copy
      if (best) return best;
    }
    if (curves) {
      const p = this.toSketch(x, y);
      for (const e of sk.entities) {
        if (e.type === 'point') continue;
        const d = curveDist(sk, e, p) * this.view.s;
        if (d <= PICK * this.reach && (!best || d < best.d)) best = { kind: 'entity', id: e.id, d };
      }
      { const bh = BKU.hit(this, p, PICK * this.reach, curveDist); if (bh && (!best || bh.d < best.d)) best = bh; }   // 0.14 MW.334: an instance is picked on its geometry
      // 0.13 MW.7: a text is picked on its letters (inside an outline, or near it)
      for (const r of sk.texts || []) {
        if (!TX.textHit(r, p, PICK * this.reach / this.view.s)) continue;
        const d = PICK * this.reach * 0.9;   // behind a line or circle that is nearer, in front of nothing
        if (!best || d < best.d) best = { kind: 'entity', id: r.id, d };
      }
    }
    return best;
  }

  /** Snap a screen point for drawing: end points / origin, then curves. */
  snap(x, y, exclude = new Set()) {
    const sk = this.sk;
    let best = null;
    for (const id of [S.ORIGIN, ...sk.entities.filter((e) => e.type === 'point').map((e) => e.id)]) {
      if (exclude.has(id)) continue;
      const q = S.pointXY(sk, id);
      const [px, py] = this.toScreen(q);
      const d = Math.hypot(px - x, py - y);
      if (d <= SNAP_PT * this.reach && (!best || d < best.d)) best = { xy: q, ref: id, d };
    }
    if (best) return best;
    const p = this.toSketch(x, y);
    for (const e of sk.entities) {
      if (e.type === 'point' || exclude.has(e.id)) continue;
      const d = curveDist(sk, e, p) * this.view.s;
      if (d <= SNAP_CURVE * this.reach && (!best || d < best.d)) best = { xy: project(sk, e, p), on: e.id, d };
    }
    if (best) return best;
    const free = this.grid ? [GR.snapTo(p[0], this.gridStep()), GR.snapTo(p[1], this.gridStep())] : p;
    const g = this.guidesOn() && GD.hit(this.guideRefs(), [x, y], SNAP_CURVE * this.reach, free);   // 0.15 MW.738: level or plumb with a rested point
    if (g) return g;
    return this.grid ? { xy: free, grid: true } : { xy: p };   // 0.15 MW.620: nothing nearer: the grid line
  }
  // ---------------------------------------------------------------- guides from rested points (0.15 MW.738)
  guidesOn() { return !this.noGuide && !GD.NO_GUIDE_TOOLS.has(this.tool); }
  guideRefs() {
    return this.guidePts.filter((id) => id === S.ORIGIN || S.byId(this.sk, id)).map((id) => { const xy = S.pointXY(this.sk, id); return { id, xy, at: this.toScreen(xy) }; });
  }
  rememberGuide(id) { this.guidePts = GD.remember(this.guidePts, id); this.draw(); }
  /** The pointer is on point `id` (or on none): it is remembered after it has rested there. */
  restOn(id) {
    if (this.rest?.id === id) return;
    clearTimeout(this.rest?.timer);
    this.rest = id ? { id, timer: setTimeout(() => { if (this.active) this.rememberGuide(id); }, GD.REST_MS) } : null;
  }
  clearGuides() { this.restOn(null); this.guidePts = []; this.guided = []; }
  drawGuides(ctx, T) {
    if (!this.guidesOn() || !this.guidePts.length) return;
    ctx.save();
    ctx.strokeStyle = T.hover; ctx.lineWidth = 1;
    ctx.setLineDash([]);
    for (const r of this.guideRefs()) { ctx.beginPath(); ctx.arc(r.at[0], r.at[1], 5, 0, Math.PI * 2); ctx.stroke(); }
    ctx.setLineDash([3, 3]);
    for (const g of this.snapAt?.guide || []) {
      const a = this.toScreen(g.from), b = this.toScreen(this.snapAt.xy), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = 24 / d;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0] + (b[0] - a[0]) * k, b[1] + (b[1] - a[1]) * k); ctx.stroke();
    }
    ctx.restore();
  }
  /** The grid's spacing now (mm): a whole step of the part's unit that keeps the lines apart on screen. */
  gridStep() { return PU.ownGrid()?.step ?? GR.stepFor(PU.current(), this.view.s); }   // 0.15 MW.620: a spacing of one's own, else from the zoom
  setGrid(on) { this.grid = !!on; this.draw(); }

  // ---------------------------------------------------------------- events
  bind() {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    c.addEventListener('wheel', (e) => {
      if (!this.active) return;
      e.preventDefault();
      const [x, y] = this.local(e);
      if (!e.ctrlKey && this.host.isPad?.(e)) {
        // trackpad: two fingers pan the sketch (a pinch arrives with ctrlKey and zooms)
        const k = e.deltaMode === 1 ? 16 : 1, v = this.view;
        this.setView({ s: v.s, cx: v.cx + e.deltaX * k / v.s, cy: v.cy - e.deltaY * k / v.s });
        return;
      }
      this.zoomAt(x, y, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : e.ctrlKey ? 0.01 : 0.0015) * (e.ctrlKey ? 1 : wheelFactor())));   // IP.3: the style's wheel
    }, { passive: false });
    // MW.225: Shift pressed or let go with the pointer still: the rectangle preview follows at once
    if (typeof window !== 'undefined') {
      for (const type of ['keydown', 'keyup']) window.addEventListener(type, (e) => { if (e.key === 'Shift') this.setShift(type === 'keydown'); }, true);
      window.addEventListener('blur', () => this.setShift(false));
    }
    // MW.738: Alt holds the guides off (and, while drawing, does not move to the browser's menu)
    if (typeof window !== 'undefined') {
      for (const type of ['keydown', 'keyup']) window.addEventListener(type, (e) => {
        if (e.key !== 'Alt' || !this.active || GD.NO_GUIDE_TOOLS.has(this.tool)) return;
        e.preventDefault();
        this.noGuide = type === 'keydown';
        if (this.snapAt && this.lastScreen) { this.snapAt = this.snap(...this.lastScreen, this.step?.exclude); this.draw(); }
      }, true);
      window.addEventListener('blur', () => { this.noGuide = false; });
    }
    c.addEventListener('pointerdown', (e) => this.down(e));
    c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', (e) => this.up(e));
    c.addEventListener('pointercancel', (e) => { if (FHU.cancel(this, e.pointerId)) this.draw(); this.pointers.delete(e.pointerId); this.drag = null; this.gz = null; this.pan = null; this.cancelLongPress(); this.longPress = null; });
    c.addEventListener('dblclick', (e) => this.dbl(e));
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); this.inputDone(true); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.inputDone(false); }
      else if (e.key === 'Tab' && this.inputTab) { e.preventDefault(); e.stopPropagation(); this.inputTab(e.shiftKey); }
    });
    this.input.addEventListener('blur', () => { if (this.inputCb && !this.inputClosing) { if (this.inputBlur) this.inputBlur(); else this.inputDone(true, true); } });
  }

  setShift(on) {
    if (this.shift === on) return;
    this.shift = on;
    if (this.active && (this.tool === 'rect' || this.tool === 'crect') && this.step) this.draw();
  }

  /** MW.225: the first corner (or centre) of the rectangle waiting for its last point, else null. */
  squareFrom() {
    if (this.tool === 'rect') return this.step?.a?.xy || null;
    if (this.tool === 'crect') return this.step?.pts?.length === 1 ? this.step.pts[0].xy : null;
    return null;
  }

  zoomAt(x, y, k) {
    const before = this.toSketch(x, y);
    const s = Math.max(1e-4, Math.min(this.view.s * k, 1e5));
    const { w, h } = this.size();
    this.setView({ s, cx: before[0] - (x - w / 2) / s, cy: before[1] + (y - h / 2) / s });
  }

  down(e) {
    if (!this.active) return;
    if (this.tool === 'freehand' && FHU.down(this, e)) return;   // MW.273
    this.reach = e.pointerType === 'touch' ? TOUCH_REACH : 1;
    const [x, y] = this.local(e);
    this.pointers.set(e.pointerId, [x, y]);
    this.canvas.setPointerCapture?.(e.pointerId);
    if (this.pointers.size === 2) {
      // pinch / two-finger pan: drop whatever the first finger began
      this.cancelLongPress();
      this.drag = null; this.box = null; this.gz = null;   // MW.1120
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      return;
    }
    if (e.button === 1 || e.button === 2) {
      if (e.button === 2 && this.tool !== 'select' && this.step && !this.step.svg) { this.finishStep(); return; }
      if (e.button === 2 && !this.step && this.offsetMenu(x, y, e)) return;   // MW.233
      if (!panButton(e.button)) return;   // IP.3: a button the style does not pan with
      this.pan = { x, y, view: { ...this.view } };
      return;
    }
    if (e.button !== 0) return;
    this.downAt = [x, y];
    this.longPress = null;
    this.noGuide = !!e.altKey;
    if (!GD.NO_GUIDE_TOOLS.has(this.tool)) { const on = this.snap(x, y, this.step?.exclude); if (on.ref) this.rememberGuide(on.ref); }   // MW.738: a touched point is remembered
    if (this.tool === 'line' && LA.down(this, e, x, y)) return;   // MW.465: press on the last point, drag: a tangent arc
    GZ.down(this, x, y);   // MW.1120: a press on a handle of Move, Copy or Rotate (a short press stays the first click)
    if (e.pointerType === 'touch') {
      const at = [x, y];
      this.longPress = { at, fired: false, timer: setTimeout(() => this.fireLongPress(at), LONG_PRESS_MS) };
    }
    if (this.tool === 'select') this.selectDown(x, y, e);
  }

  /** MW.233: a right-click on an Offset dimension: the host shows its menu (Make reference / Make driving). True when shown. */
  offsetMenu(x, y, e) {
    const h = this.hitAt(x, y, { points: false, curves: false });
    const c = h && h.kind === 'constraint' ? this.sk.constraints.find((k) => k.id === h.id) : null;
    if (!c || c.type !== 'offset' || !this.host.dimMenu) return false;
    this.pointers.delete(e.pointerId);
    this.sel.clear(); this.sel.add(c.id); this.host.changed(); this.draw();
    this.host.dimMenu(c.id, e.clientX, e.clientY);
    return true;
  }

  /** A finger held still: in a drawing tool with points placed, finish (as a right-click does); with Select, add the item under
   *  it to the selection or take it out (as Shift+click does). */
  fireLongPress(at) {
    const lp = this.longPress;
    if (!lp || lp.at !== at || !this.active || this.pointers.size !== 1) return;
    lp.fired = true;
    if (this.tool !== 'select') {
      if (!this.step) { lp.fired = false; return; }
      this.downAt = null;
      if (this.step.svg) { SHP.svgAskWidth(this, at); return; }   // 0.14 MW.216: no keyboard on a touch screen
      this.finishStep();
    } else {
      const h = this.hitAt(at[0], at[1]);
      this.drag = null; this.box = null; this.pressHit = null;
      if (h && h.kind === 'entity' && h.id !== S.ORIGIN) {
        if (this.sel.has(h.id)) this.sel.delete(h.id); else this.sel.add(h.id);
        this.host.changed();
      } else if (h) { this.sel.add(h.id); this.host.changed(); }
      this.draw();
    }
    try { navigator.vibrate?.(12); } catch { /* not allowed */ }
  }
  cancelLongPress() { if (this.longPress) { clearTimeout(this.longPress.timer); if (!this.longPress.fired) this.longPress = null; } }

  move(e) {
    if (!this.active) return;
    if (this.tool === 'freehand' && FHU.move(this, e)) return;   // MW.273
    if (e.pointerType) this.reach = e.pointerType === 'touch' ? TOUCH_REACH : 1;
    const [x, y] = this.local(e);
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, [x, y]);
    if (this.longPress && !this.longPress.fired && Math.hypot(x - this.longPress.at[0], y - this.longPress.at[1]) > LONG_PRESS_SLOP) this.cancelLongPress();
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const { w, h } = this.size();
      const k = d / (this.pinch.d || d);
      const anchor = this.toSketch(this.pinch.m[0], this.pinch.m[1]);
      const s = Math.max(1e-4, Math.min(this.view.s * k, 1e5));
      this.setView({ s, cx: anchor[0] - (m[0] - w / 2) / s, cy: anchor[1] + (m[1] - h / 2) / s });
      this.pinch = { d, m };
      return;
    }
    if (this.pan) {
      const v = this.pan.view;
      this.setView({ s: v.s, cx: v.cx - (x - this.pan.x) / v.s, cy: v.cy + (y - this.pan.y) / v.s });
      return;
    }
    if (this.lineArc && LA.move(this, x, y)) return;   // MW.465
    this.cursor = this.toSketch(x, y);
    this.shift = !!e.shiftKey;
    this.noGuide = !!e.altKey;
    this.lastScreen = [x, y];
    this.host.coords(this.cursor);
    if (this.gz && GZ.move(this, x, y, e)) return;   // MW.1120
    if (this.tool === 'select') { this.selectMove(x, y, e); return; }
    if (this.tool === 'trim' && this.downAt && (e.buttons & 1)) {   // 0.13 ORS4.23: drag across pieces to trim them all
      if (!this.trimStroke && Math.hypot(x - this.downAt[0], y - this.downAt[1]) > 6) { this.trimStroke = [this.toSketch(this.downAt[0], this.downAt[1])]; this.cancelLongPress(); }
      if (this.trimStroke) { this.trimStroke.push(this.cursor); this.draw(); return; }
    }
    const picking = PICK_TOOLS.has(this.tool) && !(this.tool === 'offset' && this.step);
    this.snapAt = this.tool === 'dimension' || picking ? null : this.snap(x, y, this.step?.exclude);
    this.restOn(!GD.NO_GUIDE_TOOLS.has(this.tool) && this.snapAt?.ref ? this.snapAt.ref : null);   // MW.738
    this.hover = this.tool === 'dimension' || this.tool === 'fillet' || this.tool === 'blend' ? this.hitAt(x, y, { labels: false })
      : picking ? this.hitAt(x, y, { labels: false, points: false }) : null;
    if (this.tool === 'dimension' || this.tool === 'project') this.host.hoverModel?.(e.clientX, e.clientY, this.tool === 'dimension' && !!this.hover);   // 0.14 MW.360: the model edge a click would take is lit
    if (this.step && this.tool === 'arc' && this.step.c && this.step.s) {
      const c = this.step.c.xy, s0 = this.step.lastAng ?? Math.atan2(this.step.s.xy[1] - c[1], this.step.s.xy[0] - c[0]);
      const a = Math.atan2(this.cursor[1] - c[1], this.cursor[0] - c[0]);
      let d = a - s0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      this.step.turn = (this.step.turn || 0) + d; this.step.lastAng = a;
    }
    this.draw();
  }

  up(e) {
    if (!this.active) return;
    if (this.tool === 'freehand' && FHU.up(this, e)) return;   // MW.273
    const [x, y] = this.local(e);
    const wasPinch = !!this.pinch;
    this.pointers.delete(e.pointerId);
    const lp = this.longPress;
    this.cancelLongPress(); this.longPress = null;
    if (lp && lp.fired) { this.downAt = null; this.drag = null; this.box = null; this.pressHit = null; return; }
    if (this.pointers.size < 2) this.pinch = null;
    if (wasPinch) { this.downAt = null; return; }
    if (this.pan) { this.pan = null; return; }
    if (e.button !== 0) return;
    if (this.lineArc && LA.up(this, x, y)) return;   // MW.465
    if ((this.gz || this.gzIgnoreUp) && GZ.up(this)) return;   // MW.1120
    if (this.tool === 'select') { this.selectUp(x, y, e); return; }
    if (this.trimStroke) {   // 0.13 ORS4.23: every piece the stroke crossed, one undo step
      const st = this.trimStroke;
      this.trimStroke = null; this.downAt = null;
      this.runTool(t('ui.sketch.op.trim'), (sk) => trimAlong(sk, st), (r) => t('ui.sketch.trim.dragged', { n: r.trimmed }));
      this.hover = null;
      this.draw();
      return;
    }
    if (!this.downAt) return;
    this.downAt = null;
    this.click(x, y, e);
  }

  dbl(e) {
    if (!this.active) return;
    const [x, y] = this.local(e);
    if ((this.tool === 'line' || this.tool === 'spline' || this.tool === 'cspline') && this.step) { this.finishStep(); return; }
    const h = this.hitAt(x, y, { points: false, curves: false });
    if (h && h.kind === 'constraint') {
      const c = this.sk.constraints.find((k) => k.id === h.id);
      if (c && S.CONSTRAINTS[c.type].dim) this.editDimension(c.id);
    }
  }

  key(e) {
    if (!this.active) return false;
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const k = e.key;
    if (this.step?.svg && !this.inputCb && SHP.svgKey(this, e)) return true;   // 0.14 MW.216: placing an SVG
    if (k === 'Escape') {
      if (this.gz && GZ.cancel(this)) { this.draw(); return true; }   // MW.1120: a handle held is put back, the tool stays
      if (LA.cancel(this)) { this.draw(); return true; }   // MW.465: only the arc being dragged
      if (FHU.cancel(this)) { this.draw(); return true; }   // MW.273: only the stroke being drawn
      if (this.inputCb) { this.inputDone(false); return true; }
      if (this.step && (DC.NEW_TOOLS.has(this.tool) || SHP.TOOLS.has(this.tool) || ['fillet', 'blend', 'offset', 'mirror', 'polygon', 'slot', 'lpattern', 'cpattern'].includes(this.tool))) { this.step = null; this.host.status(''); this.draw(); }
      else if (this.step) { this.finishStep(); } else if (this.tool !== 'select') this.setTool('select'); else if (this.sel.size) { this.sel.clear(); this.host.changed(); this.draw(); } else return false;
      return true;
    }
    if (this.gz && GZ.typedKey(this, e)) return true;   // MW.1120: a number typed with a handle held
    if (k === 'Enter' && (this.step || this.tool === 'mirror')) { this.finishStep(); return true; }
    if ((k === 'Delete' || k === 'Backspace') && this.sel.size) { this.deleteSelection(); return true; }
    if (this.tool === 'offset' && k.toLowerCase() === 'b') { this.offsetBoth = !this.offsetBoth; this.host.status(this.offsetBoth ? t('ui.sketch.offset.both_on') : t('ui.sketch.offset.both_off')); this.draw(); return true; }
    if ((/^[0-9.(]$/.test(k) || (k === ',' && commaRule()) || (k === '-' && this.step?.gm)) && this.ddStart(k)) return true;   // 0.6 PU.1: a size typed while drawing
    // ORS4.20: a coordinate typed while drawing ("@", "#" at any point; a number or "-" where there is no size to type)
    if (DC.POINT_TOOLS.has(this.tool) && !this.inputCb && (k === '@' || k === '#' || ((/^[0-9.-]$/.test(k) || (k === ',' && commaRule())) && !this.ddFields()))) { DC.openCoordBox(this, k); return true; }
    if (k.toLowerCase() === LA.KEY && !e.shiftKey && !this.inputCb && LA.toggle(this)) return true;   // MW.465: A and L pick tools, so G
    const tools = { l: 'line', n: 'centerline', r: 'rect', c: 'circle', a: 'arc', p: 'point', d: 'dimension', f: 'fillet', s: 'select', b: 'spline', t: 'trim', e: 'extend', o: 'offset', m: 'mirror' };
    if (tools[k.toLowerCase()] && !e.shiftKey) { this.setTool(tools[k.toLowerCase()]); return true; }
    if (k.toLowerCase() === 'q') { this.toggleConstruction(); return true; }
    return false;
  }

  // ---------------------------------------------------------------- select tool
  selectDown(x, y, e) {
    const h = this.hitAt(x, y);
    this.drag = null;
    if (h && h.kind === 'constraint') {
      const c = this.sk.constraints.find((k) => k.id === h.id);
      if (c && S.CONSTRAINTS[c.type].dim && this.dimBoxes.some((b) => b.id === c.id)) this.drag = { kind: 'label', id: c.id, start: [x, y], moved: false };
      this.pressHit = h;
      return;
    }
    this.pressHit = h;
    if (h && h.kind === 'entity' && h.id !== S.ORIGIN) {
      const sk = this.sk;
      const e0 = S.byId(sk, h.id);
      const at = this.toSketch(x, y);
      const pins = new Map();
      const tr0 = !e0 && TX.textById(sk, h.id);
      const copy = BL.instOfId(sk, h.id);   // 0.15 MW.713: dragging a part of a block copy drags the whole copy
      if (copy) { pins.set(copy.at, S.pointXY(sk, copy.at)); this.drag = { kind: 'geom', id: h.id, pins, from: at, start: [x, y], moved: false }; }
      else if (tr0) this.drag = { kind: 'text', id: h.id, from: at, orig: [tr0.x, tr0.y], start: [x, y], moved: false };   // 0.13 MW.7: drag a text
      else if (e0.type === 'point') pins.set(e0.id, [e0.x, e0.y]);
      else if (e0.type === 'circle' && this.nearCircleEdge(e0, at)) this.drag = { kind: 'radius', id: e0.id, start: [x, y], moved: false };
      // ORS4.20: an ellipse taken by the ends of its minor axis changes its minor radius
      else if (e0.type === 'ellipse' && Math.abs(Math.sin(CV.ellipseAngle(S.ellipseOf(sk, e0), at))) > 0.92) this.drag = { kind: 'radius', id: e0.id, start: [x, y], moved: false };
      else for (const p of S.pointsOf(e0)) pins.set(p, S.pointXY(sk, p));
      if (!this.drag) this.drag = { kind: 'geom', id: h.id, pins, from: at, start: [x, y], moved: false };
    } else if (!h) {
      this.box = { a: [x, y], b: [x, y], add: e.shiftKey || e.ctrlKey || e.metaKey || !!this.host.addMode?.() };
    }
  }

  nearCircleEdge(c, p) { const ce = S.pointXY(this.sk, c.c); return Math.abs(Math.hypot(p[0] - ce[0], p[1] - ce[1]) - c.r) * this.view.s < PICK * this.reach; }

  selectMove(x, y) {
    if (this.drag) {
      const d = this.drag;
      if (!d.moved && Math.hypot(x - d.start[0], y - d.start[1]) < 3) return;
      if (!d.moved) { d.moved = true; this.host.dragStart(d.kind === 'label' ? t('ui.sketch.op.move_dimension') : d.kind === 'text' ? t('ui.sketch.op.text_move') : t('ui.sketch.op.drag')); }
      const p = this.toSketch(x, y);
      if (d.kind === 'text') { const r = TX.textById(this.sk, d.id); if (r) { r.x = d.orig[0] + p[0] - d.from[0]; r.y = d.orig[1] + p[1] - d.from[1]; } this.draw(); return; }
      if (d.kind === 'label') { const c = this.sk.constraints.find((k) => k.id === d.id); if (c) setLabel(this.sk, c, p); this.draw(); return; }
      if (d.kind === 'radius') {
        const c = S.byId(this.sk, d.id), ce = S.pointXY(this.sk, c.c);
        this.host.dragSolve(null, new Map([[d.id, c.type === 'ellipse' ? Math.abs(CV.ellipseLocal(S.ellipseOf(this.sk, c), p)[1]) : Math.hypot(p[0] - ce[0], p[1] - ce[1])]]));
        this.draw();
        return;
      }
      const dx = p[0] - d.from[0], dy = p[1] - d.from[1];
      const pins = new Map([...d.pins].map(([id, q]) => [id, [q[0] + dx, q[1] + dy]]));
      this.host.dragSolve(pins, null);
      this.draw();
      return;
    }
    if (this.box) { this.box.b = [x, y]; this.draw(); return; }
    const h = this.hitAt(x, y);
    const key = h ? h.kind + h.id : null;
    if (key !== (this.hover ? this.hover.kind + this.hover.id : null)) { this.hover = h; this.draw(); }
  }

  selectUp(x, y, e) {
    const add = e.shiftKey || e.ctrlKey || e.metaKey || !!this.host.addMode?.();
    if (this.drag && this.drag.moved) { this.drag = null; this.host.dragEnd(); this.draw(); return; }
    this.drag = null;
    if (this.box) {
      const b = this.box; this.box = null;
      if (Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) > 4) {
        if (!b.add) this.sel.clear();
        const p0 = this.toSketch(Math.min(b.a[0], b.b[0]), Math.max(b.a[1], b.b[1])), p1 = this.toSketch(Math.max(b.a[0], b.b[0]), Math.min(b.a[1], b.b[1]));
        const inside = (q) => q[0] >= p0[0] && q[0] <= p1[0] && q[1] >= p0[1] && q[1] <= p1[1];
        const allow = this.sketchAllows();   // 0.13 MW.10: the selection filter
        for (const en of this.sk.entities) {
          if (!allow(en.type === 'point' ? 'points' : 'edges')) continue;
          const bb = entityBox(this.sk, en);
          if (inside([bb.x0, bb.y0]) && inside([bb.x1, bb.y1])) this.sel.add(en.id);
        }
        for (const r of allow('sketch') ? this.sk.texts || [] : []) { const bb = TX.textBox(r); if (bb && inside([bb.x0, bb.y0]) && inside([bb.x1, bb.y1])) this.sel.add(r.id); }   // 0.13 MW.7
        this.host.changed(); this.draw();
        return;
      }
    }
    const h = this.pressHit;
    this.pressHit = null;
    if (!h) { if (!add) this.sel.clear(); }
    else if (add) { if (this.sel.has(h.id)) this.sel.delete(h.id); else this.sel.add(h.id); }
    else { this.sel.clear(); this.sel.add(h.id); }
    this.host.changed(); this.draw();
  }

  // ---------------------------------------------------------------- drawing tools
  click(x, y, e) {
    const tl = this.tool;
    // sizes typed for this shape, then a click instead of Enter: the click gives only the direction (0.6 PU.1)
    if (!e?.ddPoint && this.step?.dd && Object.keys(this.step.dd).length && ['line', 'centerline', 'rect', 'circle', 'arc'].includes(tl)) { this.cursor = this.toSketch(x, y); this.snapAt = null; this.click(x, y, { ddPoint: this.ddPoint() }); return; }
    // a shape drawn from typed sizes (0.6 PU.1) lands exactly where they put it: no snapping
    const sn = e?.ddPoint ? { xy: e.ddPoint, ref: e.ref || null, on: null, dd: true } : tl === 'dimension' || tl === 'fillet' || tl === 'blend' || tl === 'ppattern' ? null : this.snap(x, y, this.step?.exclude);
    if (sn && DC.POINT_TOOLS.has(tl)) this.lastPt = [...sn.xy];   // ORS4.20: where a typed "@" counts from
    if (!this.step) this.guided = [];
    if (sn?.guide && this.autoRelations) this.guided.push({ xy: sn.xy, links: sn.guide });   // MW.738: related once the point exists
    const dd = sn?.dd ? { ...(this.step?.dd || {}) } : null;
    // MW.225: Shift at the click that finishes a rectangle: a square (a snapped point only stays tied when the corner lands on it)
    const from = e?.shiftKey && sn && !sn.dd ? this.squareFrom() : null;
    let square = null;
    if (from) {
      const c = S.squareCorner(from, sn.xy), on = Math.hypot(c[0] - sn.xy[0], c[1] - sn.xy[1]) * this.view.s < 0.5;
      const first = this.step.a || this.step.pts[0];
      square = { xy: c, square: true, ...(on && !(first.ref || first.on) ? { ref: sn.ref, on: sn.on } : {}) };
    }
    if (tl === 'paste' && this.pasteClip) {
      const { clip, label } = this.pasteClip;
      const d = [sn.xy[0] - clip.anchor[0], sn.xy[1] - clip.anchor[1]];
      let made = null;
      this.host.commit(label, (sk) => { made = pasteSketch(sk, clip, d); });
      this.setTool('select');
      if (made) { this.sel = new Set(made.ids); this.host.pasted?.(label, clip, made); }
      this.host.changed();
      this.draw();
      return;
    }
    if (DC.NEW_TOOLS.has(tl)) { DC.newToolClick(this, x, y, sn); return; }   // ORS4.20
    if (SHP.TOOLS.has(tl)) { SHP.click(this, x, y, square || sn); return; }   // 0.13 ORS4.22
    if (tl === 'text') { this.placeText(sn.xy); return; }   // 0.13 MW.7
    if (tl === 'point') {
      this.host.commit(t('ui.sketch.op.point'), (sk) => { const id = S.addPoint(sk, ...sn.xy); this.joinSnap(sk, id, sn); });
      return;
    }
    if (tl === 'line' && this.step?.arc && !dd) { LA.place(this, sn); return; }   // MW.465
    if (tl === 'line' || tl === 'centerline') {
      if (!this.step) { this.step = { a: sn }; this.ddHint(); this.draw(); return; }
      const a = this.step.a;
      const { b, hv } = dd ? { b: sn, hv: this.step.ddHv || null } : this.hvSnap(a, sn);
      if (Math.hypot(b.xy[0] - a.xy[0], b.xy[1] - a.xy[1]) * this.view.s < 2 && !dd) return;
      if (b.guide && b.xy !== sn.xy) this.guided.push({ xy: b.xy, links: b.guide });   // MW.738: the line's own H / V moved the other coordinate
      let made = null;
      this.host.commit(tl === 'line' ? t('ui.sketch.op.line') : t('ui.sketch.op.centerline'), (sk) => {
        made = S.addLine(sk, this.R(a), this.R(b), { construction: tl === 'centerline' });
        if (!a.ref) this.joinSnap(sk, made.p1, a);
        if (!b.ref) this.joinSnap(sk, made.p2, b);
        if (hv) try { S.addConstraint(sk, hv, [made.id]); } catch { /* already implied */ }
        if (dd?.len !== undefined) this.ddDim(sk, 'distance', [made.id], dd.len);
      });
      if (tl === 'line' && made && !b.ref) { this.step = { a: { xy: S.pointXY(this.sk, made.p2), ref: made.p2 }, exclude: new Set([made.id, made.p2]), back: this.step }; this.host.status(t('ui.sketch.linearc.hint')); if (dd) this.ddHint(); }
      else this.step = null;
      this.draw();
      return;
    }
    if (tl === 'rect') {
      if (!this.step) { this.step = { a: sn }; this.ddHint(); if (!this.dimDraw) this.host.status(t('ui.sketch.hint.square')); this.draw(); return; }
      const a = this.step.a, b = square || sn;
      if (!dd && (Math.abs(b.xy[0] - a.xy[0]) * this.view.s < 3 || Math.abs(b.xy[1] - a.xy[1]) * this.view.s < 3)) return;
      this.host.commit(t('ui.sketch.op.rectangle'), (sk) => {
        const r = S.addRect(sk, a.xy, b.xy, { square: !!square });
        const l0 = S.byId(sk, r.lines[0]), l2 = S.byId(sk, r.lines[2]);
        if (a.ref || a.on) this.joinSnap(sk, l0.p1, a, true);
        if (b.ref || b.on) this.joinSnap(sk, l2.p1, b, true);
        if (dd?.w !== undefined) this.ddDim(sk, 'distance', [r.lines[0]], dd.w);
        if (dd?.h !== undefined) this.ddDim(sk, 'distance', [r.lines[1]], dd.h);
      });
      this.step = null;
      return;
    }
    if (tl === 'circle') {
      if (!this.step) { this.step = { c: sn }; this.ddHint(); this.draw(); return; }
      const c = this.step.c;
      const r = dd?.d !== undefined ? dd.d / 2 : Math.hypot(sn.xy[0] - c.xy[0], sn.xy[1] - c.xy[1]);
      if (r * this.view.s < 2 && !dd) return;
      this.host.commit(t('ui.sketch.op.circle'), (sk) => { const m = S.addCircle(sk, this.R(c), r); if (!c.ref) this.joinSnap(sk, m.c, c); if (dd?.d !== undefined) this.ddDim(sk, 'diameter', [m.id], dd.d); });
      this.step = null;
      return;
    }
    if (tl === 'arc' && this.arcM !== 'CSE') { this.arcClick(sn, dd); return; }
    if (tl === 'arc') {
      if (!this.step) { this.step = { c: sn }; this.ddHint(); this.draw(); return; }
      if (!this.step.s) {
        if (Math.hypot(sn.xy[0] - this.step.c.xy[0], sn.xy[1] - this.step.c.xy[1]) * this.view.s < 2 && !dd) return;
        this.step.s = sn; this.step.turn = 0; this.step.lastAng = null;
        if (dd?.r !== undefined) this.step.rTyped = dd.r;   // its radius dimension comes with the arc
        this.step.dd = {}; this.ddHint(); this.draw(); return;
      }
      const { c, s, rTyped } = this.step;
      const cw = (this.step.turn || 0) < 0;
      this.host.commit(t('ui.sketch.op.arc'), (sk) => {
        const m = cw ? S.addArc(sk, this.R(c), this.R(sn), this.R(s)) : S.addArc(sk, this.R(c), this.R(s), this.R(sn));
        if (!c.ref) this.joinSnap(sk, m.c, c);
        if (rTyped !== undefined) this.ddDim(sk, 'radius', [m.id], rTyped);
      });
      this.step = null;
      return;
    }
    if (tl === 'spline' || tl === 'cspline') { this.splineClick(x, y, sn); return; }
    if (tl === 'trim' || tl === 'extend') {
      const h = this.hitAt(x, y, { labels: false, points: false });
      if (!h) { this.host.status(TOOL_HINTS[tl](this)); return; }
      const at = this.toSketch(x, y);
      if (tl === 'trim') this.runTool(t('ui.sketch.op.trim'), (sk) => TL.trim(sk, h.id, at), (r) => (r.removed === 'curve' ? t('ui.sketch.trim.whole') : t('ui.sketch.trim.done')));
      else this.runTool(t('ui.sketch.op.extend'), (sk) => TL.extend(sk, h.id, at), () => t('ui.sketch.extend.done'));
      this.hover = null;
      this.draw();
      return;
    }
    if (tl === 'offset') { this.offsetClick(x, y); return; }
    if (tl === 'project') { this.projectClick(e); return; }
    if (tl === 'surfline') { ISU.click(this, x, y); return; }   // MW.642
    if (tl === 'mirror') { this.mirrorClick(x, y); return; }
    if (tl === 'polygon') {
      if (!this.step) { this.step = { c: sn }; this.host.status(t('ui.sketch.polygon.corner')); this.draw(); return; }
      const c = this.step.c;
      if (Math.hypot(sn.xy[0] - c.xy[0], sn.xy[1] - c.xy[1]) * this.view.s < 3) return;
      const v = sn.xy;
      this.step = null;
      this.askValue([x, y], this.polySides || 6, t('ui.sketch.polygon.sides'), (n) => {
        if (!Number.isInteger(n) || n < 3 || n > 64) { this.host.status(t('ui.sketch.polygon.bad_sides')); return; }
        this.polySides = n;
        this.runTool(t('ui.sketch.op.polygon'), (sk) => {
          const r = TL.addPolygon(sk, c.xy, v, n);
          if (c.ref && this.autoRelations) S.addConstraint(sk, 'coincident', [S.byId(sk, r.circle).c, c.ref]);
          return r;
        }, () => t('ui.sketch.polygon.done', { n }));
      }, null, 'count');
      this.draw();
      return;
    }
    if (tl === 'slot') {
      if (!this.step) { this.step = { a: sn }; this.host.status(t('ui.sketch.slot.other_end')); this.draw(); return; }
      if (!this.step.b) { if (Math.hypot(sn.xy[0] - this.step.a.xy[0], sn.xy[1] - this.step.a.xy[1]) * this.view.s < 3) return; this.step.b = sn; this.host.status(t('ui.sketch.slot.width')); this.draw(); return; }
      const { a, b } = this.step;
      this.step = null;
      const w = 2 * lineDist(sn.xy, a.xy, b.xy);
      this.runTool(t('ui.sketch.op.slot'), (sk) => {
        const r = TL.addSlot(sk, a.xy, b.xy, w);
        if (this.autoRelations) for (const [q, cId] of [[a, r.centres[0]], [b, r.centres[1]]]) if (q.ref) S.addConstraint(sk, 'coincident', [cId, q.ref]);
        return r;
      }, () => t('ui.sketch.slot.done', { w: fmt(w, 2) }));
      return;
    }
    if (tl === 'lpattern' || tl === 'cpattern') {
      const ids = this.toolSel;
      if (!ids.length) { this.host.status(TOOL_HINTS[tl](this)); return; }
      const ask = (label, done) => this.askValue([x, y], tl === 'cpattern' ? 6 : 3, t('ui.sketch.pattern.copies'), (n) => {
        if (!Number.isInteger(n) || n < 2 || n > 200) { this.host.status(t('ui.sketch.pattern.bad_copies')); return; }
        this.runTool(label, (sk) => done(sk, n), () => t('ui.sketch.pattern.done_linked', { n }));
      }, null, 'count');
      // ORS4.20: the copies stay linked to the originals; a centre clicked on a point follows that point
      if (tl === 'cpattern') { const c = sn.ref && this.autoRelations ? sn.ref : sn.xy; ask(t('ui.sketch.op.cpattern'), (sk, n) => LK.addPattern(sk, ids, { kind: 'circular', count: n, center: c, angle: 360 })); return; }
      if (!this.step) { this.step = { a: sn }; this.host.status(t('ui.sketch.pattern.first_copy')); this.draw(); return; }
      const a = this.step.a;
      this.step = null;
      const d = [sn.xy[0] - a.xy[0], sn.xy[1] - a.xy[1]];
      if (Math.hypot(...d) * this.view.s < 3) return;
      ask(t('ui.sketch.op.lpattern'), (sk, n) => LK.addPattern(sk, ids, { kind: 'linear', count: n, step: d }));
      return;
    }
    if (tl === 'dimension') { this.dimensionClick(x, y, e); return; }
    if (tl === 'fillet') this.filletClick(x, y);
    if (tl === 'blend') BLU.click(this, x, y);   // MW.421
    if (tl === 'block') BKU.click(this, x, y, sn);   // MW.334
  }

  /** Sketch fillet: a click on a corner point, or one on each of two curves (0.14 MW.197; geometry sketch-fillet.js). */
  filletClick(x, y) {
    const sk = this.sk, st = this.step?.fillet, at = this.toSketch(x, y);
    const len = (e) => { const p = S.endsOf(e).map((id) => S.pointXY(sk, id)); return e.type === 'circle' || e.type === 'ellipse' ? e.r : Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]); };
    const ask = (curves, scr, run) => this.askValue(scr, niceNumber(Math.min(...curves.map(len)) / 5), t('ui.sketch.fillet.radius'), (v) => { this.runTool(t('ui.sketch.op.fillet'), (s2) => run(s2, v)); this.draw(); }, null, 'length');
    if (!st) {
      const h = this.hitAt(x, y, { labels: false, curves: false });
      const ends = h ? FL.curvesAt(sk, h.id) : [];
      // two lines at the corner are rounded as ever, whatever else ends there
      const two = ends.filter((q) => q.e.type === 'line');
      const pair = (two.length === 2 ? two : ends).map((q) => q.e);
      if (pair.length > 2) { this.host.status(t('model.sketch_fillet.many')); return; }
      if (pair.length === 2) {
        const [a, b] = pair, corner = S.pointXY(sk, h.id);
        ask(pair, this.toScreen(corner), two.length === 2 ? (s2, v) => ({ ...S.filletCorner(s2, h.id, v), dropped: 0 }) : (s2, v) => FL.filletCurves(s2, a.id, b.id, v, { corner }));
        return;
      }
    }
    const c = this.hitAt(x, y, { labels: false, points: false }), e = c && S.byId(sk, c.id);
    if (!e) { this.host.status(t(st ? 'ui.sketch.fillet.second' : 'ui.sketch.fillet.pick')); return; }
    if (!FL.filletable(e)) { this.host.status(t('model.sketch_fillet.kind')); return; }
    if (!st) { this.step = { fillet: { id: e.id, at } }; this.host.status(t('ui.sketch.fillet.second')); this.draw(); return; }
    if (e.id === st.id) { this.host.status(t('model.sketch_fillet.same_curve')); return; }
    this.step = null;
    ask([S.byId(sk, st.id), e], [x, y], (s2, v) => FL.filletCurves(s2, st.id, e.id, v, { atA: st.at, atB: at }));
    this.draw();
  }

  // ---------------------------------------------------------------- text (0.13 MW.7; text-font.js, sketch-text.js)
  /** The Text tool's click: a new text at `at` with the last words' settings; its font loads first (once). */
  async placeText(at) {
    const d = this.textDefaults || (this.textDefaults = { text: 'Text', font: 'sans', size: niceNumber(36 / this.view.s), bold: false, italic: false, align: 'left', angle: 0, kern: true });
    let got;
    this.host.status(t('ui.sketch.text.loading'));
    try { got = await TF.resolveText(d); } catch (err) { this.host.status(err.message); return; }
    let id = null;
    const r = this.runTool(t('ui.sketch.op.text'), (sk) => { id = TF.addText(sk, { ...d, ...got.fields, x: at[0], y: at[1] }, got.font).id; if (got.fontFile) this.host.keepFontFile?.(got.fontFile); return { id }; }, (res) => t('ui.sketch.text.added', { id: res.id }));
    if (!r) return;
    this.sayFont(got);
    this.setTool('select');
    this.sel.add(id);
    this.host.changed();
    this.draw();
  }

  /** MW.655: say what the font fallback did (a computer font that is not here was replaced). */
  sayFont(got) {
    if (got?.missing) this.host.status(t('ui.sketch.text.font_fallback', { name: got.missing, fallback: TF.BUNDLED[got.fields.font].name }));
  }

  /** Change a text from the panel: fields = text, font, family, bold, italic, size, x, y, angle, align. Loads the font when the letters change. */
  async editText(id, changes) {
    const rec = TX.textById(this.sk, id);
    if (!rec) return null;
    this.tryTextFont(id, null);   // MW.1118: a try showing is cleared before the choice is made
    if (Object.entries(changes).every(([k, v]) => (k === 'bold' || k === 'italic' || k === 'kern' || k === 'tabular' ? !!rec[k] === !!v : k === 'tracking' ? (rec.tracking || 0) === v : k === 'stencil' ? JSON.stringify(rec.stencil || null) === JSON.stringify(v || null) : k === 'family' ? (rec.family || '') === v : k === 'file' ? (rec.file || '') === v : rec[k] === v))) return {};   // nothing changed: no empty undo step
    let got = null, all = changes;
    if (Object.keys(changes).some((k) => !['x', 'y', 'angle', 'stencil'].includes(k))) {   // the letters are set again: load their font
      const next = { font: rec.font, family: rec.family || '', file: rec.file || '', fileName: rec.fileName || '', bold: !!rec.bold, italic: !!rec.italic, ...changes };
      try { got = await TF.resolveText(next); } catch (err) { this.host.status(err.message); this.host.changed(); return null; }
      all = { ...changes, ...got.fields };
    }
    const res = this.runTool(t('ui.sketch.op.text_edit'), (sk) => { TF.changeText(sk, id, all, got?.font); if (got?.fontFile) this.host.keepFontFile?.(got.fontFile); return {}; }, () => t('ui.sketch.text.updated'));
    if (res) this.sayFont(got);
    if (res) { const r = TX.textById(this.sk, id); this.textDefaults = { ...(this.textDefaults || {}), text: r.text, font: r.font, family: r.family || '', file: r.file || '', fileName: r.fileName || '', size: r.size, bold: !!r.bold, italic: !!r.italic, align: r.align, angle: 0, kern: !!r.kern, tracking: r.tracking || 0, tabular: !!r.tabular }; this.draw(); }
    return res;
  }

  /** 0.16 MW.1118: show a font the list is on, drawn on the text in the view, with nothing written (no undo step, the part is not marked
   *  changed, the sketch object is untouched, the 3D profile is not rebuilt). changes = font fields as the list gives them, or null to
   *  clear. The font is made after 250 ms with no newer call; a call that is out of date when its font arrives is dropped. */
  tryTextFont(id, changes) {
    const n = (this.textTryN = (this.textTryN || 0) + 1);
    clearTimeout(this.textTryTimer);
    const rec = changes && TX.textById(this.sk, id);
    if (!rec) { if (this.textTry) { this.textTry = null; this.draw(); } return; }
    const same = Object.entries(changes).every(([k, v]) => (k === 'family' ? (rec.family || '') === v : k === 'file' ? (rec.file || '') === v : k === 'fileName' ? true : rec[k] === v));
    if (same) { if (this.textTry) { this.textTry = null; this.draw(); } return; }   // the row of the font already in use
    const sk = this.sk;
    this.textTryTimer = setTimeout(async () => {
      const next = { font: rec.font, family: rec.family || '', file: rec.file || '', fileName: rec.fileName || '', bold: !!rec.bold, italic: !!rec.italic, ...changes };
      const stale = () => n !== this.textTryN || sk !== this.sk || !TX.textById(sk, id);
      const fail = () => {
        const name = changes.fileName || changes.family || (TF.BUNDLED[changes.font] || {}).name || changes.font || '';
        const said = (this.textTrySaid ||= new Set());
        if (!said.has(name)) { said.add(name); this.host.status(t('ui.sketch.text.try_failed', { name })); }
      };
      let got;
      try { got = await TF.resolveText(next); } catch { if (!stale()) fail(); return; }
      if (stale()) return;
      if (got.missing) { fail(); return; }
      let copy;
      try { copy = TF.previewText(sk, id, { ...changes, ...got.fields }, got.font); } catch { if (!stale()) fail(); return; }
      this.textTry = { id, loops: TX.textLoops(copy) };
      this.draw();
    }, 250);
  }

  /** 0.15 MW.708: set a text in a font file picked from disk. A file that cannot be read is refused with the reason and nothing changes. */
  async useFontFile(id, blob) {
    if (!blob) return null;
    const mb = (n) => n / 1048576, refuse = (m) => { this.host.status(m); return null; };
    if (blob.size > MAX_FONT_FILE) return refuse(t('ui.sketch.text.file_big', { name: blob.name, mb: mb(MAX_FONT_FILE) }));
    let entry;
    try { const bytes = new Uint8Array(await blob.arrayBuffer()); TF.parseFontFile(bytes, blob.name); entry = fontFileEntry(blob.name, bytes); } catch (err) { return refuse(err.message); }
    if (this.host.fontRoom && !this.host.fontRoom(entry)) return refuse(t('ui.sketch.text.file_total', { name: blob.name, mb: mb(MAX_FONT_TOTAL) }));
    return this.editText(id, { file: entry.id, fileName: entry.name, family: '' });
  }

  /** Draw every text's letters (outlines, a light fill) in the sketch colours. */
  drawTexts(ctx, T) {
    for (const r of this.sk.texts || []) {
      const on = this.sel.has(r.id), hov = this.hover && this.hover.id === r.id;
      ctx.beginPath();
      for (const loop of (this.textTry && this.textTry.id === r.id ? this.textTry.loops : TX.textLoops(r))) { loop.forEach((q, i) => { const [x, y] = this.toScreen(q); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); }
      ctx.globalAlpha = 0.18; ctx.fillStyle = on ? T.sel : hov ? T.hover : T.full; ctx.fill('evenodd'); ctx.globalAlpha = 1;
      ctx.strokeStyle = on ? T.sel : hov ? T.hover : T.full; ctx.lineWidth = on || hov ? 2.25 : 1.5; ctx.setLineDash([]); ctx.stroke();
      if (on) { const [ax, ay] = this.toScreen([r.x, r.y]); ctx.fillStyle = T.sel; ctx.beginPath(); ctx.arc(ax, ay, 3.5, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  /** Join a newly made point to what it snapped to. */
  joinSnap(sk, id, sn, alsoPoint = false) {
    if (!this.autoRelations) return;
    try {
      if (sn.ref && alsoPoint) S.addConstraint(sk, 'coincident', [id, sn.ref]);
      else if (sn.on) S.addConstraint(sk, 'coincident', [id, sn.on]);
    } catch { /* ignore */ }
  }

  /** Lines within 3° of horizontal or vertical snap to it (unless the end snapped to a point). */
  hvSnap(a, b) {
    if (b.ref || !this.autoRelations) return { b, hv: null };
    const dx = b.xy[0] - a.xy[0], dy = b.xy[1] - a.xy[1];
    const ang = Math.abs(Math.atan2(dy, dx) * 180 / Math.PI);
    if (b.guide) {   // MW.738: a guided coordinate stays where its guide put it
      const level = b.guide.some((g) => g.type === 'horizontal'), plumb = b.guide.some((g) => g.type === 'vertical');
      if (Math.min(ang, 180 - ang) < 3) return level ? { b, hv: Math.abs(dy) < 1e-9 ? 'horizontal' : null } : { b: { ...b, xy: [b.xy[0], a.xy[1]] }, hv: 'horizontal' };
      if (Math.abs(ang - 90) < 3) return plumb ? { b, hv: Math.abs(dx) < 1e-9 ? 'vertical' : null } : { b: { ...b, xy: [a.xy[0], b.xy[1]] }, hv: 'vertical' };
      return { b, hv: null };
    }
    if (Math.min(ang, 180 - ang) < 3) return { b: { ...b, xy: [b.xy[0], a.xy[1]], on: null }, hv: 'horizontal' };
    if (Math.abs(ang - 90) < 3) return { b: { ...b, xy: [a.xy[0], b.xy[1]], on: null }, hv: 'vertical' };
    return { b, hv: null };
  }

  finishStep(closed = false) {
    const tl = this.tool, st = this.step;
    this.step = null;
    if ((tl === 'spline' || tl === 'cspline') && st?.pts?.length >= 2) { this.commitSpline(st.pts, tl === 'cspline' ? 'control' : 'fit', closed); this.draw(); return; }
    if (tl === 'mirror' && !st && this.toolSel.length) { this.step = { axis: true }; this.host.status(TOOL_HINTS.mirror(this)); this.draw(); return; }
    this.host.status('');
    this.draw();
  }

  // ---------------------------------------------------------------- spline, offset, mirror
  splineClick(x, y, sn) {
    const st = this.step;
    if (!st) { this.step = { pts: [sn] }; this.draw(); return; }
    const first = this.toScreen(st.pts[0].xy), last = this.toScreen(st.pts[st.pts.length - 1].xy);
    if (st.pts.length >= 3 && Math.hypot(first[0] - x, first[1] - y) <= SNAP_PT * this.reach) { this.finishStep(true); return; }
    if (Math.hypot(last[0] - x, last[1] - y) < 3) return;
    st.pts.push(sn);
    this.draw();
  }

  commitSpline(pts, kind, closed) {
    this.runTool(kind === 'control' ? t('ui.sketch.op.cspline') : t('ui.sketch.op.spline'), (sk) => {
      const ids = pts.map((q) => {
        const id = S.addPoint(sk, ...q.xy);
        if (this.autoRelations && q.ref) S.addConstraint(sk, 'coincident', [id, q.ref]);
        else this.joinSnap(sk, id, q);
        return id;
      });
      return S.addSpline(sk, ids, { kind, closed });
    }, () => t(closed ? (kind === 'fit' ? 'ui.sketch.spline.closed_fit' : 'ui.sketch.spline.closed_control') : (kind === 'fit' ? 'ui.sketch.spline.fit' : 'ui.sketch.spline.control')));
  }

  offsetClick(x, y) {
    const sk = this.sk;
    if (!this.step) {
      const h = this.hitAt(x, y, { labels: false, points: false });
      if (!h) { this.host.status(TOOL_HINTS.offset(this)); return; }
      try { this.step = { chain: TL.chainOf(sk, h.id, this.toolSel.length > 1 && this.toolSel.includes(h.id) ? this.toolSel : null) }; } catch (err) { this.host.status(err.message); return; }
      this.offsetGhost = null;
      this.host.status(t('ui.sketch.offset.side'));
      this.draw();
      return;
    }
    const chain = this.step.chain, both = !!this.offsetBoth;
    const side = TL.offsetSide(sk, chain, this.toSketch(x, y));
    this.askValue([x, y], +side.d.toPrecision(3) || 1, t('ui.sketch.offset.distance'), (v) => {
      if (!(v > 0)) { this.host.status(t('ui.sketch.offset.positive')); return; }
      this.runTool(t('ui.sketch.op.offset'), (s2) => {
        const r = TL.offset(s2, chain, side.side * v);
        if (both) { const r2 = TL.offset(s2, chain, -side.side * v, { link: r.master }); r.made.push(...r2.made); r.err = Math.max(r.err, r2.err); }
        return r;
      }, (r) => (r.parametric ? t(both ? 'ui.sketch.offset.done_both' : 'ui.sketch.offset.done', { d: fmt(v) }) : t('ui.sketch.offset.done_spline', { d: fmt(v), tol: TL.OFFSET_TOL, gap: fmt(r.err, 6) })));
      this.step = null;
      this.draw();
    }, null, 'length');
  }

  mirrorClick(x, y) {
    if (!this.step?.axis) {
      const h = this.hitAt(x, y, { labels: false });
      if (!h || h.id === S.ORIGIN) { this.host.status(TOOL_HINTS.mirror(this)); return; }
      const i = this.toolSel.indexOf(h.id);
      if (i >= 0) this.toolSel.splice(i, 1); else this.toolSel.push(h.id);
      this.host.status(t('ui.sketch.mirror.items', { n: this.toolSel.length }));
      this.draw();
      return;
    }
    const h = this.hitAt(x, y, { labels: false, points: false });
    const e = h && S.byId(this.sk, h.id);
    if (!e || e.type !== 'line') { this.host.status(t('ui.sketch.mirror.axis')); return; }
    const ids = this.toolSel;
    const r = this.runTool(t('ui.sketch.op.mirror'), (sk) => TL.mirror(sk, ids, e.id), (m) => t('ui.sketch.mirror.done', { n: m.relations }));
    if (r) { this.setTool('select'); this.sel = new Set(r.made.filter((id) => S.byId(this.sk, id)?.type !== 'point')); this.host.changed(); this.draw(); }
  }

  dimensionClick(x, y, ev) {
    let h = this.hitAt(x, y, { labels: false });
    const st = this.step || (this.step = { picks: [] });
    if (!h && ev && st.picks.length < 2) {   // 0.14 MW.360: a model edge outside the sketch becomes a reference at once
      const id = this.referenceFromModel(ev);
      if (id) h = { kind: 'entity', id };
    }
    if (h && h.kind === 'entity' && st.picks.length < 2 && !st.picks.includes(h.id)) {
      st.picks.push(h.id);
      (st.at ||= []).push(this.toSketch(x, y));   // MW.719: where a circle is clicked picks its near or far edge
      const e = S.byId(this.sk, h.id);
      if (st.picks.length === 1 && e && e.type !== 'point' && e.type !== 'line') { /* round: place next click */ }
      this.host.status(st.picks.length === 1 ? t('ui.sketch.dim.second') : t('ui.sketch.dim.place'));
      this.draw();
      return;
    }
    if (!st.picks.length) { this.host.status(t('ui.sketch.dim.pick')); return; }
    const at = this.toSketch(x, y);
    // 0.14 MW.360: a round model edge taken as a reference, measured against a line or a point, is measured from its center
    const refs = st.picks.map((id) => {
      const e = S.byId(this.sk, id), other = st.picks.find((q) => q !== id), o = other && S.byId(this.sk, other);
      return e && e.proj && e.construction && (e.type === 'circle' || e.type === 'arc') && o && (o.type === 'line' || o.type === 'point') ? e.c : id;
    });
    const type = pickDimType(this.sk, refs, at);
    this.step = null;
    if (!type) { this.host.status(t('ui.sketch.dim.cannot')); this.draw(); return; }
    let made = null;
    try {
      this.host.commit(t('ui.sketch.op.dimension'), (sk) => {
        // MW.719: a circle or arc measured to a line, a point or another circle takes the edge that was clicked (a model edge
        // taken as a reference was turned into its centre above, so it has no side)
        const side = S.isEdgeDim(type, S.matchSig(sk, type, refs)?.sig) ? refs.map((id, i) => S.edgeSideAt(sk, type, refs, i, st.at[i])) : undefined;
        made = S.addConstraint(sk, type, refs, undefined, side ? { side } : {}); setLabel(sk, made, at);
        // ORS4.20: a size other relations already fix becomes a reference dimension instead of over-defining the sketch
        if (analyze(sk).redundant.includes(made.id)) made.driven = true;
      });
      this.host.status('');
    } catch (err) { this.host.status(err.message); return; }
    if (made?.driven) { this.host.status(t('ui.sketch.dim.added_reference')); this.draw(); return; }
    if (made) this.editDimension(made.id, true);
  }

  /** Type a dimension's value. `fresh`: the dimension was just made, so the value joins that undo step. */
  editDimension(id, fresh = false) {
    const c = this.sk.constraints.find((k) => k.id === id);
    if (!c) return;
    if (c.driven) { this.host.status(t('ui.sketch.dim.is_reference')); return; }
    const box = this.dimBoxes.find((b) => b.id === id);
    const at = box ? [box.x + box.w / 2, box.y + box.h / 2] : this.toScreen(dimGeometry(this.sk, c)?.at || [0, 0]);
    this.askValue(at, c.value, S.CONSTRAINTS[c.type].label, (v) => {
      try {
        if (c.side && !(v > 0)) throw new Error(t('model.sketch.edge_zero'));   // MW.719
        if (!(v >= 0) || (c.type === 'angle' && v > 180) || (['radius', 'diameter', 'arclength', 'major', 'minor'].includes(c.type) && v <= 0)) throw new Error(c.type === 'angle' ? t('ui.sketch.dim.bad_angle') : t('ui.sketch.dim.positive'));
        this.host.commit(t('ui.sketch.op.change_dimension'), (sk) => { const k = sk.constraints.find((q) => q.id === id); if (k) k.value = v; }, { squash: fresh });
      } catch (err) { this.host.status(err.message); }
    }, null, c.type === 'angle' ? 'angle' : 'length');
    // "=width / 2", or a number for a dimension an equation drives: the parameters handle it (params-panel.js)
    this.inputRaw = this.host.dimTyped ? (raw) => this.host.dimTyped(id, raw, this.lastInputRect) : null;
    this.inputDim = id;   // 0.15 MW.830: the box holds this dimension (its "Create name" entry)
  }

  askValue([x, y], value, label, done, typed = null, kind = 'plain') {   // kind 'length' = a size in the part's unit (0.14 MW.358); others as before
    this.inputRaw = null;
    this.inputDim = null;
    this.inputKind = kind;
    this.showWhy('');
    this.inputTab = null; this.inputBlur = null;
    const inp = this.input;
    inp.hidden = false;
    inp.value = kind === 'length' && PU.current() ? PU.show(value, 'length') : fmt(value);   // 0.14 MW.358
    inp.setAttribute('aria-label', label);
    const { w } = this.size();
    inp.style.left = Math.max(4, Math.min(x - 45, w - 100)) + 'px';
    inp.style.top = Math.max(4, y - 14) + 'px';
    this.inputCb = done;
    this.inputClosing = false;
    // a key already typed (0.6 PU.1): the box takes the focus now, so the next keys land in it, after that one;
    // `true` = focus now with the value selected (Tab to the next size box)
    if (typed === true) { inp.focus(); inp.select(); return; }
    if (typed !== null) { inp.value = typed; inp.focus(); inp.setSelectionRange(typed.length, typed.length); return; }
    setTimeout(() => { inp.focus(); inp.select(); }, 0);
  }

  /** `left`: the box lost the focus (a refused text then keeps the old value); on Enter it stays open and says why. */
  inputDone(apply, left = false) {
    const cb = this.inputCb;
    if (!cb) return;
    const tab = this.inputTab, blur = this.inputBlur;
    this.inputCb = null;
    this.inputClosing = true;
    const raw = this.input.value.trim();
    const rawCb = this.inputRaw;
    this.inputRaw = null;
    this.lastInputRect = this.input.getBoundingClientRect();   // 0.15 MW.830: where the box was, for a question under it
    this.hideInput();
    if (apply && rawCb && rawCb(raw)) { /* handled as an equation */ }
    else if (apply) {
      const r = PU.read(raw, this.inputKind);   // 0.14 MW.164: sums, fractions and units; 0.14 MW.358: a bare number in the part's unit
      if (r.ok) cb(r.value);
      else {
        this.host.status(r.why);
        if (!left) { this.reopenInput(cb, rawCb, tab, blur, r.why); return; }
      }
    }
    this.host.refocus?.();
  }

  /** A text that could not be read: the same box again, with the reason under it. */
  reopenInput(cb, rawCb, tab, blur, why) {
    this.inputCb = cb; this.inputRaw = rawCb; this.inputTab = tab; this.inputBlur = blur;
    this.input.hidden = false;
    this.inputClosing = false;
    this.showWhy(why);
    this.input.focus();
  }

  showWhy(text) {
    let n = this.whyNode;
    if (!n) {
      if (!text) return;
      n = this.whyNode = this.input.ownerDocument.createElement('div');
      n.className = 'pc-dim-why';
      n.setAttribute('role', 'alert');
      n.dataset.dimWhy = '';
      this.input.after(n);
      this.input.addEventListener('input', () => this.showWhy(''));
    }
    n.textContent = text;
    n.hidden = !text;
    this.input.toggleAttribute('aria-invalid', !!text);
    if (text) { n.style.left = this.input.style.left; n.style.top = (parseFloat(this.input.style.top) || 0) + this.input.offsetHeight + 3 + 'px'; }
  }

  hideInput() { this.inputClosing = true; this.input.hidden = true; this.inputCb = null; this.inputTab = null; this.inputBlur = null; this.showWhy(''); }

  // ---------------------------------------------------------------- dimension as you draw (0.6 PU.1)
  /** The boxes the shape being drawn takes, in Tab order: [[key, label]], or null (nothing being drawn, or the setting is off). */
  ddFields() {
    const st = this.step, tl = this.tool;
    if (!this.dimDraw || !st) return null;
    if (tl === 'line' || tl === 'centerline') return [['len', t('ui.sketch.dd.length')], ['ang', t('ui.sketch.dd.angle')]];
    if (tl === 'rect') return [['w', t('ui.sketch.dd.width')], ['h', t('ui.sketch.dd.height')]];
    if (tl === 'circle') return [['d', t('ui.sketch.dd.diameter')]];
    if (tl === 'arc' && st.gm) { const role = this.arcRole(); return SA.POINT_ROLES.has(role) ? null : [['aval', t('ui.sketch.arc.value.' + role)]]; }
    if (tl === 'arc') return st.s ? [['sweep', t('ui.sketch.dd.sweep')]] : [['r', t('ui.sketch.dd.radius')]];
    return null;
  }
  /** What the status bar says once a shape is started (the setting on). */
  ddHint() {
    if (!this.dimDraw || !this.step) return;
    if (this.step.gm) { this.arcStatus(); return; }
    const tl = this.tool, key = tl === 'arc' ? (this.step.s ? 'arc_sweep' : 'arc_r') : tl === 'centerline' ? 'line' : tl;
    if (['line', 'rect', 'circle', 'arc_r', 'arc_sweep'].includes(key)) this.host.status(t('ui.sketch.dd.hint.' + key) + (key === 'rect' ? ' ' + t('ui.sketch.hint.square') : ''));
  }
  /** The sizes the pointer gives now. */
  ddLive() {
    const st = this.step, cur = this.snapAt?.xy || this.cursor;
    if (!st || !cur) return {};
    if (st.gm) {
      const role = this.arcRole(), p = { x: cur[0], y: cur[1] };
      if (SA.POINT_ROLES.has(role)) return {};
      const v = Arcs.pointerValue(st.gm, st.v, p, st.from ? { from: st.from } : {});
      return { aval: +SA.roleToDisplay(role, v).toFixed(3) };
    }
    const d = (p) => Math.hypot(cur[0] - p[0], cur[1] - p[1]);
    if (st.a) { const a = st.a.xy; return { len: d(a), ang: Math.atan2(cur[1] - a[1], cur[0] - a[0]) * 180 / Math.PI, w: Math.abs(cur[0] - a[0]), h: Math.abs(cur[1] - a[1]) }; }
    if (st.c && !st.s) return { d: 2 * d(st.c.xy), r: d(st.c.xy) };
    if (st.c && st.s) {
      const c = st.c.xy, a0 = Math.atan2(st.s.xy[1] - c[1], st.s.xy[0] - c[0]), a1 = Math.atan2(cur[1] - c[1], cur[0] - c[0]);
      let sw = (a1 - a0) * 180 / Math.PI;
      if ((st.turn || 0) < 0) sw = -sw;
      return { sweep: ((sw % 360) + 360) % 360 };
    }
    return {};
  }
  /** A digit typed while drawing opens the first box not typed yet, holding that digit. → false when nothing takes it. */
  ddStart(ch) {
    const f = this.ddFields();
    if (!f) return false;
    const st = this.step;
    st.dd = st.dd || {};
    const i = f.findIndex(([k]) => st.dd[k] === undefined);
    this.ddOpen(i < 0 ? 0 : i, ch);
    return true;
  }
  ddOpen(i, ch = null) {
    const f = this.ddFields();
    if (!f) return;
    const st = this.step, [k, label] = f[i];
    const live = this.ddLive();
    const shown = st.dd[k] ?? live[k] ?? 0;
    const kind = k === 'ang' || k === 'sweep' || (k === 'aval' && this.arcRole() === 'angle') ? 'angle' : 'length';
    this.askValue(this.ddAt || this.toScreen(this.cursor || [0, 0]), k === 'ang' ? +shown.toFixed(1) : shown, label, (v) => { if (this.ddSet(k, v)) this.ddCommit(); }, ch ?? true, kind);
    const keep = () => { const r = PU.read(this.input.value, kind); if (r.ok) this.ddSet(k, r.value); };
    this.inputBlur = () => { keep(); this.hideInput(); this.draw(); };
    this.inputTab = (back) => { keep(); if (f.length > 1) this.ddOpen((i + (back ? f.length - 1 : 1)) % f.length); };
    this.inputRaw = (raw) => (namesPoint(raw) ? DC.typedPoint(this, raw) : false);   // ORS4.20: "x, y" or "d<a" in a size box
    this.input.dataset.dd = k;
    this.host.status(t('ui.sketch.dd.typing', { what: label }));
    this.draw();
  }
  /** Keep a typed size for the shape being drawn. → false (and why, in the status bar) when it can't be one. */
  ddSet(k, v) {
    const st = this.step;
    if (!st) return false;
    if (k === 'ang') { st.dd.ang = ((v % 360) + 360) % 360; this.draw(); return true; }
    if (k === 'aval') {
      const role = this.arcRole();
      if (!Number.isFinite(v) || v === 0 || ((role === 'angle') && Math.abs(v) >= 360)) { this.host.status(t('ui.sketch.arc.err.value')); return false; }
      st.dd.aval = v; this.draw(); return true;
    }
    if (k === 'sweep' && !(v > 0 && v < 360)) { this.host.status(t('ui.sketch.dd.bad_sweep')); return false; }
    if (!(v > 0)) { this.host.status(t('ui.sketch.dim.positive')); return false; }
    st.dd[k] = v;
    this.draw();
    return true;
  }
  /** Where the typed sizes (and the pointer, for the rest) put the shape's next point, in sketch coordinates. */
  ddPoint() {
    const st = this.step, tl = this.tool, dd = st.dd || {}, live = this.ddLive();
    const cur = this.snapAt?.xy || this.cursor || [0, 0];
    if (tl === 'arc' && st.gm) return cur;   // a typed number needs no point: arcClick takes dd.aval
    const dirFrom = (o, q = cur) => { const dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy); return l > 1e-12 ? [dx / l, dy / l] : [1, 0]; };
    if (tl === 'line' || tl === 'centerline') {
      const a = st.a.xy;
      let dir, hv = null;
      if (dd.ang !== undefined) {
        const r = dd.ang * Math.PI / 180, m = dd.ang % 180;
        dir = [Math.cos(r), Math.sin(r)];
        if (this.autoRelations) hv = m === 0 ? 'horizontal' : m === 90 ? 'vertical' : null;
      } else { const q = this.hvSnap(st.a, { xy: cur }); hv = q.hv; dir = dirFrom(a, q.b.xy); }
      st.ddHv = hv;
      const len = dd.len ?? live.len ?? 0;
      return [a[0] + dir[0] * len, a[1] + dir[1] * len];
    }
    if (tl === 'rect') {
      const a = st.a.xy, sx = cur[0] >= a[0] ? 1 : -1, sy = cur[1] >= a[1] ? 1 : -1;
      return [a[0] + sx * (dd.w ?? live.w ?? 0), a[1] + sy * (dd.h ?? live.h ?? 0)];
    }
    if (tl === 'circle') { const c = st.c.xy, r = (dd.d ?? live.d ?? 0) / 2, u = dirFrom(c); return [c[0] + u[0] * r, c[1] + u[1] * r]; }
    if (tl === 'arc' && !st.s) { const c = st.c.xy, r = dd.r ?? live.r ?? 0, u = dirFrom(c); return [c[0] + u[0] * r, c[1] + u[1] * r]; }
    if (tl === 'arc') {
      const c = st.c.xy, s = st.s.xy, sw = (dd.sweep ?? live.sweep ?? 0) * Math.PI / 180 * ((st.turn || 0) < 0 ? -1 : 1);
      const vx = s[0] - c[0], vy = s[1] - c[1];
      return [c[0] + vx * Math.cos(sw) - vy * Math.sin(sw), c[1] + vx * Math.sin(sw) + vy * Math.cos(sw)];
    }
    return cur;
  }
  /** Enter in a size box: draw the shape (or the arc's start) where the sizes put it. */
  ddCommit() {
    if (!this.step) return;
    const xy = this.ddPoint();
    const st = this.step, a = st.a?.xy || st.c?.xy;
    if (this.tool === 'rect' && a && (Math.abs(xy[0] - a[0]) < 1e-9 || Math.abs(xy[1] - a[1]) < 1e-9)) { this.host.status(t('ui.sketch.dd.need_pointer')); return; }
    const [x, y] = this.toScreen(xy);
    this.click(x, y, { ddPoint: xy });
    this.draw();
  }
  /** A typed size as a driving dimension, in the shape's own undo step; a size the sketch already fixes stays a plain number. */
  ddDim(sk, type, refs, v) {
    try { const c = S.addConstraint(sk, type, refs, v); const g = dimGeometry(sk, c); if (g?.at) setLabel(sk, c, g.at); } catch { /* already fixed by other relations */ }
  }

  // ---------------------------------------------------------------- edits
  deleteSelection() {
    const ids = [...this.sel];
    const cons = ids.filter((id) => this.sk.constraints.some((c) => c.id === id));
    const ents = ids.filter((id) => !cons.includes(id) && id !== S.ORIGIN);
    if (!cons.length && !ents.length) return;
    // 0.15 MW.713: a part of a block copy (or its base point) selected deletes that copy
    const copies = (this.sk.blocks || []).filter((i) => ents.some((id) => id === i.at || BL.instOfId(this.sk, id) === i)).map((i) => i.id);
    this.host.commit(t('ui.sketch.op.delete'), (sk) => { S.removeConstraints(sk, cons); for (const k of copies) BL.removeInstance(sk, k); S.removeEntities(sk, ents.filter((id) => !BL.isCopyId(id))); });
    this.sel.clear();
    this.host.changed();
  }

  /** 0.14 MW.535: the curvature comb on or off for this sketch (one undo step; kept with the part). */
  toggleComb(on = !this.sk?.comb?.on) {
    if (!this.sk) return;
    this.host.commit(t(on ? 'app.undo.comb_on' : 'app.undo.comb_off'), (sk) => { sk.comb = { ...(sk.comb || {}), on: !!on }; });
    this.host.status(t(on ? 'app.sketch.comb.on' : 'app.sketch.comb.off'));
    this.draw();
  }

  toggleConstruction() {
    const ids = [...this.sel].filter((id) => { const e = S.byId(this.sk, id); return e && !e.origin && e.type !== 'point' && !e.derived; });
    if (!ids.length) { this.host.status(t('ui.sketch.construction.select')); return; }
    this.host.commit(t('ui.sketch.op.construction'), (sk) => { for (const id of ids) { const e = S.byId(sk, id); if (e.construction) delete e.construction; else e.construction = true; } });
  }

  addRelation(type, refs = [...this.sel]) {
    try {
      this.host.commit(S.CONSTRAINTS[type].label, (sk) => {
        const c = S.addConstraint(sk, type, refs);
        // MW.719: the Edge buttons change what a circle dimension measures, so a surplus one is a reference here too
        if (S.isEdgeDim(type, S.matchSig(sk, type, c.refs)?.sig) && analyze(sk).redundant.includes(c.id)) c.driven = true;
      });
    } catch (err) { this.host.status(err.message); }
  }

  // ---------------------------------------------------------------- drawing
  draw() {
    LA.heal(this);   // MW.465
    const cv = this.canvas, ctx = this.ctx;
    const dpr = window.devicePixelRatio || 1;
    const { w, h } = this.size();
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    this.dimBoxes = []; this.glyphBoxes = [];
    FHU.sync(this);   // MW.273: the tool card
    BLU.sync(this);   // MW.421: the Blend curve card
    BKU.sync(this);   // MW.334: the Blocks card
    ISU.sync(this);   // MW.642: the Surface line card
    if (!this.active) { this.clearGuides(); return; }
    this.host.underlay?.(ctx, (q) => this.toScreen(q));   // 0.14 MW.206: reference pictures, under everything drawn
    const T = this.host.tokens();
    const sk = this.sk;
    const info = this.host.info() || { determined: new Set(), conflicts: [], redundant: [] };
    const bad = new Set([...(info.conflicts || []), ...(info.redundant || [])]);
    const badEnts = new Set();
    for (const c of sk.constraints) if (bad.has(c.id)) c.refs.forEach((r) => badEnts.add(r));
    const colorOf = (e) => {
      if (this.sel.has(e.id)) return T.sel;
      if (this.hover && this.hover.id === e.id) return T.hover;
      if (badEnts.has(e.id) || e.broken) return T.over;   // MW.360: a reference whose source is gone is drawn dotted red
      if (e.construction) return T.cons;
      return info.determined.has(e.id) ? T.full : T.under;
    };
    if (this.grid) GR.draw(ctx, this.view, { w, h }, PU.current(), { minor: T.grid || T.axis, major: T.axis, own: PU.ownGrid() });   // 0.15 MW.620
    // axes through the origin
    const o = this.toScreen([0, 0]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = T.axis;
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(0, o[1]); ctx.lineTo(w, o[1]); ctx.moveTo(o[0], 0); ctx.lineTo(o[0], h); ctx.stroke();
    ctx.setLineDash([]);
    // curves
    for (const e of sk.entities) {
      if (e.type === 'point') continue;
      ctx.strokeStyle = colorOf(e);
      ctx.lineWidth = this.sel.has(e.id) || (this.hover && this.hover.id === e.id) ? 2.5 : 1.75;
      ctx.setLineDash(e.broken ? [2, 5] : e.construction ? [8, 4, 2, 4] : []);
      ctx.beginPath();
      if (e.type === 'line') { const [a, b] = e.endless ? SHP.endlessScreen(this, S.pointXY(sk, e.p1), S.pointXY(sk, e.p2)) : [this.toScreen(S.pointXY(sk, e.p1)), this.toScreen(S.pointXY(sk, e.p2))]; ctx.moveTo(...a); ctx.lineTo(...b); }   // 0.13 ORS4.22: endless lines edge to edge
      else if (e.type === 'circle') { const c = this.toScreen(S.pointXY(sk, e.c)); ctx.arc(c[0], c[1], e.r * this.view.s, 0, Math.PI * 2); }
      else if (S.isBSCurve(e)) this.splinePath(ctx, sk, e);
      else { const { c, r, a0, sweep } = S.arcAngles(sk, e); const cs = this.toScreen(c); ctx.arc(cs[0], cs[1], r * this.view.s, -a0, -(a0 + sweep), true); }
      ctx.stroke();
      if (e.type === 'conic' || (e.type === 'ellipse' && this.sel.has(e.id))) {   // ORS4.20: the apex lines; a picked ellipse's major axis
        ctx.save(); ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.globalAlpha = 0.6; ctx.beginPath();
        (e.type === 'conic' ? [e.p0, e.a, e.p1] : [e.c, e.m]).forEach((id, i) => { const q = this.toScreen(S.pointXY(sk, id)); if (i) ctx.lineTo(...q); else ctx.moveTo(...q); });
        ctx.stroke(); ctx.restore();
      }
      if (e.type === 'spline' && e.kind === 'control') {
        // the control polygon, thin and dashed
        ctx.save(); ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.globalAlpha = 0.6; ctx.beginPath();
        e.pts.forEach((id, i) => { const q = this.toScreen(S.pointXY(sk, id)); if (i) ctx.lineTo(...q); else ctx.moveTo(...q); });
        if (e.closed) ctx.closePath();
        ctx.stroke(); ctx.restore();
      }
    }
    ctx.setLineDash([]);
    BKU.drawInstances(this, ctx, T);   // 0.14 MW.334: sketch blocks
    this.drawComb(ctx, T);   // 0.14 MW.535
    this.drawTexts(ctx, T);   // 0.13 MW.7
    // points
    const loose = new Set(S.loosePoints(sk).map((p) => p.id));
    for (const e of sk.entities) {
      if (e.type !== 'point') continue;
      const [x, y] = this.toScreen([e.x, e.y]);
      ctx.fillStyle = colorOf(e);
      const r = loose.has(e.id) ? 3.5 : 2.5;
      ctx.beginPath(); ctx.arc(x, y, (this.sel.has(e.id) || (this.hover && this.hover.id === e.id)) ? r + 1.5 : r, 0, Math.PI * 2); ctx.fill();
      if (loose.has(e.id)) { ctx.strokeStyle = colorOf(e); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y); ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7); ctx.stroke(); }
    }
    // origin
    ctx.strokeStyle = this.sel.has(S.ORIGIN) ? T.sel : T.originC;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(o[0], o[1], 5, 0, Math.PI * 2); ctx.moveTo(o[0] - 9, o[1]); ctx.lineTo(o[0] + 9, o[1]); ctx.moveTo(o[0], o[1] - 9); ctx.lineTo(o[0], o[1] + 9); ctx.stroke();
    // relations and dimensions
    this.drawConstraints(ctx, T, bad);
    // in-progress tool preview
    this.drawPreview(ctx, T);
    if (this.box) {
      const b = this.box;
      ctx.strokeStyle = T.sel; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.strokeRect(Math.min(b.a[0], b.b[0]), Math.min(b.a[1], b.b[1]), Math.abs(b.b[0] - b.a[0]), Math.abs(b.b[1] - b.a[1]));
      ctx.setLineDash([]);
    }
  }

  drawPreview(ctx, T) {
    const tl = this.tool, st = this.step;
    const typed = !!(st?.dd && Object.keys(st.dd).length && ['line', 'centerline', 'rect', 'circle', 'arc'].includes(tl));
    let cur = typed && (this.snapAt?.xy || this.cursor) ? this.ddPoint() : this.snapAt?.xy || this.cursor;   // 0.6 PU.1
    const from = this.shift && !typed && cur ? this.squareFrom() : null;
    if (from) cur = S.squareCorner(from, cur);   // MW.225
    this.ddAt = null;
    if (tl === 'freehand') { FHU.preview(this, ctx, T); return; }   // MW.273
    if (tl === 'surfline') { ISU.preview(this, ctx, T); return; }   // MW.642: shown with or without the pointer
    GZ.draw(this, ctx, T);   // MW.1120: the handles of Move, Copy and Rotate (before the pointer is over the canvas)
    if (!cur || tl === 'select') return;
    this.drawGuides(ctx, T);   // MW.738
    ctx.strokeStyle = T.sel; ctx.fillStyle = T.sel; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
    const P = (q) => this.toScreen(q);
    if (tl === 'paste' && this.pasteClip) { this.drawPastePreview(ctx, T, cur); return; }
    if (DC.NEW_TOOLS.has(tl) || SHP.TOOLS.has(tl)) {   // ORS4.20, 0.13 ORS4.22
      if (SHP.TOOLS.has(tl)) SHP.preview(this, ctx, T, cur); else DC.newToolPreview(this, ctx, T, cur); ctx.setLineDash([]);
      if (this.snapAt && (this.snapAt.ref || this.snapAt.on)) { const [x, y] = P(this.snapAt.xy); ctx.strokeStyle = T.hover; ctx.lineWidth = 2; ctx.strokeRect(x - 6, y - 6, 12, 12); }
      return;
    }
    if (this.drawToolPreview(ctx, T, cur)) { ctx.setLineDash([]); return; }
    ctx.beginPath();
    if (tl === 'line' && st && !typed && LA.pending(this, this.snapAt?.xy || cur)) {   // MW.465
      const res = LA.pending(this, this.snapAt?.xy || cur), a = res.arc, c = P([a.cx, a.cy]);
      ctx.arc(c[0], c[1], a.r * this.view.s, -a.a0, -(a.a0 + Arcs.sweep(a)), true); ctx.stroke(); ctx.setLineDash([]);
      this.tag(ctx, T, P(this.snapAt?.xy || cur), 'R' + fmt(a.r, 2), this.dimDraw);
    } else if ((tl === 'line' || tl === 'centerline') && st) {
      const { b, hv } = typed ? { b: { xy: cur }, hv: st.ddHv } : this.hvSnap(st.a, this.snapAt || { xy: cur });
      ctx.moveTo(...P(st.a.xy)); ctx.lineTo(...P(b.xy));
      ctx.stroke(); ctx.setLineDash([]);
      const len = Math.hypot(b.xy[0] - st.a.xy[0], b.xy[1] - st.a.xy[1]);
      this.tag(ctx, T, P(b.xy), (hv ? t(hv === 'horizontal' ? 'ui.sketch.tag.horizontal' : 'ui.sketch.tag.vertical', { len: fmt(len, 2) }) : fmt(len, 2)), this.dimDraw);
    } else if (tl === 'rect' && st) {
      const a = P(st.a.xy), b = P(cur);
      ctx.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      ctx.stroke(); ctx.setLineDash([]);
      this.tag(ctx, T, b, fmt(Math.abs(cur[0] - st.a.xy[0]), 2) + ' × ' + fmt(Math.abs(cur[1] - st.a.xy[1]), 2), this.dimDraw);
    } else if (tl === 'circle' && st) {
      const c = P(st.c.xy), r = Math.hypot(cur[0] - st.c.xy[0], cur[1] - st.c.xy[1]);
      ctx.arc(c[0], c[1], r * this.view.s, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      this.tag(ctx, T, P(cur), '⌀' + fmt(2 * r, 2), this.dimDraw);
    } else if (tl === 'arc' && st?.gm) {
      const pts = [...(st.from ? [[st.from.x, st.from.y]] : []), ...st.v.filter((q) => typeof q === 'object').map((q) => [q.x, q.y])];
      const role = this.arcRole(), aval = st.dd?.aval;
      const res = this.arcPending(cur, SA.POINT_ROLES.has(role) ? undefined : aval);
      if (res) {
        const a = res.arc, sw = Arcs.sweep(a), c = P([a.cx, a.cy]);
        ctx.arc(c[0], c[1], a.r * this.view.s, -a.a0, -(a.a0 + sw), true);
        ctx.stroke(); ctx.setLineDash([]);
        if (this.dimDraw) this.tag(ctx, T, P(cur), 'R' + fmt(a.r, 2) + '  ' + fmt(sw * 180 / Math.PI, 1) + '°', true);
      } else if (pts.length) {   // before the last input: the rubber band from the latest point
        const q = pts[pts.length - 1];
        ctx.moveTo(...P(q)); ctx.lineTo(...P(cur)); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.setLineDash([]);
      ctx.fillStyle = T.sel;
      for (const q of pts) { const [x, y] = P(q); ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }
    } else if (tl === 'arc' && st) {
      const c = P(st.c.xy);
      if (!st.s) { ctx.moveTo(...c); ctx.lineTo(...P(cur)); ctx.stroke(); if (this.dimDraw) { ctx.setLineDash([]); this.tag(ctx, T, P(cur), 'R' + fmt(Math.hypot(cur[0] - st.c.xy[0], cur[1] - st.c.xy[1]), 2), true); } }
      else {
        const r = Math.hypot(st.s.xy[0] - st.c.xy[0], st.s.xy[1] - st.c.xy[1]);
        const a0 = Math.atan2(st.s.xy[1] - st.c.xy[1], st.s.xy[0] - st.c.xy[0]), a1 = Math.atan2(cur[1] - st.c.xy[1], cur[0] - st.c.xy[0]);
        ctx.arc(c[0], c[1], r * this.view.s, -a0, -a1, (st.turn || 0) >= 0);
        ctx.stroke();
        if (this.dimDraw) { ctx.setLineDash([]); this.tag(ctx, T, P(cur), fmt(this.ddLive().sweep ?? 0, 1) + '°', true); }
      }
      ctx.setLineDash([]);
    }
    ctx.setLineDash([]);
    // snap marker
    if (this.snapAt && (this.snapAt.ref || this.snapAt.on)) {
      const [x, y] = P(this.snapAt.xy);
      ctx.strokeStyle = T.hover; ctx.lineWidth = 2;
      ctx.beginPath();
      if (this.snapAt.ref) ctx.rect(x - 6, y - 6, 12, 12); else { ctx.moveTo(x - 6, y + 6); ctx.lineTo(x + 6, y - 6); ctx.moveTo(x - 6, y - 6); ctx.lineTo(x + 6, y + 6); }
      ctx.stroke();
    }
    if (tl === 'dimension' && st?.picks?.length) {
      for (const id of st.picks) { const e = S.byId(this.sk, id); if (e) this.outline(ctx, e, T.sel); }
    }
    if (this.hover && (tl === 'dimension' || tl === 'fillet')) { const e = S.byId(this.sk, this.hover.id); if (e) this.outline(ctx, e, T.hover); }
    if (tl === 'blend') BLU.preview(this, ctx, T);   // MW.421
    if (tl === 'block') BKU.preview(this, ctx, T);   // MW.334
    if (tl === 'fillet' && this.step?.fillet) { const e = S.byId(this.sk, this.step.fillet.id); if (e) this.outline(ctx, e, T.hover); }   // MW.197: the first curve picked
  }

  /** Previews of the spline / trim / extend / offset / mirror / polygon / slot / pattern tools. True when drawn. */
  drawToolPreview(ctx, T, cur) {
    const tl = this.tool, st = this.step, sk = this.sk;
    const P = (q) => this.toScreen(q);
    const hoverE = this.hover && this.hover.kind === 'entity' ? S.byId(sk, this.hover.id) : null;
    const path = (pts, close = false) => { ctx.beginPath(); pts.forEach((q, i) => { if (i) ctx.lineTo(...P(q)); else ctx.moveTo(...P(q)); }); if (close) ctx.closePath(); ctx.stroke(); };
    const snapMark = () => {
      if (!this.snapAt || !(this.snapAt.ref || this.snapAt.on)) return;
      const [x, y] = P(this.snapAt.xy);
      ctx.setLineDash([]); ctx.strokeStyle = T.hover; ctx.lineWidth = 2; ctx.beginPath();
      if (this.snapAt.ref) ctx.rect(x - 6, y - 6, 12, 12); else { ctx.moveTo(x - 6, y + 6); ctx.lineTo(x + 6, y - 6); ctx.moveTo(x - 6, y - 6); ctx.lineTo(x + 6, y + 6); }
      ctx.stroke();
    };
    if (tl === 'spline' || tl === 'cspline') {
      if (st) {
        const Q = [...st.pts.map((q) => q.xy), cur];
        if (Math.hypot(Q[Q.length - 1][0] - Q[Q.length - 2][0], Q[Q.length - 1][1] - Q[Q.length - 2][1]) < 1e-9) Q.pop();
        try { if (Q.length >= 2) path(SP.tessellate(tl === 'spline' ? SP.interpFit(Q) : SP.controlCurve(Q), 24)); } catch { /* points on top of each other */ }
        if (tl === 'cspline') { ctx.lineWidth = 1; ctx.setLineDash([3, 3]); path(Q); }
        ctx.setLineDash([]);
        for (const q of st.pts) { const [x, y] = P(q.xy); ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }
      }
      snapMark();
      return true;
    }
    if (tl === 'trim') {
      if (this.trimStroke) {   // 0.13 ORS4.23: the stroke, and every piece it would take away
        ctx.setLineDash([]); ctx.strokeStyle = T.over; ctx.lineWidth = 3.5;
        for (const c of strokeCrossings(sk, this.trimStroke)) {
          const piece = TL.trimPiece(sk, c.id, c.at);
          if (!piece) continue;
          const pts = [];
          for (let i = 0; i <= 96; i++) { let u = piece.a + (piece.b - piece.a) * i / 96; if (piece.period && u > piece.hi) u -= piece.period; pts.push(pointOn(piece.cv, u)); }
          path(pts);
        }
        ctx.lineWidth = 1; ctx.setLineDash([4, 3]); path(this.trimStroke); ctx.setLineDash([]);
        return true;
      }
      if (hoverE && hoverE.type !== 'point') {
        const piece = TL.trimPiece(sk, hoverE.id, cur);
        if (piece) {
          ctx.setLineDash([]); ctx.strokeStyle = T.over; ctx.lineWidth = 3.5;
          const pts = [];
          for (let i = 0; i <= 96; i++) { let u = piece.a + (piece.b - piece.a) * i / 96; if (piece.period && u > piece.hi) u -= piece.period; pts.push(pointOn(piece.cv, u)); }
          path(pts);
        }
      }
      return true;
    }
    if (tl === 'extend') { if (hoverE && hoverE.type !== 'point') this.outline(ctx, hoverE, T.hover); return true; }
    if (tl === 'offset') {
      if (!st) { if (hoverE && hoverE.type !== 'point') this.outline(ctx, hoverE, T.hover); return true; }
      for (const it of st.chain.items) { const e = S.byId(sk, it.id); if (e) this.outline(ctx, e, T.sel); }
      const side = TL.offsetSide(sk, st.chain, cur);
      const key = side.side + ':' + side.d.toPrecision(4) + ':' + !!this.offsetBoth;
      if (!this.offsetGhost || this.offsetGhost.key !== key) {
        const ghost = S.clone(sk), made = [];
        let error = null;
        try {
          made.push(...TL.offset(ghost, st.chain, side.side * side.d).made);
          if (this.offsetBoth) made.push(...TL.offset(ghost, st.chain, -side.side * side.d).made);
        } catch (err) { error = err.message; }
        this.offsetGhost = { key, ghost, made, error };
      }
      const g = this.offsetGhost;
      ctx.strokeStyle = T.sel; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
      for (const id of g.made) {
        const e = S.byId(g.ghost, id);
        ctx.beginPath();
        if (e.type === 'line') { ctx.moveTo(...P(S.pointXY(g.ghost, e.p1))); ctx.lineTo(...P(S.pointXY(g.ghost, e.p2))); }
        else if (e.type === 'circle') { const c = P(S.pointXY(g.ghost, e.c)); ctx.arc(c[0], c[1], e.r * this.view.s, 0, Math.PI * 2); }
        else if (e.type === 'arc') { const { c, r, a0, sweep } = S.arcAngles(g.ghost, e); const cs = P(c); ctx.arc(cs[0], cs[1], r * this.view.s, -a0, -(a0 + sweep), true); }
        else this.splinePath(ctx, g.ghost, e);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      this.tag(ctx, T, P(cur), g.error || (this.offsetBoth ? t('ui.sketch.tag.both_sides', { d: fmt(side.d, 3) }) : fmt(side.d, 3)));
      return true;
    }
    if (tl === 'mirror') {
      for (const id of this.toolSel) { const e = S.byId(sk, id); if (e) this.outline(ctx, e, T.sel); }
      if (hoverE) this.outline(ctx, hoverE, T.hover);
      return true;
    }
    if (tl === 'polygon') {
      if (st) {
        const c = st.c.xy, n = this.polySides || 6, r = Math.hypot(cur[0] - c[0], cur[1] - c[1]), a0 = Math.atan2(cur[1] - c[1], cur[0] - c[0]);
        path(Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos(a0 + 2 * Math.PI * i / n), c[1] + r * Math.sin(a0 + 2 * Math.PI * i / n)]), true);
        ctx.setLineDash([]);
        this.tag(ctx, T, P(cur), t('ui.sketch.tag.polygon', { n, r: fmt(r, 2) }));
      }
      snapMark();
      return true;
    }
    if (tl === 'slot') {
      if (st) {
        const a = st.a.xy, b = st.b ? st.b.xy : cur;
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (!st.b || l < 1e-9) path([a, b]);
        else {
          const r = lineDist(cur, a, b), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-u[1], u[0]], ang = Math.atan2(n[1], n[0]);
          const pts = [];
          for (let i = 0; i <= 24; i++) { const th = ang - Math.PI * i / 24; pts.push([b[0] + r * Math.cos(th), b[1] + r * Math.sin(th)]); }
          for (let i = 0; i <= 24; i++) { const th = ang + Math.PI - Math.PI * i / 24; pts.push([a[0] + r * Math.cos(th), a[1] + r * Math.sin(th)]); }
          path(pts, true);
          ctx.setLineDash([]);
          this.tag(ctx, T, P(cur), t('ui.sketch.tag.width', { w: fmt(2 * r, 2) }));
        }
      }
      snapMark();
      return true;
    }
    if (tl === 'lpattern' || tl === 'cpattern') {
      for (const id of this.toolSel) { const e = S.byId(sk, id); if (e) this.outline(ctx, e, T.sel); }
      ctx.strokeStyle = T.sel; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
      if (tl === 'lpattern' && st) path([st.a.xy, cur]);
      ctx.setLineDash([]);
      snapMark();
      return true;
    }
    return false;
  }

  /** The clip's geometry where a click would put it (dashed, in the selection colour). */
  drawPastePreview(ctx, T, cur) {
    const { clip } = this.pasteClip;
    const ghost = S.newSketch();
    pasteSketch(ghost, clip, [cur[0] - clip.anchor[0], cur[1] - clip.anchor[1]]);
    ctx.beginPath();
    for (const e of ghost.entities) {
      if (e.type === 'line') { ctx.moveTo(...this.toScreen(S.pointXY(ghost, e.p1))); ctx.lineTo(...this.toScreen(S.pointXY(ghost, e.p2))); }
      else if (e.type === 'circle') { const c = this.toScreen(S.pointXY(ghost, e.c)); ctx.moveTo(c[0] + e.r * this.view.s, c[1]); ctx.arc(c[0], c[1], e.r * this.view.s, 0, Math.PI * 2); }
      else if (e.type === 'arc') { const { c, r, a0, sweep } = S.arcAngles(ghost, e); const cs = this.toScreen(c); const st = [cs[0] + r * this.view.s * Math.cos(a0), cs[1] - r * this.view.s * Math.sin(a0)]; ctx.moveTo(...st); ctx.arc(cs[0], cs[1], r * this.view.s, -a0, -(a0 + sweep), true); }
      else if (S.isBSCurve(e)) this.splinePath(ctx, ghost, e);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    for (const p of S.loosePoints(ghost)) { const [x, y] = this.toScreen([p.x, p.y]); ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }
    if (this.snapAt && (this.snapAt.ref || this.snapAt.on)) {
      const [x, y] = this.toScreen(this.snapAt.xy);
      ctx.strokeStyle = T.hover; ctx.lineWidth = 2;
      ctx.strokeRect(x - 6, y - 6, 12, 12);
    }
  }

  /** Path of a spline (added to the current path). */
  /** 0.14 MW.535: the curvature comb (teeth square to every curve, a line along the tips), the tightest bend of each curve with its
   *  radius and fitting circle, and the stretches under the radius limit in the warning color. Drawn only: never picked, snapped to or exported. */
  drawComb(ctx, T) {
    this.combInfo = null;
    const sk = this.sk, cm = sk?.comb;
    if (!cm || !cm.on) return;
    const v = this.host.combView?.() || {};
    let r; try { r = CB.build(sk, { limit: cm.limit || null, len: v.len, dens: v.dens }); } catch { return; }
    this.combInfo = r;
    const tp = (q) => this.toScreen(q), col = T.comb || '#c2185b', bad = T.warn || '#f08c00';
    ctx.save(); ctx.setLineDash([]);
    for (const c of r.curves) {
      const tt = CB.teeth(c, r.scale), br = new Set(c.broke);
      ctx.lineWidth = 1; ctx.globalAlpha = 0.75;
      for (let i = 0; i < tt.length; i++) {
        ctx.strokeStyle = br.has(i) || br.has(i - 1) ? bad : col;
        ctx.beginPath(); ctx.moveTo(...tp(tt[i].p)); ctx.lineTo(...tp(tt[i].q)); ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.lineWidth = 1.25;
      for (let i = 0; i + 1 < tt.length; i++) {   // the line along the tips
        ctx.strokeStyle = br.has(i) ? bad : col;
        ctx.beginPath(); ctx.moveTo(...tp(tt[i].q)); ctx.lineTo(...tp(tt[i + 1].q)); ctx.stroke();
      }
      const a = c.at;
      if (c.kMax > 0 && a.c) {   // the circle that fits the curve at its tightest point, thin; the mark and the radius as text
        const o = tp(a.c), pr = tp(a.p), rr = Math.hypot(pr[0] - o[0], pr[1] - o[1]);
        if (rr < 4000) { ctx.strokeStyle = col; ctx.lineWidth = 0.75; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(o[0], o[1], rr, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
        ctx.fillStyle = c.broke.length ? bad : col; ctx.beginPath(); ctx.arc(pr[0], pr[1], 4, 0, Math.PI * 2); ctx.fill();
        this.tag(ctx, T, pr, 'R ' + niceRadius(a.r));
      }
    }
    ctx.restore();
    const msg = cm.limit ? t('app.sketch.comb.status', { n: r.broken, limit: niceRadius(cm.limit) }) : '';   // the status bar says how many curves break the limit (only when that changes)
    if (msg !== this.combMsg) { this.combMsg = msg; if (msg) this.host.status?.(msg); }
  }

  splinePath(ctx, sk, e) {
    let pts;
    try { pts = e.type === 'spline' ? S.tessSpline(sk, e, 24) : S.tessCurve(sk, e, 192); } catch { return; }
    pts.forEach((q, i) => { const p = this.toScreen(q); if (i) ctx.lineTo(...p); else ctx.moveTo(...p); });
  }

  outline(ctx, e, color) {
    const sk = this.sk;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3;
    ctx.beginPath();
    if (e.type === 'point' || e.origin) { const [x, y] = this.toScreen([e.x, e.y]); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); return; }
    if (e.type === 'line') { ctx.moveTo(...this.toScreen(S.pointXY(sk, e.p1))); ctx.lineTo(...this.toScreen(S.pointXY(sk, e.p2))); }
    else if (e.type === 'circle') { const c = this.toScreen(S.pointXY(sk, e.c)); ctx.arc(c[0], c[1], e.r * this.view.s, 0, Math.PI * 2); }
    else if (S.isBSCurve(e)) this.splinePath(ctx, sk, e);
    else { const { c, r, a0, sweep } = S.arcAngles(sk, e); const cs = this.toScreen(c); ctx.arc(cs[0], cs[1], r * this.view.s, -a0, -(a0 + sweep), true); }
    ctx.stroke();
  }

  tag(ctx, T, [x, y], text, boxed = false) {
    ctx.font = '600 12px ' + T.font;
    const w = ctx.measureText(text).width + 8;
    ctx.fillStyle = T.paper; ctx.fillRect(x + 10, y + 8, w, 18);
    // a box you can type into (0.6 PU.1): outlined like one; the size box opens over it
    if (boxed) { ctx.strokeStyle = T.sel; ctx.lineWidth = 1; ctx.setLineDash([]); ctx.strokeRect(x + 10.5, y + 8.5, w - 1, 17); this.ddAt = [x + 10 + 45, y + 8 + 14]; }
    ctx.fillStyle = T.full; ctx.fillText(text, x + 14, y + 21);
  }

  drawConstraints(ctx, T, bad) {
    const sk = this.sk;
    const stack = new Map();
    ctx.font = '600 12px ' + T.font;
    for (const c of sk.constraints) {
      const def = S.CONSTRAINTS[c.type];
      const isSel = this.sel.has(c.id), isHover = this.hover && this.hover.id === c.id;
      const col = isSel ? T.sel : isHover ? T.hover : bad.has(c.id) ? T.over : null;
      if (def.dim) { this.drawDim(ctx, T, c, col || T.dim); continue; }
      if (c.type === 'coincident' && !isSel && !bad.has(c.id)) continue;
      if (this.hideGlyphs && !isSel && !isHover && !bad.has(c.id)) continue;   // 0.13 ORS4.23: relation symbols hidden (a picked or failing one still shows)
      const anchor = glyphAnchor(sk, c);
      if (!anchor) continue;
      const key = anchor.map((v) => Math.round(v * 1000)).join(',');
      const n = stack.get(key) || 0;
      stack.set(key, n + 1);
      const [x, y] = this.toScreen(anchor);
      const bx = x + 8 + n * 17, by = y + 6;
      ctx.fillStyle = T.paper; ctx.strokeStyle = col || T.glyph; ctx.lineWidth = 1;
      ctx.fillRect(bx, by, 15, 15); ctx.strokeRect(bx + 0.5, by + 0.5, 14, 14);
      ctx.fillStyle = col || T.glyph;
      ctx.textAlign = 'center';
      ctx.fillText(def.glyph, bx + 7.5, by + 12);
      ctx.textAlign = 'left';
      this.glyphBoxes.push({ id: c.id, x: bx, y: by, w: 15, h: 15 });
    }
  }

  drawDim(ctx, T, c, col) {
    const g = dimGeometry(this.sk, c);
    if (!g) return;
    const P = (q) => this.toScreen(q);
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [a, b] of g.lines) { ctx.moveTo(...P(a)); ctx.lineTo(...P(b)); }
    for (const a of g.arcs) {
      const cs = P(a.c);
      ctx.moveTo(cs[0] + Math.cos(-a.a0) * a.r * this.view.s, cs[1] + Math.sin(-a.a0) * a.r * this.view.s);
      ctx.arc(cs[0], cs[1], a.r * this.view.s, -a.a0, -a.a1, a.a1 > a.a0);
    }
    ctx.stroke();
    for (const [tip, dir] of g.arrows) {
      const [x, y] = P(tip);
      const d = [dir[0], -dir[1]], l = Math.hypot(...d) || 1, u = [d[0] / l, d[1] / l];
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - u[0] * 9 - u[1] * 3, y - u[1] * 9 + u[0] * 3); ctx.lineTo(x - u[0] * 9 + u[1] * 3, y - u[1] * 9 - u[0] * 3); ctx.closePath(); ctx.fill();
    }
    const [tx, ty] = P(g.at);
    ctx.font = '600 13px ' + T.font;
    const tw = ctx.measureText(g.text).width;
    const box = { id: c.id, x: tx - tw / 2 - 4, y: ty - 10, w: tw + 8, h: 19 };
    if (g.arcMark) { box.y -= 7; box.h += 7; }   // MW.718: room for the arc mark over an arc length
    ctx.fillStyle = T.paper; ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeStyle = col; ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
    ctx.fillStyle = col;
    ctx.fillText(g.text, tx - tw / 2, ty + 4.5);
    if (g.arcMark) { const h = Math.min(tw / 2, 11); ctx.beginPath(); ctx.moveTo(tx - h, ty - 9); ctx.quadraticCurveTo(tx, ty - 17, tx + h, ty - 9); ctx.stroke(); }
    this.dimBoxes.push(box);
  }
}

// ---------------------------------------------------------------- pure helpers

function niceRadius(r) { return Number.isFinite(r) ? String(Number(r.toPrecision(5))) : '∞'; }
function niceNumber(v) { if (!(v > 0)) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); return Math.round(v / p) * p; }


function lineDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
  return l > 0 ? Math.abs(dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / l : Math.hypot(p[0] - a[0], p[1] - a[1]);
}

/** Nearest point on a spline (or null when it cannot be built). */
function splineNearest(sk, e, p) {
  try { const c = S.splineCurve(sk, e); return SP.pointAt(c, SP.closestParam(c, p)); } catch { return null; }
}

export function curveDist(sk, e, p) {
  if (S.isBSCurve(e)) { const q = splineNearest(sk, e, p); return q ? Math.hypot(p[0] - q[0], p[1] - q[1]) : Infinity; }
  if (e.type === 'line' && e.endless) return SHP.endlessDist(sk, e, p);   // 0.13 ORS4.22
  if (e.type === 'line') {
    const a = S.pointXY(sk, e.p1), b = S.pointXY(sk, e.p2);
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-300;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }
  if (e.type === 'circle') { const c = S.pointXY(sk, e.c); return Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - e.r); }
  if (e.type === 'arc') {
    const { c, r, a0, sweep } = S.arcAngles(sk, e);
    let a = Math.atan2(p[1] - c[1], p[0] - c[0]) - a0;
    while (a < 0) a += 2 * Math.PI;
    if (a <= sweep) return Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - r);
    const s = S.pointXY(sk, e.s), q = S.pointXY(sk, e.e);
    return Math.min(Math.hypot(p[0] - s[0], p[1] - s[1]), Math.hypot(p[0] - q[0], p[1] - q[1]));
  }
  return Infinity;
}

function project(sk, e, p) {
  if (S.isBSCurve(e)) return splineNearest(sk, e, p) || p;
  if (e.type === 'line') {
    const a = S.pointXY(sk, e.p1), b = S.pointXY(sk, e.p2);
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-300;
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
    return [a[0] + t * dx, a[1] + t * dy];
  }
  const c = S.pointXY(sk, e.c), r = S.radiusOf(sk, e);
  const d = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1;
  return [c[0] + (p[0] - c[0]) / d * r, c[1] + (p[1] - c[1]) / d * r];
}

function entityBox(sk, e) {
  if (e.type === 'point') return { x0: e.x, y0: e.y, x1: e.x, y1: e.y };
  if (S.isBSCurve(e)) { let q; try { q = S.tessCurve(sk, e, 64); } catch { q = S.pointsOf(e).map((id) => S.pointXY(sk, id)); } return { x0: Math.min(...q.map((v) => v[0])), y0: Math.min(...q.map((v) => v[1])), x1: Math.max(...q.map((v) => v[0])), y1: Math.max(...q.map((v) => v[1])) }; }
  const pts = e.type === 'line' ? [S.pointXY(sk, e.p1), S.pointXY(sk, e.p2)]
    : e.type === 'circle' ? (() => { const c = S.pointXY(sk, e.c); return [[c[0] - e.r, c[1] - e.r], [c[0] + e.r, c[1] + e.r]]; })()
      : S.tessArc(sk, e, 32);
  return { x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) };
}

/** Which dimension a dimension-tool selection makes. */
export function pickDimType(sk, refs, at) {
  const ents = refs.map((r) => S.byId(sk, r));
  const kinds = ents.map((e) => (e.type === 'point' ? 'P' : e.type === 'line' ? 'L' : e.type === 'circle' ? 'C' : e.type === 'arc' ? 'A' : e.type === 'ellipse' ? 'E' : 'S')).sort().join('');
  // MW.719: a circle or arc with a point, a line or another one (the label's place picks level / upright as for two points)
  const round = /^(AL|CL|AP|CP|AA|AC|CC)$/.test(kinds);
  if (round && kinds.includes('L')) return S.applicable(sk, refs).includes('distance') ? 'distance' : null;
  if (round && !S.applicable(sk, refs).includes('distance')) return null;
  if (kinds === 'E') {   // ORS4.20: the label's side of the ellipse picks the semi-axis it measures
    if (!at) return 'major';
    const el = S.ellipseOf(sk, ents[0]), dx = at[0] - el.c[0], dy = at[1] - el.c[1];
    return Math.abs(dx * Math.cos(el.phi) + dy * Math.sin(el.phi)) >= Math.abs(dy * Math.cos(el.phi) - dx * Math.sin(el.phi)) ? 'major' : 'minor';
  }
  if (kinds === 'C') return 'diameter';
  if (kinds === 'A') return 'radius';
  if (kinds === 'L' || kinds === 'PP' || round) {
    // like a drafting dimension: where the label goes decides aligned / horizontal / vertical
    const centre = (e) => (e.type === 'point' ? S.pointXY(sk, e.id) : S.pointXY(sk, e.c));
    const [a, b] = kinds === 'L' ? [S.pointXY(sk, ents[0].p1), S.pointXY(sk, ents[0].p2)] : [centre(ents[0]), centre(ents[1])];
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    const slanted = Math.abs(b[0] - a[0]) > 1e-9 && Math.abs(b[1] - a[1]) > 1e-9;
    if (slanted && at) {
      if (at[0] >= x0 && at[0] <= x1 && (at[1] > y1 || at[1] < y0)) return 'hdistance';
      if (at[1] >= y0 && at[1] <= y1 && (at[0] > x1 || at[0] < x0)) return 'vdistance';
    }
    return 'distance';
  }
  if (kinds === 'LP') return 'distance';
  if (kinds === 'LL') return S.applicable(sk, refs).includes('angle') ? 'angle' : 'distance';
  return null;
}

function glyphAnchor(sk, c) {
  const e = S.byId(sk, c.refs[0]);
  const target = c.refs.length > 1 && e && e.type === 'point' ? S.byId(sk, c.refs[1]) : e;
  const at = (x) => {
    if (!x) return null;
    if (x.type === 'point') return [x.x, x.y];
    if (x.type === 'line') { const a = S.pointXY(sk, x.p1), b = S.pointXY(sk, x.p2); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
    if (S.isBSCurve(x)) { try { const c = S.splineCurve(sk, x), [lo, hi] = SP.domain(c); return SP.pointAt(c, (lo + hi) / 2); } catch { return S.pointXY(sk, x.pts[0]); } }
    const ce = S.pointXY(sk, x.c), r = S.radiusOf(sk, x);
    return [ce[0] + r * 0.7071, ce[1] + r * 0.7071];
  };
  if (c.type === 'midpoint' && e.type !== 'point') return S.middleOf(sk, e);   // MW.1017: two curves share one M, at their middles
  if (c.type === 'midpoint' || (c.type === 'concentric' && e.type === 'point')) return at(e);
  if ((c.type === 'tangent' || c.type === 'curvature') && c.refs.some((r) => S.isBSCurve(S.byId(sk, r)))) { const m = S.endMeet(sk, S.byId(sk, c.refs[0]), S.byId(sk, c.refs[1])); if (m) return S.pointXY(sk, m[1]); }
  if (c.type === 'symmetric') { const a = S.pointXY(sk, c.refs[0]), b = S.pointXY(sk, c.refs[1]); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
  if (c.type === 'perpendicular' && target && S.byId(sk, c.refs[1])?.type !== 'line') return S.perpMeet(sk, c);   // MW.233: where the line meets the curve
  return at(target);
}

/**
 * Where a dimension's label is measured from: the middle of what it measures (centre of a circle,
 * corner of an angle). Labels are stored as an offset `off` from it, so they travel with the geometry.
 */
export function dimAnchor(sk, c) {
  const P = (id) => S.pointXY(sk, id);
  const E = (id) => S.byId(sk, id);
  const m = S.matchSig(sk, c.type, c.refs);
  if (!m) return null;
  const r = c.refs;
  if (c.type === 'radius' || c.type === 'diameter' || c.type === 'arclength' || c.type === 'major' || c.type === 'minor' || (c.type === 'offset' && m.sig === 'RR')) return P(E(r[0]).c);
  if (c.type === 'angle') {
    const l1 = E(r[0]), l2 = E(r[1]);
    const a1 = P(l1.p1), b1 = P(l1.p2), a2 = P(l2.p1), b2 = P(l2.p2);
    const d1 = [b1[0] - a1[0], b1[1] - a1[1]], d2 = [b2[0] - a2[0], b2[1] - a2[1]];
    const den = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(den) < 1e-12) return mid(a1, a2);
    const t = ((a2[0] - a1[0]) * d2[1] - (a2[1] - a1[1]) * d2[0]) / den;
    return [a1[0] + d1[0] * t, a1[1] + d1[1] * t];
  }
  if (S.isEdgeDim(c.type, m.sig)) return mid(...S.edgeEnds(sk, c));   // MW.719
  if (m.sig === 'L') return mid(P(E(r[0]).p1), P(E(r[0]).p2));
  if (m.sig === 'PP') return mid(P(r[0]), P(r[1]));
  const p = m.sig === 'PL' ? P(r[0]) : P(E(r[1]).p1);
  const L = E(m.sig === 'PL' ? r[1] : r[0]);
  return mid(p, mid(P(L.p1), P(L.p2)));
}

/** Put a dimension's label at p (stored relative to its anchor). */
export function setLabel(sk, c, p) {
  const a = dimAnchor(sk, c);
  if (!a) return;
  c.off = [p[0] - a[0], p[1] - a[1]];
  delete c.at;
}

/** Lines, arcs, arrowheads and the label for a dimension, all in sketch coordinates. */
export function dimGeometry(sk, c) {
  const g = dimShape(sk, c);
  if (g && c.driven) g.text = '(' + g.text + ')';   // ORS4.20: a reference dimension is bracketed
  return g;
}

function dimShape(sk, c) {
  if (c.off) { const a = dimAnchor(sk, c); if (a) c = { ...c, at: [a[0] + c.off[0], a[1] + c.off[1]] }; }
  const P = (id) => S.pointXY(sk, id);
  const E = (id) => S.byId(sk, id);
  const m = S.matchSig(sk, c.type, c.refs);
  if (!m) return null;
  const sig = m.sig, r = c.refs;
  const scale = Math.max(1, S.extent(sk));
  const off = scale * 0.08;
  const out = { lines: [], arcs: [], arrows: [], text: '', at: null };
  const v = c.type === 'angle' ? fmt(c.value, 3) : (PU.label(c.value) ?? fmt(c.value, 3));   // 0.14 MW.358: inches in an inch part
  if (c.type === 'major' || c.type === 'minor') {
    const el = S.ellipseOf(sk, E(r[0])), ang = el.phi + (c.type === 'major' ? 0 : Math.PI / 2), len = c.type === 'major' ? el.a : el.b;
    const edge = [el.c[0] + len * Math.cos(ang), el.c[1] + len * Math.sin(ang)];
    const at = c.at || [el.c[0] + (len + off) * Math.cos(ang), el.c[1] + (len + off) * Math.sin(ang)];
    out.lines.push([el.c, edge], [edge, at]);
    out.arrows.push([edge, [Math.cos(ang), Math.sin(ang)]]);
    out.at = at;
    out.text = (c.type === 'major' ? 'a ' : 'b ') + v;
    return out;
  }
  if (c.type === 'radius' || c.type === 'diameter') {
    const e = E(r[0]), ce = P(e.c), rad = S.radiusOf(sk, e);
    let dir = c.at ? [c.at[0] - ce[0], c.at[1] - ce[1]] : [0.7071, 0.7071];
    if (e.type === 'arc' && !c.at) { const { a0, sweep } = S.arcAngles(sk, e); dir = [Math.cos(a0 + sweep / 2), Math.sin(a0 + sweep / 2)]; }
    const dl = Math.hypot(...dir) || 1; dir = [dir[0] / dl, dir[1] / dl];
    const edge = [ce[0] + dir[0] * rad, ce[1] + dir[1] * rad];
    const at = c.at || [ce[0] + dir[0] * (rad + off), ce[1] + dir[1] * (rad + off)];
    if (c.type === 'radius') { out.lines.push([ce, edge], [edge, at]); out.arrows.push([edge, dir]); out.text = 'R' + v; }
    else { const back = [ce[0] - dir[0] * rad, ce[1] - dir[1] * rad]; out.lines.push([back, edge], [edge, at]); out.arrows.push([edge, dir], [back, [-dir[0], -dir[1]]]); out.text = '⌀' + v; }
    out.at = at;
    return out;
  }
  if (c.type === 'arclength') {   // MW.718: a curved dimension line round the arc's centre, extension lines from the ends
    const { c: ce, r: R, a0, sweep } = S.arcAngles(sk, E(r[0]));
    // until it is dragged the number sits farther out and off the middle, clear of a radius number on the same arc
    const rad = c.at ? Math.max(off * 0.25, Math.hypot(c.at[0] - ce[0], c.at[1] - ce[1])) : R + off * 2;
    const at = c.at || [ce[0] + Math.cos(a0 + sweep * 0.3) * rad, ce[1] + Math.sin(a0 + sweep * 0.3) * rad];
    const on = (ang, d) => [ce[0] + Math.cos(ang) * d, ce[1] + Math.sin(ang) * d];
    const end = a0 + sweep, past = rad + Math.sign(rad - R) * off * 0.25;
    out.lines.push([on(a0, R), on(a0, past)], [on(end, R), on(end, past)]);
    out.arcs.push({ c: ce, r: rad, a0, a1: end });
    // a number dragged beyond the arc's ends: the dimension line runs on to it, by the shorter way
    const rel = S.arcSweep(a0, Math.atan2(at[1] - ce[1], at[0] - ce[0]));
    if (rel > sweep && rel < 2 * Math.PI - 1e-9) out.arcs.push(rel - sweep < 2 * Math.PI - rel ? { c: ce, r: rad, a0: end, a1: a0 + rel } : { c: ce, r: rad, a0: a0 + rel - 2 * Math.PI, a1: a0 });
    out.arrows.push([on(a0, rad), [Math.sin(a0), -Math.cos(a0)]], [on(end, rad), [-Math.sin(end), Math.cos(end)]]);
    out.at = at;
    out.text = v;
    out.arcMark = true;
    return out;
  }
  if (c.type === 'angle') {
    const l1 = E(r[0]), l2 = E(r[1]);
    const a1 = P(l1.p1), b1 = P(l1.p2), a2 = P(l2.p1), b2 = P(l2.p2);
    const d1 = [b1[0] - a1[0], b1[1] - a1[1]], d2 = [b2[0] - a2[0], b2[1] - a2[1]];
    const den = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(den) < 1e-12) return null;
    const t = ((a2[0] - a1[0]) * d2[1] - (a2[1] - a1[1]) * d2[0]) / den;
    const X = [a1[0] + d1[0] * t, a1[1] + d1[1] * t];
    const far = (a, b) => (Math.hypot(a[0] - X[0], a[1] - X[1]) > Math.hypot(b[0] - X[0], b[1] - X[1]) ? a : b);
    const f1 = far(a1, b1), f2 = far(a2, b2);
    const ang1 = Math.atan2(f1[1] - X[1], f1[0] - X[0]), ang2 = Math.atan2(f2[1] - X[1], f2[0] - X[0]);
    let s = ang1, e = ang2, d = e - s;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    if (d < 0) { s = ang2; d = -d; }
    const rad = c.at ? Math.hypot(c.at[0] - X[0], c.at[1] - X[1]) : Math.min(Math.hypot(f1[0] - X[0], f1[1] - X[1]), Math.hypot(f2[0] - X[0], f2[1] - X[1])) * 0.6 || off;
    out.arcs.push({ c: X, r: rad, a0: s, a1: s + d });
    const mid = s + d / 2;
    out.at = c.at || [X[0] + Math.cos(mid) * rad, X[1] + Math.sin(mid) * rad];
    out.text = v + '°';
    out.arrows.push([[X[0] + Math.cos(s) * rad, X[1] + Math.sin(s) * rad], [Math.sin(s), -Math.cos(s)]], [[X[0] + Math.cos(s + d) * rad, X[1] + Math.sin(s + d) * rad], [-Math.sin(s + d), Math.cos(s + d)]]);
    return out;
  }
  if (c.type === 'offset' && sig === 'RR') {
    const a = E(r[0]), b = E(r[1]), ce = P(a.c), ra = S.radiusOf(sk, a), rb = S.radiusOf(sk, b);
    let dir = c.at ? [c.at[0] - ce[0], c.at[1] - ce[1]] : [0.7071, 0.7071];
    if (b.type === 'arc' && !c.at) { const { a0, sweep } = S.arcAngles(sk, b); dir = [Math.cos(a0 + sweep / 2), Math.sin(a0 + sweep / 2)]; }
    const dl = Math.hypot(...dir) || 1; dir = [dir[0] / dl, dir[1] / dl];
    const pa = [ce[0] + dir[0] * ra, ce[1] + dir[1] * ra], pb = [ce[0] + dir[0] * rb, ce[1] + dir[1] * rb];
    out.lines.push([pa, pb]);
    out.arrows.push([pb, [pb[0] - pa[0], pb[1] - pa[1]]], [pa, [pa[0] - pb[0], pa[1] - pb[1]]]);
    out.at = c.at || [(pa[0] + pb[0]) / 2 + dir[0] * off * 0.3, (pa[1] + pb[1]) / 2 + dir[1] * off * 0.3];
    out.text = v;
    return out;
  }
  const edge = S.isEdgeDim(c.type, sig) ? S.edgeEnds(sk, c) : null;   // MW.719: from the rim (or centre) to the other end
  if (edge && sig === 'LR') {
    const [q, p] = edge, l = E(r[0]), a = P(l.p1), b = P(l.p2);
    const dx = b[0] - a[0], dy = b[1] - a[1], t = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1e-300);
    out.lines.push([p, q]);
    if (t < 0 || t > 1) out.lines.push([t < 0 ? a : b, q]);
    const u = [q[0] - p[0], q[1] - p[1]];
    out.arrows.push([q, u], [p, [-u[0], -u[1]]]);
    out.at = c.at || [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (c.at) out.lines.push([[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], c.at]);
    out.text = v;
    return out;
  }
  if ((c.type === 'distance' || c.type === 'offset') && (sig === 'PL' || sig === 'LL')) {
    const p = sig === 'PL' ? P(r[0]) : P(E(r[1]).p1);
    const L = E(sig === 'PL' ? r[1] : r[0]);
    const a = P(L.p1), b = P(L.p2);
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-300;
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
    const q = [a[0] + t * dx, a[1] + t * dy];
    out.lines.push([p, q]);
    if (t < 0 || t > 1) out.lines.push([t < 0 ? a : b, q]);
    const u = [q[0] - p[0], q[1] - p[1]];
    out.arrows.push([q, u], [p, [-u[0], -u[1]]]);
    out.at = c.at || [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (c.at) out.lines.push([[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], c.at]);
    out.text = v;
    return out;
  }
  // point-to-point / line length: aligned, horizontal or vertical
  const [a, b] = edge || (sig === 'L' ? [P(E(r[0]).p1), P(E(r[0]).p2)] : [P(r[0]), P(r[1])]);
  if (c.type === 'hdistance' || c.type === 'vdistance') {
    const k = c.type === 'hdistance' ? 1 : 0;   // the coordinate the dimension line sits at
    const lvl = c.at ? c.at[k] : Math.max(a[k], b[k]) + off;
    const A = k === 1 ? [a[0], lvl] : [lvl, a[1]], B = k === 1 ? [b[0], lvl] : [lvl, b[1]];
    out.lines.push([a, A], [b, B], [A, B]);
    const u = [B[0] - A[0], B[1] - A[1]];
    out.arrows.push([A, [-u[0], -u[1]]], [B, u]);
    out.at = c.at || [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
    out.text = v;
    return out;
  }
  const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1;
  const n = [-d[1] / l, d[0] / l];
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const o = c.at ? (c.at[0] - a[0]) * n[0] + (c.at[1] - a[1]) * n[1] : off;
  const A = [a[0] + n[0] * o, a[1] + n[1] * o], B = [b[0] + n[0] * o, b[1] + n[1] * o];
  out.lines.push([a, A], [b, B], [A, B]);
  out.arrows.push([A, [-d[0], -d[1]]], [B, d]);
  out.at = c.at || [mid[0] + n[0] * o, mid[1] + n[1] * o];
  out.text = v;
  return out;
}
