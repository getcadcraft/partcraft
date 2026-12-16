/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-couple.js — joint couplings (0.12 ORS4.4): one joint value drives another. DOM-free, and free of assembly.js (which imports it).
 *
 *   asm.couplings = [{ id: 'c<n>', name, type: 'gear' | 'rack' | 'screw' | 'cam',
 *       driver: { joint, key }, driven: { joint, key },
 *       phase,                  the driven value when the driver is 0 (mm or degrees); a cam adds it to the table
 *       reverse?: true,         gear / rack / screw: the other sense
 *       za?, zb?                gear: tooth counts of the driver and the driven wheel (driven = driver × za / zb, turning the other way)
 *       diameter?               rack: pitch diameter of the pinion, mm (one turn moves the rack π × diameter)
 *       lead?                   screw: mm of travel per turn
 *       points?: [[deg, value]], smooth?     cam: the follower's value against the cam's angle over one turn (repeats every 360°);
 *                               straight lines between the points, or an eased (half-cosine) rise and fall with smooth: true
 *   }]
 * "The other way" is meant in the joints' own senses: each value turns about its joint's axis (the face's outward normal), so a person
 * sees the result and ticks Reverse when the two faces were picked the other way round. Gear, rack and screw can be driven from either
 * side; a cam only drives (its follower cannot turn the cam).
 * A coupling is exact arithmetic on joint values. It is not a tooth or surface contact model: no backlash, no forces, no check that the
 * parts' shapes agree with the numbers typed.
 */
import { t } from './i18n.js';
import { TANGENT_ALL, TANGENT_DOF } from './asm-tangent.js';

export const COUPLING_TYPES = ['gear', 'rack', 'screw', 'cam'];
export const MAX_COUPLINGS = 200, MAX_CAM_POINTS = 720;

const DOF = { rigid: [], revolute: ['angle'], slider: ['offset'], cylindrical: ['angle', 'offset'], planar: ['dx', 'dy', 'angle'], ball: ['angle', 'tiltX', 'tiltY'], pinslot: ['slide', 'angle'], tangent: TANGENT_ALL };   // assembly.js JOINT_DOF (a test holds the two equal)
/** One joint's free values (assembly.js dofOf): a tangent joint's by its two surfaces (MW.82). */
const dofOf = (j) => (j.type === 'tangent' ? TANGENT_DOF[j.pair] || [] : DOF[j.type] || []);
const DEG = new Set(['angle', 'tiltX', 'tiltY', 'slotDir']);
export const COUPLE_DOF = DOF;
export const unitOf = (key) => (DEG.has(key) ? 'deg' : 'mm');
const finite = (v, cap = 1e6) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= cap;

const jointOf = (asm, id) => asm.joints.find((j) => j.id === id);
const limitFor = (j, key) => {
  const L = j.limits;
  if (!L) return null;
  if (typeof L.min === 'number') return key === dofOf(j)[0] ? L : null;
  return L[key] && typeof L[key].min === 'number' ? L[key] : null;
};
/** A joint's own value held inside its limits (assembly.js jointValue; kept here so the two files do not import each other). */
const valueOf = (j, key) => { const v = j[key] || 0, L = limitFor(j, key); return L ? Math.max(L.min, Math.min(L.max, v)) : v; };

export const couplingDriving = (asm, joint, key) => (asm.couplings || []).find((c) => c.driven.joint === joint && c.driven.key === key) || null;
export const isDriven = (asm, joint, key) => !!couplingDriving(asm, joint, key);

/** The units each kind takes: → null when they fit, else the words of what is wrong. */
export function unitProblem(type, driverUnit, drivenUnit) {
  if (type === 'gear') return driverUnit === 'deg' && drivenUnit === 'deg' ? null : t('asm.couple.err.gear_units');
  if (type === 'rack' || type === 'screw') return driverUnit !== drivenUnit ? null : t('asm.couple.err.turn_slide_units');
  return driverUnit === 'deg' ? null : t('asm.couple.err.cam_units');
}

/** A cam table from rows of [angle, value]: angles brought into 0 … 360, sorted, no two alike. Throws. */
export function camPoints(raw) {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > MAX_CAM_POINTS) throw new Error(t('asm.couple.err.cam_points', { max: MAX_CAM_POINTS }));
  const out = raw.map((p) => {
    if (!Array.isArray(p) || p.length !== 2 || !finite(p[0], 3600) || !finite(p[1])) throw new Error(t('asm.couple.err.cam_points', { max: MAX_CAM_POINTS }));
    let a = p[0] === 360 ? 360 : ((p[0] % 360) + 360) % 360;
    return [a, p[1]];
  }).sort((x, y) => x[0] - y[0]);
  // 360° is 0° again: a table may repeat it, with the same value
  if (out.length > 1 && out[out.length - 1][0] === 360) {
    const end = out.pop();
    if (out[0][0] === 0) { if (Math.abs(out[0][1] - end[1]) > 1e-9) throw new Error(t('asm.couple.err.cam_seam')); } else out.unshift([0, end[1]]);
  }
  for (let i = 1; i < out.length; i++) if (out[i][0] - out[i - 1][0] < 1e-9) throw new Error(t('asm.couple.err.cam_twice', { angle: out[i][0] }));
  if (out.length < 2) throw new Error(t('asm.couple.err.cam_points', { max: MAX_CAM_POINTS }));
  return out;
}

