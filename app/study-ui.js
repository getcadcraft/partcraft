/* SPDX-License-Identifier: Apache-2.0 */
/**
 * study-ui.js — the Design study block of the Simulation panel (0.8 EG.33). The study is saved in the part (`studies.design`, read by
 * study/study.js readStudy); the results are kept for the session. Variants come from the part's configurations or from ranges of its
 * driving parameters; each is rebuilt and solved by study-run.js; the trade-off chart and the table take a pick, and "Use this variant"
 * applies it to the part (one undo step).
 * Under it, Sensitivity (0.14 MW.129): study-run.js runSensitivity, a table sorted by the strongest effect on a chosen figure, and Save
 * CSV. It changes nothing in the part, so no undo step; the table is kept for the session.
 */
import { readStudy, feasible, paretoFront, tradeoff, chartSvg, studyProblems, expandVariants, pick, sensitivityOrder } from './study/study.js';
import { searchReport, trailSvg } from './study/search.js';
import { runPartStudy, runPartSearch, variantOf, METRICS, runSensitivity, sensitivityUnit } from './study-run.js';
import { materialOf } from './sim.js';
import { csvCell } from './util.js';
import * as CF from './configs.js';
import * as PP from './params-part.js';
import { t } from './i18n.js';

export const SRC = 'partcraft.study';
const KIND_METRICS = { static: ['mass', 'maxDisp', 'maxVm', 'minSafety'], modal: ['mass', 'freq1'], thermal: ['mass', 'maxT'], buckling: ['mass', 'bucklingFactor'] };
const NUM = /^-?\d+(\.\d+)?(e-?\d+)?$/i;
const S = { run: null, busy: false, done: 0, total: 0, cancel: false, searching: false };
/** What Problems reads: the study and its last run. */
export const lastRun = () => (S.run ? { study: S.run.study, result: S.run.result } : null);
/** A metric's word key: the metric names are camelCase (maxVm), language keys are lower case (study.dz.m.max_vm). */
const metricKey = (k) => String(k).replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
export const studyProblemsNow = () => (S.run ? studyProblems(S.run.study, S.run.result, SRC) : []);

const drivingOf = (part) => ((part.params && part.params.vars) || []).filter((v) => NUM.test(String(v.expr).trim())).map((v) => ({ name: v.name, value: Number(v.expr) }));
/** A search offers volume too (a limit that needs no solve) and lets each limit run either way (dirs: key → 'min' = at most | 'max' = at least). */
const candidates = (kind, search) => [...new Set([...(KIND_METRICS[kind] || ['mass']), ...(search ? ['volume'] : [])])];
const metricsFor = (kind, old, dirs, search) => candidates(kind, search).map((k) => ({ key: k, goal: dirs && dirs[k] ? dirs[k] : METRICS[k].goal, unit: METRICS[k].unit, ...(old && old[k] !== undefined ? { limit: old[k] } : {}) }));
const isSearch = (st) => st.source.kind === 'parameters' && st.source.mode === 'search';
const snake = (k) => String(k).replace(/[A-Z]/g, (c) => '_' + c.toLowerCase()).replace(/-/g, '_');
/** A range for a parameter that has a value now (from the smaller to the larger of the value and twice it; a search needs from < to). */
const rangeOf = (p) => { const a = Math.min(p.value, p.value * 2), b = Math.max(p.value, p.value * 2); return { name: p.name, from: a, to: b > a ? b : a + 1, steps: 3 }; };
const keyOf = (v) => v.set.$config !== undefined ? v.set.$config : v.id;

