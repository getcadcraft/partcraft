/* SPDX-License-Identifier: Apache-2.0 */
/**
 * workspace-partcraft.js — PartCraft's adapter for the shell's workspace layout engine (assets/js/app-workspace.js; 0.7 WS.14,
 * session ws-partcraft; contract docs/apps/app-workspace.md § The adapter contract, reference BimCraft's workspace-bimcraft.js).
 * The engine builds the blocks a layout file names (Ribbon and project browser, Toolbox and info box, anyone's file); this file
 * fills them with PartCraft's own things. It starts from fromInput() (assets/js/app-workspace-input.js) and adds what only
 * PartCraft knows:
 *
 *   ribbon    the Feature tree menu style of input-partcraft.js (its Illustrate tab included); a sketch, the drawing sheet, an
 *             assembly or the Illustrate workspace opens its own tab (contextTab)
 *   toolbox   the toolbar's own groups, named by their visible (translated) names
 *   can       fromInput's: the registry's own reasons (window.ccInput.why → input-partcraft.js hooks().why): a tool of another
 *             workspace switches there first
 *   slots     layout (the standard views: iso, front, top, right), fit, document (the kernel and build chips)
 *   palettes  properties (the right panel's Properties: the selection, a feature, the part, another workspace's panel),
 *             browser (the feature tree, the bodies, the configurations), panel (the left panel's own content: Part facts)
 *   views     the model (3D) and the drawing sheet; 'open' tabs follow the drawing sheet as it opens and closes
 *   other     a manual open in Illustrate is another kind of file: the view blocks step aside
 *
 *   mountPartcraftWorkspace(root) → Promise<engine api | null>   (partcraft.js calls it once its UI exists)
 *
 * Everything runs through the app's own buttons (window.ccInput.run → the app's [data-cmd] button); nothing is copied.
 * Words: ws.* in lang/<locale>.json (en + es-MX); the tools' labels are the registry's (input.cmd.*).
 */
import { mountWorkspaces } from 'cc-workspace';
import { fromInput } from '/assets/js/app-workspace-input.js';
import { COMMANDS, STYLES, WORKSPACES } from './input-partcraft.js';
import * as WS from './workspaces.js';
import { t } from './i18n.js';
import { createViewports } from './viewports-partcraft.js';   // 0.12 FX.306

/** The engine's well-known actions → PartCraft's registry ids. */
const MAP = { open: 'file.open', save: 'file.save', undo: 'edit.undo', redo: 'edit.redo', clear: 'edit.select-none', fit: 'view.fit' };
/** A tab of the Feature tree ribbon by its name: fromInput numbers the style's tabs t0, t1, … in order. */
const TAB = (name) => { const i = (STYLES.feature?.tabs || []).findIndex((x) => x.label === 'input.m.' + name); return i < 0 ? null : 't' + i; };
/** The running tool (window.partcraft.tool) → the registry command whose label names it. */
const TOOL_CMD = { sketch: 'sketch.new', 'sketch-plane': 'sketch.new', measure: 'view.measure', section: 'view.section', draft: 'view.draft', pick: 'feature.pick-done' };

/** The groups every workspace shows, and Design's own tool groups (partcraft.js DESIGN_GROUPS). */
const COMMON = new Set(['file', 'edit', 'view', 'workspace']);
const DESIGN_ONLY = new Set(['sketch', 'features', 'drawing', 'assembly']);
/** The workspaces whose tools are panels of the Studies ribbon tab, by the start of their command ids. */
const STUDY_PANEL = { form: 'form.', simulation: 'sim.', generative: 'gen.', manufacture: 'cam.', script: 'script.', surfaces: 'pcbtn:surfaces-', nodes: 'pcbtn:nodes-', engineer: 'pcbtn:engineer-' };
/** A workspace the input registry has no command for (Surfaces, Nodes, Engineer): the layouts' switcher and bars reach it and its toolbar
 *  buttons through ids of this adapter's own: pcws:<workspace> switches, pcbtn:<data-cmd> is the toolbar's own button. */
