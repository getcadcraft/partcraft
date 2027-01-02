/* SPDX-License-Identifier: Apache-2.0 */
/**
 * surfaces-pc.js — PartCraft's thin adapter for the Surfaces workspace (0.8 round 3, part_PART_3; SU.747b, cc-nurbs mounted). The panel, its
 * session and its three.js drawing are the shared cc-nurbs-ui (./nurbs-ui/, byte copies of lib/nurbs-ui via `node tools/nurbs-ui/sync.mjs
 * partcraft`); the geometry is cc-nurbs (./nurbs/, `node tools/nurbs/sync.mjs partcraft`). ModelCraft's adapter is surfaces-mc.js; SuperCad
 * Studio gets its own. What is PartCraft's here, and only here:
 *   - the patch set is kept in the part file as a study (`part.studies.nurbs`, cc-nurbs' doc.js shape; untrusted on the way in: cc-nurbs
 *     cleans it), outside the part's undo like ModelCraft's — the panel has its own Undo / Redo (one step per command);
 *   - a kept control point move takes an equation for its distance (MW.1749, kept-moves.js): a changed parameter shapes the surface
 *     again here, and a move that goes takes its equation with it;
 *   - PartCraft works in millimetres, as cc-nurbs does (display scale 1);
 *   - picking in 3D: a click on the view while a command waits for a curve, surface, edge or end (capture phase, before the part's own
 *     picking), and points clicked on the part's faces or, off the part, on the ground plane (y = 0); Enter or a double click ends them;
 *   - continuity problems go to the shell's Problems (source 'partcraft.nurbs', fix "Match" = surface.match, one panel undo step).
 *   - Curve on surface (MW.755): a click places a point on a surface (or on a part face, taken as a surface); points are dragged along it.
 *   - Curve from edges (MW.259): clicks on the part's edges and faces are collected as stable references and handed to the command as
 *     plain geometry (host.edges); the curves made do not follow the part.
 * The surfaces are their own set beside the solid: they do not change the part's features or its build — until a NURBS solid is BAKED
 * (0.9 DC.54, session nurbs-09): Surfaces › Bake (or Bake into the part in the Solids list) adds the solid to the part as a body from a
 * mesh (an `import` feature with `mesh`, the same as an opened STL; its faces as triangles within the tolerance asked, Y up as drawn
 * here), added, cut or intersected, ONE part undo step; the patch set keeps the exact solid. The panel's solid Booleans run on the
 * part's own manifold-3d (host.manifold).
 * Scan fit (0.9 SU.1082, session reverse-nurbs-09): the panel's Scan group fits trimmed planes, cylinders and free-form patches to the part's built
 * mesh (host.regen.mesh, the same space as the surfaces) and then stitches them to a solid; cc-nurbs reverse.js does the work.
 */
import * as CBV from './sketch-comb.js';   // 0.14 MW.535
import * as THREE from 'three';
import * as N from './nurbs/index.js';
import { Session } from './nurbs-ui/session.js';
import { NurbsDisplay, polePress, boxPress } from './nurbs-ui/display.js';
import { mountSurfacesPanel } from './nurbs-ui/panel.js';
import * as HULL from './hull/fair.js';   // 0.8 EG.26: fairness of hull lines (cc-hull, lib/hull; node tools/hull/sync.mjs partcraft)
import { surfacesToSolid } from './hull/solid.js';   // 0.8 EG.26 (D7.45, decided 2026-10-29): surfaces to solid, so a hull drawn as surfaces can float
import * as HYDRO from './hydrostatics.js';
import * as MI from './meshimport.js';   // 0.9 DC.54: the bake is a body from a mesh, checked and kept as an opened STL is
import { solidLook, colourRuns } from './surfaces-bake-pc.js';   // MW.1742
import { registerWorkspace } from './workspaces.js';
import { registerStudyReader } from './part.js';
import { edgeRef, faceRef, findEdge, findFace } from './brep.js';   // MW.259
import { t } from './i18n.js';
import { pointWords } from './decimal-comma.js';   // MW.1746
import { pointXY, splineCurve } from './sketch.js';   // MW.739: sketch points and curves for Path and Join
import * as SP from './sketch-spline.js';
import { toWorld, BASE_PLANES, PLANE_NAMES } from './vec.js';
import { faceSurface } from './surface-face.js';   // MW.755
import { followLinks, newDistance, takeMoves } from './kept-moves.js';   // 0.16 MW.1749: loading it also makes each kept move's distance a parameter target
import { MOVE_KEY, hasMoveLinks, applyPartParams } from './params-part.js';
import * as PU from './part-units.js';
import { hasJoined, curvesKey } from './path-joined.js';   // 0.15
import { surfacesKey } from './fill-surfaces.js';   // 0.15: Boundary fill
import { inStepUnit } from './step-unit.js';   // MW.1740

export const KEY = 'nurbs';
// the file's patch set: cleaned by cc-nurbs (caps, names, versions); a broken one is refused here and the part opens without it
registerStudyReader(KEY, (raw) => JSON.parse(N.doc.toJSON(N.doc.fromJSON(JSON.stringify(raw)))));

// ---- 0.12 KRN.1 phase 3: the Exact Solids add-on (addons/exact-solids, off unless added). While it is on (window.ccExactSolids), the panel's
// solid commands run through the kernel contract (the add-on's surfaces.js): Booleans by the registry's pick(), fillets with corner blends,
// chamfers and shells by the smlib engine. The panel itself (nurbs-ui) is not changed: it is handed a cc-nurbs namespace whose tools.run and
// command table ask the add-on first. While the add-on is off these two lines pass straight through to cc-nurbs.
const xs = () => { try { const X = globalThis.ccExactSolids; return X && X.on && X.surfaces && localStorage.getItem('cc.solid.engine') !== 'mesh' ? X : null; } catch { return null; } };
const xsHooks = { status: (text) => { setTimeout(() => S.host?.status(text, true), 0); }, picks: () => (S.session ? S.session.picks : []) };
const NK = { ...N, tools: { ...N.tools,
  get COMMANDS() { const X = xs(); return X ? X.surfaces.commands(N) : N.tools.COMMANDS; },
  run: (doc, id, args, env) => { const X = xs(); return X ? X.surfaces.run(N, doc, id, args, env, xsHooks) : N.tools.run(doc, id, args, env); } } };
// 0.12 KRN.1 phase 3c: the add-on's buttons come and go with its switch (the panel reads host.groups at every draw)
if (typeof window !== 'undefined') window.addEventListener('cc-exact-solids', () => { try { S.panel?.refresh(); } catch { /* no panel */ } });
/** The panel's words: a key that starts with xs. is the add-on's own; the points box's also say how to write a point where 2,5 is a number. */
const tx = (k, v) => { const X = typeof k === 'string' && k.startsWith('xs.') ? xs() : null; return X ? X.t(k.slice(3), v) : pointWords(k, t(k, v)); };

const S = { session: null, display: null, root: null, panel: null, collecting: false, quiet: false, view: { mode: 'shaded', cvs: false }, points: null, src: null, host: null, onDown: null, onCam: null, edges: [], hints: null, top: null, of: null, stash: new Map() };   // of: the part the set was read from; stash: equations of moves that are gone

function ensure(host) {
  if (S.session) return;
  S.host = host;
  S.root = new THREE.Group(); S.root.name = 'surfaces';
  S.hints = new THREE.Group(); S.hints.name = 'surfaces-hints';   // MW.739: the points and sketch curves a command can take
  S.top = new THREE.Group(); S.top.add(S.root, S.hints);
  S.display = new NurbsDisplay(THREE, N, S.root, { scale: 1 });
  S.session = new Session(NK, {
    onChange: (why) => {
      if (why === 'cmd') { const X = xs(); if (X && S.session.cmd) X.surfaces.prepare(N, S.session.cmd); }   // Exact Solids: a fillet, chamfer or shell fetches its engine when it is started
      if (why === 'doc' && !S.quiet) {
        const p = S.host.part, paths = () => p.features.filter((f) => (f.type === 'pathpattern' || f.type === 'sweep') && hasJoined(f.path)).map((f) => curvesKey(p, f.path)).join('|');
        const fills = () => p.features.filter((f) => f.type === 'boundaryfill' && f.surfaces?.length).map((f) => surfacesKey(p, f.surfaces)).join('|');
        const before = paths(), filled = fills();
        S.session.doc = N.moves.tidy(S.session.doc, N.tools.movedNet).doc;   // 0.16 MW.1749: a kept list that is no longer true is baked in,
        const dropped = followLinks(p, S.session.doc, S.stash);   // and the equation of a move that is gone is dropped (Undo brings it back)
        if (S.session.doc.items.length) (p.studies ||= {})[KEY] = JSON.parse(N.doc.toJSON(S.session.doc));
        else if (p.studies) { delete p.studies[KEY]; if (!Object.keys(p.studies).length) delete p.studies; }
        S.of = p;
        if (hasMoveLinks(p)) followParams(p);
        S.host.markDirty?.();
        if (paths() !== before || fills() !== filled) S.host.rebuild?.();   // 0.15: a Boundary fill follows its surfaces too   // 0.15: a Path pattern follows a curve of this set: it was edited, deleted or brought back
        if (dropped.length) later(t('model.params_part.kept_dropped', { list: dropped.join(', ') }));
      }
      if (why === 'cmd' && S.session.cmd !== S.edgesFor && S.edges.length) { S.edges = []; showEdgeMarks(); }
      draw();
      if (why === 'focus') return;   // MW.545: the panel keeps the box that has focus
      S.panel?.refresh();
      if (why === 'doc' || why === 'load') S.src?.invalidate();
    },
  });
  problems(host);
}
// ---- 0.16 MW.1749: kept control point moves and the part's equations ----
/** A status line said after the panel's own (the panel writes its line right after a change). */
const later = (text) => { setTimeout(() => S.host?.status(text, true), 0); };
/** The equations of kept moves over the set just written to the part, and the shapes back into the session. */
function followParams(p) {
  const bad = applyPartParams(p).errors.find((e) => e.kept);
  S.session.doc = takeMoves(S.session.doc, p);
  if (bad) later(bad.message);
}
/** Surfaces the equations shaped again (a parameter changed) come into the session's set. → did any. */
function takeKept(part) {
  if (!S.session || part !== S.of) return false;
  const doc = takeMoves(S.session.doc, part);
  if (doc === S.session.doc) return false;
  S.session.doc = doc; S.src?.invalidate();
  return true;
}
/** A kept move's distance as a parameter number box (sums, units, =equations), its label in the part's unit; null = the panel's own. */
function keptBox(host, move, set, label) {
  const box = host.numInput?.(move.distance, set, { min: -1e6, max: 1e6, key: MOVE_KEY + move.id });
  return box ? { box, label: PU.unitLabel(label) } : null;
}