/** The saved study, or a fresh one from what the part has (configurations first, else its driving parameters). */
function current(host, sim) {
  const saved = host.study('design');
  const limits = {};
  if (saved) for (const m of saved.metrics) if (m.limit !== undefined) limits[m.key] = m.limit;
  const kind = (sim && sim.kind) || 'static';
  if (saved && isSearch(saved)) {   // MW.403
    const dirs = Object.fromEntries(saved.metrics.map((m) => [m.key, m.goal]));
    const goal = candidates(kind, true).includes(saved.source.goal.metric) ? saved.source.goal : { metric: 'mass', sense: 'min' };
    dirs[goal.metric] = goal.sense;
    return { ...saved, source: { ...saved.source, goal }, metrics: metricsFor(kind, limits, dirs, true) };
  }
  if (saved) return { ...saved, metrics: metricsFor(kind, limits) };
  const part = host.part, rows = (part.configs && part.configs.rows) || [];
  const source = rows.length ? { kind: 'configs', names: rows.map((r) => r.name) }
    : { kind: 'parameters', params: drivingOf(part).slice(0, 2).map((p) => ({ name: p.name, from: p.value, to: p.value * 2, steps: 3 })) };
  return { v: 1, title: '', source: source.kind === 'parameters' && !source.params.length ? { kind: 'list', variants: [{ label: 'V1', set: {} }] } : source, metrics: metricsFor(kind), picked: null };
}

