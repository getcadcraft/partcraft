/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-sheet.js (0.12 ORS4.14): the assembly drawing, made on the mesh kernel from the placed parts. The drawing is the same
 * kind of thing as a part's (drawing-model.js: several views, sheets, notes, tables, revisions), saved as asm.drawing in the
 * assembly file, plus the parts list (asm-parts-list.js), balloons (drawing-items.js) and the exploded view its pictorial
 * view shows (drawing.explode). Its views are projections of the facets: nothing here is exact. DOM-free.
 *
 *   asmDrawingNew(asm, builds, world, M) → a first drawing: front, top, right and isometric views left of the parts list
 *   asmScene(asm, builds, world, shown) → { mesh (all parts, with .pieces), shownMesh, instances, world, shown, bbox }
 *   asmViewData(scene, drawing, M) → the data composeSheet draws (drawing.js meshViews; the isometric view from `shown`)
 *   asmTrails(view, data…) chain lines of an exploded view
 *   hitInstance(scene, map, uv) → { inst, point } the part seen at a place in a view, or null
 *   asmInfo(scene, asm, builds, drawing) → { rows, bom, numberOf(inst), pointOn(item, map) } for composeSheet's `asm`
 *   autoBalloons(scene, info, drawing, sheet, viewId) → { made: [balloon…], hidden: [part name…], already }
 */
import * as V from './vec.js';
import * as A from './assembly.js';
import { bomRows, listing, rowKeyOf } from './bom.js';
import { assemblyMesh } from './asm-drawing.js';
import { meshViews, meshEdges, meshWithout, viewHide, projectView, bodyOwner, VIEWS, SCALES, composeSheet } from './drawing.js';
import { newPartsList, partsRows, syncPartsList, listCols } from './asm-parts-list.js';
import { listRows } from './asm-addon-rows.js';   // MW.520
import { partsRecord, tableGeometry, BALLOON_R } from './drawing-items-draw.js';
import { tangentSegments, asksPerBody } from './drawing-tangent.js';   // MW.1136, MW.1272
import { hatchOf, uncutFor } from './drawing-cut.js';   // 0.14 MW.178
import { kindOf } from './socket-reach.js';
import { asmDims } from './asm-dims.js';   // MW.1433
import { exportMesh } from './bodies.js';   // 0.14 MW.248
import { statePlaces, movedParts, ticked } from './asm-state-view.js';   // 0.14 MW.396

const boxOfMesh = (m) => {
  const P = m.positions, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], P[i + k]); max[k] = Math.max(max[k], P[i + k]); }
  return { min, max };
};

/** The whole assembly as one mesh with its parts kept apart in .pieces (for cuts). */
function meshOf(instances, builds, world, cut, faces = false) {   // cut (MW.782): (copy, mesh) → the mesh with its assembly cuts
  const items = instances.map((i) => ({ mesh: cut ? cut(i, builds.get(i.part).mesh) : builds.get(i.part).mesh, matrix: world.get(i.id) }));
  const mesh = assemblyMesh(items, { faces });
  mesh.pieces = items.map((it, k) => ({ ...assemblyMesh([it], { faces }), part: instances[k].part, inst: instances[k].id }));   // MW.178: whose each piece is
  // MW.1272, MW.1479: whose each triangle is, the pieces standing one after the other: the placed copy (its edges' look, chosen per
  // part in a view; hidden by a saved view). partOf: a choice kept under a part's id (an earlier lab drawing) still holds for its copies.
  mesh.bodyOfTri = []; mesh.tris = []; mesh.partOf = Object.fromEntries(mesh.pieces.map((p) => [p.inst, p.part]));
  for (const p of mesh.pieces) for (let t = 0; t < p.indices.length / 3; t++) { mesh.bodyOfTri.push(p.inst); mesh.tris.push(p.inst); }
  return mesh;
}

