/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program or a script, not shown to the person (AGENTS-SPEC §5). */
/**
 * sim-tools.js — FX.1217: assistant tools that set up and run a stress, heat or flow study on a part and return the results (DOM-free).
 * The window (agents.js) and the headless CLI call the same `exec`. They use the part's own Simulation study (part.studies.simulation, read
 * by sim.js readSimStudy: the same validation the Simulation workspace uses) and the same solvers and worker ops the Solve button runs
 * (simJob / thermalJob / flowJob, then the op sim.js / sim-thermal.js / ws-simulation.js pick); nothing here solves by itself.
 *
 *   SIM_TOOL_DEFS: study_describe (read), study_setup (edit: one undo step, no rebuild), study_run (read: solves, changes nothing)
 *   ctx = { prefix, part(), regen(), built(), change(label, fn), solve(op, job) → Promise<result>, env?() }
 *
 * study_run returns the numbers (highest stress, displacement, safety factor, temperatures, pressure drop, ...) and, with a picture asked
 * for, a PNG of the result (result-picture.js) in `images`; the window hands it on as an image. A study that cannot be solved yet is
 * answered with what is missing, never with an invented number.
 */
import * as TR from './topo-refs.js';
import { readSimStudy, newSimStudy, simJob, simCasesJob, takesLoadSets, mesherOf, MATERIALS } from './sim.js';
import { hasCases, caseList, findCase, showCase, addCase, renameCase, removeCase, studyForCase, worstOfAll, CASE_LIMITS } from './sim-cases.js';   // MW.1799: load cases
import { opFor } from './sim-thermal.js';
import { flowJob } from './flow-study.js';
import { FLUIDS } from './flow.js';
import { setStudy } from './part.js';
import { resultPicture, base64 } from './result-picture.js';
import { reportData, reportHtml } from './sim-report.js';   // MW.1763
import { t } from './i18n.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
const bad = (m) => { throw new Error(m); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const r4 = (v) => (Number.isFinite(v) ? +Number(v).toPrecision(5) : v === Infinity ? 'unlimited' : null);
const KINDS = ['static', 'modal', 'buckling', 'thermal', 'flow'];
const FACES = 'Faces by handle ("F3") or name ("f2.end") from faces_list, or a ref { name, at }.';
const faceList = { type: 'array', minItems: 1, maxItems: 64, items: { type: ['string', 'object'], maxLength: 400 }, description: FACES };

/** The face handles / names the assistant gave → the { name, at } refs a study keeps (a stable name, from the current build). */
function faceRefs(regen, list, what) {
  const tbl = TR.tables(regen || { faces: [], edges: [] });
  if (!tbl.faces.length) bad('The build has no named faces, so a study cannot be set on a face. Build the part first.');
  if (!Array.isArray(list) || !list.length) bad(what + ': give the faces. ' + FACES);
  return list.map((v) => {
    let rec = null;
    if (typeof v === 'string') {
      const h = /^F(\d{1,6})$/.exec(v);
      if (h) rec = tbl.faces.find((x) => x.index === +h[1]);
      else { const same = tbl.faces.filter((x) => x.name === v); if (same.length > 1) bad(what + ': several faces are named "' + v + '". Give a handle ("F3") from faces_list.'); rec = same[0]; }
    } else if (v && typeof v === 'object' && typeof v.name === 'string') {
      const same = tbl.faces.filter((x) => x.name === v.name);
      rec = Array.isArray(v.at) && v.at.length === 3 ? TR.find('face', tbl, { name: v.name, at: v.at }) : same.length === 1 ? same[0] : null;
    }
    if (!rec) bad(what + ': there is no such face in the current build. faces_list gives the handles and names.');
    const { name, at } = TR.refOf('face', rec);
    return { name, at };
  });
}

/** The study as the assistant reads it: what is set, what is still missing (the same problems the Simulation panel lists), and the size of the model. */
export function describeStudy(part, regen) {
  const raw = part.studies && part.studies.simulation;
  if (!raw) return { study: null, ready: false, problems: ['The part has no study yet. study_setup creates one.'] };
  const st = readSimStudy(raw), faceName = (f) => f.name;
  let problems = [], estimate = null, h = null;
  if (st.kind === 'flow') { const f = flowJob(st, regen, { check: true }); problems = f.problems; estimate = f.estimate ? f.estimate.cells : null; h = f.h; }
  else {
    const env = (part.studies && part.studies.environment) || null, s = simJob(st, regen, { check: true, env });
    problems = hasCases(st) && st.kind === 'static' ? simCasesJob(st, regen, { check: true, env }).problems : s.problems; estimate = s.estimate; h = s.h;
  }
  const mat = typeof st.material === 'string' ? st.material : st.material && st.material.name;
  return {
    study: {
      kind: st.kind, material: mat, element_size_mm: st.h, element_size_used_mm: r4(h),
      supports: st.constraints.map((c) => ({ id: c.id, type: c.type, faces: c.faces.map(faceName) })),
      ...(hasCases(st) ? { load_cases: caseList(st).map((c) => ({ name: c.name, shown: c.id === st.caseShown, loads: c.loads.map((l) => ({ type: l.type, ...(l.faces ? { faces: l.faces.map(faceName) } : {}), ...(l.type === 'force' ? { total_n: l.total, direction: l.dir } : l.type === 'pressure' ? { pressure_mpa: l.p } : { direction: l.dir }) })) })) } : {}),
      loads: st.loads.map((l) => ({ id: l.id, type: l.type, ...(l.faces ? { faces: l.faces.map(faceName) } : {}), ...(l.type === 'force' ? { total_n: l.total, direction: l.dir } : l.type === 'pressure' ? { pressure_mpa: l.p } : { direction: l.dir }) })),
      heat: (st.heat || []).map((x) => ({ id: x.id, type: x.type, faces: x.faces.map(faceName), ...Object.fromEntries(['T', 'q', 'P', 'h', 'Tamb', 'eps'].filter((k) => x[k] !== undefined).map((k) => [k, x[k]])) })),
      ...(st.thermal ? { heat_generation_w_m3: st.thermal.gen, transient: st.thermal.transient } : {}),
      ...(st.kind === 'flow' && st.flow ? { flow: { type: st.flow.type, fluid: typeof st.flow.fluid === 'string' ? st.flow.fluid : st.flow.fluid.name, openings: st.flow.openings.map((o) => ({ id: o.id, role: o.role, faces: o.faces.map(faceName), ...(o.role === 'inlet' ? { [o.spec === 'velocity' ? 'velocity_m_s' : 'flow_m3_s']: o.value } : { pressure_pa: o.p }) })), ...(st.flow.type === 'external' ? { speed_m_s: st.flow.ext.speed, direction: st.flow.ext.dir } : {}) } } : {}),
    },
    ready: problems.length === 0, problems, ...(estimate ? { estimated_elements: estimate } : {}),
  };
}

/** The raw study object from the tool's arguments (merged onto the old one unless replace); readSimStudy then checks every number. */
function buildRaw(part, regen, a) {
  const old = part.studies && part.studies.simulation ? clone(readSimStudy(part.studies.simulation)) : null;
  const keep = !!old && a.replace !== true;
  const st = keep ? old : { ...newSimStudy() };
  if (a.kind) st.kind = a.kind;
  if (a.kind === 'flow' && !st.flow) st.flow = { v: 1, type: 'internal', fluid: 'water', h: null, wall: 'interpolated', model: 'laminar', maxSteps: 40000, tol: 1e-6, seq: 0, openings: [], ext: { speed: 1, dir: [1, 0, 0], up: null, down: null, side: null, refArea: null, lift: null } };
  if (a.material !== undefined) st.material = a.material;
  if (a.element_size_mm !== undefined) st.h = a.element_size_mm;
  if (a.modes !== undefined) st.modes = a.modes;
  if (a.supports) { st.constraints = [...a.supports.map((c) => ({ id: 'c' + (++st.seq), type: c.type, faces: faceRefs(regen, c.faces, 'supports') }))]; }
  if (a.remove_case !== undefined) {   // MW.1799
    const c = findCase(st, a.remove_case);
    if (!c) bad('remove_case: the study has no load case "' + a.remove_case + '".');
    if (!removeCase(st, c.id)) bad('remove_case: the only load case cannot be removed.');
  }
  if (a.case !== undefined) {   // the case the loads below belong to; a new name adds a case
    const c = findCase(st, a.case);
    if (c) showCase(st, c.id);
    else if (!hasCases(st) && !st.loads.length) renameCase(st, '', a.case);
    else if (addCase(st, { name: a.case }) === null) bad('case: a study holds at most ' + CASE_LIMITS.cases + ' load cases.');
  }
  if (a.loads) st.loads = a.loads.map((l) => ({ id: 'l' + (++st.seq), type: l.type, ...(l.type === 'gravity' ? {} : { faces: faceRefs(regen, l.faces, 'loads') }),
    ...(l.type === 'force' ? { total: l.total_n, dir: l.direction === undefined || l.direction === 'normal' ? 'normal' : l.direction } : l.type === 'pressure' ? { p: l.pressure_mpa } : { dir: l.direction || [0, -1, 0] }) }));
  if (a.heat) st.heat = a.heat.map((x) => ({ id: 'h' + (++st.seq), type: x.type, faces: faceRefs(regen, x.faces, 'heat'), ...(x.type === 'temperature' ? { T: x.value } : x.type === 'flux' ? { q: x.value } : x.type === 'power' ? { P: x.value } : x.type === 'convection' ? { h: x.value, Tamb: x.ambient_c ?? null } : { eps: x.value, Tamb: x.ambient_c ?? null }) }));
  if (a.heat_generation_w_m3 !== undefined || a.transient) st.thermal = { ...(st.thermal || { gen: 0, transient: false, T0: 20, t: 60, steps: 30, scheme: 'euler' }), ...(a.heat_generation_w_m3 !== undefined ? { gen: a.heat_generation_w_m3 } : {}), ...(a.transient ? { transient: true, ...(a.transient.start_c !== undefined ? { T0: a.transient.start_c } : {}), ...(a.transient.seconds !== undefined ? { t: a.transient.seconds } : {}) } : {}) };
  if (a.kind === 'thermal' && !st.thermal) st.thermal = { gen: 0, transient: false, T0: 20, t: 60, steps: 30, scheme: 'euler' };
  if (a.flow) {
    const f = st.flow, F = a.flow;
    if (F.type) f.type = F.type;
    if (F.fluid) f.fluid = F.fluid;
    if (F.cell_size_mm !== undefined) f.h = F.cell_size_mm;
    if (F.inlets || F.outlets) f.openings = [
      ...(F.inlets || []).map((o) => ({ id: 'o' + (++f.seq), role: 'inlet', faces: faceRefs(regen, o.faces, 'inlets'), ...(o.flow_m3_s !== undefined ? { spec: 'flow', value: o.flow_m3_s } : { spec: 'velocity', value: o.velocity_m_s }) })),
      ...(F.outlets || []).map((o) => ({ id: 'o' + (++f.seq), role: 'outlet', faces: faceRefs(regen, o.faces, 'outlets'), p: o.pressure_pa ?? 0 })),
    ];
    if (F.speed_m_s !== undefined) f.ext = { ...f.ext, speed: F.speed_m_s };
    if (F.direction) f.ext = { ...f.ext, dir: F.direction };
  }
  return st;
}

/** Numbers out of a solver result, per kind: what a person reads off the Simulation panel. */
export function summarizeResult(r) {
  const s = r.summary || {};
  const base = { kind: r.kind, elements: s.elements, solve_seconds: r.ms ? +(r.ms / 1000).toFixed(2) : undefined };
  if (r.kind === 'static') return { ...base, max_von_mises_mpa: r4(r.maxVm.value), max_von_mises_at_mm: r.maxVm.at ? r.maxVm.at.map(r4) : null, max_displacement_mm: r4(r.maxDisp.value), min_safety_factor: r4(r.minSafety), yield_mpa: r.material && r.material.yield, material: r.material && r.material.name,
    reaction_n: r.reaction ? r.reaction.map(r4) : null, load_total_n: r.loadTotal, safe: r.minSafety >= 1 };
  if (r.kind === 'modal') return { ...base, frequencies_hz: r.freqs.map(r4) };
  if (r.kind === 'buckling') return { ...base, load_factors: r.factors.map(r4), buckles_as_loaded: r.factors[0] < 1, converged: r.converged !== false };
  if (r.kind === 'thermal') return { ...base, min_temperature_c: r4(r.minT.value), max_temperature_c: r4(r.maxT.value), max_temperature_at_mm: r.maxT.at ? r.maxT.at.map(r4) : null, max_flux_w_m2: r.maxFlux && r4(r.maxFlux.value !== undefined ? r.maxFlux.value : r.maxFlux),
    heat_in_w: r.balance && r4(r.balance.inflow), heat_out_w: r.balance && r4(r.balance.outflow), heat_imbalance_w: r.balance && r4(r.balance.imbalance), transient: !!r.transient, material: r.material && r.material.name };
  if (r.kind === 'flow') return { kind: 'flow', type: r.type, converged: !!r.converged, steps: r.steps, solve_seconds: r.ms ? +(r.ms / 1000).toFixed(2) : undefined, max_speed_m_s: r4(r.vmax), min_pressure_pa: r4(r.pmin), max_pressure_pa: r4(r.pmax),
    ...(r.type === 'internal' ? { pressure_drop_pa: r4(r.dp), reynolds: r4(r.Re) } : { drag_n: r.ext && r4(r.ext.drag), drag_coefficient: r.ext && r4(r.ext.cd) }), fluid: r.fluid && r.fluid.name, model: r.model };
  return base;
}

/** A picture of the result on the part (a PNG, base64), or null when the result has nothing to paint. */
export function pictureOf(r, view, size = {}) {
  const pm = r.plotMesh;
  if (!pm || !pm.positions) return null;
  let values = null, lo = 0, hi = 1, rev = false, what = '';
  if (r.kind === 'static' && r.vertex) { values = r.vertex.vm; lo = 0; hi = r.maxVm.value || 1; what = 'von Mises stress, MPa'; }
  else if (r.kind === 'thermal' && r.vertex) { values = r.vertex.T; lo = r.minT.value; hi = r.maxT.value; what = 'temperature, °C'; }
  else if (r.kind === 'flow' && r.surfP) { values = r.surfP; lo = r.pmin; hi = r.pmax; what = 'static pressure on the surface, Pa'; }
  else if ((r.kind === 'modal' || r.kind === 'buckling') && r.shapes && r.shapes[0]) { const u = r.shapes[0], nv = u.length / 3; values = new Float32Array(nv); for (let v = 0; v < nv; v++) values[v] = Math.hypot(u[3 * v], u[3 * v + 1], u[3 * v + 2]); lo = 0; hi = 1; what = r.kind === 'buckling' ? 'first buckling shape, relative movement' : 'first mode shape, relative movement'; }
  if (!values) return null;
  if (!(hi > lo)) hi = lo + 1;
  // internal flow: only the wetted triangles, so the passage is seen instead of the grey wall around it
  const indices = r.kind === 'flow' && r.type === 'internal' ? Uint32Array.from(pm.indices).filter((v, i) => { const t = i - (i % 3); return [0, 1, 2].every((k) => Number.isFinite(values[pm.indices[t + k]])); }) : pm.indices;
  const pic = resultPicture({ positions: pm.positions, indices, values, lo, hi, rev, view, ...size });
  return { mimeType: 'image/png', data: base64(pic.png), width: pic.width, height: pic.height, shows: what, bar: 'blue = ' + r4(lo) + ', red = ' + r4(hi) };
}

/** MW.1763: the report page for study_run report:true: the same page as Save report, with one plot drawn without a view. */
function reportOf(part, st, env, r, a, extra = {}) {
  const pic = r.kind === 'flow' || r.plotMesh ? pictureOf(r, a.view, { width: 320, height: 240 }) : null;
  const data = reportData({ ...extra, study: st, env, result: r, partName: part.name || 'Part', date: new Date().toLocaleDateString('sv-SE'), warnings: r.kind === 'flow' && !r.converged ? [t('study.report.warn_flow')] : [] });   // i18n-ignore: an ISO-style date
  return reportHtml(data, { pictures: pic ? [{ caption: `${pic.shows}: ${pic.bar}`, src: 'data:image/png;base64,' + pic.data }] : [] });
}

/** MW.1799: every load case of a static study, each on its own, and the worst of all. */
async function runCases(ctx, a, part, st, regen, env, d) {
  const batch = simCasesJob(st, regen, { env });
  if (!batch.job || batch.problems.length) return { ran: false, ready: false, problems: batch.problems, study: d.study };
  const op = mesherOf(st) === 'hex' ? 'hexSolve' : mesherOf(st) === 'tet' && opFor(st) !== 'thermoHistorySolve' ? 'tetSolve' : opFor(st);
  let results;
  try {
    if (takesLoadSets(op, batch.job)) results = (await ctx.solve(op, batch.job)).caseResults;
    else { delete batch.job.loadSets; results = []; for (const id of batch.ids) results.push(await ctx.solve(op, simJob(st, regen, { env, caseId: id }).job)); }
  } catch (e) { return { ran: false, ready: true, error: e && e.message ? e.message : String(e), study: d.study }; }
  const worst = worstOfAll(results.map((result, i) => ({ id: batch.ids[i], name: batch.names[i], result })));
  const out = { ran: true, study: { kind: st.kind }, cases: results.map((r, i) => ({ name: batch.names[i], results: summarizeResult(r) })),
    ...(worst ? { worst: { max_von_mises_mpa: r4(worst.maxVm.value), from_case_stress: worst.maxVm.case, max_displacement_mm: r4(worst.maxDisp.value), from_case_displacement: worst.maxDisp.case, min_safety_factor: r4(worst.minSafety), from_case_safety: worst.safetyCase } } : {}) };
  if (a.picture !== false) { const pic = pictureOf(worst || results[0], a.view); if (pic) out.images = [pic]; }
  if (a.report) out.report_html = reportOf(part, studyForCase(st, batch.ids[0]), env, results[0], a, { cases: results.map((r, i) => ({ name: batch.names[i], study: studyForCase(st, batch.ids[i]), result: r })), worst });
  return out;
}

const MAT_IDS = MATERIALS.map((m) => m.id);
const SETUP_PROPS = {
  kind: { type: 'string', enum: KINDS, description: 'static: stress and displacement under loads; modal: natural frequencies; buckling: load factor to buckle; thermal: steady or transient heat conduction; flow: fluid flow through (internal) or around (external) the part.' },
  material: { type: ['string', 'object'], description: 'A material id (' + MAT_IDS.join(', ') + ') or a custom { name, E (MPa), nu, density (kg/m3), yield (MPa), k (W/mK), cp (J/kgK), alpha (1/K) }. Heat studies need k (and cp for transient).' },
  element_size_mm: { type: 'number', minimum: 0.01, maximum: 1000, description: 'Element size in mm; leave out for the automatic size.' },
  modes: { type: 'integer', minimum: 1, maximum: 10, description: 'modal and buckling: how many modes.' },
  supports: { type: 'array', maxItems: 16, items: obj({ type: { type: 'string', enum: ['fixed', 'frictionless'] }, faces: faceList }, ['type', 'faces']), description: 'Where the part is held. Replaces the supports already in the study.' },
  loads: { type: 'array', maxItems: 16, items: obj({ type: { type: 'string', enum: ['force', 'pressure', 'gravity'] }, faces: faceList, total_n: { type: 'number', minimum: -1e9, maximum: 1e9, description: 'force: total newtons over the faces.' }, direction: { type: ['array', 'string'], items: { type: 'number' }, maxItems: 3, description: 'force: [x, y, z] or "normal" (into the face); gravity: [x, y, z].' }, pressure_mpa: { type: 'number', minimum: -1e5, maximum: 1e5, description: 'pressure: MPa, positive pushes on the face.' } }, ['type']), description: 'Forces, pressures and gravity. Replaces the loads already in the study.' },
  heat: { type: 'array', maxItems: 16, items: obj({ type: { type: 'string', enum: ['temperature', 'flux', 'power', 'convection', 'radiation'] }, faces: faceList, value: { type: 'number', description: 'temperature: °C; flux: W/m2 into the part; power: W into the part; convection: h in W/(m2 K); radiation: emissivity 0 to 1.' }, ambient_c: { type: 'number', description: 'convection and radiation: the surroundings, °C (default: the environment\'s).' } }, ['type', 'faces', 'value']), description: 'Thermal conditions on faces (thermal studies). Replaces the ones in the study.' },
  heat_generation_w_m3: { type: 'number', minimum: -1e12, maximum: 1e12, description: 'thermal: heat made inside the part, W per m3.' },
  transient: obj({ seconds: { type: 'number', exclusiveMinimum: 0, maximum: 1e9 }, start_c: { type: 'number', minimum: -273.15, maximum: 1e4 } }),
  flow: obj({ type: { type: 'string', enum: ['internal', 'external'], description: 'internal: fluid inside the part between inlets and outlets; external: the part in a stream.' }, fluid: { type: 'string', enum: FLUIDS.map((f) => f.id) },
    cell_size_mm: { type: 'number', minimum: 0.005, maximum: 1000 }, inlets: { type: 'array', maxItems: 8, items: obj({ faces: faceList, velocity_m_s: { type: 'number', exclusiveMinimum: 0, maximum: 1000 }, flow_m3_s: { type: 'number', exclusiveMinimum: 0, maximum: 100 } }, ['faces']) },
    outlets: { type: 'array', maxItems: 8, items: obj({ faces: faceList, pressure_pa: { type: 'number', description: 'Static pressure at the outlet, Pa (default 0).' } }, ['faces']) },
    speed_m_s: { type: 'number', exclusiveMinimum: 0, maximum: 1000, description: 'external: the stream\'s speed.' }, direction: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'external: the stream\'s direction.' } }),
  case: { type: 'string', minLength: 1, maxLength: 60, description: 'A load case (name or id): loads given with it replace that case\'s loads; a new name adds a case (the loads already set become case 1). Each case is solved on its own; loads of different cases are never added. Without it, loads go to the case shown.' },
  remove_case: { type: 'string', minLength: 1, maxLength: 60, description: 'Delete a load case (name or id); not the only one.' },
  replace: { type: 'boolean', description: 'true: start a new study (defaults for everything not given). Default: change the study the part has.' },
};