export function block(host, K, el, sim, solveFor) {
  const part = host.part, st = current(host, sim);
  const save = (next, label) => { try { host.setStudy('design', readStudy(next), label || t('study.dz.undo')); } catch (e) { host.status(e.message, true); } };
  const b = el('div', { className: 'pc-block', dataset: { simDesign: '1' } }, el('p', { className: 'pc-props-sub' }, t('study.dz.title')), el('p', { className: 'pc-note' }, t('study.dz.intro')));
  const rows = (part.configs && part.configs.rows) || [], drv = drivingOf(part);
  b.append(...K.field(t('study.dz.source'), K.sel([['configs', t('study.dz.src_configs', { n: rows.length })], ['parameters', t('study.dz.src_params')]], st.source.kind === 'configs' ? 'configs' : 'parameters',
    (v) => save({ ...st, source: v === 'configs' ? { kind: 'configs', names: rows.map((r) => r.name) } : { kind: 'parameters', params: drv.slice(0, 2).map((p) => ({ name: p.name, from: p.value, to: p.value * 2, steps: 3 })) }, picked: null }), { simDzSource: '1' })));
  if (st.source.kind === 'configs' && !rows.length) b.append(el('p', { className: 'pc-note' }, t('study.dz.no_configs')));
  if (st.source.kind === 'parameters') {
    const src = st.source, mode = src.mode || 'grid', search = mode === 'search';
    b.append(...K.field(t('study.dz.mode'), K.sel([['grid', t('study.dz.mode_grid')], ['random', t('study.dz.mode_random')], ['search', t('study.dz.mode_search')]], mode, (v) => {
      const params = src.params.map((p) => (p.from < p.to ? p : { ...p, from: Math.min(p.from, p.to), to: Math.max(p.from, p.to) + (p.from === p.to ? 1 : 0) }));
      const base = { kind: 'parameters', mode: v, params: v === 'search' && src.mode !== 'search' ? drv.slice(0, 8).map((d) => params.find((p) => p.name === d.name) || rangeOf(d)) : params };
      save({ ...st, source: v === 'random' ? { ...base, count: src.count || 20 } : v === 'search' ? { ...base, goal: { metric: 'mass', sense: 'min' }, maxBuilds: 40, minGain: 0.001 } : base, picked: null });
    }, { simDzMode: '1' })));
    if (!drv.length) b.append(el('p', { className: 'pc-note' }, t('study.dz.no_params')));
    src.params.forEach((p, i) => {
      const upd = (patch) => save({ ...st, source: { ...src, params: src.params.map((q, j) => (j === i ? { ...q, ...patch } : q)) }, picked: null });
      const now = (drv.find((d) => d.name === p.name) || {}).value;
      b.append(el('div', { className: 'pc-props' }, ...K.field(t('study.dz.param'), K.sel(drv.map((d) => [d.name, d.name]), p.name, (v) => upd({ name: v }), { simDzParam: String(i) })),
        ...K.field(t('study.dz.from'), K.num(p.from, (v) => upd({ from: v }), { data: { simDzFrom: String(i) } })), ...K.field(t('study.dz.to'), K.num(p.to, (v) => upd({ to: v }), { data: { simDzTo: String(i) } })),
        ...(search ? [...K.field(t('study.dz.start'), K.num(src.start && src.start[p.name] !== undefined ? src.start[p.name] : now === undefined ? null : now,
          (v) => save({ ...st, source: { ...src, start: { ...(src.start || {}), ...(v === null ? {} : { [p.name]: v }) } }, picked: null }), { nullable: true, data: { simDzStart: String(i) } })),
          K.check(t('study.dz.whole'), !!p.whole, (v) => upd({ whole: v }), { dataset: { simDzWhole: String(i) } })]
          : mode === 'grid' ? K.field(t('study.dz.steps'), K.num(p.steps, (v) => upd({ steps: Math.round(v) }), { min: 1, max: 200, data: { simDzSteps: String(i) } })) : []),
        ...(src.params.length > 1 ? [K.btn(t('study.dz.remove_param'), () => save({ ...st, source: { ...src, params: src.params.filter((_, j) => j !== i) }, picked: null }), 'pc-btn btn-line btn-xs-cc', { dataset: { simDzRemove: String(i) } })] : [])));
    });
    const unused = drv.find((d) => !src.params.some((p) => p.name === d.name));
    if (unused && src.params.length < 8) b.append(el('div', { className: 'pc-actions' }, K.btn(t('study.dz.add_param'), () => save({ ...st, source: { ...src, params: [...src.params, rangeOf(unused)] }, picked: null }), 'pc-btn btn-line btn-xs-cc', { dataset: { simDzAdd: '1' } })));
    if (mode === 'random') b.append(...K.field(t('study.dz.count'), K.num(src.count || 20, (v) => save({ ...st, source: { ...src, count: Math.round(v) }, picked: null }), { min: 1, max: 500, data: { simDzCount: '1' } })));
    if (search) {
      b.append(...K.field(t('study.dz.goal'), K.sel(st.metrics.map((m) => [m.key, t(METRICS[m.key].goal === 'max' ? 'study.dz.goal_max' : 'study.dz.goal_min', { what: t('study.dz.m.' + metricKey(m.key)).toLowerCase() })]), src.goal.metric,
        (v) => save({ ...st, source: { ...src, goal: { metric: v, sense: METRICS[v].goal } }, picked: null }), { simDzGoal: '1' })));
      b.append(el('p', { className: 'pc-note', dataset: { simDzGoalNote: '1' } }, t('study.dz.goal_note')));
      b.append(...K.field(t('study.dz.max_builds'), K.num(src.maxBuilds, (v) => save({ ...st, source: { ...src, maxBuilds: Math.round(v) } }), { min: 1, max: 500, data: { simDzMaxBuilds: '1' } })));
      b.append(...K.field(t('study.dz.min_gain'), K.num(+(src.minGain * 100).toPrecision(6), (v) => save({ ...st, source: { ...src, minGain: Math.max(0, Math.min(99, v)) / 100 } }), { min: 0, max: 99, data: { simDzMinGain: '1' } })));
    }
  }
  const searching = isSearch(st);
  for (const m of st.metrics) {
    const dir = searching && st.source.goal.metric !== m.key
      ? [K.sel([['min', t('study.dz.dir_min')], ['max', t('study.dz.dir_max')]], m.goal, (v) => save({ ...st, metrics: st.metrics.map((x) => (x.key === m.key ? { ...x, goal: v } : x)) }), { simDzDir: m.key })] : [];
    b.append(...K.field(t('study.dz.limit', { what: t('study.dz.m.' + metricKey(m.key)), unit: m.unit }), K.num(m.limit === undefined ? null : m.limit,
      (v) => save({ ...st, metrics: st.metrics.map((x) => { if (x.key !== m.key) return x; const { limit, ...rest } = x; return v === null ? rest : { ...rest, limit: v }; }) }), { nullable: true, data: { simDzLimit: m.key } })), ...dir);
  }
  let n = 0; try { const rs = readStudy(st); n = searching ? rs.source.maxBuilds : expandVariants(rs).length; } catch (e) { b.append(el('p', { className: 'pc-msg is-error' }, e.message)); }
  const solve = solveFor();
  if (searching) b.append(el('p', { className: 'pc-note', dataset: { simDzSearchNote: '1' } }, t('study.dz.search_note')));
  b.append(el('div', { className: 'pc-actions' },
    K.btn(searching ? t('study.dz.search_run', { n }) : t('study.dz.run', { n }), () => (searching ? runSearch(host, st, sim, solve) : run(host, st, sim, solve)), 'pc-btn btn-plot btn-xs-cc is-primary', { disabled: S.busy || Q.busy || !n || !host.buildPart, dataset: { simDzRun: '1' } }),
    K.btn(t('study.ws.stop'), () => { S.cancel = true; }, 'pc-btn btn-line btn-danger btn-xs-cc', { disabled: !S.busy, dataset: { simDzStop: '1' } })));
  if (S.busy) b.append(el('p', { className: 'pc-note', role: 'status', dataset: { simDzProgress: '1' } }, S.searching ? t('study.dz.search_progress', { done: S.done, total: S.total }) : t('study.dz.progress', { done: S.done, total: S.total })));
  if (S.run) results(host, b, K, el, st);
  sensitivity(host, b, K, el);
  return b;
}

