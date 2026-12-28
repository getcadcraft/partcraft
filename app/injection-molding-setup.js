/* SPDX-License-Identifier: Apache-2.0 */
/**
 * setup.js - the settings of the Injection Molding Simulation add-on as plain data (part.studies['injection-molding']) and the reader that checks them.
 * DOM-free, imports nothing. The panel shows mm, MPa and degrees C; the engine gets SI (study.js buildJob converts). A host registers readSetup as the
 * reader for FILE_KEY so a part saved with these settings opens whether or not the add-on is on, and an untrusted file cannot put anything else in the part.
 *
 *   setup = { v:1, step, material:{id, over:{}}, gates:[{id, ref:{name,at:[x,y,z] mm}, kind, diameter mm, openTime s, closeTime s|null}],
 *             runner:{cavities, layout, d mm, shape}, cooling:{mode:'auto'|'custom', diameter, pitch, offset, coolantT, flow, channels:[{id,d,path}]},
 *             process:{kind, meltT, moldT, fillTime, packProfile:[{t,p}], coolTime|null, ejectT, ambient, extra:{}}, mold:{auto, margin, size[3], material, hasInsert},
 *             bio:{on, moisture0 %, dryer:{on,T|null,hours|null (null: the grade's own drying)}, hopperMin, ambientRH %, barrel:{capacity g, hotRunner cm3}, regrind %, oxo, service:{T,RH,wet,wall mm|null}, MnOver|null},
 *             sequence:[...], solver:{...every setting}, mesh:{h|null}, cost:{...}, compare:{materials:[]}, window:{...}, doe:{...}, plot:{...} }
 */
export const FILE_KEY = 'injection-molding';
export const PROCESS_KINDS = ['conventional', 'multibarrel', 'overmold', 'coinjection', 'gasassist', 'foam', 'injcomp', 'compression'];   // ids of lib/mold/processes.js
export const SEQUENCES = ['fill', 'pack', 'cool', 'warp', 'sink', 'cycle', 'cost', 'crystal', 'fiber', 'birefringence', 'stress', 'cure', 'degrade'];
export const BASE_SEQUENCE = ['fill', 'pack', 'cool', 'warp', 'sink', 'cycle', 'cost'];
export const MOLD_MATERIALS = {   // the ids thermal.js reads for job.mold.material (typical handbook values live there)
  'steel-p20': 1, 'steel-h13': 1, 'stainless-420': 1, 'aluminum-7075': 1, 'aluminum-qc7': 1, 'beryllium-copper': 1, 'copper-alloy': 1, 'laminate-steel-copper': 1,
};
/**
 * Parameters of the non-conventional processes (B5): [key, unit, default, min, max, engine key (dotted), factor, offset]; the engine value = panel value x factor + offset,
 * put at job.process[ENGINE_KEY[kind]][engine key] (the names processes.js reads). multibarrel is built from the shell volume in study.js buildJob.
 */
