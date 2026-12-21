/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: words go through t(); the rest are identifiers. */
/**
 * edgeprofile-ui.js — 0.15 MW.335: the Edge profile's Properties rows (bit, sizes, depth, the section drawing), the preview of the
 * cut while the edges are picked, and the router bit list in the Manufacture tool library.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import * as P from './part.js';
import * as E from './edgeprofile.js';
import { cutTools, addTools } from './edgeprofile-mesh.js';

const fmt = (v) => String(+(+v).toFixed(3));
const SVG = 'http://www.w3.org/2000/svg';
const node = (tag, attrs) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };

/** The section across an edge: the board's corner, the part that is cut away, the line the bit leaves. */
export function sectionDrawing(bit, depth) {
  const r = E.cutRegion(bit, depth, 24);
  const span = Math.max(r.W, r.side, 1), m = span * 0.35, size = span + 2 * m;
  const svg = node('svg', { viewBox: `${-m} ${-m} ${size} ${size}`, width: '100%', style: 'max-width:190px;display:block;margin:.35rem auto', role: 'img', 'aria-label': t('edgeprofile.ui.section') });
  svg.dataset.epSection = bit.kind;
  svg.dataset.epPoints = String(r.poly.length);
  const d = (pts) => 'M' + pts.map((p) => p[0].toFixed(4) + ' ' + p[1].toFixed(4)).join('L');
  svg.append(node('rect', { x: 0, y: 0, width: span + m, height: span + m, fill: 'currentColor', 'fill-opacity': 0.16 }),
    node('path', { d: d(r.poly) + 'Z', fill: '#e8790c', 'fill-opacity': 0.75 }),
    node('path', { d: d(r.poly.slice(1)), fill: 'none', stroke: 'currentColor', 'stroke-width': size / 110 }),
    node('path', { d: `M0 ${r.side}L0 ${span + m}M${r.top} 0L${span + m} 0`, fill: 'none', stroke: 'currentColor', 'stroke-width': size / 110 }));
  return svg;
}

