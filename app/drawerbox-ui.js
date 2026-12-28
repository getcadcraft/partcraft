/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * drawerbox-ui.js — 0.16 MW.1596: the Properties choices and notes of the Drawer box (see drawerbox.js; the numbers are listed by the generic hardware rows).
 */
import { t } from './i18n.js';
import { DRAWER_RAILS, DRAWER_FRONTS, DRAWER_PULLS, DRAWER_SHOWS, BAR_T, drawerGeometry, drawerStrings } from './drawerbox.js';

const R = (v) => String(+Number(v).toFixed(2));

export function drawerRows(f, grid, { field, selectInput, check, set }) {
  drawerStrings();
  const choice = (key, prop, list) => grid.push(...field(t('hardware.ui.drawerbox.' + key), selectInput(list.map((x) => [x, t(`hardware.ui.drawerbox.${key}.${x}`)]), f[prop], (v) => set(t('hardware.undo.choice'), (g) => { g[prop] = v; }))));
  choice('show', 'dbShow', DRAWER_SHOWS);
  choice('rails', 'rails', DRAWER_RAILS);
  grid.push(check(t('hardware.ui.drawerbox.stop'), f.drStop === true, (v) => set(t('hardware.undo.choice'), (g) => { g.drStop = v; })));
  choice('front', 'frontStyle', DRAWER_FRONTS);
  choice('pull', 'pull', DRAWER_PULLS);
}

export function drawerNotes(f, el) {
  drawerStrings();
  const g = drawerGeometry(f), out = [];
  const note = (key, vals, dataset) => out.push(el('p', { className: 'pc-note', ...(dataset ? { dataset } : {}) }, t(key, vals)));
  note('hardware.ui.facts.drawerbox', { x: R(2 * g.tray.x), y: R(g.tray.len), z: R(g.tray.h), c: R(f.clearance), w: R(f.railW), h: R(g.rail.h), ix: R(2 * (g.tray.x - f.drWall)), iy: R(g.tray.len - 2 * f.drWall), iz: R(g.tray.h - f.drFloor) },
    { drawerWidth: String(2 * g.tray.x), drawerDepth: String(g.tray.len), drawerHeight: String(g.tray.h), drawerClearance: String(f.clearance), drawerInside: [2 * (g.tray.x - f.drWall), g.tray.len - 2 * f.drWall, g.tray.h - f.drFloor].map(R).join(' x ') });
  note('hardware.ui.facts.drawerbox_print', {}, { drawerPrint: '1' });
  if (g.stop) note('hardware.ui.facts.drawerbox_stop', { travel: R(g.stop.travel) }, { drawerTravel: String(g.stop.travel) });
  if (g.inset) note('hardware.ui.facts.drawerbox_inset', {}, { drawerInset: '1' });
  else note('hardware.ui.facts.drawerbox_front', { o: R(f.overlap) }, { drawerOverlap: String(f.overlap) });
  if (f.pull === 'bar') note('hardware.ui.facts.drawerbox_bar', { span: R(f.pullLen - 2 * BAR_T) }, { drawerBridge: String(f.pullLen - 2 * BAR_T) });
  note('hardware.ui.facts.drawerbox_fit', {}, { drawerFit: '1' });
  return out;
}