export const ENGINE_KEY = { multibarrel: 'multibarrel', overmold: 'overmold', coinjection: 'coinjection', gasassist: 'gas', foam: 'foam', injcomp: 'injcomp', compression: 'compression' };
export const PROCESS_PARAMS = {
  conventional: [],
  multibarrel: [['secondFraction', '%', 30, 5, 95], ['shotDelay', 's', 0.5, 0, 60]],
  overmold: [['substrateT', 'degC', 60, 10, 300, 'substrate.T0', 1, 273.15], ['transferTime', 's', 10, 0, 600, 'transferTime', 1, 0]],
  coinjection: [['coreFraction', '%', 30, 5, 70, 'coreFraction', 0.01, 0], ['powerLawN', '', 0.4, 0.1, 1, 'powerLawN', 1, 0]],
  gasassist: [['shotFraction', '%', 80, 40, 99, 'shotFraction', 0.01, 0], ['channelR', 'mm', 6, 1, 30, 'channelR', 1e-3, 0], ['channelL', 'mm', 300, 10, 3000, 'channelL', 1e-3, 0]],
  foam: [['blowingAgent', '%', 0.4, 0.05, 5, 'c0', 0.01, 0], ['cavityPressure', 'MPa', 0.1, 0.01, 20, 'P', 1e6, 0], ['dropTime', 's', 0.05, 0.001, 5, 'dropTime', 1, 0]],
  injcomp: [['gap', 'mm', 1, 0.05, 20, 'openGap', 1e-3, 0], ['closingSpeed', 'mm/s', 5, 0.1, 200, 'speed', 1e-3, 0], ['force', 'kN', 200, 1, 20000, 'force', 1e3, 0]],
  compression: [['initialGap', 'mm', 12, 1, 100, 'H0', 1e-3, 0], ['finalGap', 'mm', 3, 0.1, 50, 'Hf', 1e-3, 0], ['closingSpeed', 'mm/s', 10, 0.1, 200, 'speed', 1e-3, 0]],
};
/** Sequence parameters (B6): per sequence [key, unit, default, min, max]. */
export const SEQUENCE_PARAMS = {
  crystal: [['model', 'select:nakamura|avrami', 'nakamura', 0, 0], ['nucleationFactor', '', 1, 0.01, 100]],
  fiber: [['ci', '', 0.01, 0, 1], ['aspectRatio', '', 20, 1, 500], ['closure', 'select:hybrid|orthotropic', 'hybrid', 0, 0], ['micromechanics', 'select:halpin-tsai|mori-tanaka', 'halpin-tsai', 0, 0]],
  birefringence: [['wavelength', 'nm', 589, 380, 780], ['stressOpticCoeff', '1/TPa', 4500, 1, 1e5]],
  cure: [['model', 'select:kamal|nth-order', 'kamal', 0, 0], ['gelConversion', '', 0.5, 0.05, 0.95], ['ejectConversion', '', 0.9, 0.3, 1]],
};
/** Every solver setting (B7): [key, group, unit, default, min, max, kind]; kind number | int | bool | select:a|b. */
export const SOLVER_PARAMS = [
  ['numerics.tolerance', 'numerics', '', 1e-10, 1e-12, 1e-2, 'number'], ['numerics.maxIterations', 'numerics', '', 5000, 5, 20000, 'int'],
  ['numerics.timeStepFactor', 'numerics', '', 1, 0.05, 10, 'number'], ['numerics.fillSteps', 'numerics', '', 60, 10, 2000, 'int'],
  ['numerics.packSteps', 'numerics', '', 70, 5, 1000, 'int'], ['numerics.coolSteps', 'numerics', '', 70, 20, 5000, 'int'],
  ['numerics.relaxation', 'numerics', '', 0.7, 0.1, 1, 'number'], ['numerics.thicknessLayers', 'numerics', '', 8, 3, 40, 'int'],
  
  ['physics.viscosityModel', 'physics', '', 'crossWLF', 0, 0, 'select:crossWLF|powerlaw|newtonian'], ['physics.pvtModel', 'physics', '', 'tait', 0, 0, 'select:tait|ideal|const'],
  ['physics.viscousHeating', 'physics', '', true, 0, 0, 'bool'], ['physics.compressibility', 'physics', '', true, 0, 0, 'bool'], ['physics.fountainFlow', 'physics', '', true, 0, 0, 'bool'],
  
  ['physics.interfaceH', 'physics', 'W/m2K', 2500, 100, 5e4, 'number'], ['physics.coolantModel', 'physics', '', 'dittus', 0, 0, 'select:dittus|gnielinski|constantH'],
  ['physics.coolantH', 'physics', 'W/m2K', 0, 0, 1e5, 'number'], 
  ['fill.shortShotTol', 'fill', '', 0.995, 0.5, 1, 'number'], ['fill.weldAngleMax', 'fill', 'deg', 135, 30, 180, 'number'], ['fill.airTrapMinVolume', 'fill', 'mm3', 0.5, 0, 1e4, 'number'],
  ['fill.hesitationRatio', 'fill', '', 0.3, 0.01, 1, 'number'], ['fill.jettingRatio', 'fill', '', 1, 0.2, 5, 'number'], ['fill.burnMargin', 'fill', 'degC', 20, 0, 200, 'number'],
  ['fill.shearRateLimit', 'fill', '1/s', 40000, 100, 1e6, 'number'], ['fill.shearStressLimit', 'fill', 'MPa', 0.4, 0.01, 10, 'number'],
  ['pack.gateFreezeFraction', 'pack', '', 0.98, 0.5, 1, 'number'], ['pack.pressureLimit', 'pack', 'MPa', 140, 10, 400, 'number'], ['pack.clampTonnageLimit', 'pack', 'kN', 0, 0, 1e5, 'number'],
  ['warp.cornerEffect', 'warp', '', true, 0, 0, 'bool'], ['warp.orientation', 'warp', '', true, 0, 0, 'bool'], 
  ['warp.postMoldingT', 'warp', 'degC', 23, -40, 150, 'number'],
  ['warp.chunkyCheck', 'warp', '', true, 0, 0, 'bool'], ['warp.chunkyRatio', 'warp', '', 0.2, 0.05, 1, 'number'],
  ['warp.crystalMode', 'warp', '', 'spread', 0, 0, 'select:spread|off|absolute'], ['warp.cureMode', 'warp', '', 'replace', 0, 0, 'select:replace|add|off'],
  ['machine.clampStroke', 'machine', 'mm', 300, 20, 3000, 'number'], ['machine.openSpeed', 'machine', 'mm/s', 500, 20, 3000, 'number'], ['machine.closeSpeed', 'machine', 'mm/s', 400, 20, 3000, 'number'],
  ['machine.ejectTime', 'machine', 's', 1, 0, 30, 'number'], ['machine.dwell', 'machine', 's', 0, 0, 60, 'number'], ['machine.recoveryTime', 'machine', 's', 0, 0, 300, 'number'],
  
];
export const solverDefaults = () => { const o = {}; for (const [k, , , d] of SOLVER_PARAMS) setPath(o, k, d); return o; };
/** Cost inputs (G5), editable; nothing is a quote. Money in one currency. */
export const newCost = () => ({ currency: 'USD', quantity: 100000, materialPrice: 3, scrapRate: 2, regrindReuse: 50, machineRate: 60, overhead: 15, moldCost: 40000, lifeShots: 500000,
  laborRate: 30, setupHours: 4, trimSeconds: 3, inspectSeconds: 2, packSeconds: 2, secondaryPerPart: 0, hotRunner: false });

