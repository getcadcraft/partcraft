/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-rest-ui.js — 0.14 MW.483: a rest position on a joint (UI module). A joint's panel gets, per value it lets move, a rest value
 * (beside the limits), "Return to rest after a drag" and "Back to rest"; the assembly panel gets "Everything back to rest".
 * A typed value is a deliberate set and does not spring back. The maths is in asm-rest.js.
 *   createRestUi(ctx) → { jointNodes(joint), rootNodes(), sliderValue(joint, key, v) → v | rest, dragReturns(before) → targets, flag(joint) → text | null }
 */
import { t } from './i18n.js';
import * as A from './assembly.js';
import * as CP from './asm-couple.js';
import * as R from './asm-rest.js';

export function createRestUi(ctx) {
  const { ST, btn, field, check, numInput, msg, status, commitAsm, renderAll, el } = ctx;
  const asm = () => ST.asm;
  const skip = (id, key) => !!CP.couplingDriving(asm(), id, key);   // a value a gear, rack, screw or cam drives is left where the driver puts it
  const valueName = (k) => t('asm.joint.value.' + k.toLowerCase());

  const setRest = (id, key, v) => {   // v = null clears
    const j = asm().joints.find((x) => x.id === id);
    if (v !== null) { const pr = A.restProblem(j, key, v); if (pr) { status(pr, true); renderAll(); return; } }
    commitAsm(t('asm.rest.undo'), () => {
      const x = asm().joints.find((y) => y.id === id), m = { ...(x.rest || {}) };
      if (v === null) delete m[key]; else m[key] = v;
      if (Object.keys(m).length) x.rest = m; else { delete x.rest; delete x.restReturn; }
    });
  };

  /** Back to rest for joints (all when ids is null): one undo step. */
  function back(ids) {
    const targets = R.restTargets(asm(), { ids, skip });
    if (!targets.length) { status(t('asm.rest.none_away'), true); return; }
    commitAsm(ids ? t('asm.rest.undo_back') : t('asm.rest.undo_all'), () => R.applyTargets(asm(), targets));
    status(t('asm.rest.done', { n: new Set(targets.map((x) => x.joint)).size }), true);
  }

  function jointNodes(j) {
    const dof = A.JOINT_DOF[j.type] || [];
    if (!dof.length) return [];
    const grid = [el('span', { className: 'pc-props-sub' }, t('asm.rest.title'))];
    for (const k of dof) {
      const r = A.restOf(j, k), unit = A.VALUE_UNIT[k] === 'deg' ? '°' : 'mm', name = valueName(k);
      const box = check(t('asm.rest.has', { value: name }), r !== null, (on) => {
        if (!on) { setRest(j.id, k, null); return; }
        const L = A.limitOf(j, k);
        setRest(j.id, k, L ? Math.max(L.min, Math.min(L.max, 0)) : 0);
      });
      box.dataset.restFor = k;
      grid.push(box);
      if (r !== null) {
        const n = numInput(r, (v) => setRest(j.id, k, v), { kind: unit === '°' ? 'angle' : 'length' });
        n.dataset.restValue = k;
        grid.push(...field(t('asm.rest.value', { value: name, unit }), n));
        const pr = A.restProblem(j, k);
        if (pr) grid.push(msg(pr, 'is-error'));
      }
    }
    const out = [el('div', { className: 'pc-block pc-props' }, ...grid)];
    if (j.rest) {
      const ret = check(t('asm.rest.return'), !!j.restReturn, (on) => commitAsm(t('asm.rest.undo'), () => { const x = asm().joints.find((y) => y.id === j.id); if (on) x.restReturn = true; else delete x.restReturn; }));
      ret.dataset.restReturn = j.id;
      const away = A.awayFromRest(j);
      out.push(el('div', { className: 'pc-block pc-props' }, ret, el('p', { className: 'pc-note' }, t('asm.rest.return_note'))));
      out.push(el('div', { className: 'pc-block pc-actions' }, btn(t('asm.rest.back'), () => back([j.id]), 'pc-btn btn-line btn-xs-cc', { disabled: !away.length, dataset: { restBack: j.id } })));
      if (away.length) out.push(el('p', { className: 'pc-note', dataset: { restAway: j.id } }, t('asm.rest.away', { values: away.map((a) => valueName(a.key)).join(', ') })));
    }
    return out;
  }

  function rootNodes() {
    if (!asm().joints.some((j) => j.rest)) return [];
    const n = R.awayCount(asm());
    return [el('div', { className: 'pc-block pc-actions', dataset: { restAll: '' } }, el('p', { className: 'pc-note' }, t('asm.rest.count_away', { n })), btn(t('asm.rest.all'), () => back(null), 'pc-btn btn-line btn-xs-cc', { disabled: !n, dataset: { restAllBtn: '' } }))];
  }

  /** The value a slider's release sets: the rest when the joint returns after a drag. */
  const sliderValue = (j, key, v) => { const r = A.restOf(j, key); return j.restReturn && r !== null && !A.restProblem(j, key) && !skip(j.id, key) ? r : v; };
  /** Joints that return after a view drag: values at drag start → what to write. */
  const dragReturns = (before) => R.dragReturns(asm(), before, { skip });
  const flag = (j) => (A.awayFromRest(j).length ? t('asm.rest.flag') : null);
  return { jointNodes, rootNodes, sliderValue, dragReturns, flag, applyTargets: (tg) => R.applyTargets(asm(), tg) };
}
