/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-support-ui.js: the parts of Check for 3D printing (drawing-export-ui.js) about printing without failures: the Support angle
 * kept with the part, the faces that need support colored on the model, Blocking only, and Chamfer the bed edges (print-bed-chamfer.js).
 * Blocking only hides rows of this window and nothing else: the report itself always holds every warning.
 */
import * as P from './part.js';
import { edgeRef } from './brep.js';
import { supportAngle } from './print3d.js';
import { bedEdges, bedChamferSize } from './print-bed-chamfer.js';

export const angleOf = (part) => part?.print?.supportAngle ?? 45;
/** part.print holds the support angle and the way the part lies on the bed; a null value drops the key, an empty record goes. */
export function keepPrint(part, key, value) {
  const next = { ...(part.print || {}) };
  if (value === null || value === undefined) delete next[key]; else next[key] = value;
  if (Object.keys(next).length) part.print = next; else delete part.print;
}

/** The warnings list; with Blocking only, just the ones that stop a print (larger than the bed) and a line saying how many are held. */
export function drawWarnings({ el, t, box, blockOnly, list }) {
  const shown = list.filter((x) => !blockOnly || x.kind === 'bed'), held = list.length - shown.length;
  box.replaceChildren(...[
    shown.length ? el('ul', { className: 'pc-print-warnings', dataset: { printWarnings: '' } }, ...shown.map((x) => x.li)) : null,
    held ? el('p', { className: 'pc-muted', dataset: { printHeld: String(held) } }, t('app.print3d.held', { n: held })) : null,
  ].filter(Boolean));
}

const rgb = (name) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(), m = /^#?([0-9a-f]{6})$/i.exec(v), n = m ? parseInt(m[1], 16) : 0x808080;
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
};

/** Paints the checked triangles: needing support in the warning color, narrow gaps blue, then the walls check's thin (red) and near-thin (ochre).
 *  Nothing is painted once the part has been built again (an edit), nor in an assembly. */
export function painter({ ctx, settings, asmMode, paintFaces, paintOff, keptTris, faces }) {
  const checked = ctx.regen?.mesh;
  let wall = null, gap = null;
  const on = () => !asmMode && !!settings.supportColors;
  const all = () => {
    if (asmMode || ctx.regen?.mesh !== checked) return;
    const marked = on() ? faces() : [];
    if (!wall && !gap && !marked.length) { paintOff(); return; }
    const nt = keptTris ? keptTris.length : checked.indices.length / 3, col = new Float32Array(nt * 9);
    const b = ctx.view.bodyColor, base = [b.r, b.g, b.b], red = rgb('--layer-red'), ochre = rgb('--layer-ochre'), blue = rgb('--layer-blue');
    const kind = new Uint8Array(nt);
    for (const i of marked) kind[i] = 2;
    gap?.forEach((i) => { kind[i] = 3; });
    wall?.forEach((k, i) => { if (k === 1 || (k && kind[i] !== 3)) kind[i] = k; });   // thin over gap, gap over near-thin
    for (let i = 0; i < nt; i++) { const c = kind[i] === 1 ? red : kind[i] === 2 ? ochre : kind[i] === 3 ? blue : base; for (let k = 0; k < 3; k++) col.set(c, i * 9 + k * 3); }
    paintFaces(col);
  };
  /** How many faces of the model the marked triangles lie on (triangles, when the mesh has no faces). */
  const count = () => {
    const marked = faces(), tf = checked?.triFace;
    return tf ? new Set(marked.map((i) => tf[keptTris ? keptTris[i] : i])).size : marked.length;
  };
  return { all, on, walls: (k) => { wall = k; all(); }, gaps: (list) => { gap = list; all(); }, words: (t) => t('app.print3d.support.marked', { n: count() }) };
}

