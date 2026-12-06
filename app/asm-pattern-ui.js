/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-pattern-ui.js — the panels of component patterns (0.13 MW.9). The logic is asm-pattern.js (Node-tested); this only draws
 * the two "Pattern" buttons on a part, and the panel of a chosen pattern (count, spacing / angle, direction / axis).
 *   createPatternUi(ctx) → { instSections(inst), panel(pattern) → { head, nodes } }
 * ctx: el, V, A, asm(), builds, commitAsm, status, renderAll, select(kind, id), btn, field, numInput
 */
import { t } from './i18n.js';
import * as PAT from './asm-pattern.js';

export function createPatternUi(ctx) {
  const { el, V } = ctx;
  const asm = () => ctx.asm;
  const f3 = (v) => V.fmt(v, 3);

  /** A first spacing that leaves a gap: the part's width along the direction, one and a half times. */
  function defaultSpacing(inst, dir) {
    const b = ctx.builds.get(inst.part)?.stats?.bbox;
    if (!b) return 50;
    const m = inst.place, d = [0, 1, 2].map((k) => m[4 * k] * dir[0] + m[4 * k + 1] * dir[1] + m[4 * k + 2] * dir[2]);   // the direction in the part's own axes
    const size = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
    const w = Math.abs(d[0]) * size[0] + Math.abs(d[1]) * size[1] + Math.abs(d[2]) * size[2];
    return Math.max(1, Math.round(w * 1.5 * 10) / 10) || 50;
  }
  /** A first axis that does not pass through the part's origin: up (Y), else Z, else X, through the assembly origin. */
  function defaultAxis(inst) {
    const o = V.applyMat(inst.place, [0, 0, 0]);
    for (const d of [[0, 1, 0], [0, 0, 1], [1, 0, 0]]) { const r = V.sub(o, [0, 0, 0]); if (V.len(V.sub(r, V.mul(d, V.dot(r, d)))) > 1e-6) return d; }
    return [0, 1, 0];
  }

  function make(inst, kind) {
    try {
      const dir = [1, 0, 0];
      const o = kind === 'linear' ? { kind, count: 4, dir, spacing: defaultSpacing(inst, dir) } : { kind, count: 6, axisPoint: [0, 0, 0], axisDir: defaultAxis(inst), angle: 360 };
      const p = ctx.commitAsm(t('mw9.undo.add'), () => PAT.addPattern(asm(), inst.id, o));
      ctx.status(t('mw9.made', { name: p.name, n: p.count - 1 }));
      ctx.select('pattern', p.id);
    } catch (err) { ctx.status(err.message); }
  }

  function instSections(inst) {
    const p = PAT.patternOf(asm(), inst.id);
    if (p) {
      return [el('div', { className: 'pc-block', 'data-pattern-of': p.id },
        el('span', { className: 'pc-props-sub' }, t('mw9.title')),
        el('p', { className: 'pc-note' }, t(p.source === inst.id ? 'mw9.is_source' : 'mw9.is_copy', { name: p.name })),
        el('div', { className: 'pc-actions' }, ctx.btn(t('mw9.open'), () => ctx.select('pattern', p.id), 'pc-btn', { 'data-pattern-open': '' })))];
    }
    if (inst.sub) return [];
    return [el('div', { className: 'pc-block', 'data-pattern-new': '' },
      el('span', { className: 'pc-props-sub' }, t('mw9.title')),
      el('div', { className: 'pc-actions' },
        ctx.btn(t('mw9.linear'), () => make(inst, 'linear'), 'pc-btn', { 'data-pattern-linear': '' }),
        ctx.btn(t('mw9.circular'), () => make(inst, 'circular'), 'pc-btn', { 'data-pattern-circular': '' })),
      el('p', { className: 'pc-note' }, t('mw9.note_new')))];
  }

  function panel(p) {
    const src = asm().instances.find((i) => i.id === p.source);
    const set = (ch) => { try { ctx.commitAsm(t('mw9.undo.edit'), () => PAT.editPattern(asm(), p.id, ch)); } catch (err) { ctx.status(err.message); ctx.renderAll(); } };
    const num = (value, key, attrs, opts = {}) => { const i = ctx.numInput(value, (v) => set({ [key]: v }), opts); i.dataset[attrs] = ''; return i; };
    const vec = (v, key, tag) => ['x', 'y', 'z'].map((ax, k) => { const i = ctx.numInput(v[k], (x) => { const n = [...v]; n[k] = x; set({ [key]: n }); }); i.dataset[tag + ax.toUpperCase()] = ''; return i; });
    const name = el('input', { type: 'text', className: 'pc-input', value: p.name, maxLength: 60, 'data-pattern-name': '' });
    name.addEventListener('change', () => set({ name: name.value }));
    const grid = [...ctx.field(t('mw9.name'), name), ...ctx.field(t('mw9.count'), num(p.count, 'count', 'patternCount', { min: 2, max: PAT.MAX_COUNT, step: 1 }))];
    if (p.kind === 'linear') {
      const d = vec(p.dir, 'dir', 'patternDir');
      grid.push(...ctx.field(t('mw9.spacing'), num(p.spacing, 'spacing', 'patternSpacing')),
        ...ctx.field(t('mw9.dir', { axis: 'X' }), d[0]), ...ctx.field(t('mw9.dir', { axis: 'Y' }), d[1]), ...ctx.field(t('mw9.dir', { axis: 'Z' }), d[2]));
    } else {
      const a = vec(p.axisDir, 'axisDir', 'patternAxisDir'), o = vec(p.axisPoint, 'axisPoint', 'patternAxisPoint');
      grid.push(...ctx.field(t('mw9.angle'), num(p.angle, 'angle', 'patternAngle', { min: 0.001, max: 360 })),
        ...ctx.field(t('mw9.axis_dir', { axis: 'X' }), a[0]), ...ctx.field(t('mw9.axis_dir', { axis: 'Y' }), a[1]), ...ctx.field(t('mw9.axis_dir', { axis: 'Z' }), a[2]),
        ...ctx.field(t('mw9.axis_point', { axis: 'X' }), o[0]), ...ctx.field(t('mw9.axis_point', { axis: 'Y' }), o[1]), ...ctx.field(t('mw9.axis_point', { axis: 'Z' }), o[2]));
    }
    const facts = p.kind === 'linear' ? t('mw9.facts_linear', { n: p.count, last: f3(p.spacing * (p.count - 1)) }) : t('mw9.facts_circular', { n: p.count, step: f3(PAT.stepOf(p)) });
    const brk = () => { ctx.commitAsm(t('mw9.undo.break'), () => PAT.breakPattern(asm(), p.id)); ctx.status(t('mw9.broke', { n: p.copies.length })); ctx.select('inst', p.source); };
    const del = () => { ctx.commitAsm(t('mw9.undo.delete'), () => PAT.deletePattern(asm(), p.id)); ctx.status(t('mw9.deleted', { name: p.name })); ctx.select('inst', p.source); };
    return {
      head: p.name,
      nodes: [
        el('div', { className: 'pc-block pc-props', 'data-pattern-panel': p.id }, ...grid),
        el('p', { className: 'pc-note', 'data-pattern-facts': '' }, facts + ' ' + t('mw9.note_source', { name: src ? src.name : '' })),
        el('p', { className: 'pc-note' }, t('mw9.note_rules')),
        el('div', { className: 'pc-block pc-actions' },
          ctx.btn(t('mw9.select_source'), () => ctx.select('inst', p.source), 'pc-btn', { 'data-pattern-source': '' }),
          ctx.btn(t('mw9.break'), brk, 'pc-btn', { 'data-pattern-break': '' }),
          ctx.btn(t('mw9.delete'), del, 'pc-btn is-danger', { 'data-pattern-delete': '' })),
      ],
    };
  }
  return { instSections, panel };
}
