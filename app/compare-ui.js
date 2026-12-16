/* SPDX-License-Identifier: Apache-2.0 */
/**
 * compare-ui.js — View › Views › Compare with a file (0.14 MW.147): the open part against another .partcraft part, a STEP
 * file or an STL / OBJ / 3MF mesh. A card over the stage: the file, units and up axis for a mesh, Tolerance, Align by size
 * and centre, Compare; then the verdict, the two columns of numbers, a legend, Mine / Other / Both, the distance at a
 * clicked spot and Save as CSV. The arithmetic is compare.js. Display only: the part and its file are never touched; closing
 * the card removes every trace of the other shape.
 *
 *   createCompare(ctx) → { active, start(), stop(), toggle(), pick(hit, ev), keydown(ev) → bool, refresh(), state }
 *   ctx = { view, THREE, el, stage, status(msg, keep), changed(), blocked() → '' | why, built(), part(), regen(),
 *           buildPart(part) → regen, download(data, name, type), fileBase(), color(token) → [r, g, b] }
 */
import * as C from './compare.js';
import * as MI from './meshimport.js';
import * as P from './part.js';
import { exportMesh } from './bodies.js';
import { prepare as prepareAddonFeatures } from './addon-features.js';
import { computeWorker } from './compute-worker.js';
import { busy, painted } from './app-busy.js';
import { t } from './i18n.js';
import { isInch, perOf, markFor } from './drawing-units.js';   // 0.15 MW.620

const ACCEPT = '.json,.step,.stp,.stl,.obj,.3mf';
const SHOWS = ['both', 'mine', 'other'];
const f = (v, dp = 3) => String(Number((Math.abs(v) < 1e-12 ? 0 : v).toFixed(dp)));
const pct = (x) => f(100 * x, x > 0 && x < 0.001 ? 3 : 1);

