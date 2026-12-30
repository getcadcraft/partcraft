/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-machlib.js — PartCraft's named machines (DOM-free; 0.14 MW.372): a shop describes each machine once (travel, spindle, rapid,
 * tool pockets, rotary axes and their limits, post), keeps them in the browser like its tool library, moves them as a JSON file,
 * and picks one by name for a part. The part keeps the machine BY VALUE (setup.machine.def), so it opens without the library.
 * (The travel check is in cam-machcheck.js.)
 *
 *   newMachineDef(over) · readMachineDef(j) (range-checked; throws a worded Error)
 *   EXAMPLES()                        three generic example machines (round numbers of our own, no maker's data)
 *   exportMachines(list, name) · readMachines(src)          the library file (format partcraft-machine-library, version 1)
 *   savedMachines() · saveMachine(def, oldName) · removeMachine(name)      my machines in browser storage
 *   applyMachineDef(machine, def)     sets post, spindle, rapid, tool change, rotary axes, acceleration and corner tolerance of a setup.machine; remembers def by value
 *   changedFromMachine(machine)       → the setup fields typed over the machine's values ('post', 'maxRpm', 'rapid', 'toolChange', 'kin', 'rotaryIn')
 *   workOriginAt(def, machine)        → [x, y, z] where the work origin sits in the machine (an axis not typed is null: the stock centred on the table in X and Y, the program's highest point at the top of Z)
 *
 */
import { t } from './i18n.js';
import { KINEMATICS } from './cam-kin.js';

export const MACHINE_FORMAT = 'partcraft-machine-library';
export const MACHINE_VERSION = 1;
export const MACHINE_MAX = 200;
export const MACHINE_BYTES = 1e6;
export const MACHINE_KEY = 'partcraft.machines';
export const MACHINE_KINDS = ['mill', 'router', 'lathe'];
const POSTS_OK = ['fanuc', 'grbl', 'linuxcnc', 'heidenhain', 'fanuc-lathe', 'linuxcnc-lathe'];
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);
const num = (v, lo, hi, what) => { if (!isNum(v) || v < lo || v > hi) throw new Error(t('mfg.mach.err.range', { what })); return v; };

export function newMachineDef(over = {}) {
  return {
    name: 'Machine', kind: 'mill', travel: [300, 200, 100], rpmMax: 12000, rapid: 5000, feedMax: 3000, toolChange: 15, pockets: 0,
    kin: 'none', rotaryIn: 'table', rotary: { a: [-120, 120], b: [-120, 120], c: [-360, 360] }, post: 'grbl', note: '', ...over,
  };
}
/** One machine, checked field by field (a number out of range or a name that is not there is an error, never a silent fix). */
export function readMachineDef(j) {
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error(t('mfg.mach.err.not_object'));
  const d = newMachineDef();
  const name = clean(j.name, 60);
  if (!name) throw new Error(t('mfg.mach.err.name'));
  if (!MACHINE_KINDS.includes(j.kind ?? d.kind)) throw new Error(t('mfg.mach.err.kind'));
  const kin = j.kin ?? 'none';
  if (!KINEMATICS.includes(kin)) throw new Error(t('mfg.mach.err.axes'));
  const tr = j.travel ?? d.travel;
  if (!Array.isArray(tr) || tr.length !== 3) throw new Error(t('mfg.mach.err.range', { what: t('mfg.mach.travel') }));
  const rot = j.rotary || {};
  const lim = (a) => {
    const v = rot[a] ?? d.rotary[a];
    if (!Array.isArray(v) || v.length !== 2) throw new Error(t('mfg.mach.err.range', { what: t('mfg.mach.rot_limit', { axis: a.toUpperCase() }) }));
    const lo = num(v[0], -3600, 3600, t('mfg.mach.rot_limit', { axis: a.toUpperCase() })), hi = num(v[1], -3600, 3600, t('mfg.mach.rot_limit', { axis: a.toUpperCase() }));
    if (lo > hi) throw new Error(t('mfg.mach.err.range', { what: t('mfg.mach.rot_limit', { axis: a.toUpperCase() }) }));
    return [lo, hi];
  };
  const post = j.post ?? d.post;
  if (!POSTS_OK.includes(post)) throw new Error(t('mfg.mach.err.post'));
  const pockets = num(j.pockets ?? 0, 0, 999, t('mfg.mach.pockets'));
  if (!Number.isInteger(pockets)) throw new Error(t('mfg.mach.err.range', { what: t('mfg.mach.pockets') }));
  // 0.16 MW.1757: how hard the machine speeds up, and how far it may round a corner; written only when given
  const extra = {};
  if (j.accel !== undefined && j.accel !== null) extra.accel = num(j.accel, 1, 100000, t('mfg.mach.accel'));
  if (j.cornerTol !== undefined && j.cornerTol !== null) extra.cornerTol = num(j.cornerTol, 0.001, 10, t('mfg.mach.corner_tol'));
  return {
    name, kind: j.kind ?? d.kind,
    travel: tr.map((v, i) => num(v, 0.1, 100000, t('mfg.mach.travel_axis', { axis: 'XYZ'[i] }))),
    rpmMax: num(j.rpmMax ?? d.rpmMax, 100, 200000, t('mfg.mach.rpm')),
    rapid: num(j.rapid ?? d.rapid, 10, 200000, t('mfg.mach.rapid')),
    feedMax: num(j.feedMax ?? d.feedMax, 1, 200000, t('mfg.mach.feed')),
    toolChange: num(j.toolChange ?? d.toolChange, 0, 3600, t('mfg.mach.tool_change')),
    pockets, kin, rotaryIn: j.rotaryIn === 'head' ? 'head' : 'table',
    rotary: { a: lim('a'), b: lim('b'), c: lim('c') }, post, note: clean(j.note, 300), ...extra,
  };
}
/** Three generic machines of our own, with round numbers. */
export function EXAMPLES() {
  return [
    newMachineDef({ name: t('mfg.mach.ex.router'), kind: 'router', travel: [600, 400, 100], rpmMax: 18000, rapid: 8000, feedMax: 5000, toolChange: 0, pockets: 0, post: 'grbl', note: t('mfg.mach.ex.note') }),
    newMachineDef({ name: t('mfg.mach.ex.mill'), kind: 'mill', travel: [500, 300, 300], rpmMax: 8000, rapid: 10000, feedMax: 5000, toolChange: 8, pockets: 10, post: 'fanuc', note: t('mfg.mach.ex.note') }),
    newMachineDef({ name: t('mfg.mach.ex.mill4'), kind: 'mill', travel: [500, 300, 300], rpmMax: 8000, rapid: 10000, feedMax: 5000, toolChange: 8, pockets: 12, kin: 'a', rotary: { a: [-360, 360], b: [-120, 120], c: [-360, 360] }, post: 'fanuc', note: t('mfg.mach.ex.note') }),
  ];
}

/** The machines as a library file (JSON text). */
export function exportMachines(list, name = '') {
  return JSON.stringify({ format: MACHINE_FORMAT, version: MACHINE_VERSION, name: clean(name, 80), machines: list.map((m) => readMachineDef(m)) }, null, 1) + '\n';
}
/** A library file (JSON text or an object) → machines, each checked. A file that is not ours, too big, or newer is refused in words. */
export function readMachines(src) {
  let j = src;
  if (typeof src === 'string') {
    if (src.length > MACHINE_BYTES) throw new Error(t('mfg.mach.err.big'));
    try { j = JSON.parse(src); } catch { throw new Error(t('mfg.mach.err.json')); }
  }
  if (!j || typeof j !== 'object' || j.format !== MACHINE_FORMAT) throw new Error(t('mfg.mach.err.format'));
  if (j.version !== MACHINE_VERSION) throw new Error(j.version > MACHINE_VERSION ? t('mfg.mach.err.newer') : t('mfg.mach.err.version'));
  if (!Array.isArray(j.machines) || j.machines.length > MACHINE_MAX) throw new Error(t('mfg.mach.err.list'));
  return j.machines.map(readMachineDef);
}
/** Put machines into a list; a machine with a name already there replaces it. */
export function mergeMachines(existing, incoming) {
  const out = existing.slice(), added = [], replaced = [];
  for (const m of incoming) {
    const i = out.findIndex((x) => x.name === m.name);
    if (i >= 0) { out[i] = m; replaced.push(m); } else { out.push(m); added.push(m); }
  }
  return { machines: out.slice(0, MACHINE_MAX), added, replaced };
}
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
export function savedMachines(storage = store()) {
  try { const raw = storage && storage.getItem(MACHINE_KEY); return raw ? readMachines(raw) : []; } catch { return []; }
}
const put = (list, storage) => { try { if (!storage) return false; storage.setItem(MACHINE_KEY, exportMachines(list)); return true; } catch { return false; } };
/** Save a machine under its name (`oldName` = the name it had when it was opened to edit: a rename takes that one out). */
export function saveMachine(def, oldName = '', storage = store()) {
  const m = readMachineDef(def);
  let list = savedMachines(storage);
  if (oldName && oldName !== m.name) list = list.filter((x) => x.name !== oldName);
  return put(mergeMachines(list, [m]).machines, storage);
}
export function saveMachines(incoming, storage = store()) {
  const r = mergeMachines(savedMachines(storage), incoming);
  return { ok: put(r.machines, storage), added: r.added.length, replaced: r.replaced.length };
}
export function removeMachine(name, storage = store()) {
  const list = savedMachines(storage), k = list.findIndex((x) => x.name === name);
  if (k < 0) return false;
  list.splice(k, 1);
  return put(list, storage);
}

const FILLED = ['post', 'maxRpm', 'rapid', 'toolChange', 'kin', 'rotaryIn', 'accel', 'cornerTol'];
const fromDef = (def) => ({ post: def.post, maxRpm: def.rpmMax, rapid: def.rapid, toolChange: def.toolChange, kin: def.kin, rotaryIn: def.rotaryIn, accel: def.accel, cornerTol: def.cornerTol });
/** Choose a machine for a setup.machine (null or no def: "No machine": the values stay as they are, the check goes). */
export function applyMachineDef(machine, def) {
  if (!def) { delete machine.def; delete machine.at; return machine; }
  const d = readMachineDef(def), v = fromDef(d);
  machine.preset = ''; machine.def = d; delete machine.at;
  for (const k of FILLED) { if (v[k] === undefined) delete machine[k]; else machine[k] = v[k]; }
  if (d.kin === 'none') machine.tcp = false;
  return machine;
}
export function changedFromMachine(machine) {
  if (!machine || !machine.def) return [];
  const v = fromDef(machine.def);
  return FILLED.filter((k) => (machine[k] ?? (k === 'kin' ? 'none' : undefined)) !== v[k]);
}
export function workOriginAt(def, machine) {
  const a = machine && machine.at;
  const g = Array.isArray(a) && a.length === 3 ? a : [];
  // an axis not typed is null: the check then centres the stock on the table (X, Y) and puts the program's highest point at the top of Z
  return [isNum(g[0]) ? g[0] : null, isNum(g[1]) ? g[1] : null, isNum(g[2]) ? g[2] : null];
}

