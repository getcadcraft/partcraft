/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * shot-tools.js — 0.15 MW.744: an assistant points into the part and reads the picture. The window's half of pick_ray and of
 * view_screenshot's section and labels (agents.js registers both); the ray math is ray-pick.js. Read only: no undo step, and
 * the person's view, section and selection are as they were afterwards.
 *
 *   PICK_RAY_TOOL              the tool's definition (without run)
 *   pickRay(app, args)         → { units, hit, point?, … }   app as installAgents takes it
 *   screenshot(app, args)      → { canvas, info }            args { maxSize, view, section, labels }
 */
import * as R from './ray-pick.js';
import { selectionOf } from './ask-selection.js';
import { bodyLabel, hiddenGeometry, isBodyHidden } from './bodies.js';
import { t } from './i18n.js';

const VIEWS = ['front', 'back', 'left', 'right', 'top', 'bottom', 'iso'];
const vec3 = (description) => ({ type: 'array', minItems: 3, maxItems: 3, items: { type: 'number' }, description });
export const SECTION_PROP = { type: 'object', additionalProperties: false,
  description: 'Cut the model by a plane, as Section view does: the side the normal points to is taken away.',
  properties: {
    plane: { type: 'string', enum: ['top', 'front', 'right'], description: 'A base plane (default top): top cuts across Y, front across Z, right across X. Ignored when normal is given.' },
    normal: vec3('Any other plane: its normal [x, y, z].'),
    point: vec3('A point the plane passes through at height 0 (default the origin).'),
    height: { type: 'number', minimum: -1e9, maximum: 1e9, description: 'Where the plane is, in mm along the normal (default: through the middle of the model).' },
    flip: { type: 'boolean', description: 'true takes away the other side.' },
  } };
export const SHOT_PROPS = {
  section: SECTION_PROP,
  labels: { type: 'boolean', description: 'true writes the name of each shown body (of each placed part in an assembly) on the picture. The reply lists them with their picture position, and the hidden ones.' },
};
const VIEW_PROP = { type: 'string', enum: VIEWS, description: 'With x and y: the view of that picture, as given to view_screenshot (leave out for the view as shown).' };

export const PICK_RAY_TOOL = { name: 'pick_ray', group: 'read', untrusted: true, title: 'What a ray meets',
  description: 'Cast a ray at the part and get the first face or edge it meets, as selection_get gives it (ref and handle work in editing tools), or hit: null. Give origin and direction in mm (model Y up), or x and y: a pixel of the view_screenshot picture with the same view and maxSize. section takes one side away first; meeting the cut face gives hit.cut: true. Hidden bodies are passed through. Changes nothing.',
  inputSchema: { type: 'object', additionalProperties: false, properties: {
    origin: vec3('Where the ray starts, [x, y, z] in mm.'),
    direction: vec3('Which way it goes, [x, y, z].'),
    x: { type: 'number', minimum: 0, maximum: 1600, description: 'Pixels from the left of the picture.' },
    y: { type: 'number', minimum: 0, maximum: 1600, description: 'Pixels from the top of the picture.' },
    view: VIEW_PROP,
    maxSize: { type: 'integer', minimum: 200, maximum: 1600, default: 1200, description: 'With x and y: the maxSize the picture was taken with.' },
    section: SECTION_PROP,
    edgeTolerance: { type: 'number', minimum: 0, maximum: 1000, description: 'An edge the ray passes within this many mm is the answer instead of the face (default 0.001, or 3 pixels with x and y; 0 = faces only).' },
  } } };

const sizeOf = (c, maxSize = 1200) => { const k = Math.min(1, maxSize / Math.max(c.width, c.height)); return { width: Math.max(1, Math.round(c.width * k)), height: Math.max(1, Math.round(c.height * k)) }; };
const round = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === 'number' ? +x.toFixed(6) + 0 : x)));
const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f‪-‮⁦-⁩]+/g, ' ').trim().slice(0, 80);

