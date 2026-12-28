/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * tray-ui.js — 0.16 MW.1728: the Insert tray's Properties rows and read-outs, and what a new tray is made for (see tray.js).
 */
import { t } from './i18n.js';
import { builtCount } from './part.js';
import { faceRef } from './brep.js';
import { TRAY_NUMBERS, TRAY_NOTCHES, TRAY_COUNTS, TRAY_ZERO_OK, trayShows, isTraySource, trayStrings } from './tray.js';

const R = (v) => String(+Number(v).toFixed(2));

/**
 * What a new tray is made for: a picked flat face of a drawer box → that step; any other picked flat face → the rim face; else the selected
 * box step, else the last box step. → { trFor, trRim, trRimAt }
 */
export function traySeed(part, regen, pick, sel) {
  const boxes = part.features.slice(0, builtCount(part)).filter(isTraySource);
  const face = pick?.kind === 'face' ? (pick.info ?? regen?.faces?.[pick.face]) : null;
  if (face?.type === 'plane' && face.name) {
    const owner = boxes.find((g) => face.name.startsWith(g.id + '.'));
    if (owner) return { trFor: owner.id };
    return { trFor: 'rim', trRim: faceRef(face), trRimAt: pick.point ? pick.point.map((x) => +x.toFixed(4)) : null };
  }
  const chosen = sel?.kind === 'feature' ? boxes.find((g) => g.id === sel.id) : null;
  return { trFor: (chosen || boxes[boxes.length - 1])?.id || '' };
}

export function trayRows(f, grid, { field, selectInput, numInput, check, set, part, pickRim, faceWords }) {
  trayStrings();
  const all = part.features, mine = all.findIndex((g) => g.id === f.id);
  const list = all.slice(0, mine < 0 ? all.length : mine).filter(isTraySource).map((g) => [g.id, g.name]);
  if (f.trFor === 'rim') list.push(['rim', t('hardware.ui.tray.for.rim', { name: f.trRim?.name ? faceWords(f.trRim.name) : '?' })]);
  else if (!f.trFor) list.push(['', t('hardware.ui.tray.for.none')]);
  else if (!list.some(([id]) => id === f.trFor)) { const g = all.find((x) => x.id === f.trFor); list.push([f.trFor, g ? g.name : t('hardware.ui.tray.for.gone')]); }
  list.push(['pick', t('hardware.ui.tray.for.pick')]);
  const choose = selectInput(list, f.trFor, (v) => {
    if (v === 'pick') { pickRim(); return; }
    if (v && v !== 'rim') set(t('hardware.undo.choice'), (g) => { g.trFor = v; g.trRim = null; g.trRimAt = null; });
  });
  choose.dataset.trayFor = '';
  grid.push(...field(t('hardware.ui.tray.for'), choose));
  for (const k of TRAY_NUMBERS) {
    if (!trayShows(f, k)) continue;
    const count = TRAY_COUNTS.includes(k);
    grid.push(...field(t('hardware.label.tray.' + k.toLowerCase()), numInput(f[k], (v) => set(t('hardware.undo.size'), (g) => { g[k] = count ? Math.round(v) : v; }), { min: count ? 1 : TRAY_ZERO_OK.includes(k) ? 0 : 0.000001, key: f.id + '.' + k })));
  }
  grid.push(...field(t('hardware.ui.tray.notch'), selectInput(TRAY_NOTCHES.map((x) => [x, t('hardware.ui.tray.notch.' + x)]), f.trNotch, (v) => set(t('hardware.undo.choice'), (g) => { g.trNotch = v; }))));
  if (f.clearance > 0 || f.trShow) grid.push(check(t('hardware.ui.tray.show'), f.trShow === true, (v) => set(t('hardware.undo.choice'), (g) => { g.trShow = v; })));
}

export function trayNotes(f, r, el, { btn, save }) {
  trayStrings();
  const out = [], info = r?.info?.tray;
  const note = (key, vals, dataset) => out.push(el('p', { className: 'pc-note', ...(dataset ? { dataset } : {}) }, t(key, vals)));
  if (!(f.clearance > 0)) note('hardware.ui.tray.show_needs', {}, { trayShowNeeds: '1' });
  if (!info || r.status !== 'ok') return out;
  const [x, y, h] = info.size, [cx, cy, d] = info.cavity;
  note('hardware.ui.facts.tray', { x: R(x), y: R(y), h: R(h), c: R(f.clearance), cx: R(cx), cy: R(cy), d: R(d), f: R(f.trFloor), w: R(f.wall) },
    { traySize: [x, y, h].map(R).join(' x '), trayCavity: [cx, cy, d].map(R).join(' x '), trayVolume: String(info.volume) });
  if (info.cells > 1) note('hardware.ui.facts.tray_cells', { n: info.cells, a: R(info.cell[0]), b: R(info.cell[1]) }, { trayCells: String(info.cells), trayCell: info.cell.map(R).join(' x ') });
  if (info.zone > 0) note('hardware.ui.facts.tray_plug', { z: R(info.zone) }, { trayZone: R(info.zone) });
  if (info.rest > 0) note('hardware.ui.facts.tray_rest', { z: R(info.rest) }, { trayRest: R(info.rest) });
  if (info.inPlace) note('hardware.ui.tray.show_note', { lift: R(info.lift) + ' mm' }, { trayInPlace: '1' });
  out.push(el('div', { className: 'pc-actions' }, ...['stl', '3mf'].map((kind) => btn(t('hardware.ui.tray.save.' + kind), () => save(info.mesh, kind), 'pc-btn btn-line btn-xs-cc', { dataset: { traySave: kind } }))));
  return out;
}
