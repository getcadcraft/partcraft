/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — every word a person reads comes from the add-on (api.t) or the app's language file. */
/**
 * partcraft-api.js — PartCraft's add-on API 1.0 and its own add-on loader (0.5 AO.7; docs/ADDONS-SPEC.md §5.7).
 * Once PartCraft's manifest says "addons": "own", the shell's boot (app-addons.js) steps aside and partcraft.js calls
 * startAddons({ host, … }) with its workspace host (the object workspaces already get) and the hooks listed below.
 *
 *   api = { ...sharedApi (ui.toolbarGroup, ui.panelSection, ui.settingsSection, files.importer / exporter),
 *           part: { get, commit, addFeature, onChange, mesh }, selection: { get, feature }, select(id),
 *           model (API 1.1): { addBodies(group, bodies, { name, label, fit }), addBody(body, { group }), removeBodies(group), bodies() } — display bodies,
 *           commands: { add, run, has }, props: { section }, ui.panelTab, status,
 *           study (API 1.2): { get(key), set(key, value, label), regen(), worker(modules, { name }) } — studies as data, the last rebuild, the compute worker,
 *           assembly (API 1.8): { open(), parts(), data.get() / data.set(value, label), partsList(provider) },
 *           model.pickPoint({ prompt, signal }) (API 1.7): one click on the part → { point, normal } (mm, Y up) or null (Esc, Enter, signal),
 *           view (1.3, 1.5): { faces, edges, vertices, pickFaces / pickEdges / pickVertices, resolve / resolveEdges / resolveVertices, mark } — references { name, at } (topo-refs.js),
 *           features (1.4, 1.5): history features of the add-on's own; inputs of type face, edge, vertex hold such references,
 *           codeTemplates (API 1.9): { add(template) → off() } code templates listed in Part from a code (addon-code-templates.js),
 *           braille: { translator(fn) → off() } contracted braille for the Braille tool: fn(text) → { ok, cells, why? } (braille.js) }
 * api.model (1.1): boxes or meshes with a name, colour, opacity and transform (addons/addon-bodies.js) drawn in the 3D viewport, kept in the
 * part file under the add-on's id, placed or removed as a group in ONE undo step. Display only: never part of the solid (no mass, no STL).
 *
 * The part is PartCraft's own (part.js: { features[], seq, rollback, … }); every edit is host.commit(label, fn): one undo step,
 * then a rebuild. Commands are named "<add-on id>:<name>" inside PartCraft and run from the add-on's buttons or run(name).
 * Importers return { part } (a whole part, read with part.js readPart like a .json file) or { features: [{ type, props }] }
 * (added in one step). An importer for STEP files (.step, .stp, .p21) may also return { partcraft: <step/read.js readStep's shape: solids with positions, indices,
 * triFace, surfs>, noteTexts: [text] }: closed meshes the app's STEP open takes as they are, without repair (drawing-export-ui.js importMesh, 0.12).
 * openFromAddon(file, got) takes an answer the app already asked for. Exporters get { part, mesh, name } (mesh = the last rebuild's triangles).
 *
 * The app reads what add-ons registered through the object startAddons returns (also window.ccAddons):
 *   runCommand(name) → true when it was an add-on's · propsSections(selection) → [{ key, label, fields: [{ label, value,
 *   edit?(v) }] }] · importerFor(name) / importers() / exporters() · panelTabs() (render on show).
 * DOM-free except ui.panelTab: bin/test-addons-model-apps.mjs runs it in Node.
 */

import { AddonLoader, sharedApi, askPoint } from '../addons.js';
import * as P from '../part.js';
import { installTrust, bundledOnly, NO_PACKAGES } from './trust.js';
import * as AB from './addon-bodies.js';
import * as AD from './addon-data.js';
import { addRowProvider } from '../asm-addon-rows.js';   // 0.14 MW.520
import * as AF from '../addon-features.js';
import { registerTemplate } from '../addon-code-templates.js';   // 0.16 MW.1332
import { setBrailleTranslator } from '../braille.js';   // 0.16 MW.1355
import { loosePoints } from '../sketch.js';
import * as TR from '../topo-refs.js';   // 0.13 MW.13
import { t } from '../i18n.js';
import { getHost } from '../host.js';
import { makeToolHub, makeToolsApi } from './tool-hub.js';   // 1.6 (MW.599): assistant tools from add-ons, one implementation with BimCraft and CadCraft (canonical public_html/assets/scripts/addons-tool-hub.js)

/** 1.1 (0.8 DC.117): api.model, display bodies in the viewport (additive; an add-on that asks for "1.0" still loads). */
/** 1.2 (0.8 SU.891, add-on advanced-sim): api.study, the part's studies as data, the last rebuild read-only and the app's compute worker (additive). */
/** 1.3 (0.9 SU.908c, add-on fem-solid): api.view, picking faces of the part in the 3D view and marking them (additive). */
/** 1.4 (0.12 ORS4.18): api.features, history feature types of an add-on's own (permission "part.features"; additive). */
/** 1.5 (0.13 MW.13): edge and vertex references like face references ({ name, at }: api.view.edges / vertices / pickEdges / pickVertices / resolveEdges / resolveVertices / mark), and add-on features whose inputs are faces, edges or vertices (input types 'face', 'edge', 'vertex') that follow a rebuild (additive). */
/** 1.6 (MW.599): api.tools.add / granted, assistant tools behind a grant the person gives per add-on (ADDONS-SPEC § 11; additive). */
/** 1.7 (0.14 MW.507): api.model.pickPoint, one click on the model (additive). */
/** 1.8 (0.14 MW.520): api.assembly, the open assembly's placed parts, add-on data kept in the assembly file and rows in its parts list (additive). */
/** 1.9 (0.16 MW.1332): api.codeTemplates, an add-on's own code templates in Part from a code (additive). */
export const PARTCRAFT_API_VERSION = '1.10';   // 1.10 (MW.1402): an assistant tool may answer with a card (ADDONS-SPEC § 11)

