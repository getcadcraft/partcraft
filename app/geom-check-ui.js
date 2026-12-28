/* SPDX-License-Identifier: Apache-2.0 */
/**
 * geom-check-ui.js — Check geometry (0.14 MW.228): what is wrong with each solid, painted in the view.
 *
 *   openCheckGeometry({ ST, settings, persistSettings, status, built, ask, el })   the panel (Evaluate, Find a command)
 *   quickProblems(part, regen, settings) → [problem]   the line for the Problems list after a rebuild (geom-check.js quick part)
 *   openingsBox(fixed, { el }) → element | null           the openings of a file that does not close, with a drawing of their rims
 *
 * The checks are geom-check.js; this file only lays them out, paints (faces by colour, edges by a thick line) and turns the view.
 * A click on a line paints its places; Esc or closing the panel clears the paint.
 */
import * as THREE from 'three';
import * as N from './nurbs/index.js';
import { checkSurfaces } from './geom-check.js';
import { surfaceEntries, joinSurfaces } from './geom-join.js';   // 0.16 MW.1374: surfaces and the gaps between their free edges
import { t } from './i18n.js';
import { checkBody, QUICK_MAX_TRIS, LIST_MAX, groupByTag } from './geom-check.js';
import { reportLines } from './meshimport.js';
import { bodyLabel } from './bodies.js';
import { healMesh, healable, healLines, DEFAULTS as HEAL_DEFAULTS } from './geom-heal.js';   // 0.16 MW.1086: Heal
import { addFeature } from './part.js';
import { healLines as healExactLines } from './heal-exact.js';   // 0.16 MW.1187: Heal on the exact faces of an opened file

export const SRC_ID = 'partcraft.geom';
export { QUICK_MAX_TRIS };
const PAINT = [1, 0.18, 0.12];
const OVERLAY = 'geomcheck';

/** The solids of a built part as meshes of their own: [{ id, name, mesh, tris: [index in the whole mesh] }] */
export function bodiesOf(part, regen) {
  const m = regen?.mesh;
  if (!m || !m.indices?.length) return [];
  const nt = m.indices.length / 3, fb = regen.faceBody, tf = m.triFace;
  const groups = new Map();
  if (fb && tf && fb.length) { for (let k = 0; k < nt; k++) { const id = fb[tf[k]] ?? '_'; (groups.get(id) || groups.set(id, []).get(id)).push(k); } }
  else if (regen.bodies?.length === 2 && part.features.some((f) => f.type === 'hardware' && f.kind === 'clamp' && f.standoff === true)) {
    // 0.16 MW.904: a strap and its stand-off plate touch but are two solids: each is checked alone (welded by position they would read as broken)
    const up = new Int32Array(m.positions.length / 3).map((_, i) => i);
    const find = (a) => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a]; } return a; };
    for (let k = 0; k < nt; k++) for (let c = 1; c < 3; c++) up[find(m.indices[k * 3 + c])] = find(m.indices[k * 3]);
    const byRoot = new Map();
    for (let k = 0; k < nt; k++) { const r = find(m.indices[k * 3]); (byRoot.get(r) || byRoot.set(r, []).get(r)).push(k); }
    [...byRoot.values()].forEach((list, i) => groups.set(regen.bodies[i]?.id ?? '_' + i, list));
  } else groups.set('_', null);
  const out = [];
  for (const [id, list] of groups) {
    if (!list) { out.push({ id, name: part.name || t('app.geom.body'), mesh: { positions: m.positions, indices: m.indices }, tris: null }); continue; }
    const map = new Map(), pos = [], idx = [];
    for (const k of list) for (let c = 0; c < 3; c++) {
      const v = m.indices[k * 3 + c];
      let n = map.get(v);
      if (n === undefined) { n = pos.length / 3; map.set(v, n); pos.push(m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]); }
      idx.push(n);
    }
    let name = id;
    try { name = id === '_' ? part.name : bodyLabel(part, id) || id; } catch { /* the id stands */ }
    out.push({ id, name, mesh: { positions: Float32Array.from(pos), indices: Uint32Array.from(idx) }, tris: list });
  }
  return out;
}

