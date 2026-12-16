/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-pattern-ui.js — the panels of component patterns (0.13 MW.9). The logic is asm-pattern.js (Node-tested); this only draws
 * the two "Pattern" buttons on a part, and the panel of a chosen pattern (count, spacing / angle, direction / axis).
 *   createPatternUi(ctx) → { instSections(inst), panel(pattern) → { head, nodes } }   (0.14 MW.232: along a path)
 * ctx: el, V, A, asm(), builds, commitAsm, status, renderAll, select(kind, id), btn, field, numInput
 */
import { t } from './i18n.js';
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit
import { dropFormula } from './asm-params.js';   // 0.14 MW.556: =formulas in count and spacing
import { formulaBox } from './asm-params-ui.js';
import * as PAT from './asm-pattern.js';
import * as HS from './asm-holeset.js';   // 0.14 MW.557: repeat on matching holes
import { pathChoices, worldPath } from './asm-path.js';   // 0.14 MW.232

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

  const choices = (skip) => pathChoices(asm(), ctx.builds, new Set(skip));

  function make(inst, kind) {
    try {
      const dir = [1, 0, 0];
      let o;
      if (kind === 'path') {
        const first = choices([inst.id])[0];
        if (!first) { ctx.status(t('mw232.path.no_sketch'), true); return; }
        o = { kind, count: 6, path: first, mode: 'equal', spacing: defaultSpacing(inst, dir), turn: true };
      } else o = kind === 'linear' ? { kind, count: 4, dir, spacing: defaultSpacing(inst, dir) } : { kind, count: 6, axisPoint: [0, 0, 0], axisDir: defaultAxis(inst), angle: 360 };
      const p = ctx.commitAsm(t('mw9.undo.add'), () => PAT.addPattern(asm(), inst.id, o));
      ctx.status(t('mw9.made', { name: p.name, n: p.count - 1 }));
      ctx.select('pattern', p.id);
    } catch (err) { ctx.status(err.message); }
  }

  /** 0.14 MW.557: a copy of a joined part on every matching hole of the part it is joined to. */
  function repeat(inst) {
    try {
      const world = ctx.place?.world;
      if (!world) { ctx.status(t('asm.fasten.building')); return; }
      const set = ctx.commitAsm(t('mw557.rep.undo.add'), () => HS.addRepeat(asm(), ctx.builds, world, { source: inst.id }));
      ctx.status(t('mw557.rep.made', { n: set.items.length, name: inst.name, host: asm().instances.find((i) => i.id === set.inst)?.name || '' }));
      ctx.select('inst', inst.id);
    } catch (err) { ctx.status(err.message); ctx.renderAll(); }
  }

  function instSections(inst) {
    const p = PAT.patternOf(asm(), inst.id);
    if (p) {
      return [el('div', { className: 'pc-block', 'data-pattern-of': p.id },
        el('span', { className: 'pc-props-sub' }, t('mw9.title')),
        el('p', { className: 'pc-note' }, t(p.source === inst.id ? 'mw9.is_source' : 'mw9.is_copy', { name: p.name })),
        el('div', { className: 'pc-actions' }, ctx.btn(t('mw9.open'), () => ctx.select('pattern', p.id), 'pc-btn btn-line btn-xs-cc', { 'data-pattern-open': '' })))];
    }
    if (inst.sub || inst.mir || inst.hs) return [];
    return [el('div', { className: 'pc-block', 'data-pattern-new': '' },
      el('span', { className: 'pc-props-sub' }, t('mw9.title')),
      el('div', { className: 'pc-actions' },
        ctx.btn(t('mw9.linear'), () => make(inst, 'linear'), 'pc-btn btn-line btn-xs-cc', { 'data-pattern-linear': '' }),
        ctx.btn(t('mw9.circular'), () => make(inst, 'circular'), 'pc-btn btn-line btn-xs-cc', { 'data-pattern-circular': '' }),
        ctx.btn(t('mw232.path.button'), () => make(inst, 'path'), 'pc-btn btn-line btn-xs-cc', { 'data-pattern-path': '' }),
        asm().joints.some((j) => j.a.inst === inst.id || j.b.inst === inst.id) && !(asm().holeSets || []).some((x) => x.repeat?.source === inst.id)
          ? ctx.btn(t('mw557.rep.button'), () => repeat(inst), 'pc-btn btn-line btn-xs-cc', { 'data-repeat-holes': '' }) : null),
      el('p', { className: 'pc-note' }, t('mw9.note_new')),
      asm().joints.some((j) => j.a.inst === inst.id || j.b.inst === inst.id) ? el('p', { className: 'pc-note' }, t('mw557.rep.note_new')) : null)];
  }

  function panel(p) {
    const src = asm().instances.find((i) => i.id === p.source);
    const set = (ch) => { try { ctx.commitAsm(t('mw9.undo.edit'), () => { PAT.editPattern(asm(), p.id, ch); for (const k of Object.keys(ch)) dropFormula(p, k); }); } catch (err) { ctx.status(err.message); ctx.renderAll(); } };
    const num = (value, key, attrs, opts = {}) => { const i = ctx.numInput(value, (v) => set({ [key]: v }), opts); i.dataset[attrs] = ''; return i; };
    const vec = (v, key, tag) => ['x', 'y', 'z'].map((ax, k) => { const i = ctx.numInput(v[k], (x) => { const n = [...v]; n[k] = x; set({ [key]: n }); }, { kind: key === 'axisPoint' ? 'length' : 'number' }); i.dataset[tag + ax.toUpperCase()] = ''; return i; });
    const name = el('input', { type: 'text', className: 'pc-input', value: p.name, maxLength: 60, 'data-pattern-name': '' });
    name.addEventListener('change', () => set({ name: name.value }));
    // 0.14 MW.556: "=n" in the count and the spacing; the pattern takes the value first, so a refused one changes nothing
    const typed = (key, input, kind) => [input, formulaBox({ el, asm: asm(), input, target: p, key, kind, status: ctx.status,
      commit: (value, expr) => ctx.commitAsm(t('mw9.undo.edit'), () => { PAT.editPattern(asm(), p.id, { [key]: value }); p.expr = { ...p.expr, [key]: expr }; }) })];
    const field = (label, key, input, kind) => { const [box, note] = typed(key, input, kind); return [...ctx.field(label, box), note]; };
    const grid = [...ctx.field(t('mw9.name'), name), ...field(t('mw9.count'), 'count', num(p.count, 'count', 'patternCount', { min: 2, max: PAT.MAX_COUNT, step: 1 }), 'count')];
    let pathFacts = null;
    if (p.kind === 'path') {
      const list = choices([p.source, ...p.copies]);
      const now = p.path.inst + '|' + p.path.sketch;
      const options = list.map((c) => [c.inst + '|' + c.sketch, c.name]);
      if (!options.some((o) => o[0] === now)) options.unshift([now, t('mw232.path.gone')]);
      const pick = ctx.selectInput(options, now, (v) => { const [inst, sketch] = v.split('|'); set({ path: { inst, sketch } }); });
      pick.dataset.patternPathSketch = '';
      const mode = ctx.selectInput([['equal', t('mw232.path.equal')], ['spacing', t('mw232.path.spaced')]], p.mode, (v) => set({ mode: v }));
      mode.dataset.patternPathMode = '';
      const box = (key, label, tag) => { const c = el('input', { type: 'checkbox', checked: !!p[key] }); c.dataset[tag] = ''; c.addEventListener('change', () => set({ [key]: c.checked })); return el('label', { className: 'span pc-check' }, c, ' ' + label); };
      grid.push(...ctx.field(t('mw232.path.path'), pick), ...ctx.field(t('mw232.path.layout'), mode),
        ...(p.mode === 'spacing' ? field(t('mw9.spacing'), 'spacing', num(p.spacing, 'spacing', 'patternSpacing', { min: 0.000001 }), 'length') : []),
        box('turn', t('mw232.path.turn'), 'patternTurn'), box('reverse', t('mw232.path.reverse'), 'patternReverse'));
      const wp = ctx.place && worldPath(asm(), ctx.builds, ctx.place.world, p.path);
      const fit = wp ? PAT.pathFit(p, wp.L, wp.closed) : null;
      pathFacts = !wp ? t('mw232.path.gone_note') : fit < p.count ? PU.say(t, 'mw232.path.facts_fit', { fit, n: p.count, len: f3(wp.L) }, { len: 'len' }) : PU.say(t, 'mw232.path.facts', { n: p.count, len: f3(wp.L) }, { len: 'len' });
    } else if (p.kind === 'linear') {
      const d = vec(p.dir, 'dir', 'patternDir');
      grid.push(...field(t('mw9.spacing'), 'spacing', num(p.spacing, 'spacing', 'patternSpacing'), 'length'),
        ...ctx.field(t('mw9.dir', { axis: 'X' }), d[0]), ...ctx.field(t('mw9.dir', { axis: 'Y' }), d[1]), ...ctx.field(t('mw9.dir', { axis: 'Z' }), d[2]));
      // 0.14 MW.557: a second direction with its own count and spacing, and single places left out
      const rows = PAT.rowsOf(p);
      grid.push(...ctx.field(t('mw557.count2'), num(rows, 'count2', 'patternCount2', { min: 1, max: PAT.MAX_COUNT, step: 1 })));
      if (rows > 1) {
        const d2 = vec(p.dir2, 'dir2', 'patternDir2');
        grid.push(...ctx.field(t('mw557.spacing2'), num(p.spacing2, 'spacing2', 'patternSpacing2')),
          ...ctx.field(t('mw557.dir2', { axis: 'X' }), d2[0]), ...ctx.field(t('mw557.dir2', { axis: 'Y' }), d2[1]), ...ctx.field(t('mw557.dir2', { axis: 'Z' }), d2[2]));
      }
      const skip = el('input', { type: 'text', className: 'pc-input', value: (p.skip || []).map((k) => k + 1).join(', '), 'data-pattern-skip': '' });
      skip.addEventListener('change', () => {   // the places are numbered from 1 (the source) in the panel, from 0 in the file
        const list = skip.value.split(/[\s,;]+/).filter(Boolean).map((x) => Number(x) - 1);
        set({ skip: list });
      });
      grid.push(...ctx.field(t('mw557.skip'), skip), el('p', { className: 'span pc-note' }, t('mw557.skip_hint')));
    } else {
      const a = vec(p.axisDir, 'axisDir', 'patternAxisDir'), o = vec(p.axisPoint, 'axisPoint', 'patternAxisPoint');
      grid.push(...ctx.field(t('mw9.angle'), num(p.angle, 'angle', 'patternAngle', { min: 0.001, max: 360, kind: 'angle' })),
        ...ctx.field(t('mw9.axis_dir', { axis: 'X' }), a[0]), ...ctx.field(t('mw9.axis_dir', { axis: 'Y' }), a[1]), ...ctx.field(t('mw9.axis_dir', { axis: 'Z' }), a[2]),
        ...ctx.field(t('mw9.axis_point', { axis: 'X' }), o[0]), ...ctx.field(t('mw9.axis_point', { axis: 'Y' }), o[1]), ...ctx.field(t('mw9.axis_point', { axis: 'Z' }), o[2]));
    }
    const facts = p.kind === 'path' ? pathFacts : p.kind === 'linear' ? (PAT.rowsOf(p) > 1 || p.skip?.length ? t('mw557.facts_grid', { n: p.copies.length + 1, c: p.count, r: PAT.rowsOf(p), m: p.skip?.length || 0 }) : PU.say(t, 'mw9.facts_linear', { n: p.count, last: f3(p.spacing * (p.count - 1)) }, { last: 'len' })) : t('mw9.facts_circular', { n: p.count, step: f3(PAT.stepOf(p)) });
    const brk = () => { ctx.commitAsm(t('mw9.undo.break'), () => PAT.breakPattern(asm(), p.id)); ctx.status(t('mw9.broke', { n: p.copies.length })); ctx.select('inst', p.source); };
    const del = () => { ctx.commitAsm(t('mw9.undo.delete'), () => PAT.deletePattern(asm(), p.id)); ctx.status(t('mw9.deleted', { name: p.name })); ctx.select('inst', p.source); };
    return {
      head: p.name,
      nodes: [
        el('div', { className: 'pc-block pc-props', 'data-pattern-panel': p.id }, ...grid),
        el('p', { className: 'pc-note', 'data-pattern-facts': '' }, facts + ' ' + t('mw9.note_source', { name: src ? src.name : '' })),
        el('p', { className: 'pc-note' }, t('mw9.note_rules')),
        el('div', { className: 'pc-block pc-actions' },
          ctx.btn(t('mw9.select_source'), () => ctx.select('inst', p.source), 'pc-btn btn-line btn-xs-cc', { 'data-pattern-source': '' }),
          ctx.btn(t('mw9.break'), brk, 'pc-btn btn-line btn-xs-cc', { 'data-pattern-break': '' }),
          ctx.btn(t('mw9.delete'), del, 'pc-btn btn-line btn-danger btn-xs-cc is-danger', { 'data-pattern-delete': '' })),
      ],
    };
  }
  return { instSections, panel };
}
