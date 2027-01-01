/* SPDX-License-Identifier: Apache-2.0 */
/**
 * path-pick-ui.js — MW.1571: "Pick sketch curves" for the path fields of Sweep (path, guide), Pipe, Loft (guide rails,
 * centerline), Path pattern and Deform along a curve. One slot: while it is on, a click on a sketch curve in the view adds
 * its tangent run (or the one curve), a click on a curve of the path takes it out (Shift: its run), a double-click takes
 * the whole chain, and a click on a sketch in the tree takes the whole sketch. The items are written by path-runs.js.
 */
import { t } from './i18n.js';
import * as P from './part.js';
import * as V from './vec.js';
import * as R from './path-runs.js';
import { sectionOf3, loopAround, flatLoop } from './loft-section3.js';   // MW.1716
import { loft3Words } from './loft-section3-words.js';

const KEYS = { sweep: ['path', 'guide'], pipe: ['path'], loft: ['sections', 'rails', 'centerline'], pathpattern: ['path'], deform: ['curve'], weld: ['along'] };
const SPACE = new Set(['sweep.path', 'pipe.path', 'loft.centerline', 'loft.sections', 'loft.rails', 'weld.along']);   // fields whose builder takes a 3D sketch
const CHAIN = 'partcraft.tangentChain';
const DOUBLE_MS = 700;