/** Degradable plastics (degrade.js), panel units: %, degC, hours, minutes, g, cm3, mm, kg/mol. The defaults reach every grade's moisture limit: the dryer runs
 *  at the grade's own temperature and time (null; study.js buildJob fills them in, DRYER_FALLBACK for a grade without data) and the material goes from the dryer
 *  into the machine (hopperMin 0 = no wait in room air; 15 minutes at 50 % RH takes dried PLA back over its limit). */
export const DRYER_FALLBACK = { T: 80, hours: 4 };
export const newBio = () => ({ on: false, moisture0: 0.3, dryer: { on: true, T: null, hours: null }, hopperMin: 0, ambientRH: 50, barrel: { capacity: 100, hotRunner: 0 }, regrind: 0, oxo: false,
  service: { T: 23, RH: 50, wet: false, wall: null }, MnOver: null });

export function getPath(o, p) { let v = o; for (const k of String(p).split('.')) { if (v === null || v === undefined) return undefined; v = v[k]; } return v; }
export function setPath(o, p, val) { const ks = String(p).split('.'); let v = o; for (let i = 0; i < ks.length - 1; i++) { if (typeof v[ks[i]] !== 'object' || v[ks[i]] === null) v[ks[i]] = {}; v = v[ks[i]]; } v[ks[ks.length - 1]] = val; return o; }