/** The part's patch set into the session (a part opened, New, or another file). */
function fromPart(host) {
  const j = host.part?.studies?.[KEY];
  S.of = host.part; S.stash.clear();
  if (S.net) Object.assign(S.net, { sel: null, picked: null, check: null });   // in place: the mounted panel holds this object
  S.quiet = true;
  try { S.session.load(j && typeof j === 'object' ? j : null); } catch (e) { S.session.load(null); host.status(t(e && e.code ? e.code : 'nurbs.ui.err.failed', (e && e.vars) || { error: String(e?.message || e) }), true); }
  finally { S.quiet = false; }
}
/** MW.772: where a place in mm shows on the canvas. */
const poleProject = (p) => onScreen(S.host, p);
function draw(doc = null) {
  if (!S.display || !S.host) return;
  const picks = S.session.cmd ? S.session.picks : [];
  S.display.draw(doc || S.session.fillView || S.session.doc, { ...S.view, ...CBV.cleanView(S.host.part?.combView), poles: S.session.cmd ? null : S.session.poles, picks, tol: 0.02, marks: S.session.marks(), sides: S.session.sides() });
  S.display.fitHandle(poleProject);
  S.display.view(S.host.view.camera.position.toArray());
  drawHints();
  drawOnSurface();
  S.host.view.render();
}

/** Continuity as shared Problems (rule 29): the patch set's own measured G0–G2 against what each edge wants. */
function problems(host) {
  const go = () => {
    const CP = window.ccProblems;
    if (!CP || S.src) return;
    S.src = CP.source({ id: 'partcraft.nurbs', kind: 'check', label: t('nurbs.ui.title'),
      run: () => [...(S.session.doc.items.some((i) => i.kind === 'surface') ? N.doc.continuity(S.session.doc).problems : []), ...HULL.fairProblems(N, S.session.doc, { source: 'partcraft.nurbs' })],
      fix: async (p, f) => {
        if (f.action !== 'hull.fair' && f.action !== 'nurbs.match') return false;
        if (host.workspace !== 'surfaces') fromPart(host);   // MW.1749: a parameter may have shaped the surfaces while another workspace showed
        if (f.action === 'hull.fair') return fairIds(host, [f.args.id], 1) > 0;
        const r = S.session.match(f.args, t('nurbs.ui.undo.label') + ': ' + t('nurbs.cmd.match_surface'));
        if (!r.ok) host.status(t(r.error.key, r.error.vars), true);
        return r.ok;
      } });
    S.src.invalidate();
  };
  if (typeof document !== 'undefined' && document.getElementById('cc-problems')) { if (window.ccProblems) go(); else document.addEventListener('cc-problems-ready', go, { once: true }); }
}

