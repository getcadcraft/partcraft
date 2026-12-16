/* SPDX-License-Identifier: Apache-2.0 */
/**
 * nlstudy-ui.js — the Simulation panel's part of the nonlinear and contact kinds (0.8 SU.891, part_PART_3's mount of part-sim-08's
 * solvers). ws-simulation.js calls these hooks the way it calls sim-thermal-ui.js; the study data is nlstudy.js', the solve is
 * nl-worker.js' (op nlSolve), the CalculiX deck and its results are nl-worker.js' ccxDeck / ccxRead.
 *   install(ctx, { show })          once: the contact-pair item kind (side A picks through the shared picker, side B here)
 *   KINDS                           [[kind, label]] for the study type list
 *   ensure(s)                       a study turned into one of these kinds gets its blocks (nlstudy.js ensureNl)
 *   studyFields(host, K, st, set, g) · addOptions(st) · kindOfType(type) · itemKinds(st)
 *   onPick(host, ctx, hit) → true when the click went to side B of a pair, or to a bolt
 *   op(st) → 'nlSolve' | null · statusText(r) · plotOptions(r) · field(r, plot, range) · rows(r, add) · boltTable(el, r) · problems(r)
 *   ccxBlock(host, K, el, st) · exportDeck(host) · importResults(host)  — File › Export / Import, and the panel's two buttons
 * Top level is DOM-free (Node imports ws-simulation.js); the page is touched only in the hooks, through `host`.
 */
import { NL_KINDS, isNl, ensureNl, nlProblems, PRELOAD_DEFAULT } from './nlstudy.js';
import { simJob, findFaceIndex, materialOf } from './sim.js';
import { faceRef } from './brep.js';
import * as U from './sim-ui.js';
import { t } from './i18n.js';

const NL_WORKER = ['nl-worker.js'];
let CTX = null, SHOW = null, pickB = null;   // pickB: the id of the item whose second face group is being picked (a pair's side B, a bolt's nut side)

export const KINDS = NL_KINDS.map((k) => Object.defineProperty([k, ''], 1, { get: () => t('study.nl.kind.' + k), enumerable: true }));   // labels read when shown
/** MW.420: the With friction choice. 0.15: on, after the hand cases settled (test-nl-mount.mjs: sticks at 200 and 285 N sideways under 1000 N with coefficient 0.3, slides at 315 N and more; Fx = mu N = 300 N). */
const FRICTION_UI = true;
export const isNlKind = isNl;
export const ensure = (s) => ensureNl(s);
export const op = (st) => (st && isNl(st.kind) ? 'nlSolve' : null);
export const worker = () => NL_WORKER;

export function install(ctx, { show }) {
  CTX = ctx; SHOW = show;
  U.ITEM.contacts = {
    prefix: 'p', label: () => t('study.nl.pair'), icon: (it) => (it.type === 'bonded' ? 'link' : 'arrows-angle-contract'),
    make: (id) => ({ id, type: 'frictionless', faces: [], master: [], factor: 20 }),
    editor: pairEditor,
    shown: (st) => st.kind === 'contact',
  };
  // MW.420: a bolt preload: faces under the head (the shared picker), faces under the nut (here), the preload in N
  U.ITEM.bolts = {
    prefix: 'b', label: () => t('study.nl.bolt.label'), icon: () => 'nut',
    make: (id) => ({ id, faces: [], nut: [], total: PRELOAD_DEFAULT, d: null }),
    editor: boltEditor,
    shown: (st) => isNl(st.kind),
  };
}

export const addOptions = (st) => (st && isNl(st.kind) ? [...(st.kind === 'contact' ? [['contact', t('study.nl.add_pair')]] : []), ['bolt', t('study.nl.bolt.add')]] : []);
export const kindOfType = (type) => (type === 'contact' ? 'contacts' : type === 'bolt' ? 'bolts' : null);
export const itemKinds = (st) => (st && st.kind === 'contact' ? ['contacts', 'bolts'] : st && st.kind === 'nonlinear' ? ['bolts'] : []);