export function asmScene(asm, builds, world, shown = null, cut = null, tangent = false) {   // tangent (MW.1136): keep the faces so tangent edges can be found
  const instances = asm.instances.filter((i) => builds.get(i.part)?.mesh && world.get(i.id));
  // MW.248: the parts' reference bodies are not drawn
  const drawn = new Map(builds);
  for (const [pid, p] of Object.entries(asm.parts || {})) { const b = builds.get(pid); if (b?.mesh && b.faceBody) drawn.set(pid, { ...b, mesh: exportMesh(p.part, b, { hidden: false }) }); }
  const mesh = meshOf(instances, drawn, world, cut, tangent);
  const moved = shown && instances.some((i) => shown.get(i.id) !== world.get(i.id));
  return { asm, drawn, instances, builds, world, cut, fasteners: fastenerParts(asm), shown: moved ? shown : world, mesh, shownMesh: moved ? meshOf(instances, drawn, shown, cut, tangent) : mesh, bbox: instances.length ? boxOfMesh(mesh) : { min: [0, 0, 0], max: [1, 1, 1] }, grids: new Map() };
}

/** 0.14 MW.178: the parts the assembly knows as standard screws, nuts and washers (marked as such, or from the standard parts). */
export const fastenerParts = (asm) => Object.entries(asm.parts || {}).filter(([, p]) => p.fastener?.kind || (p.part?.stdPart && kindOf(p.part.stdPart.family))).map(([pid]) => pid);

export function asmViewData(scene, drawing, M) {
  const mesh = drawing.cut ? { ...scene.mesh, cut: (viewId) => uncutFor(drawing.cut, viewId, scene.fasteners) } : scene.mesh;
  const data = meshViews(mesh, { M, section: drawing.section, drawing });
  if (scene.shownMesh !== scene.mesh) {
    const off = viewHide(drawing, 'iso'), shown = off.size ? meshWithout(scene.shownMesh, off) : scene.shownMesh;   // MW.1580
    if (shown.indices.length) {
      const info = meshEdges(shown), tangent = shown.triFace ? tangentSegments(shown, info, asksPerBody(drawing) ? bodyOwner(shown) : null) : null;   // MW.1136
      data.views.iso = projectView(shown, info, VIEWS.iso, { hidden: false, tangent });
    }
  }
  data.threads = [];
  addStateLines(scene, drawing, data);
  return data;
}

/**
 * 0.14 MW.396: the parts of other saved states that sit elsewhere than now, as each ticked view sees them: their own visible
 * outline and sharp edges (each state's moved parts drawn alone, no hidden-line removal against the view), kept as view.phantom
 * for composeSheet's phantom pen. The view's box grows about its own middle, so the view keeps its place. view.stateable marks
 * the views that can be ticked. Exploded isometric, section and flat views take none.
 */
function addStateLines(scene, drawing, data) {
  const asm = scene.asm;
  if (!asm) return;
  for (const [k, view] of Object.entries(data.views)) {
    const basis = view.basis || VIEWS[k];
    if (!basis || view.cut || view.flat || view.unfold || (k === 'iso' && scene.shown !== scene.world)) continue;
    view.stateable = true;
    const ids = ticked(drawing, k, asm);
    if (!ids.length) continue;
    const segs = [];
    for (const id of ids) {
      const off = viewHide(drawing, k), moved = stateMesh(scene, id), st = moved && off.size ? meshWithout(moved, off) : moved;   // MW.1580: a part left out of the view is left out of its states too
      if (!st || !st.indices.length) continue;
      segs.push(...projectView(st, meshEdges(st), basis, { hidden: false }).visible);
    }
    if (!segs.length) continue;
    view.phantom = segs;
    const b = view.box, cu = (b.u0 + b.u1) / 2, cv = (b.v0 + b.v1) / 2;
    let hu = (b.u1 - b.u0) / 2, hv = (b.v1 - b.v0) / 2;
    for (const g of segs) for (const [u, v] of [[g[0], g[1]], [g[2], g[3]]]) { hu = Math.max(hu, Math.abs(u - cu)); hv = Math.max(hv, Math.abs(v - cv)); }
    view.box = { u0: cu - hu, u1: cu + hu, v0: cv - hv, v1: cv + hv };
  }
}

