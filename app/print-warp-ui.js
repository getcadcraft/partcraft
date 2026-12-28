/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-warp-ui.js: the Warp estimate line of Check for 3D printing and its window (MW.1641). The calculation is print-warp.js,
 * run in a worker (thermal-worker.js op printWarp).
 *
 *   warpSection({ el, ask, key, mesh, closed, material, keepOwn, laid, loc }) → { box, end() }
 *     key        the part's name: results are kept per part while the app is open (for Compare and the print report)
 *     mesh()     → { positions, indices } of the part as it prints (Z up, mm)
 *     material() → the part's kept print material { name, kind, warp? } | null
 *     keepOwn(figures)  keep a person's own figures with that material
 */
import * as W from './print-warp.js';
import { warpWords as ww } from './print-warp-words.js';
import { computeWorker } from './compute-worker.js';
import { exposedQuads, nodeXYZ } from './voxel.js';

const LS = 'partcraft.printWarp';
const readOwn = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } };
const writeOwn = (k, v) => { try { const all = readOwn(); all[k] = v; localStorage.setItem(LS, JSON.stringify(all)); } catch { /* this visit keeps it */ } };
/** per part: { now: run, before: run | null }; a run = { r, sig, settings, laid } */
const runs = new Map();
let worker = null;

/** Run the estimate in the worker → the result. */
export function runWarp(mesh, opts, onProgress, holder = null) {
  const w = holder || (worker ||= computeWorker(['thermal-worker.js'], { name: 'PartCraft warp estimate' }));   // i18n-ignore: worker name for the developer console, not shown
  return w.call('printWarp', { mesh: { positions: Float64Array.from(mesh.positions), indices: Uint32Array.from(mesh.indices) }, opts }, { onProgress });
}
/** A worker error → { code, data } (print-warp.js WarpError) or null. */
export function warpError(e) {
  const m = /^warp:(\w+) (\{.*\})$/.exec(e?.message || '');
  if (!m) return null;
  let data = {};
  try { data = JSON.parse(m[2]); } catch { /* no details */ }
  return { code: m[1], data };
}

const OWN_KEYS = ['nylon', 'TPU', 'other'];
const fmt = (loc, v, p = 2) => (Number.isFinite(v) ? v.toLocaleString(loc(), { maximumFractionDigits: p }) : '—');

