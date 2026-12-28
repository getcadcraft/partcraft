/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fixedbody-ui.js — Copy body, Paste body, Save body as a part and Drop history (0.15 MW.743). The data side is fixedbody.js.
 * The copied body is kept while the page is open (as a drawing's copied symbols are), so it pastes into the next part opened.
 */
import * as P from './part.js';
import { listBodies, captureBody, addFixedBody, planDrop, applyDrop } from './fixedbody.js';
import { t } from './i18n.js';

let CLIP = null;   // the copied body
const PART_TYPES = [{ description: 'PartCraft', extensions: ['.json'] }];   // i18n-ignore: a file type label the OS shows

export function mountFixedBody(host) {
  const { ST, el, status, ask, commit, built, btn } = host;
  const say = (key, vars) => status(t(key, vars), true);
  const why = (r) => t('fixedbody.why.' + r.why, { name: r.name || '' });
  const volWords = (v) => host.volume(v);

  /** The built part is in front of the person (not an assembly, a sketch or a drawing). */
  async function ready() {
    if (ST.mode === 'assembly' || ST.editPartOf) { say('fixedbody.part_only'); return false; }
    if (ST.mode === 'sketch') host.exitSketch();
    if (ST.mode === 'pick') host.endPick();
    if (ST.mode === 'drawing') host.leaveDrawing();
    await built();
    return true;
  }

  /** The one body, the body asked for, or the one chosen from a list. */
  async function choose(title, id) {
    const bodies = listBodies(ST.part, ST.regen);
    if (!bodies.length) { say('fixedbody.why.nothing'); return null; }
    const named = id && bodies.find((b) => b.id === id);
    if (named || bodies.length === 1) return named || bodies[0];
    const sel = el('select', { className: 'pc-input', dataset: { fixedBodyPick: '' }, 'aria-label': t('fixedbody.which') },
      ...bodies.map((b, i) => el('option', { value: String(i) }, t('fixedbody.option', { name: b.name, v: volWords(b.volume) }))));
    const ch = await ask({ title, body: el('label', { className: 'pc-check' }, t('fixedbody.which') + ' ', sel),
      buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    return ch === 'ok' ? bodies[Number(sel.value)] : null;
  }

  async function capture(title, id) {
    if (!(await ready())) return null;
    const b = await choose(title, id);
    if (!b) return null;
    const cap = captureBody(ST.part, ST.regen, b);
    if (!cap.ok) { await tell(title, why(cap)); return null; }
    return cap;
  }

  async function tell(title, text) {
    status(text, true);
    await ask({ title, text, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  }

  async function copy(id) {
    const cap = await capture(t('fixedbody.copy'), id);
    if (!cap) return;
    CLIP = cap;
    say('fixedbody.copied', { name: cap.name, v: volWords(cap.volume) });
    host.renderProps();
  }

  async function paste() {
    if (!(await ready())) return;
    if (!CLIP) { say('fixedbody.nothing_copied'); return; }
    if (ST.part.mirrored) { await tell(t('fixedbody.paste'), t('fixedbody.why.mirrored')); return; }
    const cap = CLIP;
    const before = listBodies(ST.part, ST.regen).length;
    const alone = !ST.part.features.length;
    const f = commit(t('fixedbody.undo.paste'), () => addFixedBody(ST.part, cap, cap.name, { alone }));
    await built();
    const r = ST.regen?.results?.get(f.id);
    if (!r || r.status !== 'ok') { status(r?.message || t('fixedbody.why.failing', { name: f.name }), true); return; }
    const lines = [t('fixedbody.pasted', { name: cap.name })];
    const joined = before && listBodies(ST.part, ST.regen).length <= before;
    if (joined) lines.push(t('fixedbody.pasted_joined'));
    if (!joined && ST.part.bodyInfo?.[f.id]?.material) lines.push(t('fixedbody.pasted_own_material', { name: cap.material.name }));
    status(lines.join(' '), true);
  }

  async function savePart(id) {
    const cap = await capture(t('fixedbody.save'), id);
    if (!cap) return;
    const part = P.newPart(cap.name);
    part.resolution = ST.part.resolution;
    if (ST.part.sizeUnits) part.sizeUnits = { ...ST.part.sizeUnits };
    addFixedBody(part, cap, cap.name, { alone: true });
    const name = (cap.name.replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) || 'body') + '.partcraft.json';   // i18n-ignore: a file name
    const r = await ST.fileHost.save({ target: null, data: P.toJSON(part), name, types: PART_TYPES });
    if (!r.ok) { if (!r.cancelled) say('app.file.save_failed', { error: String(r.error?.message || r.error || '') }); return; }
    say('fixedbody.saved', { name: cap.name, file: r.path || r.name || name });
  }

  async function dropHistory() {
    const title = t('fixedbody.drop');
    if (!(await ready())) return;
    const plan = planDrop(ST.part, ST.regen);
    if (!plan.ok) { await tell(title, why(plan)); return; }
    const body = el('div', { dataset: { dropHistory: '' } },
      el('p', {}, t('fixedbody.drop.ask', { n: plan.bodies.length })),
      el('p', {}, t('fixedbody.drop.lost')),
      el('ul', {}, ...plan.lost.map((k) => el('li', { dataset: { lost: k } }, t('fixedbody.lost.' + k)))),
      el('p', {}, t('fixedbody.drop.kept')));
    const ch = await ask({ title, body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['drop', t('fixedbody.drop'), 'pc-btn btn-line btn-danger btn-xs-cc']] });
    if (ch !== 'drop') return;
    ST.sel = null; ST.pick = null; ST.multi = [];
    commit(t('fixedbody.undo.drop'), () => applyDrop(ST.part, plan));
    await built();
    const got = ST.regen?.stats?.volume ?? 0;
    // bodies that overlapped would now be one solid with less volume: nothing is kept that is not the same
    if (!(Math.abs(got - plan.volume) <= 1e-6 * Math.max(1, Math.abs(plan.volume)))) { host.undo(); await built(); await tell(title, t('fixedbody.why.changed')); return; }
    say('fixedbody.dropped', { n: plan.bodies.length });
  }

  /** The part panel's buttons. */
  function block() {
    if (ST.mode !== 'model') return null;   // MW.1451: an empty part shows it too, for Link from a part file
    const has = !!ST.regen?.mesh?.indices?.length;
    const b = (label, fn, key, off) => { const x = btn(label, fn, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { fixedBody: key } }); if (off) x.disabled = true; return x; };
    return el('div', { className: 'pc-block', dataset: { fixedBodyBlock: '' } },
      el('p', { className: 'pc-props-sub' }, t('fixedbody.title')),
      el('div', { className: 'pc-actions' },
        b(t('fixedbody.copy'), () => copy(), 'copy', !has), b(t('fixedbody.paste'), () => paste(), 'paste', !CLIP),
        b(t('mw1451.link'), () => ST.bodyLinks.link(), 'link', false),
        b(t('fixedbody.save'), () => savePart(), 'save', !has), b(t('fixedbody.drop'), () => dropHistory(), 'drop', !has)),
      CLIP ? el('p', { className: 'pc-note', dataset: { fixedBodyClip: '' } }, t('fixedbody.clip', { name: CLIP.name })) : null);
  }

  return { copy, paste, savePart, dropHistory, block, get clip() { return CLIP; } };
}