const extraWs = () => WS.listWorkspaces().filter((w) => !WORKSPACES.includes(w.id));
/** The Simple layout names its own groups (assets/workspaces/simple-partcraft…): these ids of it are Design's tools. */
const SIMPLE_DESIGN = ['sketch', 'make'];
/** How many tools of a common group stand in a tool row (the rest under its ▾), so all four fit one row at 1440 px. */
const ROW1_SHOWN = { file: 5, edit: 4, view: 3, workspace: 5 };

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') e.className = v; else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}

export async function mountPartcraftWorkspace(root) {
  const pc = () => window.partcraft;
  const stage = root.querySelector('.pc-stage');
  const left = root.querySelector('.pc-left'), right = root.querySelector('.pc-right');
  const base = await fromInput({ app: 'partcraft', root, stage, panels: { left, right }, map: MAP, more: true, status: root.querySelector('.pc-status'),
    say: (text, bad) => pc()?.status(text || '', bad) });
  if (!base) { document.documentElement.removeAttribute('data-cc-ws-boot'); return null; }
  const T = (k, v) => t(k, v);
  const byId = new Map(COMMANDS.map((c) => [c.id, c]));
  const cid = (id) => MAP[id] || id;
  const target = (c) => (c && c.sel ? root.querySelector(c.sel) || document.querySelector(c.sel) : null);
  const toolbarEl = () => root.querySelector(':scope > .pc-tools') || document.querySelector('.pc-tools');
  const ownBtn = (id) => toolbarEl()?.querySelector('[data-cmd="' + CSS.escape(String(id).slice(6)) + '"]') || null;
  let engine = null, ctx = null, frame = 0, lastMode = null;
  const soon = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; engine?.refresh(); }); };
  const wsLabel = () => document.querySelector('[data-workspace]')?.selectedOptions?.[0]?.textContent.trim() || '';

  // ---- palettes: Properties (the right panel's [data-props]), the browser (feature tree, bodies, configurations) ----
  const propsEl = root.querySelector('[data-props]');
  const propTitle = el('span', { 'data-ws-pc-props-title': '' }, T('ws.props'));
  const section = (key, label, body) => el('details', { className: 'ws-pc-sec', open: true, 'data-ws-pc-sec': key }, el('summary', {}, label), body);
  const treeSlot = el('div', { className: 'ws-pc-tree' });
  const selSlot = el('div', { className: 'ws-pc-tree' });
  const selSec = root.querySelector('[data-selsets-sec]') || null;
  const selHome = document.createComment('workspace: selections home');   // i18n-ignore: a comment node
  const bodiesSlot = el('div', { className: 'ws-pc-bodies', 'data-ws-pc-bodies': '' });
  const configsSlot = el('div', { className: 'ws-pc-configs', 'data-ws-pc-configs': '' });
  const browserEl = el('div', { className: 'ws-pc-browser', 'data-ws-pc-browser': '' },
    section('tree', T('ws.browser.tree'), treeSlot), section('selsets', T('mw379.title'), selSlot), section('bodies', T('ws.browser.bodies'), bodiesSlot), section('configs', T('ws.browser.configs'), configsSlot));   // 0.14 MW.379: Selections beside the tree
  const treeSec = root.querySelector('[data-tree]')?.closest('.pc-sec') || null;
  const factsSec = root.querySelector('[data-facts-h]')?.closest('.pc-sec') || null;
  const treeHome = document.createComment('workspace: feature tree home');   // i18n-ignore: a comment node
  let bodiesSig = null, configsSig = null;
  function renderBodies() {
    const p = pc(), at = document.activeElement, row = at?.dataset?.bsKey;   // MW.1336: a focused step row is not typing: the list may be drawn again
    if (!p || (bodiesSlot.contains(at) && !row)) return;
    const bs = p.regen?.bodies || [];
    const sig = JSON.stringify([bs.map((b) => [b.id, Math.round((b.volume || 0) * 1000), b.colour || '', b.name || '']), p.regen?.stats?.bodies || 0, p.part?.bodyInfo || null, p.part?.fileColours === false, !!p.hasFileColours?.(), p.referenceState?.() || null]);   // 0.14 MW.248: imported reference bodies and the one picked
    if (sig === bodiesSig) return;
    bodiesSig = sig;
    const n = bs.length || p.regen?.stats?.bodies || 0;   // the mesh kernel counts bodies (Part facts) but keeps no list of them
    const block = (bs.length > 1 || bs.some((b) => b.colour || b.name) || p.hasFileColours?.() || p.referenceState?.()?.n) && p.bodiesBlock ? p.bodiesBlock() : null;   // the part panel's own list: names and Show / Hide edit the part
    bodiesSlot.replaceChildren(block || el('p', { className: 'pc-note' }, n > 1 ? T('ws.bodies.n', { n }) : n === 1 ? T('ws.bodies.one') : T('ws.bodies.none')));
    if (row) bodiesSlot.querySelector(`[data-bs-key="${CSS.escape(row)}"]`)?.focus({ preventScroll: true });
  }
  function renderConfigs() {
    const p = pc(); if (!p || configsSlot.contains(document.activeElement)) return;
    const cfg = p.part?.configs || null, rows = Array.isArray(cfg?.rows) ? cfg.rows : [];
    const sig = JSON.stringify([rows.map((r) => r.name), cfg?.active || null]);
    if (sig === configsSig) return;
    configsSig = sig;
    const list = rows.length ? el('ul', { className: 'ws-pc-config-list' }, rows.map((r) => el('li', { className: cfg.active === r.name ? 'is-active' : '' },
      el('span', { className: 'ws-pc-config-name' }, r.name), cfg.active === r.name ? el('span', { className: 'pc-muted' }, T('ws.configs.active')) : null,
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-ws-config-apply': r.name, title: T('ws.configs.apply.title', { name: r.name }) }, T('ws.configs.apply')))))
      : el('p', { className: 'pc-note' }, T('ws.configs.none'));
    configsSlot.replaceChildren(list, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', 'data-ws-config-edit': '' }, T('ws.configs.edit')));
  }
  browserEl.addEventListener('click', (e) => {
    const apply = e.target.closest('[data-ws-config-apply]');
    if (apply) {   // the Parameters panel's own Apply button for that row (one undo step, as in classic)
      const own = root.querySelector('[data-params] [data-config-apply="' + CSS.escape(apply.dataset.wsConfigApply) + '"]');
      if (own) own.click(); else pc()?.status(T('ws.configs.gone'));
      configsSig = null; soon(); return;
    }
    if (e.target.closest('[data-ws-config-edit]')) {
      root.querySelector('#pc-tab-params')?.click();
      root.querySelector('[data-params] [data-pstab="yours"][aria-selected="false"]')?.click();   // 0.16 MW.1386: the configurations are on that tab
      root.querySelector('[data-params] [data-configs]')?.scrollIntoView({ block: 'nearest' });
    }
  });

  // ---- the views: the model and the drawing sheet ----
  const VIEWS = () => [{ id: 'model', kind: '3d', name: T('ws.view.model'), icon: 'bi-box' }, { id: 'drawing', kind: 'sheet', name: T('ws.view.drawing'), icon: 'bi-easel' }];
  const viewNow = () => (pc()?.mode === 'drawing' ? 'drawing' : 'model');
  function goView(id) {
    const p = pc(); if (!p || !window.ccInput) return;
    if (id === 'drawing' && p.mode !== 'drawing') window.ccInput.run('drawing.open');
    else if (id === 'model' && p.mode === 'drawing') window.ccInput.run('drawing.back');
    soon();
  }

  function pickFeature(ids) { const r = (window.ccState?.refs(ids) || []).filter((x) => !x.kind || x.kind === 'feature'); const ok = r.length ? !!window.ccPickers?.partcraft?.apply(r) : false; if (ok) soon(); return ok; }
  const vp3 = createViewports({ stage, getView: () => pc()?.view, getCanvas: () => stage.querySelector('.pc-gl'), t: T });
  window.partcraftViewports = vp3;   // tests: layout, views (1 or 4), active
  const adapter = {
    ...base,
    app: 'partcraft', root, stage, panels: { left, right }, t: T,
    // 0.12 FX.306: the Multi-view style asks for four views of the model (Top, Isometric, Front, Right); viewports-partcraft.js
    viewports: vp3,
    fill: ':is(.pc-gl, .pc-sketch, .pc-sheet, .pc-drop, .pc-busy)', flow: ':is(.pc-hint, .pc-sketch-bar)',   // i18n-ignore: selectors
    toolbar: toolbarEl,
    state() {
      const p = pc(); if (!p) return { document: null, name: '', dirty: false, busy: true, selection: [], tool: 'select' };
      const tool = p.tool || 'select';
      const doc = p.WS?.getWorkspace?.('illustrate')?._state?.doc;
      const sel = p.multi?.length ? [...p.multi] : p.sel ? [p.sel] : [];
      return { document: p.part || null, name: (p.mode === 'assembly' && p.asm?.name) || p.part?.name || '', dirty: !!p.dirty,
        busy: !!root.querySelector('[data-busy]:not([hidden])'), selection: sel, tool,
        toolLabel: tool === 'select' ? '' : TOOL_CMD[tool] ? base.tool(TOOL_CMD[tool]).label : T('ws.tool.drawing'),
        other: p.workspace === 'illustrate' && !!doc,
        mode: { drawing: 'paper', sketch: 'sketch', assembly: 'assembly' }[p.mode] || '3d' };   // 0.11 UI.25: into ccState (kinds: each pick's own kind, feature | edge | face | plane)
    },
    // 0.11 UI.25: ccState.select / reveal / highlight: a feature of the part ({ kind: 'feature', id } or a bare id), the same pick SuperCad's panels use
    select: pickFeature, reveal: pickFeature, highlight: pickFeature,
    // ORS4 menu: in one of the Studies tab's own workspaces that tab holds the switcher and that workspace's tools only
    ribbon: base.ribbon && (() => {
      const ws = pc()?.workspace, own = extraWs();
      return base.ribbon().map((tb) => {
        if (tb.tab !== TAB('studies')) return tb;
        // the Workspaces panel switches to every workspace, the three without a registry command too
        let groups = tb.groups.map((g) => ([...g.large, ...g.stacks.flat()].includes('ws.design') ? { ...g, large: [...g.large, ...own.map((w) => 'pcws:' + w.id)] } : g));
        if (STUDY_PANEL[ws]) {
          const all = Object.entries(STUDY_PANEL);
          groups = groups.filter((g) => { const first = String([...g.large, ...g.stacks.flat()][0] || ''); return !all.some(([w, pre]) => w !== ws && first.startsWith(pre)); });
          for (const w of own) if (w.id === ws) for (const [i, grp] of w.groups.entries()) groups.push({ id: 'pc-ws-' + w.id + '-' + i, label: grp.label, large: grp.items.map((it) => 'pcbtn:' + it.cmd), stacks: [] });
        }
        return { ...tb, groups };
      });
    }),
    rowsMore: true,   // FX.750: a group's More list follows under the tool rows' arrow
    ribbonKey: () => (STUDY_PANEL[pc()?.workspace] ? pc().workspace : ''),   // the engine draws the ribbon again when this changes
    contextTab() {   // a sketch, the sheet, an assembly or Illustrate opens its own tab; the person may pick another after
      const p = pc(); if (!p) return null;
      if (p.workspace === 'illustrate') return TAB('illustrate');
      if (p.workspace === 'render') return TAB('render');   // 0.12 ORS4.21
      if (p.workspace === 'form') return TAB('form');   // MW.1394: Form has a tab of its own
      if (STUDY_PANEL[p.workspace]) return TAB('studies');   // ORS4 menu: their tools are on Studies
      return p.mode === 'sketch' ? TAB('sketch') : p.mode === 'drawing' ? TAB('drawing') : p.mode === 'assembly' ? TAB('assembly') : null;
    },
    // The toolbar's own groups, each named by its visible (translated) name, in the toolbar's order (File, Edit, View, Workspace, then
    // the tools). ORS4 menu: every group is listed (a layout, My tools and the layout editor may name any tool), but one that belongs to
    // another workspace says `away`, and the engine leaves it out of its bars. `start`: the vector layout's tool set that opens first. `row` / `visible`: in tool rows the common groups are
    // row 1 and the workspace's own tools row 2 (a person's own layout keeps its own counts).
    toolbox() {
      const tb = toolbarEl(); if (!tb) return [];
      const owner = new Map(); for (const c of COMMANDS) { const b = target(c); if (b && !owner.has(b)) owner.set(b, c.id); }
      const ownOf = new Map(), ws = pc()?.workspace || 'design', seen = new Map(), rows = !!ctx?.has('toolrows') && !ctx.has('toolbox');
      const simple = String(ctx?.layout || '').startsWith('simple-');
      const list = [...tb.querySelectorAll(':scope > [role="group"]')].map((g, i) => {
        const key = g.dataset.group || String(i), n = (seen.get(key) || 0) + 1; seen.set(key, n);
        const own = g.dataset.workspaceGroup, common = !own && COMMON.has(key);
        const away = own ? own !== ws : ws !== 'design' && DESIGN_ONLY.has(key);
        let tools = [...new Set([...g.querySelectorAll('button')].map((b) => owner.get(b)).filter(Boolean))];
        if (own && !WORKSPACES.includes(own)) tools = [...g.querySelectorAll('button[data-cmd]')].map((b) => owner.get(b) || 'pcbtn:' + b.dataset.cmd);
        if (key === 'workspace') tools = [...tools, ...extraWs().map((w) => 'pcws:' + w.id)];
        // Simple lists its own groups, so the switcher (after its view tools) and the open workspace's tools follow them in
        const follow = !simple ? null : key === 'workspace' ? 'look' : own ? true : null;
        const gid = 'tb-' + key + (n > 1 ? '-' + n : ''); if (own) ownOf.set(gid, own);
        return { id: gid, label: g.querySelector('.pc-tool-label')?.textContent.trim() || '',
          tools, ...(away ? { away: true } : {}), ...(key === 'workspace' ? { start: true } : {}), ...(follow ? { follow } : {}),
          row: common ? 1 : 2, ...(simple && key === 'workspace' ? { visible: 1 } : rows && ROW1_SHOWN[key] ? { visible: ROW1_SHOWN[key] } : {}) };
      }).filter((g) => g.tools.length);
      // FX.750: a command the toolbar holds no button for (the SolidWorks write-back, Illustrate's Rendered pictures, Lightweight display) is the More list of the
      // group of its own kind: Export and View go with File and View, a workspace's own with that workspace's last group
      const held = new Set(list.flatMap((g) => g.tools));
      for (const c of COMMANDS) {
        if (held.has(c.id) || c.keyOnly || c.id.startsWith('app.') || !target(c)) continue;
        const home = c.group === 'export' ? 'tb-file' : c.group === 'view' ? 'tb-view' : c.group === 'edit' ? 'tb-edit' : null;
        const g = home ? list.find((x) => x.id === home) : [...list].reverse().find((x) => ownOf.get(x.id) === c.group);
        if (g) { g.more = [...(g.more || []), c.id]; held.add(c.id); }
      }
      // Simple's Design groups carry its own ids: told here that they step aside with Design (the layout keeps its own tools for them)
      if (simple && ws !== 'design') for (const id of SIMPLE_DESIGN) list.push({ id, label: '', tools: ['sketch.new'], away: true });
      return list;
    },
    tool(id, block) {
      if (id.startsWith('pcws:')) { const w = WS.getWorkspace(id.slice(5)); return { label: w ? T('ws.sw.name', { name: w.label }) : id, icon: 'bi-' + (w?.icon || 'grid'), built: !!w }; }
      if (id.startsWith('pcbtn:')) { const b = ownBtn(id); return { label: b?.querySelector('span')?.textContent.trim() || id.slice(6), icon: b?.querySelector('i.bi')?.className.match(/bi-[\w-]+/)?.[0] || 'bi-square', built: !!b }; }
      return base.tool(id, block);
    },
    source: (id) => (String(id).startsWith('pcbtn:') ? ownBtn(id) : String(id).startsWith('pcws:') ? null : base.source(id)),
    can(id, block, s) {
      if (id.startsWith('pcws:')) { const o = [...(document.querySelector('[data-workspace]')?.options || [])].find((x) => x.value === id.slice(5)); return o && !o.disabled ? { enabled: true, reason: '' } : { enabled: false, reason: o?.title || T('input.why.ws') }; }
      if (id.startsWith('pcbtn:')) {
        const b = ownBtn(id); if (!b) return { enabled: false, reason: T('input.why.ws') };
        if (b.closest('[data-workspace-group]')?.dataset.workspaceGroup !== pc()?.workspace) return { enabled: true, reason: '' };   // run switches there first
        return b.disabled ? { enabled: false, reason: b.title } : { enabled: true, reason: '' };
      }
      return base.can(id, block, s);
    },
    run(id, block, button) {
      if (id.startsWith('pcws:')) { pc()?.setWorkspace(id.slice(5)); soon(); return; }
      if (id.startsWith('pcbtn:')) {
        const b = ownBtn(id), w = b?.closest('[data-workspace-group]')?.dataset.workspaceGroup; if (!b) return;
        if (w !== pc()?.workspace && !pc()?.setWorkspace(w)) return;
        if (!b.disabled) b.click();
        soon(); return;
      }
      return base.run(id, block, button);
    },
    pressed(id) {
      if (id.startsWith('pcws:')) return pc()?.workspace === id.slice(5);
      if (id.startsWith('pcbtn:')) return ownBtn(id)?.getAttribute('aria-pressed') === 'true';
      const c = byId.get(cid(id));
      if (c?.wsSwitch) return pc()?.workspace === c.wsSwitch;
      return target(c)?.getAttribute('aria-pressed') === 'true' || target(c)?.getAttribute('aria-checked') === 'true';
    },
    options(s) {
      const p = pc(); if (!p) return { title: '', text: '' };
      if (s.other) return { title: wsLabel(), text: T('ws.opt.manual') };
      if (p.workspace !== 'design') return { title: wsLabel(), text: T('ws.opt.ws', { ws: wsLabel() }) };
      const key = s.busy ? 'busy' : s.tool === 'sketch-plane' ? 'plane' : ['sketch', 'pick', 'drawing', 'assembly'].includes(p.mode) ? p.mode : s.tool === 'measure' ? 'measure' : 'model';
      return { title: wsLabel(), text: T('ws.opt.' + key) };
    },
    showProperties() {
      if (ctx?.has('palettes')) return;
      root.querySelector('#pc-tab-props')?.click();
    },
    slots: {
      layout: { label: '', nodes: (c) => ['view.iso', 'view.front', 'view.top', 'view.right'].map((id) => c.tool(id, 'quickbar', true)) },
      fit: { label: T('ws.slot.fit'), nodes: (c) => [c.tool('view.fit', 'viewbar', true)] },
      document: { label: T('ws.slot.part'), nodes: () => [root.querySelector('[data-kernel]'), root.querySelector('[data-build-state]')].filter(Boolean) },
    },
    // 2026-11-27: with a layout's palettes, the left column is the part's (not "Browser · Properties"), and the right panel, whose Properties moved there, says what it still holds
    panelNames: { stack: T('ws.stack'), rest: { el: right, name: T('ws.rest') } },
    palettes: {
      properties: { label: T('ws.props'), title: propTitle, body: () => propsEl },
      browser: { label: T('ws.browser'), hint: T('ws.browser.hint'), body: () => browserEl },
      panel: { label: T('ws.panel') },
    },
    views: {
      list: VIEWS, token: () => 'part', initial: () => 'model',
      current: () => (ctx?.block('viewtabs')?.mode === 'open' ? engine?.view()?.id || null : viewNow()),
      go: goView,
    },
    entered(c) {
      ctx = c; lastMode = null;
      if (c.has('palettes')) {
        if (treeSec) { treeSec.before(treeHome); treeSlot.append(treeSec); treeSec.classList.remove('ws-hide'); }
        if (selSec) { selSec.before(selHome); selSlot.append(selSec); }   // 0.14 MW.379
        // the right panel's Properties tab is the Properties palette now: show its other tabs
        for (const n of [root.querySelector('#pc-tab-props'), root.querySelector('#pc-sec-props')]) n?.classList.add('ws-hide');
        if (root.querySelector('#pc-tab-props')?.getAttribute('aria-selected') === 'true') root.querySelector('#pc-tab-params')?.click();
        bodiesSig = configsSig = null;
        // FX.978: the Part facts section now sits in the layout's own tab, not among the left panel's direct children, so the shell's fold engine no longer finds its heading:
        // fold it from that tab (it shows what is selected: it starts open, only its own heading folds it, and the person's choice is remembered)
        const slot = root.querySelector('.ws-model-slot');
        if (slot && factsSec && window.ccAutoFocus && !slot.hasAttribute('data-af-owned')) {
          factsSec.setAttribute('data-af-free', '');
          window.ccAutoFocus.register({ id: 'pc-facts', panel: slot, mode: 'sections', unit: 'section', heading: 'h1, h2, h3, h4' });
        }
      }
      soon();
    },
    leaving(c) {
      if (c.has('palettes') && treeSec && treeHome.parentNode) { treeHome.after(treeSec); treeHome.remove(); }
      if (c.has('palettes') && selSec && selHome.parentNode) { selHome.after(selSec); selHome.remove(); }   // 0.14 MW.379
      factsSec?.removeAttribute('data-af-free');   // the classic left panel folds it with the tree again
    },
    left(c) {
      if (c.was && root.querySelector('#pc-tab-props')?.getAttribute('aria-selected') !== 'true') root.querySelector('#pc-tab-props')?.click();
      ctx = null;
    },
    resized() { pc()?.view?.resize?.(); },
    refresh(c) {
      const p = pc(); if (!p) return;
      // 'open' view tabs follow the drawing sheet: it opens as a tab, and the model comes back when it closes
      if (c.block('viewtabs')?.mode === 'open' && p.mode !== lastMode) {
        const was = lastMode; lastMode = p.mode;
        if (p.mode === 'drawing') c.open('drawing'); else if (was === 'drawing') c.open('model');
      }
      if (!c.has('palettes')) return;
      propTitle.textContent = root.querySelector('[data-props-h]')?.textContent.trim() || T('ws.props');
      if (root.querySelector('#pc-tab-props')?.getAttribute('aria-selected') === 'true') root.querySelector('#pc-tab-params')?.click();
      renderBodies(); renderConfigs();
    },
  };

  // the app tells the engine when it changed: its toolbar's states, the tree, the status line, the workspace, the right panel's tabs
  const mo = new MutationObserver(soon);
  const tb = toolbarEl();
  if (tb) mo.observe(tb, { subtree: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'aria-pressed', 'aria-checked', 'aria-disabled', 'title'] });
  mo.observe(root, { attributes: true, attributeFilter: ['data-active-workspace'] });
  for (const s of ['[data-tree]', '.pc-status', '[data-props-h]', '[data-right-tabs]', '[data-busy]', '[data-params]']) {
    const n = root.querySelector(s); if (n) mo.observe(n, { subtree: true, childList: true, characterData: true, attributes: s === '[data-right-tabs]' || s === '[data-busy]', attributeFilter: s === '[data-right-tabs]' ? ['aria-selected'] : s === '[data-busy]' ? ['hidden'] : undefined });
  }
  engine = mountWorkspaces(window.ccState?.adapt ? window.ccState.adapt(adapter) : adapter);   // 0.11 UI.25: kinds, mode, view, problems into ccState
  engine.refresh();
  window.partcraftWorkspace = Object.freeze({ engine, inspect: () => { const st = adapter.state(); return { layout: engine.layout, view: engine.view()?.id || null, state: { ...st, document: st.document ? st.name : null }, contextTab: adapter.contextTab() }; } });   // tests, the console
  return engine;
}