export const GRANTS_KEY = 'partcraft.addonToolGrants';
export const FEATURES_PERMISSION = 'part.features';
const WORKER_MODULE = /^[a-z0-9][a-z0-9-]{0,40}\.js$/;
const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const clone = (v) => (v === undefined || v === null ? v ?? null : JSON.parse(JSON.stringify(v)));

/**
 * The API one add-on gets. ctx = { host (PartCraft's workspace host: part, regen, commit, renderAll, renderPanel, status,
 * downloadBlob), selection() → { kind, id, name } | null, select(featureId), registry (importers/exporters), commands (Map),
 * props (Map), tabs (Map), find(selector) (follows popped-out panels), showTab(key) }.
 */
export function makePartcraftApi(base, addon, ctx) {
  const shared = sharedApi(base, addon, ctx.registry);
  const id = addon.id;
  const track = (fn) => base.onDeactivate(fn);
  const listen = new Set();

  const part = {
    /** A copy of the part (features, parameters …). */
    get: () => clone(ctx.host.part),
    /** One undo step, then a rebuild: fn(part, P) changes the live part (P = part.js: addFeature, featureById, deleteFeatures …). */
    commit: (label, fn) => ctx.host.commit(String(label || addon.name), () => fn(ctx.host.part, P)),
    /** A feature added in one undo step → its id. An unknown feature type is refused. */
    addFeature(type, props = {}, label = null) {
      if (String(type) === AF.TYPE) throw new Error('part.addFeature: an add-on feature is made with api.features.add, by the add-on that registered it');
      let made = null;
      try { ctx.host.commit(String(label || addon.name), () => { made = P.addFeature(ctx.host.part, String(type), clone(props) || {}); }); }
      catch (e) { if (!made) throw new Error('part.addFeature: "' + type + '" is not a PartCraft feature type'); throw e; }
      return made?.id ?? null;
    },
    onChange(fn) { listen.add(fn); const off = () => listen.delete(fn); track(off); return off; },
    /** The last rebuild's mesh ({ positions, indices, … } as PartCraft's exporters use it), or null. */
    mesh: () => ctx.host.regen?.mesh || null,
  };
  ctx.changeListeners.add((why) => { for (const fn of listen) { try { fn(why); } catch (e) { base.log('onChange threw', e); } } });

  const model = {
    /** Place (or replace) a group of display bodies in the viewport: one undo step. bodies = [{ name, color, box | mesh, opacity?, at?, rotY? }] (mm, Y up). → count placed. */
    addBodies(group, bodies, { name = '', label = null, fit = true } = {}) {
      let n = 0;
      AB.setGroup({}, id, String(group), { name, bodies });   // refused here, before an undo step is made, when the group id or the bodies are no good
      ctx.host.commit(String(label || addon.name), () => { n = AB.setGroup(ctx.host.part, id, String(group), { name, bodies }); });
      if (fit) ctx.bodies?.fit?.(); else ctx.bodies?.sync?.();
      return n;
    },
    /** One body added to a group (made if it is new): one undo step. */
    addBody(body, { group = 'default', label = null, fit = false } = {}) {
      const have = (ctx.host.part.addonBodies?.[id]?.[group]) || { name: '', bodies: [] };
      return model.addBodies(group, [...have.bodies, body], { name: have.name, label, fit });
    },
    /** Take a group away (one undo step) → true when it was there. */
    removeBodies(group, { label = null } = {}) {
      if (!ctx.host.part.addonBodies?.[id]?.[String(group)]) return false;
      ctx.host.commit(String(label || addon.name), () => { AB.removeGroup(ctx.host.part, id, String(group)); });
      ctx.bodies?.sync?.();
      return true;
    },
    /** This add-on's groups: [{ group, name, count }]. */
    bodies: () => AB.groupsOf(ctx.host.part, id).map(({ group, name, count }) => ({ group, name, count })),
  };
  // 1.7 (0.14 MW.507): one click on the model, where there is a view to click in (millimetres, Y up, as addBodies)
  if (ctx.view) {
    let life = null;
    model.pickPoint = (opts = {}) => {
      if (!life) { life = new AbortController(); track(() => life.abort()); }
      return askPoint((o) => pickSpot(ctx, id, o), opts, life.signal);
    };
  }

  const commands = {
    /** A command of its own; run it from the add-on's toolbar group (api.ui.toolbarGroup tool run) or api.commands.run. */
    add(name, fn, { label = name } = {}) {
      if (!SAFE_ID.test(String(name)) || typeof fn !== 'function') throw new Error('commands.add: name and fn');
      const key = id + ':' + name;
      if (ctx.commands.has(key)) throw new Error('commands.add: "' + name + '" is already added');
      ctx.commands.set(key, { addon: id, name, label: String(label), run: () => fn(api) });
      const off = () => ctx.commands.delete(key);
      track(off);
      return off;
    },
    run: (name) => { const c = ctx.commands.get(id + ':' + name); return c ? c.run() : undefined; },
    has: (name) => ctx.commands.has(id + ':' + name),
  };

  const props = {
    /** A section in the Properties panel: fields(selection, part) → [{ label, value, edit?(value) }] or []. */
    section({ key = id, label, fields } = {}) {
      if (key !== id && !String(key).startsWith(id + '.')) throw new Error('props.section: the key must be "' + id + '" or start with "' + id + '."');
      if (typeof fields !== 'function') throw new Error('props.section: fields(selection, part)');
      ctx.props.set(key, { key, addon: id, label: String(label || addon.name), fields });
      const off = () => ctx.props.delete(key);
      track(off);
      return off;
    },
  };

  const ui = { ...shared.ui, panelTab: panelTabMaker(ctx, id, base, track, '.pc-tabs[data-right-tabs]', 'pc-tab', 'pc-sec-') };

  /** API 1.2: the part's studies (part.studies, read by the reader each workspace registered), changed as data: one undo step, no kernel run. */
  const study = {
    get: (key) => clone(ctx.host.study ? ctx.host.study(String(key)) : null),
    set: (key, value, label = null) => { if (typeof ctx.host.setStudy !== 'function') throw new Error('study.set: this PartCraft cannot change studies'); ctx.host.setStudy(String(key), clone(value), String(label || addon.name)); },
    /** The last rebuild, read-only (do not change it): { mesh, faces, stats, named, exact } or null. */
    regen: () => { const r = ctx.host.regen; return r && r.mesh ? { mesh: r.mesh, faces: r.faces || [], stats: r.stats || null, named: !!r.named, exact: !!r.exact } : null; },
    /** The app's compute worker on its own modules (file names in PartCraft's folder, e.g. ['tet-worker.js', 'nl-worker.js']) → { call(op, args, { transfer }), terminate() }. */
    worker: (modules, opts = {}) => {
      if (!Array.isArray(modules) || !modules.length || !modules.every((m) => WORKER_MODULE.test(String(m)))) throw new Error('study.worker: modules are PartCraft file names');
      if (typeof ctx.host.computeWorker !== 'function') throw new Error('study.worker: no compute worker here');
      return ctx.host.computeWorker(modules.map(String), { name: String(opts.name || addon.name) });
    },
  };
  /**
   * API 1.3: faces of the part's last rebuild, picked in the 3D view. A face is named by { name, at } (the part's own stable reference: it survives a rebuild).
   * API 1.5 (0.13 MW.13): edges and vertices the same way, by the same rule ("the record of the same name nearest `at`", topo-refs.js):
   *   an edge  { kind: 'edge', name: '<faceA>|<faceB>', faces: [A, B], at }   a vertex  { kind: 'vertex', name: '<face>|<face>|…', at }
   * A reference that finds no record of its name is `gone` (never moved to another one).
   */
  const tbl = () => TR.tables(ctx.host.regen);
  const pub = (r) => ({ ...r, at: r.at ? [...r.at] : null });
  const startPick = (kind, fn) => {
    if (typeof fn !== 'function') throw new Error('view.pick' + kind[0].toUpperCase() + kind.slice(1) + 's: fn');
    return pickStart(ctx, kind, fn, id, track);
  };
  const resolveKind = (kind, refs) => {
    const tb = tbl(), indices = [], found = [];
    let gone = 0;
    for (const r of refs) {
      const ref = TR.cleanRef(kind, r);
      const rec = ref ? TR.find(kind, tb, ref) : null;
      if (rec) { indices.push(rec.index); found.push(pub(rec)); } else gone++;
    }
    return { indices, gone, found };
  };
  const view = {
    /** [{ index, name, at, type, area }] of the last rebuild (empty when the rebuild has no named faces). */
    faces: () => ((ctx.host.regen && ctx.host.regen.faces) || []).map((f, index) => ({ index, name: f.name, at: f.at ? f.at.map((v) => +v.toFixed(6)) : null, type: f.type, area: f.area })).filter((f) => f.name && f.at),
    /** API 1.5: [{ index, kind: 'edge', name, faces, at, a, b, len, type }] of the last rebuild (index = into the rebuild's edges). */
    edges: () => tbl().edges.map(pub),
    /** API 1.5: [{ index, kind: 'vertex', name, faces, at }] — the corners where edges end. */
    vertices: () => tbl().vertices.map(({ edges, ...v }) => pub(v)),
    /** While active, a click on a face in the view calls fn({ index, ref: { name, at }, shift }) and does nothing else; → stop(). */
    pickFaces: (fn) => startPick('face', fn),
    /** API 1.5: the same for edges: fn({ index, ref: { kind: 'edge', name, faces, at }, shift }). */
    pickEdges: (fn) => startPick('edge', fn),
    /** API 1.5: the same for corners: fn({ index, ref: { kind: 'vertex', name, at }, shift }). */
    pickVertices: (fn) => startPick('vertex', fn),
    /** Mark faces, edges or vertices (references; a face reference has no `kind`) in the view; [] clears. A marked vertex is shown as the highlighted point (the last one). */
    mark(refs) {
      const list = refs || [], by = { face: [], edge: [], vertex: [] };
      for (const r of list) by[TR.kindOfRef(r)].push(r);
      const faces = resolveKind('face', by.face).indices;
      if (!by.edge.length && !by.vertex.length && !ctx.view) { ctx.faceView?.mark?.(faces); return; }
      const edges = resolveKind('edge', by.edge).indices;
      if (ctx.view) {
        ctx.view.setMarks(faces.length || edges.length ? { faces, edges } : null);
        const v = resolveKind('vertex', by.vertex).found.pop();
        ctx.view.setHighlight(v ? { kind: 'point', p: v.at } : null);
      } else ctx.faceView?.mark?.(faces);
    },
    /** Face refs → indices into the last rebuild's faces (nearest face of the same name); `gone` counts refs that found none. */
    resolve(refs) {
      const faces = (ctx.host.regen && ctx.host.regen.faces) || [], indices = [];
      let gone = 0;
      for (const r of refs) {
        let best = -1, bd = Infinity;
        faces.forEach((f, i) => { if (f.name !== r.name || !f.at) return; const d = Math.hypot(f.at[0] - r.at[0], f.at[1] - r.at[1], f.at[2] - r.at[2]); if (d < bd) { bd = d; best = i; } });
        if (best >= 0) indices.push(best); else gone++;
      }
      return { indices, gone };
    },
    /** API 1.5: edge refs → { indices (into the rebuild's edges), gone, found: [edge records as in edges()] }. */
    resolveEdges: (refs) => resolveKind('edge', refs),
    /** API 1.5: vertex refs → { indices (into vertices()), gone, found }. */
    resolveVertices: (refs) => resolveKind('vertex', refs),
  };
  /**
   * api.file (0.12 EC.22, additive; the API version is unchanged, so an add-on looks for `api.file` before using it): the add-on's own data in
   * the part file (part.addonData[<add-on id>], addons/addon-data.js). get() → a copy or null. set(value, label) keeps one JSON object (null
   * removes it) as ONE undo step with no rebuild; too large (4 million characters as JSON) or not an object throws before any undo step.
   */
  const file = {
    get: () => clone(AD.get(ctx.host.part, id)),
    set(value, label = null) {
      const v = value === null || value === undefined ? null : AD.cleanValue(value);
      ctx.host.commit(String(label || addon.name), () => AD.set(ctx.host.part, id, v), { rebuild: false });
    },
  };
  // API 1.8 (0.14 MW.520): the open assembly. Absent in a host that has none, so an add-on looks for `api.assembly` before using it.
  const A = ctx.assembly;
  const assembly = A ? {
    // MW.433: joints, studies and poses (asm-addon-view.js); absent in a host without them
    ...(A.joints ? { ids: A.ids, token: A.token, joints: A.joints, studies: A.studies, posesAt: A.posesAt, pose: A.pose, unpose: A.unpose } : {}),
    ...(A.onChange ? { onChange(fn) { const off = A.onChange(fn); track(off); return off; }, draw: (bodies) => { A.draw(id, bodies); if (bodies) track(() => A.draw(id, null)); } } : {}),
    /** One click on a placed part → { inst, point, normal } (the assembly's axes), or null (Esc, Enter, the signal). */
    ...(ctx.view ? { pick: ({ prompt = '', signal = null } = {}) => pickSpot(ctx, id, { prompt, signal }).then((h) => (h && h.inst ? { inst: h.inst, point: h.point, normal: h.normal } : null)) } : {}),
    /** True while an assembly is open in front. */
    open: () => !!A.doc(),
    /** The placed parts → [{ id, name, world: 16 numbers column by column, mesh: { positions, indices } in the part's own axes }], or [] . */
    parts: () => A.parts(),
    /** This add-on's own data in the assembly file (asm.addonData[<add-on id>]): get() → a copy or null; set(value, label) is one undo step, null removes it. */
    data: {
      get: () => { const d = A.doc(); return d ? clone(AD.get(d, id)) : null; },
      set(value, label = null, { quiet = false } = {}) {
        const d = A.doc();
        if (!d) return false;
        const v = value === null || value === undefined ? null : AD.cleanValue(value);
        if (JSON.stringify(v) === JSON.stringify(AD.get(d, id))) return false;   // unchanged: no undo step
        if (quiet && A.quiet) A.quiet(() => AD.set(d, id, v));   // MW.433: an update that follows the parts is no undo step of its own
        else A.commit(String(label || addon.name), () => AD.set(d, id, v));
        return true;
      },
    },
    /** Rows in the assembly's parts list: fn({ data }) → [{ kind, key, name, description, qty, unit: 'pcs' | 'mm', length? }] (asm-addon-rows.js). → off() */
    partsList(fn) {
      const off = addRowProvider(id, fn);
      const gone = () => { off(); A.refresh(); };
      track(gone);
      A.refresh();
      return gone;
    },
  } : null;
  const may = (addon.manifest?.permissions || []).includes(FEATURES_PERMISSION);
  // API 1.9 (0.16 MW.1332): templates of the add-on's own in Part from a code, taken away when it is switched off
  const codeTemplates = {
    add(template) { const off = registerTemplate({ id, name: addon.name || addon.manifest?.name || id }, template); track(off); return off; },
  };
  // 0.16 MW.1355: a translator for the Braille tool's contracted grade: translate(text) → { ok, cells: lines of cells, why? }, or a promise
  const braille = {
    translator(fn) {
      const off = setBrailleTranslator(fn), gone = () => { off(); ctx.host.renderPanel?.(); };
      track(gone);
      ctx.host.renderPanel?.();
      return gone;
    },
  };
  const api = {
    ...shared, ui, part, model, commands, props, study, view, file, codeTemplates, braille,
    ...(assembly ? { assembly } : {}),
    // API 1.4 (0.12 ORS4.18): history features of the add-on's own; absent unless the (signed) manifest lists "part.features"
    ...(may ? { features: featuresApi(base, addon, ctx, track) } : {}),
    selection:{ get: () => clone(ctx.selection()), feature: () => { const s = ctx.selection(); return s && s.kind === 'feature' ? clone(P.featureById(ctx.host.part, s.id)) : null; } },
    select: (fid) => ctx.select(fid),
    status: (text) => ctx.host.status(String(text)),
    tools: makeToolsApi({ id, toolHub: ctx.toolHub || makeToolHub({ grantsKey: GRANTS_KEY }), track }),
  };
  return api;
}