export function warpSection(o) {
  const { el, ask, key, mesh, closed, material, laid, loc } = o;
  const num = (v, p) => fmt(loc, v, p);
  const kept = () => material?.() || null;
  const kindKey = (k) => (W.MATERIALS[k] ? k : null);
  const baseFigures = (mk) => {
    if (mk === 'part') { const m = kept(); return { ...(W.MATERIALS[kindKey(m?.kind)] || {}), ...(readOwn()[m?.name] || {}), ...(m?.warp || {}) }; }
    return { ...(W.MATERIALS[mk] || {}), ...(readOwn()[mk] || {}) };
  };
  const nameOf = (mk) => (mk === 'part' ? kept()?.name || '' : OWN_KEYS.includes(mk) ? ww('mw1641.material.' + mk).replace(/ \(.*$/, '') : mk);
  const hist = runs.get(key) || { now: null, before: null };
  runs.set(key, hist);
  // what the next run uses; the window edits it
  const settings = { material: kept() ? 'part' : 'PLA', figures: null, bedT: null, roomT: W.ROOM_T, steps: W.DEFAULT_STEPS, cell: null };
  if (hist.now) { const s = hist.now.settings; Object.assign(settings, { steps: s.steps, cell: s.cell, roomT: s.roomT }); if (!kept()) settings.material = s.material === 'part' ? 'PLA' : s.material; }
  let sig = null;
  const sigNow = () => (sig ||= W.warpSignature(mesh()));
  const isStale = () => !!hist.now && (hist.now.sig !== sigNow() || hist.now.laid !== laid);

  const box = el('div', { className: 'pc-print-warp', dataset: { printWarp: '' } });
  const status = el('p', { role: 'status', hidden: true, dataset: { warpBusy: '' } });
  const out = el('div', {});
  const work = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { warpWork: '' } }, ww('mw1641.work'));
  const cancel = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', hidden: true, dataset: { warpCancel: '' } }, ww('mw1641.cancel'));
  box.append(el('h3', { className: 'pc-h' }, ww('mw1641.h')), el('p', {}, work, ' ', cancel), status, out);
  let running = false, stopped = false;

  const showLine = () => {
    const run = hist.now;
    if (!run) { out.replaceChildren(); return; }
    const r = run.r, show = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { warpShow: '' } }, ww('mw1641.show'));
    show.addEventListener('click', () => openWindow());
    out.replaceChildren(...[
      el('p', { dataset: { warpBend: String(r.bend), warpLoose: r.bed.loose ? '1' : '0' } }, ww('mw1641.line', { material: run.name, bend: num(r.bend), share: num(r.bendShare * 100), longest: num(r.longest, 1) })),
      el('p', {}, ww(r.bed.loose ? 'mw1641.loose' : 'mw1641.holds', { pull: num(r.bed.cornerPull, 1), limit: num(r.bed.limit, 1) })),
      isStale() ? el('p', { className: 'pc-muted', dataset: { warpStale: '' } }, ww('mw1641.stale')) : null,
      el('p', {}, show),
    ].filter(Boolean));
  };

  async function go(after) {
    if (running) return;
    if (!closed) { out.replaceChildren(el('p', { className: 'pc-muted' }, ww('mw1641.open'))); return; }
    const figures = W.figuresOf(baseFigures(settings.material), settings.figures);
    const say = (msg, extra) => { out.replaceChildren(...[el('p', { dataset: { warpError: '' } }, msg), extra].filter(Boolean)); after?.(msg); };
    if (!figures) { say(ww('mw1641.err.no_material')); return; }
    const s = { ...settings, figures };
    const bedT = Number.isFinite(settings.bedT) ? settings.bedT : figures.bed;
    const opts = { material: figures, steps: s.steps, roomT: s.roomT, bedT, ...(s.cell > 0 ? { cell: s.cell } : {}) };
    running = true; stopped = false; work.disabled = true; cancel.hidden = false; status.hidden = false;
    status.textContent = ww('mw1641.busy', { pct: 0 });
    after?.(status.textContent);
    try {
      const r = await runWarp(mesh(), opts, (p) => { status.textContent = ww('mw1641.busy', { pct: Math.round(p * 100) }); after?.(status.textContent); });
      r.material = nameOf(s.material);
      const run = { r, sig: sigNow(), laid, name: nameOf(s.material), settings: s, id: JSON.stringify([s.material, figures, bedT, s.roomT, s.steps, s.cell, sigNow(), laid]) };
      if (hist.now && hist.now.id !== run.id) hist.before = hist.now;
      hist.now = run;
      W.rememberWarp(key, W.warpSummary(r), run.sig);
      showLine();
      after?.(null);
    } catch (e) {
      const we = warpError(e);
      if (we?.code === 'too_large') {
        const use = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { warpUseCell: String(we.data.cell) } }, ww('mw1641.use_cell', { cell: num(we.data.cell) }));
        use.addEventListener('click', () => { settings.cell = we.data.cell; go(); });
        say(ww('mw1641.too_large', { n: num(we.data.n, 0), max: num(we.data.max, 0) }), el('p', {}, use));
      } else say(we ? ww('mw1641.err.' + we.code, { cell: num(we.data.cell) }) : stopped ? ww('mw1641.stopped') : String(e.message || e));
    } finally { running = false; work.disabled = false; cancel.hidden = true; status.hidden = true; }
  }
  work.addEventListener('click', () => go());
  cancel.addEventListener('click', () => { stopped = true; worker?.terminate(); });

  async function openWindow() {
    const body = el('div', { className: 'pc-warp', dataset: { warpWindow: '' } });
    const close = () => body.closest('dialog');
    body.append(buildWindow({ el, hist, settings, baseFigures, kept, loc, num, keepOwn: o.keepOwn, go, isStale }));
    const p = ask({ title: ww('mw1641.title'), body, wide: true, buttons: [['cancel', ww('mw1641.close'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    close()?.classList.add('pc-warp-dialog');
    await p;
    showLine();
  }
  showLine();
  return { box, end() { if (running) worker?.terminate(); } };
}

/* ------------------------------------------------------------------------------------------- drawing */

/** 0 … 1 → blue, cyan, green, yellow, red. */
const ramp = (x) => `hsl(${Math.round(240 * (1 - Math.max(0, Math.min(1, x))))} 80% 48%)`;

/** The faces of the cubes built by band `k`, with the values and movement of that step → what the painter needs. */
function surfaceOf(r, k) {
  const g = r.grid, has = (e) => r.bandOf[e] >= 0 && r.bandOf[e] <= k;
  return exposedQuads(g, has).quads;
}

function drawPart(canvas, r, k, { view, color, factor, yaw, pitch, max, quads }) {
  const g = r.grid, st = r.steps[k], f = view === 'on' ? st.on : st.off, ctx = canvas.getContext('2d');
  const W0 = canvas.width, H0 = canvas.height;
  ctx.clearRect(0, 0, W0, H0);
  // off the bed the part rests on its lowest point
  let low = Infinity;
  for (let q = 0; q < quads.length; q++) { const n = quads[q]; if (n < (g.nx + 1) * (g.ny + 1)) low = Math.min(low, f.u[3 * n + 2]); }
  if (!Number.isFinite(low) || view === 'on') low = 0;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const mid = [g.origin[0] + (g.nx * g.h) / 2, g.origin[1] + (g.ny * g.h) / 2, g.origin[2] + (g.nz * g.h) / 2];
  const proj = (x, y, z) => { const a = x - mid[0], b = y - mid[1], c = z - mid[2], u = a * cy - b * sy, d = a * sy + b * cy; return [u, c * cp + d * sp, d * cp - c * sp]; };
  const size = Math.hypot(g.nx, g.ny, g.nz) * g.h, scale = Math.min(W0, H0 * 1.8) / (size * 1.08);
  const X = (p) => W0 / 2 + p[0] * scale, Y = (p) => H0 / 2 - p[1] * scale;
  // the bed the part stands on
  const bx0 = g.origin[0], bx1 = g.origin[0] + g.nx * g.h, by0 = g.origin[1], by1 = g.origin[1] + g.ny * g.h, z0 = g.origin[2];
  ctx.strokeStyle = '#888'; ctx.lineWidth = 1.5; ctx.beginPath();
  [[bx0, by0], [bx1, by0], [bx1, by1], [bx0, by1], [bx0, by0]].forEach(([x, y], i) => { const p = proj(x, y, z0); if (i) ctx.lineTo(X(p), Y(p)); else ctx.moveTo(X(p), Y(p)); });
  ctx.stroke();
  const cache = new Map();
  const node = (n) => {
    let v = cache.get(n);
    if (!v) {
      const p = nodeXYZ(g, n);
      const q = proj(p[0] + factor * f.u[3 * n], p[1] + factor * f.u[3 * n + 1], p[2] + factor * (f.u[3 * n + 2] - low));
      v = [X(q), Y(q), q[2], color === 'stress' ? f.stress[n] : view === 'on' ? Math.hypot(f.u[3 * n], f.u[3 * n + 1], f.u[3 * n + 2]) : f.u[3 * n + 2] - low];
      cache.set(n, v);
    }
    return v;
  };
  const faces = [];
  for (let q = 0; q < quads.length; q += 4) {
    const a = node(quads[q]), b = node(quads[q + 1]), c = node(quads[q + 2]), d = node(quads[q + 3]);
    faces.push([(a[2] + b[2] + c[2] + d[2]) / 4, a, b, c, d]);
  }
  faces.sort((p, q) => q[0] - p[0]);
  for (const [, a, b, c, d] of faces) {
    const col = ramp(((a[3] + b[3] + c[3] + d[3]) / 4) / (max || 1));
    ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

/** The largest value the colors of step k run to. */
function topValue(r, view, color) {
  if (color === 'stress') return view === 'on' ? r.maxStressOn : r.maxStressOff;
  return view === 'on' ? Math.max(1e-6, ...r.steps.map((s) => maxLen(s.on.u))) : Math.max(1e-6, r.bend);
}
const maxLen = (u) => { let m = 0; for (let i = 0; i < u.length; i += 3) m = Math.max(m, Math.hypot(u[i], u[i + 1], u[i + 2])); return m; };

function drawBed(canvas, r) {
  const g = r.grid, ctx = canvas.getContext('2d'), bx = g.nx * g.h, by = g.ny * g.h, scale = Math.min((canvas.width - 8) / bx, (canvas.height - 8) / by);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const top = Math.max(1e-6, r.bed.cornerPull, r.bed.maxPull / 2), x0 = (canvas.width - bx * scale) / 2, y0 = (canvas.height - by * scale) / 2;
  r.bed.nodes.forEach((n, m) => {
    const p = nodeXYZ(g, n), v = r.bed.pull[m], a = Math.min(1, Math.abs(v) / top);
    // seen from below: left and right change places
    const x = x0 + (bx - (p[0] - g.origin[0])) * scale, y = y0 + (by - (p[1] - g.origin[1])) * scale, s = g.h * scale;
    ctx.fillStyle = v >= 0 ? `rgb(${255} ${Math.round(235 - 200 * a)} ${Math.round(235 - 200 * a)})` : `rgb(${Math.round(235 - 200 * a)} ${Math.round(235 - 200 * a)} ${255})`;
    const l = Math.max(x0, x - s / 2), t = Math.max(y0, y - s / 2);
    ctx.fillRect(l, t, Math.min(x0 + bx * scale, x + s / 2) - l, Math.min(y0 + by * scale, y + s / 2) - t);
  });
}

function buildWindow({ el, hist, settings, baseFigures, kept, loc, num, keepOwn, go, isStale }) {
  const root = el('div', {});
  const state = { view: 'off', color: 'bend', yaw: -0.5, pitch: 0.35, k: null, factor: null, compare: false };
  const say = el('p', { role: 'status', dataset: { warpSaid: '' } });
  const results = el('div', {});
  let detailsOpen = false;

  const render = () => {
    const run = hist.now, r = run.r, last = r.steps.length - 1;
    if (state.k == null || state.k > last) state.k = last;
    const autoFactor = () => Math.max(1, Math.round((r.longest * 0.1) / Math.max(1e-6, r.bend)));
    const sel = (id, label, options, value, set) => {
      const s = el('select', { className: 'field-cc', dataset: { warp: id } }, ...options.map(([v, t]) => el('option', { value: v }, t)));
      s.value = value; s.addEventListener('change', () => { set(s.value); paint(); });
      return el('label', {}, label + ' ', s);
    };
    const factor = el('input', { type: 'number', className: 'field-cc', min: '1', max: '1000', step: '1', value: String(state.factor ?? autoFactor()), dataset: { warp: 'factor' } });
    factor.addEventListener('change', () => { const v = Number(factor.value); if (v >= 1 && v <= 1000) state.factor = v; else factor.value = String(state.factor ?? autoFactor()); paint(); });
    const slider = el('input', { type: 'range', min: '1', max: String(r.steps.length), step: '1', value: String(state.k + 1), dataset: { warp: 'slider' }, 'aria-label': ww('mw1641.step') });
    const sliderSaid = el('span', { dataset: { warp: 'stepsaid' } });
    slider.addEventListener('input', () => { state.k = Number(slider.value) - 1; quads = null; paint(); });
    const canvas = el('canvas', { width: 720, height: 340, className: 'pc-warp-part', role: 'img', 'aria-label': ww('mw1641.part.alt'), dataset: { warp: 'part' } });
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointerup', () => { drag = null; });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      state.yaw += (e.clientX - drag[0]) * 0.01; state.pitch = Math.max(-1.55, Math.min(1.55, state.pitch + (e.clientY - drag[1]) * 0.01)); drag = [e.clientX, e.clientY]; paint();
    });
    const legend = el('p', { className: 'pc-muted', dataset: { warp: 'legend' } });
    const bed = el('canvas', { width: 720, height: 200, className: 'pc-warp-bed', role: 'img', 'aria-label': ww('mw1641.bed.alt'), dataset: { warp: 'bed' } });
    let quads = null;
    const paint = () => {
      const k = state.k, st = r.steps[k], max = topValue(r, state.view, state.color);
      quads ||= surfaceOf(r, st.band);
      drawPart(canvas, r, k, { ...state, factor: state.factor ?? autoFactor(), max, quads });
      sliderSaid.textContent = ww('mw1641.step.say', { k: k + 1, n: r.steps.length, z: num(st.z, 1), bend: num(st.bend) });
      sliderSaid.dataset.bend = String(st.bend);
      legend.textContent = ww('mw1641.legend.' + (state.color === 'stress' ? 'stress' : 'bend'), { max: num(max, state.color === 'stress' ? 1 : 2) });
    };
    const xy = (p) => ({ x: num(p?.[0], 1), y: num(p?.[1], 1) });
    const figures = el('ul', { dataset: { warp: 'figures' } }, ...[
      ww('mw1641.fig.bend', { bend: num(r.bend), share: num(r.bendShare * 100), longest: num(r.longest, 1), ...xy(r.bendAt) }),
      ww(r.bed.loose ? 'mw1641.loose' : 'mw1641.holds', { pull: num(r.bed.cornerPull, 1), limit: num(r.bed.limit, 1) }),
      ww('mw1641.fig.pull', { max: num(r.bed.maxPull, 1), ...xy(r.bed.at), share: num(r.bed.tensionShare * 100, 0) }),
      ww('mw1641.fig.stress', { on: num(r.maxStressOn, 1), off: num(r.maxStressOff, 1) }),
      ww('mw1641.fig.used', { cell: num(r.cell), cubes: num(r.cubes, 0), bands: r.bands, layers: r.layersPerBand, layer: num(r.layer), bed: num(r.bedT, 0), room: num(r.roomT, 0) }),
      r.floating ? ww('mw1641.fig.floating', { n: num(r.floating, 0) }) : null,
    ].filter(Boolean).map((x) => el('li', {}, x)));

    // Compare: the run before beside this one
    const compare = el('div', { dataset: { warp: 'compare' } });
    if (hist.before && state.compare) {
      const col = (run2, head) => {
        const c = el('canvas', { width: 360, height: 220, className: 'pc-warp-part', role: 'img', 'aria-label': ww('mw1641.part.alt') });
        const r2 = run2.r, k = r2.steps.length - 1;
        // both drawn with the same enlargement, so the two bends can be told apart by eye
        drawPart(c, r2, k, { view: 'off', color: 'bend', yaw: state.yaw, pitch: state.pitch, factor: state.factor ?? Math.max(1, Math.round((r.longest * 0.1) / Math.max(1e-6, hist.now.r.bend, hist.before.r.bend))), max: Math.max(hist.now.r.bend, hist.before.r.bend), quads: surfaceOf(r2, r2.steps[k].band) });
        return el('div', { dataset: { warpCol: '', bend: String(r2.bend) } }, el('h3', { className: 'pc-h' }, head), c,
          el('p', {}, ww('mw1641.compare.label', { material: run2.name, lay: ww('mw1641.compare.lay.' + (run2.laid ? 'turned' : 'drawn')), bend: num(r2.bend), loose: ww(r2.bed.loose ? 'mw1641.compare.loose' : 'mw1641.compare.holds') })));
      };
      compare.append(el('h3', { className: 'pc-h' }, ww('mw1641.compare.h')), el('div', { className: 'pc-warp-two' }, col(hist.before, ww('mw1641.compare.before')), col(hist.now, ww('mw1641.compare.now'))));
    }
    const cmp = hist.before ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', 'aria-pressed': String(state.compare), dataset: { warp: 'comparebtn' } }, ww('mw1641.compare')) : null;
    cmp?.addEventListener('click', () => { state.compare = !state.compare; render(); });

    results.replaceChildren(...[
      isStale() ? el('p', { className: 'pc-muted' }, ww('mw1641.stale')) : null,
      el('p', { className: 'pc-warp-row' },
        sel('view', ww('mw1641.view'), [['off', ww('mw1641.view.off')], ['on', ww('mw1641.view.on')]], state.view, (v) => { state.view = v; }),
        sel('color', ww('mw1641.color'), [['bend', ww('mw1641.color.bend')], ['stress', ww('mw1641.color.stress')]], state.color, (v) => { state.color = v; }),
        el('label', {}, ww('mw1641.factor') + ' ', factor)),
      canvas, legend,
      el('p', { className: 'pc-warp-row' }, el('label', {}, ww('mw1641.step') + ' ', slider), ' ', sliderSaid),
      el('p', {}, ww('mw1641.bed.h')), bed,
      el('p', { className: 'pc-muted' }, ww('mw1641.legend.pull', { max: num(Math.max(r.bed.cornerPull, r.bed.maxPull / 2), 1) })),
      figures,
      cmp ? el('p', {}, cmp) : null, compare,
    ].filter(Boolean));
    paint();
    drawBed(bed, r);
  };

  const settingsBox = () => {
    const d = el('details', { dataset: { warp: 'settings' } }, el('summary', {}, ww('mw1641.settings')));
    d.open = detailsOpen;
    d.addEventListener('toggle', () => { detailsOpen = d.open; });
    const options = [...(kept() ? [['part', ww('mw1641.material.part', { name: kept().name })]] : []), ...Object.keys(W.MATERIALS).map((k) => [k, k]), ...OWN_KEYS.map((k) => [k, ww('mw1641.material.' + k)])];
    const mat = el('select', { className: 'field-cc', dataset: { warp: 'material' } }, ...options.map(([v, t]) => el('option', { value: v }, t)));
    mat.value = settings.material;
    const fields = el('div', { className: 'pc-warp-row' });
    const input = (id, label, value, set) => {
      const i = el('input', { type: 'number', className: 'field-cc', step: 'any', value: value == null ? '' : String(value), dataset: { warp: id } });
      i.addEventListener('change', () => set(i.value.trim() === '' ? null : Number(i.value)));
      return el('label', {}, label + ' ', i);
    };
    const own = (k, scale = 1) => (v) => {
      const f = { ...baseFigures(settings.material), ...(settings.figures || {}) };
      if (v == null) delete f[k]; else f[k] = +(v / scale).toPrecision(12);
      settings.figures = f;
      if (settings.material === 'part') keepOwn?.(f); else writeOwn(settings.material, f);
    };
    const fill = () => {
      const f = { ...baseFigures(settings.material), ...(settings.figures || {}) };
      fields.replaceChildren(
        input('E', ww('mw1641.f.E'), f.E, own('E')), input('nu', ww('mw1641.f.nu'), f.nu, own('nu')),
        input('alpha', ww('mw1641.f.alpha'), f.alpha == null ? null : +(f.alpha * 1e6).toPrecision(6), own('alpha', 1e6)),
        input('tset', ww('mw1641.f.tset'), f.tset, own('tset')),
        input('bed', ww('mw1641.f.bed'), settings.bedT ?? f.bed, (v) => { settings.bedT = v; }),
        input('room', ww('mw1641.f.room'), settings.roomT, (v) => { settings.roomT = v ?? W.ROOM_T; }),
        input('steps', ww('mw1641.f.steps'), settings.steps, (v) => { settings.steps = Math.max(1, Math.min(W.MAX_STEPS, Math.round(v || W.DEFAULT_STEPS))); }),
        input('cell', ww('mw1641.f.cell'), settings.cell, (v) => { settings.cell = v > 0 ? v : null; }));
    };
    mat.addEventListener('change', () => { settings.material = mat.value; settings.figures = null; settings.bedT = null; fill(); });
    fill();
    const again = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { warp: 'again' } }, ww('mw1641.work'));
    again.addEventListener('click', async () => {
      again.disabled = true;
      // go() tells progress and refusals here; null = a new result is in hist.now
      await go((msg) => { say.textContent = msg || ''; if (msg === null) { state.k = null; state.factor = null; } });
      again.disabled = false;
      render();
    });
    d.append(el('p', {}, el('label', {}, ww('mw1641.material') + ' ', mat)), fields, el('p', { className: 'pc-muted' }, ww('mw1641.kept')), el('p', {}, again), say);
    return d;
  };

  root.append(el('p', { className: 'pc-warp-note', dataset: { warp: 'note' } }, ww('mw1641.estimate')), results, settingsBox());
  render();
  return root;
}