export const newSetup = () => ({
  v: 1, step: 'part', mesh: { h: null }, material: { id: '', over: {} },
  gates: [], runner: { cavities: 1, layout: 'balanced', d: 6, shape: 'round' },
  cooling: { mode: 'auto', diameter: 8, pitch: 25, offset: 15, coolantT: 25, flow: 8, channels: [] },
  process: { kind: 'conventional', meltT: 230, moldT: 50, fillTime: 1.5, packProfile: [{ t: 0, p: 60 }, { t: 6, p: 40 }], coolTime: null, ejectT: 90, ambient: 23, extra: {} },
  mold: { auto: true, margin: 40, size: [0, 0, 0], material: 'steel-p20', hasInsert: false },
  sequence: BASE_SEQUENCE.slice(), seqParams: {}, solver: solverDefaults(), cost: newCost(), bio: newBio(),
  compare: { materials: [] }, window: { meltT: [210, 250, 5], fillTime: [0.8, 3, 5] },
  doe: { kind: 'full', levels: 3, factors: [{ path: 'process.meltT', lo: 210, hi: 250 }, { path: 'process.moldT', lo: 40, hi: 70 }], goals: [{ metric: 'cycle', goal: 'min', weight: 1 }, { metric: 'warp', goal: 'min', weight: 1 }], rounds: 1, seed: 1 },
  plot: { field: 'fill.frontTime', scheme: 'rainbow', bands: 10, lo: null, hi: null, scale: null, beside: true, frames: 12 },
  saved: null,   // the share bundle of the last run as text (share.js), kept in the drawing; at most MAX_SAVED characters
});

function bad(msg) { throw new Error(msg); }
const num = (v, lo, hi, what) => { const n = typeof v === 'number' ? v : NaN; if (!Number.isFinite(n) || n < lo || n > hi) bad(what + ': a number from ' + lo + ' to ' + hi); return n; };
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, n);
const idOf = (v, what) => { const s = text(v, 24); if (!/^[a-z][a-z0-9-]{0,23}$/.test(s)) bad(what + ': a short id'); return s; };
const vec3 = (v, what) => { if (!Array.isArray(v) || v.length !== 3) bad(what + ': three numbers'); return v.map((x) => num(x, -1e9, 1e9, what)); };
const opt = (v, lo, hi, what) => (v === null || v === undefined ? null : num(v, lo, hi, what));
const oneOf = (v, list, what) => { if (!list.includes(v)) bad(what + ': one of ' + list.join(', ')); return v; };
const arr = (v, max, what) => { if (v === undefined || v === null) return []; if (!Array.isArray(v) || v.length > max) bad(what + ': a list of at most ' + max); return v; };

