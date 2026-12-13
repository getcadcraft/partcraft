/* SPDX-License-Identifier: Apache-2.0 */
/**
 * measure-ui.js — the Measure tool (View › Views › Measure, key M) and Mass properties, in every workspace, on the part
 * or on an assembly's placed parts. UI module: the math is measure.js (Node-tested), the exact distances and mass
 * properties come from the exact worker (measure-brep.js ops measureDistance / measureMass).
 *
 *   createMeasure(ctx) → { active, start(), stop(), toggle(), pick(hit, ev), keydown(ev) → bool, mass(), refresh(), state }
 *   ctx = { view, THREE, el, status(msg, keep), exact, stage, useExact(), targets() → [{ id, name, pid, part, build, matrix,
 *           density }], blocked() → '' | why, units() → drawing-units.js units or null, setUnits(u) (kept in the file, MW.256) }
 * Clicks: a vertex, edge midpoint or circle centre within 10 px snaps (screen space); else an edge within 6 px (exact
 * kernel); else the face under the pointer; Shift+click takes the whole body. Two picks give the minimum distance with
 * its closest points drawn, ΔXYZ, angle, gaps. A third click starts again. Esc clears, Esc again closes.
 * A kept motion path (ctx.curves(), 0.14 MW.262) within 6 px is picked too: its length, and the distance from it to the other pick;
 * the two ends of an open one snap like vertices.
 * Slice (0.14 MW.279, slice-ui.js): outlines and area of the part cut by a plane at a height. ctx also: download, fileBase.
 * Mass properties also says whether it stands (stability.js, 0.14 MW.204): "Pick a face" takes the next click as the face it rests on.
 */
import * as ME from './measure.js';
import { stability } from './stability.js';   // 0.14 MW.204
import * as DU from './drawing-units.js';   // 0.14 MW.256
import { MATERIALS } from './bom.js';
import { t } from './i18n.js';
import { exportBodies } from './bodies.js';
import { referenceImports } from './refimport.js';   // 0.14 MW.248
import { createSlice } from './slice-ui.js';   // 0.14 MW.279

// 0.14 MW.204: the side the part rests on: the direction that points at the floor. PartCraft's world is Y up, so the bottom is -Y.
const RESTS = [['-y', [0, -1, 0]], ['+y', [0, 1, 0]], ['-x', [-1, 0, 0]], ['+x', [1, 0, 0]], ['-z', [0, 0, -1]], ['+z', [0, 0, 1]]];

const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const f = (v, dp = 4) => String(Number((Math.abs(v) < 1e-12 ? 0 : v).toFixed(dp)));