async function run(host, st, sim, solve) {
  if (S.busy) return;
  let study; try { study = readStudy(st); } catch (e) { host.status(e.message, true); return; }
  S.busy = true; S.cancel = false; S.done = 0; S.total = expandVariants(study).length; host.renderPanel();
  host.status(t('study.dz.running'), true);
  try {
    const result = await runPartStudy({ part: host.part, sim, env: host.study('environment') || null, study, buildPart: (p) => host.buildPart(p), solve, concurrency: 2,
      onProgress: ({ done }) => { S.done = done; host.renderPanel(); }, cancelled: () => S.cancel });
    S.run = { study, result, units: Object.fromEntries(study.metrics.map((m) => [m.key, m.unit])) };
    host.status(t('study.dz.done', { n: result.rows.length, bad: result.failed }));
  } catch (e) { host.status(t('study.ws.failed', { msg: e.message }), true); }
  S.busy = false; host.renderPanel(); host.refreshProblems && host.refreshProblems();
}

/** A search (MW.403): one build at a time, each row shown as it comes; Stop keeps the rows so far. Only the goal, the limited figures, volume and mass are worked out. */
async function runSearch(host, st, sim, solve) {
  if (S.busy) return;
  let full; try { full = readStudy(st); } catch (e) { host.status(e.message, true); return; }
  const src = full.source, mat = materialOf(sim.material), keep = (m) => m.key === src.goal.metric || m.limit !== undefined || m.key === 'volume' || (m.key === 'mass' && mat && mat.density);
  const start = Object.fromEntries(src.params.map((p) => [p.name, src.start && src.start[p.name] !== undefined ? src.start[p.name] : (drivingOf(host.part).find((d) => d.name === p.name) || { value: (p.from + p.to) / 2 }).value]));
  const study = { ...full, source: { ...src, start }, metrics: full.metrics.filter(keep) };
  const rows = [];
  S.busy = true; S.searching = true; S.cancel = false; S.done = 0; S.total = src.maxBuilds;
  S.run = { study, result: { rows, failed: 0, cancelled: false }, live: true, units: Object.fromEntries(study.metrics.map((m) => [m.key, m.unit])) };
  host.renderPanel(); host.status(t('study.dz.search_running'), true);
  try {
    const res = await runPartSearch({ part: host.part, sim, env: host.study('environment') || null, study, buildPart: (p) => host.buildPart(p), solve,
      onRow: (r) => { rows.push(r); S.done = rows.length; host.renderPanel(); }, cancelled: () => S.cancel });
    const best = searchReport(rows, study).best;
    S.run = { study: { ...study, picked: best ? best.id : null }, result: { rows, failed: res.failed, cancelled: res.cancelled }, stop: res.stop, notes: res.notes, units: S.run.units };
    host.status(t('study.dz.search_done', { n: rows.length, bad: res.failed, why: t('study.dz.stop_' + snake(res.stop)) }));
  } catch (e) { host.status(t('study.ws.failed', { msg: e.message }), true); S.run = null; }
  S.busy = false; S.searching = false; host.renderPanel(); host.refreshProblems && host.refreshProblems();
}

