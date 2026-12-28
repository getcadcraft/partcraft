/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wallrule-ui.js — ORS4.29: "Wall rule" in the part's Properties, and the "follow the wall rule" tick of a feature's panel. The model is wall-rule.js.
 * Every change is one undo step and rebuilds (a feature that follows takes the new number).
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import * as WR from './wall-rule.js';

const FIELDS = [['wall', 'mm'], ['draft', '°'], ['clearance', 'mm'], ['ribShare', '']];

/** ctx: { commit(label, fn), status(words, keep), field, part (getter) } → the block for the part's Properties. */
export function wallRuleBlock(ctx) {
  const part = ctx.part;
  const rows = FIELDS.flatMap(([key]) => {
    const now = part.wallRule?.[key];
    const input = el('input', { type: 'text', className: 'pc-input', id: 'pc-wr-' + key.toLowerCase(), inputMode: 'decimal', value: now === undefined ? '' : String(now), placeholder: key === 'ribShare' ? String(WR.DEFAULT_SHARE) : '', dataset: { wallRule: key } });
    input.addEventListener('change', () => {
      const raw = input.value.trim(), v = raw === '' ? null : WR.typed(raw);
      if (v !== null && !Number.isFinite(v)) { ctx.status(t('wallrule.err.number'), true); input.value = now === undefined ? '' : String(now); return; }
      const trial = { wallRule: part.wallRule ? { ...part.wallRule } : undefined };
      const bad = WR.setRuleValue(trial, key, v);
      if (bad) { ctx.status(t(bad), true); input.value = now === undefined ? '' : String(now); return; }
      ctx.commit(t('wallrule.undo'), () => {
        WR.setRuleValue(ctx.part, key, v);
        WR.applyWallRule(ctx.part);
      });
    });
    return ctx.field(t('wallrule.field.' + key.toLowerCase()), input);
  });
  const n = WR.followers(part).length;
  return el('div', { className: 'pc-block', dataset: { wallRuleBlock: '' } },
    el('p', { className: 'pc-props-sub' }, t('wallrule.title')),
    el('div', { className: 'pc-props' }, ...rows),
    el('p', { className: 'pc-note', dataset: { wallRuleNote: part.wallRule ? 'set' : 'none' } }, part.wallRule ? t('wallrule.note_set', { n }) : t('wallrule.note_none')),
    el('p', { className: 'pc-note' }, t('wallrule.note_side')));
}

/** The "follow the wall rule" tick of a Shell, Draft, Lip and groove or Printed hardware panel (+ a note). `set(label, fn)` is the panel's own change helper. */
export function followRows(f, { check, set, part }) {
  const p = part();
  const mine = Object.keys(WR.ruleValues(p, f));
  const rows = [check(t('wallrule.follow'), f.followWall === true, (v) => set(t('wallrule.undo_follow'), (g) => {
    if (v) { g.followWall = true; Object.assign(g, WR.ruleValues(part(), g)); } else delete g.followWall;
  }))];
  rows[0].dataset.followWall = f.followWall === true ? '1' : '0';
  if (!p.wallRule) rows.push(el('span', { className: 'span pc-muted' }, t('wallrule.follow_none')));
  else if (f.followWall === true && !mine.length) rows.push(el('span', { className: 'span pc-muted' }, t('wallrule.follow_nothing')));
  return rows;
}
