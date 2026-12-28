/* SPDX-License-Identifier: Apache-2.0 */
/**
 * midsurface-ui.js — 0.16 MW.1328: the Midsurface panel (midsurface.js finds and builds). Tab Walls: the wall pairs with a tick
 * each; tab Joints: where flat walls meet. Build puts one surface body named Midsurface in the Surfaces workspace; the solid is
 * not touched. The ticked pairs are kept in the part file by face name (part.studies.midsurface) and the body is built again when
 * the part has changed and the Surfaces workspace is shown.
 */
import * as N from './nurbs/index.js';
import * as MS from './midsurface.js';
import * as P from './part.js';
import { putMidsurface, onFollow } from './surfaces-pc.js';
import { t } from './i18n.js';

const KEY = 'midsurface';
const OVERLAY = 'midsurface';

/** The kept record, read from a file (untrusted). */
function readRecord(x) {
  if (!x || typeof x !== 'object') return null;
  const num = (v, lo, hi, or) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or);
  const name = (v) => (typeof v === 'string' ? v.slice(0, 200) : '');
  const pairs = (Array.isArray(x.pairs) ? x.pairs.slice(0, 2000) : []).filter((p) => Array.isArray(p) && p.length === 2).map((p) => [name(p[0]), name(p[1])]).filter((p) => p[0] && p[1]);
  const items = (Array.isArray(x.items) ? x.items.slice(0, 4000) : []).filter((v) => typeof v === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(v));
  return { version: 1, maxT: num(x.maxT, 0, 1e6, 0), position: num(x.position, 0, 1, 0.5), join: x.join !== false, pairs, items, mesh: name(x.mesh) };
}
P.registerStudyReader(KEY, readRecord);

function meshKey(m) {
  let h = 0;
  for (let i = 0; i < m.positions.length; i++) h = (Math.imul(h, 31) + Math.round(m.positions[i] * 1e3)) | 0;
  return m.positions.length + ':' + m.indices.length + ':' + h;
}
const usable = (regen) => !!(regen?.mesh?.indices?.length && regen.mesh.triFace && regen.faces?.length);
const same = (p, q) => (p.a === q[0] && p.b === q[1]) || (p.a === q[1] && p.b === q[0]);
const fmt = (v, d = 3) => String(+v.toFixed(d));