const fmt = (x) => (typeof x === 'number' ? +x.toPrecision(4) : '');
function searchResults(host, b, K, el, st) {
  const { study, result } = S.run, rows = result.rows, src = study.source, rep = searchReport(rows, study), gk = src.goal.metric, unit = (study.metrics.find((m) => m.key === gk) || {}).unit || '';
  const gl = t('study.dz.m.' + metricKey(gk)), label = (k) => t('study.dz.m.' + metricKey(k));
  const state = (r) => (r.error !== undefined ? t('study.dz.s_failed') + ': ' + r.error : feasible(study, r) ? t('study.dz.s_ok') : t('study.dz.s_over'));
  for (const n of S.run.notes || []) b.append(el('p', { className: 'pc-note', dataset: { simDzNote: n } }, t('study.dz.note_' + snake(n))));
  if (S.run.stop) b.append(el('p', { className: 'pc-note', role: 'status', dataset: { simDzStopped: S.run.stop } }, t('study.dz.stop_' + snake(S.run.stop))));
  b.append(el('p', { className: 'pc-note', dataset: { simDzBest: rep.best ? rep.best.id : '' } }, rep.best ? t('study.dz.best', { name: rep.best.label, goal: fmt(rep.best.values[gk]) + (unit ? ' ' + unit : '') }) : t('study.dz.no_best')));
  const head = el('tr', {}, el('th', {}, t('study.dz.chart_build')), el('th', {}, t('study.dz.col_variant')), ...study.metrics.map((m) => el('th', {}, label(m.key) + (m.unit ? ' (' + m.unit + ')' : ''))), el('th', {}, t('study.dz.col_why')), el('th', {}, t('study.dz.col_state')), el('th', {}));
  const body = rows.map((r) => el('tr', { dataset: { simDzRow: r.id, simDzWhy: r.why }, className: study.picked === r.id ? 'is-picked' : '' }, el('td', {}, String(r.step)), el('td', {}, r.label),
    ...study.metrics.map((m) => el('td', {}, r.values ? String(fmt(r.values[m.key])) : '')), el('td', {}, t('study.dz.why_' + r.why)), el('td', {}, state(r)),
    el('td', {}, K.btn(study.picked === r.id ? t('study.dz.picked') : t('study.dz.pick'), () => { host.setStudy('design', readStudy(pick({ ...st }, r.id)), t('study.dz.undo_pick')); S.run.study = pick(study, r.id); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { simDzPick: r.id } }))));
  b.append(el('div', { className: 'pc-scroll' }, el('table', { className: 'pc-table', dataset: { simDzTable: '1' } }, el('thead', {}, head), el('tbody', {}, ...body))));
  if (rep.trail.length) {
    b.append(el('p', { className: 'pc-props-sub' }, t('study.dz.chart_title', { goal: gl })));
    const wrap = el('div', { className: 'pc-chart', dataset: { simDzTrail: '1' } });
    wrap.innerHTML = trailSvg(rep.trail, { label: gl, unit, labels: { x: t('study.dz.chart_build'), best: t('study.dz.chart_best_line'), over: t('study.dz.s_over') } });   // our own escaped SVG string (study/search.js), no user HTML
    b.append(wrap);
    // the same numbers as text, for screen readers (the chart is a picture)
    const sr = el('table', { className: 'pc-table', dataset: { simDzTrailTable: '1' }, style: 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap' },
      el('caption', {}, t('study.dz.chart_title', { goal: gl })), el('thead', {}, el('tr', {}, ...['chart_build', 'chart_goal', 'chart_best'].map((k) => el('th', {}, t('study.dz.' + k))))),
      el('tbody', {}, ...rep.trail.map((p) => el('tr', {}, el('td', {}, String(p.step)), el('td', {}, String(fmt(p.goal))), el('td', {}, p.best === null ? '' : String(fmt(p.best)))))));
    b.append(sr);
  }
  if (rep.best) {
    b.append(el('p', { className: 'pc-props-sub' }, t('study.dz.mattered_title')));
    const order = [...rep.mattered].sort((x, y) => y.share - x.share);
    b.append(el('div', { className: 'pc-scroll' }, el('table', { className: 'pc-table', dataset: { simDzMatter: '1' } },
      el('thead', {}, el('tr', {}, ...['mattered_param', 'mattered_rate', 'mattered_share'].map((k) => el('th', {}, t('study.dz.' + k))))),
      el('tbody', {}, ...order.map((m) => el('tr', { dataset: { simDzMatterRow: m.name, rate: m.perUnit === null ? '' : String(m.perUnit), share: String(m.share) } },
        el('td', {}, m.name), el('td', {}, m.perUnit === null ? t('study.dz.mattered_none') : String(m.perUnit) + (unit ? ' ' + unit : '')), el('td', {}, String(+(m.share * 100).toPrecision(3)))))))));
    b.append(el('p', { className: 'pc-note' }, t('study.dz.mattered_note')));
    b.append(el('p', { className: 'pc-note', dataset: { simDzHeld: rep.held.join(',') } }, rep.held.length ? t('study.dz.held', { names: rep.held.map((k) => label(k).toLowerCase()).join(', ') }) : t('study.dz.held_none')));
  }
  const pk = study.picked && rows.find((r) => r.id === study.picked);
  if (pk && !S.busy) b.append(el('div', { className: 'pc-actions' }, K.btn(t('study.dz.use', { name: pk.label }), () => use(host, study, pk), 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { simDzUse: '1' } })));
}

