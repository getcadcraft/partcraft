/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-mount-ui.js — MW.1082: Assembly › Mount on this part. One placed part is selected; the window asks how deep the holes go in the
 * member, their size and whether screws go in, shows the count, and OK makes it as one undo step. Geometry: asm-mount.js.
 *
 *   createMountUi(ctx) → { open(instId), menuItem(instId) → [label, icon, run] | null, instNodes(inst), rootNodes() }
 */
import { t } from './i18n.js';
import * as MT from './asm-mount.js';
import * as F from './fastener-stack.js';
import { el } from './ui-util.js';

export function createMountUi(ctx) {
  const { ST, ask, status, field, numInput, selectInput, check, msg, btn, commitAsm, instById } = ctx;
  const asm = () => ST.asm;
  const kept = { series: 'metric', screw: null, headWasher: true, nutWasher: true };   // what the last mount chose, for the next
  const selected = () => (ST.asmSel?.kind === 'inst' ? ST.asmSel.id : null);

  /** The right-click and menu entry of a placed part (not offered for a screw of a hole set or a part that has a mount). */
  const menuItem = (instId) => {
    const i = instById(instId);
    return i && !i.hs && ST.mode === 'assembly' && !MT.mountOf(asm(), instId) ? [t('mw1082.menu'), 'bi-box-arrow-in-down', () => open(instId)] : null;
  };

  async function open(instId = selected()) {
    const inst = instId && instById(instId);
    if (!inst || ST.mode !== 'assembly' || !ST.asm) { status(t('mw1082.err_select'), true); return; }
    if (MT.mountOf(asm(), inst.id)) { status(t('mw1082.err_has', { name: inst.name }), true); return; }
    const world = () => ST.asmPlace.world;
    const target = MT.mountTarget(asm(), ST.asmBuilds, world(), inst.id);
    if (target.error) { status(t(target.error, target.vars), true); return; }   // touches nothing: say so, change nothing
    const tgt = instById(target.inst);
    const found = MT.mountHoles(asm(), ST.asmBuilds, world(), inst.id, target);
    const d = { depth: 'through', typed: false, d: found.holes[0]?.d || 6.6, screws: true, ...kept };
    const body = el('div', { dataset: { mountDialog: '' } });
    const draw = () => {
      const S = F.SERIES[d.series] || F.SERIES.metric;
      if (!S.screws.includes(d.screw)) d.screw = S.screws[0];
      const through = d.depth === 'through', n = found.holes.length;
      const sel = (label, value, options, attr, set) => { const s = selectInput(options, value, (v) => { set(v); setTimeout(draw, 0); }); s.dataset[attr] = ''; return field(label, s); };
      const box = (label, key, attr, off = false) => { const c = check(label, !!d[key] && !off, (v) => { d[key] = v; setTimeout(draw, 0); }); c.dataset[attr] = ''; if (off) c.querySelector('input').disabled = true; return c; };
      const dia = numInput(d.d, (v) => { d.d = v; setTimeout(draw, 0); }, { min: 0 }); dia.dataset.mountDiameter = '';
      const withScrews = through && d.screws;
      const grid = el('div', { className: 'pc-props' },
        ...sel(t('mw1082.depth'), d.depth, [['wall', t('mw1082.depth.wall')], ['through', t('mw1082.depth.through')]], 'mountDepth', (v) => { d.depth = v; }),
        ...sel(t('mw1082.dia'), d.typed ? 'typed' : 'part', [['part', t('mw1082.dia.part')], ['typed', t('mw1082.dia.typed')]], 'mountDiaMode', (v) => { d.typed = v === 'typed'; }),
        ...(d.typed ? field(t('mw1082.dia.value'), dia) : []),
        box(t('mw1082.screws'), 'screws', 'mountScrews', !through),
        ...(withScrews ? [
          ...sel(t('asm.fasten.series'), d.series, Object.keys(F.SERIES).map((k) => [k, t('asm.fasten.series.' + k)]), 'mountSeries', (v) => { d.series = v; d.screw = null; }),
          ...sel(t('asm.fasten.screw'), d.screw, S.screws.map((k) => [k, t('asm.fasten.screw.' + k)]), 'mountScrew', (v) => { d.screw = v; }),
          box(t('asm.fasten.head_washer'), 'headWasher', 'mountHeadWasher', !S.washer),
          box(t('asm.fasten.nut_washer'), 'nutWasher', 'mountNutWasher', !S.washer)] : []),
        el('p', { className: 'span pc-note', dataset: { mountSide: '' } }, t('mw1082.side_effects')));
      const count = el('p', { className: 'pc-props-sub', dataset: { mountCount: String(n) } }, t(withScrews ? 'mw1082.preview_screws' : 'mw1082.preview', { n, target: tgt.name, screws: n }));
      const notes = [];
      if (found.skipped) notes.push(el('p', { className: 'pc-note', dataset: { mountSkipped: String(found.skipped) } }, t('mw1082.skipped', { n: found.skipped })));
      if (!through) notes.push(el('p', { className: 'pc-note', dataset: { mountOneWall: '' } }, t('mw1082.one_wall_note')));
      body.replaceChildren(grid, count, ...notes);
    };
    draw();
    const asked = ask({ title: t('mw1082.title', { name: inst.name }), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('mw1082.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    const owner = ST.asm;
    const answer = await asked;
    ctx.highlightAsm();
    if (answer !== 'ok' || ST.asm !== owner) return;
    for (const k of ['series', 'screw', 'headWasher', 'nutWasher']) kept[k] = d[k];
    let out;
    try {
      out = commitAsm(t('mw1082.undo.add'), () => MT.addMount(asm(), ST.asmBuilds, world(), {
        inst: inst.id, depth: d.depth, d: d.typed ? d.d : null, screws: d.screws,
        opts: { series: d.series, screw: d.screw, headWasher: d.headWasher, nutWasher: d.nutWasher }, cutRun: (a, b, w) => ST.cuts.runWith(a, b, w),
      }));
    } catch (e) { status(e.message, true); return; }
    ST.asmSel = { kind: 'inst', id: inst.id };
    ctx.renderAll(); ctx.highlightAsm();
    status(t('mw1082.done.' + (out.note || 'screws'), { n: out.holes, target: tgt.name, screws: out.screws }), true);
  }

  function remove(id) {
    const m = (asm().mounts || []).find((x) => x.id === id);
    if (!m) return;
    commitAsm(t('mw1082.undo.remove'), () => MT.removeMount(asm(), id));
    ST.asmSel = { kind: 'inst', id: m.inst };
    status(t('mw1082.removed'), true);
    ctx.renderAll(); ctx.highlightAsm();
  }

  /** In the mounted part's panel: where it is mounted, with Remove mount. */
  function instNodes(inst) {
    const m = MT.mountOf(asm(), inst.id);
    if (!m) return [];
    const onto = instById(m.onto), set = (asm().holeSets || []).find((s) => s.id === m.set);
    return [el('div', { className: 'pc-block', dataset: { mountRow: m.id } },
      el('p', { className: 'pc-note', style: 'white-space:normal' }, t(m.set ? 'mw1082.row_screws' : 'mw1082.row', { n: m.cuts.length, target: onto?.name || '', screws: set?.items.length || 0 })),
      btn(t('mw1082.remove'), () => remove(m.id), 'pc-btn btn-line btn-xs-cc', { dataset: { mountRemove: m.id } }))];
  }

  /** A mount whose part has left its member: said in words, like an assembly cut whose face is gone. */
  function rootNodes() {
    if (!asm()?.mounts?.length || !ST.asmPlace?.world) return [];
    return MT.mountProblems(asm(), ST.asmBuilds, ST.asmPlace.world).map((p) => msg(t('mw1082.problem.off', { name: instById(p.inst)?.name || p.inst, target: instById(p.onto)?.name || p.onto }), 'is-error'));
  }

  return { open, menuItem, instNodes, rootNodes };
}