export function createMeasure(ctx) {
  const { view, THREE, el } = ctx;
  const cands = new WeakMap();
  const st = { active: false, picks: [], pair: null, mass: null, busy: false, density: null, seq: 0, hover: null, rest: '-y', restFace: null, picking: false };
  let card = null;
  // 0.14 MW.279: Slice at a height, a choice of this card (a part, not an assembly)
  const sliceTarget = () => { const ts = ctx.targets(); return ts.length === 1 && !ts[0].id ? ts[0] : null; };
  const slice = createSlice({
    el, THREE, status: ctx.status, units: () => units(), download: ctx.download, fileBase: ctx.fileBase,
    mesh: () => { const tg = sliceTarget(); return tg && !counted(tg).none ? counted(tg).mesh : null; },
    changed: () => marks(),
  });
  function startSlice() { st.seq++; st.slicing = true; st.picking = false; st.busy = false; st.picks = []; st.pair = null; st.mass = null; st.hover = null; view.setHover(null); slice.reset(); ctx.status(''); render(); marks(); card.querySelector('[data-slice-height]')?.focus(); }
  function endSlice() { st.slicing = false; view.setHover(null); ctx.status(t('ui.measure.start'), true); render(); marks(); }
  /** The clicked flat face as a plane through one of its own corners. */
  function sliceFace(h) {
    const tg = h?.kind === 'face' ? sliceTarget() : null, n = tg ? flatNormal(tg, h) : null;
    if (!n) { slice.pickFace(null); return; }
    const { positions: P, indices: I } = tg.build.mesh, v = I[3 * h.tri];
    view.setHover(null);
    slice.pickFace({ n, c: n[0] * P[3 * v] + n[1] * P[3 * v + 1] + n[2] * P[3 * v + 2] });
  }

  const candsOf = (b) => { let c = cands.get(b); if (!c) { c = ME.snapCandidates(b); cands.set(b, c); } return c; };
  const projector = (M) => {
    const r = view.canvas.getBoundingClientRect();
    const v = new THREE.Vector3();
    return (p) => {
      const w = M ? [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]] : p;
      v.set(w[0], w[1], w[2]).project(view.camera);
      if (v.z < -1 || v.z > 1) return null;
      return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
    };
  };
  const toWorld = (M, p) => [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];

  /** 0.14 MW.262: the kept path under the pointer, or one of its ends. */
  function curveAt(x, y) {
    const pr = projector(null);
    let best = null;
    for (const c of ctx.curves?.() || []) {
      const s = c.pts.map(pr), target = { id: 'curve:' + c.id, name: c.name, build: null, matrix: IDENT };
      const open = c.pts.length > 1 && Math.hypot(...c.pts[0].map((v, k) => v - c.pts[c.pts.length - 1][k])) > 1e-6;
      for (const i of open ? [0, c.pts.length - 1] : []) {
        const d = s[i] ? Math.hypot(s[i][0] - x, s[i][1] - y) : Infinity;
        if (d <= 10 && (!best || d - 3 < best.d)) best = { d: d - 3, pick: { kind: 'vertex', target, matrix: IDENT, local: c.pts[i], curve: c.id, pts: c.pts } };
      }
      for (let i = 1; i < s.length; i++) {
        const a = s[i - 1], b = s[i];
        if (!a || !b) continue;
        const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
        const u = l2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
        const d = Math.hypot(a[0] + u * dx - x, a[1] + u * dy - y);
        if (d <= 6 && (!best || d < best.d)) best = { d, pick: { kind: 'curve', target, matrix: IDENT, local: c.pts[i - 1].map((v, k) => v + u * (c.pts[i][k] - v)), curve: c.id, pts: c.pts } };
      }
    }
    return best?.pick || null;
  }

  /** A view hit + pointer position → a pick, or null. */
  function resolve(h, x, y, shift) {
    const targets = ctx.targets();
    if (!targets.length) return null;
    const kept = shift ? null : curveAt(x, y);   // a path is drawn over the model, so it is picked before what is behind it
    if (kept) return kept;
    const hitT = h && h.kind === 'face' ? (h.inst ? targets.find((t) => t.id === h.inst) : targets[0]) : h && h.kind === 'edge' ? targets[0] : null;
    if (shift && hitT) return { kind: 'body', target: hitT, matrix: hitT.matrix, local: h.point };
    // the nearest snap point and the nearest edge (exact kernel) under the pointer: the point wins when it is no farther
    // than the edge (+ 1 px), so a hole's rim picks the circle and its middle picks the centre
    let snap = null, edge = null;
    for (const list of [hitT ? [hitT] : [], targets]) {
      for (const t of list) {
        const pr = projector(t.matrix);
        const c = ME.snapAt(candsOf(t.build), pr, x, y, 10);
        if (c) { const s = pr(c.p); const d = Math.hypot(s[0] - x, s[1] - y); if (!snap || d < snap.d) snap = { c, t, d }; }
        if ((t.build.exact || t.build.named) && t.build.mesh?.edgeSegs) { const e = ME.nearestEdgeAt(t.build, pr, x, y, 6); if (e.index >= 0 && (!edge || e.d < edge.d)) edge = { ...e, t }; }
      }
      if (snap || edge) break;
    }
    if (snap && (!edge || snap.d <= edge.d + 1)) return { kind: snap.c.kind, target: snap.t, matrix: snap.t.matrix, local: snap.c.p, edge: snap.c.edge };
    if (edge) { const e = edge.t.build.edges[edge.index]; return { kind: 'edge', target: edge.t, matrix: edge.t.matrix, index: edge.index, at: e.at, local: e.at }; }
    if (hitT && h.kind === 'face') {
      const b = hitT.build;
      if ((b.exact || b.named) && h.face !== undefined && b.faces[h.face]) return { kind: 'face', target: hitT, matrix: hitT.matrix, index: h.face, at: b.faces[h.face].at, local: h.point };
      return { kind: 'face', target: hitT, matrix: hitT.matrix, tris: h.tris, local: h.point };
    }
    return null;
  }

  // ---------------------------------------------------------------- the overlay: picked points, closest points and their line
  function marks() {
    const g = new THREE.Group();
    g.renderOrder = 10;
    const pts = [], col = [];
    const c = new THREE.Color(ctx.tokens?.().pick || '#d9822b'), c2 = new THREE.Color('#1a9fb5');
    if (st.slicing) slice.marks(g, c);   // 0.14 MW.279
    const at = (p) => { pts.push(...p); col.push(c.r, c.g, c.b); };
    for (const pk of st.picks) at(toWorld(pk.matrix, pk.local));
    if (st.hover) { pts.push(...toWorld(st.hover.matrix, st.hover.local)); col.push(c2.r, c2.g, c2.b); }
    if (st.pair?.p1) { at(st.pair.p1); at(st.pair.p2); }
    if (pts.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const m = new THREE.Points(geo, new THREE.PointsMaterial({ size: 9, sizeAttenuation: false, vertexColors: true, depthTest: false }));
      m.renderOrder = 11; g.add(m);
    }
    if (st.pair?.p1) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([...st.pair.p1, ...st.pair.p2], 3));
      const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: c, depthTest: false }));
      l.renderOrder = 11; g.add(l);
    }
    if (st.mass && !st.busy) stabilityMarks(g);
    view.setOverlay('measure', g.children.length ? g : null);
    view.render();
  }

  // ---------------------------------------------------------------- stability (0.14 MW.204)
  const restDown = () => (st.rest === 'face' && st.restFace ? st.restFace : (RESTS.find(([k]) => k === st.rest) || RESTS[0])[1]);
  /** Whether it stands, from the meshes shown and the card's own center of mass; kept until the side changes. */
  function standing() {
    const m = st.mass;
    if (!m) return null;
    const down = restDown(), ts = ctx.targets();
    if (ts.length !== m.targets.length || ts.some((t, i) => t.build.mesh !== m.targets[i].mesh || String(t.matrix) !== m.targets[i].matrix)) return null;   // the model changed
    const key = down.join(',');
    if (m.standing?.key !== key) {
      m.standing = { key, s: stability({ points: ts.filter((t) => !counted(t).none).map((t) => { const g = counted(t).mesh; return { positions: g.positions, indices: g.indices, matrix: t.id ? t.matrix : null }; }), com: m.props.centre, normal: down.map((v) => -v) }) };
    }
    return m.standing.s;
  }
  function stabilityMarks(g) {
    const s = standing();
    if (!s) return;
    const ink = new THREE.Color(ctx.tokens?.().under || '#2f6fd6'), warn = new THREE.Color(ctx.tokens?.().over || '#c0392b');
    const line = (pts, color, order) => {
      const l = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)), new THREE.LineBasicMaterial({ color, depthTest: false }));
      l.renderOrder = order; g.add(l);
    };
    const dots = (pts, color, size, order) => {
      const d = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)), new THREE.PointsMaterial({ color, size, sizeAttenuation: false, depthTest: false }));
      d.renderOrder = order; g.add(d);
    };
    if (s.support.length > 1) line(s.support.length > 2 ? [...s.support, s.support[0]] : s.support, ink, 12);
    else dots(s.support, ink, 9, 12);
    if (s.tipEdge) {
      // a line is one pixel wide in WebGL: the tipping edge is drawn as a thin bar so that it stands out
      const a = new THREE.Vector3(...s.tipEdge[0]), b = new THREE.Vector3(...s.tipEdge[1]), len = a.distanceTo(b);
      const r = Math.max(len, s.height, Math.sqrt(s.area)) * 0.008;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), new THREE.MeshBasicMaterial({ color: warn, depthTest: false, transparent: true }));
      bar.position.copy(a).add(b).multiplyScalar(0.5);
      bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
      bar.renderOrder = 13; g.add(bar);
    }
    line([st.mass.props.centre, s.comOnPlane], warn, 14);
    dots([st.mass.props.centre], warn, 11, 15);
    dots([s.comOnPlane], warn, 5, 15);
    g.userData.stability = s;
  }
  /** The next click names the face it rests on: a flat face's outward direction points at the floor. */
  function pickRest(h) {
    const tg = h?.kind === 'face' ? (h.inst ? ctx.targets().find((t) => t.id === h.inst) : ctx.targets()[0]) : null;
    const down = tg ? flatNormal(tg, h) : null;
    if (!down) { ctx.status(t('stab.not_flat'), true); return; }
    st.rest = 'face'; st.restFace = down; st.picking = false;
    view.setHover(null);
    ctx.status(t('stab.picked'));
    render(); marks();
  }
  /** The outward direction of the clicked face in world axes, or null when it is not flat. */
  function flatNormal(tg, h) {
    const b = tg.build, rec = h.face !== undefined ? b.faces?.[h.face] : null;
    if (rec?.type && rec.type !== 'plane') return null;
    const P = b.mesh.positions, I = b.mesh.indices;
    const normalOf = (i) => {
      const [a, c, d] = [0, 1, 2].map((k) => { const v = I[3 * i + k]; return [P[3 * v], P[3 * v + 1], P[3 * v + 2]]; });
      const e = c.map((v, k) => v - a[k]), g = d.map((v, k) => v - a[k]);
      const n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(...n);
      return l ? { n: n.map((v) => v / l), area: l } : null;
    };
    // the biggest triangle of the flat group under the pointer gives the direction with the least rounding
    let best = normalOf(h.tri);
    for (const i of h.tris || []) { const x = normalOf(i); if (x && (!best || x.area > best.area)) best = x; }
    if (!best) return null;
    const M = tg.id ? tg.matrix : null, n = best.n;
    return M ? [0, 1, 2].map((k) => M[k] * n[0] + M[4 + k] * n[1] + M[8 + k] * n[2]) : n;
  }
  function stabilityBlock() {
    const sel = el('select', { className: 'pc-select', 'aria-label': t('stab.rests_on'), 'data-stability-rest': '' },
      ...RESTS.map(([k]) => el('option', { value: k }, t('stab.side.' + k.replace('-', 'neg_').replace('+', 'pos_')))),   // i18n-keys: stab.side.neg_x stab.side.pos_x stab.side.neg_y stab.side.pos_y stab.side.neg_z stab.side.pos_z
      st.rest === 'face' ? el('option', { value: 'face' }, t('stab.side.face')) : null);
    sel.value = st.rest;
    sel.addEventListener('change', () => { st.rest = sel.value; st.picking = false; render(); marks(); card.querySelector('[data-stability-rest]')?.focus(); });
    const pickBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-stability-pick': '', 'aria-pressed': String(st.picking), onclick: () => { st.picking = !st.picking; ctx.status(st.picking ? t('stab.click_face') : '', st.picking); render(); card.querySelector('[data-stability-pick]')?.focus(); } }, t('stab.pick'));
    const out = [el('p', { className: 'pc-stab-head' }, el('strong', {}, t('stab.title'))),
      el('div', { className: 'pc-measure-mat pc-stab-rest' }, el('span', {}, t('stab.rests_on')), sel, pickBtn)];
    if (st.picking) out.push(el('p', { className: 'pc-note' }, t('stab.click_face')));
    const s = standing(), r = ME.stabilityRows(s, units());
    if (!r.length) out.push(el('p', { className: 'pc-note', 'data-stability-stale': '' }, t('stab.stale')));
    else {
      const dl = el('dl', { className: 'pc-dl pc-measure-dl', 'data-stability': s.unstable || (s.inside ? 'stands' : 'falls') });
      for (const [k, v, exact] of r) dl.append(el('dt', {}, k), el('dd', exact ? { title: exact, 'data-measure-exact': exact } : {}, String(v)));
      out.push(dl);
      if (st.mass.missing.length) out.push(el('p', { className: 'pc-note', 'data-stability-even': '' }, t('stab.even_density')));
    }
    return out;
  }

  // ---------------------------------------------------------------- results
  const pickLabel = (pk) => {
    const t = pk.target, where = ctx.targets().length > 1 || t.id ? ' on ' + t.name : '';
    if (pk.curve) return ME.kindLabel(pk.kind) + ' ' + t.name;   // 0.14 MW.262
    if (pk.kind === 'face') { const fc = pk.target.build.faces?.[pk.index]; return 'Face' + (fc ? ' (' + ({ plane: 'flat', cylinder: 'cylinder', cone: 'cone', sphere: 'sphere', torus: 'torus', spline: 'freeform' }[fc.type] || 'curved') + ')' : '') + where; }
    return ME.kindLabel(pk.kind) + where;
  };
  const mkPick = (pk) => ({ ...pk, geometry: null });
  async function compute() {
    const seq = ++st.seq;
    st.pair = null;
    if (st.picks.length === 2) {
      const [a, b] = st.picks;
      const ia = ME.info(a.target.build, a), ib = ME.info(b.target.build, b);
      let exactD = null, fallback = false;
      if (!(ME.isPointPick(a) && ME.isPointPick(b))) {
        if (ctx.useExact() && a.target.build?.exact && b.target.build?.exact) {
          st.busy = true; render();
          try { exactD = await ctx.exact.call('measureDistance', { a: { part: a.target.part, matrix: a.matrix, sub: ME.exactSub(a) }, b: { part: b.target.part, matrix: b.matrix, sub: ME.exactSub(b) } }); } catch (err) { fallback = true; ctx.status(t('ui.measure.exact_failed', { error: err.message }), true); }
          st.busy = false;
        } else fallback = true;
        if (seq !== st.seq) return;
        if (fallback) { a.geometry = ME.geometryOf(a.target.build, a); b.geometry = ME.geometryOf(b.target.build, b); }
      }
      st.pair = ME.pair(a, b, ia, ib, exactD);
    }
    if (seq !== st.seq) return;
    for (const pk of st.picks) if (pk.kind === 'body') { await bodyMass(pk); if (seq !== st.seq) return; }
    render(); marks();
  }
  async function propsOf(tg) {
    if (ctx.useExact() && tg.build.exact) return ctx.exact.call('measureMass', { part: tg.part });
    return ME.meshMass(counted(tg).mesh);
  }
  /** 0.14 MW.248: what of a part is weighed: everything but its reference bodies ({ mesh, reference: how many are not counted, none }). */
  const counted = (tg) => (tg.part && tg.build.faceBody ? exportBodies(tg.part, tg.build, { hidden: false }) : (() => { const n = tg.part ? referenceImports(tg.part).length : 0; return { mesh: tg.build.mesh, reference: n, none: n > 0 && !tg.build.mesh?.indices?.length }; })());   // MW.248: files imported as reference bodies are not in the mesh; the note still counts them
  const placed = (props, tg, density) => { if (density) return ME.placeMass(props, tg.matrix, density); const p = ME.placeMass(props, tg.matrix, 1000); delete p.mass; return p; };
  async function bodyMass(pk) {
    const tg = pk.target, d = tg.density ?? st.density;
    try { pk.massProps = placed(await propsOf(tg), tg, d); } catch (err) { ctx.status(t('ui.measure.mass_failed', { error: err.message }), true); }
  }

  /** Mass properties of everything shown (the part, or every placed part of the assembly). */
  async function mass() {
    if (!st.active) start();
    if (!st.active) return;
    st.sent = false;
    const shown = ctx.targets(), targets = shown.filter((x) => !counted(x).none);   // a part of reference bodies only weighs nothing
    const reference = shown.reduce((n, x) => n + counted(x).reference, 0);
    if (!targets.length) { ctx.status(reference ? t('refbody.mass.none') : t('ui.measure.no_solid'), true); st.mass = null; render(); return; }
    const seq = ++st.seq;
    st.slicing = false; st.busy = true; st.picks = []; st.pair = null; render();
    try {
      const props = new Map();
      for (const t of targets) { const k = t.pid || 'part'; if (!props.has(k)) props.set(k, await propsOf(t)); if (seq !== st.seq) return; }
      const missing = targets.filter((t) => !(t.density ?? st.density));
      const list = targets.map((t) => placed(props.get(t.pid || 'part'), t, missing.length ? null : (t.density ?? st.density)));
      const all = missing.length ? (() => { const g = ME.combineMass(list.map((p) => ({ ...p, mass: p.volume }))); delete g.mass; return g; })() : ME.combineMass(list);
      st.mass = { props: all, missing: [...new Set(missing.map((t) => t.partName || t.name))], count: targets.length, reference, targets: shown.map((t) => ({ mesh: t.build.mesh, matrix: String(t.matrix) })) };
    } catch (err) { ctx.status(t('ui.measure.mass_failed', { error: err.message }), true); st.mass = null; }
    st.busy = false;
    render(); marks();
  }

  const units = () => ctx.units?.() || null;
  /** MW.256: the unit Measure answers in, and the fraction's step. */
  function unitControls() {
    const u = units(), choice = DU.choiceOf(u);
    const pick = el('select', { className: 'pc-select', 'aria-label': t('draw.units.label'), 'data-measure-units': '' }, ...DU.MEASURE_CHOICES.map((k) => el('option', { value: k }, t('draw.units.choice.' + k))));
    pick.value = choice;
    const set = (c, step, from) => { ctx.setUnits(DU.unitsFor(c, step)); render(); card.querySelector(from)?.focus(); };   // the keyboard stays on the choice
    pick.addEventListener('change', () => set(pick.value, u?.step || 16, '[data-measure-units]'));
    const out = [el('label', { className: 'pc-measure-mat' }, el('span', {}, t('draw.units.label')), pick)];
    if (u?.style === 'fraction') {
      const step = el('select', { className: 'pc-select', 'aria-label': t('draw.units.step'), 'data-measure-step': '' }, ...DU.FRACTION_STEPS.map((n) => el('option', { value: String(n) }, t('draw.units.step_of', { n }))));
      step.value = String(u.step);
      step.addEventListener('change', () => set(choice, Number(step.value), '[data-measure-step]'));
      out.push(el('label', { className: 'pc-measure-mat' }, el('span', {}, t('draw.units.step')), step));
    }
    out.push(el('p', { className: 'pc-note' }, t('draw.units.measure_kept')));
    return out;
  }

  function rows() {
    const out = [];
    if (st.mass) {
      out.push([t('ui.measure.of'), st.mass.count > 1 ? t('ui.measure.of_parts', { n: st.mass.count }) : t('ui.measure.of_part')]);
      out.push(...ME.massRows(st.mass.props, units()));
      return out;
    }
    st.picks.forEach((pk, i) => {
      out.push([st.picks.length > 1 ? t('ui.measure.picked_n', { n: i + 1 }) : t('ui.measure.picked'), pickLabel(pk)]);
      try { out.push(...ME.infoRows(ME.info(pk.target.build, pk), units())); } catch { /* gone */ }
      if (pk.massProps) out.push(...ME.massRows(pk.massProps, units()));
    });
    if (st.pair) out.push(...ME.pairRows(st.pair, units()));
    return out;
  }

  function render() {
    if (!st.active) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure', role: 'region', 'aria-label': t('ui.measure.title'), 'data-measure': '' }); ctx.stage.append(card); }
    if (st.slicing) {   // 0.14 MW.279
      card.replaceChildren(el('div', { className: 'pc-measure-head' }, el('strong', {}, t('slice.title')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-measure-close': '', title: t('ui.measure.close.title'), onclick: stop }, t('ui.measure.close'))),
      slice.node(), ...(ctx.setUnits ? unitControls() : []),
      el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-slice-back': '', onclick: endSlice }, t('slice.back'))));
      return;
    }
    const r = rows();
    if (!st.mass) st.picking = false;
    const dl = el('dl', { className: 'pc-dl pc-measure-dl' });
    for (const [k, v, exact] of r) dl.append(el('dt', {}, k), el('dd', exact ? { title: exact, 'data-measure-exact': exact } : {}, String(v)));
    const kids = [el('div', { className: 'pc-measure-head' }, el('strong', {}, st.mass ? t('ui.measure.mass') : t('ui.measure.title')),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-measure-close': '', title: t('ui.measure.close.title'), onclick: stop }, t('ui.measure.close')))];
    if (st.busy) kids.push(el('p', { className: 'pc-note' }, t('ui.measure.working')));
    else if (!r.length) kids.push(el('p', { className: 'pc-note' }, t('ui.measure.empty')));
    else kids.push(dl);
    if (st.mass?.reference && !st.busy) kids.push(el('p', { className: 'pc-note', 'data-mass-reference': String(st.mass.reference) }, t('refbody.mass.left', { n: st.mass.reference })));
    if (st.mass && !st.busy) kids.push(...stabilityBlock());
    if (ctx.setUnits) kids.push(...unitControls());
    if (st.mass?.missing.length) kids.push(el('p', { className: 'pc-note' }, t('ui.measure.no_mass', { n: st.mass.missing.length, names: st.mass.missing.join(', ') })));
    const tg = ctx.targets();
    if (tg.length && tg.every((t) => !t.id) && tg[0].density) {
      // the part has its own material (Part panel, 0.4): mass uses it
      kids.push(el('p', { className: 'pc-measure-mat', 'data-measure-material-part': '' }, t('measure.material_from_part', { name: tg[0].materialName || '', d: tg[0].density })));
    } else if (tg.length && tg.every((t) => !t.id)) {
      const sel = el('select', { className: 'pc-select', 'aria-label': t('ui.measure.material_for_mass'), 'data-measure-material': '' },
        el('option', { value: '' }, t('ui.measure.no_material')), ...MATERIALS.map((m) => el('option', { value: String(m.density) }, t('ui.measure.material_option', { name: m.name, d: m.density }))));
      sel.value = st.density ? String(st.density) : '';
      sel.addEventListener('change', () => { st.density = sel.value ? Number(sel.value) : null; if (st.mass) mass(); else compute(); });
      kids.push(el('label', { className: 'pc-measure-mat' }, el('span', {}, t('ui.measure.material')), sel));
    }
    kids.push(el('div', { className: 'pc-actions' },
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-measure-copy': '', disabled: !r.length, onclick: copy }, t('ui.measure.copy')),
      ctx.send ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-measure-send': '', disabled: !r.length || st.busy, title: t('ui.measure.send.title'), onclick: send }, t(st.sent ? 'ui.measure.sent' : 'ui.measure.send')) : null,
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-measure-mass': '', onclick: mass }, t('ui.measure.mass')),
      sliceTarget() ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-measure-slice': '', onclick: startSlice }, t('slice.button')) : null,
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-measure-clear': '', disabled: !r.length, onclick: clear }, t('ui.measure.clear'))));
    card.replaceChildren(...kids);
  }
  /** 0.15 MW.604: the readout goes with the next question to the assistant (and measure_last): the values and what they were taken between. */
  function send() {
    const rs = [...rows(), ...ME.stabilityRows(standing(), units())].map(([k, v]) => [k, v]);
    if (!ctx.send(rs.length ? { rows: rs } : null)) return;
    st.sent = true; ctx.status(t('ui.measure.sent_status')); render();
  }
  async function copy() {
    const text = ME.asText([...rows(), ...ME.stabilityRows(standing(), units())]);
    st.copied = text;
    try { await navigator.clipboard.writeText(text); ctx.status(t('ui.measure.copied')); } catch { ctx.status(t('ui.measure.copy_refused')); }
  }

  function clear() { st.sent = false; st.seq++; st.slicing = false; st.picking = false; st.picks = []; st.pair = null; st.mass = null; st.busy = false; render(); marks(); }
  function start() {
    const why = ctx.blocked();
    if (why) { ctx.status(why); return; }
    st.active = true; clear();
    ctx.status(t('ui.measure.start'), true);
    ctx.changed?.();
  }
  function stop() { st.slicing = false; st.rest = '-y'; st.restFace = null; st.picking = false; st.active = false; st.seq++; st.picks = []; st.pair = null; st.mass = null; st.hover = null; view.setOverlay('measure', null); view.render(); render(); ctx.changed?.(); }

  function pick(h, ev) {
    if (st.slicing) { if (slice.picking) sliceFace(h); return; }
    if (st.picking && st.mass) { pickRest(h); return; }
    const pk = ev ? resolve(h, ev.clientX, ev.clientY, ev.shiftKey) : null;
    if (!pk) { ctx.status(t('ui.measure.nothing')); return; }
    st.mass = null; st.sent = false;
    if (st.picks.length >= 2) st.picks = [];
    st.picks.push(mkPick(pk));
    compute();
  }
  // hover preview of the snap
  view.canvas.addEventListener('pointermove', (e) => {
    if (!st.active || e.buttons) return;
    if (st.picking || (st.slicing && slice.picking)) { const hit = view.pickAt(e.clientX, e.clientY); view.setHover(hit?.kind === 'face' && !hit.inst ? { tris: hit.tris } : null); return; }
    if (st.slicing) return;
    const h = view.pickAt(e.clientX, e.clientY);
    const pk = resolve(h, e.clientX, e.clientY, e.shiftKey);
    st.hover = pk && ME.isPointPick(pk) ? pk : null;
    if (pk && pk.kind === 'edge' && !pk.target.id) view.setHover({ kind: 'edges', edges: [pk.index] }); else if (pk && pk.kind === 'face' && !pk.target.id) view.setHover({ tris: h.tris }); else view.setHover(null);
    marks();
  });

  function keydown(e) {
    if (!st.active) return false;
    if (e.key === 'Escape' && st.slicing) { if (slice.picking) { view.setHover(null); slice.stopPicking(); } else endSlice(); return true; }
    if (e.key === 'Escape' && st.picking) { st.picking = false; view.setHover(null); ctx.status(''); render(); return true; }
    if (e.key === 'Escape') { if (st.picks.length || st.mass) clear(); else stop(); return true; }
    return false;
  }

  return {
    get active() { return st.active; }, state: st, slice,
    start, stop, toggle: () => (st.active ? stop() : start()), pick, keydown, mass, clear, rows,
    remass: () => { if (st.active && st.mass) mass(); },   // MW.248: a body was marked or unmarked as a reference body
    refresh: () => { if (st.active) { const ts = ctx.targets(); const cs = ctx.curves?.() || []; st.picks = st.picks.filter((pk) => (pk.curve ? cs.some((c) => c.id === pk.curve && String(c.pts) === String(pk.pts)) : ts.some((t) => t.build === pk.target.build && t.matrix === pk.target.matrix))); if (st.picks.length < 2) st.pair = null; if (st.slicing && !sliceTarget()) st.slicing = false; render(); marks(); } },
  };
}