/** The follower's value at a cam angle (any number of turns). */
export function camAt(points, angle, smooth = false) {
  const a = ((angle % 360) + 360) % 360;
  const n = points.length;
  let i = n - 1;
  for (let k = 0; k < n; k++) if (points[k][0] <= a) i = k; else break;
  if (a < points[0][0]) i = n - 1;
  const p = points[i], q = points[(i + 1) % n];
  let span = q[0] - p[0], at = a - p[0];
  if (span <= 0) span += 360;
  if (at < 0) at += 360;
  let u = at / span;
  if (smooth) u = (1 - Math.cos(Math.PI * u)) / 2;
  return p[1] + (q[1] - p[1]) * u;
}

/** driven per driver (the slope) of a gear, rack or screw; null for a cam. */
export function ratioOf(c, driverUnit) {
  let k;
  if (c.type === 'gear') k = -c.za / c.zb;
  else if (c.type === 'rack') k = driverUnit === 'deg' ? Math.PI * c.diameter / 360 : 360 / (Math.PI * c.diameter);
  else if (c.type === 'screw') k = driverUnit === 'deg' ? c.lead / 360 : 360 / c.lead;
  else return null;
  return c.reverse ? -k : k;
}

/** The driven value for a driver value x. */
export function drivenValue(c, x) {
  if (c.type === 'cam') return (c.phase || 0) + camAt(c.points, x, !!c.smooth);
  return (c.phase || 0) + ratioOf(c, unitOf(c.driver.key)) * x;
}
/** The driver value that gives the driven value y, or null (a cam). */
export function driverValue(c, y) {
  if (c.type === 'cam') return null;
  return (y - (c.phase || 0)) / ratioOf(c, unitOf(c.driver.key));
}

/** The couplings with every driver worked out before what it drives. A circle is left out (a file cannot hold one: readCouplings refuses it). */
export function couplingOrder(list) {
  const by = new Map(list.map((c) => [c.driven.joint + '.' + c.driven.key, c]));
  const out = [], done = new Set(), path = new Set();
  const visit = (c) => {
    if (done.has(c) || path.has(c)) return;
    path.add(c);
    const up = by.get(c.driver.joint + '.' + c.driver.key);
    if (up) visit(up);
    path.delete(c); done.add(c); out.push(c);
  };
  for (const c of list) visit(c);
  return out;
}

/**
 * Every driven value for the joints as they stand (or with `over`: Map(joint id → { key: value }), a solve's or a drag's values).
 * → Map(joint id → { key: value }); empty when there are no couplings.
 */
