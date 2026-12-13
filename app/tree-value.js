/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tree-value.js — the main value a feature shows in its history row (0.6 PU.5): "25 mm", "Ø6.6 thru", "R2", "6 over 360°".
 * DOM-free. `treeValue(f, fmt)` → the text, or '' when the feature has none worth a row (sketches, mirrors, imports, bodies …).
 * `fmt` formats a number (partcraft.js passes V.fmt(v, 3)). The value a double-click edits is the feature's MAIN_NUMBER
 * (partcraft.js); this module only words it.
 */
import { t } from './i18n.js';

const num = (v) => typeof v === 'number' && Number.isFinite(v);

export function treeValue(f, fmt = (v) => String(+v.toFixed(3)), len = null) {   // len (0.15 MW.620): { show(mm), mark } the part's unit for lengths; null = millimeters as before
  if (!f || typeof f !== 'object') return '';
  const L = len ? len.show : fmt;
  const mm = (v) => (len ? (len.mark ? t('tree.val.len', { v: L(v), u: len.mark }) : L(v)) : t('tree.val.mm', { v: L(v) })), deg = (v) => t('tree.val.deg', { v: fmt(v) });
  switch (f.type) {
    case 'extrude':
      if (f.end === 'through') return t('tree.val.through');
      if (f.end === 'next') return t('tree.val.next');
      if (f.end === 'upto') return t('tree.val.upto');
      if (f.end === 'vertex') return t('tree.val.vertex');
      if (!num(f.depth)) return '';
      if (f.end === 'mid') return t('tree.val.mid', { v: L(f.depth) });
      if (f.end === 'offset') return t('tree.val.offset', { v: L(f.depth) });
      return mm(f.depth);
    case 'revolve': return num(f.angle) ? deg(f.angle) : '';
    case 'hole':
      if (!num(f.d)) return '';
      return f.through ? t('tree.val.hole_thru', { d: L(f.d) }) : num(f.depth) ? t('tree.val.hole_depth', { d: L(f.d), depth: L(f.depth) }) : t('tree.val.dia', { d: L(f.d) });
    case 'lpattern': if (f.extent) return num(f.count) ? t('tree.val.lpattern_fit', { n: f.count }) : '';   // 0.14 MW.171
      return num(f.count) && num(f.spacing) ? t('tree.val.lpattern', { n: f.count, v: L(f.spacing) }) : '';
    case 'cpattern': return num(f.count) && num(f.angle) ? t('tree.val.cpattern', { n: f.count, v: fmt(f.angle) }) : '';
    case 'fillet': if (f.by === 'width') return num(f.w) ? t('tree.val.width', { v: L(f.w) }) : '';
      return num(f.r) ? t('tree.val.radius', { v: L(f.r) }) : '';
    case 'chamfer': case 'shell': case 'rib': return num(f.type === 'chamfer' ? f.d : f.t) ? mm(f.type === 'chamfer' ? f.d : f.t) : '';
    case 'draft': return num(f.angle) ? deg(f.angle) : '';
    case 'plane':
      if (f.mode === 'offset' && num(f.d)) return mm(f.d);
      if (f.mode === 'angle' && num(f.angle)) return deg(f.angle);
      return '';
    case 'hardware': return t('hardware.ui.kind.' + f.kind);   // 0.13 MW.30
    case 'gear': if (f.kind === 'face') return num(f.teeth) ? t('tree.val.face', { z: f.teeth }) : '';
      return num(f.module) && num(f.teeth) ? t(f.kind === 'rack' ? 'tree.val.rack' : 'tree.val.gear', { m: L(f.module), z: f.teeth }) : '';   // 0.13 MW.18
    case 'emboss': return num(f.depth) ? t('tree.val.emboss', { v: L(f.depth), mode: t('emboss.ui.mode.' + f.mode) }) : '';   // 0.13 ORS4.26
    case 'deform': return num(f.amount) ? t('tree.val.deform.' + f.kind, { v: fmt(f.amount) }) : '';   // 0.14 MW.288
    case 'scaleface': return num(f.factor) ? t('tree.val.scaleface', { v: fmt(f.factor) }) : '';   // 0.14 MW.400
    case 'knurl': return num(f.pitch) ? t('tree.val.knurl', { p: L(f.pitch) }) : '';
    case 'helix': return num(f.radius) && num(f.pitch) ? t('tree.val.helix', { r: L(f.radius), p: L(f.pitch) }) : '';   // 0.13 MW.2
    case 'coil': return num(f.wire) && f.profile !== 'sketch' ? t('tree.val.dia', { d: L(f.wire) }) : '';
    case 'thread': {
      const size = typeof f.size === 'string' && f.size !== 'auto' ? f.size.slice(0, 16) : '';
      if (num(f.length)) return size ? t('tree.val.thread_len', { size, v: L(f.length) }) : mm(f.length);
      return size;
    }
    default: return '';
  }
}
