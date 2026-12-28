/* SPDX-License-Identifier: Apache-2.0 */
/**
 * color-split-pc.js — Split by color on a PartCraft part (0.16 MW.1426). The panel is color-split-ui.js and the work
 * color-split.js (byte copies from modelcraft/dev); this file gives them the part's triangles with the color of each face,
 * and puts the pieces into the part as bodies named by color.
 *
 *   openColorSplit(ctx)   ctx = { el, t, ask, status, download, part(), regen(), mesh(), name(), manifold, commit, commitView, settings }
 */
import { colorSplitUI } from './color-split-ui.js';
import { weld, meshFromTriangles } from './print3d.js';
import { triangleColors } from './face-colors.js';
import { resolveAppearance } from './render-finishes.js';
import { addFeature } from './part.js';
import { encodeMesh } from './meshimport.js';

const HEX = /^#[0-9a-f]{6}$/i;

/** The part's triangles (millimeters, Z up: the kernel's Y is up) with one color each: the face's own, else the imported
 *  file's, else the body's, else the part's finish. */
export function partColors(part, regen, mesh) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
  const faces = mesh.triFace ? triangleColors(part.faceColors, regen?.faces, mesh, part.featureColors) : null;
  const byBody = new Map((regen?.bodies || []).map((b) => [b.id, b.colour]));
  const finish = resolveAppearance(part).color;
  const tris = [], colors = [];
  for (let t = 0; t < nt; t++) {
    const c = faces?.[t] || (mesh.triStyle ? mesh.styles?.[mesh.triStyle[t]]?.colour : null) || (regen?.faceBody && mesh.triFace ? byBody.get(regen.faceBody[mesh.triFace[t]]) : null) || finish;
    colors.push(HEX.test(c || '') ? c.toLowerCase() : '#c8c8c8');
    tris.push({ p: [0, 1, 2].map((k) => { const v = I[t * 3 + k] * 3; return [P[v], -P[v + 2], P[v + 1]]; }) });
  }
  return { tris, colors };
}

/** One import of several solids: each a body of the part with its name and color; the steps before it are suppressed. */
export function addColorBodies(part, solids, name) {
  const pos = [], idx = [], bodies = [];
  for (const s of solids) {
    const base = pos.length / 3;
    for (const v of s.mesh.positions) pos.push(v);
    for (const i of s.mesh.indices) idx.push(i + base);
    bodies.push({ name: s.name, colour: s.color, tris: s.mesh.indices.length / 3 });
  }
  for (const f of part.features) if (f.type !== 'sketch') f.suppressed = true;
  return addFeature(part, 'import', { name, file: 'color-split', mesh: encodeMesh({ positions: Float64Array.from(pos), indices: Uint32Array.from(idx) }), units: 'mm', up: 'z', op: 'add', report: {}, solids: bodies });
}