/**
 * Picking faces, edges or vertices in the view (API 1.3, 1.5): while an entry is in ctx.pickers a click on that kind calls fn and does
 * nothing else. Picking vertices asks the view for corner hits (its selection filter, put back when the entry goes). → off()
 */
function pickStart(ctx, kind, fn, addonId, track) {
  const entry = { fn, addon: addonId, kind };
  const view = ctx.view;
  let saved = null;
  if (kind === 'vertex' && view) { saved = view.selFilter; view.selFilter = { isOn: () => true, allows: (k) => k === 'points' || k === 'edges', has: (k) => k === 'points' }; }
  ctx.pickers.add(entry);
  let live = true;
  const off = () => {
    if (!live) return;
    live = false;
    ctx.pickers.delete(entry);
    if (kind === 'vertex' && view) view.selFilter = saved;
    ctx.faceView?.hover?.(null); view?.setHover?.(null);
  };
  if (track) track(off);
  return off;
}

/**
 * api.model.pickPoint (API 1.7): while it waits, the next click on a face of the model answers it and does nothing else; a click beside the model is let pass and
 * it goes on waiting. Esc, Enter, the signal or another pick end it with null. → Promise<{ point, normal } | null>
 */
function pickSpot(ctx, addonId, { prompt = '', signal = null } = {}) {
  for (const p of [...ctx.pickers]) if (p.kind === 'spot') p.end(null);
  return new Promise((resolve) => {
    const view = ctx.view, canvas = view?.canvas || null, cursor = canvas ? canvas.style.cursor : '';
    let live = true;
    const end = (hit) => {
      if (!live) return;
      live = false;
      ctx.pickers.delete(entry);
      if (typeof window !== 'undefined') window.removeEventListener('keydown', key, true);
      signal?.removeEventListener('abort', stop);
      if (canvas) canvas.style.cursor = cursor;
      view?.setHover?.(null);
      resolve(hit);
    };
    const stop = () => end(null);
    const key = (e) => {
      // Enter on a button or in a field is that control's own (Stop clicking, a number being typed)
      if (e.key !== 'Escape' && !(e.key === 'Enter' && !e.target?.closest?.('button, input, select, textarea, a[href], summary'))) return;
      e.preventDefault(); e.stopPropagation(); end(null);
    };
    const entry = { kind: 'spot', addon: addonId, end };
    if (signal?.aborted) { resolve(null); return; }
    signal?.addEventListener('abort', stop);
    if (typeof window !== 'undefined') window.addEventListener('keydown', key, true);
    if (canvas) canvas.style.cursor = 'crosshair';
    ctx.pickers.add(entry);
    if (prompt) ctx.host.status?.(prompt);
  });
}