/** The study's own fields: load steps and the slope after yield. */
export function studyFields(host, K, st, set, g) {
  if (CTX && !CTX.picking) pickB = null;
  if (!isNl(st.kind)) return;
  const nl = st.nonlinear || { steps: 10, Et: null };
  const mat = materialOf(st.material);
  g.append(...K.field(t('study.nl.steps'), K.num(nl.steps, (v) => { if (!Number.isInteger(v)) { host.status(t('study.nl.whole_steps')); return; } set(t('study.nl.steps'), (s) => { ensureNl(s).nonlinear.steps = v; }); }, { min: 1, max: 100, data: { nlSteps: '1' } })),
    ...K.field(t('study.nl.et'), K.num(nl.Et, (v) => set(t('study.nl.et'), (s) => { ensureNl(s).nonlinear.Et = v; }), { min: 0, max: 1e7, nullable: true, data: { nlEt: '1' } })),
    host.el('p', { className: 'pc-note span' }, t(st.kind === 'contact' ? 'study.nl.note_contact' : 'study.nl.note', { Et: U.sig(nl.Et ?? mat.E / 100), y: mat.yield })));
}

function pairEditor(g, it, set, K, host) {
  const { el } = host;
  g.append(...K.field(t('study.ui.type'), K.sel([['frictionless', t('study.nl.frictionless')], ['bonded', t('study.nl.bonded')], ...(FRICTION_UI || it.type === 'friction' ? [['friction', t('study.nl.friction')]] : [])], it.type, (v) => set(t('study.nl.pair_type'), (c) => { c.type = v; if (v === 'friction' && !(c.mu >= 0)) c.mu = 0.2; }), { nlPairType: '1' })),
    ...(it.type === 'friction' ? K.field(t('study.nl.mu'), K.num(it.mu ?? 0.2, (v) => set(t('study.nl.mu'), (c) => { c.mu = v; }), { min: 0, max: 2, data: { nlMu: '1' } })) : []),
    ...K.field(t('study.nl.factor'), K.num(it.factor, (v) => set(t('study.nl.factor'), (c) => { c.factor = v; }), { min: 1, max: 1e4, data: { nlFactor: '1' } })),
    el('span', { className: 'k' }, t('study.nl.side_a')), el('span', { className: 'v' }, t('study.sim.desc.faces', { n: it.faces.length })),
    el('span', { className: 'k' }, t('study.nl.side_b')), el('span', { className: 'v', dataset: { nlSideB: String(it.master.length) } }, t('study.sim.desc.faces', { n: it.master.length })),
    secondPick(host, K, it, t('study.nl.pick_b'), t('study.nl.picking_b'), { nlPickB: '1' }),
    el('p', { className: 'pc-note span' }, t('study.nl.pair_note')));
}

/** The button that picks an item's second face group (side B of a pair, the nut side of a bolt). */
function secondPick(host, K, it, label, saying, data) {
  const active = pickB === it.id && !!CTX?.picking;
  return host.el('div', { className: 'pc-actions span' }, K.btn(active ? t('study.ui.done_picking') : label, () => {
    pickB = active ? null : it.id; CTX.picking = !active;
    host.status(active ? t('study.ui.picking_done') : saying, !active);
    host.renderPanel();
  }, 'pc-btn btn-line btn-xs-cc' + (active ? ' is-primary' : ''), { dataset: data, 'aria-pressed': String(active) }));
}

function boltEditor(g, it, set, K, host) {
  const { el } = host;
  g.append(...K.field(t('study.nl.bolt.preload'), K.num(it.total, (v) => set(t('study.nl.bolt.preload'), (b) => { b.total = v; }), { min: 0.001, max: 1e9, data: { nlPreload: '1' } })),
    ...K.field(t('study.nl.bolt.d'), K.num(it.d, (v) => set(t('study.nl.bolt.d'), (b) => { b.d = v; }), { min: 0.1, max: 1000, nullable: true, data: { nlBoltD: '1' } })),
    el('span', { className: 'k' }, t('study.nl.bolt.under_nut')), el('span', { className: 'v', dataset: { nlNut: String(it.nut.length) } }, t('study.sim.desc.faces', { n: it.nut.length })),
    secondPick(host, K, it, t('study.nl.bolt.pick_nut'), t('study.nl.bolt.picking_nut'), { nlPickNut: '1' }),
    el('p', { className: 'pc-note span' }, t('study.nl.bolt.note')));
}