export const SIM_TOOL_DEFS = [
  { name: 'study_describe', group: 'read', untrusted: false, title: 'Describe the part\'s study',
    description: 'The part\'s Simulation study as set now (kind, material, supports, loads, heat conditions, flow openings, element size) and whether it can be solved: ready, the problems that block it (a support or load missing, a face gone), and the estimated number of elements. Changes nothing. study_setup changes it; study_run solves it.',
    inputSchema: obj({}),
    exec: async (ctx) => { await ctx.built(); return describeStudy(ctx.part(), ctx.regen()); } },
  { name: 'study_setup', group: 'edit', untrusted: false, rollbackPreview: true, title: 'Set up a stress, heat or flow study',
    description: 'Set up (or change) the part\'s Simulation study: the kind (static stress, modal, buckling, thermal, flow), the material, where the part is held, the loads or heat conditions or flow inlets and outlets, each on faces named by faces_list. Every number is checked the way the Simulation workspace checks it and a refusal changes nothing. One undo step. Returns the study as set and what is still missing before study_run can solve it. Units: mm, N, MPa, °C, W, Pa, m/s.',
    inputSchema: obj(SETUP_PROPS),
    exec: async (ctx, a) => {
      await ctx.built();
      const regen = ctx.regen(), part = ctx.part();
      const next = readSimStudy(buildRaw(part, regen, a));   // throws on a bad number, an unknown face or material: nothing was changed yet
      if (!a || !Object.keys(a).length) bad('Say what to set: kind, material, supports, loads, heat or flow.');
      ctx.change(ctx.prefix + 'set up study', () => setStudy(ctx.part(), 'simulation', next));
      return { ...describeStudy(ctx.part(), ctx.regen()), undo: ctx.prefix + 'set up study' };
    } },
  { name: 'study_run', group: 'read', untrusted: false, title: 'Run the part\'s study and report',
    description: 'Solve the part\'s Simulation study (the same solvers as the Solve button) and return the results: static: highest von Mises stress and where, largest displacement, lowest safety factor against yield, reactions; modal: frequencies; buckling: load factors; thermal: lowest and highest temperature, heat balance; flow: pressure drop (internal) or drag (external), highest speed. picture true adds a PNG of the result on the part (stress, temperature, surface pressure, first mode or first buckling shape). report true also returns the study report as one self-contained web page (HTML text) to save to a file; it is not made for nonlinear or contact studies. Nothing is stored in the part; if the study is not ready it says what is missing and runs nothing. A large study can take a minute or more.',
    inputSchema: obj({ case: { type: 'string', maxLength: 60, description: 'A study with load cases: the case to solve (name or id), or "all" (default for a static study): one result per case and the worst of all.' }, picture: { type: 'boolean', default: true, description: 'Include a picture of the result (default true).' }, report: { type: 'boolean', default: false, description: 'Also return the report page as HTML text.' }, view: { type: 'string', enum: ['iso', 'front', 'top', 'right'], default: 'iso' } }),
    exec: async (ctx, a = {}) => {
      await ctx.built();
      const part = ctx.part(), regen = ctx.regen(), d = describeStudy(part, regen);
      if (!d.study) return { ran: false, ready: false, problems: d.problems };
      if (!d.ready) return { ran: false, ready: false, problems: d.problems, study: d.study };
      let st = readSimStudy(part.studies.simulation);
      const env = (part.studies && part.studies.environment) || null;
      if (a.case !== undefined && a.case !== 'all') {
        const c = findCase(st, a.case);
        if (!c) return { ran: false, ready: true, error: 'The study has no load case "' + a.case + '".', study: d.study };
        st = studyForCase(st, c.id);
      } else if (hasCases(st) && st.kind === 'static') return runCases(ctx, a, part, st, regen, env, d);
      let op, job;
      if (st.kind === 'flow') { op = 'flowSolve'; job = flowJob(st, regen).job; }
      else { op = mesherOf(st) === 'hex' ? 'hexSolve' : mesherOf(st) === 'tet' && opFor(st) !== 'thermoHistorySolve' ? 'tetSolve' : opFor(st); job = simJob(st, regen, { env }).job; }   // the Solve button's own choice (ws-simulation.js opOf)
      if (!job) return { ran: false, ready: false, problems: ['The study could not be turned into a job.'] };
      let r;
      try { r = await ctx.solve(op, job); } catch (e) { return { ran: false, ready: true, error: e && e.message ? e.message : String(e), study: d.study }; }
      const out = { ran: true, study: { kind: st.kind }, results: summarizeResult(r) };
      if (r.kind === 'flow' && !r.converged) out.warning = 'The flow solve did not converge in the step limit: treat the numbers as unfinished.';
      if (a.picture !== false) { const pic = pictureOf(r, a.view); if (pic) out.images = [pic]; }
      if (a.report) {   // MW.1763: this tool solves a nonlinear or contact study as a linear one, so it writes no report for them
        if (st.kind === 'nonlinear' || st.kind === 'contact') out.report_refused = 'No report for a nonlinear or contact study from this tool, because it does not run the nonlinear solver. Use Solve and Save report in the Simulation workspace.';
        else out.report_html = reportOf(part, st, env, r, a);
      }
      return out;
    } },
];
