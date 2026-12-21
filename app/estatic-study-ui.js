/* SPDX-License-Identifier: Apache-2.0 */
/**
 * estatic-study-ui.js — Sketch › Electrostatic study… (0.14 MW.429): the dialog over estatic-study.js and phys-worker.js estaticSolve.
 * Draw closed profiles (a bushing, a connector, an electrode), say which are metal at which voltage (or floating) and which are insulators (a ready list
 * or a typed permittivity, an optional breakdown strength), or load a ready case beside its formula. Run: the solve is in a compute worker; the voltage or the
 * field is drawn as colors with equipotential lines and field arrows (thinned by a spacing, hidden under a magnitude), the largest field is marked, the
 * capacitance matrix, the energy and the force on each conductor are listed. Planar is per metre of depth (times the depth typed); axisymmetric is the
 * section of a turned part. The study is saved with the part (part.studies.estatic): its inputs and the last result's numbers.
 *
 *   openEstaticDialog(ctx) → Promise<summary | null>
 *     ctx = { ask, el, status, part(), computeWorker(modules, opts), refreshProblems(), download(bytes, name, mime), setStudy(value, label) }
 *   estaticProblemsNow() → the shared Problems for the last run
 * Test hook: window.partcraftEstatic = { state, run, loadCase }.
 */
import { sketchesOf, loopsOfSketches, defaultSpecs, buildJob, buildPhased, hasPhases, phaseBad, frameAt, cycleEnvelope, cycleSummary, arrowSites, arrowsAt, summarize, estaticProblems, resultCsv, fieldColour, isolines, arrows, buildCase, measured, readEstatic, MATERIALS, OUTERS, CASE_IDS, CASE_PARAMS } from './estatic-study.js';
import { t } from './i18n.js';
import { gifBytes } from './gif-write.js';

