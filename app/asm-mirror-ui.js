/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-mirror-ui.js — the panel's parts for mirrored components (0.14 MW.232): the Mirror component window, the click on a flat
 * face that gives the plane, and what a source or a mirrored copy says. The logic is asm-mirror.js (Node-tested).
 *   createMirrorUi(ctx) → { instSections(inst), pick(hit) → taken?, panel() → { head, nodes } | null }
 *   ctx = { ST, ask, status, btn, field, numInput, selectInput, check, msg, commitAsm, instById, mateFromHit, renderAll, highlightAsm }
 */
import { t } from './i18n.js';
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit
import * as MI from './asm-mirror.js';
import { el } from './ui-util.js';
import * as SR from './asm-sub-read.js';   // 0.14 MW.557: a whole sub-assembly

export function createMirrorUi(ctx) {
  const { ST, ask, status, btn, field, numInput, selectInput, msg, commitAsm, instById, mateFromHit } = ctx;
  let mode = null;   // waiting for a face: { inst, kind, asm }
  const asm = () => ST.asm;
  const live = () => { if (mode && (ST.mode !== 'assembly' || mode.asm !== ST.asm || (mode.sub ? !SR.subById(ST.asm, mode.sub) : !instById(mode.inst)))) mode = null; return mode; };
  const redraw = () => { ctx.renderAll(); ctx.highlightAsm(); };
  const select = (id) => { ST.asmSel = { kind: 'inst', id }; redraw(); };

  function stop() { if (!mode) return false; mode = null; redraw(); return true; }
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !live() || document.querySelector('.pc-dialog')) return;
    e.preventDefault(); e.stopPropagation(); stop();
  }, true);

  function make(sourceId, plane, kind) {
    try {
      const source = instById(sourceId);
      const sym = kind === 'same' ? MI.symmetryPlane(ST.asmBuilds.get(source.part)) : null;
      const m = commitAsm(t('mw232.mirror.undo.add'), () => MI.addMirror(asm(), sourceId, { plane, mode: kind, sym }));
      select(m.copy);
      status(t('mw232.mirror.made', { name: instById(m.copy).name, source: instById(sourceId).name }), true);
    } catch (e) { status(e.message, true); redraw(); }
  }

  /** 0.14 MW.557: mirror every part of a sub-assembly in one plane. */
  function makeSub(subId, plane, kind) {
    try {
      const sub = SR.subById(asm(), subId);
      const r = commitAsm(t('mw557.mirror.undo.sub'), () => MI.addMirrorSub(asm(), subId, { plane, mode: kind, builds: ST.asmBuilds }));
      redraw();
      status(t('mw557.mirror.sub_made', { name: sub.name, n: r.mirrors.length }) + (r.left.length ? ' ' + t('mw557.mirror.sub_left', { n: r.left.length, names: r.left.slice(0, 5).join(', ') }) : ''), true);
    } catch (e) { status(e.message, true); redraw(); }
  }

  async function openSub(subId) {
    const sub = SR.subById(asm(), subId);
    if (!sub) return;
    if (SR.subMembers(asm(), subId).some((i) => !ST.asmBuilds.get(i.part)?.mesh)) { status(t('asm.fasten.building'), true); return; }
    const d = { plane: 'x', offset: 0, mode: 'auto' };
    const body = el('div', { dataset: { mirrorSubDialog: '' } });
    const draw = () => {
      const plane = selectInput([['x', t('mw232.mirror.plane_x')], ['y', t('mw232.mirror.plane_y')], ['z', t('mw232.mirror.plane_z')], ['face', t('mw232.mirror.plane_face')]], d.plane, (v) => { d.plane = v; draw(); });
      plane.dataset.mirrorPlane = '';
      const offset = numInput(d.offset, (v) => { d.offset = v; });
      offset.dataset.mirrorOffset = '';
      const kind = selectInput([['auto', t('mw557.mirror.mode_auto')], ['hand', t('mw557.mirror.mode_all_hand')]], d.mode, (v) => { d.mode = v; });
      kind.dataset.mirrorMode = '';
      body.replaceChildren(el('div', { className: 'pc-props' },
        ...field(t('mw232.mirror.plane'), plane),
        ...(d.plane === 'face' ? [] : field(t('mw232.mirror.offset'), offset)),
        ...field(t('mw232.mirror.mode'), kind),
        el('p', { className: 'span pc-note' }, t('mw557.mirror.sub_note'))));
    };
    draw();
    const owner = ST.asm;
    if (await ask({ title: t('mw557.mirror.sub_title', { name: sub.name }), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('mw232.mirror.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] }) !== 'ok' || ST.asm !== owner || !SR.subById(ST.asm, subId)) return;
    if (d.plane === 'face') {
      mode = { sub: subId, kind: d.mode, asm: ST.asm };
      ST.jointPick = null; ST.asmSel = null;
      redraw();
      status(t('mw232.mirror.pick'), true);
    } else makeSub(subId, { kind: 'base', axis: d.plane, offset: d.offset }, d.mode);
  }

  const subSection = (g) => el('div', { className: 'pc-block pc-actions' }, btn(t('mw557.mirror.sub_button'), () => openSub(g.id), 'pc-btn btn-line btn-xs-cc', { dataset: { mirrorSub: g.id } }));

  async function open(sourceId) {
    const source = instById(sourceId), build = ST.asmBuilds.get(source.part);
    if (!build?.mesh) { status(t('asm.fasten.building'), true); return; }
    const symmetric = !!MI.symmetryPlane(build);
    const d = { plane: 'x', offset: 0, mode: 'hand' };
    const body = el('div', { dataset: { mirrorDialog: '' } });
    const draw = () => {
      const plane = selectInput([['x', t('mw232.mirror.plane_x')], ['y', t('mw232.mirror.plane_y')], ['z', t('mw232.mirror.plane_z')], ['face', t('mw232.mirror.plane_face')]], d.plane, (v) => { d.plane = v; draw(); });
      plane.dataset.mirrorPlane = '';
      const offset = numInput(d.offset, (v) => { d.offset = v; });
      offset.dataset.mirrorOffset = '';
      const kind = selectInput([['hand', t('mw232.mirror.mode_hand')], ...(symmetric ? [['same', t('mw232.mirror.mode_same')]] : [])], d.mode, (v) => { d.mode = v; draw(); });
      kind.dataset.mirrorMode = '';
      body.replaceChildren(el('div', { className: 'pc-props' },
        ...field(t('mw232.mirror.plane'), plane),
        ...(d.plane === 'face' ? [] : field(t('mw232.mirror.offset'), offset)),
        ...field(t('mw232.mirror.mode'), kind),
        el('p', { className: 'span pc-note', dataset: { mirrorSymmetric: symmetric ? '1' : '0' } }, t(symmetric ? 'mw232.mirror.is_symmetric' : 'mw232.mirror.not_symmetric', { name: source.name })),
        el('p', { className: 'span pc-note' }, t(d.mode === 'same' ? 'mw232.mirror.note_same' : 'mw232.mirror.note_hand'))));
    };
    draw();
    const owner = ST.asm;
    if (await ask({ title: t('mw232.mirror.title', { name: source.name }), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('mw232.mirror.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] }) !== 'ok' || ST.asm !== owner || !instById(sourceId)) return;
    if (d.plane === 'face') {
      mode = { inst: sourceId, kind: d.mode, asm: ST.asm };
      ST.jointPick = null; ST.asmSel = null;
      redraw();
      status(t('mw232.mirror.pick'), true);
    } else make(sourceId, { kind: 'base', axis: d.plane, offset: d.offset }, d.mode);
  }

  /** A click in the view while a face is waited for. → true when taken. */
  function pick(h) {
    if (!live()) return false;
    if (!h || h.kind !== 'face' || !h.inst) { status(t('mw232.mirror.pick'), true); return true; }
    const end = mateFromHit(h);
    if (!end) { status(t('app.joint.face_curved'), true); return true; }
    const m = mode;
    mode = null;
    if (m.sub) makeSub(m.sub, { kind: 'face', inst: end.inst, plane: end.plane }, m.kind);
    else make(m.inst, { kind: 'face', inst: end.inst, plane: end.plane }, m.kind);
    return true;
  }

  const panel = () => (live() ? { head: t('mw232.mirror.head'), nodes: [msg(t('mw232.mirror.pick')), el('div', { className: 'pc-block pc-actions' }, btn(t('app.btn.cancel'), () => stop(), 'pc-btn btn-line btn-xs-cc', { dataset: { mirrorStop: '' } }))] } : null);

  const planeWords = (p) => (p.kind === 'face' ? t('mw232.mirror.on_face', { name: instById(p.inst)?.name || '' }) : PU.say(t, 'mw232.mirror.on_base', { plane: t('mw232.mirror.plane_' + p.axis), offset: p.offset }, { offset: 'len' }));

  function instSections(inst) {
    const head = el('span', { className: 'pc-props-sub' }, t('mw232.mirror.head'));
    const own = MI.mirrorOf(asm(), inst.id);
    if (own) {
      const copy = instById(own.copy);
      return [el('div', { className: 'pc-block', dataset: { mirrorOf: own.id } }, head,
        el('p', { className: 'pc-note' }, t(own.mode === 'same' ? 'mw232.mirror.is_copy_same' : 'mw232.mirror.is_copy_hand', { name: instById(own.source)?.name || '', plane: planeWords(own.plane) })),
        own.set ? el('p', { className: 'pc-note', dataset: { mirrorSetNote: own.set } }, t('mw557.mirror.set_note', { n: MI.mirrorSetOf(asm(), own.set).length, sub: SR.subById(asm(), own.sub)?.name || '' })) : null,
        own.set ? el('div', { className: 'pc-actions' },
          btn(t('mw557.mirror.break_set'), () => { const n = MI.mirrorSetOf(asm(), own.set).length; commitAsm(t('mw557.mirror.undo.break_set'), () => MI.breakMirrorSet(asm(), own.set)); status(t('mw557.mirror.broke_set', { n })); redraw(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { mirrorSetBreak: '' } }),
          btn(t('mw557.mirror.delete_set'), () => { const source = own.source; commitAsm(t('mw557.mirror.undo.delete_set'), () => MI.deleteMirrorSet(asm(), own.set)); select(source); }, 'pc-btn btn-line btn-danger btn-xs-cc is-danger', { dataset: { mirrorSetDelete: '' } })) : null,
        el('div', { className: 'pc-actions' },
          btn(t('mw9.select_source'), () => select(own.source), 'pc-btn btn-line btn-xs-cc', { dataset: { mirrorSource: '' } }),
          btn(t('mw232.mirror.break'), () => { commitAsm(t('mw232.mirror.undo.break'), () => MI.breakMirror(asm(), own.id)); status(t('mw232.mirror.broke', { name: copy.name })); redraw(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { mirrorBreak: '' } }),
          btn(t('mw232.mirror.delete'), () => { const source = own.source; commitAsm(t('mw232.mirror.undo.delete'), () => MI.deleteMirror(asm(), own.id)); status(t('app.asm.removed', { name: copy.name })); select(source); }, 'pc-btn btn-line btn-danger btn-xs-cc is-danger', { dataset: { mirrorDelete: '' } })))];
    }
    if (inst.pat || inst.hs || inst.sub || asm().parts[inst.part].part.mirrored) return [];
    return [el('div', { className: 'pc-block', dataset: { mirrorNew: '' } }, head,
      el('div', { className: 'pc-actions' }, btn(t('mw232.mirror.button'), () => open(inst.id), 'pc-btn btn-line btn-xs-cc', { dataset: { mirrorOpen: '' } })))];
  }

  return { instSections, pick, panel, subSection };
}
