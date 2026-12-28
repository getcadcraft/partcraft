/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-place-ui.js — 0.14 MW.281: Assembly › Place. A card over the stage and a see-through copy of the part that follows the
 * pointer: on a flat face or a plane it sits with its base on it, a click inserts it there with a face-to-face joint. The same card
 * keeps grids of positions on a face or a plane and fills them. Also here: a part held by a planar joint is dragged along its face.
 * 0.15: "Drag onto a face" picks up a part that is already placed and drops it with the same preview, snapping and joint.
 * The geometry is asm-place.js (Node-tested). A part that remembers how it mates (hardware) goes into a hole by mate-rules.js, the
 * rules Fasten uses. Nothing is written to the assembly before the click.
 *
 *   createPlacer(ctx) → { active, toggle(), open(pid?), openMove(instId), lifted(), stop(), pick(hit) → bool, refresh(), treeItems(), report(), marksOnScreen() }
 */
import { releaseHeld } from './asm-held.js';   // MW.1756
import { askRelease, heldInfo, heldNote, heldWhy } from './asm-held-ui.js';
import * as THREE from 'three';
import { t } from './i18n.js';
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit
import * as A from './assembly.js';
import * as V from './vec.js';
import * as P from './part.js';
import * as PL from './asm-place.js';
import { dragStep, alongDrag, heading, takeNotch } from './drag-wheel.js';   // 0.16 MW.1307
import * as MR from './mate-rules.js';
import * as CFG from './asm-config.js';
import * as WS from './workspaces.js';
import { faceEnd, holeAt, sizeForHole, SERIES } from './fastener-stack.js';
import { planeFrame } from './kernel.js';
import { isAssemblyText } from './asm-sub-ui.js';
import { el } from './ui-util.js';

const SNAP_PX = 12;
const MAX_HOLE_SEARCH = 500;   // openings are looked for under the pointer only up to this many placed parts
const AXES = [[[0, -1, 0], 'down'], [[0, 1, 0], 'up'], [[1, 0, 0], 'px'], [[-1, 0, 0], 'nx'], [[0, 0, 1], 'pz'], [[0, 0, -1], 'nz']];