/**
 * A click while picking: the second face group of the selected pair or bolt, or a bolt's head face (its clicked point says which
 * hole is the bolt's). → true when handled.
 */
export function onPick(host, ctx, hit) {
  const st = U.study(host, ctx), x = U.itemOf(st, ctx.sel), rg = host.regen;
  if (!x || !rg || !rg.faces) { pickB = null; return false; }
  const second = pickB === x.it.id && (x.kind === 'contacts' || x.kind === 'bolts');
  if (!second && x.kind !== 'bolts') { pickB = null; return false; }
  if (!hit || hit.kind !== 'face' || hit.face === undefined || hit.face < 0) { host.status(t('study.ui.click_face')); return true; }
  const ref = faceRef(rg.faces[hit.face]);
  const list = !second ? 'faces' : x.kind === 'contacts' ? 'master' : 'nut';
  const label = list === 'master' ? t('study.nl.pick_b_undo', { item: U.itemName('contacts', x.it) }) : t('study.ui.pick_for', { item: U.itemName(x.kind, x.it) });
  U.edit(host, ctx, label, (s) => {
    const it = U.itemOf(s, x.it.id).it;
    const k = it[list].findIndex((f) => findFaceIndex(rg.faces, f) === hit.face);
    if (k >= 0) it[list].splice(k, 1);
    else { if (it[list].length >= 64) { host.status(t('study.ui.max_faces')); return false; } it[list].push(ref); }
    if (list === 'faces') { if (k < 0 && hit.point) it.near = hit.point.map((v) => +v.toFixed(4)); else if (!it.faces.length) delete it.near; }
  });
  return true;
}