/** The moved parts of state `id` as one mesh (cached on the scene), or null when nothing moved. */
function stateMesh(scene, id) {
  scene.stateMeshes ||= new Map();
  if (scene.stateMeshes.has(id)) return scene.stateMeshes.get(id);
  let mesh = null;
  const places = statePlaces(scene.asm, scene.builds, id);
  const moved = places ? movedParts(scene.asm, scene.world, places, id) : [];
  const items = scene.instances.filter((i) => moved.includes(i.id) && places.get(i.id)).map((i) => ({ mesh: scene.drawn.get(i.part).mesh, matrix: places.get(i.id) }));
  if (items.length) mesh = assemblyMesh(items);
  scene.stateMeshes.set(id, mesh);
  return mesh;
}

/** The matrices a view shows: the built-in isometric view shows the exploded places when the drawing asks for them. */
const worldFor = (scene, viewId) => (viewId === 'iso' ? scene.shown : scene.world);

// ---------------------------------------------------------------- which part is where
/** The triangles of a view, in view coordinates, sorted into a grid. */
function gridFor(scene, map) {
  const exploded = map.id === 'iso' && scene.shown !== scene.world;
  const key = (exploded ? 'x' : 'w') + [...map.basis.right, ...map.basis.up].map((v) => v.toFixed(9)).join(',') + (map.bodyHide ? '|' + [...map.bodyHide].sort().join(',') : '');
  let g = scene.grids.get(key);
  if (g) return g;
  const mesh = exploded ? scene.shownMesh : scene.mesh, tris = [];
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  mesh.pieces.forEach((piece, k) => {
    if (map.bodyHide?.has(piece.inst)) return;   // MW.1580: a part this view leaves out is not there to be hit
    const P = piece.positions, I = piece.indices, n = P.length / 3;
    const uvw = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
      uvw[i * 3] = V.dot(p, map.basis.right); uvw[i * 3 + 1] = V.dot(p, map.basis.up); uvw[i * 3 + 2] = V.dot(p, map.basis.dir);
    }
    for (let q = 0; q < I.length; q += 3) {
      const c = [I[q], I[q + 1], I[q + 2]].map((i) => [uvw[i * 3], uvw[i * 3 + 1], uvw[i * 3 + 2]]);
      const area = (c[1][0] - c[0][0]) * (c[2][1] - c[0][1]) - (c[2][0] - c[0][0]) * (c[1][1] - c[0][1]);
      if (Math.abs(area) < 1e-12) continue;   // seen edge-on
      tris.push({ k, c, area });
      for (const p of c) { u0 = Math.min(u0, p[0]); v0 = Math.min(v0, p[1]); u1 = Math.max(u1, p[0]); v1 = Math.max(v1, p[1]); }
    }
  });
  const N = Math.max(1, Math.min(160, Math.ceil(Math.sqrt(tris.length))));
  const cw = Math.max(1e-9, (u1 - u0) / N), ch = Math.max(1e-9, (v1 - v0) / N), cells = new Map();
  const at = (x, lo, w) => Math.max(0, Math.min(N - 1, Math.floor((x - lo) / w)));
  for (const t of tris) {
    const xs = t.c.map((p) => p[0]), ys = t.c.map((p) => p[1]);
    for (let i = at(Math.min(...xs), u0, cw); i <= at(Math.max(...xs), u0, cw); i++) for (let j = at(Math.min(...ys), v0, ch); j <= at(Math.max(...ys), v0, ch); j++) {
      const id = i * N + j;
      let list = cells.get(id); if (!list) cells.set(id, (list = []));
      list.push(t);
    }
  }
  g = { tris, cells, N, u0, v0, cw, ch, at };
  scene.grids.set(key, g);
  return g;
}

