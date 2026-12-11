/* SPDX-License-Identifier: Apache-2.0 */
/**
 * make-check-ui.js — 0.14 MW.361: the Check for machining and Check for molding card (Export, beside Check for 3D printing). The
 * limits, the findings with a place, a measured value, the limit and one line of advice; a click selects the finding, zooms to it
 * and marks it in colour on the part; "Hide passed"; named rule sets kept with the part (part.makeRules) and one default in the
 * app's settings; save as CSV. UI module; the checks are make-check.js (Node-tested). Display only: the part's shape is never changed.
 *
 *   createMakeCheck(ctx) → { state, open(kind), close(), run(), refresh(), redraw(), api }
 *   ctx = { view, el, stage, status, changed, part(), regen(), inModel(), change(label, fn) (one undo step, no rebuild),
 *           download(data, name, type), fileBase(), color(token) → [r, g, b] }
 * api.runWith(kind, limitsOrSetName) → the result as data (used by the assistant tools); api.csv() → text.
 */
import * as MC from './make-check.js';
import { t, locale } from './i18n.js';

const TOKENS = { corner: '--layer-red', wall: '--layer-orange', depth: '--layer-ochre', reach: '--layer-blue', draft: '--layer-ochre', undercut: '--layer-blue', thick: '--layer-orange' };
const SETUP_TOKENS = ['--layer-green', '--layer-blue', '--layer-ochre', '--layer-orange', '--layer-red', '--layer-green'];
const SETTINGS_KEY = 'partcraft.settings';