/** The parallel camera as it stands, for a picture of W × H: picture pixel → ray, model point → picture pixel, mm per pixel. */
function lens(camera, W, H) {
  camera.updateMatrixWorld();
  const e = camera.matrixWorld.elements;
  const right = [e[0], e[1], e[2]], up = [e[4], e[5], e[6]], pos = [e[12], e[13], e[14]], fwd = [-e[8], -e[9], -e[10]];
  const hw = (camera.right - camera.left) / 2 / camera.zoom, hh = (camera.top - camera.bottom) / 2 / camera.zoom;
  const cx = (camera.right + camera.left) / 2, cy = (camera.top + camera.bottom) / 2;
  const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const d = unit(fwd), u = unit(right), v = unit(up);
  return {
    mmPerPx: (2 * hw) / W,
    rayOf: (px, py) => { const a = cx + (px / W * 2 - 1) * hw, b = cy + (1 - py / H * 2) * hh; return { o: pos.map((p, k) => p + u[k] * a + v[k] * b), d }; },
    screenOf: (p) => { const q = [p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]]; const a = q[0] * u[0] + q[1] * u[1] + q[2] * u[2], b = q[0] * v[0] + q[1] * v[1] + q[2] * v[2]; return [((a - cx) / hw + 1) / 2 * W, (1 - (b - cy) / hh) / 2 * H]; },
  };
}

const boxOfView = (view) => (view.box ? { min: [view.box.min.x, view.box.min.y, view.box.min.z], max: [view.box.max.x, view.box.max.y, view.box.max.z] } : null);
const sectionOut = (s) => ({ normal: s.n, height: s.c, note: 'Points with normal · p above height are taken away.' });