/** The face point and its normal under a click, in the model's own axes; null beside the model. */
function spotAt(view, h, e) {
  const hit = e && view?.pickAt ? view.pickAt(e.clientX, e.clientY, { planes: false, edges: false }) : h;
  if (!hit || hit.kind !== 'face' || !hit.normal) return null;
  if (!hit.inst) return { point: [...hit.point], normal: [...hit.normal] };
  const m = hit.matrix, n = hit.normal;   // a placed part of an assembly: the point as it stands, the normal turned with the part
  return { inst: hit.inst, point: [...(hit.worldPoint || hit.point)], normal: m ? [0, 1, 2].map((i) => m[i] * n[0] + m[4 + i] * n[1] + m[8 + i] * n[2]) : [...n] };
}

/**
 * api.features (API 1.4; docs/ADDONS-SPEC.md § 5.7.1): a feature type of the add-on's own in the history. Everything here is bound to
 * the add-on's id: it can register, make and change only its own features. What build() returns is plain data, checked by
 * addon-features.js before it goes in the part. Suppress, reorder, roll back, rename and delete are the history's, as for any feature.
 */
export function featuresApi(base, addon, ctx, track) {
  const id = addon.id;
  const who = { id, name: addon.manifest?.name || id, version: addon.manifest?.version || '0' };
  const idle = (what) => { if (AF.isBuilding()) throw new Error('features.' + what + ': not from inside build()'); };
  const mine = (fid) => { const f = P.featureById(ctx.host.part, String(fid)); return f && f.type === AF.TYPE && f.addon === id ? f : null; };
  const typeOf = (kind) => { const reg = AF.lookup(id, String(kind)); if (!reg) throw new Error('features: "' + kind + '" is not registered by this add-on'); return reg.def; };
  const hasWhat = (sf, need) => {
    if (need === 'points') return loosePoints(sf.sketch).length > 0;
    if (need === 'profile') return sf.sketch.entities.some((e) => e.type !== 'point' && !e.construction);
    return true;
  };
  /** The sketch a new feature reads: the one asked for, the open or selected one, else the newest one no feature uses. */
  const pickSketch = (need, asked) => {
    const part = ctx.host.part, built = part.features.slice(0, P.builtCount(part));
    const sketch = (fid) => built.find((f) => f.id === fid && f.type === 'sketch') || null;
    if (asked) return sketch(String(asked));
    const open = ctx.currentSketch?.();
    if (open && sketch(open)) return sketch(open);
    const sel = ctx.selection();
    if (sel && sel.kind === 'feature' && sketch(sel.id)) return sketch(sel.id);
    const used = new Set(part.features.map((f) => (typeof f.sketch === 'string' ? f.sketch : null)));
    return [...built].reverse().find((f) => f.type === 'sketch' && !f.suppressed && !used.has(f.id) && hasWhat(f, need)) || null;
  };
  return {
    /** { name, label, icon?, v?, inputs?: [{ key, label, type, value, min?, max?, options?, hidden? }], sketch?: 'points'|'profile'|'any',
     *    build({ inputs, sketch, resolution, units }) → { tools: [{ op, solid }] } | { error }, panel?(el, ctx), upgrade?(inputs, fromV) } → off() */
    register(def) {
      const off = AF.register(who, def);
      track(off);
      return off;
    },
    /** One new feature of this add-on, at the rollback bar: one undo step. → its id, or null when it needs a sketch and there is none. */
    add(kind, { inputs = {}, sketch = null, label = null } = {}) {
      idle('add');
      const def = typeOf(kind);
      AF.checkValues(def, inputs);
      let sf = null;
      if (def.sketch) {
        sf = pickSketch(def.sketch, sketch);
        if (!sf) { ctx.host.status(t('addonfeat.pick_sketch', { name: def.label })); return null; }
      }
      let made = null;
      const values = { ...AF.effective(def, null), ...inputs };
      const names = new Set(ctx.host.part.features.map((f) => f.name));
      let n = 1;
      while (names.has(def.label + n)) n++;
      ctx.host.commit(String(label || def.label), () => {
        made = P.addFeature(ctx.host.part, AF.TYPE, { name: (def.label + n).slice(0, 60), addon: id, kind: def.name, v: def.v, label: def.label, addonName: who.name.slice(0, 60), by: who.version, inputs: values, ...(sf ? { sketch: sf.id } : {}) });
      });
      ctx.select(made.id);
      return made.id;
    },
    /** New values for one of its own features (only declared inputs, each fitting): one undo step. → true */
    update(fid, values, { label = null } = {}) {
      idle('update');
      const f = mine(fid);
      if (!f) return false;
      const def = typeOf(f.kind);
      if (f.v > def.v) throw new Error('features.update: this feature was made by a newer version of the add-on');
      AF.checkValues(def, values);
      ctx.host.commit(String(label || f.name), () => { const g = mine(fid); if (g) g.inputs = { ...g.inputs, ...values }; });
      return true;
    },
    /** This add-on's features in the open part: [{ id, name, kind, inputs, sketch, suppressed, status, message }]. */
    list: () => ctx.host.part.features.filter((f) => f.type === AF.TYPE && f.addon === id).map((f) => {
      const r = ctx.host.regen?.results?.get(f.id);
      return { id: f.id, name: f.name, kind: f.kind, inputs: clone(f.inputs), sketch: f.sketch || null, suppressed: !!f.suppressed, status: r?.status || null, message: r?.message || r?.warning || null };
    }),
  };
}

