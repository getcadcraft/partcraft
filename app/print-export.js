/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-export.js — PartCraft's two print exports (0.8 SU.934 shrinkage / scale and SU.929 step 5 split for printing; part_PART_3). The owner's
 * shape (engineer.md § Inbox, 2026-10-27): not features — the mesh kernel holds one body and a body-level scale would move every named face —
 * but actions on the export: the part's mesh scaled for printing (STL / 3MF), and the part cut into pieces that fit the bed, with connectors
 * and numbers, as a zip. The work is the shared files (byte copies from modelcraft/dev via `node tools/modelcraft-test/print-split-sync.mjs
 * partcraft`, rule 39): scale-factors.js, print-features.js (scaleFactors, scaleTris, runSplit), print-split.js (splitForPrint, splitFiles),
 * print3d.js (zipStored, stlBinary, threeMF). This file only turns the part's mesh into triangles and back and holds the two dialogs.
 *
 *   trisOf(mesh) → [[a, b, c]]                    mm, PartCraft's axes
 *   scaledMesh(mesh, f) → { positions, indices }   f = print-features scale parameters ({ factors, about, shrink })
 *   scaleFile(mesh, f, { format, name }) → { name, data, factors }
 *   splitZip(M, mesh, f, { format, name }) → Promise<{ name, data (zip bytes), pieces, pins, joints }>   f = split parameters (bed …)
 *   openScaleDialog(ctx) · openSplitDialog(ctx)   ctx = { ask, el, status, download(bytes, name, type), mesh(), name(), manifold, clearance?() (the part's Print clearance),
 *                                                 see? { on, set(v), dialog({ lines } | null) } (0.15 MW.858: the See-through tick) }
 *   bedCutLines(mesh, f) → the outlines of the bed grid's cut planes for split parameters f ([] when nothing is cut or the bed is no good)
 */
import { scaleFactors, scaleTris, runSplit, PRINT_DEFAULTS, SCALE_ABOUT } from './print-features.js';
import { splitFiles, jigsawSizes, teethSizes, finSizes, finStrain, CONNECTORS, gridForBed, gridPlanes } from './print-split.js';
import { planeLines } from './split-seethrough.js';
import { zipStored, stlBinary, threeMF } from './print3d.js';
import { SHRINK_MODES } from './scale-factors.js';
import { t } from './i18n.js';

export function trisOf(mesh) {
  const P = mesh.positions, I = mesh.indices, out = new Array(I.length / 3);
  const v = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  for (let k = 0; k < out.length; k++) out[k] = [v(I[3 * k]), v(I[3 * k + 1]), v(I[3 * k + 2])];
  return out;
}
const meshOf = (tris) => {
  const positions = new Float32Array(tris.length * 9), indices = new Uint32Array(tris.length * 3);
  tris.forEach((tr, k) => { for (let j = 0; j < 3; j++) { positions.set(tr[j], 9 * k + 3 * j); indices[3 * k + j] = 3 * k + j; } });
  return { positions, indices };
};
export const scaledMesh = (mesh, f) => meshOf(scaleTris(trisOf(mesh), f));
const safe = (s) => String(s || 'part').replace(/[^\p{L}\p{N}._ -]+/gu, '_').trim() || 'part';

export function scaleFile(mesh, f, { format = 'stl', name = 'part' } = {}) {
  const m = scaledMesh(mesh, f), base = safe(name) + '-scaled';
  return format === '3mf' ? { name: base + '.3mf', data: threeMF(m, { name: base, app: 'PartCraft' }), factors: scaleFactors(f) } : { name: base + '.stl', data: stlBinary(m), factors: scaleFactors(f) };
}

export async function splitZip(M, mesh, f, { format = 'stl', name = 'part' } = {}) {
  const res = await runSplit(M, trisOf(mesh), f);
  const zip = zipStored(splitFiles(res, { format, name: safe(name), bed: f.mode === 'bed' ? f.bed : null }));
  return { name: safe(name) + '-pieces.zip', data: zip, pieces: res.pieces.length, pins: res.pins.length, joints: res.joints.length,
    none: res.joints.filter((j) => !j.connectors.length).map((j) => j.label), notes: res.notes };
}

/** See-through for Teeth: each cut plane drawn as the toothed line (the wave the cut will follow) on both faces of the part, [x, y, z, …] in pairs. */
export function teethCutLines(lo, hi, planes, f, counts) {
  const out = [], D = f.teethD > 0 ? f.teethD : 6, h = D / 2;
  for (const p of planes) {
    const k = p.n.indexOf(1);
    if (k < 0) continue;
    const others = [0, 1, 2].filter((i) => i !== k);
    const cellLen = (i) => (hi[i] - lo[i]) / (counts[i] || 1);
    const run = Number.isInteger(f.teethDir) && others.includes(f.teethDir) ? f.teethDir : others.reduce((a, i) => (cellLen(i) > cellLen(a) ? i : a), others[0]);
    const thr = others.find((i) => i !== run);
    const z = teethSizes(f, hi[run] - lo[run]), w = z.w, lev = (i) => (i % 2 === 0 ? h : -h);
    const pts = [[lo[run], 0]];
    for (let i = 0; i < z.n; i++) {
      const l = lev(i);
      if (f.teethShape === 'saw') { const c = lo[run] + (i + 0.5) * w; if (i === 0) pts.push([lo[run], l]); pts.push([c - 0.2, l], [c + 0.2, l]); if (i === z.n - 1) pts.push([hi[run], l]); }
      else pts.push([lo[run] + i * w, l], [lo[run] + (i + 1) * w, l]);
    }
    pts.push([hi[run], 0]);
    for (const tv of [lo[thr], hi[thr]]) for (let i = 0; i + 1 < pts.length; i++) for (const [u, v] of [pts[i], pts[i + 1]]) { const q = [0, 0, 0]; q[k] = p.d + v; q[run] = u; q[thr] = tv; out.push(...q); }
  }
  return out;
}

export function bedCutLines(mesh, f) {
  if (!f.bed.every((v) => v >= 20 && v <= 2000)) return [];
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const i of mesh.indices) for (let k = 0; k < 3; k++) { const v = mesh.positions[3 * i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const male = f.connector === 'peg' ? f.pegL : f.connector === 'key' ? f.keyL : f.connector === 'dovetail' ? f.dovetailH : f.connector === 'jigsaw' ? jigsawSizes(f).len : f.connector === 'teeth' ? (f.teethD > 0 ? f.teethD : 6) / 2 + (f.clearance || 0) : f.connector === 'fins' ? finSizes(f).L : 0;
  const g = gridForBed(hi.map((v, k) => v - lo[k]), f.bed, { extra: male });
  if (!g) return [];
  const planes = gridPlanes(lo, hi, g.counts);
  return f.connector === 'teeth' ? teethCutLines(lo, hi, planes, f, g.counts) : planeLines(lo, hi, planes);
}

// ---------------------------------------------------------------- the two dialogs (thin: the numbers are checked by the shared code)

const numIn = (el, value, step = 'any') => el('input', { type: 'number', className: 'pc-input', value: String(value), step, inputMode: 'decimal' });
const selIn = (el, opts, value) => el('select', { className: 'pc-select' }, ...opts.map(([v, l]) => el('option', { value: v, selected: v === value }, l)));
const row = (el, label, input) => el('label', { className: 'pc-field' }, el('span', {}, label), input);

/** The mesh to write for the dialog's threads row (ctx.threads, export-threads-ui.js): → { mesh, note } or null (stop; said). */
async function fromChoice(ctx, cut, mesh) {
  if (!cut) return { mesh, note: '' };
  const choice = cut.value();
  return choice ? ctx.threads.mesh(choice) : null;
}

export async function openScaleDialog(ctx) {
  const { el } = ctx, mesh = ctx.mesh();
  if (!mesh || !mesh.indices || !mesh.indices.length) { ctx.status(t('pexp.no_solid'), true); return null; }
  const d = PRINT_DEFAULTS.scale();
  const how = selIn(el, [['shrink', t('pexp.scale.by_shrink')], ['factors', t('pexp.scale.by_factors')]], 'shrink');
  const px = numIn(el, 1.5), py = numIn(el, 1.5), pz = numIn(el, 1.5), fx = numIn(el, 1), fy = numIn(el, 1), fz = numIn(el, 1);
  const mode = selIn(el, SHRINK_MODES.map((m) => [m, t('pexp.scale.mode.' + m)]), 'add');
  const about = selIn(el, SCALE_ABOUT.map((a) => [a, t('pexp.scale.about.' + a)]), d.about);
  const format = selIn(el, [['stl', 'STL'], ['3mf', '3MF']], 'stl'), cut = ctx.threads?.row();
  const body = el('div', { className: 'pc-form', dataset: { pexpScale: '1' } },
    el('p', { className: 'pc-note' }, t('pexp.scale.intro')),
    row(el, t('pexp.scale.how'), how),
    row(el, t('pexp.scale.pct', { axis: 'X' }), px), row(el, t('pexp.scale.pct', { axis: 'Y' }), py), row(el, t('pexp.scale.pct', { axis: 'Z' }), pz), row(el, t('pexp.scale.mode'), mode),
    row(el, t('pexp.scale.factor', { axis: 'X' }), fx), row(el, t('pexp.scale.factor', { axis: 'Y' }), fy), row(el, t('pexp.scale.factor', { axis: 'Z' }), fz),
    row(el, t('pexp.scale.about'), about), row(el, t('pexp.format'), format), cut?.node);
  const key = await ctx.ask({ title: t('pexp.scale.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['save', t('pexp.save'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (key !== 'save') return null;
  const n = (i) => Number(i.value);
  const f = { ...d, about: about.value };
  if (how.value === 'shrink') {
    const pct = [n(px), n(py), n(pz)];
    if (!pct.every((p) => p >= 0 && p < 50)) { ctx.status(t('pexp.scale.bad_pct'), true); return null; }
    f.shrink = { pct, mode: mode.value };
  } else {
    const fs = [n(fx), n(fy), n(fz)];
    if (!fs.every((v) => v > 0.01 && v < 100)) { ctx.status(t('pexp.scale.bad_factor'), true); return null; }
    f.factors = fs;
  }
  const from = await fromChoice(ctx, cut, mesh);
  if (!from) return null;
  const out = scaleFile(from.mesh, f, { format: format.value, name: ctx.name() });
  ctx.download(out.data, out.name, format.value === '3mf' ? 'model/3mf' : 'model/stl');
  ctx.status(t('pexp.scale.saved', { file: out.name, f: out.factors.map((v) => +v.toFixed(5)).join(' × ') }) + from.note);
  return out;
}

export async function openSplitDialog(ctx) {
  const { el } = ctx, mesh = ctx.mesh();
  if (!mesh || !mesh.indices || !mesh.indices.length) { ctx.status(t('pexp.no_solid'), true); return null; }
  const d = PRINT_DEFAULTS.split();
  const bx = numIn(el, d.bed[0]), by = numIn(el, d.bed[1]), bz = numIn(el, d.bed[2]);
  const conn = selIn(el, CONNECTORS.map((c) => [c, t('pexp.split.conn.' + c)]), d.connector);
  const own = ctx.clearance?.(), clear = numIn(el, own ?? d.clearance), numbers = el('input', { type: 'checkbox', checked: d.numbers });
  const format = selIn(el, [['stl', 'STL'], ['3mf', '3MF']], 'stl'), cut = ctx.threads?.row();
  // the jigsaw tab's sizes, shown only for that connector; neck and length follow the head until typed
  const head = numIn(el, d.jigsawW), neck = numIn(el, +jigsawSizes(d).neck.toFixed(2)), reach = numIn(el, +jigsawSizes(d).len.toFixed(2)), depth = numIn(el, d.jigsawH), per = numIn(el, d.perFace, 1);
  let neckTyped = false, reachTyped = false;
  const loose = el('p', { className: 'pc-note', dataset: { splitJigsawLoose: '' }, hidden: true }, t('pexp.split.jigsaw.loose'));
  const jig = el('div', { className: 'pc-form', dataset: { splitJigsaw: '' } },
    row(el, t('pexp.split.jigsaw.head'), head), row(el, t('pexp.split.jigsaw.neck'), neck), row(el, t('pexp.split.jigsaw.reach'), reach),
    row(el, t('pexp.split.jigsaw.depth'), depth), row(el, t('pexp.split.jigsaw.per'), per), el('p', { className: 'pc-muted' }, t('pexp.split.jigsaw.how')), loose);
  const jigOpts = () => ({ jigsawW: Math.max(3, Math.min(60, Number(head.value) || d.jigsawW)), jigsawNeck: neckTyped ? Math.max(0, Math.min(50, Number(neck.value) || 0)) : 0,
    jigsawL: reachTyped ? Math.max(0, Math.min(80, Number(reach.value) || 0)) : 0 });
  const jigShow = () => {
    jig.hidden = conn.value !== 'jigsaw';
    const s = jigsawSizes(jigOpts());
    if (!neckTyped) neck.value = String(+s.neck.toFixed(2));
    if (!reachTyped) reach.value = String(+s.len.toFixed(2));
    loose.hidden = s.neck + 2 * (Number(clear.value) || 0) < s.head;
  };
  neck.addEventListener('input', () => { neckTyped = neck.value !== ''; });
  reach.addEventListener('input', () => { reachTyped = reach.value !== ''; });
  for (const i of [conn, head, neck, reach, clear]) i.addEventListener('change', jigShow);
  jigShow();
  // teeth along the cut (0.16): shown only for that connector; the line says how many and how wide before the run
  const tShape = selIn(el, [['square', t('pexp.split.teeth.shape.square')], ['saw', t('pexp.split.teeth.shape.saw')]], d.teethShape);
  const tN = numIn(el, d.teethN, 1), tW = numIn(el, d.teethW), tD = numIn(el, d.teethD), tDir = selIn(el, [['auto', t('pexp.split.teeth.dir.auto')]], 'auto');
  const tLine = el('p', { className: 'pc-note', dataset: { splitTeethCount: '' } });
  const teeth = el('div', { className: 'pc-form', dataset: { splitTeeth: '' } }, row(el, t('pexp.split.teeth.shape'), tShape), row(el, t('pexp.split.teeth.n'), tN), row(el, t('pexp.split.teeth.w'), tW),
    row(el, t('pexp.split.teeth.d'), tD), row(el, t('pexp.split.teeth.dir'), tDir), tLine, el('p', { className: 'pc-muted' }, t('pexp.split.teeth.how')));
  const teethOpts = () => ({ teethShape: tShape.value, teethN: Math.max(0, Math.min(200, Math.round(Number(tN.value)) || 0)), teethW: Math.max(2, Math.min(200, Number(tW.value) || d.teethW)),
    teethD: Math.max(1, Math.min(100, Number(tD.value) || d.teethD)), teethDir: tDir.value === 'auto' ? 'auto' : Number(tDir.value) });
  const teethShow = () => {
    teeth.hidden = conn.value !== 'teeth';
    if (teeth.hidden) return;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const i of mesh.indices) for (let k = 0; k < 3; k++) { const v = mesh.positions[3 * i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    const size = hi.map((v, k) => v - lo[k]), bedV = [bx, by, bz].map((i) => Number(i.value));
    const g = bedV.every((v) => v >= 20 && v <= 2000) ? gridForBed(size, bedV, { extra: teethOpts().teethD / 2 + (Number(clear.value) || 0) }) : null;
    const lying = [0, 1, 2].filter((k) => !g || g.counts[k] <= 1);   // the axes that lie in the cuts
    const was = tDir.value;
    tDir.replaceChildren(el('option', { value: 'auto' }, t('pexp.split.teeth.dir.auto')), ...lying.map((k) => el('option', { value: String(k) }, 'XYZ'[k])));
    tDir.value = [...tDir.options].some((o) => o.value === was) ? was : 'auto';
    const cell = g ? g.cell : size, o = teethOpts();
    const run = o.teethDir !== 'auto' ? o.teethDir : lying.reduce((a, k) => (cell[k] > cell[a] ? k : a), lying[0] ?? 0);
    const z = teethSizes(o, cell[run] || 0);
    tLine.textContent = t('pexp.split.teeth.count', { n: z.n, w: +z.w.toFixed(1) });
  };
  for (const i of [conn, tShape, tN, tW, tD, tDir, bx, by, bz, clear]) i.addEventListener('change', teethShow);
  teethShow();
  // snap fins (0.16): shown only for that connector; the line says how far each fin bends and the strain before the run
  const FIN = [['finL', 'len', 3, 60], ['finT', 't', 0.8, 6], ['finW', 'w', 2, 40], ['finHold', 'hold', 0.1, 3], ['finGap', 'gap', 0.5, 20], ['finStrainMax', 'max', 0.1, 20]];
  const finIn = FIN.map(([k]) => numIn(el, d[k])), finPer = numIn(el, d.perFace, 1);
  finIn.forEach((i, n) => { i.dataset.splitFin = FIN[n][0]; });
  const finNote = (name) => el('p', { className: 'pc-note', dataset: { [name]: '' }, hidden: true });
  const fLine = finNote('splitFinsStrain'), fOver = finNote('splitFinsOver'), fLoose = finNote('splitFinsLoose'), fBad = finNote('splitFinsError');
  const fins = el('div', { className: 'pc-form', dataset: { splitFins: '' } }, ...FIN.map(([, lab], n) => row(el, t('pexp.split.fins.' + lab), finIn[n])),
    el('p', { className: 'pc-muted' }, t('pexp.split.fins.max.help')), row(el, t('pexp.split.fins.per'), finPer), fBad, fLine, fOver, fLoose, el('p', { className: 'pc-muted' }, t('pexp.split.fins.how')));
  const finOpts = () => ({ ...Object.fromEntries(FIN.map(([k, , min, max], n) => [k, Math.max(min, Math.min(max, Number(finIn[n].value) || d[k]))])), perFace: Math.max(1, Math.min(8, Math.round(Number(finPer.value)) || d.perFace)) });
  const finShow = () => {
    fins.hidden = conn.value !== 'fins';
    const o = { ...d, ...finOpts(), clearance: Number(clear.value) || 0 }, z = finSizes(o), s = finStrain(o), say = (p, on, text) => { p.hidden = !on; p.textContent = on ? text : ''; };
    say(fBad, !!z.error, z.error && t('pexp.split.fins.err.' + z.error));
    say(fLine, !z.error, t('pexp.split.fins.strain', { y: +z.h.toFixed(2), s: s.toFixed(1) }));
    say(fOver, !z.error && s > o.finStrainMax + 1e-9, t('pexp.split.fins.over'));
    say(fLoose, !z.error && z.h <= o.clearance + 1e-9, t('pexp.split.fins.loose'));
  };
  for (const i of [conn, clear, ...finIn, finPer]) { i.addEventListener('input', finShow); i.addEventListener('change', finShow); }
  finShow();
  // 0.15 MW.858: See-through: the part behind the window drawn see-through with the planes it will be cut on; put back on close
  const see = ctx.see ? el('input', { type: 'checkbox', checked: ctx.see.on, dataset: { splitSee: '1' } }) : null;
  const showSee = () => {
    if (!see) return;
    see.closest('dialog')?.classList.toggle('pc-dialog-aside', see.checked);   // the window steps aside so the part shows
    ctx.see.dialog(see.checked ? { lines: bedCutLines(mesh, { ...d, ...jigOpts(), ...teethOpts(), ...finOpts(), clearance: Number(clear.value) || 0, bed: [bx, by, bz].map((i) => Number(i.value)), connector: conn.value }) } : null);
  };
  if (see) { see.addEventListener('change', () => { ctx.see.set(see.checked); showSee(); }); for (const i of [bx, by, bz, conn, head, neck, reach, tShape, tN, tW, tD, tDir, clear, ...finIn]) i.addEventListener('change', showSee); }
  const body = el('div', { className: 'pc-form', dataset: { pexpSplit: '1' } },
    el('p', { className: 'pc-note' }, t('pexp.split.intro')),
    row(el, t('pexp.split.bed', { axis: 'X' }), bx), row(el, t('pexp.split.bed', { axis: 'Y' }), by), row(el, t('pexp.split.bed', { axis: 'Z' }), bz),
    row(el, t('pexp.split.connector'), conn), jig, teeth, fins, row(el, t('pexp.split.clearance'), clear),
    own === undefined ? null : el('p', { className: 'pc-muted', dataset: { splitFromPart: '1' } }, t('pgap.split.from_part')),
    el('label', { className: 'pc-check' }, numbers, t('pexp.split.numbers')), row(el, t('pexp.format'), format), cut?.node,
    see && el('label', { className: 'pc-check', title: t('pexp.split.see_title') }, see, t('ui.bodies.split.see')));
  const asked = ctx.ask({ title: t('pexp.split.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['save', t('pexp.split.save'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  showSee();   // the window is on the page now
  const key = await asked.finally(() => ctx.see?.dialog(null));
  if (key !== 'save') return null;
  const bed = [Number(bx.value), Number(by.value), Number(bz.value)];
  if (!bed.every((v) => v >= 20 && v <= 2000)) { ctx.status(t('pexp.split.bad_bed'), true); return null; }
  const f = { ...d, mode: 'bed', bed, connector: conn.value, clearance: Math.max(0, Math.min(2, Number(clear.value) || 0)), numbers: numbers.checked };
  if (f.connector === 'jigsaw') Object.assign(f, jigOpts(), { jigsawH: Math.max(0, Number(depth.value) || 0), perFace: Math.max(1, Math.min(8, Math.round(Number(per.value)) || d.perFace)) });
  if (f.connector === 'teeth') Object.assign(f, teethOpts());
  if (f.connector === 'fins') Object.assign(f, finOpts());
  const from = await fromChoice(ctx, cut, mesh);
  if (!from) return null;
  ctx.status(t('pexp.split.working'), true);
  try {
    const out = await splitZip(ctx.manifold, from.mesh, f, { format: format.value, name: ctx.name() });
    ctx.download(out.data, out.name, 'application/zip');
    const said = [t('pexp.split.saved', { file: out.name, n: out.pieces, j: out.joints })];
    if (f.connector === 'jigsaw' && out.none.length) said.push(t('pexp.split.jigsaw.small', { list: out.none.join(', ') }));
    if (out.notes.includes('jigsaw-directions')) said.push(t('pexp.split.jigsaw.dirs'));
    if (f.connector === 'teeth' && out.none.length) said.push(t('pexp.split.teeth.small', { list: out.none.join(', ') }));
    if (out.notes.includes('teeth-directions')) said.push(t('pexp.split.teeth.dirs'));
    if (f.connector === 'fins' && out.none.length) said.push(t('pexp.split.fins.small', { list: out.none.join(', ') }));
    if (out.notes.includes('finstrain')) said.push(t('pexp.split.fins.over'));
    if (out.notes.includes('finloose')) said.push(t('pexp.split.fins.loose'));
    ctx.status(said.join(' ') + from.note, (f.connector === 'jigsaw' || f.connector === 'teeth' || f.connector === 'fins') && said.length > 1);
    return out;
  } catch (err) {
    ctx.status(t('pexp.split.failed', { error: err && /^fins-(touch|short)$/.test(err.code) ? t('pexp.split.fins.err.' + err.code) : err && err.code ? err.code : String(err && err.message ? err.message : err) }), true);
    return null;
  }
}