// ---- EG.26: fairing hull lines (stations, waterlines, buttocks): the fewest cubic control points within the tolerance, no new inflection ----
/** Fair the curves `ids` within `tol` mm: one panel undo step for all of them. → how many were changed. */
function fairIds(host, ids, tol) {
  let doc = S.session.doc, n = 0;
  const lines = [];
  for (const id of ids) {
    const it = N.doc.item(doc, id);
    if (!it || it.kind !== 'curve') continue;
    const r = HULL.fairCurve(N, it.curve, { tol });
    if (!r.fair || r.cvs >= it.curve.cvs.length && r.after.roughness >= r.before.roughness) continue;
    doc = N.doc.replace(doc, id, r.curve); n++;
    lines.push(t('hull.faired_one', { name: it.name || id, cvs: r.cvs, was: it.curve.cvs.length, dev: +r.deviation.toFixed(3), inf: r.before.inflections }));
  }
  if (n) S.session.push(doc, t('hull.undo'));
  host.status(n ? t('hull.faired', { n }) + ' ' + lines.join(' ') : t('hull.nothing'), !n);
  return n;
}
async function fairDialog(host) {
  const curves = S.session.doc.items.filter((i) => i.kind === 'curve' && !N.doc.itemHidden(S.session.doc, i));   // MW.1742: a layer that is off hides too
  if (!curves.length) { host.status(t('hull.no_curves'), true); return; }
  const rows = curves.map((it) => ({ it, f: HULL.fairness(N, it.curve) }));
  const el = host.el, tol = el('input', { type: 'number', className: 'pc-input', value: '1', min: '0.001', step: 'any', inputMode: 'decimal', dataset: { hullTol: '1' } });
  const list = el('ul', { className: 'pc-note', dataset: { hullList: '1' } }, ...rows.map(({ it, f }) => el('li', {}, t('hull.row', { name: it.name || it.id, inf: f.inflections, k: +f.maxK.toPrecision(3), jump: +f.maxJump.toPrecision(3), rough: +f.roughness.toPrecision(3) }))));
  const body = el('div', { className: 'pc-form', dataset: { hullDialog: '1' } }, el('p', { className: 'pc-note' }, t('hull.intro')), list,
    el('label', { className: 'pc-field' }, el('span', {}, t('hull.tol')), tol));
  const key = await host.ask({ title: t('hull.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['fair', t('hull.fair'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (key !== 'fair') return;
  const tl = Number(tol.value);
  if (!(tl > 0)) { host.status(t('hull.bad_tol'), true); return; }
  fairIds(host, rows.filter(({ f }) => f.inflections || f.maxJump > 1e-4 * Math.max(1, f.maxK)).map(({ it }) => it.id), tl);
}

// ---- EG.26: float the surfaces. Patches that enclose a hull become one closed solid (cc-hull solid.js), then the hydrostatics read it ----
async function floatDialog(host) {
  const surfaces = S.session.doc.items.filter((i) => i.kind === 'surface' && !N.doc.itemHidden(S.session.doc, i));   // MW.1742: a layer that is off hides too
  if (!surfaces.length) { host.status(t('hull.float.none'), true); return; }
  const el = host.el;
  const inp = (v, ds, extra = {}) => el('input', { type: 'number', className: 'pc-input', value: v, step: 'any', inputMode: 'decimal', dataset: ds, ...extra });
  const draft = inp('1', { floatDraft: '1' }, { min: '0.001' }), kg = inp('', { floatKg: '1' });
  const mirror = el('select', { className: 'pc-input', dataset: { floatMirror: '1' } }, el('option', { value: '' }, t('hull.float.mirror.none')), el('option', { value: 'z' }, t('hull.float.mirror.z')), el('option', { value: 'x' }, t('hull.float.mirror.x')), el('option', { value: 'y' }, t('hull.float.mirror.y')));
  const unit = el('select', { className: 'pc-input', dataset: { floatUnit: '1' } }, ...['m', 'mm', 'ft'].map((u) => el('option', { value: u }, u)));
  const water = el('select', { className: 'pc-input', dataset: { floatWater: '1' } }, el('option', { value: 'sea' }, t('hull.float.sea')), el('option', { value: 'fresh' }, t('hull.float.fresh')));
  const out = el('div', { className: 'pc-note', dataset: { floatOut: '1' }, role: 'status' });
  const field = (label, c) => el('label', { className: 'pc-field' }, el('span', {}, label), c);
  const run = () => {
    out.replaceChildren();
    const sol = surfacesToSolid(N, S.session.doc, { ids: surfaces.map((i) => i.id), n: 32, mirror: mirror.value || null });   // MW.1742: the shown ones, as counted
    if (!sol.closed) { out.append(el('p', { className: 'pc-err' }, t('hull.float.open', { edges: sol.openEdges, bad: sol.nonManifold, n: surfaces.length }))); return; }
    const a = { draft: Number(draft.value), length_unit: unit.value, water: water.value };
    if (kg.value !== '') a.kg = Number(kg.value);
    try {
      const r = HYDRO.describe({ mesh: { positions: sol.positions, indices: sol.indices } }, a);
      const rows = [['hull.float.disp', r.displacement_t + ' t'], ['hull.float.vol', r.volume_m3 + ' m³'], ['hull.float.kb', r.kb_m + ' m'], ['hull.float.lcb', r.lcb_m + ' m'], ['hull.float.km', r.km_transverse_m + ' m'], ['hull.float.wp', r.waterplane.area_m2 + ' m²'], ['hull.float.cb', String(r.cb)]];
      if (r.stability) rows.push(['hull.float.gm', r.stability.gm_m + ' m'], ['hull.float.gz', (r.stability.max_gz_m ?? '–') + ' m at ' + (r.stability.max_gz_at_deg ?? '–') + '°']);
      out.append(el('p', {}, t('hull.float.solid', { tri: sol.triangles, capped: sol.capped })), el('ul', { dataset: { floatRows: '1' } }, ...rows.map(([k, v]) => el('li', {}, t(k) + ': ' + v))), el('p', { className: 'pc-note' }, r.notes[1]));
    } catch (e) { out.append(el('p', { className: 'pc-err' }, e.message)); }
  };
  const body = el('div', { className: 'pc-form', dataset: { floatDialog: '1' } }, el('p', { className: 'pc-note' }, t('hull.float.intro', { n: surfaces.length })),
    field(t('hull.float.mirror'), mirror), field(t('hull.float.unit'), unit), field(t('hull.float.draft'), draft), field(t('hull.float.water'), water), field(t('hull.float.kg'), kg), out);
  for (const c of [mirror, unit, draft, water, kg]) c.addEventListener('input', run);   // the answer follows the inputs
  run();
  await host.ask({ title: t('hull.float.title'), body, buttons: [['cancel', t('hull.float.close'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
}

// ---- 0.9 DC.54: bake a NURBS solid into the part — a body from a mesh (import feature), added, cut or intersected, one part undo step ----
async function bakeDialog(host, sid = null) {
  ensure(host);
  const list = N.solid.solids(S.session.doc);
  if (!list.length) { host.status(t('nurbs.ui.solid.bake_none'), true); return; }
  const el = host.el;
  const solidSel = el('select', { className: 'pc-input', dataset: { bakeSolid: '1' } }, ...list.map((b) => el('option', { value: b.id, selected: b.id === sid }, (b.name || b.id) + ' (' + t('nurbs.ui.solid.faces', { n: b.faces.length }) + ')')));
  const opSel = el('select', { className: 'pc-input', dataset: { bakeOp: '1' } }, ...['add', 'cut', 'intersect'].map((o) => el('option', { value: o }, t('app.mesh.op.' + o))));
  const tol = el('input', { type: 'number', className: 'pc-input', value: '0.05', min: '0.001', step: 'any', inputMode: 'decimal', dataset: { bakeTol: '1' } });
  const field = (label, c) => el('label', { className: 'pc-field' }, el('span', {}, label), c);
  const body = el('div', { className: 'pc-form', dataset: { bakeDialog: '1' } }, el('p', { className: 'pc-note' }, t('nurbs.ui.solid.bake_intro')),
    field(t('nurbs.ui.solid.bake_which'), solidSel), field(t('app.mesh.op'), opSel), field(t('nurbs.ui.solid.bake_tol'), tol));
  const key = await host.ask({ title: t('nurbs.ui.solid.bake_title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['bake', t('nurbs.ui.solid.bake_pc'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (key !== 'bake') return;
  const tl = Number(tol.value);
  if (!(tl >= 0.001 && tl <= 10)) { host.status(t('nurbs.ui.solid.bake_bad_tol'), true); return; }
  const id = solidSel.value, b = N.solid.solid(S.session.doc, id);
  let m;
  // 0.12 KRN.1: with the Exact Solids add-on on, the mesh comes through the kernel contract (the engine's tessellate)
  try { const X = xs(); m = X && X.surfaces.mesh ? X.surfaces.mesh(N, S.session.doc, id, tl) : N.solid.mesh(S.session.doc, id, { tol: tl }); } catch (e) { host.status(t(e && e.code ? e.code : 'nurbs.ui.err.failed', (e && e.vars) || { error: String(e?.message || e) }), true); return; }
  const look = solidLook(N, S.session.doc, b.faces, m.triFace, m.indices.length / 3);   // MW.1742: the faces' colours, and hidden
  const fixed = MI.repairMesh({ positions: m.positions, indices: m.indices, triTag: look.triTag }, { tags: true });
  if (!fixed.report.closed) { host.status(t('nurbs.err.solid_open', { name: b.name || id, edges: fixed.report.openEdges + fixed.report.nonManifold, gap: tl * 2, tol: tl }), true); return; }
  if (fixed.report.triangles > MI.MAX_TRIS) { host.status(t('nurbs.ui.solid.bake_big', { n: fixed.report.triangles }), true); return; }
  const op = opSel.value;
  // MW.1742: the colours go with a body that is added (a cut or an intersection keeps the part's own). A hidden solid that would be added comes in
  // as a suppressed step: the mesh kernel, which builds an imported body, cannot hide one from view
  const off = op === 'add' && look.hidden;
  const g = host.commit(t('nurbs.ui.solid.bake_undo'), () => host.P.addFeature(host.part, 'import', { file: t('nurbs.ui.solid.bake_file', { name: b.name || id }).slice(0, 200), mesh: MI.encodeMesh(fixed), units: 'mm', up: 'y', op, report: fixed.report, ...(op === 'add' ? colourRuns(MI, fixed, look.colours) : {}), ...(off ? { suppressed: true } : {}) }));
  await host.built?.();
  const r = host.regen?.results?.get(g.id);
  if (r && r.status && r.status !== 'ok' && !(off && r.status === 'suppressed')) host.status(t('nurbs.ui.solid.bake_failed', { why: r.message || r.status }), true);
  else host.status(t(off ? 'nurbs.ui.solid.baked_off_pc' : 'nurbs.ui.solid.baked_pc', { name: b.name || id, n: fixed.report.triangles, volume: Math.round(m.report.volume * 100) / 100, op: t('app.mesh.op.' + op) }), true);
}

// ---- MW.941: Mesh to solid — one guided command: fit, stitch, report, then the STEP file, the part script, or the script as the part ----
let meshBusy = false;
async function meshSolidDialog(host) {
  if (meshBusy) return;
  const built = host.regen?.mesh;
  if (!(built && built.indices && built.indices.length >= 12)) {   // MW.1524: an opened scan with holes in it builds no solid, a plate can still be read from it
    if (!host.part.features.some((f) => f.type === 'import' && f.mesh && !f.suppressed)) { host.status(t('meshsolid.no_mesh'), true); return; }
    meshBusy = true;
    try { await platePreview(host); } catch (e) { host.status(t('meshsolid.failed', { error: String(e?.message || e) }), true); } finally { meshBusy = false; }
    return;
  }
  meshBusy = true;
  try {
    const [{ meshToSolid, reportText, faceText }, SC, X, KH] = await Promise.all([import('./mesh-solid.js'), import('./script.js'), import('./export.js'), import('./krn-host.js')]);
    const part = host.part, base = String(part.features.find((f) => f.type === 'import' && f.file)?.file || part.name || 'part').replace(/\.[A-Za-z0-9]+$/, '').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim() || 'part';
    const mesh = { positions: Float64Array.from(built.positions), indices: Uint32Array.from(built.indices) };
    const run = async (tol) => {
      host.status(t('meshsolid.working'), true);
      await new Promise((r) => setTimeout(r, 30));   // let the line show before the fit takes the page
      return meshToSolid(mesh, {
        N, P: host.P, K: await import('./kernel.js'), M: host.manifold, partToScript: SC.partToScript, t, tol, name: base,
        step: (p, name) => KH.krnStep(p, name),
        faceted: (m, name) => X.stepFaceted(m, name).text,
        meshPart: (name, m) => { const p = host.P.newPart(name), fixed = MI.repairMesh(m); host.P.addFeature(p, 'import', { file: name + '.stl', mesh: MI.encodeMesh(fixed), units: 'mm', up: 'y', op: 'add', report: fixed.report }); return p; },
      });
    };
    let res = await run(0);
    host.status(t('meshsolid.done'));
    const el = host.el, num = (v, d = 3) => Number(v).toLocaleString(undefined, { maximumFractionDigits: d, useGrouping: false });
    for (;;) {
      const tol = el('input', { type: 'number', className: 'pc-input', value: '', min: '0.001', step: 'any', inputMode: 'decimal', dataset: { meshSolidTol: '1' } });
      const body = el('div', { className: 'pc-form', dataset: { meshSolid: res.kind, meshSolidStep: res.stepKind || '' } },
        el('ul', { dataset: { meshSolidReport: '1' } }, ...reportText(res, t, num).map((line) => el('li', {}, line))),
        ...(res.fit?.faces ? [el('details', { dataset: { meshSolidFaces: '1' } }, el('summary', {}, t('meshsolid.faces', { n: res.fit.faces })), el('ul', {}, ...faceText(res, t, num).map((line) => el('li', {}, line))))] : []),
        el('label', { className: 'pc-field' }, el('span', {}, t('meshsolid.tol')), tol));
      const b = (key, label, primary = false) => [key, t(label), 'pc-btn btn-xs-cc ' + (primary ? 'btn-plot is-primary' : 'btn-line')];
      const key = await host.ask({ title: t('meshsolid.title'), body, wide: true, buttons: [b('cancel', 'meshsolid.close'), b('run', 'meshsolid.run'), b('plate', 'plate.choice'),
        ...(res.step ? [b('step', 'meshsolid.step')] : []), ...(res.script ? [b('script', 'meshsolid.script')] : []), ...(res.kind === 'features' ? [b('open', 'meshsolid.open', true)] : [])] });
      if (key === 'step') host.downloadBlob(res.stepName, new Blob([inStepUnit(res.step, part, { exact: true })], { type: 'model/step' }), 'model/step');   // MW.1740
      else if (key === 'script') host.downloadBlob(base + SC.SCRIPT_EXT, new Blob([res.script], { type: 'text/plain' }), 'text/plain');
      else if (key === 'plate') { if (host.part !== part || await platePreview(host) !== 'back') return; }
      else if (key === 'run') { const v = Number(tol.value); res = await run(v >= 0.001 && v <= 10 ? v : 0); host.status(t('meshsolid.done')); }
      else if (key === 'open') {
        if (host.part !== part) return;   // another part was opened while the box was up
        const next = SC.scriptToPart(res.script).part;
        host.commit(t('meshsolid.cmd'), () => { host.part.features = next.features; host.part.resolution = next.resolution; host.part.seq = next.seq; host.part.rollback = null; });
        await host.built?.();
        host.status(t('meshsolid.opened'));
        return;
      } else return;
    }
  } catch (e) {
    host.status(t('meshsolid.failed', { error: e && e.code ? t(e.code, e.vars || {}) : String(e?.message || e) }), true);
  } finally { meshBusy = false; }
}

// ---- MW.1524: the same box's other choice: an editable plate with holes and patterns (plate-read.js) ----
async function platePreview(host) {
  const part = host.part, PR = await import('./plate-read.js'), K = await import('./kernel.js');
  host.status(t('plate.working'), true);
  await new Promise((r) => setTimeout(r, 30));
  const source = PR.plateSource(part), res = PR.tryPlate({ P: host.P, K, M: host.manifold }, source);
  host.status(res.read.ok ? t('plate.read') : t('plate.refused', { why: PR.plateWhy(res.read, t) }), !res.read.ok);
  const el = host.el, num = (v, d = 3) => Number(v).toLocaleString(undefined, { maximumFractionDigits: d, useGrouping: false });
  const body = el('div', { className: 'pc-form', dataset: { plate: res.read.ok ? 'ok' : res.read.why } }, el('ul', { dataset: { plateReport: '1' } }, ...PR.plateText(res, t, num).map((line) => el('li', {}, line))),
    ...(res.read.ok ? [el('p', { className: 'pc-muted' }, t('plate.keeps'))] : []));
  const b = (key, label, primary = false) => [key, t(label), 'pc-btn btn-xs-cc ' + (primary ? 'btn-plot is-primary' : 'btn-line')];
  const key = await host.ask({ title: t('plate.choice'), body, wide: true, buttons: [b('cancel', 'meshsolid.close'), b('back', 'plate.back'), ...(res.read.ok ? [b('make', 'plate.make', true)] : [])] });
  if (key === 'back') return host.regen?.mesh?.indices?.length >= 12 ? 'back' : null;
  if (key !== 'make' || host.part !== part) return null;
  host.commit(t('plate.cmd'), () => { PR.makeEditable(host.P, host.part, PR.plateSource(host.part), res.read, res.check); });
  await host.built?.();
  host.status(t('plate.made'));
  return 'made';
}

// ---- MW.259: Curve from edges — edges and faces picked on the part, kept as stable references until the command runs ----
const named = () => !!(S.host?.regen?.exact || S.host?.regen?.named);
const collectingEdges = () => !!(S.session && (S.session.cmd === 'curve.edges' || S.session.cmd === 'curve.join') && S.host?.workspace === 'surfaces' && named());
const indexOfPick = (p) => (p.kind === 'edge' ? findEdge(S.host.regen.edges, p.ref) : findFace(S.host.regen.faces, p.ref));
function showEdgeMarks() {
  if (!S.host || S.host.workspace !== 'surfaces') return;
  const edges = [], faces = [];
  if (named()) for (const p of S.edges) { if (p.kind === 'sketch') continue; const i = indexOfPick(p); if (i >= 0) (p.kind === 'edge' ? edges : faces).push(i); }
  S.host.view.setMarks(edges.length || faces.length ? { edges, faces } : null);
}
/** A click on the part while the command waits: that edge or face goes on the list, or off it when it is there. */
function togglePick(h) {
  const R = S.host.regen;
  const kind = h && h.kind === 'edge' && h.edge !== undefined ? 'edge' : h && h.kind === 'face' && h.face !== undefined && h.face >= 0 ? 'face' : null;
  if (!kind || (kind === 'face' && S.session.cmd === 'curve.join')) return false;   // MW.739: Join takes edges, not whole faces
  S.edgesFor = S.session.cmd;
  const i = kind === 'edge' ? h.edge : h.face;
  const at = S.edges.findIndex((p) => p.kind === kind && indexOfPick(p) === i);
  if (at >= 0) S.edges.splice(at, 1);
  else S.edges.push({ kind, ref: kind === 'edge' ? edgeRef(R.edges[i]) : faceRef(R.faces[i]) });
  showEdgeMarks();
  draw();
  S.panel?.refresh();
  return true;
}
const mm = (v) => String(Math.round(v * 1000) / 1000);
const closedEdge = (e) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1], e.b[2] - e.a[2]) <= 1e-5;
function pickLabel(p) {
  if (p.kind === 'sketch') return sketchCurves().find((c) => c.key === p.key)?.label || t('surf.edges.gone');
  const i = named() ? indexOfPick(p) : -1;
  if (i < 0) return t('surf.edges.gone');
  if (p.kind === 'face') return t('surf.edges.face', { n: edgesOfFace(i).length });
  const e = S.host.regen.edges[i];
  if (e.type === 'circle' && e.circ) return t(closedEdge(e) ? 'surf.edges.circle' : 'surf.edges.arc', { r: mm(e.circ.r) });
  return t(e.type === 'line' ? 'surf.edges.line' : 'surf.edges.curved', { len: mm(e.len) });
}
/** The points the view draws edge `i` with, in order. */
function edgePoints(i) {
  const m = S.host.regen.mesh, P = [];
  if (!m?.edgeSegs || !m.segEdge) return P;
  for (let s = 0; s < m.segEdge.length; s++) {
    if (m.segEdge[s] !== i) continue;
    const a = Array.from(m.edgeSegs.subarray(s * 6, s * 6 + 3)), b = Array.from(m.edgeSegs.subarray(s * 6 + 3, s * 6 + 6));
    if (!P.length) P.push(a);
    P.push(b);
  }
  return P;
}
/**
 * The edges round face `fi`: those named for it whose points are corners of its own triangles (two pieces of a split face share a name,
 * and only this piece's edges are wanted).
 */
function edgesOfFace(fi) {
  const R = S.host.regen, m = R.mesh, name = R.faces[fi].name;
  const list = [];
  R.edges.forEach((e, i) => { if (e.faces.includes(name)) list.push(i); });
  if (!m?.triFace || !list.length) return list;
  const bb = R.stats?.bbox, size = bb ? Math.hypot(...bb.max.map((v, k) => v - bb.min[k])) : 100;
  const cell = Math.max(1e-4, size * 1e-6), key = (x, y, z) => x + ',' + y + ',' + z, have = new Set();
  for (let t3 = 0; t3 < m.triFace.length; t3++) {
    if (m.triFace[t3] !== fi) continue;
    for (let k = 0; k < 3; k++) { const v = m.indices[t3 * 3 + k] * 3; have.add(key(Math.round(m.positions[v] / cell), Math.round(m.positions[v + 1] / cell), Math.round(m.positions[v + 2] / cell))); }
  }
  const on = (p) => {
    const c = p.map((v) => Math.round(v / cell));
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (have.has(key(c[0] + x, c[1] + y, c[2] + z))) return true;
    return false;
  };
  return list.filter((i) => { const P = edgePoints(i); return !P.length || P.filter(on).length * 2 > P.length; });
}
/** One edge of the part as the plain geometry cc-nurbs' curve.edges reads (tools.js). */
function edgeGeometry(i) {
  const e = S.host.regen.edges[i];
  if (e.type === 'line') return { type: 'line', a: [...e.a], b: [...e.b] };
  if (e.type === 'circle' && e.circ) return { type: 'circle', circ: e.circ, a: [...e.a], at: [...e.at], b: [...e.b], closed: closedEdge(e) };
  const points = edgePoints(i);
  return { type: 'curve', points: points.length >= 2 ? points : [e.a, e.at, e.b] };
}
const bodyEdgeHost = {
  picks: () => S.edges.map(pickLabel),
  remove: (i) => { S.edges.splice(i, 1); showEdgeMarks(); draw(); S.panel?.refresh(); },
  done: () => { S.edges = []; showEdgeMarks(); S.panel?.refresh(); },
  sketchCurves: () => sketchCurves().filter((c) => !S.edges.some((p) => p.key === c.key)),   // MW.739
  addSketchCurve: (key) => toggleSketch(key),
  get: () => {
    if (!S.edges.length) return null;
    const curves = S.edges.filter((p) => p.kind === 'sketch').map((p) => {
      const c = sketchCurves().find((x) => x.key === p.key);
      if (!c) throw Object.assign(new Error('gone'), { code: 'surf.edges.gone' });   // i18n-ignore: never shown (the code is worded)
      return { curve: c.curve, name: c.label };
    });
    const solid = S.edges.filter((p) => p.kind !== 'sketch');
    if (!solid.length) return { curves };
    if (!named()) throw Object.assign(new Error('gone'), { code: 'surf.edges.gone' });   // i18n-ignore: never shown (the code is worded)
    const edges = new Set(), faces = [];
    for (const p of solid) {
      const i = indexOfPick(p);
      if (i < 0) throw Object.assign(new Error('gone'), { code: 'surf.edges.gone' });   // i18n-ignore: never shown (the code is worded)
      if (p.kind === 'edge') edges.add(i);
      else faces.push({ flat: S.host.regen.faces[i].type === 'plane', list: edgesOfFace(i) });
    }
    for (const f of faces) for (const i of f.list) edges.delete(i);   // an edge of a picked face is not copied twice
    return { curves, edges: [...edges].map(edgeGeometry), faces: faces.map((f) => ({ flat: f.flat, edges: f.list.map(edgeGeometry) })) };
  },
};

// ---- 0.15 MW.739: the part's reference points and sketch points for Path and Curve through points; sketch curves for Join ----
/** The sketches of the part that are built (they have a frame), with their frames. */
function sketches() {
  const R = S.host?.regen, out = [];
  if (!R?.frames) return out;
  for (const f of S.host.part?.features || []) { const frame = f.type === 'sketch' && f.sketch ? R.frames.get(f.id) : null; if (frame) out.push({ f, frame }); }
  return out;
}
/** [{ p: [x, y, z] mm, label }]: reference points first, then each sketch's points. */
function refPoints() {
  const R = S.host?.regen, out = [];
  const r6 = (v) => Math.round(v * 1e9) / 1e9;
  for (const [id, g] of R?.refGeom || []) {
    if (g.kind !== 'point' || R.results.get(id)?.status !== 'ok') continue;
    const f = (S.host.part.features || []).find((x) => x.id === id);
    if (f) out.push({ p: g.p.map(r6), label: t('nurbs.ui.points.ref_name', { name: f.name }) });
  }
  for (const { f, frame } of sketches()) {
    let n = 0;
    for (const e of f.sketch.entities) {
      if (e.type !== 'point') continue;
      n++;
      if (out.length < 500) out.push({ p: toWorld(frame, e.x, e.y).map(r6), label: t('nurbs.ui.points.sketch_name', { sketch: f.name, n }) });
    }
  }
  return out;
}
/** One sketch entity as a curve of the library, on its plane; null for what is not a curve (or has no size). */
function sketchCurve(sk, e, frame) {
  const W = (q) => toWorld(frame, q[0], q[1]);
  const P = (id) => pointXY(sk, id);
  if (e.type === 'line') { const a = P(e.p1), b = P(e.p2); return a && b && Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-9 ? N.curve.line(W(a), W(b)) : null; }
  if (e.type === 'circle') { const c = P(e.c); return c && e.r > 0 ? N.curve.arc(W(c), frame.x, frame.y, e.r, 0, 2 * Math.PI) : null; }
  if (e.type === 'arc') {
    const c = P(e.c), a = P(e.s), b = P(e.e);
    if (!c || !a || !b) return null;
    const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
    let a1 = Math.atan2(b[1] - c[1], b[0] - c[0]);
    if (a1 <= a0) a1 += 2 * Math.PI;
    return N.curve.arc(W(c), frame.x, frame.y, Math.hypot(a[0] - c[0], a[1] - c[1]), a0, a1);
  }
  if (e.type !== 'spline' && e.type !== 'ellipse' && e.type !== 'conic') return null;
  const bs = splineCurve(sk, e), [lo, hi] = SP.domain(bs), c = SP.segment(bs, lo, hi);   // clamped, whatever it was
  return N.curve.cleanCurve({ deg: c.deg, knots: c.knots, cvs: c.poles.map(W), w: c.w || null });
}
/** [{ key, curve, label }] of every curve drawn in the part's sketches (construction lines left out). */
function sketchCurves() {
  const out = [];
  for (const { f, frame } of sketches()) {
    const n = {};
    for (const e of f.sketch.entities) {
      if (e.type === 'point' || e.construction) continue;
      let curve;
      try { curve = sketchCurve(f.sketch, e, frame); } catch { curve = null; }
      if (!curve) continue;
      n[e.type] = (n[e.type] || 0) + 1;
      out.push({ key: f.id + '/' + e.id, curve, label: t('nurbs.ui.join.sketch_name', { sketch: f.name, kind: t('nurbs.ui.join.kind.' + e.type), n: n[e.type] }) });
    }
  }
  return out;
}
function toggleSketch(key) {
  S.edgesFor = S.session.cmd;
  const at = S.edges.findIndex((p) => p.key === key);
  if (at >= 0) S.edges.splice(at, 1); else S.edges.push({ kind: 'sketch', key });
  draw();
  S.panel?.refresh();
}
const pointsHint = () => (S.session?.cmd === 'surface.points' ? 'nurbs.ui.scatter.pick_hint' : 'nurbs.ui.points.hint');   // MW.1390
const wantsNamedPoints = () => !!(S.points || (S.session.cmd === 'curve.path' || S.session.cmd === 'curve.points' || S.session.cmd === 'surface.points'));   // MW.1390
/** What can be taken, drawn over the part while a command asks for it. */
function drawHints() {
  if (!S.hints) return;
  for (const o of [...S.hints.children]) { S.hints.remove(o); o.geometry.dispose(); o.material.dispose(); }
  if (!S.session) return;
  if (S.session.cmd === 'curve.join') {
    for (const c of sketchCurves()) {
      const on = S.edges.some((p) => p.key === c.key);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(N.curve.tessellate(c.curve, { tol: 0.02 }).points.map((p) => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color: on ? 0xff8c00 : 0x7a7a7a, depthTest: false }));
      line.renderOrder = 9; line.userData.sketch = c.key;
      S.hints.add(line);
    }
  }
  if (wantsNamedPoints()) {
    const list = refPoints();
    if (!list.length) return;
    const dots = new THREE.Points(new THREE.BufferGeometry().setFromPoints(list.map((q) => new THREE.Vector3(...q.p))), new THREE.PointsMaterial({ color: 0x1f6feb, size: 8, sizeAttenuation: false, depthTest: false }));
    dots.renderOrder = 10;
    S.hints.add(dots);
  }
}
/** Where a point of the model shows on the canvas (CSS pixels from its corner), or null behind the camera. */
function onScreen(host, p) {
  const r = host.view.canvas.getBoundingClientRect();
  const v = new THREE.Vector3(p[0], p[1], p[2]).project(host.view.camera);
  return v.z > 1 ? null : [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height];
}
const clickAt = (host, ev) => { const r = host.view.canvas.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
/** The named point within 10 px of the click, the nearest. */
function namedPointAt(host, ev) {
  const [x, y] = clickAt(host, ev);
  let best = null, d = 10;
  for (const q of refPoints()) { const s = onScreen(host, q.p); if (!s) continue; const k = Math.hypot(s[0] - x, s[1] - y); if (k < d) { d = k; best = q; } }
  return best;
}
/** The key of the sketch curve within 7 px of the click, the nearest. */
function sketchAt(host, ev) {
  const at = clickAt(host, ev);
  let best = null, d = 7;
  for (const c of sketchCurves()) {
    const P = N.curve.tessellate(c.curve, { tol: 0.02 }).points.map((p) => onScreen(host, p));
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1];
      if (!a || !b) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      const u = l2 > 0 ? Math.max(0, Math.min(1, ((at[0] - a[0]) * dx + (at[1] - a[1]) * dy) / l2)) : 0;
      const k = Math.hypot(a[0] + u * dx - at[0], a[1] + u * dy - at[1]);
      if (k < d) { d = k; best = c.key; }
    }
  }
  return best;
}

// ---- 0.15 MW.755: Curve on surface — clicks give places (u, v) on one surface; the points of a finished curve are dragged along it ----
const onSurfaceCmd = () => S.session?.cmd === 'curve.onSurface';
/** The surface a draft or a finished curve lies on: { geom, trim } or null. */
function onGeom(target) {
  if (!target) return null;
  if (target.face) return { geom: target.face.surface, trim: target.face.trim || null };
  const it = N.doc.item(S.session.doc, target.surface);
  return it && it.kind === 'surface' ? { geom: it.surface, trim: it.trim || null } : null;
}
/** The first place the line of sight meets the surface: { u, v, point } or null. */
function sightHit(host, ev, g, mesh = null) {
  const r = rayAt(host, ev).ray;
  const hits = N.project.rayHit(g.geom, r.origin.toArray(), r.direction.toArray(), null, { trim: g.trim, mesh });
  const h = hits.find((x) => x.t >= 0) || hits[hits.length - 1];
  return h ? { u: h.u, v: h.v, point: h.point } : null;
}
/** The handles that can be taken now: the draft's points, or those of every shown curve drawn on a surface. */
function handles() {
  const s = S.session;
  if (!s) return [];
  if (onSurfaceCmd()) {
    const g = onGeom(s.onSurf);
    return g ? s.onSurf.uv.map((q, i) => ({ draft: true, index: i, target: s.onSurf, g, p: N.surface.point(g.geom, q[0], q[1]) })) : [];
  }
  if (s.cmd) return [];
  const out = [];
  for (const it of s.doc.items) {
    if (it.kind !== 'curve' || N.doc.itemHidden(s.doc, it) || !it.on?.uv) continue;
    const target = { surface: it.on.surface }, g = onGeom(target);
    if (g) it.on.uv.forEach((q, i) => out.push({ draft: false, id: it.id, index: i, target, g, p: N.surface.point(g.geom, q[0], q[1]) }));
  }
  return out;
}
function handleAt(host, ev) {
  const [x, y] = clickAt(host, ev);
  let best = null, d = 9;
  for (const h of handles()) { const at = onScreen(host, h.p); if (!at) continue; const k = Math.hypot(at[0] - x, at[1] - y); if (k < d) { d = k; best = h; } }
  return best;
}
/** The curve the command would make with these places (nothing is kept): { curve } or { error }. */
function previewOf(args) {
  try {
    const r = N.tools.run(S.session.doc, 'curve.onSurface', args);
    return { curve: N.doc.item(r.doc, r.ids[0]).curve };
  } catch (e) { return { error: e && e.code ? t(e.code, e.vars || {}) : String(e?.message || e) }; }
}
function drawOnSurface() {
  if (!S.hints || !S.session) return;
  const line = (points, color) => { const o = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color, depthTest: false })); o.renderOrder = 11; o.userData.onPreview = true; S.hints.add(o); };
  const s = S.session, D = S.drag;
  // the curve as it will be: the draft, or the one whose point is being dragged
  let args = null;
  if (D && !D.handle.draft) { const on = N.doc.item(s.doc, D.handle.id)?.on; if (on) args = { ...on, uv: on.uv.map((q, i) => (i === D.handle.index ? D.uv : q)), curve: D.handle.id }; }
  else if (onSurfaceCmd() && s.onSurf && s.onSurf.uv.length >= (s.opts.closed ? 3 : 2)) args = { ...s.opts, ...s.onSurf, uv: D ? s.onSurf.uv.map((q, i) => (i === D.handle.index ? D.uv : q)) : s.onSurf.uv, ...(s.opts.closed ? { startTo: '', endTo: '' } : {}) };
  S.preview = null;
  if (args) {
    const r = previewOf(args);
    if (r.curve) { S.preview = r.curve; line(N.curve.tessellate(r.curve, { tol: 0.02 }).points, 0xff8c00); }
    else if (S.said !== r.error) { S.said = r.error; S.host.status(r.error, true); }
    if (r.curve) S.said = null;
  }
  const list = handles();
  if (list.length) {
    const pts = list.map((h) => (D && h.draft === D.handle.draft && h.id === D.handle.id && h.index === D.handle.index ? N.surface.point(h.g.geom, D.uv[0], D.uv[1]) : h.p));
    const dots = new THREE.Points(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))), new THREE.PointsMaterial({ color: 0xff8c00, size: 9, sizeAttenuation: false, depthTest: false }));
    dots.renderOrder = 12; dots.userData.onHandles = pts.length;
    S.hints.add(dots);
  }
}
/** A click while the command waits: a place on the surface the curve is on; the first click chooses the surface (or a part face). */
function placePoint(host, ev) {
  const s = S.session, have = s.onSurf;
  if (have && have.uv.length >= 3) {   // the first point again closes the curve
    const at = onScreen(host, N.surface.point(onGeom(have).geom, have.uv[0][0], have.uv[0][1])), c = clickAt(host, ev);
    if (at && Math.hypot(at[0] - c[0], at[1] - c[1]) <= 9) { s.setOption('closed', 'true'); return; }
  }
  let target = have, uv = null;
  if (have) { const h = sightHit(host, ev, onGeom(have)); if (!h) { host.status(t('nurbs.ui.onsurf.no_surface'), true); return; } uv = [h.u, h.v]; }
  else {
    const item = S.display.pick(rayAt(host, ev)), eye = host.view.camera.position;
    const itemKind = item && N.doc.item(s.doc, item.id)?.kind;
    const part = host.view.pickAt(ev.clientX, ev.clientY, { planes: false, edges: false });
    const surfHit = itemKind === 'surface' ? sightHit(host, ev, onGeom({ surface: item.id })) : null;
    const partHit = part && part.kind === 'face' && !part.inst && part.face !== undefined && part.face >= 0 ? part : null;
    const at = partHit && partHit.point;   // the place clicked on the part's own face
    const dist = (p) => Math.hypot(p[0] - eye.x, p[1] - eye.y, p[2] - eye.z);
    if (surfHit && (!partHit || dist(surfHit.point) <= dist(at) + 0.05)) { target = { surface: item.id }; uv = [surfHit.u, surfHit.v]; }
    else if (partHit) {
      const made = faceSurface(N, host.regen, partHit.face, at);
      if (!made) { host.status(t('nurbs.ui.onsurf.no_face'), true); return; }
      let n = 1;
      while (s.doc.items.some((i) => i.name === t('nurbs.ui.onsurf.face_name', { n }))) n++;
      target = { face: { ...made, name: t('nurbs.ui.onsurf.face_name', { n }) } };
      const r = N.surface.closestPoint(made.surface, at);
      uv = [r.u, r.v];
    } else { host.status(t('nurbs.ui.onsurf.miss'), true); return; }
  }
  const g = onGeom(target), list = [...(have ? have.uv : []), uv];
  s.setOnSurface(target.face ? { face: target.face } : { surface: target.surface }, list, list.map((q) => N.surface.point(g.geom, q[0], q[1])));
}
function setDraft(uv) {
  const s = S.session, have = s.onSurf, g = onGeom(have);
  s.setOnSurface(have.face ? { face: have.face } : { surface: have.surface }, uv, uv.map((q) => N.surface.point(g.geom, q[0], q[1])));
}
function dragStart(host, ev, handle) {
  S.drag = { handle, uv: handle.draft ? S.session.onSurf.uv[handle.index].slice() : N.doc.item(S.session.doc, handle.id).on.uv[handle.index].slice(), moved: false, at: clickAt(host, ev), mesh: N.project.seedMesh(handle.g.geom) };
  const controls = host.view.controls, was = controls?.enabled;
  if (controls) controls.enabled = false;
  const move = (e) => {
    const D = S.drag;
    if (!D) return;
    const c = clickAt(host, e);
    if (!D.moved && Math.hypot(c[0] - D.at[0], c[1] - D.at[1]) < 3) return;
    D.moved = true;
    const h = sightHit(host, e, handle.g, D.mesh);
    if (!h) return;   // off the surface: the point stays at its last place on it
    D.uv = [h.u, h.v];
    draw();
  };
  const up = () => {
    window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true);
    if (controls) controls.enabled = was;
    const D = S.drag;
    S.drag = null; S.said = null;
    if (!D) return;
    if (!D.moved) { if (handle.draft && handle.index === 0 && S.session.onSurf?.uv.length >= 3) S.session.setOption('closed', 'true'); else draw(); return; }
    if (handle.draft) { setDraft(S.session.onSurf.uv.map((q, i) => (i === handle.index ? D.uv : q))); return; }
    const r = S.session.moveOnPoint(handle.id, handle.index, D.uv, t('nurbs.cmd.curve_on_surface'));
    if (!r.ok) { draw(); host.status(t(r.error.key, r.error.vars), true); } else host.status(t('nurbs.ui.onsurf.moved'), true);
  };
  window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
}
/** While the command waits, a press that does not turn the view is a click: the point is placed on release. */
function clickToPlace(host, ev) {
  const x = ev.clientX, y = ev.clientY;
  const up = (e) => {
    window.removeEventListener('pointerup', up, true);
    if (!onSurfaceCmd() || Math.hypot(e.clientX - x, e.clientY - y) > 4) return;
    placePoint(host, e);
  };
  window.addEventListener('pointerup', up, true);
}
const onSurfaceHost = { drop: () => { const have = S.session.onSurf; if (have?.uv.length) setDraft(have.uv.slice(0, -1)); } };