export function createMakeCheck(ctx) {
  const { el } = ctx;
  const st = { open: false, kind: 'machining', result: null, sel: null, hidePassed: false, setName: null, limits: null, stale: false, mesh: null };
  let card = null, seq = 0;
  const part = () => ctx.part();
  const n3 = (v) => (v === null || v === undefined || !Number.isFinite(v) ? '–' : Number(v.toFixed(3)).toLocaleString(locale() === 'en-XA' ? 'en' : locale(), { maximumFractionDigits: 3 }));

  // ---------------------------------------------------------------- the app's one default (settings), the part's own sets
  const readDefault = (kind) => { try { const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); return MC.cleanSets(s.makeDefault ? [s.makeDefault] : []).find((x) => x.kind === kind) || null; } catch { return null; } };
  const writeDefault = (set) => { try { const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); s.makeDefault = { ...(readDefault(set.kind) ? {} : {}), ...set }; localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); return true; } catch { return false; } };
  const startLimits = (kind) => { const d = readDefault(kind), s = d || MC.DEFAULT_SETS.find((x) => x.kind === kind); st.setName = d ? d.name : s.name; return MC.cleanLimits(kind, s.limits); };

  function open(kind) {
    if (!ctx.inModel()) { ctx.status(t('ui.mk.model_only')); return; }
    if (!ctx.regen()?.mesh) { ctx.status(t('ui.mk.nosolid')); return; }
    st.open = true; st.kind = kind === 'molding' ? 'molding' : 'machining'; st.limits = startLimits(st.kind); st.result = null; st.sel = null; st.stale = false;
    render(); ctx.changed?.();
  }
  function close() { if (!st.open) return; st.open = false; st.result = null; st.sel = null; ctx.view.setFaceColors(null); render(); ctx.changed?.(); }

  // ---------------------------------------------------------------- running
  function palette(sel) {
    const p = { base: [ctx.view.bodyColor.r, ctx.view.bodyColor.g, ctx.view.bodyColor.b], setup: SETUP_TOKENS.map((k) => ctx.color(k)) };
    for (const [k, tok] of Object.entries(TOKENS)) p[k] = ctx.color(tok);
    void sel;
    return p;
  }
  function meshNow() { const m = ctx.regen()?.mesh; return m ? { positions: m.positions, indices: m.indices } : null; }
  function compute(kind, limits) {
    const m = meshNow();
    if (!m) return null;
    return kind === 'molding' ? MC.moldingCheck(m, limits) : MC.machiningCheck(m, limits);
  }
  function run() {
    const my = ++seq, kind = st.kind;
    ctx.status(t('ui.mk.checking'), true);
    setTimeout(() => {
      if (my !== seq) return;
      let res = null;
      try { res = compute(kind, st.limits); } catch (e) { ctx.status(t('ui.mk.failed', { error: e?.message || String(e) }), true); return; }
      st.result = res; st.sel = null; st.stale = false; st.mesh = ctx.regen()?.mesh || null;
      paint(); render();
      ctx.status(res ? t(res.failed ? 'ui.mk.done.fail' : 'ui.mk.done.ok', { n: res.failed }) : t('ui.mk.nosolid'));
    }, 0);
  }
  function paint() {
    const r = st.result;
    if (!r || !st.open) { ctx.view.setFaceColors(null); return; }
    const nt = ctx.regen()?.mesh?.indices.length / 3;
    if (nt !== r.triangles) { ctx.view.setFaceColors(null); return; }
    const only = st.sel ? new Set([st.sel]) : null, pal = palette();
    ctx.view.setFaceColors(MC.paintOf(r, nt, pal, { setups: st.kind === 'machining' && !!r.setups && !only && st.showSetups, only }));
  }
  /** after a rebuild or an undo: what was found is of the part as it was */
  function refresh() {
    if (!st.open || !st.result) return;
    if (ctx.regen()?.mesh !== st.mesh) { st.stale = true; st.result = null; st.sel = null; ctx.view.setFaceColors(null); render(); }
  }
  function zoomTo(f) {
    const V = ctx.view, c = V.controls, cam = V.camera;
    if (!f.place || !c || !cam) return;
    const lo = f.lo, hi = f.hi, ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1) * 2.5, off = cam.position.clone().sub(c.target);
    c.target.set(f.place[0], f.place[1], f.place[2]); cam.position.set(f.place[0], f.place[1], f.place[2]).add(off);
    cam.zoom = Math.max(0.01, Math.min((V.viewHalf || ext) / ext, 1000)); cam.updateProjectionMatrix(); c.update(); V.render();
  }
  function select(id) {
    st.sel = st.sel === id ? null : id;
    const f = st.result?.findings.find((x) => x.id === id);
    paint();
    if (f && st.sel) zoomTo(f);
    render();
  }

  // ---------------------------------------------------------------- rule sets
  function saveSet(name) {
    const nm = String(name || '').trim();
    if (!nm) { ctx.status(t('ui.mk.set.noname'), true); return; }
    const set = { name: nm, kind: st.kind, limits: MC.cleanLimits(st.kind, st.limits) };
    ctx.change(t('ui.mk.set.undo'), () => {
      const p = part(), list = MC.cleanSets(p.makeRules).filter((s) => !(s.kind === set.kind && s.name === set.name));
      p.makeRules = [...list, set];
    });
    st.setName = nm;
    ctx.status(t('ui.mk.set.saved', { name: nm }));
    render();
  }
  function pickSet(name) {
    const s = MC.setByName(part(), st.kind, name);
    if (!s) return;
    st.setName = s.name; st.limits = MC.cleanLimits(st.kind, s.limits); st.result = null; st.sel = null; ctx.view.setFaceColors(null);
    render();
  }
  function deleteSet(name) {
    ctx.change(t('ui.mk.set.undo'), () => { const p = part(); p.makeRules = MC.cleanSets(p.makeRules).filter((s) => !(s.kind === st.kind && s.name === name)); if (!p.makeRules.length) delete p.makeRules; });
    render();
  }
  function csv() { return st.result ? MC.findingsCsv(st.result, (k, p) => t(k, p)) : ''; }
  function saveCsv() {
    if (!st.result) { ctx.status(t('ui.mk.nothing'), true); return; }
    const name = ctx.fileBase() + '-' + st.kind + '.csv';
    ctx.download('﻿' + csv(), name, 'text/csv');
    ctx.status(t('ui.mk.csv.saved', { file: name }));
  }

  // ---------------------------------------------------------------- the card
  const FIELDS = {
    machining: [['cutter', 'ui.mk.f.cutter', 0.01, 1000, 0.5], ['reach', 'ui.mk.f.reach', 0.01, 10000, 1], ['wall', 'ui.mk.f.wall', 0, 1000, 0.1], ['depthRatio', 'ui.mk.f.ratio', 0.1, 1000, 0.5]],
    molding: [['draft', 'ui.mk.f.draft', 0, 45, 0.5], ['wallMin', 'ui.mk.f.wallmin', 0, 1000, 0.1], ['wallMax', 'ui.mk.f.wallmax', 0, 10000, 0.5], ['radius', 'ui.mk.f.radius', 0, 1000, 0.1]],
  };
  function field([key, label, min, max, step]) {
    const input = el('input', { type: 'number', className: 'field-cc', min: String(min), max: String(max), step: String(step), value: String(st.limits[key]), 'data-mc-limit': key });
    input.addEventListener('change', () => {
      const v = Number(input.value);
      if (!Number.isFinite(v) || v < min || v > max) { input.value = String(st.limits[key]); return; }
      st.limits = MC.cleanLimits(st.kind, { ...st.limits, [key]: v }); st.result = null; ctx.view.setFaceColors(null); render();
    });
    return el('label', { className: 'pc-field' }, el('span', {}, t(label)), input);
  }
  function dirsBox() {
    const fewest = st.limits.dirs === 'fewest', chosen = fewest ? MC.DIR_KEYS : st.limits.dirs;
    const fw = el('input', { type: 'checkbox', checked: fewest, 'data-mc-fewest': '' });
    fw.addEventListener('change', () => { st.limits = MC.cleanLimits('machining', { ...st.limits, dirs: fw.checked ? 'fewest' : MC.DIR_KEYS }); st.result = null; ctx.view.setFaceColors(null); render(); });
    const boxes = MC.DIR_KEYS.map((k) => {
      const b = el('input', { type: 'checkbox', checked: chosen.includes(k), disabled: fewest, 'data-mc-dir': k });
      b.addEventListener('change', () => { const next = MC.DIR_KEYS.filter((q) => (q === k ? b.checked : chosen.includes(q))); st.limits = MC.cleanLimits('machining', { ...st.limits, dirs: next.length ? next : [k] }); st.result = null; ctx.view.setFaceColors(null); render(); });
      return el('label', { className: 'pc-check' }, b, ' ' + k.toUpperCase().replace('+', '+').replace('-', '−'));
    });
    return el('div', { className: 'pc-mc-dirs', role: 'group', 'aria-label': t('ui.mk.f.dirs') }, el('span', {}, t('ui.mk.f.dirs')), ...boxes, el('label', { className: 'pc-check' }, fw, ' ' + t('ui.mk.f.fewest')));
  }
  function pullBox() {
    const sel = el('select', { className: 'field-cc', 'data-mc-pull': '' }, ...MC.DIR_KEYS.map((k) => el('option', { value: k, selected: st.limits.pull === k }, k.toUpperCase().replace('-', '−'))));
    sel.addEventListener('change', () => { st.limits = MC.cleanLimits('molding', { ...st.limits, pull: sel.value }); st.result = null; ctx.view.setFaceColors(null); render(); });
    return el('label', { className: 'pc-field' }, el('span', {}, t('ui.mk.f.pull')), sel);
  }
  function rowFor(f) {
    const u = f.unit ? ' ' + f.unit : '', vals = f.state === 'fail' || f.value !== null ? t('ui.mk.row.values', { value: n3(f.value) + u, limit: n3(f.limit) + u }) : '';
    const li = el('li', { className: 'pc-mc-row is-' + f.state + (st.sel === f.id ? ' is-sel' : ''), tabindex: '0', 'data-mc-row': f.id, 'data-mc-rule': f.rule, 'data-mc-state': f.state, 'data-mc-value': f.value ?? '', 'data-mc-estimate': f.estimate ? '1' : '0' },
      el('span', { className: 'pc-mc-state pc-mc-state-' + f.state }, t('ui.mk.state.' + f.state)),
      el('span', { className: 'pc-mc-text' }, el('strong', {}, t('ui.mk.rule.' + f.rule)), ' ', vals, f.estimate ? ' · ' + t('ui.mk.estimate') : '',
        el('small', {}, t(f.advice.key, f.advice.params)),
        f.place ? el('small', {}, t('ui.mk.at', { x: n3(f.place[0]), y: n3(f.place[1]), z: n3(f.place[2]) })) : null));
    if (f.state === 'fail') {
      li.addEventListener('click', () => select(f.id));
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter') select(f.id); });
    }
    return li;
  }
  function render() {
    if (!st.open || !ctx.inModel()) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-mc', role: 'region', 'data-mc': '' }); ctx.stage.append(card); }
    card.setAttribute('aria-label', t('ui.mk.title.' + st.kind)); card.dataset.mcKind = st.kind;
    const p = part(), sets = MC.allSets(p).filter((s) => s.kind === st.kind), mine = new Set(MC.cleanSets(p.makeRules).filter((s) => s.kind === st.kind).map((s) => s.name));
    const head = el('div', { className: 'pc-measure-head' }, el('strong', {}, t('ui.mk.title.' + st.kind)),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-mc-close': '', onclick: close }, t('ui.measure.close')));
    const setSel = el('select', { className: 'field-cc', 'data-mc-set': '', 'aria-label': t('ui.mk.set') }, ...sets.map((s) => el('option', { value: s.name, selected: s.name === st.setName }, s.name)));
    setSel.addEventListener('change', () => pickSet(setSel.value));
    const nameIn = el('input', { type: 'text', className: 'field-cc', maxlength: '80', value: mine.has(st.setName) ? st.setName : '', placeholder: t('ui.mk.set.name'), 'data-mc-setname': '', 'aria-label': t('ui.mk.set.name') });
    const rowSets = el('div', { className: 'pc-mc-sets' }, el('label', { className: 'pc-field' }, el('span', {}, t('ui.mk.set')), setSel), nameIn,
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-mc-saveset': '', onclick: () => saveSet(nameIn.value) }, t('ui.mk.set.save')),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-mc-default': '', title: t('ui.mk.set.default.title'), onclick: () => { const s = { name: st.setName || t('ui.mk.set.mine'), kind: st.kind, limits: MC.cleanLimits(st.kind, st.limits) }; ctx.status(t(writeDefault(s) ? 'ui.mk.set.default.done' : 'ui.mk.set.default.fail', { name: s.name })); } }, t('ui.mk.set.default')),
      mine.has(st.setName) ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-mc-delset': '', onclick: () => deleteSet(st.setName) }, t('ui.mk.set.delete')) : null);
    const fields = el('div', { className: 'pc-mc-fields' }, ...(st.kind === 'molding' ? [pullBox()] : []), ...FIELDS[st.kind].map(field), ...(st.kind === 'machining' ? [dirsBox()] : []));
    const hide = el('input', { type: 'checkbox', checked: st.hidePassed, 'data-mc-hide': '' });
    hide.addEventListener('change', () => { st.hidePassed = hide.checked; render(); });
    const actions = el('div', { className: 'pc-actions' },
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-mc-run': '', onclick: run }, t('ui.mk.run')),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-mc-csv': '', disabled: !st.result, onclick: saveCsv }, t('ui.mk.csv')),
      el('label', { className: 'pc-check' }, hide, ' ' + t('ui.mk.hide')));
    const out = [];
    const r = st.result;
    if (st.stale) out.push(el('p', { className: 'pc-note', 'data-mc-stale': '' }, t('ui.mk.stale')));
    if (r) {
      out.push(el('p', { className: 'pc-mc-verdict', 'data-mc-verdict': r.failed ? 'fail' : 'ok', 'data-mc-failed': String(r.failed) }, t(r.failed ? 'ui.mk.verdict.fail' : 'ui.mk.verdict.ok', { n: r.failed })));
      if (r.setups) {
        const showSetups = el('input', { type: 'checkbox', checked: !!st.showSetups, 'data-mc-showsetups': '' });
        showSetups.addEventListener('change', () => { st.showSetups = showSetups.checked; paint(); });
        out.push(el('div', { className: 'pc-mc-setups', 'data-mc-setups': String(r.setups.count) },
          el('strong', {}, t('ui.mk.setups', { n: r.setups.count })),
          el('ul', {}, ...r.setups.list.map((s, i) => el('li', { 'data-mc-setup': s.dir }, el('span', { className: 'pc-mc-swatch', style: 'background:' + cssOf(ctx.color(SETUP_TOKENS[i % SETUP_TOKENS.length])) }), ' ' + t('ui.mk.setup', { n: i + 1, dir: s.dir.toUpperCase().replace('-', '−'), area: n3(s.area) })))),
          el('label', { className: 'pc-check' }, showSetups, ' ' + t('ui.mk.showsetups')), el('small', {}, t('ui.mk.setups.note'))));
      }
      const rows = r.findings.filter((f) => !(st.hidePassed && f.state === 'pass'));
      out.push(el('ul', { className: 'pc-mc-list', 'data-mc-list': '' }, ...rows.map(rowFor)));
      out.push(el('p', { className: 'pc-note', 'data-mc-tolerance': '' }, t('ui.mk.tolerance', { len: n3(r.tolerance.length), ang: n3(r.tolerance.angle) }) + (r.estimates ? ' ' + t('ui.mk.estimates', { n: r.estimates }) : '') + (r.sampled ? ' ' + t('ui.mk.sampled') : '')));
    }
    card.replaceChildren(head, rowSets, fields, actions, ...out, el('p', { className: 'pc-note' }, t('ui.mk.note.' + st.kind)));
  }
  const cssOf = (c) => 'rgb(' + c.map((v) => Math.round(v * 255)).join(',') + ')';

  /** for the assistant tools: a run with a rule set (name, or limits) → the result as plain data; nothing is painted. */
  function runWith(kind, spec) {
    const k = kind === 'molding' ? 'molding' : 'machining';
    let limits = null, name = null;
    if (typeof spec === 'string') { const s = MC.setByName(part(), k, spec); if (!s) return { error: 'no_set' }; limits = s.limits; name = s.name; }
    else if (spec && typeof spec === 'object') limits = spec;
    else { const d = readDefault(k) || MC.DEFAULT_SETS.find((x) => x.kind === k); limits = d.limits; name = d.name; }
    const res = compute(k, MC.cleanLimits(k, limits));
    if (!res) return { error: 'no_solid' };
    return { ok: true, kind: k, set: name, limits: res.limits, tolerance: res.tolerance, failed: res.failed, estimates: res.estimates, sampled: res.sampled, setups: res.setups ? { count: res.setups.count, list: res.setups.list.map((s) => ({ dir: s.dir, area: s.area })), note: res.setups.note } : undefined,
      findings: res.findings.map((f) => ({ rule: f.rule, state: f.state, place: f.place, value: f.value, limit: f.limit, unit: f.unit, estimate: f.estimate, area: f.area, advice: t(f.advice.key, f.advice.params) })) };
  }

  return { state: st, get isOpen() { return st.open; }, open, close, run, refresh, redraw: render, api: { runWith, csv, select, saveSet, pickSet, run, compute } };
}