export function installPathPick(host) {
  const { el } = host;
  let slot = null;   // { id, key }
  let last = null;   // the click before: { x, y, at, items } so that a double-click starts from what was there
  let tangent = true;
  try { tangent = localStorage.getItem(CHAIN) !== '0'; } catch { /* no storage: on */ }

  const feature = (id) => P.featureById(host.part, id);
  const sketchData = (g) => (!g ? null : g.type === 'sketch' ? g.sketch : g.type === 'sketch3d' ? host.regen?.results.get(g.id)?.sketch3d || g.sketch3d : null);
  const itemsOf = (f, key) => f[key] || [];
  const before = (f) => host.part.features.slice(0, P.indexOf(host.part, f.id));
  /** May curves of sketch g go into field `key` of feature f? */
  function eligible(f, key, g) {
    if (!g || (g.type !== 'sketch' && !(g.type === 'sketch3d' && SPACE.has(f.type + '.' + key))) || !before(f).includes(g)) return false;
    const names = (list) => (list || []).some((x) => x.sketch === g.id);
    if (f.type === 'sweep') return g.id !== f.sketch && (key === 'path' ? !names(f.guide) : !names(f.path));
    if (f.type === 'loft') {
      if (key === 'sections') return g.type === 'sketch3d';   // MW.1716: one flat loop to a section; checked per curve
      // MW.1716: one 3D sketch may hold sections and the centerline: the curves are told apart, not the sketches
      if (g.type === 'sketch3d') return true;
      return !f.sections.some((s) => s.sketch === g.id) && (key === 'rails' ? !names(f.centerline) : !names(f.rails));
    }
    return true;
  }
  /** MW.1716: the curves of sketch `sid` that are sections of this loft, or its centerline. */
  function sectionCurves(f, sid) {
    const out = new Set(), sk = sketchData(feature(sid));
    for (const s of f.sections || []) if (s.sketch === sid && sk) for (const i of s.entities || flatLoop(sk) || []) out.add(i);
    return out;
  }
  function centerCurves(f, sid, key = 'centerline') {
    const sk = sketchData(feature(sid));
    return new Set(sk && (f[key] || []).some((x) => x.sketch === sid) ? R.picked(f[key], sid, sk).ids : []);
  }
  /** MW.1716: the curves of a 3D sketch that another part of this loft already uses (field `key` is being picked). */
  function inUse(f, key, sid) {
    const out = sectionCurves(f, sid), other = key === 'rails' ? 'centerline' : 'rails';
    for (const i of centerCurves(f, sid, other)) out.add(i);
    return out;
  }
  /** MW.1716: a click on a curve of a 3D sketch adds the closed loop it belongs to as a section. */
  function takeLoop(f, g, id) {
    const sk = sketchData(g), center = centerCurves(f, g.id), used = sectionCurves(f, g.id);
    for (const i of centerCurves(f, g.id, 'rails')) center.add(i);
    if (used.has(id) || center.has(id)) { host.status(loft3Words('ui.design.loft3.used', { name: g.name }), true); return; }
    const free = (l) => (l || []).filter((e) => !center.has(e.id));
    const rest = { ...sk, lines: free(sk.lines), splines: free(sk.splines), arcs: free(sk.arcs), circles: free(sk.circles), blends: free(sk.blends), meets: free(sk.meets) };
    const ids = loopAround(rest, id) || [id], made = sectionOf3(sk, ids);
    if (made.refusal) { host.status(loft3Words('model.loft3.' + made.refusal.code, { name: g.name, ...made.refusal.vars }), true); return; }
    host.setFeature(f.id, loft3Words('ui.design.loft3.undo'), (h) => { h.sections = [...h.sections, { sketch: g.id, entities: made.ids }]; });
    host.status(loft3Words('ui.design.loft3.added', { name: g.name, n: made.ids.length }), true);
  }
  function live() {
    if (!slot) return null;
    const f = feature(slot.id);
    if (!f || host.sel?.kind !== 'feature' || host.sel.id !== slot.id || !host.inModel || host.otherSlot) { slot = null; return null; }
    return f;
  }
  const redraw = () => host.renderProps();
  function arm(f, key) {
    if (live()?.id === f.id && slot.key === key) { slot = null; host.status(''); redraw(); return; }
    host.dropOtherSlots();
    slot = { id: f.id, key }; last = null;
    redraw();
    host.status(key === 'sections' ? loft3Words('ui.design.loft3.armed', { name: f.name }) : t('pathpick.armed', { name: f.name }), true);
    host.focusStage();
  }
  function cancel() {
    if (!live()) return false;
    slot = null; redraw(); host.status(t('pathpick.cancelled'));
    return true;
  }
  function put(f, key, items) {
    host.setFeature(f.id, t('pathpick.undo'), (g) => {
      // a path pattern takes a Surfaces curve or sketches, not both
      const list = f.type === 'pathpattern' && items.some((x) => x.sketch) ? items.filter((x) => x.curve === undefined) : items;
      if (list.length) g[key] = list; else if (key === 'guide') g.guide = null; else if (key === 'rails' || key === 'centerline') delete g[key]; else g[key] = [];
    });
  }
  const where = (p) => p.map((v) => +v.toFixed(3)).join(', ');
  const count = (f, key, sid) => R.picked(itemsOf(f, key), sid, sketchData(feature(sid)));

  function hitAt(f, key, e) {
    const h = host.view.curveAt(e.clientX, e.clientY, 10, (sid) => eligible(f, key, feature(sid)));
    return h && sketchData(feature(h.sketch)) ? h : null;
  }
  /** A click in the view while the slot is on (true = taken). */
  function onPick(e) {
    const f = live();
    if (!f || !e) return false;
    const { key } = slot, hit = hitAt(f, key, e);
    if (!hit) { host.status(key === 'sections' ? loft3Words('ui.design.loft3.nothing') : t('pathpick.nothing'), true); return true; }
    if (key === 'sections') { takeLoop(f, feature(hit.sketch), hit.id); return true; }
    if (f.type === 'loft' && feature(hit.sketch).type === 'sketch3d' && inUse(f, key, hit.sketch).has(hit.id)) { host.status(loft3Words('ui.design.loft3.used', { name: feature(hit.sketch).name }), true); return true; }
    const g = feature(hit.sketch), sk = sketchData(g), items = itemsOf(f, key), now = R.picked(items, g.id, sk);
    const again = last && e.timeStamp - last.at < DOUBLE_MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) <= 6;
    last = { x: e.clientX, y: e.clientY, at: e.timeStamp, items: again ? last.items : JSON.parse(JSON.stringify(items)) };
    let next, run = null;
    if (now.there && now.ids.includes(hit.id)) {
      next = R.withCurves(items, g.id, sk, [], e.shiftKey ? R.tangentRun(sk, hit.id).ids : [hit.id]);
    } else {
      run = tangent ? R.tangentRun(sk, hit.id) : { ids: [hit.id], branch: [] };
      next = R.withCurves(items, g.id, sk, run.ids);
    }
    put(f, key, next);
    said(g, next, sk, run);
    return true;
  }
  function said(g, items, sk, run) {
    const n = R.picked(items, g.id, sk);
    let words = !n.there ? t('pathpick.emptied', { sketch: g.name }) : n.whole ? t('pathpick.whole', { sketch: g.name }) : t('pathpick.some_of', { sketch: g.name, n: n.ids.length, total: n.total });
    if (run?.branch.length) words += ' ' + t('pathpick.branch_stop', { at: where(run.branch[0]) });
    host.status(words, true);
  }
  /** A double-click in the view: the whole chain, from what was there before its two clicks (true = taken). */
  function dblclick(e) {
    const f = live();
    if (!f) return false;
    const { key } = slot, hit = hitAt(f, key, e);
    if (!hit || key === 'sections') return true;   // MW.1716: the first click of the two has taken the loop
    const g = feature(hit.sketch), sk = sketchData(g), base = last?.items ?? itemsOf(f, key), run = R.wholeChain(sk, hit.id);
    const next = R.withCurves(base, g.id, sk, run.ids);
    last = null;
    put(f, key, next);
    said(g, next, sk, run);
    return true;
  }
  /** A click on a step in the tree while the slot is on: a sketch goes in whole (true = taken). */
  function treeRow(id) {
    const f = live(), g = f && feature(id);
    if (!g || (g.type !== 'sketch' && g.type !== 'sketch3d')) return false;
    const { key } = slot;
    if (!eligible(f, key, g)) { host.status(t('pathpick.not_here', { sketch: g.name }), true); return true; }
    if (key === 'sections') {   // MW.1716: a 3D sketch that is one flat closed loop goes in whole
      const ids = flatLoop(sketchData(g));
      if (ids) takeLoop(f, g, ids[0]); else host.status(t('pathpick.not_here', { sketch: g.name }), true);
      return true;
    }
    if (f.type === 'loft' && g.type === 'sketch3d' && inUse(f, key, g.id).size) {   // the curves the rest of the loft left over
      const used = inUse(f, key, g.id), ids = R.usableIds(sketchData(g)).filter((i) => !used.has(i));
      if (!ids.length) { host.status(loft3Words('ui.design.loft3.used', { name: g.name }), true); return true; }
      put(f, key, [{ sketch: g.id, entities: R.orderIds(sketchData(g), ids) }]);
      host.status(t('pathpick.some_of', { sketch: g.name, n: ids.length, total: R.usableIds(sketchData(g)).length }), true);
      return true;
    }
    const items = [...itemsOf(f, key)], at = items.findIndex((x) => x.sketch === g.id), rest = items.filter((x) => x.sketch !== g.id);
    rest.splice(at < 0 ? rest.length : at, 0, { sketch: g.id });
    put(f, key, rest);
    host.status(t('pathpick.whole', { sketch: g.name }), true);
    return true;
  }

  // ---------------------------------------------------------------- the panel
  /** "Sketch2" or "Sketch2, 3 curves" for a list whose value is a sketch. */
  function optionName(f, key, g) {
    const sk = sketchData(g), n = sk && R.picked(itemsOf(f, key), g.id, sk);
    return !n?.there || n.whole ? g.name : t(n.ids.length === 1 ? 'pathpick.named_one' : 'pathpick.named', { sketch: g.name, n: n.ids.length });
  }
  /** A tick box of a whole sketch shows a part of it as a half tick. */
  function halfTick(f, key, g, label) {
    const sk = sketchData(g), n = sk && R.picked(itemsOf(f, key), g.id, sk), box = label.querySelector('input');
    if (n?.there && !n.whole) { box.indeterminate = true; box.dataset.part = '1'; }
    return label;
  }
  /** The curves of a field's sketch items in model space, for the join check. */
  function worldCurves(f, key) {
    const out = [];
    for (const item of itemsOf(f, key)) {
      if (!item.sketch) return null;   // edges or Surfaces curves in the path too: the builder says what does not join
      const g = feature(item.sketch), sk = sketchData(g), fr = g?.type === 'sketch' ? host.regen?.frames.get(g.id) : null;
      if (!sk || (g.type === 'sketch' && !fr)) return null;
      const n = R.picked([item], g.id, sk), want = new Set(n.ids);
      for (const c of R.describe(sk)) if (want.has(c.id)) out.push({ ...c, ends: fr ? c.ends.map((p) => V.toWorld(fr, p[0], p[1])) : c.ends });
    }
    return out;
  }
  function problems(f, key) {
    const notes = [], curves = worldCurves(f, key);
    if (curves?.length) {
      const c = R.checkPath(curves);
      // guide rails are one chain to a guide: a gap starts the next guide, a branch is still refused
      if (c.branch) notes.push(t('pathpick.branch', { at: where(c.branch) }));
      else if (c.parts > 1 && key !== 'rails') notes.push(c.gap ? t('pathpick.gap', { a: where(c.gap[0]), b: where(c.gap[1]) }) : t('pathpick.parts', { n: c.parts }));
      const kinds = curves.filter((x) => x.kind === 'ellipse' || x.kind === 'conic' || x.kind === 'spline');
      if (kinds.length && f.type === 'pathpattern') notes.push(t('pathpick.pattern_spline'));
      else if (kinds.length && host.useExact && (key === 'path' || key === 'guide')) notes.push(t('pathpick.dev_spline'));
    }
    return notes;
  }
  /** The part of a panel for one field: the pieces that are sketches, the Pick button, the Tangent chain tick. */
  function block(f, key, { list = true } = {}) {   // MW.1690: a panel that lists the curves itself leaves the items out
    const armed = live()?.id === f.id && slot.key === key;
    const rows = itemsOf(f, key).map((item, i) => {
      if (!item.sketch) return null;
      const g = feature(item.sketch), sk = sketchData(g), n = sk && R.picked([item], g.id, sk);
      const words = !n ? t('pathpick.lost') : n.whole ? t('pathpick.item_all', { sketch: g.name }) : t('pathpick.item_some', { sketch: g.name, n: n.ids.length, total: n.total });
      const gone = n?.gone ? el('span', { className: 'pc-note', dataset: { pathGone: String(n.gone) } }, ' ' + (n.gone === 1 ? t('pathpick.gone_one') : t('pathpick.gone_many', { n: n.gone }))) : null;
      const x = host.btn('×', () => put(f, key, itemsOf(feature(f.id), key).filter((_, j) => j !== i)), 'pc-linkbtn', { 'aria-label': t('pathpick.remove', { sketch: g?.name || '' }), dataset: { pathRemove: String(i) } });
      return el('li', { dataset: { pathItem: item.sketch } }, el('span', { className: 'grow' }, words, gone), x);
    }).filter(Boolean);
    const button = host.btn(armed ? t('pathpick.picking') : t('pathpick.button'), () => arm(f, key), armed ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { curveSlot: key } });
    const chain = host.check(t('pathpick.tangent'), tangent, (v) => { tangent = v; try { localStorage.setItem(CHAIN, v ? '1' : '0'); } catch { /* not kept */ } redraw(); });
    chain.dataset.tangentChain = key;
    return el('div', { className: 'pc-pathpick', dataset: { pathPick: key } }, list && rows.length ? el('ul', { className: 'pc-list' }, ...rows) : null,
      el('div', { className: 'pc-actions' }, button), el('div', { className: 'pc-checks' }, chain),
      ...problems(f, key).map((w) => el('p', { className: 'pc-note', dataset: { pathProblem: key } }, w)));
  }

  // ---------------------------------------------------------------- the view
  /** Adds to the sketch lines of the model: the curves that can be clicked while the slot is on, and the path highlighted. */
  function viewLines(lines, make, color) {
    const armed = live();
    const f = armed || (host.sel?.kind === 'feature' && host.inModel ? feature(host.sel.id) : null);
    const keys = f && KEYS[f.type];
    if (!keys) return;
    const taken = new Map();   // sketch id → curve ids in any field of this feature
    for (const key of keys) for (const item of itemsOf(f, key)) {
      if (key === 'sections' && feature(item.sketch)?.type !== 'sketch3d') continue;
      const sk = item.sketch && sketchData(feature(item.sketch));
      if (!sk) continue;
      const set = taken.get(item.sketch) || new Set();
      for (const i of key === 'sections' && !item.entities ? flatLoop(sk) || [] : R.picked([item], item.sketch, sk).ids) set.add(i);
      taken.set(item.sketch, set);
    }
    const open = armed ? before(f).filter((g) => eligible(f, slot.key, g)) : [];
    for (const id of new Set([...open.map((g) => g.id), ...taken.keys()])) {
      const g = feature(id);
      if (!g || host.regen?.results.get(id)?.status !== 'ok') continue;
      const clickable = open.includes(g);
      if (!lines.some((l) => l.sketch === id)) {
        if (g.hidden === true && !taken.has(id)) continue;
        const own = make(g).filter((l) => clickable || taken.get(id)?.has(l.curve));
        lines.push(...own.map((l) => ({ ...l, sketch: id, nopick: !clickable })));
      }
      const set = taken.get(id);
      if (set) for (let i = 0; i < lines.length; i++) if (lines[i].sketch === id && set.has(lines[i].curve)) lines[i] = { ...lines[i], color, path: true };
    }
  }

  /** MW.1716: the button that arms the pick of a section's loop. */
  function loopButton(f) {
    const armed = live()?.id === f.id && slot.key === 'sections';
    return host.btn(loft3Words(armed ? 'ui.design.loft3.picking' : 'ui.design.loft3.pick'), () => arm(f, 'sections'), armed ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { curveSlot: 'sections' } });
  }

  return { get active() { return !!live(); }, get slot() { return live() ? { ...slot } : null; }, drop() { slot = null; }, cancel, onPick, dblclick, treeRow, block, halfTick, optionName, viewLines, loopButton };
}