// ---- picking: a curve / surface / edge / end for a command, or points on the part or the ground ----
const ray = new THREE.Raycaster();
function rayAt(host, ev) {
  const v = host.view, r = v.canvas.getBoundingClientRect();
  const at = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  if (v.setRay) v.setRay(ray, at); else ray.setFromCamera(at, v.camera);   // 0.17 ORS4.33
  return ray;
}
function pointAt(host, ev) {
  const rc = rayAt(host, ev);
  const hit = rc.intersectObjects(host.view.root ? [host.view.root] : [], true)[0];
  if (hit) return hit.point.toArray();
  const g = new THREE.Vector3();
  return rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), g) ? g.toArray() : null;
}
function onDown(ev) {
  const host = S.host;
  if (!host || ev.button !== 0) return;
  if (!S.points && !S.session.cmd && polePress(ev, {   // MW.772: the handle's arrows and the control points of a shown net
    session: S.session, display: S.display, project: poleProject, at: (e) => clickAt(host, e), label: t('nurbs.cmd.move_poles'),
    hold: (on) => { const c = host.view.controls; if (c) c.enabled = !on; }, preview: (doc) => draw(doc), moved: (r) => S.panel?.poleMoved(r) })) return;
  if (!S.points) {   // MW.755: a point of a curve on a surface is taken and dragged; else, in that command, a click places one
    const h = handleAt(host, ev);
    if (h) { ev.stopPropagation(); ev.preventDefault(); dragStart(host, ev, h); return; }
    if (onSurfaceCmd()) { clickToPlace(host, ev); return; }
  }
  if (S.points) {
    ev.stopPropagation(); ev.preventDefault();
    const named1 = namedPointAt(host, ev);   // MW.739: a reference point or sketch point under the click is taken exactly
    const corner = named1 ? null : host.view.vertexAt?.(ev.clientX, ev.clientY);   // MW.1633: a corner of the part under the click is taken exactly
    const p = named1 ? named1.p : corner ? corner.p : pointAt(host, ev);
    if (!p) return;
    const last = S.points.pts[S.points.pts.length - 1];
    if (ev.detail >= 2 || (last && Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) < 1e-9)) { finishPoints(); return; }
    S.points.pts.push(named1 ? p.slice() : p.map((v) => Math.round(v * 1e6) / 1e6));
    host.status((named1 ? t('nurbs.ui.points.snap', { name: named1.label }) + ' ' : '') + t(pointsHint(), { n: S.points.pts.length }), true);
    if (S.points.max && S.points.pts.length >= S.points.max) finishPoints();
    return;
  }
  if (!S.collecting) {
    // MW.1694: nothing else took the press: a drag from here boxes control points (a click without a drag stays the view's)
    if (!S.session.cmd) {
      const c = host.view.controls; let was = true;
      boxPress(ev, { session: S.session, display: S.display, project: poleProject, at: (e) => clickAt(host, e), box: host.view.canvas, listed: () => !!host.view.clarifyHolding?.(),
        hold: (on) => { if (!c) return; if (on) { was = c.enabled; c.enabled = false; } else c.enabled = was; } });
    }
    return;
  }
  if (S.session.wantsTarget) { ev.stopPropagation(); ev.preventDefault(); pickTarget(host, ev); return; }   // MW.1624
  ray.params.Line = { threshold: 2 };
  let hit = S.display.pick(rayAt(host, ev), { skip: S.session.pickSkip });
  // MW.259: a curve already there never blocks the edge under it; MW.739: and for Join a surface never does
  if (hit && ((S.session.cmd === 'curve.edges' && N.doc.item(S.session.doc, hit.id)?.kind !== 'surface') || (S.session.cmd === 'curve.join' && N.doc.item(S.session.doc, hit.id)?.kind !== 'curve'))) hit = null;
  if (!hit) {
    const key = S.session.cmd === 'curve.join' ? sketchAt(host, ev) : null;
    if (key) { ev.stopPropagation(); ev.preventDefault(); toggleSketch(key); }
    return;
  }
  ev.stopPropagation(); ev.preventDefault();
  if (!S.session.pick(hit) && !S.session.pick({ id: hit.id })) host.status(t('nurbs.ui.pick.miss'));
}
/** MW.1624: Extend surface, Up to: the click names what the edge goes to: a surface or curve of the set, or a face, body or plane of the part. */
function pickTarget(host, ev) {
  const s = S.session, skip = s.pickSkip;
  ray.params.Line = { threshold: 2 };
  const item = S.display.pick(rayAt(host, ev), { skip }), it = item && N.doc.item(s.doc, item.id);
  const eye = host.view.camera.position, dist = (p) => Math.hypot(p[0] - eye.x, p[1] - eye.y, p[2] - eye.z);
  const part = host.view.pickAt(ev.clientX, ev.clientY, { edges: false });
  const face = part && part.kind === 'face' && !part.inst ? part : null;
  if (it) {
    const hit = it.kind === 'surface' && face ? sightHit(host, ev, onGeom({ surface: it.id })) : null;
    if (!face || it.kind === 'curve' || (hit && dist(hit.point) <= dist(face.point) + 0.05)) { if (!s.pick({ id: it.id })) host.status(t('nurbs.ui.pick.miss'), true); return; }
  }
  const give = (name, target) => { s.pick({ id: '@host', name, target }); };
  if (face) {
    const R = host.regen, fi = face.face;
    if (fi === undefined || fi < 0 || !R?.faces?.[fi]) { host.status(t('nurbs.err.extend_mesh'), true); return; }
    const body = R.faceBody ? R.faceBody[fi] : null;
    const list = S.wholeBody ? R.faces.map((_, i) => i).filter((i) => !R.faceBody || R.faceBody[i] === body) : [fi];
    if (list.length > 400) { host.status(t('nurbs.ui.onsurf.no_face'), true); return; }
    const surfaces = list.map((i) => faceSurface(N, R, i, face.point));
    if (surfaces.some((x) => !x)) { host.status(t('nurbs.ui.onsurf.no_face'), true); return; }
    give(t(S.wholeBody ? 'nurbs.ui.extend.body' : 'nurbs.ui.extend.face'), { surfaces });
    return;
  }
  if (part && part.kind === 'plane' && BASE_PLANES[part.name]) { const f = BASE_PLANES[part.name]; give(String(PLANE_NAMES[part.name] || t('nurbs.ui.extend.plane')), { plane: { o: f.o.slice(), n: f.n.slice() } }); return; }
  const g = part && part.kind === 'ref' ? host.regen?.refGeom?.get(part.id) : null;
  if (g && g.kind === 'plane') { give(host.part.features.find((f) => f.id === part.id)?.name || t('nurbs.ui.extend.plane'), { plane: { o: Array.from(g.frame.o), n: Array.from(g.frame.n) } }); return; }
  host.status(t('nurbs.ui.pick.miss'), true);
}
/** MW.1624: the panel's extra row under Up to: a click on a face may take its whole body. */
const targetRow = { row: (h) => h('label', { class: 'nui-check' }, h('input', { type: 'checkbox', checked: !!S.wholeBody, data: { nurbsWholeBody: '' }, onchange: (e) => { S.wholeBody = e.target.checked; } }), ' ', t('nurbs.ui.extend.whole_body')) };
function finishPoints(cancel = false) {
  const pp = S.points; S.points = null;
  if (pp) pp.done(cancel ? null : pp.pts);
}