export function coupledValues(asm, over = null) {
  const out = new Map();
  if (!asm.couplings?.length) return out;
  const joints = new Map(asm.joints.map((j) => [j.id, j]));
  for (const c of couplingOrder(asm.couplings)) {
    const dj = joints.get(c.driver.joint);
    if (!dj || !joints.has(c.driven.joint)) continue;
    const k = c.driver.key;
    const o = out.get(dj.id);
    let x = o && k in o ? o[k] : over?.get(dj.id)?.[k] ?? valueOf(dj, k);
    const L = limitFor(dj, k);
    if (L) x = Math.max(L.min, Math.min(L.max, x));
    if (!out.has(c.driven.joint)) out.set(c.driven.joint, {});
    out.get(c.driven.joint)[c.driven.key] = drivenValue(c, x);
  }
  return out;
}

const round9 = (v) => Math.round(v * 1e9) / 1e9;
/** Write the driven values into the joints, so the panel, the file and every reader of a joint's value see them. */
export function applyCouplings(asm) {
  for (const [id, o] of coupledValues(asm)) {
    const j = jointOf(asm, id);
    for (const [k, v] of Object.entries(o)) j[k] = round9(v);
  }
}

/** Driven values that fall outside their own joint's limits (the joint is held at the limit, so the coupling is broken there). */
export function couplingLimitBreaks(asm, values = coupledValues(asm)) {
  const out = [];
  for (const c of asm.couplings || []) {
    const j = jointOf(asm, c.driven.joint), v = values.get(c.driven.joint)?.[c.driven.key];
    const L = j && limitFor(j, c.driven.key);
    if (L && v !== undefined && (v < L.min - 1e-9 || v > L.max + 1e-9)) out.push({ coupling: c, value: v, limit: L });
  }
  return out;
}

/**
 * A person sets a value: when it is a driven one, the value that is really free is worked back along the chain.
 * → { joint, key, value } to set instead; throws for a cam follower.
 */
export function sourceOf(asm, joint, key, value) {
  let cur = { joint, key, value };
  for (let guard = 0; guard <= (asm.couplings?.length || 0); guard++) {
    const c = couplingDriving(asm, cur.joint, cur.key);
    if (!c) return cur;
    const x = driverValue(c, cur.value);
    if (x === null) throw new Error(t('asm.couple.err.cam_back', { name: c.name }));
    cur = { joint: c.driver.joint, key: c.driver.key, value: x };
  }
  return cur;
}

/** The numbers a kind needs, checked → a clean object. Throws. */
export function readNumbers(type, raw) {
  const out = {};
  const positive = (v, max, key) => { if (!finite(v, max) || !(v > 0)) throw new Error(t(key)); return v; };
  if (type === 'gear') {
    out.za = positive(raw.za, 1e5, 'asm.couple.err.teeth'); out.zb = positive(raw.zb, 1e5, 'asm.couple.err.teeth');
    if (!Number.isInteger(out.za) || !Number.isInteger(out.zb)) throw new Error(t('asm.couple.err.teeth'));
  } else if (type === 'rack') out.diameter = positive(raw.diameter, 1e6, 'asm.couple.err.diameter');
  else if (type === 'screw') out.lead = positive(raw.lead, 1e5, 'asm.couple.err.lead');
  else { out.points = camPoints(raw.points); if (raw.smooth) out.smooth = true; }
  if (type !== 'cam' && raw.reverse) out.reverse = true;
  return out;
}

/** The checks a new or read coupling must pass against its joints and the others. Throws. */
export function checkCoupling(asm, c, others = asm.couplings || []) {
  if (!COUPLING_TYPES.includes(c.type)) throw new Error(t('asm.couple.err.type'));
  for (const side of ['driver', 'driven']) {
    const e = c[side], j = e && jointOf(asm, e.joint);
    if (!j) throw new Error(t('asm.couple.err.joint'));
    if (!dofOf(j).includes(e.key)) throw new Error(t('asm.couple.err.value', { name: j.name }));
  }
  const id = (e) => e.joint + '.' + e.key;
  if (id(c.driver) === id(c.driven)) throw new Error(t('asm.couple.err.same'));
  const wrong = unitProblem(c.type, unitOf(c.driver.key), unitOf(c.driven.key));
  if (wrong) throw new Error(wrong);
  if (others.some((o) => id(o.driven) === id(c.driven))) throw new Error(t('asm.couple.err.driven_twice', { name: jointOf(asm, c.driven.joint).name }));
  const by = new Map(others.map((o) => [id(o.driven), o]));
  by.set(id(c.driven), c);
  for (let at = id(c.driver), guard = 0; by.has(at) && guard <= by.size; guard++) {
    if (at === id(c.driven)) throw new Error(t('asm.couple.err.circle'));
    at = id(by.get(at).driver);
  }
}