/** ui.panelTab for an app whose right panel has a tablist (PartCraft, BimCraft): a tab + section of the add-on's own. */
export function panelTabMaker(ctx, id, base, track, listSel, tabClass, paneIdPrefix) {
  return function panelTab({ id: tid, title, render } = {}) {
    if (!SAFE_ID.test(String(tid))) throw new Error('ui.panelTab: id');
    const key = 'addon-' + (id + '-' + tid).replace(/[^a-z0-9-]/g, '-');
    ctx.tabs.set(key, { addon: id, title: String(title || tid), render });
    track(() => ctx.tabs.delete(key));
    if (!ctx.find || typeof document === 'undefined') return null;
    const list = ctx.find(listSel);
    if (!list) return null;
    const btn = document.createElement('button');
    Object.assign(btn, { type: 'button', className: tabClass, id: tabClass + '-' + key, textContent: String(title || tid), tabIndex: -1 });
    btn.setAttribute('role', 'tab'); btn.setAttribute('aria-selected', 'false'); btn.setAttribute('aria-controls', paneIdPrefix + key);
    btn.dataset.tab = key; btn.dataset.rtab = key; btn.dataset.addon = id;
    const pane = document.createElement('section');
    Object.assign(pane, { id: paneIdPrefix + key, hidden: true });
    pane.setAttribute('role', 'tabpanel'); pane.setAttribute('aria-labelledby', btn.id);
    pane.dataset.rpane = key; pane.dataset.addon = id;
    pane.addEventListener('cc-tab-shown', () => { try { pane.replaceChildren(); render?.(pane); } catch (e) { base.log('panelTab render threw', e); } });
    btn.addEventListener('click', () => ctx.showTab?.(key));
    list.append(btn);
    list.parentElement.append(pane);
    track(() => { if (btn.getAttribute('aria-selected') === 'true') ctx.showTab?.(null); btn.remove(); pane.remove(); });
    return pane;
  };
}

