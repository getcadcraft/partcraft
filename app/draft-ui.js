/* SPDX-License-Identifier: Apache-2.0 */
/**
 * draft-ui.js — surface analysis on the part (View › Views › Draft analysis / Zebra stripes / Curvature; 0.4 P21, P22): one
 * card with Show: draft angle, zebra stripes (re-drawn as the view turns), or mean, Gaussian, largest or smallest curvature.
 * 0.14 MW.261: while a curvature map shows, a click on the part keeps a numbered point and the card lists the curvature
 * there (analysis-point.js). The points are read again after a rebuild and stay until removed, cleared or another part opens.
 * Draft: the part coloured by its draft angle against a pull
 * direction. UI module: the arithmetic is analysis.js, the colours go through view3d.js setFaceColors. A card over the
 * stage: pull direction (±X, ±Y, ±Z or a flat face picked in the view, with Reverse), the minimum draft (degrees), a legend
 * with each class's share of the area. Display only: nothing is saved or changed. Design workspace, the part (not
 * assemblies, sketches or drawings).
 *
 * MW.1759: Show › Face kinds: the faces colored by their kind of surface (analysis-kinds.js), a legend that selects them.
 *
 * 0.15 MW.729: Show › Symmetry check (View › Views › Symmetry check): the faces colored by whether they have a mirror twin
 * across a plane (analysis-symmetry.js). The plane and tolerance are kept in the part (part.symmetryCheck; not an undo step).
 *
 *   createDraft(ctx) → { active, mode, menuMode, picking, reading, start(mode?), stop(), toggle(mode?), pick(hit) → bool,
 *       read(hit) → bool, keydown(ev) → bool, refresh(), state }
 *   ctx = { view, el, stage, status(msg, keep), changed(), blocked() → '' | why, mesh() → the part's mesh | null,
 *           faceNormal(hit) → unit normal of a flat face (throws a plain message otherwise), color(token) → [r, g, b],
 *           viewDir() → the camera's looking direction, THREE, faces() → the part's face records, doc() → the open part,
 *           units() → drawing-units.js units or null, download(text, name, type), fileBase(), copyText(text) → bool,
 *           refPlanes() → [{ id, name, o, n }], keepSymmetry({ plane, tol }), selectFaces([face], [triangle]) }
 */
import { PULLS, draftAnalysis, zebraColors, curvatureColors } from './analysis.js';
import { FACE_KINDS, faceKinds, faceKindColors } from './analysis-kinds.js';   // MW.1759
import { curvatureAt, nearestOnMesh, curvatureMapColors } from './analysis-point.js';   // 0.14 MW.261
import { isInch, perOf, markFor } from './drawing-units.js';
import { symmetryAnalysis, symmetryColors, flatPlaneOfFace, SYM_TOL, SYM_BASE } from './analysis-symmetry.js';   // 0.15 MW.729
import { BASE_PLANES, frameFor } from './vec.js';
import { t } from './i18n.js';

const PULL_KEYS = Object.keys(PULLS);
const TOKENS = { positive: '--layer-green', needs: '--layer-ochre', negative: '--layer-red' };
const CURV = { curvature: 'mean', gauss: 'gauss', kmax: 'k1', kmin: 'k2' };   // mode → what the map shows
const isCurv = (m) => Object.hasOwn(CURV, m);
// symmetry: three colors that also differ in lightness; `mix` thins the first token with the second
const SYM = { twin: ['--layer-blue', '--sheet-2', 0.55], self: ['--sheet-2', '--sheet-2', 1], none: ['--layer-orange', '--layer-orange', 1] };
const SYM_CLASSES = ['twin', 'self', 'none'];
// MW.1759: one color per kind of surface; "other" is a gray (`mix` thins the first token with the second)
const KIND = { plane: ['--layer-blue'], cylinder: ['--layer-green'], cone: ['--layer-orange'], sphere: ['--layer-magenta'], torus: ['--layer-violet'], spline: ['--layer-cyan'], thread: ['--layer-ochre'], other: ['--ink', '--sheet-2', 0.35] };
const num = (v) => (v === 0 ? '0' : String(+v.toPrecision(4)));