/**
 * Add a coupling. `numbers` = the kind's numbers (readNumbers). `phase` left out = the one that keeps both joints where they are now
 * (a cam: 0, the table's values are the follower's). The driven value is written at once.
 */
export function addCoupling(asm, type, driver, driven, numbers = {}, { phase = null, name = null } = {}) {
  if ((asm.couplings?.length || 0) >= MAX_COUPLINGS) throw new Error(t('asm.couple.err.many', { max: MAX_COUPLINGS }));
  if (!COUPLING_TYPES.includes(type)) throw new Error(t('asm.couple.err.type'));
  const c = { id: 'c' + asm.seq++, name: '', type, driver: { joint: driver.joint, key: driver.key }, driven: { joint: driven.joint, key: driven.key }, phase: 0, ...readNumbers(type, numbers) };
  checkCoupling(asm, c);
  const n = (asm.couplings || []).filter((o) => o.type === type).length + 1;
  c.name = name || t('asm.couple.name.' + type, { n });
  if (phase !== null) { if (!finite(phase)) throw new Error(t('asm.couple.err.phase')); c.phase = phase; }
  else if (type !== 'cam') {
    const now = coupledValues(asm);
    const x = now.get(driver.joint)?.[driver.key] ?? valueOf(jointOf(asm, driver.joint), driver.key);
    const y = valueOf(jointOf(asm, driven.joint), driven.key);
    c.phase = round9(y - ratioOf(c, unitOf(driver.key)) * x);
  }
  (asm.couplings ||= []).push(c);
  applyCouplings(asm);
  return c;
}

export function removeCoupling(asm, id) {
  asm.couplings = (asm.couplings || []).filter((c) => c.id !== id);
  if (!asm.couplings.length) delete asm.couplings;
}
/** Drop couplings whose joints are gone or whose value the joint no longer has → how many went. */
export function pruneCouplings(asm) {
  if (!asm.couplings) return 0;
  const before = asm.couplings.length;
  asm.couplings = asm.couplings.filter((c) => ['driver', 'driven'].every((s) => { const j = jointOf(asm, c[s].joint); return j && dofOf(j).includes(c[s].key); }));
  const gone = before - asm.couplings.length;
  if (!asm.couplings.length) delete asm.couplings;
  return gone;
}

/** Couplings from a file (untrusted), against the assembly's joints; `take` claims the id. Throws on a bad one. */
export function readCouplings(raw, asm, take) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > MAX_COUPLINGS) throw new Error(t('asm.couple.err.file'));
  const out = [];
  for (const c of raw) {
    if (!c || typeof c !== 'object' || !COUPLING_TYPES.includes(c.type) || !c.driver || !c.driven || !finite(c.phase ?? 0)) throw new Error(t('asm.couple.err.file'));
    const clean = { id: '', name: String(c.name ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 60), type: c.type, driver: { joint: c.driver.joint, key: c.driver.key }, driven: { joint: c.driven.joint, key: c.driven.key }, phase: c.phase ?? 0, ...readNumbers(c.type, c) };
    checkCoupling(asm, clean, out);
    clean.id = take(c.id, /^c\d{1,9}$/);
    clean.name ||= clean.id;
    if (typeof c.sub === 'string' && /^g\d{1,9}$/.test(c.sub)) clean.sub = c.sub;
    out.push(clean);
  }
  return out;
}
