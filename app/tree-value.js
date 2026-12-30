/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tree-value.js — the main value a feature shows in its history row (0.6 PU.5): "25 mm", "Ø6.6 thru", "R2", "6 over 360°".
 * DOM-free. `treeValue(f, fmt)` → the text, or '' when the feature has none worth a row (sketches, mirrors, imports, bodies …).
 * `fmt` formats a number (partcraft.js passes V.fmt(v, 3)). The value a double-click edits is the feature's MAIN_NUMBER
 * (partcraft.js); this module only words it.
 */
import { copyWords } from './copy-faces-words.js';
import { t } from './i18n.js';
import { bitName } from './edgeprofile.js';   // 0.15 MW.335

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
      if (f.taper && f.taperEdges?.length) return t('tree.val.taper_edges', { d: mm(f.depth), a: fmt(f.taper), n: f.taperEdges.length });
      return mm(f.depth);
    case 'revolve': return f.end === 'point' ? t('tree.val.vertex') : f.end ? t('tree.val.upto') : num(f.angle) ? deg(f.angle) : '';   // MW.652: with an End the typed angle is not used
    case 'hole':
      if (!num(f.d)) return '';
      return f.through ? t('tree.val.hole_thru', { d: L(f.d) }) : num(f.depth) ? t('tree.val.hole_depth', { d: L(f.d), depth: L(f.depth) }) : t('tree.val.dia', { d: L(f.d) });
    case 'lpattern': if (f.extent) return num(f.count) ? t('tree.val.lpattern_fit', { n: f.count }) : '';   // 0.14 MW.171
      return num(f.count) && num(f.spacing) ? t('tree.val.lpattern', { n: f.count, v: L(f.spacing) }) : '';
    case 'cpattern': return num(f.count) && num(f.angle) ? t('tree.val.cpattern', { n: f.count, v: fmt(f.angle) }) : '';
    case 'fillet': if (Array.isArray(f.full)) return t('app.fillet.full');   // 0.15 MW.891
      if (f.by === 'width') return num(f.w) ? t('tree.val.width', { v: L(f.w) }) : '';
      return num(f.r) ? t('tree.val.radius', { v: L(f.r) }) : '';
    case 'chamfer': case 'shell': case 'rib': if (f.type === 'chamfer' && f.mode === 'corner' && f.three) return [f.d, f.d2, f.d3].every(num) ? [f.d, f.d2].map((v) => fmt(v)).join(' × ') + ' × ' + mm(f.d3) : '';   // MW.769
      return num(f.type === 'chamfer' ? f.d : f.t) ? mm(f.type === 'chamfer' ? f.d : f.t) : '';
    case 'draft': return num(f.angle) ? deg(f.angle) : '';
    case 'plane':
      if (f.mode === 'offset' && num(f.d)) return mm(f.d);
      if (f.mode === 'angle' && num(f.angle)) return deg(f.angle);
      return '';
    case 'hardware': return t('hardware.ui.kind.' + f.kind);   // 0.13 MW.30
    case 'gear': if (f.kind === 'ratchet') return num(f.outer) && num(f.teeth) ? t('tree.val.ratchet', { d: L(f.outer), z: f.teeth }) : '';
      if (f.kind === 'face') return num(f.teeth) ? t('tree.val.face', { z: f.teeth }) : '';
      return num(f.module) && num(f.teeth) ? t(f.kind === 'rack' ? 'tree.val.rack' : 'tree.val.gear', { m: L(f.module), z: f.teeth }) : '';   // 0.13 MW.18
    case 'braille': return typeof f.text === 'string' ? t('tree.val.braille', { text: f.text.replace(/[\n\f]+/g, ' / ').slice(0, f.grade === 'brf' ? 12 : 24) }) : '';   // 0.16 MW.1234
    case 'qrcode': return num(f.size) ? t('tree.val.qrcode', { v: L(f.size), mode: t('qrcode.ui.mode.' + f.op) }) : '';   // 0.15 MW.648
    case 'emboss': return num(f.depth) ? t('tree.val.emboss', { v: L(f.depth), mode: t('emboss.ui.mode.' + f.mode) }) : '';   // 0.13 ORS4.26
    case 'deform': return num(f.amount) ? t('tree.val.deform.' + f.kind, { v: fmt(f.amount) }) : '';   // 0.14 MW.288
    case 'scaleface': return num(f.factor) ? t('tree.val.scaleface', { v: fmt(f.factor) }) : '';   // 0.14 MW.400
    case 'offsetface': return f.to ? t('tree.val.replaceface') : num(f.distance) ? t('tree.val.offsetface', { v: L(f.distance) }) : '';   // 0.15 ORS4.27; 0.17 Replace face
    case 'splitface': return f.faces?.length ? t('tree.val.splitface', { v: f.faces.length }) : '';   // 0.15 MW.820
    case 'moveface': if (f.copy) return copyWords('moveface.copy.tree');   // 0.16 MW.1583
      if (f.turn) return num(f.turn.angle) ? t('tree.val.moveface_turn', { v: String(+f.turn.angle.toFixed(3)) }) : '';
      if (f.dir?.v) return t('tree.val.moveface', { v: f.dir.v.map((x) => L(x)).join(', ') });   // 0.16 MW.1672
      return num(f.distance) ? t('tree.val.moveface', { v: L(f.distance) }) : '';   // 0.15 MW.790
    case 'resizehole': return num(f.diameter) && f.diameter > 0 ? t('tree.val.resizehole', { v: L(f.diameter) }) : '';   // 0.15 MW.811
    case 'reblend': return num(f.size) && f.size > 0 && f.kind ? t(f.kind === 'fillet' ? 'tree.val.reblend_fillet' : 'tree.val.reblend_chamfer', { v: L(f.size) }) : '';   // 0.16 MW.1353
    case 'plainthread': return num(f.r) ? t('tree.val.resizehole', { v: L(2 * f.r) }) : '';   // 0.16 MW.1427
    case 'edgeprofile': return bitName(f.bit);   // 0.15 MW.335
    case 'knurl': return num(f.pitch) ? t('tree.val.knurl', { p: L(f.pitch) }) : '';
    case 'offsetbody': return num(f.d) ? t(f.sides ? 'tree.val.offsetbody_sides' : 'tree.val.offsetbody', { v: (f.d > 0 ? '+' : '−') + L(Math.abs(f.d)) }) : '';   // 0.15; MW.1443 sides only
    case 'slidepocket': {   // 0.15 MW.735: how many bodies, the way out, the gap
      if (!Array.isArray(f.tools) || !f.tools.length || !num(f.gap)) return '';
      const d = f.dir || {}, dir = d.kind === 'world' ? (f.flip ? '−' : '+') + String(d.axis).toUpperCase() : t(d.kind === 'face' ? 'tree.val.pocket_face' : d.kind === 'edge' ? 'tree.val.pocket_edge' : 'tree.val.pocket_axis');
      return t(f.tools.length === 1 ? 'tree.val.pocket_one' : 'tree.val.pocket_many', { n: f.tools.length, dir, gap: L(f.gap) });
    }
    case 'helix': if (f.axis?.kind === 'face') return num(f.pitch) ? t('tree.val.helix_face', { p: L(f.pitch) }) : '';   // MW.1246: the radius is the face's
      return num(f.radius) && num(f.pitch) ? t('tree.val.helix', { r: L(f.radius), p: L(f.pitch) }) : '';   // 0.13 MW.2
    case 'coil': return num(f.wire) && f.profile !== 'sketch' ? t('tree.val.dia', { d: L(f.wire) }) : '';
    case 'thread': {
      const size = typeof f.size === 'string' && f.size !== 'auto' ? f.size.slice(0, 16) : '';
      if (num(f.length)) return size ? t('tree.val.thread_len', { size, v: L(f.length) }) : mm(f.length);
      return size;
    }
    default: return '';
  }
}