function results(host, b, K, el, st) {
  if (S.run.study.source.mode === 'search') return searchResults(host, b, K, el, st);
  const { study, result } = S.run, rows = result.rows, front = new Set(paretoFront(study, rows).map((r) => r.id));
  const xk = study.metrics[0].key, yk = (study.metrics[1] || study.metrics[0]).key;
  const head = el('tr', {}, el('th', {}, t('study.dz.col_variant')), ...study.metrics.map((m) => el('th', {}, t('study.dz.m.' + metricKey(m.key)) + (m.unit ? ' (' + m.unit + ')' : ''))), el('th', {}, t('study.dz.col_state')), el('th', {}));
  const body = rows.map((r) => el('tr', { dataset: { simDzRow: r.id }, className: study.picked === r.id ? 'is-picked' : '' }, el('td', {}, r.label),
    ...study.metrics.map((m) => el('td', {}, r.values ? String(fmt(r.values[m.key])) : '')),
    el('td', {}, r.error !== undefined ? t('study.dz.s_failed') + ': ' + r.error : feasible(study, r) ? (front.has(r.id) ? t('study.dz.s_front') : t('study.dz.s_ok')) : t('study.dz.s_over')),
    el('td', {}, K.btn(study.picked === r.id ? t('study.dz.picked') : t('study.dz.pick'), () => { host.setStudy('design', readStudy(pick({ ...st }, r.id)), t('study.dz.undo_pick')); S.run.study = pick(study, r.id); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { simDzPick: r.id } }))));
  b.append(el('div', { className: 'pc-scroll' }, el('table', { className: 'pc-table', dataset: { simDzTable: '1' } }, el('thead', {}, head), el('tbody', {}, ...body))));
  if (rows.some((r) => r.values)) {
    const wrap = el('div', { className: 'pc-chart', dataset: { simDzChart: '1' } });
    wrap.innerHTML = chartSvg(tradeoff(study, rows, xk, yk), { picked: study.picked, labels: { front: t('study.dz.s_front'), ok: t('study.dz.s_ok'), over: t('study.dz.s_over') } });   // our own escaped SVG string (study.js), no user HTML
    b.append(wrap);
  }
  const pk = study.picked && rows.find((r) => r.id === study.picked);
  if (pk) b.append(el('div', { className: 'pc-actions' }, K.btn(t('study.dz.use', { name: pk.label }), () => use(host, study, pk), 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { simDzUse: '1' } })));
}