const M = { st: null, loops: null, keys: null, result: null, sum: null, meta: null, saved: null, busy: false, worker: null, ph: null, angle: 0, raf: 0, playing: false, paints: 0, lastGif: null };
function stopPlay() { if (M.raf) cancelAnimationFrame(M.raf); M.raf = 0; M.playing = false; }
export const estaticProblemsNow = () => (M.sum ? estaticProblems(M.sum) : []);
const MMM = 1e-3;
const fmt = (v, p = 4) => String(+Number(v).toPrecision(p));
const eng = (v, unit) => { const a = Math.abs(v), k = [[1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p'], [1e-15, 'f']]; if (a >= 1 || a === 0) return fmt(v, 5) + ' ' + unit; for (const [f, p] of k) if (a >= f) return fmt(v / f, 5) + ' ' + p + unit; return fmt(v / 1e-18, 5) + ' a' + unit; };

/** The picture: colors (voltage or field) per triangle, equipotential lines, arrows, the outlines, the largest field marked. */
function paint(cv, res, loops, meta, sum, show, flagged, extra = null) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, [x0, y0, x1, y1] = meta.box, k = Math.min(W / (x1 - x0), H / (y1 - y0)) * 0.98;
  const ox = (W - (x1 - x0) * k) / 2, oy = (H - (y1 - y0) * k) / 2;
  const X = (x) => ox + (x - x0) * k, Y = (y) => H - (oy + (y - y0) * k);
  g.clearRect(0, 0, W, H);
  const { nodes, tris } = res.mesh, V = res.V, lo = sum.vmin, hi = sum.vmax, Em = res.E.mag, top = sum.elementPeak > 0 ? sum.elementPeak : 1;
  for (let e = 0; e < tris.length / 3; e++) {
    const a = tris[3 * e], b = tris[3 * e + 1], c = tris[3 * e + 2];
    const f = show.color === 'field' ? Em[e] / top : show.color === 'volts' ? (hi > lo ? ((V[a] + V[b] + V[c]) / 3 - lo) / (hi - lo) : 0) : -1;
    g.fillStyle = f < 0 ? '#f4f4f4' : fieldColour(f);
    g.beginPath(); g.moveTo(X(nodes[2 * a]), Y(nodes[2 * a + 1])); g.lineTo(X(nodes[2 * b]), Y(nodes[2 * b + 1])); g.lineTo(X(nodes[2 * c]), Y(nodes[2 * c + 1])); g.closePath(); g.fill();
    g.strokeStyle = g.fillStyle; g.lineWidth = 0.5; g.stroke();
  }
  if (show.lines) {
    g.strokeStyle = '#111'; g.lineWidth = 1; g.beginPath();
    for (const s of isolines(res, show.levels, extra ? extra.range : null)) { g.moveTo(X(s.a[0]), Y(s.a[1])); g.lineTo(X(s.b[0]), Y(s.b[1])); }
    g.stroke();
  }
  if (show.arrows) {
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 1.4;
    for (const a of extra ? extra.arrows : arrows(res, show.spacing, show.minE)) {
      const len = extra ? 4 + 12 * Math.min(1, a.e / extra.arrowTop) : 12;   // through a cycle the places stay and the length follows the field now
      const px = X(a.x * MMM), py = Y(a.y * MMM), dx = a.ex * len, dy = -a.ey * len;
      g.beginPath(); g.moveTo(px - dx / 2, py - dy / 2); g.lineTo(px + dx / 2, py + dy / 2); g.stroke();
      const tx = px + dx / 2, ty = py + dy / 2, ux = dx / len, uy = dy / len;   // the head: two short strokes back from the tip
      g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx - 5 * ux + 3 * uy, ty - 5 * uy - 3 * ux); g.lineTo(tx - 5 * ux - 3 * uy, ty - 5 * uy + 3 * ux); g.closePath(); g.fill();
    }
  }
  if (flagged && flagged.size) {   // elements past a breakdown strength: outlined in red
    g.strokeStyle = '#e11'; g.lineWidth = 1.5;
    for (const e of flagged) { const a = tris[3 * e], b = tris[3 * e + 1], c = tris[3 * e + 2]; g.beginPath(); g.moveTo(X(nodes[2 * a]), Y(nodes[2 * a + 1])); g.lineTo(X(nodes[2 * b]), Y(nodes[2 * b + 1])); g.lineTo(X(nodes[2 * c]), Y(nodes[2 * c + 1])); g.closePath(); g.stroke(); }
  }
  g.lineWidth = 1.2; g.strokeStyle = '#111'; g.fillStyle = '#111'; g.font = '12px system-ui, sans-serif';
  loops.forEach((l, i) => {
    g.beginPath(); l.forEach(([x, y], j) => { const px = X(x * MMM), py = Y(y * MMM); if (j) g.lineTo(px, py); else g.moveTo(px, py); }); g.closePath(); g.stroke();
    let cx = 0, cy = 0; for (const [x, y] of l) { cx += x; cy += y; } cx /= l.length; cy /= l.length;
    g.fillStyle = '#fff'; g.fillRect(X(cx * MMM) - 7, Y(cy * MMM) - 8, 14, 14); g.fillStyle = '#111'; g.fillText(String(i + 1), X(cx * MMM) - 3.5 * String(i + 1).length, Y(cy * MMM) + 4);
  });
  const px = X(sum.peak.at[0] * MMM), py = Y(sum.peak.at[1] * MMM);   // the largest field
  g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.arc(px, py, 8, 0, 2 * Math.PI); g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(px, py, 8, 0, 2 * Math.PI); g.stroke();
  if (extra && extra.label) { g.font = 'bold 16px system-ui, sans-serif'; g.fillStyle = '#fff'; g.fillRect(6, 6, g.measureText(extra.label).width + 12, 24); g.fillStyle = '#000'; g.fillText(extra.label, 12, 24); }   // the angle, in a corner of a saved frame
}

/** The elements past a breakdown strength, by region (a Set of element numbers). */
function flaggedElements(res, meta) {
  const set = new Set(), lim = new Map(meta.regions.filter((r) => r.role === 'insulator' && r.bd > 0).map((r) => [r.id, r.bd * 1e6]));
  if (!lim.size) return set;
  for (let e = 0; e < res.mesh.region.length; e++) { const l = lim.get(res.mesh.region[e]); if (l !== undefined && res.E.mag[e] > l) set.add(e); }
  return set;
}

export async function openEstaticDialog(ctx) {
  const { el } = ctx;
  const part = ctx.part(), sketches = sketchesOf(part);
  const saved = part && part.studies && part.studies.estatic ? readEstatic(part.studies.estatic) : null;
  const st = M.st = saved ? { ...saved, specs: { ...saved.specs } } : readEstatic({ v: 1 });
  M.saved = saved && saved.result ? saved.result : null; M.sum = null; M.result = null;
  if (!st.sketches.length) st.sketches = sketches.map((s) => s.id);
  let current = null;   // { loops, keys, names }
  const num = (v, d) => (Number.isFinite(Number(v)) && String(v).trim() !== '' ? Number(v) : d);
  const keepStudy = (result) => {
    const data = { ...st, sketches: st.sketches.filter((id) => sketches.some((s) => s.id === id)), result: result === undefined ? (M.saved || null) : result };
    try {
      const next = readEstatic(data);
      if (JSON.stringify(next) !== JSON.stringify(part.studies && part.studies.estatic)) ctx.setStudy(next, t('study.es.undo'));
    } catch (e) { ctx.status(e.message, true); }
  };

  const input = (cls, props) => el('input', { className: cls, inputMode: 'decimal', ...props });
  const numField = (key, d, props = {}) => { const i = input('pc-input', { type: 'number', value: String(st[key] ?? d), step: 'any', dataset: { esOpt: key }, ...props }); i.addEventListener('change', () => { st[key] = num(i.value, d); }); return i; };
  const depth = numField('depth', 100, { min: '0.001' }), pad = numField('pad', 1, { min: '0' }), ambient = numField('ambient', 1, { min: '0.001' });
  const select = (key, opts, labelOf, val) => { const s = el('select', { className: 'pc-select', dataset: { esOpt: key } }, ...opts.map((o) => el('option', { value: String(o), selected: String(o) === String(val ?? st[key]) }, labelOf(o)))); s.addEventListener('change', () => { st[key] = typeof opts[0] === 'number' ? Number(s.value) : s.value; }); return s; };
  const fine = select('fine', [0.5, 1, 2], (v) => t(v === 0.5 ? 'study.mag.ui.q.fast' : v === 1 ? 'study.mag.ui.q.normal' : 'study.mag.ui.q.fine'));
  const outer = select('outer', OUTERS, (o) => t('study.es.ui.outer.' + o));
  const axi = el('input', { type: 'checkbox', checked: !!st.axisym, dataset: { esAxisym: '1' } }); axi.addEventListener('change', () => { st.axisym = axi.checked; });
  const picks = el('div', { className: 'pc-mag-sketches', dataset: { esSketches: '1' } }, ...sketches.map((s) => {
    const cb = el('input', { type: 'checkbox', checked: st.sketches.includes(s.id), dataset: { esSketch: s.id } });
    cb.addEventListener('change', () => { st.sketches = cb.checked ? [...new Set([...st.sketches, s.id])] : st.sketches.filter((x) => x !== s.id); st.kase = null; rebuild(); });
    return el('label', { className: 'pc-check' }, cb, ' ', s.name);
  }));
  const table = el('div', { className: 'pc-mag-regions', dataset: { esRegions: '1' } });
  const out = el('div', { className: 'pc-mag-out', dataset: { esOut: '1' }, 'aria-live': 'polite' }, el('p', { className: 'pc-note' }, t('study.es.ui.choose')));
  const specOf = (i) => (st.specs[current.keys[i]] ||= defaultSpecs(1)[0]);

  // ---- ready cases
  const caseSel = el('select', { className: 'pc-select', dataset: { esCase: '1' } }, el('option', { value: '' }, t('study.es.ui.case.none')), ...CASE_IDS.map((id) => el('option', { value: id, selected: st.kase && st.kase.id === id }, t('study.es.case.' + id))));
  const caseParams = el('span', { className: 'pc-mag-params', dataset: { esCaseParams: '1' } });
  const pvals = () => (st.kase ? st.kase.params : {});
  function fillParams() {
    const id = caseSel.value;
    caseParams.replaceChildren(...(CASE_PARAMS[id] || []).map(([k, d, u]) => { const i = input('pc-input pc-mag-num', { type: 'number', value: String((pvals()[k]) ?? d), step: 'any', dataset: { esParam: k } }); return el('label', { className: 'pc-field-inline' }, el('span', {}, t('study.es.param.' + k)), i, u ? ' ' + u : ''); }));
  }
  function loadCase() {
    const id = caseSel.value;
    if (!id) { st.kase = null; rebuild(); return; }
    const params = {}; for (const i of caseParams.querySelectorAll('[data-es-param]')) params[i.dataset.esParam] = num(i.value, undefined);
    const c = buildCase(id, params);
    st.kase = { id, params: c.params };
    const o = c.opts; st.outer = o.outer; st.pad = o.pad; st.axisym = o.axisym; st.ambient = o.ambient; st.fine = o.fine; st.depth = o.depth;
    c.specs.forEach((s, i) => { st.specs['case:' + id + ':' + (i + 1)] = { ...s }; });
    depth.value = String(st.depth); pad.value = String(st.pad); ambient.value = String(st.ambient); fine.value = String(st.fine); outer.value = st.outer; axi.checked = st.axisym;
    rebuild(); fillParams();
  }
  caseSel.addEventListener('change', () => { fillParams(); });
  const caseBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { esLoadCase: '1' } }, t('study.es.ui.case.load'));
  caseBtn.addEventListener('click', loadCase);

  function rebuild() {
    let r;
    if (st.kase) { const c = buildCase(st.kase.id, st.kase.params); r = { loops: c.loops, keys: c.loops.map((_, i) => 'case:' + st.kase.id + ':' + (i + 1)), names: c.loops.map((_, i) => t('study.es.ui.loop_case', { n: i + 1 })) }; }
    else {
      const chosen = sketches.filter((s) => st.sketches.includes(s.id));
      if (!chosen.length) { current = null; table.replaceChildren(el('p', { className: 'pc-msg' }, sketches.length ? t('study.mag.ui.none_picked') : t('study.es.ui.no_sketch'))); return; }
      const q = loopsOfSketches(chosen);
      if (q.error) { current = null; table.replaceChildren(el('p', { className: 'pc-msg' }, q.error)); return; }
      r = { loops: q.loops, keys: q.origin.map((o) => o.sketch + ':' + o.n), names: q.origin.map((o) => t('study.mag.ui.loop', { sketch: o.name, n: o.n, area: '' }).trim()) };
    }
    current = r;
    table.replaceChildren(...r.loops.map((l, i) => row(i, l)));
  }
  function row(i, l) {
    const s = specOf(i), upd = (patch) => { Object.assign(s, patch); };
    const role = el('select', { className: 'pc-select', dataset: { esRole: String(i + 1) } }, ...['insulator', 'conductor'].map((r) => el('option', { value: r, selected: r === s.role }, t('study.es.role.' + r))));
    const numIn = (label, key, step, unit, extra = {}) => { const inp = input('pc-input pc-mag-num', { type: 'number', value: String(s[key]), step: step || 'any', dataset: { esField: key + ':' + (i + 1) }, ...extra }); inp.addEventListener('change', () => upd({ [key]: num(inp.value, s[key]) })); return el('label', { className: 'pc-field-inline' }, el('span', {}, label), inp, unit ? ' ' + unit : ''); };
    const params = el('span', { className: 'pc-mag-params' });
    const fill = () => {
      const kids = [];
      if (s.role === 'insulator') {
        const mat = el('select', { className: 'pc-select', dataset: { esMat: String(i + 1) } }, el('option', { value: '' }, t('study.es.ui.mat.own')), ...MATERIALS.map(([id, v]) => el('option', { value: String(v), selected: v === s.epsr }, t('study.es.mat.' + id) + ' (' + v + ')')));
        const eps = numIn('εr', 'epsr', 'any', '', { min: '0.001' });
        mat.addEventListener('change', () => { if (mat.value) { upd({ epsr: Number(mat.value) }); eps.querySelector('input').value = mat.value; } });
        kids.push(mat, eps, numIn(t('study.es.ui.bd'), 'bd', 'any', 'kV/mm', { min: '0' }));
      } else {
        const fl = el('input', { type: 'checkbox', checked: !!s.floating, dataset: { esFloat: String(i + 1) } });
        const volts = numIn(t('study.es.ui.volts'), 'volts', 'any', 'V');
        const sync = () => { volts.querySelector('input').disabled = !!s.floating; };
        fl.addEventListener('change', () => { upd({ floating: fl.checked }); sync(); }); sync();
        const force = el('input', { type: 'checkbox', checked: !!s.force, dataset: { esForce: String(i + 1) } }); force.addEventListener('change', () => upd({ force: force.checked }));
        const phase = input('pc-input pc-mag-num', { type: 'number', value: s.phase === undefined ? '' : String(s.phase), step: 'any', placeholder: '0', dataset: { esField: 'phase:' + (i + 1) } });
        const bad = el('span', { className: 'pc-msg', role: 'alert', dataset: { esPhaseMsg: String(i + 1) } });
        phase.addEventListener('change', () => {
          const raw = phase.value.trim();
          if (raw === '') delete s.phase; else s.phase = Number.isFinite(Number(raw)) ? Number(raw) : raw;
          bad.textContent = phaseBad(s) ? t('study.es.err.phase', { n: i + 1 }) : '';
        });
        kids.push(volts, el('label', { className: 'pc-field-inline' }, el('span', {}, t('study.es.ui.phase')), phase), bad, el('label', { className: 'pc-check' }, fl, ' ', t('study.es.ui.floating')), el('label', { className: 'pc-check' }, force, ' ', t('study.es.ui.force')));
      }
      params.replaceChildren(...kids);
    };
    role.addEventListener('change', () => { upd({ role: role.value }); fill(); });
    fill();
    return el('div', { className: 'pc-mag-row', dataset: { esRow: String(i + 1) } }, el('strong', {}, String(i + 1)), ' ', el('span', { className: 'pc-note' }, current.names[i]), ' ', role, ' ', params);
  }

  // ---- the show controls (redraw without solving again)
  const showBox = el('div', { className: 'pc-mag-show', dataset: { esShow: '1' } });
  const redraw = () => { if (M.result && M.sum) show(M.result, M.sum, M.meta, true); };
  const mkShow = () => {
    const sh = st.show;
    const col = el('select', { className: 'pc-select', dataset: { esColor: '1' } }, ...['volts', 'field', 'none'].map((c) => el('option', { value: c, selected: sh.color === c }, t('study.es.ui.color.' + c))));
    col.addEventListener('change', () => { sh.color = col.value; redraw(); });
    const chk = (key, label) => { const c = el('input', { type: 'checkbox', checked: !!sh[key], dataset: { esShowKey: key } }); c.addEventListener('change', () => { sh[key] = c.checked; redraw(); }); return el('label', { className: 'pc-check' }, c, ' ', label); };
    const n = (key, label, unit, min) => { const i = input('pc-input pc-mag-num', { type: 'number', value: String(sh[key]), step: 'any', min, dataset: { esShowNum: key } }); i.addEventListener('change', () => { sh[key] = Math.max(Number(min), num(i.value, sh[key])); redraw(); }); return el('label', { className: 'pc-field-inline' }, el('span', {}, label), i, unit ? ' ' + unit : ''); };
    showBox.replaceChildren(el('label', { className: 'pc-field-inline' }, el('span', {}, t('study.es.ui.color')), col), chk('lines', t('study.es.ui.lines')), chk('arrows', t('study.es.ui.arrows')), n('spacing', t('study.es.ui.spacing'), 'mm', '0.01'), n('minE', t('study.es.ui.min_e'), 'V/mm', '0'));
  };
  mkShow();

  async function solve(fineV) {
    const built = buildPhased(current.loops, current.keys.map((_, i) => specOf(i)), { depth: st.depth, fine: fineV, pad: st.pad, outer: st.outer, axisym: st.axisym, ambient: st.ambient });
    if (built.problems.length) throw Object.assign(new Error(built.problems.join(' ')), { problems: built.problems });
    M.worker = M.worker || ctx.computeWorker(['phys-worker.js'], { name: 'PartCraft electrostatic' });
    const res = await M.worker.call('estaticSolve', built.job);
    const resB = built.jobB ? await M.worker.call('estaticSolve', built.jobB) : null;   // a phased study: the sin part as a second solve
    return { res, resB, built };
  }
  async function run() {
    if (M.busy) return;
    if (!current) { out.replaceChildren(el('p', { className: 'pc-msg' }, t('study.mag.ui.none_picked'))); return; }
    st.depth = num(depth.value, 100); st.pad = num(pad.value, 1); st.ambient = num(ambient.value, 1);
    M.busy = true; out.replaceChildren(el('p', { className: 'pc-note' }, t('study.mag.ui.working')));
    ctx.status(t('study.mag.ui.working'), true);
    try {
      const main = await solve(st.fine);
      M.ph = null; M.angle = 0; stopPlay();
      const sum = main.resB ? cycleSummary(main.res, main.resB, main.built.meta) : summarize(main.res, main.built.meta);
      if (main.resB) M.ph = { A: main.res, B: main.resB, env: cycleEnvelope(main.res, main.resB), sites: null, key: '' };
      else if (st.fine === 2) { const b = await solve(1); sum.peak2 = b.res.peak.value; }   // the value at the coarser mesh, to show how much the peak depends on it
      M.result = main.res; M.sum = sum; M.meta = main.built.meta; M.saved = sum;
      show(main.res, sum, main.built.meta);
      keepStudy({ ...sum, peak2: sum.peak2 === undefined ? null : sum.peak2 });
      ctx.refreshProblems?.();
      ctx.status(t('study.es.ui.done', { E: fmt(sum.peak.value / 1e6, 3) }));
    } catch (e) {
      const key = e && e.message && /^estatic:/.test(e.message) ? 'study.es.err.' + e.message.slice(8) : null;
      out.replaceChildren(el('p', { className: 'pc-msg' }, key ? t(key) : t('study.mag.ui.failed', { error: e && e.message ? e.message : String(e) })));
      M.worker?.terminate?.(); M.worker = null;
    } finally { M.busy = false; }
  }

  /** The numbers: from a run (res given) or from the saved file (res null: the picture waits for a run). */
  function numbers(sum) {
    const rows = [];
    const tbl = el('table', { className: 'pc-table', dataset: { esCap: '1' } }, el('caption', {}, t(sum.axisym ? 'study.es.ui.cap_head_axi' : 'study.es.ui.cap_head', { d: fmt(sum.depthMm) })),
      ...sum.C.map((r, i) => el('tr', {}, el('th', {}, t('study.es.ui.cap_row', { n: sum.names[i] })), ...r.map((v, j) => el('td', { dataset: { esC: i + ':' + j, esCv: String(v) } }, eng(v, 'F'))))));
    rows.push(tbl, el('p', { className: 'pc-note' }, t('study.es.ui.cap_how')));
    if (sum.between !== null && sum.C.length === 2) rows.push(el('p', { className: 'pc-note', dataset: { esBetween: String(sum.between) } }, t('study.es.ui.between', { C: eng(sum.between, 'F') })));
    if (sum.floating.length) rows.push(el('p', { className: 'pc-note' }, t('study.es.ui.floating_at', { list: sum.floating.map((f) => t('study.es.ui.floating_one', { n: f.loop, V: fmt(f.volts, 5) })).join('; ') })));
    rows.push(el('p', { className: 'pc-note', dataset: { esEnergy: String(sum.energy) } }, t(sum.cycle ? 'study.es.ui.energy_mean' : 'study.es.ui.energy', { W: eng(sum.energy, 'J') })));
    rows.push(el('p', { className: 'pc-note', dataset: { esPeak: String(sum.peak.value) } }, t(sum.cycle ? 'study.es.ui.cycle_peak' : 'study.es.ui.peak', { E: fmt(sum.peak.value * MMM, 4), kv: fmt(sum.peak.value / 1e6, 4), x: fmt(sum.peak.at[0], 4), y: fmt(sum.peak.at[1], 4), n: sum.peak.loop || '–', a: fmt(sum.peak.angle === undefined ? 0 : sum.peak.angle, 4) })));
    if (sum.peak2 !== undefined && sum.peak2 !== null) rows.push(el('p', { className: 'pc-note', dataset: { esPeak2: String(sum.peak2) } }, t('study.es.ui.peak2', { E1: fmt(sum.peak2 * MMM, 4), E2: fmt(sum.peak.value * MMM, 4) })));
    rows.push(el('p', { className: 'pc-note' }, t('study.es.ui.corner')));
    for (const b of sum.breakdown) rows.push(el('p', { className: 'pc-msg', dataset: { esBreakdown: String(b.loop) } }, t('study.es.ui.breakdown', { n: b.loop, E: fmt(b.emax / 1e6, 4), bd: fmt(b.limit / 1e6, 4) })));
    if (!sum.breakdown.length && st.specs && Object.values(st.specs).some((s) => s.bd > 0)) rows.push(el('p', { className: 'pc-note' }, t('study.es.ui.breakdown_none')));
    for (const b of sum.bodies) rows.push(el('p', { className: 'pc-note', dataset: { esBody: String(b.loop), esFx: String(+b.fx.toPrecision(6)), esFy: String(+b.fy.toPrecision(6)) } }, t(sum.cycle ? 'study.es.ui.body_mean' : 'study.es.ui.body', { n: b.loop, fx: fmt(b.fx, 4), fy: fmt(b.fy, 4), f: fmt(b.force, 4) })));
    if (sum.bodies.length) rows.push(el('p', { className: 'pc-note' }, t(sum.axisym ? 'study.es.ui.force_axi' : 'study.es.ui.depth_note', { d: fmt(sum.depthMm) })));
    if (st.kase) {
      const c = buildCase(st.kase.id, st.kase.params);
      for (const f of c.formulas) {
        const got = measured(sum, f);
        if (got === null || got === undefined) continue;
        const diff = (got - f.value) / f.value * 100, within = f.tol !== null && Math.abs(diff) <= f.tol * 100;
        rows.push(el('p', { className: within ? 'pc-note' : 'pc-msg', dataset: { esFormula: f.key, esGot: String(got), esWant: String(f.value), esOk: within ? '1' : '0' } }, t('study.es.ui.formula', { what: t(f.label), got: eng(got, f.unit), want: eng(f.value, f.unit), pct: fmt(diff, 3) })));
      }
    }
    for (const p of estaticProblems(sum)) rows.push(el('p', { className: 'pc-msg' }, t(p.msg.key, p.msg.vars)));
    return rows;
  }
  /** A phased study: the picture at the angle of the cycle, a play bar, the fixed color scale; numbers below. */
  function showPhased(sum, meta) {
    stopPlay();
    const ph = M.ph, sh = st.show, cv = el('canvas', { width: 560, height: 380, className: 'pc-mag-canvas', role: 'img', 'aria-label': t('study.es.ui.plot_alt'), dataset: { esPlot: '1' } });
    const siteList = () => { const key = sh.spacing + ':' + sh.minE; if (ph.key !== key) { ph.sites = arrowSites(ph.A, ph.env.lam, sh.spacing, sh.minE); ph.key = key; } return ph.sites; };
    const paintAt = (c, deg, label) => {
      const fr = frameAt(ph.A, ph.B, deg), view = { ...sum, peak: { ...sum.peak, at: fr.peak.at.map((v) => v / MMM) } };
      paint(c, fr, current.loops, meta, view, sh, flaggedElements(fr, meta), { range: sum.cycle.vlim, arrows: arrowsAt(fr, siteList(), sh.minE), arrowTop: sum.cycle.elim * MMM, label });
      return fr;
    };
    const readout = el('span', { className: 'pc-note', 'aria-live': 'off', dataset: { esNow: '1' } }), angText = el('span', { dataset: { esAngleText: '1' } });
    const slider = el('input', { type: 'range', min: '0', max: '360', step: '1', value: String(Math.round(M.angle)), className: 'pc-range', 'aria-label': t('study.es.ui.angle'), dataset: { esAngle: '1' } });
    const draw = (deg) => {
      M.angle = deg; const fr = paintAt(cv, deg); M.paints++;
      slider.value = String(Math.round(deg)); angText.textContent = t('study.es.ui.angle_now', { a: fmt(deg % 360, 3) });
      readout.textContent = t('study.es.ui.now', { kv: fmt(fr.peak.value / 1e6, 4), x: fmt(fr.peak.at[0] / MMM, 4), y: fmt(fr.peak.at[1] / MMM, 4) });
      readout.dataset.esNowKv = String(fr.peak.value / 1e6);
    };
    const play = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { esPlay: '1' } }, t('study.es.ui.play'));
    const setPlay = (on) => {
      stopPlay(); M.playing = on; play.textContent = t(on ? 'study.es.ui.pause' : 'study.es.ui.play'); play.dataset.esPlaying = on ? '1' : '0';
      if (!on) return;
      let last = 0;
      const tick = (now) => {
        if (!M.playing) return;
        if (!cv.isConnected || document.hidden) { setPlay(false); return; }   // closed or hidden: no timer is left running
        if (last) M.angle = (M.angle + Math.min(100, (now - last) / 1000 * 100)) % 360;   // about 10 degrees a frame at 10 frames a second
        last = now; draw(M.angle); M.raf = requestAnimationFrame(tick);
      };
      M.raf = requestAnimationFrame(tick);
    };
    play.addEventListener('click', () => setPlay(!M.playing));
    slider.addEventListener('input', () => { setPlay(false); draw(Number(slider.value)); });
    slider.addEventListener('keydown', (ev) => { if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); setPlay(false); draw(((Math.round(M.angle / 5) * 5 + (ev.key === 'ArrowRight' ? 5 : -5)) % 360 + 360) % 360); } });   // arrow keys step 5 degrees
    const lim = sum.cycle.vlim, legend = el('p', { className: 'pc-note', dataset: { esLegend: '1' } }, sh.color === 'field' ? t('study.es.ui.legend', { lo: 0, hi: fmt(sum.cycle.elim * MMM, 4), unit: 'V/mm' }) : sh.color === 'volts' ? t('study.es.ui.legend', { lo: fmt(lim[0], 4), hi: fmt(lim[1], 4), unit: 'V' }) : '');
    const gifBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { esGif: '1' } }, t('study.es.ui.gif'));
    const cancel = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', hidden: true, dataset: { esGifCancel: '1' } }, t('study.es.ui.gif_cancel'));
    const busy = el('span', { className: 'pc-note', role: 'status', dataset: { esGifBusy: '1' } });
    let stop = false;
    cancel.addEventListener('click', () => { stop = true; });
    async function saveGif() {
      setPlay(false); stop = false; gifBtn.disabled = true; cancel.hidden = false;
      try {
        const N = 36, off = document.createElement('canvas'); off.width = cv.width; off.height = cv.height; const g = off.getContext('2d', { willReadFrequently: true }), frames = [];
        for (let k = 0; k < N; k++) {
          if (stop) { busy.textContent = ''; ctx.status(t('study.es.ui.gif_cancelled')); return; }
          busy.textContent = t('study.es.ui.gif_busy', { i: k + 1, n: N });
          await new Promise((r) => setTimeout(r, 0));
          paintAt(off, k * 10, t('study.es.ui.angle_now', { a: k * 10 })); frames.push(g.getImageData(0, 0, off.width, off.height).data);
        }
        const bytes = gifBytes(frames, { w: off.width, h: off.height, delayMs: 100 });
        M.lastGif = bytes; busy.textContent = '';
        ctx.download?.(bytes, (part.name || 'part') + ' electrostatic cycle.gif', 'image/gif');   // i18n-ignore: file name suffix of the saved picture
        ctx.status(t('study.es.ui.gif_done', { n: N }));
      } catch (e) { busy.textContent = t('study.es.ui.gif_failed', { error: e && e.message ? e.message : String(e) }); } finally { gifBtn.disabled = false; cancel.hidden = true; }
    }
    gifBtn.addEventListener('click', saveGif);
    const csv = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { esCsv: '1' } }, t('study.mag.ui.csv'));
    csv.addEventListener('click', () => ctx.download?.(new TextEncoder().encode(resultCsv(sum)), (part.name || 'part') + ' electrostatic study.csv', 'text/csv'));   // i18n-ignore: file name suffix of the saved CSV
    const bar = el('div', { className: 'pc-inline', dataset: { esPlayBar: '1', esReduced: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? '1' : '0' } }, play, ' ', slider, ' ', angText, ' ', gifBtn, ' ', cancel, ' ', busy);
    draw(M.angle);
    out.replaceChildren(cv, bar, readout, legend, el('p', { className: 'pc-note' }, t('study.es.ui.cycle_note')), ...numbers(sum), el('p', { className: 'pc-note' }, t('study.es.ui.limits')), csv);
  }
  function show(res, sum, meta, keepOut) {
    if (M.ph) { showPhased(sum, meta); return; }
    const cv = el('canvas', { width: 560, height: 380, className: 'pc-mag-canvas', role: 'img', 'aria-label': t('study.es.ui.plot_alt'), dataset: { esPlot: '1' } });
    const sh = st.show;
    paint(cv, res, current.loops, meta, sum, sh, flaggedElements(res, meta));
    const csv = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { esCsv: '1' } }, t('study.mag.ui.csv'));
    csv.addEventListener('click', () => ctx.download?.(new TextEncoder().encode(resultCsv(sum)), (part.name || 'part') + ' electrostatic study.csv', 'text/csv'));   // i18n-ignore: file name suffix of the saved CSV
    out.replaceChildren(cv, ...numbers(sum), el('p', { className: 'pc-note' }, t('study.es.ui.limits')), csv);
  }
  function showSaved() {
    if (!M.saved) return;
    out.replaceChildren(el('p', { className: 'pc-note', dataset: { esSaved: '1' } }, t('study.es.ui.saved')), ...numbers(M.saved));
  }

  const runBtn = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { esRun: '1' } }, t('study.mag.ui.run'));
  runBtn.addEventListener('click', run);
  window.partcraftEstatic = { state: st, M, stopPlay, run, loadCase, rebuild, specs: () => current && current.keys.map((_, i) => specOf(i)), loops: () => current && current.loops, sum: () => M.sum, saved: () => M.saved };
  const field = (label, inputEl) => el('label', { className: 'pc-field' }, el('span', {}, label), inputEl);
  if (st.kase) { caseSel.value = st.kase.id; }
  fillParams(); rebuild(); showSaved();
  const body = el('div', { className: 'pc-form pc-mag', dataset: { esDialog: '1' } },
    el('p', { className: 'pc-note' }, t('study.es.ui.intro')),
    field(t('study.es.ui.case'), el('span', { className: 'pc-inline' }, caseSel, ' ', caseBtn)), caseParams, el('p', { className: 'pc-note' }, t('study.es.ui.case_note')),
    ...(sketches.length ? [field(t('study.mag.ui.sketches'), picks), el('p', { className: 'pc-note' }, t('study.mag.ui.touching'))] : []),
    table,
    field(t('study.es.ui.axisym'), axi), field(t('study.es.ui.outer'), outer), el('p', { className: 'pc-note' }, t('study.es.ui.outer_note')),
    field(t('study.mag.ui.pad'), pad), field(t('study.es.ui.ambient'), ambient),
    field(t('study.mag.ui.depth'), el('span', { className: 'pc-inline' }, depth, ' mm')),   // i18n-ignore: the unit
    field(t('study.mag.ui.quality'), fine), el('p', { className: 'pc-note' }, t('study.es.ui.fine_note')),
    showBox, runBtn, out);
  await ctx.ask({ title: t('study.es.ui.title'), body, buttons: [['close', t('app.btn.close'), 'pc-btn btn-line btn-xs-cc']] });
  keepStudy();
  stopPlay(); M.ph = null;
  M.worker?.terminate?.(); M.worker = null;
  delete window.partcraftEstatic;
  return M.sum;
}
