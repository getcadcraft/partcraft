/* SPDX-License-Identifier: Apache-2.0 */
/**
 * frame-drives.js — 0.16 MW.1174: a belt drive or a pair of gears added on a member of a slotted-profile frame (DOM-free; the panel
 * and the dialog are frame-drives-ui.js). A drive is an ordinary step of its own after the frame: a Printed hardware pulley with Belt
 * drive on, or a spur Gear with Pair on, as a new body on one of the member's long faces (weldment.js names them and gives each a
 * frame whose origin is the piece's start and whose x axis runs along the member, so `at` is [distance, 0]).
 */
import { HARDWARE_DEFAULTS, hardwareProblem } from './hardware.js';
import { beltFacts, pulleyGrooveSwitch } from './pulley.js';
import { GEAR_DEFAULTS } from './gear.js';
import { gearProblem } from './gear-math.js';
import { t } from './i18n.js';

export const BELT_WIDE = 6;   // our own starting belt width (mm)
export const BELT_START = { teeth: 20, mateTeeth: 20, pitch: 2, centre: 100 };
export const GEAR_START = { module: 1, teeth: 20, mateTeeth: 40, width: 8 };
const EPS = 1e-6;
const trim = (v, n = 3) => String(+Number(v).toFixed(n));

/** The faces of member `i` (0-based), the outer one first. */
export function faceList(info, i) {
  const l = info?.drive?.faces?.[i] || [];
  return [...l].sort((a, b) => (b.outer ? 1 : 0) - (a.outer ? 1 : 0));
}

/** How far a drive reaches past its first and second wheel's center, and the distance between the centers. */
export function driveReach(kind, n) {
  if (kind === 'gear') return { centre: n.module * (n.teeth + n.mateTeeth) / 2, r1: n.module * (n.teeth + 2) / 2, r2: n.module * (n.mateTeeth + 2) / 2 };
  const r = (z) => z * n.pitch / (2 * Math.PI) + 1.5;   // pitch radius and the belt's thickness
  return { centre: wholeCentre(n.teeth, n.mateTeeth, n.pitch, n.centre), r1: r(n.teeth), r2: r(n.mateTeeth) };
}

/** The longest distance between the centers that fits from `distance` to the member's end (0 when none does). */
export const longestCentre = (info, i, distance, r2 = 0) => Math.max(0, (info?.members?.[i]?.length || 0) - distance - r2);

/** The distance between the centers a whole belt allows nearest to `want`. */
export function wholeCentre(teeth, mateTeeth, pitch, want = BELT_START.centre) {
  const B = beltFacts({ beltTeeth: teeth, mateTeeth, beltPitch: pitch, centreDist: want });
  return B && !B.why ? B.centre : want;
}

/** Whether a joint piece or a panel lies on this face between `from` and `to` (mm from the piece's start). → warning codes. */
export function coverAt(info, i, face, from, to) {
  const out = [], mem = info.members[i], L = mem.length;
  const d = face.x, at = (P) => d[0] * (P[0] - face.o[0]) + d[1] * (P[1] - face.o[1]) + d[2] * (P[2] - face.o[2]);
  const meets = (a, b) => Math.min(to, b) - Math.max(from, a) > EPS;
  const sec = Number(/\d+/.exec(info.display || '')?.[0]) || 20;   // the series of the section
  for (const q of info.panels || []) {
    if (!q.members?.includes(i)) continue;
    // the panel fills its bay: it lies on the member's faces that look at its center, within the slot
    const toward = [0, 1, 2].reduce((s, k) => s + face.n[k] * (q.centre[k] - (mem.a[k] + mem.b[k]) / 2), 0);
    if (toward > EPS && meets(0, L)) { out.push('panel'); break; }
  }
  for (const j of info.joints || []) {
    if ((j.a !== i && j.b !== i) || j.type === 'none' || j.type === 'hidden') continue;
    const P = j.key.split('/')[0].split(',').map(Number), s = at(P);
    const other = info.members[j.a === i ? j.b : j.a];
    const far = (Q) => Math.hypot(Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]);
    const end = far(other.a) > far(other.b) ? other.a : other.b;
    const toward = [0, 1, 2].reduce((v, k) => v + face.n[k] * (end[k] - P[k]), 0) / (far(end) || 1);
    // a bracket sits in the inside of the corner; an end fastener's screw comes in from the through member's far side
    const covers = j.type === 'bracket' ? toward > 0.9 : j.a === i && toward < -0.9;
    if (covers && meets(s - 2.5 * sec, s + 2.5 * sec)) { out.push('connector'); break; }
  }
  return out;
}