/** Put the picked variant into the part: a configuration becomes the active one, parameter values are written. One undo step. */
function use(host, study, row) {
  const v = row.step !== undefined ? { id: row.id, set: row.set } : expandVariants(study).find((x) => x.id === row.id);   // a search row carries its own values
  if (!v) return;
  const r = variantOf(host.part, v);
  if (r.errors.length) { host.status(r.errors[0], true); return; }
  host.commit(t('study.dz.undo_use'), () => {
    const part = host.part;
    if (v.set.$config !== undefined) { const cfg = part.configs.rows.find((x) => x.name === v.set.$config); CF.applyRow(part.params, cfg); part.configs = { ...part.configs, active: cfg.name }; }
    else CF.applyRow(part.params, { name: v.id, values: v.set });
    PP.applyPartParams(part);
  });
}


// ---------------------------------------------------------------- Sensitivity (0.14 MW.129)
const Q = { busy: false, cancel: false, done: 0, total: 0, result: null, sig: '', metric: 'volume', step: null };
const sigOf = (part) => JSON.stringify([part.features, part.params, part.material, part.studies?.simulation?.material, part.resolution, part.rollback]);
const sig6 = (x) => (typeof x === 'number' ? String(+x.toPrecision(6)) : '');
const figure = (k) => t('study.sens.m.' + metricKey(k));
const stateOf = (r, c) => (r.failed ? t('study.sens.s_' + r.failed, { why: r.error }) : c.smooth === false ? t('study.sens.s_rough', { up: sig6(c.up), down: sig6(c.down) }) : t('study.sens.s_ok'));
const skippedOf = (s) => (s.follows.length ? t('study.sens.follows', { name: s.name, others: s.follows.join(', ') }) : t('study.sens.expression', { name: s.name }));

function sensitivity(host, b, K, el) {
  const has = !!host.part.params?.vars?.length;
  const box = el('div', { dataset: { sens: '1' } }, el('p', { className: 'pc-props-sub' }, t('study.sens.title')), el('p', { className: 'pc-note' }, t('study.sens.intro')),
    el('p', { className: 'pc-note', dataset: { sensNote: '1' } }, t('study.sens.note')));
  if (!has) box.append(el('p', { className: 'pc-note' }, t('study.sens.no_params')));
  box.append(...K.field(t('study.sens.step_field'), K.num(Q.step, (v) => { Q.step = v !== null && v > 0 ? v : null; }, { min: 0, max: 1e6, nullable: true, data: { sensStep: '1' } })));
  box.append(el('div', { className: 'pc-actions' },
    K.btn(t('study.sens.run'), () => measure(host), 'pc-btn btn-plot btn-xs-cc is-primary', { disabled: Q.busy || S.busy || !has || !host.buildPart, dataset: { sensRun: '1' } }),
    K.btn(t('app.btn.cancel'), () => { Q.cancel = true; }, 'pc-btn btn-line btn-xs-cc', { disabled: !Q.busy, dataset: { sensStop: '1' } })));
  if (Q.busy) box.append(el('p', { className: 'pc-note', role: 'status', dataset: { sensProgress: '1' } }, t('study.sens.progress', { done: Q.done, total: Q.total })));
  else if (Q.result) table(host, box, K, el);
  b.append(box);
}

