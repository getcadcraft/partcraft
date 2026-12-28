/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-cut-table.js (0.14 FX.1026): the structural members' cut list as rows of text for a table on a drawing sheet. DOM-free.
 * Every structural member feature of the part contributes its cut list (weldment.js cutList: identical pieces grouped with a quantity: member
 * sections, end caps, end plates, gussets, joint plates); the same pieces in two features are added up. → [[header…], [row…]…] or [] when the part holds none.
 */
import { cutList } from './weldment.js';
import { driveRows } from './slot-frame.js';   // 0.16 MW.1174
import { driveSizeText } from './frame-drives.js';
import { samePlate } from './joint-plate.js';   // MW.1743
import { t } from './i18n.js';

const fmt = (v) => String(Number(Number(v).toFixed(2)));
const same = (a, b) => (a.kind === 'joint' ? b.kind === 'joint' && samePlate(a, b)   // MW.1743: by outline
  : a.kind === b.kind && a.section === b.section && fmt(a.length || 0) === fmt(b.length || 0) && a.angles?.join() === b.angles?.join() && a.ends?.join() === b.ends?.join()
  && fmt(a.w || a.size || 0) === fmt(b.w || b.size || 0) && fmt(a.h || a.size || 0) === fmt(b.h || b.size || 0) && fmt(a.t || 0) === fmt(b.t || 0) && (a.tapped || 0) === (b.tapped || 0) && (a.cross || []).join() === (b.cross || []).join() && a.what === b.what && (a.kind === 'drive' ? JSON.stringify(a.size) === JSON.stringify(b.size) : a.size === b.size));

export function cutRows(part, regen) {
  const rows = [];
  for (const f of part?.features || []) {
    if (f.type !== 'member') continue;
    for (const r of cutList(regen?.results?.get(f.id)?.info, driveRows(part, f.id, (s) => regen?.results?.get(s.id)?.status === 'ok'))) {
      const hit = rows.find((q) => same(q, r));
      if (hit) hit.qty += r.qty; else rows.push({ ...r });
    }
  }
  return rows;
}

/** 0.16 MW.1174: a frame of the part has drives. Their pieces are bodies of their own, so Parts list asks here before it offers the bodies list. */
export const hasDriveRows = (part, regen) => cutRows(part, regen).some((r) => r.kind === 'drive');

export function cutTableRows(part, regen) {
  const rows = cutRows(part, regen);
  if (!rows.length) return [];
  const plate = (w, h, th) => t('weld.cut.plate', { w: fmt(w), h: fmt(h), t: fmt(th) });
  const ends = (r) => [r.ends.map((e, k) => (e === 'fit' ? t('weld.cut.fit') : e === 'angle' ? t('weld.cut.angle', { a: r.angles[k] }) : t('weld.cut.square'))).join(' / '),
    r.tapped === 2 ? t('weld.cut.tapped2') : r.tapped === 1 ? t('weld.cut.tapped1') : '', r.cross?.length ? `${t('weld.cut.cross')} ${r.cross.map(fmt).join(' / ')}` : ''].filter(Boolean).join('; ');
  const piece = (r) => (r.kind === 'drive' ? t('weld.drive.what.' + r.what) : r.kind === 'member' ? r.section : r.kind === 'hardware' ? t('weld.cut.hw.' + r.what) : r.kind === 'cap' ? t('weld.cut.cap') : r.kind === 'plate' ? t('weld.cut.endplate') : r.kind === 'panel' ? t('weld.cut.panel') : r.kind === 'joint' ? t('weld.cut.jointplate') : t('weld.cut.gusset'));
  const size = (r) => (r.kind === 'drive' ? driveSizeText(r) : r.kind === 'hardware' ? r.size : r.kind === 'member' ? fmt(r.length) : r.kind === 'gusset' ? plate(r.size, r.size, r.t) : r.kind === 'joint' ? t('weld.cut.joint_size', { w: fmt(r.w), h: fmt(r.h), t: fmt(r.t), a: Math.round(r.area) }) : plate(r.w, r.h, r.t));
  return [
    ['item', 'qty', 'what', 'size', 'ends'].map((k) => t('weld.cut.h.' + k)),
    ...rows.map((r, n) => [String(n + 1), String(r.qty), piece(r), size(r), r.kind === 'member' ? ends(r) : '']),
  ];
}
