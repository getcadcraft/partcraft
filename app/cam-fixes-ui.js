/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-fixes-ui.js — the Fix button after a warning that names its own remedy (0.16 MW.1039). The record and the change are in
 * cam-fixes.js; this file is the button: its words (lengths and feeds in the part's unit), its tooltip, the question before a flute
 * length changes, one undo step through the panel's own `edit`, and the words when the warning is out of date.
 * Nothing runs without a click, and there is no "fix all".
 */
import { t } from './i18n.js';
import * as PU from './part-units.js';
import { applyFix, fixLabel, fixWho } from './cam-fixes.js';

/**
 * → the button element, or null when there is nothing to offer. `ctx`: {el, study () → the study now, resultFor () → the study the
 * warning was made from, edit (label, fn), said (text) → keeps the words over "toolpaths ready", status (text, warn), confirm, opId}.
 */
export function fixButton(ctx, fix) {
  if (!fix) return null;
  const words = (lab) => (lab ? PU.say(t, lab.key, lab.vars, lab.kinds) : '');
  const shown = ctx.resultFor() || ctx.study();
  const lab = shown ? fixLabel(fix, shown) : null;
  if (!lab) return null;
  const text = words(lab);
  let title = t('mfg.fix1.title_setup');
  if (fix.tool) {
    const others = fixWho(shown, fix).filter((n) => n !== (ctx.opName || ''));
    const owner = (shown.ops || []).find((o) => o.id === ctx.opId);
    const rest = others.filter((n) => !owner || n !== (owner.name || owner.id));
    title = rest.length ? t('mfg.fix1.title_shared', { ops: rest.join(', ') }) : t('mfg.fix1.title_own');
  }
  return ctx.el('button', {
    type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-fixbtn', title, 'aria-label': text, dataset: { mfix: fix.kind },
    onclick: async () => {
      const now = ctx.study(), cur = now ? fixLabel(fix, now) : null;
      if (!cur) { ctx.status(t('mfg.fix1.stale'), true); return; }
      { const probe = applyFix(JSON.parse(JSON.stringify(now)), fix); if (probe.refused) { ctx.status(t(probe.refused === 'limit' ? 'mfg.fix1.limit' : 'mfg.fix1.stale'), true); return; } }   // out of date: say so before asking anything
      if (fix.kind === 'flute' && !(await ctx.confirm(t('mfg.fix1.confirm_title'), PU.say(t, 'mfg.fix1.confirm_text', { to: fix.to }, { to: 'len' }), t('mfg.fix1.confirm_yes')))) return;
      const label = words(cur);
      let refused = null, done = null;
      // the words are set before the edit so the toolpaths that follow it do not cover them with "ready"
      ctx.edit(label, (s) => { const r = applyFix(s, fix); if (r.refused) { refused = r.refused; return false; } done = r; });
      if (refused) { ctx.status(t(refused === 'limit' ? 'mfg.fix1.limit' : 'mfg.fix1.stale'), true); return; }
      if (done) { const msg = t('mfg.fix1.done', { what: words(done.label || cur) }); ctx.said(msg); ctx.status(msg); }
    },
  }, text);
}