/** The after-rebuild line: closed, right way out, loose pieces; left off above QUICK_MAX_TRIS. Cached per build. */
const cache = new WeakMap();
export function quickProblems(part, regen, settings) {
  if (settings && settings.checkAfterRebuild === false) return [];
  const loose = settings?.checkSurfacesToo === true ? surfaceProblems(part) : [];   // 0.16 MW.1374
  if (!regen?.mesh) return loose;
  if (cache.has(regen)) return [...cache.get(regen), ...loose];
  let out = [];
  const nt = regen.mesh.indices.length / 3;
  if (nt <= QUICK_MAX_TRIS) {
    const bad = [];
    for (const b of bodiesOf(part, regen)) {
      let r; try { r = checkBody(b.mesh, { quick: true }); } catch { continue; }
      const faults = r.faults.filter((f) => f.kind === 'open' || f.kind === 'nonmanifold' || f.kind === 'flipped' || f.kind === 'inverted' || f.kind === 'loose');
      if (faults.length || !r.closed) bad.push({ name: b.name, id: b.id, faults });
    }
    if (bad.length) out = [{
      id: SRC_ID + ':quick', code: 'geom.fault', severity: 'warning',
      msg: { key: 'app.geom.problem', vars: { n: bad.length, names: bad.slice(0, 4).map((b) => b.name).join(', ') } },
      about: [],
      fixes: [{ id: 'open', action: 'open-geom', msg: { key: 'app.geom.problem.open' } }],
      source: { kind: 'check', name: SRC_ID },
    }];
  }
  cache.set(regen, out);
  return [...out, ...loose];
}

/** The part's surfaces (kept as a study), or null when it has none shown. */
const surfaceDoc = (part) => (part?.studies?.nurbs?.items?.some((i) => i.kind === 'surface' && !i.hidden) ? part.studies.nurbs : null);
const surfaceCache = new WeakMap();
function surfaceProblems(part) {
  const doc = surfaceDoc(part);
  if (!doc) return [];
  if (surfaceCache.has(doc)) return surfaceCache.get(doc);
  let out = [];
  try {
    const r = checkSurfaces(surfaceEntries(N, doc));
    const crossing = r.surfaces.filter((s) => s.faults.some((f) => f.kind === 'selfcross')).length;
    if (r.gaps.length || crossing) out = [{
      id: SRC_ID + ':surfaces', code: 'geom.surfaces', severity: 'warning',
      msg: { key: 'app.geom.surf.problem', vars: { gaps: r.gaps.length, free: r.free.length, crossing } },
      about: [], fixes: [{ id: 'open', action: 'open-geom', msg: { key: 'app.geom.problem.open' } }],
      source: { kind: 'check', name: SRC_ID },
    }];
  } catch { /* a set the check cannot read says nothing here; the panel shows why */ }
  surfaceCache.set(doc, out);
  return out;
}

const RAMP = [[0.13, 0.65, 0.3], [0.95, 0.8, 0.1], [0.88, 0.1, 0.1]];   // narrow → wide, as the scale in the panel shows
function rampColor(f) {
  const x = Math.max(0, Math.min(1, f)) * 2, i = Math.min(1, Math.floor(x)), k = x - i;
  return RAMP[i].map((c, j) => c + (RAMP[i + 1][j] - c) * k);
}
const lineOverlay = (segs, color) => {
  const geo = new THREE.BufferGeometry().setFromPoints(segs.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }));
  lines.renderOrder = 21;
  return lines;
};
const meshOverlay = (pos, col) => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (col) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ ...(col ? { vertexColors: true } : { color: 0xff3a1f }), side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.85 }));
  m.renderOrder = 20;
  return m;
};
const pairsOf = (line) => { const out = []; for (let i = 1; i < line.length; i++) out.push(line[i - 1], line[i]); return out; };

const f3 = (v) => (Number.isFinite(v) ? Number(v.toPrecision(5)).toString() : '–');