/** The bodies of a part's mesh: which body each triangle is in, their names, and the hidden ones. */
function partBodies(part, regen, mesh) {
  const fb = regen.faceBody, tf = mesh.triFace;
  if (fb && tf && regen.bodies?.length) {
    const names = new Map(), hidden = [];
    for (const b of regen.bodies) {
      if (isBodyHidden(part, b.id)) hidden.push({ id: b.id, name: clean(bodyLabel(part, b.id)) });
      else names.set(b.id, clean(bodyLabel(part, b.id)));
    }
    return { of: (tri) => fb[tf[tri]] ?? null, names, hidden };
  }
  // the mesh build has no table of bodies: the separate pieces of the mesh are the bodies (a cavity belongs to the piece round it)
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
  const root = new Int32Array(P.length / 3).map((v, i) => i);
  const find = (i) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
  for (let k = 0; k < nt; k++) { const a = find(I[k * 3]); for (let c = 1; c < 3; c++) root[find(I[k * 3 + c])] = a; }
  const comps = new Map(), triComp = new Array(nt);
  for (let k = 0; k < nt; k++) {
    const r = find(I[k * 3]);
    let m = comps.get(r);
    if (!m) comps.set(r, m = { vol: 0, min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
    triComp[k] = m;
    const [a, b, c] = [0, 1, 2].map((j) => { const i = I[k * 3 + j] * 3; return [P[i], P[i + 1], P[i + 2]]; });
    m.vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    for (const p of [a, b, c]) for (let j = 0; j < 3; j++) { m.min[j] = Math.min(m.min[j], p[j]); m.max[j] = Math.max(m.max[j], p[j]); }
  }
  const all = [...comps.values()], solids = all.filter((m) => m.vol > 0);
  solids.forEach((m, i) => { m.id = 'B' + (i + 1); });
  for (const m of all) if (!m.id) m.id = solids.filter((s) => [0, 1, 2].every((j) => s.min[j] <= m.min[j] && s.max[j] >= m.max[j])).sort((a, b) => a.vol - b.vol)[0]?.id ?? null;
  const names = new Map(solids.map((m, i) => [m.id, clean(solids.length > 1 ? t('selfilter.body_n', { n: i + 1, total: solids.length }) : part.name || t('selfilter.whole_part'))]));
  return { of: (tri) => triComp[tri].id, names, hidden: [] };
}

/** What is on screen as solids for the ray: { items, ownerOf(item, tri), names: Map key → name, hidden }. */
function drawnScene(app, view) {
  if (app.mode() === 'assembly') {
    const asm = app.asm(), list = view.instances || [];
    const byId = new Map(asm.instances.map((i) => [i.id, i]));
    const names = new Map(list.map((i) => [i.id, clean(byId.get(i.id)?.name || i.id)]));
    const hidden = asm.instances.filter((i) => !names.has(i.id)).map((i) => ({ id: i.id, name: clean(i.name || i.id), why: i.hidden ? 'hidden' : i.unloaded ? 'not loaded' : 'not drawn' }));
    return { items: list.map((i) => ({ positions: i.data.positions, indices: i.data.indices, matrix: i.matrix })), ownerOf: (item) => list[item].id, names, hidden };
  }
  const part = app.part(), regen = app.regen(), mesh = view.data;
  if (!mesh || !regen) return { items: [], ownerOf: () => null, names: new Map(), hidden: [] };
  const B = partBodies(part, regen, mesh);
  const hid = view._hidden?.faces;   // what the view leaves out now
  return { items: [{ positions: mesh.positions, indices: mesh.indices, skip: hid?.size && mesh.triFace ? (k) => hid.has(mesh.triFace[k]) : null }], ownerOf: (item, tri) => B.of(tri), names: B.names, hidden: B.hidden };
}

/** The body of the cut face: the one the ray leaves first beyond the plane. */
const cutOwner = (scene, ownerOf) => (hit, o, d) => {
  const out = scene.cast(o, d).find((h) => h.item === hit.item && h.exit && h.t > hit.t + scene.eps);
  return out ? ownerOf(out.item, out.tri) : null;
};

export async function pickRay(app, a) {
  const onPicture = a.x !== undefined || a.y !== undefined;
  const mm = a.origin !== undefined || a.direction !== undefined;
  if (onPicture === mm) throw new Error('Give origin and direction (mm), or x and y (pixels of a picture), one of the two.');
  if (mm && !(a.origin && a.direction)) throw new Error('A ray takes both origin and direction.');
  if (onPicture && (a.x === undefined || a.y === undefined)) throw new Error('A spot on the picture takes both x and y.');
  if (mm && a.view) throw new Error('view goes with x and y.');
  await app.built();
  const part = app.part(), regen = app.regen(), mesh = regen?.mesh;
  if (!mesh?.indices?.length) throw new Error('The part has no solid yet.');
  let o, d, tol = a.edgeTolerance, picture = null, shown = null;
  if (onPicture) {
    const view = app.view && app.view();
    if (!view || typeof document === 'undefined') throw new Error('No view to point into.');
    if (app.mode() === 'drawing') throw new Error('A drawing sheet is open. Give origin and direction, or ask the person to leave the drawing.');
    if (a.view && app.mode() === 'sketch') throw new Error('A sketch is being edited, so the view cannot be turned. Leave view out.');
    view.frame((c) => {
      picture = sizeOf(c, a.maxSize);
      if (a.x > picture.width || a.y > picture.height) return;
      const L = lens(view.camera, picture.width, picture.height);
      ({ o, d } = L.rayOf(a.x, a.y));
      if (tol === undefined) tol = 3 * L.mmPerPx;
    }, a.view || null);
    if (!o) throw new Error('The spot is outside the picture (' + picture.width + ' × ' + picture.height + ').');
    shown = view.section;   // the picture is of the view as it is, the person's own section included
  } else {
    o = a.origin.slice(); d = R.unitDir(a.direction);
    if (tol === undefined) tol = 0.001;
  }
  const section = a.section ? R.sectionPlaneOf(a.section, regen.stats?.bbox) : shown ? { n: shown.n, c: shown.c } : null;
  const hidden = hiddenGeometry(part, regen);
  const scene = R.rayScene([{ positions: mesh.positions, indices: mesh.indices, skip: hidden && mesh.triFace ? (k) => hidden.faces.has(mesh.triFace[k]) : null }]);
  const met = R.firstMet(scene.cast(o, d), o, d, section, scene.eps);
  const B = partBodies(part, regen, mesh);
  const bodyOf = (id) => (id && B.names.has(id) ? { body: { id, name: B.names.get(id) } } : {});
  const base = { units: 'mm', up: 'Y', ray: { origin: o, direction: d }, ...(picture ? { picture } : {}), ...(section ? { section: sectionOut(section) } : {}) };
  const at = (t) => [0, 1, 2].map((k) => o[k] + d[k] * t);
  const from = (t) => ({ point: at(t), ...(onPicture ? {} : { distance: t }) });
  const record = (pick) => selectionOf({ part, regen, pick }).items[0];
  // an edge the ray passes over, no farther than the first face
  if (tol > 0 && mesh.edgeSegs && mesh.segEdge && regen.edges) {
    const e = R.nearestEdge(mesh.edgeSegs, mesh.segEdge, o, d, { tol, tMax: met ? met.t : Infinity, section, skip: hidden?.edges });
    if (e && regen.edges[e.edge]) {
      const names = new Set(regen.edges[e.edge].faces);
      const face = regen.faces?.findIndex((f, i) => names.has(f.name) && !hidden?.faces.has(i));
      return round({ ...base, hit: record({ kind: 'edge', edge: e.edge }), ...from(e.t), ...bodyOf(regen.faceBody && face >= 0 ? regen.faceBody[face] : met && !met.cut ? B.of(met.tri) : null) });
    }
  }
  if (!met) return round({ ...base, hit: null });
  if (met.cut) {
    const id = cutOwner(scene, (item, tri) => B.of(tri))(met, o, d);
    return round({ ...base, hit: { kind: 'face', id: 'section', label: '', cut: true, geom: { type: 'flat', normal: section.n } }, ...from(met.t), ...bodyOf(id),
      note: 'This is the cut face of the section. It is not a face of the part, so it has no ref.' });
  }
  const fi = mesh.triFace ? mesh.triFace[met.tri] : -1;
  const face = fi >= 0 ? regen.faces?.[fi] : null;
  const tExact = face ? R.onSurface(face, o, d, met.t, Math.max(scene.eps, 0.02 * (face.r || 1))) : met.t;
  const hit = face ? record({ kind: 'face', face: fi }) : { kind: 'face', id: null, label: '', geom: { type: 'other' } };
  return round({ ...base, hit, ...from(tExact), ...bodyOf(B.of(met.tri)) });
}

/** Names on the picture: a dot on the body, a short leader and a tag that keeps clear of the tags before it. */
function drawLabels(g, W, H, list) {
  const px = Math.max(11, Math.min(18, Math.round(W / 75)));
  g.save();
  g.font = '600 ' + px + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
  g.textBaseline = 'middle';
  const taken = [];
  const clash = (r) => taken.some((q) => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h);
  for (const l of list) {
    let text = l.name;
    while (text.length > 4 && g.measureText(text).width > W * 0.4) text = text.slice(0, -2).replace(/…$/, '') + '…';
    const w = Math.ceil(g.measureText(text).width) + 10, h = px + 8;
    let box = null;
    for (let ring = 1; ring < 12 && !box; ring++) for (const [sx, sy] of [[1, -1], [-1, -1], [1, 1], [-1, 1]]) {
      const r = { x: l.x + (sx > 0 ? px * ring : -px * ring - w), y: l.y + sy * h * ring - h / 2, w, h };
      r.x = Math.max(1, Math.min(W - w - 1, r.x)); r.y = Math.max(1, Math.min(H - h - 1, r.y));
      if (!clash(r)) { box = r; break; }
    }
    if (!box) box = { x: Math.max(1, Math.min(W - w - 1, l.x + px)), y: Math.max(1, Math.min(H - h - 1, l.y - h)), w, h };
    taken.push(box);
    const tx = Math.max(box.x, Math.min(box.x + box.w, l.x)), ty = Math.max(box.y, Math.min(box.y + box.h, l.y));
    g.strokeStyle = '#111111'; g.lineWidth = 1.5; g.setLineDash(l.seen === true ? [] : [4, 3]);
    g.beginPath(); g.moveTo(l.x, l.y); g.lineTo(tx, ty); g.stroke();
    g.setLineDash([]);
    g.beginPath(); g.arc(l.x, l.y, 3.5, 0, 2 * Math.PI); g.fillStyle = l.seen === true ? '#111111' : '#ffffff'; g.fill(); g.stroke();
    g.fillStyle = '#ffffff'; g.fillRect(box.x, box.y, box.w, box.h);
    g.strokeRect(box.x, box.y, box.w, box.h);
    g.fillStyle = '#111111'; g.fillText(text, box.x + 5, box.y + box.h / 2 + 0.5);
  }
  g.restore();
}

const MAX_LABELS = 60;
function placeLabels(app, view, W, H) {
  const S = drawnScene(app, view);
  const scene = R.rayScene(S.items);
  const L = lens(view.camera, W, H);
  const section = view.section ? { n: view.section.n, c: view.section.c } : null;
  // each body's corners (its box) and some spots on its largest triangles
  const spots = new Map();
  S.items.forEach((it, item) => {
    const P = it.positions, I = it.indices, M = it.matrix;
    const at = (i) => { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; return M ? [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]] : [x, y, z]; };
    for (let k = 0; k < I.length / 3; k++) {
      if (it.skip && it.skip(k)) continue;
      const key = S.ownerOf(item, k);
      if (!S.names.has(key)) continue;
      let s = spots.get(key);
      if (!s) spots.set(key, s = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], tris: [] });
      const p = [at(I[k * 3]), at(I[k * 3 + 1]), at(I[k * 3 + 2])];
      for (const q of p) for (let j = 0; j < 3; j++) { s.min[j] = Math.min(s.min[j], q[j]); s.max[j] = Math.max(s.max[j], q[j]); }
      const e1 = [0, 1, 2].map((j) => p[1][j] - p[0][j]), e2 = [0, 1, 2].map((j) => p[2][j] - p[0][j]);
      s.tris.push([Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]), [0, 1, 2].map((j) => (p[0][j] + p[1][j] + p[2][j]) / 3)]);
    }
  });
  const keys = [...spots.keys()];
  const found = R.anchors({
    scene, keys, width: W, height: H, section, ownerOf: S.ownerOf, ownerOfCut: cutOwner(scene, S.ownerOf), rayOf: L.rayOf, screenOf: L.screenOf,
    points: (key) => spots.get(key).tris.sort((a, b) => b[0] - a[0]).slice(0, 120).map((x) => x[1]),
    corners: (key) => { const s = spots.get(key); return [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [k & 1 ? s.max[0] : s.min[0], k & 2 ? s.max[1] : s.min[1], k & 4 ? s.max[2] : s.min[2]]); },
  });
  const labels = found.map((f) => ({ id: f.key, name: S.names.get(f.key), x: Math.round(f.x), y: Math.round(f.y), seen: f.seen }));
  const draw = labels.filter((l) => l.seen === true || l.seen === 'covered');
  return { labels, draw: draw.slice(0, MAX_LABELS), hidden: S.hidden, more: Math.max(0, draw.length - MAX_LABELS) };
}