function enter(host) {
  ensure(host);
  host.view.setOverlay('surfaces', S.top);
  fromPart(host);
  S.onDown = onDown;
  host.view.canvas.addEventListener('pointerdown', S.onDown, true);
  S.onCam = () => { const zebra = S.display.view(host.view.camera.position.toArray()); S.display.fitHandle(poleProject); if (zebra || S.display.handle) host.view.render(); };
  host.view.controls?.addEventListener('change', S.onCam);
  draw();
}
function exit(host) {
  finishPoints(true);
  if (S.seeBefore !== undefined) { if (host.view.displayStyle === 'see') displayStyle(host, S.seeBefore); S.seeBefore = undefined; }   // 0.16 MW.1328
  if (S.onDown) host.view.canvas.removeEventListener('pointerdown', S.onDown, true);
  if (S.onCam) host.view.controls?.removeEventListener('change', S.onCam);
  S.collecting = false;
  S.edges = [];
  S.drag = null;
}

function renderPanel(host, box) {
  ensure(host);
  if (takeKept(host.part)) draw();   // MW.1749
  S.panel?.dispose?.();
  { const X = xs(); if (X) X.startSurfaces = (cmd) => { if (!S.session || S.host?.workspace !== 'surfaces') return false; const ok = S.session.start(cmd); S.host.renderPanel?.(); return ok; }; }
  S.panel = mountSurfacesPanel(box, {
    t: tx, poles: true, restartable: true, session: S.session, get view() { return { ...S.view, ...CBV.cleanView(host.part?.combView) }; },   // 0.14 MW.535: tooth length and density are the part's, shared with the sketch comb
    setView: (v) => { S.view = { mode: ['shaded', 'zebra', 'curvature'].includes(v.mode) ? v.mode : 'shaded', cvs: !!v.cvs, comb: !!v.comb, iso: [0, 4, 8, 16, 32].includes(v.iso) ? v.iso : 0, net: v.net && typeof v.net === 'object' ? v.net : null }; { const cv = CBV.cleanView(v), was = CBV.cleanView(host.part?.combView); if (host.part && (cv.len !== was.len || cv.dens !== was.dens)) { host.part.combView = cv; host.markDirty?.(); } } draw(); if (!v.live) S.panel?.refresh(); },   // 0.13 ORS4.37 (model-13): the curvature comb and the isocurves
    viewDir: () => S.host.view.camera.getWorldDirection(new THREE.Vector3()).toArray(),   // 0.14 MW.409: Project curve along the view
    collecting: (on) => { if (on !== S.collecting) { S.collecting = on; if (on) host.status(t(S.session.cmd === 'curve.edges' ? 'surf.edges.hint' : S.session.cmd === 'curve.join' ? 'nurbs.ui.join.hint' : 'nurbs.ui.pick.hint'), true); } },
    refPoints,   // MW.739
    pickPoints: (max = 0) => new Promise((resolve) => { finishPoints(true); S.points = { pts: [], done: resolve, max }; draw(); host.status(t(pointsHint(), { n: 0 }), true); }),
    save: (name, text, type) => host.downloadBlob(name, new Blob([/\.(step|stp)$/i.test(name) ? inStepUnit(text, host.part, { exact: true }) : text], { type: type || 'application/octet-stream' }), type),   // MW.1740: exact, Import… reads it back
    open: (exts) => host.openText?.([{ description: exts.join(' '), extensions: exts }]),   // i18n-ignore: file extensions
    exact: async (file) => { const [X, C] = await Promise.all([import('./convert/exact.js'), import('./convert/cue.js')]); return X.exactFromEngine(file, { t: tx, cue: () => C.openCue({ t: tx, module: X.exactKind(file.name) === 'step' ? 'step' : 'iges' }) }); },   // MW.1210: an IGES or STEP file our own readers cannot take whole is read with exact surfaces (conversion engine, then our STEP reader)
    threedm: async (file) => (await import('./exact-3dm.js')).exactFrom3dm(N, file),   // MW.947: Import takes a .3dm's curves and surfaces
    threedmOut: async (objects, userText, layers) => (await import('./3dm/write.js')).write3dm({ application: 'PartCraft', objects, userText, layers }),   // MW.948 (layers: MW.1742)
    base: () => String(host.part?.name || 'part').replace(/[^A-Za-z0-9 _-]/g, '').trim() || 'part',
    print: (text) => host.status(text), range: () => S.display.range(), combReport: () => S.display.combReport(),
    manifold: async () => { if (!host.manifold) throw new Error('manifold'); return host.manifold; },   // i18n-ignore: never shown (the panel words it)
    bake: { label: t('nurbs.ui.solid.bake_pc'), run: (id) => bakeDialog(host, id) },
    groups: () => { const X = xs(); return X && X.surfaces.groups ? X.surfaces.groups() : []; },   // 0.12: the Exact Solids add-on's buttons (Chamfer edges, Shell)
    edges: bodyEdgeHost,   // MW.259: Curve from edges on the part's own edges and faces
    onSurface: onSurfaceHost,   // MW.755: Curve on surface and Offset along surface
    targets: targetRow,   // MW.1624
    keptBox: (move, set, label) => keptBox(host, move, set, label),   // MW.1749: a formula for a kept move's distance
    moveFormula: (text) => newDistance(host.part, text, S.stash),   // and for the distance of the next move
    netState: (S.net ||= { sel: null, tol: 0.001, check: null }),   // MW.1749: the Control net card's choice outlives a redraw of the panel
    // 0.9 SU.1082: the part's built mesh (mm, Y up as drawn, the same space as the surfaces) is the scan to fit planes, cylinders and free-form patches to
    cloud: (map, tol) => { S.display.setCloud(map, tol); host.view.render(); },   // the scan fit's deviation map (0.9 round 2)
    scan: { get: () => { const m = host.regen?.mesh; return m && m.indices && m.indices.length >= 3 ? { positions: m.positions, indices: m.indices } : null; } },
  });
  queueMicrotask(() => follow?.(host));   // 0.16 MW.1328
  return t('surf.ws.heading');
}