export function controls({ el, t, ctx, settings, asmMode, hist, commit, status, built, paint, skip, angle, blockOnly, colors, close }) {
  const keep = (k, v) => {
    settings[k] = v;
    try { const s = JSON.parse(localStorage.getItem('partcraft.settings') || '{}'); s[k] = v; localStorage.setItem('partcraft.settings', JSON.stringify(s)); } catch { /* this visit keeps it */ }
  };
  const tick = (key, label, attr, after) => {
    const box = el('input', { type: 'checkbox', checked: !!settings[key], dataset: { [attr]: '' } });
    box.addEventListener('change', () => { keep(key, box.checked); after(); });
    return el('label', { className: 'pc-print-tick' }, box, ' ', t(label));
  };
  const out = el('div', { className: 'pc-print-support', dataset: { printSupport: '' } });
  const aside = () => out.closest('dialog')?.classList.toggle('pc-dialog-aside', paint.on());   // the window steps to the side so the colored faces show
  requestAnimationFrame(aside);
  const marked = el('p', { className: 'pc-muted', role: 'status', dataset: { supportMarked: '' } });
  const sayMarked = () => { marked.textContent = paint.on() ? paint.words(t) : ''; marked.hidden = !marked.textContent; };
  if (!asmMode) {
    const field = el('input', { type: 'number', className: 'field-cc', min: '20', max: '80', step: '1', value: String(angleOf(ctx.part)), dataset: { supportAngle: '' } });
    const wrong = el('p', { className: 'pc-muted', role: 'alert', hidden: true, dataset: { supportWrong: '' } }, t('app.print3d.support.range'));
    field.addEventListener('change', () => {
      const a = supportAngle(field.value);
      wrong.hidden = a !== null;
      if (a === null) { field.value = String(angleOf(ctx.part)); return; }
      if (a === angleOf(ctx.part)) return;
      hist.push(ctx.part, t('app.print3d.support.undo'));
      keepPrint(ctx.part, 'supportAngle', a === 45 ? null : a);
      ctx.dirty = true;
      angle(a); sayMarked();
    });
    out.append(el('p', {}, el('label', {}, t('app.print3d.support.angle') + ' ', field)), wrong,
      el('p', {}, tick('supportColors', 'app.print3d.support.colors', 'supportColors', () => { colors(); sayMarked(); aside(); })), marked);
  }
  out.append(el('p', {}, tick('printBlockOnly', 'app.print3d.blockonly', 'printBlockOnly', blockOnly)));
  if (!asmMode) out.append(chamferRow({ el, t, ctx, commit, status, built, skip, close }));
  sayMarked();
  return out;
}

const isBedStep = (t, f) => f.type === 'chamfer' && (f.name === t('app.print3d.bed.name') || f.name === 'Bed edge chamfer');   // i18n-ignore: the step's English name, for a file made in English

function chamferRow({ el, t, ctx, commit, status, built, skip, close }) {
  const size = el('input', { type: 'number', className: 'field-cc', min: '0.1', max: '2', step: '0.1', value: '0.4', dataset: { bedSize: '' } });
  const go = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { bedChamfer: '' } }, t('app.print3d.bed.button'));
  const why = el('p', { className: 'pc-muted', role: 'status', hidden: true, dataset: { bedWhy: '' } });
  const say = (code, text) => { why.textContent = text; why.dataset.bedWhy = code; why.hidden = false; };
  const run = async () => {
    const d = bedChamferSize(size.value);
    if (d === null) return say('size', t('app.print3d.bed.size_range'));
    const have = ctx.part.features.find((f) => isBedStep(t, f));
    if (have) { close(); ctx.selectFeature(have.id); status(t('app.print3d.bed.exists')); return; }
    await built();
    const r = bedEdges(ctx.regen, ctx.part.features, { skip });
    if (r.why) return say(r.why, t('app.print3d.bed.' + r.why));
    const props = () => ({ edges: r.edges.map((i) => edgeRef(ctx.regen.edges[i])), d, run: true, name: t('app.print3d.bed.name') });
    const add = props();
    // tried on a copy first: a chamfer that does not build never gets into the part
    const trial = P.readPart(P.toJSON(ctx.part)), step = P.addFeature(trial, 'chamfer', structuredClone(add));
    const tried = await ctx.buildPart(trial), res = tried?.results.get(step.id);
    // a size that eats the whole part is no chamfer either: the kernel reports it as built, with nothing left
    if (!res || res.status !== 'ok' || !tried.mesh?.indices.length) return say('fails', t('app.print3d.bed.fails', { d, error: res?.message || res?.warning || '' }));
    commit(t('app.print3d.bed.undo'), () => P.addFeature(ctx.part, 'chamfer', add));
    close();
    status([t('app.print3d.bed.done', { n: r.edges.length, d }), r.left ? t('app.print3d.bed.left', { n: r.left }) : ''].filter(Boolean).join(' '));
  };
  go.addEventListener('click', () => {
    go.disabled = true; why.hidden = true;
    run().catch((e) => say('fails', String((e && e.message) || e))).finally(() => { go.disabled = false; });
  });
  return el('div', { className: 'pc-print-bed' }, el('p', {}, el('label', {}, t('app.print3d.bed.size') + ' ', size), ' ', go), why);
}
