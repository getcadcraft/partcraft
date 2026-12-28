/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pattern-skip-ui.js — the "Skip copies" rows of a linear / circular pattern's panel, and the click in the view that skips a copy
 * (0.13 MW.5). Three ways to the same list (f.skip, pattern-skip.js): type "2, 4-6", tick Copy n in the list, or arm "Click copies
 * in the view" and click a copy of the pattern in the 3D view (its face names end `@<pattern id>#<n>`).
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { patternPoints } from './pattern-points.js';   // 0.14 MW.540
import { mountPatternMoved } from './pattern-moved-ui.js';   // 0.16 MW.1263: move a single copy
import { copyTotal, activeSkips, cleanSkip, copyOfName, formatSkip, hasSkip, parseSkip, setSkipped } from './pattern-skip.js';

const LIST_MAX = 60;   // one tick box per copy up to this many; past it the typed list is the way

export function mountPatternSkip({ setFeature, field, check, textInput, status, btn, getRegen, getSel, getPart, renderProps }) {
  let armed = null;   // the pattern feature id whose copies a click in the view skips
  const moved = mountPatternMoved({ setFeature, field, status, btn, renderProps });

  /** A Point pattern has as many places as its sketch has points: the pattern as the skip list reads it (count = the places). */
  const eff = (f) => {
    if (f.type !== 'pointpattern') return f;
    const sf = getPart().features.find((x) => x.id === f.sketch && x.type === 'sketch');
    return { ...f, count: sf ? patternPoints(sf.sketch, f.centers === true).length : 1 };
  };

  /** Rows for the pattern panel: into `grid` (label / control pairs). */
  function rows(f0, grid) {
    const f = eff(f0);
    const kept = cleanSkip(f.skip), live = activeSkips(f);
    const box = textInput(formatSkip(kept), (txt) => {
      const r = parseSkip(txt);
      if (r.error) { status(r.error, true); renderProps(); return; }
      setFeature(f.id, t('skip.undo'), (g) => { if (r.list.length) g.skip = r.list; else delete g.skip; });
    }, { max: 200, placeholder: t('skip.placeholder'), attrs: { 'data-skip-text': f.id, 'aria-label': t('skip.label') } });
    grid.push(...field(t('skip.label'), box));
    if (copyTotal(f) > 1 && copyTotal(f) - 1 <= LIST_MAX) {
      const boxes = [];
      for (let n = 1; n < copyTotal(f); n++) {
        const c = check(t('skip.copy', { n }), live.has(n), (v) => setFeature(f.id, t('skip.undo'), (g) => setSkipped(g, n, v)));
        c.dataset.skipCopy = String(n);
        boxes.push(c);
      }
      grid.push(el('span', { className: 'pc-props-sub' }, t('skip.list')), el('div', { className: 'pc-checks', dataset: { skipList: f.id } }, ...boxes));
    }
    const on = armed === f.id;
    const b = btn(on ? t('skip.pick_stop') : t('skip.pick'), () => { armed = on ? null : f.id; renderProps(); status(armed ? t('skip.pick_hint') : '', !!armed); }, on ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc');
    b.dataset.skipPick = f.id;
    grid.push(el('span', { className: 'span' }, b));
    const hidden = kept.filter((n) => n >= copyTotal(f));
    grid.push(el('span', { className: 'span pc-muted', dataset: { skipNote: f.id } },
      hasSkip(f) ? t('skip.note', { made: Math.max(0, copyTotal(f) - 1 - live.size), skipped: live.size }) + (hidden.length ? ' ' + t('skip.beyond', { list: formatSkip(hidden) }) : '') : t('skip.none')));
    moved.rows(f0, grid, copyTotal(f));
  }

  /** A click in the view: true when it was a copy of the armed pattern and is now skipped. */
  function onPick(h) {
    const sel = getSel();
    if (!armed || sel?.kind !== 'feature' || sel.id !== armed) return false;
    const f0 = getPart().features.find((x) => x.id === armed);
    if (!f0 || (f0.type !== 'lpattern' && f0.type !== 'cpattern' && f0.type !== 'pathpattern' && f0.type !== 'pointpattern')) return false;
    const f = eff(f0);   // 0.14 MW.540: a Path pattern too
    const regen = getRegen();
    const name = h && h.kind === 'face' && h.face !== undefined ? regen?.faces?.[h.face]?.name : null;
    const n = copyOfName(name, f.id);
    if (!n) { status(t('skip.not_copy', { name: f.name }), true); return true; }   // the click is spent: the armed mode is for copies only
    if (n >= copyTotal(f)) return true;
    setFeature(f.id, t('skip.undo'), (g) => setSkipped(g, n, true));
    status(t('skip.picked', { n, name: f.name }), true);
    return true;
  }

  return { rows, onPick, isArmed: () => armed, disarm: () => { armed = null; } };
}