/** The picture view_screenshot returns, with its section and names. Everything changed for it is put back before the screen repaints. */
export function screenshot(app, view, a) {
  const prev = view.section ? { ...view.section } : null;
  let section = null;
  if (a.section) {
    const bbox = app.mode() === 'assembly' ? boxOfView(view) : app.regen()?.stats?.bbox;
    section = R.sectionPlaneOf(a.section, bbox);
  }
  const solids = () => (view.instMode && view.batches?.length ? view.batches.flatMap((b) => [b.mesh]) : view.mesh ? [view.mesh] : []);
  const orders = section ? solids().map((m) => [m, m.renderOrder]) : [];
  // MW.1598: an assistant's rough sketch is not the model: left out of the picture unless asked for
  const rough = !a.rough ? view.overlays?.get('roughSketch') : null;
  const roughShown = rough?.visible;
  try {
    if (rough) rough.visible = false;
    if (section) view.setSection({ ...section, caps: true });
    let names = null;
    const canvas = view.frame((c) => {
      const size = sizeOf(c, a.maxSize);
      const pic = document.createElement('canvas');
      pic.width = size.width; pic.height = size.height;
      const g = pic.getContext('2d');
      g.drawImage(c, 0, 0, pic.width, pic.height);
      if (a.labels) { names = placeLabels(app, view, pic.width, pic.height); drawLabels(g, pic.width, pic.height, names.draw); }
      return pic;
    }, a.view || null);
    const info = { width: canvas.width, height: canvas.height };
    if (section) info.section = sectionOut(section);
    if (names) Object.assign(info, { labels: names.labels, hidden: names.hidden, ...(names.more ? { labelsNotDrawn: names.more } : {}) });
    else {
      const h = app.mode() === 'assembly' || app.regen()?.faceBody ? drawnScene(app, view).hidden : [];
      if (h.length) info.hidden = h;
    }
    return { canvas, info: round(info) };
  } finally {
    if (rough) { rough.visible = roughShown; view.renderNow(); }
    if (section) {
      view.setSection(prev);
      for (const [m, order] of orders) m.renderOrder = order;
      view.renderNow();
    }
  }
}