/** 0.16 MW.1328: Midsurface follows the part: called when the workspace shows and after a build while it shows. */
let follow = null;
export function onFollow(fn) { follow = fn; }
/**
 * 0.16 MW.1328: the midsurface's faces as one group (a surface body) in one step of the panel's session; the faces of the body it
 * replaces (oldIds) go. list = [{ surface, trim, name }]; the caller shows the Surfaces workspace first. → the new ids.
 */
export function putMidsurface(host, list, oldIds, name, label) {
  ensure(host);
  S.host = host;
  let d = S.session.doc;
  for (const id of oldIds) if (N.doc.item(d, id)) d = N.doc.remove(d, id);
  const ids = [];
  for (const s of list) {
    const r = N.doc.add(d, 'surface', s.surface, { name: s.name }); d = r.doc; ids.push(r.id);
    if (s.trim) d = N.doc.setTrim(d, r.id, s.trim);
  }
  const used = new Set([...d.items.map((i) => i.id), ...N.solid.solids(d).map((b) => b.id)]);
  let n = 1;
  while (used.has('b' + n)) n++;
  d = N.doc.cleanDoc({ ...d, solids: [...N.solid.solids(d), { id: 'b' + n, name, faces: ids }] });
  S.session.push(d, label);
  // the surface lies inside the walls: the part is shown see-through until the person leaves Surfaces (the status line says so)
  if (S.seeBefore === undefined && host.view.displayStyle !== 'see') { S.seeBefore = host.view.displayStyle || 'shaded'; displayStyle(host, 'see'); }
  return ids;
}
function displayStyle(host, style) {
  host.view.setDisplayStyle(style);
  for (const b of document.querySelectorAll('[data-cmd^="view-style-"]')) b.setAttribute('aria-checked', String(b.dataset.cmd === 'view-style-' + style));
}