/** The nearest facet at (u, v) → { k (instance index), depth } or null. */
function topAt(g, u, v) {
  const list = g.cells.get(g.at(u, g.u0, g.cw) * g.N + g.at(v, g.v0, g.ch));
  let best = null;
  for (const t of list || []) {
    const [a, b, c] = t.c;
    const s = ((u - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (v - a[1])) / t.area;
    const r = ((b[0] - a[0]) * (v - a[1]) - (u - a[0]) * (b[1] - a[1])) / t.area;
    if (s < -1e-9 || r < -1e-9 || s + r > 1 + 1e-9) continue;
    const depth = a[2] + s * (b[2] - a[2]) + r * (c[2] - a[2]);
    if (!best || depth > best.depth) best = { k: t.k, depth };
  }
  return best;
}

export const canBalloon = (map) => !!map.basis && !map.unfold && map.kind !== 'section' && map.kind !== 'flat';

/** The part seen at view coordinates uv (looking within `reach` view mm when the point itself is on no face). */
export function hitInstance(scene, map, uv, reach = 0) {
  if (!canBalloon(map)) return null;
  const g = gridFor(scene, map);
  const tries = [[0, 0]];
  for (const r of reach ? [reach / 3, reach] : []) for (let i = 0; i < 12; i++) tries.push([r * Math.cos(i * Math.PI / 6), r * Math.sin(i * Math.PI / 6)]);
  for (const [du, dv] of tries) {
    const u = uv[0] + du, v = uv[1] + dv, hit = topAt(g, u, v);
    if (!hit) continue;
    const point = V.add(V.add(V.mul(map.basis.right, u), V.mul(map.basis.up, v)), V.mul(map.basis.dir, hit.depth));
    return { inst: scene.instances[hit.k].id, point, uv: [u, v] };
  }
  return null;
}

/** A point of a view as a point of a part in its own axes (so it stays on the part when the part moves). */
export function localPoint(scene, viewId, inst, point) {
  return V.applyMat(A.rigidInverse(worldFor(scene, viewId).get(inst)), point).map((v) => Math.round(v * 1e5) / 1e5);
}

/** The parts list rows and what a balloon needs, for composeSheet's `asm`. */
export function asmInfo(scene, asm, builds, drawing) {
  const bom = bomRows(asm, builds);
  const pl = drawing.partsList || newPartsList();
  const rows = partsRows(pl, bom, listRows(asm));
  const byPart = new Map(partsRows({ ...pl, fasteners: undefined }, bom).map((r) => [r.key, r.item]));   // MW.142: a balloon keeps its number when its row is left off
  const listed = new Set(rows.map((r) => r.key));
  const insts = new Map(scene.instances.map((i) => [i.id, i]));
  const L = listing(asm), asmInst = new Map(asm.instances.map((i) => [i.id, i]));
  const keyOf = (id) => { const a = asmInst.get(id) || insts.get(id); return a ? rowKeyOf(asm, a, L) : null; };   // 0.14 MW.373: a part of a one-item sub-assembly takes that line's balloon
  return {
    bom, rows, listed, keyOf, dims: asmDims(scene, drawing),
    numberOf: (id) => { const k = keyOf(id); return k ? byPart.get(k) ?? null : null; },
    hatchFor: (pid) => hatchOf(drawing.cut, pid, byPart.get(pid)),   // MW.178
    pointOn: (q, map) => (insts.has(q.inst) && map.basis ? map.modelToSheet(V.applyMat(worldFor(scene, map.id).get(q.inst), q.p)) : null),
  };
}

// ---------------------------------------------------------------- automatic balloons
/** A place on part `k` that is really seen in this view, as far into a big visible face as can be found. */
function visiblePoint(g, k) {
  const own = g.tris.filter((t) => t.k === k && t.area > 0).sort((a, b) => b.area - a.area);
  const at = (t, w) => [0, 1].map((c) => w[0] * t.c[0][c] + w[1] * t.c[1][c] + w[2] * t.c[2][c]);
  let tried = 0;
  for (const w of [[1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6], [0.9, 0.05, 0.05], [0.05, 0.9, 0.05], [0.05, 0.05, 0.9]]) {
    for (const t of own) {
      const [u, v] = at(t, w), hit = topAt(g, u, v);
      if (hit && hit.k === k) return [u, v];
      if (++tried > 4000) return null;
    }
  }
  return null;
}

/**
 * A balloon for every parts-list part that has none anywhere on the drawing, on view `viewId` of the composed `sheet`. The
 * balloons already there are not touched: they keep their places. New ones stand on a ring just outside the view, near the
 * direction of the place they point at, clear of each other.
 */
export function autoBalloons(scene, info, drawing, sheet, viewId) {
  const map = sheet.maps[viewId];
  if (!map || !canBalloon(map)) return { made: [], hidden: [], already: 0, wrongView: true };
  const have = new Set((drawing.items || []).filter((q) => q.kind === 'balloon').map((q) => (info.keyOf ? info.keyOf(q.inst) : scene.instances.find((i) => i.id === q.inst)?.part)).filter(Boolean));
  const g = gridFor(scene, map), made = [], hidden = [];
  let already = 0;
  for (const row of info.bom) {
    if (info.listed && !info.listed.has(row.pid)) continue;   // 0.14 MW.142: no new balloon for a part left off the list
    if (have.has(row.pid)) { already++; continue; }
    let best = null;
    for (let k = 0; k < scene.instances.length && !best; k++) {
      if ((info.keyOf ? info.keyOf(scene.instances[k].id) : scene.instances[k].part) !== row.pid) continue;
      const uv = visiblePoint(g, k);
      if (!uv || map.hidden?.(uv[0], uv[1])) continue;
      const hit = hitInstance(scene, map, uv);
      if (hit) best = hit;
    }
    if (best) made.push({ kind: 'balloon', view: viewId, inst: best.inst, p: localPoint(scene, viewId, best.inst, best.point), at: best.uv.map((v) => Math.round(v * 1e4) / 1e4), a: map.toSheet(...best.uv) });
    else hidden.push(row.name);
  }
  // a ring round the view: places along its outline, walked from each balloon's own direction until one is free
  const pad = 10, x0 = map.x - pad, y0 = map.y - pad, x1 = map.x + map.w + pad, y1 = map.y + map.h + pad, W = x1 - x0, H = y1 - y0, P = 2 * (W + H);
  const onRing = (s) => { s = ((s % P) + P) % P; return s < W ? [x0 + s, y0] : s < W + H ? [x1, y0 + s - W] : s < 2 * W + H ? [x1 - (s - W - H), y1] : [x0, y1 - (s - 2 * W - H)]; };
  const nearestS = (p) => {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, dx = p[0] - cx, dy = p[1] - cy;
    if (!dx && !dy) return 0;
    const k = Math.min(dx ? (W / 2) / Math.abs(dx) : Infinity, dy ? (H / 2) / Math.abs(dy) : Infinity), qx = cx + dx * k, qy = cy + dy * k;
    if (Math.abs(qy - y0) < 1e-6) return qx - x0;
    if (Math.abs(qx - x1) < 1e-6) return W + qy - y0;
    if (Math.abs(qy - y1) < 1e-6) return W + H + x1 - qx;
    return 2 * W + H + y1 - qy;
  };
  const taken = (sheet.items || []).filter((q) => q.kind === 'balloon' && q.box).map((q) => [(q.box[0] + q.box[2]) / 2, (q.box[1] + q.box[3]) / 2]);
  const blocked = (sheet.items || []).filter((q) => q.box && (q.kind === 'partslist' || q.kind === 'table' || q.kind === 'note')).map((q) => q.box);
  blocked.push([sheet.w - 190, 0, sheet.w, 52]);   // the title block
  const free = (p) => p[0] > 10 + BALLOON_R && p[1] > 10 + BALLOON_R && p[0] < sheet.w - 10 - BALLOON_R && p[1] < sheet.h - 10 - BALLOON_R
    && taken.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) >= 2 * BALLOON_R + 2)
    && !blocked.some((b) => p[0] > b[0] - BALLOON_R && p[0] < b[2] + BALLOON_R && p[1] > b[1] - BALLOON_R && p[1] < b[3] + BALLOON_R);
  for (const b of made.sort((p, q) => nearestS(p.a) - nearestS(q.a))) {
    const s = nearestS(b.a);
    let c = onRing(s);
    for (let d = 0; d <= P / 2; d += 2) { if (free(onRing(s + d))) { c = onRing(s + d); break; } if (free(onRing(s - d))) { c = onRing(s - d); break; } }
    taken.push(c);
    b.off = [Math.round((c[0] - b.a[0]) * 100) / 100, Math.round((c[1] - b.a[1]) * 100) / 100];
    delete b.a;
  }
  return { made, hidden, already };
}