export function createPlacer(ctx) {
  const { ST, ui, btn, field, numInput, selectInput, check, msg, status, commitAsm, instById, buildPart, pickConfig } = ctx;
  const st = { active: false, src: null, build: null, base: null, face: null, flip: false, turn: 0, joint: 'planar', planes: false, mode: 'place', draft: null, gridId: null, row: 0, hover: null, std: { family: 'iso4032', size: null }, move: null };
  // while a placed part is being dragged: it and the parts joined to it are no target and no obstacle
  const carried = (id) => !!st.move?.drag?.lifted && st.move.with.has(id);
  let card = null, info = null, ghost = null, ghostBuild = null, down = null, last = null, raf = 0, seq = 0, wheelAt = 0, bound = false;
  const outlines = new WeakMap();
  let mates = null;   // { key, list } the places the part's own mate rule fits

  const asm = () => ST.asm;
  const view = () => ST.view;
  const world = () => ST.asmPlace?.world;
  const canvas = () => view().canvas;
  const inAsm = () => ST.mode === 'assembly' && !!ST.asm && ST.ws === WS.DESIGN && !ST.asmDraw?.active;
  const live = () => st.active && inAsm();
  const mm = (v) => V.fmt(v, 3);
  const ready = () => !!world() && asm().instances.every((i) => ST.asmBuilds.get(i.part)?.mesh && world().get(i.id));
  const token = (n, d) => new THREE.Color(view().token(n, d));
  const hardware = () => !!st.src?.part.mate;
  const grid = () => st.draft || (st.gridId ? (asm()?.grids || []).find((g) => g.id === st.gridId) || null : null);

  // ---------------------------------------------------------------- opening, closing, the source
  function open(pid = null) {
    if (!inAsm()) return;
    bind();
    ST.fasten?.cancel(); ST.jointPick = null; ST.asmTools?.stopGizmo(); ST.measure?.stop?.();
    if (ST.asmTools?.state.viewId) { ST.asmTools.state.viewId = null; ctx.showInstances(); }   // an exploded view draws parts away from where they are
    if (st.move) stop();
    st.active = true; st.mode = 'place'; st.draft = null; st.turn = 0; st.flip = false; st.face = null; st.hover = null;
    const sel = ST.asmSel?.kind === 'inst' ? instById(ST.asmSel.id) : null;
    st.hole = holeDiameter(sel);
    if (st.hole) st.std.size = null;   // the size starts from the hole when the source becomes a standard part
    const first = pid || sel?.part || asm().instances[asm().instances.length - 1]?.part;
    render();
    if (first) usePart(first); else useStandard();
    ctx.updateTools();
    status(t('mw281.start'), true);
  }
  function stop(say = false) {
    if (!st.active) return false;
    const moving = st.move, lifted = !!moving?.drag?.lifted;
    if (moving) { endDrag(); st.move = null; }
    st.active = false; st.draft = null; st.gridId = null; st.hover = null; st.src = null; st.build = null; seq++;
    card?.remove(); card = null; info = null; st.gallery?.stop(); st.gallery = null; st.hole = null;
    dropGhost(); view().setOverlay('asm-place-grid', null); view().setOverlay('asm-place-planes', null);
    ctx.updateTools();
    if (lifted && inAsm()) ctx.showInstances();   // the lifted part is drawn where it really is again
    if (say) status(moving ? t('mw693.cancelled') : t('mw281.stopped'));
    return true;
  }
  const toggle = () => (st.active ? stop(true) : open());

  /** A source takes its build; the preview is made from that. */
  async function use(src, build = null) {
    const mine = ++seq;
    st.src = src; st.build = null; st.face = null; mates = null; dropGhost(); render();
    const made = build || await buildPart(src.built || src.part);
    if (mine !== seq || !st.active) return;
    if (!made?.mesh) { status(t('mw281.no_solid', { name: src.name })); return; }
    st.build = made;
    rebase(); render(); update();
  }
  function usePart(pid) {
    const p = asm().parts[pid];
    if (p) use({ kind: 'asm', pid, part: p.part, name: p.name }, ST.asmBuilds.get(pid)?.src === p.part ? ST.asmBuilds.get(pid) : null);
  }
  /** 0.16 MW.1117: the diameter (mm) of the hole whose cylindrical wall was the last face picked on the selected part, or null. */
  function holeDiameter(sel) {
    const hit = ST.asmHit;
    if (!sel || !hit || hit.inst !== sel.id || !ready()) return null;
    const type = ST.asmBuilds.get(asm().instances.find((i) => i.id === sel.id)?.part)?.faces?.[hit.face]?.type;
    if (type !== 'cylinder' && type !== 'thread') return null;
    try { const h = holeAt(asm(), ST.asmBuilds, world(), hit); return h && h.r > 0 ? 2 * h.r : null; } catch { return null; }
  }
  /** The size of a family from the hole: a screw as Fasten a hole sizes it, a nut or washer the size of that same thread, anything else none. */
  function holeSize(SP, family) {
    if (!st.hole) return null;
    const series = Object.keys(SERIES).find((k) => SERIES[k].screws.includes(family) || SERIES[k].nut === family || SERIES[k].washer === family);
    if (!series) return null;
    const z = sizeForHole(series, SERIES[series].screws[0], st.hole);
    const size = z && (SERIES[series].screws.includes(family) ? sizeForHole(series, family, st.hole)?.size : z.size);
    return size && SP.templateSizes(family).some((q) => q.size === size) ? size : null;
  }
  async function useStandard() {
    const SP = await import('./stdparts.js');
    if (!st.active) return;
    st.templates = SP;
    st.galleryMod ||= await import('./stdparts-gallery.js');
    if (!st.active) return;
    const sizes = SP.templateSizes(st.std.family);
    if (!sizes.some((z) => z.size === st.std.size)) st.std.size = holeSize(SP, st.std.family);
    if (!sizes.some((z) => z.size === st.std.size)) st.std.size = sizes[Math.min(5, sizes.length - 1)].size;
    const part = P.readPart(P.toJSON(SP.makeTemplate(st.std.family, st.std.size)));
    use({ kind: 'std', part, name: part.name });
  }
  async function useFile(f) {
    const text = await f.text();
    if (!live()) return;
    if (isAssemblyText(text)) { status(t('mw281.not_assembly'), true); return; }
    let part;
    try { part = P.readPart(text); } catch (err) { status(err.message); return; }
    let cfg = null;
    if (CFG.canPick(part)) {
      cfg = await pickConfig(part, t('mw245.place.title', { name: part.name }), t('mw245.place.ok'));
      if (cfg === null || !live()) return;
    }
    let built = null;
    try { if (cfg !== null) built = CFG.configure(part, cfg).part; } catch (err) { status(err.message, true); return; }
    use({ kind: 'file', part, built, cfg, name: part.name, file: f.name });
  }

  function rebase() {
    if (!st.build) return;
    st.base = PL.baseOf(st.build, st.src.built || st.src.part, { flip: st.flip, face: st.face });
  }
  function turn(dir, big) { st.turn = PL.turnStep(st.turn, dir, big); render(); update(); }
  function flip() { st.flip = !st.flip; rebase(); render(); update(); }

  // ---------------------------------------------------------------- the see-through copy
  function dropGhost() { if (ghost) { ghost = null; ghostBuild = null; view().setOverlay('asm-place', null); } }
  function showGhost(M, warn) {
    if (!ghost || ghostBuild !== st.build) {
      const { positions: P0, indices: I } = st.build.mesh;
      const pos = new Float32Array(I.length * 3);
      for (let k = 0; k < I.length; k++) for (let c = 0; c < 3; c++) pos[k * 3 + c] = P0[I[k] * 3 + c];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), new THREE.LineBasicMaterial({}));
      ghost = new THREE.Group();
      ghost.add(mesh, lines);
      ghost.matrixAutoUpdate = false;
      ghostBuild = st.build;
      view().setOverlay('asm-place', ghost);
    }
    const color = warn ? token('--layer-red', '#c0392b') : token('--layer-cyan', '#1a9fb5');
    for (const o of ghost.children) o.material.color.copy(color);
    ghost.matrix.fromArray(M); ghost.matrixWorldNeedsUpdate = true; ghost.visible = true;
    view().render();
  }

  // ---------------------------------------------------------------- where the pointer is
  function screen(p) {
    const r = canvas().getBoundingClientRect(), v = new THREE.Vector3(p[0], p[1], p[2]).project(view().camera);
    return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
  }
  const pxTo = (p, x, y) => { const s = screen(p); return Math.hypot(s[0] - x, s[1] - y); };

  function outline(build, f) {
    let m = outlines.get(build);
    if (!m) outlines.set(build, m = new Map());
    if (!m.has(f.tris)) m.set(f.tris, PL.outlineOf(build, f.tris));
    return m.get(f.tris);
  }
  const faceUnder = (build, h) => PL.flatFaces(build).find((q) => (h.face !== undefined && q.face !== null ? q.face === h.face : q.tris.includes(h.tri))) || null;

  /** The planes a part can be put on: the grounded part's three base planes and every placed part's reference planes. */
  function planeTargets() {
    const out = [];
    asm().instances.forEach((inst, k) => {
      if (carried(inst.id) || inst.hidden || inst.pat || inst.mir || inst.hs) return;
      const build = ST.asmBuilds.get(inst.part), W = world().get(inst.id), part = asm().parts[inst.part].part;
      if (!build || !W) return;
      const refs = [...(k === 0 ? ['top', 'front', 'right'].map((name) => ({ kind: 'base', name })) : []), ...[...(build.refGeom || [])].filter(([, g]) => g.kind === 'plane').map(([feature]) => ({ kind: 'ref', feature }))];
      for (const ref of refs) {
        const f = planeFrame(ref, build, part);
        if (!f) continue;
        out.push({ inst: inst.id, ref, o: V.applyMat(W, f.o), x: V.norm(V.applyDir(W, f.x)), y: V.norm(V.applyDir(W, f.y)), n: V.norm(V.applyDir(W, f.n)), name: ref.kind === 'base' ? V.PLANE_NAMES[ref.name] : part.features.find((q) => q.id === ref.feature)?.name || ref.feature });
      }
    });
    return out;
  }
  const planeHalf = () => Math.max(20, (view().size || 100) * 0.6);
  function drawPlanes() {
    if (!live() || !st.planes || !ready()) { view().setOverlay('asm-place-planes', null); return; }
    const h = planeHalf(), pts = [];
    for (const q of planeTargets()) {
      const c = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([u, v]) => V.add(q.o, V.add(V.mul(q.x, u), V.mul(q.y, v))));
      for (let k = 0; k < 4; k++) pts.push(...c[k], ...c[(k + 1) % 4]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    view().setOverlay('asm-place-planes', new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: token('--layer-blue', '#2f6fd6') })));
  }
  function planeUnder(x, y) {
    const ray = view().ray(x, y).ray, o = ray.origin.toArray(), d = ray.direction.toArray(), h = planeHalf();
    let best = null;
    for (const q of planeTargets()) {
      const den = V.dot(d, q.n);
      if (Math.abs(den) < 1e-6) continue;
      const k = V.dot(V.sub(q.o, o), q.n) / den, p = V.add(o, V.mul(d, k)), w = V.sub(p, q.o);
      if (Math.abs(V.dot(w, q.x)) > h || Math.abs(V.dot(w, q.y)) > h) continue;
      if (!best || k < best.k) best = { ...q, k, p };
    }
    return best;
  }

  /** The places the part's own mate rule fits (mate-rules.js), worked out once per state of the assembly. */
  function matePlaces() {
    const key = seq + '|' + asm().instances.length + '|' + asm().joints.length;
    if (mates?.key !== key) {
      const t0 = trial();
      mates = { key, list: MR.targetsFor(t0.asm, t0.builds, t0.world, t0.id).filter((q) => !q.taken) };
    }
    return mates.list;
  }
  /** The assembly with the part added, for asking questions; the real one is not touched. */
  function trial() {
    let a = asm(), at = world();
    if (st.move) {   // the part being moved is not there yet, as far as the question goes
      const gone = st.move.with;
      a = { ...a, instances: a.instances.filter((i) => !gone.has(i.id)), joints: a.joints.filter((j) => !gone.has(j.a.inst) && !gone.has(j.b.inst)) };
    }
    const pid = st.src.pid || '__place', id = '__ghost';
    const copy = { ...a, parts: a.parts[pid] ? a.parts : { ...a.parts, [pid]: { name: st.src.name, part: st.src.built || st.src.part } }, instances: [...a.instances, { id, part: pid, name: st.src.name, place: V.translation([0, 0, 0]) }], joints: [...a.joints] };
    const builds = new Map(ST.asmBuilds); builds.set(pid, st.build);
    const w = new Map(at); w.set(id, V.translation([0, 0, 0]));
    return { asm: copy, builds, world: w, id };
  }
  function matePose(q) {
    const x = trial();
    try { MR.snapTo(x.asm, x.builds, x.world, x.id, q); } catch { return null; }
    return x.asm.instances[x.asm.instances.length - 1].place;
  }

  // ---------------------------------------------------------------- grids
  /** What a grid stands on, now: its face's frame in the world and its positions. */
  function gridNow(g = grid()) {
    if (!g || !ready()) return null;
    const inst = instById(g.inst);
    if (!inst) return null;
    const build = ST.asmBuilds.get(inst.part), part = asm().parts[inst.part].part, W = world().get(inst.id);
    const f = planeFrame(g.plane, build, part);
    if (!f) return null;
    // the face the positions lie on (a reference or base plane has none): positions follow the face when the part changes
    const level = V.dot(f.n, f.o) - V.dot(f.n, g.o), o = V.add(g.o, V.mul(f.n, level));
    const flats = g.plane.kind === 'ref' || g.plane.kind === 'base' ? [] : PL.flatFaces(build).filter((q) => V.dot(q.n, f.n) > 1 - 1e-6 && Math.abs(q.d - V.dot(f.n, o)) < 1e-3);
    let marks = PL.gridMarks({ ...g, o });
    for (const q of flats) { const m = PL.gridMarks({ ...g, o }, outline(build, q)); if (m.length) { marks = m; break; } }
    const n = V.norm(V.applyDir(W, f.n));
    const worldMarks = marks.map((m) => ({ ...m, w: V.applyMat(W, m.p) }));
    return { g, inst, n, marks: worldMarks, taken: PL.takenMarks(worldMarks.map((m) => m.w), jointPoints(g.inst), PL.takenTol(g)) };
  }
  /** Where joints already hold a part on this instance (world). */
  function jointPoints(instId) {
    const out = [];
    for (const j of asm().joints) for (const side of ['a', 'b']) {
      if (j[side].inst !== instId) continue;
      const inst = instById(instId);
      try {
        const F = A.mateFrame(j[side], ST.asmBuilds.get(inst.part), asm().parts[inst.part].part);
        const at = side === 'a' ? V.applyMat(A.jointMotion(j), [0, 0, 0]) : [0, 0, 0];
        out.push(V.applyMat(world().get(instId), V.applyMat(F, at)));
      } catch { /* a broken joint takes no position */ }
    }
    return out;
  }
  function drawGrid() {
    const now = live() ? gridNow() : null;
    if (!now) { view().setOverlay('asm-place-grid', null); return; }
    const free = [], used = [], r = Math.max((view().size || 100) / 90, Math.min(now.g.sx, now.g.sy) * 0.08);
    const x = V.norm(V.applyDir(world().get(now.inst.id), now.g.x)), y = V.norm(V.cross(now.n, x));
    now.marks.forEach((m, k) => {
      const c = V.add(m.w, V.mul(now.n, 0.05)), at = (u, v) => V.add(c, V.add(V.mul(x, u * r), V.mul(y, v * r)));
      if (now.taken.has(k)) used.push(...at(-1, -1), ...at(1, 1), ...at(-1, 1), ...at(1, -1), ...at(-1, -1), ...at(1, -1), ...at(1, -1), ...at(1, 1), ...at(1, 1), ...at(-1, 1), ...at(-1, 1), ...at(-1, -1));
      else free.push(...at(-1, 0), ...at(1, 0), ...at(0, -1), ...at(0, 1));
    });
    const group = new THREE.Group();
    for (const [pts, color] of [[free, token('--layer-blue', '#2f6fd6')], [used, token('--layer-orange', '#d9822b')]]) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const line = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, depthTest: false }));
      line.renderOrder = 10;
      group.add(line);
    }
    view().setOverlay('asm-place-grid', group);
  }

  // ---------------------------------------------------------------- what a click here would do
  /** → { kind: 'face' | 'plane' | 'mate' | 'mark' | 'taken' | 'free' | 'curved', inst?, p, n, M, mate?, ref?, snap?, mark?, clash } */
  function targetAt(x, y) {
    if (!st.build || !ready()) return null;
    const h = view().pickAt(x, y, { planes: false, edges: false });
    const hit = h?.kind === 'face' && h.inst ? h : null;
    const now = st.mode === 'place' ? gridNow() : null;
    if (now?.marks.length) {
      let k = -1, d = Infinity;
      now.marks.forEach((m, i) => { const q = pxTo(m.w, x, y); if (q < d) { d = q; k = i; } });
      const reach = Math.max(24, pxTo(V.add(now.marks[k].w, V.mul(V.norm(V.applyDir(world().get(now.inst.id), now.g.x)), now.g.sx / 2)), ...screen(now.marks[k].w)));
      const onIt = hit?.inst === now.inst.id && Math.abs(V.dot(V.sub(hit.worldPoint, now.marks[k].w), now.n)) < 0.01;
      if (onIt || d <= reach) return markTarget(now, k);
    }
    if (st.mode === 'place' && hardware()) {
      // a hole (or a shaft) the part's own rule fits: the same places Fasten and "click where it goes" use
      let best = null, d = Infinity;
      for (const q of matePlaces()) {
        if (hit && q.inst !== hit.inst) continue;
        const px = pxTo(q.point, x, y), rim = Math.max(SNAP_PX + 4, pxTo(V.add(q.point, V.mul(V.frameFor(q.n, q.point).x, q.diameter / 2)), ...screen(q.point)) + 4);
        if (px <= rim && px < d) { best = q; d = px; }
      }
      const M = best && matePose(best);
      if (M) return done({ kind: 'mate', inst: best.inst, p: best.point, n: best.n, M, mate: best });
    }
    const opening = holeUnder(x, y, hit);
    if (opening) return onFace(opening.inst, opening.f, opening.local, x, y);
    if (hit) {
      const inst = instById(hit.inst), build = ST.asmBuilds.get(inst.part);
      const f = faceUnder(build, hit);
      if (!f) return done({ kind: 'curved', p: hit.worldPoint, n: [0, 1, 0], M: PL.poseOn({ p: hit.worldPoint, n: [0, 1, 0] }, st.base, st.turn) });
      return onFace(inst, f, V.add(hit.point, V.mul(f.n, f.d - V.dot(f.n, hit.point))), x, y);
    }
    if (st.planes) {
      const q = planeUnder(x, y);
      if (q) return done({ kind: 'plane', inst: q.inst, ref: q.ref, plane: q, p: q.p, n: q.n, M: PL.poseOn({ p: q.p, n: q.n }, st.base, st.turn) });
    }
    // empty space: at the depth the view turns about
    const ray = view().ray(x, y).ray, o = ray.origin.toArray(), d = ray.direction.toArray();
    const k = V.dot(V.sub(view().controls.target.toArray(), o), d) / V.dot(d, d), p = V.add(o, V.mul(d, k));
    return done({ kind: 'free', p, n: [0, 1, 0], M: PL.poseOn({ p, n: [0, 1, 0] }, st.base, st.turn) });
  }
  /** The part standing on a flat face at `local` (part coords), or at the snap point within reach of the pointer. */
  function onFace(inst, f, local, x, y) {
    const build = ST.asmBuilds.get(inst.part), W = world().get(inst.id), o = outline(build, f);
    let at = local, snap = null, d = SNAP_PX;
    for (const q of o ? PL.snapPoints(o, { holes: !hardware() }) : []) {
      const px = pxTo(V.applyMat(W, q.p), x, y);
      if (px <= d) { d = px; at = q.p; snap = q.kind; }
    }
    const p = V.applyMat(W, at), n = V.norm(V.applyDir(W, f.n));
    return done({ kind: 'face', inst: inst.id, p, n, M: PL.poseOn({ p, n }, st.base, st.turn), snap, face: f, outline: o });
  }
  /** The pointer inside the opening of a hole or pocket: the ray goes past the face (to a wall, or through), the part still stands on it.
   *  → { inst, f, local } (the hole's center; hardware keeps the pointed spot: holes are Fasten's for it) or null. */
  function holeUnder(x, y, hit) {
    if (asm().instances.length > MAX_HOLE_SEARCH) return null;
    const ray = view().ray(x, y).ray, o = ray.origin.toArray(), d = ray.direction.toArray();
    const limit = hit ? V.dot(V.sub(hit.worldPoint, o), d) - 0.01 : Infinity;
    let best = null, near = limit;
    for (const inst of asm().instances) {
      if (inst.hidden || carried(inst.id)) continue;
      const build = ST.asmBuilds.get(inst.part), W = world().get(inst.id);
      if (!build?.mesh) continue;
      const inv = A.rigidInverse(W), lo = V.applyMat(inv, o), ld = V.applyDir(inv, d);
      for (const f of PL.flatFaces(build)) {
        const den = V.dot(ld, f.n);
        if (den > -1e-6) continue;   // faces turned away from the eye
        const k = (f.d - V.dot(lo, f.n)) / den;
        if (k >= near) continue;
        const ol = outline(build, f);
        if (!ol?.holes.length) continue;
        const at = V.add(lo, V.mul(ld, k)), uv = V.toPlane(ol.frame, at);
        const hole = ol.holes.find((h) => (h.w === h.h ? Math.hypot(uv[0] - h.c[0], uv[1] - h.c[1]) <= h.w / 2 : Math.abs(uv[0] - h.c[0]) <= h.w / 2 && Math.abs(uv[1] - h.c[1]) <= h.h / 2));
        if (hole) { near = k; best = { inst, f, local: hardware() ? at : PL.to3(ol.frame, hole.c) }; }
      }
    }
    return best;
  }
  function markTarget(now, k) {
    const m = now.marks[k], base = { inst: now.inst.id, p: m.w, n: now.n, mark: k, row: m.j };
    if (now.g.plane.kind === 'base' || now.g.plane.kind === 'ref') base.ref = now.g.plane;
    let M = PL.poseOn({ p: m.w, n: now.n }, st.base, st.turn), mate = null;
    if (hardware()) {
      mate = matePlaces().find((q) => q.inst === now.inst.id && V.dot(q.n, now.n) > 1 - 1e-6 && V.len(V.sub(q.point, m.w)) < 0.1) || null;
      if (mate) M = matePose(mate) || M;
    }
    return done({ ...base, kind: now.taken.has(k) ? 'taken' : 'mark', M, mate });
  }
  function done(q) {
    const mine = PL.boxOf(PL.bboxOf(st.build), q.M);
    q.clash = q.kind !== 'taken' && asm().instances.some((i) => !i.hidden && !carried(i.id) && !(q.mate && i.id === q.inst) && ST.asmBuilds.get(i.part)?.mesh && PL.overlaps(mine, PL.boxOf(PL.bboxOf(ST.asmBuilds.get(i.part)), world().get(i.id))));
    return q;
  }

  function words(q) {
    if (!q) return '';
    if (st.move && (q.kind === 'free' || q.kind === 'curved')) return t(q.kind === 'curved' ? 'mw693.on.curved' : 'mw693.on.none');
    const name = q.inst ? instById(q.inst)?.name || '' : '';
    const where = q.kind === 'mate' ? t('mw281.on.mate', { name, d: mm(q.mate.diameter) })
      : q.kind === 'face' ? (q.snap ? t('mw281.on.snap.' + q.snap, { name }) : t('mw281.on.face', { name }))
        : q.kind === 'plane' ? t('mw281.on.plane', { plane: q.plane.name, name })
          : q.kind === 'mark' ? t('mw281.on.mark', { n: q.mark + 1 })
            : q.kind === 'taken' ? t('mw281.on.taken', { n: q.mark + 1 })
              : q.kind === 'curved' ? t('mw281.on.curved') : t('mw281.on.free');
    return q.clash ? where + ' ' + t('mw281.clash') : where;
  }
  function update() {
    if (!live() || !st.build) return;
    const q = last && st.mode === 'place' && (!st.move || st.move.drag?.lifted) ? targetAt(last.x, last.y) : null;
    st.hover = q;
    if (q) { if (q.mark !== undefined) st.row = q.row; if (q.kind === 'taken') { if (ghost) { ghost.visible = false; view().render(); } } else showGhost(q.M, q.clash); }
    else if (ghost) { ghost.visible = false; view().render(); }
    if (info) { info.textContent = words(q); info.dataset.placeKind = q?.kind || ''; info.dataset.placeClash = q?.clash ? '1' : ''; }
  }

  // ---------------------------------------------------------------- inserting
  /** What a target's joint needs, worked out before anything changes. → { a, angle } | null (no joint) | { error } */
  function jointPlan(q) {
    if (q.kind === 'free' || q.kind === 'curved') return null;
    const inst = instById(q.inst);
    if (inst.pat || inst.mir || inst.hs) return { error: t('mw281.err.copy', { name: inst.name }) };
    if (q.mate) return { mate: q.mate };
    try {
      const build = ST.asmBuilds.get(inst.part), part = asm().parts[inst.part].part, W = world().get(inst.id);
      const a = q.ref ? { inst: inst.id, plane: JSON.parse(JSON.stringify(q.ref)), at: V.applyMat(A.rigidInverse(W), q.p).map((v) => +v.toFixed(9)) } : faceEnd(asm(), ST.asmBuilds, world(), q.inst, q.p, q.n);
      const FA = A.mateFrame(a, build, part), FB = A.mateFrame({ plane: st.base.plane, at: st.base.o }, st.build, st.src.built || st.src.part);
      const v = PL.jointValues(FA, FB, W, q.M);
      return v.ok ? { a, angle: v.angle } : { error: t('mw281.err.joint') };
    } catch (err) { return { error: err.message }; }
  }
  /** The part already in the assembly that is the same as the source, or null. */
  function samePart() {
    const s = st.src;
    if (s.kind === 'asm') return asm().parts[s.pid] ? s.pid : null;
    if (s.cfg !== null && s.cfg !== undefined) return null;
    const same = (p) => P.toJSON({ ...p, workedSeconds: undefined });   // MW.1760: the time worked is no difference
    const json = same(s.part);
    return Object.keys(asm().parts).find((k) => (!asm().parts[k].cfg || (!asm().parts[k].cfg.name && !asm().parts[k].cfg.form)) && asm().parts[k].name === s.part.name && same(P.readPart(asm().parts[k].part)) === json) || null;
  }
  /** One copy into the assembly (inside commitAsm). */
  function put(q, plan) {
    const s = st.src, a = asm(), had = samePart();
    const inst = s.cfg !== null && s.cfg !== undefined ? CFG.insertConfigured(a, { name: s.name, part: s.part }, s.cfg, { place: q.M })
      : A.insertPart(a, had ? null : s.part, { pid: had, place: q.M });
    if (ST.asmBuilds.get(inst.part)?.src !== a.parts[inst.part].part) ST.asmBuilds.set(inst.part, { ...st.build, src: a.parts[inst.part].part });
    if (!plan) return inst;
    if (plan.mate) { const w = new Map(world()); w.set(inst.id, q.M); MR.snapTo(a, ST.asmBuilds, w, inst.id, plan.mate); return inst; }
    A.addJoint(a, st.joint, JSON.parse(JSON.stringify(plan.a)), { inst: inst.id, plane: JSON.parse(JSON.stringify(st.base.plane)), at: [...st.base.o] }, { angle: plan.angle });
    return inst;
  }
  function insert(q) {
    if (q.kind === 'taken') { status(t('mw281.on.taken', { n: q.mark + 1 })); return; }
    const plan = jointPlan(q);
    if (plan?.error) { status(plan.error, true); return; }
    let inst;
    try { inst = commitAsm(t('mw281.undo.place'), () => put(q, plan)); } catch (err) { status(err.message, true); return; }
    mates = null;
    ST.asmSel = { kind: 'inst', id: inst.id };   // selected, so it can be dragged along its face at once
    ctx.renderAll(); ctx.highlightAsm();
    render();
    status(plan ? t('mw281.placed_joined', { name: inst.name, on: instById(q.inst).name }) : t('mw281.placed_free', { name: inst.name }), true);
  }

  /** One copy on every free position (row: only that row), one undo step. */
  function fill(row = null) {
    const now = gridNow();
    if (!now || !st.build) return;
    const list = now.marks.map((m, k) => k).filter((k) => !now.taken.has(k) && (row === null || now.marks[k].j === row));
    if (!list.length) { status(t('mw281.grid.none_free')); return; }
    const todo = list.map((k) => { const q = markTarget(now, k); return { q, plan: jointPlan(q) }; });
    const bad = todo.find((x) => x.plan?.error);
    if (bad) { status(bad.plan.error, true); return; }
    try { commitAsm(t('mw281.undo.fill'), () => { for (const x of todo) put(x.q, x.plan); }); } catch (err) { status(err.message, true); return; }
    mates = null;
    render();
    status(t('mw281.grid.filled', { n: todo.length }), true);
  }

  function startGrid() { st.gridId = null; st.draft = null; st.mode = 'gridface'; if (ghost) ghost.visible = false; render(); drawGrid(); view().render(); status(t('mw281.grid.pick_face'), true); }
  /** The face or plane clicked for a new grid. */
  function gridFace(x, y) {
    const q = targetAt(x, y);
    if (!q || (q.kind !== 'face' && q.kind !== 'plane' && q.kind !== 'mate')) { status(t('mw281.grid.pick_face'), true); return; }
    const inst = instById(q.inst);
    if (inst.pat || inst.mir || inst.hs) { status(t('mw281.err.copy', { name: inst.name }), true); return; }
    const build = ST.asmBuilds.get(inst.part), part = asm().parts[inst.part].part, W = world().get(inst.id);
    let o = q.outline || null, ref, face = q.face || null;
    if (q.kind === 'mate') {   // a hardware part over a hole: the face the hole opens on
      face = PL.flatFaces(build).find((f) => V.dot(V.norm(V.applyDir(W, f.n)), q.n) > 1 - 1e-6 && Math.abs(V.dot(V.sub(q.p, V.applyMat(W, V.mul(f.n, f.d))), q.n)) < 1e-3) || null;
      o = face ? outline(build, face) : null;
    }
    if (q.kind === 'plane') {
      ref = q.ref;
      const f = planeFrame(ref, build, part);
      const h = planeHalf();
      const loop = [[-h, -h], [h, -h], [h, h], [-h, h]];
      o = { frame: f, outer: loop, corners: loop, middles: [], holes: [], centre: [0, 0] };
    } else if (o) {
      const p = V.add(o.frame.o, V.add(V.mul(o.frame.x, o.centre[0]), V.mul(o.frame.y, o.centre[1])));
      ref = faceEnd(asm(), ST.asmBuilds, world(), inst.id, V.applyMat(W, p), V.norm(V.applyDir(W, o.frame.n))).plane;
    }
    if (!o) { status(t('mw281.grid.pick_face'), true); return; }
    const sx = st.sx || 20, sy = st.sy || 20;
    st.draft = { name: t('mw281.grid.name', { n: (asm().grids?.length || 0) + 1 }), inst: inst.id, plane: ref, sx, sy, outline: o, ...(PL.typedGrid(o, sx, sy) || { o: PL.to3(o.frame, o.centre), x: o.frame.x, y: o.frame.y, nx: 1, ny: 1 }) };
    st.corner = null;
    st.mode = 'place';
    render(); drawGrid();
    status(t('mw281.grid.set'), true);
  }
  function respace(sx, sy, corner = st.corner) {
    const d = st.draft;
    const g = PL.typedGrid(d.outline, sx, sy, corner);
    if (!g) { status(t('mw281.grid.err_spacing', { max: PL.MAX_POSITIONS })); render(); return; }
    st.sx = sx; st.sy = sy; st.corner = corner;
    delete d.read;
    Object.assign(d, g);
    render(); drawGrid();
  }
  function gridCorner(x, y) {
    const d = st.draft;
    if (!d) { st.mode = 'place'; render(); return; }
    const inst = instById(d.inst), W = world().get(inst.id);
    let best = null, dist = Infinity;
    for (const c of d.outline.corners) { const px = pxTo(V.applyMat(W, PL.to3(d.outline.frame, c)), x, y); if (px < dist) { dist = px; best = c; } }
    st.mode = 'place';
    if (best) respace(d.sx, d.sy, best); else render();
  }
  function readFromPart() {
    const d = st.draft, g = d && PL.readGrid(d.outline);
    if (!g) { status(t('mw281.grid.err_read'), true); return; }
    Object.assign(d, g);
    st.sx = g.sx; st.sy = g.sy;
    render(); drawGrid();
    status(PU.say(t, 'mw281.grid.read_ok', { nx: g.nx, ny: g.ny, sx: mm(g.sx), sy: mm(g.sy) }, { sx: 'len', sy: 'len' }), true);
  }
  function keepGrid() {
    const d = st.draft;
    if (!d) return;
    if ((asm().grids?.length || 0) >= PL.MAX_GRIDS) { status(t('mw281.grid.too_many', { max: PL.MAX_GRIDS })); return; }
    const { outline: _, ...g } = d;
    const kept = commitAsm(t('mw281.undo.grid_add'), () => { const a = asm(); const x = { id: 'g' + a.seq++, ...JSON.parse(JSON.stringify(g)) }; (a.grids ||= []).push(x); return x; });
    st.draft = null; st.gridId = kept.id;
    render(); drawGrid(); ctx.renderAll();
    status(t('mw281.grid.kept', { name: kept.name }), true);
  }
  function removeGrid(id) {
    const g = (asm().grids || []).find((x) => x.id === id);
    if (!g) return;
    commitAsm(t('mw281.undo.grid_remove'), () => { asm().grids = asm().grids.filter((x) => x.id !== id); if (!asm().grids.length) delete asm().grids; });
    if (st.gridId === id) st.gridId = null;
    render(); drawGrid();
    status(t('app.asm.removed', { name: g.name }));
  }
  function useGrid(id) {
    if (!st.active) open();
    st.draft = null; st.gridId = id; st.mode = 'place';
    render(); drawGrid(); update();
  }

  /** The grids in the assembly tree. */
  function treeItems() {
    const list = (asm()?.grids || []).filter((g) => instById(g.inst));
    if (!list.length) return [];
    return [el('li', { role: 'none', className: 'pc-props-sub', dataset: { gridsHead: '' } }, t('mw281.grid.tree')), ...list.map((g) => el('li', { role: 'none', className: 'pc-place-row' },
      el('button', { type: 'button', role: 'treeitem', className: 'pc-node', dataset: { grid: g.id }, 'aria-selected': String(st.active && st.gridId === g.id), title: t('mw281.grid.row_title', { name: g.name }), onclick: () => useGrid(g.id) },
        // i18n-ignore: icon class name
        el('i', { className: 'bi bi-grid-3x3-gap', 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, g.name), el('span', { className: 'pc-node-flag' }, g.nx + ' × ' + g.ny)),
      el('button', { type: 'button', className: 'pc-eye', dataset: { gridRemove: g.id }, title: t('mw281.grid.remove', { name: g.name }), 'aria-label': t('mw281.grid.remove', { name: g.name }), onclick: () => removeGrid(g.id) },
        // i18n-ignore: icon class name
        el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }))))];
  }

  // ---------------------------------------------------------------- dragging a part that is already placed
  /** Why this placed part cannot be picked up, or null. */
  function refusal(inst) {
    const name = inst.name;
    if (inst === asm().instances[0]) return t('mw693.err.ground', { name });
    if (inst.pat || inst.mir || inst.hs) return t('mw693.err.copy', { name });
    if (inst.sub || (asm().groups || []).some((g) => g.parts.includes(inst.id))) return t('mw693.err.locked', { name });
    const held = heldInfo(asm(), inst.id);   // MW.1756: a part that joints hold is picked up; the drop asks
    if (held.why) return heldWhy(held.why, name);
    if (inst.hidden || !ST.asmBuilds.get(inst.part)?.mesh) return t('mw281.no_solid', { name });
    return null;
  }
  /** What goes with a part that is picked up: all it is joined to; for a held part only what hangs on it (MW.1756). */
  const movingWith = (id) => heldInfo(asm(), id).loose || PL.joinedTo(asm(), id);
  function openMove(id) {
    if (!inAsm()) return;
    const inst = instById(id);
    if (!inst) return;
    if (!ready()) { status(t('asm.fasten.building'), true); return; }
    const why = refusal(inst);
    if (why) { status(why, true); return; }
    bind(); watch(); stop();
    ST.fasten?.cancel(); ST.jointPick = null; ST.asmTools?.stopGizmo(); ST.measure?.stop?.();
    if (ST.asmTools?.state.viewId) { ST.asmTools.state.viewId = null; ctx.showInstances(); }
    const p = asm().parts[inst.part];
    st.active = true; st.mode = 'place'; st.draft = null; st.gridId = null; st.turn = 0; st.flip = false; st.face = null; st.hover = null; mates = null; last = null; seq++;
    st.move = { id, with: movingWith(id), drag: null };
    st.src = { kind: 'move', pid: inst.part, part: p.part, name: p.name };
    st.build = ST.asmBuilds.get(inst.part);
    dropGhost(); view().setOverlay('asm-place-grid', null);
    rebase(); render(); drawPlanes(); ctx.updateTools();
    status(t('mw693.start', { name: inst.name }), true);
  }
  /** The press on the part: from here it follows the pointer. The face pressed on is the one that goes down. */
  function startDrag(e) {
    const m = st.move;
    if (m.drag || e.button !== 0 || !ready()) return;
    const h = view().pickAt(e.clientX, e.clientY, { planes: false, edges: false });
    if (h?.inst !== m.id) return;
    const move = (ev) => {
      const d = m.drag;
      if (!d || ev.pointerId !== d.pointer) return;
      if (!d.lifted && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) <= 4) return;
      if (!d.lifted) lift(h);
      last = { x: ev.clientX, y: ev.clientY };
      schedule();
    };
    const up = (ev) => {
      const d = m.drag;
      if (!d || ev.pointerId !== d.pointer) return;
      const lifted = d.lifted;
      if (lifted && ev.type === 'pointerup') { drop(ev.clientX, ev.clientY); return; }
      if (lifted) stop(true);   // the system took the pointer: the part stays where it was
      else endDrag();
    };
    m.drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY, lifted: false, move, up };
    view().controls.enabled = false;
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
  }
  function endDrag() {
    const d = st.move?.drag;
    if (!d) return;
    window.removeEventListener('pointermove', d.move, true); window.removeEventListener('pointerup', d.up, true); window.removeEventListener('pointercancel', d.up, true);
    view().controls.enabled = true;
    st.move.drag = null;
  }
  function lift(h) {
    st.move.drag.lifted = true;
    const f = faceUnder(st.build, h), k = f ? PL.flatFaces(st.build).indexOf(f) : -1;
    st.face = k < 0 ? null : k;
    rebase();
    st.turn = (PL.headingTurn(world().get(st.move.id), st.base, [0, 1, 0]) + st.turn) % 360;
    mates = null;
    ctx.showInstances();
    render();
  }
  /** Release: onto a flat face, a plane or a hole that fits it is one undo step; anywhere else the part stays where it was. */
  async function drop(x, y) {
    const id = st.move.id, name = instById(id).name;
    const q = targetAt(x, y);
    const plan = q && ['face', 'mate', 'plane'].includes(q.kind) ? jointPlan(q) : undefined;
    if (!plan || plan.error) {
      const why = plan?.error || t(q?.kind === 'curved' ? 'mw693.err.curved' : 'mw693.err.no_face', { name });
      stop(); status(why, true); return;
    }
    const base = st.base, type = st.joint, on = instById(q.inst).name;
    const held = heldInfo(asm(), id);   // MW.1756
    stop();
    // a remembered mate goes only onto a part with no joint of its own; say so before anything is removed
    if (held.joints && plan.mate && asm().joints.some((j) => !held.joints.includes(j) && (j.a.inst === id || j.b.inst === id))) { status(t('asm.mate.err.joined', { name }), true); return; }
    if (held.joints && !(await askRelease(ctx.ask, held, name))) return;
    try {
      commitAsm(t('mw693.undo'), () => {
        if (held.joints) releaseHeld(asm(), id, world(), ST.asmPlace.loops);
        const inst = instById(id);
        inst.place = [...q.M];
        if (plan.mate) { const w = new Map(world()); w.set(id, q.M); MR.snapTo(asm(), ST.asmBuilds, w, id, plan.mate); return; }
        A.addJoint(asm(), type, JSON.parse(JSON.stringify(plan.a)), { inst: id, plane: JSON.parse(JSON.stringify(base.plane)), at: [...base.o] }, { angle: plan.angle });
      });
    } catch (err) { status(err.message, true); return; }
    ST.asmSel = { kind: 'inst', id };
    ctx.renderAll(); ctx.highlightAsm();
    status(t('mw693.done', { name, on }), true);
  }

  // ---------------------------------------------------------------- the card
  const baseLabel = (f) => {
    const a = AXES.find(([d]) => V.dot(f.n, d) > 1 - 1e-6);
    return PU.say(t, 'mw281.base.face', { dir: t('mw281.dir.' + (a ? a[1] : 'sloped')), area: V.fmt(f.area, 1) }, { area: 'area' });
  };
  function render() {
    if (!st.active) return;
    if (!card) { card = el('div', { className: 'pc-measure pc-place', role: 'region', dataset: { asmPlace: '' } }); ui.gl.parentElement.append(card); }
    card.setAttribute('aria-label', t(st.move ? 'mw693.title' : 'mw281.title'));
    if (st.move) { renderMove(); return; }
    const s = st.src;
    const parts = Object.entries(asm().parts).filter(([, p]) => !p.part.mirrored);
    const now = !s ? 'std' : s.kind === 'asm' ? s.pid : s.kind;
    const srcSel = selectInput([...parts.map(([pid, p]) => [pid, p.name]), ['std', t('mw281.src.std')], ['file', t('mw281.src.file')]], now, (v) => {
      if (v === 'std') { if (st.hole) st.std.size = null; useStandard(); }
      else if (v === 'file') { file.click(); render(); }
      else usePart(v);
    });
    srcSel.dataset.placeSource = '';
    const file = el('input', { type: 'file', accept: '.json,.partcraft', hidden: true, dataset: { placeFile: '' } });
    file.addEventListener('change', () => { const f = file.files[0]; if (f) useFile(f); });
    const rows = [...field(t('mw281.src'), srcSel)];
    if (s?.kind === 'std' && st.templates) {
      const SP = st.templates;
      if (!st.gallery) {
        const G = st.galleryMod;
        st.gallery = G.galleryOf({ el, t, SP, value: st.std.family, picture: (id) => G.pictureOf(SP, id, buildPart, P), onPick: (id) => { st.std.family = id; st.std.size = null; useStandard(); } });
      }
      st.gallery.set(st.std.family);
      rows.push(st.gallery.root);
      const fam = selectInput(SP.ALL_TEMPLATES.map((x) => [x.id, x.name + ' (' + x.standard + ')']), st.std.family, (v) => { st.std.family = v; st.std.size = null; useStandard(); });
      fam.dataset.placeFamily = '';
      const size = selectInput(SP.templateSizes(st.std.family).map((z) => [z.size, z.name]), st.std.size, (v) => { st.std.size = v; useStandard(); });
      size.dataset.placeSize = '';
      rows.push(...field(t('std.gallery.family'), fam), ...field(t('app.std.size'), size));
      if (st.hole && size.value && holeSize(SP, st.std.family) === st.std.size) rows.push(el('p', { className: 'pc-note', dataset: { placeHoleSize: '' } }, t('std.gallery.hole', { d: Number(st.hole.toFixed(3)) })));
    }
    if (st.build) {
      const base = selectInput([['', t('mw281.base.auto')], ...PL.flatFaces(st.build).slice(0, 40).map((f, k) => [String(k), baseLabel(f)])], st.face === null ? '' : String(st.face), (v) => { st.face = v === '' ? null : Number(v); st.flip = false; rebase(); setTimeout(render, 0); update(); });
      base.dataset.placeBase = '';
      rows.push(...field(t('mw281.base'), base));
    }
    const joint = selectInput([['planar', t('mw281.joint.planar')], ['rigid', t('mw281.joint.rigid')]], st.joint, (v) => { st.joint = v; });
    joint.dataset.placeJoint = '';
    rows.push(...field(t('mw281.joint'), joint));
    const planes = check(t('mw281.planes'), st.planes, (v) => { st.planes = v; drawPlanes(); update(); });
    planes.dataset.placePlanes = '';
    info = el('p', { className: 'pc-note', role: 'status', dataset: { placeInfo: '' } }, words(st.hover));
    const kids = [
      el('div', { className: 'pc-measure-head' }, el('strong', {}, t('mw281.title')), btn(t('app.btn.close'), () => stop(true), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { placeClose: '' } })),
      el('div', { className: 'pc-props' }, ...rows, planes), file,
      s?.kind === 'file' ? el('p', { className: 'pc-note', dataset: { placeFileName: '' } }, s.file) : '',
      el('div', { className: 'pc-actions' },
        btn(t('mw281.turn', { deg: st.turn }), () => turn(1, false), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { placeTurn: String(st.turn) } }),
        btn(t('mw281.flip'), () => flip(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { 'aria-pressed': String(st.flip), dataset: { placeFlip: '' } })),
      el('p', { className: 'pc-note' }, t('mw281.keys')),
      hardware() ? el('p', { className: 'pc-note' }, t('mw281.hardware_note')) : '',
      info, ...gridNodes()];
    const had = st.gallery && st.gallery.root.contains(document.activeElement) ? document.activeElement : null;
    card.replaceChildren(...kids);
    if (had && document.activeElement !== had) had.focus();   // the gallery's nodes were moved, not remade
  }
  /** The card while a placed part is being dragged: the joint, the planes, Turn and Flip. */
  function renderMove() {
    const joint = selectInput([['planar', t('mw281.joint.planar')], ['rigid', t('mw281.joint.rigid')]], st.joint, (v) => { st.joint = v; });
    joint.dataset.placeJoint = '';
    const planes = check(t('mw281.planes'), st.planes, (v) => { st.planes = v; drawPlanes(); update(); });
    planes.dataset.placePlanes = '';
    info = el('p', { className: 'pc-note', role: 'status', dataset: { placeInfo: '' } }, words(st.hover));
    const turned = +st.turn.toFixed(1);
    card.replaceChildren(
      el('div', { className: 'pc-measure-head' }, el('strong', {}, t('mw693.title')), btn(t('app.btn.cancel'), () => stop(true), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { placeClose: '' } })),
      el('div', { className: 'pc-props' }, ...field(t('mw281.joint'), joint), planes),
      heldInfo(asm(), st.move.id).joints ? el('p', { className: 'pc-note', dataset: { asmHeldNote: '' } }, heldNote(heldInfo(asm(), st.move.id))) : '',   // MW.1756
      el('div', { className: 'pc-actions' },
        btn(t('mw281.turn', { deg: turned }), () => turn(1, false), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { placeTurn: String(turned) } }),
        btn(t('mw281.flip'), () => flip(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { 'aria-pressed': String(st.flip), dataset: { placeFlip: '' } })),
      el('p', { className: 'pc-note' }, t('mw693.keys')),
      hardware() ? el('p', { className: 'pc-note' }, t('mw281.hardware_note')) : '',
      info);
  }
  function gridNodes() {
    const head = el('p', { className: 'pc-props-sub' }, t('mw281.grid.title'));
    if (st.mode === 'gridface' || st.mode === 'corner') {
      return [head, msg(t(st.mode === 'corner' ? 'mw281.grid.pick_corner' : 'mw281.grid.pick_face')), el('div', { className: 'pc-actions' }, btn(t('app.btn.cancel'), () => { st.mode = 'place'; render(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { gridCancel: '' } }))];
    }
    const g = grid();
    if (!g) return [head, el('div', { className: 'pc-actions' }, btn(t('mw281.grid.new'), () => startGrid(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { gridNew: '' } }))];
    const now = gridNow(g);
    const count = el('p', { className: 'pc-note', dataset: { gridCount: String(now?.marks.length || 0), gridTaken: String(now?.taken.size || 0) } },
      now ? t('mw281.grid.count', { n: now.marks.length, taken: now.taken.size, nx: g.nx, ny: g.ny }) : t('mw281.grid.lost'));
    if (st.draft) {
      const name = el('input', { type: 'text', className: 'pc-input', id: 'pc-grid-name', value: g.name, maxLength: 60, dataset: { gridName: '' } });
      name.addEventListener('change', () => { const v = name.value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60); if (v) st.draft.name = v; });
      const sx = numInput(g.sx, (v) => setTimeout(() => respace(v, st.draft.sy), 0), { min: 0.001 });
      const sy = numInput(g.sy, (v) => setTimeout(() => respace(st.draft.sx, v), 0), { min: 0.001 });
      sx.dataset.gridSx = ''; sy.dataset.gridSy = '';
      return [head, el('div', { className: 'pc-props' }, ...field(t('mw281.grid.name_field'), name), ...field(t('mw281.grid.sx'), sx), ...field(t('mw281.grid.sy'), sy)), count,
        el('div', { className: 'pc-actions' },
          btn(t('mw281.grid.corner'), () => { st.mode = 'corner'; render(); status(t('mw281.grid.pick_corner'), true); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { gridCorner: '' } }),
          btn(t('mw281.grid.read'), () => readFromPart(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { gridRead: '' } }),
          btn(t('mw281.grid.keep'), () => keepGrid(), 'pc-btn btn-plot btn-xs-cc pc-btn-sm is-primary', { dataset: { gridKeep: '' } }),
          btn(t('mw281.grid.discard'), () => { st.draft = null; render(); drawGrid(); update(); }, 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm', { dataset: { gridDiscard: '' } }))];
    }
    const free = now ? now.marks.length - now.taken.size : 0;
    return [head, el('p', {}, el('strong', {}, g.name), ' · ' + PU.num(g.sx) + ' × ' + PU.num(g.sy)), count,
      el('div', { className: 'pc-actions' },
        btn(t('mw281.grid.fill_row'), () => fill(st.row), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { disabled: !free || !st.build, dataset: { gridFillRow: '' } }),
        btn(t('mw281.grid.fill_all'), () => fill(), 'pc-btn btn-plot btn-xs-cc pc-btn-sm is-primary', { disabled: !free || !st.build, dataset: { gridFillAll: '' } }),
        btn(t('mw281.grid.stop'), () => { st.gridId = null; render(); drawGrid(); ctx.renderAll(); update(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { gridStop: '' } }))];
  }

  // ---------------------------------------------------------------- the pointer and the keys
  /** A click in the view. → true when this tool took it. */
  function pick() {
    if (!live()) return false;
    if (st.move) return true;   // the part is moved by dragging; a click does nothing
    const at = down || last;
    if (!at) return true;
    if (!ready()) { status(t('asm.fasten.building'), true); return true; }
    if (st.mode === 'gridface') { gridFace(at.x, at.y); return true; }
    if (st.mode === 'corner') { gridCorner(at.x, at.y); return true; }
    if (!st.build) { status(t('mw281.wait'), true); return true; }
    last = at;
    const q = targetAt(at.x, at.y);
    if (q) insert(q);
    return true;
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); }); };

  /** A part held by a planar joint: drag it in the view and it slides on its face (the joint's two distances), one undo step. */
  function startSlide(e) {
    if (st.active || e.button !== 0 || !inAsm() || ST.asmSel?.kind !== 'inst' || ST.jointPick || ST.fasten?.mode || ST.measure?.active || ST.asmTools?.gizmo || ST.asmTools?.state.viewId || !ready()) return;
    if (ST.pose?.dragMoves() === 'none') return;   // MW.1387 Nothing moves: no slide along the face either
    const id = ST.asmSel.id, joints = asm().joints.filter((j) => j.a.inst === id || j.b.inst === id);
    const j = joints.length === 1 && joints[0].type === 'planar' && joints[0].b.inst === id && !joints[0].sub && !A.centeredFaces(joints[0]) ? joints[0] : null;
    if (!j) return;
    const h = view().pickAt(e.clientX, e.clientY, { planes: false, edges: false });
    if (h?.inst !== id) return;
    const target = instById(j.a.inst);
    let F;
    try { F = V.matMul(world().get(target.id), A.mateFrame(j.a, ST.asmBuilds.get(target.part), asm().parts[target.part].part)); } catch { return; }
    const x = V.norm(V.applyDir(F, [1, 0, 0])), y = V.norm(V.applyDir(F, [0, 1, 0])), n = V.norm(V.applyDir(F, [0, 0, 1]));
    const onFace = (cx, cy) => {
      const ray = view().ray(cx, cy).ray, o = ray.origin.toArray(), d = ray.direction.toArray(), den = V.dot(d, n);
      return Math.abs(den) < 1e-6 ? null : V.add(o, V.mul(d, V.dot(V.sub(h.worldPoint, o), n) / den));
    };
    const from = onFace(e.clientX, e.clientY);
    if (!from) return;
    const was = { dx: j.dx, dy: j.dy }, jid = j.id;
    let moved = null;
    const set = (v) => { const q = asm().joints.find((z) => z.id === jid); for (const k of ['dx', 'dy']) { if (v[k] === undefined) delete q[k]; else q[k] = v[k]; } };
    view().controls.enabled = false;
    let slid = [0, 0], wheeled = false, last2 = null;   // slid: the pointer's way along the face (MW.1307 adds the wheel's steps to it)
    let extra = [0, 0];
    const held = {};
    const apply = () => {
      moved = { dx: +((was.dx || 0) + slid[0] + extra[0]).toFixed(6), dy: +((was.dy || 0) + slid[1] + extra[1]).toFixed(6) };
      set(moved);
      ST.asmPlace = A.placeAll(asm(), ST.asmBuilds, { prev: ST.asmPlace });
      ctx.showInstances();
    };
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) <= 4) return;
      const to = onFace(ev.clientX, ev.clientY);
      if (!to) return;
      const d = V.sub(to, from);
      slid = [V.dot(d, x), V.dot(d, y)]; last2 = [ev.clientX, ev.clientY];
      apply();
    };
    const wheel = (ev) => {
      const n = takeNotch(held, ev);
      if (!n) return;
      const b = view().box, size = b ? Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) : 100;
      const dir = last2 && Math.hypot(last2[0] - e.clientX, last2[1] - e.clientY) > 4 ? heading([0, 0], slid) : [1, 0];
      extra = alongDrag(extra, dir, n, dragStep({ size, shift: ev.shiftKey, ctrl: ev.ctrlKey }));
      wheeled = true;
      apply();
    };
    const off = () => {
      window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true);
      window.removeEventListener('wheel', wheel, { capture: true }); window.removeEventListener('keydown', esc, true); window.removeEventListener('blur', up);
      view().controls.enabled = true;
    };
    const esc = (ev) => {
      if (ev.key !== 'Escape' || !moved) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      off(); set(was);
      ST.asmPlace = A.placeAll(asm(), ST.asmBuilds, { prev: ST.asmPlace });
      ctx.showInstances();
      window.addEventListener('pointerup', (u) => u.stopPropagation(), { capture: true, once: true });
    };
    const up = (ev) => {
      off();
      if (!moved) return;
      if (wheeled && ev?.type === 'pointerup') ev.stopPropagation();
      set(was);
      commitAsm(t('mw281.undo.slide'), () => set(moved));
      status(t('mw281.slid', { name: instById(id).name }));
    };
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
    window.addEventListener('wheel', wheel, { capture: true, passive: false }); window.addEventListener('keydown', esc, true); window.addEventListener('blur', up);
  }

  function bind() {
    if (bound) return;
    bound = true;
    canvas().addEventListener('pointermove', (e) => { if (!live() || e.buttons) return; last = { x: e.clientX, y: e.clientY }; schedule(); });
    canvas().addEventListener('pointerleave', () => { last = null; if (live()) schedule(); });
    // before the view's own listeners: the wheel turns the part while one is being placed (Ctrl + wheel and a pinch still zoom)
    canvas().parentElement.addEventListener('wheel', (e) => {
      if (!live() || e.target !== canvas() || e.ctrlKey || e.metaKey || st.mode !== 'place' || !st.build || view().isPad?.(e)) return;
      e.preventDefault(); e.stopPropagation();
      const d = e.deltaY || e.deltaX;
      if (!d || e.timeStamp - wheelAt < 40) return;
      wheelAt = e.timeStamp;
      turn(d > 0 ? 1 : -1, e.shiftKey);
    }, { capture: true, passive: false });
    window.addEventListener('keydown', (e) => {
      if (!live() || document.querySelector('.pc-dialog') || e.ctrlKey || e.metaKey || e.altKey) return;
      const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName || '') && e.target.type !== 'checkbox';
      const k = e.key.toLowerCase();
      if (e.key === 'Escape') { if (st.mode !== 'place') { st.mode = 'place'; render(); } else stop(true); }
      else if (!typing && k === 'r') turn(1, e.shiftKey);
      else if (!typing && k === 'f') flip();
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
  }

  /** The canvas listeners a drag along a face needs are there as soon as an assembly is open. */
  let slideBound = false;
  function watch() {
    if (!slideBound && ST.view) {
      slideBound = true;
      canvas().addEventListener('pointerdown', (e) => { if (st.active && e.button === 0) down = { x: e.clientX, y: e.clientY }; });
      canvas().parentElement.addEventListener('pointerdown', (e) => { if (e.target === canvas()) { if (st.move) startDrag(e); else if (st.active) down = { x: e.clientX, y: e.clientY }; else startSlide(e); } }, true);
    }
  }

  /** After the assembly changed (a rebuild, Undo) or the screen did. */
  function refresh() {
    watch();
    if (!st.active) return;
    if (!inAsm()) { stop(); return; }
    mates = null;
    if (st.move) {   // an undo or a rebuild while the card is open
      const inst = instById(st.move.id);
      if (!inst || refusal(inst)) { stop(); return; }
      if (ST.asmBuilds.get(inst.part) !== st.build) { openMove(inst.id); return; }
      st.move.with = movingWith(inst.id);
    }
    if (st.gridId && !(asm().grids || []).some((g) => g.id === st.gridId && instById(g.inst))) st.gridId = null;
    if (st.draft && !instById(st.draft.inst)) st.draft = null;
    if (st.src?.kind === 'asm') {
      const p = asm().parts[st.src.pid];
      if (!p) { st.src = { ...st.src, kind: 'std' }; st.build = null; dropGhost(); useStandard(); }   // its last copy was undone or removed
      else if (p.part !== st.src.part) usePart(st.src.pid);
    }
    render(); drawPlanes(); drawGrid(); update();
  }

  return {
    get active() { return st.active; }, toggle, open, openMove, stop, pick, refresh, treeItems,
    /** The part in the hand: the view leaves it out, and the pointer goes through the parts joined to it. */
    lifted: () => (st.move?.drag?.lifted ? { id: st.move.id, with: st.move.with } : null),
    /** For the checks: what the card shows now. */
    report: () => ({ active: st.active, moving: st.move?.id || null, lifted: !!st.move?.drag?.lifted, kind: st.hover?.kind || null, clash: !!st.hover?.clash, matrix: st.hover?.M || null, point: st.hover?.p || null, turn: st.turn, flip: st.flip, mark: st.hover?.mark ?? null, ready: !!st.build, shown: !!ghost?.visible }),
    screenOf: (p) => screen(p),
    marks: () => { const now = gridNow(); return now ? now.marks.map((m, k) => ({ p: m.w, at: screen(m.w), taken: now.taken.has(k) })) : []; },
  };
}