/** The open part changed (opened, New, undo of a study): read its patch set again while the workspace shows. */
export function partChanged(host) { if (S.session && host.workspace === 'surfaces') { S.edges = []; fromPart(host); draw(); S.panel?.refresh(); } }
/**
 * 0.9 DC.54: SuperCad Studio's Surfaces panel sends its patch set here and brings ours back (window.partcraft.surfaces). The set is in this app's own
 * space (mm, Y up as drawn; Super turns its Z-up set a quarter turn before it calls). `receive` adds it as ONE import step of the panel's session
 * (the panel's Undo takes it out) and keeps it in the part's study like any edit; the caller (window.partcraft.surfaces) shows the Surfaces workspace first, because the
 * session's history is only kept while that workspace shows. `snapshot` is the part's current patch set (cleaned), or null.
 */
export function receive(host, other, label) {
  ensure(host);
  if (host.workspace !== 'surfaces') fromPart(host);
  return S.session.importDoc(other, label);
}
/**
 * MW.1050: the part's picked edges (stable references, no second click) become one curve and a surface stands on it, as ONE step of the panel's own undo list.
 * o = { refs: [edge references], kind: 'extrude' | 'revolve', dir: [x, y, z] mm (the extrusion, its length is the distance), label }.
 * Revolve takes the one straight edge that does not chain with the others as its axis; no such edge: nothing is made.
 * The edges must make one curve (they chain end to end); more than one: nothing is made, the answer says how many. → { ok } | { ok: false, error: { key, vars } }
 */