function table(host, box, K, el) {
  const r = Q.result, metric = r.metrics.includes(Q.metric) ? Q.metric : r.metrics[0];
  if (Q.sig !== sigOf(host.part)) box.append(el('p', { className: 'pc-msg', dataset: { sensStale: '1' } }, t('study.sens.stale')));
  if (r.typed) box.append(el('p', { className: 'pc-note', dataset: { sensTyped: '1' } }, t('study.sens.typed', { step: sig6(r.typed) })));
  if (r.broken.length) box.append(el('p', { className: 'pc-msg is-error' }, t('study.sens.broken', { names: r.broken.join(', ') })));
  box.append(...K.field(t('study.sens.figure'), K.sel(r.metrics.map((k) => [k, figure(k) + ' (' + sensitivityUnit(k, r.material) + ')']), metric, (v) => { Q.metric = v; host.renderPanel(); }, { sensFigure: '1' })));
  // three columns fit the panel; a row that is not one number says why on the line under it
  const head = el('tr', {}, ...['col_param', 'col_rate', 'col_percent'].map((k) => el('th', {}, t('study.sens.' + k))));
  const body = sensitivityOrder(r.rows, metric).flatMap((row) => {
    const c = row.cells[metric], state = row.failed ? 'failed' : c.smooth === false ? 'rough' : 'ok';
    const main = el('tr', { dataset: { sensRow: row.name, sensRate: c.rate === null ? '' : String(c.rate), sensState: state } },
      el('td', {}, row.name, el('span', { className: 'pc-sens-value' }, sig6(row.value) + (row.unit ? ' ' + row.unit : '') + (row.whole ? ' · ' + t('study.sens.count') : ''))), el('td', {}, sig6(c.rate)), el('td', {}, sig6(c.percent)));
    return state === 'ok' ? [main] : [main, el('tr', { className: 'pc-sens-why', dataset: { sensWhy: row.name } }, el('td', { colSpan: 3 }, stateOf(row, c)))];
  });
  box.append(el('div', { className: 'pc-scroll' }, el('table', { className: 'pc-sens', dataset: { sensTable: '1' } }, el('thead', {}, head), el('tbody', {}, ...body))));
  if (r.skipped.length) box.append(el('p', { className: 'pc-note', dataset: { sensSkipped: '1' } }, t('study.sens.skipped', { list: r.skipped.map(skippedOf).join('; ') })));
  box.append(el('p', { className: 'pc-note' }, r.material ? t('study.sens.material', { name: r.material }) : t('study.sens.no_material')));
  box.append(el('div', { className: 'pc-actions' }, K.btn(t('study.sens.save_csv'), () => host.downloadBlob((host.part.name || 'part') + ' sensitivity.csv', sensitivityCsv(r), 'text/csv'), 'pc-btn btn-line btn-xs-cc', { dataset: { sensCsv: '1' } })));
}

/** Every figure of every parameter, strongest first within a figure; the first line is the sentence about how they were measured. */
export function sensitivityCsv(r) {
  const n = (x) => (typeof x === 'number' ? String(+x.toPrecision(10)) : '');   // numbers stay numbers: the text guard would quote a minus sign
  const lines = [csvCell(t('study.sens.note')), csvCell(r.material ? t('study.sens.material', { name: r.material }) : t('study.sens.no_material'))];
  if (r.typed) lines.push(csvCell(t('study.sens.typed', { step: sig6(r.typed) })));
  lines.push(['figure', 'col_figure_unit', 'col_now', 'col_param', 'col_value', 'col_unit', 'col_step', 'col_rate', 'col_percent', 'col_up', 'col_down', 'col_result'].map((k) => csvCell(t('study.sens.' + k))).join(','));
  for (const key of r.metrics) {
    for (const row of sensitivityOrder(r.rows, key)) {
      const c = row.cells[key];
      lines.push([csvCell(figure(key)), csvCell(sensitivityUnit(key, r.material)), n(r.base[key]), csvCell(row.name), n(row.value), csvCell(row.unit), n(row.step), n(c.rate), n(c.percent), n(c.up), n(c.down), csvCell((row.whole ? t('study.sens.count') + '; ' : '') + stateOf(row, c))].join(','));
    }
  }
  for (const s of r.skipped) lines.push(csvCell(skippedOf(s)));
  return lines.join('\r\n') + '\r\n';
}

async function measure(host) {
  if (Q.busy || S.busy) return;
  const part = host.part;
  Q.busy = true; Q.cancel = false; Q.done = 0; Q.total = 2 * (part.params?.vars?.length || 0); Q.result = null; host.renderPanel();
  host.status(t('study.sens.running'), true);
  try {
    const step = Q.step;
    const result = await runSensitivity({ part, step, buildPart: (p) => host.buildPart(p), cancelled: () => Q.cancel,
      // only the words change: a panel drawn again after every quick rebuild would take Cancel from under the pointer
      onProgress: ({ done, total }) => { Q.done = done; Q.total = total; const p = document.querySelector('[data-sens-progress]'); if (p) p.textContent = t('study.sens.progress', { done, total }); } });
    Q.result = { ...result, typed: step }; Q.sig = sigOf(part);
    host.status(t(result.cancelled ? 'study.sens.cancelled' : 'study.sens.done', { n: result.rows.length }));
  } catch (e) { host.status(t('study.sens.failed', { msg: e.message }), true); }
  Q.busy = false; host.renderPanel();
}
