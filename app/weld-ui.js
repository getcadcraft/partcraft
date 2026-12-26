/* SPDX-License-Identifier: Apache-2.0 */
/**
 * weld-ui.js — the Design workspace's panel for Structural members (weldment.js; 0.7 D7.50). A UI module (text through el());
 * partcraft.js hands in its state as `host` (as for rib-ui.js) and calls:
 *   create()            props for a new member feature: every line of the selected sketch, else of the last sketch no feature
 *                       uses that holds lines
 *   panel(f, grid, out) its right-panel rows: the sketches whose lines it follows, the section (family, size), rotate, anchor,
 *                       corners, caps, gussets, and the cut list with Save as CSV
 */
import * as P from './part.js';
import { ANCHORS, CORNERS, CONNECTORS, cutList, cutListCsv, plateHoles, memberSection, memberFamilies, memberFamilyRows, memberDisplay } from './weldment.js';
import { findBays } from './slot-frame.js';
import { JOINT_SIDES, JOINT_DEFAULTS } from './joint-plate.js';   // MW.1743
import { pruneDeleted } from './params-part.js';
import { SLOT_FAMILY } from './slotted.js';
import { t } from './i18n.js';

export const WELD_TYPES = new Set(['member']);
export const WELD_ICONS = { member: 'bounding-box' };
export const WELD_MENU = ['member'];

/** The lines of a sketch a member follows: every line that is not construction. */
export const sketchLines = (f) => f.sketch.entities.filter((e) => e.type === 'line' && !e.construction).map((e) => e.id);