export const statusText = (r) => {
  const n = r.nonlinear;
  if (!n.converged && n.tightening) return t('study.nl.status_tighten', { done: Math.round(100 * n.lambda) });
  if (!n.converged && n.contact && (n.contact.friction || []).some((q) => q.slide > 0)) return t('study.nl.status_slide', { done: Math.round(100 * n.lambda), at: Math.round(100 * (n.failedAt ?? 0)) });
  if (!n.converged) return t('study.nl.status_failed', { done: Math.round(100 * n.lambda), at: Math.round(100 * (n.failedAt ?? 0)) });
  return t(n.contact ? 'study.nl.status_contact' : 'study.nl.status', { vm: U.sig(r.maxVm.value), d: U.sig(r.maxDisp.value), ep: U.sig(n.maxPlastic), f: n.contact ? U.sig(n.contact.normalForce) : '', s: (r.ms / 1000).toFixed(1) });
};
export const plotOptions = (r) => [...(r.vertex && r.vertex.plastic ? [['plastic', t('study.nl.plot.plastic')]] : []), ...(r.vertex && r.vertex.state && r.nonlinear && r.nonlinear.contact && (r.nonlinear.contact.friction || []).length ? [['state', t('study.nl.plot.state')]] : [])];   // 0.15 MW.420: 0 no pair, 1 open, 2 touching or sticking, 3 sliding
export function field(r, plot, range) {
  if (plot === 'plastic' && r.vertex && r.vertex.plastic) return range(r.vertex.plastic, 'mm/mm', t('study.nl.plot.plastic'), r.vertex.u);
  if (plot === 'state' && r.vertex && r.vertex.state) return range(Array.from(r.vertex.state), '', t('study.nl.plot.state'), r.vertex.u);
  if (r.calculix && !r.calculix.stress && plot !== 'disp') { let hi = 0; for (const x of r.vertex.disp) hi = Math.max(hi, x); return { values: r.vertex.disp, lo: 0, hi: hi || 1, unit: 'mm', title: t('study.ws.plot.disp'), u: r.vertex.u }; }
  return null;
}
/** Extra rows in the results table. */
export function rows(r, add) {
  if (r.calculix) { add(t('study.nl.row.ccx'), t('study.nl.row.ccx_value', { n: r.calculix.nodes.toLocaleString('en-US'), stress: r.calculix.stress ? t('study.nl.row.ccx_stress') : t('study.nl.row.ccx_no_stress') }), { nlCcx: String(r.calculix.nodes) }); return; }
  const n = r.nonlinear;
  if (!n) return;
  add(t('study.nl.row.load'), n.converged ? t('study.nl.row.load_all', { steps: n.steps.length }) : t('study.nl.row.load_part', { done: Math.round(100 * n.lambda), at: Math.round(100 * (n.failedAt ?? 0)) }), { nlConverged: String(n.converged) });
  add(t('study.nl.row.plastic'), n.maxPlastic > 0 ? U.sig(n.maxPlastic) : t('study.nl.row.elastic'), { nlPlastic: String(n.maxPlastic) });
  add(t('study.nl.row.et'), `${U.sig(n.Et)} MPa`);   // i18n-ignore: a number and its unit
  if (n.contact) {
    add(t('study.nl.row.contact'), t('study.nl.row.contact_value', { n: n.contact.active, f: U.sig(n.contact.normalForce) }), { nlContactForce: String(n.contact.normalForce) });
    (n.contact.friction || []).forEach((q, k) => {
      const pc = (x) => Math.round(100 * x / (q.total || 1));
      add(t('study.nl.row.friction', { n: k + 1 }), t(q.slide > 0 ? 'study.nl.row.friction_slide' : 'study.nl.row.friction_value', { open: pc(q.open), stick: pc(q.stick), slide: pc(q.slide), slip: U.sig(q.maxSlip), mu: q.mu }) + (q.slide === 0 && q.near > 0 ? ' ' + t('study.nl.row.friction_near', { pct: pc(q.near) }) : ''), { nlFrictionSlide: String(q.slide > 0), nlFrictionSlip: String(q.maxSlip) });
    });
    add(t('study.nl.row.penetration'), t('study.nl.row.penetration_value', { pen: U.sig(n.contact.maxPenetration), pct: U.sig(100 * n.contact.maxPenetration / (n.contact.h || 1)) }), { nlPenetration: String(n.contact.maxPenetration) });
  }
}
/** The Bolts table of a result (null without bolts): per bolt the preload, the tension after loading, its change and the shear; then each contact pair, closed or open. */
export function boltTable(el, r) {
  const n = r && r.nonlinear;
  if (!n || !n.bolts || !n.bolts.length) return null;
  const N = (v) => U.fmt(v, 1);
  const cells = (tag, list) => el('tr', {}, ...list.map((c) => el(tag, {}, c)));
  const rows = n.bolts.map((b) => {
    const tr = cells('td', [String(b.id).replace(/\D/g, ''), N(b.preload), N(b.tension), (b.change > 0.05 ? '+' : '') + N(b.change), N(b.shear)]);
    Object.assign(tr.dataset, { nlBolt: b.id, nlTension: String(b.tension), nlShear: String(b.shear), nlChange: String(b.change) });
    return tr;
  });
  const head = cells('th', ['bolt', 'preload', 'tension', 'change', 'shear'].map((k) => t('study.nl.bolt.col.' + k)));
  const least = 1e-4 * Math.max(...n.bolts.map((b) => b.preload));
  const joints = (n.contact?.pairs || []).map((q, k) => {
    const open = !(q.force > least);
    return el('p', { className: 'pc-note', dataset: { nlJoint: open ? 'open' : 'closed', nlJointForce: String(q.force) } },
      t(open ? 'study.nl.bolt.joint_open' : 'study.nl.bolt.joint_closed', { n: k + 1, pct: Math.round(100 * q.closed / (q.total || 1)), f: N(q.force) }));
  });
  return el('div', { dataset: { nlBolts: String(n.bolts.length) } }, el('p', { className: 'pc-props-sub' }, t('study.nl.bolt.table')),
    el('table', { className: 'pc-ptable' }, el('thead', {}, head), el('tbody', {}, ...rows)), ...joints,
    ...(n.converged ? [] : [el('p', { className: 'pc-note' }, t('study.nl.bolt.unsettled'))]));
}
export const problems = (r) => nlProblems(r, 'partcraft.mfg');