/** The app side of what add-ons registered: commands, Properties sections, tabs. Shared by PartCraft and BimCraft. */
export function appSide(ctx, registry) {
  return {
    runCommand(key) { const c = ctx.commands.get(String(key)); if (!c) return false; try { c.run(); } catch (e) { console.warn('add-on command failed:', e); } return true; },   // i18n-ignore
    commandList: () => [...ctx.commands.entries()].map(([key, c]) => ({ key, addon: c.addon, name: c.name, label: c.label })),
    /** Properties sections for a selection: [{ key, label, fields: [{ label, value, edit? }] }]; a throwing section is skipped. */
    propsSections(selection, model) {
      const out = [];
      for (const s of ctx.props.values()) {
        let fields;
        try { fields = s.fields(clone(selection), model); } catch (e) { console.warn('add-on Properties section failed:', e); continue; }   // i18n-ignore
        if (!Array.isArray(fields) || !fields.length) continue;
        out.push({ key: s.key, label: s.label, fields: fields.filter((f) => f && typeof f.label === 'string').map((f) => ({ label: f.label, value: f.value === null || f.value === undefined ? '' : String(f.value), ...(typeof f.edit === 'function' ? { edit: f.edit } : {}) })) });
      }
      return out;
    },
    panelTabs: () => [...ctx.tabs.entries()].map(([key, x]) => ({ key, addon: x.addon, title: x.title })),
    importers: () => [...registry.importers.values()],
    exporters: () => [...registry.exporters.values()],
    importerFor: (name) => { const n = String(name || '').toLowerCase(); return [...registry.importers.values()].find((e) => e.extensions.some((x) => n.endsWith(x))) || null; },
  };
}