/**
 * Where a drive step goes: member `i` (0-based), `distance` mm from the piece's start, on face `dir` ('+u' …), reaching `reach` (driveReach).
 * → { plane, at, angle, warnings: ['panel' | 'connector'] } or { error: 'no_face' | 'past_end' | 'too_long', length, longest }.
 */
export function driveSpot(info, i, distance, dir, reach = null) {
  const face = info?.drive?.faces?.[i]?.find((c) => c.dir === dir), mem = info?.members?.[i];
  if (!face || !mem) return { error: 'no_face' };
  const L = mem.length;
  if (!(Number.isFinite(distance) && distance >= 0 && distance <= L + EPS)) return { error: 'past_end', length: L };
  if (reach && distance + reach.centre + reach.r2 > L + EPS) return { error: 'too_long', length: L, longest: longestCentre(info, i, distance, reach.r2) };
  return {
    plane: { kind: 'face', feature: info.drive.feature, face: 'side', entity: face.entity + '~' }, at: [distance, 0], angle: 0,
    warnings: coverAt(info, i, face, distance - (reach?.r1 || 0), distance + (reach ? reach.centre + reach.r2 : 0)),
  };
}

const where = (spot) => ({ op: 'new', plane: { ...spot.plane }, at: [...spot.at], angle: spot.angle });

/** The props of the pulley step: { teeth, mateTeeth, pitch, centre }. */
export function newBeltDrive(spot, n) {
  const g = { ...HARDWARE_DEFAULTS.hardware('pulley'), kind: 'pulley' };
  pulleyGrooveSwitch(g, 'teeth');
  Object.assign(g, { beltTeeth: n.teeth, mateTeeth: n.mateTeeth, beltPitch: n.pitch, centreDist: n.centre, driveFit: 'belt', drive: true, width: +(BELT_WIDE + 2 * g.toothFit).toFixed(3), ...where(spot) });
  return g;
}

/** The props of the gear step: { module, teeth, mateTeeth, width }. */
export function newGearPair(spot, n) {
  return { ...GEAR_DEFAULTS.gear('spur'), module: n.module, teeth: n.teeth, mate: n.mateTeeth, width: n.width, bore: 5, pair: true, ...where(spot), op: 'add' };   // the mesh kernel keeps one solid: the gap keeps them apart from the member
}

/** What the step's own check refuses, in words, or ''. */
export function driveProblem(kind, props) {
  if (kind === 'gear') {
    const bad = gearProblem(props) || gearProblem({ ...props, teeth: props.mate });
    return bad ? t(bad[0], bad[1] || {}) : '';
  }
  const bad = hardwareProblem(props);
  return bad ? t(bad[0], bad[1] || {}) : '';
}

/** A drive row's sizes in words, for the cut list's table, its CSV and the table on a drawing. */
export function driveSizeText(r) {
  const s = r.size, w = (k, v) => t('weld.drive.size.' + k, { v });
  return [
    s.module !== undefined ? w('module', trim(s.module)) : '',
    s.teeth !== undefined ? w('teeth', s.teeth) : '',
    s.starts !== undefined ? w('starts', s.starts) : '',
    s.od !== undefined ? w('outside', trim(s.od)) : '',
    s.pitch !== undefined ? w('pitch', trim(s.pitch)) : '',
    s.length !== undefined ? w('long', Number(s.length).toFixed(1)) : '',
    s.width !== undefined ? w('wide', trim(s.width)) : '',
    s.bore !== undefined ? w('bore', trim(s.bore)) : '',
    s.seat !== undefined ? w('seat', trim(s.seat)) : '',
  ].filter(Boolean).join(', ');
}
