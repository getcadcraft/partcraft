/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mate-read.js — the two things a part file may say about itself for assemblies (0.12 ORS4.16). Imports only fastener-check.js (the class names a screw may carry; part.js reads
 * them, and mate-rules.js / fastener-stack.js use part.js).
 *
 *   part.mate    how the part mates ("it remembers": mate-rules.js):
 *     { into: 'hole' | 'shaft'      what the part goes into (a screw) or onto (a bearing)
 *       face: PlaneRef              the part's own flat face that seats on the other part
 *       axis?: { feature, index? }  or at?: [x, y, z]   where on that face the part's centre line is
 *       dmin, dmax                  the diameters (mm) of the holes or shafts it accepts
 *       thread?                     a tapped hole of this nominal size (mm) is accepted too, whatever its drawn diameter
 *       joint, angle, offset }      the joint made when it snaps
 *   part.stdPart { family, size, length?, thread?: 'modelled', clearance?, printed screw: threads, head, drive, bit, play?, typed sizes }   a standard part made by the fastener stack or with
 *                 a modeled thread (0.14 MW.217; so a later stack does not count it). The geometry is in the features, so an
 *                 older PartCraft that drops the two thread keys opens the same solid (no version bump).
 */
import { cleanCheck } from './fastener-check.js';   // 0.14 MW.569
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const vec = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => num(x, -1e9, 1e9));
export const MATE_INTO = ['hole', 'shaft'];
export const MATE_JOINTS = ['rigid', 'revolute', 'cylindrical'];

/** A clean rule from untrusted input, or null (a rule that cannot be read is left out; the part still opens). */
export function readMate(raw, readPlane, ids) {
  if (!raw || typeof raw !== 'object' || !MATE_INTO.includes(raw.into) || !MATE_JOINTS.includes(raw.joint)) return null;
  if (!num(raw.dmin, 1e-3, 1e6) || !num(raw.dmax, 1e-3, 1e6) || raw.dmax < raw.dmin) return null;
  let face;
  try { face = readPlane(raw.face, ids); } catch { return null; }
  const out = { into: raw.into, face, dmin: raw.dmin, dmax: raw.dmax, joint: raw.joint, angle: num(raw.angle, -3600, 3600) ? raw.angle : 0, offset: num(raw.offset, -1e6, 1e6) ? raw.offset : 0 };
  if (raw.axis && typeof raw.axis.feature === 'string' && /^f\d{1,16}$/.test(raw.axis.feature)) out.axis = { feature: raw.axis.feature, ...(Number.isInteger(raw.axis.index) && raw.axis.index >= 0 && raw.axis.index < 10000 ? { index: raw.axis.index } : {}) };
  else if (vec(raw.at)) out.at = [...raw.at];
  if (num(raw.thread, 1e-3, 1e5)) out.thread = raw.thread;
  for (const k of ['ox', 'oy']) if (num(raw[k], -1e6, 1e6) && raw[k]) out[k] = raw[k];   // 0.15 MW.743: the X and Y offsets of the joint
  return out;
}

/** 0.16 MW.1577: a printed screw's thread family, head, drive, bit, play and typed sizes (an older PartCraft drops them). */
function screwChoice(raw) {
  const out = {};
  for (const [k, re] of [['threads', /^[a-z]{1,10}$/], ['head', /^[a-z]{1,10}$/], ['drive', /^[a-z]{1,10}$/], ['bit', /^[A-Za-z0-9./]{1,12}$/]]) if (typeof raw[k] === 'string' && re.test(raw[k])) out[k] = raw[k];
  for (const k of ['play', 's', 'k', 'dk', 'hk', 'sw', 'sd']) if (num(raw[k], 1e-3, 1000)) out[k] = raw[k];
  return out;
}
export function readStdPart(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.family !== 'string' || !/^[a-z0-9-]{1,30}$/.test(raw.family) || typeof raw.size !== 'string' || raw.size.length > 30) return null;
  return { family: raw.family, size: raw.size, ...(num(raw.length, 1e-3, 1e5) ? { length: raw.length } : {}), ...screwChoice(raw), ...(raw.thread === 'modelled' && num(raw.clearance, 0, 5) ? { thread: 'modelled', clearance: raw.clearance } : {}), ...(cleanCheck(raw.check) ? { check: cleanCheck(raw.check) } : {}) };   // 0.14 MW.569: class, condition, share (absent = 8.8, dry; no version change: an older PartCraft drops it)
}
