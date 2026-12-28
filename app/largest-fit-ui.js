/* SPDX-License-Identifier: Apache-2.0 */
/**
 * largest-fit-ui.js — MW.1712: the button on a refused Fillet or Chamfer's error line, "Use the largest that fits". The search
 * (largest-fit.js) runs only on the press, on copies of the part; the values are set as one undo step. A size that a parameter
 * or an equation drives is never overwritten: a plain parameter is offered to be set, an equation is left and the value shown.
 */
import * as P from './part.js';
import * as PR from './params.js';
import * as U from './part-units.js';
import { linkOf, applyPartParams } from './params-part.js';
import { largestThatFits, sizeKeys, SIZE_CODES, SIZE_FEATURES } from './largest-fit.js';
import { fitWords } from './largest-fit-words.js';

const BUSY_MS = 500;
/** A length in the part's unit and precision, with its mark. */
export const sizeSay = (v) => U.label(v) ?? `${U.show(Number(v.toFixed(2)), 'length')} mm`;

export function mountLargestFit({ ST, el, commit, status, setFeature, trialBuild, endTrials, renderProps }) {
  let job = null;   // { id, stop, busy, offer, part }
  const current = (f) => job && job.id === f.id && job.part === ST.part && job.was === JSON.stringify(f);

  async function search(f) {
    if (job?.busy) return;
    const mine = job = { id: f.id, part: ST.part, was: JSON.stringify(f), busy: true, stop: false, shown: false, offer: null, said: null };
    const timer = setTimeout(() => { mine.shown = true; if (job === mine && mine.busy) renderProps(); }, BUSY_MS);
    const res = ST.regen?.results.get(f.id);
    let out;
    try {
      out = await largestThatFits({ part: ST.part, featureId: f.id, build: trialBuild, current: ST.regen, info: res?.info, stopped: () => mine.stop || job !== mine });
    } catch (err) {
      out = { reason: 'failed', error: err?.message || String(err) };
    }
    clearTimeout(timer);
    endTrials();
    mine.busy = false;
    const live = mine.part === ST.part ? P.featureById(ST.part, mine.id) : null;
    // the part was edited while the search ran: its answer is for another part
    if (job !== mine || !live || JSON.stringify(live) !== mine.was) { job = null; renderProps(); return; }
    if (!out.values) {
      mine.said = out.reason === 'stopped' ? fitWords('fit.stopped') : out.reason === 'failed' ? fitWords('fit.failed', { error: out.error }) : fitWords('fit.none');
      status(mine.said, true);
      renderProps();
      return;
    }
    apply(live, mine, out);
  }

  function apply(f, mine, out) {
    const value = sizeSay(out.value);
    const linked = sizeKeys(f).map((k) => ({ k, link: linkOf(ST.part, `${f.id}.${k}`) })).filter((x) => x.link);
    if (!linked.length) {
      job = null;
      setFeature(f.id, fitWords('fit.undo'), (g) => Object.assign(g, out.values), (r) => status(r?.status === 'error' ? r.message : fitWords('fit.done', { value }), true));
      return;
    }
    // driven: offer to set the parameters when every driven size is a plain parameter, else only say the value
    const vars = linked.map((x) => ({ ...x, name: String(x.link.expr).trim() })).map((x) => ({ ...x, v: PR.varByName(ST.part.params, x.name) }));
    if (vars.every((x) => x.v && !x.v.measure) && new Set(vars.map((x) => x.name)).size === vars.length) mine.offer = { value, out, vars };
    mine.said = fitWords(mine.offer ? 'fit.done' : 'fit.equation', { value });
    status(mine.said, true);
    renderProps();
  }

  function setParameters(f) {
    const { offer } = job, { out, vars, value } = offer;
    job = null;
    let refused = null;
    commit(fitWords('fit.undo'), () => {
      for (const x of vars) { const done = PR.setVar(ST.part.params, x.name, `${out.values[x.k]}mm`); if (!done.ok) refused = done.error; }
      const g = P.featureById(ST.part, f.id);
      for (const k of sizeKeys(g)) if (!vars.some((x) => x.k === k)) g[k] = out.values[k];
      applyPartParams(ST.part);
    });
    status(refused || fitWords('fit.done_param', { value, name: vars[0].name }), true);
  }

  /** What goes after the words of the error line; null when the refusal is not about a size. */
  function block(f, r) {
    if (!SIZE_FEATURES.has(f.type) || !SIZE_CODES.has(r.info?.code) || !sizeKeys(f).length) return null;
    const box = el('div', { className: 'pc-largestfit', dataset: { largestFit: f.id } });
    const button = (text, run, data) => el('button', { type: 'button', className: 'btn-line btn-xs-cc', dataset: data, onclick: run }, text);
    const mine = current(f) ? job : null;
    if (mine?.busy && mine.shown) {
      box.append(el('span', { className: 'pc-chip is-busy' }, fitWords('fit.searching')), button(fitWords('fit.stop'), () => { mine.stop = true; }, { largestFitStop: '' }));
    } else if (mine?.offer) {
      box.append(el('span', {}, mine.said), button(fitWords('fit.button_param', { name: mine.offer.vars[0].name, value: mine.offer.value }), () => setParameters(f), { largestFitParam: '' }));
    } else {
      const go = button(fitWords('fit.button'), () => { go.disabled = true; search(f); }, { largestFitGo: '' });
      go.disabled = !!job?.busy;
      if (mine?.said) box.append(el('span', {}, mine.said));
      box.append(go);
      if (f.type === 'shell' && f.walls?.length) box.append(el('span', { className: 'pc-note', dataset: { largestFitWalls: '' } }, fitWords('fit.walls_note')));   // MW.1766
    }
    return box;
  }
  return { block };
}