export function createDraft(ctx) {
  const { el } = ctx;
  const st = { active: false, mode: 'draft', picking: false, key: '+y', face: null, reverse: false, min: 1, areas: null, stripes: 16, lim: null, range: null, points: [], seq: 0, doc: null, readMesh: null, gone: '' };
  let card = null, camOff = null, camT = 0;
  const MODES = ['draft', 'zebra', ...Object.keys(CURV), 'symmetry', 'kind'];
  let kinds = null;   // the last face-kind result (MW.1759)
  let sym = null;   // the last symmetry result: { res, plane } | { gone: true }
  let textures = [];

  const pull = () => {
    const d = st.key === 'face' && st.face ? st.face : PULLS[st.key] || PULLS['+y'];
    return st.reverse ? d.map((v) => -v) : d;
  };
  function apply() {
    const mesh = st.active ? ctx.mesh() : null;
    if (st.active && isCurv(st.mode)) reread(mesh);
    marks();
    if (st.mode !== 'symmetry' || !mesh) { sym = null; ctx.view.setOverlay('sym-plane', null); }
    if (!mesh) { st.areas = null; st.lim = null; ctx.view.setFaceColors(null); return; }
    if (st.mode === 'symmetry') { applySymmetry(mesh); return; }
    if (st.mode === 'kind') {
      kinds = faceKinds(mesh, ctx.faces());
      const colors = Object.fromEntries(FACE_KINDS.map((k) => { const [a, b, w] = KIND[k], x = ctx.color(a); return [k, b ? x.map((v, i) => v * w + ctx.color(b)[i] * (1 - w)) : x]; }));
      ctx.view.setFaceColors(faceKindColors(mesh, kinds, colors));
      return;
    }
    if (st.mode === 'zebra') { ctx.view.setFaceColors(zebraColors(mesh, ctx.viewDir(), st.stripes, { dark: ctx.color('--ink'), light: ctx.color('--sheet-2') })); return; }
    if (st.mode === 'curvature') { const r = curvatureColors(mesh, { concave: ctx.color('--layer-blue'), flat: ctx.color('--sheet-2'), convex: ctx.color('--layer-red') }); st.lim = r.lim; ctx.view.setFaceColors(r.colors); return; }
    if (isCurv(st.mode)) {
      const r = curvatureMapColors(mesh, ctx.faces(), CURV[st.mode], { concave: ctx.color('--layer-blue'), flat: ctx.color('--sheet-2'), convex: ctx.color('--layer-red') });
      st.lim = r.lim; st.range = [r.min, r.max]; ctx.view.setFaceColors(r.colors); return;
    }
    const colors = Object.fromEntries(Object.entries(TOKENS).map(([k, tok]) => [k, ctx.color(tok)]));
    const r = draftAnalysis(mesh, pull(), st.min, colors, ctx.faces());
    st.areas = r.areas;
    ctx.view.setFaceColors(r.colors);
  }
  // ---------------------------------------------------------------- symmetry check (0.15 MW.729)
  const setting = () => ctx.doc()?.symmetryCheck || { plane: 'yz', tol: SYM_TOL.def };
  /** The plane the setting names, in the part as it is now: { o, n } or null (a picked face or reference plane that is gone). */
  function planeOf(plane, mesh) {
    if (typeof plane === 'string') return BASE_PLANES[SYM_BASE[plane]];
    if (plane.ref) return ctx.refPlanes().find((r) => r.id === plane.ref) || null;
    if (!plane.face) return plane;
    const faces = ctx.faces();
    for (let i = 0; i < faces.length; i++) if (faces[i]?.name === plane.face) { const p = flatPlaneOfFace(mesh, i); if (p) return p; }
    return null;
  }
  function applySymmetry(mesh) {
    const s = setting(), plane = planeOf(s.plane, mesh);
    if (!plane) { sym = { gone: true }; ctx.view.setOverlay('sym-plane', null); ctx.view.setFaceColors(null); return; }
    const res = symmetryAnalysis(mesh, plane, s.tol);
    sym = { res, plane };
    outline(mesh, plane);
    if (res.over) { ctx.view.setFaceColors(null); return; }
    const colors = Object.fromEntries(SYM_CLASSES.map((k) => { const [a, b, w] = SYM[k], x = ctx.color(a), y = ctx.color(b); return [k, x.map((v, i) => v * w + y[i] * (1 - w))]; }));
    ctx.view.setFaceColors(symmetryColors(mesh, res, colors));
  }
  /** The plane as a thin outline around the part's extent on it. */
  function outline(mesh, plane) {
    const F = frameFor(plane.n, plane.o), P = mesh.positions, lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (let i = 0; i < P.length; i += 3) [F.x, F.y].forEach((d, k) => {
      const v = (P[i] - F.o[0]) * d[0] + (P[i + 1] - F.o[1]) * d[1] + (P[i + 2] - F.o[2]) * d[2];
      lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v);
    });
    const pad = 0.1 * Math.max(hi[0] - lo[0], hi[1] - lo[1], 1), THREE = ctx.THREE;
    const corner = (u, v) => new THREE.Vector3(...[0, 1, 2].map((a) => F.o[a] + F.x[a] * u + F.y[a] * v));
    const geo = new THREE.BufferGeometry().setFromPoints([corner(lo[0] - pad, lo[1] - pad), corner(hi[0] + pad, lo[1] - pad), corner(hi[0] + pad, hi[1] + pad), corner(lo[0] - pad, hi[1] + pad)]);
    const loop = new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(...ctx.color('--ink')) }));
    loop.userData.symPlane = { o: [...F.o], n: [...F.n] };
    ctx.view.setOverlay('sym-plane', loop);
  }
  function keep(change) { ctx.keepSymmetry({ ...setting(), ...change }); apply(); render(); ctx.changed(); }
  /** A click on the part while the check shows: that face and its twin are selected. */
  function lightTwin(hit) {
    const res = sym?.res;
    if (!res || res.over || !hit || hit.kind !== 'face' || hit.inst !== undefined) return false;
    const id = [...res.tris.keys()].find((k) => res.tris.get(k).includes(hit.tri));
    if (id === undefined) return false;
    const c = res.classes.get(id), ids = c === 'twin' ? [id, res.twinOf.get(id)] : [id];
    ctx.selectFaces(ids, ids.flatMap((k) => res.tris.get(k)));
    ctx.status(t('symmetry.click.' + c));
    return true;
  }
  function selectClass(c) {
    const res = sym?.res;
    if (!res) return;
    const ids = [...res.classes].filter(([, k]) => k === c).map(([id]) => id);
    ctx.selectFaces(ids, ids.flatMap((k) => res.tris.get(k)));
    ctx.status(t('symmetry.selected', { n: ids.length, name: t('symmetry.class.' + c) }));
  }
  function symmetryRows() {
    const s = setting(), u = unit(), refs = ctx.refPlanes(), p = s.plane;
    const value = typeof p === 'string' ? p : p.ref ? 'ref:' + p.ref : 'face';
    const opt = (v, label, extra = {}) => el('option', { value: v, selected: value === v, ...extra }, label);
    const sel = el('select', { className: 'pc-select', 'aria-label': t('symmetry.plane'), 'data-sym-plane': '' },
      ...Object.keys(SYM_BASE).map((k) => opt(k, t('symmetry.plane.' + k))),
      ...refs.map((r) => opt('ref:' + r.id, r.name)),
      ...(p.ref && !refs.some((r) => r.id === p.ref) ? [opt('ref:' + p.ref, t('symmetry.plane.missing'))] : []),
      opt('face', t('symmetry.plane.face'), { disabled: value !== 'face' }));
    sel.addEventListener('change', () => { const v = sel.value; if (v !== 'face') keep({ plane: v.startsWith('ref:') ? { ref: v.slice(4) } : v }); });
    const pickBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm' + (st.picking ? ' is-primary' : ''), 'aria-pressed': String(!!st.picking), 'data-draft-pick': '', onclick: arm }, st.picking ? t('draft.picking') : t('draft.pick'));
    const fig = (mm) => String(+(mm / u.per).toPrecision(4));
    const tol = el('input', { type: 'number', className: 'pc-input', min: fig(SYM_TOL.min), max: fig(SYM_TOL.max), step: 'any', value: fig(s.tol), 'aria-label': t('symmetry.tol'), 'data-sym-tol': '' });
    tol.addEventListener('change', () => {
      const v = Number(tol.value) * u.per;
      if (tol.value !== '' && v >= SYM_TOL.min - 1e-9 && v <= SYM_TOL.max + 1e-9) keep({ tol: Math.min(SYM_TOL.max, Math.max(SYM_TOL.min, +v.toPrecision(12))) });
      else { ctx.status(t('symmetry.tol.range', { lo: fig(SYM_TOL.min), hi: fig(SYM_TOL.max), u: u.mark })); tol.value = fig(s.tol); }
    });
    const rows = [
      el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, t('symmetry.plane')), sel, pickBtn),
      el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, t('symmetry.tol')), tol, el('span', { className: 'pc-muted' }, u.mark)),
    ];
    const res = sym?.res;
    if (st.picking) return [...rows, el('p', { className: 'pc-note' }, t('symmetry.pick.hint'))];
    if (sym?.gone) return [...rows, el('p', { className: 'pc-note', 'data-sym-gone': '' }, t('symmetry.gone'))];
    if (!res) return rows;
    if (res.over) return [...rows, el('p', { className: 'pc-note', 'data-sym-over': res.over }, t('symmetry.over.' + res.over, { n: res.faces }))];
    const swatch = (c) => { const [a, b, w] = SYM[c]; return `background:color-mix(in srgb, var(${a}) ${w * 100}%, var(${b}));outline:1px solid var(--ink)`; };   // i18n-ignore: CSS
    const share = (c) => (res.area.total > 0 ? (100 * res.area[c] / res.area.total).toFixed(1) : '0.0');
    const row = (c) => el('li', { dataset: { symClass: c } },
      el('i', { className: 'cs-swatch', style: swatch(c), 'aria-hidden': 'true' }),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('symmetry.select.title'), disabled: !res.count[c], 'data-sym-select': c, onclick: () => selectClass(c) }, t('symmetry.class.' + c)),
      el('span', { className: 'pc-muted', dataset: { symCount: String(res.count[c]) } }, t('symmetry.figures', { n: res.count[c], pct: share(c) })));
    const chord = res.chord > 0 ? [el('p', { className: 'pc-note', 'data-sym-chord': '' }, t('symmetry.chord', { d: String(+((2 * res.chord) / u.per).toPrecision(2)), u: u.mark }))] : [];
    return [...rows, el('ul', { className: 'pc-draft-legend' }, ...SYM_CLASSES.map(row)), ...chord, el('p', { className: 'pc-note' }, t('symmetry.note'))];
  }

  // ---------------------------------------------------------------- face kinds (MW.1759)
  function selectKind(k) {
    const ids = kinds?.ids[k];
    if (!ids?.length) return;
    ctx.selectFaces(ids, ids.flatMap((i) => kinds.tris.get(i)));
    ctx.status(t('facekind.selected', { n: ids.length, name: t('facekind.kind.' + k) }));
  }
  function kindRows() {
    if (!kinds) return [];
    const swatch = (k) => { const [a, b, w] = KIND[k]; return `background:${b ? `color-mix(in srgb, var(${a}) ${w * 100}%, var(${b}))` : `var(${a})`};outline:1px solid var(--ink)`; };   // i18n-ignore: CSS
    const shown = FACE_KINDS.filter((k) => kinds.count[k] > 0 || (k === 'other' && kinds.loose > 0));
    const row = (k) => el('li', { dataset: { kindClass: k } },
      el('i', { className: 'cs-swatch', style: swatch(k), 'aria-hidden': 'true' }),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('facekind.select.title'), disabled: !kinds.count[k], 'data-kind-select': k, onclick: () => selectKind(k) }, t('facekind.kind.' + k)),
      el('span', { className: 'pc-muted', dataset: { kindCount: String(kinds.count[k]) } }, t('facekind.count', { n: kinds.count[k] })));
    return [el('ul', { className: 'pc-draft-legend' }, ...shown.map(row)), el('p', { className: 'pc-note' }, t('facekind.note'))];
  }

  /** Zebra stripes follow the view: redraw when the camera moves (a little after, so dragging stays smooth). */
  function watchCamera(on) {
    if (camOff) { camOff(); camOff = null; }
    if (!on) return;
    const c = ctx.view.controls, f = () => { clearTimeout(camT); camT = setTimeout(() => { if (st.active && st.mode === 'zebra') apply(); }, 60); };
    c.addEventListener('change', f);
    camOff = () => { c.removeEventListener('change', f); clearTimeout(camT); };
  }
  const pct = (a) => (st.areas && st.areas.total > 0 ? (100 * a / st.areas.total).toFixed(1) : '0.0');

  // ---------------------------------------------------------------- curvature at a point (0.14 MW.261)
  /** The part's length unit for the figures: { per (mm in one), mark }. */
  const unit = () => { const u = ctx.units(); return isInch(u) ? { per: 25.4, mark: 'in' } : perOf(u) ? { per: perOf(u), mark: markFor(u) } : { per: 1, mark: 'mm' }; };   // 0.15 MW.620
  const faceAt = (mesh, tri) => (mesh.triFace ? ctx.faces()[mesh.triFace[tri]] || null : null);
  /** A rebuild (a new mesh): each kept point moves to the closest spot of its face and is read again; a face that is gone drops it. */
  function reread(mesh) {
    if (st.doc !== ctx.doc()) { st.doc = ctx.doc(); st.points = []; st.seq = 0; st.gone = ''; st.readMesh = mesh; return; }
    if (mesh === st.readMesh) return;
    st.readMesh = mesh;
    const gone = [];
    st.points = st.points.filter((q) => {
      const at = mesh && mesh.indices.length ? nearestOnMesh(mesh, q.res.point, ctx.faces(), q.name) : null;
      const res = at ? curvatureAt({ mesh, face: faceAt(mesh, at.tri), tri: at.tri }, at.point) : null;
      if (!res) { gone.push(q.n); return false; }
      q.res = res;
      return true;
    });
    st.gone = gone.length ? t('analysis.point.dropped', { list: gone.join(', ') }) : '';   // the card keeps it too: the edit's own status can follow
    if (st.gone) ctx.status(st.gone, true);
  }
  /** A click on the part while a curvature map shows: keep that point. In the symmetry check: light the face's twin. */
  function read(hit, ev) {
    const mesh = ctx.mesh();
    if (st.active && st.mode === 'symmetry') return !(ev?.shiftKey || ev?.ctrlKey || ev?.metaKey) && lightTwin(hit);
    if (!st.active || !isCurv(st.mode) || !mesh || !hit || hit.kind !== 'face' || hit.inst !== undefined) return false;
    reread(mesh);
    const face = faceAt(mesh, hit.tri), res = curvatureAt({ mesh, face, tri: hit.tri }, hit.point);
    if (!res) { ctx.status(t('analysis.point.unread')); return true; }
    st.points.push({ n: ++st.seq, name: face?.name ?? null, res });
    st.gone = '';
    ctx.status(t('analysis.point.read', { n: st.seq }));
    marks(); render(); ctx.changed();
    return true;
  }
  function badge(n) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), css = (tok) => getComputedStyle(document.documentElement).getPropertyValue(tok).trim() || '#000';
    g.beginPath(); g.arc(32, 32, 5, 0, 2 * Math.PI); g.fillStyle = css('--ink'); g.fill();
    g.beginPath(); g.arc(46, 18, 17, 0, 2 * Math.PI); g.fillStyle = css('--sheet-2'); g.fill(); g.lineWidth = 3; g.strokeStyle = css('--ink'); g.stroke();
    g.fillStyle = css('--ink'); g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 46, 19);
    const tex = new ctx.THREE.CanvasTexture(c); tex.colorSpace = ctx.THREE.SRGBColorSpace;
    textures.push(tex);
    return tex;
  }
  /** The numbered marks in the view, each with two short lines along the directions of the largest and smallest curvature. */
  function marks() {
    for (const x of textures) x.dispose();
    textures = [];
    if (!st.active || !isCurv(st.mode) || !st.points.length) { ctx.view.setOverlay('curv-points', null); return; }
    const THREE = ctx.THREE, group = new THREE.Group(), half = (ctx.view.size || 100) * 0.06;
    group.userData.curvPoints = st.points.map((q) => ({ n: q.n, point: q.res.point, dir1: q.res.dir1, dir2: q.res.dir2 }));
    for (const q of st.points) {
      const p = q.res.point;
      for (const [d, tok] of [[q.res.dir1, '--ink'], [q.res.dir2, '--layer-green']]) {
        if (!d) continue;
        const geo = new THREE.BufferGeometry().setFromPoints([-1, 1].map((s) => new THREE.Vector3(p[0] + s * half * d[0], p[1] + s * half * d[1], p[2] + s * half * d[2])));
        const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(...ctx.color(tok)), depthTest: false, transparent: true }));
        line.renderOrder = 20; group.add(line);
      }
      const dot = new THREE.Points(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(p[0], p[1], p[2])]),
        new THREE.PointsMaterial({ map: badge(q.n), size: 40, sizeAttenuation: false, depthTest: false, transparent: true }));
      dot.renderOrder = 21; group.add(dot);
    }
    ctx.view.setOverlay('curv-points', group);
  }
  const bend = (k, u) => num(k * u.per) + ' 1/' + u.mark;
  const radius = (k, u) => (k === 0 ? t('analysis.point.straight') : t('analysis.point.radius', { r: num(1 / Math.abs(k) / u.per) + ' ' + u.mark }));
  /** The four figures of one point, each [label, text]. */
  function figures(res) {
    const u = unit();
    return [
      [t('analysis.point.largest'), bend(res.k1, u) + ' (' + radius(res.k1, u) + ')'],
      [t('analysis.point.smallest'), bend(res.k2, u) + ' (' + radius(res.k2, u) + ')'],
      [t('analysis.point.mean'), bend(res.mean, u)],
      [t('analysis.point.gauss'), num(res.gauss * u.per * u.per) + ' 1/' + u.mark + '²'],
    ];
  }
  const source = (res) => t(res.exact ? 'analysis.point.exact' : 'analysis.point.fitted');
  function csv() {
    const u = unit(), cell = (v) => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
    const head = [t('analysis.point.col.point'), 'X (' + u.mark + ')', 'Y (' + u.mark + ')', 'Z (' + u.mark + ')',
      t('analysis.point.largest') + ' (1/' + u.mark + ')', t('analysis.point.col.radius_largest', { unit: u.mark }),
      t('analysis.point.smallest') + ' (1/' + u.mark + ')', t('analysis.point.col.radius_smallest', { unit: u.mark }),
      t('analysis.point.mean') + ' (1/' + u.mark + ')', t('analysis.point.gauss') + ' (1/' + u.mark + '²)', t('analysis.point.col.source')];
    const v = (x) => String(+x.toPrecision(15));
    const rows = st.points.map(({ n, res }) => [n, ...res.point.map((x) => v(x / u.per)), v(res.k1 * u.per), res.k1 ? v(res.r1 / u.per) : '',
      v(res.k2 * u.per), res.k2 ? v(res.r2 / u.per) : '', v(res.mean * u.per), v(res.gauss * u.per * u.per), source(res)]);
    return [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  async function copy() {
    const text = st.points.map(({ n, res }) => n + ': ' + figures(res).map(([k, v]) => k + ' ' + v).join('; ') + '; ' + source(res)).join('\n');
    ctx.status((await ctx.copyText(text)) ? t('analysis.point.copied') : t('analysis.point.copy_refused'));
  }
  function remove(n) { st.gone = ''; st.points = n === null ? [] : st.points.filter((q) => q.n !== n); if (!st.points.length) st.seq = 0; marks(); render(); ctx.changed(); }
  function pointList() {
    const gone = st.gone ? [el('p', { className: 'pc-note', 'data-curv-dropped': '' }, st.gone)] : [];
    if (!st.points.length) return [...gone, el('p', { className: 'pc-note', 'data-curv-hint': '' }, t('analysis.point.hint'))];
    const b = (key, name, fn) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', [name]: '', onclick: fn }, t(key));
    return [
      ...gone, el('ol', { className: 'pc-curv-points', 'data-curv-points': '' }, ...st.points.map(({ n, res }) => el('li', { dataset: { curvPoint: String(n) } },
        el('div', { className: 'pc-curv-point-head' }, el('strong', {}, t('analysis.point.name', { n })), el('span', { className: 'pc-muted', dataset: { curvSource: res.exact ? 'exact' : 'mesh' } }, source(res)),
          el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('analysis.point.remove', { n }), 'aria-label': t('analysis.point.remove', { n }), 'data-curv-remove': String(n), onclick: () => remove(n) }, '×')),
        el('dl', {}, ...figures(res).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]))))),
      el('div', { className: 'pc-actions' }, b('analysis.point.copy', 'data-curv-copy', copy),
        b('analysis.point.csv', 'data-curv-csv', () => ctx.download(csv(), ctx.fileBase() + '-curvature.csv', 'text/csv')),
        b('analysis.point.clear', 'data-curv-clear', () => remove(null))),
    ];
  }

  function render() {
    if (!st.active) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-section pc-draft', role: 'region', 'data-draft': '' }); ctx.stage.append(card); }
    card.setAttribute('aria-label', t('analysis.title.' + st.mode));
    card.dataset.analysis = st.mode;
    const modeSel = el('select', { className: 'pc-select', 'aria-label': t('analysis.show'), 'data-analysis-mode': '' }, ...MODES.map((m) => el('option', { value: m, selected: st.mode === m }, t('analysis.mode.' + m))));
    modeSel.addEventListener('change', () => { setMode(modeSel.value); });
    const head = el('div', { className: 'pc-measure-head' }, el('strong', {}, t('analysis.title.' + st.mode)),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-draft-close': '', title: t('draft.close.title'), onclick: stop }, t('draft.close')));
    const showRow = el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, t('analysis.show')), modeSel);
    if (st.mode === 'symmetry') { card.replaceChildren(head, showRow, ...symmetryRows()); return; }
    if (st.mode === 'kind') { card.replaceChildren(head, showRow, ...kindRows()); return; }
    if (st.mode === 'zebra') {
      const n = el('input', { type: 'number', className: 'pc-input', min: '4', max: '64', step: '2', value: String(st.stripes), 'aria-label': t('analysis.stripes'), 'data-zebra-stripes': '' });
      n.addEventListener('change', () => { const v = Math.round(Number(n.value)); if (v >= 4 && v <= 64) { st.stripes = v; apply(); } else n.value = String(st.stripes); });
      card.replaceChildren(head, showRow, el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, t('analysis.stripes')), n), el('p', { className: 'pc-note' }, t('analysis.zebra.note')));
      return;
    }
    if (st.mode === 'curvature') {
      const uc = unit(), lim = st.lim ? String(+(st.lim * uc.per).toPrecision(3)) : '—', rad = st.lim ? String(+(1 / st.lim / uc.per).toPrecision(3)) : '—';   // 0.15 MW.620: in the part's unit
      const bar = el('div', { className: 'pc-curv-bar', 'aria-hidden': 'true', style: 'background:linear-gradient(90deg, var(--layer-blue), var(--sheet-2), var(--layer-red))' });   // i18n-ignore: CSS
      card.replaceChildren(head, showRow, bar, el('div', { className: 'pc-curv-ends' }, el('span', {}, t('analysis.curv.concave')), el('span', {}, t('analysis.curv.flat')), el('span', {}, t('analysis.curv.convex'))),
        el('p', { className: 'pc-note', dataset: { curvLimit: lim } }, uc.mark === 'mm' ? t('analysis.curv.note', { lim, rad }) : t('analysis.curv.note_u', { lim, rad, u: uc.mark })), ...pointList());
      return;
    }
    if (isCurv(st.mode)) {
      const u = unit(), g = st.mode === 'gauss', per = g ? u.per * u.per : u.per, mark = '1/' + u.mark + (g ? '²' : '');
      const [lo, hi] = (st.range || [0, 0]).map((x) => num(x * per)), lim = num((st.lim || 0) * per);
      const bar = el('div', { className: 'pc-curv-bar', 'aria-hidden': 'true', style: 'background:linear-gradient(90deg, var(--layer-blue), var(--sheet-2), var(--layer-red))' });   // i18n-ignore: CSS
      const ends = g ? ['analysis.curv.saddle', 'analysis.curv.zero', 'analysis.curv.positive'] : ['analysis.curv.concave', 'analysis.curv.flat', 'analysis.curv.convex'];
      const note = !st.lim ? t('analysis.map.none') : t('analysis.map.note', { lo, hi, lim, unit: mark });
      card.replaceChildren(head, showRow, bar, el('div', { className: 'pc-curv-ends' }, ...ends.map((k) => el('span', {}, t(k)))),
        el('p', { className: 'pc-note', dataset: { curvLimit: lim, curvMin: lo, curvMax: hi } }, note), ...pointList());
      return;
    }
    const sel = el('select', { className: 'pc-select', 'aria-label': t('draft.pull'), 'data-draft-pull': '' },
      ...PULL_KEYS.map((k) => el('option', { value: k, selected: st.key === k }, t('draft.pull.' + k.replace('+', 'p').replace('-', 'm')))),
      el('option', { value: 'face', selected: st.key === 'face', disabled: !st.face }, t('draft.pull.face')));
    sel.addEventListener('change', () => { st.key = sel.value; apply(); render(); });
    const pickBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm' + (st.picking ? ' is-primary' : ''), 'aria-pressed': String(!!st.picking), 'data-draft-pick': '', onclick: arm }, st.picking ? t('draft.picking') : t('draft.pick'));
    const rev = el('input', { type: 'checkbox', checked: st.reverse, 'data-draft-reverse': '' });
    rev.addEventListener('change', () => { st.reverse = rev.checked; apply(); render(); });
    const min = el('input', { type: 'number', className: 'pc-input', min: '0', max: '45', step: '0.5', value: String(st.min), 'aria-label': t('draft.min'), 'data-draft-min': '' });
    min.addEventListener('change', () => { const v = Number(min.value); if (Number.isFinite(v) && v >= 0 && v <= 45) { st.min = v; apply(); render(); } else min.value = String(st.min); });
    const row = (cls) => el('li', { dataset: { draftClass: cls } },
      el('i', { className: 'cs-swatch', style: `background:var(${TOKENS[cls]})`, 'aria-hidden': 'true' }),   // i18n-ignore: CSS
      el('span', {}, t('draft.class.' + cls, { min: st.min })), el('span', { className: 'pc-muted', dataset: { draftPct: cls } }, pct(st.areas?.[cls] || 0) + ' %'));
    card.replaceChildren(head, showRow,
      el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, t('draft.pull')), sel, pickBtn),
      el('label', { className: 'pc-section-check' }, rev, el('span', {}, t('draft.reverse'))),
      el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, t('draft.min')), min, el('span', { className: 'pc-muted' }, '°')),
      el('ul', { className: 'pc-draft-legend' }, row('positive'), row('needs'), row('negative')),
      el('p', { className: 'pc-note' }, st.picking ? t('draft.pick.hint') : t('draft.note')));
  }

  const pickHint = () => t(st.mode === 'symmetry' ? 'symmetry.pick.hint' : 'draft.pick.hint');
  function arm() { st.picking = !st.picking; ctx.status(st.picking ? pickHint() : '', st.picking); render(); ctx.changed(); }
  function pick(hit) {
    if (!st.active || !st.picking) return false;
    if (st.mode === 'symmetry') { pickPlane(hit); return true; }
    try { st.face = ctx.faceNormal(hit); st.key = 'face'; st.picking = false; ctx.status(''); apply(); render(); } catch (e) { ctx.status(e.message, true); }
    ctx.changed();
    return true;
  }
  /** The plane of the check, picked in the view: a flat face, a reference plane or an origin plane. */
  function pickPlane(hit) {
    let plane = null;
    if (hit?.kind === 'ref') plane = ctx.refPlanes().some((r) => r.id === hit.id) ? { ref: hit.id } : null;
    else if (hit?.kind === 'plane') plane = Object.keys(SYM_BASE).find((k) => SYM_BASE[k] === hit.name) || null;
    else if (hit?.kind === 'face' && hit.inst === undefined && hit.face !== undefined) {
      const p = flatPlaneOfFace(ctx.mesh(), hit.face), name = ctx.faces()[hit.face]?.name;
      plane = p ? (name ? { face: name } : p) : null;
    } else if (hit?.kind === 'face' && hit.inst === undefined && hit.normal) plane = { o: [...hit.point], n: [...hit.normal] };
    if (!plane) { ctx.status(t('symmetry.need_plane'), true); return; }
    st.picking = false; ctx.status('');
    keep({ plane });
  }
  function setMode(m) {
    if (!MODES.includes(m)) return;
    st.mode = m; st.picking = false;
    watchCamera(st.active && m === 'zebra');
    apply(); render(); ctx.changed();
  }
  function start(mode) {
    const why = ctx.blocked();
    if (why) { ctx.status(why); return; }
    if (!ctx.mesh()) { ctx.status(t('draft.no_part')); return; }
    if (MODES.includes(mode)) st.mode = mode;
    st.active = true; st.picking = false;
    watchCamera(st.mode === 'zebra');
    apply(); render(); ctx.changed();
  }
  function stop() {
    if (!st.active) return;
    st.active = false; st.picking = false;
    watchCamera(false);
    apply(); render(); ctx.changed();
  }
  /** The part was rebuilt (setMesh dropped the colours) or the theme changed: colour it again. */
  function refresh() {
    if (!st.active) return;
    if (ctx.blocked()) { stop(); return; }
    apply(); render();
  }
  function keydown(e) {
    if (!st.active || e.key !== 'Escape') return false;
    if (st.picking) { arm(); return true; }
    stop(); return true;
  }
  /** The menu: the same mode again closes the card; another mode switches it. */
  const menuMode = () => (isCurv(st.mode) ? 'curvature' : st.mode);   // the Views menu has one Curvature entry for the four maps
  const toggle = (mode = 'draft') => (st.active && menuMode() === mode ? stop() : st.active ? setMode(mode) : start(mode));
  return { start, stop, toggle, setMode, pick, read, keydown, refresh, get active() { return st.active; }, get mode() { return st.mode; }, get menuMode() { return menuMode(); }, get picking() { return st.picking; }, get reading() { return st.active && (isCurv(st.mode) || st.mode === 'symmetry' || st.mode === 'kind'); }, state: st };
}