/** The pieces drawn apart, seen from above one corner: far triangles first, shaded by a fixed light. */
function paint(cv, list) {
  const g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);
  if (!list) return;
  const c = Math.cos(0.7), sn = Math.sin(0.7), ce = Math.cos(0.6), se = Math.sin(0.6);
  const view = (p) => { const x = p[0] * c - p[1] * sn, y = p[0] * sn + p[1] * c; return [x, p[2] * ce + y * se, y * ce - p[2] * se]; };
  const tris = [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const s of list) {
    const P = s.mesh.positions, I = s.mesh.indices;
    const rgb = [1, 3, 5].map((o) => parseInt(s.color.slice(o, o + 2), 16));
    for (let i = 0; i < I.length; i += 3) {
      const q = [0, 1, 2].map((k) => view([0, 1, 2].map((a) => P[I[i + k] * 3 + a] + s.offset[a])));
      const u = q[1].map((v, a) => v - q[0][a]), w = q[2].map((v, a) => v - q[0][a]);
      const nx = u[1] * w[2] - u[2] * w[1], ny = u[2] * w[0] - u[0] * w[2], nz = u[0] * w[1] - u[1] * w[0];
      if (nz >= 0) continue;   // turned away (depth grows away from the eye)
      const light = 0.55 + 0.45 * Math.abs(nx * 0.3 + ny * 0.45 - nz * 0.84) / (Math.hypot(nx, ny, nz) || 1);
      for (const p of q) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      tris.push({ q, z: q[0][2] + q[1][2] + q[2][2], fill: 'rgb(' + rgb.map((v) => Math.round(Math.min(255, v * light + 8))).join() + ')' });
    }
  }
  const k = Math.min((cv.width - 8) / (x1 - x0 || 1), (cv.height - 8) / (y1 - y0 || 1));
  const at = (p) => [cv.width / 2 + (p[0] - (x0 + x1) / 2) * k, cv.height / 2 - (p[1] - (y0 + y1) / 2) * k];
  tris.sort((a, b) => b.z - a.z);
  for (const { q, fill } of tris) {
    g.beginPath(); q.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(p))); g.closePath();
    g.fillStyle = g.strokeStyle = fill; g.fill(); g.stroke();
  }
}

export async function openColorSplit(ctx) {
  const { el, t } = ctx, mesh = ctx.mesh();
  if (!mesh?.indices?.length) { ctx.status(t('pexp.no_solid'), true); return null; }
  const got = partColors(ctx.part(), ctx.regen(), mesh);
  const welded = weld(meshFromTriangles(got.tris), 1e-4, { from: true });
  const input = { mesh: welded, colors: Array.from(welded.from, (i) => [got.colors[i], got.colors[i], got.colors[i]]), sig: 'part' };
  const body = el('div', { className: 'pc-form', dataset: { colorSplit: '' } });
  const cv = el('canvas', { width: 440, height: 300, dataset: { csView: '' } });
  cv.style.cssText = 'max-width:100%;display:block';
  const close = () => body.closest('dialog')?.close();
  let fitting = null, result = null;
  const bed = () => ctx.settings.bed || [220, 220, 250];
  const panel = colorSplitUI({
    el, t, cls: { btn: 'pc-btn btn-line btn-xs-cc', main: 'pc-btn btn-plot btn-xs-cc is-primary', note: 'pc-muted', input: '', row: 'pc-form' },
    input: () => input, manifold: async () => ctx.manifold, print: (msg) => { said.textContent = msg; ctx.status(msg); },
    redraw: () => { const nodes = panel.nodes(); body.replaceChildren(...nodes, ...(panel.state.result ? [cv] : []), said); },
    save: (file, bytes, type) => ctx.download(bytes, file, type),
    stem: ctx.name, bed,
    filaments: { get: () => ctx.part().filaments || {}, set: (m) => ctx.commitView(t('cs.undo.filament'), () => { if (Object.keys(m).length) ctx.part().filaments = m; else delete ctx.part().filaments; }) },
    apply: (solids) => {
      ctx.commit(t('cs.undo'), () => addColorBodies(ctx.part(), solids, t('cs.pc.feature')));
      result = solids.length;
      close();
      ctx.status(t('cs.pc.done', { n: solids.length }), true);
    },
    fit: (solid) => { fitting = solid; close(); },
    preview: (list) => paint(cv, list),
  });
  const said = el('p', { className: 'pc-note', dataset: { csSaid: '' }, role: 'status' });
  panel.state.from = 'part';
  body.replaceChildren(...panel.nodes(), said);
  await ctx.ask({ title: t('cs.title'), body, wide: true, buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-line btn-xs-cc']] });
  if (fitting) {
    const PX = await import('./print-export.js');
    return PX.openSplitDialog({ ...ctx, mesh: () => fitting.mesh, name: () => ctx.name() + '-' + fitting.name, threads: undefined, see: undefined, clearance: ctx.clearance });
  }
  return result;
}