// ---------------------------------------------------------------- CalculiX: a deck out, results back (the person runs CalculiX)

export function ccxBlock(host, K, el, st) {
  if (!st || !(isNl(st.kind) || st.kind === 'static')) return el('div', { hidden: true });
  return el('div', { className: 'pc-block', dataset: { nlCcxBlock: '1' } }, el('p', { className: 'pc-props-sub' }, t('study.nl.ccx.heading')),
    el('div', { className: 'pc-actions' },
      K.btn(t('study.nl.ccx.export'), () => exportDeck(host), 'pc-btn btn-line btn-xs-cc', { dataset: { nlCcxExport: '1' } }),
      K.btn(t('study.nl.ccx.import'), () => importResults(host), 'pc-btn btn-line btn-xs-cc', { dataset: { nlCcxImport: '1' } })),
    el('p', { className: 'pc-note' }, t('study.nl.ccx.note')));
}

function jobFor(host) {
  const st = U.study(host, CTX);
  if (!st) { host.status(t('study.ws.start_first')); return null; }
  if (!(isNl(st.kind) || st.kind === 'static')) { host.status(t('study.nl.ccx.kinds')); return null; }
  const { job, problems: pr } = simJob(st, host.regen, { env: host.study('environment') || null });
  if (!job || pr.length) { host.status(pr[0] || t('study.ws.nothing'), true); return null; }
  if (job.mesher !== 'tet') { host.status(t('study.nl.problem.tet_only'), true); return null; }
  if (!isNl(job.kind)) { job.kind = 'nonlinear'; job.nonlinear = { steps: 1, Et: 0, tol: 1e-6 }; job.elastic = true; }   // a static study: elastic (no *PLASTIC)
  job.title = String(host.part.name || 'Part');
  return job;
}
async function run(host, opName, job) {
  const w = host.computeWorker(['tet-worker.js', ...NL_WORKER], { name: 'PartCraft CalculiX' });
  const tr = [job.mesh.positions.buffer, job.mesh.indices.buffer]; if (job.mesh.triFace) tr.push(job.mesh.triFace.buffer);
  try { return await w.call(opName, job, { transfer: tr }); } finally { w.terminate(); }
}
export async function exportDeck(host) {
  const job = jobFor(host);
  if (!job) return;
  host.status(t('study.nl.ccx.writing'), true);
  try {
    const r = await run(host, 'ccxDeck', job);
    host.downloadBlob(U.baseName(host) + '.inp', new Blob([r.text], { type: 'text/plain' }), 'text/plain');
    host.status(t('study.nl.ccx.written', { n: r.nodes.toLocaleString('en-US'), e: r.elements.toLocaleString('en-US') }));
  } catch (e) { host.status(t('study.ws.failed', { msg: e && e.message ? e.message : String(e) }), true); }
}
export async function importResults(host) {
  const job = jobFor(host);
  if (!job) return;
  const f = await host.openText?.([{ description: 'CalculiX results (.frd)', extensions: ['.frd'] }]);   // i18n-ignore: a file type label the OS shows
  if (!f) return;
  host.status(t('study.nl.ccx.reading'), true);
  try {
    const r = await run(host, 'ccxRead', { ...job, frd: f.text });
    SHOW(host, r);
    host.status(t('study.nl.ccx.read', { n: r.calculix.nodes.toLocaleString('en-US'), d: U.sig(r.maxDisp.value) }));
  } catch (e) { host.status(t('study.ws.failed', { msg: e && e.message ? e.message : String(e) }), true); }
}