/** Fit the view on a box (three coordinates): same direction, centred, zoomed. */
function fitBox(view, lo, hi) {
  if (!view?.camera || !view.controls) return;
  const c = new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
  const r = Math.max(Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, (view.size || 1) * 0.02);
  view.stopMove?.();
  const dir = view.camera.position.clone().sub(view.controls.target); if (dir.lengthSq() < 1e-12) dir.set(1, 1, 1);
  dir.normalize();
  const rr = Math.max(view.box ? view.box.getSize(new THREE.Vector3()).length() / 2 : r, 1);
  view.camera.position.copy(c).addScaledVector(dir, rr * 4);
  view.controls.target.copy(c);
  view.camera.zoom = Math.max(0.01, Math.min(1000, ((view.viewHalf || rr * 1.1) / (r * 1.5))));
  view.camera.lookAt(c);
  view.camera.updateProjectionMatrix?.();
  view.controls.update();
  view.render();
}

export async function openCheckGeometry({ ST, settings, persistSettings, status, built, ask, el, commit, exactOff, surfaceJoin, showSurfaces }) {
  if (ST.mode === 'sketch' || ST.mode === 'assembly' || ST.mode === 'drawing') { status(t('app.geom.model_only'), true); return; }
  await built();
  const view = ST.view;
  let part = ST.part, regen = ST.regen, bodies = bodiesOf(part, regen);
  if (!bodies.length && !surfaceDoc(part)) { status(t('app.export.no_solid')); return; }
  let whole = regen?.mesh, sameMesh = !!whole && view?.data?.indices?.length === whole.indices.length;
  /** After a Heal step (or its Undo): the bodies as the part builds them now. */
  const refresh = async () => { await built(); part = ST.part; regen = ST.regen; bodies = bodiesOf(part, regen); whole = regen?.mesh; sameMesh = !!whole && view?.data?.indices?.length === whole.indices.length; };
  let healNote = null;   // { body, lines: [string] | why } what the last Heal said, kept above the list
  let minSize = 0.01, token = 0;
  const paintOff = () => { try { view?.setFaceColors(null); view?.setOverlay(OVERLAY, null); } catch { /* the view is gone */ } };
  const show = (body, fault) => {
    paintOff();
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    const grow = (x, y, z) => { if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y; if (z < lo[2]) lo[2] = z; if (z > hi[2]) hi[2] = z; };
    const P = body.mesh.positions, I = body.mesh.indices;
    const tris = fault.tris || [];
    if (tris.length && sameMesh && view) {
      const nt = whole.indices.length / 3, col = new Float32Array(nt * 9), base = view.bodyColor || { r: 0.7, g: 0.7, b: 0.75 };
      for (let i = 0; i < col.length; i += 3) { col[i] = base.r * 0.8; col[i + 1] = base.g * 0.8; col[i + 2] = base.b * 0.8; }
      for (const k of tris) {
        const full = body.tris ? body.tris[k] : k;
        for (let c = 0; c < 3; c++) col.set(PAINT, full * 9 + c * 3);
      }
      view.setFaceColors(col);
    }
    for (const k of tris) for (let c = 0; c < 3; c++) { const v = I[k * 3 + c]; grow(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
    let segs = fault.edges || [];
    if (!segs.length && fault.loops) segs = fault.loops.flatMap((l) => l.edges || []);
    if (segs.length && view) {
      const pts = [];
      for (const e of segs) { pts.push(new THREE.Vector3(e[0], e[1], e[2]), new THREE.Vector3(e[3], e[4], e[5])); grow(e[0], e[1], e[2]); grow(e[3], e[4], e[5]); }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xff3a1f, depthTest: false, transparent: true }));
      lines.renderOrder = 20;
      view.setOverlay(OVERLAY, lines);
    }
    if (lo[0] !== Infinity) fitBox(view, lo, hi);
  };

  const list = el('div', { dataset: { geomList: '' } });
  const healNoteBox = () => el('div', { dataset: { healReport: healNote.why ? 'refused' : 'done' }, className: healNote.why ? 'pc-note is-bad' : 'pc-note' },
    healNote.why ? t('app.geom.heal.refused', { why: healNote.why }) : el('div', {}, el('h3', { className: 'pc-h' }, t('app.heal.report')), el('ul', {}, ...healNote.lines.map((s) => el('li', {}, s)))));
  /** The small Heal form under the body's line: what will be tried, the four values, Heal. */
  const healForm = (b, hb) => {
    const old = list.querySelector('[data-heal-form]'); if (old) old.remove();
    const loose = el('input', { type: 'number', className: 'field-cc', min: '0', max: '50', step: '0.01', value: String(HEAL_DEFAULTS.loose * 100), dataset: { healLoose: '' } });
    const sl = el('input', { type: 'number', className: 'field-cc', min: '0.000001', step: '0.001', value: String(minSize), dataset: { healSliver: '' } });
    const join = el('input', { type: 'text', inputMode: 'decimal', className: 'field-cc', placeholder: t('app.geom.heal.join_auto'), maxLength: 20, dataset: { healJoin: '' } });   // 0.16 MW.1141: empty = Automatic
    const flip = el('input', { type: 'checkbox', checked: true, dataset: { healFlip: '' } }), close = el('input', { type: 'checkbox', checked: true, dataset: { healClose: '' } });
    const msg = el('p', { className: 'pc-muted', dataset: { healMsg: '' } });
    const go = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { healGo: '' } }, t('app.geom.heal.go'));
    go.addEventListener('click', async () => {
      const jt = join.value.trim().replace(',', '.'), jn = jt === '' ? null : Number(jt);
      if (jn !== null && !(Number.isFinite(jn) && jn > 0 && jn <= 1e5)) { msg.textContent = t('app.geom.heal.join_bad'); return; }
      const v = { loose: Math.max(0, Number(loose.value) || 0) / 100, sliver: Number(sl.value), flip: flip.checked, close: close.checked, join: jn };
      if (!(v.sliver > 0) || v.loose > 0.5) { msg.textContent = t('model.file.bad.the_size', { name: t('model.feature.heal') }); return; }
      const pre = healMesh(b.mesh, v);   // the same repair the step runs (same values, join too): refused here, nothing is added to the history
      if (!pre.ok) { healNote = { body: b.id, why: t('heal.err.' + pre.why, { n: pre.openEdges || 0, share: Math.round((pre.share || 0) * 100), limit: Number((pre.limit || 0).toPrecision(4)) }) }; paintOff(); run(); return; }
      go.disabled = true;
      commit(t('app.undo.heal'), () => addFeature(part, 'heal', { body: b.id, ...v }));
      await refresh();
      const f = [...part.features].reverse().find((x) => x.type === 'heal' && x.body === b.id);
      const res = f && regen?.results?.get(f.id);
      if (res && res.status !== 'ok') healNote = { body: b.id, why: t('app.geom.heal.step_failed', { why: res.message || res.status }) };
      else healNote = { body: b.id, lines: healLines(f?.report || pre.report).map((l) => t(l.key, l.vars)) };
      status(t('app.geom.heal.done'));
      paintOff(); run();
    });
    const form = el('div', { className: 'pc-geom-heal', dataset: { healForm: b.id } },
      el('h3', { className: 'pc-h' }, t('app.geom.heal.title', { name: b.name })),
      el('p', { className: 'pc-muted' }, t('app.geom.heal.intro')),
      el('label', {}, t('app.geom.heal.loose') + ' ', loose), el('br'), el('label', {}, t('app.geom.heal.sliver') + ' ', sl), el('br'),
      el('label', { className: 'pc-check' }, flip, t('app.geom.heal.flip')), el('label', { className: 'pc-check' }, close, t('app.geom.heal.close')), el('br'), el('label', {}, t('app.geom.heal.join') + ' ', join), el('p', { className: 'pc-muted' }, t('app.geom.heal.join_note')), go, msg);
    hb.closest('h3').after(form);
  };
  /** 0.16 MW.1141: a disclosure under a fault line: the faces of the part that carry its places, one row each (click paints that face's places). */
  const byFaceRows = (b, f) => {
    if (!(f.allTris || f.tris)?.length) return null;
    const m = regen?.mesh, tf = m?.triFace, faces = regen?.faces || [];
    const full = (k) => (b.tris ? b.tris[k] : k);
    // the face's number inside its feature: faces of one feature counted in the build's own order
    const nth = new Map(), seen = new Map();
    faces.forEach((fc, i) => { const fid = String(fc.name).split('.')[0]; const n = (seen.get(fid) || 0) + 1; seen.set(fid, n); nth.set(i, { fid, n }); });
    const groups = groupByTag(f, (k) => { const fi = tf ? tf[full(k)] : -1; return fi >= 0 && nth.has(fi) && part.features.some((x) => x.id === nth.get(fi).fid) ? fi : null; });
    const box = el('details', { className: 'pc-geom-byface', dataset: { geomByface: f.kind } }, el('summary', {}, t('app.geom.byface')));
    const ul = el('ul', {});
    for (const g of groups) {
      let label, attrs;
      if (g.tag === null) { label = t('app.geom.byface.none', { count: g.count }); attrs = { geomFaceRow: 'none', geomFaceCount: String(g.count) }; }
      else { const { fid, n } = nth.get(g.tag), ft = part.features.find((x) => x.id === fid); label = t('app.geom.byface.row', { name: ft.name, n, count: g.count }); attrs = { geomFaceRow: fid + '.' + n, geomFaceCount: String(g.count) }; }
      const row = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: attrs }, label);
      row.addEventListener('click', () => show(b, { kind: f.kind, tris: g.tris }));
      ul.append(el('li', {}, row));
    }
    box.append(ul);
    return box;
  };
  const run = () => {
    const my = ++token;
    list.replaceChildren();
    for (const b of bodies) {
      let r;
      try { r = checkBody(b.mesh, { minSize }); } catch (e) { list.append(el('p', { className: 'pc-muted' }, String(e && e.message || e))); continue; }
      if (my !== token) return;
      const head = el('h3', { className: 'pc-h' }, b.name);
      const can = Object.keys(healable(r)).length > 0 && !!commit;
      if (can) {
        const hb = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { geomHeal: b.id } }, t('app.geom.heal'));
        const off = exactOff ? !exactOff() : false;
        if (off) { hb.disabled = true; hb.title = t('app.geom.heal.tip_exact'); }
        hb.addEventListener('click', () => healForm(b, hb));
        head.append(' ', hb);
      }
      const lead = healNote && healNote.body === b.id ? [head, healNoteBox()] : [head];
      if (!r.faults.length && r.closed) {
        list.append(...lead, el('p', { dataset: { geomClean: '1' } }, t('app.geom.clean', { vol: f3(r.volume) })));
        continue;
      }
      const ul = el('ul', { className: 'pc-geom-faults' });
      for (const f of r.faults) {
        const btn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { geomFault: f.kind, geomCount: String(f.count) } }, t('app.geom.show'));
        btn.addEventListener('click', () => show(b, f));
        const extra = f.kind === 'sliver' && f.worst != null ? ' · ' + t('app.geom.smallest', { a: f3(f.worst) }) : f.kind === 'open' && f.loops ? ' · ' + f.loops.map((l) => f3(l.length)).slice(0, 4).join(', ') + ' mm' : '';
        const rows = byFaceRows(b, f);
        ul.append(el('li', {}, t('app.geom.kind.' + f.kind, { n: f.count }) + extra + ' ', btn, ...(rows ? [rows] : [])));
      }
      list.append(...lead, el('p', { dataset: { geomClosed: r.closed ? '1' : '0' } }, t(r.closed ? 'app.geom.closed' : 'app.geom.open', { vol: f3(r.volume) })), ul);
      if (r.skipped?.length) list.append(el('p', { className: 'pc-muted' }, t('app.geom.skipped')));
    }
  };

  // ---- 0.16 MW.1374: surfaces and the gaps between their free edges
  const surfBox = surfaceDoc(part) ? el('div', { dataset: { geomSurfaces: '' } }) : null;
  let searchText = '', surfNote = null;
  const fitPoints = (pts) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const p of pts) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; }
    if (lo[0] !== Infinity) fitBox(view, lo, hi);
  };
  /** The panel moves to the side so the painted places in the middle of the view can be seen. */
  const stepAside = () => { const d = surfBox?.closest('dialog'); if (d) { d.dataset.geomAside = ''; d.style.marginInlineStart = '1rem'; d.style.width = 'min(27rem, 40vw)'; d.style.minWidth = '0'; } };
  const paint = (object, pts) => { paintOff(); showSurfaces?.(); stepAside(); if (!view) return; view.setOverlay(OVERLAY, object); fitPoints(pts); };   // the surfaces themselves show in the Surfaces workspace
  const showGap = (g, widest) => {
    const pos = [], col = [];
    for (let i = 1; i < g.where.length; i++) {
      const quad = [g.where[i - 1], g.to[i - 1], g.to[i], g.where[i - 1], g.to[i], g.where[i]];
      for (const p of quad) pos.push(...p);
      for (const j of [i - 1, i - 1, i, i - 1, i, i]) col.push(...rampColor(Math.hypot(g.to[j][0] - g.where[j][0], g.to[j][1] - g.where[j][1], g.to[j][2] - g.where[j][2]) / (widest || 1)));
    }
    const group = new THREE.Group();
    group.add(meshOverlay(pos, col), lineOverlay([...pairsOf(g.where), ...pairsOf(g.to)], new THREE.Color(...rampColor(g.widest / (widest || 1))).getHex()));
    paint(group, [...g.where, ...g.to]);
  };
  const button = (label, data, fn, look = 'btn-line') => { const b = el('button', { type: 'button', className: 'pc-btn ' + look + ' btn-xs-cc', dataset: data }, label); b.addEventListener('click', fn); return b; };
  const runSurfaces = () => {
    if (!surfBox) return;
    surfBox.replaceChildren(el('h3', { className: 'pc-h' }, t('app.geom.surf.title')));
    const doc = surfaceDoc(ST.part);
    if (!doc) { surfBox.append(el('p', { className: 'pc-muted' }, t('app.geom.surf.gone'))); return; }
    let entries, r;
    const typed = Number(searchText.replace(',', '.'));
    try { entries = surfaceEntries(N, doc); r = checkSurfaces(entries, { minSize, search: typed > 0 ? typed : undefined }); } catch (e) { surfBox.append(el('p', { className: 'pc-muted' }, String(e && e.message || e))); return; }
    const search = el('input', { type: 'text', inputMode: 'decimal', className: 'field-cc', maxLength: 20, value: searchText, placeholder: f3(r.search), dataset: { geomSearch: '' } });
    search.addEventListener('change', () => { searchText = search.value.trim(); paintOff(); runSurfaces(); });
    surfBox.append(el('label', {}, t('app.geom.surf.search') + ' ', search),
      el('p', { dataset: { geomSurfSummary: '', geomFree: String(r.free.length), geomGaps: String(r.gaps.length), geomWidest: String(r.widest), geomJoined: String(r.joined) } },
        t('app.geom.surf.summary', { free: r.free.length, gaps: r.gaps.length, widest: f3(r.widest), joined: r.joined })));
    if (surfNote) surfBox.append(el('p', { className: surfNote.bad ? 'pc-note is-bad' : 'pc-note', dataset: { geomSurfNote: surfNote.bad ? 'bad' : 'done' } }, surfNote.text));
    const inSolid = new Set(N.solid.solids(doc).flatMap((b) => b.faces));
    if (r.closes && !entries.every((e) => inSolid.has(e.id))) surfBox.append(el('p', { dataset: { geomCloses: '' } }, t('app.geom.surf.closes')));
    else if (r.closes) surfBox.append(el('p', { dataset: { geomCloses: 'solid' } }, t('app.geom.surf.is_solid')));
    const join = async (gaps) => {
      const dist = Math.max(...gaps.map((g) => g.widest)) * 1.001 + 1e-6;
      let res;
      try { res = joinSurfaces(N, surfaceDoc(ST.part), gaps, { dist, all: r.gaps, links: r.links }); } catch (e) { res = { ok: false, why: 'nothing', error: e }; }
      if (!res.ok) surfNote = { bad: true, text: res.why === 'limit' ? t('app.geom.surf.join_limit', { d: f3(dist), limit: f3(res.limit) }) : t('app.geom.surf.join_none') };
      else if (!surfaceJoin || !(await surfaceJoin(res.doc, t('app.geom.surf.undo')))) surfNote = { bad: true, text: t('app.geom.surf.join_none') };
      else surfNote = { bad: false, text: [t('app.geom.surf.joined', { d: f3(res.moved) }), res.solids ? t('app.geom.surf.joined_solid') : res.merged ? t('app.geom.surf.joined_one') : '', res.skipped ? t('app.geom.surf.joined_left', { n: res.skipped }) : ''].filter(Boolean).join(' ') };
      part = ST.part; paintOff(); runSurfaces();
    };
    if (r.gaps.length) {
      const scale = el('div', { dataset: { geomScale: '' } }, el('span', {}, '0 '),
        el('span', { style: 'display:inline-block;width:10rem;height:.7rem;vertical-align:middle;background:linear-gradient(to right,' + RAMP.map((c) => 'rgb(' + c.map((v) => Math.round(v * 255)).join(',') + ')').join(',') + ')' }),
        el('span', {}, ' ' + f3(r.widest) + ' mm'));
      const ul = el('ul', { className: 'pc-geom-faults' });
      for (const g of r.gaps) {
        const li = el('li', {}, t('app.geom.surf.' + g.kind, { a: g.aName, b: g.bName, widest: f3(g.widest), mean: f3(g.mean), len: f3(g.length) }) + ' ',
          button(t('app.geom.show'), { geomGap: g.kind, gapWidest: String(g.widest), gapMean: String(g.mean), gapLength: String(g.length) }, () => showGap(g, r.widest)));
        if (g.kind === 'gap') li.append(' ', button(t('app.geom.surf.join'), { geomJoin: '' }, () => join([g])));
        ul.append(li);
      }
      surfBox.append(scale, ul);
      const open = r.gaps.filter((g) => g.kind === 'gap');
      if (open.length > 1) surfBox.append(button(t('app.geom.surf.join_all', { n: open.length }), { geomJoinAll: '' }, () => join(open), 'btn-plot'));
    }
    const faulty = r.surfaces.filter((s) => s.faults.length);
    if (faulty.length) {
      const ul = el('ul', { className: 'pc-geom-faults' });
      for (const s of faulty) for (const f of s.faults) {
        const e = entries.find((x) => x.id === s.id);
        ul.append(el('li', {}, s.name + ': ' + t('app.geom.kind.' + f.kind, { n: f.count }) + ' ', button(t('app.geom.show'), { geomSurfFault: f.kind, geomCount: String(f.count) }, () => {
          const pos = [];
          for (const k of f.tris) for (let c = 0; c < 3; c++) { const v = e.indices[k * 3 + c]; pos.push(e.positions[v * 3], e.positions[v * 3 + 1], e.positions[v * 3 + 2]); }
          const pts = []; for (let i = 0; i < pos.length; i += 3) pts.push([pos[i], pos[i + 1], pos[i + 2]]);
          paint(meshOverlay(pos), pts);
        })));
      }
      surfBox.append(ul);
    }
    if (r.free.length) {
      const ul = el('ul', { className: 'pc-geom-faults' });
      for (const f of r.free.slice(0, 100)) ul.append(el('li', {}, t('app.geom.surf.free', { name: f.name, len: f3(f.length) }) + ' ', button(t('app.geom.show'), { geomFreeEdge: '' }, () => paint(lineOverlay(pairsOf(f.where), 0xff3a1f), f.where))));
      surfBox.append(ul);
      if (r.free.length > 100) surfBox.append(el('p', { className: 'pc-muted' }, t('app.geom.surf.more', { n: r.free.length - 100 })));
    }
  };

  const size = el('input', { type: 'number', className: 'field-cc', min: '0.0001', step: '0.001', value: String(minSize), dataset: { geomMin: '' } });
  size.addEventListener('change', () => { const v = Number(size.value); if (Number.isFinite(v) && v > 0) { minSize = v; paintOff(); run(); runSurfaces(); } else size.value = String(minSize); });

  const imports = part.features.filter((f) => f.type === 'import' && (f.report || f.healExact));
  const opened = imports.length ? el('div', { dataset: { geomOpened: '' } }, el('h3', { className: 'pc-h' }, t('app.geom.opened')),
    ...imports.map((f) => {
      const lines = [...(f.healExact ? healExactLines(f.healExact).map((l) => t(l.key, l.vars)) : []), ...(f.report ? reportLines(f.report) : []).map((l) => t(l.key, l.vars))];   // 0.16 MW.1187: Heal on the exact faces comes first
      return el('div', {}, el('p', { className: 'pc-muted' }, f.file || f.name), el('ul', {}, ...(lines.length ? lines : [t('app.mesh.nothing_fixed')]).map((s) => el('li', {}, s))));
    })) : null;

  const tick = el('input', { type: 'checkbox', checked: settings.checkAfterRebuild !== false, dataset: { geomAfter: '' } });
  tick.addEventListener('change', () => { settings.checkAfterRebuild = tick.checked; persistSettings(); ST.problemsSync?.(); });
  const after = el('label', { className: 'pc-check' }, tick, t('app.geom.after'));

  const tickS = el('input', { type: 'checkbox', checked: settings.checkSurfacesToo === true, dataset: { geomAfterSurfaces: '' } });
  tickS.addEventListener('change', () => { settings.checkSurfacesToo = tickS.checked; persistSettings(); ST.problemsSync?.(); });
  const afterSurfaces = surfBox ? el('label', { className: 'pc-check' }, tickS, t('app.geom.surf.after')) : null;

  const body = el('div', { className: 'pc-geom', dataset: { geomPanel: '' } },
    el('p', { className: 'pc-muted' }, t('app.geom.intro')),
    el('label', {}, t('app.geom.min') + ' ', size),
    list, ...[surfBox, opened, after, afterSurfaces].filter(Boolean),
    el('p', { className: 'pc-muted' }, t('app.geom.limit', { n: QUICK_MAX_TRIS })));
  status(t('app.geom.checking'), true);
  run();
  runSurfaces();
  status(t('app.geom.done'));
  await ask({ title: t('app.geom.title'), body, wide: true, buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  token++; paintOff();
}

/** A file that will not close: its openings with their size and a drawing of the rims (the import box has no body in the view yet). */
export function openingsBox(fixed, { el }) {
  let r;
  try { r = checkBody({ positions: fixed.positions, indices: fixed.indices }); } catch { return null; }
  const open = r.faults.find((f) => f.kind === 'open');
  if (!open || !open.loops?.length) return null;
  const NS = 'http://www.w3.org/2000/svg';
  const W = 220, H = 160, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const P = fixed.positions;
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { if (P[i + k] < lo[k]) lo[k] = P[i + k]; if (P[i + k] > hi[k]) hi[k] = P[i + k]; }
  // the two widest axes of the file's own box are the picture's x and y
  const span = [0, 1, 2].map((k) => hi[k] - lo[k]), order = [0, 1, 2].sort((a, b) => span[b] - span[a]), ax = order[0], ay = order[1];
  const sc = Math.min((W - 16) / (span[ax] || 1), (H - 16) / (span[ay] || 1));
  const X = (v) => 8 + (v - lo[ax]) * sc, Y = (v) => H - 8 - (v - lo[ay]) * sc;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', String(W)); svg.setAttribute('height', String(H));
  svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', t('app.geom.rims'));
  svg.dataset.geomRims = '';
  const I = fixed.indices;
  const g = document.createElementNS(NS, 'path'); let d = '';
  for (let k = 0; k < I.length; k += 3) { const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3; d += `M${X(P[a + ax])} ${Y(P[a + ay])}L${X(P[b + ax])} ${Y(P[b + ay])}L${X(P[c + ax])} ${Y(P[c + ay])}Z`; }
  g.setAttribute('d', d); g.setAttribute('fill', 'none'); g.setAttribute('stroke', '#999'); g.setAttribute('stroke-width', '0.4');
  svg.append(g);
  const rim = document.createElementNS(NS, 'path'); let rd = '';
  for (const e of open.edges) rd += `M${X(e[ax])} ${Y(e[ay])}L${X(e[3 + ax])} ${Y(e[3 + ay])}`;
  rim.setAttribute('d', rd); rim.setAttribute('fill', 'none'); rim.setAttribute('stroke', '#ff3a1f'); rim.setAttribute('stroke-width', '2.5');
  svg.append(rim);
  return el('div', { dataset: { geomOpenings: String(open.loops.length) } },
    el('h3', { className: 'pc-h' }, t('app.geom.openings')),
    el('ul', {}, ...open.loops.slice(0, 8).map((l, i) => el('li', {}, t('app.geom.opening', { i: i + 1, len: f3(l.length), n: l.count || 0 })))),
    svg);
}