export function edgeprofileRows(f, grid, out, { field, selectInput, numInput, check, set, ctx }) {
  // 0.16 MW.1112: Outward adds a foot or brim (Cove or Wedge) instead of cutting; the bit library and the depth are not used
  grid.push(check(t('edgeprofile.ui.outward'), f.outward === true, (v) => set(t('edgeprofile.undo.outward'), (g) => {
    if (v) { g.outward = true; g.depth = 0; if (!E.OUTWARD_KINDS.includes(g.bit.kind)) g.bit = E.cleanBit({ kind: 'cove', ...E.BIT_DEFAULT_SIZES.cove }); } else delete g.outward;
  })));
  if (f.outward === true) {
    const shape = selectInput([['cove', t('edgeprofile.kind.cove')], ['chamfer', t('edgeprofile.ui.outward_wedge')]], f.bit.kind, (v) => set(t('edgeprofile.undo.outward'), (g) => {
      g.bit = E.cleanBit(v === 'cove' ? { kind: 'cove', ...E.BIT_DEFAULT_SIZES.cove, r: 5 } : { kind: 'chamfer', a: 45, h: 5 });
    }));
    shape.dataset.epOutwardShape = f.id;
    grid.push(...field(t('edgeprofile.ui.outward_shape'), shape));
    for (const n of E.BIT_KINDS[f.bit.kind]) {
      const inp = numInput(f.bit[n] ?? 0, (v) => set(t('edgeprofile.undo.size'), (g) => { g.bit = { ...g.bit, [n]: v, name: '' }; delete g.bit.id; }), { min: 0.001, max: n === 'a' ? 85 : 10000, key: null });
      inp.dataset.epSize = n;
      grid.push(...field(n === 'a' ? t('edgeprofile.ui.outward_angle') : E.sizeLabel(f.bit.kind, n), inp));
    }
    grid.push(check(t('edgeprofile.ui.flip'), f.flip === true, (v) => set(t('edgeprofile.undo.flip'), (g) => { g.flip = v; })));
    grid.push(el('span', { className: 'k' }, t('edgeprofile.ui.edges')), el('span', { className: 'v' }, String(f.edges.length)));
    if (ctx.mode === 'pick' && ctx.editing === f.id && f.edges.length) out.push(el('p', { className: 'pc-note', dataset: { epPreview: '' } }, t('edgeprofile.ui.preview')));
    out.push(el('p', { className: 'pc-note' }, t('edgeprofile.ui.outward_note')));
    return;
  }
  const bits = E.savedBits();
  const hit = bits.find((b) => E.sameShape(b, f.bit) && b.name === f.bit.name);
  const opts = bits.map((b) => [b.id, E.bitName(b)]);
  if (!hit) opts.unshift(['', t('edgeprofile.ui.bit_in_part') + ': ' + E.bitName(f.bit)]);
  const sel = selectInput(opts, hit ? hit.id : '', (v) => { const b = E.savedBits().find((x) => x.id === v); if (b) set(t('edgeprofile.undo.bit'), (g) => { g.bit = E.cleanBit(b); g.depth = 0; }); });
  sel.dataset.epBit = f.id;
  grid.push(...field(t('edgeprofile.ui.bit'), sel));
  for (const n of E.BIT_KINDS[f.bit.kind]) {
    const inp = numInput(f.bit[n] ?? 0, (v) => set(t('edgeprofile.undo.size'), (g) => { g.bit = { ...g.bit, [n]: v, name: '' }; delete g.bit.id; }), { min: n === 's' && f.bit.kind !== 'bead' ? 0 : 0.001, max: n === 'a' ? (f.bit.kind === 'vgroove' ? 170 : 85) : 10000 });
    inp.dataset.epSize = n;
    grid.push(...field(E.sizeLabel(f.bit.kind, n), inp));
  }
  let region = null;
  try { region = E.cutRegion(f.bit, f.depth, 24); } catch { /* the sizes are refused by the history's message */ }
  if (region) {
    const inp = numInput(+region.side.toFixed(4), (v) => set(t('edgeprofile.undo.depth'), (g) => { g.depth = v > 0 && Math.abs(v - region.H) > 1e-6 ? v : 0; }), { min: 0, max: 10000, key: f.id + '.depth' });
    inp.dataset.epDepth = f.id;
    grid.push(...field(t('edgeprofile.field.depth'), inp));
    grid.push(el('span', { className: 'span pc-muted' }, t('edgeprofile.ui.full', { h: fmt(region.H) })));
  }
  grid.push(check(t('edgeprofile.ui.flip'), f.flip === true, (v) => set(t('edgeprofile.undo.flip'), (g) => { g.flip = v; })));
  grid.push(el('span', { className: 'k' }, t('edgeprofile.ui.edges')), el('span', { className: 'v' }, String(f.edges.length)));
  if (region) out.push(el('div', { className: 'pc-block' }, sectionDrawing(f.bit, f.depth), el('p', { className: 'pc-muted' }, t('edgeprofile.ui.section'))));
  if (ctx.mode === 'pick' && ctx.editing === f.id && f.edges.length) out.push(el('p', { className: 'pc-note', dataset: { epPreview: '' } }, t('edgeprofile.ui.preview')));
  out.push(el('p', { className: 'pc-note' }, t('edgeprofile.ui.note')));
}

// the 3D library is asked for, not imported: the command line reads this module (ws-manufacture.js) and has no renderer
let THREE = null;
import('three').then((m) => { THREE = m; }, () => { /* no renderer: nothing is drawn */ });
const OVERLAY = 'edgeprofile-preview';
/** While the edges of an Edge profile are picked, what will be cut away is shaded on the part as it is before the step. */
export function edgeprofilePreview(ST) {
  const view = ST.view;
  if (!view) return;
  const f = ST.mode === 'pick' && ST.editing ? P.featureById(ST.part, ST.editing) : null;
  const g = ST.regen;
  let mesh = null;
  if (THREE && f?.type === 'edgeprofile' && f.edges.length && ST.M && g?.mesh?.triFace && g.faces && g.edges) {
    const live = [], T = (x) => { live.push(x); return x; };
    try {
      const r = (f.outward ? addTools : cutTools)(f, { M: ST.M, T, B: { mesh: g.mesh, triFace: g.mesh.triFace, faces: g.faces, edges: g.edges }, seg: ST.part.resolution || 64 });
      if (r.m) {
        const gm = r.m.getMesh(), np = gm.numProp;
        const pos = new Float32Array(gm.triVerts.length * 3);
        gm.triVerts.forEach((v, i) => { for (let k = 0; k < 3; k++) pos[i * 3 + k] = gm.vertProperties[v * np + k]; });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: view.colors.pick, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false }));
        mesh.renderOrder = 8;
        mesh.raycast = () => {};
        mesh.userData.epTris = gm.triVerts.length / 3;
      }
    } catch { /* a kernel failure is said when the step is built */ } finally { for (const x of live) { try { x.delete?.(); } catch { /* gone */ } } }
  }
  view.setOverlay(OVERLAY, mesh);
}