export function createCompare(ctx) {
  const { view, THREE, el } = ctx;
  const st = { active: false, file: null, tol: C.DEFAULT_TOL, align: false, units: 'mm', up: 'z', show: 'both', result: null, spot: null, note: '', busy: false };
  let card = null, shapes = null, wasVisible = true, input = null, seq = 0, aside = null;

  /* 0.15 MW.620: lengths, areas and volumes in the part's unit; in millimeters the words are as before. */
  const unit = () => { const u = ctx.units?.(); return isInch(u) ? { per: 25.4, mark: 'in' } : perOf(u) ? { per: perOf(u), mark: markFor(u) } : { per: 1, mark: 'mm' }; };
  const q = (v, dp = 3, pow = 1) => { const k = unit().per ** pow; return f(v / k, Math.min(12, dp + Math.max(0, Math.ceil(Math.log10(k) - 1e-9)))); };
  const tu = (key, vars = {}) => { const { mark } = unit(); return mark === 'mm' ? t(key, vars) : t(key + '_u', { ...vars, u: mark }); };   // i18n-keys: compare.verdict.same_u compare.verdict.differs_u compare.legend.within_u compare.legend.mine_u compare.legend.inside_u compare.legend.beyond_u compare.spot.mine_u compare.spot.other_u compare.row.volume_u compare.row.area_u compare.row.size_x_u compare.row.size_y_u compare.row.size_z_u compare.row.centre_u compare.only.some_u compare.facets_u compare.align.moved_u compare.align.turned_u compare.tol_mm_u

  /** The part's shape for comparing; rebuilt with more segments per turn when its facets are coarse beside the tolerance. */
  async function shapeOf(part, regen, tol) {
    let m = regen?.mesh && exportMesh(part, regen, { includeReference: true });   // MW.248: a comparison looks at every body, as before
    if (!m?.indices?.length || !tol) return m;
    const now = part.resolution || 64, n = C.finerResolution(now, C.facetTolerance(m), tol);
    if (!n) return m;
    const copy = P.readPart(P.toJSON(part));
    copy.resolution = n;
    prepareAddonFeatures(copy);
    const finer = await ctx.buildPart(copy);
    const ok = finer?.mesh && ![...(finer.results?.values() || [])].some((r, i) => r.status === 'error' && [...(regen.results?.values() || [])][i]?.status !== 'error');
    return ok ? exportMesh(copy, finer, { includeReference: true }) : m;
  }

  // ---------------------------------------------------------------- the other file
  /** → { name, kind: 'part' | 'step' | 'mesh', mesh (a file's own axes; a part: PartCraft's), unit, notes: [text], again(tol) } */
  async function readFile(file) {
    const name = file.name;
    if (/\.(stl|obj|3mf|step|stp)$/i.test(name)) {
      const step = /\.(step|stp)$/i.test(name);
      if (file.size > MI.MAX_BYTES) throw new Error(t('mesh.err.too_big', { mb: Math.round(MI.MAX_BYTES / 1048576) }));
      const bytes = new Uint8Array(await file.arrayBuffer());
      const R = step ? await import('./step/read.js') : null;
      const read = step ? MI.meshFromStep(R.readStep(bytes)) : await MI.readMeshFile(bytes, name);
      const fixed = MI.repairMesh(read);
      if (!fixed.indices.length) throw new Error(t('compare.err.empty'));
      const notes = MI.reportLines(fixed.report, read.notes).filter((l) => !/^mesh\.rep\.welded/.test(l.key)).map((l) => t(l.key, l.vars));
      const mesh = { positions: fixed.positions, indices: fixed.indices };
      // a STEP file has true surfaces: when the reader's own facets are coarser than the tolerance they are cut again, finer
      const again = step ? (tol) => {
        const want = Math.max(tol / 5, 0.002);
        if (!(read.step.tol > tol)) return mesh;
        const fine = MI.repairMesh(MI.meshFromStep(R.readStep(bytes, { tol: want })));
        return { positions: fine.positions, indices: fine.indices };
      } : null;
      return { name, kind: step ? 'step' : 'mesh', mesh, unit: read.unit || null, notes, again };
    }
    if (!/\.json$/i.test(name)) throw new Error(t('compare.err.kind'));
    const text = await file.text();
    if (/"format"\s*:\s*"partcraft-assembly"/.test(text.slice(0, 400))) throw new Error(t('compare.err.assembly'));
    const other = P.readPart(text);
    prepareAddonFeatures(other);
    const regen = await ctx.buildPart(other);
    const m = regen?.mesh && exportMesh(other, regen, { includeReference: true });
    if (!m?.indices?.length) throw new Error(t('compare.err.no_solid'));
    const failed = [...(regen.results?.values() || [])].filter((r) => r.status === 'error').length;
    const mesh = { positions: m.positions, indices: m.indices };
    return { name, kind: 'part', mesh, unit: 'mm', notes: failed ? [t('compare.note.failed_features', { n: failed })] : [], again: (tol) => shapeOf(other, regen, tol) };
  }

  async function choose(file) {
    const mine = ++seq;
    drop();
    st.file = null; st.note = ''; st.busy = true; render();
    try {
      const read = await busy({ title: t('compare.reading', { name: file.name }), stop: false }, async () => { await painted(); await ctx.built(); return readFile(file); });
      if (mine !== seq || !st.active) return;
      st.file = read; st.units = read.unit || 'mm'; st.up = 'z';
    } catch (err) {
      if (mine !== seq) return;
      st.note = t('compare.err.read', { name: file.name, why: err && err.code ? t(err.code, err.vars) : String(err && err.message ? err.message : err) });
      ctx.status(st.note, true);
    }
    st.busy = false; render();
  }

  // ---------------------------------------------------------------- compare
  async function run() {
    if (!st.file || st.busy) return;
    const tol = st.tol;
    if (!(tol > 0)) { ctx.status(t('compare.err.tol'), true); return; }
    const mine = ++seq;
    drop();
    st.note = ''; st.busy = true; render();
    try {
      await ctx.built();
      const file = st.file;
      // against a mesh the part is taken as it is built (its own STL is then the same); against true surfaces, fine enough
      const { regen, a, other } = await busy({ title: t('compare.preparing'), stop: false }, async () => {
        await painted();
        const now = ctx.regen(), m = await shapeOf(ctx.part(), now, file.kind === 'mesh' ? 0 : tol);
        if (!m?.indices?.length) throw new Error(t('compare.err.mine_empty'));
        return { regen: now, a: { positions: Float64Array.from(m.positions), indices: Uint32Array.from(m.indices) }, other: file.again ? await file.again(tol) : file.mesh };
      });
      if (mine !== seq || !st.active) return;
      let b = file.kind === 'part' ? { positions: Float64Array.from(other.positions), indices: other.indices }
        : C.placeMesh(other, file.kind === 'step' ? 1 : MI.UNITS[st.units], file.kind === 'step' ? 'z' : st.up);
      b = { positions: b.positions, indices: Uint32Array.from(b.indices) };
      const big = Math.max(a.indices.length, b.indices.length) / 3 > C.WORKER_TRIS;
      const done = await busy({ title: t('compare.working'), stop: big }, async (job) => {
        job.count(t('compare.triangles', { a: a.indices.length / 3, b: b.indices.length / 3 }));
        await painted();
        let move = null, moved = null;
        if (st.align) {
          move = C.alignBySizeAndCentre(a, b, { tol });
          if (move) b = C.moveMesh(b, move);
          moved = () => (!move ? t('compare.align.sizes') : move.turned ? tu('compare.align.turned', { d: q(move.distance) })
            : move.distance <= tol ? t('compare.align.none') : tu('compare.align.moved', { d: q(move.distance), x: q(move.shift[0]), y: q(move.shift[1]), z: q(move.shift[2]) }));
        }
        let r;
        if (big) {
          const w = computeWorker(['compare-worker.js'], { name: 'PartCraft compare' });   // i18n-ignore: a worker's name for developer tools
          const stop = () => w.terminate();
          job.signal.addEventListener('abort', stop);
          try { r = await w.call('compareShapes', { a, b, tol }, { onProgress: (v) => job.progress(v) }); }
          catch (err) { if (job.stopped) return null; throw err; }
          finally { w.terminate(); }
        } else r = C.compareMeshes(a, b, { tol, view: true });
        return { r, a, b, moved };
      });
      if (mine !== seq || !st.active) return;
      if (!done) { st.note = t('compare.stopped'); st.busy = false; render(); return; }
      st.result = { ...done.r, meshA: done.a, meshB: done.b, moved: done.moved, regen, file: file.name, notes: file.notes };
      st.show = 'both';
      draw();
      ctx.status(verdict(st.result), true);
    } catch (err) {
      if (mine !== seq) return;
      st.note = String(err && err.message ? err.message : err);
      ctx.status(st.note, true);
    }
    st.busy = false; render();
  }

  const verdict = (r) => tu(r.same ? 'compare.verdict.same' : 'compare.verdict.differs', { tol: q(r.tol, 6) });

  // ---------------------------------------------------------------- the view
  const mix = (x, y, w) => [0, 1, 2].map((k) => x[k] + (y[k] - x[k]) * w);
  const palette = () => ({ calm: mix(ctx.color('--layer-green'), [0.75, 0.78, 0.8], 0.55), lo: ctx.color('--layer-ochre'), hi: ctx.color('--layer-red'), inLo: ctx.color('--layer-magenta'), inHi: ctx.color('--layer-violet'), other: ctx.color('--layer-blue') });

  function meshObject(positions, colors, opacity) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide, vertexColors: !!colors, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    if (colors) {
      const c = new THREE.Color(), out = new Float32Array(positions.length);
      for (let i = 0; i < colors.length; i += 3) { c.setRGB(colors[i], colors[i + 1], colors[i + 2], THREE.SRGBColorSpace); for (let k = 0; k < 3; k++) { out[i * 3 + k * 3] = c.r; out[i * 3 + k * 3 + 1] = c.g; out[i * 3 + k * 3 + 2] = c.b; } }
      geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
    }
    return new THREE.Mesh(geo, mat);
  }

  /** The open part: each piece in the calm colour, or beyond the tolerance on the ramp of its side. */
  function mineObject(r) {
    const v = r.view.a, pal = palette(), n = v.d.length, cols = new Float32Array(n * 3);
    const top = Math.max(r.dist.maxAB, r.dist.maxBA, r.tol * 1.0001);
    for (let i = 0; i < n; i++) {
      const w = Math.max(0, Math.min(1, (v.d[i] - r.tol) / (top - r.tol)));
      const c = v.side[i] === 0 ? pal.calm : v.side[i] === -1 ? mix(pal.inLo, pal.inHi, w) : mix(pal.lo, pal.hi, w);
      cols[i * 3] = c[0]; cols[i * 3 + 1] = c[1]; cols[i * 3 + 2] = c[2];
    }
    const g = new THREE.Group(), mesh = meshObject(v.positions, cols, 1);
    g.add(mesh);
    if (view.edges) g.add(new THREE.LineSegments(view.edges.geometry.clone(), new THREE.LineBasicMaterial({ color: view.colors.ink })));
    return { g, mesh };
  }

  /** The other shape, see-through: what only it has stands out. */
  function otherObject(r) {
    const v = r.view.b, pal = palette(), only = [], rest = [];
    for (let i = 0; i < v.d.length; i++) (v.side[i] === 1 || v.side[i] === 2 ? only : rest).push(i);
    const part = (ids, colour, opacity) => {
      if (!ids.length) return null;
      const pos = new Float32Array(ids.length * 9), cols = new Float32Array(ids.length * 3);
      ids.forEach((t0, i) => { pos.set(v.positions.subarray(t0 * 9, t0 * 9 + 9), i * 9); cols.set(colour, i * 3); });
      return meshObject(pos, cols, opacity);
    };
    const g = new THREE.Group();
    const a = part(rest, mix(pal.other, [0.8, 0.82, 0.86], 0.6), 0.18), b = part(only, pal.other, 0.55);
    // where the two surfaces lie on each other the open part is drawn in front, so the see-through one does not stripe it
    if (a) Object.assign(a.material, { polygonOffsetFactor: 4, polygonOffsetUnits: 4 });
    for (const m of [a, b]) if (m) { m.renderOrder = 5; g.add(m); }
    return { g, meshes: [a, b].filter(Boolean) };
  }

  /** The shapes move out from behind the card while a result is shown, and back when it goes. */
  function stepAside() {
    if (aside || !card) return;
    const c = card.getBoundingClientRect(), v = view.canvas.getBoundingClientRect(), covered = (c.right - v.left) / v.width;
    if (!(covered > 0.1 && covered < 0.7)) return;
    aside = { x: covered / 2, k: Math.max(0.5, 1 - covered * 0.95) };
    view.zoomBy(aside.k); view.panBy(aside.x, 0);   // zoom first: the pan is then a share of the screen
  }
  function stepBack() {
    if (!aside) return;
    view.panBy(-aside.x, 0); view.zoomBy(1 / aside.k);
    aside = null;
  }

  function draw() {
    const r = st.result;
    if (!r) return;
    if (!shapes) wasVisible = view.partVisible;
    const mine = mineObject(r), other = otherObject(r);
    shapes = { mine, other };
    view.setOverlay('compare:mine', mine.g);
    view.setOverlay('compare:other', other.g);
    view.setPartVisible(false);
    applyShow();
    stepAside();
  }
  function applyShow() {
    if (!shapes) return;
    shapes.mine.g.visible = st.show !== 'other';
    shapes.other.g.visible = st.show !== 'mine';
    view.render();
  }
  /** Every trace of a comparison leaves the view. */
  function drop() {
    st.result = null; st.spot = null;
    if (!shapes) return;
    shapes = null;
    view.setOverlay('compare:mine', null); view.setOverlay('compare:other', null);
    view.setPartVisible(wasVisible);
    stepBack();
  }

  /** A click in the view: the distance from that spot to the other shape. */
  function pick(h, ev) {
    const r = st.result;
    if (!r || !shapes || !ev) return;
    const ray = view.ray(ev.clientX, ev.clientY);
    const mineHit = st.show !== 'other' ? ray.intersectObject(shapes.mine.mesh, false)[0] : null;
    const otherHit = !mineHit && st.show !== 'mine' ? ray.intersectObjects(shapes.other.meshes, false)[0] : null;
    const hit = mineHit || otherHit;
    if (!hit) { st.spot = null; render(); return; }
    const to = mineHit ? (r.surfB ||= C.surfaceOf(r.meshB, r.b.closed)) : (r.surfA ||= C.surfaceOf(r.meshA, r.a.closed));
    const p = hit.point.toArray(), d = to.d(p);
    let where = d <= r.tol ? 'within' : 'beyond';
    if (where === 'beyond' && to.closed) where = to.inside(p) ? (mineHit ? 'inside_other' : 'inside_mine') : mineHit ? 'only_mine' : 'only_other';
    st.spot = { d, where, mine: !!mineHit, point: p };
    ctx.status(spotText(), true);
    render();
  }
  const spotText = () => (st.spot ? tu(st.spot.mine ? 'compare.spot.mine' : 'compare.spot.other', { d: q(st.spot.d, 4), where: t('compare.where.' + st.spot.where) }) : '');

  // ---------------------------------------------------------------- the report
  function rows(r) {
    const vol = (v) => (v === null ? t('compare.not_closed') : q(v, 3, 3));
    const at = (c) => (c ? c.map((x) => q(x)).join(', ') : t('compare.not_closed'));
    const dash = (v, pow) => (v === null ? '—' : q(v, 3, pow));
    return [
      [tu('compare.row.volume'), vol(r.a.volume), vol(r.b.volume), dash(r.diff.volume, 3)],
      [tu('compare.row.area'), q(r.a.area, 3, 2), q(r.b.area, 3, 2), q(r.diff.area, 3, 2)],
      ...['x', 'y', 'z'].map((k, i) => [tu('compare.row.size_' + k), q(r.a.size[i]), q(r.b.size[i]), q(r.diff.size[i])]),
      [tu('compare.row.centre'), at(r.a.centre), at(r.b.centre), dash(r.diff.centre, 1)],
      [t('compare.row.triangles'), String(r.a.triangles), String(r.b.triangles), String(r.b.triangles - r.a.triangles)],
    ];
  }
  function facts(r) {
    const only = (o, signed) => (!signed ? t('compare.unknown_side') : o.max > 0 ? tu('compare.only.some', { d: q(o.max), p: pct(o.share) }) : t('compare.only.none'));
    return [
      [t('compare.fact.max_ab'), q(r.dist.maxAB, 4) + ' ' + unit().mark],
      [t('compare.fact.max_ba'), q(r.dist.maxBA, 4) + ' ' + unit().mark],
      [t('compare.fact.mean'), q(r.dist.mean, 4) + ' ' + unit().mark],
      [t('compare.fact.rms'), q(r.dist.rms, 4) + ' ' + unit().mark],
      [t('compare.fact.over'), pct(r.dist.over) + ' %'],
      [t('compare.fact.only_mine'), only(r.dist.onlyA, r.dist.signedA)],
      [t('compare.fact.only_other'), only(r.dist.onlyB, r.dist.signedB)],
    ];
  }
  const facetLine = (r) => tu('compare.facets', { a: q(r.facetTolA, 4), b: q(r.facetTolB, 4) });
  const notesOf = (r) => [typeof r.moved === 'function' ? r.moved() : r.moved, facetLine(r), ...(Math.max(r.facetTolA, r.facetTolB) > r.tol ? [t('compare.note.coarse')] : []), ...(!r.a.closed || !r.b.closed ? [t('compare.note.open')] : []), ...r.notes].filter(Boolean);

  function csv(r) {
    const q = (v) => { const s = String(v), f = /^[=+\-@\t\r]/.test(s) && !/^-?(\d+([.,]\d+)?|\.\d+)([eE][+-]?\d+)?$/.test(s) ? "'" + s : s; return f !== s || /[",\r\n]/.test(s) ? '"' + f.replace(/"/g, '""') + '"' : s; };
    const out = [
      [t('compare.title'), ctx.part().name || ctx.fileBase(), r.file],
      [t('compare.csv.verdict'), verdict(r)],
      [t('compare.tol'), q(r.tol, 6) + ' ' + unit().mark],
      [],
      [t('compare.col.what'), t('compare.col.mine'), t('compare.col.other'), t('compare.col.diff')],
      ...rows(r),
      [],
      ...facts(r),
      [],
      ...notesOf(r).map((n) => [n]),
    ];
    return '﻿' + out.map((row) => row.map(q).join(',')).join('\r\n') + '\r\n';
  }

  // ---------------------------------------------------------------- the card
  function legend(r) {
    const css = (c) => 'rgb(' + c.map((x) => Math.round(x * 255)).join(',') + ')';
    const pal = palette(), top = Math.max(r.dist.maxAB, r.dist.maxBA);
    const key = (colour, text, k) => el('li', { 'data-compare-key': k }, el('span', { className: 'pc-cmp-chip', 'aria-hidden': 'true', style: 'background:' + colour }), el('span', {}, text));
    const ramp = (x, y) => `linear-gradient(90deg, ${css(x)}, ${css(y)})`;   // i18n-ignore: CSS
    return el('ul', { className: 'pc-cmp-legend', 'data-compare-legend': '' },
      key(css(pal.calm), tu('compare.legend.within', { tol: q(r.tol, 6) }), 'within'),
      top > r.tol ? key(ramp(pal.lo, pal.hi), tu(r.dist.signedA ? 'compare.legend.mine' : 'compare.legend.beyond', { tol: q(r.tol, 6), max: q(top) }), 'mine') : null,
      top > r.tol && r.dist.signedA ? key(ramp(pal.inLo, pal.inHi), tu('compare.legend.inside', { tol: q(r.tol, 6), max: q(top) }), 'inside') : null,
      top > r.tol ? key(css(pal.other), t('compare.legend.other'), 'other') : null);
  }

  function report(r) {
    const seg = el('div', { className: 'pc-cmp-show', role: 'group', 'aria-label': t('compare.show') }, ...SHOWS.map((k) => el('button', {
      type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm' + (st.show === k ? ' is-primary' : ''), 'aria-pressed': String(st.show === k), 'data-compare-show': k,
      onclick: () => { st.show = k; applyShow(); render(); },
    }, t('compare.show.' + k))));
    const table = el('table', { className: 'pc-cmp-table', 'data-compare-table': '' },
      el('thead', {}, el('tr', {}, ...['what', 'mine', 'other', 'diff'].map((k) => el('th', { scope: 'col' }, t('compare.col.' + k))))),
      el('tbody', {}, ...rows(r).map(([k, ...v]) => el('tr', {}, el('th', { scope: 'row' }, k), ...v.map((x) => el('td', {}, x))))));
    return [
      el('p', { className: 'pc-cmp-verdict ' + (r.same ? 'is-same' : 'is-differs'), 'data-compare-verdict': r.same ? 'same' : 'differs' }, verdict(r)),
      seg, legend(r),
      el('p', { className: 'pc-note', 'data-compare-spot': '', 'aria-live': 'polite' }, spotText() || t('compare.spot.hint')),
      el('dl', { className: 'pc-measure-dl pc-cmp-facts', 'data-compare-facts': '' }, ...facts(r).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])),
      el('div', { className: 'pc-cmp-scroll' }, table),
      el('ul', { className: 'pc-cmp-notes', 'data-compare-notes': '' }, ...notesOf(r).map((n) => el('li', {}, n))),
      el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-compare-csv': '', onclick: () => ctx.download(csv(r), ctx.fileBase() + '-compare.csv', 'text/csv') }, t('compare.csv'))),
    ];
  }

  function render() {
    if (!st.active) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-compare', role: 'region', 'aria-label': t('compare.title'), 'data-compare': '' }); ctx.stage.append(card); }
    card.dataset.busy = st.busy ? '1' : '0';
    const file = st.file;
    const chooseBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-compare-choose': '', disabled: st.busy, onclick: () => input.click() }, t(file ? 'compare.choose_other' : 'compare.choose'));
    const num = el('input', { type: 'number', className: 'pc-input', step: unit().mark === 'mm' ? '0.01' : 'any', min: '0.000000001', value: q(st.tol, 6), 'aria-label': tu('compare.tol_mm'), 'data-compare-tol': '' });
    num.addEventListener('change', () => { const v = Number(num.value) * unit().per; if (Number.isFinite(v) && v > 0) { st.tol = v; if (st.result) { drop(); st.note = t('compare.again'); render(); } } else num.value = q(st.tol, 6); });
    const align = el('input', { type: 'checkbox', checked: st.align, 'data-compare-align': '' });
    align.addEventListener('change', () => { st.align = align.checked; if (st.result) { drop(); st.note = t('compare.again'); render(); } });
    const pickRow = (key, label, options) => {
      const sel = el('select', { className: 'pc-select', 'aria-label': label, 'data-compare-pick': key }, ...options.map(([v, l]) => el('option', { value: v, selected: st[key] === v }, l)));
      sel.addEventListener('change', () => { st[key] = sel.value; if (st.result) { drop(); st.note = t('compare.again'); render(); } });
      return el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, label), sel);
    };
    card.replaceChildren(...[
      el('div', { className: 'pc-measure-head' }, el('strong', {}, t('compare.title')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-compare-close': '', title: t('compare.close.title'), onclick: stop }, t('compare.close'))),
      el('div', { className: 'pc-section-row' }, chooseBtn, el('span', { className: 'pc-cmp-name', 'data-compare-name': '' }, file ? file.name : t('compare.no_file'))),
      file?.kind === 'mesh' ? pickRow('units', t('app.mesh.units'), Object.keys(MI.UNITS).map((u) => [u, t('app.mesh.unit.' + u)])) : null,
      file?.kind === 'mesh' ? pickRow('up', t('app.import.up_in_file'), [['z', t('app.import.z_up')], ['y', t('app.import.y_up')]]) : null,
      el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, t('compare.tol')), num, el('span', { className: 'pc-muted', 'data-compare-unit': '' }, unit().mark)),
      el('label', { className: 'pc-section-check' }, align, el('span', {}, t('compare.align'))),
      el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc pc-btn-sm is-primary', 'data-compare-run': '', disabled: !file || st.busy, onclick: run }, t('compare.run'))),
      st.note ? el('p', { className: 'pc-note', 'data-compare-note': '', role: 'status' }, st.note) : null,
      ...(st.result ? report(st.result) : [el('p', { className: 'pc-note' }, t('compare.intro'))]),
    ].filter(Boolean));
  }

  function start() {
    const why = ctx.blocked();
    if (why) { ctx.status(why); return; }
    if (!input) {
      input = el('input', { type: 'file', accept: ACCEPT, hidden: true, 'data-compare-file': '' });
      input.addEventListener('change', () => { const file = input.files[0]; input.value = ''; if (file) choose(file); });
      ctx.stage.append(input);
    }
    st.active = true; st.note = ''; st.busy = false;
    render(); ctx.changed();
  }
  function stop() {
    if (!st.active) return;
    seq++;
    drop();
    st.active = false; st.file = null; st.note = ''; st.busy = false;
    render(); ctx.changed();
  }
  /** The part was rebuilt: a result for the earlier shape would be wrong. */
  function refresh() {
    if (!st.active || !st.result || ctx.regen() === st.result.regen) return;
    drop(); st.note = t('compare.again'); render();
  }
  function keydown(e) {
    if (!st.active || e.key !== 'Escape') return false;
    stop(); return true;
  }
  return { start, stop, toggle: () => (st.active ? stop() : start()), pick, keydown, refresh, relabel: () => { if (st.active) render(); }, get active() { return st.active; }, state: st };
}
