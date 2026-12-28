/* SPDX-License-Identifier: Apache-2.0 */
/**
 * support-marks-ui.js — MW.1359: the Support regions block of PartCraft's Print stage: pick faces or a sketch area, mark them
 * Support here or No support here, and the list of marks (show or hide, switch, delete). One Undo per change.
 *
 *   mountSupportMarks({ pc, THREE, el, t, redraw, showPart(on) }) → { block(stageBtn) → node | null, overlay(), stop(), marking() }
 */
import { addFaceMarks, addSketchMark, findMarkFace, regionsOf, MODES } from './support-marks.js';
import { markPart, sketchOfPart } from './threemf-part.js';

const OVERLAY = 'support-marks';
const token = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
export const supportColor = (mode) => token(mode === 'block' ? '--layer-magenta' : '--layer-cyan', mode === 'block' ? '#9A1F86' : '#00707E');

export function mountSupportMarks({ pc, THREE, el, t, redraw, showPart }) {
  let marking = false, was = null, areaValue = '', bodyValue = '';
  const picked = new Set();
  const list = () => pc.part?.supportMarks || [];
  const commit = (label, fn) => { pc.commitView(label, fn); redraw(); overlay(); };
  const keep = (next) => { if (next.length) pc.part.supportMarks = next; else delete pc.part.supportMarks; if (!next.some((m) => m.mode === 'enforce')) delete pc.part.supportOnlyMarked; };

  /** The marked triangles of the part as a tint on the view (only while the part itself is shown). */
  function overlay(show = marking) {
    const view = pc.view, regen = pc.regen;
    if (!show || !regen?.mesh) { view.setOverlay(OVERLAY, null); return; }
    const shown = list().filter((m) => !m.hidden), group = new THREE.Group();
    const got = markPart({ ...pc.part, supportMarks: shown }, regen, regen.mesh);
    if (got.support) {
      const P = got.mesh.positions, I = got.mesh.indices;
      for (const mode of MODES) {
        const pos = [];
        got.support.forEach((s, k) => { if (s === mode) for (let c = 0; c < 3; c++) { const v = I[k * 3 + c]; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } });
        if (!pos.length) continue;
        const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: supportColor(mode), transparent: true, opacity: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })));
      }
    }
    view.setOverlay(OVERLAY, group);
    view.render?.();
  }

  const highlight = () => {
    const mesh = pc.regen?.mesh, tris = [];
    if (mesh?.triFace) mesh.triFace.forEach((f, k) => { if (picked.has(f)) tris.push(k); });
    pc.view.setHighlight(tris.length ? { kind: 'faces', tris } : null);
  };
  function start() {
    if (marking) return;
    marking = true;
    picked.clear();
    showPart(true);
    was = pc.view.onPick;
    pc.view.onPick = (hit) => {
      const f = hit?.kind === 'face' ? (hit.face ?? pc.regen?.mesh?.triFace?.[hit.tri]) : null;
      if (f === null || f === undefined || !pc.regen.faces?.[f]?.name) return;
      if (picked.has(f)) picked.delete(f); else picked.add(f);
      highlight(); redraw();
    };
    redraw(); overlay();
  }
  function stop(draw = true) {
    if (!marking) return;
    marking = false;
    picked.clear();
    pc.view.onPick = was;
    pc.view.setHighlight(null);
    pc.view.setOverlay(OVERLAY, null);
    showPart(false);
    if (draw) redraw();
  }
  function markPicked(mode) {
    const faces = pc.regen.faces, at = [...picked];
    if (!at.length) return;
    picked.clear(); pc.view.setHighlight(null);
    commit(t('ps.smark.undo.add'), () => keep(addFaceMarks(list(), faces, at, mode)));
  }

  const areas = () => (pc.part?.features || []).filter((f) => f.type === 'sketch' && f.sketch)
    .flatMap((f) => (sketchOfPart(pc.part, pc.regen)(f.id) ? regionsOf(f.sketch).map((r) => ({ key: f.id + ':' + r.region, sketch: f.id, name: f.name || f.id, region: r.region, area: r.area })) : []));
  const bodies = () => {
    const ids = (pc.regen?.bodies || []).map((b) => b.id);
    return ids.length > 1 && pc.regen.faceBody ? ids.map((id) => ({ id, name: pc.part.bodyInfo?.[id]?.name || id })) : [];
  };
  function nameOf(m) {
    if (m.on.kind === 'face') { const i = findMarkFace(pc.regen?.faces, m.on.ref); return t('ps.smark.row.face', { n: i < 0 ? '?' : i + 1 }); }
    const f = pc.part.features.find((x) => x.id === m.on.sketch);
    return t('ps.smark.row.area', { name: f?.name || m.on.sketch, n: m.on.region + 1 });
  }

  const btn = (key, data, onclick, cls = 'btn-line btn-xs-cc', disabled = false) => el('button', { type: 'button', className: cls, dataset: data, disabled, onclick }, t(key));

  function block() {
    if (pc.mode === 'assembly' || !pc.part) return null;
    const rows = [el('h3', { className: 'pc-props-sub ps-head' }, t('ps.smark.h'))];
    if (!pc.regen?.faces || !pc.regen?.mesh) rows.push(el('p', { className: 'pc-note ps-note', dataset: { smarkNoFaces: '' } }, t('ps.smark.no_faces')));
    else if (!marking) rows.push(el('div', { className: 'ps-row' }, btn('ps.smark.start', { smarkStart: '' }, start)));
    else {
      rows.push(el('p', { className: 'pc-note ps-note', role: 'status', dataset: { smarkPicked: String(picked.size) } }, t('ps.smark.picked', { n: picked.size })),
        el('div', { className: 'ps-row' },
          btn('ps.smark.enforce', { smarkEnforce: '' }, () => markPicked('enforce'), 'btn-line btn-xs-cc', !picked.size),
          btn('ps.smark.block', { smarkBlock: '' }, () => markPicked('block'), 'btn-line btn-xs-cc', !picked.size),
          btn('ps.smark.done', { smarkDone: '' }, () => stop(), 'btn-plot btn-xs-cc')));
      const got = areas(), bs = bodies();
      if (got.length) {
        if (!got.some((a) => a.key === areaValue)) areaValue = got[0].key;
        const sel = el('select', { className: 'pc-input', 'aria-label': t('ps.smark.area'), dataset: { smarkArea: '' } }, ...got.map((a) => el('option', { value: a.key, selected: a.key === areaValue }, t('ps.smark.area.one', { name: a.name, n: a.region + 1, area: +a.area.toFixed(1) }))));
        sel.addEventListener('change', () => { areaValue = sel.value; });
        const bsel = bs.length ? el('select', { className: 'pc-input', 'aria-label': t('ps.smark.body'), dataset: { smarkBody: '' } }, el('option', { value: '' }, t('ps.smark.body.all')), ...bs.map((b) => el('option', { value: b.id, selected: b.id === bodyValue }, b.name))) : null;
        bsel?.addEventListener('change', () => { bodyValue = bsel.value; });
        const add = (mode) => { const a = got.find((x) => x.key === areaValue); if (a) commit(t('ps.smark.undo.add'), () => keep(addSketchMark(list(), a.sketch, a.region, bs.length ? bodyValue : '', mode))); };
        rows.push(el('label', { className: 'ps-field' }, t('ps.smark.area'), ' ', sel), bsel ? el('label', { className: 'ps-field' }, t('ps.smark.body'), ' ', bsel) : null,
          el('div', { className: 'ps-row' }, btn('ps.smark.area.enforce', { smarkAreaEnforce: '' }, () => add('enforce')), btn('ps.smark.area.block', { smarkAreaBlock: '' }, () => add('block'))));
      } else rows.push(el('p', { className: 'pc-note ps-note' }, t('ps.smark.area.none')));
    }
    if (list().length) {
      const missing = new Set(pc.regen?.mesh ? markPart(pc.part, pc.regen, pc.regen.mesh).missing : []);
      rows.push(el('ul', { className: 'ps-list', 'aria-label': t('ps.smark.h'), dataset: { smarkList: String(list().length) } }, ...list().map((m) => {
        const change = (fn, label) => commit(label, () => keep(list().flatMap((x) => (x.id === m.id ? fn(x) : [x]))));
        const mode = el('select', { className: 'pc-input', style: 'width:auto;min-width:0;margin-left:auto', 'aria-label': t('ps.smark.mode'), dataset: { smarkMode: m.id } }, ...MODES.map((v) => el('option', { value: v, selected: v === m.mode }, t('ps.smark.' + v))));
        mode.addEventListener('change', () => change((x) => [{ ...x, mode: mode.value }], t('ps.smark.undo.mode')));
        return el('li', { className: 'ps-row', style: 'display:flex;flex-wrap:nowrap;align-items:center;gap:.4rem', dataset: { smarkRow: m.id, smarkKind: m.on.kind, ...(missing.has(m.id) ? { smarkMissing: '' } : {}) } },
          el('button', { type: 'button', className: 'pc-linkbtn', title: t(m.hidden ? 'ps.smark.show' : 'ps.smark.hide'), 'aria-label': t(m.hidden ? 'ps.smark.show' : 'ps.smark.hide'), 'aria-pressed': String(!m.hidden), dataset: { smarkEye: m.id }, onclick: () => change((x) => { const { hidden, ...rest } = x; return [hidden ? rest : { ...rest, hidden: true }]; }, t('ps.smark.undo.eye')) },
            el('i', { className: 'bi ' + (m.hidden ? 'bi-eye-slash' : 'bi-eye'), 'aria-hidden': 'true' })),
          el('span', { style: 'display:inline-block;width:.75rem;height:.75rem;background:' + supportColor(m.mode), 'aria-hidden': 'true' }),
          el('span', {}, nameOf(m), missing.has(m.id) ? ' ' + t('ps.smark.lost') : ''), mode,
          el('button', { type: 'button', className: 'pc-linkbtn', 'aria-label': t('ps.smark.delete'), title: t('ps.smark.delete'), dataset: { smarkDelete: m.id }, onclick: () => change(() => [], t('ps.smark.undo.delete')) }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' })));
      })));
    }
    if (list().some((m) => m.mode === 'enforce')) {
      const box = el('input', { type: 'checkbox', checked: pc.part.supportOnlyMarked === true, dataset: { smarkOnly: '' } });
      box.addEventListener('change', () => commit(t('ps.smark.undo.only'), () => { if (box.checked) pc.part.supportOnlyMarked = true; else delete pc.part.supportOnlyMarked; }));
      rows.push(el('label', { className: 'ps-check' }, box, ' ', t('ps.smark.only')), el('p', { className: 'pc-note ps-note' }, t('ps.smark.only.note')));
    }
    return el('div', { className: 'pc-block ps-block', dataset: { supportMarks: '' } }, ...rows.filter(Boolean));
  }

  return { block, overlay: () => overlay(), stop, marking: () => marking };
}