/** Check untrusted settings; returns a clean copy or throws Error(plain message). Missing parts take the defaults. */
export function readSetup(raw) {
  if (!raw || typeof raw !== 'object') bad('settings: an object');
  const d = newSetup(), r = raw;
  const out = newSetup();
  out.step = ['part', 'material', 'gates', 'cooling', 'process', 'run'].includes(r.step) ? r.step : d.step;
  out.mesh = { h: opt(r.mesh && r.mesh.h, 1e-3, 1e5, 'mesh size') };
  out.material = { id: text(r.material && r.material.id, 60), over: {} };
  for (const [k, v] of Object.entries((r.material && r.material.over) || {})) { if (!/^[A-Za-z0-9_.]{1,40}$/.test(k)) bad('material: a field name'); if (typeof v === 'number' && Number.isFinite(v)) out.material.over[k] = v; }
  const seen = new Set();
  out.gates = arr(r.gates, 16, 'gates').map((g) => {
    const id = idOf(g.id, 'gate'); if (seen.has(id)) bad('two gates with the id ' + id); seen.add(id);
    if (!g.ref || typeof g.ref !== 'object') bad('gate: a position');
    return { id, ref: { name: text(g.ref.name, 80) || 'point', at: vec3(g.ref.at, 'gate position') }, kind: oneOf(g.kind || 'open', ['open', 'valve'], 'gate kind'),
      diameter: num(g.diameter ?? 2, 0.05, 100, 'gate diameter'), openTime: num(g.openTime ?? 0, 0, 1e4, 'valve open time'), closeTime: opt(g.closeTime, 0, 1e4, 'valve close time') };
  });
  const ru = r.runner || {};
  out.runner = { cavities: Math.round(num(ru.cavities ?? 1, 1, 128, 'cavities')), layout: oneOf(ru.layout || 'balanced', ['balanced', 'naturel', 'custom'], 'runner layout'), d: num(ru.d ?? 6, 0.5, 60, 'runner diameter'), shape: oneOf(ru.shape || 'round', ['round', 'trapezoid', 'half-round'], 'runner shape') };
  const co = r.cooling || {};
  out.cooling = { mode: oneOf(co.mode || 'auto', ['auto', 'custom', 'none'], 'cooling mode'), diameter: num(co.diameter ?? 8, 1, 50, 'channel diameter'), pitch: num(co.pitch ?? 25, 2, 500, 'channel pitch'),
    offset: num(co.offset ?? 15, 1, 200, 'channel offset'), coolantT: num(co.coolantT ?? 25, -20, 120, 'coolant temperature'), flow: num(co.flow ?? 8, 0.1, 500, 'coolant flow'),
    channels: arr(co.channels, 64, 'channels').map((c) => ({ id: idOf(c.id, 'channel'), d: num(c.d ?? 8, 1, 50, 'channel diameter'), path: arr(c.path, 200, 'channel path').map((p) => vec3(p, 'channel point')) })) };
  const pr = r.process || {}, pk = oneOf(pr.kind || 'conventional', PROCESS_KINDS, 'process');
  out.process = { kind: pk, meltT: num(pr.meltT ?? 230, 50, 500, 'melt temperature'), moldT: num(pr.moldT ?? 50, 0, 300, 'mold temperature'), fillTime: num(pr.fillTime ?? 1.5, 0.01, 600, 'fill time'),
    packProfile: arr(pr.packProfile, 12, 'pack profile').map((p) => ({ t: num(p.t, 0, 1e4, 'pack time'), p: num(p.p, 0, 400, 'pack pressure') })), coolTime: opt(pr.coolTime, 0.1, 1e4, 'cooling time'),
    ejectT: num(pr.ejectT ?? 90, 10, 400, 'ejection temperature'), ambient: num(pr.ambient ?? 23, -40, 80, 'ambient'), extra: {} };
  for (const [k, , def, lo, hi] of PROCESS_PARAMS[pk]) out.process.extra[k] = num((pr.extra && pr.extra[k]) ?? def, lo, hi, k);
  const mo = r.mold || {};
  out.mold = { auto: mo.auto !== false, margin: num(mo.margin ?? 40, 0, 500, 'mold margin'), size: Array.isArray(mo.size) ? vec3(mo.size, 'mold size').map((x) => Math.max(0, x)) : [0, 0, 0],
    material: oneOf(mo.material || 'steel-p20', Object.keys(MOLD_MATERIALS), 'mold material'), hasInsert: !!mo.hasInsert };
  const sq = arr(r.sequence, 24, 'sequence'); out.sequence = sq.length ? sq.map((s) => oneOf(s, SEQUENCES, 'sequence')) : BASE_SEQUENCE.slice();
  out.seqParams = {};
  for (const [s, list] of Object.entries(SEQUENCE_PARAMS)) {
    const src = (r.seqParams && r.seqParams[s]) || {}; out.seqParams[s] = {};
    for (const [k, unit, def, lo, hi] of list) {
      const v = src[k] ?? def;
      if (unit.startsWith('select:')) out.seqParams[s][k] = oneOf(v, unit.slice(7).split('|'), k); else out.seqParams[s][k] = num(v, lo, hi, k);
    }
  }
  out.solver = solverDefaults();
  for (const [k, , , def, lo, hi, kind] of SOLVER_PARAMS) {
    const v = getPath(r.solver || {}, k); if (v === undefined) continue;
    if (kind === 'bool') setPath(out.solver, k, !!v);
    else if (kind.startsWith('select:')) setPath(out.solver, k, oneOf(v, kind.slice(7).split('|'), k));
    else setPath(out.solver, k, kind === 'int' ? Math.round(num(v, lo, hi, k)) : num(v, lo, hi, k));
  }
  const c = r.cost || {}, dc = newCost(); out.cost = { ...dc };
  for (const k of Object.keys(dc)) { if (c[k] === undefined) continue; out.cost[k] = typeof dc[k] === 'boolean' ? !!c[k] : typeof dc[k] === 'string' ? text(c[k], 8) : num(c[k], 0, 1e12, 'cost ' + k); }
  out.compare = { materials: arr(r.compare && r.compare.materials, 24, 'compare').map((m) => text(m, 60)).filter(Boolean) };
  const w = r.window || {}, rng = (a, dflt, what) => { const v = Array.isArray(a) ? a : dflt; return [num(v[0], -1e6, 1e6, what), num(v[1], -1e6, 1e6, what), Math.round(num(v[2], 2, 9, what + ' steps'))]; };
  out.window = { meltT: rng(w.meltT, d.window.meltT, 'melt range'), fillTime: rng(w.fillTime, d.window.fillTime, 'fill time range') };
  const o = r.doe || {};
  out.doe = { kind: oneOf(o.kind || 'full', ['full', 'lhs'], 'DOE kind'), levels: Math.round(num(o.levels ?? 3, 2, 7, 'levels')), rounds: Math.round(num(o.rounds ?? 1, 1, 4, 'rounds')), seed: Math.round(num(o.seed ?? 1, 0, 2 ** 31, 'seed')),
    factors: arr(o.factors, 6, 'factors').map((f) => ({ path: oneOf(text(f.path, 40), FACTOR_PATHS, 'factor'), lo: num(f.lo, -1e6, 1e6, 'factor low'), hi: num(f.hi, -1e6, 1e6, 'factor high') })),
    goals: arr(o.goals, 8, 'goals').map((g) => ({ metric: oneOf(g.metric, METRICS, 'metric'), goal: oneOf(g.goal || 'min', ['min', 'max', 'target'], 'goal'), weight: num(g.weight ?? 1, 0, 1000, 'weight'), target: opt(g.target, -1e12, 1e12, 'target') })) };
  const p = r.plot || {};
  out.plot = { field: text(p.field || d.plot.field, 60), scheme: oneOf(p.scheme || 'rainbow', SCHEMES, 'color scale'), bands: Math.round(num(p.bands ?? 10, 2, 32, 'bands')), lo: opt(p.lo, -1e18, 1e18, 'range low'), hi: opt(p.hi, -1e18, 1e18, 'range high'),
    scale: opt(p.scale, 0, 1e6, 'scale'), beside: p.beside !== false, frames: Math.round(num(p.frames ?? 12, 2, 60, 'frames')) };
  out.saved = typeof r.saved === 'string' && r.saved.length <= MAX_SAVED && r.saved.startsWith('{') ? r.saved : null;
  const bi = r.bio || {}, db = newBio(), dr = bi.dryer || {}, ba = bi.barrel || {}, sv = bi.service || {}, flag = (v, dflt) => (v === undefined ? dflt : v === true || v === 1 || v === 'true');
  out.bio = { on: flag(bi.on, false), moisture0: num(bi.moisture0 ?? db.moisture0, 0, 20, 'moisture'), dryer: { on: flag(dr.on, true), T: opt(dr.T, 20, 200, 'dryer temperature'), hours: opt(dr.hours, 0, 200, 'drying time') },
    hopperMin: num(bi.hopperMin ?? db.hopperMin, 0, 10000, 'time in the hopper'), ambientRH: num(bi.ambientRH ?? db.ambientRH, 0, 100, 'room humidity'),
    barrel: { capacity: num(ba.capacity ?? db.barrel.capacity, 0.1, 1e6, 'barrel capacity'), hotRunner: num(ba.hotRunner ?? db.barrel.hotRunner, 0, 1e5, 'hot runner volume') },
    regrind: num(bi.regrind ?? db.regrind, 0, 95, 'regrind'), oxo: flag(bi.oxo, false),
    service: { T: num(sv.T ?? db.service.T, -40, 100, 'service temperature'), RH: num(sv.RH ?? db.service.RH, 0, 100, 'service humidity'), wet: flag(sv.wet, false), wall: opt(sv.wall, 0.01, 1000, 'wall') },
    MnOver: opt(bi.MnOver, 1, 2000, 'molar mass') };
  out.v = 1;
  return out;
}
export const MAX_SAVED = 6e6;
export const FACTOR_PATHS = ['process.meltT', 'process.moldT', 'process.fillTime', 'process.coolTime', 'process.ejectT', 'cooling.coolantT', 'cooling.flow', 'process.packProfile.0.p', 'runner.d', 'mold.margin'];
export const METRICS = ['fillTime', 'pressure', 'clamp', 'cycle', 'warp', 'shrinkage', 'cost', 'sink', 'coolTime'];
export const SCHEMES = ['rainbow', 'viridis', 'heat', 'gray', 'bluered'];