export function fromEdges(host, o) {
  ensure(host);
  S.host = host;
  if (host.workspace !== 'surfaces') fromPart(host);
  const R = host.regen;
  if (!R?.edges || !named()) return { ok: false, error: { key: 'surf.edges.gone' } };
  const idx = (o.refs || []).map((r) => findEdge(R.edges, r));
  if (!idx.length || idx.some((i) => i < 0)) return { ok: false, error: { key: 'surf.edges.gone' } };
  const run = (doc, cmd, args, geos) => N.tools.run(doc, cmd, args, geos ? { ...S.session.env, edges: { edges: geos } } : S.session.env);
  const count = (list) => { try { return run(S.session.doc, 'curve.edges', { tol: 0.01 }, list.map(edgeGeometry)).ids.length; } catch { return 0; } };
  try {
    let use = idx, axis = null;
    if (o.kind === 'revolve') {
      const all = count(idx), cand = idx.filter((i) => R.edges[i].type === 'line' && idx.length > 1 && all === 2 && count(idx.filter((k) => k !== i)) === 1);
      if (cand.length !== 1) return { ok: false, error: { key: 'app.edge.axis_needed_surface' } };
      axis = R.edges[cand[0]]; use = idx.filter((k) => k !== cand[0]);
    }
    const r1 = run(S.session.doc, 'curve.edges', { tol: 0.01 }, use.map(edgeGeometry));
    if (r1.ids.length !== 1) return { ok: false, error: { key: 'app.edge.curves_left', vars: { n: r1.ids.length } } };
    let r2;
    if (o.kind === 'revolve') {
      const d = [0, 1, 2].map((k) => axis.b[k] - axis.a[k]), l = Math.hypot(...d) || 1;
      r2 = run(r1.doc, 'surface.revolve', { curves: [r1.ids[0]], origin: [...axis.a], axis: d.map((v) => v / l), angle: 360 });
    } else r2 = run(r1.doc, 'surface.extrude', { curves: [r1.ids[0]], dir: o.dir });
    S.session.push(r2.doc, o.label || 'surface');
    return { ok: true, curve: r1.ids[0], surface: r2.ids[0] };
  } catch (e) {
    if (e && typeof e.code === 'string') return { ok: false, error: { key: e.code, vars: e.vars || {} } };
    return { ok: false, error: { key: 'nurbs.ui.err.failed', vars: { error: String(e && e.message || e) } } };
  }
}
/** 0.16 MW.1374: the patch set as Check geometry's Join leaves it, as ONE step of the panel's undo list. */
export function replaceDoc(host, doc, label) {
  ensure(host);
  if (host.workspace !== 'surfaces') fromPart(host);
  S.session.push(N.doc.cleanDoc(doc), label);
  draw();
}
export function snapshot(host) {
  if (S.session && host.workspace === 'surfaces') return JSON.parse(N.doc.toJSON(S.session.doc));
  const j = host.part?.studies?.[KEY];
  return j && typeof j === 'object' ? JSON.parse(N.doc.toJSON(N.doc.fromJSON(JSON.stringify(j)))) : null;
}
/** 0.15: the curves shown in the workspace, for Measure: [{ id, name, pts, length }]; the length is the curve's own, not its chords'. */
const measured = new WeakMap();
export function measureCurves() {
  const out = [];
  for (const it of S.session?.doc.items || []) {
    if (it.kind !== 'curve' || N.doc.itemHidden(S.session.doc, it)) continue;
    let m = measured.get(it.curve);
    if (!m) {
      const c = it.curve;
      m = { pts: c.deg === 1 && !c.w ? c.cvs : N.curve.tessellate(c, { tol: 0.005 }).points, length: N.curve.arcLength(c) };
      measured.set(c, m);
    }
    out.push({ id: it.id, name: it.name || it.id, pts: m.pts, length: m.length, space: true });
  }
  return out;
}
export const _state = S;   // tests

const TB = { 'surfaces-curve': 'curve.points', 'surfaces-loft': 'surface.loft', 'surfaces-sweep': 'surface.sweep1', 'surfaces-match': 'surface.match' };
const ws = registerWorkspace({
  id: 'surfaces', label: 'surf.ws.label', icon: 'bezier', blurb: 'surf.ws.blurb',
  groups: [{ label: 'surf.tb.group', items: [
    { cmd: 'surfaces-curve', icon: 'bezier2', label: 'surf.tb.curve', title: 'surf.tb.curve.title' },
    { cmd: 'surfaces-loft', icon: 'layers', label: 'surf.tb.loft', title: 'surf.tb.loft.title' },
    { cmd: 'surfaces-sweep', icon: 'bezier', label: 'surf.tb.sweep', title: 'surf.tb.sweep.title' },
    { cmd: 'surfaces-match', icon: 'link-45deg', label: 'surf.tb.match', title: 'surf.tb.match.title' },
    { cmd: 'surfaces-zebra', icon: 'reception-4', label: 'surf.tb.zebra', title: 'surf.tb.zebra.title' },
    { cmd: 'surfaces-fair', icon: 'activity', label: 'surf.tb.fair', title: 'surf.tb.fair.title' },   // 0.8 EG.26
    { cmd: 'surfaces-float', icon: 'water', label: 'surf.tb.float', title: 'surf.tb.float.title' },   // 0.8 EG.26 (D7.45)
    { cmd: 'surfaces-bake', icon: 'box-arrow-in-down', label: 'nurbs.ui.tb.bake', title: 'nurbs.ui.tb.bake.title' },   // 0.9 DC.54
    { cmd: 'surfaces-mesh', icon: 'boxes', label: 'meshsolid.cmd', title: 'meshsolid.cmd.title' },   // MW.941
  ] }],
  enter, exit, renderPanel,
  command(cmd, host) {
    ensure(host);
    if (TB[cmd]) { if (S.session.cmd === TB[cmd]) S.session.cancel(); else S.session.start(TB[cmd]); host.renderPanel(); return true; }
    if (cmd === 'surfaces-fair') { fairDialog(host); return true; }
    if (cmd === 'surfaces-float') { floatDialog(host); return true; }
    if (cmd === 'surfaces-bake') { bakeDialog(host); return true; }
    if (cmd === 'surfaces-mesh') { meshSolidDialog(host); return true; }
    if (cmd === 'surfaces-zebra') { S.view = { ...S.view, mode: S.view.mode === 'zebra' ? 'shaded' : 'zebra' }; draw(); host.renderPanel(); return true; }
    return false;
  },
  keydown(ev) {
    if (S.points && ev.key === 'Enter') { finishPoints(); return true; }
    if (onSurfaceCmd() && ev.key === 'Enter') { const b = document.querySelector('[data-nurbs-panel] [data-nurbs-run]'); if (b && !b.disabled) { b.click(); return true; } }   // MW.755
    if (S.points && ev.key === 'Escape') { finishPoints(true); return true; }
    return false;
  },
  rebuilt(host) { const h = host || S.host, moved = h ? takeKept(h.part) : false; draw(); showEdgeMarks(); if (moved) S.panel?.refresh(); if (h) queueMicrotask(() => follow?.(h)); },
  onPick(h) { if (collectingEdges()) togglePick(h); },   // MW.259
  onHover(h, host) { host.view.setHover(collectingEdges() && h && (h.kind === 'face' ? h.face !== undefined : h.edge !== undefined) ? (h.kind === 'edge' ? { kind: 'edges', edges: [h.edge] } : h) : null); },
});
// words when shown, never at import (the keys pass registerWorkspace's checks first)
const lazy = (o, f) => { const key = o[f]; Object.defineProperty(o, f, { get: () => t(key), enumerable: true, configurable: true }); };
lazy(ws, 'label'); lazy(ws, 'blurb');
for (const g of ws.groups) { lazy(g, 'label'); for (const it of g.items) { lazy(it, 'label'); lazy(it, 'title'); } }