/** Chain lines from the assembled to the exploded places on the exploded isometric view; `trails` are world polylines. */
export function trailSegs(map, trails) {
  const out = [];
  for (const pts of trails || []) for (let i = 0; i + 1 < pts.length; i++) { const a = map.modelToSheet(pts[i]), b = map.modelToSheet(pts[i + 1]); out.push([a[0], a[1], b[0], b[1]]); }
  return out;
}

// ---------------------------------------------------------------- a new assembly drawing
/** Front, top and right (third angle) and the isometric view left of the parts list, at one standard scale. */
export function asmDrawingNew(asm, builds, world, M) {
  const d = { section: null, detail: null, notes: [], noOverall: true, partsList: newPartsList(), cut: { each: true, fasteners: true } };   // MW.178
  const bom = bomRows(asm, builds);
  syncPartsList(d.partsList, bom);
  const scene = asmScene(asm, builds, world);
  const data = asmViewData(scene, d, M);
  const listed = partsRows(d.partsList, bom, listRows(asm)), tableW = tableGeometry(partsRecord(listed, listCols(d.partsList, listed)), 0, 0).w;
  const W = 420, H = 297;
  const right = Math.max(150, W - 10 - Math.max(180, tableW) - 6);
  const box = { x0: 16, y0: 16, x1: right, y1: H - 16 };
  const size = (k) => [data.views[k].box.u1 - data.views[k].box.u0, data.views[k].box.v1 - data.views[k].box.v0];
  const f = size('front'), top = size('top'), side = size('right'), iso = size('iso');
  const gap = 24;
  const needW = (s) => Math.max(f[0], top[0]) * s + gap + Math.max(side[0], iso[0]) * s;
  const needH = (s) => Math.max(f[1], side[1]) * s + gap + Math.max(top[1], iso[1]) * s;
  const s = SCALES.find((q) => q <= 10 && needW(q) <= box.x1 - box.x0 && needH(q) <= box.y1 - box.y0) || SCALES[SCALES.length - 1];
  const col1 = Math.max(f[0], top[0]) * s, col2 = Math.max(side[0], iso[0]) * s, row1 = Math.max(f[1], side[1]) * s, row2 = Math.max(top[1], iso[1]) * s;
  const ox = box.x0 + (box.x1 - box.x0 - col1 - gap - col2) / 2, oy = box.y0 + (box.y1 - box.y0 - row1 - gap - row2) / 2;
  const r = (v) => Math.round(v * 100) / 100;
  d.scale = s;
  d.layout = {
    front: { at: [r(ox + col1 / 2), r(oy + row1 / 2)] },
    top: { at: [r(ox + col1 / 2), r(oy + row1 + gap + row2 / 2)] },
    right: { at: [r(ox + col1 + gap + col2 / 2), r(oy + row1 / 2)] },
    iso: { at: [r(ox + col1 + gap + col2 / 2), r(oy + row1 + gap + row2 / 2)] },
  };
  return d;
}

/** Every sheet of an assembly drawing, composed (the PDF button outside the sheet editor). */
export function asmSheets(scene, asm, builds, drawing, M, opts = {}) {
  const data = asmViewData(scene, drawing, M);
  const info = asmInfo(scene, asm, builds, drawing);
  const compose = (sheetId) => composeSheet(data, { name: asm.name, drawing, sheetId, asm: info, ...opts });
  return { data, info, compose };
}
