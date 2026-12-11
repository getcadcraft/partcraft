/* SPDX-License-Identifier: Apache-2.0 */
/**
 * versions-ui.js — the card that shows the versions an assistant offered, as tiles (0.14 MW.398). DOM through ui-util el(); the work is
 * version-tools.js. Per tile: the picture (the variant pack's line picture), the name, only the values that differ from the part, the
 * overall size, volume and mass. A version that could not be built is greyed with its reason and has no button. "Use this one" puts
 * its values into the part as ONE undo step labeled as the assistant's edits are, then the card closes; "Close" keeps the part.
 * The card closes by itself when the part is edited (the versions were built from the older part).
 *
 *   mountVersions({ host: element, store, part(), commit(label, fn), prefix, sig(), status(text, bad?) }) → { dispose() }
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { formatNumber } from './expr.js';
import { evaluateVars } from './params.js';
import { applyVersion } from './version-tools.js';
import { sameScale } from './param-sweep-ui.js';

const num = (v) => (v === null || v === undefined ? '—' : formatNumber(Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(7))));
const svgUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

export function mountVersions(h) {
  let card = null, big = null, shownId = null, timer = 0, said = '';
  const close = () => { if (card) { card.remove(); card = null; } if (timer) { clearInterval(timer); timer = 0; } big = null; shownId = null; };

  function use(offer, i) {
    const v = offer.versions[i];
    if (!v.result?.ok) return;
    h.store.stale(h.sig());
    if (h.store.current() !== offer || offer.state !== 'waiting') return;
    const fail = (why) => { said = t('pc.versions.err', { name: v.name, why }); h.status(said, true); render(); };
    const trial = applyVersion(structuredClone(h.part()), v.asked);
    if (!trial.ok) { fail(trial.error); return; }
    h.store.picked(i);   // first: the part's change below must not read as the person editing under the offer
    let res = null;
    h.commit(h.prefix + t('pc.versions.undo', { name: v.name }), () => { res = applyVersion(h.part(), v.asked); });
    if (res && !res.ok) { h.status(t('pc.versions.err', { name: v.name, why: res.error }), true); return; }
    h.status(t('pc.versions.applied', { name: v.name }));
  }

  function tile(offer, v, i, svg) {
    const r = v.result, now = h.part().params ? evaluateVars(h.part().params).values : new Map();
    const diff = Object.entries(r ? r.values : v.asked).filter(([k, x]) => !(Number.isFinite(now.get(k)) && Math.abs(now.get(k) - x) <= 1e-9 * Math.max(1, Math.abs(x))));
    const kids = [el('strong', { className: 'pc-ver-name', dataset: { versionName: '' } }, v.name)];
    if (!r) kids.push(el('p', { className: 'pc-note', dataset: { versionBuilding: '' } }, t('pc.versions.building')));
    else {
      if (svg) kids.push(el('button', { type: 'button', className: 'pc-ver-pic', title: t('pc.versions.larger', { name: v.name }), 'aria-label': t('pc.versions.larger', { name: v.name }), dataset: { versionPic: String(i) },
        onclick: () => { big = big === i ? null : i; render(); } }, el('img', { src: svgUrl(svg), alt: t('pc.versions.pic', { name: v.name }), width: 150, height: 110 })));
      kids.push(el('p', { className: 'pc-ver-vals', dataset: { versionValues: '' } }, diff.length ? diff.map(([k, x]) => `${k} ${num(x)}`).join(', ') : t('pc.versions.same')));
      if (r.ok) {
        kids.push(el('p', { className: 'pc-note', dataset: { versionSize: '' } }, t('pc.versions.size', { x: num(r.sizeX), y: num(r.sizeY), z: num(r.sizeZ) })));
        kids.push(el('p', { className: 'pc-note', dataset: { versionVolume: '' } }, t('pc.versions.volume', { v: num(r.volume) })));
        if (r.mass !== null) kids.push(el('p', { className: 'pc-note', dataset: { versionMass: '' } }, t('pc.versions.mass', { m: num(r.mass) })));
        if (offer.state === 'waiting') kids.push(el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { versionUse: String(i) }, onclick: () => use(offer, i) }, t('pc.versions.use')));
      } else kids.push(el('p', { className: 'pc-note pc-perr', dataset: { versionWhy: '' } }, t('pc.versions.failed', { why: r.message })));
    }
    return el('div', { className: 'pc-ver-tile' + (r && !r.ok ? ' pc-ver-off' : ''), dataset: { versionTile: String(i), versionOk: r ? String(r.ok) : 'building' }, 'aria-disabled': r && !r.ok ? 'true' : null }, ...kids);
  }

  function render() {
    const offer = h.store.current();
    if (!offer || offer.state === 'closed' || offer.state === 'picked') { close(); return; }
    if (!card) {
      card = el('div', { className: 'pc-measure pc-versions', role: 'region', dataset: { versions: '' } });
      h.host.append(card);
      timer = setInterval(() => h.store.stale(h.sig()), 500);
    }
    if (shownId !== offer.id) { big = null; said = ''; shownId = offer.id; }
    const done = offer.versions.filter((v) => v.result?.svg);
    const scaled = new Map(sameScale(done.map((v) => v.result.svg)).map((s, k) => [done[k], s]));
    card.setAttribute('aria-label', t('pc.versions.title', { by: offer.by }));
    const bigV = big !== null ? offer.versions[big] : null;
    card.replaceChildren(
      el('div', { className: 'pc-measure-head' }, el('strong', { dataset: { versionsTitle: '' } }, t('pc.versions.title', { by: offer.by })),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', dataset: { versionsClose: '' }, onclick: () => h.store.close('closed') }, t('pc.versions.close'))),
      bigV?.result?.svg ? el('figure', { className: 'pc-ver-big', dataset: { versionBig: String(big) } }, el('figcaption', { className: 'pc-note' }, t('pc.versions.big') + ': ' + bigV.name),
        el('img', { src: svgUrl(bigV.result.svg), alt: t('pc.versions.pic', { name: bigV.name }), width: 300, height: 220 })) : '',
      el('div', { className: 'pc-ver-grid' }, ...offer.versions.map((v, i) => tile(offer, v, i, scaled.get(v) || null))),
      el('p', { className: 'pc-note' }, t('pc.versions.note')),
      said ? el('p', { className: 'pc-note pc-perr', role: 'alert' }, said) : '');
  }

  const off = h.store.subscribe(render);
  render();
  return { dispose() { off(); close(); } };
}
