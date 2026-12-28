/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stackup-ui.js — Tolerance stack-ups in an assembly (0.6 LC.18, session `lc-make`): Assembly › Stack-up. A card over the
 * stage, like Measure. The maths is stackup.js (Node-tested); this file is the card and the picking.
 *
 *   createStackup(ctx) → { active, picking, start(), stop(), toggle(), pick(hit, ev) → bool, keydown(ev) → bool, refresh() }
 *   ctx = { el, btn, stage, view, THREE, status(msg, keep), asm() → the assembly | null, world() → Map(inst → mat4: the real
 *           places, not an exploded view), instName(id), partOf(inst id) → part, commit(label, fn) (one undo step on the
 *           assembly), download(text, name, type), fileBase(), tokens() }
 * Picking the chain: click the faces the chain runs through, in order (start at one side of the gap, end at the other). Two
 * clicks on one part make that part's dimension; a click on another part makes the interface between them (no tolerance until
 * one is typed). Enter or Done ends, Backspace takes the last click back, Esc cancels. The direction is X, Y or Z of the
 * assembly, or the first face's normal. Add turn (0.16 MW.1798) puts in a link that turns everything after it: its angle is in the
 * Nominal column, its axis (and a link's direction) is typed as X, Y, Z or taken from a clicked face's normal. Every change is one undo step (Ctrl+Z), and the stack-ups are saved in the assembly.
 */
import * as SU from './stackup.js';
import { describe as gdtWords } from './gdt.js';
import * as SF from './stack-follow.js';   // 0.16 MW.1128: a link tied to a drawing dimension
import { t } from './i18n.js';

const f = (v, dp = 4) => String(Number((Math.abs(v) < 1e-12 ? 0 : v).toFixed(dp)));
const pm = (v) => (v >= 0 ? '+' : '−') + f(Math.abs(v));
const DIRS = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

export function createStackup(ctx) {
  const { el, btn } = ctx;
  const st = { active: false, picking: false, picks: [], dirKey: 'x', faceDir: null, sel: null, dirPick: null };
  let card = null, uid = 0;
  const id = () => 'pc-stk-' + (++uid);
  const stacks = () => ctx.asm()?.stackups || [];
  const cur = () => stacks().find((s) => s.id === st.sel) || stacks()[0] || null;
  const nextId = (list, p) => { let n = 1; while (list.some((x) => x.id === p + n)) n++; return p + n; };
  const commit = (label, fn) => { ctx.commit(label, () => { const a = ctx.asm(); if (!a.stackups) a.stackups = []; fn(a); if (!a.stackups.length) delete a.stackups; }); render(); };
  const measureOf = (inst, dim) => ctx.measureOf?.(inst, dim);
  const followed = (s) => SF.followStack(s, (i) => ctx.partOf(i), measureOf);
  // 0.16 MW.1128: looking writes nothing; the stored numbers of tied links are brought up to the live ones inside the next commit on that stack
  const edit = (label, fn) => commit(label, (a) => { const s = a.stackups.find((x) => x.id === (cur()?.id)); if (s) { SF.accept(s, followed(s)); fn(s, a); } });

  function start() { if (!ctx.asm()) { ctx.status(t('stack.needs_asm'), true); return; } st.active = true; render(); }
  function stop() { st.active = false; st.dirPick = null; endPick(false); card?.remove(); card = null; }
  const toggle = () => (st.active ? stop() : start());

  // ---------------------------------------------------------------- picking the chain
  function beginPick() { st.dirPick = null; st.picking = true; st.picks = []; st.faceDir = null; ctx.status(t('stack.pick.status', { n: 0 }), true); marks(); render(); }
  function endPick(apply) {
    if (!st.picking) return;
    st.picking = false;
    if (apply && st.picks.length >= 2) {
      const free = st.dirKey === 'xy' || st.dirKey === 'xyz';   // 0.8 STACK-DIR: each link keeps its own direction
      const dir = st.dirKey === 'face' && st.faceDir ? st.faceDir : DIRS[st.dirKey] || DIRS.x;
      const names = { part: (a) => t('stack.link.part', { name: ctx.instName(a.inst) }), iface: (a, b) => t('stack.link.iface', { a: ctx.instName(a.inst), b: ctx.instName(b.inst) }) };
      const links = free ? SU.fromPicks3(st.picks, names) : SU.fromPicks(st.picks, dir, names);
      const exists = !!cur();
      commit(t('stack.undo.chain'), (a) => {
        let s = exists ? a.stackups.find((x) => x.id === cur().id) : null;
        if (!s) { s = { id: nextId(a.stackups, 's'), name: t('stack.default_name', { n: a.stackups.length + 1 }), dir: SU.unit(dir), spec: null, links: [] }; a.stackups.push(s); st.sel = s.id; }
        s.dir = SU.unit(dir); s.links = links;
        if (free) s.outputs = SU.directionsFor(st.dirKey); else delete s.outputs;
        // a part's general tolerance (its title block) is the first guess for its dimensions
        for (const l of s.links) if (l.inst) applyGeneral(l);
      });
      ctx.status(t('stack.pick.done', { n: links.length }));
    } else if (apply) ctx.status(t('stack.pick.few'), true);
    else ctx.status('');
    st.picks = []; marks(); render();
  }
  /** A face normal in assembly coordinates, or null. */
  const faceNormal = (h) => {
    const M = h && h.kind === 'face' && h.inst && h.normal ? ctx.world().get(h.inst) : null, n = h?.normal;
    return M ? SU.unit([M[0] * n[0] + M[4] * n[1] + M[8] * n[2], M[1] * n[0] + M[5] * n[1] + M[9] * n[2], M[2] * n[0] + M[6] * n[1] + M[10] * n[2]]) : null;
  };
  function pickDir(h) {
    const n = faceNormal(h), linkId = st.dirPick;
    if (!n) { ctx.status(t('stack.pick.face'), true); return true; }
    st.dirPick = null;
    // the typed direction is the one before the turns ahead of the link: turn the picked normal back
    edit(t('stack.undo.edit'), (s) => { const x = s.links.find((y) => y.id === linkId); if (!x) return; const v = SU.unturn(s, linkId, n); if (x.turn) x.turn.axis = v; else x.dir = v; });
    ctx.status('');
    return true;
  }
  function pick(h) {
    if (st.dirPick) return pickDir(h);
    if (!st.picking) return false;
    if (!h || h.kind !== 'face' || !h.inst) { ctx.status(t('stack.pick.face'), true); return true; }
    const M = ctx.world().get(h.inst);
    if (!M) return true;
    const p = h.point, at = [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
    if (!st.picks.length && h.normal) { const n = h.normal; st.faceDir = SU.unit([M[0] * n[0] + M[4] * n[1] + M[8] * n[2], M[1] * n[0] + M[5] * n[1] + M[9] * n[2], M[2] * n[0] + M[6] * n[1] + M[10] * n[2]]); }
    st.picks.push({ inst: h.inst, at, label: ctx.instName(h.inst) });
    ctx.status(t('stack.pick.status', { n: st.picks.length }), true);
    marks(); render();
    return true;
  }
  function keydown(e) {
    if (!st.active) return false;
    if (st.dirPick && e.key === 'Escape') { st.dirPick = null; ctx.status(''); render(); return true; }
    if (st.picking) {
      if (e.key === 'Enter') { endPick(true); return true; }
      if (e.key === 'Escape') { endPick(false); return true; }
      if (e.key === 'Backspace') { st.picks.pop(); marks(); render(); return true; }
      return false;
    }
    if (e.key === 'Escape') { stop(); return true; }
    return false;
  }
  function marks() {
    const { THREE, view } = ctx;
    if (!THREE || !view?.setOverlay) return;
    if (!st.picks.length) { view.setOverlay('stackup', null); view.render?.(); return; }
    const g = new THREE.Group();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(st.picks.flatMap((p) => p.at), 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 9, sizeAttenuation: false, color: ctx.tokens?.().pick || '#d9822b', depthTest: false }));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: ctx.tokens?.().pick || '#d9822b', depthTest: false }));
    pts.renderOrder = line.renderOrder = 11;
    g.add(pts, line);
    view.setOverlay('stackup', g); view.render?.();
  }

  // ---------------------------------------------------------------- tolerances from the parts
  const notesOf = (inst) => (ctx.partOf(inst)?.drawing?.notes || []).filter((n) => SU.fromGdt(n));
  const generalOf = (inst) => ctx.partOf(inst)?.drawing?.title?.tolerance || '';
  function applyGeneral(l) {
    const g = SU.generalTol(generalOf(l.inst), l.nominal);
    if (g) { l.up = g.up; l.lo = g.lo; l.source = 'general'; l.ref = g.rule; }
  }
  function setSource(l, v) {
    if (v === 'typed') { l.source = 'typed'; delete l.ref; return; }
    if (v === 'general') { const g = SU.generalTol(generalOf(l.inst), l.nominal); if (g) { l.up = g.up; l.lo = g.lo; l.source = 'general'; l.ref = g.rule; } else ctx.status(t('stack.general.none', { name: ctx.instName(l.inst) }), true); return; }
    if (v.startsWith('dim:')) {
      const c = SF.dimChoices(ctx.partOf(l.inst)).find((x) => x.id === v.slice(4));
      if (!c) return;
      const m = measureOf(l.inst, c.id), tc = SF.tieCheck(l.nominal, m);
      l.source = 'dim'; l.ref = c.id; l.up = c.up; l.lo = c.lo;
      if (tc.take) { l.nominal = Math.round(m.value * 1e6) / 1e6; ctx.status(t('stack.follow.taken', { now: f(l.nominal, 2), was: f(tc.was, 2) }) + (tc.warn ? ' ' + t('stack.follow.warn') : ''), true); }
      return;
    }
    if (v.startsWith('gdt:')) { const n = notesOf(l.inst).find((x) => x.id === v.slice(4)); const g = SU.fromGdt(n); if (g) { l.up = g.up; l.lo = g.lo; l.source = 'gdt'; l.ref = n.id; ctx.status(g.words.join(' '), true); } }
  }

  /** A turn link at the end of the chain. A one-direction chain becomes a chain with directions: its links run along its direction. */
  function addTurn(x) {
    if (!SU.isVector(x)) {
      for (const l of x.links) l.dir = x.dir.slice();
    } else for (const l of x.links) if (!l.turn && !l.dir) l.dir = [1, 0, 0];
    if (!x.outputs?.length) {
      x.outputs = SU.directionsFor('xyz');
      if (x.spec) { const o = x.outputs.find((q) => q.dir.every((v, k) => Math.abs(v - x.dir[k]) < 1e-9)); if (o) { o.spec = x.spec; x.spec = null; } }
    }
    x.links.push({ id: nextId(x.links, 'l'), label: t('stack.turn.label'), inst: null, sign: 1, nominal: 0, up: 0, lo: 0, sens: 1, source: 'typed', turn: { axis: [0, 0, 1], angle: 90, up: 0, lo: 0 } });
  }

  // ---------------------------------------------------------------- the card
  const num = (value, onchange, attrs = {}) => { const i = el('input', { type: 'number', className: 'pc-input pc-stk-num', value: f(value), step: 'any', id: id(), ...attrs }); i.addEventListener('change', () => { const v = parseFloat(i.value); if (Number.isFinite(v)) onchange(v); else render(); }); return i; };
  const select = (opts, value, onchange, attrs = {}) => { const s = el('select', { className: 'pc-select pc-select-sm', id: id(), ...attrs }, ...opts.map(([v, l]) => el('option', { value: v, selected: v === value }, l))); s.addEventListener('change', () => onchange(s.value)); return s; };
  const labelled = (label, input) => el('label', { className: 'pc-stk-field', htmlFor: input.id }, el('span', {}, label), input);

  /** Three number fields for a link's direction or a turn's axis, and the button that takes it from a face. */
  function dirCell(l, i, ed) {
    const v = l.turn ? l.turn.axis : l.dir || [1, 0, 0];
    const set = (k, q) => ed(t('stack.undo.edit'), (x) => {
      const w = (x.turn ? x.turn.axis : x.dir || [1, 0, 0]).slice();
      w[k] = q;
      if (Math.hypot(...w) < 1e-9) return;   // a direction cannot be nothing: the old one stays
      if (x.turn) x.turn.axis = SU.unit(w); else x.dir = SU.unit(w);
    });
    return el('td', { className: 'pc-stk-dir' }, ...['X', 'Y', 'Z'].map((axis, k) => num(v[k], (q) => set(k, q), { 'aria-label': t('stack.dir.comp', { axis }), dataset: { stkAxis: i + '-' + k } })),
      btn(t('stack.dir.pick'), () => { st.dirPick = l.id; ctx.status(t('stack.dir.pick_status'), true); render(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { stkFace: String(i) }, 'aria-pressed': String(st.dirPick === l.id) }));
  }
  /** The effect and share of this link's inputs on one output (a line each: length, then swing). */
  function effectCell(l, table, oi) {
    const lines = table.filter((q) => q.link.id === l.id).map((q) => {
      const p = q.per[oi];
      if (p.effect === null) return null;
      const what = q.kind === 'len' ? t('stack.eff.mm', { v: f(p.effect, 4) }) : t('stack.eff.deg', { v: f(p.effect, 4) });
      // i18n-ignore-next-line: a CSS custom property, not words
      return el('div', { dataset: { stkEffect: q.kind } }, what, ' ', el('span', { className: 'pc-stk-bar', style: `--share:${(p.share * 100).toFixed(1)}%` }, f(p.share * 100, 1) + ' %'));
    }).filter(Boolean);
    return el('td', { className: 'pc-stk-share' }, ...lines);
  }
  function linkRow(l, i, res, vec, fs, table, outs, turns) {
    const r = res.rows.find((x) => x.link.id === l.id);
    const srcOpts = [['typed', t('stack.source.typed')]];
    if (l.inst) {
      if (SU.generalTol(generalOf(l.inst), l.nominal)) srcOpts.push(['general', t('stack.source.general_v', { rule: SU.generalTol(generalOf(l.inst), l.nominal).rule })]);
      for (const n of notesOf(l.inst)) srcOpts.push(['gdt:' + n.id, t('stack.source.gdt_v', { what: gdtWords(n) })]);
    }
    const fst = fs.states.get(l.id);
    if (l.inst) {
      const part = ctx.partOf(l.inst);
      for (const c of SF.dimChoices(part)) { const m = measureOf(l.inst, c.id); const size = m && !m.lost && Number.isFinite(m.value) ? f(m.value, 4) : ''; srcOpts.push(['dim:' + c.id, t('stack.source.dim_v', { size, tol: SF.tolWords(c.up, c.lo) }).replace(/\s+/g, ' ').trim()]); }
      if (l.source === 'dim' && !srcOpts.some((o) => o[0] === 'dim:' + l.ref)) srcOpts.push(['dim:' + l.ref, t('stack.source.dim')]);
    }
    const srcVal = l.source === 'gdt' ? 'gdt:' + l.ref : l.source === 'general' ? 'general' : l.source === 'dim' ? 'dim:' + l.ref : 'typed';
    const markKey = !fst ? null : fst.state === 'gone' ? 'stack.follow.gone' : fst.state === 'lost' ? 'stack.follow.lost' : fst.sized ? 'stack.follow.mark' : 'stack.follow.mark_tol';
    const ed = (label, fn) => edit(label, (s) => { const x = s.links.find((y) => y.id === l.id); if (x) fn(x, s); });
    const removeCell = () => el('td', {}, btn('×', () => edit(t('stack.undo.remove'), (s) => { s.links = s.links.filter((y) => y.id !== l.id); }), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { title: t('stack.link.remove'), 'aria-label': t('stack.link.remove') }));
    const effects = () => (vec ? outs.map((o, oi) => effectCell(l, table, oi)) : [
      el('td', {}, r ? f(r.a, 4) : ''),
      // i18n-ignore-next-line: a CSS custom property, not words
      el('td', { className: 'pc-stk-share' }, r ? el('span', { className: 'pc-stk-bar', style: `--share:${(r.rssShare * 100).toFixed(1)}%` }, f(r.rssShare * 100, 1) + ' %') : '')]);
    if (l.turn) {
      const tn = (fn) => (v) => ed(t('stack.undo.edit'), (x) => fn(x.turn, v));
      return el('tr', { dataset: { stkLink: String(i), stkTurn: '1' } },
        el('td', { className: 'pc-stk-rank' }, r ? String(r.rank) : ''),
        el('td', {}, l.label || t('stack.turn.label')),
        el('td', {}, t('stack.kind.turn')),
        el('td', {}, num(l.turn.angle, tn((q, v) => { q.angle = Math.max(-360, Math.min(360, v)); }), { 'aria-label': t('stack.turn.nominal'), dataset: { stkNominal: String(i) } }), '°'),
        el('td', {}, num(l.turn.up, tn((q, v) => { q.up = Math.max(-180, Math.min(180, v)); q.lo = Math.min(q.lo, q.up); }), { 'aria-label': t('stack.col.up'), dataset: { stkUp: String(i) } }), '°'),
        el('td', {}, num(l.turn.lo, tn((q, v) => { q.lo = Math.max(-180, Math.min(180, v)); q.up = Math.max(q.up, q.lo); }), { 'aria-label': t('stack.col.lo'), dataset: { stkLo: String(i) } }), '°'),
        dirCell(l, i, ed),
        el('td', {}),
        el('td', {}, t('stack.source.typed')),
        ...effects(),
        removeCell());
    }
    return el('tr', { dataset: { stkLink: String(i) } },
      el('td', { className: 'pc-stk-rank' }, r ? String(r.rank) : ''),
      el('td', {}, l.label || ''),
      el('td', {}, select([['1', '+'], ['-1', '−']], String(l.sign), (v) => ed(t('stack.undo.edit'), (x) => { x.sign = +v; }), { 'aria-label': t('stack.col.sign') })),
      el('td', {}, num(l.nominal, (v) => ed(t('stack.undo.edit'), (x) => { x.nominal = Math.max(0, v); if (x.source === 'dim') { x.source = 'typed'; delete x.ref; } }), { min: 0, 'aria-label': t('stack.col.nominal'), dataset: { stkNominal: String(i) } })),
      el('td', {}, num(l.up, (v) => ed(t('stack.undo.edit'), (x) => { x.up = v; x.lo = Math.min(x.lo, v); x.source = 'typed'; delete x.ref; }), { 'aria-label': t('stack.col.up'), dataset: { stkUp: String(i) } })),
      el('td', {}, num(l.lo, (v) => ed(t('stack.undo.edit'), (x) => { x.lo = v; x.up = Math.max(x.up, v); x.source = 'typed'; delete x.ref; }), { 'aria-label': t('stack.col.lo'), dataset: { stkLo: String(i) } })),
      ...(vec ? [dirCell(l, i, ed), el('td', {}, num(l.ang ? (l.ang.up - l.ang.lo) / 2 : 0, (v) => ed(t('stack.undo.edit'), (x) => { if (v > 0) x.ang = { axis: x.ang?.axis || [0, 0, 1], up: v, lo: -v }; else delete x.ang; }), { min: 0, 'aria-label': t('stack.col.swing'), dataset: { stkSwing: String(i) } }))] : []),
      el('td', {}, select(srcOpts, srcVal, (v) => ed(t('stack.undo.edit'), (x) => setSource(x, v)), { 'aria-label': t('stack.col.source'), dataset: { stkSource: String(i) } }),
        ...(markKey ? [el('div', { className: 'pc-props-sub pc-stk-follow', dataset: { stkFollow: fst.state } }, t(markKey))] : [])),
      ...effects(),
      removeCell());
  }

  function render() {
    if (!st.active) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-stk', role: 'region', 'aria-label': t('stack.title'), 'data-stackup': '' }); ctx.stage.append(card); }
    card.classList.toggle('pc-stk-wide', !!cur() && SU.isVector(cur()));
    const s = cur();
    if (s) st.sel = s.id;
    const kids = [el('div', { className: 'pc-measure-head' }, el('strong', {}, t('stack.title')), btn(t('app.btn.close'), () => stop(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { stkClose: '1' } }))];
    const list = stacks();
    const row = [];
    if (list.length) row.push(select(list.map((x) => [x.id, x.name]), s?.id, (v) => { st.sel = v; render(); }, { 'aria-label': t('stack.which'), dataset: { stkWhich: '1' } }));
    row.push(btn(t('stack.new'), () => { commit(t('stack.undo.new'), (a) => { const n = { id: nextId(a.stackups, 's'), name: t('stack.default_name', { n: a.stackups.length + 1 }), dir: [1, 0, 0], spec: null, links: [] }; a.stackups.push(n); st.sel = n.id; }); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { stkNew: '1' } }));
    if (s) row.push(btn(t('stack.delete'), () => commit(t('stack.undo.delete'), (a) => { a.stackups = a.stackups.filter((x) => x.id !== s.id); st.sel = null; }), 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm'));
    kids.push(el('div', { className: 'pc-actions' }, ...row));
    // the chain
    const dirSel = select([['x', 'X'], ['y', 'Y'], ['z', 'Z'], ['face', t('stack.dir.face')], ['xy', t('stack.dir.xy')], ['xyz', t('stack.dir.xyz')]], st.dirKey, (v) => { st.dirKey = v; }, { dataset: { stkDir: '1' } });
    if (st.picking) {
      kids.push(el('p', { className: 'pc-props-sub', dataset: { stkPicking: '1' } }, t('stack.pick.help', { n: st.picks.length })),
        el('div', { className: 'pc-actions' }, btn(t('stack.pick.end'), () => endPick(true), 'pc-btn btn-plot btn-xs-cc is-primary pc-btn-sm', { dataset: { stkDone: '1' } }), btn(t('app.btn.cancel'), () => endPick(false), 'pc-btn btn-line btn-xs-cc pc-btn-sm')));
    } else kids.push(el('div', { className: 'pc-stk-row' }, labelled(t('stack.dir'), dirSel), btn(t(s?.links.length ? 'stack.pick.again' : 'stack.pick.start'), () => beginPick(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { stkPick: '1' }, title: t('stack.pick.title') })));
    if (s) {
      const fs = followed(s), S = fs.stack;
      const vec = SU.isVector(s), vres = vec ? SU.analyzeVector(S) : null;
      kids.push(el('div', { className: 'pc-stk-row' },
        labelled(t('stack.name'), (() => { const i = el('input', { type: 'text', className: 'pc-input', value: s.name, maxLength: SU.LIMITS.name, id: id() }); i.addEventListener('change', () => edit(t('stack.undo.edit'), (x) => { x.name = i.value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, SU.LIMITS.name) || x.name; })); return i; })()),
        ...(vec ? [] : [labelled(t('stack.spec.min'), num(s.spec?.min ?? NaN, (v) => edit(t('stack.undo.edit'), (x) => { x.spec = { ...(x.spec || {}), min: v }; }), { dataset: { stkMin: '1' }, value: Number.isFinite(s.spec?.min) ? f(s.spec.min) : '' })),
        labelled(t('stack.spec.max'), num(s.spec?.max ?? NaN, (v) => edit(t('stack.undo.edit'), (x) => { x.spec = { ...(x.spec || {}), max: v }; }), { dataset: { stkMax: '1' }, value: Number.isFinite(s.spec?.max) ? f(s.spec.max) : '' }))])));
      const res = vec ? (vres.outputs.find((o) => o.id === 'gap') || vres.outputs[0]) : SU.analyze(S);
      const turns = !!vres?.turns, table = vec ? SU.inputTable(S, vres) : null;
      const outName = (o) => (o.id === 'gap' ? t('stack.out.gap') : o.name);
      if (fs.changes.length) {
        const what = fs.changes.map((c) => (c.what === 'tol' ? t('stack.follow.what_tol', { label: c.label, was: SF.tolWords(c.was.up, c.was.lo), now: SF.tolWords(c.now.up, c.now.lo) }) : t('stack.follow.what_size', { label: c.label, was: f(c.was), now: f(c.now) }))).join('; ');
        const n = new Set(fs.changes.map((c) => c.link)).size;
        kids.push(el('div', { className: 'pc-stk-changes', role: 'status', dataset: { stkChanges: String(n) } },
          el('span', {}, t(n === 1 ? 'stack.follow.changed_one' : 'stack.follow.changed_many', { n, what })),
          btn(t('stack.follow.accept'), () => edit(t('stack.undo.accept'), () => {}), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { stkAccept: '1' } })));
      }
      if (s.links.length) {
        kids.push(el('div', { className: 'pc-stk-wrap' }, el('table', { className: 'pc-bom pc-stk-table' },
          el('thead', {}, el('tr', {}, ...['stack.col.rank', 'stack.col.link', 'stack.col.sign', 'stack.col.nominal', 'stack.col.up', 'stack.col.lo', ...(vec ? ['stack.col.dir', 'stack.col.swing'] : []), 'stack.col.source'].map((k) => el('th', {}, t(k))),
            ...(vec ? vres.outputs.map((o) => el('th', {}, t('stack.col.effect_of', { name: outName(o) }))) : [el('th', {}, t('stack.col.effect')), el('th', {}, t('stack.col.share'))]), el('th', {}, ''))),
          el('tbody', {}, ...S.links.map((l, i) => linkRow(l, i, res, vec, fs, table, vres?.outputs, turns))))));
      } else kids.push(el('p', { className: 'pc-props-sub' }, t('stack.empty')));
      kids.push(el('div', { className: 'pc-stk-row' }, btn(t('stack.link.add'), () => edit(t('stack.undo.add'), (x) => { x.links.push({ id: nextId(x.links, 'l'), label: t('stack.link.typed'), inst: null, sign: 1, nominal: 0, up: 0, lo: 0, sens: 1, source: 'typed', ...(SU.isVector(x) ? { dir: [1, 0, 0] } : {}) }); }), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { stkAdd: '1' } }),
        btn(t('stack.turn.add'), () => edit(t('stack.undo.turn'), addTurn), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { stkAddTurn: '1' } }),
        ...(turns ? [labelled(t('stack.margin'), num(s.margin ?? SU.MARGIN.def, (v) => edit(t('stack.undo.edit'), (x) => { x.margin = Math.min(SU.MARGIN.max, Math.max(SU.MARGIN.min, v)); }), { min: SU.MARGIN.min, max: SU.MARGIN.max, dataset: { stkMargin: '1' } }))] : [])));
      if (s.links.length && vec) {
        if (turns) {
          const end = el('dl', { className: 'pc-dl pc-measure-dl', dataset: { stkEnd: '1' } });
          end.append(el('dt', {}, t('stack.r.end')), el('dd', {}, t('stack.r.end_v', { x: f(vres.end[0]), y: f(vres.end[1]), z: f(vres.end[2]) })));
          kids.push(end);
        }
        const ranged = !turns && SU.hasAngles(S);
        const gRow = (g) => t('stack.r.guaranteed_v', { tol: f((g.max - g.min) / 2), min: f(g.min), max: f(g.max), margin: f(g.margin, 2) });
        for (const o of vres.outputs) {
          const oi = s.outputs ? s.outputs.findIndex((x) => x.id === o.id) : -1;
          const dl = el('dl', { className: 'pc-dl pc-measure-dl', dataset: { stkResult: o.id } });
          const add = (k, v) => dl.append(el('dt', {}, k), el('dd', {}, v));
          add(o.id === 'gap' ? t('stack.out.gap') : t('stack.r.along', { name: o.name }), f(o.nominal) + ' mm');
          if (Math.abs(o.mean - o.nominal) > 1e-9) add(t('stack.r.mean'), f(o.mean) + ' mm');
          if (turns) add(t('stack.r.guaranteed'), gRow(o.guaranteed));
          else add(t('stack.r.wc'), t('stack.r.range', { tol: f(o.wc.tol), min: f(o.wc.min), max: f(o.wc.max) }));
          if (ranged) add(t('stack.r.guaranteed'), gRow(SU.guaranteedRange(S, o.dir)));
          add(t(turns ? 'stack.r.rss_first' : 'stack.r.rss'), t('stack.r.range', { tol: f(o.rss.tol), min: f(o.rss.min), max: f(o.rss.max) }));
          if (o.spec) {
            add(t(turns ? 'stack.r.spec_g' : 'stack.r.spec_wc'), o.spec.wcOk ? t('stack.r.ok') : turns && !o.spec.wcOut ? t('stack.r.unproved') : t('stack.r.out'));
            add(t('stack.r.spec_rss'), t('stack.r.ppm', { ppm: o.spec.ppm < 0.01 ? '< 0.01' : f(o.spec.ppm, 2) }));
          }
          kids.push(dl);
          if (oi >= 0) kids.push(el('div', { className: 'pc-stk-row' },
            labelled(t('stack.spec.min'), num(s.outputs[oi].spec?.min ?? NaN, (v) => edit(t('stack.undo.edit'), (x) => { x.outputs[oi].spec = { ...(x.outputs[oi].spec || {}), min: v }; }), { dataset: { stkOutMin: o.id }, value: Number.isFinite(s.outputs[oi].spec?.min) ? f(s.outputs[oi].spec.min) : '' })),
            labelled(t('stack.spec.max'), num(s.outputs[oi].spec?.max ?? NaN, (v) => edit(t('stack.undo.edit'), (x) => { x.outputs[oi].spec = { ...(x.outputs[oi].spec || {}), max: v }; }), { dataset: { stkOutMax: o.id }, value: Number.isFinite(s.outputs[oi].spec?.max) ? f(s.outputs[oi].spec.max) : '' }))));
        }
        kids.push(el('p', { className: 'pc-props-sub' }, t(turns ? 'stack.r.note_turn' : 'stack.r.note_vector')),
          el('div', { className: 'pc-actions' }, btn(t('stack.csv'), () => ctx.download(SU.csvVector(S, vres, (i) => (i ? ctx.instName(i) : '')), t('stack.csv.file', { name: ctx.fileBase(), stack: s.name }), 'text/csv'), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { stkCsv: '1' } })));
      } else if (s.links.length) {
        const dl = el('dl', { className: 'pc-dl pc-measure-dl', dataset: { stkResult: '1' } });
        const add = (k, v) => dl.append(el('dt', {}, k), el('dd', {}, v));
        add(t('stack.r.nominal'), f(res.nominal) + ' mm');
        if (Math.abs(res.mean - res.nominal) > 1e-9) add(t('stack.r.mean'), f(res.mean) + ' mm');
        add(t('stack.r.wc'), t('stack.r.range', { tol: f(res.wc.tol), min: f(res.wc.min), max: f(res.wc.max) }));
        add(t('stack.r.rss'), t('stack.r.range', { tol: f(res.rss.tol), min: f(res.rss.min), max: f(res.rss.max) }));
        if (res.spec) {
          add(t('stack.r.spec_wc'), res.spec.wcOk ? t('stack.r.ok') : t('stack.r.out'));
          add(t('stack.r.spec_rss'), t('stack.r.ppm', { ppm: res.spec.ppm < 0.01 ? '< 0.01' : f(res.spec.ppm, 2) }));
        }
        kids.push(dl, el('p', { className: 'pc-props-sub' }, t('stack.r.note')),
          el('div', { className: 'pc-actions' }, btn(t('stack.csv'), () => ctx.download(SU.csv(S, res, (i) => (i ? ctx.instName(i) : '')), t('stack.csv.file', { name: ctx.fileBase(), stack: s.name }), 'text/csv'), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { stkCsv: '1' } })));
      }
    }
    card.replaceChildren(...kids);
  }

  return {
    get active() { return st.active; }, get picking() { return st.picking || !!st.dirPick; },
    start, stop, toggle, pick, keydown, refresh: render,
  };
}