/**
 * Start PartCraft's add-ons. ctx = { host, selection(), select(id), find(selector), showTab(key) } plus loader options for tests
 * (packages, storage, importer, fetchJson, base, verify, bundledOnly). The app calls changed(why) after each rebuild, and on
 * open: importer → { part } | { features }, handled by openFromAddon(file).
 */
export async function startAddons(ctx) {
  const registry = { importers: new Map(), exporters: new Map(), listeners: new Set(), changed() { for (const fn of this.listeners) { try { fn(); } catch { /* app */ } } } };
  const full = { ...ctx, registry, commands: new Map(), props: new Map(), tabs: new Map(), changeListeners: new Set(), pickers: new Set() };
  const opts = { app: 'partcraft', appName: ctx.appName || 'PartCraft', apiVersion: PARTCRAFT_API_VERSION, makeApi: (b, a) => makePartcraftApi(b, a, full) };
  for (const k of ['packages', 'storage', 'importer', 'fetchJson', 'base', 'locale', 'timeout']) if (ctx[k] !== undefined) opts[k] = ctx[k];
  if (ctx.bundledOnly ?? bundledOnly()) opts.packages = NO_PACKAGES;
  if (!ctx.verify) installTrust(AddonLoader); else AddonLoader.verify = ctx.verify;
  const loader = new AddonLoader(opts);
  // 1.6 (MW.599): add-on assistant tools reach host.control only with the person's grant for that add-on and version (Settings › Add-ons)
  const grantStorage = ctx.grantStorage !== undefined ? ctx.grantStorage : (() => { try { return globalThis.localStorage || null; } catch { return null; } })();
  let control = ctx.control || null;
  if (!control && ctx.control === undefined) { try { control = getHost({ app: 'partcraft' }).control || null; } catch { control = null; } }
  full.toolHub = makeToolHub({ control, storage: grantStorage, grantsKey: GRANTS_KEY, info: (aid) => { const e = loader.list().find((x) => x.id === aid && (x.state === 'active' || x.state === 'ready')); return e ? { name: e.name, version: e.version, signed: e.reason !== 'unsigned-dev' } : null; } });
  const side = appSide(full, registry);
  let settles = 0;   // the rebuilds in a row that a moved reference asked for (a build that keeps failing stops after three)
  const api = {
    loader, ...side,
    toolHub: full.toolHub,   // Settings › Add-ons lists, grants and revokes add-on assistant tools through it
    list: () => loader.list(), installPackage: (p) => loader.installPackage(p), uninstall: (id) => loader.uninstall(id),
    onChange: (fn) => { registry.listeners.add(fn); const off = loader.on(fn); return () => { registry.listeners.delete(fn); off(); }; },
    /** The app calls this on a click in the view (API 1.3, 1.5): true when an add-on is picking and took the click. */
    pick(h, e) {
      if (!full.pickers.size) return false;
      const rg = ctx.host.regen, p = [...full.pickers].pop(), shift = !!(e && e.shiftKey);
      try {
        if (p.kind === 'spot') {   // 1.7: a click beside the model leaves it waiting
          const spot = spotAt(ctx.view, h, e);
          if (spot) p.end(spot);
        } else if (p.kind === 'face') {
          if (h && h.kind === 'face' && h.face !== undefined && h.face >= 0 && rg && rg.faces && rg.faces[h.face] && rg.faces[h.face].name) {
            const f = rg.faces[h.face];
            p.fn({ index: h.face, ref: { name: f.name, at: f.at.map((v) => +v.toFixed(6)) }, shift });
          }
        } else if (p.kind === 'edge') {
          const rec = h && h.kind === 'edge' && h.edge !== undefined ? TR.tables(rg).edges.find((x) => x.index === h.edge) : null;
          if (rec) p.fn({ index: rec.index, ref: TR.refOf('edge', rec), shift });
        } else if (p.kind === 'vertex') {
          const tb = TR.tables(rg), tol = Math.max(1e-3, (ctx.view?.size || 100) * 0.02);
          const rec = h && h.kind === 'point' && h.p ? TR.nearest('vertex', tb, h.p, tol) : null;
          if (rec) p.fn({ index: rec.index, ref: TR.refOf('vertex', rec), shift });
        }
      } catch (err) { console.warn('add-on pick failed:', err); }   // i18n-ignore
      return true;
    },
    /** The app calls this on hover: true while an add-on is picking (the face, edge or corner under the pointer is lit). */
    hover(h) {
      if (!full.pickers.size) return false;
      const p = [...full.pickers].pop();
      if (p.kind === 'spot') {
        ctx.view?.setHover?.(h && h.kind === 'face' && h.point ? { kind: 'point', p: h.worldPoint || h.point } : null);
      } else if (p.kind === 'face') {
        const tf = ctx.host.regen && ctx.host.regen.mesh && ctx.host.regen.mesh.triFace, tris = [];
        if (h && h.kind === 'face' && h.face >= 0 && tf) for (let t = 0; t < tf.length; t++) if (tf[t] === h.face) tris.push(t);
        ctx.faceView?.hover?.(tris.length ? tris : null);
      } else if (p.kind === 'edge') {
        ctx.view?.setHover?.(h && h.kind === 'edge' && h.edge !== undefined ? { kind: 'edges', edges: [h.edge] } : null);
      } else {
        ctx.view?.setHover?.(h && h.kind === 'point' && h.p ? { kind: 'point', p: h.p } : null);
      }
      return true;
    },
    /** For the app's own panels (an add-on feature's "Pick" button): the same picking as api.view's, with no add-on behind it. → stop() */
    startPick: (kind, fn) => pickStart(full, kind, fn, null, null),
    /** After a rebuild: true when an add-on feature's references now mean something else than when it was built (the app rebuilds once more). */
    settle: () => AF.refsMoved(ctx.host.part),
    /** The app calls this after every change (rebuild, undo, open): add-ons' part.onChange hears it. */
    changed: (why) => {
      AF.setRegen(ctx.host.regen);   // 0.13 MW.13: the names add-on features' references mean now
      for (const fn of full.changeListeners) fn(why);
      // a feature whose references moved with an upstream edit is built again against the new names: one more rebuild, then it holds
      if (typeof ctx.host.rebuild === 'function' && AF.refsMoved(ctx.host.part)) { if (++settles <= 3) ctx.host.rebuild(); } else settles = 0;
    },
    /** An add-on importer for this file → true when it opened it ({ part } replaces the part; { features } adds them). */
    async openFromAddon(file, got) {   // got: what the importer already returned for this file (the app's STEP open reads first, then hands the answer here)
      const imp = side.importerFor(file?.name);
      if (!imp) return false;
      const data = got !== undefined ? got : await imp.read(file);
      if (data && data.part) {
        const r = P.readPart(data.part);   // checked like a .json file someone opened; throws with the reason
        ctx.host.commit(file.name, () => { const h = ctx.host.part; for (const k of Object.keys(h)) delete h[k]; Object.assign(h, r); });
        return true;
      }
      if (data && Array.isArray(data.features)) {
        if (data.features.some((f) => String(f?.type) === AF.TYPE)) throw new Error('an add-on importer cannot make add-on features this way (api.features.add)');   // i18n-ignore
        ctx.host.commit(file.name, () => { for (const f of data.features) P.addFeature(ctx.host.part, String(f.type), clone(f.props) || {}); });
        return true;
      }
      throw new Error('the add-on\'s importer returned neither a part nor features');   // i18n-ignore
    },
    /** What an exporter's write() gets. */
    exportInput: (name) => ({ part: clone(ctx.host.part), mesh: ctx.host.regen?.mesh || null, name }),
  };
  if (typeof window !== 'undefined' && !ctx.noGlobal) window.ccAddons = api;
  loader.on(() => full.toolHub.refresh());   // a granted add-on's tools once it is active, and gone when it is switched off
  await loader.start();
  full.toolHub.refresh();
  return api;
}