let chosen = null;
/** The router bit list under the tool library (Manufacture, Tools). */
export function routerBitsBlock(host, box, K) {
  const bits = E.savedBits();
  if (!bits.some((b) => b.id === chosen)) chosen = null;
  const list = el('div', { className: 'pc-list', role: 'listbox', 'aria-label': t('edgeprofile.ui.lib_title'), style: 'max-height:12rem;overflow:auto' });
  for (const b of bits) list.append(el('button', { type: 'button', className: 'pc-node', role: 'option', 'aria-selected': String(chosen === b.id), dataset: { epLib: b.id }, onclick: () => { chosen = b.id; host.renderPanel(); } },
    el('i', { className: 'bi bi-bezier2', 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, E.bitName(b)), el('span', { className: 'pc-node-flag' }, 'd' + fmt(b.shank))));
  const keep = (next, said) => {
    if (!E.storeBits(next)) { host.status(t('mfg.lib.no_storage'), true); return; }
    if (said) host.status(said);
    host.renderPanel();
  };
  let kind = 'roundover';
  const add = K.sel(Object.keys(E.BIT_KINDS).map((k) => [k, t('edgeprofile.kind.' + k)]), kind, (v) => { kind = v; });
  add.dataset.epAddKind = '';
  const block = el('div', { className: 'pc-block', dataset: { epLibrary: '' } },
    el('p', { className: 'pc-props-sub' }, t('edgeprofile.ui.lib_title')),
    el('p', { className: 'pc-note' }, t('edgeprofile.ui.lib_note')),
    list,
    el('div', { className: 'pc-actions' }, add,
      K.btn(t('edgeprofile.ui.lib_add'), () => {
        const b = { id: 'bit' + Date.now().toString(36), kind, name: '', ...E.BIT_DEFAULT_SIZES[kind], shank: 8 };
        chosen = b.id;
        keep([...E.savedBits(), b], t('edgeprofile.ui.lib_added', { name: E.bitName(b) }));
      }, 'pc-btn btn-line btn-xs-cc', { dataset: { epLibAdd: '1' } }),
      K.btn(t('edgeprofile.ui.lib_reset'), () => { chosen = null; keep(E.starterBits(), t('edgeprofile.ui.lib_restored')); }, 'pc-btn btn-line btn-xs-cc', { dataset: { epLibReset: '1' } })));
  const b = bits.find((x) => x.id === chosen);
  if (b) {
    const change = (patch) => {
      const next = { ...b, ...patch };
      if (E.bitProblem(next)) { host.status(t('edgeprofile.ui.lib_bad'), true); host.renderPanel(); return; }
      keep(E.savedBits().map((x) => (x.id === b.id ? next : x)));
    };
    const name = el('input', { type: 'text', className: 'pc-input', value: b.name, placeholder: E.bitName({ ...b, name: '' }), maxLength: 80, dataset: { epLibName: '' } });
    name.addEventListener('change', () => change({ name: name.value.replace(/[\u0000-\u001f\u007f]/g, '').trim() }));
    const rows = [el('p', { className: 'pc-props-sub' }, t('edgeprofile.ui.lib_type')), ...K.field(t('edgeprofile.ui.lib_name'), name), ...K.field(t('edgeprofile.ui.lib_kind'), el('span', {}, t('edgeprofile.kind.' + b.kind)))];
    for (const n of E.BIT_KINDS[b.kind]) {
      const inp = K.num(b[n] ?? 0, (v) => change({ [n]: v }), { min: 0, max: 10000 });
      inp.dataset.epLibSize = n;
      rows.push(...K.field(E.sizeLabel(b.kind, n), inp));
    }
    const shank = K.num(b.shank, (v) => { if (v >= 0.5 && v <= 100) change({ shank: v }); else host.renderPanel(); }, { min: 0.5, max: 100 });
    shank.dataset.epLibShank = '';
    rows.push(...K.field(t('edgeprofile.ui.lib_shank'), shank));
    block.append(el('div', { className: 'pc-props' }, ...rows), sectionDrawing(b, 0),
      el('div', { className: 'pc-actions' }, K.btn(t('edgeprofile.ui.lib_delete'), () => { const gone = E.bitName(b); chosen = null; keep(E.savedBits().filter((x) => x.id !== b.id), t('edgeprofile.ui.lib_removed', { name: gone })); }, 'pc-btn btn-line btn-danger btn-xs-cc', { dataset: { epLibDelete: '1' } })));
  }
  box.append(block);
}