export function installWeldUI(host) {
  const { el } = host;
  const set = (f, label, fn) => host.setFeature(f.id, label, fn);

  function create() {
    const part = host.part, sel = host.sel;
    const has = (f) => f.type === 'sketch' && sketchLines(f).length > 0;
    let sk = null;
    if (sel?.kind === 'feature') { const f = P.featureById(part, sel.id); if (f && has(f)) sk = f; }
    if (!sk) {
      const used = new Set(part.features.flatMap((f) => (typeof f.sketch === 'string' ? [f.sketch] : f.type === 'member' ? f.segs.map((s) => s.sketch) : [])));
      const c = part.features.slice(0, P.builtCount(part)).filter((f) => has(f) && !used.has(f.id));
      sk = c[c.length - 1] || null;
    }
    if (!sk) { host.status(t('weld.ui.no_sketch')); return null; }
    return { segs: sketchLines(sk).map((line) => ({ sketch: sk.id, line })) };
  }

  function panel(f, grid, out) {
    const part = host.part;
    // the sketches it follows: a box per sketch that holds lines (all its lines; construction lines are left out)
    const usedBy = new Set(f.segs.map((s) => s.sketch));
    const sketches = part.features.slice(0, part.features.indexOf(f)).filter((x) => x.type === 'sketch' && sketchLines(x).length);
    grid.push(el('span', { className: 'pc-props-sub' }, t('weld.ui.lines')));
    for (const sk of sketches) {
      grid.push(host.check(t('weld.ui.sketch_lines', { name: sk.name, n: sketchLines(sk).length }), usedBy.has(sk.id), (on) => set(f, t('weld.ui.undo.lines'), (g) => {
        const keep = g.segs.filter((s) => s.sketch !== sk.id);
        g.segs = on ? [...keep, ...sketchLines(sk).map((line) => ({ sketch: sk.id, line }))] : keep;
      })));
    }
    // the section: family, then size
    const cur = memberSection(f.section);
    const fam = cur ? cur.family : memberFamilies()[0];
    grid.push(...host.field(t('weld.ui.family'), host.selectInput(memberFamilies().map((x) => [x, t('weld.family.' + x.toLowerCase())]), fam, (v) => set(f, t('weld.ui.undo.section'), (g) => { g.section = memberFamilyRows(v)[0].name; }))));
    grid.push(...host.field(t('weld.ui.size'), host.selectInput(memberFamilyRows(fam).map((p) => [p.name, memberDisplay(p.name)]), cur ? cur.name : '', (v) => set(f, t('weld.ui.undo.section'), (g) => { g.section = v; }))));
    if (fam === SLOT_FAMILY) grid.push(host.check(t('weld.ui.solid'), !!f.solid, (on) => set(f, t('weld.ui.undo.section'), (g) => { if (on) g.solid = true; else delete g.solid; })));
    grid.push(...host.field(t('weld.ui.rotate'), host.numInput(f.rotate || 0, (v) => set(f, t('weld.ui.undo.rotate'), (g) => { g.rotate = v; }), { min: -360, max: 360, key: f.id + '.rotate' })));
    grid.push(...host.field(t('weld.ui.anchor'), host.selectInput(ANCHORS.map((a) => [a, t('weld.anchor.' + a)]), f.anchor || 'c', (v) => set(f, t('weld.ui.undo.anchor'), (g) => { g.anchor = v; }))));
    grid.push(...host.field(t('weld.ui.corners'), host.selectInput(CORNERS.map((c) => [c, t('weld.corner.' + c)]), f.corner || 'miter', (v) => set(f, t('weld.ui.undo.corners'), (g) => { g.corner = v; }))));
    grid.push(host.check(t('weld.ui.caps'), !!f.caps, (on) => set(f, t('weld.ui.undo.caps'), (g) => { g.caps = on ? { t: 5 } : null; })));
    if (f.caps) grid.push(...host.field(t('weld.ui.cap_t'), host.numInput(f.caps.t, (v) => set(f, t('weld.ui.undo.caps'), (g) => { g.caps = { t: v }; }), { min: 0.1, max: 1000 })));
    grid.push(host.check(t('weld.ui.gussets'), !!f.gussets, (on) => set(f, t('weld.ui.undo.gussets'), (g) => { g.gussets = on ? { size: 60, t: 6 } : null; })));
    if (f.gussets) {
      grid.push(...host.field(t('weld.ui.gusset_size'), host.numInput(f.gussets.size, (v) => set(f, t('weld.ui.undo.gussets'), (g) => { g.gussets = { ...g.gussets, size: v }; }), { min: 1, max: 1e5 })));
      grid.push(...host.field(t('weld.ui.gusset_t'), host.numInput(f.gussets.t, (v) => set(f, t('weld.ui.undo.gussets'), (g) => { g.gussets = { ...g.gussets, t: v }; }), { min: 0.1, max: 1000 })));
    }
    // 0.14 MW.305: end plates
    if (fam !== SLOT_FAMILY) platesRows(f, host.regen?.results.get(f.id)?.info, grid);
    const info = host.regen?.results.get(f.id)?.info;
    if (fam === SLOT_FAMILY) slottedRows(f, info, grid);
    jointRows(f, info, grid);   // MW.1743
    out.push(el('div', { className: 'pc-props' }, ...grid));
    grid.length = 0;
    // the cut list
    const rows = cutList(info);
    if (!rows.length) return;
    const words = cutWords();
    const endText = (r) => [r.ends.map((e, k) => (e === 'fit' ? words.fit : e === 'angle' ? t('weld.cut.angle', { a: r.angles[k] }) : words.square)).join(' / '), r.tapped === 2 ? words.tapped2 : r.tapped === 1 ? words.tapped1 : '', r.cross?.length ? `${words.cross} ${r.cross.map(host.fmt).join(' / ')}` : ''].filter(Boolean).join('; ');
    const size = (r) => (r.kind === 'hardware' ? r.size : r.kind === 'panel' ? t('weld.cut.plate', { w: host.fmt(r.w), h: host.fmt(r.h), t: host.fmt(r.t) }) : r.kind === 'member' ? host.fmt(r.length) : (r.kind === 'cap' || r.kind === 'plate') ? t('weld.cut.plate', { w: host.fmt(r.w), h: host.fmt(r.h), t: host.fmt(r.t) }) : r.kind === 'joint' ? t('weld.cut.joint_size', { w: host.fmt(r.w), h: host.fmt(r.h), t: host.fmt(r.t), a: Math.round(r.area) }) : t('weld.cut.plate', { w: host.fmt(r.size), h: host.fmt(r.size), t: host.fmt(r.t) }));
    out.push(el('p', { className: 'pc-props-sub' }, t('weld.ui.cut_list')));
    // five columns fit the panel: the piece is the section for a member (the CSV keeps every column)
    const cols = [words.head[0], words.head[1], words.head[2], words.head[4], words.head[5]];
    out.push(el('table', { className: 'pc-table pc-cutlist', dataset: { cutList: '' } },
      el('thead', {}, el('tr', {}, ...cols.map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, ...rows.map((r, n) => el('tr', { dataset: { cutRow: r.kind } },
        el('td', {}, String(n + 1)), el('td', {}, String(r.qty)), el('td', {}, r.kind === 'member' ? r.section : r.kind === 'hardware' ? words['hw_' + r.what] : words[r.kind]), el('td', {}, size(r)), el('td', {}, r.kind === 'member' ? endText(r) : r.kind === 'plate' && r.holes ? plateHoles(r.holes) : '—'))))));
    out.push(el('div', { className: 'pc-actions' }, host.btn(t('weld.ui.save_csv'), () => {
      host.download(cutListCsv(rows, words), (part.name || 'part') + ' cut list.csv', 'text/csv');   // i18n-ignore: a file name
      host.status(t('weld.ui.saved_csv', { n: rows.length }));
    }, 'pc-btn btn-line btn-xs-cc', { dataset: { cutCsv: '' } })));
  }

  /** End plates: thickness, size, where, the ends picked, the bolt holes; notes from the last build. */
  function platesRows(f, info, grid) {
    const q = f.plates, undo = t('weld.ui.undo.plates');
    const setQ = (fn) => set(f, undo, (g) => { const c = JSON.parse(JSON.stringify(g.plates)); fn(c); g.plates = c; });
    grid.push(host.check(t('weld.ui.plates'), !!q, (on) => set(f, undo, (g) => { if (on) g.plates = { t: 10, over: 30, where: 'free', holes: { rows: 2, cols: 2, d: 18, edge: 30 } }; else delete g.plates; })));
    if (!q) return;
    const k = (n) => f.id + '.' + n;
    grid.push(...host.field(t('weld.ui.plate_t'), host.numInput(q.t, (v) => setQ((c) => { c.t = v; }), { min: 0.1, max: 1000, key: k('plateT') })));
    const box = typeof q.over === 'object';
    grid.push(...host.field(t('weld.ui.plate_size'), host.selectInput([['over', t('weld.ui.plate_size_over')], ['box', t('weld.ui.plate_size_box')]], box ? 'box' : 'over', (v) => setQ((c) => { c.over = v === 'box' ? { w: Math.round((info?.w || 50) + 60), h: Math.round((info?.h || 50) + 60) } : (typeof c.over === 'object' ? 30 : c.over); }))));
    if (box) {
      grid.push(...host.field(t('weld.ui.plate_w'), host.numInput(q.over.w, (v) => setQ((c) => { c.over.w = v; }), { min: 1, max: 1e5, key: k('plateW') })));
      grid.push(...host.field(t('weld.ui.plate_h'), host.numInput(q.over.h, (v) => setQ((c) => { c.over.h = v; }), { min: 1, max: 1e5, key: k('plateH') })));
    } else grid.push(...host.field(t('weld.ui.plate_over'), host.numInput(q.over, (v) => setQ((c) => { c.over = v; }), { min: 0, max: 1000, key: k('plateOver') })));
    grid.push(...host.field(t('weld.ui.plate_where'), host.selectInput(['free', 'picked', 'tees', 'all'].map((w) => [w, t('weld.ui.plate_where_' + w)]), q.where || 'free', (v) => setQ((c) => { c.where = v; }))));
    if (q.where === 'picked' || q.where === 'all') {
      const has = (i, e) => (q.ends || []).some((x) => x.seg === i && x.end === e);
      f.segs.forEach((_, i) => [0, 1].forEach((e) => grid.push(host.check(t('weld.ui.plate_end', { n: i + 1, end: t(e ? 'weld.ui.end' : 'weld.ui.start') }), has(i, e), (on) => setQ((c) => {
        c.ends = (c.ends || []).filter((x) => !(x.seg === i && x.end === e)); if (on) c.ends.push({ seg: i, end: e }); if (!c.ends.length) delete c.ends;
      })))));
    }
    const hs = q.holes;
    grid.push(host.check(t('weld.ui.plate_holes'), !!hs, (on) => setQ((c) => { c.holes = on ? { rows: 2, cols: 2, d: 18, edge: 30 } : null; })));
    if (hs) {
      grid.push(...host.field(t('weld.ui.plate_rows'), host.numInput(hs.rows, (v) => setQ((c) => { c.holes.rows = Math.max(1, Math.min(20, Math.round(v))); }), { min: 1, max: 20, step: 1 })));
      grid.push(...host.field(t('weld.ui.plate_cols'), host.numInput(hs.cols, (v) => setQ((c) => { c.holes.cols = Math.max(1, Math.min(20, Math.round(v))); }), { min: 1, max: 20, step: 1 })));
      grid.push(...host.field(t('weld.ui.plate_d'), host.numInput(hs.d, (v) => setQ((c) => { c.holes.d = v; }), { min: 0.1, max: 1000, key: k('holeD') })));
      grid.push(...host.field(t('weld.ui.plate_edge'), host.numInput(hs.edge, (v) => setQ((c) => { c.holes.edge = v; }), { min: 0, max: 1e5, key: k('holeEdge') })));
    }
    if (f.caps) grid.push(el('p', { className: 'pc-note', dataset: { plateNote: 'caps' } }, t('weld.ui.plate_caps')));
    const pi = info?.plates;
    if (pi) {
      if (!pi.items.length) grid.push(el('p', { className: 'pc-note', dataset: { plateNote: 'none' } }, t('weld.ui.plate_none')));
      if (pi.behind) grid.push(el('p', { className: 'pc-note', dataset: { plateNote: 'behind' } }, t('weld.ui.plate_behind', { n: pi.behind })));
      for (const s of pi.skipped) grid.push(el('p', { className: 'pc-note', dataset: { plateNote: 'skip' } }, t('weld.ui.plate_skip', { n: s.member + 1, end: t(s.end ? 'weld.ui.end' : 'weld.ui.start'), why: t('weld.ui.plate_why_' + s.why) })));
    }
  }

  /** MW.1743: joint plates: their settings, which joints get one, what a joint sets for itself; notes from the last build. */
  function jointRows(f, info, grid) {
    const q = f.jointPlates, undo = t('weld.ui.undo.joint_plates');
    const setQ = (fn) => set(f, undo, (g) => { const c = JSON.parse(JSON.stringify(g.jointPlates)); c.over ||= {}; fn(c); g.jointPlates = c; });
    grid.push(host.check(t('weld.ui.joint_plates'), !!q, (on) => set(f, undo, (g) => { if (on) g.jointPlates = JOINT_DEFAULTS(); else { delete g.jointPlates; pruneDeleted(host.part, host.part); } })));   // an equation on a plate's number goes with the plates
    if (!q) return;
    const num = (label, value, apply, min, max, key) => grid.push(...host.field(label, host.numInput(value, (v) => setQ((c) => apply(c, v)), { min, max, key })));
    num(t('weld.ui.joint_t'), q.t, (c, v) => { c.t = v; }, 0.1, 1000, f.id + '.jointT');
    num(t('weld.ui.joint_reach'), q.reach, (c, v) => { c.reach = v; }, 1, 1e5, f.id + '.jointReach');
    num(t('weld.ui.joint_margin'), q.margin || 0, (c, v) => { c.margin = v; }, 0, 1e4, f.id + '.jointMargin');
    num(t('weld.ui.joint_radius'), q.radius || 0, (c, v) => { c.radius = v; }, 0, 1e4, f.id + '.jointRadius');
    grid.push(...host.field(t('weld.ui.joint_side'), host.selectInput(JOINT_SIDES.map((s) => [s, t('weld.ui.joint_side_' + s)]), q.side || 'mid', (v) => setQ((c) => { c.side = v; }))));
    // every joint, or only the joints ticked below: changing over keeps the joints' own sizes
    grid.push(...host.field(t('weld.ui.joint_where'), host.selectInput(['all', 'picked'].map((w) => [w, t('weld.ui.joint_where_' + w)]), q.all === false ? 'picked' : 'all', (v) => setQ((c) => {
      c.all = v === 'all';
      for (const [key, o] of Object.entries(c.over)) { delete o.on; if (!Object.keys(o).length) delete c.over[key]; }
    }))));
    const pj = info?.jointPlates;
    if (!pj) return;
    if (!pj.joints.length) grid.push(el('p', { className: 'pc-note', dataset: { jointNote: 'none' } }, t('weld.ui.joint_none')));
    const own = (key, fn) => setQ((c) => { const o = { ...c.over[key] }; fn(o, c); if (Object.keys(o).length) c.over[key] = o; else delete c.over[key]; });
    pj.joints.forEach((j, n) => {   // every joint: in "only the joints ticked" a joint not listed could never get one
      const o = q.over?.[j.key] || {};
      grid.push(host.check(t('weld.ui.joint_at', { n: n + 1, members: j.members.map((i) => i + 1).join(', ') }), j.on, (on) => own(j.key, (x, c) => { if (on === (c.all !== false)) delete x.on; else x.on = on; })));
      if (!j.on) return;
      const mine = o.t != null || o.reach != null || o.margin != null;
      grid.push(host.check(t('weld.ui.joint_own', { n: n + 1 }), mine, (on) => own(j.key, (x, c) => { if (on) Object.assign(x, { t: c.t, reach: c.reach, margin: c.margin || 0 }); else { delete x.t; delete x.reach; delete x.margin; } })));
      if (!mine) return;
      const one = (label, name, min, max) => grid.push(...host.field(label, host.numInput(o[name] ?? q[name] ?? 0, (v) => own(j.key, (x) => { x[name] = v; }), { min, max })));
      one(t('weld.ui.joint_t'), 't', 0.1, 1000);
      one(t('weld.ui.joint_reach'), 'reach', 1, 1e5);
      one(t('weld.ui.joint_margin'), 'margin', 0, 1e4);
    });
    const numbers = (list) => list.map((i) => i + 1).join(', ');
    for (const s of pj.skipped) grid.push(el('p', { className: 'pc-note', dataset: { jointNote: s.why } }, t('weld.ui.joint_skip', { members: numbers(s.members), why: t('weld.ui.joint_why_' + s.why) })));
    for (const [a, b] of pj.overlaps) grid.push(el('p', { className: 'pc-note', dataset: { jointNote: 'overlap' } }, t('weld.ui.joint_overlap', { a: numbers(a), b: numbers(b) })));
  }

  /** The rows only a slotted-profile frame has: how its joints are held, the panels, ends bound to faces, warnings. */
  function slottedRows(f, info, grid) {
    const sub = (k) => grid.push(el('span', { className: 'pc-props-sub' }, t(k)));
    const cn = f.conn || { all: 'none', over: {}, show: false };
    const setConn = (fn) => set(f, t('weld.ui.undo.joints'), (g) => { const c = g.conn ? { ...g.conn, over: { ...(g.conn.over || {}) } } : { all: 'none', over: {}, show: false }; fn(c); g.conn = c; });
    sub('weld.ui.joints');
    if ((f.corner || 'miter') !== 'butt') grid.push(el('p', { className: 'pc-note', dataset: { weldNote: 'butt' } }, t('weld.ui.need_butt')));
    const types = CONNECTORS.map((c) => [c, t('weld.conn.' + c)]);
    grid.push(...host.field(t('weld.ui.conn_all'), host.selectInput(types, cn.all || 'none', (v) => setConn((c) => { c.all = v; c.over = {}; }))));
    grid.push(host.check(t('weld.ui.conn_show'), !!cn.show, (on) => setConn((c) => { c.show = on; })));
    const joints = info?.joints || [];
    for (const j of joints.slice(0, 60)) {
      const cur = (cn.over && cn.over[j.key]) ?? (cn.over && cn.over[j.key.split('/')[0]]) ?? '';
      grid.push(...host.field(t('weld.ui.joint', { a: j.a + 1, b: j.b + 1 }), host.selectInput([['', t('weld.conn.same')], ...types], cur, (v) => setConn((c) => { if (v) c.over[j.key] = v; else delete c.over[j.key]; }))));
      grid.push(host.btn(t('weld.ui.runs', { n: j.b + 1 }), () => set(f, t('weld.ui.undo.joints'), (g) => { g.runs = { ...(g.runs || {}), [j.key.split('/')[0]]: j.b }; }), 'pc-btn btn-line btn-xs-cc', { dataset: { weldRuns: j.key } }));
    }
    if (joints.length > 60) grid.push(el('p', { className: 'pc-note' }, t('weld.ui.more_joints', { n: joints.length - 60 })));
    // panels
    sub('weld.ui.panels');
    (f.panels || []).forEach((q, n) => {
      const setP = (fn) => set(f, t('weld.ui.undo.panels'), (g) => { g.panels = g.panels.map((x, k) => (k === n ? { ...x, ...fn(x) } : x)); });
      grid.push(el('span', { className: 'pc-props-sub', dataset: { weldPanel: String(n + 1) } }, t('weld.ui.panel', { n: n + 1 })));
      grid.push(...host.field(t('weld.ui.panel_t'), host.numInput(q.t, (v) => setP(() => ({ t: v })), { min: 0.1, max: 1000, key: f.id + '.panel' + n + '.t' })));
      grid.push(...host.field(t('weld.ui.panel_depth'), host.numInput(q.depth, (v) => setP(() => ({ depth: v })), { min: 0, max: 1000, key: f.id + '.panel' + n + '.d' })));
      grid.push(...host.field(t('weld.ui.panel_gap'), host.numInput(q.gap, (v) => setP(() => ({ gap: v })), { min: 0, max: 1000, key: f.id + '.panel' + n + '.g' })));
      grid.push(host.btn(t('weld.ui.panel_remove'), () => set(f, t('weld.ui.undo.panels'), (g) => { g.panels = g.panels.filter((_, k) => k !== n); if (!g.panels.length) delete g.panels; }), 'pc-btn btn-line btn-xs-cc', { dataset: { weldPanelRemove: String(n + 1) } }));
    });
    const bays = findBays(info?.members || [], f.segs);
    const used = new Set((f.panels || []).map((q) => q.members.map((r) => r.sketch + ':' + r.line).sort().join('|')));
    bays.forEach((b, k) => {
      if (used.has(b.segs.map((s) => s.sketch + ':' + s.line).sort().join('|'))) return;
      grid.push(host.btn(t('weld.ui.add_panel', { n: k + 1, w: host.fmt(b.w), h: host.fmt(b.h) }), () => set(f, t('weld.ui.undo.panels'), (g) => { g.panels = [...(g.panels || []), { members: b.segs.map((s) => ({ sketch: s.sketch, line: s.line })), t: 4, depth: 8, gap: 1 }]; }), 'pc-btn btn-line btn-xs-cc', { dataset: { weldBay: String(k + 1) } }));
    });
    // an end on a face: the picked face
    sub('weld.ui.faces');
    const n = f.segs.length;
    const mi = Math.min(Math.max(0, host.faceMember | 0), n - 1);
    grid.push(...host.field(t('weld.ui.face_member'), host.selectInput(f.segs.map((_, i) => [String(i), String(i + 1)]), String(mi), (v) => { host.faceMember = +v; })));
    const bind = (end) => {
      const pk = host.pick;
      if (!pk || pk.kind !== 'face' || !pk.flat || !pk.ref) { host.status(t('weld.ui.pick_face'), true); return; }
      set(f, t('weld.ui.undo.faces'), (g) => { g.segs = g.segs.map((s, i) => (i === mi ? { ...s, [end ? 'f1' : 'f0']: JSON.parse(JSON.stringify(pk.ref)) } : s)); });
    };
    grid.push(host.btn(t('weld.ui.bind_start'), () => bind(0), 'pc-btn btn-line btn-xs-cc', { dataset: { weldBind: '0' } }));
    grid.push(host.btn(t('weld.ui.bind_end'), () => bind(1), 'pc-btn btn-line btn-xs-cc', { dataset: { weldBind: '1' } }));
    grid.push(host.btn(t('weld.ui.release_ends'), () => set(f, t('weld.ui.undo.faces'), (g) => { g.segs = g.segs.map((s, i) => { if (i !== mi) return s; const { f0, f1, ...r } = s; return r; }); }), 'pc-btn btn-line btn-xs-cc', { dataset: { weldBind: 'x' } }));
    f.segs.forEach((s, i) => { if (s.f0 || s.f1) grid.push(el('p', { className: 'pc-note' }, t('weld.ui.bound', { n: i + 1, ends: [s.f0 ? t('weld.ui.start') : '', s.f1 ? t('weld.ui.end') : ''].filter(Boolean).join(' + ') }))); });
    for (const w of info?.warnings || []) grid.push(el('p', { className: 'pc-note pc-warn', dataset: { weldWarn: w.code } }, t('weld.warn.' + w.code, { ...w })));
  }

  const cutWords = () => ({
    head: ['item', 'qty', 'what', 'section', 'size', 'ends', 'members'].map((k) => t('weld.cut.h.' + k)),
    member: t('weld.cut.member'), cap: t('weld.cut.cap'), plate: t('weld.cut.endplate'), gusset: t('weld.cut.gusset'), square: t('weld.cut.square'), fit: t('weld.cut.fit'),
    joint: t('weld.cut.jointplate'), area: t('weld.cut.area'),   // MW.1743
    panel: t('weld.cut.panel'), hardware: t('weld.cut.hardware'), tapped1: t('weld.cut.tapped1'), tapped2: t('weld.cut.tapped2'), cross: t('weld.cut.cross'),
    ...Object.fromEntries(['bracket', 'screw', 'slotnut', 'tap', 'hidden', 'setscrew'].map((k) => ['hw_' + k, t('weld.cut.hw.' + k)])),
  });

  return { create, panel };
}
