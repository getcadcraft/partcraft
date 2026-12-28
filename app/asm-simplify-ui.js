/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-simplify-ui.js — 0.14 MW.154: Assembly › Simplified copy. A card over the stage that saves the outside of an assembly as STL, 3MF or
 * faceted STEP. The work is asm-simplify.js (Node-tested). The card only reads: no undo step, the file is not marked as changed, and what is
 * chosen on the card is kept for this session only. "New part" (0.15 MW.883) writes the joined solid into a part file of its own, saved the
 * way Save body as a part saves (fixedbody-ui.js), and asks whether to open it.
 *
 *   createSimplify(ctx) → { active, open(), close(), toggle(), refresh(), offer(inAssembly) }
 *   ctx = { el, btn, check, numInput, stage, status(msg, keep), asm() (null outside assembly mode), builds(), world(), M(),
 *           rebuild() → Promise, select(instId), download(data, name, type) (the app's own), fileBase(),
 *           save(data, name) → the file host's answer, ask(dialog) → key, open(text, name, target) }
 */
import { meshUnitPref } from './export-mesh.js';   // 0.16 MW.1714: the unit of mesh files
import * as SP from './asm-simplify.js';
import { outSet } from './asm-out.js';
import { regenerate } from './kernel.js';
import { toJSON } from './part.js';
import { MAX_TRIS } from './meshimport.js';
import { stlBinary, threeMf, stepFaceted } from './export.js';
import { inStepUnit } from './step-unit.js';   // MW.1740
import { applyMat, fmt } from './vec.js';
import { t } from './i18n.js';
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit

const MAX_LISTED = 300;
const GREY = '#9aa0a6';

/** The copies that are shown, each with its triangles where it stands. A mirrored placement turns the triangles round again. */
export function readInstances(asm, builds, world) {
  const out = [], gone = outSet(asm);
  for (const i of asm.instances) {
    if (i.hidden || gone.has(i.id)) continue;
    const mesh = builds.get(i.part)?.mesh;
    if (!mesh?.indices?.length) continue;
    const m = world.get(i.id) || i.place, P = mesh.positions, positions = new Float64Array(P.length);
    for (let v = 0; v < P.length; v += 3) { const q = applyMat(m, [P[v], P[v + 1], P[v + 2]]); positions[v] = q[0]; positions[v + 1] = q[1]; positions[v + 2] = q[2]; }
    const indices = Uint32Array.from(mesh.indices);
    const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
    if (det < 0) for (let k = 0; k < indices.length; k += 3) { const a = indices[k + 1]; indices[k + 1] = indices[k + 2]; indices[k + 2] = a; }
    out.push({ id: i.id, partId: i.part, name: i.name, color: i.color || null, positions, indices });
  }
  return out;
}

function merged(pieces) {
  const positions = new Float64Array(pieces.reduce((s, p) => s + p.positions.length, 0)), indices = new Uint32Array(pieces.reduce((s, p) => s + p.indices.length, 0));
  let nv = 0, ni = 0;
  for (const p of pieces) {
    positions.set(p.positions, nv * 3);
    for (let k = 0; k < p.indices.length; k++) indices[ni + k] = p.indices[k] + nv;
    nv += p.positions.length / 3; ni += p.indices.length;
  }
  return { positions, indices };
}

export function createSimplify(ctx) {
  const { el, btn, check, numInput } = ctx;
  const opt = { hidden: true, small: false, smallerThan: 5, hollows: true, solid: false, keep: true };
  const st = { active: false, busy: false, res: null, sig: '', refused: null, stale: false, run: 0, making: false };
  let card = null, unregister = null;

  /** The copies the card works on: not hidden, and not left out of the assembly by its configuration table. */
  const copies = () => { const a = ctx.asm(); if (!a) return []; const gone = outSet(a); return a.instances.filter((i) => !i.hidden && !gone.has(i.id)); };
  const unloaded = () => copies().filter((i) => i.unloaded && !ctx.builds().get(i.part)?.mesh?.indices?.length).map((i) => i.name);
  const unbuilt = () => { const a = ctx.asm(), b = ctx.builds(); return a ? [...new Set(copies().filter((i) => b.get(i.part)?.src !== a.parts[i.part]?.part).map((i) => i.part))] : []; };
  const failed = () => { const a = ctx.asm(), b = ctx.builds(); return a ? [...new Set(copies().filter((i) => b.has(i.part) && !b.get(i.part).mesh?.indices?.length).map((i) => a.parts[i.part]?.name || i.name))] : []; };
  /** What the result was worked out from: when this changes under the card, the result is dropped. */
  const signature = () => {
    const a = ctx.asm(), b = ctx.builds(), w = ctx.world();
    if (!a) return '';
    return copies().map((i) => [i.id, i.name, i.color || '', (w.get(i.id) || i.place).map((x) => Math.round(x * 1e6)).join(','), b.get(i.part)?.mesh?.indices?.length || 0, JSON.stringify(a.parts[i.part]?.part || null).length].join(':')).join(';');
  };
  const forget = () => { st.res = null; st.refused = null; st.stale = false; st.run++; st.busy = false; };

  function open() {
    if (!ctx.asm()) { ctx.status(t('asm.simp.needs_asm'), true); return; }
    st.active = true; if (st.res && st.sig !== signature()) forget(); render();
  }
  function close() { st.active = false; st.run++; st.busy = false; card?.remove(); card = null; }
  const toggle = () => (st.active ? close() : open());
  /** Called after the assembly is shown again: closes when the assembly is gone, drops a result that no longer fits. */
  function refresh() {
    if (!st.active) return;
    if (!ctx.asm()) { close(); return; }
    if ((st.res || st.busy) && st.sig !== signature()) { forget(); st.stale = true; }
    render();
  }

  async function workOut() {
    if (st.busy || !ctx.asm() || unbuilt().length) return;
    const run = ++st.run;
    st.busy = true; st.res = null; st.refused = null; st.stale = false; st.sig = signature(); render();
    ctx.status(t('asm.simp.working'), true);
    await new Promise((r) => setTimeout(r, 30));
    if (run !== st.run) return;
    const instances = readInstances(ctx.asm(), ctx.builds(), ctx.world());
    const steps = SP.simplifySteps(instances, { hidden: opt.hidden, smallerThan: opt.small ? opt.smallerThan : 0, hollows: opt.hollows });
    let s = steps.next(), last = performance.now();
    while (!s.done) {
      if (performance.now() - last > 50) { await new Promise((r) => setTimeout(r, 0)); if (run !== st.run) return; last = performance.now(); }
      s = steps.next();
    }
    st.res = s.value; st.busy = false;
    if (opt.solid) join();
    render();
    ctx.status(st.refused || t('asm.simp.done', { out: st.res.left.length, all: st.res.stats.partsBefore }), !!st.refused);
  }

  /** The kept parts joined (once per result): null, or in words why they do not join. */
  function solidRefusal(res) {
    if (!res.solid) res.solid = SP.joined(ctx.M(), res.kept, { hollows: opt.hollows });
    if (res.solid.ok) return null;
    return res.solid.names.length ? t('asm.simp.not_solid', { names: res.solid.names.join(', ') }) : t('asm.simp.join_failed');
  }
  /** One closed solid, or the choice goes back with the names of the parts that are not closed. */
  function join() {
    const res = st.res;
    if (!res || !res.kept.length) return;
    st.refused = solidRefusal(res);
    if (st.refused) opt.solid = false;
  }

  /** 0.15 MW.883: the shown parts as one body of a new part file. A part without a closed shape: its name, and no file. */
  async function makePart() {
    const res = st.res, a = ctx.asm();
    if (!a || !res?.kept.length || st.making) return;
    const refuse = (text) => { st.refused = text; render(); ctx.status(text, true); };
    const bare = copies().filter((i) => !ctx.builds().get(i.part)?.mesh?.indices?.length).map((i) => i.name);
    if (bare.length) { refuse(t('asm.simp.no_shape', { names: bare.join(', ') })); return; }
    st.refused = null;
    const why = solidRefusal(res);
    if (why) { refuse(why); return; }
    const solid = res.solid;
    if (solid.mesh.indices.length / 3 > MAX_TRIS) { refuse(t('asm.simp.part_too_big')); return; }
    const whole = a.name || ctx.fileBase() || 'assembly';
    const part = SP.solidPart(solid, { name: whole, sizeUnits: a.sizeUnits, ownUnit: a.ownUnit, measureUnits: a.measureUnits });
    // the file is written only when the part builds, with the volume of the joined solid
    const built = regenerate(part, ctx.M());
    if (![...built.results.values()].every((r) => r.status === 'ok') || !(Math.abs((built.stats?.volume ?? 0) - solid.volume) <= 1e-3 * solid.volume)) { refuse(t('asm.simp.join_failed')); return; }
    const data = toJSON(part), name = (whole.replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) || 'assembly') + '.partcraft.json';   // i18n-ignore: a file name
    st.making = true; render();
    try {
      const r = await ctx.save(data, name);
      if (!r.ok) { if (!r.cancelled) ctx.status(t('app.file.save_failed', { error: String(r.error?.message || r.error || '') }), true); return; }
      const file = r.path || r.name || name;
      const said = solid.pieces > 1 ? t('asm.simp.part_saved_pieces', { file, n: solid.pieces }) : t('asm.simp.part_saved', { file });
      ctx.status(said, true);
      const ch = await ctx.ask({ title: t('asm.simp.new_part'), text: said + ' ' + t('asm.simp.part_open_ask'),
        buttons: [['cancel', t('asm.simp.part_stay'), 'pc-btn btn-line btn-xs-cc'], ['open', t('asm.simp.part_open'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (ch === 'open') { await ctx.open(data, r.name || name, r.target || null); if (!ctx.asm()) ctx.status(said, true); }
    } finally { st.making = false; render(); }
  }

  const pieces = () => {
    const res = st.res, whole = (ctx.asm()?.name || ctx.fileBase() || 'assembly');
    if (opt.solid && res.solid?.ok) return [{ name: opt.keep ? whole : t('asm.simp.part_n', { n: 1 }), color: opt.keep ? null : GREY, ...res.solid.mesh }];
    return res.kept.map((k, n) => ({ name: opt.keep ? k.name : t('asm.simp.part_n', { n: n + 1 }), color: opt.keep ? k.color : GREY, positions: k.positions, indices: k.indices }));
  };

  function save(kind) {
    if (!st.res?.kept.length) return;
    // with names off, the file keeps nothing of the assembly's own names but the file name the person sees
    const base = (ctx.asm()?.name || ctx.fileBase() || 'assembly').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_') + '-simplified';
    const title = opt.keep ? base : 'simplified';   // i18n-ignore: written inside the file
    const list = pieces(), file = base + '.' + (kind === 'step' ? 'step' : kind);
    if (kind === 'stl') ctx.download(stlBinary(merged(list), title, { unit: meshUnitPref.get() }), file, 'model/stl');
    else if (kind === '3mf') ctx.download(threeMf(null, title, { objects: list, unit: meshUnitPref.get() }), file, 'model/3mf');
    else ctx.download(inStepUnit(stepFaceted(null, title, { solids: list }).text, ctx.asm()), file, 'model/step');
    ctx.status(t('asm.simp.saved', { file }));
  }

  const size = (box) => (box ? box.size.map((x) => fmt(x, 2)).join(' × ') : '–');

  function results() {
    const { stats: s, left, kept, solid } = st.res, rows = [];
    const dl = el('dl', { className: 'pc-measure-dl pc-simp-dl', dataset: { simpFigures: '1' } });
    const row = (key, value, name) => dl.append(el('dt', {}, t(key)), el('dd', { dataset: { simpFig: name } }, value));
    row('asm.simp.fig.parts', `${s.partsBefore} → ${s.partsAfter}`, 'parts');
    row('asm.simp.fig.tris', `${s.trisBefore} → ${opt.solid && solid?.ok ? solid.mesh.indices.length / 3 : s.trisAfter}`, 'tris');
    row('asm.simp.fig.size_before', PU.say(t, 'asm.simp.mm', { v: size(s.bboxBefore) }, { v: 'len' }), 'before');
    row('asm.simp.fig.size_after', s.bboxAfter ? PU.say(t, 'asm.simp.mm', { v: size(s.bboxAfter) }, { v: 'len' }) : '–', 'after');
    rows.push(dl);
    const p = (text, name) => rows.push(el('p', { className: 'pc-simp-line', dataset: { simpLine: name } }, text));
    if (s.bboxBefore && s.bboxAfter) {
      const d = s.bboxBefore.size.map((x, k) => x - s.bboxAfter.size[k]);
      if (d.every((x) => Math.abs(x) < 1e-3)) p(t('asm.simp.size_same'), 'same');
      else p(PU.say(t, 'asm.simp.size_changed', { v: d.map((x) => fmt(x, 2)).join(' × ') }, { v: 'len' }), 'changed');
    }
    if (s.looked) p(PU.say(t, 'asm.simp.resolves', { v: fmt(s.resolves, s.resolves < 0.1 ? 4 : 2) }, { v: 'len' }), 'resolves');
    if (s.hollows || (opt.solid && solid?.hollows)) p(t('asm.simp.hollows_n', { n: s.hollows + (opt.solid && solid?.ok ? solid.hollows : 0) }), 'hollows');
    if (s.open) p(t('asm.simp.open_n', { n: s.open }), 'open');
    if (opt.solid && solid?.ok) p(solid.pieces > 1 ? t('asm.simp.solid_pieces', { n: solid.pieces }) : t('asm.simp.solid_one'), 'solid');
    rows.push(el('h4', { className: 'pc-asl-h' }, t('asm.simp.left', { n: left.length })));
    if (left.length) {
      rows.push(el('ul', { className: 'pc-simp-list', dataset: { simpLeft: '1' } }, ...left.slice(0, MAX_LISTED).map((l) => el('li', { dataset: { simpWhy: l.why } },
        btn(l.name, () => ctx.select(l.id), 'pc-btn btn-line btn-xs-cc pc-btn-sm pc-asl-pick', { dataset: { simpPick: l.id }, title: t('asm.simp.select') }), ' ', el('span', {}, t('asm.simp.why.' + l.why))))));
      if (left.length > MAX_LISTED) rows.push(el('p', { className: 'pc-simp-line' }, t('asm.simp.more', { n: left.length - MAX_LISTED })));
    } else rows.push(el('p', { className: 'pc-simp-line' }, t('asm.simp.left_none')));
    if (kept.length) {
      rows.push(el('h4', { className: 'pc-asl-h' }, t('asm.simp.save')), el('div', { className: 'pc-actions' },
        ...[['stl', 'STL'], ['3mf', '3MF'], ['step', t('asm.simp.step')]].map(([k, label]) => btn(label, () => save(k), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { simpSave: k } })),
        btn(t('asm.simp.new_part'), () => makePart(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { disabled: st.making, dataset: { simpSave: 'part' } })),
      el('p', { className: 'pc-simp-line' }, t('asm.simp.formats')),
      el('p', { className: 'pc-simp-line', dataset: { simpLine: 'newpart' } }, t('asm.simp.part_note')));
    } else rows.push(el('p', { className: 'pc-simp-line' }, t('asm.simp.nothing_left')));
    return rows;
  }

  function render() {
    if (!st.active) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-stk pc-simp', role: 'region', 'aria-label': t('asm.simp.title'), 'data-asm-simplify': '' }); ctx.stage.append(card); }
    const top = card.scrollTop;
    const tick = (name, key, extra) => { const l = check(t('asm.simp.' + key), opt[name], (v) => { opt[name] = v; if (name !== 'keep') forget(); render(); }); l.querySelector('input').dataset.simpOpt = name; if (extra) l.querySelector('input').disabled = true; return l; };
    const kids = [el('div', { className: 'pc-measure-head' }, el('strong', {}, t('asm.simp.title')), btn(t('app.btn.close'), () => close(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { simpClose: '1' } })),
      el('p', { className: 'pc-simp-line', dataset: { simpNote: '1' } }, t('asm.simp.note_facets') + ' ' + t('asm.simp.note_gap'))];
    const len = numInput(opt.smallerThan, (v) => { opt.smallerThan = v; if (opt.small) forget(); render(); }, { min: 0, max: 1e7 });
    len.dataset.simpOpt = 'smallerThan';
    len.setAttribute('aria-label', PU.words(t('asm.simp.smaller_len')));
    len.disabled = !opt.small;
    const sel = el('select', { className: 'pc-select pc-select-sm', dataset: { simpResult: '1' } },
      el('option', { value: 'parts', selected: !opt.solid }, t('asm.simp.result.parts')), el('option', { value: 'solid', selected: opt.solid }, t('asm.simp.result.solid')));
    sel.addEventListener('change', () => { opt.solid = sel.value === 'solid'; st.refused = null; if (opt.solid) join(); render(); if (st.refused) ctx.status(st.refused, true); });
    kids.push(el('div', { className: 'pc-simp-opts' },
      tick('hidden', 'opt.hidden'),
      el('div', { className: 'pc-simp-row' }, tick('small', 'opt.small'), len, el('span', {}, 'mm')),
      tick('hollows', 'opt.hollows'),
      el('label', { className: 'pc-simp-row' }, el('span', {}, t('asm.simp.result')), sel),
      tick('keep', 'opt.keep', opt.solid)));
    const waiting = unbuilt(), broken = failed();
    if (waiting.length) kids.push(el('p', { className: 'pc-simp-line', dataset: { simpUnbuilt: '1' } }, t('asm.simp.unbuilt', { n: waiting.length })), el('div', { className: 'pc-actions' }, btn(t('asm.simp.build'), async () => { await ctx.rebuild(); render(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { simpBuild: '1' } })));
    const out = unloaded();
    if (out.length) kids.push(el('p', { className: 'pc-simp-line', dataset: { simpUnloaded: '1' } }, t('asm.simp.no_shape', { names: out.join(', ') })));
    if (broken.length) kids.push(el('p', { className: 'pc-simp-line', dataset: { simpFailed: '1' } }, t('asm.simp.failed', { names: broken.join(', ') })));
    if (copies().length < (ctx.asm()?.instances.length || 0)) kids.push(el('p', { className: 'pc-simp-line', dataset: { simpHidden: '1' } }, t('asm.simp.hidden_copies', { n: ctx.asm().instances.length - copies().length })));
    kids.push(el('div', { className: 'pc-actions' }, btn(t('asm.simp.work'), () => workOut(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { disabled: st.busy || !!waiting.length || !copies().length, dataset: { simpWork: '1' } })));
    if (st.busy) kids.push(el('p', { className: 'pc-simp-line', role: 'status', dataset: { simpBusy: '1' } }, t('asm.simp.working')));
    if (st.stale) kids.push(el('p', { className: 'pc-simp-line', role: 'status', dataset: { simpStale: '1' } }, t('asm.simp.stale')));
    if (st.refused) kids.push(el('p', { className: 'pc-simp-line pc-simp-refused', role: 'alert', dataset: { simpRefused: '1' } }, st.refused));
    if (st.res) kids.push(...results());
    card.replaceChildren(...kids);
    card.scrollTop = top;
  }

  /** The command search: listed (with its search words) while an assembly is open, taken out again when it is not. */
  function offer(inAssembly) {
    if (inAssembly && !unregister && window.ccPalette?.register) unregister = window.ccPalette.register([{ id: 'partcraft-asm-simplify', label: t('asm.simp.title'), group: t('asm.simp.group'), keywords: t('asm.simp.keywords'), run: () => open() }]);
    else if (!inAssembly) { if (unregister) { try { unregister(); } catch { /* the palette went away */ } unregister = null; } if (st.active) close(); forget(); }
  }

  return { get active() { return st.active; }, open, close, toggle, refresh, offer };
}