export function mountMidsurface(getHost, showSurfaces) {
  let S = null;   // the open panel's state

  function analyzeNow(maxT) {
    const host = getHost(), r = host.regen;
    return MS.analyze({ mesh: r.mesh, faces: r.faces }, host.manifold, { maxT });
  }

  /** Build the body and keep the record. ticks: a boolean per pair. */
  function make(an, ticks, opts, label) {
    const host = getHost();
    const out = MS.build(an, host.manifold, N, { ticks, position: opts.position, join: opts.join });
    if (!out.surfaces.length) return { out, ids: [] };
    const before = P.study(host.part, KEY)?.items || [];
    const ids = putMidsurface(host, out.surfaces.map((s) => ({ surface: s.surface, trim: s.trim, name: t('midsurface.face_name', { n: s.wall }) })), before, t('midsurface.body_name'), label);
    P.setStudy(host.part, KEY, { version: 1, maxT: opts.typed || 0, position: opts.position, join: opts.join, pairs: an.pairs.filter((p, k) => ticks[k]).map((p) => [p.a, p.b]), items: ids, mesh: meshKey(host.regen.mesh) });
    host.markDirty?.();
    return { out, ids };
  }

  /** The part changed since the body was made: build it again from the pairs kept by face name. */
  function follow(host) {
    const rec = host.part?.studies?.[KEY];
    if (!rec?.pairs.length || !usable(host.regen) || !host.manifold || rec.mesh === meshKey(host.regen.mesh)) return;
    const doc = host.part.studies?.nurbs;
    if (!doc?.items?.some((i) => rec.items.includes(i.id))) return;   // the person removed the body: it stays removed
    const an = analyzeNow(rec.maxT);
    const ticks = an.pairs.map((p) => rec.pairs.some((q) => same(p, q)));
    const lost = rec.pairs.filter((q) => !an.pairs.some((p) => same(p, q))).length;
    if (!ticks.some(Boolean)) { rec.mesh = meshKey(host.regen.mesh); host.status(t('midsurface.follow_lost', { n: rec.pairs.length }), true); return; }
    make(an, ticks, { position: rec.position, join: rec.join, typed: rec.maxT }, t('midsurface.undo_follow'));
    host.status(lost ? t('midsurface.follow_some', { n: lost }) : t('midsurface.followed'), true);
  }
  onFollow((host) => { try { follow(host); } catch (e) { host.status(t('midsurface.failed', { why: String(e?.message || e) }), true); } });

  // ------------------------------------------------------------------------------------------------ highlight and zoom
  function light(names, at) {
    const host = getHost(), view = host.view, THREE = host.THREE;
    if ((!names || !names.length) && !at) { view.setOverlay(OVERLAY, null); return; }
    const group = new THREE.Group(), r = host.regen, m = r.mesh;
    const want = new Set(names || []), pos = [];
    for (let i = 0; i < m.triFace.length; i++) {
      if (!want.has(r.faces[m.triFace[i]]?.name)) continue;
      for (let k = 0; k < 3; k++) { const v = m.indices[3 * i + k] * 3; pos.push(m.positions[v], m.positions[v + 1], m.positions[v + 2]); }
    }
    if (pos.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xd97706, transparent: true, opacity: 0.55, depthTest: false, side: THREE.DoubleSide })));
    }
    if (at) {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...at.from), new THREE.Vector3(...at.to)]);
      group.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xdc2626, depthTest: false })));
    }
    group.renderOrder = 10;
    view.setOverlay(OVERLAY, group);
  }
  function zoomTo(j) {
    const view = getHost().view, THREE = getHost().THREE, c = view.camera;
    const mid = new THREE.Vector3(...j.at), d = mid.clone().sub(view.controls.target);
    c.position.add(d); view.controls.target.copy(mid);
    const size = Math.max(10, new THREE.Vector3(...j.to).sub(new THREE.Vector3(...j.from)).length() * 1.6);
    c.zoom = (c.top - c.bottom) / size;
    c.updateProjectionMatrix(); view.controls.update(); view.render();
  }

  // ------------------------------------------------------------------------------------------------ panel
  function close() {
    if (!S) return;
    S.box.remove();
    getHost().view.setOverlay(OVERLAY, null);
    document.removeEventListener('keydown', S.onKey, true);
    S = null;
  }

  function preview() {
    try { S.result = MS.build(S.an, getHost().manifold, N, { ticks: S.ticks, position: S.position, join: S.join }); S.error = ''; } catch (e) { S.result = null; S.error = String(e?.message || e); }
  }

  function find() {
    S.an = analyzeNow(S.typed);
    const rec = getHost().part.studies?.[KEY];
    const known = rec?.pairs.length && S.an.pairs.some((p) => rec.pairs.some((q) => same(p, q)));
    S.ticks = S.an.pairs.map((p) => (known ? rec.pairs.some((q) => same(p, q)) : true));
    preview();
  }

  function wallName(n) { return t('midsurface.wall', { n }); }
  function wallLong(n) { const p = S.an.pairs[n - 1]; return wallName(n) + ' (' + p.a + ' / ' + p.b + ')'; }

  function draw() {
    const host = getHost(), el = host.el, an = S.an;
    const button = (label, data, onclick, cls = 'pc-btn btn-line btn-xs-cc', extra = {}) => el('button', { type: 'button', className: cls, dataset: { [data]: '1' }, onclick, ...extra }, label);
    const tab = (id, label) => el('button', { type: 'button', className: 'pc-mid-tab' + (S.tab === id ? ' is-active' : ''), role: 'tab', ariaSelected: String(S.tab === id), dataset: { midTab: id }, onclick: () => { S.tab = id; light(null); draw(); } }, label);
    const field = (label, input) => el('label', { className: 'pc-mid-field' }, el('span', {}, label), input);
    const maxT = el('input', { type: 'number', className: 'pc-input', min: '0', step: 'any', inputMode: 'decimal', value: S.typed ? fmt(S.typed) : '', placeholder: an.maxT ? fmt(an.maxT) : t('midsurface.none_found'), dataset: { midMax: '1' },
      onchange: (e) => { const v = Number(e.target.value); S.typed = v > 0 ? v : 0; find(); light(null); draw(); } });
    const pos = el('input', { type: 'number', className: 'pc-input', min: '0', max: '1', step: '0.1', inputMode: 'decimal', value: fmt(S.position), dataset: { midPosition: '1' },
      onchange: (e) => { const v = Number(e.target.value); S.position = e.target.value !== '' && v >= 0 && v <= 1 ? v : 0.5; preview(); draw(); } });
    const joinBox = el('input', { type: 'checkbox', checked: S.join, dataset: { midJoin: '1' }, onchange: (e) => { S.join = e.target.checked; preview(); draw(); } });

    let body;
    if (S.tab === 'walls') {
      const under = el('input', { type: 'number', className: 'pc-input', min: '0', step: 'any', inputMode: 'decimal', value: S.under, dataset: { midUnder: '1' }, oninput: (e) => { S.under = e.target.value; } });
      const rows = an.pairs.map((p, k) => el('tr', { dataset: { midRow: String(k + 1), midKind: p.kind }, onmouseenter: () => light([p.a, p.b]), onmouseleave: () => light(null), onfocusin: () => light([p.a, p.b]) },
        el('td', {}, el('input', { type: 'checkbox', checked: S.ticks[k], ariaLabel: wallName(k + 1), dataset: { midTick: String(k + 1) }, onchange: (e) => { S.ticks[k] = e.target.checked; preview(); draw(); } })),
        el('td', { title: p.a + ' / ' + p.b }, wallName(k + 1)),
        el('td', { className: 'tabular' }, fmt(p.t)),
        el('td', { className: 'tabular' }, fmt(p.area, 1)),
        el('td', {}, t(p.kind === 'flat' ? 'midsurface.kind_flat' : 'midsurface.kind_round'))));
      body = el('div', {},
        an.pairs.length
          ? el('div', { className: 'pc-mid-scroll' }, el('table', { className: 'pc-mid-table', dataset: { midPairs: String(an.pairs.length) } },
            el('thead', {}, el('tr', {}, el('th', {}, ''), ...['midsurface.col_wall', 'midsurface.col_thickness', 'midsurface.col_area', 'midsurface.col_kind'].map((k) => el('th', { scope: 'col' }, t(k))))),
            el('tbody', {}, ...rows)))
          : el('p', { className: 'pc-note', dataset: { midNone: '1' } }, t(an.maxT ? 'midsurface.no_pairs_typed' : 'midsurface.no_pairs')),
        an.pairs.length ? el('div', { className: 'pc-mid-row' }, field(t('midsurface.under'), under),
          button(t('midsurface.all_under'), 'midUnderGo', () => { const v = Number(S.under); if (!(v > 0)) return; S.ticks = an.pairs.map((p) => p.t <= v + 1e-6); preview(); draw(); }),
          button(t('midsurface.all'), 'midAll', () => { S.ticks = an.pairs.map(() => true); preview(); draw(); })) : null,
        el('p', { className: 'pc-note', dataset: { midUnpaired: String(an.unpaired.length) } }, t('midsurface.unpaired', { n: an.unpaired.length })),
        an.freeform ? el('p', { className: 'pc-note', dataset: { midFreeform: String(an.freeform) } }, t('midsurface.freeform', { n: an.freeform })) : null);
    } else {
      const joints = S.result?.joints || [], open = S.result?.open || [];
      body = el('div', {},
        joints.length
          ? el('div', { className: 'pc-mid-scroll' }, el('table', { className: 'pc-mid-table', dataset: { midJoints: String(joints.length) } },
            el('thead', {}, el('tr', {}, ...['midsurface.col_joint', 'midsurface.col_angle', 'midsurface.col_walls'].map((k) => el('th', { scope: 'col' }, t(k))))),
            el('tbody', {}, ...joints.map((j, i) => el('tr', { dataset: { midJoint: String(i + 1), midJointKind: j.kind }, tabIndex: 0, onclick: () => { zoomTo(j); light(null, j); }, onkeydown: (e) => { if (e.key === 'Enter') { zoomTo(j); light(null, j); } }, onmouseenter: () => light([S.an.pairs[j.a - 1].a, S.an.pairs[j.a - 1].b, S.an.pairs[j.b - 1].a, S.an.pairs[j.b - 1].b], j), onmouseleave: () => light(null) },
              el('td', {}, j.kind), el('td', { className: 'tabular' }, fmt(j.angle, 1) + '°'), el('td', {}, wallName(j.a) + ' · ' + wallName(j.b)))))))
          : el('p', { className: 'pc-note', dataset: { midNoJoints: '1' } }, t('midsurface.no_joints')),
        open.length ? el('p', { className: 'pc-note', dataset: { midOpen: String(open.length) } }, t('midsurface.open', { list: open.map((o) => wallName(o.a) + ' · ' + wallName(o.b)).join(', ') })) : null,
        joints.length ? el('div', { className: 'pc-mid-row' }, button(t('midsurface.csv'), 'midCsv', () => {
          const head = ['midsurface.col_joint', 'midsurface.col_angle', 'midsurface.col_wall_a', 'midsurface.col_wall_b', 'midsurface.col_x', 'midsurface.col_y', 'midsurface.col_z'].map((k) => t(k));
          const base = String(host.part.name || 'part').replace(/[^A-Za-z0-9 _-]/g, '').trim() || 'part';
          host.downloadBlob(base + '-joints.csv', new Blob([MS.jointsCsv(joints, head, wallLong)], { type: 'text/csv' }), 'text/csv');
        })) : null);
    }

    const any = S.ticks.some(Boolean);
    S.box.replaceChildren(...[
      el('div', { className: 'pc-mid-head' }, el('strong', {}, t('midsurface.title')), button('×', 'midClose', close, 'pc-mid-x', { ariaLabel: t('midsurface.close'), title: t('midsurface.close') })),
      el('p', { className: 'pc-note' }, t('midsurface.intro')),
      el('div', { className: 'pc-mid-row' }, field(t('midsurface.greatest'), maxT), field(t('midsurface.position'), pos)),
      el('label', { className: 'pc-mid-check' }, joinBox, ' ', t('midsurface.join')),
      el('div', { className: 'pc-mid-tabs', role: 'tablist' }, tab('walls', t('midsurface.tab_walls')), tab('joints', t('midsurface.tab_joints'))),
      body,
      S.error ? el('p', { className: 'pc-err' }, t('midsurface.failed', { why: S.error })) : null,
      el('div', { className: 'pc-mid-row pc-mid-foot' },
        button(t('midsurface.build'), 'midBuild', () => {
          let made;
          const an2 = S.an, ticks = S.ticks, opts = { position: S.position, join: S.join, typed: S.typed };
          try {
            if (!showSurfaces()) return;
            made = make(an2, ticks, opts, t('midsurface.body_name'));
          } catch (e) { if (S) { S.error = String(e?.message || e); draw(); } return; }
          close();
          const o = made.out;
          getHost().status(t(o.open.length ? 'midsurface.built_open' : 'midsurface.built', { n: made.ids.length, joints: o.joints.length, area: fmt(o.area, 1), open: o.open.length }) + (made.ids.length ? ' ' + t('midsurface.see_through') : ''), true);
        }, 'pc-btn btn-plot btn-xs-cc is-primary', { disabled: !any }))].filter(Boolean));
  }

  function open() {
    const host = getHost();
    close();
    if (!usable(host.regen) || !host.manifold) { host.status(t('midsurface.no_solid'), true); return; }
    const rec = host.part.studies?.[KEY];
    const box = host.el('section', { className: 'pc-mid', role: 'dialog', ariaLabel: t('midsurface.title'), dataset: { midsurface: '1' } });
    S = { box, tab: 'walls', typed: rec?.maxT || 0, position: rec ? rec.position : 0.5, join: rec ? rec.join : true, under: '', error: '' };
    try { find(); } catch (e) { S = null; host.status(t('midsurface.failed', { why: String(e?.message || e) }), true); return; }
    S.onKey = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } };
    document.addEventListener('keydown', S.onKey, true);
    document.body.append(box);
    draw();
    box.querySelector('[data-mid-max]')?.focus();
  }

  return { open, close };
}
